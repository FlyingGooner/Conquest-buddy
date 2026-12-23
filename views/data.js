// views/data.js – kortet Data (STANDARD 5, undantag U5): krypterad backup-fil, Din kod, påminnelse, import med Ångra,
// Radera all data. Samma mönster som Power buddy/views/data.js. app.js ger sina hjälpare via initData() (aldrig cirkulära importer).
import { exportText, importText, MAX_CHARS, saveGame, saveSettings, ownKeys, defaults, rawSlots, restoreSlots, loadGame } from '../store.js';
import { setSize } from '../game.js';
import { S, el, btn, today, addDays, snackbar } from '../ui.js';

const PWD_KEY = 'cb.pwd', SLUG = 'conquest-buddy';
const $ = (id) => document.getElementById(id);
let render, persist, onImported;

/* ---------- Koden till backup-filerna ---------- */
// Skapas av appen (16 tecken, kryptografisk slump) och sparas på enheten, så att en backup är ett tryck. Egen kod går att välja.
export function savedPassword() {
  try { let p = localStorage.getItem(PWD_KEY); if (!p) { p = self.Backup.generatePassword(); localStorage.setItem(PWD_KEY, p); } return p; } catch { return ''; }
}
function sureNewCode() {
  const d = $('newcode-dialog');
  if (!d || typeof d.showModal !== 'function') return Promise.resolve('ok');
  return new Promise((res) => { d.addEventListener('close', () => res(d.returnValue === 'ok' || d.returnValue === 'save' ? d.returnValue : ''), { once: true }); d.returnValue = ''; d.showModal(); });
}
const afterNewCode = (msg, how) => (how === 'save' ? saveBackup() : snackbar(msg + ' Spara en ny backup nu.', 'Spara backup', () => saveBackup(), 10000));
async function newCode() {
  const how = await sureNewCode(); if (!how) return;
  try { localStorage.setItem(PWD_KEY, self.Backup.generatePassword()); } catch { snackbar('Kunde inte spara koden'); return; }
  S.showPwd = true; render(); afterNewCode('Ny kod skapad.', how);
}
async function ownCode() {
  const how = await sureNewCode(); if (!how) return;
  const wait = self.Backup.askPassword('export');
  const set = (id, t) => { const n = $(id); if (n) n.textContent = t; };
  set('pw-title', 'Välj egen kod'); set('pw-text', 'Koden låser dina backup-filer och sparas på den här enheten.'); set('pw-ok', 'Spara kod');
  const a = await wait; if (!a) return;
  try { localStorage.setItem(PWD_KEY, a.pwd); } catch { snackbar('Kunde inte spara koden'); return; }
  S.showPwd = false; render(); afterNewCode('Din egen kod är sparad.', how);
}
function copyCode() {
  const p = savedPassword();
  if (!p || !navigator.clipboard) { snackbar('Kunde inte kopiera – tryck Visa och skriv av koden', null, null, 4000); return; }
  navigator.clipboard.writeText(p).then(() => snackbar('Koden är kopierad'), () => snackbar('Kunde inte kopiera – tryck Visa och skriv av koden', null, null, 4000));
}
function keep(pwd) {   // en fil som öppnats med en annan kod: den koden används sedan
  if (!pwd || pwd === savedPassword()) return false;
  try { localStorage.setItem(PWD_KEY, pwd); } catch { return false; }
  return true;
}

