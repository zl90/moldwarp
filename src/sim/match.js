// Finding the right thing for a job.
import { MATS, UNITS, CROPS, ITEMS, F, M } from '../data.js';
import { dist } from './path.js';
import { comps, ofType, free, inZone, hostile } from './core.js';

const has = (it, k) => { const c = CROPS[MATS[it.m].n]; return !!(c && c[k]); };
const METAL_GOODS = ['sword', 'axe', 'spear', 'maul', 'pick', 'dagger', 'bow', 'bolt', 'helm', 'mail', 'plate', 'gaunt', 'greaves', 'shield', 'trinket', 'mug', 'barrel', 'cage', 'note'];
const BLADES = ['sword', 'axe', 'spear', 'maul', 'dagger', 'pick', 'whip'];
const DECOR = ['trinket', 'mug', 'toy', 'idol', 'table', 'chair', 'chest', 'cabinet', 'statue', 'sword', 'axe', 'spear', 'maul', 'shield', 'helm', 'mail', 'plate', 'tunic', 'cloak', 'bed'];
const yes = () => true;
// kind: [item types, extra test]
export const KINDS = {
  any: [['boulder', 'block', 'log'], yes], rock: [['boulder', 'block'], yes], fuel: [['charcoal', 'ore'], it => it.t === 'charcoal' || MATS[it.m].k === 'fuel'], ore: [['ore'], it => !!MATS[it.m].bar], metal: [['bar'], yes],
  flux: [['boulder'], it => !!MATS[it.m].flux], brewable: [['crop'], it => has(it, 'drink')], cookable: [['crop', 'meat', 'fish', 'egg', 'cheese', 'honey', 'flour', 'tallow', 'oil'], it => it.t !== 'crop' || has(it, 'eat')],
  carcass: [['corpse'], it => !it.mole && UNITS[it.kind] && UNITS[it.kind].meat > 0], decorable: [DECOR, it => !it.deco && !it.held && !it.hero], meltable: [METAL_GOODS, it => it.melt && !it.hero && MATS[it.m].k === 'metal'], threshable: [['crop'], it => has(it, 'thresh')],
  millable: [['crop'], it => { const c = CROPS[MATS[it.m].n]; return !!c && c.mill === 'flour'; }], fat: [['tallow', 'oil'], yes], weapon: [BLADES, it => !it.hero], cage: [['cage'], it => !it.who], fullcage: [['cage'], it => !!it.who],
};
export const typesOf = k => (KINDS[k] ? KINDS[k][0] : [k]);
export function matches([k, mn], it) {
  if (mn && MATS[it.m].n !== mn) return false;
  const K = KINDS[k];
  return K ? K[0].includes(it.t) && K[1](it) : it.t === k;
}
// Is tile i somewhere this creature may go to work?
export function allowed(G, u, i) {
  if (G.alarm && G.flag[i] & F.OUTSIDE) return false;
  if (!u.ward) return true;
  const z = G.zones.find(q => q.id === u.ward);
  return !z || inZone(G, z, i);
}
export function findItem(G, u, need, not, pred) {
  const c = comps(G), me = c[u.i];
  let best = null, bd = 1e9;
  for (const t of typesOf(need[0])) for (const it of ofType(G, t)) {
    if (!free(it) || c[it.i] !== me || !matches(need, it) || (not && not.has(it.id)) || (pred && !pred(it))) continue;
    if (it.mark && need[0] !== 'corpse') continue;
    const d = dist(u.i, it.i) - (it.n > 1 ? .5 : 0);
    if (d < bd && allowed(G, u, it.i)) { bd = d; best = it; }
  }
  return best;
}
export function gather(G, u, needs, sel) {
  const got = [], not = new Set();
  for (const n of needs) {
    const it = findItem(G, u, n, not, sel && (x => sel(n, x)));
    if (!it) return { miss: n };
    got.push(it); not.add(it.id);
  }
  return { got };
}
export function count(G, need) {
  let n = 0;
  for (const t of typesOf(need[0])) for (const it of ofType(G, t)) if (matches(need, it) && !it.held) n += it.n;
  return n;
}
export const countFood = G => { let n = 0; for (const t in ITEMS) if (ITEMS[t].eat) for (const it of ofType(G, t)) if (edible(it)) n += it.n; return n; };
export const countDrink = G => { let n = 0; for (const it of ofType(G, 'drink')) n += it.n; return n; };
export const edible = it => ITEMS[it.t].eat && (it.t !== 'crop' || has(it, 'eat')) && it.m !== M.mournbell;
export const near = (G, u, list, tile) => {
  let b = null, bd = 1e9;
  const c = comps(G);
  for (const o of list) { const i = tile(o), d = dist(u.i, i); if (d < bd && c[i] === c[u.i]) { bd = d; b = o; } }
  return b;
};
export const builts = (G, type) => { const r = []; for (const b of G.buildings.values()) if (b.type === type && b.built && !b.undo) r.push(b); return r; };
export const foesNear = (G, i, d) => G.foes.some(f => !f.gone && hostile(f) && dist(f.i, i) <= d);
