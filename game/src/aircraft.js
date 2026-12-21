// Emberline aircraft: the flight model (throttle, pitch, roll, stall, wind
// drift, smoke turbulence, fuel, heat) and the chase view drawing of the
// water bomber itself, big in frame with its tank level showing.

import { clamp, isOverLake, isOverRunway, terrainHeight } from "./world.js";

export function makeAircraft(layout) {
  return {
    x: layout.lake.x - 60,
    z: layout.lake.z - 1900,
    alt: 430,
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: 118,
    throttle: 0.72,
    fuel: 1,
    hull: 1,
    tank: 0,
    stalled: false,
    scooping: false,
    landed: false,
    crashed: false,
  };
}

export function stepAircraft(plane, input, layout, front, stats, dt, time) {
  const events = [];
  if (plane.crashed) return events;

  plane.throttle = clamp(plane.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const targetRoll = clamp(input.roll, -1, 1) * 0.92;
  const targetPitch = clamp(input.pitch, -1, 1) * 0.42;
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 3.4);
  plane.pitch += (targetPitch - plane.pitch) * Math.min(1, dt * 2.6);

  // Smoke turbulence shakes pitch and roll near the column.
  const turbulence = front.turbulence * input.turbulenceFactor;
  if (turbulence > 0.05) {
    plane.roll += Math.sin(time * 7.3) * 0.16 * turbulence * dt * 4;
    plane.pitch += Math.cos(time * 9.1) * 0.07 * turbulence * dt * 4;
  }

  const tankWeight = plane.tank * 0.16;
  const thrustAccel = (plane.throttle * 46 * stats.thrust) - 19 - tankWeight * 30;
  plane.speed = clamp(
    plane.speed + (thrustAccel - plane.pitch * 58 - Math.abs(plane.roll) * 7) * dt,
    38, 196,
  );

  const wasStalled = plane.stalled;
  plane.stalled = plane.speed < stats.stallSpeed;
  if (plane.stalled && !wasStalled) events.push({ type: "stall-start" });
  if (!plane.stalled && wasStalled) events.push({ type: "stall-recovered" });

  const turnAuthority = clamp(plane.speed / 120, 0.35, 1.25) * stats.turnRate;
  plane.heading += plane.roll * 0.62 * turnAuthority * dt;

  const climb = plane.pitch * plane.speed * 1.35
    - (plane.stalled ? 95 : 0)
    - tankWeight * 42
    + (plane.throttle - 0.55) * 26;
  plane.alt += climb * dt;

  const metresPerSecond = plane.speed * 0.514;
  plane.x += Math.sin(plane.heading) * metresPerSecond * dt + front.wind * 0.32 * dt;
  plane.z += Math.cos(plane.heading) * metresPerSecond * dt;
  plane.x = clamp(plane.x, -3400, 3400);
  plane.z = clamp(plane.z, -3400, 3400);

  plane.fuel = clamp(plane.fuel - dt / (stats.fuelMinutes * 60) * (0.45 + plane.throttle), 0, 1);
  if (plane.fuel <= 0) {
    plane.throttle = 0;
    events.push({ type: "fuel-empty" });
  }

  // Scoop: low and steady over the lake fills the tank, probes down.
  const overLake = isOverLake(layout, plane.x, plane.z);
  plane.scooping = overLake && plane.alt < 105 && plane.speed > 72 && plane.speed < 150
    && Math.abs(plane.roll) < 0.42 && plane.tank < 1;
  if (plane.scooping) {
    const before = plane.tank;
    plane.tank = clamp(plane.tank + dt * 0.24 * stats.scoopRate, 0, 1);
    plane.speed = clamp(plane.speed - dt * 4.5, 60, 196);
    if (before < 1 && plane.tank >= 1) events.push({ type: "tank-full" });
  }

  const ground = terrainHeight(layout, plane.x, plane.z);
  const overRunway = isOverRunway(layout, plane.x, plane.z);
  if (plane.alt <= ground + 14) {
    if (overRunway && plane.speed < 118 && Math.abs(plane.roll) < 0.3) {
      plane.alt = ground + 14;
      plane.landed = true;
      plane.speed = Math.max(0, plane.speed - dt * 34);
      if (plane.speed < 6) events.push({ type: "landed" });
    } else if (overLake && plane.speed >= 72 && plane.alt > 30) {
      plane.alt = Math.max(plane.alt, 52);
    } else {
      plane.crashed = true;
      events.push({ type: "crashed" });
    }
  } else if (plane.alt > ground + 60) {
    plane.landed = false;
  }
  plane.alt = clamp(plane.alt, 20, 1650);
  return events;
}

