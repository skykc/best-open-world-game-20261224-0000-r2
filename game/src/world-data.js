// TIDEBRIDGE VALE — the vale itself, as data.
//
// Eight districts ring a drowned lake. Every district holds four named
// landmarks and two named keepers; every landmark posts two delivery
// contracts. Six gate bridges cross the channels between districts, and
// six vehicles wait at their docks and yards. The counts are not decoration:
// verifyScale() below recounts the built data and checks that the printed
// arithmetic closes (8 x 4 = 32 landmarks, 32 x 2 = 64 deliveries,
// 8 x 2 = 16 keepers), so the title screen can never promise a world
// that is not actually in the game.

export const DISTRICT_DEFS = [
  { name: "Lantern Quay", hue: 36, ground: "#7a5a34", roof: "#b4552d", trade: "lamp oil" },
  { name: "Saltmarsh Row", hue: 150, ground: "#4d6b4a", roof: "#315c46", trade: "sea salt" },
  { name: "Copper Foundry", hue: 18, ground: "#6e4a38", roof: "#8c3b24", trade: "copper bells" },
  { name: "Willow Market", hue: 95, ground: "#5d7040", roof: "#7a8c3a", trade: "willow baskets" },
  { name: "Gullwatch Heights", hue: 205, ground: "#5a6a72", roof: "#33566e", trade: "storm charts" },
  { name: "Emberkiln Yards", hue: 8, ground: "#63453c", roof: "#93392a", trade: "fired brick" },
  { name: "Mistral Docks", hue: 190, ground: "#4a6270", roof: "#2c5a6e", trade: "sail canvas" },
  { name: "Amber Orchard", hue: 44, ground: "#77653a", roof: "#a06a28", trade: "amber cider" },
];

export const LANDMARK_NAMES = [
  ["The Drowned Bell Tower", "Lantern Stair", "Oilwright's Arch", "Quaymaster's House"],
  ["Salt Pan Terraces", "The Reed Chapel", "Brine Gate", "Marsh Lantern Post"],
  ["The Great Copper Bell", "Foundry Chimney", "Ingot Weigh-House", "Cinder Arcade"],
  ["Willow Market Cross", "Basketweavers' Hall", "The Hollow Willow", "Canal Toll Booth"],
  ["Gullwatch Lighthouse", "Storm Chart Library", "The Kite Loft", "Cliff Signal Mast"],
  ["Emberkiln No. 9", "Brickstack Maze", "The Ashen Fountain", "Kilnmaster's Cottage"],
  ["Mistral Sail Loft", "The Tarred Ropewalk", "Harbour Crane", "Drydock Gate"],
  ["Amber Cider Press", "The Oldest Orchard Tree", "Beehive Terraces", "Cider Cellar Door"],
];

export const KEEPER_NAMES = [
  ["Keeper Mara Voss", "Keeper Tomas Ilk"],
  ["Keeper Sella Brine", "Keeper Odo Fen"],
  ["Keeper Petra Cind", "Keeper Bram Holt"],
  ["Keeper Wren Hallow", "Keeper Silas Reed"],
  ["Keeper Ines Gull", "Keeper Corin Mast"],
  ["Keeper Asha Kiln", "Keeper Rolf Ember"],
  ["Keeper Lina Mistral", "Keeper Joren Tar"],
  ["Keeper Cider Ann", "Keeper Hugo Amber"],
];

export const VEHICLE_DEFS = [
  { id: "skiff", name: "Tide Skiff", speed: 26, turn: 2.4, water: true, land: false, fly: 0, color: "#e8b13c", blurb: "crosses any water, grounds on mud" },
  { id: "pony", name: "Pony Cart", speed: 21, turn: 2.0, water: false, land: true, fly: 0, color: "#a86a3c", blurb: "steady on causeways, hates deep water" },
  { id: "tram", name: "Vale Tram", speed: 34, turn: 1.4, water: false, land: true, fly: 0, color: "#c23b2e", blurb: "fastest wheels in the vale" },
  { id: "barge", name: "Bell Barge", speed: 17, turn: 1.5, water: true, land: false, fly: 0, color: "#3c7ea8", blurb: "slow, huge, carries double pay" },
  { id: "glider", name: "Gull Glider", speed: 38, turn: 1.8, water: true, land: true, fly: 26, color: "#e8e2d4", blurb: "flies over flood and roof alike" },
  { id: "balloon", name: "Amber Balloon", speed: 23, turn: 1.2, water: true, land: true, fly: 40, color: "#d97b2f", blurb: "slow drift, sees the whole vale" },
];

