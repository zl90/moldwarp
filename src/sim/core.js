// Game state container and low-level changes: tiles, items, units, the log.
import { W, H, D, L, N, T, F, M, UNITS, TPD, DPS, DPY, SEASONS, itemName } from '../data.js';
import { calcWalk, calcComp, steps, near8, near4, X, Y, Z } from './path.js';
export const SPECIAL = {}; // jobs that run themselves, filled in by the other modules

export const day = G => Math.floor(G.tick / TPD);
export const season = G => Math.floor(day(G) / DPS) % 4;
export const year = G => Math.floor(day(G) / DPY);
export const worldYear = G => G.y0 + year(G);
export const dateStr = G => `${day(G) % DPS + 1} ${SEASONS[season(G)]}, ${worldYear(G)}`;
export const hour = G => (G.tick % TPD) / TPD * 24;

// Fields rebuilt after loading and never saved.
export const RUNTIME = ['walk', 'comp', 'bAt', 'zAt', 'itemsAt', 'byT', 'active', 'activeM', 'unitById', 'fx', 'lastComp', 'loose', 'compDirty', 'compN', 'onAlert', 'onSound', 'incoming', 'roomCache', 'shore', 'shoreDirty', 'foes', 'wantSave', 'paused', 'zset', 'redraw', 'power', 'powerDirty', 'folkCache', 'stockN', 'shots', 'looking'];
export function initRuntime(G) {
  Object.assign(G, {
    walk: new Uint8Array(N), comp: new Int32Array(N), bAt: new Int32Array(N), zAt: new Int32Array(N), itemsAt: new Map(), byT: new Map(), active: new Set(), activeM: new Set(), unitById: new Map(), fx: [], lastComp: -99, loose: [],
    incoming: new Map(), roomCache: new Map(), shore: [], shoreDirty: true, foes: [], zset: new Map(), redraw: true, powerDirty: true, folkCache: null, shots: [],
  });
  for (const b of G.buildings.values()) for (const i of b.tiles) G.bAt[i] = b.id;
  for (const z of G.zones) indexZone(G, z);
  for (let i = 0; i < N; i++) {
    G.walk[i] = calcWalk(G, i);
    if (G.water[i] && !(G.flag[i] & F.SOURCE)) G.active.add(i);
    if (G.mag[i]) G.activeM.add(i);
  }
  for (const it of G.items.values()) { indexType(G, it); if (it.i >= 0) idxAdd(G, it); }
  for (const u of G.units) G.unitById.set(u.id, u);
  calcComp(G);
}
export function strip(G) {
  const o = {}, skip = new Set(RUNTIME);
  for (const k in G) if (!skip.has(k) && typeof G[k] !== 'function') o[k] = G[k];
  return o;
}
// The tales that a burrow may live through, and its great works. Older saves lack some of these.
export const newTales = () => ({ feasts: [], riddle: null, blades: 0, lord: null, coming: [], pacts: null, works: [], bands: [], sides: {}, deeds: [], assault: null });
// An empty burrow or battlefield, for its maker to fill.
export const blank = o => ({
  v: 2, id: '', name: '', nid: 1, units: [], items: new Map(), buildings: new Map(), zones: [], desig: new Map(), farm: new Map(), engr: new Map(), warned: new Set(), wells: new Set(), seeps: [], log: [], combat: [], dead: [], held: [], away: [], taken: [], crimes: [], squads: [], work: [], petitions: [], promises: [], refused: {}, mandates: [], offices: {}, asks: {},
  found: {}, made: {}, stats: { dug: 0, made: 0, deaths: 0, slain: 0, crops: 0, trades: 0, migrants: 0 }, alarm: false, caravan: null, raid: null, feast: null, over: false, speed: 1, hearts: 0, caves: 0, ...newTales(), goals: {}, weather: { k: 'clear', wet: false, cold: .5 }, wind: .3, cap: 120, wealth: 0, ...o,
});
export function revive(o) {
  const n = newTales();
  const old = o.works === undefined; // before version 2.4 a roof gave no shelter
  for (const k in n) if (o[k] === undefined) o[k] = n[k];
  if (old) for (let i = 0; i < N; i++) if (o.flag[i] & F.BUILT) sky(o, i);
  initRuntime(o);
  return o;
}

// ---- zones ----
export function indexZone(G, z) {
  G.zset.set(z.id, new Set(z.tiles));
  if (z.type === 'stock' || z.type === 'farm') for (const i of z.tiles) G.zAt[i] = z.id;
}
export const inZone = (G, z, i) => G.zset.get(z.id).has(i);
export const zonesOf = (G, type) => G.zones.filter(z => z.type === type);
export const zoneAt = (G, i, type) => G.zones.find(z => z.type === type && inZone(G, z, i));

