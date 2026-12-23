// game.js – Conquest buddy: ren spellogik utan DOM (testas i Node, tools/tests/unit.test.js).
// Karta från ett frö (tre storlekar), bybor och soldater, resurser, byggen, murar och torn, tidsåldrar, strid,
// en motståndare som bygger och anfaller (tre svårighetsgrader), dimma, vägsökning (A*) och den automatiska fördelningen.
// Spelaren bestämmer VAD och VAR; spelet sköter HUR (vem som går, närmaste resurs, lämna av, slåss mot den som kommer nära).
// Eget spel: alla namn, siffror och regler är egna.

export const SIZES = { small: [40, 52], medium: [48, 64], large: [64, 88] };
// Karttyper (0.4). Ingen har båtar än, så hela kartan går alltid att gå över: vadställen grävs till varje landbit.
export const MAPS = {
  land:   { name: 'Fastland', desc: 'Ängar, skogar och några sjöar.', lake: 0.7, sand: 0.64, forest: 0.6, rich: 1 },
  forest: { name: 'Skogsland', desc: 'Täta skogar och smala gläntor. Gott om trä.', lake: 0.8, sand: 0.76, forest: 0.5, rich: 1 },
  lakes:  { name: 'Sjöland', desc: 'Många sjöar med vadställen emellan.', lake: 0.6, sand: 0.55, forest: 0.64, rich: 1 },
  steppe: { name: 'Stäpp', desc: 'Öppen slätt med lite skog men mer guld och sten.', lake: 0.84, sand: 0.8, forest: 0.74, rich: 1.6 },
};
export const MAP_IDS = Object.keys(MAPS);
// Flera motståndare (0.5): 1 på liten karta, upp till 2 på mellan och 3 på stor. Motståndarna håller ihop mot spelaren.
export const MAX_FOES = { small: 1, medium: 2, large: 3 };
export const foeOf = (a, b) => (a === 0) !== (b === 0);
export const owners = (g) => g.civ.length;
const aiOf = (g, own) => g.ai[own - 1];
// Hur tät kartan är (användaren: mer plats för basen): gläntan runt baserna, skog och vatten.
export const DENS = { open: { name: 'Öppen', clear: 12, forest: 0.07, lake: 0.04 }, normal: { name: 'Normal', clear: 10, forest: 0.02, lake: 0.01 }, tight: { name: 'Tät', clear: 7, forest: -0.05, lake: -0.03 } };
export const DENS_IDS = Object.keys(DENS);
export let MAP_W = 48, MAP_H = 64;
export const START = { p: [24, 55] };
// Kartans storlek gäller hela modulen (render.js och store.js läser samma värden).
export function setSize(size) { const s = SIZES[size] || SIZES.medium; MAP_W = s[0]; MAP_H = s[1]; START.p = [MAP_W >> 1, MAP_H - 9]; }

export const STEP = 0.1;                 // sekunder per simuleringssteg
export const KINDS = ['food', 'wood', 'gold', 'stone'];
export const CARRY = 10;                 // så mycket en bybo bär
export const RATE = { food: 0.55, wood: 0.5, gold: 0.4, stone: 0.4 };   // per sekund
export const POP_MAX = 80;
export const WATER = 1, SAND = 2;

// Tidsåldrar: uppgraderas i stadskärnan. Varje ålder ger bättre verktyg (+10 % insamling), starkare byggnader och soldater.
export const AGES = [
  { name: 'Läger' },
  { name: 'Bygd', cost: { food: 400, wood: 200 }, time: 40 },
  { name: 'Fäste', cost: { food: 700, gold: 250, stone: 150 }, time: 60 },
  { name: 'Rike', cost: { food: 1000, gold: 600, stone: 300 }, time: 80 },
];
// Enheter: liv, skada, räckvidd (rutor), tid mellan slag, fart, sikt, kostnad, träningstid, var de tränas, ålder som krävs.
// bld = skada mot byggnader (gånger), vs = extra skada mot vissa enheter, shot = projektil som ritas.
export const UT = {
  vil:    { name: 'Bybo', hp: 25, atk: 3, rng: 1, cd: 1.5, spd: 1.5, sight: 4, cost: { food: 50 }, time: 12, from: 'hall', age: 0, bld: 0.5 },
  scout:  { name: 'Spejare', hp: 60, atk: 3, rng: 1, cd: 1.5, spd: 3, sight: 7, cost: { food: 80 }, time: 20, from: 'stable', age: 1, bld: 0.2 },
  spear:  { name: 'Spjutman', hp: 50, atk: 5, rng: 1, cd: 1.4, spd: 1.4, sight: 5, cost: { food: 40, wood: 20 }, time: 14, from: 'barracks', age: 1, bld: 0.6, vs: { rider: 3, scout: 3 } },
  bow:    { name: 'Bågskytt', hp: 32, atk: 4, rng: 4.5, cd: 1.8, spd: 1.4, sight: 6, cost: { wood: 30, gold: 30 }, time: 16, from: 'barracks', age: 1, bld: 0.2, vs: { spear: 1.5 }, shot: 'arrow' },
  light:  { name: 'Lätt ryttare', hp: 70, atk: 6, rng: 1, cd: 1.3, spd: 3, sight: 6, cost: { food: 80 }, time: 16, from: 'stable', age: 1, bld: 0.3, vs: { bow: 2, xbow: 2, gun: 1.5, vil: 2, ram: 1.5, medic: 2 } },
  rider:  { name: 'Riddare', hp: 130, atk: 10, rng: 1, cd: 1.6, spd: 2.5, sight: 6, cost: { food: 70, gold: 80 }, time: 22, from: 'stable', age: 2, bld: 0.5, vs: { bow: 2, xbow: 1.5, gun: 2, cannon: 2, ram: 1.5 } },
  sword:  { name: 'Svärdsman', hp: 70, atk: 9, rng: 1, cd: 1.5, spd: 1.2, sight: 5, cost: { food: 60, gold: 25 }, time: 18, from: 'barracks', age: 2, bld: 1.2, vs: { spear: 1.5, vil: 1.5 } },
  xbow:   { name: 'Armborstskytt', hp: 38, atk: 7, rng: 5, cd: 2.6, spd: 1.3, sight: 6, cost: { wood: 35, gold: 45 }, time: 20, from: 'barracks', age: 2, bld: 0.3, vs: { rider: 1.5, sword: 1.3 }, shot: 'arrow' },
  gun:    { name: 'Hakeskytt', hp: 45, atk: 16, rng: 4, cd: 3.2, spd: 1.2, sight: 6, cost: { food: 50, gold: 70 }, time: 22, from: 'barracks', age: 3, bld: 0.6, vs: { rider: 1.5, sword: 1.2 }, shot: 'gun' },
  medic:  { name: 'Fältskär', hp: 30, atk: 0, heal: 2.5, rng: 3, cd: 1, spd: 1.4, sight: 5, cost: { food: 60, gold: 40 }, time: 18, from: 'barracks', age: 2, bld: 0 },
  cannon: { name: 'Kanon', hp: 80, atk: 14, rng: 6, cd: 4, spd: 0.8, sight: 7, cost: { wood: 150, gold: 150 }, time: 30, from: 'foundry', age: 2, bld: 5, shot: 'ball' },
  ram:    { name: 'Murbräcka', hp: 180, atk: 30, rng: 1, cd: 3, spd: 0.9, sight: 4, cost: { wood: 160, gold: 40 }, time: 24, from: 'foundry', age: 2, bld: 1, onlyBld: true, armor: 0.2 },
};
// Soldater (0.5: alla enheter, användaren 2026-12-23). Murbräckan slår bara på byggnader och tål pilar; fältskären helar.
export const MILITARY = ['spear', 'bow', 'light', 'rider', 'sword', 'xbow', 'gun', 'medic', 'cannon', 'ram'];
export const UNIT_COST = Object.fromEntries(Object.entries(UT).map(([k, v]) => [k, v.cost]));
// Byggnader: storlek (rutor), kostnad, arbete (byggsekunder för en bybo), vad som lämnas av, befolkning, liv, ålder som krävs.
export const BT = {
  hall:     { size: 3, cost: { wood: 275, stone: 100 }, work: 120, drop: KINDS, pop: 5, hp: 2000, sight: 10, atk: 4, rng: 5, cd: 2, age: 0, trains: ['vil'], name: 'Stadskärna' },
  house:    { size: 2, cost: { wood: 30 }, work: 18, drop: [], pop: 5, hp: 300, sight: 3, age: 0, name: 'Hus' },
  mill:     { size: 2, cost: { wood: 60 }, work: 24, drop: ['food'], pop: 0, hp: 400, sight: 3, age: 0, name: 'Kvarn' },
  lumber:   { size: 2, cost: { wood: 60 }, work: 24, drop: ['wood'], pop: 0, hp: 400, sight: 3, age: 0, name: 'Sågverk' },
  mine:     { size: 2, cost: { wood: 60 }, work: 24, drop: ['gold', 'stone'], pop: 0, hp: 400, sight: 3, age: 0, name: 'Gruvläger' },
  wall:     { size: 1, cost: { stone: 4 }, work: 4, drop: [], pop: 0, hp: 350, sight: 2, age: 0, name: 'Mur' },
  gate:     { size: 1, cost: { stone: 12 }, work: 8, drop: [], pop: 0, hp: 500, sight: 2, age: 0, name: 'Port' },
  tower:    { size: 1, cost: { wood: 25, stone: 75 }, work: 30, drop: [], pop: 0, hp: 500, sight: 7, atk: 6, rng: 6, cd: 2, age: 1, name: 'Torn' },
  barracks: { size: 2, cost: { wood: 120 }, work: 30, drop: [], pop: 0, hp: 600, sight: 4, age: 1, trains: ['spear', 'bow', 'sword', 'xbow', 'gun', 'medic'], name: 'Kasern' },
  stable:   { size: 2, cost: { wood: 140 }, work: 30, drop: [], pop: 0, hp: 600, sight: 4, age: 1, trains: ['light', 'rider', 'scout'], name: 'Stall' },
  foundry:  { size: 2, cost: { wood: 150, stone: 100 }, work: 40, drop: [], pop: 0, hp: 700, sight: 4, age: 2, trains: ['ram', 'cannon'], name: 'Gjuteri' },
};
export const BUILD_TABS = { eco: ['house', 'mill', 'lumber', 'mine'], def: ['wall', 'gate', 'tower'], army: ['barracks', 'stable', 'foundry'] };
export const BUILDABLE = [...BUILD_TABS.eco, ...BUILD_TABS.def, ...BUILD_TABS.army];
export const NODE_AMT = { wood: 100, food: 125, gold: 300, stone: 250 };
// Svårighetsgrader: motståndarens insamling, när första anfallet kommer, hur ofta, hur stort, hur långt den utvecklas.
export const DIFF = [
  { name: 'Lätt', gather: 0.75, first: 720, every: 300, wave: 3, grow: 1, vils: 10, maxAge: 1, mil: ['spear', 'bow', 'light'], towers: 1, walls: 0 },
  { name: 'Normal', gather: 1, first: 480, every: 240, wave: 4, grow: 2, vils: 14, maxAge: 2, mil: ['spear', 'bow', 'light', 'rider', 'sword', 'xbow', 'ram'], towers: 2, walls: 480 },
  { name: 'Svår', gather: 1.3, first: 330, every: 180, wave: 6, grow: 3, vils: 18, maxAge: 3, mil: ['spear', 'bow', 'light', 'rider', 'sword', 'xbow', 'gun', 'medic', 'ram', 'cannon'], towers: 3, walls: 330 },
];

