// Plans of whole buildings: towers, walls, keeps, abbeys and castles. Each plan is a pure function of its sizes.
// Level 0 stands on the ground. The front of every plan looks south, and turn moves it round by quarter turns.
// Parts: wall, floor, roof, stair, support, battlement, slit, and two for the ground. 'open' must be clear and level.
// 'yard' only loses its trees.
const FLAT = new Set(['floor', 'open']);
export class Plan {
  constructor(w, h) { this.w = w; this.h = h; this.c = new Map(); this.fit = new Map(); this.rooms = []; }
  key(x, y, k) { return x + y * 128 + k * 16384; }
  set(x, y, k, part) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) { if (part) this.c.set(this.key(x, y, k), part); else this.c.delete(this.key(x, y, k)); } }
  get(x, y, k) { return this.c.get(this.key(x, y, k)); }
  // Something to fit once the walls stand. It always gets a floor of its own.
  put(x, y, k, type) { this.fit.set(this.key(x, y, k), type); if (!FLAT.has(this.get(x, y, k))) this.set(x, y, k, 'floor'); }
  gap(x, y, k, type) { this.set(x, y, k, 'floor'); if (type) this.put(x, y, k, type); else this.fit.delete(this.key(x, y, k)); }
  box(x0, y0, x1, y1, k, edge, inside) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const rim = x === x0 || y === y0 || x === x1 || y === y1, p = rim ? edge : inside; if (p) this.set(x, y, k, p); }
  }
  // Walls round any outline, with something else inside it.
  shape(has, k, edge, inside) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (!has(x, y)) continue;
      let rim = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!has(x + dx, y + dy)) rim = true;
      const p = rim ? edge : inside;
      if (p) this.set(x, y, k, p);
    }
  }
  room(type, x0, y0, x1, y1, k = 0) { this.rooms.push({ type, x0, y0, x1, y1, k }); }
  each(f) { for (const [q, p] of this.c) f(q % 128, ((q / 128) | 0) % 128, (q / 16384) | 0, p); }
  eachFit(f) { for (const [q, t] of this.fit) f(q % 128, ((q / 128) | 0) % 128, (q / 16384) | 0, t); }
  paste(o, dx, dy) {
    for (const q of o.c.keys()) this.fit.delete(q + dx + dy * 128);
    o.each((x, y, k, p) => this.set(x + dx, y + dy, k, p));
    o.eachFit((x, y, k, t) => this.fit.set(this.key(x + dx, y + dy, k), t));
    for (const r of o.rooms) this.rooms.push({ ...r, x0: r.x0 + dx, x1: r.x1 + dx, y0: r.y0 + dy, y1: r.y1 + dy });
    return this;
  }
  turned(n) {
    let p = this;
    for (let q = 0; q < (n || 0) % 4; q++) {
      const s = p, o = new Plan(s.h, s.w), at = (x, y) => [s.h - 1 - y, x];
      s.each((x, y, k, t) => o.set(...at(x, y), k, t));
      s.eachFit((x, y, k, t) => o.fit.set(o.key(...at(x, y), k), t));
      for (const r of s.rooms) { const [a, b] = at(r.x0, r.y0), [c, d] = at(r.x1, r.y1); o.room(r.type, Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d), r.k); }
      p = o;
    }
    return p;
  }
  get top() { let t = 0; for (const q of this.c.keys()) t = Math.max(t, (q / 16384) | 0); return t; }
}
const lay = (k, pave) => (k || pave ? 'floor' : 'open');

