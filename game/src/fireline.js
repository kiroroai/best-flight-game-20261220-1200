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
}

function drawFlameCell(ctx, base, cell, time) {
  const rng = seededRandom(cell.index * 131 + 17);
  const height = (46 + cell.intensity * 74) * base.scale;
  const width = 62 * base.scale;
  // Scorched ground under the flames.
  ctx.fillStyle = "rgba(38,28,22,0.8)";
  ctx.beginPath();
  ctx.ellipse(base.x, base.y, width * 0.95, width * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let tongue = 0; tongue < 7; tongue++) {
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
  const puffs = 5;
  for (let i = 0; i < puffs; i++) {
    const rise = ((time * 34 + i * 128 + cell.index * 41) % 620);
    const drift = front.wind * rise * 0.07;
    const point = camera.project(cell.x + drift, groundY + 80 + rise, cell.z);
    if (!point) continue;
    const radius = (24 + rise * 0.115) * point.scale;
    const alpha = (0.3 * (1 - rise / 700) + 0.05) * cell.intensity;
    ctx.fillStyle = dusk > 0.6
      ? `rgba(58,48,60,${alpha + 0.12})`
      : `rgba(92,86,80,${alpha})`;
    ctx.beginPath();
    ctx.arc(point.x, point.y, Math.max(3, radius), 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawWaterCurtain(ctx, camera, drop, time) {
  if (!drop) return;
  const age = time - drop.at;
  if (age < 0 || age > 1.6) return;
  const rng = seededRandom(991);
  ctx.strokeStyle = "rgba(190,232,226,0.85)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 42; i++) {
    const spreadX = (rng() - 0.5) * 260;
    const spreadZ = (rng() - 0.5) * 150;
    const top = camera.project(drop.x + spreadX, 320 - age * 190 + rng() * 60, drop.z + spreadZ);
    const bottom = camera.project(drop.x + spreadX, 150 - age * 90, drop.z + spreadZ);
    if (!top || !bottom) continue;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(bottom.x, bottom.y);
    ctx.stroke();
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
  for (let ring = 0; ring < 4; ring++) {
    const phase = (time * 0.55 + ring * 0.27) % 1;
    ctx.strokeStyle = `rgba(230,248,244,${0.55 * (1 - phase)})`;
    ctx.lineWidth = 5 - phase * 2.5;
    ctx.beginPath();
    ctx.ellipse(6, 196, 90 + phase * 330, 20 + phase * 66, -0.04, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Foam wake trailing behind and below the hull.
  const wake = ctx.createLinearGradient(0, 90, 0, 300);
  wake.addColorStop(0, "rgba(240,252,248,0.42)");
  wake.addColorStop(1, "rgba(190,232,226,0)");
  ctx.fillStyle = wake;
  ctx.beginPath();
  ctx.moveTo(-58, 96);
  ctx.quadraticCurveTo(-150, 210, -235, 300);
  ctx.lineTo(215, 300);
  ctx.quadraticCurveTo(130, 205, 62, 96);
  ctx.quadraticCurveTo(0, 128, -58, 96);
  ctx.closePath();
  ctx.fill();

  // The two pontoon plumes: near pontoon low left, far pontoon up right.
  const plumes = [
    { x: -242, y: 118, dirX: -1, length: 330, lift: 150 },
    { x: 166, y: -8, dirX: 1, length: 250, lift: 96 },
  ];
  for (const plume of plumes) {
    // Solid spray sheet under the droplets.
    const sheet = ctx.createLinearGradient(plume.x, plume.y,
      plume.x + plume.dirX * plume.length, plume.y + plume.lift);
    sheet.addColorStop(0, "rgba(246,253,250,0.85)");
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
    for (let i = 0; i < 90; i++) {
      const t = rng();
      const arcX = plume.x + plume.dirX * plume.length * t;
      const arcY = plume.y - Math.sin(t * Math.PI * 0.82) * plume.lift
        + t * t * plume.lift * 1.15 + (rng() - 0.5) * (16 + t * 74);
      const radius = (2 + rng() * 7) * (1 - t * 0.45);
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
