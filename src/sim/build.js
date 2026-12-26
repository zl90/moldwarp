// Buildings: placing, finishing, taking down, levers, power and pumps.
import { W, H, D, L, N, T, F, MATS, BUILD, RECIPES, itemValue } from '../data.js';
import { near8, near4, X, Y, Z } from './path.js';

import { say, setTile, addItem, moveItem, release, refreshWalk, wake, sky, itemsOn, reveal, sound, fx, spotNear, floorBelow } from './core.js';
import { harm, crush } from './combat.js';
import { settle } from './cavein.js';
import { fluidOpen } from './fluid.js';
import { builts } from './match.js';
import { takeDown } from './tapestry.js';

const OPEN = [T.FLOOR, T.AIR, T.RAMP, T.SHRUB];
export const sizeOfB = (type, turn) => { const B = BUILD[type]; return turn && B.turn ? [B.h, B.w] : [B.w, B.h]; };
export function whyNot(G, type, i) {
  const B = BUILD[type], t = G.tile[i];
  if (!G.seen[i]) return 'Nobody has seen this place yet. Dig your way there first.';
  if (G.bAt[i]) return 'Something is already built here.';
  if (G.flag[i] & F.ICE) return 'You cannot build on ice.';
  if (B.cons) {
    if (type === 'floor' || type === 'roof') return layable(G, t, i);
    return OPEN.includes(t) ? '' : 'Something is in the way. Dig or chop it away first.';
  }
  if (t === T.AIR) return B.overAir || B.mach ? '' : 'There is no floor here. Build a floor first.';
  if (type === 'hatch' && t === T.STAIR) return '';
  if (type === 'well') return 'A well goes over a pit. Dig a pit here first.';
  if (t !== T.FLOOR && t !== T.SHRUB) return 'This needs a flat, empty floor.';
  return G.water[i] > 3 ? 'The water is too deep here.' : '';
}
function layable(G, t, i) { // a floor closes a gap, or goes on top of ground that has none yet
  if (t === T.AIR || t === T.RAMP) return '';
  if (t !== T.FLOOR && t !== T.SHRUB) return 'Something is in the way. Dig or chop it away first.';
  if (G.flag[i] & F.BUILT) return 'There is already a floor here.';
  return G.water[i] > 3 ? 'The water is too deep here.' : '';
}
export function footprint(type, x, y, z, turn) {
  const [w, h] = sizeOfB(type, turn), o = [];
  if (x < 1 || y < 1 || x + w > W - 1 || y + h > H - 1) return null;
  for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) o.push(x + a + (y + b) * W + z * L);
  return o;
}
export function canPlace(G, type, x, y, z, turn) {
  const tiles = footprint(type, x, y, z, turn);
  if (!tiles) return { why: 'This is too close to the edge of the map.' };
  for (const i of tiles) { const why = whyNot(G, type, i); if (why) return { why }; }
  const under = tiles.filter(i => G.tile[i] === T.AIR);
  if (type === 'drawbridge' && under.length === tiles.length && !near4(tiles[0]).concat(near4(tiles[tiles.length - 1])).some(j => G.walk[j])) return { why: 'One end of the bridge must touch solid ground.' };
  if (type === 'waterwheel' && !tiles.some(i => wetBy(G, i))) return { why: 'A water wheel needs water beside or below it.' };
  if (type === 'windmill' && !tiles.every(i => G.flag[i] & F.OUTSIDE)) return { why: 'A windmill needs open sky above it.' };
  return { tiles };
}
const wetBy = (G, i) => G.water[i - L] > 2 || near4(i).some(j => G.water[j] > 2 || (j >= L && G.tile[j] === T.AIR && G.water[j - L] > 2));
export function placeBuilding(G, type, x, y, z, o = {}) {
  const { tiles } = canPlace(G, type, x, y, z, o.turn);
  if (!tiles) return null;
  const b = { id: G.nid++, type, tiles, built: false, w: 0, wait: 0, orders: [], mat: o.mat || null, turn: o.turn ? 1 : 0 };
  if (['gate', 'portcullis', 'banner', 'lever', 'plate', 'drawbridge', 'spikes', 'stop', 'cog'].includes(type)) b.ch = o.ch || 0;
  if (type === 'gate' || type === 'portcullis') b.open = true;
  G.buildings.set(b.id, b);
  for (const i of tiles) { G.bAt[i] = b.id; G.desig.delete(i); }
  return b;
}
export const mid = b => b.tiles[b.tiles.length >> 1];
function shove(G, i) {
  const o = spotNear(G, i);
  if (o === undefined) return;
  for (const u of G.units) if (u.i === i && !u.gone) { u.i = u.from = o; u.path = null; }
  for (const it of itemsOn(G, i)) moveItem(G, it, o);
}
export function complete(G, b) {
  const B = BUILD[b.type], i = b.tiles[0];
  sound(G, 'build');
  if (B.cons) return raise(G, b, i);
  b.built = true;
  for (const t of b.tiles) { if (G.tile[t] === T.SHRUB) setTile(G, t, T.FLOOR); refreshWalk(G, t); }
  if (B.shop) {
    b.hot = B.hot && hotNear(G, mid(b)) ? 1 : 0;
    say(G, `${B.n} is ready.${b.hot ? ' It is close to lava, so it needs no fuel.' : ''}`, 0, mid(b));
  }
  if (B.mach) G.powerDirty = true;
  if (b.type === 'slab') honour(G, b);
  if (b.type === 'drawbridge' || b.type === 'hatch') G.compDirty = true;
  G.roomCache.clear();
  return true;
}
const SHAPE = { wall: T.WALL, support: T.WALL, floor: T.FLOOR, stair: T.STAIR, ramp: T.RAMP, road: T.FLOOR, track: T.FLOOR, battlement: T.FORT, slit: T.FORT, roof: T.FLOOR };
const EXTRA = { track: F.TRACK, slit: F.SMOOTH | F.SLIT, roof: F.ROOF };
const SOLID = new Set(['wall', 'support', 'battlement', 'slit']);
function raise(G, b, i) {
  G.buildings.delete(b.id);
  G.bAt[i] = 0;
  const solid = SOLID.has(b.type);
  if (solid) { shove(G, i); G.water[i] = 0; G.mag[i] = 0; }
  const old = G.tile[i];
  const keep = b.type === 'track' && (old === T.RAMP || old === T.STAIR);
  if (!keep) setTile(G, i, SHAPE[b.type], b.m);
  G.flag[i] = (G.flag[i] | F.BUILT | (EXTRA[b.type] || F.SMOOTH)) & ~(F.GRASS | F.MUD);
  if (solid && b.type !== 'battlement') cap(G, i + L, b.m);
  sky(G, i);
  reveal(G, i);
  G.redraw = true;
  G.roomCache.clear();
  G.stats.raised = (G.stats.raised || 0) + 1;
  if (b.type === 'ramp' && i + L < N && G.tile[i + L] === T.FLOOR && !G.bAt[i + L] && G.flag[i + L] & F.BUILT) setTile(G, i + L, T.AIR);
  return true;
}
// The top of a built wall is a floor of the same stuff.
function cap(G, i, m) {
  const b = i < N && G.bAt[i] ? G.buildings.get(G.bAt[i]) : null;
  if (i >= N || G.tile[i] !== T.AIR || G.water[i] || G.mag[i] || (b && b.built)) return;
  setTile(G, i, T.FLOOR, m);
  G.flag[i] |= F.CAP;
  G.seen[i] = 1;
}
// Pull down a built wall or floor.
export function unmake(G, i) {
  if (!(G.flag[i] & F.BUILT)) return;
  const m = G.mat[i], up = i + L, wall = G.tile[i] === T.WALL || G.tile[i] === T.FORT, under = i >= L ? i - L : i;
  const held = i < L || G.tile[under] === T.WALL || !!(G.flag[under] & F.SLIT), on = G.bAt[i] && G.buildings.get(G.bAt[i]);
  G.flag[i] &= ~(F.BUILT | F.SMOOTH | F.TRACK);
  if (on && !held) removeBuilding(G, on, true);
  setTile(G, i, held ? T.FLOOR : T.AIR);
  if (held && G.flag[under] & F.BUILT) { G.mat[i] = G.mat[under]; G.flag[i] |= F.CAP; }
  if (up < N && G.flag[up] & F.CAP && !G.bAt[up]) setTile(G, up, T.AIR);
  addItem(G, MATS[m].k === 'wood' ? 'log' : 'block', m, i);
  G.roomCache.clear();
  if (wall || G.tile[i] === T.AIR) settle(G, i, crush);
  sky(G, i);
}
function hotNear(G, i) {
  const x = X(i), y = Y(i), z = Z(i);
  for (let dz = -1; dz <= 1; dz++) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const a = x + dx, b = y + dy, c = z + dz;
    if (a < 0 || b < 0 || c < 0 || a >= W || b >= H || c >= D) continue;
    const j = a + b * W + c * L;
    if (G.tile[j] === T.EMBER || G.mag[j] > 3) return true;
  }
  return false;
}
export function removeBuilding(G, b, give) {
  for (const u of G.units) { if (u.job && u.job.b === b.id) release(G, u); if (u.bed === b.id) u.bed = 0; if (u.office === b.id) u.office = 0; }
  if (give && b.used) for (const o of b.used) addItem(G, o.t, o.m, b.tiles[0], { q: o.q, name: o.name, desc: o.desc, val: o.val, n: o.n || 1 });
  if (b.holds) freeCage(G, b);
  unshow(G, b);
  if (b.panels) takeDown(G, b);
  for (const id of b.books || []) { const it = G.items.get(id); if (it) { it.held = 0; it.res = 0; moveItem(G, it, b.tiles[0]); } }
  G.buildings.delete(b.id);
  for (const i of b.tiles) {
    G.bAt[i] = 0;
    refreshWalk(G, i);
    wake(G, i);
    if (G.tile[i] === T.AIR) for (const it of itemsOn(G, i)) moveItem(G, it, floorBelow(G, i));
  }
  G.powerDirty = true; G.compDirty = true;
  G.roomCache.clear();
}
export function unshow(G, b) { // take a thing off its pedestal
  const it = b.show && G.items.get(b.show);
  b.show = 0;
  if (it) { it.res = 0; it.held = 0; moveItem(G, it, b.tiles[0]); }
}
// A memorial slab names one of the dead. That is enough to let them rest.
export const unrested = G => G.dead.filter(d => !d.rest).sort((a, b) => (b.ghost || 0) - (a.ghost || 0));
export function honour(G, b, d = unrested(G)[0]) {
  if (!d) return;
  b.who = d.n; b.uid = d.id; d.rest = 1;
  for (const g of G.units) if (g.k === 'ghost' && g.of === d.id) g.gone = true;
  say(G, `A memorial slab now honours ${d.n}, who can rest in peace.`, 0, b.tiles[0]);
}
export function freeCage(G, b) {
  const u = G.held.find(q => q.id === b.holds);
  b.holds = 0;
  if (!u) return;
  G.held.splice(G.held.indexOf(u), 1);
  u.i = u.from = spotNear(G, b.tiles[0]) ?? b.tiles[0];
  G.units.push(u);
  G.unitById.set(u.id, u);
}
// Turn everything on a channel. Levers and plates both come here.
export function signal(G, ch, from, loud = true) {
  let n = 0;
  for (const g of [...G.buildings.values()]) {
    if (!g.built || g.ch !== ch) continue;
    if (g.type === 'gate' || g.type === 'portcullis') g.open = !g.open;
    else if (g.type === 'drawbridge') lift(G, g);
    else if (g.type === 'cog') { g.off = !g.off; G.powerDirty = true; } else if (g.type === 'spikes') { spring(G, g); n++; continue; } else continue;
    n++;
    for (const i of g.tiles) { refreshWalk(G, i); wake(G, i); }
    if ((g.type === 'gate' || g.type === 'portcullis') && !g.open) shove(G, g.tiles[0]);
    G.compDirty = true;
  }
  sound(G, 'gate');
  if (loud) say(G, n ? `A lever was pulled, and it worked ${n} thing${n > 1 ? 's' : ''}.` : 'A lever was pulled, but nothing else has its channel colour.', 0, from.tiles[0]);
}
function lift(G, b) {
  b.up = !b.up;
  for (const u of [...G.units]) {
    if (u.gone || !b.tiles.includes(u.i)) continue;
    if (b.up) { const o = near8(b.tiles[0]).find(j => G.walk[j] === 1 && !b.tiles.includes(j)); harm(G, u, 14, 'was thrown off a rising bridge'); if (o !== undefined && G.tile[u.i] !== T.AIR) u.i = u.from = o; }
  }
}
function spring(G, b) {
  b.upAt = G.tick;
  fx(G, b.tiles[0], '↑', '#e0e8f0', 14);
  const s = b.used && b.used[0], edge = s ? MATS[s.m].edge || .6 : 1;
  for (const u of [...G.units]) if (!u.gone && u.i === b.tiles[0]) harm(G, u, 12 * edge, 'was stabbed by spikes', 'pierce');
}
export const doorAt = (G, i) => { const b = G.bAt[i] ? G.buildings.get(G.bAt[i]) : null; return b && b.built ? b : null; };

