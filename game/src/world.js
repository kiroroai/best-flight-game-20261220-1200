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
  const pa = [1, 3, 5].map((i) => parseInt(hexA.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(hexB.slice(i, i + 2), 16));
  const mixed = pa.map((v, i) => Math.round(lerp(v, pb[i], clamp(t, 0, 1))));
  return `rgb(${mixed[0]},${mixed[1]},${mixed[2]})`;
}

export function makeValleyLayout(sortie, sortieIndex) {
  const rng = seededRandom(7300 + sortieIndex * 977);
  const lake = { x: 0, z: -sortie.lakeGap * 0.42, rx: 760, rz: 430 };
  const fire = { x: 120, z: sortie.lakeGap * 0.62, angle: -0.16, length: 1500 };
  const runway = { x: -1650, z: -sortie.lakeGap * 0.42, length: 1150, width: 90, heading: 0 };
  const trees = [];
  for (let i = 0; i < 2700; i++) {
    const x = (rng() - 0.5) * 6400;
    const z = (rng() - 0.5) * 6400 + 200;
    trees.push({ x, z, size: 11 + rng() * 31, shade: rng() });
  }
  const rocks = [];
  for (let i = 0; i < 130; i++) {
    rocks.push({ x: (rng() - 0.5) * 6000, z: (rng() - 0.5) * 6000, size: 8 + rng() * 26, shade: rng() });
  }
  return { lake, fire, runway, trees, rocks, seed: 7300 + sortieIndex * 977 };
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
  sky.addColorStop(0, mixColor("#9fc4bd", "#2c3049", dusk));
  sky.addColorStop(0.55, mixColor("#d9dcb4", "#6e4453", dusk));
  sky.addColorStop(1, mixColor("#f0d9a0", "#c96a35", dusk));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon + 80);

  // Low sun, west of the ridge, sinking as dusk deepens.
  const sunX = width * 0.78 - Math.sin(plane.heading) * width * 0.35;
  const sunY = horizon - height * (0.34 - dusk * 0.26);
  ctx.fillStyle = dusk > 0.6 ? "rgba(255,150,80,0.16)" : "rgba(255,240,200,0.12)";
  ctx.beginPath();
  ctx.arc(sunX, sunY, 46 - dusk * 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = mixColor("#fff3cf", "#ffb066", dusk);
  ctx.beginPath();
  ctx.arc(sunX, sunY, 27 - dusk * 6, 0, Math.PI * 2);
  ctx.fill();

  // Smoke haze bands drifting over the far ridges.
  ctx.fillStyle = dusk > 0.6 ? "rgba(90,70,80,0.32)" : "rgba(240,230,205,0.34)";
  for (let band = 0; band < 3; band++) {
    const y = horizon - 120 + band * 42;
    ctx.beginPath();
    ctx.ellipse(width * (0.3 + band * 0.22) + Math.sin(time * 0.05 + band) * 18, y, width * 0.34, 13 + band * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Three pine ridge silhouettes, nearer ones darker and lower.
  const layers = [
    { base: horizon - 104, amp: 52, color: mixColor("#7fa184", "#4a4660", dusk), par: 0.18, seed: 1.3 },
    { base: horizon - 58, amp: 50, color: mixColor("#5f8563", "#333d57", dusk), par: 0.5, seed: 4.1 },
    { base: horizon - 12, amp: 42, color: mixColor("#2e5a3c", "#1d2b33", dusk), par: 1, seed: 7.7 },
  ];
  for (const layer of layers) {
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    ctx.moveTo(0, horizon + 90);
    for (let sx = 0; sx <= width; sx += 16) {
      const world = sx / width * 6 + plane.heading * layer.par * 3 + layer.seed;
      const y = layer.base
        - Math.abs(Math.sin(world * 1.7)) * layer.amp
        - Math.sin(world * 4.3) * layer.amp * 0.28;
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
  // Patchy ground: dry meadow, deep pine floor and rocky benches drift
  // across the valley in broad seeded patches, not a checker quilt.
  const patch = Math.sin(x * 0.0011 + z * 0.0006) + Math.cos(z * 0.0013 - x * 0.0004)
    + Math.sin((x - z) * 0.00045) * 0.7;
  if (height > 400) return mixColor(patch > 0.4 ? "#85755f" : "#6d5f4c", "#453d4c", dusk);
  if (height > 250) return mixColor(patch > 0.7 ? "#5d7a42" : patch < -0.8 ? "#37542f" : "#46683c", "#24362c", dusk);
  return mixColor(patch > 0.9 ? "#5f7f45" : patch < -0.9 ? "#274e31" : "#33633e", "#1c3328", dusk);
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
  drawLakeGlints(ctx, camera, layout, dusk, time);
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
    const point = camera.project(tree.x, terrainHeight(layout, tree.x, tree.z), tree.z);
    if (!point || point.fwd > 2400) continue;
    if (point.x < -80 || point.x > 1400) continue;
    visible.push({ tree, point });
  }
  visible.sort((a, b) => b.point.fwd - a.point.fwd);
  for (const { tree, point } of visible) {
    const h = tree.size * point.scale * 1.7;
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
    const dark = mixColor(tree.shade > 0.66 ? "#173c28" : tree.shade > 0.33 ? "#1e4630" : "#27543a", "#12241f", dusk);
    const lit = mixColor(tree.shade > 0.5 ? "#356b45" : "#2e5f3e", "#1a2f28", dusk);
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
  // Threshold stripes and centreline dashes.
  ctx.strokeStyle = mixColor("#f4e9d4", "#d8c9a8", dusk);
  for (let i = 0; i < 9; i++) {
    const z = r.z - r.length / 2 + 70 + i * 125;
    const a = camera.project(r.x, 27, z);
    const b = camera.project(r.x, 27, z + 58);
    if (!a || !b) continue;
    ctx.lineWidth = Math.max(2, a.scale * 4.2);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Edge lights, the way home at dusk.
  const lightAlpha = lampsOn ? 1 : 0.25 + dusk * 0.75;
  for (let i = 0; i <= 10; i++) {
    const z = r.z - r.length / 2 + (r.length / 10) * i;
    for (const side of [-1, 1]) {
      const point = camera.project(r.x + side * (r.width / 2 + 8), 30, z);
      if (!point || point.fwd > 2800) continue;
      const radius = clamp(point.scale * 5.6, 2.6, 11);
      ctx.fillStyle = `rgba(255,196,86,${lightAlpha})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,170,60,${lightAlpha * 0.3})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Threshold bar across the near end.
  const thA = camera.project(r.x - r.width / 2, 28, r.z - r.length / 2 + 24);
  const thB = camera.project(r.x + r.width / 2, 28, r.z - r.length / 2 + 24);
  if (thA && thB) {
    ctx.strokeStyle = `rgba(120,255,170,${lightAlpha})`;
    ctx.lineWidth = Math.max(2, thA.scale * 4);
    ctx.beginPath(); ctx.moveTo(thA.x, thA.y); ctx.lineTo(thB.x, thB.y); ctx.stroke();
  }
  // Approach light row running out from the threshold toward the pilot.
  for (let i = 1; i <= 5; i++) {
    const point = camera.project(r.x, 30, r.z - r.length / 2 - i * 95);
    if (!point || point.fwd > 2800) continue;
    const radius = clamp(point.scale * 4, 2, 8);
    ctx.fillStyle = `rgba(255,240,205,${lightAlpha * 0.35})`;
    ctx.beginPath(); ctx.arc(point.x, point.y, radius * 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(255,244,214,${lightAlpha})`;
    ctx.beginPath(); ctx.arc(point.x, point.y, radius, 0, Math.PI * 2); ctx.fill();
  }
  // PAPI: four units beside the touchdown zone, two white and two red on
  // the glidepath, each in its own dark box with a lit lens.
  for (let i = 0; i < 4; i++) {
    const point = camera.project(r.x - r.width / 2 - 44 - i * 46, 34,
      r.z - r.length / 2 + 370);
    if (!point || point.fwd > 2800) continue;
    const box = clamp(point.scale * 34, 11, 44);
    ctx.fillStyle = "rgba(18,22,24,0.92)";
    ctx.fillRect(point.x - box / 2, point.y - box * 0.72, box, box * 0.72);
    const lens = i < 2 ? "255,244,214" : "255,64,44";
    ctx.fillStyle = `rgba(${lens},${lightAlpha * 0.35})`;
    ctx.beginPath(); ctx.arc(point.x, point.y - box * 0.36, box * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(${lens},${Math.max(lightAlpha, 0.55)})`;
    ctx.beginPath(); ctx.arc(point.x, point.y - box * 0.36, box * 0.36, 0, Math.PI * 2); ctx.fill();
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
    ctx.font = "700 17px Georgia, serif";
    ctx.textAlign = "center";
    const textWidth = ctx.measureText(label).width + 18;
    ctx.fillStyle = "rgba(22,33,27,0.88)";
    ctx.fillRect(top.x - textWidth / 2, top.y - 34, textWidth, 24);
    ctx.fillStyle = "#f4e9d4";
    ctx.fillText(label, top.x, top.y - 17);
  }
}
