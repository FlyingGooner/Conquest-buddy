// ui.js – delat tillstånd och hjälpfunktioner för app.js och views/*.js. Rendering bara via el() (Trusted Types).
import { loadSettings } from './store.js';

export const S = {
  g: null,               // spelet (null = startskärmen)
  set: loadSettings(),   // inställningar (cb.settings)
  sel: new Set(),        // markerade id
  build: null,           // byggläget: {t}
  sheet: null,           // ark: {kind}
  sheet2: null,          // bekräftelse ovanpå arket
  paused: false,
  cam: { x: 0, y: 0, z: 1.6 },
};

export function el(tag, props = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'text') n.textContent = v;
    else if (k === 'class') n.className = v;
    else if (k === 'value' && (tag === 'input' || tag === 'select')) n.value = v;
    else if (/^(on|style$|href$|src$|srcset$|action$|formaction$|xlink:href$)/i.test(k)) throw new Error('el: unsafe attribute ' + k);
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) n.append(c);
  return n;
}
export const btn = (text, act, props = {}) => el('button', { type: 'button', 'data-act': act, ...props, text });
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const addDays = (day, n) => { const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const ICON = { food: '🌾', wood: '🪵', gold: '🪙', stone: '🪨' };
export const KIND_NAME = { food: 'Mat', wood: 'Trä', gold: 'Guld', stone: 'Sten', build: 'Bygga' };
export const fmt = (n) => String(Math.floor(n));
export const costText = (c) => Object.entries(c).map(([k, v]) => v + ' ' + ICON[k]).join(' ');

/* ---------- Snackbar ---------- */
let snackTimer = 0;
export function snackbar(text, action, fn, ms = 3500) {
  const bar = document.getElementById('snackbar'), t = document.getElementById('snack-text'), a = document.getElementById('snack-action');
  if (!bar) return;
  t.textContent = text;
  a.hidden = !action; a.textContent = action || '';
  a.onclick = action ? () => { bar.hidden = true; fn(); } : null;
  bar.hidden = false;
  clearTimeout(snackTimer);
  if (ms > 0) snackTimer = setTimeout(() => { bar.hidden = true; }, ms);   // 0 = ligger kvar tills man trycker
}