// Länder (användaren 2026-12-23): åtta folk med två fördelar var, hämtade ur historien. Egna siffror.
// gather: mer av en resurs; cost: billigare (gånger); hp/atk/spd: gånger; rng/sight: rutor till; time: träningstid (gånger).
export const CIVS = {
  se: { name: 'Sverige', flag: '🇸🇪', why: 'Falu gruva och Gustav II Adolfs fotfolk', perks: ['Guld och sten +20 %', 'Spjutmän +20 % liv'], gather: { gold: 0.2, stone: 0.2 }, hp: { spear: 1.2 } },
  en: { name: 'England', flag: '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}', why: 'Långbågen och jordbruket', perks: ['Bågskyttar +1 räckvidd och +1 skada', 'Mat +15 %'], gather: { food: 0.15 }, rng: { bow: 1 }, atkAdd: { bow: 1 } },
  fr: { name: 'Frankrike', flag: '🇫🇷', why: 'Bröderna Bureaus artilleri och riddarna', perks: ['Kanoner 25 % billigare och +20 % skada', 'Riddare +15 % liv'], cost: { cannon: 0.75 }, atk: { cannon: 1.2 }, hp: { rider: 1.15 } },
  ru: { name: 'Ryssland', flag: '🇷🇺', why: 'Ett stort folk och oändliga skogar', perks: ['Bybor 20 % billigare', 'Trä +15 %'], cost: { vil: 0.8 }, gather: { wood: 0.15 } },
  es: { name: 'Spanien', flag: '🇪🇸', why: 'Silvret från Amerika och pikenerarna', perks: ['Guld +25 %', 'Spjutmän 20 % billigare'], gather: { gold: 0.25 }, cost: { spear: 0.8 } },
  mn: { name: 'Mongoliet', flag: '🇲🇳', why: 'Stäppens ryttare', perks: ['Ryttare +20 % fart och +15 % skada', 'Alla ser 1 ruta längre'], spd: { rider: 1.2, light: 1.2, scout: 1.2 }, atk: { rider: 1.15, light: 1.15 }, sight: 1 },
  cn: { name: 'Kina', flag: '🇨🇳', why: 'Muren och risodlingen', perks: ['Murar, portar och torn 25 % billigare och +40 % liv', 'Mat +15 %'], cost: { wall: 0.75, gate: 0.75, tower: 0.75 }, hp: { wall: 1.4, gate: 1.4, tower: 1.4 }, gather: { food: 0.15 } },
  tr: { name: 'Osmanska riket', flag: '🌙', why: 'De stora kanonerna vid Konstantinopel 1453', perks: ['Kanoner tränas 30 % snabbare och +20 % liv', 'Guld +10 %'], time: { cannon: 0.7 }, hp: { cannon: 1.2 }, gather: { gold: 0.1 } },
};
export const CIV_IDS = Object.keys(CIVS);
const civ = (g, own) => CIVS[(g.civ && g.civ[own]) || 'se'] || CIVS.se;
// Teknikträd (0.4): uppgraderingar som forskas en gång i en byggnad. Samma slags effekter som länderna. Egna namn och siffror.
export const TECH = {
  plow:   { name: 'Järnplog', at: 'mill', age: 0, cost: { food: 75, wood: 100 }, time: 25, desc: 'Mat +15 %', gather: { food: 0.15 } },
  saw:    { name: 'Bågsåg', at: 'lumber', age: 0, cost: { food: 75, wood: 75 }, time: 25, desc: 'Trä +15 %', gather: { wood: 0.15 } },
  lamp:   { name: 'Gruvlampor', at: 'mine', age: 0, cost: { food: 100, wood: 75 }, time: 25, desc: 'Guld och sten +15 %', gather: { gold: 0.15, stone: 0.15 } },
  cart:   { name: 'Handkärror', at: 'hall', age: 1, cost: { food: 150, wood: 150 }, time: 30, desc: 'Bybor bär 15 i stället för 10', carry: 5 },
  mortar: { name: 'Murbruk', at: 'hall', age: 1, cost: { wood: 100, stone: 150 }, time: 30, desc: 'Murar, portar och torn +25 % liv', hp: { wall: 1.25, gate: 1.25, tower: 1.25 } },
  steel:  { name: 'Härdat stål', at: 'barracks', age: 1, cost: { food: 120, gold: 80 }, time: 30, desc: 'Spjutmän och bågskyttar +1 skada', atkAdd: { spear: 1, bow: 1 } },
  mail:   { name: 'Ringbrynja', at: 'barracks', age: 2, cost: { food: 150, gold: 120 }, time: 40, desc: 'Spjutmän och bågskyttar +20 % liv', hp: { spear: 1.2, bow: 1.2 } },
  shoe:   { name: 'Hästskor', at: 'stable', age: 1, cost: { food: 150, gold: 50 }, time: 30, desc: 'Ryttare och spejare +10 % fart', spd: { rider: 1.1, light: 1.1, scout: 1.1 } },
  armor:  { name: 'Hästrustning', at: 'stable', age: 2, cost: { food: 200, gold: 150 }, time: 40, desc: 'Ryttare +20 % liv', hp: { rider: 1.2, light: 1.2 } },
  pike:   { name: 'Långa pikar', at: 'barracks', age: 3, cost: { food: 200, wood: 150 }, time: 45, desc: 'Spjutmän +30 % liv och +2 skada', hp: { spear: 1.3 }, atkAdd: { spear: 2 } },
  bombard: { name: 'Belägringskonst', at: 'foundry', age: 3, cost: { wood: 250, gold: 200 }, time: 50, desc: 'Kanoner och murbräckor +25 % mot byggnader', bldMul: { cannon: 1.25, ram: 1.25 } },
  powder: { name: 'Finare krut', at: 'foundry', age: 2, cost: { wood: 200, gold: 200 }, time: 45, desc: 'Kanoner +1 räckvidd och +15 % skada', rng: { cannon: 1 }, atk: { cannon: 1.15 } },
};
export const TECH_IDS = Object.keys(TECH);
export const hasTech = (g, k, own = 0) => !!(g.tech && g.tech[own] && g.tech[own].includes(k));
// Landets fördel gånger forskade uppgraderingar (gånger multipliceras, tillägg adderas).
function mods(g, own, field, t, mul) {
  let v = mul ? civ(g, own)[field]?.[t] || 1 : civ(g, own)[field]?.[t] || 0;
  for (const k of (g.tech && g.tech[own]) || []) { const x = TECH[k]?.[field]?.[t]; if (x != null) v = mul ? v * x : v + x; }
  return v;
}
export const carryOf = (g, own) => CARRY + ((g.tech && g.tech[own]) || []).reduce((s, k) => s + (TECH[k]?.carry || 0), 0);
const scale = (cost, m) => (m && m !== 1 ? Object.fromEntries(Object.entries(cost).map(([k, v]) => [k, Math.round(v * m)])) : cost);
export const unitCost = (g, t, own = 0) => scale(UT[t].cost, civ(g, own).cost?.[t]);
export const bldCost = (g, t, own = 0) => scale(BT[t].cost, civ(g, own).cost?.[t]);
export const unitRng = (g, u) => UT[u.t].rng + mods(g, u.own, 'rng', u.t, false);
const unitSpd = (g, u) => UT[u.t].spd * mods(g, u.own, 'spd', u.t, true);
const sightOf = (g, own, base) => base + (civ(g, own).sight || 0);

/* ---------- Slump med frö (mulberry32) ---------- */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const idx = (x, y) => y * MAP_W + x;
export const inMap = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;

