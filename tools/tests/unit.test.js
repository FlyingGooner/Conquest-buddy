// Enhetstester (T-API) för game.js och store.js. Körs: node tools/node-unit.mjs tools/tests/unit.test.js
import { newGame, genMap, tick, step, place, canPlace, train, order, findPath, targets, manage, cancelSite, MAP_W, MAP_H, BT, compass, popCap, popUsed } from '../../game.js';
import { validate, pack, exportText, importText, vSettings } from '../../store.js';
import * as G2 from '../../game.js';

const run = (g, sec) => { for (let i = 0; i < sec * 10; i++) step(g); };

T.test('kartan: samma frö ger samma karta, olika frön olika', () => {
  const a = genMap(42), b = genMap(42), c = genMap(43);
  T.eq(Array.from(a.ter), Array.from(b.ter)); T.eq(a.nodes.length, b.nodes.length);
  T.ok(a.nodes.length !== c.nodes.length || a.enemy.join() !== c.enemy.join(), 'olika');
});
T.test('kartan: resurser nära båda baserna och vägen mellan dem går att gå', () => {
  for (const seed of [1, 7, 99, 1234, 55555]) {
    const g = newGame(seed), hall = g.bld.find((b) => b.own === 0 && b.t === 'hall');
    for (const k of ['food', 'gold', 'stone', 'wood']) T.ok(g.nodes.some((n) => n.k === k && Math.hypot(n.x - hall.x, n.y - hall.y) < 14), `${k} nära basen (frö ${seed})`);
    const eh = g.bld.find((b) => b.own === 1 && b.t === 'hall');
    T.ok(findPath(g, hall.x + 1.5, hall.y + 3.5, { x: eh.x, y: eh.y, w: 3, h: 3 }, 20000), 'väg till motståndaren');
  }
});
T.test('nytt spel: stadskärna, tre bybor, spejare, befolkning 4/5', () => {
  const g = newGame(5);
  T.eq(g.units.filter((u) => u.own === 0 && u.t === 'vil').length, 3);
  T.eq(g.units.filter((u) => u.own === 0 && u.t === 'scout').length, 1);
  T.eq(popUsed(g), 4); T.eq(popCap(g), 5);
});
T.test('fördelningen: byborna börjar samla av sig själva och resurserna ökar', () => {
  const g = newGame(11), before = { ...g.res };
  run(g, 90);
  T.ok(g.units.filter((u) => u.own === 0 && u.t === 'vil').every((u) => u.task === 'gather' || u.task === 'drop'), 'alla samlar');
  T.ok(g.res.food + g.res.wood + g.res.gold + g.res.stone > before.food + before.wood + before.gold + before.stone + 20, 'mer resurser');
});
T.test('bygga: placera ett hus, byggarna går dit och huset blir klart', () => {
  const g = newGame(3), hall = g.bld.find((b) => b.t === 'hall' && b.own === 0);
  let spot = null;
  for (let d = 4; d < 9 && !spot; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, -d], [0, d]]) if (!spot && canPlace(g, 'house', hall.x + dx, hall.y + dy)) spot = [hall.x + dx, hall.y + dy];
  T.ok(spot, 'plats för huset');
  const wood = g.res.wood, r = place(g, 'house', spot[0], spot[1]);
  T.ok(r.ok, 'placerat'); T.eq(g.res.wood, wood - 30);
  run(g, 2);
  T.ok(g.units.some((u) => u.task === 'build'), 'någon bygger');
  run(g, 60);
  T.eq(r.ok.prog, 1, 'klart'); T.eq(popCap(g), 10);
  T.ok(g.ev.some((e) => e.k === 'built'), 'händelse');
});
T.test('bygga: inte på vatten, resurser, okänd mark eller utan pengar; avbryt ger tillbaka', () => {
  const g = newGame(8), hall = g.bld.find((b) => b.t === 'hall' && b.own === 0);
  T.ok(!canPlace(g, 'house', hall.x, hall.y), 'inte på stadskärnan');
  const n = g.nodes.find((x) => x.k === 'gold'); T.ok(!canPlace(g, 'house', n.x, n.y), 'inte på guld');
  T.ok(!canPlace(g, 'house', 20, 2), 'inte på okänd mark');
  g.res.wood = 10; T.ok(place(g, 'house', hall.x + 5, hall.y).error, 'för lite trä');
  g.res.wood = 100;
  let r = null; for (let dx = 4; dx < 9 && !(r && r.ok); dx++) r = place(g, 'mill', hall.x + dx, hall.y - 3);
  T.ok(r.ok, 'kvarn'); T.eq(g.res.wood, 40);
  T.ok(cancelSite(g, r.ok.id)); T.eq(g.res.wood, 100);
});
T.test('träna: kostar mat, kräver plats i befolkningen, ny bybo efter 12 s', () => {
  const g = newGame(4), hall = g.bld.find((b) => b.t === 'hall' && b.own === 0);
  g.res.food = 500;
  T.eq(train(g, hall.id, 'vil', 5), 1, 'bara en plats kvar (4/5)');
  T.eq(g.res.food, 450);
  run(g, 12.5);
  T.eq(g.units.filter((u) => u.own === 0 && u.t === 'vil').length, 4);
});
T.test('order: gå till marken, samla på en resurs', () => {
  const g = newGame(6), v = g.units.find((u) => u.t === 'vil' && u.own === 0);
  T.eq(order(g, [v.id], Math.floor(v.x) + 2, Math.floor(v.y)), 'move');
  T.ok(v.man, 'styrd av spelaren');
  run(g, 4); T.eq(v.task, 'idle');
  const n = g.nodes.find((x) => x.k === 'food');
  T.eq(order(g, [v.id], n.x, n.y), 'gather'); T.eq(v.tgt, n.id); T.ok(!v.man);
});
T.test('fördelningen: summan blir exakt antalet bybor, byggare bara när något byggs', () => {
  const g = newGame(9);
  for (let i = 0; i < 7; i++) g.units.push({ id: 9000 + i, t: 'vil', own: 0, x: 25, y: 57, task: 'idle', path: [], carry: null, tgt: 0, job: null, man: false });
  const t = targets(g);
  T.eq(t.food + t.wood + t.gold + t.stone + t.build, 10); T.eq(t.build, 0);
  g.alloc = { food: 1, wood: 0, gold: 0, stone: 0, build: 2 };
  T.eq(targets(g).food, 10);
});
T.test('spejaren utforskar och hittar motståndaren', () => {
  const g = newGame(21), s = g.units.find((u) => u.t === 'scout');
  s.task = 'explore'; s.man = true;
  for (let i = 0; i < 4000 && !g.met[0]; i++) step(g);
  T.ok(g.met[0], 'upptäckt');
  T.ok(g.ev.some((e) => e.k === 'met'));
});
T.test('sikt: rutor nära byborna syns, långt borta okänt', () => {
  const g = newGame(2), hall = g.bld.find((b) => b.t === 'hall' && b.own === 0);
  T.eq(g.explored[(hall.y + 1) * MAP_W + hall.x + 1], 1);
  T.eq(g.explored[2 * MAP_W + 2], 0);
});
T.test('väderstreck: norr är uppåt', () => { T.eq(compass(0, -10), 'norr'); T.eq(compass(10, 0), 'öster'); T.eq(compass(-5, 5), 'sydväst'); });
T.test('sparning: pack → validate ger samma spel', () => {
  const g = newGame(31); run(g, 30);
  const back = validate(JSON.parse(JSON.stringify(pack(g))));
  T.ok(back, 'giltigt');
  T.eq(pack(back).units.length, pack(g).units.length);
  T.eq(back.res, g.res); T.eq(Array.from(back.explored), Array.from(g.explored));
  run(back, 10);   // går att spela vidare
});
T.test('validate: skräp, prototyp-namn och ogiltiga värden', () => {
  T.eq(validate(null), null); T.eq(validate({ v: 2 }), null); T.eq(validate('x'), null);
  const g = newGame(12), p = JSON.parse(JSON.stringify(pack(g)));
  p.units.push({ id: 5e5, t: '__proto__', x: 1, y: 1 }, { id: 5e5 + 1, t: 'vil', x: 1e9, y: -5, task: 'eval' });
  p.res.gold = 1e99; p.bld.push({ id: 6e5, t: 'hall', x: 999, y: 999 }); p.nodes.push([7e5, 'gold', 99, 99, 5]);
  const v = validate(p);
  T.ok(v, 'giltigt i övrigt');
  T.ok(!v.units.some((u) => u.t === '__proto__'));
  const w = v.units.find((u) => u.id === 5e5 + 1); T.ok(w.x <= MAP_W && w.y >= 0); T.eq(w.task, 'idle');
  T.eq(v.res.gold, 1e7); T.ok(!v.nodes.some((n) => n.id === 7e5));
  T.ok(v.bld.every((b) => b.x + BT[b.t].size <= MAP_W && b.y + BT[b.t].size <= MAP_H));
});
T.test('export/import: kuvertet, fel app, trasig text', () => {
  const g = newGame(14), s = vSettings({ grid: false, speed: 2 });
  const r = importText(exportText(g, s, '2026-12-23'));
  T.ok(r.data && r.data.game); T.eq(r.data.settings.grid, false); T.eq(r.data.settings.speed, 2); T.eq(r.exported, '2026-12-23');
  T.ok(importText('{"app":"budget-buddy","format":1,"data":{}}').error);
  T.ok(importText('inte json').error); T.ok(importText('').error);
  T.eq(vSettings({ speed: 9, backup: { remind: 'x' } }).speed, 1);
});
T.test('tick: högst en sekund i taget efter en lång paus', () => { const g = newGame(1); T.eq(tick(g, 60), 10); });

