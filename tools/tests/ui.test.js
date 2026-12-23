// UI-flöden (T-API) i single-HTML-bygget (template/tools/ui-run.js). Testerna använder aldrig nätet.
const q = (s) => document.querySelector(s);
const click = async (s, ms = 120) => { const e = q(s); if (!e) throw new Error('saknas: ' + s); e.click(); await T.wait(ms); };
const saved = () => JSON.parse(localStorage.getItem('cb.game') || 'null');

T.test('start: version, resurser, panel med byggknappar, spelet sparat', async () => {
  await T.until(() => q('#version').textContent, 'version');
  T.ok(/\d+\.\d+\.\d+/.test(q('#version').textContent));
  T.ok(q('#hud .res'), 'resurser');
  T.ok(q('#panel [data-act=build][data-t=house]'), 'Hus');
  T.ok(saved() && saved().v === 2, 'sparat');
});
T.test('bygga: Hus → spöke mitt på kartan → dra till fri mark → Bygg → byggarna går dit', async () => {
  const S = self.CB.S, g = S.g, wood = g.res.wood;
  await click('#panel [data-act=build][data-t=house]');
  T.ok(S.build && S.build.t === 'house', 'byggläget');
  T.ok(q('#panel [data-act=place]'), 'Bygg-knappen');
  // flytta kameran tills platsen är ledig (som att dra kartan)
  const hall = g.bld.find((b) => b.t === 'hall' && b.own === 0);
  const iso = (x, y) => [(x - y) * 16, (x + y) * 8];
  let ok = false;
  for (const [dx, dy] of [[5, 1], [-4, 1], [1, 5], [1, -4], [6, 4], [-5, -3]]) {
    [S.cam.x, S.cam.y] = iso(hall.x + 1.5 + dx, hall.y + 1.5 + dy); await T.wait(80);
    const b = q('#panel [data-act=place]'); if (b && !b.disabled) { ok = true; break; }
  }
  T.ok(ok, 'en ledig plats');
  await click('#panel [data-act=place]', 200);
  T.ok(!S.build, 'byggläget stängt');
  T.eq(g.res.wood, wood - 30);
  await T.until(() => g.units.some((u) => u.task === 'build'), 'någon bygger', 3000);
});
T.test('Bakåt: byggläget stängs med Bakåt', async () => {
  await click('#panel [data-act=build][data-t=house]');
  T.ok(self.CB.S.build);
  history.back(); await T.wait(250);
  T.ok(!self.CB.S.build, 'stängt');
});
T.test('välja: tryck på en bybo visar Bybo i panelen, ✕ avmarkerar', async () => {
  const S = self.CB.S, u = S.g.units.find((x) => x.own === 0 && x.t === 'vil');
  const [x, y] = self.CB.toScreen(u.x, u.y), c = q('#map'), r = c.getBoundingClientRect();
  const ev = (type) => c.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: r.left + x, clientY: r.top + y - 9 * S.cam.z, bubbles: true }));
  ev('pointerdown'); ev('pointerup'); await T.wait(150);
  T.ok(S.sel.has(u.id), 'vald');
  T.ok(/Bybo/.test(q('#panel').textContent));
  await click('#panel [data-act=back]', 250);
  T.eq(S.sel.size, 0);
});
T.test('Fördela: ark öppnas, + ändrar staplarna, Bakåt stänger', async () => {
  await click('[data-act=alloc]', 150);
  T.ok(q('#sheet[open]'), 'öppet');
  const a = self.CB.S.g.alloc.stone;
  await click('#sheet [data-act=weight][data-k=stone][data-d="1"]');
  T.eq(self.CB.S.g.alloc.stone, a + 1);
  history.back(); await T.wait(250);
  T.ok(!q('#sheet[open]'), 'stängt');
});
T.test('Meny: Data-kortet, rutnät av och på, Alla mina appar', async () => {
  await click('[data-act=menu]', 150);
  T.ok(q('#sheet [data-act=bksave]'), 'Spara backup-fil');
  T.ok(q('#sheet [data-act=wipeq]'), 'Radera all data');
  T.ok(/Conquest buddy/.test(q('#sheet').textContent));
  const box = q('#sheet input[data-on=grid]'); box.click(); await T.wait(60);
  T.eq(JSON.parse(localStorage.getItem('cb.settings')).grid, false);
  box.click(); await T.wait(60);
  await click('#sheet [data-act=close]', 250);
  T.ok(!q('#sheet[open]'));
});
T.test('stadskärnan: träna en bybo', async () => {
  const S = self.CB.S, g = S.g, h = g.bld.find((b) => b.t === 'hall' && b.own === 0);
  g.res.food = 200;
  S.sel.clear(); S.sel.add(h.id); await click('[data-act=alloc]', 80); history.back(); await T.wait(250);
  S.sel.add(h.id); await T.wait(200);
  T.ok(q('#panel [data-act=train]'), 'Bybo-knappen');
  await click('#panel [data-act=train]', 150);
  T.ok(h.q.length === 1 || g.units.length > 4, 'i kö');
});
