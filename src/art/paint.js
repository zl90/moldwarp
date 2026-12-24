// Shared drawing helpers: colour maths, the sprite cache and pixel routines.
import { hash2 } from '../rng.js';
const shades = new Map();
export function shade(hex, f) {
  const key = hex + f;
  let v = shades.get(key);
  if (v) return v;
  const n = parseInt(hex.slice(1), 16), m = f < 0 ? 0 : 255, a = Math.abs(f);
  const mixc = c => Math.round(c + (m - c) * a);
  v = `#${((1 << 24) | (mixc(n >> 16) << 16) | (mixc((n >> 8) & 255) << 8) | mixc(n & 255)).toString(16).slice(1)}`;
  if (shades.size > 4000) shades.clear();
  shades.set(key, v);
  return v;
}
export function blend(a, b, f) {
  const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16);
  const m = sh => Math.round(((p >> sh) & 255) * (1 - f) + ((q >> sh) & 255) * f);
  return `#${((1 << 24) | (m(16) << 16) | (m(8) << 8) | m(0)).toString(16).slice(1)}`;
}
export function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
const cache = new Map();
// Draws a sprite once. fn receives r(x, y, w, h, colour) and the raw context.
export function sprite(key, fn, w = 16, h = w) {
  let c = cache.get(key);
  if (c) return c;
  c = canvas(w, h);
  const x = c.getContext('2d');
  fn((a, b, ww, hh, col) => { x.fillStyle = col; x.fillRect(a, b, ww, hh); }, x);
  if (cache.size > 6000) cache.clear();
  cache.set(key, c);
  return c;
}
// Scattered single pixels, stable for a given seed.
export function speck(r, seed, n, cols, x0 = 0, y0 = 0, w = 16, h = 16) {
  for (let k = 0; k < n; k++) r(x0 + ((hash2(k, seed, 1) * w) | 0), y0 + ((hash2(k, seed, 2) * h) | 0), 1, 1, cols[k % cols.length]);
}
