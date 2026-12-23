// store.js – sparning i Conquest buddy: spelet (cb.game), inställningarna (cb.settings), export och import.
// Allt som läses in (localStorage eller backup-fil) går igenom validate(): okända fält tas bort, tal och listor kontrolleras,
// prototyp-namn godtas aldrig. Kartans terräng sparas inte (den skapas av fröet); bara resursernas mängd, byggen och folk.
// Ingen DOM; testas i Node (tools/tests/unit.test.js).
import { MAP_W, MAP_H, BT, UT, KINDS, SIZES, DIFF, AGES, CIVS, CIV_IDS, MAPS, DENS, TECH, TECH_IDS, MAX_FOES, FORM_IDS, genMap, setSize, uMax, bMax, attach, rebuildBlock, updateVision } from './game.js';

export const APP = 'conquest-buddy', FORMAT = 1, MAX_CHARS = 8e6;   // FORMAT = kuvertet; spelet har egen version (v 1, 2 eller 3)
export const KEY = { game: 'cb.game', settings: 'cb.settings' };
// Tre sparplatser (användaren 2026-12-23): plats 1 är den gamla nyckeln cb.game.
export const SLOTS = ['cb.game', 'cb.game2', 'cb.game3'];

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, lo, hi, d = lo) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const int = (v, lo, hi, d = lo) => Math.round(num(v, lo, hi, d));
const BAD = new Set(['__proto__', 'constructor', 'prototype']);
const pick = (v, list, d) => (typeof v === 'string' && !BAD.has(v) && list.includes(v) ? v : d);
const UNIT_T = Object.keys(UT), TASKS = ['idle', 'move', 'gather', 'build', 'drop', 'explore', 'attack'];
const MAX_ID = 1e7;

