// Emberline tower radio: the lookout tower watches the same state the
// pilot flies (wind front, fire line, lake, runway) and calls what it
// sees. Calls are not decoration. A wind shift call means the front
// really has shifted, so the drop drift and the predicted marker move
// with it. Scoop guidance reads altitude, speed and bank over the lake.
// The approach call reads height against distance to the touchdown
// zone, the same geometry the PAPI units show. One call at a time,
// higher priority wins, every call cools down before it can repeat.

import { burningCells } from "./fireline.js";
import { clamp, isOverLake } from "./world.js";

export function makeRadioTower() {
  return {
    call: null,
    callUntil: 0,
    windTimer: 26,
    scoopTimer: 0,
    approachTimer: 0,
    spreadTimer: 0,
    lastWind: null,
  };
}

export function queueRadioCall(radio, text, time, priority = 1, holdSeconds = 6) {
  if (radio.call && time < radio.callUntil && radio.call.priority > priority) return false;
  radio.call = { text, priority, at: time };
  radio.callUntil = time + holdSeconds;
  return true;
}

export function radioWindCall(front) {
  const strength = Math.abs(front.wind);
  const side = front.wind >= 0 ? "from the west" : "from the east";
  const push = strength >= 16 ? "Aim well upwind of the ring"
    : strength >= 9 ? "Aim upwind of the ring" : "Drift is light, aim near the ring";
  return `Wind ${Math.round(strength)} knots ${side}. ${push}.`;
}

// The front veers and backs during a sortie. When it shifts, the tower
// calls it and the new wind is what predictDropPoint and the flight
// model use from that second on, so a pilot who listens drops truer.
export function stepWindShift(radio, front, dt, rng, time) {
  radio.windTimer -= dt;
  if (radio.windTimer > 0) return null;
  radio.windTimer = 24 + rng() * 14;
  const shift = (rng() - 0.42) * 13;
  front.wind = clamp(front.wind + shift, -6, 26);
  const call = `Wind shift. ${radioWindCall(front)}`;
  queueRadioCall(radio, call, time, 3, 7);
  return call;
}

