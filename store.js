// store.js – sparning i Conquest buddy: spelet (cb.game), inställningarna (cb.settings), export och import.
// Allt som läses in (localStorage eller backup-fil) går igenom validate(): okända fält tas bort, tal och listor kontrolleras,
// prototyp-namn godtas aldrig. Kartans terräng sparas inte (den skapas av fröet); bara resursernas mängd, byggen och folk.
// Ingen DOM; testas i Node (tools/tests/unit.test.js).
import { MAP_W, MAP_H, BT, KINDS, attach, rebuildBlock, updateVision } from './game.js';

export const APP = 'conquest-buddy', FORMAT = 1, MAX_CHARS = 8e6;
export const KEY = { game: 'cb.game', settings: 'cb.settings' };

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, lo, hi, d = lo) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const int = (v, lo, hi, d = lo) => Math.round(num(v, lo, hi, d));
const BAD = new Set(['__proto__', 'constructor', 'prototype']);
const pick = (v, list, d) => (typeof v === 'string' && !BAD.has(v) && list.includes(v) ? v : d);
const UNIT_T = ['vil', 'scout'], TASKS = ['idle', 'move', 'gather', 'build', 'drop', 'explore'];
const MAX_ID = 1e7;

function vUnit(u) {
  if (!isObj(u)) return null;
  const t = pick(u.t, UNIT_T, null), id = int(u.id, 1, MAX_ID, 0);
  if (!t || !id) return null;
  const o = { id, t, own: u.own === 1 ? 1 : 0, x: num(u.x, 0.5, MAP_W - 0.5, 1), y: num(u.y, 0.5, MAP_H - 0.5, 1), task: pick(u.task, TASKS, 'idle'),
    path: [], carry: null, tgt: int(u.tgt, 0, MAX_ID, 0), job: pick(u.job, KINDS, null), man: u.man === true };
  if (isObj(u.carry) && KINDS.includes(u.carry.k)) o.carry = { k: u.carry.k, n: num(u.carry.n, 0, 10, 0) };
  if (o.task === 'move') o.task = 'idle';   // vägen sparas inte
  return o;
}
function vBld(b) {
  if (!isObj(b)) return null;
  const t = pick(b.t, Object.keys(BT), null), id = int(b.id, 1, MAX_ID, 0);
  if (!t || !id) return null;
  const s = BT[t].size, o = { id, t, x: int(b.x, 0, MAP_W - s, 0), y: int(b.y, 0, MAP_H - s, 0), own: b.own === 1 ? 1 : 0, prog: num(b.prog, 0, 1, 0), q: [] };
  if (Array.isArray(b.q)) o.q = b.q.filter((x) => isObj(x) && x.t === 'vil').slice(0, 10).map((x) => ({ t: 'vil', left: num(x.left, 0, 60, 12) }));
  return o;
}
function vNode(n) {
  if (!Array.isArray(n) || n.length !== 5) return null;
  const [id, k, x, y, amt] = n;
  if (!Number.isInteger(id) || id < 1 || id > MAX_ID || !KINDS.includes(k) || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return null;
  return { id, k, x, y, amt: num(amt, 0, 1000, 0) };
}
// Kontrollerar ett sparat spel (packat med pack()). Returnerar ett spelbart spel eller null.
export function validate(p) {
  if (!isObj(p) || p.v !== 1 || !Number.isInteger(p.seed)) return null;
  const res = isObj(p.res) ? p.res : {}, al = isObj(p.alloc) ? p.alloc : {};
  const g = { v: 1, seed: p.seed, t: num(p.t, 0, 1e7, 0), nid: 1, res: {}, nodes: [], units: [], bld: [], enemy: [0, 0], met: p.met === true,
    alloc: { food: int(al.food, 0, 10, 4), wood: int(al.wood, 0, 10, 4), gold: int(al.gold, 0, 10, 1), stone: int(al.stone, 0, 10, 1), build: int(al.build, 0, 10, 2) },
    autoTrain: p.autoTrain === true, explored: new Uint8Array(MAP_W * MAP_H), ev: [] };
  for (const k of KINDS) g.res[k] = num(res[k], 0, 1e7, 0);
  if (Array.isArray(p.enemy) && p.enemy.length === 2) g.enemy = [int(p.enemy[0], 0, MAP_W - 1), int(p.enemy[1], 0, MAP_H - 1)];
  const seen = new Set(), uniq = (o) => { if (!o || seen.has(o.id)) return false; seen.add(o.id); return true; };
  g.nodes = (Array.isArray(p.nodes) ? p.nodes : []).slice(0, MAP_W * MAP_H).map(vNode).filter(uniq);
  g.bld = (Array.isArray(p.bld) ? p.bld : []).slice(0, 500).map(vBld).filter(uniq);
  g.units = (Array.isArray(p.units) ? p.units : []).slice(0, 400).map(vUnit).filter(uniq);
  if (!g.bld.some((b) => b.own === 0 && b.t === 'hall') && !g.units.some((u) => u.own === 0)) return null;   // inget kvar att spela med
  // Inga byggen ovanpå varandra eller på resurser: det som krockar släpps.
  const occ = new Set(g.nodes.filter((n) => n.amt > 0).map((n) => n.y * MAP_W + n.x));
  g.bld = g.bld.filter((b) => { const s = BT[b.t].size, cells = []; for (let y = b.y; y < b.y + s; y++) for (let x = b.x; x < b.x + s; x++) cells.push(y * MAP_W + x); if (cells.some((c) => occ.has(c))) return false; cells.forEach((c) => occ.add(c)); return true; });
  if (typeof p.explored === 'string' && /^[01]*$/.test(p.explored) && p.explored.length === MAP_W * MAP_H) for (let i = 0; i < p.explored.length; i++) g.explored[i] = p.explored.charCodeAt(i) - 48;
  g.nid = Math.max(0, ...g.nodes.map((n) => n.id), ...g.bld.map((b) => b.id), ...g.units.map((u) => u.id)) + 1;
  attach(g);
  // Mål som inte finns längre: enheten blir ledig.
  for (const u of g.units) if (u.tgt && !seen.has(u.tgt)) { u.tgt = 0; if (u.task === 'build') u.task = 'idle'; }
  rebuildBlock(g); updateVision(g);
  return g;
}
// Packar spelet för lagring: utan härledda rutnät och vägar.
export function pack(g) {
  return { v: 1, seed: g.seed, t: g.t, res: g.res, met: g.met, enemy: g.enemy, alloc: g.alloc, autoTrain: g.autoTrain,
    nodes: g.nodes.filter((n) => n.amt > 0).map((n) => [n.id, n.k, n.x, n.y, Math.round(n.amt * 100) / 100]),
    bld: g.bld.map((b) => ({ id: b.id, t: b.t, x: b.x, y: b.y, own: b.own, prog: Math.round(b.prog * 1000) / 1000, q: b.q })),
    units: g.units.map((u) => ({ id: u.id, t: u.t, own: u.own, x: Math.round(u.x * 100) / 100, y: Math.round(u.y * 100) / 100, task: u.task, tgt: u.tgt, job: u.job, man: u.man, carry: u.carry })),
    explored: Array.from(g.explored).join('') };
}

/* ---------- Inställningar ---------- */
export const defaults = () => ({ grid: true, speed: 1, backup: { last: null, asked: null, remind: 'month' } });
export function vSettings(s) {
  const d = defaults();
  if (!isObj(s)) return d;
  const b = isObj(s.backup) ? s.backup : {}, day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  return { grid: s.grid !== false, speed: [0.5, 1, 2].includes(s.speed) ? s.speed : 1, backup: { last: day(b.last), asked: day(b.asked), remind: pick(b.remind, ['week', 'month', 'off'], 'month') } };
}

/* ---------- localStorage ---------- */
const getJSON = (k) => { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch { return null; } };
export function loadGame() { return validate(getJSON(KEY.game)); }
export function saveGame(g) { try { if (g) localStorage.setItem(KEY.game, JSON.stringify(pack(g))); else localStorage.removeItem(KEY.game); return true; } catch { return false; } }
export function loadSettings() { return vSettings(getJSON(KEY.settings)); }
export function saveSettings(s) { try { localStorage.setItem(KEY.settings, JSON.stringify(s)); return true; } catch { return false; } }
export function ownKeys() { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('cb.')) out.push(k); } } catch { /* blockerad */ } return out; }

/* ---------- Export och import (U5): kuvertet {app, format, exported, data} ---------- */
export function exportText(g, settings, today) {
  return JSON.stringify({ app: APP, format: FORMAT, exported: today, data: { game: g ? pack(g) : null, settings: vSettings(settings) } });
}
// → { data: { game, settings }, exported } | { error }
export function importText(text) {
  if (typeof text !== 'string' || !text.trim()) return { error: 'Filen är tom.' };
  if (text.length > MAX_CHARS) return { error: 'Filen är för stor för en backup.' };
  let o; try { o = JSON.parse(text); } catch { return { error: 'Filen är ingen backup från Conquest buddy.' }; }
  if (!isObj(o) || o.app !== APP || o.format !== FORMAT || !isObj(o.data)) return { error: 'Filen är ingen backup från Conquest buddy.' };
  const game = o.data.game == null ? null : validate(o.data.game);
  if (o.data.game != null && !game) return { error: 'Spelet i filen går inte att läsa.' };
  const exported = typeof o.exported === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.exported) ? o.exported : null;
  return { data: { game, settings: vSettings(o.data.settings) }, exported };
}
