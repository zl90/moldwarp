// A binary form of the game state that loses nothing: shared parts stay shared, and every number keeps each of its bits.
// Every machine that runs the same burrow must start from exactly the same state, so JSON will not do.
const TYPED = [Uint8Array, Uint16Array, Uint32Array, Int8Array, Int16Array, Int32Array, Float32Array, Float64Array];
const K = { undef: 0, nul: 1, yes: 2, no: 3, int: 4, neg: 5, num: 6, str: 7, strRef: 8, arr: 9, obj: 10, shape: 11, map: 12, set: 13, typed: 14, ref: 15, ext: 16, hole: 17 };
const enc = new TextEncoder(), dec = new TextDecoder();

class Writer {
  constructor(ext) { this.b = new Uint8Array(1 << 18); this.v = new DataView(this.b.buffer); this.n = 0; this.str = new Map(); this.seen = new Map(); this.shapes = new Map(); this.ext = ext; }
  room(n) {
    if (this.n + n <= this.b.length) return;
    let size = this.b.length;
    while (size < this.n + n) size *= 2;
    const b = new Uint8Array(size);
    b.set(this.b.subarray(0, this.n));
    this.b = b; this.v = new DataView(b.buffer);
  }
  byte(x) { this.room(1); this.b[this.n++] = x; }
  uint(x) { this.room(9); while (x > 127) { this.b[this.n++] = (x % 128) | 128; x = Math.floor(x / 128); } this.b[this.n++] = x; }
  text(s) {
    const k = this.str.get(s);
    if (k !== undefined) { this.byte(K.strRef); this.uint(k); return; }
    this.str.set(s, this.str.size);
    const a = enc.encode(s);
    this.byte(K.str); this.uint(a.length); this.room(a.length); this.b.set(a, this.n); this.n += a.length;
  }
  number(x) {
    if (Number.isSafeInteger(x) && !Object.is(x, -0)) { this.byte(x < 0 ? K.neg : K.int); this.uint(Math.abs(x)); return; }
    this.byte(K.num); this.room(8); this.v.setFloat64(this.n, x); this.n += 8;
  }
  any(x) {
    if (x === undefined) this.byte(K.undef);
    else if (x === null) this.byte(K.nul);
    else if (x === true) this.byte(K.yes);
    else if (x === false) this.byte(K.no);
    else if (typeof x === 'number') this.number(x);
    else if (typeof x === 'string') this.text(x);
    else if (typeof x === 'object') this.thing(x);
    else throw new Error(`A ${typeof x} cannot be packed.`);
  }
  thing(x) {
    const e = this.ext && this.ext.get(x);
    if (e !== undefined) { this.byte(K.ext); this.text(e); return; }
    const r = this.seen.get(x);
    if (r !== undefined) { this.byte(K.ref); this.uint(r); return; }
    this.seen.set(x, this.seen.size);
    if (Array.isArray(x)) { this.byte(K.arr); this.uint(x.length); for (let i = 0; i < x.length; i++) if (i in x) this.any(x[i]); else this.byte(K.hole); return; }
    if (x instanceof Map) { this.byte(K.map); this.uint(x.size); for (const [k, v] of x) { this.any(k); this.any(v); } return; }
    if (x instanceof Set) { this.byte(K.set); this.uint(x.size); for (const v of x) this.any(v); return; }
    if (ArrayBuffer.isView(x)) { this.array(x); return; }
    const keys = Object.keys(x), name = keys.join('\u0001'), s = this.shapes.get(name);
    if (s === undefined) { this.shapes.set(name, this.shapes.size); this.byte(K.obj); this.uint(keys.length); for (const k of keys) this.text(k); } else { this.byte(K.shape); this.uint(s); }
    for (const k of keys) this.any(x[k]);
  }
  array(x) {
    const t = TYPED.indexOf(x.constructor);
    if (t < 0) throw new Error('An unknown kind of array cannot be packed.');
    const a = new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
    this.byte(K.typed); this.byte(t); this.uint(a.length); this.room(a.length); this.b.set(a, this.n); this.n += a.length;
  }
}
class Reader {
  constructor(b, ext) { this.b = b; this.v = new DataView(b.buffer, b.byteOffset, b.byteLength); this.n = 0; this.str = []; this.seen = []; this.shapes = []; this.ext = ext; }
  uint() { let x = 0, m = 1, c; do { c = this.b[this.n++]; if (c === undefined) throw new Error('The data ends too soon.'); x += (c & 127) * m; m *= 128; } while (c & 128); return x; }
  bytes(n) { if (this.n + n > this.b.length) throw new Error('The data ends too soon.'); const a = this.b.subarray(this.n, this.n + n); this.n += n; return a; }
  any() {
    const k = this.b[this.n++];
    switch (k) {
      case K.undef: return undefined;
      case K.nul: return null;
      case K.yes: return true;
      case K.no: return false;
      case K.int: return this.uint();
      case K.neg: return -this.uint();
      case K.num: { const x = this.v.getFloat64(this.n); this.n += 8; return x; }
      case K.str: { const s = dec.decode(this.bytes(this.uint())); this.str.push(s); return s; }
      case K.strRef: return this.str[this.uint()];
      case K.ref: return this.seen[this.uint()];
      case K.ext: { const e = this.any(), o = this.ext && this.ext.get(e); if (o === undefined) throw new Error(`The world has no part named ${e}.`); return o; }
      default: return this.thing(k);
    }
  }
  thing(k) {
    if (k === K.arr) { const n = this.uint(), a = new Array(n); this.seen.push(a); for (let i = 0; i < n; i++) if (this.b[this.n] === K.hole) this.n++; else a[i] = this.any(); return a; }
    if (k === K.map) { const n = this.uint(), m = new Map(); this.seen.push(m); for (let i = 0; i < n; i++) { const key = this.any(); m.set(key, this.any()); } return m; }
    if (k === K.set) { const n = this.uint(), s = new Set(); this.seen.push(s); for (let i = 0; i < n; i++) s.add(this.any()); return s; }
    if (k === K.typed) { const T = TYPED[this.b[this.n++]], a = this.bytes(this.uint()), t = new T(a.slice().buffer); this.seen.push(t); return t; }
    if (k !== K.obj && k !== K.shape) throw new Error('The data is damaged.');
    const o = {};
    this.seen.push(o);
    let keys;
    if (k === K.obj) { const n = this.uint(); keys = []; for (let i = 0; i < n; i++) keys.push(this.any()); this.shapes.push(keys); } else keys = this.shapes[this.uint()];
    for (const key of keys) { if (key === '__proto__') throw new Error('The data is damaged.'); o[key] = this.any(); }
    return o;
  }
}
// ext: parts that the other side already has. For packing a Map from the part to its name, for unpacking the other way round.
export function pack(o, ext) { const w = new Writer(ext); w.any(o); return w.b.slice(0, w.n); }
export const unpack = (b, ext) => new Reader(b, ext).any();