export function radioScoopGuidance(plane, layout, lakeName) {
  const dx = layout.lake.x - plane.x;
  const dz = layout.lake.z - plane.z;
  const distance = Math.round(Math.hypot(dx, dz));
  if (plane.scooping) {
    return `Probes down on ${lakeName}. Hold her steady, tank ${Math.round(plane.tank * 100)} percent.`;
  }
  if (isOverLake(layout, plane.x, plane.z)) {
    if (plane.alt >= 105) return `Over ${lakeName} but high at ${Math.round(plane.alt)} metres. Descend under 105 to scoop.`;
    if (Math.abs(plane.roll) >= 0.42) return `Over ${lakeName}. Level the wings before the probes bite.`;
    if (plane.speed >= 150) return `Over ${lakeName} too fast at ${Math.round(plane.speed)} knots. Ease the throttle back.`;
    return `Over ${lakeName}. Settle low and steady and she will fill.`;
  }
  const bearing = Math.round(((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360);
  return `${lakeName} ${distance} metres, bearing ${String(bearing).padStart(3, "0")}. Come in low over the ring.`;
}

export function radioFireSpreadWarning(fireLine, sortie, front) {
  const burning = burningCells(fireLine).length;
  const spot = fireLine.cells.some((cell) => cell.spot && cell.intensity > 0.04);
  if (spot) return `Ember spot fire ahead of the line. ${burning} cells burning, chase the spot first.`;
  if (front.id === "ember-storm") {
    return `Ember storm over the ridge. ${burning} cells burning, watch for spot fires downwind.`;
  }
  if (front.id === "smoke-column") {
    return `Smoke column standing on the line. ${burning} cells burning, fly the ring, not the flames.`;
  }
  return `Line is running. ${burning} cells burning of ${sortie.fireCells} at launch.`;
}

// Glidepath state from height over distance to the touchdown zone,
// the same judgement the four PAPI units beside the strip display.
export function glidepathState(plane, layout) {
  const touchdownZ = layout.runway.z - layout.runway.length / 2 + 370;
  const distance = touchdownZ - plane.z;
  const idealAlt = 26 + Math.max(0, distance) * 0.085;
  const error = plane.alt - idealAlt;
  if (distance < 0) return { state: "past", error, distance };
  if (error > 34) return { state: "high", error, distance };
  if (error < -30) return { state: "low", error, distance };
  return { state: "on", error, distance };
}

export function radioApproachCall(plane, layout) {
  const glide = glidepathState(plane, layout);
  const lateral = Math.round(plane.x - layout.runway.x);
  const centre = Math.abs(lateral) < 60 ? "on the centreline"
    : lateral > 0 ? `${lateral} metres right of centreline` : `${-lateral} metres left of centreline`;
  if (glide.state === "high") {
    return `Final approach, high on the glidepath, ${centre}. Ease her down, PAPI should read two and two.`;
  }
  if (glide.state === "low") {
    return `Final approach, low on the glidepath, ${centre}. Add power, do not sink into the pines.`;
  }
  if (glide.state === "past") return "Over the touchdown zone. Set her down slow and level.";
  return `Final approach, on the glidepath, ${centre}. Two white, two red. Bring her home.`;
}

export function radioDropResultCall(darkened, containedShare) {
  if (darkened >= 3) return `Good drop, ${darkened} cells dark. Line is ${Math.round(containedShare * 100)} percent contained.`;
  if (darkened > 0) return `Drop on the line, ${darkened} cell${darkened > 1 ? "s" : ""} dark. Back to the lake for another load.`;
  return "Drop missed the line. Watch the wind drift and aim upwind.";
}

// One update per frame. Priority order: wind shift and spread warning
// interrupt, scoop guidance and approach calls fill the quiet gaps and
// only speak when their subject is what the pilot is doing now.
export function updateRadioTower(radio, snapshot, dt, rng) {
  const { plane, layout, front, fireLine, sortie, targetKind, lakeName, time } = snapshot;
  const windCall = stepWindShift(radio, front, dt, rng, time);
  if (windCall) return windCall;

  radio.spreadTimer -= dt;
  const burning = burningCells(fireLine).length;
  const spotBurning = fireLine.cells.some((cell) => cell.spot && cell.intensity > 0.04);
  if (spotBurning && radio.spreadTimer <= 0) {
    radio.spreadTimer = 18;
    const call = radioFireSpreadWarning(fireLine, sortie, front);
    if (queueRadioCall(radio, call, time, 3, 7)) return call;
  }

  radio.scoopTimer -= dt;
  if (targetKind === "lake" && radio.scoopTimer <= 0) {
    radio.scoopTimer = 11;
    const call = radioScoopGuidance(plane, layout, lakeName);
    if (queueRadioCall(radio, call, time, plane.scooping ? 2 : 1, 6)) return call;
  }

  radio.approachTimer -= dt;
  const nearRunway = Math.abs(plane.x - layout.runway.x) < 700
    && plane.z < layout.runway.z + layout.runway.length / 2
    && plane.z > layout.runway.z - layout.runway.length / 2 - 2400;
  if ((targetKind === "runway" || nearRunway) && radio.approachTimer <= 0) {
    radio.approachTimer = 12;
    const call = radioApproachCall(plane, layout);
    if (queueRadioCall(radio, call, time, 2, 6)) return call;
  }

  if (burning > 0 && radio.spreadTimer <= 0 && targetKind === "fire" && time > 20) {
    radio.spreadTimer = 30;
    const call = radioFireSpreadWarning(fireLine, sortie, front);
    if (queueRadioCall(radio, call, time, 1, 6)) return call;
  }
  return null;
}

export function activeRadioCall(radio, time) {
  if (!radio || !radio.call || time > radio.callUntil) return null;
  return radio.call;
}

// The tower strip under the objective banner: a dark panel, a small
// amber TOWER tag and the call in cream, sized to the words.
export function drawTowerCall(ctx, width, radio, time) {
  const call = activeRadioCall(radio, time);
  if (!call) return;
  ctx.font = "400 15px Georgia, serif";
  const textWidth = ctx.measureText(call.text).width;
  const w = Math.min(width - 340, textWidth + 104);
  const x = width / 2 - w / 2;
  const y = 168;
  ctx.fillStyle = "rgba(22,33,27,0.88)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, 30, 8);
  ctx.fill();
  ctx.strokeStyle = "rgba(246,183,60,0.5)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.font = "700 12px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillStyle = "#f6b73c";
  ctx.fillText("TOWER", x + 14, y + 20);
  ctx.font = "400 15px Georgia, serif";
  ctx.fillStyle = "#f4e9d4";
  ctx.fillText(call.text, x + 68, y + 20);
}
