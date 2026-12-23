// game.js – Conquest buddy: ren spellogik utan DOM (testas i Node, tools/tests/unit.test.js).
// Karta från ett frö, bybor och spejare, resurser, byggen, dimma, vägsökning (A*) och den automatiska fördelningen av folk.
// Spelaren bestämmer VAD och VAR (placera byggen, fördela folk); spelet sköter HUR (vem som går, närmaste resurs, lämna av).

export const MAP_W = 48, MAP_H = 64;
export const STEP = 0.1;                 // sekunder per simuleringssteg
export const KINDS = ['food', 'wood', 'gold', 'stone'];
export const CARRY = 10;                 // så mycket en bybo bär
export const RATE = { food: 0.55, wood: 0.5, gold: 0.4, stone: 0.4 };   // per sekund
export const SPEED = { vil: 1.5, scout: 3 };                           // rutor per sekund
export const SIGHT = { vil: 4, scout: 7, hall: 10, house: 3, mill: 3, lumber: 3, mine: 3 };
export const POP_MAX = 60;
// Terräng
export const WATER = 1, SAND = 2;
// Byggnader: storlek (rutor), kostnad, arbete (byggsekunder för en bybo), vad som lämnas av, befolkning.
export const BT = {
  hall:   { size: 3, cost: { wood: 275, stone: 100 }, work: 120, drop: KINDS, pop: 5, name: 'Stadskärna' },
  house:  { size: 2, cost: { wood: 30 }, work: 18, drop: [], pop: 5, name: 'Hus' },
  mill:   { size: 2, cost: { wood: 60 }, work: 24, drop: ['food'], pop: 0, name: 'Kvarn' },
  lumber: { size: 2, cost: { wood: 60 }, work: 24, drop: ['wood'], pop: 0, name: 'Sågverk' },
  mine:   { size: 2, cost: { wood: 60 }, work: 24, drop: ['gold', 'stone'], pop: 0, name: 'Gruvläger' },
};
export const BUILDABLE = ['house', 'mill', 'lumber', 'mine'];
export const UNIT_COST = { vil: { food: 50 } }, TRAIN_TIME = { vil: 12 };
export const NODE_AMT = { wood: 100, food: 125, gold: 300, stone: 250 };
export const ERA = 'Läger';

/* ---------- Slump med frö (mulberry32) ---------- */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const idx = (x, y) => y * MAP_W + x;
export const inMap = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;

