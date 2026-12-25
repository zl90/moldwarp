// The land itself: ground, rock faces, water, plants. 16×16 pixels.
import { sprite, shade, speck, blend } from './paint.js';
import { hash2 } from '../rng.js';

const GROUND = {
  grass(r, c, v, d, l) { speck(r, v, 16, [d, l]); for (let k = 0; k < 5; k++) { const x = (hash2(k, v, 5) * 14) | 0, y = 2 + ((hash2(k, v, 6) * 12) | 0); r(x, y, 1, 2, shade(c, .22)); r(x + 1, y - 1, 1, 2, shade(c, -.2)); } if (v === 5) { r(4, 5, 1, 1, '#f0e080'); r(11, 10, 1, 1, '#f0f0f8'); } if (v === 6) { r(9, 4, 2, 1, shade(c, .3)); r(8, 5, 1, 2, shade(c, .15)); } },
  moss(r, c, v, d, l) { speck(r, v, 30, [d, l, '#7ab0a0']); r(3 + v, 6, 3, 2, l); r(10 - v, 11, 3, 1, l); if (v > 5) { r(12, 4, 1, 2, '#a0e0ff'); r(11, 3, 3, 1, '#70b8f0'); } },
  soil(r, c, v, d, l) { speck(r, v, 24, [d, l, d]); if (v % 2) { r(4, 9, 2, 1, shade(c, -.25)); r(11, 4, 1, 1, shade(c, .22)); } if (v === 3) { r(9, 7, 3, 1, shade(c, -.2)); r(12, 8, 1, 1, shade(c, -.2)); } },
  mud(r, c, v, d) { speck(r, v, 18, [d, shade(c, -.2)]); r(2 + v, 5, 4, 1, shade(c, .12)); r(8, 11 - v % 4, 5, 1, shade(c, .1)); },
  smooth(r, c, v, d, l) { r(0, 0, 16, 1, l); r(0, 0, 1, 16, l); r(15, 0, 1, 16, d); r(0, 15, 16, 1, d); r(3 + v, 6, 3, 1, shade(c, .06)); },
  paved(r, c, v, d, l) { for (let y = 0; y < 16; y += 4) for (let x = (y / 4) % 2 ? -4 : 0; x < 16; x += 8) { r(x, y, 8, 4, (x + y + v) % 3 ? c : shade(c, .07)); r(x, y + 3, 8, 1, d); r(x + 7, y, 1, 4, d); r(x, y, 7, 1, l); } },
  planks(r, c, v, d, l) { for (let y = 0; y < 16; y += 4) { r(0, y, 16, 4, (y / 4 + v) % 2 ? c : shade(c, -.07)); r(0, y + 3, 16, 1, d); r((y * 3 + v * 2) % 14, y, 1, 3, d); r((y * 5 + v) % 12, y + 1, 3, 1, l); } },
  tiles(r, c, v, d, l) { const k = shade(c, -.42); for (let y = 0; y < 16; y += 4) for (let x = (y / 4) % 2 ? -3 : 0; x < 16; x += 5) { r(x, y, 5, 4, (x + y + v) % 4 ? c : shade(c, .09)); r(x, y, 4, 1, l); r(x + 4, y, 1, 3, d); r(x, y + 3, 5, 1, k); r(x + 1, y + 2, 3, 1, d); } },
  snow(r, c, v) { speck(r, v, 12, ['#ffffff', '#c4d4e4']); r(3 + v, 8, 4, 1, '#ffffff'); r(8, 3 + v, 5, 1, '#ccdae8'); },
  ice(r, c, v) { r(2 + v, 3, 5, 1, '#e8f8ff'); r(3 + v, 4, 1, 3, '#e8f8ff'); r(8, 10, 6, 1, '#94c4e0'); },
  rock(r, c, v, d, l) { speck(r, v, 18, [d, l]); r(2 + v, 4 + v % 3, 3, 1, d); r(9, 12 - v % 4, 4, 1, d); if (v % 3 === 0) { r(5, 9, 2, 2, shade(c, .07)); r(5, 11, 2, 1, d); } },
};
export const ground = (c, v, kind) => sprite(`g${c}${v}${kind}`, r => { r(0, 0, 16, 16, c); GROUND[kind](r, c, v, shade(c, -.13), shade(c, .1)); });

