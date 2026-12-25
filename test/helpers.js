// Shared by the tests: a quick settlement, an open yard to build in, and checks on the whole state.
import assert from 'node:assert/strict';
import { W, H, L, N, T, F, M, itemName } from '../src/data.js';
import * as C from '../src/sim/core.js';
import * as S from '../src/sim/sim.js';
import { canPlace, placeBuilding, complete } from '../src/sim/build.js';
import { start } from './bot.js';

export const game = (seed = 5, kit = 'balanced') => { const G = start(seed, kit); G.peace = true; return G; };
export const run = (G, n) => { for (let i = 0; i < n && !G.over; i++) S.tick(G); return G; };
export const give = (G, t, m, n = 1, o = {}, i = G.start) => { const l = []; for (let k = 0; k < n; k++) l.push(C.addItem(G, t, m, i, o)); return l; };
export const rect = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
export const start3 = G => [C.X(G.start), C.Y(G.start), C.Z(G.start)];
export function yard(G, w = 40, h = 26) { // level the land about the cart, so that tests can build at will
  const [sx, sy, z] = start3(G), x0 = Math.max(3, Math.min(W - w - 3, sx - (w >> 1))), y0 = Math.max(3, Math.min(H - h - 3, sy - (h >> 1)));
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    for (let k = z; k < z + 6; k++) { const i = x + y * W + k * L; G.water[i] = 0; G.flag[i] &= ~(F.SOURCE | F.ICE); C.setTile(G, i, k === z ? T.FLOOR : T.AIR); G.seen[i] = 1; G.flag[i] |= F.OUTSIDE; }
    const u = x + y * W + (z - 1) * L;
    G.water[u] = 0; G.flag[u] &= ~F.SOURCE; C.setTile(G, u, T.WALL, M.granite);
  }
  G.compDirty = true;
  return { x0, y0, z, w, h };
}
export function build(G, type, x, y, z, o) {
  const p = canPlace(G, type, x, y, z, o && o.turn);
  assert.ok(p.tiles, `cannot place ${type}: ${p.why}`);
  const b = placeBuilding(G, type, x, y, z, o);
  complete(G, b);
  assert.ok(b.built || !G.buildings.has(b.id), `${type} is not built`);
  return b;
}
export function comfort(G) { for (const u of C.folk(G)) u.hu = u.th2 = u.ti = 0; }

export function check(G) { // what must hold at any moment
  for (const it of G.items.values()) {
    const n = itemName(it);
    assert.ok(!/undefined|NaN/.test(n), n);
    if (it.i >= 0) {
      assert.ok((G.itemsAt.get(it.i) || []).includes(it.id), `${n} is missing from the tile index`);
    } else { const u = G.unitById.get(it.res); assert.ok(it.held || (u && u.loot === it.id), `${n} is nowhere`); }
    assert.ok(G.byT.get(it.t) && G.byT.get(it.t).has(it), `${n} is missing from the type index`);
    if (it.res && it.res > 0) { const u = G.unitById.get(it.res), kept = [...G.held, ...G.taken.map(t => t.u), ...G.away.flatMap(m => m.men)].some(q => q.id === it.res); assert.ok(kept || (u && !u.gone), `${n} is reserved by nobody`); }
  }
  for (const [i, d] of G.desig) if (d.w) assert.equal(G.unitById.get(d.w)?.job?.d, i, 'a mark has a stale worker');
  for (const b of G.buildings.values()) {
    if (b.w) assert.equal(G.unitById.get(b.w)?.job?.b, b.id, `${b.type} has a stale worker`);
    for (const t of b.tiles) assert.equal(G.bAt[t], b.id, `${b.type} is missing from the tile index`);
  }
  for (const u of G.units) {
    if (u.gone) continue;
    assert.ok(Number.isInteger(u.i) && u.i >= 0 && u.i < N, `${u.name} is off the map`);
    assert.ok(Number.isFinite(u.blood) && Number.isFinite(u.pain || 0), `${u.name} has no health`);
    if (u.k === 'mole') { assert.ok(Number.isFinite(u.mood) && Number.isFinite(u.stress) && Number.isFinite(u.focus ?? 0), `${u.name} has no mood`); for (const k in u.need) assert.ok(Number.isFinite(u.need[k]), `${u.name}: ${k}`); for (const s in u.sk) assert.ok(Number.isFinite(u.sk[s]), `${u.name}: ${s}`); }
  }
  for (let i = 0; i < N; i++) if (G.water[i] > 7 || G.mag[i] > 7) assert.fail('a tile holds too much');
  for (const l of [...G.log, ...G.combat]) assert.ok(!/undefined|NaN|\[object/.test(l.txt), l.txt);
}