/* ---------- Kartan ---------- */
function noise(r, cell) {
  const gw = Math.ceil(MAP_W / cell) + 2, gh = Math.ceil(MAP_H / cell) + 2, g = [];
  for (let i = 0; i < gw * gh; i++) g.push(r());
  const sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const fx = x / cell, fy = y / cell, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
    const v = (i, j) => g[(y0 + j) * gw + x0 + i];
    return (v(0, 0) * (1 - tx) + v(1, 0) * tx) * (1 - ty) + (v(0, 1) * (1 - tx) + v(1, 1) * tx) * ty;
  };
}
// Terräng och resurser från fröet och den storlek som gäller (setSize). Samma frö och storlek ger alltid samma karta.
export function genMap(seed, type = 'land', dens = 'normal', foes = 1) {
  const M = MAPS[type] || MAPS.land, Dn = DENS[dens] || DENS.normal, r = rng(seed), ter = new Uint8Array(MAP_W * MAP_H), wood = new Uint8Array(MAP_W * MAP_H);
  const lake = noise(r, 9), forest = noise(r, 6), detail = noise(r, 3);
  const j = () => Math.floor(r() * 5) - 2;
  const spots = foes <= 1 ? [[8 + Math.floor(r() * (MAP_W - 16)), 7 + Math.floor(r() * 4)]]
    : foes === 2 ? [[Math.round(MAP_W * 0.25) + j(), 8 + j()], [Math.round(MAP_W * 0.75) + j(), 8 + j()]]
    : [[Math.round(MAP_W * 0.2) + j(), 9 + j()], [Math.round(MAP_W * 0.8) + j(), 9 + j()], [Math.round(MAP_W * 0.5) + j(), Math.round(MAP_H * 0.4) + j()]];
  const enemy = spots[0];
  const near = (x, y, p, d) => Math.hypot(x - p[0], y - p[1]) < d, nearAny = (x, y, d) => spots.some((p) => near(x, y, p, d));
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const i = idx(x, y), l = lake(x, y) * 0.8 + detail(x, y) * 0.2;
    const clear = near(x, y, START.p, Dn.clear) || nearAny(x, y, Dn.clear);
    if (!clear && l > M.lake + Dn.lake) ter[i] = WATER;
    else if (!clear && l > M.sand + Dn.lake) ter[i] = SAND;
    if (ter[i] !== WATER && !clear && forest(x, y) * 0.75 + detail(x, y) * 0.25 > M.forest + Dn.forest) wood[i] = 1;
    if (x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1) { if (ter[i] !== WATER) wood[i] = 1; }
  }
  for (const p of spots) connect(ter, START.p, p);
  const nodes = [], used = new Uint8Array(MAP_W * MAP_H);
  let nid = 1;
  const free = (x, y) => inMap(x, y) && ter[idx(x, y)] !== WATER && !used[idx(x, y)] && !wood[idx(x, y)];
  const put = (k, x, y) => { if (!free(x, y)) return false; used[idx(x, y)] = 1; nodes.push({ id: nid++, k, x, y, amt: NODE_AMT[k] }); return true; };
  const cluster = (k, cx, cy, n) => {
    let made = 0;
    for (let tries = 0; made < n && tries < 80; tries++) {
      const a = r() * Math.PI * 2, d = tries < 8 ? r() * 1.2 : r() * 2.2;
      if (put(k, Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d))) made++;
    }
    return made;
  };
  const ring = (p, dmin, dmax, dir) => {
    for (let t = 0; t < 60; t++) {
      const a = dir + (r() - 0.5) * 1.6, d = dmin + r() * (dmax - dmin), x = Math.round(p[0] + Math.cos(a) * d), y = Math.round(p[1] + Math.sin(a) * d);
      if (free(x, y) && x > 2 && y > 2 && x < MAP_W - 3 && y < MAP_H - 3) return [x, y];
    }
    return [Math.round(p[0] + Math.cos(dir) * dmin), Math.round(p[1] + Math.sin(dir) * dmin)];
  };
  for (const p of [START.p, ...spots]) {   // rättvis start: samma sak nära alla baser, vänt mot kartans mitt
    const up = Math.atan2(MAP_H / 2 - p[1], MAP_W / 2 - p[0]) + (p === START.p ? 0 : 0);
    let c = ring(p, 5, 6, up + 1.2); cluster('food', c[0], c[1], 6);
    c = ring(p, 8, 10, up - 1.4); cluster('gold', c[0], c[1], 5);
    c = ring(p, 8, 10, up + 2.4); cluster('stone', c[0], c[1], 4);
    c = ring(p, 7, 9, up - 0.3);
    for (let y = c[1] - 2; y <= c[1] + 2; y++) for (let x = c[0] - 3; x <= c[0] + 3; x++) if (inMap(x, y) && ter[idx(x, y)] !== WATER && !used[idx(x, y)] && Math.hypot(x - c[0], (y - c[1]) * 1.4) < 3.2 && Math.hypot(x - p[0], y - p[1]) > 5) wood[idx(x, y)] = 1;
  }
  const extra = Math.round(4 * M.rich * (MAP_W * MAP_H) / (48 * 64));   // större karta: fler rika platser
  for (let i = 0; i < extra; i++) { const x = 4 + Math.floor(r() * (MAP_W - 8)), y = 16 + Math.floor(r() * (MAP_H - 32)); cluster(i % 2 ? 'stone' : 'gold', x, y, 6); }
  for (let i = 0; i < extra; i++) { const x = 4 + Math.floor(r() * (MAP_W - 8)), y = 14 + Math.floor(r() * (MAP_H - 28)); cluster('food', x, y, 5); }
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (wood[idx(x, y)] && !used[idx(x, y)] && ter[idx(x, y)] !== WATER) { used[idx(x, y)] = 1; nodes.push({ id: nid++, k: 'wood', x, y, amt: NODE_AMT.wood }); }
  const open = openWays(ter, nodes, spots);
  return { ter, nodes: open.nodes, cut: open.cut, enemy: spots };
}
// Stigar genom skogen (0.5): skog och resurser får aldrig stänga in en bas. Billigaste vägen (fällda träd kostar 1,
// guld, sten och bär 4, vatten går inte) huggs upp två rutor bred från din bas till varje motståndare och till varje
// större gläntа som annars inte nås.
function openWays(ter, nodes, spots) {
  const N = MAP_W * MAP_H, at = new Int32Array(N).fill(-1), gone = new Uint8Array(nodes.length);
  nodes.forEach((n, i) => { at[idx(n.x, n.y)] = i; });
  const cost = (i) => (ter[i] === WATER ? -1 : at[i] < 0 || gone[at[i]] ? 0 : nodes[at[i]].k === 'wood' ? 1 : 4);
  const s0 = idx(START.p[0], START.p[1]);
  const run = () => {   // Dijkstra med hinkar (kostnaderna är små heltal)
    const dist = new Int32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), B = [[s0]];
    dist[s0] = 0;
    for (let d = 0; d < B.length; d++) for (const i of B[d] || []) {
      if (dist[i] !== d) continue;
      const x = i % MAP_W, y = (i / MAP_W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (!inMap(nx, ny)) continue;
        const ni = idx(nx, ny), c = cost(ni); if (c < 0) continue;
        const nd = d + c; if (nd < dist[ni]) { dist[ni] = nd; prev[ni] = i; (B[nd] || (B[nd] = [])).push(ni); }
      }
    }
    return { dist, prev };
  };
  const cut = (i) => { if (at[i] >= 0) gone[at[i]] = 1; };
  const carve = (P, goal) => {
    for (let i = goal; i >= 0 && i !== s0; i = P.prev[i]) {
      if (cost(i) > 0 || (P.prev[i] >= 0 && cost(P.prev[i]) > 0)) {   // bredda till två rutor där det huggs
        cut(i); const x = i % MAP_W, y = (i / MAP_W) | 0, j = P.prev[i];
        const side = j >= 0 && Math.abs(j - i) === 1 ? [x, y + 1] : [x + 1, y];
        if (inMap(side[0], side[1]) && side[0] < MAP_W - 1 && side[1] < MAP_H - 1 && ter[idx(side[0], side[1])] !== WATER && at[idx(side[0], side[1])] >= 0 && nodes[at[idx(side[0], side[1])]].k === 'wood') cut(idx(side[0], side[1]));
      }
    }
  };
  let P = run();
  for (const p of spots) { const gi = idx(p[0], p[1]); if (P.dist[gi] > 0 && P.dist[gi] < 1e9) { carve(P, gi); P = run(); } }
  for (let tries = 0; tries < 40; tries++) {   // gläntor (minst 6 rutor) som bara nås genom att hugga
    const seen = new Uint8Array(N); let goal = -1;
    for (let i = 0; i < N && goal < 0; i++) {
      if (seen[i] || cost(i) !== 0 || P.dist[i] === 0 || P.dist[i] >= 1e9) continue;
      const q = [i]; seen[i] = 1;
      for (let h = 0; h < q.length; h++) { const x = q[h] % MAP_W, y = (q[h] / MAP_W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (!inMap(nx, ny)) continue; const ni = idx(nx, ny); if (!seen[ni] && cost(ni) === 0) { seen[ni] = 1; q.push(ni); } } }
      if (q.length >= 6) goal = q.reduce((b, j) => (P.dist[j] < P.dist[b] ? j : b), q[0]);
    }
    if (goal < 0) break;
    carve(P, goal); P = run();
  }
  return { nodes: nodes.filter((_, i) => !gone[i]), cut: nodes.filter((n, i) => gone[i] && n.k === 'wood').map((n) => idx(n.x, n.y)) };
}
// Vadställen: först en sandväg mellan baserna, sedan från varje landbit som inte nås rakt mot den närmaste som nås.
function connect(ter, a, b) {
  const dig = (from, to, stop) => { let [x, y] = from; for (let n = 0; n < MAP_W + MAP_H && !(x === to[0] && y === to[1]); n++) { if (stop && stop[idx(x, y)]) return; if (ter[idx(x, y)] === WATER) ter[idx(x, y)] = SAND; if (Math.abs(to[0] - x) > Math.abs(to[1] - y)) x += Math.sign(to[0] - x); else y += Math.sign(to[1] - y); } };
  if (!reach(ter, a, b)) dig(a, b);
  for (let tries = 0; tries < 60; tries++) {
    const seen = flood(ter, a);
    let lost = -1; for (let i = 0; i < ter.length && lost < 0; i++) if (ter[i] !== WATER && !seen[i]) lost = i;
    if (lost < 0) return;
    const lx = lost % MAP_W, ly = (lost / MAP_W) | 0;
    let best = null, bd = Infinity; for (let i = 0; i < ter.length; i++) if (seen[i]) { const d = Math.abs(i % MAP_W - lx) + Math.abs(((i / MAP_W) | 0) - ly); if (d < bd) { bd = d; best = [i % MAP_W, (i / MAP_W) | 0]; } }
    dig([lx, ly], best, seen); if (best) ter[idx(best[0], best[1])] = ter[idx(best[0], best[1])] === WATER ? SAND : ter[idx(best[0], best[1])];
  }
}
function flood(ter, a) {
  const seen = new Uint8Array(MAP_W * MAP_H), q = [a]; seen[idx(a[0], a[1])] = 1;
  while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (inMap(nx, ny) && !seen[idx(nx, ny)] && ter[idx(nx, ny)] !== WATER) { seen[idx(nx, ny)] = 1; q.push([nx, ny]); } } }
  return seen;
}
export const walkable = (g) => { const s = flood(g.ter, START.p); for (let i = 0; i < g.ter.length; i++) if (g.ter[i] !== WATER && !s[i]) return false; return true; };
function reach(ter, a, b) {
  const seen = new Uint8Array(MAP_W * MAP_H), q = [a];
  seen[idx(a[0], a[1])] = 1;
  while (q.length) {
    const [x, y] = q.pop();
    if (x === b[0] && y === b[1]) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (inMap(nx, ny) && !seen[idx(nx, ny)] && ter[idx(nx, ny)] !== WATER) { seen[idx(nx, ny)] = 1; q.push([nx, ny]); }
    }
  }
  return false;
}

/* ---------- Nytt spel ---------- */
// opt: {size: 'small'|'medium'|'large', diff: 0|1|2}
export function newGame(seed = (Date.now() % 2147483647) | 0, opt = {}) {
  const size = Object.hasOwn(SIZES, opt.size) ? opt.size : 'medium', diff = [0, 1, 2].includes(opt.diff) ? opt.diff : 1, map = Object.hasOwn(MAPS, opt.map) ? opt.map : 'land', dens = Object.hasOwn(DENS, opt.dens) ? opt.dens : 'normal', nf = Math.max(1, Math.min(MAX_FOES[size] || 1, Number.isInteger(opt.foes) ? opt.foes : 1));
  const mine = Object.hasOwn(CIVS, opt.civ) ? opt.civ : 'se', others = CIV_IDS.filter((c) => c !== mine), foes = [];
  for (let i = 0; i < nf; i++) foes.push(others.splice((Math.abs(seed) + i * 3) % others.length, 1)[0]);
  setSize(size);
  const m = genMap(seed, map, dens, nf), D = DIFF[diff];
  const g = { v: 3, seed, size, map, dens, diff, civ: [mine, ...foes], tech: [[], ...foes.map(() => [])], t: 0, nid: 1, res: { food: 200, wood: 200, gold: 100, stone: 150 },
    nodes: m.nodes, units: [], bld: [], enemy: m.enemy, met: foes.map(() => false), alloc: { food: 4, wood: 4, gold: 1, stone: 1, build: 2 },
    autoTrain: false, explored: new Uint8Array(MAP_W * MAP_H), ev: [], age: [0, ...foes.map(() => 0)], over: null, alarm: -99,
    ai: foes.map((_, i) => ({ res: { food: 200, wood: 200, gold: 100, stone: 150 }, alloc: { food: 5, wood: 4, gold: 2, stone: 1, build: 2 }, next: D.first + i * 45, wave: D.wave })) };
  g.nid = Math.max(...m.nodes.map((n) => n.id), 0) + 1;
  attach(g, m.ter);
  const [px, py] = START.p;
  addBld(g, 'hall', px - 1, py - 1, 0, true);
  for (const [dx, dy] of [[-2, 2], [0, 2.4], [2, 2]]) addUnit(g, 'vil', px + 0.5 + dx, py + 0.5 + dy, 0);
  addUnit(g, 'scout', px + 0.5 + 2.5, py + 0.5 - 1, 0);
  m.enemy.forEach(([ex, ey], i) => {
    addBld(g, 'hall', ex - 1, ey - 1, i + 1, true);
    addBld(g, 'house', ex + 3, ey - 2, i + 1, true);
    for (const [dx, dy] of [[-2, 2], [1, 2.5], [2.5, 0]]) addUnit(g, 'vil', ex + 0.5 + dx, ey + 0.5 + dy, i + 1);
  });
  if (opt.dev === true) devSetup(g);
  updateVision(g);
  return g;
}
// Testläge (användaren 2026-12-23): mitt i en match. Alla i sista tidsåldern med alla uppgraderingar, färdiga baser,
// arméer, motståndarna bakom murar, hela kartan utforskad och gott om resurser. Märks i sparningen (dev).
const DEV_BLD = ['house', 'house', 'house', 'house', 'house', 'house', 'house', 'house', 'barracks', 'stable', 'foundry', 'tower', 'tower'];
const DEV_ARMY = { spear: 4, bow: 4, sword: 3, xbow: 3, gun: 2, medic: 2, light: 3, rider: 3, cannon: 2, ram: 2 };
function devSetup(g) {
  g.dev = true; g.t = 900; g.explored.fill(1);
  for (let o = 0; o < owners(g); o++) {
    g.age[o] = AGES.length - 1; g.tech[o] = [...TECH_IDS];
    const h = g.bld.find((b) => b.own === o && b.t === 'hall'), cx = h.x + 1.5, cy = h.y + 1.5;
    for (const [t, k] of [['mill', 'food'], ['lumber', 'wood'], ['mine', 'gold'], ['mine', 'stone']]) {
      const n = nearestNode(g, k, cx, cy, 22, 1), p = n && aiSpot(g, t, n.x + 0.5, n.y + 0.5, 2, 7, o);
      if (p) addBld(g, t, p[0], p[1], o, true);
    }
    for (const t of o ? DEV_BLD : [...DEV_BLD, ...Array(7).fill('house')]) { const p = aiSpot(g, t, cx, cy, 4, 18, o); if (p) addBld(g, t, p[0], p[1], o, true); }   // du: fullt hus (80)
    for (let i = 0; i < (o ? 12 : 16); i++) { const f = nearestFree(g, cx + (i % 4) - 1.5, cy + 3 + Math.floor(i / 4), o); if (f) addUnit(g, 'vil', f[0] + 0.5, f[1] + 0.5, o); }
    for (const [t, n] of Object.entries(DEV_ARMY)) for (let i = 0; i < (o ? Math.ceil(n / 2) : n * 2); i++) {
      const f = nearestFree(g, cx + (o ? 0 : 4), cy + (o ? 4 : 6), o); if (f) addUnit(g, t, f[0] + 0.5, f[1] + 0.5, o);
    }
    if (o) {
      Object.assign(g.ai[o - 1], { res: { food: 3000, wood: 3000, gold: 2000, stone: 1500 }, next: g.t + 150 + o * 45, wave: 8 });
      buildRing(g, o);
      for (const b of g.bld) if (b.own === o && b.prog < 1) { b.prog = 1; b.hp = bMax(g, b); }
    }
  }
  g.res = { food: 5000, wood: 5000, gold: 5000, stone: 3000 };
  for (const b of g.bld) b.hp = bMax(g, b);
  for (const u of g.units) u.hp = uMax(g, u);
  g.met = g.met.map(() => true);
  rebuildBlock(g);
}
// Härledda rutnät (byggs om efter inläsning): terräng, blockerat, portar, sikt och effekter som bara ritas.
export function attach(g, ter) {
  setSize(g.size);
  const def = (k, v) => Object.defineProperty(g, k, { value: v, enumerable: false, writable: true, configurable: true });
  def('ter', ter || genMap(g.seed, g.map, g.dens, g.civ.length - 1).ter);
  def('blk', new Int32Array(MAP_W * MAP_H)); def('gate', new Uint8Array(MAP_W * MAP_H)); def('vis', new Uint8Array(MAP_W * MAP_H));
  def('acc', 0); def('fx', []);
  rebuildBlock(g);
  return g;
}
// blk: 0 = fritt, >0 = byggnadens id, <0 = resursens id. gate: 1 + ägaren för färdiga portar (ägaren går igenom).
export function rebuildBlock(g) {
  g.blk.fill(0); g.gate.fill(0);
  for (const n of g.nodes) if (n.amt > 0) g.blk[idx(n.x, n.y)] = -n.id;
  for (const b of g.bld) {
    const s = BT[b.t].size;
    for (let y = b.y; y < b.y + s; y++) for (let x = b.x; x < b.x + s; x++) if (inMap(x, y)) { g.blk[idx(x, y)] = b.id; if (b.t === 'gate' && b.prog >= 1) g.gate[idx(x, y)] = b.own + 1; }
  }
}
export const passable = (g, x, y, own = 0) => inMap(x, y) && g.ter[idx(x, y)] !== WATER && (g.blk[idx(x, y)] === 0 || g.gate[idx(x, y)] === own + 1);

