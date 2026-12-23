// Enhetstester (T-API) för game.js och store.js. Körs: node tools/node-unit.mjs tools/tests/unit.test.js
import { newGame, genMap, tick, step, place, canPlace, train, order, findPath, targets, manage, cancelSite, MAP_W, MAP_H, BT, compass, popCap, popUsed } from '../../game.js';
import { validate, pack, exportText, importText, vSettings } from '../../store.js';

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
  for (let i = 0; i < 4000 && !g.met; i++) step(g);
  T.ok(g.met, 'upptäckt');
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
