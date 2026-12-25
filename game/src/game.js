// TIDEBRIDGE VALE — the game loop.
//
// You are the vale's courier. Pick up trade goods at named landmarks and
// carry them across a ring of eight districts on foot or by six vehicles.
// The catch is the water: every gate bridge you raise (+240 cm) lifts its
// deck clear of the flood and permanently drowns the low causeway beside
// it — the caravan reroutes, the keeper abandons her gate for the dock,
// and delivery prices in the cut-off district double because of the water
// you chose. Sluicing (-180 cm) buys the vale back down, at a price.
// Deliver 16 contracts before the tide reaches +720 cm and drowns the vale.

import { buildWorld, verifyScale, RAISE_CM, SLUICE_CM, DROWN_CM, WIN_DELIVERIES } from "./world-data.js";
import { Camera, drawScene, waterY, SKIES } from "./render3d.js";
import {
  drawTitle, drawTideGauge, drawChoices, drawKeeperClock,
  drawMinimap, drawQuest, drawFooterProof, drawHelp, drawEndScreen,
} from "./hud.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");

let W = 1280, H = 720;
function resize() {
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W; canvas.height = H;
}
window.addEventListener("resize", resize);
resize();

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") ?? 20261224);
const shot = params.get("shot");

let world, state, cam;
const keys = new Set();

function freshState() {
  world = buildWorld(seed);
  const start = world.landmarks[0];
  state = {
    time: 0,
    tideCm: 0,
    tideTarget: 0,
    sky: SKIES.morning,
    player: { x: start.x - 26, z: start.z + 18, heading: 2.4 },
    playerY: 0,
    vehicle: null,
    vehicleY: 0,
    carrying: false,
    contract: null,
    gold: 0,
    walkPhase: 0,
    banner: "",
    bannerUntil: 0,
    questLine: "",
    nearBridge: null,
    nearestKeeper: null,
    targetLandmark: null,
    pickupLandmark: null,
    routeDest: null,
    caravanT: 0.12,
    caravanRerouted: false,
    choiceRects: [],
    helpLines: [],
    won: false,
    over: false,
    endLines: [],
    orbit: 0,
    camDist: 74,
    camHeight: 30,
    shotMode: !!shot,
  };
  cam = new Camera(W, H);
  nextContract();
  return state;
}

function nextContract() {
  const open = world.deliveries.filter((d) => !d.done);
  if (!open.length) { state.contract = null; return; }
  state.contract = open[Math.floor(Math.random() * open.length)];
  state.carrying = false;
  updateQuest();
}

function updateQuest() {
  const c = state.contract;
  if (!c) { state.questLine = "Every contract in the vale is delivered."; return; }
  const from = world.landmarks[c.from];
  const to = world.landmarks[c.to];
  const pay = currentPay(c);
  if (!state.carrying) {
    state.pickupLandmark = c.from;
    state.targetLandmark = null;
    state.routeDest = from;
    state.questLine = `Pick up ${c.cargo} at ${from.name} (${world.districts[from.district].name}) — pays ${pay} gold`;
  } else {
    state.pickupLandmark = null;
    state.targetLandmark = c.to;
    state.routeDest = to;
    state.questLine = `Deliver ${c.cargo} to ${to.name} (${world.districts[to.district].name}) — pays ${pay} gold`;
  }
}

function currentPay(contract) {
  const to = world.landmarks[contract.to];
  const mul = world.districts[to.district].priceMul;
  const barge = state.vehicle && state.vehicle.id === "barge" ? 2 : 1;
  return Math.round(contract.basePay * mul * barge);
}

function sayBanner(text, seconds = 7) {
  state.banner = text;
  state.bannerUntil = state.time + seconds;
  if (statusEl) statusEl.textContent = text;
}

// ---- the chain consequence, in one place --------------------------------
// Raising a bridge is never just +240 cm. The causeway drowns, the caravan
// takes the high road, the keeper leaves her gate for the dock, and the
// cut-off district pays double for every delivery from then on.
function raiseBridge(bridge) {
  if (!bridge || bridge.raised || state.over) return;
  bridge.raised = true;
  bridge.causewayDrowned = true;
  state.tideTarget += RAISE_CM;
  state.caravanRerouted = true;
  const cutOff = world.districts[bridge.to];
  cutOff.priceMul = 2;
  const keeper = world.keepers[bridge.to * 2];
  keeper.atDock = true;
  sayBanner(
    `${bridge.name} RAISED +${RAISE_CM} cm → ${bridge.causeway} drowned → caravan reroutes → ` +
    `${cutOff.name} prices x2 → ${keeper.name} moves to the dock`, 9);
  updateQuest();
}

