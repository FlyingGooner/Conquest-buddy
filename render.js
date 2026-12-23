// render.js – ritar kartan i isometrisk vy på en <canvas> (Canvas 2D, ingen WebGL: billigast för batteriet).
// All grafik tecknas med kod en gång (sprites med texturer, ljus från vänster uppe och slagskuggor åt höger nere)
// och kopieras sedan med drawImage. Bara rutor som syns ritas; dimman ritas ovanpå. Ingen spellogik här (game.js).
// Egen grafik: inga bilder eller figurer från andra spel.
import { MAP_W, MAP_H, WATER, SAND, BT, UT, inMap, uMax, bMax, AGES, TECH } from './game.js';

export const TW = 32, TH = 16;   // en ruta: 32 × 16 px vid zoom 1
export const iso = (x, y) => [(x - y) * TW / 2, (x + y) * TH / 2];
export const unIso = (px, py) => [(px / (TW / 2) + py / (TH / 2)) / 2, (py / (TH / 2) - px / (TW / 2)) / 2];

const TEAM = ['#2f6fd6', '#c8402e', '#8e44ad', '#d98a1c'];   // du blå; motståndarna röd, lila, orange
const SP = {};   // sprites: {c, ox, oy, ...} per namn; ox/oy = ankarpunkten i spritens enheter
let SCALE = 2;