let OWN = 1;   // högsta tillåtna ägare i spelet som läses (antal motståndare)
const vOwn = (v) => (v === undefined ? 0 : Number.isInteger(v) && v >= 0 && v <= OWN ? v : -1);   // -1: okänd ägare, posten släpps
function vUnit(u) {
  if (!isObj(u)) return null;
  const t = pick(u.t, UNIT_T, null), id = int(u.id, 1, MAX_ID, 0);
  if (!t || !id) return null;
  const o = { id, t, own: vOwn(u.own), x: num(u.x, 0.5, MAP_W - 0.5, 1), y: num(u.y, 0.5, MAP_H - 0.5, 1), task: pick(u.task, TASKS, 'idle'),
    path: [], carry: null, tgt: int(u.tgt, 0, MAX_ID, 0), job: pick(u.job, KINDS, null), man: u.man === true, hp: typeof u.hp === 'number' ? num(u.hp, 1, 1e4, 1) : null, cd: 0, raid: u.raid === true };
  if (isObj(u.carry) && KINDS.includes(u.carry.k)) o.carry = { k: u.carry.k, n: num(u.carry.n, 0, 10, 0) };
  if (o.task === 'move') o.task = 'idle';   // vägen sparas inte
  return o.own < 0 ? null : o;
}
function vBld(b) {
  if (!isObj(b)) return null;
  const t = pick(b.t, Object.keys(BT), null), id = int(b.id, 1, MAX_ID, 0);
  if (!t || !id) return null;
  const s = BT[t].size, o = { id, t, x: int(b.x, 0, MAP_W - s, 0), y: int(b.y, 0, MAP_H - s, 0), own: vOwn(b.own), prog: num(b.prog, 0, 1, 0), hp: typeof b.hp === 'number' ? num(b.hp, 1, 1e5, 1) : null, cd: 0, q: [] };
  const can = BT[t].trains || [];
  if (Array.isArray(b.q)) o.q = b.q.filter((x) => isObj(x) && (can.includes(x.t) || (x.t === 'age' && t === 'hall') || (x.t === 'tech' && typeof x.k === 'string' && TECH_IDS.includes(x.k) && TECH[x.k].at === t))).slice(0, 10).map((x) => (x.t === 'tech' ? { t: 'tech', k: x.k, left: num(x.left, 0, 120, 12) } : { t: x.t, left: num(x.left, 0, 120, 12) }));
  return o.own < 0 ? null : o;
}
function vNode(n) {
  if (!Array.isArray(n) || n.length !== 5) return null;
  const [id, k, x, y, amt] = n;
  if (!Number.isInteger(id) || id < 1 || id > MAX_ID || !KINDS.includes(k) || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return null;
  return { id, k, x, y, amt: num(amt, 0, 1000, 0) };
}
// Kontrollerar ett sparat spel (packat med pack()). Returnerar ett spelbart spel eller null.
// Version 1 (0.1–0.2) läses också: mellanstor karta, Normal, Läger, fullt liv.
const vAlloc = (al, d) => { al = isObj(al) ? al : {}; return { food: int(al.food, 0, 10, d.food), wood: int(al.wood, 0, 10, d.wood), gold: int(al.gold, 0, 10, d.gold), stone: int(al.stone, 0, 10, d.stone), build: int(al.build, 0, 10, d.build) }; };
const vRes = (r) => { r = isObj(r) ? r : {}; const o = {}; for (const k of KINDS) o[k] = num(r[k], 0, 1e7, 0); return o; };
// Version 2 (0.3–0.4) har en motståndare (ai som objekt, met som sant/falskt); version 3 (0.5) har listor per motståndare.
const vAi = (a, v, diff, i) => { a = isObj(a) ? a : {}; return { res: v === 1 ? { food: 200, wood: 200, gold: 100, stone: 150 } : vRes(a.res), alloc: vAlloc(a.alloc, { food: 5, wood: 4, gold: 2, stone: 1, build: 2 }),
  next: num(a.next, 0, 1e7, DIFF[diff].first + i * 45), wave: int(a.wave, 1, 200, DIFF[diff].wave) }; };
const vPt = (q) => (Array.isArray(q) && q.length === 2 ? [int(q[0], 0, MAP_W - 1), int(q[1], 0, MAP_H - 1)] : [0, 0]);
// Folken: ditt först, sedan 1–3 olika motståndare (högst så många som kartan rymmer). Samma räkning i validate och slotInfo.
function civList(civIn, size) {
  const civ = [pick(civIn[0], CIV_IDS, 'se')];
  for (const c of civIn.slice(1, 1 + (MAX_FOES[size] || 1))) { const k = pick(c, CIV_IDS, null); if (k && !civ.includes(k)) civ.push(k); }
  if (civ.length < 2) civ.push(CIV_IDS.find((c) => c !== civ[0]));
  return civ;
}
export function validate(p) {
  if (!isObj(p) || ![1, 2, 3].includes(p.v) || !Number.isInteger(p.seed)) return null;
  const size = pick(p.size, Object.keys(SIZES), 'medium'), diff = [0, 1, 2].includes(p.diff) ? p.diff : 1;
  setSize(size);
  const map = pick(p.map, Object.keys(MAPS), 'land'), dens = pick(p.dens, Object.keys(DENS), 'normal'), vTech = (a) => (Array.isArray(a) ? [...new Set(a.filter((k) => typeof k === 'string' && TECH_IDS.includes(k)))] : []), tech = Array.isArray(p.tech) ? p.tech : [];
  const age = Array.isArray(p.age) ? p.age : [], civIn = Array.isArray(p.civ) ? p.civ : [];
  // Folken: ditt först, sedan 1–3 motståndare (olika folk, högst så många som kartan rymmer).
  const civ = civList(civIn, size);
  const nf = civ.length - 1; OWN = nf;
  const aiIn = p.v === 3 && Array.isArray(p.ai) ? p.ai : [p.ai], metIn = p.v === 3 && Array.isArray(p.met) ? p.met : [p.met];
  const enIn = p.v === 3 && Array.isArray(p.enemy) ? p.enemy : [p.enemy];
  const g = { v: 3, seed: p.seed, size, map, dens, tech: civ.map((_, i) => vTech(tech[i])), diff, civ, t: num(p.t, 0, 1e7, 0), nid: 1, res: vRes(p.res), nodes: [], units: [], bld: [],
    enemy: civ.slice(1).map((_, i) => vPt(enIn[i])), met: civ.slice(1).map((_, i) => metIn[i] === true),
    alloc: vAlloc(p.alloc, { food: 4, wood: 4, gold: 1, stone: 1, build: 2 }),
    autoTrain: p.autoTrain === true, dev: p.dev === true, explored: new Uint8Array(MAP_W * MAP_H), ev: [],
    age: civ.map((_, i) => int(age[i], 0, AGES.length - 1, 0)), over: pick(p.over, ['won', 'lost'], null), alarm: -99,
    ai: civ.slice(1).map((_, i) => vAi(aiIn[i], p.v, diff, i)) };
  if (nf > 1 && p.v !== 3) return null;
  const seen = new Set(), uniq = (o) => { if (!o || seen.has(o.id)) return false; seen.add(o.id); return true; };
  g.nodes = (Array.isArray(p.nodes) ? p.nodes : []).slice(0, MAP_W * MAP_H).map(vNode).filter(uniq);
  if (p.v !== 3) {   // spel från före 0.5: hugg upp stigarna genom skogen som nya kartor har (skog fick stänga in basen)
    const cut = new Set(genMap(g.seed, g.map, g.dens, 1).cut);   // bara träden på stigarna
    g.nodes = g.nodes.filter((n) => n.k !== 'wood' || !cut.has(n.y * MAP_W + n.x));
  }
  g.bld = (Array.isArray(p.bld) ? p.bld : []).slice(0, 500).map(vBld).filter(uniq);
  g.units = (Array.isArray(p.units) ? p.units : []).slice(0, 400).map(vUnit).filter(uniq);
  if (!g.bld.some((b) => b.own === 0 && b.t === 'hall') && !g.units.some((u) => u.own === 0)) return null;   // inget kvar att spela med
  // Inga byggen ovanpå varandra eller på resurser: det som krockar släpps.
  const occ = new Set(g.nodes.filter((n) => n.amt > 0).map((n) => n.y * MAP_W + n.x));
  g.bld = g.bld.filter((b) => { const s = BT[b.t].size, cells = []; for (let y = b.y; y < b.y + s; y++) for (let x = b.x; x < b.x + s; x++) cells.push(y * MAP_W + x); if (cells.some((c) => occ.has(c))) return false; cells.forEach((c) => occ.add(c)); return true; });
  if (typeof p.explored === 'string' && /^[01]*$/.test(p.explored) && p.explored.length === MAP_W * MAP_H) for (let i = 0; i < p.explored.length; i++) g.explored[i] = p.explored.charCodeAt(i) - 48;
  g.nid = Math.max(0, ...g.nodes.map((n) => n.id), ...g.bld.map((b) => b.id), ...g.units.map((u) => u.id)) + 1;
  // Liv: saknas (version 1) = fullt; aldrig mer än max.
  for (const u of g.units) u.hp = Math.min(uMax(g, u), u.hp == null ? uMax(g, u) : u.hp);
  for (const b of g.bld) b.hp = Math.min(bMax(g, b), b.hp == null ? Math.max(1, Math.round(bMax(g, b) * (b.prog >= 1 ? 1 : Math.max(0.1, b.prog)))) : b.hp);
  attach(g);
  // Mål som inte finns längre: enheten blir ledig.
  for (const u of g.units) if (u.tgt && !seen.has(u.tgt)) { u.tgt = 0; if (u.task === 'build' || u.task === 'attack') u.task = 'idle'; }
  rebuildBlock(g); updateVision(g);
  return g;
}
// Packar spelet för lagring: utan härledda rutnät och vägar.
export function pack(g) {
  return { v: 3, seed: g.seed, size: g.size, map: g.map, dens: g.dens, tech: g.tech, diff: g.diff, civ: g.civ, t: g.t, res: g.res, met: g.met, enemy: g.enemy, alloc: g.alloc, autoTrain: g.autoTrain, dev: g.dev === true,
    age: g.age, over: g.over, ai: g.ai.map((a) => ({ res: a.res, alloc: a.alloc, next: a.next, wave: a.wave })),
    nodes: g.nodes.filter((n) => n.amt > 0).map((n) => [n.id, n.k, n.x, n.y, Math.round(n.amt * 100) / 100]),
    bld: g.bld.map((b) => ({ id: b.id, t: b.t, x: b.x, y: b.y, own: b.own, prog: Math.round(b.prog * 1000) / 1000, hp: Math.round(b.hp * 10) / 10, q: b.q.map((x) => (x.t === 'tech' ? { t: 'tech', k: x.k, left: x.left } : { t: x.t, left: x.left })) })),
    units: g.units.map((u) => ({ id: u.id, t: u.t, own: u.own, x: Math.round(u.x * 100) / 100, y: Math.round(u.y * 100) / 100, hp: Math.round(u.hp * 10) / 10, task: u.task, tgt: u.tgt, job: u.job, man: u.man, raid: u.raid || false, carry: u.carry })),
    explored: Array.from(g.explored).join('') };
}

/* ---------- Inställningar ---------- */
export const defaults = () => ({ grid: true, speed: 1, size: 'medium', map: 'land', dens: 'normal', foes: 1, form: 'line', diff: 1, civ: 'se', slot: 0, backup: { last: null, asked: null, remind: 'month' } });
export function vSettings(s) {
  const d = defaults();
  if (!isObj(s)) return d;
  const b = isObj(s.backup) ? s.backup : {}, day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  return { grid: s.grid !== false, speed: [0.5, 1, 2].includes(s.speed) ? s.speed : 1, size: pick(s.size, Object.keys(SIZES), 'medium'), map: pick(s.map, Object.keys(MAPS), 'land'), dens: pick(s.dens, Object.keys(DENS), 'normal'), foes: [1, 2, 3].includes(s.foes) ? s.foes : 1, form: pick(s.form, FORM_IDS, 'line'), diff: [0, 1, 2].includes(s.diff) ? s.diff : 1, civ: pick(s.civ, CIV_IDS, 'se'), slot: [0, 1, 2].includes(s.slot) ? s.slot : 0, backup: { last: day(b.last), asked: day(b.asked), remind: pick(b.remind, ['week', 'month', 'off'], 'month') } };
}

/* ---------- localStorage ---------- */
const getJSON = (k) => { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch { return null; } };
const slotKey = (i) => SLOTS[[0, 1, 2].includes(i) ? i : 0];
export function loadGame(slot = 0) { return validate(getJSON(slotKey(slot))); }
export function saveGame(g, slot = 0) { try { if (g) localStorage.setItem(slotKey(slot), JSON.stringify(pack(g))); else localStorage.removeItem(slotKey(slot)); return true; } catch { return false; } }
// Kort sammanfattning av en sparplats utan att läsa in spelet (ändrar inte kartans storlek).
export function slotInfo(slot) {
  const p = getJSON(slotKey(slot));
  if (!isObj(p) || ![1, 2, 3].includes(p.v)) return null;
  const civ = Array.isArray(p.civ) ? pick(p.civ[0], CIV_IDS, 'se') : 'se', age = Array.isArray(p.age) ? int(p.age[0], 0, AGES.length - 1, 0) : 0;
  return { civ, map: pick(p.map, Object.keys(MAPS), 'land'), size: pick(p.size, Object.keys(SIZES), 'medium'), diff: [0, 1, 2].includes(p.diff) ? p.diff : 1, t: num(p.t, 0, 1e7, 0), age, dev: p.dev === true, foes: civList(Array.isArray(p.civ) ? p.civ : [], pick(p.size, Object.keys(SIZES), 'medium')).length - 1, over: pick(p.over, ['won', 'lost'], null) };
}
export const rawSlots = () => SLOTS.map((k) => { try { return localStorage.getItem(k); } catch { return null; } });
export function restoreSlots(raw) { SLOTS.forEach((k, i) => { try { if (raw[i] == null) localStorage.removeItem(k); else localStorage.setItem(k, raw[i]); } catch { /* full */ } }); }
export function loadSettings() { return vSettings(getJSON(KEY.settings)); }
export function saveSettings(s) { try { localStorage.setItem(KEY.settings, JSON.stringify(s)); return true; } catch { return false; } }
export function ownKeys() { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('cb.')) out.push(k); } } catch { /* blockerad */ } return out; }

