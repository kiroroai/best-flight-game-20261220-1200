// Emberline valley world: seeded pine terrain, the scoop lake, the fire ridge
// and the home runway, plus the chase camera projection every other module
// draws through. One valley layout per sortie: lake to the south, fire line
// on the northern ridge, runway west of the lake. Fly north to scoop, keep
// north to drop, turn back south to refill.

export function seededRandom(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function mixColor(hexA, hexB, t) {
  const parse = (color) => (color.startsWith("rgb")
    ? color.match(/\d+/g).slice(0, 3).map(Number)
    : [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)));
  const pa = parse(hexA);
  const pb = parse(hexB);
  const mixed = pa.map((v, i) => Math.round(lerp(v, pb[i], clamp(t, 0, 1))));
  return `rgb(${mixed[0]},${mixed[1]},${mixed[2]})`;
}

export function makeValleyLayout(sortie, sortieIndex) {
  const rng = seededRandom(7300 + sortieIndex * 977);
  const lake = { x: 0, z: -sortie.lakeGap * 0.42, rx: 760, rz: 430 };
  const fire = { x: 120, z: sortie.lakeGap * 0.62, angle: -0.16, length: 1500 };
  const runway = { x: -1650, z: -sortie.lakeGap * 0.42, length: 1150, width: 90, heading: 0 };
  // A small mountain tarn east of the fire ridge, fed by the creek that
  // runs south to the scoop lake. It is scenery and a landmark, not a
  // scoop site: too small and too high to fill from.
  const tarn = { x: 590 + rng() * 130, z: fire.z - 300 - rng() * 110, rx: 265, rz: 150 };
  // Pines grow in stands, not on a scatter grid: most trees cluster
  // around seeded grove centres with clearings between them, the rest
  // fill in singly. Near stands read dense and tall in the foreground.
  const groves = [];
  for (let i = 0; i < 110; i++) {
    groves.push({ x: (rng() - 0.5) * 6200, z: (rng() - 0.5) * 6200 + 200, spread: 130 + rng() * 330 });
  }
  const trees = [];
  for (let i = 0; i < 5400; i++) {
    let x;
    let z;
    if (rng() < 0.68) {
      const grove = groves[Math.floor(rng() * groves.length)];
      const angle = rng() * Math.PI * 2;
      const radius = Math.sqrt(rng()) * grove.spread;
      x = grove.x + Math.cos(angle) * radius;
      z = grove.z + Math.sin(angle) * radius;
    } else {
      x = (rng() - 0.5) * 6400;
      z = (rng() - 0.5) * 6400 + 200;
    }
    trees.push({ x, z, size: 15 + rng() * 38, shade: rng() });
  }
  const rocks = [];
  for (let i = 0; i < 240; i++) {
    rocks.push({ x: (rng() - 0.5) * 6000, z: (rng() - 0.5) * 6000, size: 9 + rng() * 34, shade: rng() });
  }
  return { lake, fire, runway, tarn, trees, rocks, seed: 7300 + sortieIndex * 977 };
}

export function terrainHeight(layout, x, z) {
  const ridge = Math.max(0, (z - layout.fire.z + 500) / 1400);
  const rolling = Math.sin(x * 0.0016 + 1.7) * 26 + Math.cos(z * 0.0013 - 0.6) * 22
    + Math.sin((x + z) * 0.0007) * 30;
  let height = 60 + rolling + ridge * ridge * 250;
  const lakeDist = Math.hypot((x - layout.lake.x) / layout.lake.rx, (z - layout.lake.z) / layout.lake.rz);
  if (lakeDist < 1.35) height = lerp(8, height, clamp((lakeDist - 0.9) / 0.45, 0, 1));
  const runwayDist = Math.max(Math.abs(x - layout.runway.x) / 260, Math.abs(z - layout.runway.z) / 760);
  if (runwayDist < 1.4) height = lerp(24, height, clamp((runwayDist - 0.7) / 0.7, 0, 1));
  return height;
}

export function isOverLake(layout, x, z) {
  const dx = (x - layout.lake.x) / layout.lake.rx;
  const dz = (z - layout.lake.z) / layout.lake.rz;
  return dx * dx + dz * dz < 1;
}

export function isOverRunway(layout, x, z) {
  return Math.abs(x - layout.runway.x) < layout.runway.width / 2
    && Math.abs(z - layout.runway.z) < layout.runway.length / 2;
}