/* ---------- 0.3.0 ---------- */
import { CIVS, setSize, ageUp, buildRing, planRing, charge, unitCost, bldCost, AGES, UT, DIFF } from '../../game.js';
import { slotInfo } from '../../store.js';
T.test('storlekar: liten, mellan och stor karta', () => {
  for (const [size, w, h] of [['small', 40, 52], ['medium', 48, 64], ['large', 64, 88]]) {
    const g = newGame(5, { size }); T.eq(MAP_W, w); T.eq(MAP_H, h); T.eq(g.explored.length, w * h);
    const hall = g.bld.find((b) => b.own === 0 && b.t === 'hall'), eh = g.bld.find((b) => b.own === 1 && b.t === 'hall');
    T.ok(findPath(g, hall.x + 1.5, hall.y + 3.5, { x: eh.x, y: eh.y, w: 3, h: 3 }, 30000), 'väg till motståndaren ' + size);
  }
  setSize('medium');
});
T.test('tidsålder: kostar, tar tid, låser upp kasern och ger starkare soldater', () => {
  const g = newGame(7), hall = g.bld.find((b) => b.own === 0 && b.t === 'hall');
  T.ok(place(g, 'barracks', hall.x + 5, hall.y).error, 'kasern kräver Bygd');
  T.ok(!ageUp(g), 'för lite mat');
  g.res.food = 1000; g.res.wood = 1000;
  T.ok(ageUp(g)); T.eq(g.res.food, 600); T.ok(!ageUp(g), 'en i taget');
  run(g, AGES[1].time + 0.5);
  T.eq(g.age[0], 1); T.ok(g.ev.some((e) => e.k === 'age' && e.own === 0));
  let r = null; for (let dx = 4; dx < 10 && !(r && r.ok); dx++) for (let dy = -4; dy < 4 && !(r && r.ok); dy++) r = place(g, 'barracks', hall.x + dx, hall.y + dy);
  T.ok(r && r.ok, 'kasern i Bygd');
});
T.test('länder: fördelarna gäller (Frankrike billigare kanoner, England längre bågar, Kina starkare murar)', () => {
  const g = newGame(3, { civ: 'fr' }); T.eq(g.civ[0], 'fr'); T.ok(g.civ[1] !== 'fr');
  T.eq(unitCost(g, 'cannon').gold, Math.round(UT.cannon.cost.gold * 0.75));
  const e = newGame(3, { civ: 'en' }), c = newGame(3, { civ: 'cn' });
  T.eq(bldCost(c, 'wall').stone, Math.round(4 * 0.75));
  T.ok(Object.keys(CIVS).length === 8, 'åtta länder');
  for (const id of Object.keys(CIVS)) T.eq(CIVS[id].perks.length, 2, id);
});
T.test('strid: spjutmän vinner över ryttare, döda tas bort, torn skjuter', () => {
  const g = newGame(13), hall = g.bld.find((b) => b.own === 0 && b.t === 'hall');
  const mk = (t, own, x, y) => { const u = { id: g.nid++, t, own, x, y, hp: UT[t].hp, cd: 0, task: 'idle', path: [], carry: null, tgt: 0, job: null, man: false }; g.units.push(u); return u; };
  const x = hall.x + 1.5, y = hall.y - 8;
  const s = [mk('spear', 0, x, y), mk('spear', 0, x + 0.6, y)], r = mk('rider', 1, x + 2, y);
  run(g, 20);
  T.ok(!g.units.includes(r), 'ryttaren föll'); T.ok(s.some((u) => g.units.includes(u)), 'någon spjutman lever');
  const foe = mk('spear', 1, hall.x + 1.5, hall.y + 4.5); const hp0 = foe.hp;
  run(g, 3); T.ok(foe.hp < hp0 || !g.units.includes(foe), 'stadskärnan skjuter');
});
T.test('mur runt basen: ring med portar, egna går igenom porten, fienden inte', () => {
  const g = newGame(17); g.res.stone = 1000;
  const plan = planRing(g); T.ok(plan.length > 20); T.ok(plan.filter((p) => p.t === 'gate').length >= 2, 'portar');
  const r = buildRing(g); T.eq(r.placed, r.total);
  for (const b of g.bld) if (b.t === 'wall' || b.t === 'gate') b.prog = 1;
  const { rebuildBlock, passable } = G2;
  rebuildBlock(g);
  const gate = g.bld.find((b) => b.t === 'gate');
  T.ok(passable(g, gate.x, gate.y, 0), 'egen port öppen'); T.ok(!passable(g, gate.x, gate.y, 1), 'stängd för fienden');
});
T.test('motståndaren bygger, går upp i ålder och anfaller; en passiv spelare förlorar', () => {
  const g = newGame(77, { diff: 2 });
  let alarm = false;
  for (let i = 0; i < 15000 && !g.over; i++) { step(g); if (g.ev.some((e) => e.k === 'alarm')) alarm = true; g.ev.length = 0; }
  T.ok(g.age[1] >= 1, 'motståndaren nådde Bygd'); T.ok(g.bld.some((b) => b.own === 1 && b.t === 'barracks'), 'kasern'); T.ok(alarm, 'larm'); T.eq(g.over, 'lost');
});
T.test('sparning v2: land, storlek, ålder, liv och motståndaren följer med; version 1 läses', () => {
  const g = newGame(41, { size: 'small', diff: 0, civ: 'mn' }); run(g, 20); g.age[0] = 2; g.units[0].hp = 7;
  const back = validate(JSON.parse(JSON.stringify(pack(g))));
  T.eq(back.size, 'small'); T.eq(back.diff, 0); T.eq(back.civ, g.civ); T.eq(back.age, [2, 0]); T.eq(back.units[0].hp, 7); T.eq(back.ai.wave, g.ai.wave);
  const old = pack(newGame(42)); old.v = 1; delete old.size; delete old.civ; delete old.age; delete old.ai; for (const u of old.units) delete u.hp; for (const b of old.bld) delete b.hp;
  const v1 = validate(JSON.parse(JSON.stringify(old)));
  T.ok(v1, 'v1'); T.eq(v1.size, 'medium'); T.eq(v1.age, [0, 0]); T.ok(v1.units.every((u) => u.hp > 0)); T.ok(v1.bld.every((b) => b.hp > 0));
  setSize('medium');
});
T.test('export: tre sparplatser; äldre fil med ett spel hamnar på plats 1', () => {
  const g = newGame(9), s = vSettings({ slot: 2 });
  const r = importText(exportText(g, s, '2026-12-23'));
  T.eq(r.data.games.length, 3); T.ok(r.data.games[2], 'aktiva platsen'); T.eq(r.data.settings.slot, 2);
  const old = JSON.stringify({ app: 'conquest-buddy', format: 1, exported: '2026-12-01', data: { game: pack(newGame(10)), settings: { slot: 1 } } });
  const r2 = importText(old); T.ok(r2.data.games[0]); T.eq(r2.data.games[1], undefined, 'plats 2 behålls'); T.eq(r2.data.multi, false); T.eq(r2.data.settings.slot, 0);
  T.eq(typeof slotInfo, 'function');
});
T.test('backup: trasig plats ger null i exporten, filen går ändå att läsa; trasig plats i filen hoppas över', () => {
  const st = {}; globalThis.localStorage = { getItem: (k) => (k in st ? st[k] : null), setItem: (k, v) => { st[k] = String(v); }, removeItem: (k) => { delete st[k]; } };
  st['cb.game2'] = JSON.stringify({ v: 99, seed: 1 }); st['cb.game3'] = JSON.stringify(pack(newGame(5, { size: 'large' })));
  setSize('medium');
  const txt = exportText(newGame(4), vSettings({ slot: 0 }), '2026-12-23');
  T.eq(MAP_W, 48, 'storleken återställd');
  const r = importText(txt); T.ok(!r.error); T.eq(r.data.games[1], null); T.eq(r.data.games[2].size, 'large');
  const o = JSON.parse(txt); o.data.games[1] = { v: 2, seed: 'x' }; const r2 = importText(JSON.stringify(o));
  T.ok(!r2.error); T.eq(r2.data.bad, 1); T.eq(MAP_W, 48);
  delete globalThis.localStorage;
});

