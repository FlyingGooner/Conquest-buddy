// app.js – Conquest buddy: start, spelloopen, pekstyrning (tryck, dra, håll + dra, nyp), panelen nedtill, ark och Bakåt.
// Spellogiken ligger i game.js, ritningen i render.js, sparningen i store.js. Rendering av gränssnittet bara via el().
import { newGame, tick, order, place, canPlace, train, untrain, cancelSite, explore, release, idleVils, BT, BUILDABLE, KINDS, popUsed, popCap, afford, MAP_W, MAP_H, ERA, inMap, bldById, nodeById, UNIT_COST } from './game.js';
import { initSprites, draw, drawMini, miniToTile, iso, unIso } from './render.js';
import { loadGame, saveGame } from './store.js';
import { topLayer, layerDepth, closeTop } from './nav.js';
import { S, el, btn, ICON, KIND_NAME, fmt, costText, snackbar } from './ui.js';
import * as menu from './views/menu.js';
import { initData, maybeAskBackup } from './views/data.js';

const CONFIG = {
  fps: 30,            // ritas högst så ofta (sparar batteri)
  autosave: 20,       // sekunder mellan sparningar
  zoom: [0.8, 3.2],   // minsta och största zoom
  hold: 350,          // ms: håll kvar för markeringsruta
};
const B_ICON = { hall: '🏰', house: '🏠', mill: '🌾', lumber: '🪓', mine: '⛏️' };
const U_NAME = { vil: 'Bybo', scout: 'Spejare' };
const canvas = document.getElementById('map'), ctx = canvas.getContext('2d', { alpha: false });
const mini = document.getElementById('mini'), mctx = mini.getContext('2d');
const hud = document.getElementById('hud'), panel = document.getElementById('panel'), dlg = document.getElementById('sheet'), dlg2 = document.getElementById('sheet2');
let view = { w: 0, h: 0 }, dpr = 1, needDraw = true, lastPanel = '';

/* ---------- Storlek ---------- */
function resize() {
  const r = canvas.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);   // högre än 2,5 syns inte men kostar batteri
  view = { w: r.width, h: r.height };
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
  mini.width = mini.clientWidth || 96; mini.height = mini.clientHeight || 96;
  needDraw = true;
}
addEventListener('resize', resize);

/* ---------- Kameran ---------- */
const toScreen = (x, y) => { const [px, py] = iso(x, y); return [view.w / 2 + (px - S.cam.x) * S.cam.z, view.h / 2 + (py - S.cam.y) * S.cam.z]; };
const toTile = (sx, sy) => unIso(S.cam.x + (sx - view.w / 2) / S.cam.z, S.cam.y + (sy - view.h / 2) / S.cam.z);
function centerOn(x, y) { [S.cam.x, S.cam.y] = iso(x, y); clampCam(); needDraw = true; }
function clampCam() {
  const [lx] = iso(0, MAP_H), [rx] = iso(MAP_W, 0), [, ty] = iso(0, 0), [, by] = iso(MAP_W, MAP_H);
  S.cam.x = Math.max(lx, Math.min(rx, S.cam.x)); S.cam.y = Math.max(ty, Math.min(by, S.cam.y));
  S.cam.z = Math.max(CONFIG.zoom[0], Math.min(CONFIG.zoom[1], S.cam.z));
}
const home = () => S.g.bld.find((b) => b.own === 0 && b.t === 'hall') || S.g.units.find((u) => u.own === 0);
function goHome() { const h = home(); if (h) centerOn(h.x + (h.t === 'hall' ? 1.5 : 0), h.y + (h.t === 'hall' ? 1.5 : 0)); }

/* ---------- Byggspöket: alltid mitt på kartan, kartan dras under det ---------- */
function ghost() {
  if (!S.build) return null;
  const s = BT[S.build.t].size, [tx, ty] = toTile(view.w / 2, view.h / 2), x = Math.round(tx - s / 2), y = Math.round(ty - s / 2);
  return { t: S.build.t, x, y, ok: canPlace(S.g, S.build.t, x, y) && afford(S.g, BT[S.build.t].cost) };
}

