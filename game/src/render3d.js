// TIDEBRIDGE VALE — a hand-rolled perspective renderer.
//
// No engine, no library, no network: every polygon in the vale is projected
// here with plain trigonometry and painted far-to-near on a 2D canvas.
// The camera sits low and close so a gate bridge fills the frame the way
// a real span fills your eyes when you stand under it — the flood has to
// read at thumbnail size, so the subjects are big and the HUD is not.

export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

export function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) + (((pb >> s) & 255) - ((pa >> s) & 255)) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

// Water height in world metres for a tide reading in centimetres.
// Exaggerated on purpose: +240 cm must visibly swallow a causeway.
export function waterY(tideCm) {
  return -3.2 + tideCm * 0.028;
}

export class Camera {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.x = 0; this.y = 40; this.z = 0;
    this.yaw = 0; this.pitch = -0.32;
    this.fov = 1.15;
  }
  basis() {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    // forward, right, up in world space
    this.f = { x: sy * cp, y: sp, z: -cy * cp };
    this.r = { x: cy, y: 0, z: sy };
    this.u = {
      x: this.r.y * this.f.z - this.r.z * this.f.y,
      y: this.r.z * this.f.x - this.r.x * this.f.z,
      z: this.r.x * this.f.y - this.r.y * this.f.x,
    };
    this.focal = (this.h / 2) / Math.tan(this.fov / 2);
  }
  project(x, y, z) {
    const dx = x - this.x, dy = y - this.y, dz = z - this.z;
    const cx = dx * this.r.x + dy * this.r.y + dz * this.r.z;
    const cy2 = dx * this.u.x + dy * this.u.y + dz * this.u.z;
    const cz = dx * this.f.x + dy * this.f.y + dz * this.f.z;
    if (cz < 1.2) return null;
    return {
      x: this.w / 2 + (cx / cz) * this.focal,
      y: this.h / 2 - (cy2 / cz) * this.focal,
      depth: cz,
      scale: this.focal / cz,
    };
  }
}

class Painter {
  constructor(ctx, w = 1280, h = 720) { this.ctx = ctx; this.w = w; this.h = h; this.items = []; this.labels = []; }
  poly(pts, fill, opts = {}) {
    if (pts.some((p) => !p)) return;
    // Mean depth, not max: a huge ground or water polygon must not sort
    // as if it were all at its farthest corner and slice through houses.
    const depth = pts.reduce((sum, p) => sum + p.depth, 0) / pts.length;
    this.items.push({ pts, fill, depth, alpha: opts.alpha ?? 1, stroke: opts.stroke, line: opts.line ?? 1 });
  }
  label(x, y, depth, text, opts = {}) {
    this.labels.push({ x, y, depth, text, ...opts });
  }
  flush() {
    const { ctx } = this;
    this.items.sort((a, b) => b.depth - a.depth);
    for (const it of this.items) {
      ctx.globalAlpha = it.alpha;
      ctx.beginPath();
      ctx.moveTo(it.pts[0].x, it.pts[0].y);
      for (let i = 1; i < it.pts.length; i++) ctx.lineTo(it.pts[i].x, it.pts[i].y);
      ctx.closePath();
      ctx.fillStyle = it.fill;
      ctx.fill();
      if (it.stroke) { ctx.strokeStyle = it.stroke; ctx.lineWidth = it.line; ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
    this.items = [];
  }
  flushLabels() {
    const { ctx } = this;
    this.labels.sort((a, b) => b.depth - a.depth);
    for (const l of this.labels) {
      const size = l.size ?? 15;
      l.x = Math.max(110, Math.min(this.w - 110, l.x));
      l.y = Math.max(226, Math.min(this.h - 170, l.y));
      ctx.font = `${l.bold ? "800 " : "700 "}${size}px Georgia, 'Times New Roman', serif`;
      ctx.textAlign = "center";
      const w = ctx.measureText(l.text).width;
      ctx.fillStyle = "rgba(10,16,24,0.62)";
      const pad = 7;
      ctx.beginPath();
      ctx.roundRect(l.x - w / 2 - pad, l.y - size - 4, w + pad * 2, size + 11, 6);
      ctx.fill();
      ctx.fillStyle = l.color ?? "#f4ead2";
      ctx.fillText(l.text, l.x, l.y);
    }
    this.labels = [];
  }
}

function box(cam, paint, x, z, w, d, h, rot, colors, yBase = 0) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const corner = (lx, lz, y) => cam.project(x + lx * c - lz * s, yBase + y, z + lx * s + lz * c);
  const hw = w / 2, hd = d / 2;
  const b = [corner(-hw, -hd, 0), corner(hw, -hd, 0), corner(hw, hd, 0), corner(-hw, hd, 0)];
  const t = [corner(-hw, -hd, h), corner(hw, -hd, h), corner(hw, hd, h), corner(-hw, hd, h)];
  if (b.some((p) => !p) && t.some((p) => !p)) return;
  const faces = [
    [b[0], b[1], t[1], t[0], colors[0]],
    [b[1], b[2], t[2], t[1], colors[1]],
    [b[2], b[3], t[3], t[2], colors[2]],
    [b[3], b[0], t[0], t[3], colors[3]],
  ];
  for (const [p1, p2, p3, p4, col] of faces) {
    if (p1 && p2 && p3 && p4) paint.poly([p1, p2, p3, p4], col);
  }
  if (t.every(Boolean)) paint.poly(t, colors[4]);
  return { b, t };
}

function roofPrism(cam, paint, x, z, w, d, h, rise, rot, color, yBase = 0) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const pt = (lx, lz, y) => cam.project(x + lx * c - lz * s, yBase + y, z + lx * s + lz * c);
  const hw = w / 2 + 1.2, hd = d / 2 + 1.2;
  const e = [pt(-hw, -hd, h), pt(hw, -hd, h), pt(hw, hd, h), pt(-hw, hd, h)];
  const r1 = pt(-hw, 0, h + rise), r2 = pt(hw, 0, h + rise);
  if (e.every(Boolean) && r1 && r2) {
    paint.poly([e[0], e[1], r2, r1], shade(color, 1.12));
    paint.poly([e[2], e[3], r1, r2], shade(color, 0.72));
    paint.poly([e[1], e[2], r2], shade(color, 0.9));
    paint.poly([e[3], e[0], r1], shade(color, 0.82));
  }
}

