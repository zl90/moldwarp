// Game state container and low-level mutations (tiles, items, units, log).
import { W, H, D, L, N, T, F, M, MATS, ITEMS, UNITS, CROPS, TPD, DPS, SEASONS, NAMES, SUR1, SUR2, TRAITS, LABORS, itemName } from './data.js';
import { rnd, ri, pick } from './rng.js';
import { calcWalk, calcComp, steps, dist, near8, near4 } from './path.js';

export const day = G => Math.floor(G.tick / TPD);
export const season = G => Math.floor(day(G) / DPS) % 4;
export const year = G => Math.floor(day(G) / (DPS * 4));
export const dateStr = G => `${day(G) % DPS + 1} ${SEASONS[season(G)]}, ${G.world.year + year(G)}`;
export const hour = G => (G.tick % TPD) / TPD * 24;

// Runtime-only structures, rebuilt after loading.
export function initRuntime(G) {
  G.walk = new Uint8Array(N); G.comp = new Int32Array(N); G.bAt = new Int32Array(N); G.zAt = new Int32Array(N); G.itemsAt = new Map(); G.active = new Set(); G.unitById = new Map(); G.fx = []; G.lastComp = -99; G.loose = [];
  for (const b of G.buildings.values()) for (const i of b.tiles) G.bAt[i] = b.id;
  for (const z of G.zones) for (const i of z.tiles) G.zAt[i] = z.id;
  for (let i = 0; i < N; i++) { G.walk[i] = calcWalk(G, i); if (G.water[i] && !(G.flag[i] & F.SOURCE)) G.active.add(i); }
  for (const it of G.items.values()) if (it.i >= 0) idxAdd(G, it);
  for (const u of G.units) G.unitById.set(u.id, u);
  calcComp(G);
}
export const RUNTIME = ['walk', 'comp', 'bAt', 'zAt', 'itemsAt', 'active', 'unitById', 'fx', 'lastComp', 'loose', 'compDirty', 'compN', 'onAlert', 'onSound'];
function idxAdd(G, it) { const a = G.itemsAt.get(it.i); if (a) a.push(it.id); else G.itemsAt.set(it.i, [it.id]); }
function idxDel(G, it) { const a = G.itemsAt.get(it.i); if (!a) return; const k = a.indexOf(it.id); if (k >= 0) a.splice(k, 1); if (!a.length) G.itemsAt.delete(it.i); }

export function comps(G) { if (G.compDirty && G.tick - G.lastComp >= 5) { calcComp(G); G.lastComp = G.tick; } return G.comp; }
export function refreshWalk(G, i) {
  const o = G.walk[i], n = G.walk[i] = calcWalk(G, i); if (o === n) return;
  if (n === 1 && !G.compDirty && G.tile[i] === T.FLOOR) {
    const b = steps(G, i, 1), m = b[39]; let c = 0, same = true; for (let k = 0; k < m; k++) { const v = G.comp[b[k]]; if (!c) c = v; else if (v !== c) same = false; }
    if (c && same) { G.comp[i] = c; return; }
  }
  G.compDirty = true;
}
export function setTile(G, i, t, m) {
  G.tile[i] = t; if (m !== undefined) G.mat[i] = m; if (t !== T.FLOOR) G.flag[i] &= ~(F.SMOOTH | F.ENGRAVED | F.GRASS);
  refreshWalk(G, i); if (t === T.AIR || t === T.RAMP || t === T.STAIR) G.compDirty = true;
  wake(G, i); if (t === T.AIR) dropAll(G, i);
}
export function wake(G, i) { for (const j of near4(i)) if (G.water[j]) G.active.add(j); if (G.water[i]) G.active.add(i); if (i + L < N && G.water[i + L]) G.active.add(i + L); }
export function floorBelow(G, i) { while (i >= L && G.tile[i] === T.AIR) i -= L; return i; }
export function dropAll(G, i) {
  const to = floorBelow(G, i); if (to === i) return;
  for (const id of [...(G.itemsAt.get(i) || [])]) moveItem(G, G.items.get(id), to);
}
export function reveal(G, i) {
  const st = [i]; let found = 0;
  while (st.length) {
    const c = st.pop(); G.seen[c] = 1;
    const nb = near8(c); const t = G.tile[c];
    if ((t === T.STAIR || t === T.RAMP || t === T.AIR) && c + L < N && G.tile[c + L] !== T.WALL) nb.push(c + L);
    if ((t === T.STAIR || t === T.AIR) && c >= L) nb.push(c - L);
    for (const j of nb) { if (G.seen[j]) continue; G.seen[j] = 1; if (G.tile[j] !== T.WALL) { st.push(j); found++; } }
  }
  return found;
}