/* ---------- Loopen ---------- */
let last = performance.now(), lastDraw = 0, saveAt = 0, hidden = false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.25, (now - last) / 1000); last = now;
  if (!S.g || hidden) return;
  if (!S.paused && !S.sheet) {
    const steps = tick(S.g, dt * S.set.speed);
    if (steps) { needDraw = true; events(); }
    saveAt += dt;
    if (saveAt > CONFIG.autosave) { saveAt = 0; persist(); }
  }
  const moving = S.g.units.some((u) => u.moving || u.act);
  if (now - lastDraw < 1000 / CONFIG.fps || (!needDraw && !moving)) return;
  lastDraw = now; needDraw = false;
  draw(ctx, S.g, S.cam, view, { sel: S.sel, ghost: ghost(), dpr, t: now / 1000, grid: S.set.grid });
  drawMini(mctx, S.g, mini.width, S.cam, view);
  if (rect) drawRect();
  if (flash) drawFlash(now);
  renderHud(); renderPanel();
}
// Händelser från spelet → snackbar.
function events() {
  const ev = S.g.ev.splice(0);
  for (const e of ev) {
    if (e.k === 'met') { snackbar(`Du har upptäckt ett främmande folk i ${e.dir}!`, 'Visa', () => { const h = S.g.bld.find((b) => b.own === 1 && b.t === 'hall'); if (h) centerOn(h.x + 1.5, h.y + 1.5); }, 7000); if (navigator.vibrate) navigator.vibrate(30); }
    else if (e.k === 'built') snackbar(`${BT[e.t].name} är klar`);
    else if (e.k === 'explored') snackbar('Spejaren har utforskat allt den når');
  }
}

/* ---------- Toppraden ---------- */
let lastHud = '';
function renderHud() {
  const g = S.g, key = KINDS.map((k) => fmt(g.res[k])).join() + popUsed(g) + '/' + popCap(g) + S.paused;
  if (key === lastHud) return; lastHud = key;
  hud.replaceChildren(
    ...KINDS.map((k) => el('span', { class: 'res', title: KIND_NAME[k] }, el('span', { 'aria-hidden': 'true', text: ICON[k] }), el('b', { 'data-no-tr': '', text: fmt(g.res[k]) }))),
    el('span', { class: 'res' + (popUsed(g) >= popCap(g) ? ' full' : ''), title: 'Befolkning' }, el('span', { 'aria-hidden': 'true', text: '👥' }), el('b', { 'data-no-tr': '', text: popUsed(g) + '/' + popCap(g) })),
    btn(S.paused ? '▶' : '⏸', 'pause', { class: 'icon-btn', 'aria-label': S.paused ? 'Fortsätt' : 'Paus' }),
    btn('☰', 'menu', { class: 'icon-btn', 'aria-label': 'Meny' }));
}

/* ---------- Panelen nedtill: det valda och knappar för det ---------- */
function selection() {
  const g = S.g, units = [], blds = [], nodes = [];
  for (const id of S.sel) { const u = g.units.find((x) => x.id === id); if (u) units.push(u); else { const b = bldById(g, id); if (b) blds.push(b); else { const n = nodeById(g, id); if (n && n.amt > 0) nodes.push(n); } } }
  return { units, blds, nodes };
}
const buildBtns = () => BUILDABLE.map((t) => el('button', { type: 'button', class: 'tool' + (afford(S.g, BT[t].cost) ? '' : ' poor'), 'data-act': 'build', 'data-t': t },
  el('span', { class: 'ti', 'aria-hidden': 'true', text: B_ICON[t] }), el('span', { text: BT[t].name }), el('small', { 'data-no-tr': '', text: costText(BT[t].cost) })));
