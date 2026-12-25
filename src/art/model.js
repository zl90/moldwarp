// A small standing model of a building, drawn from its plan. Used on the plan cards and on the page of each great work.
import { W, H, L, MATS } from '../data.js';
import { doneAt, FITTINGS } from '../sim/works.js';
import { canvas, shade } from './paint.js';

const HIGH = { wall: 1, support: 1, slit: 1, battlement: .75, stair: .3, floor: .12, roof: .22, open: .06, yard: .06 };
const FIXED = { roof: '#a8543c', open: '#7c9450', yard: '#6f8c48', stair: '#c89858' };
const FIT = { pane: ['#58b0d8', 1], door: ['#8a5a30', .8], portcullis: ['#5c6470', .9], banner: ['#c04040', 1.15], bell: ['#d8a838', .8], altar: ['#e8e0d0', .5], statue: ['#d8d4e0', .8] };
const box = (x, X, Y, a, h, c, thin) => { // one block: a top and the two sides that face the viewer
  const b = a / 2, q = thin ? .5 : 1, w = a * q, d = b * q;
  x.fillStyle = shade(c, .16); x.beginPath(); x.moveTo(X, Y - h - d); x.lineTo(X + w, Y - h); x.lineTo(X, Y - h + d); x.lineTo(X - w, Y - h); x.fill();
  if (h < 1) return;
  x.fillStyle = shade(c, -.12); x.beginPath(); x.moveTo(X - w, Y - h); x.lineTo(X, Y - h + d); x.lineTo(X, Y + d); x.lineTo(X - w, Y); x.fill();
  x.fillStyle = shade(c, -.36); x.beginPath(); x.moveTo(X + w, Y - h); x.lineTo(X, Y - h + d); x.lineTo(X, Y + d); x.lineTo(X + w, Y); x.fill();
};
// blocks: [x, y, level, part, colour or nothing, still to come]
export function model(blocks, w, h, W = 256, H = 160) {
  const cv = canvas(W, H), x = cv.getContext('2d');
  let top = 1;
  for (const b of blocks) top = Math.max(top, b[2] + 1);
  const a = Math.min((W - 8) / (w + h), (H - 8) / ((w + h) / 2 + top * 1.25)), up = a * 1.25;
  const x0 = W / 2 - (w - h) * a / 2, y0 = (H - (w + h) * a / 2 - top * up) / 2 + top * up + a / 2;
  for (const [i, j, k, part, col, soon] of [...blocks].sort((p, q) => p[0] + p[1] - q[0] - q[1] || p[2] - q[2])) {
    const X = x0 + (i - j) * a, Y = y0 + (i + j) * a / 2 - k * up, f = FIT[part];
    if (!f && !HIGH[part]) continue;
    x.globalAlpha = soon ? .16 : 1;
    if (f) box(x, X, Y, a, up * f[1], f[0], part !== 'pane' && part !== 'door' && part !== 'portcullis');
    else if (part === 'battlement') { box(x, X, Y, a, up * .4, col || '#a09a90'); if ((i + j) % 2) box(x, X, Y, a, up * .8, col || '#a09a90'); } else box(x, X, Y, a, up * HIGH[part], FIXED[part] || col || (part === 'floor' ? '#b8a888' : '#a09a90'), part === 'support');
    if (part === 'slit') { x.fillStyle = '#241c1a'; x.fillRect(X - a * .55, Y - up * .62, Math.max(1, a * .16), up * .5); x.fillRect(X + a * .4, Y - up * .62, Math.max(1, a * .16), up * .5); }
  }
  x.globalAlpha = 1;
  return cv;
}
// The same in letters: the ground floor from above.
const INK = { wall: ['#', '#c8b898'], support: ['I', '#c8b898'], slit: ['¦', '#c8b898'], battlement: ['Π', '#c8b898'], stair: ['X', '#60c0e0'], floor: ['·', '#8c7c68'], roof: ['≈', '#d87858'], open: ['"', '#80a858'], yard: ['"', '#5c7c44'], door: ['+', '#d8a060'], pane: ['◊', '#78c8e8'] };
function letters(blocks, w, h) {
  const q = Math.max(5, Math.min(12, Math.floor(256 / w), Math.floor(160 / h))), cv = canvas(w * q, h * q), x = cv.getContext('2d');
  x.fillStyle = '#0c0a10'; x.fillRect(0, 0, w * q, h * q);
  x.font = `bold ${q + 2}px "DejaVu Sans Mono", Menlo, Consolas, "Roboto Mono", monospace`; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const [i, j, k, part, , soon] of blocks) if (!k) { const [g, c] = INK[part] || ['*', '#f0d070']; x.globalAlpha = soon ? .35 : 1; x.fillStyle = c; x.fillText(g, (i + .5) * q, (j + .5) * q); }
  x.globalAlpha = 1;
  return cv;
}
const list = P => { const l = []; P.each((x, y, k, p) => { const t = P.fit.get(P.key(x, y, k)); l.push([x, y, k, t || p]); }); return l; };
export const plot = P => letters(list(P), P.w, P.h);
// A great work as it stands today. What is still to come is faint.
export function workModel(G, w, ascii) {
  const [x0, y0, z, a, b] = w.size, m = new Map();
  for (const c of w.cells) {
    const i = c[0], k = ((i / L) | 0) - z;
    if (k < 0 || c[3] || c[1] === 'cut') continue;
    const ready = doneAt(G, c);
    if (c[2] < FITTINGS || ready) m.set(i, [i % W - x0, ((i / W) | 0) % H - y0, k, c[1], ready && c[1] !== 'roof' && c[2] < FITTINGS ? MATS[G.mat[i]].c : null, !ready]);
  }
  return ascii ? letters([...m.values()], a, b) : model([...m.values()], a, b, 384, 220);
}
const kept = new Map();
export function planModel(P, key) {
  if (kept.has(key)) return kept.get(key);
  const l = [];
  P.each((x, y, k, p) => { const t = P.fit.get(P.key(x, y, k)); l.push([x, y, k, t && FIT[t] ? t : p]); });
  if (kept.size > 60) kept.clear();
  const m = model(l, P.w, P.h);
  kept.set(key, m);
  return m;
}
