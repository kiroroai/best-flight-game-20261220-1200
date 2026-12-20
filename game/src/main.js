// Emberline main loop: hangar planning, the sortie itself (scoop, drop,
// contain, come home), pause and results. It wires the valley world, the
// aircraft, the fire line, the instruments, the hangar board and the sound
// together, and applies the deterministic screenshot poses.

import { FirewatchAudio } from "./audio.js";
import { applyHeatDamage, drawWaterBomber, makeAircraft, stepAircraft } from "./aircraft.js";
import {
  applyWaterDrop, burningCells, containmentShare, drawFireLine, drawScoopSpray,
  drawWaterCurtain, fireCenter, heatAtAircraft, makeFireLine, predictDropPoint,
  stepFireSpread,
} from "./fireline.js";
import { clampSelection, drawHangarScreen, drawPauseOverlay, drawSortieResult } from "./hangar.js";
import { drawFlightHud } from "./hud.js";
import { FlightControls } from "./input.js";
import {
  FEATS, REFITS, SORTIES, applyRefits, frontForSortie, sortieByIndex, valleyForSortie,
} from "./missions.js";
import {
  drawTowerCall, makeRadioTower, queueRadioCall, radioApproachCall,
  radioDropResultCall, radioScoopGuidance, radioWindCall, updateRadioTower,
} from "./radio.js";
import { readShotPose } from "./shots.js";
import {
  clamp, drawGroundTiles, drawHomeRunway, drawPineForest, drawRunwayLights,
  drawSkyAndRidges, drawTouchdownBrackets,
  drawTargetRing, isOverLake, makeChaseCamera, makeValleyLayout, seededRandom,
  terrainHeight,
} from "./world.js";

const canvas = document.getElementById("game");
const statusLine = document.getElementById("status");
const ctx = canvas.getContext("2d");
const audio = new FirewatchAudio();
const shot = readShotPose(window.location.search);

const state = {
  mode: "hangar",
  selectedSortie: 0,
  selectedRefit: 0,
  focusList: "sorties",
  fittedRefits: [],
  completed: [],
  feats: [],
  pay: 260,
  score: 0,
  sortie: SORTIES[0],
  front: { ...frontForSortie(SORTIES[0]) },
  layout: null,
  plane: null,
  fireLine: null,
  stats: applyRefits([]),
  clockLeft: SORTIES[0].clock,
  contained: 0,
  heat: 0,
  objective: "",
  objectiveSub: "",
  targetBearing: null,
  targetPoint: null,
  targetKind: "lake",
  dropsLanded: 0,
  lastDropAt: -99,
  lastScoopFullAt: -99,
  waterCurtain: null,
  radio: makeRadioTower(),
  result: null,
  resultText: "",
  toast: "",
  toastUntil: 0,
  time: 0,
  rng: seededRandom(4242),
  menuCooldown: 0,
  stallAlarmAt: 0,
};

function unlockFeat(featId) {
  if (state.feats.includes(featId)) return;
  state.feats.push(featId);
  const feat = FEATS.find((item) => item.id === featId);
  if (feat) {
    state.toast = `Feat: ${feat.name}. ${feat.rule}.`;
    state.toastUntil = state.time + 4;
    statusLine.textContent = state.toast;
  }
  if (state.fittedRefits.length >= REFITS.length) unlockFeat("hangar-full");
}

function startSortie(sortieIndex) {
  state.selectedSortie = sortieIndex;
  state.sortie = sortieByIndex(sortieIndex);
  // A copy per sortie: the tower radio shifts this wind as the sortie
  // runs, and the shared front table must stay at its launch values.
  state.front = { ...frontForSortie(state.sortie) };
  state.layout = makeValleyLayout(state.sortie, sortieIndex);
  state.plane = makeAircraft(state.layout);
  state.fireLine = makeFireLine(state.layout, state.sortie);
  state.stats = applyRefits(state.fittedRefits);
  state.clockLeft = state.sortie.clock;
  state.contained = containmentShare(state.fireLine, state.sortie);
  state.score = 0;
  state.dropsLanded = 0;
  state.waterCurtain = null;
  state.radio = makeRadioTower();
  queueRadioCall(state.radio,
    `${state.sortie.name}. ${radioWindCall(state.front)}`, state.time, 2, 7);
  state.result = null;
  state.resultText = "";
  state.mode = "flying";
  statusLine.textContent = `${state.sortie.name}: ${state.sortie.brief}`;
  audio.playRadioClick();
}