function drawSky(ctx, w, h, sky, time) {
  const g = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  g.addColorStop(0, sky.top);
  g.addColorStop(0.55, sky.mid);
  g.addColorStop(1, sky.low);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // sun or moon, big enough to anchor the frame
  const sx = w * sky.sunX, sy = h * sky.sunY;
  const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 190);
  glow.addColorStop(0, sky.glow);
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(sx - 200, sy - 200, 400, 400);
  ctx.beginPath();
  ctx.arc(sx, sy, sky.sunR, 0, Math.PI * 2);
  ctx.fillStyle = sky.sun;
  ctx.fill();
  if (sky.stars) {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < 130; i++) {
      const x = ((i * 173.3) % w), y = ((i * 97.7) % (h * 0.45));
      ctx.fillRect(x, y, i % 7 === 0 ? 2.4 : 1.3, i % 7 === 0 ? 2.4 : 1.3);
    }
  }
  // slow clouds
  ctx.fillStyle = sky.cloud;
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 311 + time * (4 + i)) % (w + 360)) - 180;
    const cy = 36 + (i % 3) * 44 + Math.sin(time * 0.2 + i) * 5;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.ellipse(cx + k * 42 - 60, cy + (k % 2) * 9, 58 - k * 7, 17 - k * 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // far mountain ring, two ridges
  for (const [base, amp, col, seed] of [[0.60, 0.16, sky.ridgeFar, 3], [0.66, 0.12, sky.ridgeNear, 7]]) {
    ctx.beginPath();
    ctx.moveTo(0, h * base + 40);
    for (let x = 0; x <= w; x += 32) {
      const y = h * base - Math.abs(Math.sin(x * 0.004 * seed + seed)) * h * amp - Math.sin(x * 0.017 + seed * 2) * 14;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h * base + 60);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  }
}

export const SKIES = {
  morning: { top: "#2e5f8a", mid: "#7fb2c9", low: "#f2d8a7", sun: "#fff3c4", glow: "rgba(255,224,150,0.55)", sunX: 0.78, sunY: 0.20, sunR: 44, cloud: "rgba(255,252,244,0.75)", ridgeFar: "#5d7f96", ridgeNear: "#46626e", fog: "rgba(242,216,167,0.20)", night: 0 },
  noon: { top: "#2a6db0", mid: "#8ec9e8", low: "#dff0e2", sun: "#fffbe8", glow: "rgba(255,250,200,0.5)", sunX: 0.30, sunY: 0.14, sunR: 40, cloud: "rgba(255,255,255,0.85)", ridgeFar: "#6d93a8", ridgeNear: "#4f7268", fog: "rgba(220,240,230,0.14)", night: 0 },
  dusk: { top: "#3a2d5e", mid: "#b85a6e", low: "#f7a54d", sun: "#ffd98a", glow: "rgba(255,160,80,0.6)", sunX: 0.16, sunY: 0.42, sunR: 58, cloud: "rgba(90,50,80,0.55)", ridgeFar: "#5e4468", ridgeNear: "#3e3350", fog: "rgba(247,165,77,0.18)", night: 0.35 },
  night: { top: "#0a1226", mid: "#1c2c4e", low: "#33506e", sun: "#f2ecd8", glow: "rgba(220,230,255,0.35)", sunX: 0.82, sunY: 0.16, sunR: 34, cloud: "rgba(30,42,70,0.7)", ridgeFar: "#24344e", ridgeNear: "#18263a", fog: "rgba(40,60,90,0.22)", night: 1, stars: true },
};