// Walls. mask: which neighbours are open (N1 E2 S4 W8, corners 16 NE 32 SE 64 SW 128 NW). The south side shows a rock face.
const ORES = [[3, 2], [10, 1], [6, 5], [12, 8], [2, 10], [8, 11], [5, 13], [13, 13]];
export const wall = (c, v, mask, kind, ore, gem) => sprite(`w${c}${v}${mask}${kind}${ore || ''}`, r => {
  const top = shade(c, -.5), face = shade(c, -.06), rim = shade(c, .04);
  r(0, 0, 16, 16, top);
  speck(r, v + 9, 14, [shade(c, -.58), shade(c, -.42)]);
  if (mask & 4) {
    r(0, 6, 16, 10, face); r(0, 6, 16, 1, shade(c, .25)); r(0, 15, 16, 1, shade(c, -.55));
    if (kind === 'smooth') { r(0, 10, 16, 1, shade(c, -.25)); r(5, 7, 1, 3, shade(c, -.25)); r(12, 11, 1, 4, shade(c, -.25)); r(0, 11, 16, 1, shade(c, .1)); } else if (kind === 'planks') { for (let x = 0; x < 16; x += 4) { r(x, 7, 1, 8, shade(c, -.35)); r(x + 1, 7, 1, 8, shade(c, .12)); } } else if (kind === 'soil') { speck(r, v, 14, [shade(c, -.2), shade(c, .14)], 0, 7, 16, 8); r(3 + v, 10, 1, 3, shade(c, -.35)); r(11, 8, 1, 4, shade(c, -.35)); } else { speck(r, v, 10, [shade(c, -.25), shade(c, .12)], 0, 7, 16, 8); r(2 + v, 9, 4, 1, shade(c, -.25)); r(9, 12 - v % 2, 5, 1, shade(c, -.25)); r(1, 13, 3, 1, shade(c, .1)); }
  }
  if (mask & 1) { r(0, 0, 16, 2, rim); r(0, 2, 16, 1, shade(c, -.35)); }
  if (mask & 8) { r(0, 0, 2, 16, shade(c, -.02)); r(2, 0, 1, 16, shade(c, -.38)); }
  if (mask & 2) { r(14, 0, 2, 16, shade(c, -.22)); r(13, 0, 1, 16, shade(c, -.58)); }
  if (mask & 16 && !(mask & 3)) r(14, 0, 2, 2, rim);
  if (mask & 128 && !(mask & 9)) r(0, 0, 2, 2, rim);
  if (mask & 32 && !(mask & 6)) r(14, 14, 2, 2, rim);
  if (mask & 64 && !(mask & 12)) r(0, 14, 2, 2, rim);
  if (ore) for (const [x, y] of ORES) { r(x, y, 2, 2, ore); r(x, y, 1, 1, shade(ore, .5)); r(x + 1, y + 1, 1, 1, shade(ore, -.3)); if (gem) r(x + 1, y - 1, 1, 1, '#ffffff'); }
  if (kind === 'engraved') { const g = shade(c, .4); r(3, 8, 10, 1, g); r(3, 13, 10, 1, g); r(4 + v % 3, 9, 2, 4, g); r(9, 10, 3, 2, g); r(8, 9, 1, 1, g); }
});
// A parapet with notches. run: which neighbours carry it on (N1 E2 S4 W8).
export const parapet = (c, run) => sprite(`bt${c}${run}`, r => {
  const t = shade(c, .2), f = shade(c, -.16), d = shade(c, -.5), low = shade(c, -.3), tooth = (x, y, w, h) => { r(x, y, w, h, t); r(x, y, w, 1, shade(c, .42)); r(x + w - 1, y, 1, h, f); r(x, y + h, w, 2, d); };
  r(0, 0, 16, 16, shade(c, -.38)); r(0, 0, 16, 1, low); r(0, 0, 1, 16, low);
  const ns = run & 5, ew = run & 10;
  if (ns && !ew) { r(3, 0, 10, 16, low); tooth(3, 0, 10, 4); tooth(3, 8, 10, 4); return; }
  if (ew && !ns) { r(0, 3, 16, 10, low); tooth(0, 3, 5, 8); tooth(8, 3, 5, 8); return; }
  r(2, 2, 12, 12, low); tooth(2, 2, 12, 10);
});
export const slitMark = south => sprite(`sl${south}`, r => {
  if (south) { r(6, 7, 4, 8, 'rgba(0,0,0,.35)'); r(7, 7, 2, 8, '#120c10'); r(5, 10, 6, 1, '#120c10'); return; }
  r(6, 6, 4, 4, '#120c10'); r(7, 3, 2, 10, '#120c10');
});
export const shadow = m => sprite(`sh${m}`, r => {
  if (m & 1) { r(0, 0, 16, 2, 'rgba(0,0,0,.34)'); r(0, 2, 16, 2, 'rgba(0,0,0,.2)'); r(0, 4, 16, 1, 'rgba(0,0,0,.1)'); }
  if (m & 8) { r(0, 0, 1, 16, 'rgba(0,0,0,.28)'); r(1, 0, 1, 16, 'rgba(0,0,0,.14)'); }
  if (m & 2) r(15, 0, 1, 16, 'rgba(0,0,0,.16)');
});
export const water = (n, phase, deep) => sprite(`wa${n}${phase}${deep}`, (r, x) => {
  const c = deep ? '#2c5c98' : '#3a74a8', l = shade(c, .28);
  x.globalAlpha = Math.min(1, .42 + n * .085);
  r(0, 0, 16, 16, c);
  const L = [[[1, 3, 5], [9, 6, 5], [3, 11, 6], [12, 13, 3]], [[3, 2, 5], [11, 7, 4], [1, 9, 5], [7, 13, 5]]][phase];
  for (const [a, b, w] of L) { r(a, b, w, 1, l); r(a + 1, b + 1, w - 2, 1, shade(c, -.16)); }
});
export const ember = phase => sprite(`em${phase}`, r => { r(0, 0, 16, 16, '#6c180c'); const k = phase * 2; r(1 + k, 2, 7, 3, '#d8481c'); r(9 - k, 7, 6, 4, '#d8481c'); r(2, 10 + phase, 5, 3, '#d8481c'); r(3 + k, 3, 3, 1, '#ffc040'); r(11 - k, 8, 3, 1, '#ffd868'); r(3, 11 + phase, 2, 1, '#ffc040'); });
const trunk = '#5d4026', bark = '#7a5634';
const PLANT = {
  tree(r, c, v) { const l = shade(c, .25), d = shade(c, -.3); r(7, 11, 3, 5, trunk); r(7, 11, 1, 5, bark); r(6, 15, 5, 1, trunk); r(3, 2, 10, 9, c); r(1, 4, 14, 6, c); r(5, 0, 6, 2, c); r(1 + v % 2, 9, 13, 2, d); r(3, 2, 5, 3, l); r(2, 5, 3, 2, l); r(9, 6, 4, 2, d); r(10, 2, 2, 1, l); r(6, 7, 2, 1, l); r(4, 10, 2, 1, d); },
  pine(r, c) { const l = shade(c, .25), d = shade(c, -.3); r(7, 13, 2, 3, trunk); r(7, 0, 2, 2, c); r(5, 2, 6, 3, c); r(4, 5, 8, 3, c); r(2, 8, 12, 5, c); r(6, 2, 2, 1, l); r(5, 5, 3, 1, l); r(3, 8, 4, 1, l); r(8, 12, 6, 1, d); r(8, 7, 4, 1, d); r(5, 4, 6, 1, d); },
  bare(r) { r(7, 6, 2, 10, '#6d543c'); r(4, 3, 1, 4, '#6d543c'); r(5, 6, 3, 1, '#6d543c'); r(9, 5, 3, 1, '#6d543c'); r(11, 2, 1, 4, '#6d543c'); r(7, 2, 1, 5, '#6d543c'); r(3, 2, 2, 1, '#e8f0f8'); r(10, 1, 3, 1, '#e8f0f8'); r(2, 4, 2, 1, '#6d543c'); },
  willow(r, c, v) { const l = shade(c, .25), d = shade(c, -.3); r(7, 8, 3, 8, trunk); r(2, 1, 12, 6, c); r(1, 3, 14, 5, c); r(3, 1, 6, 2, l); for (let k = 1; k < 15; k += 2) r(k, 8, 1, 3 + ((k * 7 + v) % 5), k % 4 === 1 ? c : d); },
  fern(r, c) { const l = shade(c, .25), d = shade(c, -.3); r(7, 6, 2, 10, '#7a5444'); r(7, 8, 2, 1, '#4c3428'); r(7, 11, 2, 1, '#4c3428'); r(1, 4, 14, 2, c); r(0, 6, 4, 2, d); r(12, 6, 4, 2, d); r(3, 2, 4, 2, l); r(9, 2, 4, 2, l); r(6, 0, 4, 3, c); r(2, 3, 12, 1, l); },
  stalk(r) { r(7, 6, 3, 10, '#9fb0c8'); r(7, 6, 1, 10, '#d0dcec'); r(2, 3, 13, 4, '#4a78c0'); r(4, 1, 9, 3, '#6498e0'); r(5, 1, 3, 1, '#c0e0ff'); r(4, 4, 2, 2, '#d8f4ff'); r(9, 3, 2, 2, '#d8f4ff'); r(12, 5, 2, 1, '#d8f4ff'); },
  blood(r) { r(6, 7, 4, 9, '#d8c0b0'); r(6, 7, 1, 9, '#f0dccc'); r(1, 3, 14, 5, '#a83c4c'); r(3, 1, 10, 3, '#c04c5c'); r(4, 2, 2, 2, '#f8d8d0'); r(9, 4, 3, 2, '#f8d8d0'); r(1, 8, 14, 1, '#6c2430'); },
  bush(r, c, v, c2) { const l = shade(c, .25), d = shade(c, -.25); r(4, 7, 8, 7, c); r(3, 9, 10, 5, c); r(5, 7, 4, 3, l); r(3, 13, 10, 1, d); for (const [a, b] of [[5, 10], [9, 9], [8, 12], [11, 11], [4, 12]]) r(a, b, 1 + v % 2, 1 + v % 2, c2); },
  stalks(r, c, v, c2) { for (const a of [3, 6, 9, 12]) { r(a, 6 + (a + v) % 3, 1, 9, c); r(a - 1, 4 + (a + v) % 3, 2, 3, c2); } },
  caps(r, c, v, c2) { const S = '#d8d0dc'; r(7, 10, 2, 5, S); r(4, 7, 8, 3, c2); r(5, 6, 6, 1, shade(c2, .28)); r(6, 8, 1, 1, '#fff'); r(9, 7, 1, 1, '#fff'); r(3, 13, 1, 2, S); r(2, 12, 3, 1, c2); r(12, 12, 1, 3, S); r(11, 11, 3, 1, c2); },
  crop0(r, c) { for (const a of [3, 8, 13]) { r(a - 1, 12, 3, 1, '#3c2a1c'); r(a, 10, 1, 2, '#a8c070'); r(a, 5, 1, 1, '#a8c070'); r(a - 1, 6, 3, 1, '#3c2a1c'); } r(0, 0, 0, 0, c); },
  crop1(r, c) { for (const a of [3, 8, 13]) for (const b of [0, 7]) { r(a, 2 + b, 1, 5, '#88a058'); r(a - 1, 3 + b, 1, 1, c); r(a + 1, 1 + b, 1, 2, c); } },
  crop2(r, c) { for (const a of [3, 8, 13]) for (const b of [0, 7]) { r(a, 3 + b, 1, 5, '#88a058'); r(a - 1, 1 + b, 3, 3, c); r(a - 1, 1 + b, 1, 1, shade(c, .4)); } },
  tilled(r) { for (let k = 1; k < 16; k += 4) { r(0, k, 16, 2, 'rgba(0,0,0,.28)'); r(0, k + 2, 16, 1, 'rgba(255,255,255,.07)'); } },
  ramp(r, c) { const dd = shade(c, -.55); for (let k = 0; k < 5; k++) { r(0, 13 - k * 3, 16, 2, shade(c, -.14 + k * .09)); r(0, 15 - k * 3, 16, 1, shade(c, -.27 + k * .09)); } r(7, 4, 2, 1, dd); r(6, 5, 4, 1, dd); r(5, 6, 6, 1, dd); },
  stair(r, c) { r(1, 0, 14, 16, '#17131c'); r(2, 0, 2, 16, shade(c, -.2)); r(12, 0, 2, 16, shade(c, -.2)); for (let k = 0; k < 5; k++) { r(3, 1 + k * 3, 10, 1, shade(c, .3)); r(3, 2 + k * 3, 10, 1, shade(c, -.25)); } },
  track(r) { for (let k = 1; k < 16; k += 4) r(3, k, 10, 2, '#6b4a2e'); r(4, 0, 1, 16, '#a8b0bc'); r(11, 0, 1, 16, '#a8b0bc'); },
  web(r) { const w = 'rgba(230,225,250,.6)'; for (let k = 0; k < 16; k++) { r(k, k, 1, 1, w); r(15 - k, k, 1, 1, w); } r(8, 0, 1, 16, w); r(0, 8, 16, 1, w); r(4, 4, 8, 1, w); r(4, 11, 8, 1, w); r(4, 4, 1, 8, w); r(11, 4, 1, 8, w); },
  blood1(r) { const c = 'rgba(140,16,20,.6)'; r(4, 6, 5, 3, c); r(8, 10, 3, 2, c); r(3, 11, 2, 1, c); r(11, 5, 1, 1, c); r(6, 9, 4, 2, c); },
  carved(r) { const g = 'rgba(255,230,160,.45)'; r(3, 3, 10, 1, g); r(3, 12, 10, 1, g); r(3, 3, 1, 10, g); r(12, 3, 1, 10, g); r(6, 6, 4, 4, g); r(7, 7, 2, 2, 'rgba(0,0,0,.3)'); },
};
export const plant = (n, c = '#888888', v = 0, c2 = '#5868c0') => sprite(`p${n}${c}${v}${c2}`, r => PLANT[n](r, c, v, c2));
const LEAF = { oak: '#3f8a3c', birch: '#7cae48', ash: '#58984a', willow: '#6f8c48', pine: '#2f6b4a', ferntree: '#3c8c48' };
const AUTUMN = ['#c8702c', '#d89a34', '#a84c2c', '#b88030'];
// Which picture and leaf colour a tree has, by wood and season.
export function treeLook(wood, s, v) {
  if (wood === 'pine') return ['pine', s === 3 ? blend(LEAF.pine, '#d8e4ec', .35) : LEAF.pine];
  if (wood === 'lanternstalk') return ['stalk', LEAF.oak];
  if (wood === 'bloodcap') return ['blood', LEAF.oak];
  if (wood === 'ferntree') return ['fern', LEAF.ferntree];
  if (s === 3) return ['bare', LEAF.oak];
  const c = s === 2 ? AUTUMN[v % 4] : LEAF[wood] || LEAF.oak;
  return [wood === 'willow' ? 'willow' : 'tree', s === 0 && wood === 'birch' ? '#a4c868' : c];
}
