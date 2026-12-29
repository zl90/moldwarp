// Every change that a player can make to a burrow, by name.
// The interface never changes the game state itself. It gives an order, and `carryOut` does the work.
// A burrow in a shared realm runs on several machines at once, so each of them must carry out the same orders at the same tick.
import { W, H, D, N, BUILD, ZONES, CATS, CROPS, ITEMS, RECIPES, LABORS, UNITS } from '../data.js';
import { refreshWalk, wake, folk } from './core.js';
import { designate, addZone, shrink, delZone, rect } from './zones.js';
import { canPlace, placeBuilding, removeBuilding, sizeOfB, addOrder, recipesFor, freeCage, unshow, honour } from './build.js';
import { startWork, startRun, leaveOut, hold, mend, orderFor, dropWork, workOf } from './works.js';
import { PLANS, firstSizes } from './plans.js';
import { newSquad, enlist, disband, UNIFORMS } from './squads.js';
import { trade, answer, sendOut, ASKABLE, MISSIONS } from './visitors.js';
import { OFFICES, appoint, convict } from './life.js';
import { callFeast } from './feast.js';
import { ponder, markSearch, giveBlade } from './riddle.js';
import { reply } from './warlord.js';
import { sendHamper, COMPANY } from './bell.js';
import { rise } from './crypt.js';
import { untold, wantNext } from './tapestry.js';
import { builts } from './match.js';
import { WAR, SYSTEM } from './host.js';
import { join as joinField, raise as raiseHere } from './field.js';

// ---- what an argument may be ----
const whole = v => Number.isInteger(v) && Math.abs(v) < 2 ** 40;
const own = (table, v) => typeof v === 'string' && Object.hasOwn(table, v);
const coord = v => whole(v) && v > -W && v < W * 2;
const TYPES = {
  int: whole, tile: v => whole(v) && v >= 0 && v < N, level: v => whole(v) && v >= 0 && v < D, flag: v => v === undefined || v === null || v === true || v === false || v === 0 || v === 1,
  text: v => typeof v === 'string' && v.trim().length > 0 && v.length <= 40, word: v => v === null || v === undefined || (typeof v === 'string' && v.length <= 40),
  rect: v => !!v && [v.x0, v.y0, v.x1, v.y1].every(coord), ints: v => Array.isArray(v) && v.length <= 4000 && v.every(whole), words: v => Array.isArray(v) && v.length <= 400 && v.every(q => typeof q === 'string' && q.length < 20), any: () => true,
  building: v => own(BUILD, v), zone: v => own(ZONES, v), cat: v => own(CATS, v), recipe: v => own(RECIPES, v), labor: v => own(LABORS, v), plan: v => own(PLANS, v),
};
export function valid(name, a) {
  const o = Object.hasOwn(ORDERS, name) ? ORDERS[name] : null;
  if (!o || !a || typeof a !== 'object') return false;
  return Object.entries(o[0]).every(([k, t]) => TYPES[t](a[k]));
}
// ---- finding what an order speaks of ----
const flip = (o, k) => { o[k] = o[k] ? 0 : 1; };
const anyone = (G, id) => G.unitById.get(id) || G.held.find(u => u.id === id) || G.away.flatMap(m => m.men).find(u => u.id === id);
const B = fn => (G, a) => { const b = G.buildings.get(a.k); return b ? fn(b, a, G) : undefined; };
const I = fn => (G, a) => { const it = G.items.get(a.k); return it ? fn(it, a, G) : undefined; };
const Z = fn => (G, a) => { const z = G.zones.find(q => q.id === a.z); return z ? fn(z, a, G) : undefined; };
const U = fn => (G, a) => { const u = anyone(G, a.u); return u ? fn(u, a, G) : undefined; };
const S = fn => (G, a) => { const s = G.squads.find(q => q.id === a.s); return s ? fn(s, a, G) : undefined; };
const K = fn => (G, a) => { const w = workOf(G, a.k); return w ? fn(w, a, G) : undefined; };
const O = fn => (G, a) => { const b = G.buildings.get(a.k), o = b && b.orders.find(q => q.id === a.o); return o ? fn(o, a, b) : undefined; };
const J = fn => (G, a) => { const o = G.work.find(q => q.id === a.k); return o ? fn(o, a, G) : undefined; };
const up = (l, o) => { const k = l.indexOf(o); if (k > 0) { l.splice(k, 1); l.splice(k - 1, 0, o); } };
export const stepN = (n, by) => (n === 1 && by === 10 ? 10 : Math.max(1, Math.min(500, n + by)));
const clean = s => s.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40);
const near = (v, a, b, d) => (whole(v) ? Math.max(a, Math.min(b, v)) : d);

