// Emberline fire line: burning cells along the ridge, spread on a clock,
// ember spot fires in a storm front, smoke columns, and the water drop that
// darkens cells. The drop point is predicted from speed, altitude and wind,
// so a good pilot aims the ring, not the flames.

import { planeScreenAnchor } from "./aircraft.js";
import { clamp, seededRandom, terrainHeight } from "./world.js";

export function makeFireLine(layout, sortie) {
  const cells = [];
  const total = 30;
  for (let i = 0; i < total; i++) {
    const t = i / (total - 1) - 0.5;
    const x = layout.fire.x + Math.cos(layout.fire.angle) * t * layout.fire.length;
    const z = layout.fire.z + Math.sin(layout.fire.angle) * t * layout.fire.length
      + Math.sin(i * 1.35) * 46;
    const lit = Math.abs(i - (total - 1) / 2) < sortie.fireCells / 2;
    cells.push({
      x, z, index: i,
      intensity: lit ? 0.65 + ((i * 37) % 10) / 28 : 0,
      wet: 0,
      spot: false,
    });
  }
  return { cells, spreadTimer: sortie.spread, emberTimer: 9, totalLit: sortie.fireCells };
}

export function burningCells(fireLine) {
  return fireLine.cells.filter((cell) => cell.intensity > 0.04);
}

export function containmentShare(fireLine, sortie) {
  const dark = sortie.fireCells - burningCells(fireLine).length;
  return clamp(dark / sortie.fireCells, 0, 1);
}

export function fireCenter(fireLine) {
  const burning = burningCells(fireLine);
  if (!burning.length) return { x: 0, z: 0 };
  return {
    x: burning.reduce((sum, cell) => sum + cell.x, 0) / burning.length,
    z: burning.reduce((sum, cell) => sum + cell.z, 0) / burning.length,
  };
}

export function stepFireSpread(fireLine, sortie, front, dt, rng) {
  const events = [];
  fireLine.spreadTimer -= dt;
  if (fireLine.spreadTimer <= 0) {
    fireLine.spreadTimer = sortie.spread;
    const burning = burningCells(fireLine);
    for (const cell of burning) {
      cell.intensity = clamp(cell.intensity + 0.08, 0, 1);
      for (const offset of [-1, 1]) {
        const neighbour = fireLine.cells[cell.index + offset];
        if (neighbour && neighbour.intensity <= 0.04 && neighbour.wet <= 0 && rng() < 0.42) {
          neighbour.intensity = 0.45;
          events.push({ type: "spread", cell: neighbour });
        }
      }
    }
    for (const cell of fireLine.cells) cell.wet = Math.max(0, cell.wet - 0.25);
  }
  if (front.emberRate > 0) {
    fireLine.emberTimer -= dt;
    if (fireLine.emberTimer <= 0) {
      fireLine.emberTimer = 14 / front.emberRate;
      const dark = fireLine.cells.filter((cell) => cell.intensity <= 0.04 && cell.wet <= 0);
      if (dark.length && burningCells(fireLine).length) {
        const cell = dark[Math.floor(rng() * dark.length)];
        cell.intensity = 0.5;
        cell.spot = true;
        events.push({ type: "spot", cell });
      }
    }
  }
  return events;
}

export function predictDropPoint(plane, front, stats) {
  const fallTime = Math.sqrt(Math.max(0, plane.alt - 120)) / 9;
  const lead = plane.speed * 0.514 * fallTime * 0.82;
  const drift = front.wind * fallTime * 1.7;
  return {
    x: plane.x + Math.sin(plane.heading) * lead + drift,
    z: plane.z + Math.cos(plane.heading) * lead,
    fallTime,
    lead,
    drift,
  };
}