function drawGroundAndWater(cam, paint, world, state) {
  const wy = waterY(state.tideCm);
  const SEG = 72;
  // district land ring: one sector per district, its own ground colour
  for (let i = 0; i < SEG; i++) {
    const a1 = (i / SEG) * Math.PI * 2, a2 = ((i + 1) / SEG) * Math.PI * 2;
    const district = world.districts[Math.floor(((a1 + Math.PI / 2) / (Math.PI * 2)) * 8 + 8) % 8];
    const flooded = district.flooded;
    const col = flooded ? mixHex(district.ground, "#274b5e", 0.55) : district.ground;
    // radial bands, so the painter can sort shore against street against hill
    const bands = [205, 285, 370, 455, 540];
    for (let b = 0; b < bands.length - 1; b++) {
      const rIn = bands[b], rOut = bands[b + 1];
      const pts = [
        cam.project(Math.cos(a1) * rIn, 0, Math.sin(a1) * rIn),
        cam.project(Math.cos(a2) * rIn, 0, Math.sin(a2) * rIn),
        cam.project(Math.cos(a2) * rOut, 0, Math.sin(a2) * rOut),
        cam.project(Math.cos(a1) * rOut, 0, Math.sin(a1) * rOut),
      ];
      if (pts.every(Boolean)) paint.poly(pts, shade(col, (i + b) % 2 ? 0.94 : 1.03));
    }
    // shore shelf sloping into the lake
    const shelf = [
      cam.project(Math.cos(a1) * 150, -7, Math.sin(a1) * 150),
      cam.project(Math.cos(a2) * 150, -7, Math.sin(a2) * 150),
      cam.project(Math.cos(a2) * 205, 0, Math.sin(a2) * 205),
      cam.project(Math.cos(a1) * 205, 0, Math.sin(a1) * 205),
    ];
    if (shelf.every(Boolean)) paint.poly(shelf, shade(col, 0.7));
  }
  // the lake itself, at whatever height your choices have made it,
  // in rings so near water paints over far shore and not through houses
  // the flood spreads outward as the tide climbs: at +240 cm it takes the
  // causeways and shore roads, at +680 cm it is at the rooftops
  const waterR = 232 + Math.max(0, state.tideCm) * 0.22;
  const rings = [0, 0.3, 0.55, 0.78, 0.92, 1].map((f) => f * waterR);
  for (let i = 0; i < SEG; i++) {
    const a1 = (i / SEG) * Math.PI * 2, a2 = ((i + 1) / SEG) * Math.PI * 2;
    const wave = Math.sin(state.time * 1.6 + i * 0.9) * 0.35;
    for (let b = 0; b < rings.length - 1; b++) {
      const rIn = rings[b], rOut = rings[b + 1];
      const pts = [
        cam.project(Math.cos(a1) * rIn, wy, Math.sin(a1) * rIn),
        cam.project(Math.cos(a2) * rIn, wy, Math.sin(a2) * rIn),
        cam.project(Math.cos(a2) * rOut, wy - wave, Math.sin(a2) * rOut),
        cam.project(Math.cos(a1) * rOut, wy + wave, Math.sin(a1) * rOut),
      ];
      if (pts.every(Boolean)) {
        paint.poly(pts, (i + b) % 2 ? "#1d5f7a" : "#256f8c", { alpha: 0.86 });
      }
    }
  }
  // foam rings breathing at the shore
  for (let ring = 0; ring < 3; ring++) {
    const r = waterR - 12 - ring * 30 + Math.sin(state.time * 1.3 + ring * 2) * 5;
    const pts = [];
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      const p = cam.project(Math.cos(a) * r, wy + 0.25, Math.sin(a) * r);
      if (p) pts.push(p);
    }
    if (pts.length > 2) paint.poly(pts, "rgba(240,250,255,0.20)");
  }
}