export const uMax = (g, u) => Math.round(UT[u.t].hp * (MILITARY.includes(u.t) ? 1 + 0.1 * g.age[u.own] : 1) * mods(g, u.own, 'hp', u.t, true));
export const bMax = (g, b) => Math.round(BT[b.t].hp * (1 + 0.15 * g.age[b.own]) * mods(g, b.own, 'hp', b.t, true));
export function addUnit(g, t, x, y, own) {
  const u = { id: g.nid++, t, own, x, y, hp: 0, cd: 0, task: 'idle', path: [], carry: null, tgt: 0, job: null, man: false };
  u.hp = uMax(g, u);
  g.units.push(u);
  return u;
}
export function addBld(g, t, x, y, own, done = false) {
  const b = { id: g.nid++, t, x, y, own, prog: done ? 1 : 0, hp: 0, cd: 0, q: [] };
  b.hp = done ? bMax(g, b) : Math.max(1, Math.round(bMax(g, b) * 0.1));
  g.bld.push(b);
  const s = BT[t].size;
  for (let yy = y; yy < y + s; yy++) for (let xx = x; xx < x + s; xx++) if (inMap(xx, yy)) { g.blk[idx(xx, yy)] = b.id; if (t === 'gate' && done) g.gate[idx(xx, yy)] = own + 1; }
  return b;
}
export const nodeById = (g, id) => g.nodes.find((n) => n.id === id) || null;
export const bldById = (g, id) => g.bld.find((b) => b.id === id) || null;
export const unitById = (g, id) => g.units.find((u) => u.id === id) || null;

/* ---------- Ekonomi ---------- */
export const resOf = (g, own = 0) => (own ? aiOf(g, own).res : g.res);
const queued = (b) => b.q.filter((x) => x.t !== 'age' && x.t !== 'tech').length;
export const popUsed = (g, own = 0) => g.units.filter((u) => u.own === own).length + g.bld.filter((b) => b.own === own).reduce((s, b) => s + queued(b), 0);
export const popCap = (g, own = 0) => Math.min(POP_MAX, g.bld.filter((b) => b.own === own && b.prog >= 1).reduce((s, b) => s + BT[b.t].pop, 0));
export const afford = (g, cost, own = 0) => Object.entries(cost).every(([k, v]) => resOf(g, own)[k] >= v);
const pay = (g, cost, own = 0, sign = 1) => { const r = resOf(g, own); for (const [k, v] of Object.entries(cost)) r[k] -= v * sign; };
export const unlocked = (g, t, own = 0) => g.age[own] >= (UT[t] ? UT[t].age : BT[t].age);

/* ---------- Placera byggen ---------- */
// Får byggnaden t stå med övre hörnet i (x, y)? Spelaren bara på utforskad, fri mark.
export function canPlace(g, t, x, y, own = 0) {
  const s = BT[t].size;
  for (let yy = y; yy < y + s; yy++) for (let xx = x; xx < x + s; xx++) {
    if (!inMap(xx, yy) || xx === 0 || yy === 0 || xx === MAP_W - 1 || yy === MAP_H - 1) return false;
    if ((own === 0 && !g.explored[idx(xx, yy)]) || g.ter[idx(xx, yy)] === WATER || g.blk[idx(xx, yy)] !== 0) return false;
  }
  return true;
}
export function place(g, t, x, y, own = 0) {
  if (!Object.hasOwn(BT, t) || !BUILDABLE.includes(t)) return { error: 'Okänd byggnad' };
  if (!unlocked(g, t, own)) return { error: 'Kräver ' + AGES[BT[t].age].name };
  if (!afford(g, bldCost(g, t, own), own)) return { error: 'Inte tillräckligt med resurser' };
  if (!canPlace(g, t, x, y, own)) return { error: 'Går inte att bygga här' };
  pay(g, bldCost(g, t, own), own);
  const b = addBld(g, t, x, y, own);
  for (const u of g.units) {   // ingen ska stå fast i det nya bygget
    if (g.blk[idx(Math.floor(u.x), Math.floor(u.y))] === b.id) { const f = nearestFree(g, u.x, u.y, u.own); if (f) { u.x = f[0] + 0.5; u.y = f[1] + 0.5; } }
    if (u.path.length) u.path = [];
  }
  return { ok: b };
}
export function cancelSite(g, id) {
  const b = bldById(g, id);
  if (!b || b.own !== 0 || b.prog >= 1) return false;
  pay(g, bldCost(g, b.t), 0, -1);
  g.bld = g.bld.filter((x) => x !== b);
  rebuildBlock(g);
  for (const u of g.units) if (u.tgt === id) idle(u);
  return true;
}
function nearestFree(g, fx, fy, own = 0) {
  const sx = Math.floor(fx), sy = Math.floor(fy);
  for (let d = 1; d < 12; d++) for (let y = sy - d; y <= sy + d; y++) for (let x = sx - d; x <= sx + d; x++) if ((Math.abs(x - sx) === d || Math.abs(y - sy) === d) && passable(g, x, y, own)) return [x, y];
  return null;
}
// Mur runt basen (användaren: "bygg en mur runt basen"): en ring av mur med en port mitt på varje sida.
// Utan box: tre rutor utanför det du byggt (motståndaren). Med box {x0, y0, x1, y1} (0.5: det du ramar in med zoomen)
// läggs ringen precis där. Bara på utforskad, fri mark; träd, sten och vatten får sluta ringen.
export function planRing(g, own = 0, box = null) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  if (box) ({ x0, y0, x1, y1 } = box);
  else {
    const mine = g.bld.filter((b) => b.own === own && !['wall', 'gate', 'tower'].includes(b.t));
    if (!mine.length) return [];
    for (const b of mine) { const s = BT[b.t].size; x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + s - 1); y1 = Math.max(y1, b.y + s - 1); }
    x0 -= 3; y0 -= 3; x1 += 3; y1 += 3;
  }
  x0 = Math.max(1, Math.round(x0)); y0 = Math.max(1, Math.round(y0)); x1 = Math.min(MAP_W - 2, Math.round(x1)); y1 = Math.min(MAP_H - 2, Math.round(y1));
  if (x1 - x0 < 2 || y1 - y0 < 2) return [];
  const mx = (x0 + x1) >> 1, my = (y0 + y1) >> 1, out = [];
  const add = (x, y) => { if (!canPlace(g, 'wall', x, y, own)) return; out.push({ t: (x === mx && (y === y0 || y === y1)) || (y === my && (x === x0 || x === x1)) ? 'gate' : 'wall', x, y }); };
  // varvet runt i ordning (överkant, höger, nederkant, vänster), så att en mur som inte räcker hela vägen blir sammanhängande
  for (let x = x0; x <= x1; x++) add(x, y0);
  for (let y = y0 + 1; y <= y1; y++) add(x1, y);
  for (let x = x1 - 1; x >= x0; x--) add(x, y1);
  for (let y = y1 - 1; y > y0; y--) add(x0, y);
  return out;
}
// Mur mellan två punkter (0.5.1, "den bygger mellan punkterna man väljer"): rutorna på en rak linje, utan hörnluckor
// (ett diagonalt steg släpper inte igenom någon, eftersom vägsökningen inte går genom hörn). Bara där det går att bygga.
export function wallLine(g, a, b, own = 0) {
  const out = [], n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
  for (let i = 0; i <= n; i++) {
    const x = Math.round(a[0] + (b[0] - a[0]) * (n ? i / n : 0)), y = Math.round(a[1] + (b[1] - a[1]) * (n ? i / n : 0));
    if (canPlace(g, 'wall', x, y, own) && !out.some((p) => p.x === x && p.y === y)) out.push({ t: 'wall', x, y });
  }
  return out;
}
export function buildRing(g, own = 0, box = null) {
  const plan = planRing(g, own, box);
  let placed = 0;
  // Motståndaren får aldrig mura in sig: en bit som skulle stänga vägen till dig blir en port.
  const h = own ? g.bld.find((b) => b.own === own && b.t === 'hall') : null, foe = h && g.bld.find((b) => b.own === 0 && b.t === 'hall');
  for (const p of plan) {
    if (h && foe && p.t === 'wall' && canPlace(g, 'wall', p.x, p.y, own)) {
      const i = idx(p.x, p.y); g.blk[i] = -1e9;
      if (!reaches(g, own, h, foe)) p.t = 'gate';
      g.blk[i] = 0;
    }
    if (place(g, p.t, p.x, p.y, own).ok) placed++;
  }
  return { placed, total: plan.length };
}
// Når ägaren own från byggnaden a fram till byggnaden b (egna portar räknas som öppna, främmande byggnader som hinder)?
function reaches(g, own, a, b) {
  const N = MAP_W * MAP_H, seen = new Uint8Array(N), sa = BT[a.t].size, sb = BT[b.t].size, q = [];
  for (let y = a.y - 1; y <= a.y + sa; y++) for (let x = a.x - 1; x <= a.x + sa; x++) if (passable(g, x, y, own)) { seen[idx(x, y)] = 1; q.push(idx(x, y)); }
  const goal = (x, y) => x >= b.x - 1 && x <= b.x + sb && y >= b.y - 1 && y <= b.y + sb;
  for (let h = 0; h < q.length; h++) {
    const x = q[h] % MAP_W, y = (q[h] / MAP_W) | 0;
    if (goal(x, y)) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (passable(g, nx, ny, own) && !seen[idx(nx, ny)]) { seen[idx(nx, ny)] = 1; q.push(idx(nx, ny)); } }
  }
  return false;
}