// ---- marks, buildings and plans ----
function mark(G, { t, r, z, depth, prio }) {
  let n = designate(G, t, r, z, near(depth, 1, 20, 1), near(prio, -1, 1, 0));
  if ((t === 'cancel' || t === 'unmake') && G.works.length) for (const i of rect(r.x0, r.y0, r.x1, r.y1, z)) n += leaveOut(G, i, t === 'unmake'); // what the player rubs out is no longer part of any plan
  return n;
}
function lay(G, { type, r, z, turn, mat, ch }) { // one building, or the same small part on every tile of an area
  const [w, h] = sizeOfB(type, turn), o = { turn, mat: mat || null, ch: near(ch, 0, 7, 0) };
  if (w * h > 1) {
    const c = canPlace(G, type, r.x0, r.y0, z, turn);
    if (!c.tiles) return { n: 0, why: c.why };
    placeBuilding(G, type, r.x0, r.y0, z, o);
    return { n: 1 };
  }
  let n = 0, why = '';
  const x0 = Math.max(0, Math.min(r.x0, r.x1)), y0 = Math.max(0, Math.min(r.y0, r.y1)), x1 = Math.min(W - 1, Math.max(r.x0, r.x1)), y1 = Math.min(H - 1, Math.max(r.y0, r.y1));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (n >= 200) break;
    const c = canPlace(G, type, x, y, z);
    if (c.tiles) { placeBuilding(G, type, x, y, z, o); n++; } else why = c.why;
  }
  return { n, why };
}
const size = (r, v, d) => (r ? near(v, r[1], r[2], d) : undefined);
function work(G, { plan, o, x0, y0 }) {
  const p = PLANS[plan], d = firstSizes(plan), q = o || {};
  const r = startWork(G, plan, { a: size(p.a, q.a, d.a), b: size(p.b, q.b, d.b), f: p.f ? near(q.f, p.f[0], p.f[1], d.f) : undefined, turn: near(q.turn, 0, 3, 0), pave: q.pave ? 1 : 0, mat: typeof q.mat === 'string' ? q.mat.slice(0, 40) : null }, x0, y0);
  return { why: r.why || '' };
}
// ---- squads ----
function squadOrder(s, { o }, G) {
  const k = o && o.k, walk = i => TYPES.tile(i) && G.walk[i] === 1;
  if (k === 'train' || k === 'off') s.order = { k };
  else if (k === 'station' && walk(o.at)) s.order = { k, at: o.at };
  else if (k === 'patrol' && Array.isArray(o.pts) && o.pts.length && o.pts.length < 60 && o.pts.every(walk)) s.order = { k, pts: [...o.pts] };
  else if (k === 'kill' && whole(o.who)) s.order = { k, who: o.who, then: s.order.k === 'kill' ? s.order.then : s.order };
  else return false;
  return true;
}
function join(G, a) {
  const u = G.unitById.get(a.u), s = a.s === -1 ? newSquad(G) : G.squads.find(q => q.id === a.s);
  if (u && u.k === 'mole' && !u.child) enlist(G, u, s || null);
  return s ? s.id : 0;
}
function ask(G, { t }) {
  const c = G.caravan;
  if (!c || !ASKABLE.includes(t)) return true;
  const a = G.asks[c.civ] = G.asks[c.civ] || [];
  if (a.includes(t)) a.splice(a.indexOf(t), 1); else if (a.length < 3) a.push(t); else return false;
  return true;
}
function sew(G) {
  const loom = builts(G, 'loom')[0];
  if (!loom) return false;
  const o = loom.orders.find(q => q.r === 'l_panel' && q.mode === 'n' && !q.from);
  if (o) o.n++; else addOrder(G, loom, 'l_panel', 'n', 1);
  return true;
}
const MODES = ['n', 'keep', 'inf'];