/* ---------- Kartan ---------- */
// Värdebrus: slumpvärden i ett grovt rutnät, mjukt interpolerade.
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
export const START = { p: [24, 55] };
// Terräng och resurser från fröet. Samma frö ger alltid samma karta (sparningen sparar bara resursernas mängd).
export function genMap(seed) {
  const r = rng(seed), ter = new Uint8Array(MAP_W * MAP_H), wood = new Uint8Array(MAP_W * MAP_H);
  const lake = noise(r, 9), forest = noise(r, 6), detail = noise(r, 3);
  const enemy = [8 + Math.floor(r() * 32), 7 + Math.floor(r() * 4)];
  const near = (x, y, p, d) => Math.hypot(x - p[0], y - p[1]) < d;
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const i = idx(x, y), l = lake(x, y) * 0.8 + detail(x, y) * 0.2;
    const clear = near(x, y, START.p, 8) || near(x, y, enemy, 8);
    if (!clear && l > 0.7) ter[i] = WATER;
    else if (!clear && l > 0.64) ter[i] = SAND;
    if (ter[i] !== WATER && !clear && forest(x, y) * 0.75 + detail(x, y) * 0.25 > 0.6) wood[i] = 1;
    if (x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1) { if (ter[i] !== WATER) wood[i] = 1; }   // skog längs kanten
  }
  // Vadställe: går det inte att gå från din bas till motståndaren grävs en sandväg rakt fram.
  if (!reach(ter, START.p, enemy)) {
    let [x, y] = START.p;
    while (x !== enemy[0] || y !== enemy[1]) {
      if (ter[idx(x, y)] === WATER) ter[idx(x, y)] = SAND;
      if (Math.abs(enemy[0] - x) > Math.abs(enemy[1] - y)) x += Math.sign(enemy[0] - x); else y += Math.sign(enemy[1] - y);
    }
  }
  const nodes = [], used = new Uint8Array(MAP_W * MAP_H);
  let nid = 1;
  const free = (x, y) => inMap(x, y) && ter[idx(x, y)] !== WATER && !used[idx(x, y)] && !wood[idx(x, y)];
  const put = (k, x, y) => { if (!free(x, y)) return false; used[idx(x, y)] = 1; nodes.push({ id: nid++, k, x, y, amt: NODE_AMT[k] }); return true; };
  // Ett kluster med n noder runt (cx, cy).
  const cluster = (k, cx, cy, n) => {
    let made = 0;
    for (let tries = 0; made < n && tries < 80; tries++) {
      const a = r() * Math.PI * 2, d = tries < 8 ? r() * 1.2 : r() * 2.2;
      if (put(k, Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d))) made++;
    }
    return made;
  };
  const ring = (p, dmin, dmax, dir) => {   // en plats på avstånd dmin–dmax, ungefär åt hållet dir (radianer)
    for (let t = 0; t < 60; t++) {
      const a = dir + (r() - 0.5) * 1.6, d = dmin + r() * (dmax - dmin), x = Math.round(p[0] + Math.cos(a) * d), y = Math.round(p[1] + Math.sin(a) * d);
      if (free(x, y) && x > 2 && y > 2 && x < MAP_W - 3 && y < MAP_H - 3) return [x, y];
    }
    return [Math.round(p[0] + Math.cos(dir) * dmin), Math.round(p[1] + Math.sin(dir) * dmin)];
  };
  // Rättvis start: samma sak nära båda baserna.
  for (const [p, flip] of [[START.p, 1], [enemy, -1]]) {
    const up = -Math.PI / 2 * flip;
    let c = ring(p, 5, 6, up + 1.2); cluster('food', c[0], c[1], 6);
    c = ring(p, 8, 10, up - 1.4); cluster('gold', c[0], c[1], 5);
    c = ring(p, 8, 10, up + 2.4); cluster('stone', c[0], c[1], 4);
    // en skogsdunge nära basen
    c = ring(p, 7, 9, up - 0.3);
    for (let y = c[1] - 2; y <= c[1] + 2; y++) for (let x = c[0] - 3; x <= c[0] + 3; x++) if (inMap(x, y) && ter[idx(x, y)] !== WATER && !used[idx(x, y)] && Math.hypot(x - c[0], (y - c[1]) * 1.4) < 3.2 && Math.hypot(x - p[0], y - p[1]) > 5) wood[idx(x, y)] = 1;
  }
  // Rikare resurser längre bort: lönar sig att utforska.
  for (let i = 0; i < 4; i++) { const x = 4 + Math.floor(r() * (MAP_W - 8)), y = 16 + Math.floor(r() * (MAP_H - 32)); cluster(i % 2 ? 'stone' : 'gold', x, y, 6); }
  for (let i = 0; i < 4; i++) { const x = 4 + Math.floor(r() * (MAP_W - 8)), y = 14 + Math.floor(r() * (MAP_H - 28)); cluster('food', x, y, 5); }
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) if (wood[idx(x, y)] && !used[idx(x, y)] && ter[idx(x, y)] !== WATER) { used[idx(x, y)] = 1; nodes.push({ id: nid++, k: 'wood', x, y, amt: NODE_AMT.wood }); }
  return { ter, nodes, enemy };
}
// Går det att gå från a till b (bara terräng)?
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
export function newGame(seed = (Date.now() % 2147483647) | 0) {
  const m = genMap(seed);
  const g = { v: 1, seed, t: 0, nid: 1, res: { food: 200, wood: 200, gold: 100, stone: 150 },
    nodes: m.nodes, units: [], bld: [], enemy: m.enemy, met: false, alloc: { food: 4, wood: 4, gold: 1, stone: 1, build: 2 },
    autoTrain: false, explored: new Uint8Array(MAP_W * MAP_H), ev: [] };
  g.nid = Math.max(...m.nodes.map((n) => n.id), 0) + 1;
  attach(g, m.ter);
  const [px, py] = START.p;
  addBld(g, 'hall', px - 1, py - 1, 0, true);
  for (const [dx, dy] of [[-2, 2], [0, 2.4], [2, 2]]) addUnit(g, 'vil', px + 0.5 + dx, py + 0.5 + dy, 0);
  addUnit(g, 'scout', px + 0.5 + 2.5, py + 0.5 - 1, 0);
  // Motståndaren: ett läger att upptäcka (i demon står det stilla).
  const [ex, ey] = m.enemy;
  addBld(g, 'hall', ex - 1, ey - 1, 1, true);
  addBld(g, 'house', ex + 3, ey - 2, 1, true);
  addBld(g, 'house', ex - 4, ey + 1, 1, true);
  for (const [dx, dy] of [[-2, 2], [1, 2.5], [2.5, 0]]) addUnit(g, 'vil', ex + 0.5 + dx, ey + 0.5 + dy, 1);
  updateVision(g);
  return g;
}
// Härledda rutnät (byggs om efter inläsning): terräng, blockerat och sikt.
export function attach(g, ter) {
  Object.defineProperty(g, 'ter', { value: ter || genMap(g.seed).ter, enumerable: false, writable: true });
  Object.defineProperty(g, 'blk', { value: new Int32Array(MAP_W * MAP_H), enumerable: false, writable: true });
  Object.defineProperty(g, 'vis', { value: new Uint8Array(MAP_W * MAP_H), enumerable: false, writable: true });
  Object.defineProperty(g, 'acc', { value: 0, enumerable: false, writable: true });
  rebuildBlock(g);
  return g;
}
// blk: 0 = fritt, >0 = byggnadens id, <0 = resursens id (negativt).
export function rebuildBlock(g) {
  g.blk.fill(0);
  for (const n of g.nodes) if (n.amt > 0) g.blk[idx(n.x, n.y)] = -n.id;
  for (const b of g.bld) { const s = BT[b.t].size; for (let y = b.y; y < b.y + s; y++) for (let x = b.x; x < b.x + s; x++) if (inMap(x, y)) g.blk[idx(x, y)] = b.id; }
}
export const passable = (g, x, y) => inMap(x, y) && g.ter[idx(x, y)] !== WATER && g.blk[idx(x, y)] === 0;

