// TIDEBRIDGE VALE — the heads-up display.
//
// Few, huge things: the tide number that your choices made, the two
// numbered choices at a gate bridge, the keeper counting down, a map with
// the route on it, and a footer that proves the world is alive
// (delivery x of 64, district x of 8, keepers at their docks).
// Everything here is drawn from live state, never typed in advance.

import { RAISE_CM, SLUICE_CM, DROWN_CM, WIN_DELIVERIES } from "./world-data.js";

function panel(ctx, x, y, w, h, fill = "rgba(10,18,28,0.72)") {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = "rgba(244,234,210,0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, s, x, y, size, color = "#f4ead2", align = "left", weight = 700) {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function fitSize(ctx, s, maxWidth, size, weight = 800) {
  let sz = size;
  ctx.font = `${weight} ${sz}px Georgia, 'Times New Roman', serif`;
  while (ctx.measureText(s).width > maxWidth && sz > 11) {
    sz -= 0.5;
    ctx.font = `${weight} ${sz}px Georgia, 'Times New Roman', serif`;
  }
  return sz;
}

export function drawTitle(ctx, w, state) {
  // The one-sentence mechanic, readable in a two-second thumbnail.
  panel(ctx, 22, 16, Math.min(600, w - 380), 92, "rgba(10,18,28,0.66)");
  text(ctx, "TIDEBRIDGE VALE", 40, 58, 38, "#ffd98a", "left", 800);
  text(ctx, "Every bridge you raise drowns another road.", 40, 86, 20, "#f4ead2");
  text(ctx, "8 districts · 32 landmarks · 64 deliveries · 16 keepers · 6 gates", 40, 104, 15.5, "#a8c8d8");
  if (state.banner) {
    const bw = Math.min(920, w - 300);
    panel(ctx, (w - bw) / 2 + 40, 118, bw, 42, "rgba(90,32,20,0.85)");
    const sz = fitSize(ctx, state.banner, bw - 36, 21);
    text(ctx, state.banner, (w - bw) / 2 + 40 + bw / 2, 146, sz, "#ffe9b8", "center", 800);
  }
}