export const ORDERS = {
  // the land
  mark: [{ t: 'text', r: 'rect', z: 'level' }, mark],
  unmark: [{ i: 'tile' }, (G, { i }) => { const x = i % W, y = Math.floor(i / W) % H; designate(G, 'cancel', { x0: x, y0: y, x1: x, y1: y }, Math.floor(i / (W * H))); leaveOut(G, i); }],
  shrink: [{ r: 'rect', z: 'level' }, (G, a) => shrink(G, a.r, a.z)],
  zone: [{ type: 'zone', r: 'rect', z: 'level' }, (G, a) => { const z = addZone(G, a.type, a.r, a.z, { cats: a.cats && typeof a.cats === 'object' ? a.cats : undefined, into: a.into }); return z ? z.id : 0; }],
  build: [{ type: 'building', r: 'rect', z: 'level', turn: 'flag', mat: 'word' }, lay],
  run: [{ type: 'building', r: 'rect', z: 'level', high: 'int', ring: 'flag', mat: 'word' }, (G, a) => ({ why: startRun(G, a.type, a.r, a.z, near(a.high, 1, 8, 1), a.ring, a.mat || null).why || '' })],
  work: [{ plan: 'plan', x0: 'int', y0: 'int' }, work],
  whold: [{ k: 'int' }, K((w, a, G) => hold(G, w, !w.paused))], wskip: [{ i: 'tile' }, (G, a) => leaveOut(G, a.i)], wmend: [{ k: 'int' }, K((w, a, G) => mend(G, w))], whands: [{ k: 'int', n: 'int' }, K((w, a) => { w.hands = near(a.n, 0, 2, 1); })],
  worder: [{ t: 'text', n: 'int' }, (G, a) => orderFor(G, a.t, near(a.n, 1, 500, 1))], wname: [{ k: 'int', n: 'text' }, K((w, a) => { w.name = clean(a.n); })], wdrop: [{ k: 'int' }, K((w, a, G) => dropWork(G, w))],
  alarm: [{}, G => { G.alarm = !G.alarm; return G.alarm; }], peace: [{}, G => { if (!G.realm) G.peace = !G.peace; }],
  // goods
  iforbid: [{ k: 'int' }, I(it => flip(it, 'forbid'))], idump: [{ k: 'int' }, I(it => { it.mark = it.mark ? 0 : 'dump'; it.dp = 0; it.forbid = 0; })], imelt: [{ k: 'int' }, I(it => flip(it, 'melt'))],
  sall: [{ ids: 'ints', w: 'text' }, (G, a) => { for (const id of a.ids) { const it = G.items.get(id); if (!it || it.i < 0) continue; if (a.w === 'dump') { it.mark = 'dump'; it.dp = 0; } else { it.forbid = a.w === 'forbid' ? 1 : 0; it.mark = 0; } } }],
  // buildings
  bcancel: [{ k: 'int' }, B((b, a, G) => { if (b.built) return; leaveOut(G, b.tiles[0]); if (G.buildings.has(b.id)) removeBuilding(G, b, false); })],
  bundo: [{ k: 'int' }, B((b, a, G) => { if (BUILD[b.type].old) return; b.undo = !b.undo; b.w = 0; if (b.undo) leaveOut(G, b.tiles[0], true); })],
  block: [{ k: 'int' }, B((b, a, G) => { if (b.type !== 'door' && b.type !== 'hatch') return; b.locked = !b.locked; for (const i of b.tiles) { refreshWalk(G, i); wake(G, i); } G.compDirty = true; })],
  bpull: [{ k: 'int' }, B(b => { b.pull = true; })], bring: [{ k: 'int' }, B((b, a, G) => { b.pull = true; b.why = G.raid ? 'danger' : 'joy'; })], bstill: [{ k: 'int' }, B(b => flip(b, 'still'))],
  bchan: [{ k: 'int', c: 'int' }, B((b, a) => { b.ch = near(a.c, 0, 7, 0); })], bplate: [{ k: 'int' }, B(b => flip(b, 'all'))], bcrank: [{ k: 'int' }, B(b => flip(b, 'crank'))], bstop: [{ k: 'int', r: 'text' }, B((b, a) => { b.role = a.r === 'load' ? 'load' : 'drop'; })],
  btame: [{ k: 'int' }, B(b => flip(b, 'tame'))], bfree: [{ k: 'int' }, B((b, a, G) => freeCage(G, b))], bslab: [{ k: 'int', d: 'int' }, B((b, a, G) => honour(G, b, G.dead.find(q => q.id === a.d)))], bunshow: [{ k: 'int' }, B((b, a, G) => unshow(G, b))],
  bwant: [{ k: 'int', it: 'int' }, B((b, a) => { b.want = a.it; })], bgive: [{ k: 'int', u: 'int' }, B((b, a, G) => { for (const u of folk(G)) if (u.bed === b.id) u.bed = 0; const u = G.unitById.get(a.u); if (u) u.bed = b.id; })],
  omast: [{ k: 'int', u: 'int' }, B((b, a) => { b.master = a.u; })],
  oadd: [{ k: 'int', r: 'recipe' }, B((b, { r }, G) => { if (!recipesFor(b.type).includes(RECIPES[r])) return; const o = b.orders.find(q => q.r === r && q.mode === 'n' && !q.mat && !q.from); if (o) o.n = Math.min(500, o.n + 1); else if (b.orders.length < 60) addOrder(G, b, r, 'n', 1); })],
  odel: [{ k: 'int', o: 'int' }, O((o, a, b) => { b.orders.splice(b.orders.indexOf(o), 1); })], oup: [{ k: 'int', o: 'int' }, O((o, a, b) => up(b.orders, o))],
  omode: [{ k: 'int', o: 'int', m: 'text' }, O((o, a) => { if (MODES.includes(a.m)) o.mode = a.m; })], onum: [{ k: 'int', o: 'int', n: 'int' }, O((o, a) => { o.n = stepN(o.n, a.n); o.wait = 0; })], omat: [{ k: 'int', o: 'int', m: 'word' }, O((o, a) => { o.mat = a.m || null; o.wait = 0; })], opause: [{ k: 'int', o: 'int' }, O(o => { o.pause = !o.pause; })],
  // work orders for the steward
  wadd: [{ r: 'recipe' }, (G, a) => { if (G.work.length > 80) return 0; const o = { id: G.nid++, r: a.r, mode: 'n', n: 5, mat: null, done: 0 }; G.work.push(o); return o.id; }],
  wdel: [{ k: 'int' }, J((o, a, G) => { G.work.splice(G.work.indexOf(o), 1); for (const b of G.buildings.values()) b.orders = b.orders.filter(q => q.from !== o.id); })], wup: [{ k: 'int' }, J((o, a, G) => up(G.work, o))],
  wmode: [{ k: 'int', m: 'text' }, J((o, a) => { if (a.m === 'n' || a.m === 'keep') o.mode = a.m; })], wnum: [{ k: 'int', n: 'int' }, J((o, a) => { o.n = stepN(o.n, a.n); })], wmat: [{ k: 'int', m: 'word' }, J((o, a) => { o.mat = a.m || null; })],
  // areas
  zcat: [{ z: 'int', c: 'cat' }, Z((z, a) => { if (z.cats) flip(z.cats, a.c); })], zcats: [{ z: 'int', v: 'flag' }, Z((z, a) => { if (z.cats) for (const c in CATS) z.cats[c] = a.v ? 1 : 0; })], zqual: [{ z: 'int', q: 'int' }, Z((z, a) => { z.minQ = near(a.q, 0, 5, 0); })], zprio: [{ z: 'int' }, Z(z => flip(z, 'prio'))],
  zcrop: [{ z: 'int', s: 'int', c: 'word' }, Z((z, a, G) => { if (z.type !== 'farm' || (a.c && !own(CROPS, a.c))) return; z.plan = z.plan || [0, 1, 2, 3].map(() => z.crop); z.plan[near(a.s, 0, 3, 0)] = a.c || null; for (const i of z.tiles) { const f = G.farm.get(i); if (f) f.wait = 0; } })],
  zgod: [{ z: 'int' }, Z((z, a, G) => { if (whole(a.g) && G.world.gods[a.g]) z.god = a.g; else delete z.god; })], zpen: [{ u: 'int', z: 'int' }, U((u, a) => { u.pen = u.pen === a.z ? 0 : a.z; u.penWait = 0; })], zherd: [{ z: 'int' }, Z((z, a, G) => { for (const u of G.units) if (u.tamed && UNITS[u.k].graze) { u.pen = z.id; u.penWait = 0; } })],
  zwake: [{ z: 'int' }, Z((z, a, G) => z.type === 'crypt' && rise(G, z))], zstill: [{ z: 'int' }, Z(z => { if (z.type === 'crypt') flip(z, 'still'); })],
  zward: [{ u: 'int', z: 'int' }, U((u, a) => { u.ward = u.ward === a.z ? 0 : a.z; })], zdel: [{ z: 'int' }, Z((z, a, G) => delZone(G, z))],
  // folk and beasts
  ulab: [{ u: 'int', l: 'labor' }, U((u, a) => { if (u.lab) flip(u.lab, a.l); })], uall: [{ u: 'int', v: 'flag' }, U((u, a) => { if (u.lab) for (const k in LABORS) u.lab[k] = a.v ? 1 : 0; })],
  ubest: [{ u: 'int' }, U(u => { if (!u.lab) return; const b = Object.keys(LABORS).sort((a, q) => (u.sk[q] || 0) - (u.sk[a] || 0)).slice(0, 3); for (const k in LABORS) u.lab[k] = b.includes(k) && u.sk[k] ? 1 : 0; })],
  uname: [{ u: 'int', n: 'text' }, U((u, a) => { u.name = clean(a.n); })], uwd: [{ u: 'int', z: 'int' }, U((u, a) => { u.ward = a.z; })], upen: [{ u: 'int', z: 'int' }, U((u, a) => { u.pen = a.z; u.penWait = 0; })],
  ucull: [{ u: 'int' }, U(u => { if (u.tamed) flip(u, 'cull'); })], udrill: [{ u: 'int' }, U(u => { if (u.tamed) flip(u, 'drill'); })], flall: [{ l: 'labor', v: 'flag' }, (G, a) => { for (const u of folk(G)) if (!u.child) u.lab[a.l] = a.v ? 1 : 0; }],
  // squads
  sqnew: [{}, G => (G.squads.length < 24 ? newSquad(G).id : 0)], enlist: [{ u: 'int', s: 'int' }, join], sqorder: [{ s: 'int', o: 'any' }, S(squadOrder)], sqfull: [{ s: 'int' }, S(s => { s.full = !s.full; })],
  squni: [{ s: 'int', k: 'text' }, S((s, a) => { if (own(UNIFORMS, a.k)) s.uni = a.k; })], sqwpn: [{ s: 'int', w: 'word' }, S((s, a) => { s.wpn = own(ITEMS, a.w) ? a.w : null; })], sqdis: [{ s: 'int' }, S((s, a, G) => disband(G, s))], sqname: [{ s: 'int', n: 'text' }, S((s, a) => { s.n = clean(a.n); })],
  // the burrow
  cap: [{ n: 'int' }, (G, a) => { G.cap = near(a.n, 7, 200, 120); }], kids: [{ on: 'flag' }, (G, a) => { G.kidsOn = !!a.on; }], answer: [{ id: 'int', yes: 'flag' }, (G, a) => answer(G, a.id, !!a.yes)],
  office: [{ k: 'text', u: 'int' }, (G, a) => { const o = own(OFFICES, a.k) && OFFICES[a.k]; if (o && !o.elect && folk(G).length >= o.at) appoint(G, a.k, G.unitById.get(a.u)); }],
  law: [{}, G => { G.law = (G.law ?? 1) ? 0 : 1; }], convict: [{ k: 'int' }, (G, a) => { if (G.crimes[a.k]) convict(G, G.crimes[a.k]); }],
  trade: [{ sell: 'ints', buy: 'words' }, (G, a) => (G.caravan && G.caravan.here && !G.caravan.leaving ? trade(G, a.sell, a.buy) : { ok: false, gone: 1 })], ask: [{ t: 'text' }, ask],
  sendout: [{ s: 'int', t: 'int', k: 'text' }, S((s, a, G) => !G.realm && own(MISSIONS, a.k) && sendOut(G, s, a.t, a.k))],
  // the tales
  feast: [{}, G => !!callFeast(G)], ponder: [{}, G => { ponder(G); }], search: [{ i: 'tile' }, (G, a) => (G.riddle && !G.riddle.done ? markSearch(G, a.i) : '')], clearmark: [{}, G => { if (G.riddle) G.riddle.mark = -1; }],
  bear: [{ it: 'int', u: 'int' }, (G, a) => { const it = G.items.get(a.it), u = G.unitById.get(a.u); if (!it || !it.hero || !u || u.k !== 'mole') return false; giveBlade(G, it, u); return true; }],
  tribute: [{ yes: 'flag' }, (G, a) => !!reply(G, !!a.yes)], hamper: [{ k: 'text' }, (G, a) => own(COMPANY, a.k) && sendHamper(G, a.k)], sew: [{}, sew], story: [{ k: 'int' }, (G, a) => { const e = untold(G)[a.k]; if (e) wantNext(G, e); }],
  ...WAR,
};
// Carry out an order. `by` is the side that gives it, in a realm. Bad orders do nothing.
export function carryOut(G, name, a, by) {
  if (!valid(name, a)) return undefined;
  return ORDERS[name][1](G, a, by);
}
// The same, for orders that come from the realm itself as well.
export function obey(G, name, a, by) {
  if (by !== 0) return carryOut(G, name, a, by);
  if (name === '_join') return joinField(G, a);
  if (name === '_raise') return raiseHere(G, a);
  return Object.hasOwn(SYSTEM, name) ? SYSTEM[name](G, a) : undefined;
}
export const forHosts = name => Object.hasOwn(WAR, name);