export function addUnit(g, t, x, y, own) {
  const u = { id: g.nid++, t, own, x, y, task: 'idle', path: [], carry: null, tgt: 0, job: null, man: false };
  g.units.push(u);
  return u;
}
export function addBld(g, t, x, y, own, done = false) {
  const b = { id: g.nid++, t, x, y, own, prog: done ? 1 : 0, q: [] };
  g.bld.push(b);
  const s = BT[t].size;
  for (let yy = y; yy < y + s; yy++) for (let xx = x; xx < x + s; xx++) if (inMap(xx, yy)) g.blk[idx(xx, yy)] = b.id;
  return b;
}
export const nodeById = (g, id) => g.nodes.find((n) => n.id === id) || null;
export const bldById = (g, id) => g.bld.find((b) => b.id === id) || null;

/* ---------- Ekonomi ---------- */
export const popUsed = (g, own = 0) => g.units.filter((u) => u.own === own).length + g.bld.filter((b) => b.own === own).reduce((s, b) => s + b.q.length, 0);
export const popCap = (g, own = 0) => Math.min(POP_MAX, g.bld.filter((b) => b.own === own && b.prog >= 1).reduce((s, b) => s + BT[b.t].pop, 0));
export const afford = (g, cost) => Object.entries(cost).every(([k, v]) => g.res[k] >= v);
const pay = (g, cost, sign = 1) => { for (const [k, v] of Object.entries(cost)) g.res[k] -= v * sign; };