function tower({ a = 5, f = 3, pave }) {
  const P = new Plan(a, a), e = a - 1, m = a >> 1;
  for (let k = 0; k < f; k++) {
    P.box(0, 0, e, e, k, 'wall', lay(k, pave));
    if (k) for (const [x, y] of [[m, 0], [m, e], [0, m], [e, m]]) P.set(x, y, k, 'slit');
    P.set(1, 1, k, 'stair');
  }
  P.box(0, 0, e, e, f, 'battlement', 'floor');
  P.set(1, 1, f, 'stair');
  P.gap(m, e, 0, 'door');
  P.put(e - 1, e - 1, f, 'banner');
  if (a > 5) P.put(e - 1, 1, 1, 'lantern');
  return P;
}
// A run of wall. Its outer face looks south, and the stair is on the safe side.
function curtain({ a = 15, f = 2 }) {
  const P = new Plan(a, 2);
  for (let k = 0; k < f; k++) P.box(0, 0, a - 1, 1, k, 'wall');
  for (let x = 0; x < a; x++) P.set(x, 1, f, 'battlement');
  for (let k = 0; k <= f; k++) { P.set(1, 0, k, 'stair'); if (a > 14) P.set(a - 2, 0, k, 'stair'); }
  return P;
}
function gatehouse({ f = 2, pave }) {
  const P = new Plan(13, 6);
  P.box(0, 0, 4, 5, 0, 'wall', lay(0, pave)); P.box(8, 0, 12, 5, 0, 'wall', lay(0, pave));
  for (let y = 0; y < 6; y++) for (let x = 5; x < 8; x++) P.set(x, y, 0, lay(0, pave));
  P.gap(4, 2, 0, 'door'); P.gap(8, 2, 0, 'door');
  for (let x = 5; x < 8; x++) P.put(x, 4, 0, 'portcullis');
  for (let k = 1; k < f; k++) {
    P.box(0, 0, 12, 5, k, 'wall', 'floor');
    for (const x of [2, 5, 7, 10]) P.set(x, 5, k, 'slit');
    P.set(0, 2, k, 'slit'); P.set(12, 2, k, 'slit');
  }
  P.box(0, 0, 12, 5, f, 'battlement', 'floor');
  for (let k = 0; k <= f; k++) { P.set(1, 1, k, 'stair'); P.set(11, 1, k, 'stair'); }
  P.put(6, 2, 1, 'lever');
  P.put(3, 4, f, 'banner'); P.put(9, 4, f, 'banner');
  return P;
}
function keep({ a = 13, f = 3, pave }) {
  const P = new Plan(a, a), e = a - 1, m = a >> 1;
  for (let k = 0; k < f; k++) {
    P.box(0, 0, e, e, k, 'wall', lay(k, pave));
    for (let q = 3; q < e - 1; q += 3) if (k) for (const [x, y] of [[q, 0], [q, e], [0, q], [e, q]]) P.set(x, y, k, 'slit');
    for (const x of [m - 3, m + 3]) for (const y of [m - 3, m + 3]) P.set(x, y, k, 'support');
    P.set(1, 1, k, 'stair'); P.set(e - 1, 1, k, 'stair');
  }
  P.box(0, 0, e, e, f, 'battlement', 'floor');
  P.set(1, 1, f, 'stair'); P.set(e - 1, 1, f, 'stair');
  P.gap(m, e, 0, 'door');
  for (const x of [m - 1, m, m + 1]) { P.put(x, m, 0, 'table'); P.put(x, m - 1, 0, 'chair'); P.put(x, m + 1, 0, 'chair'); }
  P.put(m - 2, e - 1, 0, 'banner'); P.put(m + 2, e - 1, 0, 'banner');
  P.put(1, e - 1, 0, 'lantern'); P.put(e - 1, e - 1, 0, 'lantern');
  P.put(m, m, f, 'banner');
  P.room('hall', 1, 1, e - 1, e - 1);
  return P;
}
function house({ a = 7, pave }) {
  const P = new Plan(a, 6), e = a - 1, m = a >> 1;
  P.box(0, 0, e, 5, 0, 'wall', lay(0, pave));
  P.box(0, 0, e, 5, 1, 'roof', 'roof');
  P.gap(m, 5, 0, 'door'); P.put(1, 1, 0, 'bed'); P.put(e - 1, 1, 0, 'bed'); P.put(m, 1, 0, 'chest');
  P.put(1, 4, 0, 'lantern'); P.put(e - 1, 4, 0, 'cabinet');
  return P;
}
function hall({ a = 15, b = 9, pave }) {
  const P = new Plan(a, b), e = a - 1, g = b - 1, m = a >> 1, n = b >> 1;
  for (let k = 0; k < 2; k++) {
    P.box(0, 0, e, g, k, 'wall', k ? null : lay(0, pave));
    for (let x = 3; x < e - 1; x += 4) if (x !== m) { P.set(x, 2, k, 'support'); P.set(x, g - 2, k, 'support'); }
  }
  for (let x = 2; x < e - 1; x += 3) { P.gap(x, 0, 1, 'pane'); P.gap(x, g, 1, 'pane'); }
  P.box(0, 0, e, g, 2, 'roof', 'roof');
  P.gap(m, g, 0, 'door');
  for (let x = 2; x < e - 1; x++) { P.put(x, n, 0, 'table'); if (x % 2) { P.put(x, n - 1, 0, 'chair'); P.put(x, n + 1, 0, 'chair'); } }
  P.put(1, 1, 0, 'lantern'); P.put(e - 1, 1, 0, 'lantern'); P.put(m - 2, g - 1, 0, 'banner'); P.put(m + 2, g - 1, 0, 'banner');
  P.room('hall', 1, 1, e - 1, g - 1);
  return P;
}
// A church in the shape of a cross: a round end for the altar, two arms, a long nave, and a tower over the door.
function church({ a = 27, f = 5, pave }) {
  const P = new Plan(15, a), t0 = a - 7, has = (x, y) => {
    if (y < 0 || y > t0 || x < 0 || x > 14) return false;
    if (y >= 7 && y <= 11) return true;
    return Math.abs(x - 7) <= Math.min(4, 2 + y);
  };
  P.shape(has, 0, 'wall', lay(0, pave)); P.shape(has, 1, 'wall', null); P.shape(has, 2, 'roof', 'roof');
  for (let y = 13; y < t0 - 1; y += 3) for (const x of [5, 9]) for (let k = 0; k < 2; k++) P.set(x, y, k, 'support');
  for (const y of [7, 11]) for (const x of [4, 10]) for (let k = 0; k < 2; k++) P.set(x, y, k, 'support');
  for (let y = 14; y < t0 - 1; y += 3) { P.gap(3, y, 1, 'pane'); P.gap(11, y, 1, 'pane'); }
  P.gap(7, 0, 1, 'pane'); P.gap(0, 9, 1, 'pane'); P.gap(14, 9, 1, 'pane'); P.gap(3, 4, 1, 'pane'); P.gap(11, 4, 1, 'pane');
  for (let k = 0; k < f; k++) {
    P.box(4, t0, 10, a - 1, k, 'wall', lay(k, pave));
    P.set(5, t0 + 1, k, 'stair');
    if (k) for (const [x, y] of [[4, t0 + 3], [10, t0 + 3], [7, a - 1]]) P.set(x, y, k, 'slit');
  }
  P.box(4, t0, 10, a - 1, f, 'battlement', 'floor');
  P.set(5, t0 + 1, f, 'stair');
  P.gap(7, t0, 0); P.gap(7, a - 1, 0, 'door'); P.gap(7, t0, 2, 'door');
  P.put(7, a - 4, f, 'bell');
  P.put(7, 2, 0, 'altar'); P.put(5, 3, 0, 'lantern'); P.put(9, 3, 0, 'lantern'); P.put(2, 9, 0, 'statue'); P.put(12, 9, 0, 'statue');
  P.put(4, 5, 0, 'banner'); P.put(10, 5, 0, 'banner');
  for (let y = 13; y < t0 - 1; y += 3) for (const x of [6, 8]) P.put(x, y + 1, 0, 'chair');
  P.room('temple', 4, 1, 10, t0 - 1);
  return P;
}
// A square garden with a covered walk all round it.
function cloister({ a = 15, pave }) {
  const P = new Plan(a, a), e = a - 1, m = a >> 1;
  P.box(3, 3, e - 3, e - 3, 0, 'yard', 'yard');
  for (let y = 0; y < a; y++) for (let x = 0; x < a; x++) {
    const d = Math.min(x, y, e - x, e - y);
    if (d === 0) P.set(x, y, 0, 'wall'); else if (d < 3) P.set(x, y, 0, lay(0, pave)); else if (d === 3 && (x + y) % 2 === 0 && x !== m && y !== m) P.set(x, y, 0, 'support');
    if (d < 4) P.set(x, y, 1, 'roof');
  }
  P.gap(m, e, 0, 'door'); P.gap(m, 0, 0, 'door');
  for (const [x, y] of [[1, 1], [e - 1, 1], [1, e - 1], [e - 1, e - 1]]) P.put(x, y, 0, 'lantern');
  P.put(m, m, 0, 'statue');
  return P;
}
// Small rooms on both sides of a passage.
function dorter({ a = 16, f = 2, pave }) {
  const P = new Plan(a, 9), e = a - 1, m = Math.floor(e / 3 / 2) * 3;
  for (let k = 0; k < f; k++) {
    P.box(0, 0, e, 8, k, 'wall', lay(k, pave));
    for (let x = 0; x <= e; x++) { P.set(x, 3, k, 'wall'); P.set(x, 5, k, 'wall'); }
    for (let x = 0; x < e; x += 3) for (const [y0, y1, wall, bed] of [[1, 2, 3, 1], [6, 7, 5, 7]]) {
      const foyer = !k && y0 === 6 && x === m;
      if (x) for (let y = y0; y <= y1; y++) P.set(x, y, k, 'wall');
      P.gap(x + 1, wall, k, foyer ? null : 'door');
      if (!foyer) { P.put(x + 2, bed, k, 'bed'); if (k) P.set(x + 2, bed === 1 ? 0 : 8, k, 'slit'); }
    }
    P.set(1, 4, k, 'stair'); P.set(e - 1, 4, k, 'stair');
  }
  P.gap(m + 1, 8, 0, 'door');
  P.box(0, 0, e, 8, f, 'roof', 'roof');
  return P;
}
function castle({ a = 33, f = 3, pave }) {
  const P = new Plan(a, a), e = a - 1, m = a >> 1, h = 2, k0 = a > 36 ? 15 : 13;
  P.box(3, 3, e - 3, e - 3, 0, 'yard', 'yard');
  for (let k = 0; k < h; k++) { P.box(1, 1, e - 1, e - 1, k, 'wall'); P.box(2, 2, e - 2, e - 2, k, 'wall'); }
  P.box(1, 1, e - 1, e - 1, h, 'battlement');
  for (const [x, y] of [[0, 0], [e - 4, 0], [0, e - 4], [e - 4, e - 4]]) {
    const t = tower({ a: 5, f: h + 1, pave }), east = x > 0, south = y > 0;
    t.set(2, 4, 0, 'wall'); t.fit.delete(t.key(2, 4, 0));
    const inX = east ? 0 : 4, inY = south ? 0 : 4;
    t.gap(2, inY, h, 'door'); t.gap(inX, 2, h, 'door'); // out onto the walls
    t.gap(east ? 1 : 3, inY, 0, 'door');
    P.paste(t, x, y);
  }
  const g = gatehouse({ f: h, pave }), gx = m - 6, gy = a - 6;
  for (const x of [0, 12]) g.set(x, 3, h, 'floor');
  P.paste(g, gx, gy);
  const q = keep({ a: k0, f, pave });
  P.paste(q, m - (k0 >> 1), 4);
  return P;
}
function abbey({ f = 5, pave }) {
  const P = new Plan(47, 31);
  P.box(0, 0, 46, 30, 0, 'yard', 'yard');
  P.paste(church({ a: 27, f, pave }), 0, 2);
  P.paste(cloister({ a: 15, pave }), 17, 1);
  P.paste(dorter({ a: 16, f: 2, pave }).turned(1), 36, 1);
  P.paste(hall({ a: 15, b: 9, pave }), 17, 20);
  return P;
}