/* ---------- Träna enheter och tidsåldrar ---------- */
export function train(g, bid, t = 'vil', n = 1, own = 0) {
  const b = bldById(g, bid);
  if (!b || b.own !== own || b.prog < 1 || !(BT[b.t].trains || []).includes(t) || !unlocked(g, t, own)) return 0;
  let made = 0;
  for (let i = 0; i < n; i++) {
    if (b.q.length >= 10 || !afford(g, unitCost(g, t, own), own) || popUsed(g, own) >= popCap(g, own)) break;
    pay(g, unitCost(g, t, own), own); b.q.push({ t, left: Math.round(UT[t].time * (civ(g, own).time?.[t] || 1) * 10) / 10 }); made++;
  }
  return made;
}
// Forska en uppgradering i byggnaden (en gång per folk; står i byggnadens kö).
export const techState = (g, k, own = 0) => hasTech(g, k, own) ? 'done' : g.bld.some((b) => b.own === own && b.q.some((x) => x.t === 'tech' && x.k === k)) ? 'busy' : g.age[own] < TECH[k].age ? 'locked' : 'open';
export function research(g, bid, k, own = 0) {
  const b = bldById(g, bid), T = TECH[k];
  if (!T || !b || b.own !== own || b.t !== T.at || b.prog < 1 || techState(g, k, own) !== 'open' || b.q.length >= 10 || !afford(g, T.cost, own)) return false;
  pay(g, T.cost, own); b.q.push({ t: 'tech', k, left: T.time });
  return true;
}
function doneTech(g, own, k) {
  if (!g.tech) g.tech = [[], []];
  if (hasTech(g, k, own)) return;
  const before = new Map(g.units.filter((u) => u.own === own).map((u) => [u, uMax(g, u)])), bb = new Map(g.bld.filter((b) => b.own === own).map((b) => [b, bMax(g, b)]));
  g.tech[own].push(k);
  for (const [u, m] of before) u.hp = Math.min(uMax(g, u), u.hp + (uMax(g, u) - m));   // mer liv på en gång, som vid ny ålder
  for (const [b, m] of bb) if (b.prog >= 1) b.hp = Math.min(bMax(g, b), b.hp + (bMax(g, b) - m));
  g.ev.push({ k: 'tech', own, tech: k });
}
export function untrain(g, bid) {
  const b = bldById(g, bid);
  if (!b || !b.q.length || b.own !== 0) return false;
  const x = b.q.pop(); pay(g, x.t === 'age' ? AGES[g.age[0] + 1].cost : x.t === 'tech' ? TECH[x.k].cost : unitCost(g, x.t), 0, -1);
  return true;
}
// Nästa tidsålder: forskas i stadskärnan (i samma kö som byborna).
export function ageUp(g, own = 0) {
  const h = g.bld.find((b) => b.own === own && b.t === 'hall' && b.prog >= 1), a = g.age[own] + 1;
  if (!h || a >= AGES.length || h.q.some((x) => x.t === 'age')) return false;
  if (!afford(g, AGES[a].cost, own) || h.q.length >= 10) return false;
  pay(g, AGES[a].cost, own); h.q.push({ t: 'age', left: AGES[a].time });
  return true;
}
function reachAge(g, own) {
  g.age[own]++;
  for (const b of g.bld) if (b.own === own) b.hp += Math.round(BT[b.t].hp * 0.15 * (b.prog >= 1 ? 1 : b.prog));
  for (const u of g.units) if (u.own === own && MILITARY.includes(u.t)) u.hp += Math.round(UT[u.t].hp * 0.1);
  g.ev.push({ k: 'age', own, n: g.age[own] });
}

/* ---------- Order från spelaren ---------- */
function idle(u) { u.task = 'idle'; u.path = []; u.tgt = 0; u.job = null; u.raid = false; u.then = 0; u.gspd = 0; }
// Order till markerade enheter. tid = en främmande enhet eller byggnad som trycktes på (anfall).
export function order(g, ids, tx, ty, tid = 0, form = 'line') {
  const us = g.units.filter((u) => ids.includes(u.id) && u.own === 0);
  if (!us.length || !inMap(tx, ty)) return null;
  const foe = tid ? unitById(g, tid) || bldById(g, tid) : null;
  if (foe && foe.own !== 0) { for (const u of us) if (canHit(u, foe)) attack(u, foe.id, true); return 'attack'; }
  const hit = g.blk[idx(tx, ty)];
  const node = hit < 0 ? nodeById(g, -hit) : null, b = hit > 0 ? bldById(g, hit) : null;
  if (b && b.own !== 0) { for (const u of us) if (canHit(u, b)) attack(u, b.id, true); return 'attack'; }
  let kind = 'move';
  const sol = us.filter((u) => MILITARY.includes(u.t) && !(u.t === 'vil'));
  if (sol.length && !node && !(b && b.own === 0 && b.prog < 1)) { for (const u of sol) u.raid = false; formMove(g, sol, tx, ty, form); }
  us.filter((u) => !sol.includes(u) || node || (b && b.own === 0 && b.prog < 1)).forEach((u, i) => {
    if (u.t === 'vil' && node) { kind = 'gather'; setGather(g, u, node); u.man = false; }
    else if (u.t === 'vil' && b && b.own === 0 && b.prog < 1) { kind = 'build'; u.task = 'build'; u.tgt = b.id; u.path = []; u.job = null; u.man = false; }
    else {
      const off = i === 0 ? [0, 0] : [((i % 3) - 1) * 0.8, (Math.floor(i / 3) % 3 - 1) * 0.8];
      let gx = Math.round(tx + off[0]), gy = Math.round(ty + off[1]);
      if (!passable(g, gx, gy)) { const f = nearestFree(g, tx + 0.5, ty + 0.5); if (!f) return; [gx, gy] = f; }
      idle(u); u.task = 'move'; u.man = true; u.path = findPath(g, u.x, u.y, { x: gx, y: gy, w: 1, h: 1, onto: true }, 6000, 0) || [];
    }
  });
  return kind;
}
function attack(u, tid, man = false) { u.task = 'attack'; u.tgt = tid; u.path = []; u.job = null; u.stuck = 0; u.rp = 0; if (man) u.man = true; }
function setGather(g, u, n) {
  u.task = 'gather'; u.tgt = n.id; u.job = n.k; u.path = [];
  if (u.carry && u.carry.k !== n.k) u.carry = null;
}
export function explore(g, id) { const u = unitById(g, id); if (u && u.own === 0) { idle(u); u.task = 'explore'; u.man = true; } }
export const army = (g, own = 0) => g.units.filter((u) => u.own === own && MILITARY.includes(u.t));
// Formationer (0.5.2, "man bör kunna välja formation och de bör hålla ihop"). Närstrid främst, skyttar bakom,
// fältskärer, kanoner och murbräckor sist. Gruppen går i den långsammastes fart.
export const FORMS = { line: 'Linje', box: 'Block', loose: 'Spridd' }, FORM_IDS = Object.keys(FORMS);
// Kategorier att välja och styra var för sig (användaren: närstrid, skyttar, kanoner – eller flera).
export const CAT = { spear: 'melee', sword: 'melee', light: 'melee', rider: 'melee', medic: 'melee', bow: 'ranged', xbow: 'ranged', gun: 'ranged', cannon: 'siege', ram: 'siege' };
export const CATS = { melee: '🗡 Närstrid', ranged: '🏹 Skyttar', siege: '💣 Belägring' };
const RANK = { spear: 0, sword: 0, rider: 0, light: 0, bow: 1, xbow: 1, gun: 1, scout: 1, medic: 2, cannon: 3, ram: 3 };
// Platser i formationen: [framåt, åt sidan] i rutor, för n enheter. Leden står vinkelrätt mot marschriktningen.
export function slots(n, form) {
  const out = [], gap = form === 'loose' ? 1.6 : 1, w = form === 'line' ? Math.min(n, 12, Math.max(6, Math.ceil(n / 3))) : Math.max(1, Math.ceil(Math.sqrt(n)));
  for (let i = 0; i < n; i++) { const r = Math.floor(i / w), c = i % w, inRow = Math.min(w, n - r * w); out.push([-r * gap, (c - (inRow - 1) / 2) * gap]); }
  return out;
}
// Flyttar soldaterna i formation till (tx, ty). then = mål att anfalla när de är framme.
export function formMove(g, us, tx, ty, form = 'line', then = 0) {
  if (!us.length) return 0;
  const cx = us.reduce((s, u) => s + u.x, 0) / us.length, cy = us.reduce((s, u) => s + u.y, 0) / us.length;
  let dir = Math.atan2(ty - cy, tx - cx); if (Math.hypot(ty - cy, tx - cx) < 1) dir = us[0].fdir ?? -Math.PI * 0.75;
  const fx = Math.cos(dir), fy = Math.sin(dir), sx = -fy, sy = fx;
  const sorted = [...us].sort((a, b) => (RANK[a.t] ?? 1) - (RANK[b.t] ?? 1) || ((a.x - cx) * sx + (a.y - cy) * sy) - ((b.x - cx) * sx + (b.y - cy) * sy));
  const pos = slots(sorted.length, form), taken = new Set(), gspd = Math.min(...us.map((u) => unitSpd(g, u)));
  sorted.forEach((u, i) => {
    const [f, s] = pos[i];
    let gx = Math.round(tx + 0.5 + f * fx + s * sx - 0.5), gy = Math.round(ty + 0.5 + f * fy + s * sy - 0.5);
    if (!passable(g, gx, gy) || taken.has(idx(gx, gy))) { const q = nearestFree(g, gx + 0.5, gy + 0.5); if (!q) return; [gx, gy] = q; }
    taken.add(idx(gx, gy));
    idle(u); u.task = 'move'; u.man = true; u.fdir = dir; u.then = then; u.gspd = us.length > 1 ? gspd : 0;
    u.path = findPath(g, u.x, u.y, { x: gx, y: gy, w: 1, h: 1, onto: true }, 6000, 0) || [];
    if (!u.path.length) { u.task = 'idle'; u.gspd = 0; if (then && !UT[u.t].heal) { attack(u, then, true); u.raid = true; } }
  });
  return us.length;
}
// Anfall: soldaterna (alla eller de valda) marscherar i formation till en samlingsplats framför närmaste kända
// främmande byggnad och anfaller tillsammans när de är framme. Spelet väljer sedan vem de slåss med.
export function charge(g, ids = null, form = 'line') {
  const us = army(g).filter((u) => !ids || ids.includes(u.id));
  if (!us.some((u) => !UT[u.t].heal)) return 0;
  const cx = us.reduce((s, u) => s + u.x, 0) / us.length, cy = us.reduce((s, u) => s + u.y, 0) / us.length;
  let best = null, bd = Infinity;
  for (const b of g.bld) if (b.own !== 0 && g.explored[idx(b.x, b.y)]) { const d = Math.hypot(b.x - cx, b.y - cy) + (b.t === 'wall' ? 6 : 0); if (d < bd) { bd = d; best = b; } }
  if (!best) return -1;
  const s = BT[best.t].size, bx = best.x + s / 2, by = best.y + s / 2, d = Math.hypot(bx - cx, by - cy);
  if (d < 10) { for (const u of us) { if (UT[u.t].heal) { idle(u); u.raid = true; u.man = true; } else { attack(u, best.id, true); u.raid = true; } } return us.length; }
  const k = (d - 8) / d;
  return formMove(g, us, Math.round(cx + (bx - cx) * k), Math.round(cy + (by - cy) * k), form, best.id);
}
// Hem: soldaterna samlas vid stadskärnan.
export function regroup(g, ids = null, form = 'line') {
  const h = g.bld.find((b) => b.own === 0 && b.t === 'hall'); if (!h) return 0;
  const us = army(g).filter((u) => !ids || ids.includes(u.id));
  for (const u of us) u.raid = false;
  return formMove(g, us, h.x + 1, h.y + 5, form);
}

