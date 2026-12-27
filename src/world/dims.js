// World dimensions. The world map comes in several sizes, so these are live bindings.
export const SIZES = {
  pocket: { n: 'Pocket', w: 48, h: 36 },
  small: { n: 'Small', w: 64, h: 48 },
  medium: { n: 'Medium', w: 96, h: 72 },
  large: { n: 'Large', w: 144, h: 108 },
  huge: { n: 'Huge', w: 192, h: 144 },
  vast: { n: 'Vast', w: 384, h: 288 }, // for a server with a hundred players
};
export let WW = 96;
export let WH = 72;
export let WN = WW * WH;
export function setDims(w, h) { WW = w; WH = h; WN = w * h; }
export const useWorld = w => setDims(w.ww, w.wh);

export const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
export const D4 = D8.slice(0, 4);
export const inWorld = (x, y) => x >= 0 && y >= 0 && x < WW && y < WH;
export const wx = i => i % WW;
export const wy = i => (i / WW) | 0;
export const wdist = (a, b) => Math.sqrt((wx(a) - wx(b)) ** 2 + (wy(a) - wy(b)) ** 2);

// Binary min-heap of indices, keyed by a number.
export class Heap {
  constructor() { this.i = []; this.k = []; }
  get size() { return this.i.length; }
  push(i, k) {
    const { i: I, k: K } = this;
    let c = I.length;
    I.push(i); K.push(k);
    while (c) {
      const p = (c - 1) >> 1;
      if (K[p] <= k) break;
      I[c] = I[p]; K[c] = K[p]; c = p;
    }
    I[c] = i; K[c] = k;
  }
  pop() {
    const { i: I, k: K } = this;
    const top = I[0], li = I.pop(), lk = K.pop(), n = I.length;
    if (!n) return top;
    let c = 0;
    for (;;) {
      let m = 2 * c + 1;
      if (m >= n) break;
      if (m + 1 < n && K[m + 1] < K[m]) m++;
      if (K[m] >= lk) break;
      I[c] = I[m]; K[c] = K[m]; c = m;
    }
    I[c] = li; K[c] = lk;
    return top;
  }
}