function renderPanel() {
  const g = S.g, sel = selection(), idle = idleVils(g).length;
  let title, info = '', tools = [];
  if (S.build) {
    const gh = ghost(), t = S.build.t;
    title = 'Placera: ' + BT[t].name; info = gh.ok ? 'Dra kartan så att huset hamnar rätt.' : afford(g, BT[t].cost) ? 'Går inte här – dra kartan till fri, utforskad mark.' : 'Inte tillräckligt med resurser.';
    tools = [btn('✕ Avbryt', 'back', { class: 'tool wide' }), btn('✓ Bygg', 'place', { class: 'tool wide primary', disabled: gh.ok ? null : true })];
  } else if (sel.units.length) {
    const vils = sel.units.filter((u) => u.t === 'vil'), sc = sel.units.filter((u) => u.t === 'scout');
    title = sel.units.length === 1 ? U_NAME[sel.units[0].t] : `${sel.units.length} enheter`;
    const u = sel.units[0];
    info = sel.units.length === 1 ? taskText(u) : `${vils.length} bybor, ${sc.length} spejare`;
    if (vils.length) tools = buildBtns();
    if (sc.length) tools.push(btn('🧭 Utforska', 'explore', { class: 'tool' }));
    if (vils.some((v) => v.man)) tools.push(btn('⚖ Till fördelningen', 'release', { class: 'tool' }));
  } else if (sel.blds.length) {
    const b = sel.blds[0];
    title = B_ICON[b.t] + ' ' + BT[b.t].name + (b.own ? ' (främmande)' : '');
    if (b.own) info = 'Ett annat folks läger.';
    else if (b.prog < 1) { info = `Byggs: ${Math.floor(b.prog * 100)} %`; tools = [btn('✕ Avbryt bygget', 'cancelsite', { class: 'tool' })]; }
    else if (b.t === 'hall') {
      info = b.q.length ? `Tränar ${b.q.length} bybor (${Math.ceil(b.q[0].left)} s)` : popUsed(g) >= popCap(g) ? 'Fullt – bygg fler hus' : 'Tar emot alla resurser';
      tools = [el('button', { type: 'button', class: 'tool' + (afford(g, UNIT_COST.vil) ? '' : ' poor'), 'data-act': 'train', 'data-hold': 'train5' }, el('span', { class: 'ti', 'aria-hidden': 'true', text: '👤' }), el('span', { text: 'Bybo' }), el('small', { 'data-no-tr': '', text: costText(UNIT_COST.vil) })),
        b.q.length ? btn('↶ Ta bort', 'untrain', { class: 'tool' }) : null,
        el('label', { class: 'tool check-tool' }, el('input', { type: 'checkbox', 'data-on': 'autotrain', checked: g.autoTrain ? true : null }), el('span', { text: '🔁 Hela tiden' }))];
    } else info = BT[b.t].drop.length ? 'Tar emot ' + BT[b.t].drop.map((k) => KIND_NAME[k].toLowerCase()).join(' och ') : '+5 befolkning';
  } else if (sel.nodes.length) {
    const n = sel.nodes[0]; title = ICON[n.k] + ' ' + KIND_NAME[n.k]; info = `${Math.ceil(n.amt)} kvar`;
  } else {
    title = ERA; info = 'Tryck på en bybo, eller välj ett bygge.';
    tools = buildBtns();
  }
  const top = [el('div', { class: 'p-title' }, el('b', { text: title }), el('span', { class: 'muted', text: info })),
    S.sel.size && !S.build ? btn('✕', 'back', { class: 'icon-btn', 'aria-label': 'Avmarkera' }) : null];
  const quick = S.build ? [] : [btn(`💤 ${idle}`, 'idle', { class: 'chip' + (idle ? ' warn' : ''), 'aria-label': 'Lediga bybor', title: 'Lediga bybor' }), btn('⚖ Fördela', 'alloc', { class: 'chip' }), btn('🏰', 'home', { class: 'chip', 'aria-label': 'Till stadskärnan' }), btn('🔍', 'zoom', { class: 'chip', 'aria-label': 'Zooma' })];
  const key = JSON.stringify([title, info, tools.map((t) => (t ? t.className + t.textContent + t.disabled : '')), idle, S.sel.size, !!S.build, g.autoTrain]);
  if (key === lastPanel) return; lastPanel = key;
  panel.replaceChildren(el('div', { class: 'p-head' }, ...top), el('div', { class: 'p-quick' }, ...quick), el('div', { class: 'p-tools' + (S.build ? ' two' : '') }, ...tools));
}
function taskText(u) {
  if (u.t === 'scout') return u.task === 'explore' ? 'Utforskar' : u.task === 'move' ? 'Går' : 'Väntar';
  if (u.task === 'build') return 'Bygger';
  if (u.task === 'gather' || u.task === 'drop') return 'Samlar ' + KIND_NAME[u.job].toLowerCase() + (u.carry ? ` (${Math.floor(u.carry.n)})` : '');
  if (u.task === 'move') return 'Går';
  return u.man ? 'Väntar på order' : 'Ledig';
}