export function drawTideGauge(ctx, w, state) {
  // The giant number: the water level your last choice made, still moving.
  const x = w - 308, y = 16;
  panel(ctx, x, y, 286, 158);
  const cm = Math.round(state.tideCm);
  const danger = cm > 420;
  text(ctx, "VALE TIDE", x + 143, y + 30, 17, "#a8c8d8", "center", 800);
  text(ctx, `${cm >= 0 ? "+" : ""}${cm} cm`, x + 143, y + 82, 54, danger ? "#ff9a7a" : "#8ad8f0", "center", 800);
  // gauge bar toward the drowning line
  const frac = Math.max(0, Math.min(1, (cm + 360) / (DROWN_CM + 360)));
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(x + 22, y + 94, 242, 11);
  ctx.fillStyle = danger ? "#e85a3c" : "#3c9ec4";
  ctx.fillRect(x + 22, y + 94, 242 * frac, 11);
  text(ctx, `the vale drowns at +${DROWN_CM} cm`, x + 143, y + 122, 13.5, "#a8c8d8", "center");
  const k = state.nearestKeeper;
  if (k) {
    const secs = Math.max(0, Math.ceil(k.countdown));
    const clock = `${k.name} ${k.atDock ? "holds the dock" : "closes the gate"} in ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
    const sz = fitSize(ctx, clock, 262, 16.5);
    text(ctx, clock, x + 143, y + 146, sz, secs < 15 ? "#ffb3a0" : "#ffe9b8", "center", 800);
  }
}

export function drawChoices(ctx, w, h, state) {
  // Two numbered choices at every gate. Clickable, and on keys 1 and 2.
  const bw = 404, bh = 88, gap = 24;
  const x1 = w / 2 - bw - gap / 2 + 70, x2 = w / 2 + gap / 2 + 70, y = h - bh - 62;
  const near = state.nearBridge;
  const draw = (x, title, sub, col, enabled) => {
    panel(ctx, x, y, bw, bh, enabled ? "rgba(14,26,38,0.88)" : "rgba(14,26,38,0.55)");
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, 12);
    ctx.stroke();
    text(ctx, title, x + bw / 2, y + 42, 30, enabled ? col : "#8a94a0", "center", 800);
    const subSize = fitSize(ctx, sub, bw - 28, 16.5, 700);
    text(ctx, sub, x + bw / 2, y + 72, subSize, enabled ? "#f4ead2" : "#8a94a0", "center");
  };
  draw(x1, `[1] RAISE BRIDGE +${RAISE_CM} cm`,
    near ? `${near.name}: deck up, ${near.causeway} drowns forever` : "stand at a gate bridge to raise it",
    "#ffd98a", !!near && !near.raised);
  draw(x2, `[2] OPEN SLUICE ${SLUICE_CM} cm`,
    near ? `${near.keeper.name} drains the vale, prices fall` : "stand at a gate bridge to sluice",
    "#8ad8f0", !!near);
  state.choiceRects = [
    { x: x1, y, w: bw, h: bh, action: "raise" },
    { x: x2, y, w: bw, h: bh, action: "sluice" },
  ];
}

export function drawKeeperClock() {
  // The keeper's countdown lives inside the tide gauge panel now, so the
  // clock and the water it threatens are read in one glance.
}

export function drawMinimap(ctx, world, state) {
  // The map the brief demands: districts, route, drowned roads marked.
  const size = 216, x = 22, y = 128;
  panel(ctx, x, y, size, size + 34, "rgba(8,16,26,0.78)");
  text(ctx, "MAP OF THE VALE", x + size / 2, y + 26, 15, "#a8c8d8", "center", 800);
  const cx = x + size / 2, cy = y + 34 + size / 2 - 8, scale = (size / 2 - 14) / 540;
  const px = (wx) => cx + wx * scale;
  const pz = (wz) => cy + wz * scale;
  ctx.beginPath();
  ctx.arc(cx, cy, 205 * scale, 0, Math.PI * 2);
  ctx.fillStyle = "#1d5f7a";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, 520 * scale, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(244,234,210,0.25)";
  ctx.stroke();
  for (const d of world.districts) {
    ctx.beginPath();
    ctx.arc(px(d.x), pz(d.z), 52 * scale, 0, Math.PI * 2);
    ctx.fillStyle = d.flooded ? "#274b5e" : d.ground;
    ctx.fill();
    text(ctx, d.name.split(" ")[0], px(d.x), pz(d.z) + 4, 11.5, "#f4ead2", "center", 800);
  }
  for (const b of world.bridges) {
    ctx.beginPath();
    ctx.arc(px(b.x), pz(b.z), 5, 0, Math.PI * 2);
    ctx.fillStyle = b.raised ? "#ffd98a" : "#f4ead2";
    ctx.fill();
    if (b.causewayDrowned) {
      ctx.strokeStyle = "#ff7a5c";
      ctx.lineWidth = 2.4;
      const bx = px(b.x), bz = pz(b.z);
      ctx.beginPath();
      ctx.moveTo(bx - 8, bz + 10); ctx.lineTo(bx + 8, bz + 24);
      ctx.moveTo(bx + 8, bz + 10); ctx.lineTo(bx - 8, bz + 24);
      ctx.stroke();
    }
  }
  // the route: player to the place the parcel wants to go
  const dest = state.routeDest;
  if (dest) {
    ctx.strokeStyle = "#ffd98a";
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(px(state.player.x), pz(state.player.z));
    ctx.lineTo(px(dest.x), pz(dest.z));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(px(dest.x), pz(dest.z), 7 + Math.sin(state.time * 4) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = "#ffd98a";
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(px(state.player.x), pz(state.player.z), 6, 0, Math.PI * 2);
  ctx.fillStyle = "#ff5a3c";
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const v of world.vehicles) {
    ctx.fillStyle = v.color;
    ctx.fillRect(px(v.x) - 3, pz(v.z) - 3, 6, 6);
  }
}

export function drawQuest(ctx, w, state) {
  if (!state.questLine) return;
  const tw = Math.min(880, w - 340);
  const x = (w - tw) / 2 + 60;
  panel(ctx, x, 168, tw, 42, "rgba(10,18,28,0.78)");
  const sz = fitSize(ctx, state.questLine, tw - 36, 20);
  text(ctx, state.questLine, x + tw / 2, 196, sz, "#ffe9b8", "center", 800);
}

export function drawFooterProof(ctx, w, h, world, state) {
  // Proof of life, counted from the world every frame.
  const done = world.deliveries.filter((d) => d.done).length;
  const visited = world.landmarks.filter((l) => l.visited).length;
  const districtsSeen = new Set(world.landmarks.filter((l) => l.visited).map((l) => l.district)).size;
  const atDock = world.keepers.filter((k) => k.atDock).length;
  const raised = world.bridges.filter((b) => b.raised).length;
  const drowned = world.bridges.filter((b) => b.causewayDrowned).length;
  panel(ctx, 0, h - 52, w, 52, "rgba(8,14,22,0.88)");
  const parts = [
    `DELIVERY ${done} of 64`,
    `WIN AT ${WIN_DELIVERIES}`,
    `LANDMARKS ${visited} of 32`,
    `DISTRICTS ${districtsSeen} of 8`,
    `KEEPERS AT DOCKS ${atDock} of 16`,
    `RAISED ${raised} of 6`,
    `DROWNED ${drowned} of 6`,
    `GOLD ${state.gold}`,
    state.vehicle ? state.vehicle.name.toUpperCase() : "ON FOOT",
  ];
  const line = parts.join("  ·  ");
  const sz = fitSize(ctx, line, w - 36, 17.5);
  text(ctx, line, w / 2, h - 19, sz, "#f4ead2", "center", 800);
}

export function drawHelp(ctx, w, h, state) {
  const lines = state.helpLines;
  if (!lines || !lines.length) return;
  // Under the minimap, clear of the two choice buttons.
  panel(ctx, 22, 392, 436, lines.length * 23 + 20, "rgba(10,18,28,0.62)");
  lines.forEach((line, i) => {
    const sz = fitSize(ctx, line, 404, 15.5, 700);
    text(ctx, line, 38, 392 + 30 + i * 23, sz, "#d8e4ea");
  });
}

export function drawEndScreen(ctx, w, h, state) {
  ctx.fillStyle = state.won ? "rgba(20,40,30,0.55)" : "rgba(50,16,12,0.6)";
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 430, h / 2 - 190, 860, 380, "rgba(10,18,28,0.92)");
  text(ctx, state.won ? "THE VALE HOLDS" : "THE VALE DROWNS", w / 2, h / 2 - 96, 58, state.won ? "#a8f0c8" : "#ff9a7a", "center", 800);
  state.endLines.forEach((line, i) =>
    text(ctx, line, w / 2, h / 2 - 30 + i * 36, 23, "#f4ead2", "center"));
  text(ctx, "Press R to play again", w / 2, h / 2 + 140, 24, "#ffd98a", "center", 800);
}