// ---- items ----
export function addItem(G, t, m, i, o = {}) { const it = { id: G.nid++, t, m: typeof m === 'string' ? M[m] : m || 0, i, n: 1, q: 0, res: 0, ...o }; G.items.set(it.id, it); if (i >= 0) { it.i = floorBelow(G, i); idxAdd(G, it); } return it; }
export function moveItem(G, it, i) { if (it.i >= 0) idxDel(G, it); it.i = i; if (i >= 0) { it.i = floorBelow(G, i); idxAdd(G, it); } }
export function delItem(G, it) { if (it.i >= 0) idxDel(G, it); G.items.delete(it.id); }
export function useOne(G, it) { if (it.n > 1) { it.n--; it.res = 0; return false; } if (it.t === 'drink') { const at = it.i; delItem(G, it); addItem(G, 'barrel', it.bm || M.oak, at >= 0 ? at : 0); } else delItem(G, it); return true; }

// ---- log and thoughts ----
export function say(G, txt, lvl = 0, i = -1) { txt = txt[0].toUpperCase() + txt.slice(1); const p = G.log[G.log.length - 1]; if (p && p.txt === txt && G.tick - p.t < 300) { p.x = (p.x || 1) + 1; return; } G.log.push({ t: G.tick, txt, lvl, i }); if (G.log.length > 300) G.log.shift(); if (G.onAlert) G.onAlert(lvl, txt, i); }
export function chronicle(G, t) { G.world.events.push({ y: G.world.year + year(G), t, col: 1, big: 1 }); }
export function think(G, u, k, txt, v, days = 2) { if (u.k !== 'mole') return; const e = G.tick + days * TPD, o = u.th.find(o => o.k === k); if (o) { o.e = e; o.v = v; o.txt = txt; } else u.th.push({ k, txt, v, e }); }
export const sound = (G, s) => { if (G.onSound) G.onSound(s); };
export const fx = (G, i, ch, c, life = 8) => { if (G.fx.length < 80) G.fx.push({ i, ch, c, t: G.tick, life }); };

// ---- units ----
export const skill = (u, s) => Math.min(9, Math.floor(Math.sqrt((u.sk[s] || 0) / 40)));
export function train(G, u, s, n = 1) { const a = skill(u, s); u.sk[s] = (u.sk[s] || 0) + n * (u.tr.includes('hard-working') ? 1.3 : 1); if (skill(u, s) > a && u.k === 'mole' && skill(u, s) >= 5) say(G, `${u.name} is now ${['', '', '', '', '', 'seasoned', 'an expert', 'a master', 'a grand master', 'fabled'][skill(u, s)]} at ${(LABORS[s] || s).toLowerCase()}.`); }
export function addUnit(G, k, i, o = {}) {
  const d = UNITS[k], u = { id: G.nid++, k, i, from: i, mt: 0, hp: d.hp, name: d.n, hu: 0, th2: 0, ti: 0, sk: {}, lab: {}, th: [], mood: 60, tr: [], job: null, path: null, cd: 0, carry: [], eq: {}, wo: [], bleed: 0, fr: [], ...o };
  G.units.push(u); G.unitById.set(u.id, u); return u;
}
export function addMole(G, i, o = {}) {
  const R = G.rng, tr = [pick(R, TRAITS)[0]]; if (rnd(R) < .6) { const t = pick(R, TRAITS)[0]; if (!tr.includes(t)) tr.push(t); }
  const u = addUnit(G, 'mole', i, { name: pick(R, NAMES) + ' ' + pick(R, SUR1) + pick(R, SUR2), tr, col: ri(R, 0, 5), hat: ri(R, 0, 4), hu: ri(R, 5, 30), th2: ri(R, 5, 30), ti: ri(R, 0, 30), born: G.world.year + year(G) - ri(R, 17, 50), ...o });
  for (const l in LABORS) u.lab[l] = l === 'hunt' ? 0 : 1;
  return u;
}
export const moles = G => G.units.filter(u => u.k === 'mole' && !u.gone);
export const hostile = u => !!UNITS[u.k].hostile || !!u.berserk;
export function release(G, u) {
  const j = u.job; if (!j) return; u.job = null; u.path = null;
  for (const id of j.items || []) { const it = G.items.get(id); if (it && it.res === u.id) it.res = 0; }
  for (const id of u.carry) { const it = G.items.get(id); if (it) { it.res = 0; it.held = 0; moveItem(G, it, u.i); } } u.carry = [];
  if (j.d !== undefined) { const d = G.desig.get(j.d); if (d && d.w === u.id) d.w = 0; }
  if (j.b) { const b = G.buildings.get(j.b); if (b && b.w === u.id) b.w = 0; }
  if (j.farm !== undefined) { const f = G.farm.get(j.farm); if (f && f.w === u.id) f.w = 0; }
  if (j.type === 'sleep') u.asleep = false;
}
export { dist, near8, near4 };
export function step(G, u, n) { u.from = u.i; u.i = n; u.mt = G.tick; const d = UNITS[u.k]; u.cd = d.spd + (u.wo.some(w => w.s > 1 && w.p.includes('hind')) ? 3 : 0) + (G.water[n] > 2 ? 3 : 0); u.dur = u.cd; }