/* ---------- Placera byggen ---------- */
// Får byggnaden t stå med övre hörnet i (x, y)? Bara på utforskad, fri mark.
export function canPlace(g, t, x, y) {
  const s = BT[t].size;
  for (let yy = y; yy < y + s; yy++) for (let xx = x; xx < x + s; xx++) {
    if (!inMap(xx, yy) || xx === 0 || yy === 0 || xx === MAP_W - 1 || yy === MAP_H - 1) return false;
    if (!g.explored[idx(xx, yy)] || !passable(g, xx, yy)) return false;
  }
  return true;
}
// Lägger ett bygge i kön. Kostnaden dras direkt; byggarna går dit av sig själva (manage()).
export function place(g, t, x, y) {
  if (!Object.hasOwn(BT, t) || !BUILDABLE.includes(t)) return { error: 'Okänd byggnad' };
  if (!afford(g, BT[t].cost)) return { error: 'Inte tillräckligt med resurser' };
  if (!canPlace(g, t, x, y)) return { error: 'Går inte att bygga här' };
  pay(g, BT[t].cost);
  const b = addBld(g, t, x, y, 0);
  for (const u of g.units) {   // ingen ska stå fast i det nya bygget
    if (g.blk[idx(Math.floor(u.x), Math.floor(u.y))] === b.id) { const f = nearestFree(g, u.x, u.y); if (f) { u.x = f[0] + 0.5; u.y = f[1] + 0.5; } }
    if (u.path.length) u.path = [];   // vägen kan gå genom bygget: räknas om
  }
  return { ok: b };
}
// Avbryt ett bygge som inte är klart: allt tillbaka.
export function cancelSite(g, id) {
  const b = bldById(g, id);
  if (!b || b.own !== 0 || b.prog >= 1) return false;
  pay(g, BT[b.t].cost, -1);
  g.bld = g.bld.filter((x) => x !== b);
  rebuildBlock(g);
  for (const u of g.units) if (u.tgt === id) idle(u);
  return true;
}
function nearestFree(g, fx, fy) {
  const sx = Math.floor(fx), sy = Math.floor(fy);
  for (let d = 1; d < 12; d++) for (let y = sy - d; y <= sy + d; y++) for (let x = sx - d; x <= sx + d; x++) if ((Math.abs(x - sx) === d || Math.abs(y - sy) === d) && passable(g, x, y)) return [x, y];
  return null;
}

/* ---------- Träna enheter ---------- */
export function train(g, hallId, t = 'vil', n = 1) {
  const b = bldById(g, hallId);
  if (!b || b.t !== 'hall' || b.own !== 0 || b.prog < 1) return 0;
  let made = 0;
  for (let i = 0; i < n; i++) {
    if (b.q.length >= 10 || !afford(g, UNIT_COST[t]) || popUsed(g) >= popCap(g)) break;
    pay(g, UNIT_COST[t]); b.q.push({ t, left: TRAIN_TIME[t] }); made++;
  }
  return made;
}
export function untrain(g, hallId) {
  const b = bldById(g, hallId);
  if (!b || !b.q.length) return false;
  const x = b.q.pop(); pay(g, UNIT_COST[x.t], -1);
  return true;
}

/* ---------- Order från spelaren ---------- */
function idle(u) { u.task = 'idle'; u.path = []; u.tgt = 0; u.job = null; }
// Order till markerade enheter: på en resurs = samla, på ett bygge = bygg, på en egen byggnad som tar emot = lämna av, annars gå.
export function order(g, ids, tx, ty) {
  const us = g.units.filter((u) => ids.includes(u.id) && u.own === 0);
  if (!us.length || !inMap(tx, ty)) return null;
  const hit = g.blk[idx(tx, ty)];
  const node = hit < 0 ? nodeById(g, -hit) : null, b = hit > 0 ? bldById(g, hit) : null;
  let kind = 'move';
  us.forEach((u, i) => {
    if (u.t === 'vil' && node) { kind = 'gather'; setGather(g, u, node); u.man = false; }
    else if (u.t === 'vil' && b && b.own === 0 && b.prog < 1) { kind = 'build'; u.task = 'build'; u.tgt = b.id; u.path = []; u.job = null; u.man = false; }
    else {
      // flera enheter sprids runt målet
      const off = i === 0 ? [0, 0] : [((i % 3) - 1) * 0.8, (Math.floor(i / 3) % 3 - 1) * 0.8];
      let gx = Math.round(tx + off[0]), gy = Math.round(ty + off[1]);
      if (!passable(g, gx, gy)) { const f = nearestFree(g, tx + 0.5, ty + 0.5); if (!f) return; [gx, gy] = f; }
      idle(u); u.task = 'move'; u.man = true; u.path = findPath(g, u.x, u.y, { x: gx, y: gy, w: 1, h: 1, onto: true }) || [];
    }
  });
  return kind;
}
function setGather(g, u, n) {
  u.task = 'gather'; u.tgt = n.id; u.job = n.k; u.path = [];
  if (u.carry && u.carry.k !== n.k) u.carry = null;   // byter sort: det man bär lämnas
}
export function explore(g, id) { const u = g.units.find((x) => x.id === id); if (u && u.own === 0) { idle(u); u.task = 'explore'; u.man = true; } }