function cv(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w * SCALE); c.height = Math.ceil(h * SCALE); const x = c.getContext('2d'); x.scale(SCALE, SCALE); return [c, x]; }
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const shade = (hex, f) => { const m = (v) => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)); return `rgb(${rgb(hex).map(m).join(',')})`; };
function poly(x, pts) { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); }
function diamond(x, cx, cy, w, h) { poly(x, [[cx, cy - h / 2], [cx + w / 2, cy], [cx, cy + h / 2], [cx - w / 2, cy]]); }
function prng(s) { s = s % 2147483647 || 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
// Fyller en fyrhörning (väggyta) med en textur: f(x, u, v) ritar i ett koordinatsystem där u = 0..1 längs väggen, v = 0..1 uppåt.
function face(x, p0, p1, h, fill) {
  // p0, p1 = nedre hörnen; väggen går h uppåt
  x.save(); poly(x, [p0, p1, [p1[0], p1[1] - h], [p0[0], p0[1] - h]]); x.clip();
  fill((u, v) => [p0[0] + (p1[0] - p0[0]) * u, p0[1] + (p1[1] - p0[1]) * u - h * v]);
  x.restore();
}

/* ---------- Mark ---------- */
function tiles() {
  const grassCols = ['#6a9f45', '#6ea548', '#669a42', '#72a84b'];
  for (let i = 0; i < 8; i++) {
    const [c, x] = cv(TW, TH), r = prng(31 + i * 17), base = grassCols[i % 4];
    diamond(x, TW / 2, TH / 2, TW + 0.8, TH + 0.8); x.fillStyle = base; x.fill();
    x.save(); diamond(x, TW / 2, TH / 2, TW + 0.8, TH + 0.8); x.clip();
    // mjuka fläckar
    for (let k = 0; k < 4; k++) { const g = x.createRadialGradient(r() * TW, r() * TH, 0, r() * TW, r() * TH, 6 + r() * 6); g.addColorStop(0, r() < 0.5 ? 'rgba(40,70,20,.18)' : 'rgba(170,200,100,.16)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, TW, TH); }
    // grässtrån
    for (let k = 0; k < 46; k++) {
      const px = r() * TW, py = r() * TH, l = 0.8 + r() * 1.4;
      x.strokeStyle = r() < 0.55 ? 'rgba(48,88,30,.55)' : 'rgba(160,205,105,.55)'; x.lineWidth = 0.35;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 0.8, py - l); x.stroke();
    }
    if (i % 3 === 0) for (let k = 0; k < 3; k++) { x.fillStyle = ['#f2e66a', '#ffffff', '#d98ad8'][k]; x.fillRect(4 + r() * (TW - 8), 3 + r() * (TH - 6), 0.7, 0.7); }
    if (i === 5) { x.fillStyle = 'rgba(120,95,60,.35)'; x.beginPath(); x.ellipse(TW * 0.6, TH * 0.55, 4, 1.8, 0.3, 0, 7); x.fill(); }   // jordfläck
    x.restore(); SP['grass' + i] = { c, ox: TW / 2, oy: TH / 2 };
  }
  for (let i = 0; i < 2; i++) {
    const [c, x] = cv(TW, TH), r = prng(7 + i);
    diamond(x, TW / 2, TH / 2, TW + 0.8, TH + 0.8); x.fillStyle = i ? '#d6c189' : '#dcc891'; x.fill();
    x.save(); diamond(x, TW / 2, TH / 2, TW + 0.8, TH + 0.8); x.clip();
    for (let k = 0; k < 70; k++) { x.fillStyle = r() < 0.5 ? 'rgba(150,120,70,.35)' : 'rgba(255,245,210,.45)'; x.fillRect(r() * TW, r() * TH, 0.5, 0.4); }
    x.strokeStyle = 'rgba(160,130,80,.25)'; x.lineWidth = 0.4; for (let k = 0; k < 3; k++) { const y = 4 + k * 4 + r(); x.beginPath(); x.moveTo(0, y); x.quadraticCurveTo(TW / 2, y + 1.5, TW, y); x.stroke(); }
    x.restore(); SP['sand' + i] = { c, ox: TW / 2, oy: TH / 2 };
  }
  for (let i = 0; i < 3; i++) {
    const [c, x] = cv(TW, TH), r = prng(91 + i);
    diamond(x, TW / 2, TH / 2, TW + 0.8, TH + 0.8);
    const g = x.createLinearGradient(0, 0, 0, TH); g.addColorStop(0, '#2f6c9e'); g.addColorStop(1, '#3a7db3'); x.fillStyle = g; x.fill();
    x.save(); diamond(x, TW / 2, TH / 2, TW + 0.8, TH + 0.8); x.clip();
    for (let k = 0; k < 6; k++) {
      const px = r() * TW, py = r() * TH, w = 3 + r() * 4, ph = (i / 3) * Math.PI * 2;
      x.strokeStyle = `rgba(210,235,255,${0.25 + 0.2 * Math.sin(ph + k)})`; x.lineWidth = 0.5;
      x.beginPath(); x.moveTo(px - w / 2, py); x.quadraticCurveTo(px, py - 0.8 - Math.sin(ph + k) * 0.4, px + w / 2, py); x.stroke();
    }
    x.restore(); SP['water' + i] = { c, ox: TW / 2, oy: TH / 2 };
  }
}

/* ---------- Natur ---------- */
function shadowBlob(x, cx, cy, rx, ry) { x.fillStyle = 'rgba(10,25,5,.28)'; x.beginPath(); x.ellipse(cx + rx * 0.35, cy + ry * 0.25, rx, ry, 0, 0, 7); x.fill(); }
function tree(i) {
  const W = 30, H = 46, [c, x] = cv(W, H), r = prng(200 + i * 13), cx = 13, base = 40;
  shadowBlob(x, cx + 2, base, 11, 4.2);
  // stam med bark
  const tg = x.createLinearGradient(cx - 1.6, 0, cx + 1.6, 0); tg.addColorStop(0, '#8a6440'); tg.addColorStop(1, '#4a321c');
  x.fillStyle = tg; poly(x, [[cx - 1.8, base], [cx - 1.1, base - 13], [cx + 1.1, base - 13], [cx + 1.8, base]]); x.fill();
  x.strokeStyle = 'rgba(30,20,10,.5)'; x.lineWidth = 0.3; for (let k = 0; k < 4; k++) { const y = base - 2 - k * 3; x.beginPath(); x.moveTo(cx - 1, y); x.lineTo(cx + 0.6, y - 1); x.stroke(); }
  const pine = i % 3 === 0, col = ['#2c6630', '#357437', '#2a5f2e', '#3a7d3a', '#2f6a33', '#3f8040'][i];
  if (pine) {
    for (let k = 0; k < 4; k++) {
      const y = 10 + k * 7, w = 5 + k * 2.6;
      x.fillStyle = shade(col, -0.25); poly(x, [[cx, y - 8], [cx + w, y + 5], [cx, y + 3.5]]); x.fill();
      x.fillStyle = shade(col, 0.08); poly(x, [[cx, y - 8], [cx, y + 3.5], [cx - w, y + 5]]); x.fill();
      x.strokeStyle = shade(col, -0.4); x.lineWidth = 0.35;   // barr
      for (let q = 0; q < 6; q++) { const t = r(); x.beginPath(); x.moveTo(cx + (r() - 0.5) * w, y + t * 4); x.lineTo(cx + (r() - 0.5) * w * 1.2, y + t * 4 + 1.2); x.stroke(); }
    }
    x.fillStyle = 'rgba(255,255,220,.18)'; poly(x, [[cx, 2], [cx - 2, 9], [cx, 8]]); x.fill();
  } else {
    // krona av många små bladklungor: mörkt under och till höger, ljust upptill till vänster
    const blobs = [];
    for (let k = 0; k < 34; k++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 9; blobs.push([cx + Math.cos(a) * d * 1.05, 17 + Math.sin(a) * d * 0.85, 2.2 + r() * 2.2]); }
    blobs.sort((a, b) => a[1] - b[1]);
    for (const [bx, by, br] of blobs) {
      const light = Math.max(-0.35, Math.min(0.35, ((cx - bx) * 0.03 + (17 - by) * 0.04)));
      x.fillStyle = shade(col, light - 0.05); x.beginPath(); x.arc(bx, by, br, 0, 7); x.fill();
      x.fillStyle = shade(col, light + 0.2); x.beginPath(); x.arc(bx - br * 0.3, by - br * 0.35, br * 0.45, 0, 7); x.fill();
    }
    x.fillStyle = 'rgba(0,20,0,.18)'; x.beginPath(); x.ellipse(cx + 3, 22, 8, 4, 0, 0, 7); x.fill();
  }
  SP['tree' + i] = { c, ox: cx, oy: base };
}
function bush() {
  const W = 24, H = 20, [c, x] = cv(W, H), r = prng(77), cx = 11, base = 16;
  shadowBlob(x, cx + 1, base, 9, 3.4);
  for (let k = 0; k < 22; k++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 6; const bx = cx + Math.cos(a) * d * 1.3, by = 10 + Math.sin(a) * d * 0.7; x.fillStyle = shade('#3c8338', (cx - bx) * 0.03 + (10 - by) * 0.05); x.beginPath(); x.arc(bx, by, 2 + r() * 1.5, 0, 7); x.fill(); }
  for (let k = 0; k < 12; k++) { const bx = cx - 7 + r() * 14, by = 6 + r() * 8; x.fillStyle = '#b01e3c'; x.beginPath(); x.arc(bx, by, 0.95, 0, 7); x.fill(); x.fillStyle = 'rgba(255,220,220,.8)'; x.fillRect(bx - 0.45, by - 0.5, 0.35, 0.35); }
  SP.bush = { c, ox: cx, oy: base };
}
function rocks(name, base, ore) {
  const W = 28, H = 22, [c, x] = cv(W, H), r = prng(name === 'gold' ? 5 : 9), cx = 13, gy = 17;
  shadowBlob(x, cx + 1, gy, 11, 3.6);
  const stones = [[7, 14, 5.5, 6], [19, 14.5, 5.5, 5.5], [13, 11, 6.5, 8], [9, 17, 3.5, 3], [17, 18, 3.5, 2.6]];
  for (const [sx, sy, w, h] of stones) {
    const top = [sx - w * 0.3, sy - h], tr = [sx + w * 0.55, sy - h * 0.75], rr = [sx + w, sy], bl = [sx - w, sy + 0.5], ml = [sx - w * 0.85, sy - h * 0.45], mid = [sx + w * 0.05, sy - h * 0.25];
    x.fillStyle = shade(base, 0.18); poly(x, [ml, top, tr, mid]); x.fill();
    x.fillStyle = shade(base, -0.05); poly(x, [ml, mid, [sx, sy + 1], bl]); x.fill();
    x.fillStyle = shade(base, -0.32); poly(x, [mid, tr, rr, [sx, sy + 1]]); x.fill();
    x.strokeStyle = shade(base, -0.5); x.lineWidth = 0.3; x.beginPath(); x.moveTo(sx - w * 0.2, sy - h * 0.6); x.lineTo(sx + w * 0.1, sy - h * 0.2); x.lineTo(sx - w * 0.05, sy + 0.5); x.stroke();
    if (ore) for (let k = 0; k < 4; k++) { const ox = sx + (r() - 0.5) * w * 1.2, oy = sy - r() * h * 0.8; x.fillStyle = ore; x.beginPath(); x.arc(ox, oy, 0.5 + r() * 0.6, 0, 7); x.fill(); x.fillStyle = '#fff8d0'; x.fillRect(ox - 0.2, oy - 0.3, 0.3, 0.3); }
  }
  SP[name] = { c, ox: cx, oy: gy };
}

/* ---------- Byggnader ---------- */
// Material per tidsålder: 0 timmer + halm, 1 korsvirke + tegel, 2 sten + skiffer, 3 ljus sten + koppar.
const MAT = [
  { wall: '#a57c50', kind: 'log', roof: '#c9a85a', rk: 'thatch', base: '#7c7468' },
  { wall: '#e4d6b4', kind: 'timber', roof: '#a8523a', rk: 'tile', base: '#857d70' },
  { wall: '#9d978c', kind: 'stone', roof: '#4f5a66', rk: 'slate', base: '#6b665e' },
  { wall: '#c9c2b2', kind: 'stone', roof: '#5f8f7a', rk: 'slate', base: '#7d776c' },
];
function wallTex(x, kind, col, p0, p1, h, light, r) {
  face(x, p0, p1, h, (P) => {
    x.fillStyle = shade(col, light); x.fillRect(-500, -500, 2000, 2000);   // ytan är redan klippt
    x.lineWidth = 0.35;
    if (kind === 'log') {
      for (let v = 0.12; v < 1; v += 0.14) { const a = P(0, v), b = P(1, v); x.strokeStyle = 'rgba(40,25,10,.55)'; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); const a2 = P(0, v - 0.04), b2 = P(1, v - 0.04); x.strokeStyle = 'rgba(255,230,190,.18)'; x.beginPath(); x.moveTo(a2[0], a2[1]); x.lineTo(b2[0], b2[1]); x.stroke(); }
    } else if (kind === 'timber') {
      x.strokeStyle = '#4a3220'; x.lineWidth = 0.9;
      for (const u of [0.02, 0.5, 0.98]) { const a = P(u, 0), b = P(u, 1); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); }
      for (const v of [0.05, 0.5, 0.96]) { const a = P(0, v), b = P(1, v); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); }
      x.lineWidth = 0.7; for (const [u0, u1] of [[0.02, 0.5], [0.5, 0.98]]) { const a = P(u0, 0.05), b = P(u1, 0.5); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); }
    } else {
      for (let v = 0; v < 1; v += 0.13) {
        const a = P(0, v), b = P(1, v); x.strokeStyle = 'rgba(40,36,30,.45)'; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke();
        const off = (Math.round(v / 0.13) % 2) * 0.09;
        for (let u = off; u < 1; u += 0.18) { const c0 = P(u, v), c1 = P(u, v + 0.13); x.beginPath(); x.moveTo(c0[0], c0[1]); x.lineTo(c1[0], c1[1]); x.stroke(); }
      }
      for (let k = 0; k < 10; k++) { const q = P(r(), r()); x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.08)'; x.fillRect(q[0], q[1], 2, 1); }
    }
  });
}
function roofTex(x, pts, col, kind, light, r, eaveA, eaveB, ridgeA, ridgeB) {
  x.save(); poly(x, pts); x.clip();
  x.fillStyle = shade(col, light); x.fillRect(-50, -50, 400, 400);
  const rows = kind === 'thatch' ? 9 : 7;
  for (let k = 1; k < rows; k++) {
    const t = k / rows, a = lerp(eaveA, ridgeA, t), b = lerp(eaveB, ridgeB, t);
    x.strokeStyle = kind === 'thatch' ? 'rgba(90,65,20,.4)' : 'rgba(0,0,0,.28)'; x.lineWidth = kind === 'thatch' ? 0.5 : 0.4;
    x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke();
    if (kind !== 'thatch') for (let u = (k % 2) * 0.05; u < 1; u += 0.1) { const p = lerp(a, b, u), q = lerp(lerp(eaveA, ridgeA, t - 1 / rows), lerp(eaveB, ridgeB, t - 1 / rows), u); x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.stroke(); }
  }
  if (kind === 'thatch') for (let k = 0; k < 60; k++) { const p = lerp(lerp(eaveA, eaveB, r()), lerp(ridgeA, ridgeB, r()), r()); x.strokeStyle = r() < 0.5 ? 'rgba(255,240,180,.35)' : 'rgba(80,55,15,.3)'; x.lineWidth = 0.3; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(p[0] + 0.6, p[1] + 1.6); x.stroke(); }
  x.restore();
}
// Isometriskt hus: golv size × size rutor, vägghöjd h, sadeltak. Returnerar mått för detaljer.
function house(x, size, h, mat, r, opt = {}) {
  const W = size * TW, Hh = size * TH, rise = opt.flat ? 3 : size * 7 + 2, top = h + rise + 4;
  const L = [0, top + Hh / 2], B = [W / 2, top + Hh], R = [W, top + Hh / 2], T = [W / 2, top];
  // slagskugga åt höger nere
  x.fillStyle = 'rgba(10,20,5,.3)'; poly(x, [L, B, R, [R[0] + h * 0.9, R[1] + h * 0.25], [B[0] + h * 0.9, B[1] + h * 0.25]]); x.fill();
  // grund
  const fb = 2;
  x.fillStyle = shade(mat.base, 0.05); poly(x, [L, B, [B[0], B[1] - fb], [L[0], L[1] - fb]]); x.fill();
  x.fillStyle = shade(mat.base, -0.25); poly(x, [B, R, [R[0], R[1] - fb], [B[0], B[1] - fb]]); x.fill();
  const L2 = [L[0], L[1] - fb], B2 = [B[0], B[1] - fb], R2 = [R[0], R[1] - fb], wh = h - fb;
  wallTex(x, mat.kind, mat.wall, L2, B2, wh, 0.06, r);
  wallTex(x, mat.kind, mat.wall, B2, R2, wh, -0.28, r);
  // takfot-skugga under taket
  x.fillStyle = 'rgba(0,0,0,.25)'; poly(x, [[L2[0], L2[1] - wh], [B2[0], B2[1] - wh], [B2[0], B2[1] - wh + 2], [L2[0], L2[1] - wh + 2]]); x.fill();
  // tak
  const ov = 2, Lt = [L[0] - ov, L[1] - h + 1], Bt = [B[0], B[1] - h + ov], Rt = [R[0] + ov, R[1] - h + 1], Tt = [T[0], T[1] - h - ov * 0.5];
  const rA = [(Lt[0] + Tt[0]) / 2, (Lt[1] + Tt[1]) / 2 - rise], rB = [(Bt[0] + Rt[0]) / 2, (Bt[1] + Rt[1]) / 2 - rise];
  roofTex(x, [Tt, Rt, rB, rA], mat.roof, mat.rk, -0.25, r, Tt, Rt, rA, rB);
  roofTex(x, [Lt, Bt, rB, rA], mat.roof, mat.rk, 0.1, r, Lt, Bt, rA, rB);
  // gavel (höger fram)
  if (!opt.flat) { wallTex(x, mat.kind, mat.wall, Bt, Rt, 0.01, -0.28, r); x.save(); poly(x, [Bt, Rt, rB]); x.clip(); wallTex(x, mat.kind, mat.wall, Bt, Rt, rise + 4, -0.32, r); x.restore(); x.strokeStyle = shade(mat.roof, -0.45); x.lineWidth = 0.9; x.beginPath(); x.moveTo(Bt[0], Bt[1]); x.lineTo(rB[0], rB[1]); x.lineTo(Rt[0], Rt[1]); x.stroke(); }
  x.strokeStyle = shade(mat.roof, -0.5); x.lineWidth = 1; x.beginPath(); x.moveTo(rA[0], rA[1]); x.lineTo(rB[0], rB[1]); x.stroke();
  // dörr (vänster vägg) med karm
  const d = lerp(L2, B2, 0.58), dw = 2.6 + size * 0.4, dh = Math.min(wh * 0.62, 9 + size);
  x.fillStyle = '#d9c9a8'; poly(x, [[d[0] - dw - 0.6, d[1] - dw / 2 - 0.3], [d[0] + dw + 0.6, d[1] + dw / 2 + 0.3], [d[0] + dw + 0.6, d[1] + dw / 2 - dh - 0.6], [d[0] - dw - 0.6, d[1] - dw / 2 - dh - 0.6]]); x.fill();
  x.fillStyle = '#3a2615'; poly(x, [[d[0] - dw, d[1] - dw / 2], [d[0] + dw, d[1] + dw / 2], [d[0] + dw, d[1] + dw / 2 - dh], [d[0] - dw, d[1] - dw / 2 - dh]]); x.fill();
  x.strokeStyle = 'rgba(0,0,0,.4)'; x.lineWidth = 0.3; x.beginPath(); x.moveTo(d[0], d[1]); x.lineTo(d[0], d[1] - dh); x.stroke();
  // fönster med luckor på båda väggarna
  const win = (a, b, t, dir) => {
    const p = lerp(a, b, t), ww = 2, wy = wh * 0.62, s = dir * 0.5;
    x.fillStyle = '#2d2418'; poly(x, [[p[0] - ww, p[1] - wy - ww * s], [p[0] + ww, p[1] - wy + ww * s], [p[0] + ww, p[1] - wy + ww * s - 3.2], [p[0] - ww, p[1] - wy - ww * s - 3.2]]); x.fill();
    x.fillStyle = 'rgba(255,214,120,.75)'; poly(x, [[p[0] - ww + 0.4, p[1] - wy - ww * s + 0.2], [p[0] + ww - 0.4, p[1] - wy + ww * s - 0.2], [p[0] + ww - 0.4, p[1] - wy + ww * s - 2.8], [p[0] - ww + 0.4, p[1] - wy - ww * s - 2.6]]); x.fill();
    x.fillStyle = '#5c3a22'; x.fillRect(p[0] - ww - 1.1, p[1] - wy - ww * s - 3.4, 1, 3.6); x.fillRect(p[0] + ww + 0.1, p[1] - wy + ww * s - 3.4, 1, 3.6);
  };
  if (wh > 7 && !opt.noWin) { win(L2, B2, 0.25, 1); win(B2, R2, 0.35, -1); if (size > 2) { win(B2, R2, 0.72, -1); win(L2, B2, 0.85, 1); } }
  return { W, top, Hh, rA, rB, L: L2, B: B2, R: R2, wh, h };
}
function chimney(x, at, mat) {
  const [cx, cy] = at;
  x.fillStyle = shade(mat.base, 0.05); x.fillRect(cx - 1.6, cy - 7, 1.8, 8); x.fillStyle = shade(mat.base, -0.3); x.fillRect(cx + 0.2, cy - 7, 1.4, 8);
  x.fillStyle = '#2b2622'; x.fillRect(cx - 1.8, cy - 7.6, 3.6, 1);
  return [cx, cy - 8];
}
function flag(x, px, py, team, big = 1) {
  x.strokeStyle = '#3b2716'; x.lineWidth = 0.7 * big; x.beginPath(); x.moveTo(px, py); x.lineTo(px, py - 10 * big); x.stroke();
  x.fillStyle = TEAM[team]; poly(x, [[px, py - 10 * big], [px + 6 * big, py - 8.6 * big], [px + 4.6 * big, py - 7.6 * big], [px + 6 * big, py - 6.4 * big], [px, py - 6.6 * big]]); x.fill();
  x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(px, py - 10 * big, 2 * big, 0.8 * big);
}
const BCONF = { hall: { h: 17 }, house: { h: 10 }, barracks: { h: 12 }, stable: { h: 9, noWin: true }, foundry: { h: 13 } };
// Egna former så att byggena känns igen utan att trycka på dem: väderkvarn, öppet sågskjul, gruvöppning i ett berg.
const foot = (W, top) => (u, v) => [(u - v) * 16 + W / 2, top + (u + v) * 8];   // ruta (u, v) i ett 2 × 2-bygge → punkt i spriten
function logEnd(x, px, py, rr = 1.6) { x.fillStyle = '#6e4a2a'; x.beginPath(); x.ellipse(px, py, rr, rr * 0.9, 0, 0, 7); x.fill(); x.fillStyle = '#d2a86c'; x.beginPath(); x.ellipse(px - 0.2, py, rr * 0.62, rr * 0.55, 0, 0, 7); x.fill(); x.strokeStyle = 'rgba(110,70,30,.6)'; x.lineWidth = 0.25; x.beginPath(); x.ellipse(px - 0.2, py, rr * 0.3, rr * 0.27, 0, 0, 7); x.stroke(); }
function windmill(own, age) {
  const mat = MAT[Math.min(age, 3)], W = 64, Hh = 32, top = 64, [c, x] = cv(W + 12, top + Hh + 6), P = foot(W, top);
  const col = mat.kind === 'log' ? '#b08a5c' : mat.wall, cx = W / 2 + 1, by = top + Hh / 2 + 7, rb = 13, rt = 8.5, h = 36;
  x.fillStyle = 'rgba(10,20,5,.3)'; x.beginPath(); x.ellipse(cx + 9, by + 2, 17, 6, 0, 0, 7); x.fill();
  for (let k = 0; k < 14; k++) { const [px, py] = P(0.15 + (k % 7) * 0.12, 1.45 + Math.floor(k / 7) * 0.3); x.strokeStyle = '#d8b84a'; x.lineWidth = 0.6; x.beginPath(); x.moveTo(px, py); x.lineTo(px - 0.6, py - 4); x.moveTo(px + 0.8, py); x.lineTo(px + 1, py - 3.6); x.stroke(); }   // sädesfält
  const gr = x.createLinearGradient(cx - rb, 0, cx + rb, 0); gr.addColorStop(0, shade(col, 0.18)); gr.addColorStop(0.55, shade(col, -0.12)); gr.addColorStop(1, shade(col, -0.42));
  x.fillStyle = gr; x.beginPath(); x.ellipse(cx, by, rb, rb * 0.42, 0, 0, Math.PI); x.lineTo(cx - rt, by - h); x.lineTo(cx + rt, by - h); x.closePath(); x.fill();
  x.save(); x.clip(); x.strokeStyle = 'rgba(0,0,0,.16)'; x.lineWidth = 0.4; for (let y = by - h + 3; y < by + 6; y += mat.kind === 'log' ? 2.4 : 3.2) { x.beginPath(); x.moveTo(cx - rb, y); x.quadraticCurveTo(cx, y + 3.5, cx + rb, y); x.stroke(); } x.restore();
  x.fillStyle = '#3a2615'; x.beginPath(); x.moveTo(cx - 2.6, by + 5); x.lineTo(cx - 2.6, by - 3); x.quadraticCurveTo(cx - 0.3, by - 6.5, cx + 2, by - 3); x.lineTo(cx + 2, by + 5.3); x.closePath(); x.fill();   // dörr
  x.fillStyle = 'rgba(255,214,120,.75)'; x.fillRect(cx - 4.5, by - 21, 2, 2.8); x.fillRect(cx + 2.5, by - 14, 1.8, 2.6);
  const rg = x.createLinearGradient(cx - rt, 0, cx + rt, 0); rg.addColorStop(0, shade(mat.roof, 0.15)); rg.addColorStop(1, shade(mat.roof, -0.4));
  x.fillStyle = rg; x.beginPath(); x.ellipse(cx, by - h, rt + 2.2, 2.6, 0, 0, Math.PI); x.lineTo(cx, by - h - 12); x.closePath(); x.fill();
  flag(x, cx, by - h - 11, own, 0.6);
  const hub = [cx - 4, by - h + 3], blade = (a) => {   // vinge: spira och segelduk med spjälor
    const d = [Math.cos(a), Math.sin(a) * 0.9], n = [-d[1], d[0]], at = (t, w) => [hub[0] + d[0] * t + n[0] * w, hub[1] + d[1] * t + n[1] * w];
    x.fillStyle = 'rgba(240,232,212,.92)'; poly(x, [at(5, 0.5), at(24, 0.5), at(24, 5), at(6, 4)]); x.fill();
    x.strokeStyle = '#6a4a2a'; x.lineWidth = 0.35; for (let t = 8; t < 24; t += 3.2) { const a1 = at(t, 0.5), a2 = at(t, 4.6); x.beginPath(); x.moveTo(a1[0], a1[1]); x.lineTo(a2[0], a2[1]); x.stroke(); }
    const e = at(24, 5); x.beginPath(); x.moveTo(at(6, 4)[0], at(6, 4)[1]); x.lineTo(e[0], e[1]); x.stroke();
    x.strokeStyle = '#4a3220'; x.lineWidth = 1.1; const tip = at(25, 0); x.beginPath(); x.moveTo(hub[0], hub[1]); x.lineTo(tip[0], tip[1]); x.stroke();
  };
  for (const a of [-2.3, -0.73, 0.84, 2.41]) blade(a);
  x.fillStyle = '#2b1d10'; x.beginPath(); x.arc(hub[0], hub[1], 1.5, 0, 7); x.fill();
  for (const [u, v] of [[1.55, 1.55], [1.75, 1.4], [1.65, 1.25]]) { const [px, py] = P(u, v); x.fillStyle = '#d9c28a'; x.beginPath(); x.ellipse(px, py, 2.4, 1.8, 0, 0, 7); x.fill(); x.fillStyle = '#b89a5c'; x.fillRect(px - 0.8, py - 2, 1.6, 0.7); }   // mjölsäckar
  return { c, ox: W / 2, oy: top + Hh, smoke: null };
}
function lumberCamp(own, age) {
  const mat = MAT[Math.min(age, 3)], r = prng(77 + age), W = 64, Hh = 32, top = 26, [c, x] = cv(W + 8, top + Hh + 6), P = foot(W, top);
  x.save(); diamond(x, W / 2, top + Hh / 2, W - 4, Hh - 2); x.clip(); for (let k = 0; k < 120; k++) { x.fillStyle = r() < 0.6 ? 'rgba(214,180,120,.55)' : 'rgba(120,85,45,.4)'; x.fillRect(r() * W, top + r() * Hh, 1, 0.6); } x.restore();   // spån
  const a = P(0.2, 0.15), b = P(1.85, 0.15), cc = P(1.85, 1.05), d = P(0.2, 1.05), hb = 16, hf = 11, up = (p, hh) => [p[0], p[1] - hh];
  x.fillStyle = 'rgba(10,20,5,.28)'; poly(x, [d, cc, [cc[0] + 8, cc[1] + 3], [d[0] + 8, d[1] + 3]]); x.fill();
  const post = (p, hh) => { x.fillStyle = '#5c3e22'; x.fillRect(p[0] - 0.8, p[1] - hh, 1.6, hh); x.fillStyle = '#7a5532'; x.fillRect(p[0] - 0.8, p[1] - hh, 0.7, hh); };
  post(a, hb); post(b, hb);
  for (let k = 0; k < 5; k++) { const p0 = lerp(d, cc, 0.12), p1 = lerp(d, cc, 0.85); x.fillStyle = k % 2 ? '#d9b27a' : '#c89e62'; poly(x, [[p0[0], p0[1] - 2 - k * 1.3 - 3], [p1[0], p1[1] - 2 - k * 1.3 - 3], [p1[0], p1[1] - 2 - k * 1.3 - 1.8], [p0[0], p0[1] - 2 - k * 1.3 - 1.8]]); x.fill(); }   // brädstapel under taket
  post(d, hf); post(cc, hf);
  roofTex(x, [up(a, hb), up(b, hb), up(cc, hf), up(d, hf)], mat.roof, mat.rk, -0.05, r, up(d, hf), up(cc, hf), up(a, hb), up(b, hb));
  x.strokeStyle = shade(mat.roof, -0.5); x.lineWidth = 0.8; x.beginPath(); x.moveTo(...up(d, hf)); x.lineTo(...up(cc, hf)); x.stroke();
  for (let row = 0; row < 3; row++) for (let k = 0; k < 4 - row; k++) { const [px, py] = P(0.35 + k * 0.22 + row * 0.11, 1.55 - k * 0.0); logEnd(x, px - row * 0.2, py - row * 2.6 - k * 0.2, 1.8); }   // stockhög
  const s0 = P(1.35, 1.5), s1 = P(1.8, 1.75);   // sågbock med stock och såg
  x.strokeStyle = '#4a3220'; x.lineWidth = 0.8; for (const p of [s0, s1]) { x.beginPath(); x.moveTo(p[0] - 1.5, p[1]); x.lineTo(p[0] + 1.5, p[1] - 4); x.moveTo(p[0] + 1.5, p[1]); x.lineTo(p[0] - 1.5, p[1] - 4); x.stroke(); }
  x.strokeStyle = '#8a6440'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(s0[0] - 3, s0[1] - 4.4); x.lineTo(s1[0] + 3, s1[1] - 4.4); x.stroke();
  const m = lerp(s0, s1, 0.5); x.fillStyle = '#b8bcc0'; poly(x, [[m[0] - 1, m[1] - 5], [m[0] + 3, m[1] - 13], [m[0] + 4.4, m[1] - 12.4], [m[0] + 0.4, m[1] - 4.6]]); x.fill(); x.fillStyle = '#6a4a2a'; x.fillRect(m[0] + 3, m[1] - 15, 1.4, 3);
  const st = P(1.75, 0.95 + 0.4); x.fillStyle = '#7a5532'; x.beginPath(); x.ellipse(st[0], st[1], 2.4, 1.2, 0, 0, 7); x.fill(); x.fillStyle = '#c8a06a'; x.beginPath(); x.ellipse(st[0], st[1] - 0.8, 2.2, 1, 0, 0, 7); x.fill();   // stubbe med yxa
  x.fillStyle = '#9a9a9a'; poly(x, [[st[0] - 0.5, st[1] - 1], [st[0] + 2.4, st[1] - 3.6], [st[0] + 1.2, st[1] - 4.4]]); x.fill(); x.strokeStyle = '#6a4a2a'; x.lineWidth = 0.6; x.beginPath(); x.moveTo(st[0] + 1.6, st[1] - 3.8); x.lineTo(st[0] + 4.5, st[1] - 7); x.stroke();
  flag(x, b[0], b[1] - hb, own, 0.6);
  return { c, ox: W / 2, oy: top + Hh, smoke: null };
}
function mineCamp(own, age) {
  const r = prng(91 + age), W = 64, Hh = 32, top = 34, [c, x] = cv(W + 8, top + Hh + 6), P = foot(W, top), up = (p, hh) => [p[0], p[1] - hh];
  x.fillStyle = 'rgba(10,20,5,.3)'; poly(x, [P(0, 1.3), P(1.3, 1.3), P(2.2, 0.5), P(2, 0)]); x.fill();
  const hill = [P(0, 1.3), up(P(0.05, 0.4), 12), up(P(0.5, 0), 24), up(P(1.2, 0), 28), up(P(1.9, 0.2), 16), P(2, 0.9), P(1.3, 1.3)];
  const gr = x.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#a8a296'); gr.addColorStop(0.5, '#8a857a'); gr.addColorStop(1, '#5e5a52');
  x.fillStyle = gr; poly(x, hill); x.fill();
  for (let k = 0; k < 9; k++) { const p = lerp(lerp(hill[1], hill[4], r()), P(1, 1.2), r() * 0.7); x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.16)'; poly(x, [p, [p[0] + 4 + r() * 4, p[1] - 2], [p[0] + 6, p[1] + 2], [p[0] + 1, p[1] + 3]]); x.fill(); }
  for (let k = 0; k < 5; k++) { const p = lerp(hill[2], hill[4], r()); x.fillStyle = '#6f8f4a'; x.beginPath(); x.ellipse(p[0], p[1] + 2 + r() * 4, 2.4, 1.2, 0, 0, 7); x.fill(); }   // gräs på berget
  const e = P(0.75, 1.2), ew = 5.5, eh = 11;   // gruvöppning med timmerram
  x.fillStyle = '#16120e'; x.beginPath(); x.moveTo(e[0] - ew, e[1]); x.lineTo(e[0] - ew, e[1] - eh + 2); x.quadraticCurveTo(e[0], e[1] - eh - 3, e[0] + ew, e[1] - eh + 2); x.lineTo(e[0] + ew, e[1] + 1); x.closePath(); x.fill();
  x.fillStyle = '#6b4a2b'; x.fillRect(e[0] - ew - 1.4, e[1] - eh, 1.6, eh + 1); x.fillRect(e[0] + ew - 0.2, e[1] - eh, 1.6, eh + 1.6); x.fillStyle = '#7f5a34'; poly(x, [[e[0] - ew - 2.2, e[1] - eh - 0.6], [e[0] + ew + 2.2, e[1] - eh - 0.6], [e[0] + ew + 2.2, e[1] - eh + 1.4], [e[0] - ew - 2.2, e[1] - eh + 1.4]]); x.fill();
  const r0 = [e[0] - 1, e[1]], r1 = P(1.05, 1.95);   // räls med syllar
  x.strokeStyle = '#5c3e22'; x.lineWidth = 1; for (let k = 0; k <= 5; k++) { const p = lerp(r0, r1, k / 5); x.beginPath(); x.moveTo(p[0] - 2.6, p[1] - 1); x.lineTo(p[0] + 2.6, p[1] + 1); x.stroke(); }
  x.strokeStyle = '#8a8a8a'; x.lineWidth = 0.5; for (const o of [-1.6, 1.6]) { x.beginPath(); x.moveTo(r0[0] + o, r0[1] + o * 0.4); x.lineTo(r1[0] + o, r1[1] + o * 0.4); x.stroke(); }
  const v = lerp(r0, r1, 0.62);   // vagn med guld
  x.fillStyle = '#5c3e22'; poly(x, [[v[0] - 4, v[1] - 5], [v[0] + 4, v[1] - 3], [v[0] + 3.2, v[1] + 0.5], [v[0] - 3.4, v[1] - 1.3]]); x.fill();
  x.fillStyle = '#e0b83a'; for (const [dx, dy] of [[-2, -5.6], [0, -5.4], [2, -4.6], [-1, -6.6], [1, -6.2]]) { x.beginPath(); x.arc(v[0] + dx, v[1] + dy, 1.1, 0, 7); x.fill(); }
  x.fillStyle = '#222'; for (const dx of [-2.6, 2.4]) { x.beginPath(); x.arc(v[0] + dx, v[1] + 0.4 + dx * 0.2, 1, 0, 7); x.fill(); }
  const heap = (u, vv, col, hi) => { const [px, py] = P(u, vv); for (let k = 0; k < 7; k++) { x.fillStyle = k % 3 ? col : hi; x.beginPath(); x.arc(px - 3 + (k % 4) * 2, py - (k > 3 ? 2 : 0), 1.4, 0, 7); x.fill(); } };
  heap(1.7, 1.55, '#c9a12c', '#f2d36a'); heap(1.95, 1.2, '#8f8b82', '#c4c0b6');
  const lp = P(0.25, 1.75); x.strokeStyle = '#4a3220'; x.lineWidth = 0.7; x.beginPath(); x.moveTo(lp[0], lp[1]); x.lineTo(lp[0], lp[1] - 9); x.stroke(); x.fillStyle = '#ffcf6a'; x.fillRect(lp[0] - 1, lp[1] - 9.5, 2, 2);   // lykta
  flag(x, hill[3][0], hill[3][1] + 1, own, 0.6);
  return { c, ox: W / 2, oy: top + Hh, smoke: null };
}
// Mur, port och torn: ett block på en ruta med bröstvärn (Läger: spetsade stockar).
function bastion(t, own, age) {
  const mat = MAT[Math.min(age, 3)], wood = age === 0 && t !== 'tower', h = t === 'tower' ? 30 : t === 'gate' ? 15 : 12;
  const extra = t === 'tower' ? 26 : 6, W = TW + 12, top = h + extra, H = top + TH + 4, [c, x] = cv(W, H), r = prng(h * 7 + age);
  const L = [0, top + TH / 2], B = [TW / 2, top + TH], R = [TW, top + TH / 2], T = [TW / 2, top];
  x.fillStyle = 'rgba(10,20,5,.3)'; poly(x, [L, B, R, [R[0] + h * 0.35, R[1] + h * 0.1], [B[0] + h * 0.35, B[1] + h * 0.1]]); x.fill();
  const col = wood ? '#9a7048' : t === 'tower' && age === 0 ? '#9a7048' : mat.base === '#7c7468' ? '#9d978c' : mat.wall === '#e4d6b4' ? '#a39c90' : mat.wall;
  const kind = wood || (t === 'tower' && age === 0) ? 'log' : 'stone';
  wallTex(x, kind, col, L, B, h, 0.08, r); wallTex(x, kind, col, B, R, h, -0.28, r);
  const up = (p) => [p[0], p[1] - h];
  x.fillStyle = shade(col, 0.2); poly(x, [up(L), up(B), up(R), up(T)]); x.fill();   // gångbana
  if (wood) {   // spetsade stockar längs kanterna
    for (const [a, b, l] of [[L, B, 0.06], [B, R, -0.28]]) for (let k = 0; k <= 6; k++) { const p = up(lerp(a, b, k / 6)); x.fillStyle = shade('#9a7048', l); poly(x, [[p[0] - 1.3, p[1]], [p[0], p[1] - 3.2], [p[0] + 1.3, p[1]]]); x.fill(); }
  } else {   // bröstvärn
    for (const [a, b, l] of [[L, B, 0.12], [B, R, -0.22], [T, L, 0.2], [R, T, -0.1]]) for (const u of [0.08, 0.42, 0.76]) {
      const p = up(lerp(a, b, u)), q = up(lerp(a, b, u + 0.16));
      x.fillStyle = shade(col, l); poly(x, [p, q, [q[0], q[1] - 3], [p[0], p[1] - 3]]); x.fill();
      x.fillStyle = shade(col, 0.3); poly(x, [[p[0], p[1] - 3], [q[0], q[1] - 3], [q[0] + 0.8, q[1] - 3.4], [p[0] + 0.8, p[1] - 3.4]]); x.fill();
    }
  }
  if (t === 'gate') {   // valv med dubbla trädörrar och järnband
    const d = lerp(L, B, 0.5);
    x.fillStyle = '#2a1d12'; x.beginPath(); x.moveTo(d[0] - 4.5, d[1] - 2.2); x.lineTo(d[0] - 4.5, d[1] - 9.5); x.quadraticCurveTo(d[0], d[1] - 15.5, d[0] + 4.5, d[1] - 7.3); x.lineTo(d[0] + 4.5, d[1] + 2.2); x.closePath(); x.fill();
    x.fillStyle = '#7a5230'; poly(x, [[d[0] - 3.8, d[1] - 1.8], [d[0] - 0.2, d[1]], [d[0] - 0.2, d[1] - 10.6], [d[0] - 3.8, d[1] - 10.4]]); x.fill();
    x.fillStyle = '#6a4626'; poly(x, [[d[0] + 0.2, d[1] + 0.1], [d[0] + 3.8, d[1] + 1.9], [d[0] + 3.8, d[1] - 7.2], [d[0] + 0.2, d[1] - 10.4]]); x.fill();
    x.strokeStyle = '#2b2b2b'; x.lineWidth = 0.5; for (const v of [3, 7]) { x.beginPath(); x.moveTo(d[0] - 3.8, d[1] - 1.8 - v); x.lineTo(d[0] + 3.8, d[1] + 1.9 - v); x.stroke(); }
    flag(x, T[0], T[1] - h - 2, own, 0.6);
  }
  if (t === 'tower') {
    for (const [a, b, s2] of [[L, B, 1], [B, R, -1]]) for (const v of [0.35, 0.7]) { const p = lerp(a, b, 0.5); x.fillStyle = '#1e1812'; poly(x, [[p[0] - 0.7, p[1] - h * v - 0.35 * s2], [p[0] + 0.7, p[1] - h * v + 0.35 * s2], [p[0] + 0.7, p[1] - h * v + 0.35 * s2 - 3.6], [p[0] - 0.7, p[1] - h * v - 0.35 * s2 - 3.6]]); x.fill(); }   // skottgluggar
    const apex = [T[0], T[1] - h - 14], o = 2.5, Lr = [L[0] - o, L[1] - h - 2], Br = [B[0], B[1] - h - 2 + o * 0.5], Rr = [R[0] + o, R[1] - h - 2], Tr = [T[0], T[1] - h - 2 - o * 0.5];
    x.fillStyle = shade(mat.roof, -0.35); poly(x, [Tr, Rr, apex]); x.fill();
    x.fillStyle = shade(mat.roof, 0.12); poly(x, [Lr, Br, apex]); x.fill();
    x.fillStyle = shade(mat.roof, -0.22); poly(x, [Br, Rr, apex]); x.fill();
    x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 0.3; for (let k = 1; k < 5; k++) { const a = lerp(Lr, apex, k / 5), b = lerp(Br, apex, k / 5), c2 = lerp(Rr, apex, k / 5); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.lineTo(c2[0], c2[1]); x.stroke(); }
    flag(x, apex[0], apex[1] + 1, own, 0.8);
  }
  return { c, ox: TW / 2, oy: top + TH };
}
function building(t, own, age = 0) {
  if (t === 'wall' || t === 'gate' || t === 'tower') return bastion(t, own, age);
  if (t === 'mill') return windmill(own, age);
  if (t === 'lumber') return lumberCamp(own, age);
  if (t === 'mine') return mineCamp(own, age);
  const s = BT[t].size, conf = BCONF[t] || { h: 12 }, mat = MAT[Math.min(age, 3)], r = prng(t.length * 97 + age * 13 + 3);
  const W = s * TW, extraTop = t === 'hall' ? 26 : t === 'mill' ? 18 : 6, extraR = W * 0.55;
  const top0 = conf.h + (conf.flat ? 3 : s * 7 + 2) + 4, H = top0 + s * TH + 4 + extraTop;
  const [c, x] = cv(W + extraR, H);
  x.translate(0, extraTop);
  const m = house(x, s, conf.h, mat, r, conf);
  const out = { c, ox: W / 2, oy: m.top + m.Hh + extraTop, smoke: null };
  if (t === 'hall') {
    // torn vid takets vänstra ände, med flagga
    const [tx, ty] = m.rA, tw = 5;
    x.fillStyle = shade(mat.kind === 'log' ? '#8a6440' : mat.wall, 0.02); x.fillRect(tx - tw, ty - 14, tw, 18);
    x.fillStyle = shade(mat.kind === 'log' ? '#8a6440' : mat.wall, -0.3); x.fillRect(tx, ty - 14, tw, 18);
    x.fillStyle = '#2d2418'; x.fillRect(tx - 3, ty - 10, 1.4, 3); x.fillRect(tx + 1.5, ty - 10, 1.4, 3);
    x.fillStyle = shade(mat.roof, 0.1); poly(x, [[tx - tw - 1, ty - 14], [tx, ty - 23], [tx, ty - 14]]); x.fill();
    x.fillStyle = shade(mat.roof, -0.3); poly(x, [[tx, ty - 23], [tx + tw + 1, ty - 14], [tx, ty - 14]]); x.fill();
    flag(x, tx, ty - 22, own, 1);
    out.smoke = chimney(x, lerp(m.rA, m.rB, 0.7).map((v, i) => v + (i ? 3 : 2)), mat);
    // vedtrave och tunnor
    x.fillStyle = '#6b4a2b'; for (let k = 0; k < 3; k++) { x.beginPath(); x.ellipse(m.R[0] - 8 + k * 2.2, m.R[1] + 2 - k * 1.1, 1.3, 1.1, 0, 0, 7); x.fill(); }
  } else if (t === 'house') {
    out.smoke = chimney(x, lerp(m.rA, m.rB, 0.3).map((v, i) => v + (i ? 3 : 1)), mat);
    flag(x, m.R[0] - 2, m.R[1] - m.wh + 1, own, 0.55);
  } else if (t === 'mill') {
    const [mx, my] = [m.rB[0] - 3, m.rB[1] - 1];
    x.strokeStyle = '#5a4128'; x.lineWidth = 1.2;
    for (const a of [0.5, 2.07, 3.64, 5.21]) {
      x.beginPath(); x.moveTo(mx, my); x.lineTo(mx + Math.cos(a) * 14, my + Math.sin(a) * 14); x.stroke();
      x.fillStyle = 'rgba(238,228,205,.9)'; poly(x, [lerp([mx, my], [mx + Math.cos(a) * 14, my + Math.sin(a) * 14], 0.3), [mx + Math.cos(a) * 14, my + Math.sin(a) * 14], [mx + Math.cos(a + 0.28) * 13, my + Math.sin(a + 0.28) * 13], lerp([mx, my], [mx + Math.cos(a + 0.28) * 13, my + Math.sin(a + 0.28) * 13], 0.3)]); x.fill();
      x.strokeStyle = 'rgba(90,65,40,.5)'; x.lineWidth = 0.3; x.stroke(); x.strokeStyle = '#5a4128'; x.lineWidth = 1.2;
    }
    x.fillStyle = '#3b2716'; x.beginPath(); x.arc(mx, my, 1.3, 0, 7); x.fill();
    x.fillStyle = '#c9a85a'; for (let k = 0; k < 3; k++) { x.beginPath(); x.ellipse(m.L[0] + 8 + k * 3, m.L[1] + 3 - k, 1.6, 1.2, 0, 0, 7); x.fill(); }   // säckar
    flag(x, m.R[0] - 2, m.R[1] - m.wh + 1, own, 0.55);
  } else if (t === 'lumber') {
    for (let k = 0; k < 4; k++) for (let q = 0; q < 3 - (k > 1 ? 1 : 0); q++) { const px = m.R[0] - 16 + q * 3.2 + k * 1.6, py = m.R[1] + 4 - k * 2.2; x.fillStyle = '#7a5532'; x.beginPath(); x.ellipse(px, py, 1.5, 1.3, 0, 0, 7); x.fill(); x.fillStyle = '#c8a06a'; x.beginPath(); x.ellipse(px - 0.2, py, 0.9, 0.8, 0, 0, 7); x.fill(); }
    x.fillStyle = '#9a9a9a'; poly(x, [[m.L[0] + 8, m.L[1] - 1], [m.L[0] + 12, m.L[1] + 1], [m.L[0] + 11, m.L[1] - 3]]); x.fill();   // yxa i stubbe
    flag(x, m.R[0] - 2, m.R[1] - m.wh + 1, own, 0.55);
  } else if (t === 'barracks') {   // vapenställ med spjut och sköldar, övningsdocka
    for (let k = 0; k < 4; k++) { const px = m.R[0] - 15 + k * 2, py = m.R[1] + 3 - k; x.strokeStyle = '#6a4a2a'; x.lineWidth = 0.6; x.beginPath(); x.moveTo(px, py); x.lineTo(px + 1.5, py - 12); x.stroke(); x.fillStyle = '#c8c8c8'; poly(x, [[px + 1.5, py - 12], [px + 1.1, py - 14.5], [px + 2.1, py - 12.2]]); x.fill(); }
    x.fillStyle = TEAM[own]; x.beginPath(); x.ellipse(m.L[0] + 7, m.L[1] + 1, 2, 2.4, 0, 0, 7); x.fill(); x.fillStyle = '#d8c070'; x.beginPath(); x.arc(m.L[0] + 7, m.L[1] + 1, 0.7, 0, 7); x.fill();
    x.strokeStyle = '#5c3e22'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(m.L[0] + 12, m.L[1] + 5); x.lineTo(m.L[0] + 12, m.L[1] - 4); x.moveTo(m.L[0] + 9.6, m.L[1] - 2); x.lineTo(m.L[0] + 14.4, m.L[1] - 2); x.stroke();
    x.fillStyle = '#c9a25a'; x.beginPath(); x.arc(m.L[0] + 12, m.L[1] - 5, 1.4, 0, 7); x.fill();
    const tg = [m.B[0] + 3, m.B[1] + 1];   // skottavla av halm på ställning
    x.strokeStyle = '#5c3e22'; x.lineWidth = 0.7; x.beginPath(); x.moveTo(tg[0] - 2, tg[1] + 2); x.lineTo(tg[0], tg[1] - 3); x.lineTo(tg[0] + 2, tg[1] + 2); x.stroke();
    for (const [rr, col] of [[4, '#d9c27a'], [3, '#f2efe6'], [2, '#c8402e'], [1, '#f2efe6'], [0.45, '#c8402e']]) { x.fillStyle = col; x.beginPath(); x.ellipse(tg[0], tg[1] - 5, rr * 0.8, rr, 0, 0, 7); x.fill(); }
    x.strokeStyle = '#3b2716'; x.lineWidth = 0.4; x.beginPath(); x.moveTo(tg[0] - 0.4, tg[1] - 5.2); x.lineTo(tg[0] - 4, tg[1] - 7); x.stroke();
    flag(x, m.R[0] - 2, m.R[1] - m.wh + 1, own, 0.8);
  } else if (t === 'stable') {   // hästar i spiltorna, staket, hö och vattenho
    for (const [a, b, tt, dir] of [[m.L, m.B, 0.22, 1], [m.B, m.R, 0.3, -1], [m.B, m.R, 0.68, -1]]) {
      const p = lerp(a, b, tt), s2 = dir * 0.5, y0 = m.wh * 0.25, hh = m.wh * 0.55;
      x.fillStyle = '#1c140c'; poly(x, [[p[0] - 3, p[1] - y0 - 3 * s2], [p[0] + 3, p[1] - y0 + 3 * s2], [p[0] + 3, p[1] - y0 + 3 * s2 - hh], [p[0] - 3, p[1] - y0 - 3 * s2 - hh]]); x.fill();
      x.fillStyle = '#7a5230'; poly(x, [[p[0] - 3, p[1] - y0 - 3 * s2], [p[0] + 3, p[1] - y0 + 3 * s2], [p[0] + 3, p[1] - y0 + 3 * s2 - 2.2], [p[0] - 3, p[1] - y0 - 3 * s2 - 2.2]]); x.fill();   // halvdörr
      const hx = p[0] - dir * 0.6, hy = p[1] - y0 - 3.4;   // hästhuvud som tittar ut
      x.fillStyle = dir > 0 ? '#8a5a32' : '#6e4426'; x.beginPath(); x.ellipse(hx - dir * 1.2, hy - 1.2, 1.5, 2.6, dir * 0.5, 0, 7); x.fill();
      x.fillStyle = dir > 0 ? '#9a6a3e' : '#7a4e2c'; x.beginPath(); x.ellipse(hx - dir * 2.4, hy + 0.6, 1.2, 1.6, dir * 0.9, 0, 7); x.fill();
      x.fillStyle = '#f1e6d0'; x.fillRect(hx - dir * 2.4 - 0.3, hy - 0.6, 0.6, 1.6); x.fillStyle = '#2a1a10'; x.fillRect(hx - dir * 0.6 - 0.5, hy - 4.2, 1, 1.6);
    }
    x.strokeStyle = '#6b4a2b'; x.lineWidth = 0.7;
    const f0 = [m.L[0] + 2, m.L[1] + 6], f1 = [m.B[0] - 2, m.B[1] + 8];
    for (let k = 0; k <= 5; k++) { const p = lerp(f0, f1, k / 5); x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(p[0], p[1] - 4); x.stroke(); }
    for (const v of [1.5, 3.2]) { x.beginPath(); x.moveTo(f0[0], f0[1] - v); x.lineTo(f1[0], f1[1] - v); x.stroke(); }
    x.fillStyle = '#d8b65a'; x.beginPath(); x.ellipse(m.R[0] - 9, m.R[1] + 2, 3, 2, 0, 0, 7); x.fill(); x.strokeStyle = 'rgba(120,90,30,.6)'; x.lineWidth = 0.3; x.beginPath(); x.moveTo(m.R[0] - 11, m.R[1] + 1.5); x.lineTo(m.R[0] - 7, m.R[1] + 2.4); x.stroke();
    x.fillStyle = '#5c3e22'; x.fillRect(m.R[0] - 18, m.R[1] + 3, 5, 1.8); x.fillStyle = '#3f7fb5'; x.fillRect(m.R[0] - 17.6, m.R[1] + 3.1, 4.2, 0.7);
    flag(x, m.R[0] - 2, m.R[1] - m.wh + 1, own, 0.8);
  } else if (t === 'foundry') {   // stor skorsten, kanonkulor och en pipa som svalnar
    const [cx2, cy2] = lerp(m.rA, m.rB, 0.75);
    x.fillStyle = shade('#8a7d70', 0.05); x.fillRect(cx2 - 3, cy2 - 12, 3, 15); x.fillStyle = shade('#8a7d70', -0.3); x.fillRect(cx2, cy2 - 12, 2.6, 15);
    x.fillStyle = '#2b2622'; x.fillRect(cx2 - 3.3, cy2 - 12.8, 6.2, 1.2); x.fillStyle = 'rgba(255,140,40,.7)'; x.fillRect(cx2 - 2.4, cy2 - 12.3, 4.4, 0.6);
    out.smoke = [cx2, cy2 - 13];
    for (const [bx, by] of [[0, 0], [2.2, 0], [1.1, -1.6], [4.4, 0], [3.3, -1.6]]) { x.fillStyle = '#2f2f33'; x.beginPath(); x.arc(m.R[0] - 16 + bx, m.R[1] + 3 + by, 1.2, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.3)'; x.fillRect(m.R[0] - 16.5 + bx, m.R[1] + 2.4 + by, 0.5, 0.4); }
    x.fillStyle = '#9a7a3a'; poly(x, [[m.L[0] + 6, m.L[1] + 2], [m.L[0] + 16, m.L[1] + 6], [m.L[0] + 16, m.L[1] + 4], [m.L[0] + 6, m.L[1]]]); x.fill();
    const fo = lerp(m.L, m.B, 0.25), fg = x.createRadialGradient(fo[0], fo[1] - 4, 0.5, fo[0], fo[1] - 4, 5);   // ugnslucka som glöder
    fg.addColorStop(0, '#fff0a0'); fg.addColorStop(0.4, '#ff9a2a'); fg.addColorStop(1, '#8a2a10');
    x.fillStyle = '#2a1a12'; x.beginPath(); x.moveTo(fo[0] - 4, fo[1] - 2); x.lineTo(fo[0] - 4, fo[1] - 6); x.quadraticCurveTo(fo[0], fo[1] - 10.5, fo[0] + 4, fo[1] - 4); x.lineTo(fo[0] + 4, fo[1] + 2); x.closePath(); x.fill();
    x.fillStyle = fg; x.beginPath(); x.moveTo(fo[0] - 3, fo[1] - 1.6); x.lineTo(fo[0] - 3, fo[1] - 5.6); x.quadraticCurveTo(fo[0], fo[1] - 9, fo[0] + 3, fo[1] - 4); x.lineTo(fo[0] + 3, fo[1] + 1.4); x.closePath(); x.fill();
    const an = [m.B[0] + 4, m.B[1] + 2]; x.fillStyle = '#3a3a40'; poly(x, [[an[0] - 3, an[1] - 3], [an[0] + 3, an[1] - 1.5], [an[0] + 2, an[1]], [an[0] - 2, an[1] - 1.6]]); x.fill(); x.fillRect(an[0] - 0.8, an[1] - 1.6, 1.6, 2.6);   // städ
    flag(x, m.R[0] - 2, m.R[1] - m.wh + 1, own, 0.8);
  } else if (t === 'mine') {
    x.fillStyle = '#6b4a2b'; x.fillRect(m.R[0] - 15, m.R[1] - 1, 7, 3); x.fillStyle = '#e0b83a'; x.fillRect(m.R[0] - 14, m.R[1] - 2.5, 2.2, 1.6); x.fillStyle = '#a8a39a'; x.fillRect(m.R[0] - 11.5, m.R[1] - 2.4, 2.2, 1.6);
    x.fillStyle = '#2b2b2b'; x.beginPath(); x.arc(m.R[0] - 14, m.R[1] + 2.4, 1, 0, 7); x.arc(m.R[0] - 9, m.R[1] + 2.4, 1, 0, 7); x.fill();
    flag(x, m.R[0] - 2, m.R[1] - m.wh + 1, own, 0.55);
  }
  return out;
}
function site(s) {
  const W = s * TW, Hh = s * TH, [c, x] = cv(W, Hh + 18), r = prng(s * 11);
  diamond(x, W / 2, 18 + Hh / 2, W - 2, Hh - 1); x.fillStyle = '#9c7f55'; x.fill();
  x.save(); diamond(x, W / 2, 18 + Hh / 2, W - 2, Hh - 1); x.clip(); for (let k = 0; k < 60; k++) { x.fillStyle = r() < 0.5 ? 'rgba(60,40,20,.3)' : 'rgba(220,200,160,.3)'; x.fillRect(r() * W, 18 + r() * Hh, 0.8, 0.5); } x.restore();
  x.strokeStyle = '#5c3e22'; x.lineWidth = 1.1;
  const posts = [[W / 2, 19], [4, 18 + Hh / 2], [W - 4, 18 + Hh / 2], [W / 2, 17 + Hh]];
  for (const [px, py] of posts) { x.beginPath(); x.moveTo(px, py); x.lineTo(px, py - 16); x.stroke(); }
  x.lineWidth = 0.7; x.beginPath(); x.moveTo(posts[1][0], posts[1][1] - 12); x.lineTo(posts[3][0], posts[3][1] - 12); x.lineTo(posts[2][0], posts[2][1] - 12); x.stroke();
  x.fillStyle = '#b08a5a'; for (let k = 0; k < 4; k++) x.fillRect(W * 0.3 + k * 1.2, 18 + Hh * 0.6 - k * 0.8, 8, 1.1);   // plankor
  return { c, ox: W / 2, oy: 18 + Hh };
}

/* ---------- Folk ---------- */
// Bybo: 4 bilder för gång, 2 för arbete med verktyg (yxa, hacka, korg, hammare). Ljus från vänster.
const TOOLS = ['none', 'axe', 'pick', 'basket', 'hammer'];
function person(team, frame, tool, gear = null) {   // gear: 'spear' | 'bow' = soldat
  const W = 22, H = 30, [c, x] = cv(W, H), col = TEAM[team], cx = 10, gy = 27;
  const walk = frame < 4, sw = walk ? [0, 1.5, 0, -1.5][frame] : 0, work = walk ? 0 : frame - 4;
  x.fillStyle = 'rgba(10,20,5,.32)'; x.beginPath(); x.ellipse(cx + 1.5, gy, 4.6, 1.7, 0, 0, 7); x.fill();
  // ben och stövlar
  x.fillStyle = '#4a3a2a'; x.fillRect(cx - 2 + sw * 0.5, gy - 8, 1.7, 7.5); x.fillStyle = '#3a2d20'; x.fillRect(cx + 0.4 - sw * 0.5, gy - 8, 1.7, 7.5);
  x.fillStyle = '#2a1c10'; x.fillRect(cx - 2.4 + sw * 0.5, gy - 1.3, 2.4, 1.3); x.fillRect(cx + 0.2 - sw * 0.5, gy - 1.3, 2.4, 1.3);
  // tunika med bälte och veck
  const tg = x.createLinearGradient(cx - 3.5, 0, cx + 3.5, 0); tg.addColorStop(0, shade(col, 0.25)); tg.addColorStop(1, shade(col, -0.3));
  x.fillStyle = tg; poly(x, [[cx - 3, gy - 17], [cx + 3, gy - 17], [cx + 3.8, gy - 7.5], [cx - 3.8, gy - 7.5]]); x.fill();
  x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 0.3; x.beginPath(); x.moveTo(cx - 1, gy - 11); x.lineTo(cx - 1.4, gy - 7.6); x.moveTo(cx + 1.2, gy - 11); x.lineTo(cx + 1.6, gy - 7.6); x.stroke();
  x.fillStyle = '#5a3a1e'; x.fillRect(cx - 3.3, gy - 11.6, 6.6, 1.1); x.fillStyle = '#c9a050'; x.fillRect(cx - 0.5, gy - 11.6, 1, 1.1);
  // armar
  const skin = '#eec39a', armBack = walk ? -sw * 0.6 : 0;
  x.fillStyle = shade(col, -0.35); x.fillRect(cx + 2.6, gy - 16.5 + armBack, 1.6, 5);
  x.fillStyle = skin; x.fillRect(cx + 2.7, gy - 11.6 + armBack, 1.4, 1.6);
  // huvud, hår och hatt
  x.fillStyle = skin; x.beginPath(); x.arc(cx, gy - 19.5, 2.4, 0, 7); x.fill();
  x.fillStyle = 'rgba(160,100,60,.45)'; x.beginPath(); x.arc(cx + 0.9, gy - 19.2, 1.6, -0.6, 1.4); x.fill();
  x.fillStyle = '#6a4424'; x.fillRect(cx - 2.4, gy - 20.5, 1, 2.4);
  if (gear === 'spear') {   // järnhjälm med nässkydd, ringbrynja
    const hg = x.createLinearGradient(cx - 2.6, 0, cx + 2.6, 0); hg.addColorStop(0, '#d8d8dc'); hg.addColorStop(1, '#6a6a72');
    x.fillStyle = hg; x.beginPath(); x.arc(cx, gy - 20.4, 2.7, Math.PI, 0); x.fill(); x.fillRect(cx - 2.7, gy - 20.6, 5.4, 0.9); x.fillRect(cx + 0.6, gy - 20.2, 0.6, 2.2);
    x.fillStyle = 'rgba(180,185,195,.55)'; for (let k = 0; k < 10; k++) x.fillRect(cx - 2.6 + (k % 5) * 1.2, gy - 16.4 + Math.floor(k / 5) * 1.3, 0.6, 0.5);
  } else if (gear === 'bow') {   // luva i lagets färg och koger
    x.fillStyle = shade(TEAM[team], -0.2); x.beginPath(); x.arc(cx, gy - 20, 2.8, Math.PI * 0.9, Math.PI * 2.1); x.fill(); poly(x, [[cx - 2.8, gy - 20], [cx - 3.6, gy - 17], [cx - 1.6, gy - 18.4]]); x.fill();
    x.fillStyle = '#6a4424'; poly(x, [[cx + 2.2, gy - 18], [cx + 4, gy - 18.8], [cx + 3.2, gy - 10.5], [cx + 1.8, gy - 10.2]]); x.fill();
    x.fillStyle = '#e8e0d0'; for (const k of [0, 1, 2]) x.fillRect(cx + 2.4 + k * 0.5, gy - 20.2 + k * 0.3, 0.35, 2);
  } else if (gear === 'sword') {   // järnhatt med brätte och vapenrock i lagets färg
    x.fillStyle = shade(TEAM[team], 0.1); poly(x, [[cx - 3.2, gy - 16.8], [cx + 3.2, gy - 16.8], [cx + 3, gy - 9], [cx - 3, gy - 9]]); x.fill();
    x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(cx - 0.5, gy - 16.4, 1, 6.6);
    const hg = x.createLinearGradient(cx - 3.6, 0, cx + 3.6, 0); hg.addColorStop(0, '#e2e2e6'); hg.addColorStop(1, '#5e5e66');
    x.fillStyle = hg; x.beginPath(); x.ellipse(cx, gy - 20.6, 4.2, 1.2, 0, 0, 7); x.fill(); x.beginPath(); x.arc(cx, gy - 20.8, 2.4, Math.PI, 0); x.fill();
  } else if (gear === 'xbow') {   // vadderad mössa och läderväst
    x.fillStyle = '#7a5a36'; poly(x, [[cx - 3.1, gy - 16.8], [cx + 3.1, gy - 16.8], [cx + 3.4, gy - 11.8], [cx - 3.4, gy - 11.8]]); x.fill();
    x.strokeStyle = 'rgba(0,0,0,.3)'; x.lineWidth = 0.3; for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(cx - 3, gy - 15.6 + k * 1.4); x.lineTo(cx + 3, gy - 15.6 + k * 1.4); x.stroke(); }
    x.fillStyle = '#8a6a44'; x.beginPath(); x.arc(cx, gy - 20.4, 2.7, Math.PI * 1.05, Math.PI * 1.95); x.fill(); x.fillRect(cx - 2.6, gy - 21, 5.2, 1.2);
  } else if (gear === 'gun') {   // bredbrättad hatt med fjäder, kyrass
    const kg = x.createLinearGradient(cx - 3, 0, cx + 3, 0); kg.addColorStop(0, '#cfcfd4'); kg.addColorStop(1, '#5a5a62');
    x.fillStyle = kg; poly(x, [[cx - 3, gy - 16.8], [cx + 3, gy - 16.8], [cx + 2.6, gy - 12], [cx - 2.6, gy - 12]]); x.fill();
    x.fillStyle = '#2a2420'; x.beginPath(); x.ellipse(cx, gy - 21.2, 4.4, 1.2, 0, 0, 7); x.fill(); x.fillRect(cx - 2.2, gy - 23.4, 4.4, 2.3);
    x.fillStyle = shade(TEAM[team], 0.2); poly(x, [[cx - 1.6, gy - 23], [cx - 5, gy - 26], [cx - 2.4, gy - 22.4]]); x.fill();
  } else if (gear === 'medic') {   // vitt förkläde, ljus mössa och väska på sidan
    x.fillStyle = '#ece6d8'; poly(x, [[cx - 2.4, gy - 15.6], [cx + 2.4, gy - 15.6], [cx + 3, gy - 8], [cx - 3, gy - 8]]); x.fill();
    x.fillStyle = '#6a4a2a'; poly(x, [[cx + 2.2, gy - 13], [cx + 5, gy - 13], [cx + 5, gy - 9.6], [cx + 2.2, gy - 9.6]]); x.fill();
    x.strokeStyle = '#4a3018'; x.lineWidth = 0.4; x.beginPath(); x.moveTo(cx - 2, gy - 17); x.lineTo(cx + 3.6, gy - 13); x.stroke();
    x.fillStyle = shade(TEAM[team], 0.45); x.fillRect(cx + 3, gy - 11.9, 1.2, 1.2);
    x.fillStyle = '#ece6d8'; x.beginPath(); x.arc(cx, gy - 20.4, 2.7, Math.PI, 0); x.fill(); x.fillRect(cx - 2.7, gy - 20.8, 5.4, 1);
  } else { x.fillStyle = '#c9a25a'; x.beginPath(); x.ellipse(cx, gy - 21.3, 3.6, 1.1, 0, 0, 7); x.fill(); x.fillStyle = '#b08840'; x.beginPath(); x.ellipse(cx, gy - 22.4, 2.1, 1.4, 0, Math.PI, 0); x.fill(); x.fillRect(cx - 2.1, gy - 22.4, 4.2, 1); }
  x.fillStyle = '#2a1c10'; x.fillRect(cx + 0.9, gy - 19.9, 0.6, 0.6);
  // främre arm med verktyg
  if (gear === 'spear') {   // spjut och rund sköld i lagets färg; stöt när den slåss
    const th = walk ? 0 : work ? 3 : 0, a = walk ? -0.12 : -1.15;
    x.save(); x.translate(cx - 1.5 + th * 0.6, gy - 13); x.rotate(a);
    x.strokeStyle = '#6a4a2a'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(0, 6); x.lineTo(0, -14); x.stroke();
    x.fillStyle = '#d0d0d4'; poly(x, [[0, -14], [-0.9, -11.6], [0.9, -11.6]]); x.fill(); x.restore();
    const sg = x.createRadialGradient(cx - 3.6, gy - 13.4, 0.3, cx - 3, gy - 12.4, 3.6); sg.addColorStop(0, shade(TEAM[team], 0.35)); sg.addColorStop(1, shade(TEAM[team], -0.25));
    x.fillStyle = sg; x.beginPath(); x.ellipse(cx - 3, gy - 12.4, 2.7, 3.4, 0, 0, 7); x.fill(); x.strokeStyle = '#8a7040'; x.lineWidth = 0.5; x.stroke();
    x.fillStyle = '#d8c070'; x.beginPath(); x.arc(cx - 3, gy - 12.4, 0.8, 0, 7); x.fill();
    return { c, ox: cx, oy: gy };
  }
  if (gear === 'sword') {   // svärd som höjs och hugger, drakformad sköld
    const a = walk ? 0.25 : work ? -2.3 : -0.4;
    x.save(); x.translate(cx - 2, gy - 13.5); x.rotate(a);
    x.fillStyle = '#5a3a1e'; x.fillRect(-0.5, 0, 1, 2.2); x.fillStyle = '#c9a050'; x.fillRect(-1.6, 2, 3.2, 0.7);
    const bl = x.createLinearGradient(-0.7, 0, 0.7, 0); bl.addColorStop(0, '#f0f0f4'); bl.addColorStop(1, '#8a8a92');
    x.fillStyle = bl; poly(x, [[-0.6, 2.7], [0.6, 2.7], [0.5, 10.5], [0, 11.6], [-0.5, 10.5]]); x.fill(); x.restore();
    const sg = x.createLinearGradient(cx - 6, 0, cx - 1, 0); sg.addColorStop(0, shade(TEAM[team], 0.35)); sg.addColorStop(1, shade(TEAM[team], -0.3));
    x.fillStyle = sg; poly(x, [[cx - 5.8, gy - 16], [cx - 1.4, gy - 16], [cx - 1.6, gy - 11], [cx - 3.6, gy - 7.6], [cx - 5.6, gy - 11]]); x.fill();
    x.strokeStyle = '#d8c070'; x.lineWidth = 0.5; x.stroke(); x.fillStyle = '#d8c070'; x.fillRect(cx - 3.9, gy - 15.4, 0.6, 6);
    return { c, ox: cx, oy: gy };
  }
  if (gear === 'xbow') {   // armborst framför kroppen, siktar när den skjuter
    const lift = walk ? 2.6 : 0, bx = cx - 5;
    x.fillStyle = '#6a4424'; x.fillRect(bx, gy - 14.6 + lift, 7, 1.1);
    x.strokeStyle = '#4a4a50'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(bx + 1, gy - 17.4 + lift); x.quadraticCurveTo(bx - 0.6, gy - 14 + lift, bx + 1, gy - 10.8 + lift); x.stroke();
    x.strokeStyle = '#efe6d0'; x.lineWidth = 0.3; x.beginPath(); x.moveTo(bx + 1, gy - 17.4 + lift); x.lineTo(bx + (work ? 1.2 : 3.4), gy - 14 + lift); x.lineTo(bx + 1, gy - 10.8 + lift); x.stroke();
    if (!work && !walk) { x.fillStyle = '#c8b89a'; x.fillRect(bx - 1.6, gy - 14.4, 4, 0.5); }
    x.fillStyle = '#eec39a'; x.fillRect(bx + 4.6, gy - 14.4 + lift, 1.4, 1.5);
    return { c, ox: cx, oy: gy };
  }
  if (gear === 'gun') {   // lång bössa; eld och rök när den skjuter
    const a = walk ? -1.2 : -0.08;
    x.save(); x.translate(cx + 1, gy - 14); x.rotate(Math.PI + a);
    x.fillStyle = '#5a3a1e'; x.fillRect(-2, -0.8, 4, 1.8); x.fillStyle = '#3a3a40'; x.fillRect(2, -0.45, 9, 0.9);
    if (work) { x.fillStyle = '#ffd45a'; poly(x, [[11, 0], [13.6, -1.4], [13, 0], [13.6, 1.4]]); x.fill(); x.fillStyle = 'rgba(230,230,225,.7)'; x.beginPath(); x.arc(14.6, -0.6, 1.6, 0, 7); x.fill(); }
    x.restore();
    x.fillStyle = '#eec39a'; x.fillRect(cx - 2.6, gy - 14.6, 1.4, 1.4);
    return { c, ox: cx, oy: gy };
  }
  if (gear === 'medic') {   // böjer sig fram med ett förband när den helar
    const a = walk ? 0.2 + sw * 0.12 : work ? -1.1 : 0.4;
    x.save(); x.translate(cx - 2.6, gy - 16); x.rotate(a);
    x.fillStyle = shade(col, 0.1); x.fillRect(-0.8, 0, 1.7, 4.6); x.fillStyle = skin; x.fillRect(-0.7, 4.4, 1.5, 1.6);
    if (work) { x.fillStyle = '#f4f0e6'; x.fillRect(-1.2, 5.6, 2.4, 1.6); }
    x.restore();
    return { c, ox: cx, oy: gy };
  }
  if (gear === 'bow') {   // båge framför kroppen, spänd när den skjuter
    const pull = walk ? 0 : work ? 2.2 : 0.6, bx = cx - 4.2;
    x.strokeStyle = '#7a5232'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(bx + 1.4, gy - 20); x.quadraticCurveTo(bx - 2.2, gy - 14.5, bx + 1.4, gy - 9); x.stroke();
    x.strokeStyle = '#efe6d0'; x.lineWidth = 0.3; x.beginPath(); x.moveTo(bx + 1.4, gy - 20); x.lineTo(bx + 1.4 + pull, gy - 14.5); x.lineTo(bx + 1.4, gy - 9); x.stroke();
    if (!walk) { x.strokeStyle = '#c8b89a'; x.lineWidth = 0.4; x.beginPath(); x.moveTo(bx + 1.4 + pull, gy - 14.5); x.lineTo(bx - 3, gy - 14.5); x.stroke(); }
    x.fillStyle = '#eec39a'; x.fillRect(bx, gy - 15.2, 1.4, 1.5); x.fillRect(bx + 0.8 + pull, gy - 15.2, 1.3, 1.4);
    return { c, ox: cx, oy: gy };
  }
  const ang = tool === 'none' || walk ? 0.2 + sw * 0.12 : (work ? -1.5 : 0.5), ax = cx - 2.6, ay = gy - 16;
  x.save(); x.translate(ax, ay); x.rotate(ang);
  x.fillStyle = shade(col, 0.1); x.fillRect(-0.8, 0, 1.7, 4.6); x.fillStyle = skin; x.fillRect(-0.7, 4.4, 1.5, 1.6);
  if (tool === 'axe' || tool === 'pick' || tool === 'hammer') {
    x.fillStyle = '#7a5532'; x.fillRect(-0.4, 3.5, 0.8, 8);
    x.fillStyle = '#b8b8b8';
    if (tool === 'axe') poly(x, [[0.3, 9.5], [3.2, 8.6], [3.4, 11.8], [0.3, 11]]);
    else if (tool === 'pick') poly(x, [[-3.6, 10.2], [0, 11], [3.6, 10.2], [0, 11.8]]);
    else poly(x, [[-1.8, 10], [1.8, 10], [1.8, 12], [-1.8, 12]]);
    x.fill(); x.fillStyle = 'rgba(255,255,255,.6)'; x.fillRect(0.6, 9.4, 1.6, 0.4);
  }
  x.restore();
  if (tool === 'basket') { x.fillStyle = '#9a7040'; x.beginPath(); x.ellipse(cx - 3.5, gy - 10, 2.4, 1.7, 0, 0, 7); x.fill(); x.fillStyle = '#b01e3c'; for (const [bx, by] of [[-4.2, -11], [-3, -11.3], [-3.6, -10.4]]) { x.beginPath(); x.arc(cx + bx, gy + by, 0.6, 0, 7); x.fill(); } }
  return { c, ox: cx, oy: gy };
}
function rider(team, frame, knight = false) {   // knight: true = riddare, 'light' = lätt ryttare
  const W = 30, H = 30, [c, x] = cv(W, H), col = TEAM[team], cx = 15, gy = 27, f = frame % 4, leg = [0, 1.6, 0, -1.6][f];
  x.fillStyle = 'rgba(10,20,5,.32)'; x.beginPath(); x.ellipse(cx + 1.5, gy, 9, 2.2, 0, 0, 7); x.fill();
  // häst: kropp, ben, hals, huvud, man och svans
  x.fillStyle = '#4a2e18'; for (const [lx, d] of [[cx - 6, leg], [cx - 3.5, -leg], [cx + 4, -leg], [cx + 6.3, leg]]) { x.fillRect(lx + d * 0.4, gy - 8, 1.5, 7.6); x.fillStyle = '#1e140c'; x.fillRect(lx + d * 0.4 - 0.1, gy - 1.2, 1.7, 1.2); x.fillStyle = '#4a2e18'; }
  const hg = x.createLinearGradient(0, gy - 15, 0, gy - 7); hg.addColorStop(0, '#9a6a3e'); hg.addColorStop(1, '#5c3a20');
  x.fillStyle = hg; x.beginPath(); x.ellipse(cx, gy - 10.5, 8.2, 3.9, 0, 0, 7); x.fill();
  x.fillStyle = '#8a5e36'; poly(x, [[cx + 5, gy - 12], [cx + 9.6, gy - 19], [cx + 11.4, gy - 18], [cx + 8.4, gy - 10]]); x.fill();
  x.fillStyle = '#7a5230'; x.beginPath(); x.ellipse(cx + 11.4, gy - 18.3, 2.6, 1.4, 0.5, 0, 7); x.fill();
  x.fillStyle = '#2a1a10'; poly(x, [[cx + 5.4, gy - 13], [cx + 9.2, gy - 19.6], [cx + 9.8, gy - 18.4], [cx + 6.6, gy - 12.2]]); x.fill();
  x.strokeStyle = '#2a1a10'; x.lineWidth = 1.1; x.beginPath(); x.moveTo(cx - 8, gy - 11.5); x.quadraticCurveTo(cx - 11, gy - 9, cx - 10, gy - 5); x.stroke();
  x.fillStyle = col; poly(x, [[cx - 3, gy - 14.2], [cx + 3, gy - 14.2], [cx + 3.4, gy - 9], [cx - 3.4, gy - 9]]); x.fill();   // schabrak
  // ryttare
  x.fillStyle = shade(col, 0.15); poly(x, [[cx - 1.8, gy - 21], [cx + 2.2, gy - 21], [cx + 2.4, gy - 14], [cx - 2.2, gy - 14]]); x.fill();
  x.fillStyle = '#3a2d20'; x.fillRect(cx - 0.6, gy - 14.5, 1.6, 4.5);
  x.fillStyle = '#eec39a'; x.beginPath(); x.arc(cx + 0.2, gy - 23.2, 2.1, 0, 7); x.fill();
  x.fillStyle = shade(col, -0.35); x.beginPath(); x.arc(cx + 0.2, gy - 23.9, 2.3, Math.PI, 0); x.fill();
  x.strokeStyle = '#6a4a2a'; x.lineWidth = 0.6; x.beginPath(); x.moveTo(cx + 1.6, gy - 19); x.lineTo(cx + 9, gy - 17.4); x.stroke();   // tyglar
  if (knight === 'light') {   // läderhuva, kastspjut och liten rund sköld
    x.fillStyle = '#7a5a36'; x.beginPath(); x.arc(cx + 0.2, gy - 23.9, 2.4, Math.PI, 0); x.fill(); x.fillRect(cx - 2.1, gy - 24, 1, 3);
    x.strokeStyle = '#6a4a2a'; x.lineWidth = 0.7; x.beginPath(); x.moveTo(cx - 1, gy - 26); x.lineTo(cx + 3.4, gy - 13); x.stroke();
    x.fillStyle = '#d0d0d4'; poly(x, [[cx - 1, gy - 26], [cx - 0.2, gy - 23.8], [cx - 1.5, gy - 24.1]]); x.fill();
    x.fillStyle = shade(col, 0.25); x.beginPath(); x.arc(cx - 3, gy - 16.6, 2.3, 0, 7); x.fill(); x.strokeStyle = '#8a7040'; x.lineWidth = 0.5; x.stroke();
    x.fillStyle = '#d8c070'; x.beginPath(); x.arc(cx - 3, gy - 16.6, 0.6, 0, 7); x.fill();
  } else if (knight) {   // hjälm med plym, harnesk, lans och sköld; täcke i lagets färg ner över hästen
    x.fillStyle = shade(col, -0.05); poly(x, [[cx - 7.5, gy - 13], [cx + 6, gy - 13], [cx + 6.5, gy - 7.5], [cx - 8, gy - 7.5]]); x.fill();
    x.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 4; k++) x.fillRect(cx - 6 + k * 3.4, gy - 8.6, 1.4, 1.1);
    const hg = x.createLinearGradient(cx - 2, 0, cx + 2.6, 0); hg.addColorStop(0, '#e4e4e8'); hg.addColorStop(1, '#707078');
    x.fillStyle = hg; poly(x, [[cx - 1.8, gy - 21], [cx + 2.2, gy - 21], [cx + 2.4, gy - 15], [cx - 2.2, gy - 15]]); x.fill();
    x.beginPath(); x.arc(cx + 0.2, gy - 23.4, 2.5, Math.PI, 0); x.fill(); x.fillRect(cx - 2.3, gy - 23.6, 5, 2.6);
    x.fillStyle = '#1e1e22'; x.fillRect(cx + 0.6, gy - 22.6, 1.8, 0.5);
    x.fillStyle = col; poly(x, [[cx - 0.4, gy - 25.8], [cx - 3.6, gy - 27.2], [cx - 2, gy - 25.2]]); x.fill();
    x.strokeStyle = '#6a4a2a'; x.lineWidth = 0.9; x.beginPath(); x.moveTo(cx - 4, gy - 15); x.lineTo(cx + 14, gy - 23); x.stroke();
    x.fillStyle = '#d0d0d4'; poly(x, [[cx + 14, gy - 23], [cx + 11.6, gy - 22.6], [cx + 12.2, gy - 21.6]]); x.fill();
    x.fillStyle = shade(col, 0.2); poly(x, [[cx - 4.6, gy - 19.6], [cx - 1.6, gy - 19.6], [cx - 1.8, gy - 15.2], [cx - 3.1, gy - 13.8], [cx - 4.4, gy - 15.2]]); x.fill();
    x.fillStyle = '#d8c070'; x.fillRect(cx - 3.4, gy - 18.6, 0.6, 3);
  }
  return { c, ox: cx, oy: gy };
}
function ram(team, frame) {   // tak av plankor och hudar på fyra hjul; en stock med järnhuvud stöter fram (frame 1)
  const W = 34, H = 26, [c, x] = cv(W, H), cx = 16, gy = 22, th = frame === 1 ? 2.6 : 0;
  x.fillStyle = 'rgba(10,20,5,.32)'; x.beginPath(); x.ellipse(cx + 1, gy, 11, 2.8, 0, 0, 7); x.fill();
  x.fillStyle = '#5c3e22'; x.fillRect(cx - 9, gy - 6, 18, 2.4);
  x.fillStyle = '#6e4a28'; x.fillRect(cx - 3 + th, gy - 9.6, 15, 2.2); x.fillStyle = '#3a3a40'; poly(x, [[cx + 12 + th, gy - 10.2], [cx + 15 + th, gy - 9.6], [cx + 15 + th, gy - 7.8], [cx + 12 + th, gy - 7.2]]); x.fill();
  const rg = x.createLinearGradient(0, gy - 19, 0, gy - 7); rg.addColorStop(0, '#9a7650'); rg.addColorStop(1, '#5a3c20');
  x.fillStyle = rg; poly(x, [[cx - 10, gy - 6.4], [cx - 1, gy - 18.4], [cx + 1, gy - 18.4], [cx + 10, gy - 6.4]]); x.fill();
  x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 0.4; for (let k = 1; k < 5; k++) { x.beginPath(); x.moveTo(cx - 10 + k * 2.2, gy - 6.4 - k * 2.4); x.lineTo(cx + 10 - k * 2.2, gy - 6.4 - k * 2.4); x.stroke(); }
  x.fillStyle = 'rgba(200,170,120,.55)'; poly(x, [[cx - 6, gy - 11.6], [cx - 1, gy - 17.4], [cx + 2.4, gy - 16], [cx - 2.6, gy - 10.4]]); x.fill();   // hud
  x.fillStyle = TEAM[team]; poly(x, [[cx, gy - 18.4], [cx, gy - 24], [cx + 4, gy - 22.8], [cx, gy - 21.6]]); x.fill();
  x.strokeStyle = '#3b2716'; x.lineWidth = 0.5; x.beginPath(); x.moveTo(cx, gy - 18); x.lineTo(cx, gy - 24.2); x.stroke();
  for (const wx of [cx - 6.5, cx - 2, cx + 2.5, cx + 7]) { x.fillStyle = '#3a2614'; x.beginPath(); x.arc(wx, gy - 2.2, 2.2, 0, 7); x.fill(); x.fillStyle = '#7a5532'; x.beginPath(); x.arc(wx, gy - 2.2, 1.3, 0, 7); x.fill(); }
  return { c, ox: cx, oy: gy };
}
function cannon(team, frame) {   // brons på en träkärra med två hjul; frame 1 = rekyl och rök
  const W = 30, H = 22, [c, x] = cv(W, H), cx = 14, gy = 18, rk = frame === 1 ? -1.6 : 0;
  x.fillStyle = 'rgba(10,20,5,.32)'; x.beginPath(); x.ellipse(cx + 1, gy, 9, 2.4, 0, 0, 7); x.fill();
  x.fillStyle = '#5c3e22'; poly(x, [[cx - 9 + rk, gy - 1], [cx + 3 + rk, gy - 5], [cx + 4 + rk, gy - 3.4], [cx - 8.6 + rk, gy + 0.6]]); x.fill();   // lavett
  const bg = x.createLinearGradient(0, gy - 10, 0, gy - 5); bg.addColorStop(0, '#e2b45c'); bg.addColorStop(0.5, '#a87a2c'); bg.addColorStop(1, '#5e4214');
  x.save(); x.translate(cx + rk, gy - 7.2); x.rotate(-0.28);
  x.fillStyle = bg; poly(x, [[-6, -2.4], [9, -1.5], [9, 1.5], [-6, 2.4]]); x.fill();
  x.fillStyle = '#6e5018'; x.fillRect(-6.5, -2.6, 1.4, 5.2); x.fillRect(3, -1.9, 1, 3.8); x.fillRect(8.4, -1.8, 1, 3.6);
  x.fillStyle = '#1a1208'; x.beginPath(); x.ellipse(9.4, 0, 0.6, 1.3, 0, 0, 7); x.fill();
  x.restore();
  for (const wx of [cx - 1.5 + rk, cx + 2.5 + rk]) {   // hjul med ekrar
    x.fillStyle = '#4a3018'; x.beginPath(); x.arc(wx, gy - 2.6, 3.2, 0, 7); x.fill();
    x.fillStyle = '#7a5532'; x.beginPath(); x.arc(wx, gy - 2.6, 2.4, 0, 7); x.fill();
    x.strokeStyle = '#4a3018'; x.lineWidth = 0.45; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; x.beginPath(); x.moveTo(wx, gy - 2.6); x.lineTo(wx + Math.cos(a) * 2.4, gy - 2.6 + Math.sin(a) * 2.4); x.stroke(); }
    x.fillStyle = '#2b2b2b'; x.beginPath(); x.arc(wx, gy - 2.6, 0.6, 0, 7); x.fill();
  }
  x.fillStyle = TEAM[team]; poly(x, [[cx - 8 + rk, gy - 2], [cx - 8 + rk, gy - 9], [cx - 4.6 + rk, gy - 8], [cx - 8 + rk, gy - 7]]); x.fill();   // vimpel
  x.strokeStyle = '#3b2716'; x.lineWidth = 0.5; x.beginPath(); x.moveTo(cx - 8 + rk, gy - 1); x.lineTo(cx - 8 + rk, gy - 9.4); x.stroke();
  if (frame === 1) for (const [px, py, r] of [[cx + 12, gy - 11, 2.4], [cx + 14.5, gy - 12.5, 1.8], [cx + 11, gy - 13.5, 1.6]]) { x.fillStyle = 'rgba(225,225,220,.75)'; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); }
  return { c, ox: cx, oy: gy };
}
const CARRY_COL = { food: '#c42b45', wood: '#8a5f35', gold: '#e0b83a', stone: '#9a9a9a' };
const TOOL_FOR = { wood: 'axe', gold: 'pick', stone: 'pick', food: 'basket' };

