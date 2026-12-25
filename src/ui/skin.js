// What the interface is made of. The parts that sit over the map are peat with turf on top, and the turf follows the
// season. Everything you read is a sheet of birch bark. The textures are painted here once and handed to the style sheet.
import { canvas, shade } from '../art/paint.js';
import { hash2 } from '../rng.js';
import { V } from './state.js';

const root = document.documentElement;
const give = (name, c) => root.style.setProperty(name, `url(${c.toDataURL()})`);
function art(w, h, fn) {
  const c = canvas(w, h), x = c.getContext('2d');
  fn((a, b, ww, hh, col) => { x.fillStyle = col; x.fillRect(a, b, ww, hh); });
  return c;
}
const rnd = (a, b, n) => (hash2(a, b, 77) * n) | 0;

// Birch bark is marked with short dark slits, the pores of the tree. They also serve as ruled lines.
const BARK = {
  birch: { face: '#e4e2de', slit: '70,52,46', ink: '#2b2321', peel: ['#c99468', '#a8714a'], faint: .1 },
  alder: { face: '#242b2c', slit: '190,214,206', ink: '#e8e6dd', peel: ['#8a5638', '#5e3a28'], faint: .06 },
};
export const BARKS = [['birch', 'Birch, light'], ['alder', 'Alder, dark'], ['auto', 'As the phone']];
const night = window.matchMedia('(prefers-color-scheme: dark)');
export const barkNow = () => { if (V.bark === 'auto') return night.matches ? 'alder' : 'birch'; return BARK[V.bark] ? V.bark : 'birch'; };
export function wearBark() {
  const name = barkNow(), B = BARK[name], slit = a => `rgba(${B.slit},${a})`;
  root.dataset.bark = name;
  give('--slits', art(120, 96, r => {
    for (let k = 0; k < 26; k++) { const x = rnd(k, 1, 108), y = rnd(k, 2, 95), w = 3 + rnd(k, 3, 9); r(x, y, w, 1, slit(B.faint)); if (w > 8) r(x + 2, y + 1, w - 5, 1, slit(B.faint)); }
  }));
  give('--rule', art(96, 1, r => { for (let x = 0, k = 0; x < 96; k++) { const w = 4 + rnd(k, 5, 15); r(x, 0, Math.min(w, 95 - x), 1, slit(.34)); x += w + 1 + rnd(k, 6, 3); } }));
  // The torn upper edge of a sheet: bark, with the tan inner layer curling out from under it.
  give('--tear', art(128, 7, r => {
    let h = 2;
    for (let x = 0; x < 128; x++) {
      if (x % 3 === 0) h = Math.max(1, Math.min(4, h + rnd(x, 9, 3) - 1));
      if (x > 124) h = 2;
      r(x, 7 - h, 1, h, B.face); r(x, 6 - h, 1, 1, B.peel[0]); r(x, 5 - h, 1, 1, B.peel[1]);
    }
  }));
}
night.addEventListener('change', wearBark);

const TURF = [
  { a: '#6fa03c', b: '#4d7a2c', c: '#a6c95a', dot: ['#f4e27a', '#f2f0ea'] },
  { a: '#7d9a38', b: '#587028', c: '#b5bd58', dot: ['#d8506a', '#f4e27a'] },
  { a: '#a8782c', b: '#7a521e', c: '#d09c40', dot: ['#c8502c', '#d89a34'] },
  { a: '#e6ecee', b: '#b4c2ca', c: '#ffffff', dot: ['#c4d2da', '#ffffff'] },
];
export const turfOf = s => TURF[s];
let worn = -1;
export function wearSeason(s) {
  if (s === worn) return;
  worn = s;
  const t = TURF[s];
  give('--turf', art(128, 8, r => {
    for (let x = 0; x < 128; x++) {
      let h = 1 + rnd(x, 21, 3);
      if (hash2(x, 22, 5) > .86) h += 2 + rnd(x, 23, 2);
      if (s === 3) h = 2 + Math.round(Math.sin(x * Math.PI / 32) * 1.2 + 1);
      r(x, 8 - h, 1, h, x % 3 ? t.a : t.b); r(x, 8 - h, 1, 1, t.c); r(x, 7, 1, 1, t.b);
    }
    if (s < 3) for (let k = 0; k < 7; k++) { const x = 4 + k * 18 + rnd(k, 24, 9); r(x, 3, 1, 4, t.b); r(x, 2, 1, 1, t.dot[k % 2]); if (k % 3 === 0) { r(x - 1, 2, 3, 1, t.dot[k % 2]); r(x, 1, 1, 1, t.dot[k % 2]); } }
  }));
}
// Crumbs and root hairs under the status bar.
function wearRoots() {
  const P = '#1c1613';
  give('--roots', art(128, 8, r => {
    for (let x = 0; x < 128; x++) r(x, 0, 1, 1 + rnd(x >> 1, 31, 3), P);
    for (let k = 0; k < 9; k++) { const x = 5 + k * 14 + rnd(k, 32, 6), h = 3 + rnd(k, 33, 5); r(x, 0, 1, h, '#4c3a2c'); if (h > 5) r(x + 1, h - 3, 1, 2, '#4c3a2c'); }
  }));
  give('--peat', art(96, 64, r => { for (let k = 0; k < 70; k++) r(rnd(k, 41, 95), rnd(k, 42, 63), 1 + k % 2, 1, k % 3 ? 'rgba(0,0,0,.28)' : 'rgba(255,214,160,.07)'); }));
}
export function wearAll() { wearBark(); wearRoots(); wearSeason(0); }

// Small coloured signs for the status bar.
export const acorn = () => art(9, 9, r => { r(4, 0, 1, 2, '#7a5634'); r(2, 2, 5, 1, '#a87c48'); r(1, 3, 7, 1, '#8a6236'); r(2, 4, 5, 3, '#e0a040'); r(2, 4, 1, 2, '#ffd890'); r(3, 7, 3, 1, '#c08030'); r(4, 8, 1, 1, '#a06820'); });
const FACE = [['#e0584c', [[2, 6], [3, 5], [4, 5], [5, 5], [6, 6]]], ['#d8a23c', [[2, 5], [3, 5], [4, 5], [5, 5], [6, 5]]], ['#8dbb55', [[2, 5], [3, 6], [4, 6], [5, 6], [6, 5]]]];
export function face(mood) {
  let k = 1;
  if (mood < 35) k = 0; else if (mood > 45) k = 2;
  const [c, mouth] = FACE[k];
  return art(9, 9, r => { r(1, 0, 7, 9, c); r(0, 1, 9, 7, c); r(1, 0, 7, 1, shade(c, .3)); r(2, 2, 1, 2, '#1c1613'); r(6, 2, 1, 2, '#1c1613'); for (const [x, y] of mouth) r(x, y, 1, 1, '#1c1613'); });
}