// a, b: sizes the player can change, as [name, least, most, step, first]. f: storeys, as [least, most, first].
export const PLANS = {
  house: { n: 'Cottage', word: 'cottage', d: 'Four walls, a roof, a door and two beds. A good first building.', a: ['Width', 7, 11, 2, 7], make: house },
  tower: { n: 'Watchtower', word: 'tower', d: 'A tall tower. Archers can shoot from it on every side.', a: ['Width', 5, 9, 2, 5], f: [2, 6, 3], make: tower },
  curtain: { n: 'Castle wall', word: 'wall', d: 'A thick wall that your moles can walk on. The outer side faces south until you turn it.', a: ['Length', 7, 45, 2, 15], f: [1, 4, 2], make: curtain },
  gatehouse: { n: 'Gatehouse', word: 'gatehouse', d: 'Two towers with an iron gate between them. A lever upstairs opens and shuts the gate.', f: [2, 4, 2], make: gatehouse },
  keep: { n: 'Keep', word: 'keep', d: 'A strong stone house. It has a meeting hall below and empty floors above.', a: ['Width', 11, 19, 2, 13], f: [2, 6, 3], make: keep },
  hall: { n: 'Great hall', word: 'great hall', d: 'A meeting hall with glass windows, pillars and one long table.', a: ['Length', 11, 25, 2, 15], b: ['Depth', 9, 13, 2, 9], make: hall },
  church: { n: 'Abbey church', word: 'abbey church', d: 'A big stone temple with coloured glass, an altar and a bell tower.', a: ['Length', 24, 36, 3, 27], f: [3, 7, 5], fn: 'Tower', make: church },
  cloister: { n: 'Cloister', word: 'cloister', d: 'A quiet garden with a covered path all round it.', a: ['Width', 11, 21, 2, 15], make: cloister },
  dorter: { n: 'Dormitory', word: 'dormitory', d: 'Many small bedrooms, on both sides of a passage.', a: ['Length', 10, 28, 3, 16], f: [1, 3, 2], make: dorter },
  castle: { n: 'Castle', word: 'castle', d: 'A ring of walls with four towers, a gatehouse and a keep. It takes years to build.', a: ['Width', 29, 45, 2, 33], f: [2, 5, 3], fn: 'Keep', make: castle },
  abbey: { n: 'Abbey', word: 'abbey', d: 'A church, a cloister, a great hall and a dormitory, side by side. It takes years to build.', f: [3, 7, 5], fn: 'Tower', make: abbey },
};
export const firstSizes = k => { const p = PLANS[k]; return { a: p.a && p.a[4], b: p.b && p.b[4], f: p.f && p.f[2], turn: 0, pave: 1 }; };
let last = ['', null];
export function draft(k, o) { // the same plan is asked for many times while a finger moves
  const key = [k, o.a, o.b, o.f, o.turn, o.pave].join();
  if (last[0] !== key) last = [key, PLANS[k].make({ a: o.a, b: o.b, f: o.f, pave: o.pave }).turned(o.turn)];
  return last[1];
}