// ---- one burrow, many machines ----
// The whole world is large and never changes in a realm, so it travels once. A burrow holds a thin view of it.
const OWN = ['events', 'relics', 'books', 'arts', 'beasts', 'sites'], CHANGES = new Set(['relics', 'beasts', 'sites']);
export function viewOf(base) {
  const w = { ...base };
  for (const k of OWN) w[k] = CHANGES.has(k) ? base[k].map(o => ({ ...o })) : [...base[k]];
  w.siteAt = Array.isArray(base.siteAt) ? [...base.siteAt] : { ...base.siteAt };
  return w;
}
export function namesOf(base) {
  const to = new Map(), from = new Map(), put = (o, n) => { if (o && typeof o === 'object' && !to.has(o)) { to.set(o, n); from.set(n, o); } };
  for (const k in base) put(base[k], k);
  for (const k of OWN) base[k].forEach((o, i) => { put(o, `${k}.${i}`); for (const q in o) put(o[q], `${k}.${i}.${q}`); });
  return { to, from };
}
// A short number that tells whether two copies of a burrow are still the same.
export function hashOf(G) {
  let h = 2166136261;
  const mix = x => { h = Math.imul(h ^ (x | 0), 16777619); h ^= h >>> 15; };
  mix(G.rng.s); mix(G.tick); mix(G.nid); mix(G.items.size); mix(G.buildings.size); mix(G.desig.size); mix(G.units.length); mix(G.bands.length);
  for (const u of G.units) { mix(u.id); mix(u.i); mix(Math.round(u.blood * 64)); mix(u.cd); mix(u.job ? u.job.type.length * 31 + (u.job.p || 0) : 0); }
  return h >>> 0;
}