/* ---------- Ark (<dialog>) ---------- */
function sheets() {
  fill(dlg, S.sheet); fill(dlg2, S.sheet2);
}
function fill(d, sh) {
  if (!sh) { if (d.open) d.close(); d.replaceChildren(); return; }
  const keep = d.open ? d.querySelector('.sheet-body')?.scrollTop || 0 : 0;
  d.replaceChildren(el('div', { class: 'sheet-body' }, ...safe(() => menu.SHEETS[sh.kind]())));
  if (!d.open) d.showModal();
  if (keep) d.querySelector('.sheet-body').scrollTop = keep;
}
function safe(fn) {
  try { return [fn()].flat(Infinity).filter(Boolean); } catch (e) {
    return [el('section', { class: 'card err' }, el('h2', { text: 'Något gick fel' }), el('p', { class: 'muted', text: String((e && e.message) || e).slice(0, 200) }), btn('Ladda om', 'reload', { class: 'btn' }))];
  }
}
for (const d of [dlg, dlg2]) {
  d.addEventListener('cancel', (ev) => { ev.preventDefault(); back(); });
  d.addEventListener('click', (ev) => { if (ev.target === d) back(); });
}
function render() { sheets(); lastPanel = ''; lastHud = ''; needDraw = true; if (S.g) { renderHud(); renderPanel(); } syncHistory(); }

/* ---------- Bakåt: varje lager är ett steg i historiken ---------- */
let histDepth = 0, ownNav = false;
function syncHistory() {
  if (ownNav) return;
  const d = layerDepth(S);
  if (d > histDepth) { for (let i = histDepth + 1; i <= d; i++) history.pushState({ cb: 1, depth: i }, ''); histDepth = d; }
  else if (d < histDepth) { const k = histDepth - d; histDepth = d; ownNav = true; history.go(-k); }
}
addEventListener('popstate', (e) => {
  const target = (e.state && e.state.depth) || 0;
  if (ownNav) { ownNav = false; histDepth = target; syncHistory(); return; }
  while (layerDepth(S) > target && closeTop(S));
  histDepth = layerDepth(S);
  render();
});
function back() { if (topLayer(S)) { closeTop(S); render(); } }

/* ---------- Pekstyrning på kartan ---------- */
const pts = new Map();
let gesture = null, rect = null, holdTimer = 0, lastTap = { t: 0, x: 0, y: 0 };
canvas.addEventListener('pointerdown', (e) => {
  try { canvas.setPointerCapture(e.pointerId); } catch { /* syntetiska händelser */ }
  pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY, x0: e.offsetX, y0: e.offsetY });
  clearTimeout(holdTimer);
  if (pts.size === 2) {   // nyp: zoom och flytt med två fingrar
    const [a, b] = [...pts.values()];
    gesture = { kind: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), z: S.cam.z, cx: S.cam.x, cy: S.cam.y, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    rect = null; return;
  }
  gesture = { kind: 'tap', cx: S.cam.x, cy: S.cam.y };
  if (!S.build) holdTimer = setTimeout(() => {   // håll kvar: markeringsruta
    const p = pts.get(e.pointerId);
    if (gesture && gesture.kind === 'tap' && p) { gesture = { kind: 'rect' }; rect = { x0: p.x0, y0: p.y0, x1: p.x, y1: p.y }; if (navigator.vibrate) navigator.vibrate(15); needDraw = true; }
  }, CONFIG.hold);
});
canvas.addEventListener('pointermove', (e) => {
  const p = pts.get(e.pointerId); if (!p || !gesture) return;
  p.x = e.offsetX; p.y = e.offsetY;
  if (gesture.kind === 'pinch' && pts.size === 2) {
    const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    S.cam.z = gesture.z * d / Math.max(10, gesture.d);
    clampCam();
    S.cam.x = gesture.cx - (mx - gesture.mx) / S.cam.z; S.cam.y = gesture.cy - (my - gesture.my) / S.cam.z;
    clampCam(); needDraw = true; return;
  }
  if (gesture.kind === 'rect') { rect.x1 = p.x; rect.y1 = p.y; needDraw = true; return; }
  if (gesture.kind === 'tap' && Math.hypot(p.x - p.x0, p.y - p.y0) > 8) { gesture.kind = 'pan'; clearTimeout(holdTimer); }
  if (gesture.kind === 'pan') { S.cam.x = gesture.cx - (p.x - p.x0) / S.cam.z; S.cam.y = gesture.cy - (p.y - p.y0) / S.cam.z; clampCam(); needDraw = true; if (S.build) lastPanel = ''; }
});
function endPointer(e) {
  const p = pts.get(e.pointerId); pts.delete(e.pointerId); clearTimeout(holdTimer);
  if (!gesture || !p) return;
  if (gesture.kind === 'pinch') { if (pts.size === 0) gesture = null; else { const q = [...pts.values()][0]; q.x0 = q.x; q.y0 = q.y; gesture = { kind: 'pan', cx: S.cam.x, cy: S.cam.y }; } return; }
  if (e.type === 'pointerup') {
    if (gesture.kind === 'rect') selectRect();
    else if (gesture.kind === 'tap') tap(p.x, p.y);
  }
  gesture = null; rect = null; needDraw = true;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); S.cam.z *= e.deltaY < 0 ? 1.12 : 1 / 1.12; clampCam(); needDraw = true; }, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Vad finns under fingret? Egna och synliga enheter först (en bit ovanför fötterna), sedan byggnad och resurs på rutan.