/* ---------- Vägsökning: A* på rutnätet, åtta riktningar, inga hörn genom hinder ---------- */
// goal: {x, y, w, h, onto}: onto = gå in på rutan; annars räcker en ruta intill rektangeln.
export function findPath(g, fx, fy, goal, limit = 6000) {
  const sx = Math.floor(fx), sy = Math.floor(fy);
  const isGoal = goal.onto ? (x, y) => x === goal.x && y === goal.y
    : (x, y) => x >= goal.x - 1 && x <= goal.x + goal.w && y >= goal.y - 1 && y <= goal.y + goal.h && !(x >= goal.x && x < goal.x + goal.w && y >= goal.y && y < goal.y + goal.h);
  if (isGoal(sx, sy)) return [];
  const cx = goal.x + (goal.w - 1) / 2, cy = goal.y + (goal.h - 1) / 2;
  const h = (x, y) => { const dx = Math.abs(x - cx), dy = Math.abs(y - cy); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const N = MAP_W * MAP_H, gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const heap = [];   // binär heap av [f, i]
  const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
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
      if (!passable(g, nx, ny) && !(goal.onto && isGoal(nx, ny) && inMap(nx, ny) && g.ter[idx(nx, ny)] !== WATER)) continue;
      if (dx && dy && (!passable(g, x + dx, y) || !passable(g, x, y + dy))) continue;
      const ni = idx(nx, ny), ng = gs[i] + (dx && dy ? 1.414 : 1);
      if (ng < gs[ni]) { gs[ni] = ng; from[ni] = i; push(ng + h(nx, ny), ni); }
    }
  }
  return best === si ? null : trace(from, best);   // målet nås inte: gå så nära det går
}
function trace(from, i) {
  const out = [];
  while (from[i] !== -1) { out.push([i % MAP_W + 0.5, ((i / MAP_W) | 0) + 0.5]); i = from[i]; }
  return out.reverse();
}

