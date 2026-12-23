// app.js – Conquest buddy: start, spelloopen, pekstyrning (tryck, dra, håll + dra, nyp), panelen nedtill, ark och Bakåt.
// Spellogiken ligger i game.js, ritningen i render.js, sparningen i store.js. Rendering av gränssnittet bara via el().
import { TECH, TECH_IDS, techState, research, newGame, tick, order, place, canPlace, train, untrain, cancelSite, explore, release, idleVils, BT, UT, BUILD_TABS, KINDS, AGES, CIVS, MILITARY, popUsed, popCap, afford, MAP_W, MAP_H, inMap, bldById, nodeById, unitCost, bldCost, unlocked, ageUp, buildRing, planRing, charge, regroup, army, uMax, bMax, setSize, MAX_FOES, wallLine, FORMS, FORM_IDS, CAT, CATS, formMove } from './game.js';
import { initSprites, draw, drawMini, miniToTile, iso, unIso } from './render.js';
import { loadGame, saveGame, saveSettings } from './store.js';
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
const B_ICON = { hall: '🏰', house: '🏠', mill: '🌾', lumber: '🪓', mine: '⛏️', wall: '🧱', gate: '🚪', tower: '🗼', barracks: '⚔️', stable: '🐎', foundry: '🔥' };
const U_ICON = { vil: '👤', scout: '🧭', spear: '🛡️', bow: '🏹', light: '🐴', rider: '🐎', sword: '⚔️', xbow: '🎯', gun: '🔫', medic: '🩹', cannon: '💣', ram: '🪵' };
const TAB_NAME = { eco: 'Ekonomi', def: 'Försvar', army: 'Armé' };
const canvas = document.getElementById('map'), ctx = canvas.getContext('2d', { alpha: false });
const mini = document.getElementById('mini'), mctx = mini.getContext('2d');
const pausedChip = document.getElementById('paused'), hud = document.getElementById('hud'), panel = document.getElementById('panel'), dlg = document.getElementById('sheet'), dlg2 = document.getElementById('sheet2');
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
// Mur runt basen (0.5): ramen är det du ser på skärmen – zooma ut för en större mur, in för en mindre.
function ringBox() {
  const z = S.cam.z, [cx, cy] = toTile(view.w / 2, view.h / 2), r = Math.max(2, Math.floor(Math.min(view.w / (64 * z), view.h / (32 * z)) * 0.98));
  return { x0: Math.round(cx) - r, y0: Math.round(cy) - r, x1: Math.round(cx) + r, y1: Math.round(cy) + r };
}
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
  if (S.build.t === 'ring') { const box = ringBox(), plan = planRing(S.g, 0, box), cost = plan.reduce((n, p) => n + BT[p.t].cost.stone, 0); return { t: 'ring', box, plan, cost, ok: plan.length > 0 }; }
  const s = BT[S.build.t].size, [tx, ty] = toTile(view.w / 2, view.h / 2), x = Math.round(tx - s / 2), y = Math.round(ty - s / 2);
  if (S.build.t === 'wall' && S.build.from) {   // mur från startpunkten till mitten av skärmen
    const plan = wallLine(S.g, S.build.from, [x, y]), cost = plan.length * bldCost(S.g, 'wall').stone;
    return { t: 'line', from: S.build.from, x, y, plan, cost, ok: plan.length > 0 && S.g.res.stone >= bldCost(S.g, 'wall').stone };
  }
  return { t: S.build.t, x, y, ok: canPlace(S.g, S.build.t, x, y) && afford(S.g, bldCost(S.g, S.build.t)) };
}

