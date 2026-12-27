// Marching over the world map. Every square can be crossed, and some take much longer than others.
import { Heap, wdist, useWorld, WW, WH } from '../world/dims.js';
import { BIOMES } from '../data/biomes.js';

const PACE = { sea: 9, lake: 9, mountain: 14, glacier: 12, marsh: 10, mangrove: 10, forest: 8, pine: 9, fernwood: 9, dunes: 7, desert: 7 };
// Beats that a host needs to cross a square. A beat is one second at the common speed.
export const paceOf = (w, sq) => (w.roadAt && w.roadAt[sq] ? 4 : PACE[w.biome[sq]] || 6) + (w.el[sq] > .56 && !BIOMES[w.biome[sq]].no ? 2 : 0);
export const crossing = (w, a, b) => Math.max(2, Math.round(paceOf(w, b) * (a % w.ww !== b % w.ww && Math.floor(a / w.ww) !== Math.floor(b / w.ww) ? 1.4 : 1)));
export function around(w, sq) {
  const x = sq % w.ww, y = Math.floor(sq / w.ww), l = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = y + dy; if ((dx || dy) && a >= 0 && b >= 0 && a < w.ww && b < w.wh) l.push(a + b * w.ww); }
  return l;
}
// The quickest way between two squares: the squares after the first, or [] when it is the same one.
export function route(w, a, b) {
  useWorld(w);
  const n = WW * WH, best = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), q = new Heap();
  best[a] = 0; q.push(a, 0);
  while (q.size) {
    const i = q.pop();
    if (i === b) break;
    const x = i % WW, y = (i / WW) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { // the same squares as in `around`, without a list for each of them
      const X = x + dx, Y = y + dy;
      if (!(dx || dy) || X < 0 || Y < 0 || X >= WW || Y >= WH) continue;
      const j = X + Y * WW, c = best[i] + Math.max(2, Math.round(paceOf(w, j) * (dx && dy ? 1.4 : 1)));
      if (c < best[j]) { best[j] = c; from[j] = i; q.push(j, c + wdist(j, b) * 4); }
    }
  }
  const p = [];
  for (let i = b; i !== a && i >= 0; i = from[i]) p.push(i);
  return p.reverse();
}
export const lengthOf = (w, at, path) => path.reduce((s, sq, k) => s + crossing(w, k ? path[k - 1] : at, sq), 0);
export const apart = (w, a, b) => { useWorld(w); return wdist(a, b); };
export const heading = (w, from, to) => [Math.sign(to % w.ww - from % w.ww), Math.sign(Math.floor(to / w.ww) - Math.floor(from / w.ww))];
export const validSquare = (w, sq) => Number.isInteger(sq) && sq >= 0 && sq < w.ww * w.wh;
