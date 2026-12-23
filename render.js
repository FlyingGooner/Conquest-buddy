// render.js – ritar kartan i isometrisk vy på en <canvas> (Canvas 2D, ingen WebGL: billigast för batteriet).
// All grafik tecknas med kod en gång vid start (sprites med ljus och skugga) och kopieras sedan med drawImage.
// Bara rutor som syns ritas; dimman ritas ovanpå. Ingen spellogik här (den finns i game.js).
import { MAP_W, MAP_H, WATER, SAND, BT, inMap } from './game.js';

export const TW = 32, TH = 16;   // en ruta: 32 × 16 px vid zoom 1
// Ruta (x, y) i världen → punkt i bilden (rutans mitt, före kamera och zoom).
export const iso = (x, y) => [(x - y) * TW / 2, (x + y) * TH / 2];
// Punkt i bilden → ruta (flyttal).
export const unIso = (px, py) => [(px / (TW / 2) + py / (TH / 2)) / 2, (py / (TH / 2) - px / (TW / 2)) / 2];

const TEAM = ['#2f6fd6', '#c8402e'];
const SP = {};   // sprites: canvas per namn
let SCALE = 2;   // sprites ritas i SCALE × storlek (skarpt på täta skärmar och när man zoomar in)

function cv(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w * SCALE); c.height = Math.ceil(h * SCALE); const x = c.getContext('2d'); x.scale(SCALE, SCALE); return [c, x]; }
const shade = (hex, f) => {   // ljusare (f > 0) eller mörkare (f < 0)
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const m = (v) => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
};
function diamond(x, cx, cy, w, h) { x.beginPath(); x.moveTo(cx, cy - h / 2); x.lineTo(cx + w / 2, cy); x.lineTo(cx, cy + h / 2); x.lineTo(cx - w / 2, cy); x.closePath(); }
// Enkel slump med frö, så att varianterna ser likadana ut varje gång.
function prng(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

/* ---------- Sprites ---------- */
function tiles() {
  const make = (name, base, dots, seed) => {
    const [c, x] = cv(TW, TH); const r = prng(seed);
    diamond(x, TW / 2, TH / 2, TW + 0.6, TH + 0.6); x.fillStyle = base; x.fill();
    x.save(); diamond(x, TW / 2, TH / 2, TW, TH); x.clip();
    for (let i = 0; i < 18; i++) { x.fillStyle = dots[i % dots.length]; x.globalAlpha = 0.5; x.fillRect(r() * TW, r() * TH, 1.2, 0.8); }
    x.restore(); SP[name] = c;
  };
  for (let i = 0; i < 4; i++) make('grass' + i, ['#6fa64a', '#72a94c', '#6aa047', '#75ab4f'][i], ['#5b8f3a', '#86bb5c', '#9cc76a'], 11 + i * 7);
  make('sand', '#d8c48a', ['#c7b075', '#e6d6a2'], 5);
  for (let i = 0; i < 2; i++) {
    const [c, x] = cv(TW, TH); diamond(x, TW / 2, TH / 2, TW + 0.6, TH + 0.6); x.fillStyle = '#3f7fb5'; x.fill();
    x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 0.7; x.beginPath(); x.moveTo(8 + i * 6, 7); x.lineTo(13 + i * 6, 7); x.moveTo(15 - i * 4, 10); x.lineTo(20 - i * 4, 10); x.stroke();
    SP['water' + i] = c;
  }
}
function tree(i) {
  const [c, x] = cv(26, 40), r = prng(100 + i);
  x.fillStyle = 'rgba(0,0,0,.18)'; x.beginPath(); x.ellipse(13, 34, 9, 4, 0, 0, 7); x.fill();
  x.fillStyle = '#6b4a2b'; x.fillRect(12, 24, 2.4, 10); x.fillStyle = '#4f361f'; x.fillRect(13.6, 24, 0.8, 10);
  const pine = i % 3 === 0, col = ['#2f6b34', '#3a7a3b', '#2a6131'][i % 3];
  if (pine) {
    for (let k = 0; k < 3; k++) { const y = 8 + k * 6, w = 7 + k * 2.6; x.fillStyle = shade(col, -0.15); x.beginPath(); x.moveTo(13, y - 6); x.lineTo(13 + w, y + 6); x.lineTo(13 - w, y + 6); x.fill(); x.fillStyle = shade(col, 0.15); x.beginPath(); x.moveTo(13, y - 6); x.lineTo(13, y + 6); x.lineTo(13 - w, y + 6); x.fill(); }
  } else {
    const blob = (cx, cy, rr, f) => { x.fillStyle = shade(col, f); x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); };
    blob(13, 18, 9, -0.2); blob(9 + r() * 2, 15, 6, 0); blob(16, 13 + r() * 2, 6.5, 0.05); blob(11, 11, 5, 0.18); blob(14, 9, 3, 0.32);
  }
  SP['tree' + i] = c;
}
function bush() {
  const [c, x] = cv(22, 18);
  x.fillStyle = 'rgba(0,0,0,.18)'; x.beginPath(); x.ellipse(11, 14, 8, 3.2, 0, 0, 7); x.fill();
  for (const [cx, cy, rr, f] of [[7, 10, 5, -0.15], [15, 10, 5, -0.1], [11, 7, 5.5, 0.1]]) { x.fillStyle = shade('#3f8a3a', f); x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); }
  x.fillStyle = '#c42b45'; for (const [bx, by] of [[6, 9], [9, 5], [13, 8], [16, 11], [11, 11], [14, 5]]) { x.beginPath(); x.arc(bx, by, 1.2, 0, 7); x.fill(); }
  x.fillStyle = 'rgba(255,255,255,.6)'; for (const [bx, by] of [[9.4, 4.6], [13.4, 7.6]]) x.fillRect(bx, by, 0.6, 0.6);
  SP.bush = c;
}
function rocks(name, base, glint) {
  const [c, x] = cv(26, 18);
  x.fillStyle = 'rgba(0,0,0,.2)'; x.beginPath(); x.ellipse(13, 13, 10, 3.6, 0, 0, 7); x.fill();
  for (const [cx, cy, w, h] of [[8, 10, 6, 5], [17, 10, 6, 5], [12.5, 7, 7, 6]]) {
    x.fillStyle = shade(base, -0.25); x.beginPath(); x.moveTo(cx - w, cy + 2); x.lineTo(cx - w * 0.6, cy - h); x.lineTo(cx + w * 0.5, cy - h - 1); x.lineTo(cx + w, cy + 2); x.closePath(); x.fill();
    x.fillStyle = shade(base, 0.12); x.beginPath(); x.moveTo(cx - w * 0.6, cy - h); x.lineTo(cx + w * 0.5, cy - h - 1); x.lineTo(cx + w * 0.1, cy - 1); x.lineTo(cx - w * 0.8, cy); x.closePath(); x.fill();
  }
  if (glint) { x.fillStyle = glint; for (const [gx, gy] of [[7, 7], [12, 3.5], [16, 8], [10, 9]]) { x.fillRect(gx, gy, 1.6, 1.2); } x.fillStyle = '#fff'; x.fillRect(12.4, 3.4, 0.6, 0.6); }
  SP[name] = c;
}
// Isometrisk låda: golv w × w rutor, väggar med höjd h, tak (sadeltak eller platt). Ljus från vänster.
function box(x, size, h, wall, roof, kind) {
  const W = size * TW, Hh = size * TH, cx = W / 2, top = h + 14;   // top: plats för tak över golvets översta hörn
  const L = [0, top + Hh / 2], B = [cx, top + Hh], R = [W, top + Hh / 2], T = [cx, top];
  x.fillStyle = 'rgba(0,0,0,.22)'; diamond(x, cx + 3, top + Hh / 2 + 2, W, Hh); x.fill();
  // väggar (vänster ljus, höger mörk)
  x.fillStyle = shade(wall, 0.08); x.beginPath(); x.moveTo(L[0], L[1]); x.lineTo(B[0], B[1]); x.lineTo(B[0], B[1] - h); x.lineTo(L[0], L[1] - h); x.fill();
  x.fillStyle = shade(wall, -0.25); x.beginPath(); x.moveTo(B[0], B[1]); x.lineTo(R[0], R[1]); x.lineTo(R[0], R[1] - h); x.lineTo(B[0], B[1] - h); x.fill();
  // bjälkar/fogar
  x.strokeStyle = shade(wall, -0.45); x.lineWidth = 0.6; x.globalAlpha = 0.5;
  for (let k = 1; k < 3; k++) { const y = -h * k / 3; x.beginPath(); x.moveTo(L[0], L[1] + y); x.lineTo(B[0], B[1] + y); x.lineTo(R[0], R[1] + y); x.stroke(); }
  x.globalAlpha = 1;
  // dörr och fönster på vänster vägg
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const d = lerp(L, B, 0.55); x.fillStyle = '#3b2716'; x.beginPath(); x.moveTo(d[0] - 3, d[1] - 1.5); x.lineTo(d[0] + 3, d[1] + 1.5); x.lineTo(d[0] + 3, d[1] + 1.5 - h * 0.55); x.lineTo(d[0] - 3, d[1] - 1.5 - h * 0.55); x.fill();
  const wv = lerp(B, R, 0.5); x.fillStyle = '#f3d27a'; x.globalAlpha = 0.8; x.beginPath(); x.moveTo(wv[0] - 2.5, wv[1] + 1.2 - h * 0.45); x.lineTo(wv[0] + 2.5, wv[1] - 1.2 - h * 0.45); x.lineTo(wv[0] + 2.5, wv[1] - 1.2 - h * 0.75); x.lineTo(wv[0] - 2.5, wv[1] + 1.2 - h * 0.75); x.fill(); x.globalAlpha = 1;
  // tak: sadeltak längs vänster–höger
  const Lt = [L[0] - 2, L[1] - h + 1], Bt = [B[0], B[1] - h + 2], Rt = [R[0] + 2, R[1] - h + 1], Tt = [T[0], T[1] - h], rise = kind === 'flat' ? 2 : size * 7;
  const ridgeA = [(Lt[0] + Tt[0]) / 2, (Lt[1] + Tt[1]) / 2 - rise], ridgeB = [(Bt[0] + Rt[0]) / 2, (Bt[1] + Rt[1]) / 2 - rise];
  x.fillStyle = shade(roof, -0.2); x.beginPath(); x.moveTo(Tt[0], Tt[1]); x.lineTo(Rt[0], Rt[1]); x.lineTo(ridgeB[0], ridgeB[1]); x.lineTo(ridgeA[0], ridgeA[1]); x.fill();
  x.fillStyle = shade(roof, 0.12); x.beginPath(); x.moveTo(Lt[0], Lt[1]); x.lineTo(Bt[0], Bt[1]); x.lineTo(ridgeB[0], ridgeB[1]); x.lineTo(ridgeA[0], ridgeA[1]); x.fill();
  x.fillStyle = shade(roof, -0.05); x.beginPath(); x.moveTo(Bt[0], Bt[1]); x.lineTo(Rt[0], Rt[1]); x.lineTo(ridgeB[0], ridgeB[1]); x.fill();
  x.strokeStyle = shade(roof, -0.4); x.lineWidth = 0.8; x.beginPath(); x.moveTo(ridgeA[0], ridgeA[1]); x.lineTo(ridgeB[0], ridgeB[1]); x.stroke();
  return { W, top, Hh, ridgeA, ridgeB };
}
function building(t, own) {
  const s = BT[t].size, conf = {
    hall: { h: 20, wall: '#cdb48a', roof: own ? '#8a3a2a' : '#3a5c8a' }, house: { h: 11, wall: '#c9a978', roof: '#7d5a3a' },
    mill: { h: 12, wall: '#d4bf92', roof: '#9a7a40' }, lumber: { h: 9, wall: '#a07a4e', roof: '#6b5236' }, mine: { h: 9, wall: '#9a9488', roof: '#5f5a52' } }[t];
  const W = s * TW, Hh = s * TH, extra = t === 'hall' ? 22 : t === 'mill' ? 18 : 0;
  const [c, x] = cv(W + 6, conf.h + 14 + Hh + 4 + extra);
  x.translate(0, extra);
  const r = box(x, s, conf.h, conf.wall, conf.roof, t === 'lumber' || t === 'mine' ? 'flat' : 'gable');
  if (t === 'hall') {   // torn med flagga i lagets färg
    x.fillStyle = shade('#cdb48a', -0.1); x.fillRect(r.ridgeA[0] - 4, r.ridgeA[1] - 16, 8, 18); x.fillStyle = shade('#cdb48a', -0.35); x.fillRect(r.ridgeA[0], r.ridgeA[1] - 16, 4, 18);
    x.fillStyle = shade(conf.roof, -0.1); x.beginPath(); x.moveTo(r.ridgeA[0] - 5.5, r.ridgeA[1] - 16); x.lineTo(r.ridgeA[0], r.ridgeA[1] - 25); x.lineTo(r.ridgeA[0] + 5.5, r.ridgeA[1] - 16); x.fill();
    x.strokeStyle = '#3b2716'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(r.ridgeA[0], r.ridgeA[1] - 25); x.lineTo(r.ridgeA[0], r.ridgeA[1] - 33); x.stroke();
    x.fillStyle = TEAM[own]; x.beginPath(); x.moveTo(r.ridgeA[0], r.ridgeA[1] - 33); x.lineTo(r.ridgeA[0] + 7, r.ridgeA[1] - 30.5); x.lineTo(r.ridgeA[0], r.ridgeA[1] - 28); x.fill();
  }
  if (t === 'mill') {   // vingar
    const [mx, my] = [r.ridgeB[0] - 4, r.ridgeB[1] - 2];
    x.strokeStyle = '#5a4128'; x.lineWidth = 1.4; x.beginPath(); for (const a of [0.4, 2, 3.55, 5.1]) { x.moveTo(mx, my); x.lineTo(mx + Math.cos(a) * 13, my + Math.sin(a) * 13); } x.stroke();
    x.fillStyle = 'rgba(240,230,210,.85)'; for (const a of [0.4, 2, 3.55, 5.1]) { x.beginPath(); x.moveTo(mx + Math.cos(a) * 4, my + Math.sin(a) * 4); x.lineTo(mx + Math.cos(a) * 13, my + Math.sin(a) * 13); x.lineTo(mx + Math.cos(a + 0.3) * 12, my + Math.sin(a + 0.3) * 12); x.fill(); }
  }
  if (t === 'lumber') { x.fillStyle = '#8a5f35'; for (let k = 0; k < 3; k++) { x.beginPath(); x.ellipse(W - 14 + k * 4, r.top + Hh - 6 - k * 2, 2, 1.6, 0, 0, 7); x.fill(); } }
  if (t === 'mine') { x.fillStyle = '#e0b83a'; x.fillRect(W / 2 + 10, r.top + Hh - 8, 3, 2); x.fillStyle = '#aaa'; x.fillRect(W / 2 + 6, r.top + Hh - 6, 3, 2); }
  return { c, ox: c.width / SCALE / 2 - 3, oy: (r.top + Hh) + extra };   // ankare: golvets nedersta hörn
}
function site(s) {   // byggplats: grund och ställning
  const W = s * TW, Hh = s * TH, [c, x] = cv(W, Hh + 16);
  diamond(x, W / 2, 16 + Hh / 2, W - 2, Hh - 1); x.fillStyle = '#a98a5c'; x.fill(); x.strokeStyle = '#7b6240'; x.lineWidth = 1; x.stroke();
  x.strokeStyle = '#6b4a2b'; x.lineWidth = 1.2;
  for (const [px, py] of [[W / 2, 18], [8, 16 + Hh / 2], [W - 8, 16 + Hh / 2], [W / 2, 14 + Hh]]) { x.beginPath(); x.moveTo(px, py); x.lineTo(px, py - 14); x.stroke(); }
  return { c, ox: W / 2, oy: 16 + Hh };
}
// Bybo: 4 bilder för gång (ben och arm), lagets färg på tunikan. Spejaren rider.
function person(team, frame, kind) {
  const [c, x] = cv(16, 26), col = TEAM[team], sw = [0, 1.6, 0, -1.6][frame];
  x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.ellipse(8, 23.5, 5, 2, 0, 0, 7); x.fill();
  if (kind === 'scout') {
    x.fillStyle = '#7a5434'; x.beginPath(); x.ellipse(8, 17, 6.5, 3.4, 0, 0, 7); x.fill();
    x.fillStyle = '#5c3e25'; x.fillRect(3 + sw * 0.4, 18, 1.4, 5); x.fillRect(11.5 - sw * 0.4, 18, 1.4, 5);
    x.beginPath(); x.moveTo(13, 15); x.lineTo(16, 11); x.lineTo(15.5, 15.5); x.fill();
    x.fillStyle = shade(col, 0.1); x.fillRect(6, 8, 4, 7); x.fillStyle = '#f0c9a0'; x.beginPath(); x.arc(8, 6, 2.4, 0, 7); x.fill();
    x.fillStyle = shade(col, -0.3); x.fillRect(5.6, 3.2, 4.8, 1.6);
  } else {
    x.fillStyle = '#4b3a2a'; x.fillRect(6.2 + sw * 0.5, 17, 1.6, 6); x.fillRect(8.4 - sw * 0.5, 17, 1.6, 6);
    x.fillStyle = shade(col, 0.15); x.beginPath(); x.moveTo(5, 10); x.lineTo(11, 10); x.lineTo(11.5, 18); x.lineTo(4.5, 18); x.fill();
    x.fillStyle = shade(col, -0.2); x.fillRect(8, 10, 3.5, 8);
    x.fillStyle = '#f0c9a0'; x.fillRect(3.6, 11 - sw * 0.6, 1.6, 4.5); x.fillRect(10.9, 11 + sw * 0.6, 1.6, 4.5);
    x.beginPath(); x.arc(8, 7.5, 2.6, 0, 7); x.fill();
    x.fillStyle = '#c9a25a'; x.beginPath(); x.ellipse(8, 5.6, 3.6, 1.3, 0, 0, 7); x.fill(); x.fillRect(6.4, 3.4, 3.2, 2.2);
  }
  return c;
}
const CARRY_COL = { food: '#c42b45', wood: '#8a5f35', gold: '#e0b83a', stone: '#9a9a9a' };