function drawCauseway(cam, paint, bridge, state) {
  // The low stone road beside each gate bridge. When the bridge is raised
  // this is what your +240 cm takes: stones under green water, forever.
  const c = Math.cos(bridge.angle), s = Math.sin(bridge.angle);
  const ox = -s * 34, oz = c * 34;
  const wy = waterY(state.tideCm);
  for (let i = -5; i <= 5; i++) {
    const lx = i * 13;
    const x = bridge.x + ox + lx * c, z = bridge.z + oz + lx * s;
    const sunk = bridge.causewayDrowned;
    const y = sunk ? Math.min(1.2, wy - 2.6) : 1.6;
    box(cam, paint, x, z, 11, 13, 2.2, bridge.angle,
      [shade("#8a7f6a", 0.8), shade("#8a7f6a", 0.95), shade("#8a7f6a", 0.7), shade("#8a7f6a", 1.05), sunk ? "#3d6a72" : "#a89a7e"], y);
  }
  const p = cam.project(bridge.x + ox, Math.max(wy, 2) + 7, bridge.z + oz);
  if (p && p.depth < 300) {
    paint.label(p.x, p.y, p.depth,
      bridge.causewayDrowned ? `${bridge.causeway} — DROWNED by your +240 cm` : bridge.causeway,
      { size: 14, color: bridge.causewayDrowned ? "#ffb3a0" : "#e8dfc8" });
  }
}

function drawBridge(cam, paint, bridge, state) {
  // The hero subject: two stone towers, a timber deck that physically
  // rises +240 cm when raised, chains, banners, and the keeper's wheel.
  const lift = bridge.raised ? 11 : 0;
  const deckY = 13 + lift + Math.sin(state.time * 0.8 + bridge.id) * (bridge.raised ? 0.25 : 0);
  const c = Math.cos(bridge.angle), s = Math.sin(bridge.angle);
  const at = (lx, lz, y) => cam.project(bridge.x + lx * c - lz * s, y, bridge.z + lx * s + lz * c);
  const stone = ["#6d6252", "#7d7260", "#5d5346", "#8a7f6c", "#978a74"];
  for (const side of [-1, 1]) {
    const tx = bridge.x + side * 52 * c, tz = bridge.z + side * 52 * s;
    box(cam, paint, tx, tz, 19, 21, 58 + lift * 0.4, bridge.angle,
      stone.map((col) => shade(col, side < 0 ? 0.92 : 1.05)), -4);
    roofPrism(cam, paint, tx, tz, 20, 22, 54 + lift * 0.4, 11, bridge.angle, "#a03c28", -4);
    // banner on each tower, vale colours
    const b1 = at(side * 52 - 4, -9.5, 38 + lift * 0.4), b2 = at(side * 52 + 4, -9.5, 38 + lift * 0.4);
    const b3 = at(side * 52 + 4, -9.5, 26), b4 = at(side * 52 - 4, -9.5, 26);
    if (b1 && b2 && b3 && b4) paint.poly([b1, b2, b3, b4], bridge.raised ? "#e8b13c" : "#2e7a8c");
  }
  // deck: planks across the span
  for (let i = 0; i < 9; i++) {
    const lx = -48 + i * 12;
    const arch = Math.sin((i / 8) * Math.PI) * 5;
    const px = bridge.x + (lx + 6) * c, pz = bridge.z + (lx + 6) * s;
    box(cam, paint, px, pz, 12.4, 15, 2.4, bridge.angle,
      ["#7a5230", "#8a5f38", "#6b472a", "#96683e", bridge.raised ? "#c98d4a" : "#a8763f"], deckY + arch);
  }
  // rails + chains up to the towers
  for (const sideZ of [-7.2, 7.2]) {
    for (let i = 0; i < 8; i++) {
      const lx1 = -48 + i * 12, lx2 = lx1 + 12;
      const a1 = Math.sin((i / 8) * Math.PI) * 5, a2 = Math.sin(((i + 1) / 8) * Math.PI) * 5;
      const p1 = at(lx1, sideZ, deckY + a1 + 4.6), p2 = at(lx2, sideZ, deckY + a2 + 4.6);
      const p3 = at(lx2, sideZ, deckY + a2 + 3.4), p4 = at(lx1, sideZ, deckY + a1 + 3.4);
      if (p1 && p2 && p3 && p4) paint.poly([p1, p2, p3, p4], "#5d3d22");
      const ch1 = at(lx1, sideZ, deckY + a1 + 5), ch2 = at(lx2, sideZ, deckY + a2 + 5);
      const tw = at(lx1 < 0 ? -52 : 52, sideZ, 44 + lift * 0.4);
      if (ch1 && ch2 && tw && i % 2 === 0) paint.poly([ch1, ch2, tw], "rgba(40,36,32,0.55)");
    }
  }
  const label = cam.project(bridge.x, deckY + 30, bridge.z);
  if (label && label.depth < 340) {
    paint.label(label.x, label.y, label.depth,
      bridge.raised ? `${bridge.name} — RAISED +240 cm` : bridge.name,
      { size: 17, bold: true, color: bridge.raised ? "#ffd98a" : "#f4ead2" });
  }
}

