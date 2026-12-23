// views/menu.js – arken: Meny (inställningar, hjälp, Data, Alla mina appar, Om), Fördela folk och Nytt spel?
import { KINDS, targets, counts, AGES, CIVS, CIV_IDS, DIFF, SIZES, MAPS, MAP_IDS, DENS, DENS_IDS, MAX_FOES } from '../game.js';
import { S, el, btn, ICON, KIND_NAME } from '../ui.js';
import { saveSettings, slotInfo } from '../store.js';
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
      el('p', { class: 'muted small', text: 'Spelet sparas av sig självt var 20:e sekund och när appen stängs.' })),
    slotsCard(),
    el('section', { class: 'card' }, el('h2', { text: 'Allmänt' }), el('div', { class: 'row-btns' }, el('span', { text: 'Språk' }), btn('Svenska / English', 'lang', { class: 'btn small' }))),
    helpCard(),
    dataCard(),
    el('section', { class: 'card' }, el('h2', { text: 'Alla mina appar' }), self.appsRows ? self.appsRows('Conquest-buddy') : null),
    el('section', { class: 'card' }, el('h2', { text: 'Om' }), el('p', { class: 'muted', text: 'Conquest buddy ' + (self.APP_VERSION || '') + '. Ett eget strategispel: egna folk, egen grafik som ritas i appen. Ingen data lämnar enheten.' })),
    el('div', { class: 'dlg-actions' }, btn('Stäng', 'close', { class: 'btn primary' }))];
}
const SIZE_NAME = { small: 'Liten', medium: 'Mellan', large: 'Stor' };
const mmss = (t) => `${Math.floor(t / 60)} min`;
// Tre sparplatser: den som spelas är markerad. Tryck Spela för att byta (spelet som pågår sparas först).
function slotsCard() {
  return el('section', { class: 'card' }, el('h2', { text: 'Sparade spel' }),
    [0, 1, 2].map((i) => {
      const s = i === S.set.slot && S.g ? { civ: S.g.civ[0], map: S.g.map, size: S.g.size, diff: S.g.diff, t: S.g.t, age: S.g.age[0], over: S.g.over, dev: S.g.dev, foes: S.g.civ.length - 1 } : slotInfo(i), on = i === S.set.slot;
      return el('div', { class: 'slot' + (on ? ' on' : '') },
        el('div', { class: 'slot-txt' }, el('b', { text: `Plats ${i + 1}` + (on ? ' · spelas nu' : '') }),
          el('span', { class: 'muted small', text: s ? `${CIVS[s.civ].flag} ${CIVS[s.civ].name} · ${AGES[s.age].name} · ${SIZE_NAME[s.size]} karta · ${MAPS[s.map || 'land'].name} · ${DIFF[s.diff].name}${(s.foes || 1) > 1 ? ` · ${s.foes} motståndare` : ''}${s.dev ? ' · testläge' : ''} · ${mmss(s.t)}${s.over ? (s.over === 'won' ? ' · vunnet' : ' · förlorat') : ''}` : 'Tom' })),
        on ? btn('Nytt spel', 'newq', { class: 'btn small' }) : btn(s ? 'Spela' : 'Nytt spel', 'slot', { class: 'btn small' + (s ? ' primary' : ''), 'data-v': i }));
    }));
}
// Fördela folk: vikter per sort (0–10) och antal byggare. Visar hur många det blir och hur många som gör det nu.
function alloc() {
  // Användaren 2026-12-23: "summorna stämmer inte". Staplarna visar nu andelen av dem som samlar (alla fyra = 100 %),
  // byggarna tas först och visas för sig, och överst står hur alla bybor fördelas just nu.
  const g = S.g, want = targets(g), have = counts(g), sum = KINDS.reduce((s, k) => s + g.alloc[k], 0) || 1;
  const vils = g.units.filter((u) => u.own === 0 && u.t === 'vil'), man = vils.filter((u) => u.man).length;
  const gath = KINDS.reduce((s, k) => s + have[k], 0);
  const sumText = [`${vils.length} bybor: ${have.build} bygger`, `${gath} samlar`, have.idle ? `${have.idle} lediga` : '', man ? `${man} styrs av dig` : ''].filter(Boolean).join(', ');
  const row = (k) => { const pct = Math.round(g.alloc[k] / sum * 100); return el('div', { class: 'alloc-row' },
    el('span', { class: 'alloc-name' }, ICON[k] + ' ', el('span', { text: KIND_NAME[k] })),
    btn('−', 'weight', { class: 'step', 'data-k': k, 'data-d': -1, 'aria-label': 'Mindre' }),
    el('span', { class: 'alloc-bar', 'aria-hidden': 'true' }, el('i', { 'data-w': Math.round(pct / 5) }), el('b', { 'data-no-tr': '', text: pct + ' %' })),
    btn('+', 'weight', { class: 'step', 'data-k': k, 'data-d': 1, 'aria-label': 'Mer' }),
    el('span', { class: 'alloc-n', 'data-no-tr': '', text: `${have[k]} → ${want[k]}` })); };
  return [el('h2', { class: 'sheet-title', text: 'Fördela folk' }),
    el('p', { class: 'alloc-sum', text: sumText + '.' }),
    el('h3', { text: 'Byggare' }),
    el('div', { class: 'alloc-row' },
      el('span', { class: 'alloc-name' }, '🔨 ', el('span', { text: 'Bygga' })),
      btn('−', 'weight', { class: 'step', 'data-k': 'build', 'data-d': -1, 'aria-label': 'Färre' }),
      el('span', { class: 'alloc-max', 'data-no-tr': '', text: 'högst ' + g.alloc.build }),
      btn('+', 'weight', { class: 'step', 'data-k': 'build', 'data-d': 1, 'aria-label': 'Fler' }),
      el('span', { class: 'alloc-n', 'data-no-tr': '', text: `${have.build} → ${want.build}` })),
    el('p', { class: 'muted small', text: 'Så många bygger när något väntar på att byggas. De tas först; resten samlar.' }),
    el('h3', { text: 'Samla' }),
    el('div', { class: 'alloc-head muted small' }, el('span', { text: 'Andel av dem som samlar' }), el('span', { text: 'Nu → mål' })),
    ...KINDS.map(row),
    el('p', { class: 'muted small', text: 'Spelet flyttar en bybo i taget till närmaste resurs. Med få bybor avrundas målen, så en liten andel kan bli 0.' }),
    el('div', { class: 'chips' }, el('span', { class: 'muted', text: 'Snabbval' }),
      btn('Jämnt', 'preset', { class: 'chip', 'data-v': 'even' }), btn('Mat först', 'preset', { class: 'chip', 'data-v': 'food' }), btn('Bygga ut', 'preset', { class: 'chip', 'data-v': 'grow' })),
    el('p', { class: 'muted small', text: `Tidsålder: ${AGES[S.g.age[0]].name}` }),
    el('div', { class: 'dlg-actions' }, btn('Klar', 'close', { class: 'btn primary' }))];
}
// Nytt spel: land (åtta, med fördelar ur historien), kartans storlek och svårighet. Ersätter spelet på den valda platsen.
const chip = (act, v, on, text, extra = {}) => el('button', { type: 'button', class: 'chip' + (on ? ' on' : ''), 'data-act': act, 'data-v': v, 'aria-pressed': String(on), text, ...extra });
function newq() {
  const slot = S.newSlot ?? S.set.slot, c = CIVS[S.set.civ], has = slot === S.set.slot ? !!S.g : !!slotInfo(slot);
  return [el('h2', { text: `Nytt spel – plats ${slot + 1}` }),
    el('h3', { text: 'Land' }),
    el('div', { class: 'civ-grid' }, CIV_IDS.map((id) => el('button', { type: 'button', class: 'civ' + (S.set.civ === id ? ' on' : ''), 'data-act': 'civ', 'data-v': id, 'aria-pressed': String(S.set.civ === id) },
      el('span', { class: 'civ-flag', 'aria-hidden': 'true', text: CIVS[id].flag }), el('span', { text: CIVS[id].name })))),
    el('div', { class: 'civ-info' }, el('b', { text: c.flag + ' ' + c.name }), el('span', { class: 'muted small', text: c.why }), el('ul', { class: 'help-list' }, c.perks.map((p) => el('li', { text: p })))),
    el('h3', { text: 'Karta' }),
    el('div', { class: 'chips' }, Object.keys(SIZES).map((k) => chip('size', k, S.set.size === k, SIZE_NAME[k]))),
    el('div', { class: 'chips' }, MAP_IDS.map((k) => chip('map', k, (S.set.map || 'land') === k, MAPS[k].name))),
    el('p', { class: 'muted small', text: MAPS[S.set.map || 'land'].desc }),
    el('h3', { text: 'Utrymme' }),
    el('div', { class: 'chips' }, DENS_IDS.map((k) => chip('dens', k, (S.set.dens || 'normal') === k, DENS[k].name))),
    el('p', { class: 'muted small', text: { open: 'Stora gläntor runt baserna och glesare skog: gott om plats att bygga.', normal: 'Lagom plats runt basen.', tight: 'Små gläntor och täta skogar: trångt men lätt att försvara.' }[S.set.dens || 'normal'] }),
    el('h3', { text: 'Motståndare' }),
    el('div', { class: 'chips' }, [1, 2, 3].map((n) => chip('foes', n, Math.min(S.set.foes || 1, MAX_FOES[S.set.size]) === n, String(n), n > MAX_FOES[S.set.size] ? { disabled: true } : {}))),
    el('p', { class: 'muted small', text: MAX_FOES[S.set.size] > 1 ? 'Motståndarna håller ihop mot dig. Du vinner när alla stadskärnor har fallit.' : 'Liten karta: en motståndare. Välj mellan eller stor karta för fler.' }),
    el('h3', { text: 'Svårighet' }),
    el('div', { class: 'chips' }, DIFF.map((d, i) => chip('diff', i, S.set.diff === i, d.name))),
    el('p', { class: 'muted small', text: ['Motståndaren samlar långsammare och anfaller sent med små styrkor.', 'Motståndaren anfaller efter ungefär 8 minuter, sedan oftare och större.', 'Motståndaren samlar snabbare, anfaller tidigt och tar med kanoner.'][S.set.diff] }),
    el('h3', { text: 'Testläge' }),
    sw('dev', S.dev, 'Börja mitt i en match'),
    S.dev ? el('p', { class: 'muted small', text: 'Alla börjar i Rike med alla uppgraderingar, färdiga baser och arméer. Motståndarna står bakom murar och hela kartan är utforskad. För att prova enheter och belägring.' }) : null,
    has ? el('p', { class: 'muted small', text: 'Spelet på den här platsen ersätts. Byt plats under Meny → Sparade spel om du vill ha kvar det.' }) : null,
    el('div', { class: 'dlg-actions' }, btn('Avbryt', 'close', { class: 'btn' }), btn('Starta', 'newok', { class: 'btn primary' }))];
}
// Spelet är slut: vunnet eller förlorat.
function over() {
  const won = S.g.over === 'won', foes = S.g.civ.slice(1).map((c) => CIVS[c].name), one = foes.length === 1;
  return [el('h2', { class: 'sheet-title', text: won ? '🏆 Seger!' : 'Förlust' }),
    el('p', { text: won ? (one ? `Du har erövrat ${foes[0]}s stadskärna efter ${mmss(S.g.t)}.` : `Du har erövrat alla ${foes.length} stadskärnor efter ${mmss(S.g.t)}.`) : (one ? `${foes[0]} har tagit din stadskärna efter ${mmss(S.g.t)}.` : `Fienden har tagit din stadskärna efter ${mmss(S.g.t)}.`) }),
    el('p', { class: 'muted small', text: `Svårighet: ${DIFF[S.g.diff].name}. Din tidsålder: ${AGES[S.g.age[0]].name}.` }),
    el('div', { class: 'dlg-actions' }, btn('Se kartan', 'close', { class: 'btn' }), btn('Nytt spel', 'newq', { class: 'btn primary' }))];
}
export const SHEETS = { menu, alloc, newq, over };
const PRESETS = { even: { food: 3, wood: 3, gold: 2, stone: 2 }, food: { food: 6, wood: 3, gold: 1, stone: 0 }, grow: { food: 3, wood: 6, gold: 1, stone: 1 } };
export const ACTS = {
  ...DATA_ACTS,
  speed: (t, c) => { S.set.speed = +t.dataset.v; saveSettings(S.set); c.render(); },
  grid: (t, c) => { S.set.grid = t.checked; saveSettings(S.set); c.dirty(); },
  lang: () => { if (self.I18N && self.I18N.ask) { try { localStorage.removeItem('cb.lang'); } catch { /* blockerad */ } self.I18N.ask(); } },
  weight: (t, c) => { const k = t.dataset.k, a = S.g.alloc; a[k] = Math.max(0, Math.min(10, a[k] + +t.dataset.d)); c.render(); },
  preset: (t, c) => { Object.assign(S.g.alloc, PRESETS[t.dataset.v]); c.render(); },
  newq: (t, c) => { S.newSlot = null; S.sheet2 = { kind: 'newq' }; c.render(); },
  newok: (t, c) => c.newGame(),
  civ: (t, c) => { S.set.civ = t.dataset.v; c.render(); },
  size: (t, c) => { S.set.size = t.dataset.v; c.render(); },
  map: (t, c) => { S.set.map = t.dataset.v; c.render(); },
  dens: (t, c) => { S.set.dens = t.dataset.v; c.render(); },
  foes: (t, c) => { S.set.foes = +t.dataset.v; c.render(); },
  dev: (t, c) => { S.dev = t.checked; c.render(); },
  diff: (t, c) => { S.set.diff = +t.dataset.v; c.render(); },
  slot: (t, c) => c.openSlot(+t.dataset.v),
};