/* ---------- Simulering ---------- */
// Kör så många steg som dt räcker till. Händelser (upptäckt, klart bygge) läggs i g.ev för gränssnittet.
export function tick(g, dt) {
  g.acc = Math.min(g.acc + dt, 1);   // högst en sekund i taget (efter paus i bakgrunden)
  let n = 0;
  while (g.acc >= STEP) { step(g); g.acc -= STEP; n++; }
  return n;
}
export function step(g) {
  g.t = Math.round((g.t + STEP) * 10) / 10;
  for (const b of g.bld) if (b.own === 0 && b.prog >= 1 && b.q.length) trainStep(g, b);
  for (const u of g.units) if (u.own === 0) unitStep(g, u);
  const tenth = Math.round(g.t * 10);
  if (tenth % 5 === 0) updateVision(g);
  if (tenth % 10 === 0) manage(g);
}
function trainStep(g, b) {
  const x = b.q[0];
  x.left = Math.round((x.left - STEP) * 10) / 10;
  if (x.left > 0) return;
  b.q.shift();
  const s = BT[b.t].size, f = nearestFree(g, b.x + s / 2, b.y + s + 0.2) || [b.x, b.y + s];
  addUnit(g, x.t, f[0] + 0.5, f[1] + 0.5, 0);
  if (g.autoTrain && !b.q.length) train(g, b.id);
}
// Går ett steg längs vägen. true när vägen är slut.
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
function unitStep(g, u) {
  const sp = SPEED[u.t];
  u.act = false;
  if (u.task === 'move') { if (walk(u, sp)) { u.task = 'idle'; } return; }
  if (u.task === 'explore') return exploreStep(g, u, sp);
  if (u.task === 'build') {
    const b = bldById(g, u.tgt);
    if (!b || b.prog >= 1) { idle(u); return; }
    const s = BT[b.t].size;
    if (!near(u, b.x, b.y, s, s)) {
      if (!u.path.length) { u.path = findPath(g, u.x, u.y, { x: b.x, y: b.y, w: s, h: s }) || []; if (!u.path.length && !near(u, b.x, b.y, s, s)) { u.stuck = (u.stuck || 0) + 1; if (u.stuck > 20) idle(u); return; } }
      walk(u, sp); return;
    }
    u.stuck = 0; u.act = true; face(u, b.x + s / 2, b.y + s / 2);
    b.prog = Math.min(1, b.prog + STEP / BT[b.t].work);
    if (b.prog >= 1) { g.ev.push({ k: 'built', t: b.t }); for (const v of g.units) if (v.task === 'build' && v.tgt === b.id) idle(v); }
    return;
  }
  if (u.task === 'gather') return gatherStep(g, u, sp);
  if (u.task === 'drop') return dropStep(g, u, sp);
}
function face(u, x, y) { u.dir = Math.atan2(y - u.y, x - u.x); }
function gatherStep(g, u, sp) {
  let n = nodeById(g, u.tgt);
  if (!n || n.amt <= 0) {   // slut: närmaste av samma sort
    n = nearestNode(g, u.job, u.x, u.y, 10);
    if (!n) { if (u.carry) { u.task = 'drop'; u.path = []; } else idle(u); return; }
    u.tgt = n.id; u.path = [];
  }
  if (u.carry && u.carry.n >= CARRY) { u.task = 'drop'; u.path = []; return; }
  if (!near(u, n.x, n.y, 1, 1)) {
    if (!u.path.length) {
      u.path = findPath(g, u.x, u.y, { x: n.x, y: n.y, w: 1, h: 1 }) || [];
      if (!u.path.length && !near(u, n.x, n.y, 1, 1)) { n.bad = (n.bad || 0) + 1; u.tgt = 0; u.stuck = (u.stuck || 0) + 1; if (u.stuck > 5) idle(u); return; }
    }
    walk(u, sp); return;
  }
  u.stuck = 0; u.act = true; face(u, n.x + 0.5, n.y + 0.5);
  if (!u.carry) u.carry = { k: n.k, n: 0 };
  const a = Math.min(RATE[n.k] * STEP, n.amt, CARRY - u.carry.n);
  u.carry.n = Math.round((u.carry.n + a) * 100) / 100; n.amt = Math.round((n.amt - a) * 100) / 100;
  if (n.amt <= 0) { n.amt = 0; g.blk[idx(n.x, n.y)] = 0; }
}
function dropStep(g, u, sp) {
  if (!u.carry || u.carry.n <= 0) { u.carry = null; u.task = u.job ? 'gather' : 'idle'; return; }
  const b = nearestDrop(g, u.carry.k, u.x, u.y);
  if (!b) { u.task = 'idle'; return; }
  const s = BT[b.t].size;
  if (!near(u, b.x, b.y, s, s)) {
    if (!u.path.length || u.dropAt !== b.id) { u.dropAt = b.id; u.path = findPath(g, u.x, u.y, { x: b.x, y: b.y, w: s, h: s }) || []; if (!u.path.length && !near(u, b.x, b.y, s, s)) { idle(u); return; } }
    walk(u, sp); return;
  }
  g.res[u.carry.k] = Math.round((g.res[u.carry.k] + u.carry.n) * 100) / 100;
  u.carry = null; u.dropAt = 0; u.task = u.job ? 'gather' : 'idle'; u.path = [];
}
export function nearestDrop(g, k, x, y) {
  let best = null, bd = Infinity;
  for (const b of g.bld) if (b.own === 0 && b.prog >= 1 && BT[b.t].drop.includes(k)) { const s = BT[b.t].size, d = Math.hypot(b.x + s / 2 - x, b.y + s / 2 - y); if (d < bd) { bd = d; best = b; } }
  return best;
}
// Närmaste resurs av sorten k som är utforskad. Värderas också efter avståndet till närmaste upplag.
export function nearestNode(g, k, x, y, maxD = Infinity) {
  let best = null, bd = Infinity;
  for (const n of g.nodes) {
    if (n.k !== k || n.amt <= 0 || !g.explored[idx(n.x, n.y)] || (n.bad || 0) > 3) continue;
    const d = Math.hypot(n.x + 0.5 - x, n.y + 0.5 - y);
    if (d > maxD) continue;
    const dr = nearestDrop(g, k, n.x, n.y), dd = dr ? Math.hypot(dr.x - n.x, dr.y - n.y) : 30;
    const score = d + dd * 0.6;
    if (score < bd) { bd = score; best = n; }
  }
  return best;
}
// Spejaren: går till närmaste outforskade ruta som går att nå, igen och igen.
function exploreStep(g, u, sp) {
  if (u.path.length) { walk(u, sp); return; }
  const sx = Math.floor(u.x), sy = Math.floor(u.y);
  let best = null, bd = Infinity;
  for (let y = 1; y < MAP_H - 1; y += 2) for (let x = 1; x < MAP_W - 1; x += 2) {
    if (g.explored[idx(x, y)] || !passable(g, x, y)) continue;
    const d = Math.hypot(x - sx, (y - sy) * 0.9) + (y > sy ? 2 : 0);   // hellre framåt (norrut) mot okänd mark
    if (d < bd) { bd = d; best = [x, y]; }
  }
  if (!best) { idle(u); g.ev.push({ k: 'explored' }); return; }
  u.path = findPath(g, u.x, u.y, { x: best[0], y: best[1], w: 1, h: 1, onto: true }, 4000) || [];
  if (!u.path.length) g.explored[idx(best[0], best[1])] = 1;   // går inte att nå: räkna den som sedd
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
  for (const u of g.units) if (u.own === 0) see(u.x, u.y, SIGHT[u.t]);
  for (const b of g.bld) if (b.own === 0) { const s = BT[b.t].size; see(b.x + s / 2, b.y + s / 2, b.prog >= 1 ? SIGHT[b.t] : 2); }
  if (!g.met) {
    const h = g.bld.find((b) => b.own === 1 && b.t === 'hall');
    if (h && g.explored[idx(h.x + 1, h.y + 1)]) { g.met = true; g.ev.push({ k: 'met', dir: compass(h.x + 1 - START.p[0], h.y + 1 - START.p[1]) }); }
  }
}
// Väderstreck från din bas: norr är uppåt på kartan.
export function compass(dx, dy) {
  const a = Math.atan2(-dy, dx) * 180 / Math.PI, i = Math.round(((a + 360) % 360) / 45) % 8;
  return ['öster', 'nordost', 'norr', 'nordväst', 'väster', 'sydväst', 'söder', 'sydost'][i];
}