/* ---------- Loopen ---------- */
let last = performance.now(), lastDraw = 0, saveAt = 0, hidden = false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.25, (now - last) / 1000); last = now;
  if (!S.g || hidden) return;
  setSize(S.g.size);   // kartans storlek följer spelet som visas (en backup kan ha läst in en annan)
  if (!S.paused && !S.sheet && !S.g.over) {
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
  pausedChip.hidden = !S.paused || !!S.sheet;
  if (flash) drawFlash(now);
  renderHud(); renderPanel();
}
// Händelser från spelet → snackbar.
function events() {
  const ev = S.g.ev.splice(0);
  for (const e of ev) {
    if (e.k === 'met') { snackbar(`Du har upptäckt ${CIVS[S.g.civ[e.own || 1]].name} i ${e.dir}!`, 'Visa', () => { const h = S.g.bld.find((b) => b.own === (e.own || 1) && b.t === 'hall'); if (h) centerOn(h.x + 1.5, h.y + 1.5); }, 7000); if (navigator.vibrate) navigator.vibrate(30); }
    else if (e.k === 'built') snackbar(`${BT[e.t].name} är klar`);
    else if (e.k === 'walls') snackbar('Muren är klar');
    else if (e.k === 'explored') snackbar('Spejaren har utforskat allt den når');
    else if (e.k === 'alarm') { snackbar('Fienden anfaller!', 'Visa', () => centerOn(e.x, e.y), 8000); if (navigator.vibrate) navigator.vibrate([60, 60, 60]); }
    else if (e.k === 'tech' && !e.own) snackbar(`${TECH[e.tech].name} är klar: ${TECH[e.tech].desc.toLowerCase()}`, null, null, 5000);
    else if (e.k === 'fell') snackbar(`${CIVS[S.g.civ[e.own]].name} har fallit!`, null, null, 6000);
    else if (e.k === 'age') snackbar(e.own ? `${CIVS[S.g.civ[e.own]].name} har nått ${AGES[e.n].name}` : `Ditt folk har nått ${AGES[e.n].name}!`, null, null, e.own ? 5000 : 6000);
    else if (e.k === 'lostb') snackbar(`${BT[e.t].name} förstördes`);
    else if (e.k === 'won' || e.k === 'lost') { persist(); S.build = null; S.sel.clear(); S.sheet = { kind: 'over' }; render(); if (navigator.vibrate) navigator.vibrate(e.k === 'won' ? [40, 40, 120] : 200); }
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
// Armén: kategorier att välja var för sig (bas = soldaterna som valdes; chipen filtrerar) och formation.
function armyRows(g, mil) {
  const alive = (id) => g.units.find((u) => u.id === id && u.own === 0 && MILITARY.includes(u.t));
  const fromBase = () => (S.armyBase || []).map(alive).filter((u) => u && S.cats.has(CAT[u.t]));
  const cur = fromBase();
  if (!S.armyBase || cur.length !== S.sel.size || cur.some((u) => !S.sel.has(u.id))) { S.armyBase = mil.map((u) => u.id); S.cats = new Set(Object.keys(CATS)); }
  const base = S.armyBase.map(alive).filter(Boolean), n = (k) => base.filter((u) => CAT[u.t] === k).length;
  const kinds = Object.keys(CATS).filter((k) => n(k));
  const chip = (act, v, on, text) => el('button', { type: 'button', class: 'chip' + (on ? ' on' : ''), 'data-act': act, 'data-v': v, 'aria-pressed': String(on), text });
  const rows = [];
  if (kinds.length > 1) rows.push(el('div', { class: 'p-row' }, chip('cat', 'all', kinds.every((k) => S.cats.has(k)), 'Alla'), ...kinds.map((k) => chip('cat', k, S.cats.has(k), `${CATS[k]} ${n(k)}`))));
  rows.push(el('div', { class: 'p-row' }, el('span', { class: 'muted small', text: 'Formation' }), ...FORM_IDS.map((k) => chip('form', k, (S.set.form || 'line') === k, FORMS[k]))));
  return rows;
}
function selection() {
  const g = S.g, units = [], blds = [], nodes = [];
  for (const id of S.sel) { const u = g.units.find((x) => x.id === id); if (u) units.push(u); else { const b = bldById(g, id); if (b) blds.push(b); else { const n = nodeById(g, id); if (n && n.amt > 0) nodes.push(n); } } }
  return { units, blds, nodes };
}
const tool = (act, icon, name, cost, props = {}) => el('button', { type: 'button', class: 'tool' + (props.poor ? ' poor' : ''), 'data-act': act, ...props, poor: null },
  el('span', { class: 'ti', 'aria-hidden': 'true', text: icon }), el('span', { text: name }), cost ? el('small', { 'data-no-tr': '', text: cost }) : null);
// Byggen i tre flikar: Ekonomi, Försvar (mur, port, torn, mur runt basen) och Armé. Låsta visar vilken ålder som krävs.
function buildBtns() {
  const g = S.g, tab = BUILD_TABS[S.tab] ? S.tab : 'eco';
  const list = BUILD_TABS[tab].map((t) => unlocked(g, t)
    ? tool('build', B_ICON[t], BT[t].name, costText(bldCost(g, t)), { 'data-t': t, poor: !afford(g, bldCost(g, t)) })
    : tool('build', B_ICON[t], BT[t].name, '🔒 ' + AGES[BT[t].age].name, { 'data-t': t, poor: true }));
  if (tab === 'def') list.push(tool('ring', '🏯', 'Mur runt basen', ''));
  return list;
}
const tabs = () => el('div', { class: 'p-tabs', role: 'tablist' }, Object.keys(BUILD_TABS).map((k) => el('button', { type: 'button', role: 'tab', class: 'tab' + ((S.tab || 'eco') === k ? ' on' : ''), 'aria-selected': String((S.tab || 'eco') === k), 'data-act': 'tab', 'data-v': k, text: TAB_NAME[k] })));
function trainBtns(b) {
  const g = S.g, out = [];
  for (const t of BT[b.t].trains || []) {
    if (!unlocked(g, t)) { out.push(tool('noop', U_ICON[t], UT[t].name, '🔒 ' + AGES[UT[t].age].name, { poor: true, disabled: true })); continue; }
    out.push(tool('train', U_ICON[t], UT[t].name, costText(unitCost(g, t)), { 'data-u': t, 'data-hold': 'train5', poor: !afford(g, unitCost(g, t)) }));
  }
  if (b.t === 'hall' && g.age[0] + 1 < AGES.length) {
    const next = AGES[g.age[0] + 1], busy = b.q.some((x) => x.t === 'age');
    out.push(tool('ageup', '⬆️', busy ? 'Utvecklas…' : next.name, costText(next.cost), { poor: busy || !afford(g, next.cost), disabled: busy ? true : null }));
  }
  for (const k of TECH_IDS.filter((k) => TECH[k].at === b.t)) {   // uppgraderingar (teknikträdet)
    const T = TECH[k], st = techState(g, k);
    if (st === 'done') out.push(tool('noop', '✅', T.name, T.desc, { disabled: true, class: 'tool done' }));
    else if (st === 'locked') out.push(tool('noop', '🔒', T.name, '🔒 ' + AGES[T.age].name, { poor: true, disabled: true }));
    else out.push(tool('research', '📜', T.name, st === 'busy' ? 'Forskas…' : costText(T.cost), { 'data-k': k, poor: st === 'busy' || !afford(g, T.cost), disabled: st === 'busy' ? true : null, title: T.desc }));
  }
  if (b.q.length) out.push(btn('↶ Ta bort', 'untrain', { class: 'tool' }));
  if (b.t === 'hall') out.push(el('label', { class: 'tool check-tool' }, el('input', { type: 'checkbox', 'data-on': 'autotrain', checked: g.autoTrain ? true : null }), el('span', { text: '🔁 Bybor hela tiden' })));
  return out;
}
const hp = (o, max) => ` · ❤ ${Math.ceil(o.hp)}/${max}`;
function renderPanel() {
  const g = S.g, sel = selection(), idle = idleVils(g).length, nArmy = army(g).length;
  let title, info = '', tools = [], showTabs = false;
  if (S.build && S.build.t === 'ring') {
    const gh = ghost(), have = Math.floor(g.res.stone);
    title = '🏯 Mur runt basen';
    info = gh.ok ? `Muren följer det du ser: zooma och dra kartan för att rama in. ${gh.plan.length} delar, ${gh.cost} sten (du har ${have}).` : 'Ingen fri mark att mura på här – dra eller zooma kartan.';
    tools = [btn('✕ Avbryt', 'back', { class: 'tool wide' }), btn('✓ Bygg mur', 'ringok', { class: 'tool wide primary', disabled: gh.ok ? null : true })];
  } else if (S.build && S.build.t === 'wall') {
    const gh = ghost(), have = Math.floor(g.res.stone);
    title = 'Placera: Mur';
    if (!S.build.from) {
      info = 'Dra kartan till där muren ska börja och tryck Börja här.';
      tools = [btn('✕ Avbryt', 'back', { class: 'tool wide' }), btn('📍 Börja här', 'wallfrom', { class: 'tool wide primary', disabled: inMap(gh.x, gh.y) && S.g.explored[gh.y * MAP_W + gh.x] ? null : true })];
    } else {
      info = gh.plan.length ? `Dra till slutet. ${gh.plan.length} bitar, ${gh.cost} sten (du har ${have}).` : 'Dra kartan till där muren ska sluta.';
      tools = [btn('✓ Klar', 'back', { class: 'tool wide' }), btn('✓ Bygg', 'wallto', { class: 'tool wide primary', disabled: gh.ok ? null : true })];
    }
  } else if (S.build) {
    const gh = ghost(), t = S.build.t;
    title = 'Placera: ' + BT[t].name; info = gh.ok ? (BT[t].size === 1 ? 'Dra kartan och tryck Bygg för varje bit. Klar när du är nöjd.' : 'Dra kartan så att huset hamnar rätt.') : afford(g, bldCost(g, t)) ? 'Går inte här – dra kartan till fri, utforskad mark.' : 'Inte tillräckligt med resurser.';
    tools = [btn(BT[t].size === 1 ? '✓ Klar' : '✕ Avbryt', 'back', { class: 'tool wide' }), btn('✓ Bygg', 'place', { class: 'tool wide primary', disabled: gh.ok ? null : true })];
  } else if (sel.units.length) {
    const vils = sel.units.filter((u) => u.t === 'vil'), sc = sel.units.filter((u) => u.t === 'scout'), mil = sel.units.filter((u) => MILITARY.includes(u.t));
    const u = sel.units[0];
    title = sel.units.length === 1 ? U_ICON[u.t] + ' ' + UT[u.t].name + (u.own ? ' (' + CIVS[g.civ[u.own]].name + ')' : '') : `${sel.units.length} enheter`;
    info = sel.units.length === 1 ? taskText(u) + hp(u, uMax(g, u)) : [vils.length ? `${vils.length} bybor` : '', mil.length ? `${mil.length} soldater` : '', sc.length ? `${sc.length} spejare` : ''].filter(Boolean).join(', ');
    if (u.own === 0) {
      if (vils.length) { tools = buildBtns(); showTabs = true; }
      if (mil.length) tools.push(btn('⚔ Anfall', 'charge', { class: 'tool' }), btn('🏰 Hem', 'regroup', { class: 'tool' }), ...armyRows(g, mil));
      if (sc.length) tools.push(btn('🧭 Utforska', 'explore', { class: 'tool' }));
      if (vils.some((v) => v.man)) tools.push(btn('⚖ Till fördelningen', 'release', { class: 'tool' }));
    }
  } else if (sel.blds.length) {
    const b = sel.blds[0];
    title = B_ICON[b.t] + ' ' + BT[b.t].name + (b.own ? ' (' + CIVS[g.civ[b.own]].name + ')' : '');
    if (b.own) info = 'Fiendens byggnad' + hp(b, bMax(g, b)) + '. Markera soldater och tryck här för att anfalla.';
    else if (b.prog < 1) { info = `Byggs: ${Math.floor(b.prog * 100)} %`; tools = [btn('✕ Avbryt bygget', 'cancelsite', { class: 'tool' })]; }
    else {
      const q = b.q[0];
      info = (q ? (q.t === 'age' ? `Utvecklas till ${AGES[g.age[0] + 1].name} (${Math.ceil(q.left)} s)` : q.t === 'tech' ? `Forskar: ${TECH[q.k].name} (${Math.ceil(q.left)} s)` : `Tränar ${b.q.length} (${Math.ceil(q.left)} s)`)
        : BT[b.t].trains && popUsed(g) >= popCap(g) ? 'Fullt – bygg fler hus' : BT[b.t].drop.length ? 'Tar emot ' + BT[b.t].drop.map((k) => KIND_NAME[k].toLowerCase()).join(' och ') : BT[b.t].pop ? '+5 befolkning' : BT[b.t].atk ? 'Skjuter på fiender inom ' + BT[b.t].rng + ' rutor' : b.t === 'gate' ? 'Ditt folk går igenom, fienden inte' : '') + hp(b, bMax(g, b));
      if (BT[b.t].trains || TECH_IDS.some((k) => TECH[k].at === b.t)) tools = trainBtns(b);
    }
  } else if (sel.nodes.length) {
    const n = sel.nodes[0]; title = ICON[n.k] + ' ' + KIND_NAME[n.k]; info = `${Math.ceil(n.amt)} kvar`;
  } else {
    title = CIVS[g.civ[0]].flag + ' ' + AGES[g.age[0]].name; info = 'Tryck på en bybo, eller välj ett bygge.';
    tools = buildBtns(); showTabs = true;
  }
  const top = [el('div', { class: 'p-title' }, el('b', { text: title }), el('span', { class: 'muted', text: info })),
    S.sel.size && !S.build ? btn('✕', 'back', { class: 'icon-btn', 'aria-label': 'Avmarkera' }) : null];
  const quick = S.build ? [] : [btn(`💤 ${idle}`, 'idle', { class: 'chip' + (idle ? ' warn' : ''), 'aria-label': 'Lediga bybor', title: 'Lediga bybor' }), btn('⚖ Fördela', 'alloc', { class: 'chip' }),
    btn(`⚔ ${nArmy}`, 'armysel', { class: 'chip', 'aria-label': 'Alla soldater', title: 'Alla soldater' }), btn('🏰', 'home', { class: 'chip', 'aria-label': 'Till stadskärnan' })];
  const key = JSON.stringify([title, info, tools.map((t) => (t ? t.className + t.textContent + t.disabled : '')), idle, nArmy, S.sel.size, !!S.build, g.autoTrain, showTabs, S.tab]);
  if (key === lastPanel) return; lastPanel = key;
  panel.replaceChildren(...[el('div', { class: 'p-head' }, ...top), el('div', { class: 'p-quick' }, ...quick), showTabs ? tabs() : null, el('div', { class: 'p-tools' + (S.build ? ' two' : '') }, ...tools)].filter(Boolean));
}
function taskText(u) {
  if (u.task === 'attack') return 'Slåss';
  if (u.t === 'scout') return u.task === 'explore' ? 'Utforskar' : u.task === 'move' ? 'Går' : 'Väntar';
  if (MILITARY.includes(u.t)) return u.task === 'move' ? 'Går' : 'Vaktar';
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
    clampCam(); needDraw = true; if (S.build) lastPanel = ''; return;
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
canvas.addEventListener('wheel', (e) => { e.preventDefault(); S.cam.z *= e.deltaY < 0 ? 1.12 : 1 / 1.12; clampCam(); needDraw = true; if (S.build) lastPanel = ''; }, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Vad finns under fingret? Enheter först (en bit ovanför fötterna), sedan byggnader med hela sin form i bilden
// (golvet och väggarna/taket ovanför, användaren 2026-12-23: svårt att träffa ett visst hus), sist resursen på rutan.
// Står byggnader bakom varandra vinner den som står närmast fram.
const BH = { hall: 44, house: 26, mill: 52, lumber: 20, mine: 30, barracks: 30, stable: 24, foundry: 34, tower: 46, wall: 14, gate: 20 };
function hitAt(sx, sy) {
  const g = S.g, z = S.cam.z;
  let best = null, bd = 14 * Math.max(1, z * 0.8);
  for (const u of g.units) {
    if (u.own !== 0 && !g.vis[Math.floor(u.y) * MAP_W + Math.floor(u.x)]) continue;
    const [x, y] = toScreen(u.x, u.y), d = Math.hypot(sx - x, sy - (y - 9 * z));
    if (d < bd) { bd = d; best = u; }
  }
  if (best) return { u: best };
  const [tx, ty] = toTile(sx, sy), x = Math.floor(tx), y = Math.floor(ty);
  let hb = null, depth = -1;
  for (const b of g.bld) {
    const s = BT[b.t].size;
    if (!g.explored[b.y * MAP_W + b.x]) continue;
    // golvets romb förlängd uppåt med byggnadens höjd: punkten träffar om den ligger ovanför golvet men under taket
    const [cx, cy] = toScreen(b.x + s / 2, b.y + s / 2), hw = s * 16 * z, hh = s * 8 * z, k = 1 - Math.abs(sx - cx) / hw;
    if (k < 0) continue;
    const floorTop = cy - hh * k, floorBot = cy + hh * k;
    if (sy <= floorBot + 2 * z && sy >= floorTop - (BH[b.t] || 24) * z && b.x + b.y + s > depth) { depth = b.x + b.y + s; hb = b; }
  }
  if (hb) return { b: hb, x, y };
  if (!inMap(x, y) || !g.explored[y * MAP_W + x]) return { x, y };
  const v = g.blk[y * MAP_W + x];
  if (v < 0) return { n: nodeById(g, -v), x, y };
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
  if (mine.length && h.u) {   // tryck på en fiende med egna markerade: anfall
    const [fx, fy] = [Math.floor(h.u.x), Math.floor(h.u.y)];
    if (order(g, mine.map((u) => u.id), fx, fy, h.u.id, S.set.form)) mark(fx, fy, 'attack');
    needDraw = true; lastPanel = ''; return;
  }
  if (mine.length && inMap(h.x, h.y)) {   // order till markerade
    const k = order(g, mine.map((u) => u.id), h.x, h.y, 0, S.set.form);
    if (k) mark(h.x, h.y, k);
    needDraw = true; lastPanel = ''; return;
  }
  S.sel.clear();
  if (h.u) S.sel.add(h.u.id); else if (h.b) S.sel.add(h.b.id); else if (h.n) S.sel.add(h.n.id);
  render();
}
let flash = null;
const FLASH = { move: '#ffffff', gather: '#ffd166', build: '#7ee08a', attack: '#ff5a4a' };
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
// Minikartan: tryck och dra – kartan följer fingret hela tiden.
let miniDrag = false;
const miniGo = (e) => { const r = mini.getBoundingClientRect(), [x, y] = miniToTile(e.clientX - r.left, e.clientY - r.top, mini.width); centerOn(x, y); };
mini.addEventListener('pointerdown', (e) => { if (!S.g) return; miniDrag = true; try { mini.setPointerCapture(e.pointerId); } catch { /* syntetiska händelser */ } miniGo(e); });
mini.addEventListener('pointermove', (e) => { if (miniDrag && S.g) miniGo(e); });
for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) mini.addEventListener(k, () => { miniDrag = false; });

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
  tab: (t) => { S.tab = t.dataset.v; lastPanel = ''; renderPanel(); },
  noop: () => {},
  build: (t) => {
    const k = t.dataset.t;
    if (!unlocked(S.g, k)) { snackbar(`${BT[k].name} kräver ${AGES[BT[k].age].name} – utveckla i stadskärnan`); return; }
    if (!afford(S.g, bldCost(S.g, k))) { snackbar('Inte tillräckligt: ' + costText(bldCost(S.g, k))); return; }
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
    if (BT[gh.t].size === 1 && afford(S.g, bldCost(S.g, gh.t))) { lastPanel = ''; needDraw = true; return; }   // mur och torn: bygg flera i rad
    S.build = null; render();
    snackbar(BT[gh.t].name + ' placerad – byggarna går dit');
  },
  wallfrom: () => { const gh = ghost(); if (!gh) return; S.build.from = [gh.x, gh.y]; lastPanel = ''; needDraw = true; if (navigator.vibrate) navigator.vibrate(12); },
  wallto: () => {   // lägg ut hela sträckan (så långt stenen räcker); slutet blir nästa start
    const gh = ghost(); if (!gh || gh.t !== 'line') return;
    let n = 0; for (const p of gh.plan) { if (!afford(S.g, bldCost(S.g, 'wall'))) break; if (place(S.g, 'wall', p.x, p.y).ok) n++; }
    if (navigator.vibrate) navigator.vibrate(12);
    S.build.from = [gh.x, gh.y]; lastPanel = ''; needDraw = true;
    snackbar(n === gh.plan.length ? `${n} bitar mur utlagda – dra vidare eller tryck Klar` : `${n} av ${gh.plan.length} bitar utlagda – stenen räckte inte`);
  },
  ring: () => {   // rama in: ringen följer zoomen tills du trycker Bygg mur
    const h = S.g.bld.find((b) => b.own === 0 && b.t === 'hall');
    S.sel.clear(); S.build = { t: 'ring' };
    if (h) centerOn(h.x + 1.5, h.y + 1.5);
    render();
  },
  ringok: () => {
    const box = ringBox();
    if (!planRing(S.g, 0, box).length) { snackbar('Ingen plats för en mur här'); return; }
    const r = buildRing(S.g, 0, box); S.build = null; render();
    snackbar(r.placed === r.total ? `Muren är utlagd: ${r.placed} delar med portar – byggarna börjar` : r.placed ? `${r.placed} av ${r.total} delar utlagda i en följd – samla mer sten och tryck igen, så fortsätter muren` : 'Inte tillräckligt med sten', null, null, 6000);
  },
  train: (t) => { const h = selection().blds[0], u = t.dataset.u || 'vil'; if (!h) return; if (!train(S.g, h.id, u)) snackbar(popUsed(S.g) >= popCap(S.g) ? 'Fullt – bygg fler hus' : 'Inte tillräckligt: ' + costText(unitCost(S.g, u))); lastPanel = ''; },
  train5: (t) => { const h = selection().blds[0], u = (t && t.dataset.u) || 'vil'; if (h) { const n = train(S.g, h.id, u, 5); snackbar(n ? `${n} × ${UT[u].name} i kö` : 'Kan inte träna fler nu'); lastPanel = ''; } },
  research: (t) => { const b = bldById(S.g, [...S.sel][0]); if (b && research(S.g, b.id, t.dataset.k)) snackbar(`Forskar: ${TECH[t.dataset.k].name}`); else snackbar('Inte tillräckligt: ' + costText(TECH[t.dataset.k].cost)); lastPanel = ''; },
  ageup: () => { if (!ageUp(S.g)) { const n = AGES[S.g.age[0] + 1]; snackbar(n ? 'Inte tillräckligt: ' + costText(n.cost) : 'Högsta åldern'); } else snackbar(`Ditt folk utvecklas till ${AGES[S.g.age[0] + 1].name}`); lastPanel = ''; },
  cat: (t) => {   // slå på/av en kategori i den valda armén
    const k = t.dataset.v, all = Object.keys(CATS);
    if (k === 'all') S.cats = new Set(all);
    else if (S.cats.has(k) && S.cats.size === 1) S.cats = new Set(all);   // sista av: tillbaka till alla
    else if (S.cats.has(k)) S.cats.delete(k); else S.cats.add(k);
    const keep = (S.armyBase || []).filter((id) => { const u = S.g.units.find((x) => x.id === id); return u && S.cats.has(CAT[u.t]); });
    S.sel.clear(); for (const id of keep) S.sel.add(id);
    lastPanel = ''; needDraw = true; render();
  },
  form: (t) => {   // välj formation; står de valda still ställer de upp sig direkt
    S.set.form = t.dataset.v; saveSettings(S.set);
    const us = selection().units.filter((u) => MILITARY.includes(u.t) && u.own === 0);
    if (us.length > 1 && us.every((u) => u.task === 'idle' || u.task === 'move')) { const cx = us.reduce((s, u) => s + u.x, 0) / us.length, cy = us.reduce((s, u) => s + u.y, 0) / us.length; formMove(S.g, us, Math.floor(cx), Math.floor(cy), S.set.form); }
    lastPanel = ''; render();
  },
  charge: () => { const ids = selection().units.map((u) => u.id), n = charge(S.g, ids, S.set.form); snackbar(n > 0 ? `${n} soldater anfaller` : n < 0 ? 'Ingen känd fiende – utforska först' : 'Inga soldater valda'); lastPanel = ''; },
  regroup: () => { const n = regroup(S.g, selection().units.map((u) => u.id), S.set.form); if (n) snackbar('Soldaterna går hem'); lastPanel = ''; },
  armysel: () => { const a = army(S.g); if (!a.length) { snackbar('Inga soldater än – bygg en kasern (kräver Bygd)'); return; } S.sel.clear(); a.forEach((u) => S.sel.add(u.id)); centerOn(a[0].x, a[0].y); render(); },
  untrain: () => { const h = selection().blds[0]; if (h) untrain(S.g, h.id); lastPanel = ''; },
  autotrain: (t) => { S.g.autoTrain = t.checked; if (t.checked) { const h = S.g.bld.find((b) => b.own === 0 && b.t === 'hall' && b.prog >= 1); if (h && !h.q.length) train(S.g, h.id); } lastPanel = ''; },
  cancelsite: () => { const b = selection().blds[0]; if (b && cancelSite(S.g, b.id)) { S.sel.clear(); render(); snackbar('Bygget avbröts, resurserna är tillbaka'); } },
  explore: () => { for (const u of selection().units) if (u.t === 'scout') explore(S.g, u.id); lastPanel = ''; snackbar('Spejaren utforskar'); },
  release: () => { release(S.g, [...S.sel]); lastPanel = ''; snackbar('Byborna följer fördelningen igen'); },
};
let idleI = -1;
const ctxObj = { render, dirty: () => { needDraw = true; }, newGame: startNew, openSlot, persist };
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
function persist() { if (S.g && !saveGame(S.g, S.set.slot)) snackbar('Kunde inte spara – lagringen är full'); }
document.addEventListener('visibilitychange', () => {
  hidden = document.hidden;
  if (hidden) persist(); else { last = performance.now(); needDraw = true; }
});
addEventListener('pagehide', persist);
// Nytt spel på den valda sparplatsen, med land, storlek och svårighet från inställningarna (Nytt spel-arket).
function startNew() {
  if (S.newSlot != null) { persist(); S.set.slot = S.newSlot; S.newSlot = null; }
  S.g = newGame(undefined, { size: S.set.size, map: S.set.map, dens: S.set.dens, diff: S.set.diff, civ: S.set.civ, foes: Math.min(S.set.foes || 1, MAX_FOES[S.set.size] || 1), dev: S.dev === true }); S.dev = false; S.sel.clear(); S.build = null; S.sheet = null; S.sheet2 = null; S.paused = false;
  saveSettings(S.set); persist(); goHome(); render();
  snackbar(S.g.dev ? `${CIVS[S.g.civ[0]].flag} Testläge: din armé står vid basen. Välj soldaterna med ⚔ och tryck Anfall.` : `${CIVS[S.g.civ[0]].flag} Ett nytt läger! Placera ett hus, så går byggarna dit.`, null, null, 6000);
}
// Byt sparplats: spelet som pågår sparas, det på platsen läses in (tom plats: Nytt spel).
function openSlot(i) {
  let g = null; try { g = loadGame(i); } catch { g = null; }
  if (S.g) setSize(S.g.size);
  if (!g) { S.newSlot = i; S.sheet2 = { kind: 'newq' }; render(); return; }   // platsen byts först när Starta trycks
  persist(); S.set.slot = i; S.newSlot = null; saveSettings(S.set);
  S.g = g; S.sel.clear(); S.build = null; S.sheet = null; S.sheet2 = null; goHome(); render();
  snackbar(`Plats ${i + 1}: ${CIVS[g.civ[0]].name}`);
}
function onImported(reload) {
  S.sel.clear(); S.build = null; S.sheet = null; S.sheet2 = null;
  if (reload || !S.g) { try { S.g = loadGame(S.set.slot); } catch { S.g = null; } }
  if (!S.g) S.g = newGame(undefined, { size: S.set.size, map: S.set.map, dens: S.set.dens, diff: S.set.diff, civ: S.set.civ });
  setSize(S.g.size); goHome(); render();
}

function start() {
  document.getElementById('version').textContent = self.APP_VERSION || '';
  resize();
  initSprites(dpr);
  initData({ render, persist, onImported });   // först: felrutan ska kunna nå Data (backup, radera)
  try { S.g = loadGame(S.set.slot); } catch { S.g = null; snackbar('Det sparade spelet gick inte att läsa – ett nytt startas. Läs in en backup under Meny → Data.', null, null, 8000); }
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
self.CB = { S, toTile, toScreen, hitAt };