function drawHouse(cam, paint, house, district, state) {
  const dist = Math.hypot(house.x - cam.x, house.z - cam.z);
  if (dist > 620) return;
  const wall = house.seed < 0.33 ? "#e6d7b8" : house.seed < 0.66 ? "#d9c39a" : "#cbb490";
  const flooded = district.flooded;
  const yBase = flooded ? -2.5 : 0;
  box(cam, paint, house.x, house.z, house.w, house.d, house.h, house.rot,
    [shade(wall, 0.82), shade(wall, 1.0), shade(wall, 0.68), shade(wall, 0.92), shade(district.roof, 0.9)], yBase);
  roofPrism(cam, paint, house.x, house.z, house.w, house.d, house.h, house.w * 0.34, house.rot, district.roof, yBase);
  // lit windows when the light goes
  if (state.sky.night > 0.2 && dist < 340) {
    const c = Math.cos(house.rot), s = Math.sin(house.rot);
    for (let i = 0; i < 3; i++) {
      const lx = (house.seed * 7 + i * 2.6) % house.w - house.w / 2;
      const p = cam.project(house.x + lx * c + (house.d / 2 + 0.2) * s, yBase + 4 + i * 4.5, house.z + lx * s - (house.d / 2 + 0.2) * c);
      if (p) {
        const sz = Math.max(2, p.scale * 1.5);
        paint.poly([
          { x: p.x - sz, y: p.y - sz, depth: p.depth }, { x: p.x + sz, y: p.y - sz, depth: p.depth },
          { x: p.x + sz, y: p.y + sz, depth: p.depth }, { x: p.x - sz, y: p.y + sz, depth: p.depth },
        ], "#ffd98a");
      }
    }
  }
}

function drawLandmark(cam, paint, lm, district, state) {
  const dist = Math.hypot(lm.x - cam.x, lm.z - cam.z);
  if (dist > 700) return;
  const isTarget = state.targetLandmark === lm.id;
  const isPickup = state.pickupLandmark === lm.id;
  box(cam, paint, lm.x, lm.z, 13, 13, lm.height, lm.id * 0.7,
    ["#9a8a72", "#aa9a7e", "#85755e", "#b3a284", "#c2b294"], district.flooded ? -2 : 0);
  roofPrism(cam, paint, lm.x, lm.z, 14, 14, lm.height, 8, lm.id * 0.7, district.roof, district.flooded ? -2 : 0);
  // beacon pillar on the place the route wants you to reach
  if (isTarget || isPickup) {
    const col = isTarget ? "rgba(255,205,80,0.5)" : "rgba(120,230,190,0.5)";
    const top = cam.project(lm.x, lm.height + 95 + Math.sin(state.time * 2.4) * 4, lm.z);
    const bl = cam.project(lm.x - 5, lm.height, lm.z), br = cam.project(lm.x + 5, lm.height, lm.z);
    if (top && bl && br) paint.poly([bl, br, top], col);
    const p = cam.project(lm.x, lm.height + 22, lm.z);
    if (p) paint.label(p.x, p.y, p.depth, `${isTarget ? "DELIVER TO" : "PICK UP AT"} ${lm.name}`, { size: 16, bold: true, color: isTarget ? "#ffd98a" : "#a8f0d0" });
  } else if (dist < 230) {
    const p = cam.project(lm.x, lm.height + 14, lm.z);
    if (p) paint.label(p.x, p.y, p.depth, lm.name, { size: 13, color: "#e8dfc8" });
  }
}

function drawFigure(cam, paint, x, z, yBase, scale, colors, heading, walkPhase) {
  // A person big enough to read: coat, head, swinging arms, parcel on back.
  const bob = Math.abs(Math.sin(walkPhase)) * 0.5 * scale;
  const swing = Math.sin(walkPhase) * 2.2 * scale;
  box(cam, paint, x, z, 2.6 * scale, 1.8 * scale, 4.6 * scale, heading,
    colors.coat, yBase + 2.2 * scale + bob);
  const head = cam.project(x, yBase + (2.2 + 4.6 + 1.5) * scale + bob, z);
  if (head) {
    const r = Math.max(2.5, head.scale * 1.35 * scale);
    paint.poly([
      { x: head.x - r, y: head.y - r, depth: head.depth }, { x: head.x + r, y: head.y - r, depth: head.depth },
      { x: head.x + r, y: head.y + r, depth: head.depth }, { x: head.x - r, y: head.y + r, depth: head.depth },
    ], colors.skin);
    // hat brim
    paint.poly([
      { x: head.x - r * 1.7, y: head.y - r * 0.75, depth: head.depth }, { x: head.x + r * 1.7, y: head.y - r * 0.75, depth: head.depth },
      { x: head.x + r * 1.7, y: head.y - r * 0.35, depth: head.depth }, { x: head.x - r * 1.7, y: head.y - r * 0.35, depth: head.depth },
    ], colors.hat);
  }
  for (const side of [-1, 1]) {
    const lx = Math.cos(heading) * side * 1.9 * scale, lz = -Math.sin(heading) * side * 1.9 * scale;
    box(cam, paint, x + lx, z + lz, 0.9 * scale, 0.9 * scale, 3.4 * scale, heading,
      colors.coat, yBase + 2.6 * scale + bob + (side < 0 ? swing * 0.3 : -swing * 0.3));
    const fx = Math.sin(heading) * (side < 0 ? swing : -swing);
    const fz = -Math.cos(heading) * (side < 0 ? swing : -swing);
    box(cam, paint, x + lx * 0.55 + fx, z + lz * 0.55 + fz, 1.1 * scale, 1.1 * scale, 2.4 * scale, heading,
      colors.legs, yBase);
  }
  return head;
}