export function spriteSheet() { return { SP, bsp, SCALE }; }   // för testbilder
export function initSprites(dpr) {
  SCALE = Math.min(4, Math.max(2, Math.ceil(dpr * 1.6)));
  tiles(); bush();
  for (let i = 0; i < 6; i++) tree(i);
  rocks('gold', '#8a7a56', '#f2c641'); rocks('stone', '#9d988e', null);
  SP.site1 = site(1); SP.site2 = site(2); SP.site3 = site(3);
  for (const own of [0, 1, 2, 3]) {
    for (let f = 0; f < 4; f++) SP[`light${own}_${f}`] = rider(own, f, 'light');
    for (const k of ['sword', 'xbow', 'gun', 'medic']) for (let f = 0; f < 6; f++) SP[`${k}${own}_${f}`] = person(own, f, 'none', k);
    for (let f = 0; f < 2; f++) SP[`ram${own}_${f}`] = ram(own, f);
    for (const tool of TOOLS) for (let f = 0; f < 6; f++) SP[`vil${own}_${tool}_${f}`] = person(own, f, tool);
    for (let f = 0; f < 4; f++) { SP[`scout${own}_${f}`] = rider(own, f); SP[`rider${own}_${f}`] = rider(own, f, true); }
    for (const k of ['spear', 'bow']) for (let f = 0; f < 6; f++) SP[`${k}${own}_${f}`] = person(own, f, 'none', k);
    for (let f = 0; f < 2; f++) SP[`cannon${own}_${f}`] = cannon(own, f);
  }
}
// Byggnadssprites skapas när de behövs (per typ, lag och tidsålder).
// Hela tiden för det som står först i kön: enhet, tidsålder eller uppgradering.
const qTime = (g, b) => { const q = b.q[0]; return q.t === 'age' ? AGES[g.age[b.own] + 1]?.time || 60 : q.t === 'tech' ? TECH[q.k]?.time || 30 : UT[q.t]?.time || 12; };
function bsp(t, own, age = 0) { const k = `b_${t}${own}_${age}`; return SP[k] || (SP[k] = building(t, own, age)); }
function blit(ctx, sp, x, y, z, flip = false) {
  const w = sp.c.width / SCALE * z, h = sp.c.height / SCALE * z;
  if (flip) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(sp.c, -sp.ox * z, y - sp.oy * z, w, h); ctx.restore(); }
  else ctx.drawImage(sp.c, x - sp.ox * z, y - sp.oy * z, w, h);
}