/* ---------- Vägsökning: A* på rutnätet, åtta riktningar, inga hörn genom hinder ---------- */
// goal: {x, y, w, h, onto}: onto = gå in på rutan; annars räcker en ruta intill rektangeln. own: vems portar man går igenom.
export function findPath(g, fx, fy, goal, limit = 6000, own = 0) {
  const sx = Math.floor(fx), sy = Math.floor(fy);
  const isGoal = goal.onto ? (x, y) => x === goal.x && y === goal.y
    : (x, y) => x >= goal.x - 1 && x <= goal.x + goal.w && y >= goal.y - 1 && y <= goal.y + goal.h && !(x >= goal.x && x < goal.x + goal.w && y >= goal.y && y < goal.y + goal.h);
  if (isGoal(sx, sy)) return [];
  const cx = goal.x + (goal.w - 1) / 2, cy = goal.y + (goal.h - 1) / 2;
  const h = (x, y) => { const dx = Math.abs(x - cx), dy = Math.abs(y - cy); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const N = MAP_W * MAP_H, gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const heap = [];
  const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const ok = (x, y) => passable(g, x, y, own);
  const si = idx(sx, sy); gs[si] = 0; push(h(sx, sy), si);
  let best = si, bestH = h(sx, sy), n = 0;
  while (heap.length && n++ < limit) {
    const [, i] = pop();
    if (closed[i]) continue;
    closed[i] = 1;
    const x = i % MAP_W, y = (i / MAP_W) | 0;
    if (isGoal(x, y)) return trace(from, i);
    const hh = h(x, y); if (hh < bestH) { bestH = hh; best = i; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (!ok(nx, ny) && !(goal.onto && isGoal(nx, ny) && inMap(nx, ny) && g.ter[idx(nx, ny)] !== WATER)) continue;
      if (dx && dy && (!ok(x + dx, y) || !ok(x, y + dy))) continue;
      const ni = idx(nx, ny), ng = gs[i] + (dx && dy ? 1.414 : 1);
      if (ng < gs[ni]) { gs[ni] = ng; from[ni] = i; push(ng + h(nx, ny), ni); }
    }
  }
  return best === si ? null : trace(from, best);
}
function trace(from, i) {
  const out = [];
  while (from[i] !== -1) { out.push([i % MAP_W + 0.5, ((i / MAP_W) | 0) + 0.5]); i = from[i]; }
  return out.reverse();
}

/* ---------- Simulering ---------- */
export function tick(g, dt) {
  g.acc = Math.min(g.acc + dt, 1);
  let n = 0;
  while (g.acc >= STEP) { step(g); g.acc -= STEP; n++; }
  return n;
}
export function step(g) {
  if (g.over) return;
  g.t = Math.round((g.t + STEP) * 10) / 10;
  const tenth = Math.round(g.t * 10);
  for (const b of g.bld) {
    if (b.cd > 0) b.cd = Math.max(0, b.cd - STEP);
    if (b.prog < 1) continue;
    if (b.q.length) trainStep(g, b);
    if (BT[b.t].atk) fireBld(g, b);
  }
  for (const u of g.units) { if (u.cd > 0) u.cd = Math.max(0, u.cd - STEP); unitStep(g, u, tenth); }
  reap(g);
  if (tenth % 5 === 0) updateVision(g);
  if (tenth % 10 === 0) for (let o = 0; o < owners(g); o++) manage(g, o);
  if (tenth % 10 === 5) { for (let o = 1; o < owners(g); o++) aiThink(g, o); alarm(g); }
  if (g.fx.length > 60 || (g.fx.length && tenth % 10 === 0)) g.fx = g.fx.filter((f) => g.t - f.t0 < f.dur + 0.1);
}
function trainStep(g, b) {
  const x = b.q[0];
  x.left = Math.round((x.left - STEP) * 10) / 10;
  if (x.left > 0) return;
  b.q.shift();
  if (x.t === 'age') { reachAge(g, b.own); return; }
  if (x.t === 'tech') { doneTech(g, b.own, x.k); return; }
  const s = BT[b.t].size, f = nearestFree(g, b.x + s / 2, b.y + s + 0.2, b.own) || [b.x, b.y + s];
  addUnit(g, x.t, f[0] + 0.5, f[1] + 0.5, b.own);
  if (b.own === 0 && b.t === 'hall' && g.autoTrain && !b.q.length) train(g, b.id);
}
function walk(u, sp) {
  let left = sp * STEP;
  while (left > 0 && u.path.length) {
    const [px, py] = u.path[0], dx = px - u.x, dy = py - u.y, d = Math.hypot(dx, dy);
    if (d <= left) { u.x = px; u.y = py; u.path.shift(); left -= d; } else { u.x += dx / d * left; u.y += dy / d * left; left = 0; u.dir = Math.atan2(dy, dx); }
  }
  u.moving = u.path.length > 0;
  return !u.path.length;
}
const near = (u, x, y, w, h) => u.x >= x - 0.75 && u.x <= x + w + 0.75 && u.y >= y - 0.75 && u.y <= y + h + 0.75;
function unitStep(g, u, tenth) {
  const T = UT[u.t];
  u.act = false;
  if (u.task === 'attack') return attackStep(g, u);
  if (T.heal) healStep(g, u, tenth);
  // Soldater som står still (och anfallare) tar närmaste fiende inom synhåll, några gånger i sekunden.
  if ((MILITARY.includes(u.t) || u.raid) && (u.task === 'idle') && (tenth + u.id) % 5 === 0) { const f = foeNear(g, u, T.sight); if (f) { attack(u, f.id); return; } if (u.raid) { const b = nextTarget(g, u); if (b) attack(u, b.id); else u.raid = false; return; } }
  const spd = u.task === 'move' && u.gspd ? Math.min(unitSpd(g, u), u.gspd) : unitSpd(g, u);   // i formation: gruppens fart
  if (u.task === 'move') {
    if (walk(u, spd)) { u.task = 'idle'; u.gspd = 0; if (u.then) { const t = u.then; u.then = 0; if (UT[u.t].heal) u.raid = true; else { attack(u, t, true); u.raid = true; } } }
    return;
  }
  if (u.task === 'explore') return exploreStep(g, u, spd);
  if (u.task === 'build') {
    const b = bldById(g, u.tgt);
    if (!b || b.prog >= 1 || b.own !== u.own) { idle(u); return; }
    const s = BT[b.t].size;
    if (!near(u, b.x, b.y, s, s)) {
      if (!u.path.length) { u.path = findPath(g, u.x, u.y, { x: b.x, y: b.y, w: s, h: s }, 6000, u.own) || []; if (!u.path.length && !near(u, b.x, b.y, s, s)) { u.stuck = (u.stuck || 0) + 1; if (u.stuck > 20) idle(u); return; } }
      walk(u, spd); return;
    }
    u.stuck = 0; u.act = true; face(u, b.x + s / 2, b.y + s / 2);
    const max = bMax(g, b), dp = STEP / BT[b.t].work;
    b.prog = Math.min(1, b.prog + dp); b.hp = Math.min(max, b.hp + max * 0.9 * dp);
    if (b.prog >= 1) {
      b.hp = Math.max(b.hp, Math.round(max * 0.98));
      if (b.t === 'gate') rebuildBlock(g);
      // mur och portar: ett meddelande när den sista biten är klar, inte för varje bit
      if (b.own === 0 && (b.t === 'wall' || b.t === 'gate')) { if (!g.bld.some((o) => o.own === 0 && (o.t === 'wall' || o.t === 'gate') && o.prog < 1)) g.ev.push({ k: 'walls' }); }
      else if (b.own === 0) g.ev.push({ k: 'built', t: b.t });
      for (const v of g.units) if (v.task === 'build' && v.tgt === b.id) idle(v);
    }
    return;
  }
  if (u.task === 'gather') return gatherStep(g, u, spd);
  if (u.task === 'drop') return dropStep(g, u, spd);
}
function healStep(g, u, tenth) {
  if (u.cd <= 0) {
    let best = null, bd = UT[u.t].rng;
    for (const v of g.units) if (v.own === u.own && v !== u && v.hp > 0 && v.hp < uMax(g, v)) { const d = Math.hypot(v.x - u.x, v.y - u.y); if (d < bd) { bd = d; best = v; } }
    if (best) { best.hp = Math.min(uMax(g, best), best.hp + UT[u.t].heal); u.cd = UT[u.t].cd; u.act = true; face(u, best.x, best.y); g.fx.push({ k: 'heal', x0: best.x, y0: best.y, t0: g.t, dur: 0.6 }); }
  }
  if (u.raid && u.task === 'idle' && (tenth + u.id) % 10 === 0) {   // följ närmaste egna soldat
    let f = null, fd = Infinity;
    for (const v of g.units) if (v.own === u.own && MILITARY.includes(v.t) && v.t !== 'medic') { const d = Math.hypot(v.x - u.x, v.y - u.y); if (d < fd) { fd = d; f = v; } }
    if (!f) { u.raid = false; return; }
    if (fd > 2.5) { u.task = 'move'; u.path = findPath(g, u.x, u.y, { x: Math.floor(f.x), y: Math.floor(f.y), w: 1, h: 1 }, 3000, u.own) || []; if (!u.path.length) u.task = 'idle'; }
  }
}
function face(u, x, y) { u.dir = Math.atan2(y - u.y, x - u.x); }

/* ---------- Strid ---------- */
const alive = (o) => o && o.hp > 0;
const target = (g, id) => unitById(g, id) || bldById(g, id);
// Avstånd från enheten till ett mål (enhet: mitt till mitt; byggnad: till närmaste kant).
function distTo(u, o) {
  if (o.q) { const s = BT[o.t].size, cx = Math.max(o.x, Math.min(o.x + s, u.x)), cy = Math.max(o.y, Math.min(o.y + s, u.y)); return Math.hypot(u.x - cx, u.y - cy); }
  return Math.hypot(u.x - o.x, u.y - o.y);
}
// Murbräckan slår bara på byggnader; fältskären slåss inte.
export const canHit = (u, o) => !UT[u.t].heal && !(UT[u.t].onlyBld && !o.q);
function foeNear(g, u, r) {
  if (UT[u.t].heal) return null;
  let best = null, bd = r;
  if (!UT[u.t].onlyBld) for (const v of g.units) if (foeOf(v.own, u.own) && v.hp > 0) { const d = Math.hypot(v.x - u.x, v.y - u.y); if (d < bd) { bd = d; best = v; } }
  if (best || !(u.raid || UT[u.t].onlyBld)) return best;
  for (const b of g.bld) if (foeOf(b.own, u.own) && b.hp > 0) { const d = distTo(u, b); if (d < bd) { bd = d; best = b; } }
  return best;
}
// Anfallarens nästa mål: närmaste byggnad som inte är mur (murar bara om inget annat nås).
function nextTarget(g, u) {
  let best = null, bd = Infinity;
  for (const b of g.bld) if (foeOf(b.own, u.own) && b.hp > 0) { const d = distTo(u, b) + (b.t === 'wall' || b.t === 'gate' ? (UT[u.t].onlyBld ? 4 : 30) : 0); if (d < bd) { bd = d; best = b; } }
  return best;
}
function damage(g, a, o) {
  const T = a.q ? BT[a.t] : UT[a.t];
  let d = (T.atk + (a.q || MILITARY.includes(a.t) ? g.age[a.own] : 0) + (a.q ? 0 : mods(g, a.own, 'atkAdd', a.t, false))) * (a.q ? 1 : mods(g, a.own, 'atk', a.t, true));
  if (o.q) d *= a.q ? 0.3 : T.bld * mods(g, a.own, 'bldMul', a.t, true); else if (T.vs && T.vs[o.t]) d *= T.vs[o.t];
  if (!o.q && UT[o.t].armor && (a.q || T.shot === 'arrow' || T.shot === 'gun')) d *= UT[o.t].armor;   // murbräckans tak tar pilar och kulor
  o.hp -= d;
  // byborna fortsätter arbeta när de blir anfallna; soldater och torn försvarar
  if (!o.q && o.hp > 0 && MILITARY.includes(o.t) && o.task === 'idle' && !a.q && canHit(o, a)) attack(o, a.id);   // soldater slår tillbaka
}
function shoot(g, a, o, kind) {
  const [sx, sy] = a.q ? [a.x + BT[a.t].size / 2, a.y + BT[a.t].size / 2] : [a.x, a.y], [tx, ty] = o.q ? [o.x + BT[o.t].size / 2, o.y + BT[o.t].size / 2] : [o.x, o.y];
  g.fx.push({ k: kind, x0: sx, y0: sy, x1: tx, y1: ty, t0: g.t, dur: Math.max(0.2, Math.hypot(tx - sx, ty - sy) / (kind === 'ball' ? 9 : 14)), h: a.q ? 1.5 : 0.8 });
}
function attackStep(g, u) {
  const T = UT[u.t], o = target(g, u.tgt);
  if (UT[u.t].heal) { idle(u); return; }
  if (!alive(o) || !foeOf(o.own, u.own)) {
    const f = foeNear(g, u, T.sight + 1);
    if (f) { attack(u, f.id, u.man); return; }
    const raid = u.raid; idle(u); u.man = false; u.raid = raid; return;
  }
  const d = distTo(u, o);
  if (d <= unitRng(g, u) + 0.5) {
    u.path = []; u.moving = false; u.act = true; face(u, o.q ? o.x + BT[o.t].size / 2 : o.x, o.q ? o.y + BT[o.t].size / 2 : o.y);
    if (u.cd <= 0) { if (T.shot) shoot(g, u, o, T.shot); damage(g, u, o); u.cd = T.cd; }
    u.stuck = 0; return;
  }
  // Följ efter: räkna om vägen ibland (målet kan röra sig).
  u.rp = (u.rp || 0) - 1;
  if (!u.path.length || (u.rp <= 0 && !o.q)) {
    u.rp = 10;
    const goal = o.q ? { x: o.x, y: o.y, w: BT[o.t].size, h: BT[o.t].size } : { x: Math.floor(o.x), y: Math.floor(o.y), w: 1, h: 1 };
    u.path = findPath(g, u.x, u.y, goal, 4000, u.own) || [];
    if (!u.path.length) {   // kommer inte närmare: en mur är i vägen – slå sönder närmaste främmande byggnad
      u.stuck = (u.stuck || 0) + 1;
      if (u.stuck > 2) { let best = null, bd = 4; for (const b of g.bld) if (foeOf(b.own, u.own) && b.hp > 0) { const dd = distTo(u, b); if (dd < bd) { bd = dd; best = b; } } if (best && best.id !== o.id) attack(u, best.id, u.man); else if (u.stuck > 20) { idle(u); } }
      return;
    }
  }
  walk(u, unitSpd(g, u));
}
function fireBld(g, b) {
  if (b.cd > 0) return;
  const T = BT[b.t], s = T.size, cx = b.x + s / 2, cy = b.y + s / 2;
  let best = null, bd = T.rng + s / 2;
  for (const v of g.units) if (foeOf(v.own, b.own) && v.hp > 0) { const d = Math.hypot(v.x - cx, v.y - cy); if (d < bd) { bd = d; best = v; } }
  if (!best) return;
  shoot(g, b, best, 'arrow'); damage(g, b, best); b.cd = T.cd;
}
// Döda enheter och förstörda byggnader tas bort. Förlorar ett folk sin stadskärna är spelet slut.
function reap(g) {
  if (g.units.some((u) => u.hp <= 0)) {
    for (const u of g.units) if (u.hp <= 0) g.fx.push({ k: 'die', x0: u.x, y0: u.y, t0: g.t, dur: 1.2, own: u.own, ut: u.t });
    g.units = g.units.filter((u) => u.hp > 0);
  }
  if (g.bld.some((b) => b.hp <= 0)) {
    for (const b of g.bld) if (b.hp <= 0) {
      const s = BT[b.t].size;
      g.fx.push({ k: 'ruin', x0: b.x + s / 2, y0: b.y + s / 2, t0: g.t, dur: 3, s });
      if (b.t === 'hall' && b.own === 0) { g.over = 'lost'; g.ev.push({ k: 'lost' }); }
      else if (b.t === 'hall') g.ev.push({ k: 'fell', own: b.own });
      else if (b.own === 0) g.ev.push({ k: 'lostb', t: b.t });
    }
    g.bld = g.bld.filter((b) => b.hp > 0);
    if (!g.over && !g.bld.some((b) => b.own !== 0 && b.t === 'hall')) { g.over = 'won'; g.ev.push({ k: 'won' }); }
    rebuildBlock(g);
  }
}
// Larm: främmande soldater nära dina byggnader (högst var 30:e sekund).
function alarm(g) {
  if (g.t - g.alarm < 30) return;
  for (const u of g.units) {
    if (u.own === 0 || !MILITARY.includes(u.t) || !g.vis[idx(Math.floor(u.x), Math.floor(u.y))]) continue;
    if (g.bld.some((b) => b.own === 0 && Math.hypot(b.x - u.x, b.y - u.y) < 10)) { g.alarm = g.t; g.ev.push({ k: 'alarm', x: u.x, y: u.y }); return; }
  }
}

/* ---------- Insamling ---------- */
function gatherStep(g, u, sp) {
  let n = nodeById(g, u.tgt);
  if (!n || n.amt <= 0) {
    n = nearestNode(g, u.job, u.x, u.y, 10, u.own);
    if (!n) { if (u.carry) { u.task = 'drop'; u.path = []; } else idle(u); return; }
    u.tgt = n.id; u.path = [];
  }
  if (u.carry && u.carry.n >= carryOf(g, u.own)) { u.task = 'drop'; u.path = []; return; }
  if (!near(u, n.x, n.y, 1, 1)) {
    if (!u.path.length) {
      u.path = findPath(g, u.x, u.y, { x: n.x, y: n.y, w: 1, h: 1 }, 6000, u.own) || [];
      if (!u.path.length && !near(u, n.x, n.y, 1, 1)) { n.bad = (n.bad || 0) + 1; u.tgt = 0; u.stuck = (u.stuck || 0) + 1; if (u.stuck > 5) idle(u); return; }
    }
    walk(u, sp); return;
  }
  u.stuck = 0; u.act = true; face(u, n.x + 0.5, n.y + 0.5);
  if (!u.carry) u.carry = { k: n.k, n: 0 };
  const rate = RATE[n.k] * (1 + 0.1 * g.age[u.own] + mods(g, u.own, 'gather', n.k, false)) * (u.own ? DIFF[g.diff].gather : 1);
  const a = Math.min(rate * STEP, n.amt, carryOf(g, u.own) - u.carry.n);
  u.carry.n = Math.round((u.carry.n + a) * 100) / 100; n.amt = Math.round((n.amt - a) * 100) / 100;
  if (n.amt <= 0) { n.amt = 0; g.blk[idx(n.x, n.y)] = 0; }
}
function dropStep(g, u, sp) {
  if (!u.carry || u.carry.n <= 0) { u.carry = null; u.task = u.job ? 'gather' : 'idle'; return; }
  const b = nearestDrop(g, u.carry.k, u.x, u.y, u.own);
  if (!b) { u.task = 'idle'; return; }
  const s = BT[b.t].size;
  if (!near(u, b.x, b.y, s, s)) {
    if (!u.path.length || u.dropAt !== b.id) { u.dropAt = b.id; u.path = findPath(g, u.x, u.y, { x: b.x, y: b.y, w: s, h: s }, 6000, u.own) || []; if (!u.path.length && !near(u, b.x, b.y, s, s)) { idle(u); return; } }
    walk(u, sp); return;
  }
  const r = resOf(g, u.own);
  r[u.carry.k] = Math.round((r[u.carry.k] + u.carry.n) * 100) / 100;
  u.carry = null; u.dropAt = 0; u.task = u.job ? 'gather' : 'idle'; u.path = [];
}
export function nearestDrop(g, k, x, y, own = 0) {
  let best = null, bd = Infinity;
  for (const b of g.bld) if (b.own === own && b.prog >= 1 && BT[b.t].drop.includes(k)) { const s = BT[b.t].size, d = Math.hypot(b.x + s / 2 - x, b.y + s / 2 - y); if (d < bd) { bd = d; best = b; } }
  return best;
}
// Närmaste resurs av sorten k (för spelaren: bara utforskad). Värderas också efter avståndet till närmaste upplag.
export function nearestNode(g, k, x, y, maxD = Infinity, own = 0) {
  let best = null, bd = Infinity;
  for (const n of g.nodes) {
    if (n.k !== k || n.amt <= 0 || (own === 0 && !g.explored[idx(n.x, n.y)]) || (n.bad || 0) > 3) continue;
    const d = Math.hypot(n.x + 0.5 - x, n.y + 0.5 - y);
    if (d > maxD) continue;
    const dr = nearestDrop(g, k, n.x, n.y, own), dd = dr ? Math.hypot(dr.x - n.x, dr.y - n.y) : 30;
    const score = d + dd * 0.6;
    if (score < bd) { bd = score; best = n; }
  }
  return best;
}
// Spejaren: närmaste outforskade ruta som den kan gå till (sökning längs marken från där den står),
// så att den aldrig pendlar mot rutor på andra sidan vatten eller murar (0.5, "han verkar ha fastnat").
function exploreStep(g, u, sp) {
  if (u.path.length) { walk(u, sp); return; }
  const sx = Math.floor(u.x), sy = Math.floor(u.y), N = MAP_W * MAP_H, from = new Int32Array(N).fill(-2), q = [idx(sx, sy)];
  if (!inMap(sx, sy)) { idle(u); return; }
  from[q[0]] = -1;
  const ok = (x, y) => passable(g, x, y, u.own);
  let goal = -1;
  for (let h = 0; h < q.length && goal < 0; h++) {
    const i = q[h], x = i % MAP_W, y = (i / MAP_W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (!ok(nx, ny) || (dx && dy && (!ok(x + dx, y) || !ok(x, y + dy)))) continue;
      const ni = idx(nx, ny); if (from[ni] !== -2) continue;
      from[ni] = i; q.push(ni);
      if (!g.explored[ni] && goal < 0) goal = ni;
    }
  }
  if (goal < 0) { idle(u); g.ev.push({ k: 'explored' }); return; }
  u.path = trace(from, goal);
}

/* ---------- Sikt och dimma ---------- */
export function updateVision(g) {
  g.vis.fill(0);
  const see = (cx, cy, r) => {
    const r2 = r * r;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(MAP_H - 1, Math.ceil(cy + r)); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(MAP_W - 1, Math.ceil(cx + r)); x++)
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r2) { g.vis[idx(x, y)] = 1; g.explored[idx(x, y)] = 1; }
  };
  for (const u of g.units) if (u.own === 0) see(u.x, u.y, sightOf(g, 0, UT[u.t].sight));
  for (const b of g.bld) if (b.own === 0) { const s = BT[b.t].size; see(b.x + s / 2, b.y + s / 2, b.prog >= 1 ? sightOf(g, 0, BT[b.t].sight) : 2); }
  for (let o = 1; o < owners(g); o++) if (!g.met[o - 1]) {
    const h = g.bld.find((b) => b.own === o && b.t === 'hall');
    if (h && g.explored[idx(h.x + 1, h.y + 1)]) { g.met[o - 1] = true; g.ev.push({ k: 'met', own: o, dir: compass(h.x + 1 - START.p[0], h.y + 1 - START.p[1]) }); }
  }
}
export function compass(dx, dy) {
  const a = Math.atan2(-dy, dx) * 180 / Math.PI, i = Math.round(((a + 360) % 360) / 45) % 8;
  return ['öster', 'nordost', 'norr', 'nordväst', 'väster', 'sydväst', 'söder', 'sydost'][i];
}