function openSluice(bridge) {
  if (!bridge || state.over) return;
  state.tideTarget += SLUICE_CM;
  for (const d of world.districts) if (d.priceMul < 1) d.priceMul = 1;
  const drained = world.districts[bridge.from];
  drained.priceMul = 0.7;
  bridge.keeper.countdown = 95;
  sayBanner(
    `${bridge.keeper.name} opens the sluice ${SLUICE_CM} cm → mudflats rise → ` +
    `${drained.name} prices fall to x0.7 → keeper clock reset`, 8);
  updateQuest();
}

function terrainAt(x, z) {
  const r = Math.hypot(x, z);
  const angle = Math.atan2(z, x);
  const district = world.districts[Math.floor(((angle + Math.PI / 2) / (Math.PI * 2)) * 8 + 8) % 8];
  const onLandRing = r > 205 && r < 525;
  const floodedLand = onLandRing && district.flooded;
  return { r, district, water: !onLandRing || floodedLand };
}

function canStand(x, z) {
  const t = terrainAt(x, z);
  const v = state.vehicle;
  if (v) {
    if (v.fly > 0) return t.r < 640;
    if (v.water && !v.land) return t.water || t.r < 300;
    return !t.water;
  }
  // on foot: dry land, bridge decks, and wading the shallows at low tide
  if (!t.water) return true;
  if (state.tideCm < 60 && t.r > 150) return true;
  for (const b of world.bridges) {
    // the deck, its ramps and the keeper's shore path around each gate
    if (Math.hypot(x - b.x, z - b.z) < 128) return true;
  }
  return false;
}

function playerGroundY() {
  const v = state.vehicle;
  if (v && v.fly > 0) return state.vehicleY + 3;
  if (v && v.water && !v.land) return waterY(state.tideCm) + 3.4;
  const t = terrainAt(state.player.x, state.player.z);
  if (t.water) return Math.max(waterY(state.tideCm) + 0.4, -1);
  return 0;
}

function movePlayer(dt) {
  const v = state.vehicle;
  const speed = v ? v.speed : 25;
  const turn = v ? v.turn : 2.6;
  if (keys.has("a") || keys.has("arrowleft")) state.player.heading -= turn * dt;
  if (keys.has("d") || keys.has("arrowright")) state.player.heading += turn * dt;
  let drive = 0;
  if (keys.has("w") || keys.has("arrowup")) drive += 1;
  if (keys.has("s") || keys.has("arrowdown")) drive -= 0.55;
  if (drive !== 0) {
    const nx = state.player.x + Math.sin(state.player.heading) * speed * drive * dt;
    const nz = state.player.z - Math.cos(state.player.heading) * speed * drive * dt;
    if (canStand(nx, nz)) {
      state.player.x = nx; state.player.z = nz;
      state.walkPhase += dt * (v ? 4 : 11);
    } else if (canStand(nx, state.player.z)) {
      state.player.x = nx;
    } else if (canStand(state.player.x, nz)) {
      state.player.z = nz;
    } else if (!state.shotMode) {
      sayBanner(v && !v.water
        ? `Deep water — ${v.name} cannot cross. Raise a bridge, sluice, or take a boat.`
        : "Too deep to wade. Raise a bridge (+240) or open a sluice (-180).", 3.5);
    }
  }
  if (v) {
    v.x = state.player.x; v.z = state.player.z; v.heading = state.player.heading;
  }
  state.playerY = playerGroundY();
}

function interact() {
  // E: step into the nearest vehicle, or step out of the one you ride.
  if (state.vehicle) {
    sayBanner(`You leave the ${state.vehicle.name}.`, 3);
    state.vehicle = null;
    updateQuest();
    return;
  }
  let best = null, bestD = 30;
  for (const v of world.vehicles) {
    const d = Math.hypot(v.x - state.player.x, v.z - state.player.z);
    if (d < bestD) { best = v; bestD = d; }
  }
  if (best) {
    state.vehicle = best;
    state.player.x = best.x; state.player.z = best.z;
    state.player.heading = best.heading;
    sayBanner(`Riding the ${best.name} — ${best.blurb}. Press E to step out.`, 4.5);
    updateQuest();
  }
}