function hitAt(sx, sy) {
  const g = S.g, z = S.cam.z;
  let best = null, bd = 18 * Math.max(1, z * 0.8);
  for (const u of g.units) {
    if (u.own !== 0 && !g.vis[Math.floor(u.y) * MAP_W + Math.floor(u.x)]) continue;
    const [x, y] = toScreen(u.x, u.y), d = Math.hypot(sx - x, sy - (y - 9 * z));
    if (d < bd) { bd = d; best = u; }
  }
  if (best) return { u: best };
  const [tx, ty] = toTile(sx, sy), x = Math.floor(tx), y = Math.floor(ty);
  if (!inMap(x, y) || !g.explored[y * MAP_W + x]) return { x, y };
  const b = g.blk[y * MAP_W + x];
  if (b > 0) return { b: bldById(g, b), x, y };
  if (b < 0) return { n: nodeById(g, -b), x, y };
  // träd och hus sticker upp: prova rutan ovanför också
  for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0]]) { const v = inMap(x + dx, y + dy) ? g.blk[(y + dy) * MAP_W + x + dx] : 0; if (v > 0) return { b: bldById(g, v), x, y }; }
  return { x, y };
}
function tap(sx, sy) {
  const g = S.g;
  if (S.build) { const [tx, ty] = toTile(sx, sy); centerOn(tx, ty); lastPanel = ''; return; }
  const h = hitAt(sx, sy), now = performance.now();
  const dbl = now - lastTap.t < 320 && Math.hypot(sx - lastTap.x, sy - lastTap.y) < 30;
  lastTap = { t: now, x: sx, y: sy };
  const mine = [...S.sel].map((id) => g.units.find((u) => u.id === id && u.own === 0)).filter(Boolean);
  if (h.u && h.u.own === 0) {
    if (dbl) selectType(h.u.t); else { S.sel.clear(); S.sel.add(h.u.id); }
    return render();
  }
  if (mine.length && inMap(h.x, h.y)) {   // order till markerade
    const k = order(g, mine.map((u) => u.id), h.x, h.y);
    if (k) mark(h.x, h.y, k);
    needDraw = true; lastPanel = ''; return;
  }
  S.sel.clear();
  if (h.u) S.sel.add(h.u.id); else if (h.b) S.sel.add(h.b.id); else if (h.n) S.sel.add(h.n.id);
  render();
}
let flash = null;
const FLASH = { move: '#ffffff', gather: '#ffd166', build: '#7ee08a' };
function drawFlash(now) {   // kort ring där ordern gavs
  const a = (now - flash.t) / 600; if (a > 1) { flash = null; return; }
  const [x, y] = toScreen(flash.x + 0.5, flash.y + 0.5), z = S.cam.z;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1 - a; ctx.strokeStyle = FLASH[flash.k] || '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x, y, (6 + a * 10) * z, (3 + a * 5) * z, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; needDraw = true;
}
function mark(x, y, k) { flash = { x, y, k, t: performance.now() }; if (navigator.vibrate) navigator.vibrate(8); }
// Dubbeltryck: alla egna av samma sort som syns på skärmen.
function selectType(t) {
  S.sel.clear();
  for (const u of S.g.units) if (u.own === 0 && u.t === t) { const [x, y] = toScreen(u.x, u.y); if (x > 0 && y > 0 && x < view.w && y < view.h) S.sel.add(u.id); }
}
function selectRect() {
  const x0 = Math.min(rect.x0, rect.x1), x1 = Math.max(rect.x0, rect.x1), y0 = Math.min(rect.y0, rect.y1), y1 = Math.max(rect.y0, rect.y1);
  S.sel.clear();
  for (const u of S.g.units) if (u.own === 0) { const [x, y] = toScreen(u.x, u.y); if (x >= x0 && x <= x1 && y - 9 * S.cam.z >= y0 - 10 && y - 9 * S.cam.z <= y1 + 10) S.sel.add(u.id); }
  render();
}
function drawRect() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
  const x = Math.min(rect.x0, rect.x1), y = Math.min(rect.y0, rect.y1), w = Math.abs(rect.x1 - rect.x0), h = Math.abs(rect.y1 - rect.y0);
  ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h); ctx.setLineDash([]);
}
// Minikartan: tryck för att hoppa dit.
mini.addEventListener('pointerdown', (e) => { if (!S.g) return; const [x, y] = miniToTile(e.offsetX, e.offsetY, mini.width); centerOn(x, y); });