/* ---------- Fördelningen: spelet flyttar folk efter staplarna (spelaren och motståndaren) ---------- */
const allocOf = (g, own) => (own ? aiOf(g, own).alloc : g.alloc);
export function targets(g, own = 0) {
  const al = allocOf(g, own), vils = g.units.filter((u) => u.own === own && u.t === 'vil' && !u.man);
  const sites = g.bld.filter((b) => b.own === own && b.prog < 1);
  const builders = sites.length ? Math.min(al.build, vils.length) : 0;
  const rest = vils.length - builders, sum = KINDS.reduce((s, k) => s + al[k], 0) || 1;
  const out = { build: builders };
  const raw = KINDS.map((k) => [k, rest * al[k] / sum]);
  let given = 0;
  for (const [k, v] of raw) { out[k] = Math.floor(v); given += out[k]; }
  raw.sort((a, b) => (b[1] % 1) - (a[1] % 1));
  for (let i = 0; given < rest && i < raw.length; i++) if (al[raw[i][0]] > 0) { out[raw[i][0]]++; given++; }
  return out;
}
export function counts(g, own = 0) {
  const c = { food: 0, wood: 0, gold: 0, stone: 0, build: 0, idle: 0 };
  for (const u of g.units) if (u.own === own && u.t === 'vil') {
    if (u.task === 'build') c.build++;
    else if ((u.task === 'gather' || u.task === 'drop') && u.job) c[u.job]++;
    else if (u.task === 'idle') c.idle++;
  }
  return c;
}
export function manage(g, own = 0) {
  const al = allocOf(g, own), vils = g.units.filter((u) => u.own === own && u.t === 'vil' && !u.man);
  const sites = g.bld.filter((b) => b.own === own && b.prog < 1);
  const want = targets(g, own), have = counts(g, own);
  let needB = want.build - have.build;
  for (const s of sites) {
    if (needB <= 0) break;
    const on = g.units.filter((u) => u.task === 'build' && u.tgt === s.id).length;
    if (on >= Math.max(1, Math.ceil(want.build / sites.length))) continue;
    const u = pickNear(vils, s.x + 1, s.y + 1, (v) => v.task === 'idle') || pickNear(vils, s.x + 1, s.y + 1, (v) => v.job && have[v.job] > want[v.job]) || pickNear(vils, s.x + 1, s.y + 1, (v) => v.task !== 'build' && v.task !== 'drop' && v.task !== 'attack');
    if (!u) break;
    if (u.job && have[u.job] > 0) have[u.job]--;
    u.task = 'build'; u.tgt = s.id; u.path = []; u.job = null; u.carry = null; have.build++; needB--;
  }
  if (have.build > want.build) for (const u of vils) if (have.build > want.build && u.task === 'build') { idle(u); have.build--; have.idle++; }
  for (const u of vils) {
    if (u.task !== 'idle') continue;
    const k = KINDS.filter((x) => al[x] > 0 && nearestNode(g, x, u.x, u.y, Infinity, own)).sort((a, b) => (want[b] - have[b]) - (want[a] - have[a]))[0];
    if (!k) continue;
    setGather(g, u, nearestNode(g, k, u.x, u.y, Infinity, own)); have[k]++;
  }
  const h = g.bld.find((b) => b.own === own && b.t === 'hall'), base = h ? [h.x + 1, h.y + 1] : own ? g.enemy[own - 1] || START.p : START.p;
  const short = KINDS.filter((k) => want[k] > have[k] && nearestNode(g, k, base[0], base[1], Infinity, own)).sort((a, b) => (want[b] - have[b]) - (want[a] - have[a]))[0];
  const over = KINDS.filter((k) => have[k] > want[k]).sort((a, b) => (have[b] - want[b]) - (have[a] - want[a]))[0];
  if (short && over) {
    const cand = vils.filter((v) => v.job === over && (v.task === 'gather' || v.task === 'drop')).sort((a, b) => (a.carry ? a.carry.n : 0) - (b.carry ? b.carry.n : 0))[0];
    if (cand) { const n = nearestNode(g, short, cand.x, cand.y, Infinity, own); if (n) setGather(g, cand, n); }
  }
}
function pickNear(list, x, y, ok) {
  let best = null, bd = Infinity;
  for (const u of list) if (ok(u)) { const d = Math.hypot(u.x - x, u.y - y); if (d < bd) { bd = d; best = u; } }
  return best;
}
export const idleVils = (g) => g.units.filter((u) => u.own === 0 && u.t === 'vil' && u.task === 'idle');
export function release(g, ids) { for (const u of g.units) if (ids.includes(u.id) && u.own === 0 && u.t === 'vil') { u.man = false; if (u.task === 'move' || u.task === 'attack') idle(u); } }

