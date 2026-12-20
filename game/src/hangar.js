// Emberline hangar: the season map of four pine valleys, the twelve sortie
// list, the ten refits with their real stat changes, and the feats strip.
// This is where a pilot plans the next flight and spends sortie pay.

import { FEATS, FRONTS, REFITS, SORTIES, VALLEYS } from "./missions.js";
import { clamp, seededRandom } from "./world.js";

const INK = "#16211b";
const PANEL = "#1c2a21";
const CREAM = "#f4e9d4";
const AMBER = "#f6b73c";
const EMBER = "#ff7a3c";
const TEAL = "#57c4ba";
const PINE = "#2e5a3c";

function text(ctx, value, x, y, size, color, align = "left", weight = 700) {
  ctx.font = `${weight} ${size}px Georgia, serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function panelBox(ctx, x, y, w, h, fill = PANEL) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(244,233,212,0.28)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function drawSeasonMap(ctx, x, y, w, h, state) {
  panelBox(ctx, x, y, w, h, "#20362a");
  text(ctx, "Season map: four pine valleys", x + 18, y + 32, 19, CREAM);
  const rng = seededRandom(20261220);
  // Valley bands with ridge teeth and a lake in each.
  VALLEYS.forEach((valley, i) => {
    const bandY = y + 52 + i * ((h - 74) / 4);
    const bandH = (h - 74) / 4 - 8;
    ctx.fillStyle = valley.hue;
    ctx.beginPath();
    ctx.roundRect(x + 14, bandY, w - 28, bandH, 9);
    ctx.fill();
    ctx.fillStyle = "rgba(22,33,27,0.55)";
    ctx.beginPath();
    ctx.moveTo(x + 14, bandY + bandH);
    for (let sx = 0; sx <= w - 28; sx += 22) {
      ctx.lineTo(x + 14 + sx, bandY + bandH - 12 - Math.abs(Math.sin(sx * 0.05 + i * 2)) * 20);
    }
    ctx.lineTo(x + w - 14, bandY + bandH);
    ctx.closePath();
    ctx.fill();
    // Lake ellipse and fire dots for this valley's sorties.
    ctx.fillStyle = "#2a7f7a";
    ctx.beginPath();
    ctx.ellipse(x + w * 0.3, bandY + bandH * 0.58, 52, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, valley.lake, x + w * 0.3, bandY + bandH * 0.58 + 5, 11, "#eaf6f2", "center");
    SORTIES.forEach((sortie, sortieIndex) => {
      if (sortie.valley !== i) return;
      const slot = sortieIndex % 3;
      const px = x + w * (0.58 + slot * 0.14);
      const py = bandY + bandH * 0.42;
      const done = state.completed.includes(sortie.id);
      const selected = sortieIndex === state.selectedSortie;
      ctx.fillStyle = done ? TEAL : EMBER;
      ctx.beginPath();
      ctx.arc(px, py, selected ? 11 : 8, 0, Math.PI * 2);
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = AMBER;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(px, py, 16, 0, Math.PI * 2); ctx.stroke();
      }
      text(ctx, String(sortieIndex + 1), px, py + 4, 11, INK, "center");
    });
    text(ctx, valley.name, x + 26, bandY + 22, 16, CREAM);
    text(ctx, valley.ridge, x + 26, bandY + 40, 12, "rgba(244,233,212,0.8)", "left", 400);
  });
  // Scatter of pine marks for texture.
  ctx.fillStyle = "rgba(244,233,212,0.16)";
  for (let i = 0; i < 60; i++) {
    const px = x + 20 + rng() * (w - 40);
    const py = y + 56 + rng() * (h - 80);
    ctx.beginPath();
    ctx.moveTo(px, py - 7); ctx.lineTo(px - 4, py + 4); ctx.lineTo(px + 4, py + 4);
    ctx.closePath(); ctx.fill();
  }
}

export function drawSortieList(ctx, x, y, w, h, state) {
  panelBox(ctx, x, y, w, h);
  const active = state.focusList === "sorties";
  text(ctx, "12 sorties", x + 16, y + 30, 19, active ? AMBER : CREAM);
  text(ctx, active ? "W/S choose, Enter flies" : "Tab to choose here", x + w - 14, y + 30, 12, "rgba(244,233,212,0.75)", "right", 400);
  const rowH = (h - 52) / SORTIES.length;
  SORTIES.forEach((sortie, i) => {
    const rowY = y + 42 + i * rowH;
    const selected = i === state.selectedSortie;
    if (selected) {
      ctx.fillStyle = "rgba(242,183,5,0.9)";
      ctx.beginPath(); ctx.roundRect(x + 8, rowY, w - 16, rowH - 3, 6); ctx.fill();
    }
    const main = selected ? INK : CREAM;
    const sub = selected ? "#4a3a10" : "rgba(244,233,212,0.72)";
    const done = state.completed.includes(sortie.id);
    text(ctx, `${i + 1}. ${sortie.name}`, x + 16, rowY + rowH * 0.62, 14.5, main);
    text(ctx, `${VALLEYS[sortie.valley].name} · ${FRONTS[sortie.front].name.split(" ")[0]} · $${sortie.reward}${done ? " · done" : ""}`,
      x + w - 14, rowY + rowH * 0.62, 11.5, sub, "right", 400);
  });
}

export function drawRefitList(ctx, x, y, w, h, state) {
  panelBox(ctx, x, y, w, h);
  const active = state.focusList === "refits";
  text(ctx, "Hangar refits", x + 16, y + 30, 19, active ? AMBER : CREAM);
  text(ctx, `Pay $${state.pay}`, x + w - 14, y + 30, 15, TEAL, "right");
  const rowH = (h - 52) / REFITS.length;
  REFITS.forEach((refit, i) => {
    const rowY = y + 42 + i * rowH;
    const selected = i === state.selectedRefit;
    const fitted = state.fittedRefits.includes(refit.id);
    if (selected) {
      ctx.fillStyle = "rgba(87,196,186,0.9)";
      ctx.beginPath(); ctx.roundRect(x + 8, rowY, w - 16, rowH - 3, 6); ctx.fill();
    }
    const main = selected ? INK : CREAM;
    const sub = selected ? "#173f3a" : "rgba(244,233,212,0.72)";
    text(ctx, refit.name, x + 16, rowY + rowH * 0.44, 14, main);
    text(ctx, refit.note, x + 16, rowY + rowH * 0.8, 11, sub, "left", 400);
    text(ctx, fitted ? "FITTED" : `$${refit.cost}`, x + w - 14, rowY + rowH * 0.55, 13,
      fitted ? (selected ? INK : TEAL) : (selected ? INK : AMBER), "right");
  });
}

export function drawFeatsStrip(ctx, x, y, w, h, state) {
  panelBox(ctx, x, y, w, h);
  text(ctx, `Feats ${state.feats.length} of ${FEATS.length}`, x + 16, y + 26, 16, CREAM);
  const recent = state.feats.slice(-4);
  const shown = recent.length ? recent : ["first-drop"];
  shown.forEach((featId, i) => {
    const feat = FEATS.find((item) => item.id === featId);
    if (!feat) return;
    const fx = x + 170 + i * ((w - 190) / 4);
    ctx.fillStyle = state.feats.includes(featId) ? AMBER : "rgba(244,233,212,0.25)";
    ctx.beginPath(); ctx.arc(fx + 8, y + h / 2, 7, 0, Math.PI * 2); ctx.fill();
    text(ctx, feat.name, fx + 22, y + h / 2 - 2, 13, CREAM);
    text(ctx, feat.rule, fx + 22, y + h / 2 + 15, 10.5, "rgba(244,233,212,0.7)", "left", 400);
  });
}

export function drawHangarScreen(ctx, width, height, state) {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#2c4636");
  sky.addColorStop(0.5, "#1e3328");
  sky.addColorStop(1, INK);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  text(ctx, "EMBERLINE", 28, 52, 40, CREAM);
  text(ctx, "Water-bomber firewatch over the pine ridges", 30, 80, 17, AMBER, "left", 400);
  const sortie = SORTIES[state.selectedSortie];
  text(ctx, `Next sortie: ${sortie.name} in ${VALLEYS[sortie.valley].name}. ${sortie.brief}`,
    width - 28, 44, 14.5, CREAM, "right", 400);
  text(ctx, `${FRONTS[sortie.front].name}: ${FRONTS[sortie.front].brief}`,
    width - 28, 66, 13, "rgba(244,233,212,0.8)", "right", 400);
  text(ctx, `Contain ${Math.round(sortie.contain * 100)}% of the line. Pay $${sortie.reward}.`,
    width - 28, 86, 13, TEAL, "right");

  const top = 102;
  const mainH = height - top - 118;
  const mapW = width * 0.3;
  const listW = width * 0.345;
  drawSeasonMap(ctx, 22, top, mapW, mainH, state);
  drawSortieList(ctx, 22 + mapW + 14, top, listW, mainH, state);
  drawRefitList(ctx, 22 + mapW + listW + 28, top, width - mapW - listW - 72, mainH, state);
  drawFeatsStrip(ctx, 22, top + mainH + 12, width - 44, 62, state);
  text(ctx, "Tab switches list   W/S choose   Enter flies or fits refit   Scoop low over the lake ring, drop with Space",
    width / 2, height - 16, 14, "rgba(244,233,212,0.9)", "center", 400);
}

export function drawPauseOverlay(ctx, width, height, state) {
  ctx.fillStyle = "rgba(18,26,20,0.72)";
  ctx.fillRect(0, 0, width, height);
  panelBox(ctx, width / 2 - 300, height / 2 - 190, 600, 380);
  text(ctx, "Paused on the fire line", width / 2, height / 2 - 128, 30, CREAM, "center");
  const lines = [
    "W / S pitch, A / D roll, Shift and Control throttle.",
    "Scoop: fly low and steady over the lake until the tank fills.",
    "Drop: Space or click. The teal ring predicts where water lands.",
    "Wind pushes the drop sideways. Aim upwind in a crosswind.",
    "Heat damages the hull low over flames. Fuel and clock are real.",
    "Land on the runway west of the lake to repair and refuel.",
    "",
    "P or Escape resumes. R restarts the sortie. H returns to hangar.",
  ];
  lines.forEach((line, i) => {
    text(ctx, line, width / 2, height / 2 - 82 + i * 32, 16, i === lines.length - 1 ? AMBER : CREAM, "center", 400);
  });
}

export function drawSortieResult(ctx, width, height, state) {
  ctx.fillStyle = "rgba(18,26,20,0.68)";
  ctx.fillRect(0, 0, width, height);
  panelBox(ctx, width / 2 - 320, height / 2 - 200, 640, 400);
  const won = state.result === "won";
  text(ctx, won ? "Fire line held" : "Sortie over", width / 2, height / 2 - 132, 36, won ? TEAL : EMBER, "center");
  text(ctx, state.resultText, width / 2, height / 2 - 92, 17, CREAM, "center", 400);
  const rows = [
    ["Sortie", `${state.sortie.name}, ${VALLEYS[state.sortie.valley].name}`],
    ["Contained", `${Math.round(state.contained * 100)}% of the line`],
    ["Drops landed", String(state.dropsLanded)],
    ["Score", String(state.score)],
    ["Pay earned", won ? `$${state.sortie.reward}` : "$0"],
    ["Hull remaining", `${Math.round(state.plane.hull * 100)}%`],
  ];
  rows.forEach(([name, value], i) => {
    const y = height / 2 - 44 + i * 36;
    text(ctx, name, width / 2 - 220, y, 16, "rgba(244,233,212,0.75)", "left", 400);
    text(ctx, value, width / 2 + 220, y, 17, CREAM, "right");
  });
  text(ctx, "Enter returns to the hangar. R flies this sortie again.",
    width / 2, height / 2 + 168, 15, AMBER, "center", 400);
}

export function clampSelection(state) {
  state.selectedSortie = clamp(state.selectedSortie, 0, SORTIES.length - 1);
  state.selectedRefit = clamp(state.selectedRefit, 0, REFITS.length - 1);
}