function updateWorld(dt) {
  state.time += dt;
  // the tide chases the level your choices set, visibly, centimetre by centimetre
  const diff = state.tideTarget - state.tideCm;
  state.tideCm += Math.sign(diff) * Math.min(Math.abs(diff), dt * 55);
  for (const d of world.districts) d.flooded = state.tideCm > 430;
  if (state.banner && state.time > state.bannerUntil && !state.shotMode) state.banner = "";

  // keepers count down; an expired keeper lets the sea in a little
  let nearest = null, nearestD = Infinity;
  for (const k of world.keepers) {
    if (!state.shotMode) k.countdown -= dt;
    if (k.countdown <= 0) {
      k.countdown = 95;
      state.tideTarget += 60;
      sayBanner(`${k.name}'s clock ran out — the sea pushes in +60 cm.`, 6);
    }
    const tx = k.atDock ? k.dockX : k.homeX;
    const tz = k.atDock ? k.dockZ : k.homeZ;
    k.x += (tx - k.x) * Math.min(1, dt * 0.5);
    k.z += (tz - k.z) * Math.min(1, dt * 0.5);
    const d = Math.hypot(k.x - state.player.x, k.z - state.player.z);
    if (d < nearestD) { nearestD = d; nearest = k; }
  }
  state.nearestKeeper = nearest;

  state.nearBridge = null;
  for (const b of world.bridges) {
    if (Math.hypot(b.x - state.player.x, b.z - state.player.z) < 122) state.nearBridge = b;
  }

  for (const lm of world.landmarks) {
    if (Math.hypot(lm.x - state.player.x, lm.z - state.player.z) < 34) lm.visited = true;
  }

  // caravan: low ring road normally, high road once a causeway drowns
  state.caravanT = (state.caravanT + dt * 0.008) % 1;
  state.caravanPos = (t) => {
    const a = t * Math.PI * 2;
    const r = state.caravanRerouted ? 402 : 292;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: 0 };
  };
  state.caravanHeading = (t) => {
    const p1 = state.caravanPos(t), p2 = state.caravanPos((t + 0.01) % 1);
    return Math.atan2(p2.x - p1.x, -(p2.z - p1.z));
  };

  // deliveries
  const c = state.contract;
  if (c && !state.over) {
    const from = world.landmarks[c.from];
    const to = world.landmarks[c.to];
    if (!state.carrying && Math.hypot(from.x - state.player.x, from.z - state.player.z) < 30) {
      state.carrying = true;
      sayBanner(`Picked up ${c.cargo} at ${from.name}. Now cross the vale to ${to.name}.`, 5);
      updateQuest();
    } else if (state.carrying && Math.hypot(to.x - state.player.x, to.z - state.player.z) < 30) {
      const pay = currentPay(c);
      c.done = true;
      state.gold += pay;
      const done = world.deliveries.filter((d) => d.done).length;
      sayBanner(`Delivered ${c.cargo} to ${to.name} — +${pay} gold. Delivery ${done} of 64.`, 6);
      if (done >= WIN_DELIVERIES) endGame(true);
      else nextContract();
    }
  }

  if (!state.over && state.tideCm >= DROWN_CM) endGame(false);

  // contextual help, three lines at most
  const nearVehicle = world.vehicles.find((v) =>
    v !== state.vehicle && Math.hypot(v.x - state.player.x, v.z - state.player.z) < 30);
  state.helpLines = [
    "W A S D / arrows — move · drag mouse — look around",
    state.vehicle ? `E — leave the ${state.vehicle.name}` :
      nearVehicle ? `E — ride the ${nearVehicle.name}` : "E — ride a vehicle (skiff, pony cart, tram, barge, glider, balloon)",
    state.nearBridge
      ? `1 — raise ${state.nearBridge.name} +${RAISE_CM} cm · 2 — sluice ${SLUICE_CM} cm`
      : `At a gate bridge: 1 raises +${RAISE_CM} cm, 2 sluices ${SLUICE_CM} cm`,
  ];
}