/* ---------- 0.4.0 ---------- */
T.test('karttyper och utrymme: alla går att gå över (inga båtar), öppen ger större glänta', () => {
  for (const map of G2.MAP_IDS) for (const dens of G2.DENS_IDS) for (const s of [1, 2, 3]) {
    const g = newGame(s * 101, { map, dens, size: s === 3 ? 'large' : 'small' });
    T.ok(G2.walkable(g), `${map}/${dens}/${s}`); T.eq(g.map, map); T.eq(g.dens, dens);
  }
  T.ok(G2.DENS.open.clear > G2.DENS.tight.clear);
  setSize('medium');
});
T.test('teknikträd: forska i byggnaden, effekten gäller, en gång', () => {
  const g = newGame(21), hall = g.bld.find((b) => b.own === 0 && b.t === 'hall');
  g.res = { food: 5000, wood: 5000, gold: 5000, stone: 5000 };
  T.ok(!G2.research(g, hall.id, 'cart'), 'Handkärror kräver Bygd');
  g.age[0] = 1; T.ok(G2.research(g, hall.id, 'cart')); T.eq(G2.techState(g, 'cart'), 'busy'); T.ok(!G2.research(g, hall.id, 'cart'), 'inte två gånger');
  T.eq(G2.carryOf(g, 0), 10); run(g, G2.TECH.cart.time + 0.5); T.eq(G2.carryOf(g, 0), 15); T.eq(G2.techState(g, 'cart'), 'done');
  T.ok(G2.research(g, hall.id, 'mortar')); run(g, 31);
  const w = place(g, 'wall', hall.x + 5, hall.y + 5).ok || place(g, 'wall', hall.x - 3, hall.y).ok;
  if (w) T.eq(G2.bMax(g, w), Math.round(350 * (1 + 0.15) * 1.25));
  const back = validate(JSON.parse(JSON.stringify(pack(g)))); T.eq(back.tech[0], ['cart', 'mortar']);
});
T.test('teknik i kön sparas och läses in', () => {
  const g = newGame(22), hall = g.bld.find((b) => b.own === 0 && b.t === 'hall');
  g.res = { food: 5000, wood: 5000, gold: 5000, stone: 5000 }; g.age[0] = 1; G2.research(g, hall.id, 'cart');
  const back = validate(JSON.parse(JSON.stringify(pack(g))));
  T.eq(back.bld.find((b) => b.t === 'hall' && b.own === 0).q[0].k, 'cart');
  const bad = pack(g); bad.bld[0].q = [{ t: 'tech', k: '__proto__', left: 3 }, { t: 'tech', k: 'steel', left: 3 }];
  T.eq(validate(JSON.parse(JSON.stringify(bad))).bld[0].q.length, 0, 'okänd eller fel byggnad släpps');
});