/* ---------- Export och import (U5): kuvertet {app, format, exported, data} ---------- */
// Alla tre sparplatserna följer med; den aktiva tas från spelet som pågår.
// Platser som inte går att läsa skrivs som null, så att filen alltid går att läsa in. validate() byter kartans storlek: den återställs.
const curSize = () => Object.keys(SIZES).find((k) => SIZES[k][0] === MAP_W && SIZES[k][1] === MAP_H) || 'medium';
export function exportText(g, settings, today) {
  const set = vSettings(settings), size = curSize();
  const games = SLOTS.map((k, i) => { if (i === set.slot) return g ? pack(g) : null; const v = validate(getJSON(k)); return v ? pack(v) : null; });
  setSize(size);
  return JSON.stringify({ app: APP, format: FORMAT, exported: today, data: { game: games[set.slot], games, settings: set } });
}
// → { data: { game, settings }, exported } | { error }
export function importText(text) {
  if (typeof text !== 'string' || !text.trim()) return { error: 'Filen är tom.' };
  if (text.length > MAX_CHARS) return { error: 'Filen är för stor för en backup.' };
  let o; try { o = JSON.parse(text); } catch { return { error: 'Filen är ingen backup från Conquest buddy.' }; }
  if (!isObj(o) || o.app !== APP || o.format !== FORMAT || !isObj(o.data)) return { error: 'Filen är ingen backup från Conquest buddy.' };
  const settings = vSettings(o.data.settings);
  // Äldre filer (0.1–0.2) har bara ett spel: det ersätter plats 1, plats 2 och 3 lämnas orörda (undefined = behåll).
  const multi = Array.isArray(o.data.games), list = multi ? o.data.games.slice(0, 3) : [o.data.game, undefined, undefined];
  while (list.length < 3) list.push(null);
  if (!multi) settings.slot = 0;
  const size = curSize(), games = list.map((x) => (x === undefined ? undefined : x == null ? null : validate(x)));
  setSize(size);
  const bad = list.filter((x, i) => x != null && !games[i]).length;   // trasiga platser hoppas över (blir tomma)
  if (bad && !games.some(Boolean)) return { error: 'Spelet i filen går inte att läsa.' };
  const exported = typeof o.exported === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.exported) ? o.exported : null;
  return { data: { game: games[settings.slot] || null, games, settings, multi, bad }, exported };
}