function finishSortie(won, reason) {
  if (state.mode === "result") return;
  state.mode = "result";
  state.result = won ? "won" : "lost";
  state.resultText = reason;
  if (won) {
    state.score += Math.round(state.clockLeft) + Math.round(state.plane.hull * 200);
    if (!state.completed.includes(state.sortie.id)) {
      state.completed.push(state.sortie.id);
      state.pay += state.sortie.reward;
    }
    const valleyDone = SORTIES.filter((s) => s.valley === state.sortie.valley)
      .every((s) => state.completed.includes(s.id));
    if (valleyDone) unlockFeat("valley-clear");
    if (state.completed.length >= 6) unlockFeat("season-half");
    if (state.completed.length >= SORTIES.length) unlockFeat("season-done");
    if (state.sortie.id === "last-light") unlockFeat("last-light-out");
    audio.playHangarBell();
  }
  statusLine.textContent = reason;
}

function currentTarget() {
  const plane = state.plane;
  const layout = state.layout;
  if (plane.fuel < 0.32 || plane.hull < 0.3) {
    return {
      kind: "runway",
      // Aim at the touchdown zone, a third of the way down the strip,
      // where the PAPI units sit, not at the middle of the runway.
      point: {
        x: layout.runway.x,
        z: layout.runway.z - layout.runway.length / 2 + 370,
      },
      ringLabel: "RUNWAY HOME",
      ringColor: "#f6b73c",
      objective: "Bring her home to the runway",
      sub: "Land slow and level. Repairs and fuel wait there.",
    };
  }
  if (plane.tank < 0.35) {
    return {
      kind: "lake",
      point: { x: layout.lake.x, z: layout.lake.z },
      ringLabel: `SCOOP: ${valleyForSortie(state.sortie).lake.toUpperCase()}`,
      ringColor: "#57c4ba",
      objective: plane.scooping ? "Scooping: hold her steady" : "Scoop water from the lake",
      sub: "Fly low over the ring, under 105 m, wings level.",
    };
  }
  const center = fireCenter(state.fireLine);
  return {
    kind: "fire",
    point: center,
    ringLabel: "DROP RING",
    ringColor: "#ff7a3c",
    objective: "Drop on the fire line",
    sub: state.stats.ringLead > 0
      ? `Wind ${Math.round(state.front.wind)} knots. Teal marker predicts the fall. Space drops.`
      : `${state.front.name}. Teal marker predicts the fall. Space drops.`,
  };
}