// ---- item indexes ----
function indexType(G, it) { let s = G.byT.get(it.t); if (!s) G.byT.set(it.t, s = new Set()); s.add(it); }
export const ofType = (G, t) => G.byT.get(t) || [];
function idxAdd(G, it) { const a = G.itemsAt.get(it.i); if (a) a.push(it.id); else G.itemsAt.set(it.i, [it.id]); }
function idxDel(G, it) {
  const a = G.itemsAt.get(it.i);
  if (!a) return;
  const k = a.indexOf(it.id);
  if (k >= 0) a.splice(k, 1);
  if (!a.length) G.itemsAt.delete(it.i);
}
export const itemsOn = (G, i) => (G.itemsAt.get(i) || []).map(id => G.items.get(id));

// ---- walkability ----
export function comps(G) {
  if (G.looking) return G.comp; // the interface only looks, and leaves the count to the next tick
  if (G.compDirty && G.tick - G.lastComp >= 5) { calcComp(G); G.lastComp = G.tick; }
  return G.comp;
}
// Folk gather where they first arrived. If a wall stands there now, they gather on the nearest ground most of them can reach.
export function meeting(G) {
  if (G.walk[G.start] === 1) return G.start;
  if (G.meet >= 0 && G.walk[G.meet] === 1) return G.meet;
  const c = comps(G), n = {};
  for (const u of folk(G)) n[c[u.i]] = (n[c[u.i]] || 0) + 1;
  const main = +Object.keys(n).sort((a, b) => n[b] - n[a])[0], x = X(G.start), y = Y(G.start);
  let best = G.start, near = 1e9;
  for (let k = 0; main && k < W * H; k++) {
    const i = k + G.surf[k] * L, d = Math.max(Math.abs(X(k) - x), Math.abs(Y(k) - y));
    if (d < near && G.walk[i] === 1 && c[i] === main) { best = i; near = d; }
  }
  if (!G.looking) G.meet = best;
  return best;
}
export const reach = (G, a, b) => { const c = comps(G); return c[a] === c[b] && c[a] > 0; };
export function refreshWalk(G, i) {
  const o = G.walk[i], n = G.walk[i] = calcWalk(G, i);
  if (o === n) return;
  // A new floor that touches only one region can join it without a full recount.
  if (n === 1 && !G.compDirty && G.tile[i] === T.FLOOR) {
    const b = steps(G, i, 1), m = b[39];
    let c = 0, same = true;
    for (let k = 0; k < m; k++) { const v = G.comp[b[k]]; if (!c) c = v; else if (v !== c) same = false; }
    if (c && same) { G.comp[i] = c; return; }
  }
  G.compDirty = true;
}
export function setTile(G, i, t, m) {
  G.tile[i] = t;
  G.flag[i] &= ~(F.CAP | F.SLIT | F.ROOF);
  if (m !== undefined) G.mat[i] = m;
  if (t !== T.FLOOR) G.flag[i] &= ~(F.SMOOTH | F.ENGRAVED | F.GRASS | F.TRACK);
  refreshWalk(G, i);
  if (t === T.AIR || t === T.RAMP || t === T.STAIR) G.compDirty = true;
  wake(G, i);
  G.shoreDirty = true;
  if (t === T.AIR) dropAll(G, i);
}
// Which tiles of a column lie open to the sky, from the top down to the old surface.
const covers = (G, i) => { const t = G.tile[i]; return t === T.WALL || t === T.FLOOR || t === T.STAIR || t === T.RAMP || (t === T.FORT && !!(G.flag[i] & F.SLIT)); };
export function sky(G, i) {
  const c = i % L;
  let open = true;
  for (let j = c + (D - 1) * L; j >= c + G.surf[c] * L; j -= L) {
    if (open) G.flag[j] |= F.OUTSIDE; else G.flag[j] &= ~F.OUTSIDE;
    if (covers(G, j)) open = false;
  }
}
export function wake(G, i) {
  const touch = j => { if (G.water[j]) G.active.add(j); if (G.mag[j] || G.tile[j] === T.EMBER) G.activeM.add(j); };
  for (const j of near4(i)) touch(j);
  touch(i);
  if (i + L < N) touch(i + L);
  if (i >= L) touch(i - L);
}
const holds = (G, i) => G.tile[i] !== T.AIR || G.walk[i] > 0;
export function floorBelow(G, i) { while (i >= L && !holds(G, i)) i -= L; return i; }
export function dropAll(G, i) {
  const to = floorBelow(G, i);
  if (to !== i) for (const it of itemsOn(G, i)) moveItem(G, it, to);
}
// Uncovers everything connected to i. Returns how many open tiles were new.
export function reveal(G, i) {
  const st = [i];
  let found = 0;
  while (st.length) {
    const c = st.pop(), t = G.tile[c], nb = near8(c);
    G.seen[c] = 1;
    if ((t === T.STAIR || t === T.RAMP || t === T.AIR) && c + L < N && G.tile[c + L] !== T.WALL) nb.push(c + L);
    if ((t === T.STAIR || t === T.AIR) && c >= L) nb.push(c - L);
    if (t !== T.WALL && c + L < N && G.tile[c + L] === T.AIR) nb.push(c + L);
    for (const j of nb) {
      if (G.seen[j]) continue;
      G.seen[j] = 1;
      if (G.tile[j] !== T.WALL) { st.push(j); found++; }
    }
  }
  return found;
}