export function makeChaseCamera(plane, width, height) {
  const back = 62;
  const camX = plane.x - Math.sin(plane.heading) * back;
  const camZ = plane.z - Math.cos(plane.heading) * back;
  const camAlt = plane.alt + 17 - plane.pitch * 26;
  const focal = height * 1.28;
  const horizon = height * (0.44 + plane.pitch * 0.22);
  const sinH = Math.sin(plane.heading);
  const cosH = Math.cos(plane.heading);
  return {
    x: camX, z: camZ, alt: camAlt, heading: plane.heading, focal, horizon,
    project(px, py, pz) {
      const relX = px - camX;
      const relZ = pz - camZ;
      const fwd = relX * sinH + relZ * cosH;
      if (fwd < 18) return null;
      const right = relX * cosH - relZ * sinH;
      const up = py - camAlt;
      return {
        x: width / 2 + (right / fwd) * focal,
        y: horizon - (up / fwd) * focal,
        scale: focal / fwd,
        fwd,
      };
    },
  };
}

export function drawSkyAndRidges(ctx, width, height, plane, dusk, time) {
  const horizon = height * (0.44 + plane.pitch * 0.22);
  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 60);
  sky.addColorStop(0, mixColor("#7fb3ac", "#232742", dusk));
  sky.addColorStop(0.38, mixColor("#b9cfa8", "#57405c", dusk));
  sky.addColorStop(0.72, mixColor("#ecd9a2", "#a85a44", dusk));
  sky.addColorStop(1, mixColor("#f7c873", "#e07a2e", dusk));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon + 80);

  // Low sun, west of the ridge, sinking as dusk deepens. A wide warm
  // halo and a bright core, so the light source reads at a glance and
  // the lit sides of the pines and the bomber agree with it.
  const sunX = width * 0.78 - Math.sin(plane.heading) * width * 0.35;
  const sunY = horizon - height * (0.32 - dusk * 0.24);
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190 - dusk * 40);
  halo.addColorStop(0, dusk > 0.6 ? "rgba(255,150,80,0.5)" : "rgba(255,238,190,0.55)");
  halo.addColorStop(0.35, dusk > 0.6 ? "rgba(255,130,70,0.18)" : "rgba(255,230,170,0.2)");
  halo.addColorStop(1, "rgba(255,180,90,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 190 - dusk * 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = mixColor("#fff6d8", "#ffb066", dusk);
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34 - dusk * 7, 0, Math.PI * 2);
  ctx.fill();

  // Long dusk cloud bands, lit underneath, drifting slowly. Each band
  // is a dark body with a warm lit rim on its lower edge.
  for (let band = 0; band < 4; band++) {
    const y = horizon - 196 + band * 46;
    const cx = width * (0.24 + band * 0.19) + Math.sin(time * 0.04 + band * 1.7) * 22;
    const w = width * (0.3 - band * 0.03);
    ctx.fillStyle = dusk > 0.6 ? "rgba(64,48,66,0.5)" : "rgba(238,232,208,0.42)";
    ctx.beginPath();
    ctx.ellipse(cx, y, w, 12 + band * 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dusk > 0.6 ? "rgba(255,150,90,0.34)" : "rgba(255,240,200,0.4)";
    ctx.beginPath();
    ctx.ellipse(cx, y + 8 + band * 2, w * 0.82, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Smoke haze bands drifting over the far ridges.
  ctx.fillStyle = dusk > 0.6 ? "rgba(90,70,80,0.3)" : "rgba(240,230,205,0.3)";
  for (let band = 0; band < 3; band++) {
    const y = horizon - 108 + band * 38;
    ctx.beginPath();
    ctx.ellipse(width * (0.3 + band * 0.22) + Math.sin(time * 0.05 + band) * 18, y, width * 0.34, 11 + band * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Three pine ridge silhouettes, nearer ones darker and lower.
  const layers = [
    { base: horizon - 138, amp: 64, color: mixColor("#93ad96", "#55506e", dusk), par: 0.1, seed: 0.6 },
    { base: horizon - 96, amp: 56, color: mixColor("#72936f", "#454a66", dusk), par: 0.24, seed: 1.3 },
    { base: horizon - 52, amp: 50, color: mixColor("#4c7a52", "#2f3c54", dusk), par: 0.52, seed: 4.1 },
    { base: horizon - 10, amp: 42, color: mixColor("#2e5a3c", "#1d2b33", dusk), par: 1, seed: 7.7 },
  ];
  for (const layer of layers) {
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    ctx.moveTo(0, horizon + 90);
    const crest = [];
    for (let sx = 0; sx <= width; sx += 16) {
      const world = sx / width * 6 + plane.heading * layer.par * 3 + layer.seed;
      const y = layer.base
        - Math.abs(Math.sin(world * 1.7)) * layer.amp
        - Math.sin(world * 4.3) * layer.amp * 0.28;
      crest.push([sx, y]);
      ctx.lineTo(sx, y);
      // Pine teeth along the nearest ridge crest.
      if (layer.par === 1 && sx % 32 === 0) {
        const tooth = 7 + Math.abs(Math.sin(world * 9.1)) * 9;
        ctx.lineTo(sx + 5, y - tooth);
        ctx.lineTo(sx + 10, y + 2);
      }
    }
    ctx.lineTo(width, horizon + 90);
    ctx.closePath();
    ctx.fill();
    // Sunlit crest line along each ridge, warm at dusk, so the four
    // layers separate instead of stacking as flat silhouettes.
    ctx.strokeStyle = dusk > 0.6 ? "rgba(255,170,105,0.4)" : "rgba(255,244,205,0.45)";
    ctx.lineWidth = layer.par === 1 ? 2.4 : 1.6;
    ctx.beginPath();
    crest.forEach(([sx, y], i) => {
      if (i === 0) ctx.moveTo(sx, y); else ctx.lineTo(sx, y);
    });
    ctx.stroke();
    // Fog band over the far ridge so the layers separate in depth.
    if (layer.par < 0.3) {
      const fog = ctx.createLinearGradient(0, horizon - 150, 0, horizon - 20);
      fog.addColorStop(0, "rgba(240,232,205,0)");
      fog.addColorStop(1, dusk > 0.6 ? "rgba(120,92,96,0.22)" : "rgba(240,232,205,0.2)");
      ctx.fillStyle = fog;
      ctx.fillRect(0, horizon - 150, width, 140);
    }
  }
}

function groundTileColor(layout, sortie, x, z, dusk) {
  if (isOverLake(layout, x, z)) return mixColor("#2a7f7a", "#173f4d", dusk);
  const lakeDist = Math.hypot((x - layout.lake.x) / layout.lake.rx,
    (z - layout.lake.z) / layout.lake.rz);
  if (lakeDist < 1.03) return mixColor("#6f7a4e", "#3f4238", dusk);
  const height = terrainHeight(layout, x, z);
  // Continuous ground colour: meadow, pine floor and rocky bench blend
  // into each other by a smooth seeded field, so neighbouring tiles
  // differ by a shade instead of jumping between flat categories. That
  // is what kills the visible ground grid.
  const patch = Math.sin(x * 0.0011 + z * 0.0006) + Math.cos(z * 0.0013 - x * 0.0004)
    + Math.sin((x - z) * 0.00045) * 0.7 + Math.sin(x * 0.00023 - z * 0.00031) * 0.8;
  const meadowShare = clamp(0.5 + patch * 0.22, 0, 1);
  const lowland = mixColor("#274e31", "#64854a", meadowShare);
  const upland = mixColor("#37542f", "#5d7a42", meadowShare);
  const bench = mixColor("#6d5f4c", "#8a7a62", meadowShare);
  const byHeight = height < 250
    ? mixColor(lowland, upland, clamp((height - 120) / 180, 0, 1))
    : mixColor(upland, bench, clamp((height - 280) / 220, 0, 1));
  return mixColor(byHeight, "#1e3429", dusk * 0.72);
}

export function drawGroundTiles(ctx, camera, layout, sortie, plane, dusk, time) {
  const cell = 180;
  const range = 3000;
  const tiles = [];
  const startX = Math.floor((plane.x - range) / cell) * cell;
  const startZ = Math.floor((plane.z - range) / cell) * cell;
  for (let x = startX; x < plane.x + range; x += cell) {
    for (let z = startZ; z < plane.z + range; z += cell) {
      const cx = x + cell / 2;
      const cz = z + cell / 2;
      const relX = cx - camera.x;
      const relZ = cz - camera.z;
      const fwd = relX * Math.sin(camera.heading) + relZ * Math.cos(camera.heading);
      if (fwd < 30 || fwd > 3400) continue;
      tiles.push({ x, z, fwd });
    }
  }
  tiles.sort((a, b) => b.fwd - a.fwd);
  for (const tile of tiles) {
    const corners = [
      [tile.x, tile.z], [tile.x + cell, tile.z],
      [tile.x + cell, tile.z + cell], [tile.x, tile.z + cell],
    ].map(([x, z]) => camera.project(x, terrainHeight(layout, x, z), z));
    if (corners.some((c) => !c)) continue;
    ctx.fillStyle = groundTileColor(layout, sortie, tile.x + cell / 2, tile.z + cell / 2, dusk);
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    ctx.fill();
    if (tile.fwd > 1100) {
      ctx.fillStyle = dusk > 0.6
        ? `rgba(70,58,72,${(tile.fwd - 1100) / 2300 * 0.42})`
        : `rgba(216,214,178,${(tile.fwd - 1100) / 2300 * 0.4})`;
      ctx.fill();
    }
  }
  drawOrganicPatches(ctx, camera, layout, dusk);
  drawCreekAndTarn(ctx, camera, layout, dusk, time);
  drawLakeShore(ctx, camera, layout, dusk);
  drawRocks(ctx, camera, layout, dusk);
  drawLakeGlints(ctx, camera, layout, dusk, time);
}

// Soft organic ground patches laid over the tile field: pale meadow,
// grey-brown rock benches and dark burn scars along the fire ridge.
// Each is a seeded world ellipse projected flat on the terrain, drawn
// far to near, so the ground reads as land cover, not a tile grid.
function drawOrganicPatches(ctx, camera, layout, dusk) {
  const rng = seededRandom(layout.seed + 97);
  const patches = [];
  for (let i = 0; i < 300; i++) {
    const x = (rng() - 0.5) * 6200;
    const z = (rng() - 0.5) * 6200 + 200;
    const kind = rng();
    patches.push({ x, z, size: 130 + rng() * 380, kind, squash: 0.24 + rng() * 0.2 });
  }
  // Burn scars hug the fire line: blackened ground under the ridge.
  for (let i = 0; i < 46; i++) {
    const along = (rng() - 0.5) * layout.fire.length;
    const x = layout.fire.x + Math.cos(layout.fire.angle) * along + (rng() - 0.5) * 260;
    const z = layout.fire.z + Math.sin(layout.fire.angle) * along + (rng() - 0.5) * 260;
    patches.push({ x, z, size: 90 + rng() * 240, kind: 0.97, squash: 0.22 + rng() * 0.16 });
  }
  const visible = [];
  for (const patch of patches) {
    if (isOverLake(layout, patch.x, patch.z)) continue;
    if (Math.abs(patch.x - layout.runway.x) < 240
      && Math.abs(patch.z - layout.runway.z) < layout.runway.length / 2 + 260) continue;
    const point = camera.project(patch.x, terrainHeight(layout, patch.x, patch.z) + 3, patch.z);
    if (!point || point.fwd < 120 || point.fwd > 3000) continue;
    if (point.x < -420 || point.x > 1700) continue;
    visible.push({ patch, point });
  }
  visible.sort((a, b) => b.point.fwd - a.point.fwd);
  for (const { patch, point } of visible) {
    const rx = patch.size * point.scale;
    if (rx < 7) continue;
    const color = patch.kind > 0.92
      ? mixColor("#241d18", "#17141c", dusk)
      : patch.kind > 0.68
        ? mixColor("#7d6f58", "#463f4c", dusk)
        : patch.kind > 0.4
          ? mixColor("#6d8a4c", "#2c4430", dusk)
          : mixColor("#1f4630", "#142a20", dusk);
    ctx.globalAlpha = patch.kind > 0.92 ? 0.34 : 0.22;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, rx, Math.max(2, rx * patch.squash), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The creek that drains the mountain tarn south into the scoop lake,
// and the tarn itself. A pale bank line under a teal water line, both
// projected point by point so the creek bends with the terrain and
// gives the ground a route the eye can follow from fire ridge to lake.
export function drawCreekAndTarn(ctx, camera, layout, dusk, time) {
  const tarn = layout.tarn;
  const creek = [];
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = lerp(tarn.z - tarn.rz * 0.7, layout.lake.z + layout.lake.rz * 0.55, t);
    const x = lerp(tarn.x - 60, layout.lake.x + layout.lake.rx * 0.62, t)
      + Math.sin(t * 9.2 + layout.seed * 0.01) * 190 * Math.sin(t * Math.PI);
    creek.push([x, z]);
  }
  const projected = creek.map(([x, z]) => camera.project(x, terrainHeight(layout, x, z) + 4, z));
  for (const [widthScale, style] of [
    [26, mixColor("rgba(150,146,104,0.75)", "rgba(84,76,72,0.75)", dusk)],
    [15, mixColor("#2f8f88", "#1c4d5e", dusk)],
    [6, mixColor("rgba(190,232,220,0.8)", "rgba(255,196,140,0.55)", dusk)],
  ]) {
    ctx.strokeStyle = style;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 1; i < projected.length; i++) {
      const a = projected[i - 1];
      const b = projected[i];
      if (!a || !b || a.fwd > 3200) continue;
      ctx.lineWidth = clamp(widthScale * b.scale, 1.2, 30);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  // The tarn: shore band, water body, bright heart, sun glints.
  const center = camera.project(tarn.x, terrainHeight(layout, tarn.x, tarn.z) + 4, tarn.z);
  if (!center || center.fwd > 3400 || center.x < -420 || center.x > 1700) return;
  const ring = (scale) => {
    const points = [];
    for (let i = 0; i < 44; i++) {
      const angle = (i / 44) * Math.PI * 2;
      const x = tarn.x + Math.cos(angle) * tarn.rx * scale;
      const z = tarn.z + Math.sin(angle) * tarn.rz * scale;
      points.push(camera.project(x, terrainHeight(layout, x, z) + 4, z));
    }
    return points;
  };
  const fillRing = (points, fill, alpha) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill;
    ctx.beginPath();
    let started = false;
    for (const point of points) {
      if (!point) continue;
      if (!started) { ctx.moveTo(point.x, point.y); started = true; }
      else ctx.lineTo(point.x, point.y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  fillRing(ring(1.14), mixColor("#8a8a5c", "#4a463c", dusk), 0.9);
  fillRing(ring(1), mixColor("#2a7f7a", "#173f4d", dusk), 1);
  fillRing(ring(0.66), mixColor("#45a89e", "#24586e", dusk), 0.45);
  const rng = seededRandom(layout.seed + 63);
  ctx.strokeStyle = dusk > 0.6 ? "rgba(255,190,130,0.8)" : "rgba(255,246,210,0.75)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = Math.sqrt(rng()) * 0.85;
    const x = tarn.x + Math.cos(angle) * tarn.rx * radius;
    const z = tarn.z + Math.sin(angle) * tarn.rz * radius;
    const wobble = Math.sin(time * 1.8 + i * 2.3) * 10;
    const a = camera.project(x - 22 + wobble, terrainHeight(layout, x, z) + 6, z);
    const b = camera.project(x + 22 + wobble, terrainHeight(layout, x, z) + 6, z);
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

// The lake as one smooth shoreline: a pale shore band, then the water
// body with a lighter heart, projected from the lake ellipse itself so
// no tile corners show along the edge.
function drawLakeShore(ctx, camera, layout, dusk) {
  const center = camera.project(layout.lake.x, 10, layout.lake.z);
  if (!center || center.fwd < 90 || center.fwd > 3200) return;
  if (center.x < -500 || center.x > 1780) return;
  const ringPoints = (scale) => {
    const points = [];
    let valid = 0;
    for (let i = 0; i < 56; i++) {
      const angle = (i / 56) * Math.PI * 2;
      const x = layout.lake.x + Math.cos(angle) * layout.lake.rx * scale;
      const z = layout.lake.z + Math.sin(angle) * layout.lake.rz * scale;
      const point = camera.project(x, 9, z);
      if (point) valid++;
      points.push(point);
    }
    return { points, valid };
  };
  const shore = ringPoints(1.08);
  if (shore.valid < 30) return;
  const fillRing = (points, fill, alpha) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill;
    ctx.beginPath();
    let started = false;
    for (const point of points) {
      if (!point) continue;
      if (!started) { ctx.moveTo(point.x, point.y); started = true; }
      else ctx.lineTo(point.x, point.y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  fillRing(shore.points, mixColor("#8a8a5c", "#4a463c", dusk), 0.9);
  fillRing(ringPoints(1).points, mixColor("#2a7f7a", "#173f4d", dusk), 1);
  fillRing(ringPoints(0.7).points, mixColor("#3d9a92", "#1f5266", dusk), 0.35);
}

// Grey boulders scattered on the benches, lit on the sun side.
function drawRocks(ctx, camera, layout, dusk) {
  const visible = [];
  for (const rock of layout.rocks) {
    if (isOverLake(layout, rock.x, rock.z) || isOverRunway(layout, rock.x, rock.z)) continue;
    const point = camera.project(rock.x, terrainHeight(layout, rock.x, rock.z), rock.z);
    if (!point || point.fwd < 90 || point.fwd > 2200) continue;
    if (point.x < -90 || point.x > 1370) continue;
    visible.push({ rock, point });
  }
  visible.sort((a, b) => b.point.fwd - a.point.fwd);
  for (const { rock, point } of visible) {
    const w = Math.min(84, rock.size * point.scale * 1.05);
    if (w < 3) continue;
    const h = w * 0.46;
    ctx.fillStyle = mixColor(rock.shade > 0.5 ? "#5d574e" : "#4c4740", "#322f3a", dusk);
    ctx.beginPath();
    ctx.moveTo(point.x - w, point.y);
    ctx.lineTo(point.x - w * 0.45, point.y - h);
    ctx.lineTo(point.x + w * 0.3, point.y - h * 1.15);
    ctx.lineTo(point.x + w, point.y - h * 0.25);
    ctx.lineTo(point.x + w * 0.7, point.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = mixColor("rgba(214,202,176,0.2)", "rgba(190,160,140,0.15)", dusk);
    ctx.beginPath();
    ctx.moveTo(point.x - w * 0.45, point.y - h);
    ctx.lineTo(point.x + w * 0.3, point.y - h * 1.15);
    ctx.lineTo(point.x + w * 0.05, point.y - h * 0.62);
    ctx.lineTo(point.x - w * 0.28, point.y - h * 0.58);
    ctx.closePath();
    ctx.fill();
  }
}

function drawLakeGlints(ctx, camera, layout, dusk, time) {
  const rng = seededRandom(layout.seed + 41);
  ctx.strokeStyle = dusk > 0.6 ? "rgba(255,190,130,0.75)" : "rgba(255,246,210,0.7)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 46; i++) {
    const angle = rng() * Math.PI * 2;
    const radius = Math.sqrt(rng()) * 0.92;
    const x = layout.lake.x + Math.cos(angle) * layout.lake.rx * radius;
    const z = layout.lake.z + Math.sin(angle) * layout.lake.rz * radius;
    const wobble = Math.sin(time * 1.6 + i * 1.7) * 14;
    const a = camera.project(x - 17 + wobble, 10, z);
    const b = camera.project(x + 17 + wobble, 10, z);
    if (!a || !b || a.fwd > 2600 || a.fwd < 300) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

export function drawPineForest(ctx, camera, layout, dusk) {
  const visible = [];
  for (const tree of layout.trees) {
    if (isOverLake(layout, tree.x, tree.z) || isOverRunway(layout, tree.x, tree.z)) continue;
    const tarnDist = Math.hypot((tree.x - layout.tarn.x) / layout.tarn.rx,
      (tree.z - layout.tarn.z) / layout.tarn.rz);
    if (tarnDist < 1.12) continue;
    // Keep the approach corridor and the strip itself clear of pines, so
    // nothing stands in front of the runway on final. The clearing runs
    // wider on the left, where the PAPI row sits beside the touchdown
    // zone and must stay readable from the cockpit.
    if (tree.x > layout.runway.x - 370 && tree.x < layout.runway.x + 270
      && tree.z > layout.runway.z - layout.runway.length / 2 - 1050
      && tree.z < layout.runway.z + layout.runway.length / 2 + 160) continue;
    const point = camera.project(tree.x, terrainHeight(layout, tree.x, tree.z), tree.z);
    if (!point || point.fwd > 2400) continue;
    if (point.x < -140 || point.x > 1460) continue;
    visible.push({ tree, point });
  }
  visible.sort((a, b) => b.point.fwd - a.point.fwd);
  for (const { tree, point } of visible) {
    const h = Math.min(390, tree.size * point.scale * 2.05);
    if (h < 3) continue;
    const w = h * 0.36;
    // Ground shadow first, then three stacked canopy tiers with a lit side,
    // so near pines read as trees with volume, not flat triangles.
    if (h > 14) {
      ctx.fillStyle = "rgba(16,28,18,0.28)";
      ctx.beginPath();
      ctx.ellipse(point.x + w * 0.55, point.y + 1, w * 0.95, Math.max(1.5, h * 0.055), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Canopy colour wanders tree to tree: blue-green in shadowed stands,
    // yellow-green where the light catches, a few dry olive crowns.
    const dark = mixColor(
      tree.shade > 0.82 ? "#4a5c2e"
        : tree.shade > 0.62 ? "#173c28"
          : tree.shade > 0.42 ? "#1e4630"
            : tree.shade > 0.2 ? "#27543a" : "#1c4a42",
      "#12241f", dusk);
    const lit = mixColor(
      tree.shade > 0.82 ? "#7a8a42"
        : tree.shade > 0.55 ? "#3d7a4a"
          : tree.shade > 0.3 ? "#356b45" : "#2e6b52",
      "#1a2f28", dusk);
    for (let tier = 0; tier < 3; tier++) {
      const tierBase = point.y - h * tier * 0.3;
      const tierTop = point.y - h * (0.52 + tier * 0.24);
      const tierW = w * (1 - tier * 0.26);
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(point.x, tierTop);
      ctx.lineTo(point.x - tierW, tierBase);
      ctx.lineTo(point.x + tierW, tierBase);
      ctx.closePath();
      ctx.fill();
      if (h > 18) {
        ctx.fillStyle = lit;
        ctx.beginPath();
        ctx.moveTo(point.x, tierTop);
        ctx.lineTo(point.x - tierW, tierBase);
        ctx.lineTo(point.x - tierW * 0.18, tierBase);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.fillStyle = mixColor("#3d2c1c", "#241a12", dusk);
    ctx.fillRect(point.x - Math.max(1, w * 0.11), point.y - h * 0.1, Math.max(2, w * 0.22), h * 0.1);
  }
}

export function drawHomeRunway(ctx, camera, layout, dusk, lampsOn) {
  const r = layout.runway;
  // Cleared dirt apron around the strip, so the runway sits in a worked
  // clearing among the pines instead of floating on the green.
  const apron = [
    [r.x - r.width / 2 - 190, r.z - r.length / 2 - 80],
    [r.x + r.width / 2 + 95, r.z - r.length / 2 - 80],
    [r.x + r.width / 2 + 95, r.z + r.length / 2 + 80],
    [r.x - r.width / 2 - 190, r.z + r.length / 2 + 80],
  ].map(([x, z]) => camera.project(x, 24, z));
  if (apron.every((c) => c)) {
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = mixColor("#6b5f45", "#403a44", dusk);
    ctx.beginPath();
    ctx.moveTo(apron[0].x, apron[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(apron[i].x, apron[i].y);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  const corners = [
    [r.x - r.width / 2, r.z - r.length / 2], [r.x + r.width / 2, r.z - r.length / 2],
    [r.x + r.width / 2, r.z + r.length / 2], [r.x - r.width / 2, r.z + r.length / 2],
  ].map(([x, z]) => camera.project(x, 26, z));
  if (corners.some((c) => !c)) return;
  ctx.fillStyle = mixColor("#55534c", "#43434f", dusk);
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath();
  ctx.fill();
  // Pale edge lines so the strip reads as a runway from far out at dusk.
  ctx.strokeStyle = mixColor("rgba(244,233,212,0.75)", "rgba(255,222,160,0.9)", dusk);
  for (const side of [-1, 1]) {
    const a = camera.project(r.x + side * (r.width / 2 - 4), 27, r.z - r.length / 2);
    const b = camera.project(r.x + side * (r.width / 2 - 4), 27, r.z + r.length / 2);
    if (!a || !b) continue;
    ctx.lineWidth = Math.max(1.6, a.scale * 3);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  // Threshold piano stripes: six white bars running down the strip from
  // the near end, the marking a pilot reads first on final.
  ctx.fillStyle = mixColor("#f4e9d4", "#e8d9b8", dusk);
  for (let i = 0; i < 6; i++) {
    const offset = -r.width / 2 + 9 + i * ((r.width - 18) / 5);
    const quad = [
      [r.x + offset - 3.4, r.z - r.length / 2 + 16],
      [r.x + offset + 3.4, r.z - r.length / 2 + 16],
      [r.x + offset + 3.4, r.z - r.length / 2 + 104],
      [r.x + offset - 3.4, r.z - r.length / 2 + 104],
    ].map(([x, z]) => camera.project(x, 27, z));
    if (quad.some((c) => !c)) continue;
    ctx.beginPath();
    ctx.moveTo(quad[0].x, quad[0].y);
    for (let k = 1; k < 4; k++) ctx.lineTo(quad[k].x, quad[k].y);
    ctx.closePath();
    ctx.fill();
  }
  // Touchdown zone bars in pairs either side of the centreline.
  for (const dz of [300, 440]) {
    for (const side of [-1, 1]) {
      const quad = [
        [r.x + side * 16, r.z - r.length / 2 + dz],
        [r.x + side * 30, r.z - r.length / 2 + dz],
        [r.x + side * 30, r.z - r.length / 2 + dz + 72],
        [r.x + side * 16, r.z - r.length / 2 + dz + 72],
      ].map(([x, z]) => camera.project(x, 27, z));
      if (quad.some((c) => !c)) continue;
      ctx.beginPath();
      ctx.moveTo(quad[0].x, quad[0].y);
      for (let k = 1; k < 4; k++) ctx.lineTo(quad[k].x, quad[k].y);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Centreline dashes running away to the far threshold.
  ctx.strokeStyle = mixColor("#f4e9d4", "#d8c9a8", dusk);
  for (let i = 0; i < 9; i++) {
    const z = r.z - r.length / 2 + 140 + i * 118;
    const a = camera.project(r.x, 27, z);
    const b = camera.project(r.x, 27, z + 58);
    if (!a || !b) continue;
    ctx.lineWidth = Math.max(2, a.scale * 4.6);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

// Runway lights drawn after the pine forest, so the edge light rows, the
// threshold bars and the PAPI units stay readable on final even where a
// far stand of pines lines up behind them.
export function drawRunwayLights(ctx, camera, layout, dusk, lampsOn) {
  const r = layout.runway;
  // Edge lights, the way home at dusk.
  const lightAlpha = lampsOn ? 1 : 0.25 + dusk * 0.75;
  for (let i = 0; i <= 12; i++) {
    const z = r.z - r.length / 2 + (r.length / 12) * i;
    for (const side of [-1, 1]) {
      const point = camera.project(r.x + side * (r.width / 2 + 9), 30, z);
      if (!point || point.fwd > 2800) continue;
      const radius = clamp(point.scale * 4.6, 2.2, 7.5);
      ctx.fillStyle = `rgba(255,170,60,${lightAlpha * 0.22})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius * 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,210,110,${lightAlpha})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Threshold bar across the near end, green, and a red bar closing the
  // far end of the strip.
  const thA = camera.project(r.x - r.width / 2, 28, r.z - r.length / 2 + 10);
  const thB = camera.project(r.x + r.width / 2, 28, r.z - r.length / 2 + 10);
  if (thA && thB) {
    ctx.strokeStyle = `rgba(120,255,170,${lightAlpha})`;
    ctx.lineWidth = Math.max(2.4, thA.scale * 5);
    ctx.beginPath(); ctx.moveTo(thA.x, thA.y); ctx.lineTo(thB.x, thB.y); ctx.stroke();
  }
  const endA = camera.project(r.x - r.width / 2, 28, r.z + r.length / 2 - 10);
  const endB = camera.project(r.x + r.width / 2, 28, r.z + r.length / 2 - 10);
  if (endA && endB) {
    ctx.strokeStyle = `rgba(255,80,56,${lightAlpha})`;
    ctx.lineWidth = Math.max(2, endA.scale * 5);
    ctx.beginPath(); ctx.moveTo(endA.x, endA.y); ctx.lineTo(endB.x, endB.y); ctx.stroke();
  }
  // Approach light row running out from the threshold toward the pilot.
  for (let i = 1; i <= 5; i++) {
    const point = camera.project(r.x, 30, r.z - r.length / 2 - i * 95);
    if (!point || point.fwd > 2800) continue;
    const radius = clamp(point.scale * 3.4, 1.8, 5.5);
    ctx.fillStyle = `rgba(255,240,205,${lightAlpha * 0.28})`;
    ctx.beginPath(); ctx.arc(point.x, point.y, radius * 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(255,244,214,${lightAlpha})`;
    ctx.beginPath(); ctx.arc(point.x, point.y, radius, 0, Math.PI * 2); ctx.fill();
  }
  // PAPI: four units in a row left of the touchdown zone, each in its
  // own dark box with a lit lens. On the glidepath the pilot reads two
  // white units on the left of the row and two red on the right, next
  // to the strip.
  for (let i = 0; i < 4; i++) {
    const point = camera.project(r.x - r.width / 2 - 95 - i * 42, 34,
      r.z - r.length / 2 + 370);
    if (!point || point.fwd > 2800) continue;
    const box = clamp(point.scale * 20, 10, 25);
    ctx.fillStyle = "rgba(18,22,24,0.92)";
    ctx.fillRect(point.x - box / 2, point.y - box * 0.72, box, box * 0.72);
    const lens = i < 2 ? "255,64,44" : "255,244,214";
    ctx.fillStyle = `rgba(${lens},${lightAlpha * 0.24})`;
    ctx.beginPath(); ctx.arc(point.x, point.y - box * 0.36, box * 0.44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(${lens},${Math.max(lightAlpha, 0.55)})`;
    ctx.beginPath(); ctx.arc(point.x, point.y - box * 0.36, box * 0.26, 0, Math.PI * 2); ctx.fill();
  }
}

// Touchdown brackets: two amber corner marks either side of the
// touchdown zone, flat on the strip where the PAPI units sit. They
// replace a floating target ring on final, so the approach picture is
// runway, edge lights and brackets, nothing hovering.
export function drawTouchdownBrackets(ctx, camera, layout, time) {
  const r = layout.runway;
  const touchdownZ = r.z - r.length / 2 + 370;
  const pulse = 0.75 + Math.sin(time * 3.2) * 0.25;
  ctx.strokeStyle = `rgba(246,183,60,${pulse})`;
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    const inner = camera.project(r.x + side * (r.width / 2 + 26), 28, touchdownZ - 120);
    const corner = camera.project(r.x + side * (r.width / 2 + 26), 28, touchdownZ + 30);
    const outer = camera.project(r.x + side * (r.width / 2 + 96), 28, touchdownZ + 30);
    if (!inner || !corner || !outer) continue;
    ctx.lineWidth = clamp(corner.scale * 7, 2.5, 7);
    ctx.beginPath();
    ctx.moveTo(inner.x, inner.y);
    ctx.lineTo(corner.x, corner.y);
    ctx.lineTo(outer.x, outer.y);
    ctx.stroke();
  }
}

export function drawTargetRing(ctx, camera, center, radius, color, label, time, layout) {
  const points = [];
  for (let i = 0; i <= 40; i++) {
    const angle = (i / 40) * Math.PI * 2;
    const x = center.x + Math.cos(angle) * radius;
    const z = center.z + Math.sin(angle) * radius;
    const y = layout ? terrainHeight(layout, x, z) + 6 : center.y;
    const point = camera.project(x, y, z);
    if (point) points.push(point);
  }
  if (points.length < 4) return;
  const pulse = 0.72 + Math.sin(time * 3.2) * 0.28;
  for (const [scale, alpha, width] of [[1, pulse, 5], [0.62, pulse * 0.85, 3]]) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach((point, i) => {
      const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
      const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length;
      const x = cx + (point.x - cx) * scale;
      const y = cy + (point.y - cy) * scale;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (label) {
    const top = points.reduce((best, p) => (p.y < best.y ? p : best), points[0]);
    ctx.font = "700 19px Georgia, serif";
    ctx.textAlign = "center";
    const textWidth = ctx.measureText(label).width + 22;
    ctx.fillStyle = "rgba(22,33,27,0.88)";
    ctx.fillRect(top.x - textWidth / 2, top.y - 38, textWidth, 27);
    ctx.fillStyle = "#f4e9d4";
    ctx.fillText(label, top.x, top.y - 19);
  }
}