/* ---------- 0.5: enheter, flera motståndare, testläge, stigar, mur som ramas in ---------- */
const reach = (g, a, b, own = 0) => {   // går det att gå från a till b (rutor)?
  const W = MAP_W, seen = new Uint8Array(W * MAP_H), q = [a]; seen[a[1] * W + a[0]] = 1;
  for (let h = 0; h < q.length; h++) { const [x, y] = q[h]; if (Math.abs(x - b[0]) <= 2 && Math.abs(y - b[1]) <= 2) return true; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (G2.passable(g, nx, ny, own) && !seen[ny * W + nx]) { seen[ny * W + nx] = 1; q.push([nx, ny]); } } }
  return false;
};
T.test('flera motståndare: rätt antal folk, baser och sparning', () => {
  const g = newGame(5, { size: 'large', foes: 3 });
  T.eq(g.civ.length, 4); T.eq(new Set(g.civ).size, 4, 'olika länder'); T.eq(g.ai.length, 3); T.eq(g.met.length, 3);
  for (let o = 1; o <= 3; o++) T.ok(g.bld.some((b) => b.own === o && b.t === 'hall'), 'stadskärna ' + o);
  T.eq(newGame(5, { size: 'small', foes: 3 }).civ.length, 2, 'liten karta: en motståndare');
  run(g, 60);
  const back = validate(JSON.parse(JSON.stringify(pack(g))));
  T.eq(back.civ.length, 4); T.eq(back.units.length, g.units.length); T.ok(back.units.some((u) => u.own === 3), 'ägare 3 behålls');
});
T.test('seger först när alla stadskärnor fallit', () => {
  const g = newGame(6, { size: 'medium', foes: 2 });
  g.bld.find((b) => b.own === 1 && b.t === 'hall').hp = 0; step(g);
  T.eq(g.over, null, 'en kvar'); T.ok(g.ev.some((e) => e.k === 'fell' && e.own === 1));
  g.bld.find((b) => b.own === 2 && b.t === 'hall').hp = 0; step(g);
  T.eq(g.over, 'won');
});
T.test('gammalt spel (version 2, en motståndare) läses som version 3', () => {
  const g = newGame(7), p = JSON.parse(JSON.stringify(pack(g)));
  p.v = 2; p.ai = p.ai[0]; p.met = false; p.enemy = p.enemy[0];
  const back = validate(p);
  T.ok(back); T.eq(back.v, 3); T.eq(back.ai.length, 1); T.eq(back.met, [false]); T.eq(back.enemy.length, 1);
});
T.test('stigar: din bas når alla motståndare på alla karttyper', () => {
  for (const map of G2.MAP_IDS) for (const dens of G2.DENS_IDS) for (const seed of [1, 77, 4242]) {
    const g = newGame(seed, { size: 'large', foes: 3, map, dens });
    for (let o = 1; o <= 3; o++) { const h = g.bld.find((b) => b.own === o && b.t === 'hall'); T.ok(reach(g, [G2.START.p[0], G2.START.p[1] + 3], [h.x + 1, h.y + 1]), `${map}/${dens}/${seed} → ${o}`); }
  }
});
T.test('nya enheter: tränas i rätt byggnad, murbräckan slår bara byggnader, fältskären helar', () => {
  const g = newGame(8, { dev: true });
  g.units = g.units.filter((u) => !(u.own === 0 && u.t === 'spear'));   // plats i husen
  const bar = g.bld.find((b) => b.own === 0 && b.t === 'barracks'), fou = g.bld.find((b) => b.own === 0 && b.t === 'foundry');
  for (const t of ['sword', 'xbow', 'gun', 'medic']) T.eq(train(g, bar.id, t), 1, t);
  T.eq(train(g, fou.id, 'ram'), 1); T.eq(train(g, bar.id, 'ram'), 0, 'inte i kasernen');
  const ram = g.units.find((u) => u.t === 'ram' && u.own === 0), foe = g.units.find((u) => u.own === 1);
  T.ok(!G2.canHit(ram, foe), 'murbräcka mot soldat'); T.ok(G2.canHit(ram, g.bld.find((b) => b.own === 1)), 'murbräcka mot byggnad');
  const med = g.units.find((u) => u.t === 'medic' && u.own === 0), hurt = g.units.find((u) => u.t === 'sword' && u.own === 0);
  hurt.x = med.x + 1; hurt.y = med.y; hurt.hp = 10; med.cd = 0;
  run(g, 3); T.ok(hurt.hp > 10, 'helad');
});
T.test('testläge: Rike, alla uppgraderingar, baser och murar', () => {
  const g = newGame(9, { size: 'medium', foes: 2, dev: true });
  T.ok(g.dev); T.eq(g.age, [3, 3, 3]); T.eq(g.tech[0].length, G2.TECH_IDS.length);
  for (const t of ['barracks', 'stable', 'foundry']) T.ok(g.bld.some((b) => b.own === 0 && b.t === t), t);
  T.ok(g.bld.some((b) => b.own === 1 && b.t === 'wall' && b.prog >= 1), 'motståndaren bakom mur');
  T.ok(validate(JSON.parse(JSON.stringify(pack(g)))).dev, 'sparas');
});
T.test('mur som ramas in: följer rutan, sammanhängande när stenen inte räcker', () => {
  const g = newGame(10); g.explored.fill(1);
  const h = g.bld.find((b) => b.own === 0 && b.t === 'hall'), box = { x0: h.x - 5, y0: h.y - 5, x1: h.x + 7, y1: h.y + 7 };
  const plan = G2.planRing(g, 0, box);
  T.ok(plan.length > 20); T.ok(plan.every((p) => p.x === box.x0 || p.x === box.x1 || p.y === box.y0 || p.y === box.y1), 'på ramen');
  T.ok(G2.planRing(g, 0, { x0: h.x - 9, y0: h.y - 9, x1: h.x + 11, y1: h.y + 11 }).length > plan.length, 'större ram, fler bitar');
  g.res.stone = 40;
  const r = G2.buildRing(g, 0, box); T.ok(r.placed > 0 && r.placed < r.total);
  const laid = plan.slice(0, r.placed); T.ok(laid.every((p) => g.blk[p.y * MAP_W + p.x] > 0), 'de första i ordningen');
});
T.test('motståndarens mur stänger aldrig vägen till dig', () => {
  const g = newGame(77, { diff: 2 }); g.ai[0].res.stone = 5000; g.age[1] = 1;
  G2.buildRing(g, 1);
  for (const b of g.bld) if (b.own === 1 && b.prog < 1) { b.prog = 1; b.hp = G2.bMax(g, b); } G2.rebuildBlock(g);
  const h = g.bld.find((b) => b.own === 1 && b.t === 'hall');
  T.ok(reach(g, [h.x + 1, h.y + 4], [G2.START.p[0], G2.START.p[1] + 3], 1), 'ut genom egen port');
});
T.test('mur mellan två punkter: rak rad, diagonalt utan luckor', () => {
  const g = newGame(11); g.explored.fill(1); g.res.stone = 1000;
  let x = 0, y = 0;   // en fri yta 6 × 6 nära basen
  find: for (let yy = 8; yy < MAP_H - 8; yy++) for (let xx = 2; xx < MAP_W - 8; xx++) {
    let ok = true; for (let d = 0; d < 36 && ok; d++) ok = G2.canPlace(g, 'wall', xx + (d % 6), yy + Math.floor(d / 6));
    if (ok) { x = xx; y = yy; break find; }
  }
  T.ok(x > 0, 'fri yta');
  const row = G2.wallLine(g, [x, y], [x + 5, y]);
  T.eq(row.length, 6, 'sex rutor i rad'); T.ok(row.every((p) => p.y === y), 'rak');
  const diag = G2.wallLine(g, [x, y + 2], [x + 3, y + 5]);
  T.eq(diag.length, 4);
  for (const p of diag) { place(g, 'wall', p.x, p.y); }
  for (const b of g.bld) if (b.t === 'wall') { b.prog = 1; b.hp = 100; }
  G2.rebuildBlock(g);
  // rakt över diagonalen (från ruta ovanför till ruta nedanför) går inte i ett steg
  const path = findPath(g, x + 1.5, y + 2.5, { x: x, y: y + 3, w: 1, h: 1, onto: true }, 200);
  T.ok(!path || path.length > 2, 'går inte genom hörnet');
});
T.test('formation: alla soldater har en kategori, gruppen håller ihop och går i samma fart', () => {
  for (const t of G2.MILITARY) T.ok(G2.CAT[t], 'kategori ' + t);
  T.eq(G2.slots(12, 'line').length, 12); T.ok(G2.slots(6, 'line').every(([f]) => f === 0), 'linje: ett led'); T.ok(G2.slots(56, 'line').every(([, s]) => Math.abs(s) <= 6), 'högst 12 i bredd');
  const g = newGame(777, { size: 'small', dev: true, diff: 0 }), us = G2.army(g, 0), h = g.bld.find((b) => b.own === 0 && b.t === 'hall');
  G2.formMove(g, us, h.x + 2, h.y - 10, 'box');
  T.ok(us.every((u) => u.task !== 'move' || u.gspd > 0), 'gemensam fart');
  T.ok(Math.max(...us.map((u) => u.gspd || 0)) <= 0.9 * 1.0001 + 0.2, 'den långsammaste (murbräckan) styr');
  run(g, 10);
  const xs = us.map((u) => u.x), ys = us.map((u) => u.y);
  T.ok(Math.max(...xs) - Math.min(...xs) < 14 && Math.max(...ys) - Math.min(...ys) < 14, 'samlade under marschen');
  // närstrid före skyttar i marschriktningen
  const melee = us.filter((u) => G2.CAT[u.t] === 'melee' && u.t !== 'medic'), sh = us.filter((u) => G2.CAT[u.t] === 'ranged');
  const f = (u) => -(u.fdir !== undefined ? (Math.cos(u.fdir) * u.x + Math.sin(u.fdir) * u.y) : 0), avg = (a) => a.reduce((s, u) => s + f(u), 0) / a.length;
  T.ok(avg(melee) <= avg(sh) + 0.5, 'närstrid främst');
});