/* ---------- Ritning ---------- */
export function draw(ctx, g, cam, view, opt) {
  const { sel, ghost, dpr, t } = opt, z = cam.z;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0d0f0c'; ctx.fillRect(0, 0, view.w, view.h);
  const ox = view.w / 2 - cam.x * z, oy = view.h / 2 - cam.y * z;
  const sx = (px) => ox + px * z, sy = (py) => oy + py * z;
  const c = [[0, 0], [view.w, 0], [0, view.h], [view.w, view.h]].map(([a, b]) => unIso((a - ox) / z, (b - oy) / z));
  const x0 = Math.max(0, Math.floor(Math.min(...c.map((p) => p[0]))) - 1), x1 = Math.min(MAP_W - 1, Math.ceil(Math.max(...c.map((p) => p[0]))) + 1);
  const y0 = Math.max(0, Math.floor(Math.min(...c.map((p) => p[1]))) - 1), y1 = Math.min(MAP_H - 1, Math.ceil(Math.max(...c.map((p) => p[1]))) + 3);
  ctx.imageSmoothingEnabled = true;
  const tw = TW * z, th = TH * z, wt = Math.floor(t * 1.2) % 3;
  const ter = (x, y) => (inMap(x, y) ? g.ter[y * MAP_W + x] : -1);
  const shore = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * MAP_W + x;
    if (!g.explored[i]) continue;
    const tt = g.ter[i], h = (x * 7 + y * 13 + ((x * y) % 5)) % 8;
    const sp = tt === WATER ? SP['water' + ((wt + x + y) % 3)] : tt === SAND ? SP['sand' + (h % 2)] : SP['grass' + h];
    const [px, py] = iso(x + 0.5, y + 0.5);
    ctx.drawImage(sp.c, sx(px) - tw / 2 - 0.3, sy(py) - th / 2 - 0.3, tw + 0.6, th + 0.6);
    if (tt === WATER) shore.push(x, y);
  }
  // Strandkant: ljust skum där vatten möter land.
  if (shore.length) {
    ctx.beginPath();
    for (let k = 0; k < shore.length; k += 2) {
      const x = shore[k], y = shore[k + 1];
      for (const [dx, dy, a, b] of [[0, -1, [x, y], [x + 1, y]], [1, 0, [x + 1, y], [x + 1, y + 1]], [0, 1, [x + 1, y + 1], [x, y + 1]], [-1, 0, [x, y + 1], [x, y]]]) {
        const n = ter(x + dx, y + dy); if (n === WATER || n === -1) continue;
        const [ax, ay] = iso(a[0], a[1]), [bx, by] = iso(b[0], b[1]); ctx.moveTo(sx(ax), sy(ay)); ctx.lineTo(sx(bx), sy(by));
      }
    }
    ctx.strokeStyle = 'rgba(235,245,250,.55)'; ctx.lineWidth = Math.max(1, 1.4 * z); ctx.stroke();
  }
  if (opt.grid || ghost) {
    ctx.beginPath();
    for (let y = y0; y <= y1 + 1; y++) for (let x = x0; x <= x1; x++) {
      if (!g.explored[Math.min(y, MAP_H - 1) * MAP_W + x] && !(y > 0 && g.explored[(y - 1) * MAP_W + x])) continue;
      const [ax, ay] = iso(x, y), [bx, by] = iso(x + 1, y); ctx.moveTo(sx(ax), sy(ay)); ctx.lineTo(sx(bx), sy(by));
    }
    for (let x = x0; x <= x1 + 1; x++) for (let y = y0; y <= y1; y++) {
      if (!g.explored[y * MAP_W + Math.min(x, MAP_W - 1)] && !(x > 0 && g.explored[y * MAP_W + x - 1])) continue;
      const [ax, ay] = iso(x, y), [bx, by] = iso(x, y + 1); ctx.moveTo(sx(ax), sy(ay)); ctx.lineTo(sx(bx), sy(by));
    }
    ctx.strokeStyle = ghost ? 'rgba(255,255,255,.32)' : 'rgba(0,0,0,.14)'; ctx.lineWidth = 1; ctx.stroke();
  }
  // Saker sorterade efter djup (x + y).
  const items = [], vis = (x, y) => inMap(x, y) && g.vis[y * MAP_W + x];
  for (const n of g.nodes) {
    if (n.amt <= 0 || n.x < x0 || n.x > x1 || n.y < y0 || n.y > y1 || !g.explored[n.y * MAP_W + n.x]) continue;
    items.push([n.x + n.y + 1, 'n', n]);
  }
  for (const b of g.bld) {
    const s = BT[b.t].size;
    if (b.x + s < x0 || b.x > x1 + 2 || b.y + s < y0 || b.y > y1 + 2) continue;
    if (b.own !== 0 && !g.explored[(b.y + 1) * MAP_W + b.x + 1]) continue;
    items.push([b.x + b.y + s * 2 - 0.5, 'b', b]);
  }
  for (const u of g.units) {
    if (u.x < x0 - 1 || u.x > x1 + 1 || u.y < y0 - 1 || u.y > y1 + 1) continue;
    if (u.own !== 0 && !vis(Math.floor(u.x), Math.floor(u.y))) continue;
    items.push([u.x + u.y, 'u', u]);
  }
  items.sort((a, b) => a[0] - b[0]);
  const smoke = [];
  for (const [, k, o] of items) {
    if (k === 'n') {
      const [px, py] = iso(o.x + 0.5, o.y + 0.5), sp = o.k === 'wood' ? SP['tree' + ((o.x * 3 + o.y * 5) % 6)] : o.k === 'food' ? SP.bush : SP[o.k];
      blit(ctx, sp, sx(px), sy(py) + 2 * z, z);
      if (sel.has(o.id)) ring(ctx, sx(px), sy(py), z, '#fff');
    } else if (k === 'b') {
      const s = BT[o.t].size, [px, py] = iso(o.x + s, o.y + s), age = g.age[o.own];
      if (o.prog < 1) {
        blit(ctx, SP['site' + s], sx(px), sy(py), z);
        if (o.prog > 0) {   // huset växer fram nedifrån
          const sp = bsp(o.t, o.own, age), h2 = sp.c.height / SCALE, cut = Math.min(h2, (sp.oy + 2) * o.prog + 2);
          const yTop = sp.oy - cut;
          ctx.drawImage(sp.c, 0, Math.max(0, yTop) * SCALE, sp.c.width, cut * SCALE, sx(px) - sp.ox * z, sy(py) - cut * z, sp.c.width / SCALE * z, cut * z);
        }
        bar(ctx, sx(px), sy(py) - (s * TH + 8) * z, z, o.prog);
      } else {
        const sp = bsp(o.t, o.own, age);
        blit(ctx, sp, sx(px), sy(py), z);
        if (sp.smoke && g.vis[(o.y + 1) * MAP_W + o.x + 1]) smoke.push([sx(px) + (sp.smoke[0] - sp.ox) * z, sy(py) + (sp.smoke[1] - sp.oy) * z, o.id]);
        if (o.q.length && o.own === 0) bar(ctx, sx(px), sy(py) - (s * TH + 34) * z, z, 1 - o.q[0].left / qTime(g, o));
        if (o.hp < bMax(g, o) - 0.5) hpBar(ctx, sx(px), sy(py) - (s * TH + (o.t === 'tower' ? 50 : s === 1 ? 24 : 26)) * z, z, o.hp / bMax(g, o), 10 + s * 8);
        if (o.hp < bMax(g, o) * 0.5 && g.vis[(o.y) * MAP_W + o.x]) smoke.push([sx(px) - 4 * z, sy(py) - (s * TH) * z, o.id + 0.5]);
      }
      if (sel.has(o.id)) { const [cx, cy] = iso(o.x + s / 2, o.y + s / 2); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; diamondPath(ctx, sx(cx), sy(cy), s * TW * z, s * TH * z); ctx.stroke(); }
    } else {
      const [px, py] = iso(o.x, o.y), flip = o.dir != null && Math.cos(o.dir) - Math.sin(o.dir) < 0;
      if (sel.has(o.id)) ring(ctx, sx(px), sy(py), z, '#fff');
      let sp;
      if (o.t === 'scout' || o.t === 'rider' || o.t === 'light') sp = SP[`${o.t}${o.own}_${o.moving ? Math.floor(t * 9 + o.id) % 4 : o.act ? Math.floor(t * 5 + o.id) % 2 * 2 + 1 : 0}`];
      else if (o.t === 'cannon' || o.t === 'ram') sp = SP[`${o.t}${o.own}_${o.act && o.cd > UT[o.t].cd - 0.5 ? 1 : 0}`];
      else if (o.t !== 'vil') sp = SP[`${o.t}${o.own}_${o.moving ? Math.floor(t * 8 + o.id) % 4 : o.act ? 4 + (o.cd > UT[o.t].cd - 0.4 ? 1 : 0) : 0}`];
      else {
        const tool = o.task === 'build' ? 'hammer' : o.job && (o.task === 'gather' || o.task === 'drop') ? TOOL_FOR[o.job] : 'none';
        const f = o.moving ? Math.floor(t * 8 + o.id) % 4 : o.act ? 4 + (Math.floor(t * 3.2 + o.id) % 2) : 0;
        sp = SP[`vil${o.own}_${tool}_${f}`];
      }
      blit(ctx, sp, sx(px), sy(py), z, flip);
      if (o.hp < uMax(g, o)) hpBar(ctx, sx(px), sy(py) - (o.t === 'rider' || o.t === 'scout' || o.t === 'light' ? 31 : o.t === 'cannon' ? 16 : o.t === 'ram' ? 26 : 27) * z, z, o.hp / uMax(g, o), 12);
      if (o.carry && o.carry.n > 0 && o.moving) { ctx.fillStyle = CARRY_COL[o.carry.k]; ctx.fillRect(sx(px) + (flip ? -5.5 : 2.5) * z, sy(py) - 16 * z, 3.4 * z, 3 * z); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(sx(px) + (flip ? -5.5 : 2.5) * z, sy(py) - 13.4 * z, 3.4 * z, 0.5 * z); }
    }
  }
  // Rök från skorstenar
  for (const [cx, cy, id] of smoke) for (let k = 0; k < 4; k++) {
    const p = ((t * 0.35 + k / 4 + id * 0.13) % 1);
    ctx.fillStyle = `rgba(200,200,200,${0.35 * (1 - p)})`; ctx.beginPath(); ctx.arc(cx + Math.sin(p * 4 + id) * 2 * z + p * 5 * z, cy - p * 16 * z, (1.4 + p * 3) * z, 0, 7); ctx.fill();
  }
  // Strid: pilar och kanonkulor i en båge, ras och rök där något föll.
  const gt = g.t + (g.acc || 0);
  for (const f of g.fx) {
    const p = (gt - f.t0) / f.dur; if (p < 0 || p > 1) continue;
    if (!vis(Math.floor(f.x0), Math.floor(f.y0)) && !(f.x1 != null && vis(Math.floor(f.x1), Math.floor(f.y1)))) continue;
    if (f.k === 'gun') {   // kula: snabb rak linje och en rökpuff vid pipan
      const [ax, ay] = iso(f.x0, f.y0), [bx, by] = iso(f.x1, f.y1), q = Math.min(1, p * 3);
      ctx.strokeStyle = `rgba(255,230,150,${1 - p})`; ctx.lineWidth = Math.max(1, 0.6 * z); ctx.beginPath(); ctx.moveTo(sx(ax), sy(ay) - 10 * z); ctx.lineTo(sx(ax + (bx - ax) * q), sy(ay + (by - ay) * q) - 8 * z); ctx.stroke();
      ctx.fillStyle = `rgba(220,220,215,${0.6 * (1 - p)})`; ctx.beginPath(); ctx.arc(sx(ax), sy(ay) - (11 + p * 6) * z, (1.5 + p * 3) * z, 0, 7); ctx.fill();
    } else if (f.k === 'heal') {   // små ljusa gnistor som stiger
      const [qx, qy] = iso(f.x0, f.y0);
      ctx.globalAlpha = 1 - p; ctx.fillStyle = '#b8f5a0'; for (let k = 0; k < 3; k++) ctx.fillRect(sx(qx) + (k - 1) * 3 * z, sy(qy) - (14 + p * 10 + k * 2) * z, 1.4 * z, 1.4 * z); ctx.globalAlpha = 1;
    } else if (f.k === 'arrow' || f.k === 'ball') {
      const wx = f.x0 + (f.x1 - f.x0) * p, wy = f.y0 + (f.y1 - f.y0) * p, [qx, qy] = iso(wx, wy), lift = (f.h * 10 + Math.sin(p * Math.PI) * (f.k === 'ball' ? 14 : 9)) * z;
      if (f.k === 'arrow') {
        const p2 = Math.max(0, p - 0.08), [rx, ry] = iso(f.x0 + (f.x1 - f.x0) * p2, f.y0 + (f.y1 - f.y0) * p2), lift2 = (f.h * 10 + Math.sin(p2 * Math.PI) * 9) * z;
        ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = Math.max(1, 0.8 * z); ctx.beginPath(); ctx.moveTo(sx(rx), sy(ry) - lift2); ctx.lineTo(sx(qx), sy(qy) - lift); ctx.stroke();
      } else { ctx.fillStyle = '#1e1e22'; ctx.beginPath(); ctx.arc(sx(qx), sy(qy) - lift, 1.6 * z, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(sx(qx), sy(qy), 1.6 * z, 0.8 * z, 0, 0, 7); ctx.fill(); }
    } else if (f.k === 'die') {
      const [qx, qy] = iso(f.x0, f.y0);
      ctx.globalAlpha = 1 - p; ctx.fillStyle = TEAM[f.own]; ctx.beginPath(); ctx.ellipse(sx(qx), sy(qy) - 1 * z, 4 * z, 1.6 * z, 0.2, 0, 7); ctx.fill();
      ctx.fillStyle = '#eec39a'; ctx.beginPath(); ctx.arc(sx(qx) + 4 * z, sy(qy) - 1.4 * z, 1.4 * z, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    } else if (f.k === 'ruin') {
      const [qx, qy] = iso(f.x0, f.y0);
      for (let k = 0; k < 6; k++) { const a = k * 1.05 + f.t0, r = (0.4 + p * 1.2) * f.s * 6 * z; ctx.fillStyle = `rgba(${90 + k * 12},${85 + k * 10},${80 + k * 8},${0.6 * (1 - p)})`; ctx.beginPath(); ctx.arc(sx(qx) + Math.cos(a) * r, sy(qy) - p * 18 * z + Math.sin(a) * r * 0.5, (3 + p * 6) * z, 0, 7); ctx.fill(); }
      ctx.fillStyle = `rgba(110,100,90,${0.8 * (1 - p * 0.5)})`; diamondPath(ctx, sx(qx), sy(qy), f.s * TW * 0.7 * z, f.s * TH * 0.7 * z); ctx.fill();
    }
  }
  // Dimma: svart där ingen varit, mörkt där ingen ser just nu (mjuk kant mot det synliga).
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * MAP_W + x;
    if (g.vis[i]) continue;
    const [px, py] = iso(x + 0.5, y + 0.5);
    ctx.fillStyle = g.explored[i] ? 'rgba(8,10,14,.45)' : '#0d0f0c';
    diamondPath(ctx, sx(px), sy(py), tw + 1, th + 1); ctx.fill();
  }
  if (ghost && ghost.t === 'line') {   // mur mellan två punkter: genomskinliga bitar och en markering på start och slut
    for (const p of ghost.plan) { const [px, py] = iso(p.x + 1, p.y + 1); ctx.globalAlpha = 0.6; blit(ctx, bsp('wall', 0, g.age[0]), sx(px), sy(py), z); }
    ctx.globalAlpha = 1;
    for (const [qx, qy, c] of [[ghost.from[0], ghost.from[1], '#e0a93a'], [ghost.x, ghost.y, ghost.ok ? '#5fe08a' : '#ff5a5a']]) { const [cx, cy] = iso(qx + 0.5, qy + 0.5); ctx.strokeStyle = c; ctx.lineWidth = 2; diamondPath(ctx, sx(cx), sy(cy), TW * z, TH * z); ctx.stroke(); }
  } else if (ghost && ghost.t === 'ring') {   // muren som ska byggas: genomskinliga bitar och en ram
    for (const p of ghost.plan) { const [px, py] = iso(p.x + 1, p.y + 1); ctx.globalAlpha = 0.55; blit(ctx, bsp(p.t, 0, g.age[0]), sx(px), sy(py), z); }
    ctx.globalAlpha = 1;
    const b = ghost.box, c = [iso(b.x0, b.y0), iso(b.x1 + 1, b.y0), iso(b.x1 + 1, b.y1 + 1), iso(b.x0, b.y1 + 1)];
    ctx.strokeStyle = ghost.ok ? '#5fe08a' : '#ff5a5a'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.beginPath();
    c.forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y)))); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
  } else if (ghost) {
    const s = BT[ghost.t].size, [px, py] = iso(ghost.x + s, ghost.y + s);
    ctx.globalAlpha = 0.6; blit(ctx, bsp(ghost.t, 0, g.age[0]), sx(px), sy(py), z); ctx.globalAlpha = 1;
    const [cx, cy] = iso(ghost.x + s / 2, ghost.y + s / 2);
    ctx.fillStyle = ghost.ok ? 'rgba(80,220,120,.3)' : 'rgba(230,60,60,.42)'; ctx.strokeStyle = ghost.ok ? '#5fe08a' : '#ff5a5a'; ctx.lineWidth = 2;
    diamondPath(ctx, sx(cx), sy(cy), s * TW * z, s * TH * z); ctx.fill(); ctx.stroke();
  }
  // Mjuk vinjett i kanterna (djup)
  const vg = ctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.45, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.28)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, view.w, view.h);
  return { ox, oy };
}
function diamondPath(x, cx, cy, w, h) { x.beginPath(); x.moveTo(cx, cy - h / 2); x.lineTo(cx + w / 2, cy); x.lineTo(cx, cy + h / 2); x.lineTo(cx - w / 2, cy); x.closePath(); }
function ring(ctx, cx, cy, z, col) { ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(cx, cy, 7 * z, 3.5 * z, 0, 0, 7); ctx.stroke(); }
function hpBar(ctx, cx, cy, z, p, w0) {   // liv: grönt → gult → rött
  const w = w0 * z, q = Math.max(0, Math.min(1, p));
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(cx - w / 2 - 1, cy - 1, w + 2, 2.4 * z + 2);
  ctx.fillStyle = q > 0.6 ? '#5fd068' : q > 0.3 ? '#f2c641' : '#ff5a4a'; ctx.fillRect(cx - w / 2, cy, w * q, 2.4 * z);
}
function bar(ctx, cx, cy, z, p) { const w = 22 * z; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(cx - w / 2 - 1, cy - 1, w + 2, 4 * z + 2); ctx.fillStyle = '#ffd166'; ctx.fillRect(cx - w / 2, cy, w * Math.max(0, Math.min(1, p)), 4 * z); }

