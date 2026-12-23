// views/menu.js – arken: Meny (inställningar, hjälp, Data, Alla mina appar, Om), Fördela folk och Nytt spel?
import { KINDS, targets, counts, ERA } from '../game.js';
import { S, el, btn, ICON, KIND_NAME } from '../ui.js';
import { saveSettings } from '../store.js';
import { dataCard, ACTS as DATA_ACTS } from './data.js';
import { HELP } from '../help.js';

const sw = (act, on, label) => el('label', { class: 'check' }, el('input', { type: 'checkbox', role: 'switch', 'data-on': act, checked: on ? true : null }), el('span', { text: label }));

function helpCard() {
  const en = !!(self.I18N && self.I18N.lang && self.I18N.lang() === 'en'), secs = HELP[en ? 'en' : 'sv'];
  const body = (items) => { const out = []; let ul = null;
    for (const [k, t] of items) { if (k === 'li') { if (!ul) out.push((ul = el('ul', { class: 'help-list' }))); ul.append(el('li', { 'data-no-tr': '', text: t })); } else { ul = null; out.push(el('p', { 'data-no-tr': '', text: t })); } }
    return out; };
  return el('section', { class: 'card' }, el('h2', { text: 'Hjälp' }), ...secs.map(([h, items]) => (h ? el('details', {}, el('summary', { 'data-no-tr': '', text: h }), ...body(items)) : body(items))));
}
function menu() {
  return [el('h2', { class: 'sheet-title', text: 'Meny' }),
    el('section', { class: 'card' }, el('h2', { text: 'Spelet' }),
      el('div', { class: 'chips', role: 'group', 'aria-label': 'Hastighet' }, el('span', { class: 'muted', text: 'Hastighet' }),
        [[0.5, 'Långsam'], [1, 'Normal'], [2, 'Snabb']].map(([v, l]) => el('button', { type: 'button', class: 'chip' + (S.set.speed === v ? ' on' : ''), 'data-act': 'speed', 'data-v': v, 'aria-pressed': String(S.set.speed === v), text: l }))),
      sw('grid', S.set.grid, 'Visa rutnät'),
      el('p', { class: 'muted small', text: 'Spelet sparas av sig självt var 20:e sekund och när appen stängs.' }),
      btn('Nytt spel', 'newq', { class: 'btn' })),
    el('section', { class: 'card' }, el('h2', { text: 'Allmänt' }), el('div', { class: 'row-btns' }, el('span', { text: 'Språk' }), btn('Svenska / English', 'lang', { class: 'btn small' }))),
    helpCard(),
    dataCard(),
    el('section', { class: 'card' }, el('h2', { text: 'Alla mina appar' }), self.appsRows ? self.appsRows('Conquest-buddy') : null),
    el('section', { class: 'card' }, el('h2', { text: 'Om' }), el('p', { class: 'muted', text: 'Conquest buddy ' + (self.APP_VERSION || '') + '. Ett eget strategispel: egna folk, egen grafik som ritas i appen. Ingen data lämnar enheten.' })),
    el('div', { class: 'dlg-actions' }, btn('Stäng', 'close', { class: 'btn primary' }))];
}
// Fördela folk: vikter per sort (0–10) och antal byggare. Visar hur många det blir och hur många som gör det nu.
function alloc() {
  const g = S.g, want = targets(g), have = counts(g);
  const row = (k) => el('div', { class: 'alloc-row' },
    el('span', { class: 'alloc-name' }, (ICON[k] || '🔨') + ' ', el('span', { text: KIND_NAME[k] })),
    btn('−', 'weight', { class: 'step', 'data-k': k, 'data-d': -1, 'aria-label': 'Färre' }),
    el('span', { class: 'alloc-bar', 'aria-hidden': 'true' }, el('i', { 'data-w': g.alloc[k] })),
    btn('+', 'weight', { class: 'step', 'data-k': k, 'data-d': 1, 'aria-label': 'Fler' }),
    el('span', { class: 'alloc-n', 'data-no-tr': '', text: `${have[k]} → ${want[k]}` }));
  return [el('h2', { class: 'sheet-title', text: 'Fördela folk' }),
    el('p', { class: 'muted small', text: 'Staplarna styr hur byborna delas upp. Spelet flyttar en i taget, till närmaste resurs. Nya bybor går dit det fattas mest.' }),
    ...KINDS.map(row),
    row('build'),
    el('p', { class: 'muted small', text: 'Bygga = högst så många byggare när något väntar på att byggas.' }),
    el('div', { class: 'chips' }, el('span', { class: 'muted', text: 'Snabbval' }),
      btn('Jämnt', 'preset', { class: 'chip', 'data-v': 'even' }), btn('Mat först', 'preset', { class: 'chip', 'data-v': 'food' }), btn('Bygga ut', 'preset', { class: 'chip', 'data-v': 'grow' })),
    el('p', { class: 'muted small', text: `Tidsålder: ${ERA}` }),
    el('div', { class: 'dlg-actions' }, btn('Klar', 'close', { class: 'btn primary' }))];
}
function newq() {
  return [el('h2', { text: 'Börja om?' }), el('p', { text: 'En ny karta skapas. Spelet du har nu försvinner (spara en backup först om du vill ha kvar det).' }),
    el('div', { class: 'dlg-actions' }, btn('Avbryt', 'close', { class: 'btn' }), btn('Nytt spel', 'newok', { class: 'btn danger' }))];
}
export const SHEETS = { menu, alloc, newq };
const PRESETS = { even: { food: 3, wood: 3, gold: 2, stone: 2 }, food: { food: 6, wood: 3, gold: 1, stone: 0 }, grow: { food: 3, wood: 6, gold: 1, stone: 1 } };
export const ACTS = {
  ...DATA_ACTS,
  speed: (t, c) => { S.set.speed = +t.dataset.v; saveSettings(S.set); c.render(); },
  grid: (t, c) => { S.set.grid = t.checked; saveSettings(S.set); c.dirty(); },
  lang: () => { if (self.I18N && self.I18N.ask) { try { localStorage.removeItem('cb.lang'); } catch { /* blockerad */ } self.I18N.ask(); } },
  weight: (t, c) => { const k = t.dataset.k, a = S.g.alloc; a[k] = Math.max(0, Math.min(10, a[k] + +t.dataset.d)); c.render(); },
  preset: (t, c) => { Object.assign(S.g.alloc, PRESETS[t.dataset.v]); c.render(); },
  newq: (t, c) => { S.sheet2 = { kind: 'newq' }; c.render(); },
  newok: (t, c) => c.newGame(),
};