/* ---------- Fördelningen: spelet flyttar folk efter staplarna ---------- */
// alloc = vikter per sort (0–10) och antal byggare. Lediga går dit det fattas mest; en åt gången flyttas från överskott.
export function targets(g) {
  const vils = g.units.filter((u) => u.own === 0 && u.t === 'vil' && !u.man);
  const sites = g.bld.filter((b) => b.own === 0 && b.prog < 1);
  const builders = sites.length ? Math.min(g.alloc.build, vils.length) : 0;
  const rest = vils.length - builders, sum = KINDS.reduce((s, k) => s + g.alloc[k], 0) || 1;
  const out = { build: builders };
  // Största resten-metoden: summan blir exakt rest.
  const raw = KINDS.map((k) => [k, rest * g.alloc[k] / sum]);
  let given = 0;
  for (const [k, v] of raw) { out[k] = Math.floor(v); given += out[k]; }
  raw.sort((a, b) => (b[1] % 1) - (a[1] % 1));
  for (let i = 0; given < rest && i < raw.length; i++) if (g.alloc[raw[i][0]] > 0) { out[raw[i][0]]++; given++; }
  return out;
}
export function counts(g) {
  const c = { food: 0, wood: 0, gold: 0, stone: 0, build: 0, idle: 0 };
  for (const u of g.units) if (u.own === 0 && u.t === 'vil') {
    if (u.task === 'build') c.build++;
    else if ((u.task === 'gather' || u.task === 'drop') && u.job) c[u.job]++;
    else if (u.task === 'idle') c.idle++;
  }
  return c;
}
export function manage(g) {
  const vils = g.units.filter((u) => u.own === 0 && u.t === 'vil' && !u.man);
  const sites = g.bld.filter((b) => b.own === 0 && b.prog < 1);
  const want = targets(g), have = counts(g);
  // 1. Byggare: närmaste lediga (eller från sorten med störst överskott) till närmaste bygge. Byggen i kö-ordning.
  let needB = want.build - have.build;
  for (const s of sites) {
    if (needB <= 0) break;
    const on = g.units.filter((u) => u.task === 'build' && u.tgt === s.id).length;
    if (on >= Math.max(1, Math.ceil(want.build / sites.length))) continue;
    const u = pickNear(vils, s.x + 1, s.y + 1, (v) => v.task === 'idle') || pickNear(vils, s.x + 1, s.y + 1, (v) => v.job && have[v.job] > want[v.job]) || pickNear(vils, s.x + 1, s.y + 1, (v) => v.task !== 'build' && v.task !== 'drop');
    if (!u) break;
    if (u.job && have[u.job] > 0) have[u.job]--;
    u.task = 'build'; u.tgt = s.id; u.path = []; u.job = null; u.carry = null; have.build++; needB--;
  }
  // För många byggare (bygget klart eller färre önskade): de blir lediga och fördelas nedan.
  if (have.build > want.build) for (const u of vils) if (have.build > want.build && u.task === 'build') { idle(u); have.build--; have.idle++; }
  // 2. Lediga till sorten där det fattas mest (och där det finns en känd resurs).
  for (const u of vils) {
    if (u.task !== 'idle') continue;
    // sorten där det fattas mest; finns ingen känd resurs av den: nästa sort som går (hellre samla något än stå still)
    const k = KINDS.filter((x) => g.alloc[x] > 0 && nearestNode(g, x, u.x, u.y)).sort((a, b) => (want[b] - have[b]) - (want[a] - have[a]))[0];
    if (!k) continue;
    const n = nearestNode(g, k, u.x, u.y);
    setGather(g, u, n); have[k]++;
  }
  // 3. En flytt per sekund från överskott till underskott (den som inte bär något går först).
  const short = KINDS.filter((k) => want[k] > have[k] && nearestNode(g, k, START.p[0], START.p[1])).sort((a, b) => (want[b] - have[b]) - (want[a] - have[a]))[0];
  const over = KINDS.filter((k) => have[k] > want[k]).sort((a, b) => (have[b] - want[b]) - (have[a] - want[a]))[0];
  if (short && over) {
    const cand = vils.filter((v) => v.job === over && (v.task === 'gather' || v.task === 'drop')).sort((a, b) => (a.carry ? a.carry.n : 0) - (b.carry ? b.carry.n : 0))[0];
    if (cand) { const n = nearestNode(g, short, cand.x, cand.y); if (n) setGather(g, cand, n); }
  }
}
function pickNear(list, x, y, ok) {
  let best = null, bd = Infinity;
  for (const u of list) if (ok(u)) { const d = Math.hypot(u.x - x, u.y - y); if (d < bd) { bd = d; best = u; } }
  return best;
}
// Lediga bybor (även de som spelaren själv flyttat och som står still).
export const idleVils = (g) => g.units.filter((u) => u.own === 0 && u.t === 'vil' && u.task === 'idle');
// Släpp en bybo som spelaren styrt till den automatiska fördelningen igen.
export function release(g, ids) { for (const u of g.units) if (ids.includes(u.id) && u.own === 0 && u.t === 'vil') { u.man = false; if (u.task === 'move') idle(u); } }