// ---- items ----
export function addItem(G, t, m, i, o = {}) {
  const it = { id: G.nid++, t, m: typeof m === 'string' ? M[m] : m || 0, i, n: 1, q: 0, res: 0, ...o };
  G.items.set(it.id, it);
  indexType(G, it);
  if (i >= 0) { it.i = floorBelow(G, i); idxAdd(G, it); }
  return it;
}
export function moveItem(G, it, i) {
  if (it.i >= 0) idxDel(G, it);
  it.i = i;
  if (i >= 0) { it.i = floorBelow(G, i); idxAdd(G, it); }
}
export function delItem(G, it) {
  if (it.i >= 0) idxDel(G, it);
  G.items.delete(it.id);
  const s = G.byT.get(it.t);
  if (s) s.delete(it);
}
// Takes one from a stack. The rest stays, unreserved, at tile i.
export function takeOne(G, it, i) {
  if (it.n > 1) { it.n--; it.res = 0; it.held = 0; moveItem(G, it, i); return; }
  const bm = it.bm;
  delItem(G, it);
  if (it.t === 'drink') addItem(G, 'barrel', bm || M.oak, i);
}
export const free = it => !it.res && !it.forbid && it.i >= 0;

// ---- log ----
export function say(G, txt, lvl = 0, i = -1, k = 'news') {
  txt = txt[0].toUpperCase() + txt.slice(1);
  const p = G.log[G.log.length - 1];
  if (p && p.txt === txt && G.tick - p.t < 300) { p.x = (p.x || 1) + 1; return; }
  G.log.push({ t: G.tick, txt, lvl, i, k });
  if (G.log.length > 400) G.log.shift();
  if (G.onAlert) G.onAlert(lvl, txt, i);
}
export function chronicle(G, t, big = 1) { G.world.events.push({ y: worldYear(G), k: 'fort', t, big }); }
export const sound = (G, s) => { if (G.onSound) G.onSound(s); };
export const fx = (G, i, ch, c, life = 8) => { if (G.fx.length < 90) G.fx.push({ i, ch, c, t: G.tick, life }); };

// ---- units ----
export const isFolk = u => u.k === 'mole';
export function folk(G) {
  if (G.looking) return G.units.filter(u => u.k === 'mole' && !u.gone && !u.away);
  if (!G.folkCache || G.folkCache.t !== G.tick || G.folkCache.n !== G.units.length) G.folkCache = { t: G.tick, n: G.units.length, l: G.units.filter(u => u.k === 'mole' && !u.gone && !u.away) };
  return G.folkCache.l.filter(u => !u.gone && u.k === 'mole');
}
export const adults = G => folk(G).filter(u => !u.child);
export const hostile = u => !!((UNITS[u.k].hostile && !u.tamed) || u.berserk || u.enemy);
export function release(G, u) {
  const j = u.job;
  if (!j) return;
  u.job = null; u.path = null;
  for (const id of j.items || []) { const it = G.items.get(id); if (it && it.res === u.id) it.res = 0; }
  for (const id of u.carry) { const it = G.items.get(id); if (it) { it.res = 0; it.held = 0; moveItem(G, it, u.i); } }
  u.carry = [];
  if (j.d !== undefined) { const d = G.desig.get(j.d); if (d && d.w === u.id) d.w = 0; }
  if (j.b) { const b = G.buildings.get(j.b); if (b && b.w === u.id) b.w = 0; }
  if (j.farm !== undefined) { const f = G.farm.get(j.farm); if (f && f.w === u.id) f.w = 0; }
  if (j.type === 'sleep') u.asleep = false;
  if (j.who) { const p = G.unitById.get(j.who); if (p && p.care === u.id) p.care = 0; if (p && p.handler === u.id) p.handler = 0; }
}
export function assign(G, u, j, items = []) {
  for (const it of items) it.res = u.id;
  j.items = items.map(i => i.id); j.f = 0; j.p = 0;
  u.job = j; u.path = null; u.idle = 0;
}
export const jobDone = u => { u.job = null; u.path = null; };
export function carried(G, u) {
  const r = u.carry.map(id => G.items.get(id)).filter(Boolean);
  u.carry = [];
  for (const it of r) { it.res = 0; it.held = 0; }
  return r;
}
export const spotNear = (G, i) => near8(i).find(j => G.walk[j] === 1);
export const itemList = its => its.map(itemName).join(', ');
export { near8, near4, X, Y, Z };