/* ---------- Knappar ---------- */
const ACTS = {
  ...menu.ACTS,
  back: () => back(),
  close: () => back(),
  reload: () => location.reload(),
  pause: () => { S.paused = !S.paused; render(); },
  menu: () => { S.sheet = { kind: 'menu' }; render(); },
  alloc: () => { S.sheet = { kind: 'alloc' }; render(); },
  home: () => goHome(),
  zoom: () => { S.cam.z = S.cam.z > 1.8 ? 1.1 : 2.4; clampCam(); needDraw = true; },
  idle: () => {   // nästa lediga bybo
    const list = idleVils(S.g); if (!list.length) { snackbar('Inga lediga bybor'); return; }
    idleI = (idleI + 1) % list.length; const u = list[idleI];
    S.sel.clear(); S.sel.add(u.id); centerOn(u.x, u.y); render();
  },
  build: (t) => {
    const k = t.dataset.t;
    if (!afford(S.g, BT[k].cost)) { snackbar('Inte tillräckligt: ' + costText(BT[k].cost)); return; }
    S.sel.clear(); S.build = { t: k };
    // spöket börjar på närmaste lediga plats runt mitten av skärmen
    const s = BT[k].size, [cx, cy] = toTile(view.w / 2, view.h / 2);
    outer: for (let d = 0; d < 12; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
      const x = Math.round(cx - s / 2) + dx, y = Math.round(cy - s / 2) + dy;
      if (canPlace(S.g, k, x, y)) { centerOn(x + s / 2, y + s / 2); break outer; }
    }
    render();
  },
  place: () => {
    const gh = ghost(); if (!gh) return;
    const r = place(S.g, gh.t, gh.x, gh.y);
    if (r.error) { snackbar(r.error); return; }
    if (navigator.vibrate) navigator.vibrate(12);
    S.build = null; render();
    snackbar(BT[gh.t].name + ' placerad – byggarna går dit');
  },
  train: () => { const h = selection().blds[0]; if (!h) return; if (!train(S.g, h.id)) snackbar(popUsed(S.g) >= popCap(S.g) ? 'Fullt – bygg fler hus' : 'Inte tillräckligt med mat'); lastPanel = ''; },
  train5: () => { const h = selection().blds[0]; if (h) { const n = train(S.g, h.id, 'vil', 5); snackbar(n ? `${n} bybor i kö` : 'Kan inte träna fler nu'); lastPanel = ''; } },
  untrain: () => { const h = selection().blds[0]; if (h) untrain(S.g, h.id); lastPanel = ''; },
  autotrain: (t) => { S.g.autoTrain = t.checked; if (t.checked) { const h = S.g.bld.find((b) => b.own === 0 && b.t === 'hall' && b.prog >= 1); if (h && !h.q.length) train(S.g, h.id); } lastPanel = ''; },
  cancelsite: () => { const b = selection().blds[0]; if (b && cancelSite(S.g, b.id)) { S.sel.clear(); render(); snackbar('Bygget avbröts, resurserna är tillbaka'); } },
  explore: () => { for (const u of selection().units) if (u.t === 'scout') explore(S.g, u.id); lastPanel = ''; snackbar('Spejaren utforskar'); },
  release: () => { release(S.g, [...S.sel]); lastPanel = ''; snackbar('Byborna följer fördelningen igen'); },
};
let idleI = -1;
const ctxObj = { render, dirty: () => { needDraw = true; }, newGame: startNew };
let holdBtn = 0, held = false;
document.addEventListener('pointerdown', (e) => {   // håll på en knapp med data-hold (t.ex. 5 bybor)
  const t = e.target.closest('[data-hold]'); if (!t) return;
  held = false; clearTimeout(holdBtn);
  holdBtn = setTimeout(() => { held = true; const f = ACTS[t.dataset.hold]; if (f) f(t, ctxObj); if (navigator.vibrate) navigator.vibrate(20); }, 500);
});
document.addEventListener('pointerup', () => clearTimeout(holdBtn));
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-act]'); if (!t || t.disabled) return;
  if (held && t.dataset.hold) { held = false; return; }
  const f = ACTS[t.dataset.act]; if (f) f(t, ctxObj);
});
document.addEventListener('change', (e) => { const t = e.target.closest('[data-on]'); if (!t) return; const f = ACTS[t.dataset.on]; if (f) f(t, ctxObj); });

