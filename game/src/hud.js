// Emberline flight instruments: compass tape with heading, speed and
// altitude tapes, artificial horizon, throttle, fuel, tank and hull gauges,
// the objective banner and warnings. Lit cream on dark pine panels so every
// number reads at a glance, day or dusk.

import { clamp } from "./world.js";

const PANEL = "rgba(22,33,27,0.88)";
const CREAM = "#f4e9d4";
const AMBER = "#f6b73c";
const EMBER = "#ff7a3c";
const TEAL = "#57c4ba";

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(244,233,212,0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 13, color = CREAM, align = "left", weight = 700) {
  ctx.font = `${weight} ${size}px Georgia, serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

export function headingDegrees(plane) {
  return ((plane.heading * 180) / Math.PI % 360 + 360) % 360;
}

export function drawCompassTape(ctx, width, plane, targetBearing) {
  const w = Math.min(560, width * 0.46);
  const x = width / 2 - w / 2;
  panel(ctx, x, 14, w, 52);
  const heading = headingDegrees(plane);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 6, 18, w - 12, 44, 8);
  ctx.clip();
  const pxPerDeg = w / 112;
  for (let deg = -60; deg <= 60; deg += 5) {
    const value = Math.round((heading + deg) / 5) * 5;
    const offset = ((value - heading + 540) % 360) - 180;
    const tx = width / 2 + offset * pxPerDeg;
    const normalized = ((value % 360) + 360) % 360;
    const cardinal = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" }[normalized];
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = cardinal ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(tx, 52);
    ctx.lineTo(tx, cardinal ? 38 : 45);
    ctx.stroke();
    if (cardinal) label(ctx, cardinal, tx, 34, 16, normalized === 0 ? EMBER : CREAM, "center");
    else if (normalized % 30 === 0) label(ctx, String(normalized / 10), tx, 34, 12, CREAM, "center", 400);
  }
  if (targetBearing !== null && targetBearing !== undefined) {
    const offset = ((targetBearing - heading + 540) % 360) - 180;
    if (Math.abs(offset) < 46) {
      const tx = width / 2 + offset * pxPerDeg;
      ctx.fillStyle = TEAL;
      ctx.beginPath();
      ctx.moveTo(tx, 58); ctx.lineTo(tx - 8, 66); ctx.lineTo(tx + 8, 66);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(width / 2, 64); ctx.lineTo(width / 2 - 9, 52); ctx.lineTo(width / 2 + 9, 52);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(width / 2 - 58, 68, 116, 26, 7);
  ctx.fill();
  label(ctx, `HDG ${String(Math.round(heading)).padStart(3, "0")}°`, width / 2, 87, 17, AMBER, "center");
}

function drawTape(ctx, x, y, h, value, step, format, title, dangerBelow) {
  panel(ctx, x, y, 92, h);
  label(ctx, title, x + 46, y + 22, 13, AMBER, "center");
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 5, y + 28, 82, h - 62, 7);
  ctx.clip();
  const pxPerUnit = (h - 70) / (step * 7.5);
  const base = Math.round(value / step) * step;
  for (let i = -3; i <= 3; i++) {
    const tickValue = base + i * step;
    if (tickValue < 0) continue;
    const ty = y + h / 2 - (tickValue - value) * pxPerUnit;
    ctx.strokeStyle = dangerBelow !== undefined && tickValue < dangerBelow ? EMBER : CREAM;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + 12, ty);
    ctx.lineTo(x + 30, ty);
    ctx.stroke();
    label(ctx, format(tickValue), x + 36, ty + 5, 14, CREAM, "left", 400);
  }
  ctx.restore();
  ctx.fillStyle = "#f2b705";
  ctx.beginPath();
  ctx.roundRect(x + 8, y + h / 2 - 17, 76, 34, 6);
  ctx.fill();
  label(ctx, format(Math.round(value)), x + 46, y + h / 2 + 7, 21, "#22302a", "center");
}

export function drawSpeedAndAltitudeTapes(ctx, width, height, plane, stats) {
  const tapeHeight = Math.min(300, height * 0.42);
  const y = Math.max(height * 0.24, 146);
  drawTape(ctx, 18, y, tapeHeight, plane.speed, 20, (v) => String(v), "KNOTS", stats.stallSpeed);
  drawTape(ctx, width - 110, y, tapeHeight, plane.alt, 100, (v) => String(v), "ALT m");
}

export function drawArtificialHorizon(ctx, x, y, plane) {
  const radius = 52;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  ctx.translate(0, plane.pitch * 70);
  ctx.fillStyle = "#7fb3ac";
  ctx.fillRect(-radius - 20, -radius - 60, radius * 2 + 40, radius + 60);
  ctx.fillStyle = "#5a4630";
  ctx.fillRect(-radius - 20, 0, radius * 2 + 40, radius + 60);
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-radius, 0); ctx.lineTo(radius, 0); ctx.stroke();
  for (const pitchLine of [-20, 20]) {
    ctx.beginPath(); ctx.moveTo(-22, pitchLine); ctx.lineTo(22, pitchLine); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(244,233,212,0.6)";
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 34, y); ctx.lineTo(x - 10, y); ctx.lineTo(x, y + 8); ctx.lineTo(x + 10, y); ctx.lineTo(x + 34, y);
  ctx.stroke();
  label(ctx, "ATT", x, y + radius + 18, 12, AMBER, "center");
}

function gaugeBar(ctx, x, y, w, title, share, color, readout) {
  label(ctx, title, x, y - 6, 13, AMBER, "left");
  label(ctx, readout, x + w, y - 6, 14, CREAM, "right");
  ctx.fillStyle = "rgba(244,233,212,0.18)";
  ctx.beginPath(); ctx.roundRect(x, y, w, 15, 5); ctx.fill();
  ctx.fillStyle = color;
  if (share > 0.01) {
    ctx.beginPath(); ctx.roundRect(x, y, Math.max(12, w * clamp(share, 0, 1)), 15, 5); ctx.fill();
  }
}

export function drawEngineGauges(ctx, width, height, plane, stats) {
  const w = 252;
  const x = 18;
  const y = height - 168;
  panel(ctx, x, y, w, 150);
  gaugeBar(ctx, x + 16, y + 34, w - 32, "THROTTLE", plane.throttle, AMBER, `${Math.round(plane.throttle * 100)}%`);
  gaugeBar(ctx, x + 16, y + 74, w - 32, "FUEL", plane.fuel, plane.fuel < 0.2 ? EMBER : "#a8c686", `${Math.round(plane.fuel * 100)}%`);
  gaugeBar(ctx, x + 16, y + 114, w - 32, "WATER TANK", plane.tank, TEAL,
    `${Math.round(plane.tank * stats.tankLitres)} L`);
}

export function drawSortiePanel(ctx, width, height, state) {
  const w = 268;
  const x = width - w - 18;
  const y = height - 176;
  panel(ctx, x, y, w, 158);
  label(ctx, state.sortie.name.toUpperCase(), x + 16, y + 28, 17, CREAM, "left");
  label(ctx, state.front.name, x + 16, y + 50, 13, AMBER, "left", 400);
  gaugeBar(ctx, x + 16, y + 82, w - 32, "FIRE CONTAINED", state.contained, EMBER,
    `${Math.round(state.contained * 100)}% / ${Math.round(state.sortie.contain * 100)}%`);
  gaugeBar(ctx, x + 16, y + 122, w - 32, "HULL", state.plane.hull,
    state.plane.hull < 0.35 ? EMBER : "#a8c686", `${Math.round(state.plane.hull * 100)}%`);
  const minutes = Math.floor(Math.max(0, state.clockLeft) / 60);
  const seconds = Math.floor(Math.max(0, state.clockLeft) % 60);
  label(ctx, `CLOCK ${minutes}:${String(seconds).padStart(2, "0")}   SCORE ${state.score}`,
    x + w / 2, y + 148, 14, CREAM, "center");
}

export function drawObjectiveBanner(ctx, width, text, subtext) {
  ctx.font = "700 24px Georgia, serif";
  const titleWidth = ctx.measureText(text).width;
  ctx.font = "400 14px Georgia, serif";
  const subWidth = subtext ? ctx.measureText(subtext).width : 0;
  const w = Math.max(titleWidth, subWidth, 340) + 44;
  const x = width / 2 - w / 2;
  panel(ctx, x, 98, w, subtext ? 62 : 42);
  label(ctx, text, width / 2, 128, 24, CREAM, "center");
  if (subtext) label(ctx, subtext, width / 2, 152, 14, AMBER, "center", 400);
}

export function drawWarnings(ctx, width, height, plane, heat, stats) {
  const warnings = [];
  if (plane.stalled) warnings.push("STALL: nose down, add throttle");
  if (heat > 0.45) warnings.push("HEAT: climb away from the flames");
  if (plane.fuel < 0.18) warnings.push("FUEL LOW: runway west of the lake");
  if (plane.hull < 0.35) warnings.push("HULL DAMAGE: land and repair");
  warnings.slice(0, 2).forEach((text, i) => {
    const y = height * 0.3 + i * 40;
    ctx.font = "700 19px Georgia, serif";
    const w = ctx.measureText(text).width + 36;
    ctx.fillStyle = "rgba(146,42,14,0.92)";
    ctx.beginPath(); ctx.roundRect(width / 2 - w / 2, y, w, 32, 8); ctx.fill();
    label(ctx, text, width / 2, y + 22, 19, "#fff3e0", "center");
  });
}

export function drawDropPrediction(ctx, point, plane) {
  if (!point || plane.tank <= 0.02) return;
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(point.x, point.y, 26, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(point.x - 38, point.y); ctx.lineTo(point.x - 14, point.y);
  ctx.moveTo(point.x + 14, point.y); ctx.lineTo(point.x + 38, point.y);
  ctx.moveTo(point.x, point.y - 38); ctx.lineTo(point.x, point.y - 14);
  ctx.moveTo(point.x, point.y + 14); ctx.lineTo(point.x, point.y + 38);
  ctx.stroke();
  label(ctx, "DROP", point.x, point.y - 46, 13, TEAL, "center");
}


// Vertical speed in metres per second, from the same climb terms the flight
// model integrates: pitch and speed, tank weight, throttle margin.
export function verticalSpeed(plane) {
  return plane.pitch * plane.speed * 1.35
    - plane.tank * 0.16 * 42
    + (plane.throttle - 0.55) * 26
    - (plane.stalled ? 95 : 0);
}

function drawVsiGauge(ctx, width, height, plane) {
  const x = 18;
  const y = 14;
  const w = 92;
  const h = 118;
  panel(ctx, x, y, w, h);
  label(ctx, "VSI m/s", x + w / 2, y + 22, 13, AMBER, "center");
  const cx = x + w / 2;
  const cy = y + 70;
  const radius = 34;
  ctx.strokeStyle = "rgba(244,233,212,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, radius, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
  for (const value of [-20, -10, 0, 10, 20]) {
    const angle = Math.PI * 0.75 + ((value + 20) / 40) * Math.PI * 1.5;
    ctx.strokeStyle = value === 0 ? AMBER : CREAM;
    ctx.lineWidth = value === 0 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * (radius - 7), cy + Math.sin(angle) * (radius - 7));
    ctx.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.stroke();
    label(ctx, String(value), cx + Math.cos(angle) * (radius - 16),
      cy + Math.sin(angle) * (radius - 16) + 4, 9, CREAM, "center", 400);
  }
  const vs = verticalSpeed(plane);
  const clamped = clamp(vs, -20, 20);
  const needle = Math.PI * 0.75 + ((clamped + 20) / 40) * Math.PI * 1.5;
  ctx.strokeStyle = vs < -6 ? EMBER : TEAL;
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needle) * (radius - 4), cy + Math.sin(needle) * (radius - 4));
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill();
  label(ctx, `${vs >= 0 ? "+" : ""}${vs.toFixed(0)}`, cx, y + h - 8, 15,
    vs < -6 ? EMBER : CREAM, "center");
}

// Mini-map of the valley: lake, fire line, runway, target ring and the
// bomber as a heading triangle. North is up.
function drawMiniMap(ctx, width, height, state) {
  const w = 152;
  const h = 118;
  const x = width - w - 18;
  const y = 14;
  panel(ctx, x, y, w, h);
  label(ctx, "VALLEY", x + 12, y + 20, 12, AMBER, "left");
  label(ctx, "N", x + w - 14, y + 20, 12, CREAM, "center");
  const layout = state.layout;
  const mapX = (wx) => x + w / 2 + ((wx + 350) / 4600) * w;
  const mapY = (wz) => y + h / 2 + 8 - (wz / 4600) * h;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 5, y + 26, w - 10, h - 32, 7); ctx.clip();
  ctx.fillStyle = "rgba(46,90,60,0.55)";
  ctx.fillRect(x + 5, y + 26, w - 10, h - 32);
  // Lake.
  ctx.fillStyle = TEAL;
  ctx.beginPath();
  ctx.ellipse(mapX(layout.lake.x), mapY(layout.lake.z),
    (layout.lake.rx / 4600) * w, (layout.lake.rz / 4600) * h, 0, 0, Math.PI * 2);
  ctx.fill();
  // Runway strip west of the lake.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(mapX(layout.runway.x), mapY(layout.runway.z - layout.runway.length / 2));
  ctx.lineTo(mapX(layout.runway.x), mapY(layout.runway.z + layout.runway.length / 2));
  ctx.stroke();
  // Burning cells along the ridge.
  for (const cell of state.fireLine.cells) {
    if (cell.intensity <= 0.04) continue;
    ctx.fillStyle = EMBER;
    ctx.beginPath();
    ctx.arc(mapX(cell.x), mapY(cell.z), 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Target ring.
  if (state.targetPoint) {
    ctx.strokeStyle = state.targetKind === "lake" ? TEAL
      : state.targetKind === "runway" ? AMBER : EMBER;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(mapX(state.targetPoint.x), mapY(state.targetPoint.z), 6.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // The bomber, nose along its heading.
  const px = mapX(state.plane.x);
  const py = mapY(state.plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(state.plane.heading);
  ctx.fillStyle = "#f2b705";
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#22302a";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

// Lit cockpit strip for dusk sorties: three round amber gauges (attitude,
// vertical speed, tank) on a dark glareshield panel under the windscreen.
function drawCockpitStrip(ctx, width, height, state) {
  const w = Math.min(680, width * 0.53);
  const x = width / 2 - w / 2;
  const y = height - 134;
  const h = 98;
  ctx.fillStyle = "rgba(14,18,20,0.94)";
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x + 26, y);
  ctx.lineTo(x + w - 26, y);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(246,183,60,0.45)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const gauges = [
    { title: "ATTITUDE", cx: x + w * 0.2 },
    { title: "VERT SPEED", cx: x + w * 0.5 },
    { title: "TANK", cx: x + w * 0.8 },
  ];
  const cy = y + 40;
  const radius = 32;
  for (const gauge of gauges) {
    ctx.save();
    ctx.shadowColor = "rgba(246,183,60,0.75)";
    ctx.shadowBlur = 13;
    ctx.fillStyle = "#1c1710";
    ctx.beginPath(); ctx.arc(gauge.cx, cy, radius, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(gauge.cx, cy, radius, 0, Math.PI * 2); ctx.stroke();
    label(ctx, gauge.title, gauge.cx, y + h - 14, 12, AMBER, "center");
  }
  // Attitude ball inside the first gauge.
  const plane = state.plane;
  ctx.save();
  ctx.beginPath(); ctx.arc(gauges[0].cx, cy, radius - 3, 0, Math.PI * 2); ctx.clip();
  ctx.translate(gauges[0].cx, cy);
  ctx.rotate(-plane.roll);
  ctx.translate(0, plane.pitch * 46);
  ctx.fillStyle = "#3d5a66";
  ctx.fillRect(-radius, -radius - 14, radius * 2, radius + 14);
  ctx.fillStyle = "#4a3826";
  ctx.fillRect(-radius, 0, radius * 2, radius + 14);
  ctx.strokeStyle = "#ffd98a";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-radius, 0); ctx.lineTo(radius, 0); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "#ffd98a";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(gauges[0].cx - 17, cy); ctx.lineTo(gauges[0].cx - 5, cy);
  ctx.lineTo(gauges[0].cx, cy + 5); ctx.lineTo(gauges[0].cx + 5, cy);
  ctx.lineTo(gauges[0].cx + 17, cy);
  ctx.stroke();
  // Vertical speed needle.
  const vs = clamp(verticalSpeed(plane), -20, 20);
  const needle = Math.PI * 0.75 + ((vs + 20) / 40) * Math.PI * 1.5;
  for (const value of [-20, 0, 20]) {
    const angle = Math.PI * 0.75 + ((value + 20) / 40) * Math.PI * 1.5;
    ctx.strokeStyle = "#ffd98a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gauges[1].cx + Math.cos(angle) * (radius - 8),
      cy + Math.sin(angle) * (radius - 8));
    ctx.lineTo(gauges[1].cx + Math.cos(angle) * (radius - 2),
      cy + Math.sin(angle) * (radius - 2));
    ctx.stroke();
  }
  ctx.strokeStyle = "#ffb03c";
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(gauges[1].cx, cy);
  ctx.lineTo(gauges[1].cx + Math.cos(needle) * (radius - 5),
    cy + Math.sin(needle) * (radius - 5));
  ctx.stroke();
  label(ctx, `${verticalSpeed(plane) >= 0 ? "+" : ""}${verticalSpeed(plane).toFixed(0)}`,
    gauges[1].cx, cy + 17, 12, "#ffd98a", "center");
  // Tank arc.
  ctx.strokeStyle = "rgba(87,196,186,0.35)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(gauges[2].cx, cy, radius - 8, Math.PI * 0.75, Math.PI * 2.25);
  ctx.stroke();
  ctx.strokeStyle = TEAL;
  ctx.beginPath();
  ctx.arc(gauges[2].cx, cy, radius - 8, Math.PI * 0.75,
    Math.PI * 0.75 + clamp(plane.tank, 0, 1) * Math.PI * 1.5);
  ctx.stroke();
  label(ctx, `${Math.round(plane.tank * 100)}%`, gauges[2].cx, cy + 5, 14, "#ffd98a", "center");
}

export function drawFlightHud(ctx, width, height, state) {
  drawCompassTape(ctx, width, state.plane, state.targetBearing);
  drawVsiGauge(ctx, width, height, state.plane);
  drawMiniMap(ctx, width, height, state);
  drawSpeedAndAltitudeTapes(ctx, width, height, state.plane, state.stats);
  drawArtificialHorizon(ctx, 150, height - 252, state.plane);
  drawEngineGauges(ctx, width, height, state.plane, state.stats);
  drawSortiePanel(ctx, width, height, state);
  drawObjectiveBanner(ctx, width, state.objective, state.objectiveSub);
  drawWarnings(ctx, width, height, state.plane, state.heat, state.stats);
  if (state.sortie.dusk >= 0.65) drawCockpitStrip(ctx, width, height, state);
  label(ctx, "W/S pitch   A/D roll   Shift/Ctrl throttle   Space drop   P pause",
    width / 2, height - 14, 13, "rgba(244,233,212,0.85)", "center", 400);
}