// Six gate bridges. Raising one lifts its deck +240 cm and permanently
// drowns the low causeway beside it; sluicing drops the vale -180 cm.
// `from`/`to` are district indices; the causeway is the cheap road the
// caravans use until your water takes it.
export const BRIDGE_DEFS = [
  { name: "Gate I — Lantern Span", from: 0, to: 1, causeway: "Reed Causeway" },
  { name: "Gate II — Copper Arch", from: 2, to: 3, causeway: "Cinder Causeway" },
  { name: "Gate III — Gullwatch Lift", from: 4, to: 5, causeway: "Cliff Causeway" },
  { name: "Gate IV — Mistral Swing", from: 6, to: 7, causeway: "Orchard Causeway" },
  { name: "Gate V — Bell Crossing", from: 1, to: 2, causeway: "Brine Causeway" },
  { name: "Gate VI — Amber Drawbridge", from: 7, to: 0, causeway: "Cider Causeway" },
];

export const RAISE_CM = 240;
export const SLUICE_CM = -180;
export const DROWN_CM = 720;
export const WIN_DELIVERIES = 16;

// Deterministic little random source so every visit builds the same vale
// and the screenshots are honest renders of the shipped world.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const RING_RADIUS = 330;

export function districtCenter(index) {
  const a = (index / DISTRICT_DEFS.length) * Math.PI * 2 - Math.PI / 2;
  return { x: Math.cos(a) * RING_RADIUS, z: Math.sin(a) * RING_RADIUS, angle: a };
}

export function buildWorld(seed = 20261224) {
  const rng = makeRng(seed);
  const districts = DISTRICT_DEFS.map((def, i) => {
    const c = districtCenter(i);
    return { ...def, index: i, x: c.x, z: c.z, angle: c.angle, flooded: false, priceMul: 1 };
  });

  const landmarks = [];
  districts.forEach((d) => {
    for (let k = 0; k < 4; k++) {
      const a = d.angle + (k - 1.5) * 0.34;
      const r = RING_RADIUS + (k % 2 === 0 ? -52 : 46) + rng() * 18;
      landmarks.push({
        id: landmarks.length,
        name: LANDMARK_NAMES[d.index][k],
        district: d.index,
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        height: 22 + rng() * 30 + (k === 0 ? 26 : 0),
        visited: false,
      });
    }
  });

  const keepers = [];
  districts.forEach((d) => {
    for (let k = 0; k < 2; k++) {
      const a = d.angle + (k === 0 ? -0.22 : 0.22);
      keepers.push({
        id: keepers.length,
        name: KEEPER_NAMES[d.index][k],
        district: d.index,
        homeX: Math.cos(a) * (RING_RADIUS - 30),
        homeZ: Math.sin(a) * (RING_RADIUS - 30),
        dockX: Math.cos(a) * (RING_RADIUS - 96),
        dockZ: Math.sin(a) * (RING_RADIUS - 96),
        x: 0, z: 0, atDock: false,
        countdown: 55 + rng() * 70,
      });
    }
  });
  keepers.forEach((k) => { k.x = k.homeX; k.z = k.homeZ; });

  // Two contracts posted at every landmark: carry this district's trade
  // good to a landmark in another district. 32 x 2 = 64, no more, no less.
  const deliveries = [];
  landmarks.forEach((lm) => {
    for (let k = 0; k < 2; k++) {
      let targetDistrict = (lm.district + 1 + Math.floor(rng() * 7)) % 8;
      if (targetDistrict === lm.district) targetDistrict = (targetDistrict + 1) % 8;
      const target = landmarks[targetDistrict * 4 + Math.floor(rng() * 4)];
      const dist = Math.hypot(target.x - lm.x, target.z - lm.z);
      deliveries.push({
        id: deliveries.length,
        from: lm.id,
        to: target.id,
        cargo: districts[lm.district].trade,
        basePay: Math.round(18 + dist / 9),
        done: false,
      });
    }
  });

  const bridges = BRIDGE_DEFS.map((def, i) => {
    const a = districts[def.from];
    const b = districts[def.to];
    const midA = (a.angle + b.angle) / 2 + (Math.abs(a.angle - b.angle) > Math.PI ? Math.PI : 0);
    return {
      ...def,
      id: i,
      x: Math.cos(midA) * (RING_RADIUS - 118),
      z: Math.sin(midA) * (RING_RADIUS - 118),
      angle: midA + Math.PI / 2,
      raised: false,
      causewayDrowned: false,
      keeper: keepers[def.from * 2],
    };
  });

  const vehicles = VEHICLE_DEFS.map((def, i) => {
    const d = districts[(i * 1 + (i > 2 ? 1 : 0)) % 8];
    const a = d.angle + 0.12;
    const r = def.water && !def.land ? RING_RADIUS - 120 : RING_RADIUS - 18;
    return {
      ...def,
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      heading: a + Math.PI / 2,
      district: d.index,
    };
  });

  // Houses, trees and lamps: the vale's body. Placed once, drawn every frame.
  const houses = [];
  districts.forEach((d) => {
    for (let i = 0; i < 46; i++) {
      const a = d.angle + (rng() - 0.5) * 0.62;
      const r = RING_RADIUS + (rng() - 0.5) * 150;
      houses.push({
        x: Math.cos(a) * r, z: Math.sin(a) * r,
        w: 9 + rng() * 10, d: 9 + rng() * 10, h: 10 + rng() * 22,
        rot: a + Math.PI / 2 + (rng() - 0.5) * 0.5,
        district: d.index, seed: rng(),
      });
    }
  });
  const trees = [];
  for (let i = 0; i < 260; i++) {
    const a = rng() * Math.PI * 2;
    const r = 120 + rng() * 380;
    trees.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, h: 9 + rng() * 13, seed: rng() });
  }
  const lamps = [];
  districts.forEach((d) => {
    for (let i = 0; i < 10; i++) {
      const a = d.angle + (i - 4.5) * 0.07;
      lamps.push({ x: Math.cos(a) * (RING_RADIUS - 34), z: Math.sin(a) * (RING_RADIUS - 34) });
    }
  });

  return { districts, landmarks, keepers, deliveries, bridges, vehicles, houses, trees, lamps };
}