function updateObjective() {
  const target = currentTarget();
  state.targetKind = target.kind;
  state.targetPoint = target.point;
  const dx = target.point.x - state.plane.x;
  const dz = target.point.z - state.plane.z;
  const distance = Math.hypot(dx, dz);
  state.targetBearing = ((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360;
  state.objective = target.objective;
  state.objectiveSub = `${target.sub}  ${Math.round(distance)} m to target.`;
  return target;
}

function dropWater() {
  const plane = state.plane;
  if (state.mode !== "flying" || plane.tank <= 0.04 || plane.crashed) return;
  const litres = plane.tank * state.stats.tankLitres;
  const point = predictDropPoint(plane, state.front, state.stats);
  const outcome = applyWaterDrop(state.fireLine, point, litres, state.stats);
  state.waterCurtain = {
    x: point.x, z: point.z, at: state.time,
    fromX: plane.x, fromZ: plane.z, fromAlt: plane.alt,
  };
  plane.tank = 0;
  state.lastDropAt = state.time;
  audio.playDropWhoosh();
  if (outcome.darkened > 0) {
    state.dropsLanded++;
    state.score += outcome.darkened * 120 + Math.round(litres / 40);
    unlockFeat("first-drop");
    if (outcome.darkened >= 2) unlockFeat("two-cells");
    if (outcome.darkened >= 3) unlockFeat("three-cells");
    if (outcome.spotDarkened > 0) unlockFeat("spot-fire");
    if (state.front.id === "crosswind") unlockFeat("crosswind-drop");
    if (state.front.id === "smoke-column") unlockFeat("smoke-drop");
    const center = fireCenter(state.fireLine);
    if (Math.hypot(point.x - center.x, point.z - center.z) < 190) unlockFeat("ring-center");
    setTimeout(() => audio.playSplashOnFire(), 650);
    state.toast = `${outcome.darkened} fire cell${outcome.darkened > 1 ? "s" : ""} dark. Back to the lake.`;
    state.toastUntil = state.time + 3.5;
  } else {
    state.toast = "The drop missed the line. Watch the wind drift.";
    state.toastUntil = state.time + 3.5;
  }
  state.contained = containmentShare(state.fireLine, state.sortie);
  queueRadioCall(state.radio,
    radioDropResultCall(outcome.darkened, state.contained), state.time, 2, 6);
  audio.playRadioClick();
  if (state.contained >= state.sortie.contain) {
    finishSortie(true, `The ${valleyForSortie(state.sortie).name} line is contained. The ridge can breathe again.`);
  }
}

function handleAircraftEvents(events) {
  for (const event of events) {
    if (event.type === "tank-full") {
      unlockFeat("full-tank");
      unlockFeat("clean-scoop");
      if (state.time - state.lastDropAt < 45) unlockFeat("quick-turn");
      state.toast = "Tank full. Climb and turn for the fire line.";
      state.toastUntil = state.time + 3;
      audio.playRadioClick();
    }
    if (event.type === "stall-start" && state.time - state.stallAlarmAt > 3) {
      state.stallAlarmAt = state.time;
      audio.playStallAlarm();
    }
    if (event.type === "stall-recovered") unlockFeat("stall-recovery");
    if (event.type === "crashed") {
      audio.playCrashThud();
      finishSortie(false, "The bomber went down in the pines. The crew walked out. The fire did not wait.");
    }
    if (event.type === "landed") {
      if (state.plane.speed < 95) unlockFeat("soft-landing");
      if (state.plane.fuel < 0.1) unlockFeat("dry-run");
      state.plane.hull = clamp(state.plane.hull + 0.45, 0, 1);
      state.plane.fuel = 1;
      state.toast = "Repaired and refuelled. Throttle up to fly again.";
      state.toastUntil = state.time + 4;
      audio.playHangarBell();
    }
  }
}

function updateFlying(dt, controls) {
  const input = controls.readFlightInput();
  state.heat = heatAtAircraft(state.fireLine, state.plane);
  input.turbulenceFactor = state.heat;
  const events = stepAircraft(state.plane, input, state.layout, state.front, state.stats, dt, state.time);
  handleAircraftEvents(events);
  if (state.mode !== "flying") return;

  const spreadEvents = stepFireSpread(state.fireLine, state.sortie, state.front, dt, state.rng);
  for (const event of spreadEvents) {
    if (event.type === "spot") {
      state.toast = "Ember spot fire ahead of the line.";
      state.toastUntil = state.time + 3;
    }
  }
  if (applyHeatDamage(state.plane, state.heat, state.stats, dt)) unlockFeat("heat-kiss");
  if (state.plane.alt < 120 && state.heat > 0.3) unlockFeat("low-pass");

  // Tower radio: wind shifts move the real front, scoop guidance and
  // approach calls read the aircraft state, spread warnings read the
  // fire line. A fresh call clicks on the radio.
  const radioCall = updateRadioTower(state.radio, {
    plane: state.plane,
    layout: state.layout,
    front: state.front,
    fireLine: state.fireLine,
    sortie: state.sortie,
    targetKind: state.targetKind,
    lakeName: valleyForSortie(state.sortie).lake,
    time: state.time,
  }, dt, state.rng);
  if (radioCall) {
    audio.playRadioClick();
    statusLine.textContent = `Tower: ${radioCall}`;
  }

  state.clockLeft -= dt;
  state.contained = containmentShare(state.fireLine, state.sortie);
  if (state.plane.hull <= 0) {
    finishSortie(false, "Heat and smoke took the hull apart. She came down short of the lake.");
  } else if (state.clockLeft <= 0) {
    finishSortie(false, "The light ran out and the line was still burning. Tomorrow, again.");
  } else if (state.contained >= state.sortie.contain && state.dropsLanded > 0) {
    finishSortie(true, `The ${valleyForSortie(state.sortie).name} line is contained. The ridge can breathe again.`);
  }
  audio.updateEngine(state.plane.throttle, state.plane.speed, state.plane.scooping, true);
}

function updateHangar(dt, controls) {
  state.menuCooldown -= dt;
  if (state.menuCooldown > 0) return;
  const move = controls.readMenuMove();
  if (!move.up && !move.down && !move.left && !move.right) return;
  if (move.left || move.right) {
    state.focusList = state.focusList === "sorties" ? "refits" : "sorties";
  } else if (state.focusList === "sorties") {
    state.selectedSortie += move.down ? 1 : -1;
  } else {
    state.selectedRefit += move.down ? 1 : -1;
  }
  clampSelection(state);
  controls.consumeMenuKeys();
  state.menuCooldown = 0.16;
  audio.playRadioClick();
}

function confirmHangarChoice() {
  if (state.focusList === "sorties") {
    startSortie(state.selectedSortie);
    return;
  }
  const refit = REFITS[state.selectedRefit];
  if (state.fittedRefits.includes(refit.id)) {
    state.toast = `${refit.name} is already fitted.`;
  } else if (state.pay >= refit.cost) {
    state.pay -= refit.cost;
    state.fittedRefits.push(refit.id);
    state.toast = `${refit.name} fitted. ${refit.note}`;
    audio.playHangarBell();
    if (state.fittedRefits.length >= REFITS.length) unlockFeat("hangar-full");
  } else {
    state.toast = `Not enough pay for ${refit.name}. Fly a sortie first.`;
  }
  state.toastUntil = state.time + 3.5;
  statusLine.textContent = state.toast;
}

function handleAction(action) {
  audio.startOnFirstGesture();
  if (shot) return;
  if (action === "mute") {
    const muted = audio.toggleMute();
    state.toast = muted ? "Sound off." : "Sound on.";
    state.toastUntil = state.time + 2;
    return;
  }
  if (action === "throttle-up" && state.plane) state.plane.throttle = clamp(state.plane.throttle + 0.08, 0, 1);
  if (action === "throttle-down" && state.plane) state.plane.throttle = clamp(state.plane.throttle - 0.08, 0, 1);
  if (action === "switch-list" && state.mode === "hangar") {
    state.focusList = state.focusList === "sorties" ? "refits" : "sorties";
    audio.playRadioClick();
    return;
  }
  if (action === "pause") {
    if (state.mode === "flying") state.mode = "paused";
    else if (state.mode === "paused") state.mode = "flying";
    return;
  }
  if (action === "hangar" && state.mode !== "hangar") {
    state.mode = "hangar";
    audio.updateEngine(0, 0, false, false);
    return;
  }
  if (action === "restart" && state.mode !== "hangar") {
    startSortie(state.selectedSortie);
    return;
  }
  if (action === "confirm" || action === "drop-or-confirm") {
    if (state.mode === "hangar") confirmHangarChoice();
    else if (state.mode === "result") state.mode = "hangar";
    else if (state.mode === "flying" && action === "drop-or-confirm") dropWater();
    return;
  }
  if (action === "drop" && state.mode === "flying") dropWater();
}

const controls = new FlightControls(canvas, handleAction);

function drawFireGlow(ctx2, camera, width, height) {
  const center = fireCenter(state.fireLine);
  const point = camera.project(center.x, terrainHeight(state.layout, center.x, center.z) + 60, center.z);
  if (!point) return;
  const radius = clamp(230 * point.scale, 44, 300);
  const glow = ctx2.createRadialGradient(point.x, point.y, 10, point.x, point.y, radius);
  const strength = 0.1 + state.sortie.dusk * 0.2;
  glow.addColorStop(0, `rgba(255,122,44,${strength})`);
  glow.addColorStop(1, "rgba(255,122,44,0)");
  ctx2.fillStyle = glow;
  ctx2.beginPath();
  ctx2.arc(point.x, point.y, radius, 0, Math.PI * 2);
  ctx2.fill();
}

function drawToast(width, height) {
  if (!state.toast || state.time > state.toastUntil) return;
  ctx.font = "700 18px Georgia, serif";
  const w = ctx.measureText(state.toast).width + 40;
  ctx.fillStyle = "rgba(22,33,27,0.9)";
  ctx.beginPath();
  ctx.roundRect(width / 2 - w / 2, height - 64, w, 36, 9);
  ctx.fill();
  ctx.fillStyle = "#f4e9d4";
  ctx.textAlign = "center";
  ctx.fillText(state.toast, width / 2, height - 41);
}

function renderFlying(width, height) {
  const plane = state.plane;
  const camera = makeChaseCamera(plane, width, height);
  const dusk = state.sortie.dusk;
  drawSkyAndRidges(ctx, width, height, plane, dusk, state.time);
  drawGroundTiles(ctx, camera, state.layout, state.sortie, plane, dusk, state.time);
  drawHomeRunway(ctx, camera, state.layout, dusk, state.stats.nightVision > 0);
  drawPineForest(ctx, camera, state.layout, dusk);
  drawRunwayLights(ctx, camera, state.layout, dusk, state.stats.nightVision > 0);
  drawFireGlow(ctx, camera, width, height);
  drawFireLine(ctx, camera, state.layout, state.fireLine, state.front, dusk, state.time);

  const target = updateObjective();
  if (target.kind === "runway") {
    // No floating ring over the strip: the edge lights, threshold
    // stripes and PAPI units are the approach picture, with touchdown
    // brackets marking where the wheels should meet the runway.
    drawTouchdownBrackets(ctx, camera, state.layout, state.time);
  } else {
    drawTargetRing(ctx, camera, target.point, target.kind === "lake" ? 330 : 260,
      target.ringColor, target.ringLabel, state.time, state.layout);
  }
  if (target.kind === "fire") {
    const lakePoint = { x: state.layout.lake.x, z: state.layout.lake.z };
    drawTargetRing(ctx, camera, lakePoint, 330, "rgba(87,196,186,0.55)", "", state.time, state.layout);
  }

  drawScoopSpray(ctx, camera, plane, plane.scooping, state.time, width, height, dusk);
  drawWaterCurtain(ctx, camera, state.waterCurtain, state.time, state.layout,
    plane, width, height, dusk);
  // On a straight final the camera sits square behind the bomber: lined
  // up on the runway centreline, heading north down the strip, wings
  // level. That state gets the rear approach view of the aircraft.
  const headingOff = Math.abs(((plane.heading + Math.PI) % (Math.PI * 2)) - Math.PI);
  const onFinal = Math.abs(plane.x - state.layout.runway.x) < 220
    && plane.z < state.layout.runway.z + state.layout.runway.length / 2
    && headingOff < 0.22 && Math.abs(plane.roll) < 0.18;
  drawWaterBomber(ctx, width, height, plane, state.time, dusk, onFinal);

  // Predicted fall marker, projected on the ground ahead. Hidden while
  // a drop curtain is falling: the water itself shows where it lands.
  const curtainFalling = state.waterCurtain && state.time - state.waterCurtain.at < 2.2;
  if (plane.tank > 0.04 && !curtainFalling) {
    const predicted = predictDropPoint(plane, state.front, state.stats);
    const marker = camera.project(predicted.x,
      terrainHeight(state.layout, predicted.x, predicted.z) + 8, predicted.z);
    if (marker) {
      ctx.strokeStyle = "#57c4ba";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(marker.x, marker.y, 24, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(marker.x - 36, marker.y); ctx.lineTo(marker.x - 12, marker.y);
      ctx.moveTo(marker.x + 12, marker.y); ctx.lineTo(marker.x + 36, marker.y);
      ctx.moveTo(marker.x, marker.y - 36); ctx.lineTo(marker.x, marker.y - 12);
      ctx.moveTo(marker.x, marker.y + 12); ctx.lineTo(marker.x, marker.y + 36);
      ctx.stroke();
      ctx.font = "700 13px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#57c4ba";
      ctx.fillText("DROP", marker.x, marker.y - 44);
    }
  }

  drawFlightHud(ctx, width, height, state);
  drawTowerCall(ctx, width, state.radio, state.time);
  drawToast(width, height);
  if (state.mode === "paused") drawPauseOverlay(ctx, width, height, state);
  if (state.mode === "result") drawSortieResult(ctx, width, height, state);
}

function render(width, height) {
  if (state.mode === "hangar") {
    drawHangarScreen(ctx, width, height, state);
    drawToast(width, height);
  } else {
    renderFlying(width, height);
  }
}

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function applyShotPose() {
  const { pose } = shot;
  state.time = pose.time;
  state.selectedSortie = pose.sortieIndex;
  state.completed = SORTIES.slice(0, 4).map((s) => s.id);
  state.fittedRefits = ["big-tank", "fast-scoop", "radio-tower"];
  state.feats = ["first-drop", "clean-scoop", "ring-center", "two-cells"];
  state.pay = 640;
  state.focusList = "sorties";
  state.selectedRefit = 4;
  startSortie(pose.sortieIndex);
  pose.place(state.layout, state.plane);
  // Show a line already partly contained, as mid-sortie play looks.
  const lit = burningCells(state.fireLine);
  const darkenCount = shot.name === "night" ? Math.floor(lit.length * 0.55) : Math.floor(lit.length * 0.3);
  lit.slice(0, darkenCount).forEach((cell) => { cell.intensity = 0; cell.wet = 1; });
  state.contained = containmentShare(state.fireLine, state.sortie);
  state.score = shot.name === "cover" ? 1480 : 960;
  state.dropsLanded = 3;
  state.clockLeft = state.sortie.clock - 96;
  state.stats = applyRefits(state.fittedRefits);
  state.heat = heatAtAircraft(state.fireLine, state.plane);
  // Each pose carries the tower call that moment of play would carry,
  // and the cover pose freezes the drop curtain mid-fall to the ring.
  state.radio = makeRadioTower();
  if (shot.name === "cover") {
    const center = fireCenter(state.fireLine);
    state.waterCurtain = {
      x: center.x - 90, z: center.z, at: state.time - 0.55,
      fromX: state.plane.x, fromZ: state.plane.z, fromAlt: state.plane.alt,
    };
    queueRadioCall(state.radio,
      `Wind shift. ${radioWindCall(state.front)}`, state.time, 3, 30);
  } else if (shot.name === "scoop") {
    queueRadioCall(state.radio,
      radioScoopGuidance(state.plane, state.layout, valleyForSortie(state.sortie).lake),
      state.time, 2, 30);
  } else if (shot.name === "night") {
    queueRadioCall(state.radio,
      radioApproachCall(state.plane, state.layout), state.time, 2, 30);
  }
  if (pose.mode === "hangar") state.mode = "hangar";
  state.toast = "";
  state.toastUntil = 0;
}

if (shot) {
  applyShotPose();
  render(window.innerWidth, window.innerHeight);
} else {
  let lastTimestamp = performance.now();
  function frame(timestamp) {
    const dt = clamp((timestamp - lastTimestamp) / 1000, 0, 0.05);
    lastTimestamp = timestamp;
    state.time += dt;
    if (state.mode === "flying") updateFlying(dt, controls);
    else if (state.mode === "hangar") updateHangar(dt, controls);
    render(window.innerWidth, window.innerHeight);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
canvas.focus();