export function initSprites(dpr) {
  SCALE = Math.min(4, Math.max(2, Math.ceil(dpr * 1.5)));
  tiles(); bush();
  for (let i = 0; i < 6; i++) tree(i);
  rocks('gold', '#8b7a52', '#f2c641'); rocks('stone', '#9a958c', null);
  for (const t of Object.keys(BT)) for (const own of [0, 1]) SP['b_' + t + own] = building(t, own);
  SP.site2 = site(2); SP.site3 = site(3);
  for (const own of [0, 1]) for (let f = 0; f < 4; f++) { SP[`vil${own}_${f}`] = person(own, f, 'vil'); SP[`scout${own}_${f}`] = person(own, f, 'scout'); }
}

/* ---------- Ritning ---------- */
// cam: {x, y} = bildpunkt (före zoom) i skärmens mitt, z = zoom. view: {w, h} i CSS-px. sel: markerade id. ghost: byggspöke.
export function draw(ctx, g, cam, view, opt) {
  const { sel, ghost, dpr, t } = opt, z = cam.z;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0d0f0c'; ctx.fillRect(0, 0, view.w, view.h);
  const ox = view.w / 2 - cam.x * z, oy = view.h / 2 - cam.y * z;
  const sx = (px) => ox + px * z, sy = (py) => oy + py * z;
  // Synliga rutor: hörnen på skärmen omräknade till rutor, med marginal för höga saker.
  const c = [[0, 0], [view.w, 0], [0, view.h], [view.w, view.h]].map(([a, b]) => unIso((a - ox) / z, (b - oy) / z));
  const x0 = Math.max(0, Math.floor(Math.min(...c.map((p) => p[0]))) - 1), x1 = Math.min(MAP_W - 1, Math.ceil(Math.max(...c.map((p) => p[0]))) + 1);
  const y0 = Math.max(0, Math.floor(Math.min(...c.map((p) => p[1]))) - 1), y1 = Math.min(MAP_H - 1, Math.ceil(Math.max(...c.map((p) => p[1]))) + 3);
  ctx.imageSmoothingEnabled = true;
  const tw = TW * z, th = TH * z, wt = Math.floor(t * 1.5) % 2;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * MAP_W + x;
    if (!g.explored[i]) continue;
    const ter = g.ter[i], sp = ter === WATER ? SP['water' + ((wt + x + y) % 2)] : ter === SAND ? SP.sand : SP['grass' + ((x * 7 + y * 13) % 4)];
    const [px, py] = iso(x + 0.5, y + 0.5);
    ctx.drawImage(sp, sx(px) - tw / 2, sy(py) - th / 2, tw, th);
  }
  // Rutnät (användaren 2026-12-23): tunna linjer längs rutorna, tydligare medan ett bygge placeras. En enda path per bild.
  if (opt.grid || ghost) {
    ctx.beginPath();
    for (let y = y0; y <= y1 + 1; y++) for (let x = x0; x <= x1; x++) {   // linjer längs x-axeln (rutornas övre vänstra kant)
      if (!g.explored[Math.min(y, MAP_H - 1) * MAP_W + x] && !(y > 0 && g.explored[(y - 1) * MAP_W + x])) continue;
      const [ax, ay] = iso(x, y), [bx, by] = iso(x + 1, y);
      ctx.moveTo(sx(ax), sy(ay)); ctx.lineTo(sx(bx), sy(by));
    }
    for (let x = x0; x <= x1 + 1; x++) for (let y = y0; y <= y1; y++) {   // linjer längs y-axeln
      if (!g.explored[y * MAP_W + Math.min(x, MAP_W - 1)] && !(x > 0 && g.explored[y * MAP_W + x - 1])) continue;
      const [ax, ay] = iso(x, y), [bx, by] = iso(x, y + 1);
      ctx.moveTo(sx(ax), sy(ay)); ctx.lineTo(sx(bx), sy(by));
    }
    ctx.strokeStyle = ghost ? 'rgba(255,255,255,.32)' : 'rgba(0,0,0,.16)'; ctx.lineWidth = 1; ctx.stroke();
  }
  // Saker sorterade efter djup (x + y).
  const items = [];
  const vis = (x, y) => inMap(x, y) && g.vis[y * MAP_W + x];
  for (const n of g.nodes) {
    if (n.amt <= 0 || n.x < x0 || n.x > x1 || n.y < y0 || n.y > y1 || !g.explored[n.y * MAP_W + n.x]) continue;
    items.push([n.x + n.y + 1, 'n', n]);
  }
  for (const b of g.bld) {
    const s = BT[b.t].size;
    if (b.x + s < x0 || b.x > x1 || b.y + s < y0 || b.y > y1) continue;
    if (b.own !== 0 && !g.explored[(b.y + 1) * MAP_W + b.x + 1]) continue;
    items.push([b.x + b.y + s * 2 - 0.5, 'b', b]);
  }
  for (const u of g.units) {
    if (u.x < x0 - 1 || u.x > x1 + 1 || u.y < y0 - 1 || u.y > y1 + 1) continue;
    if (u.own !== 0 && !vis(Math.floor(u.x), Math.floor(u.y))) continue;
    items.push([u.x + u.y, 'u', u]);
  }
  items.sort((a, b) => a[0] - b[0]);
  for (const [, k, o] of items) {
    if (k === 'n') {
      const [px, py] = iso(o.x + 0.5, o.y + 0.5), s = o.k === 'wood' ? SP['tree' + ((o.x * 3 + o.y * 5) % 6)] : o.k === 'food' ? SP.bush : SP[o.k];
      const w = s.width / SCALE * z, h = s.height / SCALE * z, by = o.k === 'wood' ? 34 : 14;
      ctx.drawImage(s, sx(px) - w / 2, sy(py) - by * z, w, h);
      if (sel.has(o.id)) ring(ctx, sx(px), sy(py), z, '#fff');
    } else if (k === 'b') {
      const s = BT[o.t].size, [px, py] = iso(o.x + s, o.y + s);   // golvets nedersta hörn
      if (o.prog < 1) {
        const sp = SP['site' + s]; const w = sp.c.width / SCALE * z, h = sp.c.height / SCALE * z;
        ctx.drawImage(sp.c, sx(px - 0) - sp.ox * z, sy(py - TH / 2) - (sp.oy - TH / 2) * z - 0, w, h);
        if (o.prog > 0) {   // huset växer fram nedifrån
          const sp2 = SP['b_' + o.t + o.own], h2 = sp2.c.height / SCALE, cut = h2 * o.prog;
          ctx.drawImage(sp2.c, 0, (h2 - cut) * SCALE, sp2.c.width, cut * SCALE, sx(px) - sp2.ox * z, sy(py) - sp2.oy * z + (h2 - cut) * z, sp2.c.width / SCALE * z, cut * z);
        }
        bar(ctx, sx(px), sy(py) - (s * TH + 6) * z, z, o.prog);
      } else {
        const sp = SP['b_' + o.t + o.own];
        ctx.drawImage(sp.c, sx(px) - sp.ox * z, sy(py) - sp.oy * z, sp.c.width / SCALE * z, sp.c.height / SCALE * z);
        if (o.q.length && o.own === 0) bar(ctx, sx(px), sy(py) - (s * TH + 30) * z, z, 1 - o.q[0].left / 12);
      }
      if (sel.has(o.id)) { const [cx, cy] = iso(o.x + s / 2, o.y + s / 2); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; diamondPath(ctx, sx(cx), sy(cy), s * TW * z, s * TH * z); ctx.stroke(); }
    } else {
      const [px, py] = iso(o.x, o.y), f = o.moving ? Math.floor(t * 8 + o.id) % 4 : o.act ? (Math.floor(t * 4 + o.id) % 2) * 2 + 1 : 0;
      if (sel.has(o.id)) ring(ctx, sx(px), sy(py), z, '#fff');
      const sp = SP[`${o.t}${o.own}_${f}`], w = sp.width / SCALE * z, h = sp.height / SCALE * z;
      const flip = o.dir != null && Math.cos(o.dir) - Math.sin(o.dir) < 0;   // går åt vänster på skärmen
      if (flip) { ctx.save(); ctx.translate(sx(px), 0); ctx.scale(-1, 1); ctx.drawImage(sp, -w / 2, sy(py) - 23.5 * z, w, h); ctx.restore(); }
      else ctx.drawImage(sp, sx(px) - w / 2, sy(py) - 23.5 * z, w, h);
      if (o.carry && o.carry.n > 0) { ctx.fillStyle = CARRY_COL[o.carry.k]; ctx.fillRect(sx(px) + (flip ? -6 : 3) * z, sy(py) - 15 * z, 3.2 * z, 3.2 * z); }
    }
  }
  // Dimma: svart där ingen varit, mörkt där ingen ser just nu.
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * MAP_W + x;
    if (g.vis[i]) continue;
    const [px, py] = iso(x + 0.5, y + 0.5);
    ctx.fillStyle = g.explored[i] ? 'rgba(8,10,14,.42)' : '#0d0f0c';
    diamondPath(ctx, sx(px), sy(py), tw + 1, th + 1); ctx.fill();
  }
  if (ghost) {
    const s = BT[ghost.t].size, [px, py] = iso(ghost.x + s, ghost.y + s), sp = SP['b_' + ghost.t + '0'];
    ctx.globalAlpha = 0.55; ctx.drawImage(sp.c, sx(px) - sp.ox * z, sy(py) - sp.oy * z, sp.c.width / SCALE * z, sp.c.height / SCALE * z); ctx.globalAlpha = 1;
    const [cx, cy] = iso(ghost.x + s / 2, ghost.y + s / 2);
    ctx.fillStyle = ghost.ok ? 'rgba(80,220,120,.35)' : 'rgba(230,60,60,.45)'; ctx.strokeStyle = ghost.ok ? '#5fe08a' : '#ff5a5a'; ctx.lineWidth = 2;
    diamondPath(ctx, sx(cx), sy(cy), s * TW * z, s * TH * z); ctx.fill(); ctx.stroke();
  }
  return { ox, oy };
}
function diamondPath(x, cx, cy, w, h) { x.beginPath(); x.moveTo(cx, cy - h / 2); x.lineTo(cx + w / 2, cy); x.lineTo(cx, cy + h / 2); x.lineTo(cx - w / 2, cy); x.closePath(); }
function ring(ctx, cx, cy, z, col) { ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(cx, cy, 7 * z, 3.5 * z, 0, 0, 7); ctx.stroke(); }
function bar(ctx, cx, cy, z, p) { const w = 22 * z; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(cx - w / 2 - 1, cy - 1, w + 2, 4 * z + 2); ctx.fillStyle = '#ffd166'; ctx.fillRect(cx - w / 2, cy, w * Math.max(0, Math.min(1, p)), 4 * z); }