// Minikartan: en bildpunkt per ruta, isometriskt vriden som huvudkartan.
export function drawMini(ctx, g, size, cam, view) {
  const k = size / (MAP_W + MAP_H);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, size, size);
  const mx = (x, y) => [(x - y + MAP_H) * k, (x + y) * k * 0.5 + (size - (MAP_W + MAP_H) * k * 0.5) / 2];
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const i = y * MAP_W + x;
    if (!g.explored[i]) continue;
    const b = g.blk[i], tt = g.ter[i];
    let col = tt === WATER ? '#3f7fb5' : tt === SAND ? '#d8c48a' : '#6fa64a';
    if (b < 0) { const n = g.nodes.find((q) => q.id === -b); col = n ? { wood: '#2f6b34', food: '#c42b45', gold: '#f2c641', stone: '#a8a39a' }[n.k] : col; }
    if (b > 0) { const o = g.bld.find((q) => q.id === b); if (o) col = TEAM[o.own]; }
    if (!g.vis[i]) col = shade(col, -0.45);
    const [px, py] = mx(x, y); ctx.fillStyle = col; ctx.fillRect(px, py, k * 2 + 0.5, k + 0.5);
  }
  for (const u of g.units) if (u.own === 0 || g.vis[Math.floor(u.y) * MAP_W + Math.floor(u.x)]) { const [px, py] = mx(u.x, u.y); ctx.fillStyle = ['#fff', '#ff7b6b', '#d39bf0', '#ffc061'][u.own]; ctx.fillRect(px - 1, py - 1, 2.5, 2.5); }
  const corners = [[0, 0], [view.w, 0], [view.w, view.h], [0, view.h]].map(([a, b]) => unIso(cam.x + (a - view.w / 2) / cam.z, cam.y + (b - view.h / 2) / cam.z)).map(([x, y]) => mx(x, y));
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.stroke();
}
export function miniToTile(px, py, size) {
  const k = size / (MAP_W + MAP_H), oy = (size - (MAP_W + MAP_H) * k * 0.5) / 2;
  const a = px / k - MAP_H, b = (py - oy) / (k * 0.5);
  return [(a + b) / 2, (b - a) / 2];
}