// ---- power ----
const SUPPLY = { waterwheel: 100, windmill: 40 }, LOAD = { axle: 1, cog: 5, millstone: 10, pump: 10, waterwheel: 0, windmill: 0 };
export function powerGrid(G) {
  const seen = new Set(), M1 = [...G.buildings.values()].filter(b => b.built && BUILD[b.type].mach);
  for (const s of M1) {
    if (seen.has(s.id)) continue;
    const net = [], st = [s];
    seen.add(s.id);
    while (st.length) {
      const b = st.pop();
      net.push(b);
      if (b.type === 'cog' && b.off) continue;
      const nb = new Set();
      for (const i of b.tiles) { for (const j of near4(i)) nb.add(j); if (b.type === 'cog' || b.type === 'windmill') { nb.add(i - L); if (i + L < N) nb.add(i + L); } else { const up = doorAt(G, i + L), dn = doorAt(G, i - L); if (up && up.type === 'cog') nb.add(i + L); if (dn && dn.type === 'cog') nb.add(i - L); } }
      for (const j of nb) { const o = doorAt(G, j); if (o && BUILD[o.type].mach && !seen.has(o.id)) { seen.add(o.id); st.push(o); } }
    }
    let make = 0, use = 0;
    for (const b of net) { use += LOAD[b.type]; if (SUPPLY[b.type] && turning(G, b)) make += SUPPLY[b.type]; }
    for (const b of net) { b.on = make >= use && make > 0; b.net = [make, use]; }
  }
  G.powerDirty = false;
}
const turning = (G, b) => (b.type === 'windmill' ? G.wind > .15 : b.tiles.some(i => wetBy(G, i)) && G.weather.k !== 'frozen');
export function machines(G) {
  if (G.powerDirty || G.tick % 100 === 0) powerGrid(G);
  if (G.tick % 4 === 0) for (const b of builts(G, 'pump')) if (b.on || b.pushed > G.tick) pump(G, b);
}
function pump(G, b) {
  const i = b.tiles[0];
  for (const j of near4(i)) {
    const lo = j - L, out = 2 * i - j;
    if (lo < 0 || G.tile[j] !== T.AIR || !fluidOpen(G, out) || G.tile[out] === T.AIR && G.tile[out - L] === T.AIR && out === j) continue;
    const hot = G.tile[lo] === T.EMBER || G.mag[lo] > 0, w = hot ? G.mag : G.water, src = G.tile[lo] === T.EMBER || G.flag[lo] & F.SOURCE;
    if (!src && w[lo] < 1) continue;
    if (w[out] >= 7) continue;
    const n = Math.min(3, 7 - w[out], src ? 7 : w[lo]);
    w[out] += n;
    if (!src) { w[lo] -= n; wake(G, lo); refreshWalk(G, lo); }
    if (G.tile[lo] !== T.EMBER) wake(G, lo);
    (hot ? G.activeM : G.active).add(out);
    refreshWalk(G, out);
    return;
  }
}
// ---- rooms ----
export function roomValue(G, i) {
  const c = G.roomCache.get(i);
  if (c && G.tick - c.t < 400) return c.v;
  const q = [i], s = new Set(q), bs = new Set();
  let v = 0, big = false;
  while (q.length) {
    const k = q.pop();
    if (s.size > 220) { big = true; break; }
    if (G.flag[k] & F.ENGRAVED) v += 10; else if (G.flag[k] & F.SMOOTH) v += 2;
    if (G.tile[k] === T.FLOOR) v += (MATS[G.mat[k]].v || 0) * .5;
    const b = doorAt(G, k);
    if (b) {
      if (b.type === 'pane' && !bs.has(b.id)) { bs.add(b.id); v += 25 + (b.v || 0); }
      if (['door', 'gate', 'hatch', 'pane', 'portcullis'].includes(b.type)) continue;
      if (!bs.has(b.id)) { bs.add(b.id); v += Math.min(400, b.v || 1); if (b.show) { const it = G.items.get(b.show); if (it) v += Math.min(1500, itemValue(it) / 4); } }
    }
    if (G.tile[k] === T.STAIR || G.tile[k] === T.RAMP) continue;
    for (const j of near4(k)) {
      if (s.has(j)) continue;
      s.add(j);
      if (G.tile[j] === T.WALL || G.tile[j] === T.FORT) v += wallValue(G, j); else q.push(j);
    }
  }
  if (big || G.flag[i] & F.OUTSIDE) v = Math.min(v, 60) * .3;
  v = Math.round(v);
  if (!G.looking) G.roomCache.set(i, { t: G.tick, v });
  return v;
}
function wallValue(G, j) {
  if (G.flag[j] & F.ENGRAVED) return 6;
  return G.flag[j] & F.SMOOTH ? 1 : 0;
}
const WORDS = [[1500, 'a legendary room'], [600, 'a grand room'], [250, 'a splendid room'], [100, 'a nice room'], [30, 'a decent room'], [0, 'a plain room']];
export const roomWord = v => WORDS.find(w => v >= w[0])[1];
export function addOrder(G, b, r, mode, n, mat) {
  const o = { id: G.nid++, r, mode, n: n || 1, mat: mat || null, wait: 0 };
  b.orders.push(o);
  return o;
}
export const recipesFor = type => Object.values(RECIPES).filter(r => r.shop === type);