function endGame(won) {
  state.over = true;
  state.won = won;
  const done = world.deliveries.filter((d) => d.done).length;
  const raised = world.bridges.filter((b) => b.raised).length;
  state.endLines = won
    ? [
        `You delivered ${done} of 64 contracts and the vale still stands.`,
        `Bridges raised by your hand: ${raised} of 6. Causeways drowned: ${raised} of 6.`,
        `Final tide ${Math.round(state.tideCm)} cm · gold earned ${state.gold}.`,
        "Every road you saved cost another road its life. That was the bargain.",
      ]
    : [
        `The tide reached +${DROWN_CM} cm and took the vale.`,
        `You delivered ${done} of 64 contracts before the water won.`,
        `Bridges raised: ${raised} of 6 — each one drowned a causeway.`,
        "Next time, sluice earlier. The keepers warned you, counting down.",
      ];
  if (statusEl) statusEl.textContent = state.endLines.join(" ");
}

function placeCamera(dt) {
  cam.w = W; cam.h = H;
  const v = state.vehicle;
  const wantDist = state.shotDist ?? (v && v.fly > 0 ? 88 : v ? 80 : 58);
  const wantHeight = state.shotHeight ?? (v && v.fly > 0 ? 36 : v ? 32 : 24);
  state.camDist += (wantDist - state.camDist) * Math.min(1, dt * 2.5);
  state.camHeight += (wantHeight - state.camHeight) * Math.min(1, dt * 2.5);
  const yaw = state.player.heading + state.orbit;
  cam.x = state.player.x - Math.sin(yaw) * state.camDist;
  cam.z = state.player.z + Math.cos(yaw) * state.camDist;
  cam.y = state.playerY + state.camHeight;
  cam.yaw = yaw;
  cam.pitch = state.shotPitch ?? -0.30;
}

// ---- screenshot presets: four angles, flood rising frame to frame -------
function applyShot(n) {
  const markDone = (count) => {
    world.deliveries.slice(0, count).forEach((d) => { d.done = true; });
    world.landmarks.slice(0, count + 4).forEach((l) => { l.visited = true; });
  };
  const raiseQuiet = (bridge) => {
    bridge.raised = true;
    bridge.causewayDrowned = true;
    world.districts[bridge.to].priceMul = 2;
    const keeper = world.keepers[bridge.to * 2];
    keeper.atDock = true; keeper.x = keeper.dockX; keeper.z = keeper.dockZ;
    state.caravanRerouted = true;
  };
  if (n === 1) {
    // Cover: under the raised Lantern Span, water already over the causeway.
    const b = world.bridges[0];
    raiseQuiet(b);
    state.tideCm = state.tideTarget = 240;
    state.sky = SKIES.morning;
    // stand on the shore beside the span, looking along it: both towers,
    // the raised deck and the drowned causeway in one diagonal
    state.player.x = b.x - Math.cos(b.angle) * 10 - Math.sin(b.angle) * 98;
    state.player.z = b.z - Math.sin(b.angle) * 10 + Math.cos(b.angle) * 98;
    state.player.heading = Math.atan2(b.x - state.player.x, -(b.z - state.player.z));
    state.orbit = 0.12;
    state.carrying = true;
    markDone(3);
    state.gold = 214;
    world.keepers[0].countdown = 47;
    sayBanner("Gate I RAISED +240 cm → Reed Causeway drowned → prices x2", 999);
  } else if (n === 2) {
    // Noon, second gate up, tram on the high road, prices doubled.
    raiseQuiet(world.bridges[0]);
    raiseQuiet(world.bridges[4]);
    state.tideCm = state.tideTarget = 420;
    state.sky = SKIES.noon;
    const tram = world.vehicles.find((v) => v.id === "tram");
    const d = world.districts[2];
    // on the shore road inside the district, clear of the house rows,
    // heading along the ring so the foundry and the lake share the frame
    tram.x = Math.cos(d.angle) * 238; tram.z = Math.sin(d.angle) * 238;
    tram.heading = Math.PI / 2; // nose toward the foundry, camera over the lake
    state.vehicle = tram;
    state.player.x = tram.x; state.player.z = tram.z; state.player.heading = tram.heading;
    state.orbit = 0.35;
    state.carrying = true;
    markDone(7);
    state.gold = 486;
    world.keepers[4].countdown = 32;
    sayBanner("Copper Foundry prices x2 — your +240 cm cut the Brine Causeway", 999);
  } else if (n === 3) {
    // Dusk glider over flooded rooftops, keepers at their docks.
    raiseQuiet(world.bridges[0]);
    raiseQuiet(world.bridges[4]);
    raiseQuiet(world.bridges[1]);
    state.tideCm = state.tideTarget = 560;
    state.sky = SKIES.dusk;
    const glider = world.vehicles.find((v) => v.id === "glider");
    const d = world.districts[3];
    // out over the flood, banking toward the rooftops: wings in the
    // foreground, drowned streets below
    glider.x = Math.cos(d.angle) * 218; glider.z = Math.sin(d.angle) * 218;
    glider.heading = d.angle + Math.PI / 2 - 0.5;
    state.vehicle = glider;
    state.player.x = glider.x; state.player.z = glider.z; state.player.heading = glider.heading;
    state.orbit = 0.45;
    state.carrying = true;
    markDone(11);
    state.gold = 802;
    world.keepers[6].countdown = 21;
    sayBanner("Keeper Wren Hallow at the dock — Willow Market cut off", 999);
  } else if (n === 4) {
    // Night storm, balloon over a vale one choice from drowning.
    raiseQuiet(world.bridges[0]);
    raiseQuiet(world.bridges[4]);
    raiseQuiet(world.bridges[1]);
    raiseQuiet(world.bridges[2]);
    state.tideCm = state.tideTarget = 680;
    state.sky = SKIES.night;
    const balloon = world.vehicles.find((v) => v.id === "balloon");
    const b = world.bridges[3];
    balloon.x = b.x + 60; balloon.z = b.z + 44; balloon.heading = 2.8;
    state.vehicle = balloon;
    state.player.x = balloon.x; state.player.z = balloon.z; state.player.heading = 2.8;
    state.carrying = true;
    markDone(14);
    state.gold = 1130;
    world.keepers[12].countdown = 12;
    sayBanner("+680 cm — one more raise drowns the vale. Sluice, or deliver fast.", 999);
  }
  state.shotDist = [0, 72, 92, 86, 100][n];
  state.shotHeight = [0, 26, 38, 26, 38][n];
  state.shotPitch = [0, -0.20, -0.34, -0.20, -0.32][n];
  state.camDist = state.shotDist;
  state.camHeight = state.shotHeight;
  state.playerY = playerGroundY();
  updateQuest();
  updateWorld(0.016);
  // keep the preset's keeper clock in front after updateWorld picks nearest
  const focus = [0, 4, 6, 12][n - 1];
  if (focus !== undefined) state.nearestKeeper = world.keepers[focus];
}