/* ---------- Spara ---------- */
const MSG = { saved: 'Backup-filen sparades', busy: 'Ett sparfönster är redan öppet', declined: 'Ingen fil sparades', fallback: 'Backup-filen laddas ner', error: 'Kunde inte spara filen', nocrypto: 'Den här webbläsaren kan inte kryptera – ingen fil sparades' };
let busy = false;
export async function saveBackup() {
  if (busy) return;
  if (!self.crypto || !self.crypto.subtle) { snackbar(MSG.nocrypto, null, null, 5000); return; }
  busy = true; let r;
  try {
    persist();
    snackbar('Krypterar backup…', null, null, 2000);
    const pwd = savedPassword();
    r = await self.Backup.save({ slug: SLUG, today: today(), text: await self.Backup.encrypt(exportText(S.g, S.set, today()), pwd, SLUG) });
  } catch (e) { r = 'error'; if (!self.Backup.lastError) self.Backup.note(e); } finally { busy = false; }
  if (r === 'saved' || r === 'fallback') { S.set.backup.last = today(); S.set.backup.asked = null; saveSettings(S.set); render(); }
  if (MSG[r]) snackbar(MSG[r] + (r === 'error' && self.Backup.lastError ? ` (${self.Backup.lastError})` : ''), null, null, r === 'error' ? 8000 : 4000);
}

/* ---------- Läsa in ---------- */
let pending = null, pendingPwd = null;   // koden från en fil sparas först när importen bekräftas
function importError(msg) { snackbar(msg, null, null, 6000); }
export async function readBackup(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  let r;
  try { r = await self.Backup.read(file, MAX_CHARS); } catch { r = { error: 'Kunde inte läsa filen.' }; }
  input.value = '';
  if (r.error) { importError(r.error); return; }
  openImport(r.text);
}
async function openImport(text) {
  const pwd = savedPassword();
  if (pwd && self.Backup.isEncrypted(text)) {
    let t; try { t = await self.Backup.decrypt(text, pwd, SLUG, MAX_CHARS); } catch { t = null; }
    if (t && typeof t.text === 'string') { startImport(t.text); return; }
  }
  if (self.Backup.isEncrypted(text)) {
    const a = await self.Backup.askPassword('import', (p) => self.Backup.decrypt(text, p, SLUG, MAX_CHARS));
    if (!a) return;
    if (a.value && a.value.error) { importError(a.value.error); return; }
    startImport(a.value.text, a.pwd); return;
  }
  const r = await self.Backup.openText(text, SLUG, MAX_CHARS);
  if (r.cancelled) return;
  if (r.error) { importError(r.error); return; }
  startImport(r.text);
}
function startImport(text, pwd = null) {
  const r = importText(text);
  pendingPwd = null;
  if (r.error) { importError(r.error); return; }
  pending = r.data; pendingPwd = pwd;
  const n = r.data.games.filter(Boolean).length;
  if (S.g) setSize(S.g.size);
  $('imp-sum').textContent = (n ? `${n} sparade spel i filen.` : 'Inget spel i filen, bara inställningar.') + (r.exported ? ` Sparad ${r.exported}.` : '')
    + (r.data.multi ? ' Alla tre platserna på den här enheten ersätts av filens.' : ' Plats 1 ersätts; plats 2 och 3 behålls.')
    + (r.data.bad ? ` ${r.data.bad} plats(er) i filen gick inte att läsa och blir tomma.` : '');
  $('import-dialog').showModal();
}

/* ---------- Påminnelse om backup ---------- */
let asked = false;
export function maybeAskBackup() {
  const b = S.set.backup, days = b.remind === 'week' ? 7 : b.remind === 'month' ? 30 : 0;
  if (asked || !days || !S.g || document.querySelector('dialog[open]')) return;
  if (!b.last) { b.last = today(); saveSettings(S.set); return; }   // räknas från första start
  if (addDays(b.last, days) > today() || (b.asked && addDays(b.asked, 3) > today())) return;
  asked = true;
  $('bk-sum').textContent = `Senaste backup: ${b.last}. Spara en ny så att du inte tappar spelet.`;
  $('backup-dialog').showModal();
}