export function applyHeatDamage(plane, heat, stats, dt) {
  if (heat <= 0.25) return false;
  const damage = (heat - 0.25) * 0.055 * (1 - stats.heatResist) * dt * 8;
  plane.hull = clamp(plane.hull - damage, 0, 1);
  return damage > 0;
}

// Where the bomber sits on screen. It flies low and off centre so the fire
// ring, the lake and the runway stay visible ahead of it, and at dusk it
// shifts left and shrinks to leave the lit runway clear on the right.
export function planeScreenAnchor(width, height, plane, dusk) {
  const night = dusk >= 0.65;
  return {
    cx: width * (night ? 0.365 : 0.465) + plane.roll * -22,
    cy: height * (night ? 0.762 : 0.768) + plane.pitch * 34,
    scale: (Math.min(width, height) / 1060) * (night ? 0.87 : 1),
  };
}

// The bomber in a banked three-quarter chase view: camera behind and to the
// left of the aircraft, nose up and away, tail nearer and lower. The near
// wing sweeps long toward the lower left, the far wing foreshortens up to
// the right, and the hull carries a lit top, a shaded belly side, cockpit
// glass and the tank window, so it reads as a solid aircraft with depth
// rather than a flat top-down shape.
export function drawWaterBomber(ctx, width, height, plane, time, dusk, onFinal = false) {
  if (onFinal) {
    drawBomberOnFinal(ctx, width, height, plane, time, dusk);
    return;
  }
  const { cx, cy, scale } = planeScreenAnchor(width, height, plane, dusk);
  const yellow = dusk > 0.6 ? "#e0a212" : "#f6bc0a";
  const yellowLight = dusk > 0.6 ? "#f2c14e" : "#ffd94a";
  const yellowDark = dusk > 0.6 ? "#9a6d0a" : "#c98f04";
  const belly = dusk > 0.6 ? "#6e4e08" : "#8a5f08";
  const red = "#c93a12";
  const ink = "#22302a";

  // Aircraft shadow thrown onto the terrain below and to the right, shaped
  // like the wing plan so the altitude reads at a glance.
  ctx.save();
  ctx.translate(cx + 196 * scale, cy + 142 * scale);
  ctx.rotate(plane.roll * 0.5 - 0.1);
  ctx.scale(scale, scale * 0.34);
  ctx.fillStyle = dusk > 0.6 ? "rgba(6,10,14,0.5)" : "rgba(10,22,12,0.48)";
  ctx.beginPath();
  ctx.moveTo(-330, 30); ctx.lineTo(-40, -46); ctx.lineTo(258, -150);
  ctx.lineTo(268, -118); ctx.lineTo(30, 18); ctx.lineTo(66, 96);
  ctx.lineTo(30, 112); ctx.lineTo(-6, 34); ctx.lineTo(-306, 82);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.82);
  ctx.scale(scale, scale * (1 - plane.pitch * 0.22));

  const poly = (points, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fill();
  };

  // Far wing first, foreshortened and a shade darker, red tip, small pontoon.
  const farWing = ctx.createLinearGradient(0, -60, 260, -170);
  farWing.addColorStop(0, yellow);
  farWing.addColorStop(1, yellowDark);
  poly([[-8, -78], [198, -128], [190, -98], [30, -38]], farWing);
  poly([[152, -116], [198, -128], [190, -98], [146, -88]], red);
  ctx.strokeStyle = "rgba(90,60,10,0.5)";
  ctx.lineWidth = 2.5;
  for (const t of [0.32, 0.58, 0.8]) {
    ctx.beginPath();
    ctx.moveTo(-8 + 226 * t, -80 - 60 * t);
    ctx.lineTo(30 + 178 * t, -38 - 70 * t);
    ctx.stroke();
  }
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(152, -86); ctx.lineTo(162, -50); ctx.stroke();
  ctx.fillStyle = yellowDark;
  ctx.beginPath(); ctx.ellipse(166, -32, 13, 27, 0.35, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = red;
  ctx.beginPath(); ctx.ellipse(160, -48, 13, 9, 0.35, Math.PI, Math.PI * 2); ctx.fill();

  // Far engine and its prop disc, seen edge-on at an angle.
  drawEngine(ctx, 98, -92, 0.78, -0.42, time, plane.throttle, yellowDark, red, ink, dusk);

  // Tailplane behind the hull and the tall red fin with the fleet number.
  poly([[-46, 92], [30, 60], [112, 26], [122, 48], [44, 86], [-24, 116]], yellowDark);
  poly([[56, 66], [98, -24], [120, -14], [104, 60]], red);
  ctx.fillStyle = "#f4e9d4";
  ctx.font = "700 24px Georgia, serif";
  ctx.textAlign = "center";
  ctx.save();
  ctx.translate(94, 30);
  ctx.rotate(0.1);
  ctx.fillText("7", 0, 0);
  ctx.restore();

  // Boat hull: nose away at upper left, tail near at lower right. The
  // gradient runs from the lit spine down the shaded side to the belly.
  const hull = ctx.createLinearGradient(-70, -130, 80, 100);
  hull.addColorStop(0, yellowLight);
  hull.addColorStop(0.42, yellow);
  hull.addColorStop(0.78, yellowDark);
  hull.addColorStop(1, belly);
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(-96, -118);
  ctx.quadraticCurveTo(-104, -146, -68, -154);
  ctx.quadraticCurveTo(14, -112, 62, -14);
  ctx.quadraticCurveTo(88, 40, 70, 84);
  ctx.quadraticCurveTo(58, 108, 24, 104);
  ctx.quadraticCurveTo(-26, 70, -62, -10);
  ctx.quadraticCurveTo(-88, -60, -96, -118);
  ctx.closePath();
  ctx.fill();
  // Shaded belly side and a bright spine highlight sell the round hull.
  ctx.fillStyle = "rgba(94,58,6,0.42)";
  ctx.beginPath();
  ctx.moveTo(-62, -10);
  ctx.quadraticCurveTo(-26, 70, 24, 104);
  ctx.quadraticCurveTo(58, 108, 70, 84);
  ctx.quadraticCurveTo(44, 94, 2, 60);
  ctx.quadraticCurveTo(-38, 20, -52, -28);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,240,190,0.75)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-76, -142);
  ctx.quadraticCurveTo(6, -106, 52, -20);
  ctx.stroke();
  // Red cheatline running the length of the side.
  ctx.strokeStyle = red;
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(-80, -96);
  ctx.quadraticCurveTo(-12, -52, 48, 30);
  ctx.stroke();

  // Cockpit glass wrapped at the nose, lit from inside at dusk.
  ctx.save();
  ctx.translate(-62, -116);
  ctx.rotate(-0.62);
  ctx.fillStyle = dusk > 0.6 ? "#ffd98a" : "#9fd4cc";
  ctx.beginPath(); ctx.ellipse(0, 0, 31, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(34,48,42,0.55)";
  ctx.beginPath(); ctx.ellipse(9, 3, 20, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.ellipse(0, 0, 31, 15, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4, -17); ctx.lineTo(-4, 17); ctx.stroke();
  ctx.restore();
  // Cabin windows down the side.
  ctx.fillStyle = dusk > 0.6 ? "rgba(255,217,138,0.95)" : "rgba(34,64,60,0.85)";
  for (const [wx, wy] of [[-26, -82], [-8, -54], [8, -26]]) {
    ctx.beginPath(); ctx.ellipse(wx, wy, 8, 6, -0.6, 0, Math.PI * 2); ctx.fill();
  }

  // Water tank window on the hull side, level showing.
  ctx.save();
  ctx.translate(16, 40);
  ctx.rotate(-0.58);
  ctx.fillStyle = "#22302a";
  ctx.beginPath(); ctx.roundRect(-27, -34, 54, 68, 10); ctx.fill();
  const tankLevel = clamp(plane.tank, 0, 1);
  if (tankLevel > 0.01) {
    ctx.save();
    ctx.beginPath(); ctx.roundRect(-23, -30, 46, 60, 8); ctx.clip();
    ctx.fillStyle = "#3fa7a0";
    ctx.fillRect(-23, 30 - 60 * tankLevel, 46, 60 * tankLevel);
    ctx.fillStyle = "rgba(230,248,244,0.9)";
    ctx.fillRect(-23, 30 - 60 * tankLevel, 46, 4);
    ctx.restore();
  }
  ctx.strokeStyle = "#f4e9d4";
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(-27, -34, 54, 68, 10); ctx.stroke();
  ctx.fillStyle = "#f4e9d4";
  ctx.font = "700 13px Georgia, serif";
  ctx.fillText("TANK", 0, -42);
  ctx.restore();

  // Near wing last, long toward the lower left with a dark underside edge,
  // panel lines and a red tip. This is the foreground depth cue.
  poly([[-30, -22], [-316, 34], [-302, 68], [34, 18]], belly);
  const nearWing = ctx.createLinearGradient(30, -40, -340, 80);
  nearWing.addColorStop(0, yellowLight);
  nearWing.addColorStop(0.55, yellow);
  nearWing.addColorStop(1, yellowDark);
  poly([[-30, -40], [-316, 18], [-302, 52], [34, 0]], nearWing);
  poly([[-244, 4], [-316, 18], [-302, 52], [-232, 38]], red);
  ctx.strokeStyle = "rgba(90,60,10,0.55)";
  ctx.lineWidth = 2.5;
  for (const t of [0.24, 0.46, 0.68, 0.86]) {
    ctx.beginPath();
    ctx.moveTo(-30 - 286 * t, -40 + 58 * t);
    ctx.lineTo(34 - 336 * t, 0 + 52 * t);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(90,60,10,0.4)";
  ctx.beginPath();
  ctx.moveTo(-44, -22);
  ctx.lineTo(-302, 40);
  ctx.stroke();

  // Near engine, prop disc and pontoon, all larger than their far twins.
  drawEngine(ctx, -142, -12, 1.12, 0.3, time, plane.throttle, yellowDark, red, ink, dusk);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-228, 38); ctx.lineTo(-238, 74); ctx.stroke();
  ctx.fillStyle = yellow;
  ctx.beginPath(); ctx.ellipse(-242, 100, 19, 38, 0.32, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(94,58,6,0.4)";
  ctx.beginPath(); ctx.ellipse(-232, 108, 11, 30, 0.32, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = red;
  ctx.beginPath(); ctx.ellipse(-250, 78, 18, 12, 0.32, Math.PI, Math.PI * 2); ctx.fill();

  // Navigation lights: red on the near tip, green on the far tip, white
  // at the tail, all glowing harder as dusk deepens.
  const lampAlpha = 0.4 + dusk * 0.6;
  const lamp = (x, y, color) => {
    ctx.fillStyle = color.replace("A", String(lampAlpha * 0.32));
    ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color.replace("A", String(lampAlpha));
    ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
  };
  lamp(-310, 34, "rgba(255,70,50,A)");
  lamp(194, -112, "rgba(90,255,150,A)");
  lamp(52, 98, "rgba(255,240,200,A)");

  ctx.restore();
}

// The bomber seen square from behind on final approach: small, centred
// low in the frame, wings level and symmetric, so the lit runway ahead
// stays the subject. Red nav light on the left tip, green on the right,
// the way they read from behind. The tail fin and stabiliser are nearest
// the camera, the main wing and prop discs sit beyond them.
function drawBomberOnFinal(ctx, width, height, plane, time, dusk) {
  const cx = width / 2;
  const cy = height * 0.748 + plane.pitch * 30;
  const s = (Math.min(width, height) / 720) * 1.16;
  const yellow = dusk > 0.6 ? "#e0a212" : "#f6bc0a";
  const yellowLight = dusk > 0.6 ? "#f2c14e" : "#ffd94a";
  const yellowDark = dusk > 0.6 ? "#9a6d0a" : "#c98f04";
  const red = "#c93a12";
  const ink = "#22302a";

  // Ground shadow directly under the airframe on the approach path.
  ctx.fillStyle = dusk > 0.6 ? "rgba(6,10,14,0.42)" : "rgba(10,22,12,0.4)";
  ctx.beginPath();
  ctx.ellipse(cx + 26 * s, cy + 66 * s, 168 * s, 17 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.7);
  ctx.scale(s, s);
  const poly = (points, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fill();
  };

  // Main wing beyond the tail, slight dihedral, red tips, dark underside
  // edge along the trailing side.
  const wing = ctx.createLinearGradient(-190, 0, 190, 0);
  wing.addColorStop(0, yellowDark);
  wing.addColorStop(0.5, yellowLight);
  wing.addColorStop(1, yellowDark);
  poly([[-188, -26], [-30, -14], [30, -14], [188, -26], [188, -8], [30, 6], [-30, 6], [-188, -8]], wing);
  poly([[-188, -26], [-146, -23], [-146, -6], [-188, -8]], red);
  poly([[146, -23], [188, -26], [188, -8], [146, -6]], red);
  ctx.fillStyle = "rgba(94,58,6,0.55)";
  ctx.fillRect(-188, 2, 376, 5);
  // Wing panel lines running out from the hull.
  ctx.strokeStyle = "rgba(90,60,10,0.45)";
  ctx.lineWidth = 2;
  for (const px of [-128, -58, 58, 128]) {
    ctx.beginPath();
    ctx.moveTo(px, -16 - Math.abs(px) * 0.05);
    ctx.lineTo(px, 4);
    ctx.stroke();
  }
  // Pontoons hanging under the outer wing on short struts.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(side * 138, 2);
    ctx.lineTo(side * 142, 26);
    ctx.stroke();
    ctx.fillStyle = yellow;
    ctx.beginPath();
    ctx.ellipse(side * 143, 38, 11, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.ellipse(side * 143, 27, 11, 7, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }

  // Twin engines: prop discs face the camera as translucent circles with
  // turning blades, nacelles dark against the wing.
  for (const side of [-1, 1]) {
    const ex = side * 84;
    const ey = -12;
    ctx.fillStyle = "rgba(244,233,212,0.12)";
    ctx.beginPath(); ctx.arc(ex, ey, 41, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(244,233,212,0.42)";
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(ex, ey, 41, 0, Math.PI * 2); ctx.stroke();
    const propAngle = time * (14 + plane.throttle * 26) * side;
    ctx.strokeStyle = "rgba(30,34,36,0.75)";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    for (let blade = 0; blade < 3; blade++) {
      const angle = propAngle + (blade * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex + Math.cos(angle) * 38, ey + Math.sin(angle) * 38);
      ctx.stroke();
    }
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.ellipse(ex, ey, 19, 24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = yellowDark;
    ctx.beginPath(); ctx.ellipse(ex, ey + 7, 15, 17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = dusk > 0.6 ? "#ffd98a" : red;
    ctx.beginPath(); ctx.arc(ex, ey, 7, 0, Math.PI * 2); ctx.fill();
  }

  // Boat hull from behind: lit spine, shaded sides, keel step at the
  // bottom, red cheatline ends wrapping around the tail cone.
  const hull = ctx.createLinearGradient(-40, 0, 40, 0);
  hull.addColorStop(0, yellowDark);
  hull.addColorStop(0.5, yellowLight);
  hull.addColorStop(1, yellowDark);
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(-34, -34);
  ctx.quadraticCurveTo(0, -48, 34, -34);
  ctx.quadraticCurveTo(42, 4, 26, 34);
  ctx.quadraticCurveTo(12, 50, 0, 50);
  ctx.quadraticCurveTo(-12, 50, -26, 34);
  ctx.quadraticCurveTo(-42, 4, -34, -34);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(94,58,6,0.4)";
  ctx.beginPath();
  ctx.moveTo(-26, 34);
  ctx.quadraticCurveTo(-12, 50, 0, 50);
  ctx.quadraticCurveTo(12, 50, 26, 34);
  ctx.quadraticCurveTo(0, 40, -26, 34);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = red;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-38, -2);
  ctx.quadraticCurveTo(0, 10, 38, -2);
  ctx.stroke();
  // Cockpit roof glass peeking over the spine, lit at dusk.
  ctx.fillStyle = dusk > 0.6 ? "#ffd98a" : "#9fd4cc";
  ctx.beginPath(); ctx.ellipse(0, -40, 17, 9, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(0, -40, 17, 9, 0, Math.PI, Math.PI * 2); ctx.stroke();

  // Tailplane nearest the camera, then the tall red fin with the fleet
  // number standing over the centreline.
  poly([[-98, -30], [-24, -40], [24, -40], [98, -30], [98, -18], [-98, -18]], yellow);
  poly([[-98, -30], [-72, -33], [-72, -18], [-98, -18]], red);
  poly([[72, -33], [98, -30], [98, -18], [72, -18]], red);
  poly([[-15, -38], [-11, -96], [7, -104], [15, -38]], red);
  ctx.fillStyle = "rgba(94,20,6,0.45)";
  poly([[2, -40], [7, -104], [15, -38]], "rgba(94,20,6,0.45)");
  ctx.fillStyle = "#f4e9d4";
  ctx.font = "700 21px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("7", -1, -58);

  // Navigation lights: red left, green right, white at the tail cone.
  const lampAlpha = 0.45 + dusk * 0.55;
  const lamp = (x, y, color) => {
    ctx.fillStyle = color.replace("A", String(lampAlpha * 0.3));
    ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color.replace("A", String(lampAlpha));
    ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2); ctx.fill();
  };
  lamp(-188, -17, "rgba(255,70,50,A)");
  lamp(188, -17, "rgba(90,255,150,A)");
  lamp(0, 44, "rgba(255,240,200,A)");

  ctx.restore();
}

function drawEngine(ctx, ex, ey, size, tilt, time, throttle, yellowDark, red, ink, dusk) {
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(tilt);
  ctx.scale(size, size);
  // Prop disc as a tall ellipse: the blade circle seen at an angle.
  ctx.fillStyle = "rgba(244,233,212,0.13)";
  ctx.beginPath(); ctx.ellipse(0, 0, 21, 66, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(244,233,212,0.4)";
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(0, 0, 21, 66, 0, 0, Math.PI * 2); ctx.stroke();
  const propAngle = time * (14 + throttle * 26);
  ctx.strokeStyle = "rgba(30,34,36,0.8)";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  for (let blade = 0; blade < 3; blade++) {
    const angle = propAngle + (blade * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(angle) * 19, Math.sin(angle) * 62);
    ctx.stroke();
  }
  ctx.fillStyle = ink;
  ctx.beginPath(); ctx.ellipse(0, 0, 27, 21, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = yellowDark;
  ctx.beginPath(); ctx.ellipse(4, 5, 22, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = dusk > 0.6 ? "#ffd98a" : red;
  ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