export function applyWaterDrop(fireLine, dropPoint, litres, stats) {
  const radius = 150 + litres / 28;
  let darkened = 0;
  let spotDarkened = 0;
  for (const cell of fireLine.cells) {
    const dist = Math.hypot(cell.x - dropPoint.x, cell.z - dropPoint.z);
    if (dist > radius) continue;
    const power = (1 - dist / radius) * stats.dropPower * (litres / 4500) * 1.5;
    const wasBurning = cell.intensity > 0.04;
    cell.intensity = clamp(cell.intensity - power, 0, 1);
    cell.wet = 1;
    if (wasBurning && cell.intensity <= 0.04) {
      darkened++;
      if (cell.spot) spotDarkened++;
      cell.spot = false;
    }
  }
  return { darkened, spotDarkened, radius };
}

export function heatAtAircraft(fireLine, plane) {
  let heat = 0;
  for (const cell of burningCells(fireLine)) {
    const dist = Math.hypot(cell.x - plane.x, cell.z - plane.z);
    if (dist < 420) heat = Math.max(heat, cell.intensity * (1 - dist / 420));
  }
  const altitudeFactor = clamp(1 - Math.max(0, plane.alt - 260) / 420, 0, 1);
  return heat * altitudeFactor;
}

export function drawFireLine(ctx, camera, layout, fireLine, front, dusk, time) {
  const sorted = [...fireLine.cells].sort((a, b) => {
    const da = Math.hypot(a.x - camera.x, a.z - camera.z);
    const db = Math.hypot(b.x - camera.x, b.z - camera.z);
    return db - da;
  });
  for (const cell of sorted) {
    const groundY = terrainHeight(layout, cell.x, cell.z);
    const base = camera.project(cell.x, groundY, cell.z);
    if (!base || base.fwd > 4400) continue;
    if (cell.wet > 0 && cell.intensity <= 0.04) {
      // Wet blackened ground where a drop landed.
      const w = 40 * base.scale;
      ctx.fillStyle = "rgba(28,26,24,0.75)";
      ctx.beginPath();
      ctx.ellipse(base.x, base.y, w, w * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    if (cell.intensity <= 0.04) continue;
    drawSmokeColumn(ctx, camera, cell, groundY, front, dusk, time);
    drawFlameCell(ctx, base, cell, time);
  }
  drawEmberDrift(ctx, camera, layout, fireLine, front, time);
}

// Embers lifting off the burning cells and drifting downwind, bright
// orange points with a soft halo. They are the spot-fire threat made
// visible: where they land is where the next cell catches.
export function drawEmberDrift(ctx, camera, layout, fireLine, front, time) {
  const rng = seededRandom(7331);
  for (const cell of burningCells(fireLine)) {
    const groundY = terrainHeight(layout, cell.x, cell.z);
    for (let i = 0; i < 9; i++) {
      const phase = (time * (0.14 + rng() * 0.1) + rng()) % 1;
      const rise = phase * 340;
      const drift = front.wind * phase * 9 + Math.sin(time * 2.2 + i * 1.9 + cell.index) * 16;
      const point = camera.project(
        cell.x + (rng() - 0.5) * 70 + drift, groundY + 40 + rise, cell.z + (rng() - 0.5) * 50);
      if (!point || point.fwd > 3600) continue;
      const radius = clamp((3.4 - phase * 1.6) * point.scale * 2.2, 1.1, 5);
      const alpha = (1 - phase) * 0.95;
      ctx.fillStyle = `rgba(255,140,50,${alpha * 0.3})`;
      ctx.beginPath(); ctx.arc(point.x, point.y, radius * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,196,92,${alpha})`;
      ctx.beginPath(); ctx.arc(point.x, point.y, radius, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawFlameCell(ctx, base, cell, time) {
  const rng = seededRandom(cell.index * 131 + 17);
  const height = Math.max(30, (72 + cell.intensity * 118) * base.scale);
  const width = Math.max(26, 88 * base.scale);
  // Scorched ground under the flames.
  ctx.fillStyle = "rgba(38,28,22,0.8)";
  ctx.beginPath();
  ctx.ellipse(base.x, base.y, width * 0.95, width * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let tongue = 0; tongue < 10; tongue++) {
    const offset = (rng() - 0.5) * width * 1.5;
    const flicker = 0.78 + Math.sin(time * 9 + tongue * 2.1 + cell.index) * 0.22;
    const tongueHeight = height * (0.55 + rng() * 0.6) * flicker;
    const tongueWidth = width * (0.2 + rng() * 0.16);
    const gradient = ctx.createLinearGradient(0, base.y, 0, base.y - tongueHeight);
    gradient.addColorStop(0, "#c93a12");
    gradient.addColorStop(0.55, "#e4571e");
    gradient.addColorStop(1, "#f6b73c");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(base.x + offset - tongueWidth / 2, base.y);
    ctx.quadraticCurveTo(base.x + offset - tongueWidth * 0.2, base.y - tongueHeight * 0.6,
      base.x + offset + Math.sin(time * 6 + tongue) * tongueWidth * 0.35, base.y - tongueHeight);
    ctx.quadraticCurveTo(base.x + offset + tongueWidth * 0.25, base.y - tongueHeight * 0.55,
      base.x + offset + tongueWidth / 2, base.y);
    ctx.closePath();
    ctx.fill();
  }
  // Bright core so the line reads at thumbnail size.
  ctx.fillStyle = "rgba(255,214,120,0.4)";
  ctx.beginPath();
  ctx.ellipse(base.x, base.y - height * 0.1, width * 0.13, height * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawSmokeColumn(ctx, camera, cell, groundY, front, dusk, time) {
  // Tall columns that clear the ridge and stand against the sky, widening
  // and thinning as they rise and drift with the front wind.
  const puffs = 6;
  for (let i = 0; i < puffs; i++) {
    const rise = ((time * 40 + i * 130 + cell.index * 41) % 780);
    const drift = front.wind * rise * 0.09 + Math.sin(time * 0.7 + i * 1.4 + cell.index) * 14;
    const point = camera.project(cell.x + drift, groundY + 90 + rise, cell.z);
    if (!point) continue;
    const radius = Math.max(6, (30 + rise * 0.115) * point.scale);
    const alpha = (0.22 * (1 - rise / 860) + 0.04) * cell.intensity;
    // Warm dark body with a lighter lit top edge, squashed wide, so the
    // column reads as smoke against sky and ridge alike.
    ctx.fillStyle = dusk > 0.6
      ? `rgba(52,42,56,${alpha + 0.14})`
      : `rgba(78,72,66,${alpha})`;
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, radius * 1.25, radius * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dusk > 0.6
      ? `rgba(255,170,110,${alpha * 0.32})`
      : `rgba(240,230,205,${alpha * 0.4})`;
    ctx.beginPath();
    ctx.ellipse(point.x - radius * 0.25, point.y - radius * 0.42,
      radius * 0.85, radius * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The drop itself: a falling curtain from the bomber belly to the fire
// ring. The stream leaves the aircraft, arcs forward with the speed it
// was released at, breaks into streaks and droplets, and lands as a
// splash ring with steam where it hits the flames.
export function drawWaterCurtain(ctx, camera, drop, time, layout, plane, width, height, dusk) {
  if (!drop) return;
  const age = time - drop.at;
  if (age < 0 || age > 2.2) return;
  const fade = clamp(1 - Math.max(0, age - 1.2) / 1, 0, 1);
  const groundY = layout ? terrainHeight(layout, drop.x, drop.z) : 140;
  const impact = camera.project(drop.x, groundY + 10, drop.z);
  if (!impact) return;
  const rng = seededRandom(991);

  // Streaks along the falling arc, from release point to impact.
  // Release point at the bomber belly on screen. Projecting the world
  // release point puts it below the frame, because the chase camera
  // sits just behind the aircraft; the belly anchor is where the
  // water visibly leaves the hull.
  let release = null;
  if (plane && width) {
    const anchor = planeScreenAnchor(width, height, plane, dusk || 0);
    release = { x: anchor.cx + 26 * anchor.scale, y: anchor.cy + 58 * anchor.scale };
  } else if (drop.fromX !== undefined) {
    release = camera.project(drop.fromX, drop.fromAlt - 12, drop.fromZ);
  }
  if (release) {
    const controlX = release.x + (impact.x - release.x) * 0.55;
    const controlY = Math.min(release.y, impact.y) - 30;
    for (let i = 0; i < 64; i++) {
      const lane = (rng() - 0.5) * 2;
      const t0 = rng() * 0.82;
      const t1 = t0 + 0.1 + rng() * 0.12;
      const pointAt = (t) => {
        const spread = lane * (6 + t * 74);
        return {
          x: (1 - t) * (1 - t) * release.x + 2 * (1 - t) * t * controlX + t * t * impact.x + spread,
          y: (1 - t) * (1 - t) * release.y + 2 * (1 - t) * t * controlY + t * t * impact.y
            + Math.abs(lane) * t * 16,
        };
      };
      const a = pointAt(t0);
      const b = pointAt(t1);
      ctx.strokeStyle = `rgba(205,240,234,${(0.4 + rng() * 0.55) * fade})`;
      ctx.lineWidth = 2.2 + rng() * 4.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // Droplets breaking off the edges of the curtain.
    for (let i = 0; i < 70; i++) {
      const t = rng();
      const lane = (rng() - 0.5) * 2;
      const x = (1 - t) * (1 - t) * release.x + 2 * (1 - t) * t * controlX
        + t * t * impact.x + lane * (10 + t * 110);
      const y = (1 - t) * (1 - t) * release.y + 2 * (1 - t) * t * controlY
        + t * t * impact.y + (rng() - 0.5) * 22;
      ctx.fillStyle = `rgba(230,248,244,${(0.85 - t * 0.35) * fade})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.4 + rng() * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Falling sheet over the impact point and the splash where it lands.
  for (let i = 0; i < 10; i++) {
    const spreadX = (rng() - 0.5) * 240;
    const spreadZ = (rng() - 0.5) * 140;
    const top = camera.project(drop.x + spreadX, groundY + 185 - age * 70 + rng() * 50, drop.z + spreadZ);
    const bottom = camera.project(drop.x + spreadX, groundY + 16, drop.z + spreadZ);
    if (!top || !bottom) continue;
    ctx.strokeStyle = `rgba(190,232,226,${0.35 * fade})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(bottom.x, bottom.y);
    ctx.stroke();
  }
  const splashR = clamp(120 * impact.scale, 22, 130) * (0.7 + Math.min(1, age) * 0.5);
  ctx.strokeStyle = `rgba(230,248,244,${0.55 * fade})`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(impact.x, impact.y, splashR, splashR * 0.3, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Steam boiling up where water meets flame.
  for (let i = 0; i < 9; i++) {
    const sx = impact.x + (rng() - 0.5) * splashR * 1.5;
    const sy = impact.y - 14 - rng() * 64 - age * 26;
    ctx.fillStyle = `rgba(238,244,240,${0.3 * fade})`;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 22 + rng() * 34, 12 + rng() * 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Scoop spray in screen space, anchored to the bomber: two white plumes
// thrown back and outward from the pontoons, a foam wake between them and
// expanding ripple rings on the lake surface under the hull.
export function drawScoopSpray(ctx, camera, plane, active, time, width, height, dusk) {
  if (!active || !width) return;
  const { cx, cy, scale } = planeScreenAnchor(width, height, plane, dusk);
  const rng = seededRandom(517);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.82);
  ctx.scale(scale, scale);

  // Ripple rings spreading on the water below the hull.
  for (let ring = 0; ring < 5; ring++) {
    const phase = (time * 0.55 + ring * 0.22) % 1;
    ctx.strokeStyle = `rgba(230,248,244,${0.72 * (1 - phase)})`;
    ctx.lineWidth = 6.5 - phase * 3;
    ctx.beginPath();
    ctx.ellipse(6, 205, 105 + phase * 420, 24 + phase * 84, -0.04, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Foam wake trailing behind and below the hull, with churned streaks
  // running back through it so the water reads as moving, not painted.
  const wake = ctx.createLinearGradient(0, 90, 0, 330);
  wake.addColorStop(0, "rgba(240,252,248,0.58)");
  wake.addColorStop(1, "rgba(190,232,226,0)");
  ctx.fillStyle = wake;
  ctx.beginPath();
  ctx.moveTo(-66, 96);
  ctx.quadraticCurveTo(-185, 225, -300, 330);
  ctx.lineTo(275, 330);
  ctx.quadraticCurveTo(160, 220, 70, 96);
  ctx.quadraticCurveTo(0, 134, -66, 96);
  ctx.closePath();
  ctx.fill();
  ctx.lineCap = "round";
  for (let i = 0; i < 46; i++) {
    const lane = (rng() - 0.5) * 2;
    const t = rng();
    const x = lane * (30 + t * 230);
    const y = 120 + t * 195;
    ctx.strokeStyle = `rgba(246,253,250,${0.65 - t * 0.4})`;
    ctx.lineWidth = 2.4 + rng() * 3.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + lane * 26, y + 22 + rng() * 30);
    ctx.stroke();
  }
  // Rooster tail: water thrown up behind the hull step, arcing back
  // and down into the wake between the two pontoon plumes.
  for (let i = 0; i < 80; i++) {
    const t = rng();
    const x = 14 + (rng() - 0.5) * (26 + t * 130) + t * 46;
    const y = 104 - Math.sin(t * Math.PI * 0.72) * 88 + t * t * 210;
    ctx.fillStyle = `rgba(244,252,249,${0.92 - t * 0.5})`;
    ctx.beginPath();
    ctx.arc(x, y, (2 + rng() * 6.5) * (1 - t * 0.35), 0, Math.PI * 2);
    ctx.fill();
  }

  // The two pontoon plumes: near pontoon low left, far pontoon up right.
  const plumes = [
    { x: -242, y: 118, dirX: -1, length: 440, lift: 205 },
    { x: 166, y: -8, dirX: 1, length: 340, lift: 138 },
  ];
  for (const plume of plumes) {
    // Solid spray sheet under the droplets.
    const sheet = ctx.createLinearGradient(plume.x, plume.y,
      plume.x + plume.dirX * plume.length, plume.y + plume.lift);
    sheet.addColorStop(0, "rgba(246,253,250,0.92)");
    sheet.addColorStop(0.55, "rgba(232,248,244,0.42)");
    sheet.addColorStop(1, "rgba(210,240,236,0)");
    ctx.fillStyle = sheet;
    ctx.beginPath();
    ctx.moveTo(plume.x, plume.y - 14);
    ctx.quadraticCurveTo(
      plume.x + plume.dirX * plume.length * 0.45, plume.y - plume.lift * 0.55,
      plume.x + plume.dirX * plume.length, plume.y + plume.lift * 0.55);
    ctx.quadraticCurveTo(
      plume.x + plume.dirX * plume.length * 0.5, plume.y + plume.lift * 0.62,
      plume.x + plume.dirX * 26, plume.y + 30);
    ctx.closePath();
    ctx.fill();
    // Droplets along the arc, thinning and shrinking with distance.
    for (let i = 0; i < 150; i++) {
      const t = rng();
      const arcX = plume.x + plume.dirX * plume.length * t;
      const arcY = plume.y - Math.sin(t * Math.PI * 0.82) * plume.lift
        + t * t * plume.lift * 1.15 + (rng() - 0.5) * (18 + t * 92);
      const radius = (2.4 + rng() * 8.5) * (1 - t * 0.4);
      ctx.fillStyle = `rgba(244,252,249,${0.9 - t * 0.55})`;
      ctx.beginPath();
      ctx.arc(arcX + (rng() - 0.5) * 22, arcY, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    // Mist cloud where the plume lands back on the lake.
    for (let i = 0; i < 7; i++) {
      const mx = plume.x + plume.dirX * plume.length * (0.72 + rng() * 0.3);
      const my = plume.y + plume.lift * (0.5 + rng() * 0.35);
      ctx.fillStyle = "rgba(236,250,246,0.28)";
      ctx.beginPath();
      ctx.ellipse(mx, my, 34 + rng() * 42, 13 + rng() * 15, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
