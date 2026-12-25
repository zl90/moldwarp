// Small seeded RNG (mulberry32). State lives in an object so it can be saved.
export function makeRng(seed) { return { s: seed >>> 0 }; }
export function rnd(r) {
  r.s = (r.s + 0x6D2B79F5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const ri = (r, a, b) => a + Math.floor(rnd(r) * (b - a + 1));
export const pick = (r, arr) => arr[Math.floor(rnd(r) * arr.length)];
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function hash2(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const sm = t => t * t * (3 - 2 * t);
export function noise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export const fbm = (x, y, s) => noise(x, y, s) * .55 + noise(x * 2.1, y * 2.1, s + 7) * .3 + noise(x * 4.3, y * 4.3, s + 13) * .15;

// Browsers round Math.cbrt, Math.log2 and Math.hypot differently in the last digit. Players in one battle must get the same
// result on every device, so the simulation uses these. They need only operations that are exact everywhere.
export function cbrt(x) {
  if (!(x > 0)) return 0;
  let y = Math.max(1, x);
  for (;;) { const n = (2 * y + x / (y * y)) / 3; if (n >= y) return y; y = n; }
}
export function log2(x) {
  if (!(x > 0)) return -Infinity;
  if (x === Infinity) return x;
  let n = 0, bit = .5;
  while (x >= 2) { x /= 2; n++; }
  while (x < 1) { x *= 2; n--; }
  for (; bit > 1e-13; bit /= 2) { x *= x; if (x >= 2) { x /= 2; n += bit; } }
  return n;
}
export const hypot = (a, b) => Math.sqrt(a * a + b * b);
