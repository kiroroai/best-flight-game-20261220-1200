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

// The bomber from behind and slightly above: high wing, twin propellers,
// boat hull with a visible water tank, wingtip pontoons, red tail band.
// Sized to fill the lower centre of the frame so the aircraft is unmistakable
// even in a shrunken contact sheet.
export function drawWaterBomber(ctx, width, height, plane, time, dusk) {
  const cx = width / 2 + plane.roll * -34;
  const cy = height * 0.72 + plane.pitch * 42;
  const scale = Math.min(width, height) / 700;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.52);
  ctx.scale(scale, scale);

  // Soft shadow blob under the aircraft sells the altitude.
  ctx.fillStyle = "rgba(18,26,20,0.28)";
  ctx.beginPath();
  ctx.ellipse(0, 118, 210, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  const yellow = dusk > 0.6 ? "#d99a10" : "#f2b705";
  const yellowDark = dusk > 0.6 ? "#a8740c" : "#c98f04";
  const red = "#c93a12";
  const ink = "#22302a";

  // Tailplane and fin, behind the wing.
  ctx.fillStyle = yellowDark;
  ctx.beginPath();
  ctx.moveTo(-118, 34); ctx.lineTo(118, 34); ctx.lineTo(96, 58); ctx.lineTo(-96, 58);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-14, 44); ctx.lineTo(0, -64); ctx.lineTo(16, 44);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#f4e9d4";
  ctx.font = "700 21px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("7", 1, 6);

  // Main wing, one long high wing with red tips.
  ctx.fillStyle = yellow;
  ctx.beginPath();
  ctx.moveTo(-318, -34); ctx.lineTo(-58, -58); ctx.lineTo(58, -58); ctx.lineTo(318, -34);
  ctx.lineTo(306, -8); ctx.lineTo(52, -26); ctx.lineTo(-52, -26); ctx.lineTo(-306, -8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-318, -34); ctx.lineTo(-262, -41); ctx.lineTo(-254, -14); ctx.lineTo(-306, -8);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(318, -34); ctx.lineTo(262, -41); ctx.lineTo(254, -14); ctx.lineTo(306, -8);
  ctx.closePath(); ctx.fill();
  // Panel lines and aileron hinges.
  ctx.strokeStyle = "rgba(90,60,10,0.55)";
  ctx.lineWidth = 2;
  for (const x of [-210, -130, 130, 210]) {
    ctx.beginPath(); ctx.moveTo(x, -44 + Math.abs(x) * 0.03); ctx.lineTo(x, -16); ctx.stroke();
  }

  // Engine nacelles and spinning propellers.
  for (const side of [-1, 1]) {
    const ex = side * 128;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(ex, -34, 30, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = yellowDark;
    ctx.beginPath();
    ctx.ellipse(ex, -28, 26, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    const propAngle = time * (14 + plane.throttle * 26) * side;
    ctx.strokeStyle = "rgba(30,34,36,0.75)";
    ctx.lineWidth = 7;
    for (let blade = 0; blade < 3; blade++) {
      const angle = propAngle + (blade * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(ex, -34);
      ctx.lineTo(ex + Math.cos(angle) * 62, -34 + Math.sin(angle) * 62);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(244,233,212,0.28)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ex, -34, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.arc(ex, -34, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Boat hull fuselage, seen from behind and above.
  const hull = ctx.createLinearGradient(0, -70, 0, 96);
  hull.addColorStop(0, yellow);
  hull.addColorStop(0.6, yellowDark);
  hull.addColorStop(1, "#8a5f08");
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(-52, -52);
  ctx.quadraticCurveTo(-64, 10, -44, 66);
  ctx.quadraticCurveTo(-24, 96, 0, 98);
  ctx.quadraticCurveTo(24, 96, 44, 66);
  ctx.quadraticCurveTo(64, 10, 52, -52);
  ctx.quadraticCurveTo(0, -72, -52, -52);
  ctx.closePath(); ctx.fill();

  // Cockpit glass at the front of the hull.
  ctx.fillStyle = dusk > 0.6 ? "#ffd98a" : "#bfe0da";
  ctx.beginPath();
  ctx.ellipse(0, -46, 34, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -63); ctx.lineTo(0, -29); ctx.stroke();

  // Red cheatline and the water tank window with its level.
  ctx.fillStyle = red;
  ctx.fillRect(-50, 2, 100, 13);
  ctx.fillStyle = "#22302a";
  ctx.beginPath();
  ctx.roundRect(-30, 26, 60, 52, 9);
  ctx.fill();
  const tankLevel = clamp(plane.tank, 0, 1);
  if (tankLevel > 0.01) {
    ctx.fillStyle = "#3fa7a0";
    const fillHeight = 46 * tankLevel;
    ctx.beginPath();
    ctx.roundRect(-26, 74 - fillHeight, 52, fillHeight, 6);
    ctx.fill();
    ctx.fillStyle = "rgba(230,248,244,0.85)";
    ctx.fillRect(-26, 74 - fillHeight, 52, 4);
  }
  ctx.strokeStyle = "#f4e9d4";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-30, 26, 60, 52, 9);
  ctx.stroke();
  ctx.fillStyle = "#f4e9d4";
  ctx.font = "700 15px Georgia, serif";
  ctx.fillText("TANK", 0, 20);

  // Wingtip pontoons on struts.
  for (const side of [-1, 1]) {
    const px = side * 238;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(px, -16); ctx.lineTo(px, 34); ctx.stroke();
    ctx.fillStyle = yellowDark;
    ctx.beginPath();
    ctx.ellipse(px, 48, 17, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.ellipse(px, 30, 17, 10, 0, 0, Math.PI);
    ctx.fill();
  }

  // Navigation lights, lit at dusk.
  const lampAlpha = 0.35 + dusk * 0.65;
  ctx.fillStyle = `rgba(255,70,50,${lampAlpha})`;
  ctx.beginPath(); ctx.arc(-312, -22, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(90,255,150,${lampAlpha})`;
  ctx.beginPath(); ctx.arc(312, -22, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(255,240,200,${lampAlpha})`;
  ctx.beginPath(); ctx.arc(0, 96, 6, 0, Math.PI * 2); ctx.fill();

  ctx.restore();
}
