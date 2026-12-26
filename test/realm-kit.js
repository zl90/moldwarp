// Shared by the tests of the shared realm: a realm with players in it, a clock to push, and a player who gives odd orders.
import { ORDERS } from '../src/sim/orders.js';
import { BUILD, ZONES, CATS, RECIPES, LABORS, CROPS, W, L } from '../src/data.js';
import { PLANS } from '../src/sim/plans.js';
import * as C from '../src/sim/core.js';
import { kit } from '../src/sim/embark.js';
import { siteInfo } from '../src/world/site.js';
import { roomValue } from '../src/sim/build.js';
import { newSquad, enlist } from '../src/sim/squads.js';
import { wealthOf } from '../src/sim/life.js';
import { priceOf, offerOf, sellable, targets, migrants } from '../src/sim/visitors.js';
import { newRealm, playersOf, livingLords, siteOn } from '../src/realm/state.js';
import { apart } from '../src/realm/map.js';
import { Core } from '../src/realm/core.js';
import { Link, localWire } from '../src/net/link.js';
import { makeRng, rnd, ri, pick } from '../src/rng.js';
import { makeWorld } from './bot.js';

export const memory = () => { const m = new Map(); return { m, faults: [], save(k, b) { m.set(k, b); }, load: k => m.get(k) || null, drop(k) { m.delete(k); }, zip: b => b, log(t) { this.faults.push(t); } }; };
let shared = null;
export function realm(rules = {}, seed = 4) {
  if (!shared || shared.seed !== seed) shared = makeWorld(seed, 40, 'pocket');
  const io = memory(), R = newRealm(shared, { rules }), C1 = new Core(R, shared, io);
  return { C: C1, R, io, w: shared };
}
export const settle = () => new Promise(r => { setTimeout(r, 0); });
export async function turn(core, links, n = 1) { for (let k = 0; k < n; k++) { core.step(); if (k % 2) { await settle(); for (const l of links) { await l.work; l.run(200, 1000); } } } await settle(); for (const l of links) await l.work; }
export function goodSpot(R, w, near = null, far = 0) {
  let best = -1, bd = 1e9;
  for (let i = 0; i < w.ww * w.wh; i++) {
    const s = siteInfo(w, i % w.ww, Math.floor(i / w.ww));
    if (!s.ok || s.aquifer || siteOn(R, w, i) || playersOf(R).some(q => apart(w, q.seat, i) < 4) || livingLords(R).some(q => apart(w, q.seat, i) < 6)) continue;
    const d = near === null ? 0 : Math.abs(apart(w, near, i) - far);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
export async function player(core, name, sq, side = 0, o = {}) { // without a place, somebody who only looks around
  const link = new Link(localWire(core, side, o));
  link.wire.open(link);
  await link.work;
  if (!side && sq !== null) { const p = link.ask('found', { sq, plan: { ...kit('wardens'), crew: kit('wardens').crew }, name }); await turn(core, [link], 1); const r = await p; if (!r.ok) throw new Error(r.why); }
  return link;
}
export async function enter(core, link, what = 'home', o = {}) {
  const p = what === 'home' ? link.ask('enter', { r: 'home' }) : link.ask('watch', o);
  await turn(core, [link], 4);
  const r = await p;
  if (!r.ok) throw new Error(r.why);
  await turn(core, [link], 4);
  if (!link.G) throw new Error('no map was opened');
  return link.G;
}
const box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
// A small burrow, dug and furnished by orders alone.
export function begin(link) {
  const G = link.G, x = C.X(G.start), y = C.Y(G.start), top = C.Z(G.start), z = top - 5, o = (n, a) => link.order(n, a);
  o('mark', { t: 'stair', r: box(x + 2, y, x + 3, y), z: top, depth: 6, prio: 0 });
  o('mark', { t: 'dig', r: box(x - 8, y - 1, x + 14, y + 1), z }); o('mark', { t: 'dig', r: box(x + 4, y + 2, x + 14, y + 8), z }); o('mark', { t: 'dig', r: box(x - 8, y + 2, x + 1, y + 8), z });
  o('mark', { t: 'chop', r: box(x - 18, y - 18, x + 18, y + 18), z: top }); o('mark', { t: 'pick', r: box(x - 12, y - 12, x + 12, y + 12), z: top });
  o('zone', { type: 'stock', r: box(x - 5, y + 3, x - 1, y + 7), z: top }); o('zone', { type: 'farm', r: box(x - 6, y - 7, x - 1, y - 4), z: top }); o('zone', { type: 'meeting', r: box(x, y + 1, x + 1, y + 2), z: top });
  for (const [k, t] of ['carpenter', 'mason', 'still', 'kitchen'].entries()) o('build', { type: t, r: box(x + 6 + k * 4, y - 6, x + 6 + k * 4, y - 6), z: top, turn: 0, mat: null });
  o('sqnew', {});
}
export function work(link) { // once in a while: put the shops to work
  const G = link.G, shop = t => [...G.buildings.values()].find(b => b.type === t && b.built), add = (t, r) => { const b = shop(t); if (b && !b.orders.some(q => q.r === r)) link.order('oadd', { k: b.id, r }); };
  add('carpenter', 'w_bed'); add('carpenter', 'w_barrel'); add('mason', 's_table'); add('mason', 's_chair'); add('still', 'b_brew'); add('kitchen', 'k_simple');
  const s = G.squads[0], l = C.folk(G).filter(u => !u.child);
  if (s && s.men.length < Math.max(3, l.length / 3)) { const u = l.find(q => !q.squad); if (u) link.order('enlist', { u: u.id, s: s.id }); }
}
// Any order at all, with arguments of the right kinds. Most of them make little sense, and none may do harm.
const NEVER = new Set(['peace', 'yield', 'band']);
export function oddOrder(R, G) {
  const names = Object.keys(ORDERS).filter(n => !NEVER.has(n)), n = pick(R, names), a = {}, x = ri(R, 5, 85), y = ri(R, 5, 85), z = pick(R, [23, 23, 24, 18, 18, 17]);
  const ids = [...G.buildings.keys(), ...G.zones.map(q => q.id), ...G.squads.map(q => q.id), ...G.work.map(q => q.id), ...G.works.map(q => q.id)], us = G.units.map(u => u.id), its = [...G.items.keys()], any = l => (l.length ? pick(R, l) : 1);
  const make = {
    int: k => { if (k === 'u') return any(us); if (k === 'n') return ri(R, -3, 9); if (k === 'k') return rnd(R) < .3 ? any(its) : any(ids); if (k === 'x0' || k === 'y0') return ri(R, 5, 70); return any(ids); },
    tile: () => (rnd(R) < .5 && us.length ? pick(R, G.units).i : x + y * W + z * L), level: () => z, flag: () => (rnd(R) < .5 ? 1 : 0),
    text: k => (k === 't' ? pick(R, ['dig', 'chop', 'pick', 'stair', 'ramp', 'channel', 'cancel', 'smooth', 'engrave', 'unmake', 'bar', 'log']) : pick(R, ['n', 'keep', 'inf', 'dump', 'forbid', 'light', 'heavy', 'elder', 'otter', 'Bill'])),
    word: () => null, rect: () => box(x, y, x + ri(R, 0, 6), y + ri(R, 0, 5)), ints: () => [any(its), any(its)], words: () => ['g1'], any: () => ({ k: pick(R, ['train', 'station', 'off', 'patrol']), at: G.start, pts: [G.start] }),
    building: () => pick(R, Object.keys(BUILD)), zone: () => pick(R, Object.keys(ZONES)), cat: () => pick(R, Object.keys(CATS)), recipe: () => pick(R, Object.keys(RECIPES)), labor: () => pick(R, Object.keys(LABORS)), plan: () => pick(R, Object.keys(PLANS)),
  };
  for (const [k, t] of Object.entries(ORDERS[n][0])) a[k] = make[t](k);
  if (n === 'zcrop') a.c = pick(R, Object.keys(CROPS));
  if (n === 'mark') { a.depth = ri(R, 1, 3); a.prio = 0; }
  return [n, a];
}
// What the screens read all the time. None of it may change the burrow.
export function stare(G, R) {
  C.folk(G); C.comps(G); C.meeting(G);
  for (const u of G.units.slice(0, 4)) roomValue(G, u.i);
  sellable(G).slice(0, 5).forEach(it => offerOf(G, it));
  if (G.caravan) G.caravan.goods.forEach(g => priceOf(G, g));
  if (rnd(R) < .1) targets(G);
}
export { makeRng };
// Make a burrow strong before anybody looks at it: more folk, squads of trained and armed soldiers, and full stores.
export function arm(core, side, n = 10) {
  const G = core.burrow(side).G, l = [];
  G.looking = 0;
  G.cap = 200;
  migrants(G, n + 4);
  for (const u of C.folk(G)) if (!u.child && l.length < n) l.push(u);
  for (let k = 0; k < l.length; k += 5) {
    const s = newSquad(G);
    for (const u of l.slice(k, k + 5)) {
      enlist(G, u, s);
      Object.assign(u.sk, { fight: 2600, sword: 3000, shot: 2600, dodge: 1500, shield: 1500, armourUse: 800 });
      const bow = u.id % 4 === 0;
      for (const [slot, t, m] of [['weapon', bow ? 'bow' : 'sword', bow ? 'ash' : 'iron'], ['helm', 'helm', 'iron'], ['mail', 'mail', 'iron'], ['shield', 'shield', 'oak']]) { const it = C.addItem(G, t, m, -1); it.res = it.held = u.id; u.eq[slot] = it.id; }
      if (bow) { const it = C.addItem(G, 'bolt', 'iron', -1, { n: 25 }); it.res = it.held = u.id; u.eq.quiver = it.id; }
    }
  }
  C.addItem(G, 'meal', 'nothing', G.start, { n: 200 }); C.addItem(G, 'drink', 'gloomcap', G.start, { n: 200, bm: 0 });
  for (let k = 0; k < 20; k++) C.addItem(G, 'trinket', 'gold', G.start, { q: 3 });
  G.wealth = wealthOf(G);
  G.looking = 1;
  core.census(core.R.sides[side], core.burrow(side));
  return G;
}