function drawVehicle(cam, paint, v, state, occupied) {
  const dist = Math.hypot(v.x - cam.x, v.z - cam.z);
  if (dist > 640) return;
  const wy = waterY(state.tideCm);
  const bob = Math.sin(state.time * 1.8 + v.x) * 0.35;
  let y = 0;
  if (v.fly > 0) y = occupied ? v.fly + Math.sin(state.time * 1.2) * 1.6 : 3;
  else if (v.water && !v.land) y = wy + 0.4 + bob;
  const c = Math.cos(v.heading), s = Math.sin(v.heading);
  const at = (lx, lz, yy) => cam.project(v.x + lx * c - lz * s, y + yy, v.z + lx * s + lz * c);
  if (v.id === "skiff" || v.id === "barge") {
    const L = v.id === "barge" ? 30 : 17, W = v.id === "barge" ? 11 : 6.5;
    box(cam, paint, v.x, v.z, L, W, 3.2, v.heading - Math.PI / 2,
      [shade(v.color, 0.75), shade(v.color, 1), shade(v.color, 0.6), shade(v.color, 0.9), shade(v.color, 1.12)], y);
    // mast + sail, the silhouette that reads across the lake
    const mastTop = at(0, 0, v.id === "barge" ? 34 : 24);
    const bow = at(L / 2 - 1, 0, 4), stern = at(-L / 2 + 2, 0, 4);
    if (mastTop && bow && stern) {
      paint.poly([mastTop, bow, stern], v.id === "barge" ? "rgba(240,230,210,0.95)" : "rgba(250,244,224,0.95)");
      paint.poly([mastTop, stern, at(0, 0, 4)].filter(Boolean), "rgba(220,205,175,0.9)");
    }
    if (v.id === "barge") {
      box(cam, paint, v.x - 6 * s, v.z + 6 * c, 9, 8, 7, v.heading - Math.PI / 2,
        ["#8a5f38", "#9a6c42", "#77512e", "#a8763f", "#b98a4e"], y + 3);
      // the great bell the barge is named for
      const bell = at(7, 0, 12);
      if (bell) {
        const r = Math.max(3, bell.scale * 3.4);
        paint.poly([
          { x: bell.x - r, y: bell.y + r, depth: bell.depth }, { x: bell.x + r, y: bell.y + r, depth: bell.depth },
          { x: bell.x + r * 0.55, y: bell.y - r, depth: bell.depth }, { x: bell.x - r * 0.55, y: bell.y - r, depth: bell.depth },
        ], "#e8b13c");
      }
    }
  } else if (v.id === "pony" || v.id === "tram") {
    const L = v.id === "tram" ? 24 : 13;
    box(cam, paint, v.x, v.z, L, 7, v.id === "tram" ? 9 : 5.5, v.heading - Math.PI / 2,
      [shade(v.color, 0.78), shade(v.color, 1), shade(v.color, 0.62), shade(v.color, 0.92), shade(v.color, 1.15)], y + 2.6);
    roofPrism(cam, paint, v.x, v.z, L, 7.6, v.id === "tram" ? 9 : 5.5, 2.6, v.heading - Math.PI / 2, "#f0e2c4", y + 2.6);
    for (const [lx, lz] of [[-L / 3, -3.8], [L / 3, -3.8], [-L / 3, 3.8], [L / 3, 3.8]]) {
      const p = at(lx, lz, 2.4);
      if (p) {
        const r = Math.max(2, p.scale * 2.3);
        paint.poly([
          { x: p.x - r, y: p.y - r, depth: p.depth }, { x: p.x + r, y: p.y - r, depth: p.depth },
          { x: p.x + r, y: p.y + r, depth: p.depth }, { x: p.x - r, y: p.y + r, depth: p.depth },
        ], "#3a2e22");
      }
    }
    if (v.id === "pony") {
      // the pony itself, ears and all
      const hx = v.x + (L / 2 + 5) * c, hz = v.z + (L / 2 + 5) * s;
      box(cam, paint, hx, hz, 7, 3.4, 4.4, v.heading,
        ["#7a5230", "#8a5f38", "#6b472a", "#96683e", "#a8763f"], y + 3.2);
      const head = at(L / 2 + 9.5, 0, 9.4);
      if (head) {
        const r = Math.max(2, head.scale * 1.9);
        paint.poly([
          { x: head.x - r, y: head.y - r * 1.3, depth: head.depth }, { x: head.x + r, y: head.y - r * 1.3, depth: head.depth },
          { x: head.x + r * 0.7, y: head.y + r, depth: head.depth }, { x: head.x - r * 0.7, y: head.y + r, depth: head.depth },
        ], "#8a5f38");
      }
    }
  } else if (v.id === "glider") {
    const nose = at(9, 0, 2), tail = at(-8, 0, 3.4);
    const wl = at(0, -21, 4.6), wr = at(0, 21, 4.6);
    if (nose && tail && wl && wr) {
      paint.poly([nose, wl, tail], "#e8e2d4");
      paint.poly([nose, tail, wr], "#d8cfba");
      paint.poly([nose, wl, wr], "rgba(200,90,60,0.85)");
    }
    box(cam, paint, v.x, v.z, 11, 3.2, 2.6, v.heading - Math.PI / 2,
      ["#b85a3c", "#c96a48", "#a04e32", "#d47a52", "#e08a5e"], y);
  } else if (v.id === "balloon") {
    const top = at(0, 0, 34), mid = at(0, 0, 20);
    if (top && mid) {
      const r = Math.max(6, mid.scale * 11);
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        pts.push({ x: mid.x + Math.cos(a) * r, y: mid.y + Math.sin(a) * r * 1.12, depth: mid.depth });
      }
      paint.poly(pts, "#d97b2f");
      const stripe = [];
      for (let i = 0; i <= 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        stripe.push({ x: mid.x + Math.cos(a) * r * 0.45, y: mid.y + Math.sin(a) * r * 1.12, depth: mid.depth - 0.1 });
      }
      paint.poly(stripe, "#b85a3c");
    }
    box(cam, paint, v.x, v.z, 6, 6, 4.6, v.heading - Math.PI / 2,
      ["#7a5230", "#8a5f38", "#6b472a", "#96683e", "#a8763f"], y);
  }
  if (!occupied && dist < 250) {
    const p = cam.project(v.x, y + (v.id === "balloon" ? 40 : 20), v.z);
    if (p) paint.label(p.x, p.y, p.depth, `${v.name} — ${v.blurb}`, { size: 13.5, color: "#ffe9b8" });
  }
  return y;
}