// Recount the built world and prove the printed arithmetic closes.
// Returns { ok, lines } — the game shows these lines on the title screen
// and the build script asserts ok before any screenshot is taken.
export function verifyScale(world) {
  const lines = [];
  const D = world.districts.length;
  const L = world.landmarks.length;
  const K = world.keepers.length;
  const V = world.deliveries.length;
  const B = world.bridges.length;
  const veh = world.vehicles.length;
  let ok = true;
  const check = (label, cond) => { lines.push(`${cond ? "PASS" : "FAIL"} ${label}`); if (!cond) ok = false; };

  check(`${D} districts`, D === 8);
  check(`${D} x 4 = ${D * 4} landmarks (built ${L})`, L === D * 4 && L === 32);
  check(`${L} x 2 = ${L * 2} deliveries (built ${V})`, V === L * 2 && V === 64);
  check(`${D} x 2 = ${D * 2} keepers (built ${K})`, K === D * 2 && K === 16);
  check(`${B} gate bridges`, B === 6);
  check(`${veh} vehicles + walking`, veh === 6);
  check(`raise +${RAISE_CM} cm / sluice ${SLUICE_CM} cm`, RAISE_CM === 240 && SLUICE_CM === -180);
  const names = new Set(world.landmarks.map((l) => l.name));
  check(`32 landmark names all distinct (${names.size})`, names.size === 32);
  const knames = new Set(world.keepers.map((k) => k.name));
  check(`16 keeper names all distinct (${knames.size})`, knames.size === 16);
  const perDistrict = world.districts.map((d) => world.landmarks.filter((l) => l.district === d.index).length);
  check(`every district holds 4 landmarks (${perDistrict.join("/")})`, perDistrict.every((n) => n === 4));
  const perLandmark = world.landmarks.map((l) => world.deliveries.filter((v) => v.from === l.id).length);
  check(`every landmark posts 2 deliveries`, perLandmark.every((n) => n === 2));
  return { ok, lines, counts: { D, L, K, V, B, veh } };
}