// ---- input ---------------------------------------------------------------
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);
  if (k === "e") interact();
  if (k === "1" && state.nearBridge) raiseBridge(state.nearBridge);
  if (k === "2" && state.nearBridge) openSluice(state.nearBridge);
  if (k === "r" && state.over) { freshState(); if (shot) applyShot(Number(shot)); }
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

let dragging = false, lastX = 0;
canvas.addEventListener("pointerdown", (e) => { dragging = true; lastX = e.clientX; });
window.addEventListener("pointerup", () => { dragging = false; });
window.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  state.orbit += (e.clientX - lastX) * 0.005;
  lastX = e.clientX;
});
canvas.addEventListener("click", (e) => {
  for (const r of state.choiceRects) {
    if (e.clientX >= r.x && e.clientX <= r.x + r.w && e.clientY >= r.y && e.clientY <= r.y + r.h) {
      if (r.action === "raise") raiseBridge(state.nearBridge);
      else openSluice(state.nearBridge);
    }
  }
});

// ---- main loop -------------------------------------------------------------
freshState();
if (shot) applyShot(Number(shot));
const scale = verifyScale(world);
window.__tidebridge = { world, state, verifyScale, scale, raiseBridge, openSluice };
if (statusEl) {
  statusEl.textContent =
    `TIDEBRIDGE VALE. Every bridge you raise drowns another road. ` +
    `8 districts, 32 landmarks, 64 deliveries, 16 keepers, 6 gate bridges, 6 vehicles. ` +
    scale.lines.join(". ");
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.over) {
    movePlayer(dt);
    updateWorld(dt);
  } else {
    state.time += dt;
  }
  placeCamera(dt);
  drawScene(ctx, cam, world, state);
  drawTitle(ctx, W, state);
  drawTideGauge(ctx, W, state);
  drawKeeperClock(ctx, W, state);
  drawMinimap(ctx, world, state);
  drawQuest(ctx, W, state);
  drawChoices(ctx, W, H, state);
  drawHelp(ctx, W, H, state);
  drawFooterProof(ctx, W, H, world, state);
  if (state.over) drawEndScreen(ctx, W, H, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