/* ---------- Motståndaren: en enkel plan som körs en gång i sekunden ---------- */
// Bybor upp till ett mål, hus när det blir trångt, upplag nära resurserna, kaserner och torn, nästa ålder,
// soldater i alla hus som tränar, och anfall i vågor som växer. Svårighetsgraden styr allt (DIFF).
function aiSpot(g, t, cx, cy, dmin, dmax, own) {
  const s = BT[t].size;
  for (let d = dmin; d <= dmax; d++) for (let k = 0; k < 8 * d; k++) {
    const a = (k / (8 * d)) * Math.PI * 2 + d, x = Math.round(cx + Math.cos(a) * d - s / 2), y = Math.round(cy + Math.sin(a) * d - s / 2);
    if (!canPlace(g, t, x, y, own)) continue;
    let ok = true;   // en ruta fri runt om (så att folk kommer förbi)
    if (t !== 'tower') for (let yy = y - 1; yy <= y + s && ok; yy++) for (let xx = x - 1; xx <= x + s && ok; xx++) if (inMap(xx, yy) && g.blk[idx(xx, yy)] > 0) ok = false;
    if (ok) return [x, y];
  }
  return null;
}
function aiBuild(g, t, near, own) {
  const h = g.bld.find((b) => b.own === own && b.t === 'hall'); if (!h) return false;
  if (!afford(g, bldCost(g, t, own), own) || !unlocked(g, t, own)) return false;
  const c = near || [h.x + 1.5, h.y + 1.5];
  const p = aiSpot(g, t, c[0], c[1], near ? 2 : 4, near ? 7 : 14, own);
  return p ? !!place(g, t, p[0], p[1], own).ok : false;
}
function aiThink(g, own) {
  const D = DIFF[g.diff], ai = aiOf(g, own), h = g.bld.find((b) => b.own === own && b.t === 'hall');
  if (!h) return;
  const age = g.age[own], mine = g.bld.filter((b) => b.own === own), vils = g.units.filter((u) => u.own === own && u.t === 'vil');
  const has = (t) => mine.some((b) => b.t === t), sites = mine.filter((b) => b.prog < 1).length;
  ai.alloc = age >= 1 ? { food: 4, wood: 3, gold: 3, stone: D.walls ? 2 : 1, build: 3 } : { food: 5, wood: 4, gold: 2, stone: 1, build: 2 };
  const qVils = h.q.filter((x) => x.t === 'vil').length;
  if (vils.length + qVils < D.vils && h.q.length < 2) train(g, h.id, 'vil', 1, own);
  if (popUsed(g, own) >= popCap(g, own) - 2 && popCap(g, own) < POP_MAX && !mine.some((b) => b.t === 'house' && b.prog < 1)) aiBuild(g, 'house', null, own);
  const res = (k) => { const n = nearestNode(g, k, h.x + 1, h.y + 1, 20, own); return n ? [n.x + 0.5, n.y + 0.5] : null; };
  if (sites < 2) {
    if (!has('mill') && vils.length >= 4 && res('food')) aiBuild(g, 'mill', res('food'), own);
    else if (!has('lumber') && vils.length >= 5 && res('wood')) aiBuild(g, 'lumber', res('wood'), own);
    else if (!has('mine') && vils.length >= 7 && res('gold')) aiBuild(g, 'mine', res('gold'), own);
    else if (age >= 1 && mine.filter((b) => b.t === 'barracks').length < (g.diff === 2 ? 2 : 1)) aiBuild(g, 'barracks', null, own);
    else if (age >= 1 && !has('stable')) aiBuild(g, 'stable', null, own);
    else if (age >= 2 && g.diff >= 1 && !has('foundry')) aiBuild(g, 'foundry', null, own);
    else if (age >= 1 && mine.filter((b) => b.t === 'tower').length < D.towers) {
      const dir = Math.atan2(START.p[1] - h.y, START.p[0] - h.x);
      aiBuild(g, 'tower', [h.x + 1.5 + Math.cos(dir) * 5, h.y + 1.5 + Math.sin(dir) * 5], own);
    }
  }
  // Mur runt basen (Normal och Svår): bit för bit när det finns sten och inget annat murbygge pågår.
  if (D.walls && age >= 1 && g.t >= D.walls && Math.round(g.t) % 20 === 5 && !mine.some((b) => (b.t === 'wall' || b.t === 'gate') && b.prog < 1) && resOf(g, own).stone >= 40) buildRing(g, own);
  if (age < D.maxAge && vils.length >= 8 + age * 2 && !h.q.some((x) => x.t === 'age')) ageUp(g, own);
  if (g.diff > 0 && g.t > 200) for (const b of mine) if (b.prog >= 1 && !b.q.length) { const k = TECH_IDS.find((k) => TECH[k].at === b.t && techState(g, k, own) === 'open'); if (k && research(g, b.id, k, own)) break; }
  // Soldater: spara till nästa ålder när den är nära, annars träna.
  const saving = age < D.maxAge && vils.length >= 8 + age * 2 && g.t < ai.next - 90;
  if (!saving || ai.res.food > 900) {
    for (const b of mine) {
      if (b.prog < 1 || b.t === 'hall' || !BT[b.t].trains || b.q.length > 1) continue;
      const opts = BT[b.t].trains.filter((t) => D.mil.includes(t) && unlocked(g, t, own));
      if (opts.length) train(g, b.id, opts[Math.floor(g.t + own) % opts.length], 1, own);
    }
  }
  const home = army(g, own).filter((u) => !u.raid && u.task !== 'attack');
  if (g.t >= ai.next && home.length >= ai.wave) {
    const tgt = g.bld.filter((b) => b.own === 0).sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
    if (tgt) for (const u of home) { if (UT[u.t].heal) { u.raid = true; continue; } attack(u, tgt.id); u.raid = true; }
    ai.next = g.t + D.every; ai.wave += D.grow;
  }
}