/* ---------- Kortet ---------- */
export function dataCard() {
  const b = S.set.backup, pwd = savedPassword();
  const sel = el('select', { 'data-on': 'remind', 'aria-label': 'Påminnelse om backup' }, [['week', 'Varje vecka'], ['month', 'Varje månad'], ['off', 'Av']].map(([v, l]) => el('option', { value: v, selected: b.remind === v ? true : null, text: l })));
  return el('section', { class: 'card' }, el('h2', { text: 'Data' }),
    el('p', { class: 'muted', text: 'Spelet sparas bara på den här enheten. Backup-filen krypteras med din kod.' }),
    el('div', { class: 'row-btns' }, btn('Spara backup-fil', 'bksave', { class: 'btn primary' }),
      el('label', { class: 'btn file-btn' }, el('span', { text: 'Läs in backup-fil' }), el('input', { type: 'file', accept: '.txt,text/plain', 'data-on': 'bkload' }))),
    el('p', { class: 'muted small', text: b.last ? 'Senaste backup: ' + b.last : 'Ingen backup sparad än' }),
    el('label', { class: 'field' }, el('span', { text: 'Påminnelse' }), sel),
    el('h3', { text: 'Din kod' }),
    el('p', { class: 'code', 'data-no-tr': '', text: S.showPwd ? pwd : '•••• •••• •••• ••••' }),
    el('div', { class: 'row-btns' }, btn(S.showPwd ? 'Dölj' : 'Visa', 'pwshow', { class: 'btn small' }), btn('Kopiera', 'pwcopy', { class: 'btn small' }), btn('Ny kod', 'pwnew', { class: 'btn small' }), btn('Välj egen kod', 'pwown', { class: 'btn small' })),
    el('p', { class: 'muted small', text: 'Utan koden går backup-filen inte att öppna, t.ex. på en ny telefon. Spara den i en lösenordshanterare.' }),
    btn('Radera all data', 'wipeq', { class: 'btn danger' }));
}
export const ACTS = {
  bksave: () => saveBackup(),
  bkload: (t) => readBackup(t),
  remind: (t) => { S.set.backup.remind = t.value; saveSettings(S.set); },
  pwshow: () => { S.showPwd = !S.showPwd; render(); },
  pwcopy: () => copyCode(),
  pwnew: () => newCode(),
  pwown: () => ownCode(),
  wipeq: () => $('cd-dialog').showModal(),
};

export function initData(ctx) {
  ({ render, persist, onImported } = ctx);
  $('bk-ok').addEventListener('click', () => saveBackup());
  $('bk-later').addEventListener('click', () => { S.set.backup.asked = today(); saveSettings(S.set); });
  $('imp-ok').addEventListener('click', () => {
    const next = pending; pending = null;
    if (!next) return;
    persist();   // spelet som pågår sparas först, så att Ångra får tillbaka det
    let pwd0 = null; try { pwd0 = localStorage.getItem(PWD_KEY); } catch { /* blockerad */ }
    const before = { raw: rawSlots(), set: S.set, slot: S.set.slot };
    const ok = next.games.every((g, i) => g === undefined || saveGame(g, i)) && saveSettings(next.settings);
    if (!ok) { snackbar('Kunde inte spara – lagringen är full. Inget ändrades.'); restoreSlots(before.raw); saveSettings(before.set); return; }
    S.set = next.settings; S.g = loadGame(S.set.slot); onImported();
    const newPwd = keep(pendingPwd); pendingPwd = null;
    snackbar(newPwd ? 'Backupen är inläst. Koden från filen används nu för nya backuper.' : 'Backupen är inläst', 'Ångra', () => {
      restoreSlots(before.raw); S.set = before.set; saveSettings(S.set);
      if (newPwd) try { if (pwd0 == null) localStorage.removeItem(PWD_KEY); else localStorage.setItem(PWD_KEY, pwd0); } catch { /* blockerad */ }
      onImported(true);
    }, 8000);
  });
  // Radera all data: alla cb.-nycklar (spelet, inställningarna, koden, språket) och inget annat.
  $('cd-ok').addEventListener('click', () => {
    for (const k of ownKeys()) try { localStorage.removeItem(k); } catch { /* blockerad */ }
    S.g = null; S.set = defaults();
    location.replace(location.pathname);
  });
}