/* ---------- Sparning och start ---------- */
function persist() { if (S.g && !saveGame(S.g)) snackbar('Kunde inte spara – lagringen är full'); }
document.addEventListener('visibilitychange', () => {
  hidden = document.hidden;
  if (hidden) persist(); else { last = performance.now(); needDraw = true; }
});
addEventListener('pagehide', persist);
function startNew() {
  S.g = newGame(); S.sel.clear(); S.build = null; S.sheet = null; S.sheet2 = null; S.paused = false;
  persist(); goHome(); render();
  snackbar('Ett nytt läger! Placera ett hus, så går byggarna dit.', null, null, 5000);
}
function onImported() { S.sel.clear(); S.build = null; S.sheet = null; S.sheet2 = null; if (!S.g) S.g = newGame(); goHome(); render(); }

function start() {
  document.getElementById('version').textContent = self.APP_VERSION || '';
  resize();
  initSprites(dpr);
  initData({ render, persist, onImported });   // först: felrutan ska kunna nå Data (backup, radera)
  try { S.g = loadGame(); } catch { S.g = null; snackbar('Det sparade spelet gick inte att läsa – ett nytt startas. Läs in en backup under Meny → Data.', null, null, 8000); }
  if (S.g) { goHome(); render(); setTimeout(maybeAskBackup, 3000); } else startNew();
  history.replaceState({ cb: 1, depth: 0 }, '');
  requestAnimationFrame(frame);
  if (self.I18N && self.I18N.ask) self.I18N.ask();
  registerSW();
}
// Service workern registreras via en Trusted Types-policy som bara släpper igenom sw.js (STANDARD 3).
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  let url = 'sw.js';
  if (self.trustedTypes && self.trustedTypes.createPolicy) {
    try { url = self.trustedTypes.createPolicy('cb-sw', { createScriptURL: (u) => { if (u !== 'sw.js') throw new Error('sw'); return u; } }).createScriptURL('sw.js'); } catch { /* policyn finns redan */ }
  }
  // Ny version (användaren 2026-12-23): när en ny service worker tar över visas "Ladda om" tills man trycker.
  // Spelet sparas först, så inget går förlorat. Letar efter uppdatering varje gång spelet visas igen.
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register(url, { updateViaCache: 'none' }).then((reg) => {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => { /* offline fungerar ändå när filerna redan finns */ });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) snackbar('Ny version finns', 'Ladda om', () => { persist(); location.reload(); }, 0); });
}
try { start(); } catch (e) {
  document.getElementById('version').textContent = self.APP_VERSION || '?';
  panel.replaceChildren(el('section', { class: 'card err' }, el('h2', { text: 'Något gick fel' }), el('p', { class: 'muted', text: String((e && e.message) || e).slice(0, 200) }),
    el('p', { class: 'muted', text: 'Spara en backup under Meny → Data, eller börja om.' }), btn('Ladda om', 'reload', { class: 'btn' }), btn('Meny', 'menu', { class: 'btn' })));
}
// testkrokar (bara läsning) för UI-testerna
self.CB = { S, toTile, toScreen };
