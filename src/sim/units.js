// Creating creatures, moving them, teaching them, and what they think about it all.
import { UNITS, FOLK, FACETS, NEEDS, DREAMS, LIKES, HATES, QUIRKS, NAMES, SUR1, SUR2, LABORS, OFF_AT_FIRST, SKILLS, TPD, levelOf, rankOf, TRADE } from '../data.js';
import { rnd, ri, pick } from '../rng.js';
import { refresh } from './body.js';
import { say, worldYear } from './core.js';

export const GROWN = 8;            // children take up work at this age
export const learns = u => u.k === 'mole' || u.k === 'host'; // fighters who get better with practice
export const skill = (u, s) => levelOf(u.sk[s]);
export const an = n => (/^[aeiou]/i.test(n) ? `an ${n}` : `a ${n}`);
export const first = u => u.name.split(' ')[0];

export function addUnit(G, k, i, o = {}) {
  const u = { id: G.nid++, k, i, from: i, mt: 0, dur: 1, name: an(UNITS[k].n), sk: {}, job: null, path: null, cd: 0, carry: [], eq: {}, wo: [], blood: 100, pain: 0, out: 0, numb: 0, lvl: 0, fem: rnd(G.rng) < .5, ...o };
  refresh(u);
  G.units.push(u);
  G.unitById.set(u.id, u);
  return u;
}
const bell = r => (rnd(r) + rnd(r) + rnd(r)) / 3;
export function addFolk(G, i, o = {}) {
  const R = G.rng, peo = o.peo || 'mole';
  const fa = {}, need = {}, lab = {};
  for (const k in FACETS) fa[k] = Math.round(bell(R) * 100);
  for (const k in NEEDS) need[k] = ri(R, 50, 100);
  for (const k in LABORS) lab[k] = OFF_AT_FIRST.includes(k) ? 0 : 1;
  const gods = G.world.gods.filter(g => !g.dead);
  const u = addUnit(G, 'mole', i, {
    peo, name: `${pick(R, NAMES)} ${pick(R, SUR1)}${pick(R, SUR2)}`, fa, need, lab, at: { str: bell(R), agi: bell(R), tough: bell(R), heal: bell(R), wit: bell(R) },
    hu: ri(R, 5, 30), th2: ri(R, 5, 30), ti: ri(R, 0, 30), th: [], mood: 60, stress: 0, fr: [], rel: {}, kids: [], parents: [], spouse: 0, col: ri(R, 0, 5), hat: ri(R, 0, 5), born: worldYear(G) - ri(R, 17, 45), came: G.tick,
    like: pick(R, LIKES), hate: pick(R, HATES), quirk: pick(R, QUIRKS), dream: pick(R, DREAMS)[1], god: gods.length && rnd(R) < .8 ? pick(R, gods).id : null, ...o,
  });
  if (o.child) for (const k in u.lab) u.lab[k] = 0;
  return u;
}
export const ageOf = (G, u) => worldYear(G) - u.born;
export const speciesOf = u => (u.peo && FOLK[u.peo] ? FOLK[u.peo].one : UNITS[u.k].n);
export const bonus = (u, k) => (u.peo && FOLK[u.peo] && FOLK[u.peo][k]) || 1;
// What a creature is known for: its best trade.
export function tradeOf(u) {
  if (u.child) return 'Child';
  let best = '', bx = 90;
  for (const k in u.sk) if (TRADE[k] && u.sk[k] > bx) { bx = u.sk[k]; best = k; }
  return best ? `${rankOf(levelOf(u.sk[best]))} ${TRADE[best].toLowerCase()}` : 'Worker';
}
export function train(G, u, s, n = 1) {
  const a = levelOf(u.sk[s]);
  u.sk[s] = (u.sk[s] || 0) + n * (u.at ? .75 + u.at.wit * .5 : 1);
  const b = levelOf(u.sk[s]);
  if (b === a || u.k !== 'mole') return;
  if (b === 12 || b === 15) say(G, `${u.name} reached the rank of ${rankOf(b)} in this skill: ${(SKILLS[s] || s).toLowerCase()}.`, 0, u.i);
  if (b === 12) dreamed(G, u, 'master');
}
export function dreamed(G, u, k) {
  if (u.dream !== k || u.dreamt) return;
  u.dreamt = 1;
  think(G, u, 'dream', 'made a lifelong dream come true', 30, 28);
  say(G, `${u.name} made a lifelong dream come true.`, 0, u.i);
}
export function think(G, u, k, txt, v, days = 2) {
  if (u.k !== 'mole') return;
  let f = 1;
  if (v < 0) f = 1.35 - (u.fa.stress / 100) * .7; else f = .8 + (u.fa.cheer / 100) * .4;
  const e = G.tick + days * TPD, o = u.th.find(q => q.k === k), val = Math.round(v * f);
  if (o) { o.e = e; o.v = val; o.txt = txt; o.t = G.tick; } else u.th.push({ k, txt, v: val, e, t: G.tick });
}
export const meet = (u, k, n = 100) => { if (u.need && k in u.need) u.need[k] = Math.min(100, u.need[k] + n); };
// Move one tile, and set how long it takes.
export function step(G, u, n) {
  u.from = u.i; u.i = n; u.mt = G.tick;
  let c = u.asleep ? 9 : UNITS[u.k].spd;
  if (u.at) c *= 1.15 - u.at.agi * .3;
  if (u.legs !== undefined && u.legs < 1) c *= 1 + (1 - u.legs) * (u.eq.crutch ? 1.2 : 3);
  if (G.water[n] > 2 && !bonus(u, 'swim')) c += 3;
  c /= bonus(u, 'fleet');
  if (u.heavy) c *= 1.35;
  if (u.numb > 20) c *= 1.6;
  if (u.child) c *= 1.2;
  u.cd = Math.max(1, Math.round(c));
  u.dur = u.cd;
}
export const friendly = (a, b) => (a.rel && a.rel[b.id]) || 0;
export function bond(G, a, b, n) {
  if (!a.rel || !b.rel) return;
  const o = a.rel[b.id] || 0;
  a.rel[b.id] = Math.max(-100, Math.min(100, o + n));
  b.rel[a.id] = Math.max(-100, Math.min(100, (b.rel[a.id] || 0) + n));
  if (o < 50 && a.rel[b.id] >= 50 && !a.fr.includes(b.id)) {
    a.fr.push(b.id);
    if (!b.fr.includes(a.id)) b.fr.push(a.id);
    think(G, a, 'friend', `made friends with ${b.name}`, 10, 6);
    think(G, b, 'friend', `made friends with ${a.name}`, 10, 6);
  }
}
