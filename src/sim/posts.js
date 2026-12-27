// Forts and lodges on the ground of a square. Each square has a level clearing, and what the owner of the land builds stands on it.
// The plan never changes, so everybody who knows how far the work has come draws the same walls.
import { W, L, T, M, MATS } from '../data.js';
import { rnd, ri } from '../rng.js';
import { Plan, PLANS } from './plans.js';
import { comps, setTile, addItem, delItem, fx, refreshWalk } from './core.js';
import { placeBuilding, complete } from './build.js';
import { go } from './jobs.js';
import { X, Y } from './path.js';

export const ROOM = { w: 34, h: 21 }; // the clearing, with a path round everything that stands on it
const GATE = 600; // how much one door of the gate can take
const EDGE = 3, GAP = 2, FORT = [19, 15];
// ---------- the plans ----------
// Two rows of wall with a walk behind the battlements, a turret on each corner, a gate with three doors, and a tower in the yard.
function fort() {
  const [w, h] = FORT, P = new Plan(w, h), e = w - 1, g = h - 1, m = e >> 1;
  P.box(0, 0, e, g, 0, 'wall'); P.box(1, 1, e - 1, g - 1, 0, 'wall');
  P.box(0, 0, e, g, 1, 'battlement'); P.box(1, 1, e - 1, g - 1, 1, 'floor');
  for (const x of [0, e - 2]) for (const y of [0, g - 2]) { P.box(x, y, x + 2, y + 2, 0, 'wall', 'wall'); P.box(x, y, x + 2, y + 2, 1, 'wall', 'wall'); P.box(x, y, x + 2, y + 2, 2, 'battlement', 'floor'); P.put(x + 1, y + 1, 2, 'banner'); }
  for (const [x, y] of [[m - 4, g - 1], [m + 4, g - 1], [1, 7], [e - 1, 7]]) { P.set(x, y, 0, 'stair'); P.set(x, y, 1, 'stair'); }
  for (let x = m - 1; x <= m + 1; x++) { P.set(x, g - 1, 0, 'floor'); P.put(x, g, 0, 'door'); }
  P.put(m - 2, g - 2, 0, 'lantern'); P.put(m + 2, g - 2, 0, 'lantern');
  P.paste(PLANS.tower.make({ a: 7, f: 2, pave: 1 }), m - 3, 2);
  for (const y of [3, 5]) P.put(m + 2, y, 0, 'bed');
  P.put(m - 2, 7, 0, 'table'); P.put(m - 1, 7, 0, 'chair');
  return P;
}
// A cottage for the people who work the land, and a store for what they bring in.
function lodge() {
  const P = new Plan(7, 13);
  P.paste(PLANS.house.make({ a: 7, pave: 1 }), 0, 0);
  P.box(0, 8, 6, 12, 0, 'wall', 'floor'); P.box(0, 8, 6, 12, 1, 'roof', 'roof');
  P.gap(3, 8, 0, 'door');
  for (const x of [1, 2, 4, 5]) P.put(x, 11, 0, 'chest');
  return P;
}
const PLAN = { fort: { P: fort(), dx: EDGE, dy: EDGE }, lodge: { P: lodge(), dx: EDGE + FORT[0] + GAP, dy: EDGE + 1 } };
const HEAP = { fort: [['block', 24], ['log', 10]], lodge: [['log', 15]] }, FITS = 99;
const ORDER = { stair: 0, floor: 1, roof: 1, wall: 2, support: 2, slit: 2, battlement: 3 }, WOOD = new Set(['door', 'table', 'chair', 'bed', 'chest', 'cabinet']);
// Every part of a building in the order in which it goes up, as [x, y, level, part]. The far side comes first, and the gate last.
function partsOf(k) {
  const o = PLAN[k];
  if (o.l) return o.l;
  const l = [], m = (o.P.w - 1) / 2;
  o.P.each((x, y, z, p) => { if (p in ORDER) l.push([x + o.dx, y + o.dy, z, p, (z * 8 + ORDER[p]) * 1000 + y * 10 + Math.round(m - Math.abs(x - m))]); });
  o.P.eachFit((x, y, z, p) => l.push([x + o.dx, y + o.dy, z, p, (FITS + (p === 'door' ? 1 : 0)) * 1000 + y]));
  o.l = l.sort((a, b) => a[4] - b[4] || a[0] - b[0]);
  return o.l;
}
export const sizeOf = k => partsOf(k).length;
// ---------- on the ground ----------
const tileAt = (G, x, y, z = 0) => { const c = G.field.clear; return c.x + x + (c.y + y) * W + (c.z + z) * L; };
export const gateOut = G => tileAt(G, EDGE + 9, EDGE + FORT[1]); // the ground just outside the gate
export const yardOf = G => tileAt(G, EDGE + 9, EDGE + FORT[1] - 3); // behind the gate
export const wallOf = G => tileAt(G, EDGE + 9, EDGE + FORT[1] - 2, 1); // over the gate
export const isUp = (G, k) => !!G.field && !!G.field.up && G.field.up[k] === sizeOf(k);
function stuffs(G) { // stone from under this very square, and wood from its trees
  const c = G.field.clear, mid = c.x + (ROOM.w >> 1) + (c.y + (ROOM.h >> 1)) * W;
  let i = mid + (c.z - 1) * L;
  while (i > 6 * L && MATS[G.mat[i]].k !== 'stone') i -= L;
  return { stone: MATS[G.mat[i]].k === 'stone' ? G.mat[i] : M.limestone, wood: G.field.wood || M.oak };
}
function clearGround(G) {
  for (let y = 0; y < ROOM.h; y++) for (let x = 0; x < ROOM.w; x++) { const i = tileAt(G, x, y); if (G.tile[i] === T.TREE || G.tile[i] === T.SHRUB) setTile(G, i, T.FLOOR); }
}
function set(G, k, [x, y, z, p], S) {
  const i = tileAt(G, x, y, z);
  if (p in ORDER) { complete(G, { id: 0, type: p, tiles: [i], m: p === 'roof' || k === 'lodge' ? S.wood : S.stone }); return true; }
  const b = placeBuilding(G, p, X(i), Y(i), G.field.clear.z + z);
  if (!b) return false;
  b.m = WOOD.has(p) ? S.wood : M.iron;
  if (p === 'banner') b.m = M.linen;
  complete(G, b);
  if (p === 'door' && k === 'fort') { b.hp = GATE; (G.field.gate = G.field.gate || []).push(b.id); }
  return true;
}
// Bring a building up to `d` parts of `n`. What stands already stays as it is.
export function raisePost(G, k, d, n) {
  const l = partsOf(k), up = G.field.up = G.field.up || {}, from = up[k] || 0, to = Math.min(l.length, Math.floor(l.length * d / n)), S = stuffs(G);
  if (up[k] === undefined) { clearGround(G); up[k] = 0; }
  for (let q = from; q < to; q++) set(G, k, l[q], S);
  up[k] = Math.max(from, to);
  heaps(G, k, 1 - up[k] / l.length, S);
  G.redraw = true;
}
function heaps(G, k, left, S) { // what is still to be built with lies beside the work, and gets less
  const own = G.field.heap = G.field.heap || {}, l = own[k] = own[k] || [];
  HEAP[k].forEach(([t, most], q) => {
    const n = Math.ceil(most * left), it = G.items.get(l[q]);
    if (it && n < 1) delItem(G, it); else if (it) it.n = n; else if (n > 0 && l[q] === undefined) l[q] = addItem(G, t, t === 'log' ? S.wood : S.stone, tileAt(G, k === 'fort' ? EDGE + 3 + q * 2 : ROOM.w - 1 - EDGE, ROOM.h - 2), { n }).id;
  });
}
// ---------- the gate ----------
export function bar(G) { for (const id of G.field.gate || []) { const b = G.buildings.get(id); if (b) { b.locked = true; refreshWalk(G, b.tiles[0]); } } G.compDirty = true; }
export const broken = G => (G.field.gate || []).some(id => !G.buildings.has(id));
// ---------- those who build ----------
export function labour(G, u, k) {
  const l = partsOf(k), n = (G.field.up || {})[k] || 0, t = G.tick;
  if (u.wait > t) {
    if (u.task !== undefined && t % 24 === u.id % 24) { u.lunge = t; u.face = u.task; fx(G, u.task, '*', '#e8dcc0', 5); }
    return;
  }
  if (u.spot === undefined) {
    const c = l[Math.min(l.length - 1, n + ri(G.rng, 0, 30))], cp = comps(G), o = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = tileAt(G, c[0] + dx, c[1] + dy); if (G.walk[j] === 1 && cp[j] === cp[u.i]) o.push(j); }
    u.task = tileAt(G, c[0], c[1]);
    if (!o.length) { u.wait = t + 40; u.task = undefined; return; }
    u.spot = o[Math.floor(rnd(G.rng) * o.length)];
  }
  if (go(G, u, [u.spot]) !== 0) { u.spot = undefined; u.wait = t + 50 + ri(G.rng, 0, 60); }
}