// Minikartan: en bildpunkt per ruta, isometriskt vriden som huvudkartan.
export function drawMini(ctx, g, size, cam, view) {
  const k = size / (MAP_W + MAP_H);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, size, size);
  const mx = (x, y) => [(x - y + MAP_H) * k, (x + y) * k * 0.5 + (size - (MAP_W + MAP_H) * k * 0.5) / 2];
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const i = y * MAP_W + x;
    if (!g.explored[i]) continue;
    const b = g.blk[i], ter = g.ter[i];
    let col = ter === WATER ? '#3f7fb5' : ter === SAND ? '#d8c48a' : '#6fa64a';
    if (b < 0) { const n = g.nodes.find((q) => q.id === -b); col = n ? { wood: '#2f6b34', food: '#c42b45', gold: '#f2c641', stone: '#a8a39a' }[n.k] : col; }
    if (b > 0) { const o = g.bld.find((q) => q.id === b); if (o) col = TEAM[o.own]; }
    if (!g.vis[i]) col = shadeHex(col);
    const [px, py] = mx(x, y); ctx.fillStyle = col; ctx.fillRect(px, py, k * 2 + 0.5, k + 0.5);
  }
  for (const u of g.units) if (u.own === 0 || g.vis[Math.floor(u.y) * MAP_W + Math.floor(u.x)]) { const [px, py] = mx(u.x, u.y); ctx.fillStyle = u.own ? '#ff7b6b' : '#fff'; ctx.fillRect(px - 1, py - 1, 2.5, 2.5); }
  // ram för det som syns
  const corners = [[0, 0], [view.w, 0], [view.w, view.h], [0, view.h]].map(([a, b]) => unIso(cam.x + (a - view.w / 2) / cam.z, cam.y + (b - view.h / 2) / cam.z)).map(([x, y]) => mx(x, y));
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.stroke();
  return { k, mx };
}
const shadeHex = (c) => (c[0] === '#' ? shade(c, -0.45) : c);
// Punkt på minikartan → ruta.
export function miniToTile(px, py, size) {
  const k = size / (MAP_W + MAP_H), oy = (size - (MAP_W + MAP_H) * k * 0.5) / 2;
  const a = px / k - MAP_H, b = (py - oy) / (k * 0.5);
  return [(a + b) / 2, (b - a) / 2];
}