function drawCaravan(cam, paint, state) {
  // Three wagons that reroute the moment a causeway drowns: the chain
  // consequence you can watch, not a line in a ledger.
  for (let i = 0; i < 3; i++) {
    const t = (state.caravanT - i * 0.035 + 1) % 1;
    const pos = state.caravanPos(t);
    const heading = state.caravanHeading(t);
    box(cam, paint, pos.x, pos.z, 11, 6, 5.6, heading,
      ["#a86a3c", "#b97a48", "#8f5a32", "#c68a52", "#f0e2c4"], pos.y + 2.4);
    roofPrism(cam, paint, pos.x, pos.z, 11, 6.4, 5.6, 2.4, heading, "#e8dcc0", pos.y + 2.4);
    if (i === 0) {
      const p = cam.project(pos.x, pos.y + 17, pos.z);
      if (p && p.depth < 460) {
        paint.label(p.x, p.y, p.depth,
          state.caravanRerouted ? "CARAVAN REROUTED — causeway drowned" : "Vale caravan",
          { size: 14, bold: state.caravanRerouted, color: state.caravanRerouted ? "#ffb3a0" : "#e8dfc8" });
      }
    }
  }
}

export function drawScene(ctx, cam, world, state) {
  cam.basis();
  drawSky(ctx, cam.w, cam.h, state.sky, state.time);
  const paint = new Painter(ctx, cam.w, cam.h);
  drawGroundAndWater(cam, paint, world, state);
  for (const bridge of world.bridges) drawCauseway(cam, paint, bridge, state);
  // Land and water first, everything standing in them after: a painter
  // sort across both layers lets a near water ring swallow a tram whole.
  paint.flush();
  for (const house of world.houses) drawHouse(cam, paint, house, world.districts[house.district], state);
  for (const lm of world.landmarks) drawLandmark(cam, paint, lm, world.districts[lm.district], state);
  for (const tree of world.trees) {
    const dist = Math.hypot(tree.x - cam.x, tree.z - cam.z);
    if (dist > 560) continue;
    const r = Math.hypot(tree.x, tree.z);
    if (r < 215 && waterY(state.tideCm) > -1) continue; // drowned trees stay down
    box(cam, paint, tree.x, tree.z, 1.6, 1.6, tree.h * 0.45, tree.seed * 3,
      ["#5d4230", "#6b4c36", "#4e3828", "#77543c", "#5d4230"], 0);
    const top = cam.project(tree.x, tree.h + 6, tree.z);
    const bl = cam.project(tree.x - tree.h * 0.34, tree.h * 0.4, tree.z);
    const br = cam.project(tree.x + tree.h * 0.34, tree.h * 0.4, tree.z);
    if (top && bl && br) paint.poly([bl, br, top], tree.seed < 0.5 ? "#2e5c3e" : "#3a6e46");
  }
  for (const lamp of world.lamps) {
    const dist = Math.hypot(lamp.x - cam.x, lamp.z - cam.z);
    if (dist > 420) continue;
    box(cam, paint, lamp.x, lamp.z, 0.7, 0.7, 9, 0,
      ["#3a3f46", "#464c54", "#2e333a", "#525862", "#3a3f46"], 0);
    const p = cam.project(lamp.x, 10, lamp.z);
    if (p) {
      const r = Math.max(1.8, p.scale * (state.sky.night > 0.2 ? 1.5 : 0.9));
      paint.poly([
        { x: p.x - r, y: p.y - r, depth: p.depth }, { x: p.x + r, y: p.y - r, depth: p.depth },
        { x: p.x + r, y: p.y + r, depth: p.depth }, { x: p.x - r, y: p.y + r, depth: p.depth },
      ], state.sky.night > 0.2 ? "#ffd98a" : "#e8e2d4");
    }
  }
  for (const bridge of world.bridges) drawBridge(cam, paint, bridge, state);
  drawCaravan(cam, paint, state);
  for (const v of world.vehicles) {
    const occupied = state.vehicle === v;
    const y = drawVehicle(cam, paint, v, state, occupied);
    if (occupied) state.vehicleY = y ?? 0;
  }
  for (const keeper of world.keepers) {
    const dist = Math.hypot(keeper.x - cam.x, keeper.z - cam.z);
    if (dist > 460) continue;
    const yBase = keeper.atDock ? waterY(state.tideCm) + 1.2 : 0;
    drawFigure(cam, paint, keeper.x, keeper.z, yBase, 1.05, {
      coat: ["#2e5a6e", "#386a80", "#264c5e", "#427a90", "#2e5a6e"],
      skin: "#e8b98a", hat: "#e8b13c", legs: ["#3a3f46", "#464c54", "#2e333a", "#525862", "#3a3f46"],
    }, keeper.district * 0.8 + Math.sin(state.time * 0.6 + keeper.id) * 0.4, state.time * 2 + keeper.id);
    if (dist < 250) {
      const p = cam.project(keeper.x, yBase + 13.5, keeper.z);
      if (p) paint.label(p.x, p.y, p.depth,
        keeper.atDock ? `${keeper.name} — moved to the dock` : keeper.name,
        { size: 13.5, color: keeper.atDock ? "#ffd98a" : "#d8ecf4" });
    }
  }
  // the player, parcel and all
  const py = state.playerY;
  drawFigure(cam, paint, state.player.x, state.player.z, py, 1.65, {
    coat: ["#b83a2e", "#c94a3a", "#a03024", "#d85a48", "#b83a2e"],
    skin: "#f0c496", hat: "#f4ead2", legs: ["#2e3a4e", "#38465e", "#263040", "#42526c", "#2e3a4e"],
  }, state.player.heading, state.walkPhase);
  if (state.carrying) {
    box(cam, paint, state.player.x - Math.sin(state.player.heading) * 2.6,
      state.player.z + Math.cos(state.player.heading) * 2.6, 3.4, 3.4, 3.4, state.player.heading,
      ["#c98d4a", "#d8a45a", "#b57d3e", "#e4b46a", "#f0c47a"], py + 5.4);
  }
  paint.flush();
  paint.flushLabels();
  // weather of the flood: spray when the water is high
  if (state.tideCm > 380) {
    ctx.strokeStyle = "rgba(220,238,250,0.35)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = ((i * 137.5 + state.time * 420) % cam.w);
      const y = ((i * 89.3 + state.time * 640) % cam.h);
      ctx.moveTo(x, y);
      ctx.lineTo(x - 7, y + 15);
    }
    ctx.stroke();
  }
}
