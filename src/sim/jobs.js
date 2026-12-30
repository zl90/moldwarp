// Work: finding it, walking to it, doing it, finishing it.
import { L, N, T, F, M, MATS, ITEMS, RECIPES, BUILD, CROPS, UNITS, WILD_PLANTS, QUAL, TPD, itemValue, itemName } from '../data.js';
import { rnd, ri, pick } from '../rng.js';
import { findPath, dist, range, near8, near4, sees } from './path.js';
import { SPECIAL, comps, season, say, setTile, addItem, moveItem, delItem, takeOne, carried, itemsOn, ofType, free, release, assign, jobDone, reveal, folk, sound, fx, chronicle, inZone, zonesOf, Z } from './core.js';
import { skill, train, think, step, bonus, meet, first } from './units.js';
import { findItem, gather, allowed, builts, near, countFood, countDrink, edible } from './match.js';
import { complete, removeBuilding, signal, unmake, mid, unshow } from './build.js';
import { make, makeRelic, needsOf, orderSel, stockOf, landHas, addSeeds, qualityRoll } from './craft.js';
import { attack, shoot, bestBolts, weaponOf, crush, die, strike, pickPart, line } from './combat.js';
import { settle } from './cavein.js';
import { needsCare, refresh, downed, partsOf, LODGED } from './body.js';
import { plain } from '../world/history.js';
import { ringBell } from './bell.js';
import { seekRiddle } from './riddle.js';
import { hang } from './tapestry.js';
import { inCrypt } from './crypt.js';

// ---- travel ----
export function go(G, u, goals, lvl = 1) { // 1 arrived, 0 moving, -1 impossible
  if (goals.includes(u.i)) { u.path = null; return 1; }
  const last = u.path && u.path[u.path.length - 1];
  if (!u.path || !u.path.length || !goals.includes(last)) {
    if (lvl === 1) { const c = comps(G); if (!goals.some(j => c[j] === c[u.i])) return -1; }
    u.path = findPath(G, u.i, goals, lvl);
    if (!u.path) return -1;
    if (!u.path.length) return 1;
  }
  if (u.cd > 0) return 0;
  const n = u.path[0];
  if (!G.walk[n] || G.walk[n] > lvl) { u.path = null; return 0; }
  if (G.walk[n] === 2 && !u.key) return 0; // u.key: they live here, and the gate opens for them
  u.path.shift();
  step(G, u, n);
  return goals.includes(u.i) ? 1 : 0;
}
// A scaffold reaches up two levels, if there is open air above the worker's head.
function ladders(G, i, o) {
  const w = G.walk, t = G.tile, bare = j => t[j] === T.AIR && !w[j];
  let own = t[i] === T.AIR, nb = near8(i).filter(bare);
  for (let j = i - L, d = 1; d < 3 && j >= 0; d++, j -= L) {
    if (own && w[j] === 1) o.push(j);
    own = own && bare(j);
    nb = nb.map(q => q - L);
    for (const q of nb) if (w[q] === 1) o.push(q);
    nb = nb.filter(bare);
  }
}
// Stairs that end on solid rock: the rock under them can be dug from above, if nobody on those stairs can walk to its side.
function stairOver(G, i, sides) {
  const up = i + L;
  if (up >= N || G.tile[up] !== T.STAIR || G.walk[up] !== 1) return false;
  const c = comps(G);
  return !sides.some(j => c[j] === c[up]);
}
// Where can a worker stand to work on tile i?
export function spots(G, i, kind) {
  const w = G.walk, t = G.tile, o = near8(i).filter(j => w[j] === 1);
  if (kind === 'stair' || kind === 'smooth') {
    if (i + L < N && t[i + L] === T.STAIR && w[i + L] === 1) o.push(i + L);
    if (i >= L && t[i - L] === T.STAIR && w[i - L] === 1) o.push(i - L);
  }
  if ((kind === 'ramp' || kind === 'wall') && i + L < N && t[i + L] === T.AIR) for (const j of near8(i)) if (w[j + L] === 1) o.push(j + L); // from the rim of a hollow
  if (kind === 'chop' && i >= L) for (const j of near8(i - L)) if (t[j] === T.RAMP && w[j] === 1) o.push(j); // a tree on a knoll
  if (kind === 'wall' || kind === 'unmake') ladders(G, i, o);
  if (kind === 'dig' && stairOver(G, i, o)) o.push(i + L);
  const onTop = w[i] === 1 && kind !== 'wall' && (kind !== 'pit' || !o.length);
  if (onTop) o.push(i);
  return o;
}
// Walls go up from a ladder, and so do things that hang high. Everything else needs a floor beside it.
export const footing = type => (BUILD[type].cons || type === 'pane' || type === 'banner' ? 'wall' : 'any');
const DLAB = { dig: 'dig', stair: 'dig', ramp: 'dig', pit: 'dig', chop: 'chop', pick: 'gather', smooth: 'engrave', engrave: 'engrave', unmake: 'build' };

// ---- choosing work ----
// Each offer has a cost. The cheapest offer that can be started wins.
// Urgent marks and urgent dumping (RUSH) come before everyday work at any cost, but not before levers and siege engines (HOLD) or the care of the hurt.
const RUSH = 1, HOLD = 2;
class Hunt {
  constructor(G, u) { this.G = G; this.u = u; this.c = comps(G); this.me = this.c[u.i]; this.cost = 1e9; this.go = null; this.top = 0; }
  reach(list) { for (const j of list) if (this.c[j] === this.me) return true; return false; }
  bid(cost, fn, top = 0) { this.cost = cost; this.go = fn; this.top = top; }
}
// An offer can fall through, for example when a part is missing. Then the next best offer gets its chance at once.
// After four of those, there is still fishing and the like.
export function findWork(G, u) {
  for (let k = 0; k < 4; k++) { const r = tryWork(G, u); if (r !== 'fell through') return r; }
  const h = new Hunt(G, u);
  seekSpare(h, u.lab);
  return !!h.go && h.go() !== false && !!u.job;
}
function tryWork(G, u) {
  const h = new Hunt(G, u), lab = u.lab;
  if (h.me === 0) return false;
  if (lab.dig || lab.chop || lab.gather || lab.engrave || lab.build) seekMarks(h, lab);
  seekBuildings(h, lab);
  if (lab.farm) seekFarms(h);
  if (lab.dig || lab.chop || lab.gather || lab.engrave || lab.build) seekMarks(h, lab, true);
  if (lab.haul) seekHauls(h);
  const cost = h.cost;
  if (h.top === RUSH) h.cost = 1e9; // the hurt do not wait, however far away they are
  seekCare(h, lab);
  if (h.top === RUSH) h.cost = cost;
  seekRiddle(h);
  if (h.top !== RUSH && (lab.herd || lab.butcher || lab.cheese || lab.train)) seekHerds(h, lab);
  if (h.top !== RUSH && h.cost > 60) seekSpare(h, lab);
  if (!h.go) return false;
  const ok = h.go();
  if (ok === false && !u.job) return 'fell through';
  return !!u.job;
}
function seekMarks(h, lab, rush = false) { // the urgent marks have a turn of their own, after everyday work
  const { G, u } = h;
  for (const [i, d] of G.desig) {
    const l = DLAB[d.t];
    if (d.w || d.fail > G.tick || !lab[l] || rush !== d.p < 0) continue;
    const cost = dist(u.i, i) + 8 - Math.min(8, skill(u, l)) + (d.p || 0) * 12;
    const first = rush && h.top === 0; // it takes the place of any everyday work
    if ((!first && cost >= h.cost) || !allowed(G, u, i) || !h.reach(spots(G, i, d.t))) continue;
    h.bid(cost, () => { d.w = u.id; assign(G, u, { type: 'desig', d: i, at: i, lab: l }); }, rush ? RUSH : 0);
  }
}
function buildSel(b) {
  if (!b.mat) return null;
  return (n, x) => {
    if (n[0] !== 'any' && n[0] !== 'rock') return true;
    if (b.mat === 'blocks') return x.t === 'block';
    if (b.mat === 'wood') return x.t === 'log' || MATS[x.m].k === 'wood';
    if (b.mat === 'stone') return MATS[x.m].k !== 'wood';
    return MATS[x.m].n === b.mat;
  };
}
// A great work takes a share of the folk, and fewer when food or drink runs short. More may join when they have nothing else to do.
export const HANDS = [['A few', .15], ['Some', .35], ['Most', .8]];
const hungry = G => folk(G).length * 9 + 20;
function crewCost(h, b) {
  const { G } = h;
  if (h.crew === undefined) {
    const l = folk(G).filter(u => !u.child);
    h.crew = l.filter(u => u.job && u.job.type === 'build' && (G.buildings.get(u.job.b) || {}).wk).length;
    const food = countFood(G);
    h.short = food < l.length * 3 || countDrink(G) < l.length;
    h.plenty = food >= hungry(G);
    h.all = l.length;
  }
  const w = G.works.find(q => q.id === b.wk), share = h.short ? HANDS[0][1] : HANDS[w && w.hands !== undefined ? w.hands : 1][1];
  if (h.crew < Math.max(1, Math.ceil(h.all * share))) return 4;
  return h.plenty ? 55 : 1e9; // while food is low, idle folk had better go fishing
}
function seekBuildings(h, lab) {
  const { G, u } = h;
  for (const b of G.buildings.values()) {
    if (b.w || b.wait > G.tick) continue;
    const at = mid(b), B = BUILD[b.type], base = dist(u.i, at);
    if (base - 25 >= h.cost || !allowed(G, u, at)) continue;
    if (b.undo) { if (lab.build && base + 4 < h.cost && h.reach(spots(G, at, 'any'))) h.bid(base + 4, () => { b.w = u.id; assign(G, u, { type: 'undo', b: b.id, at, lab: 'build' }); }); continue; }
    if (!b.built) {
      const cost = base + (b.wk && lab.build ? crewCost(h, b) : 4);
      if (lab.build && cost < h.cost && h.reach(spots(G, at, footing(b.type)))) h.bid(cost, () => startBuild(G, u, b, B, at));
      continue;
    }
    if (b.type === 'trap' && b.sprung && (lab.mechanic || lab.build) && base + 9 < h.cost && h.reach([at])) h.bid(base + 9, () => fetchTo(G, u, b, [['boulder']], { type: 'reload', b: b.id, at, lab: 'mechanic' }));
    if ((b.type === 'wtrap' || b.type === 'ctrap') && b.sprung && lab.mechanic && base + 9 < h.cost && h.reach([at])) h.bid(base + 9, () => (b.type === 'ctrap' ? fetchTo(G, u, b, [['cage']], { type: 'reload', b: b.id, at, lab: 'mechanic' }) : takeB(G, u, b, { type: 'reload', b: b.id, at, lab: 'mechanic' })));
    if (b.want && lab.haul && base + 6 < h.cost && h.reach([at])) { const it = G.items.get(b.want); if (!it || !free(it)) { if (!it || it.forbid) b.want = 0; } else if (h.c[it.i] === h.me) h.bid(base + 6, () => { b.w = u.id; assign(G, u, { type: 'show', b: b.id, at, lab: 'haul' }, [it]); }); }
    if (b.pull && base - 20 < h.cost && h.reach(spots(G, at, 'any'))) h.bid(base - 20, () => takeB(G, u, b, { type: 'pull', b: b.id, at, lab: 'lever' }), HOLD);
    if (b.type === 'pump' && b.crank && lab.pump && !b.on && base + 20 < h.cost && h.reach(spots(G, at, 'any'))) h.bid(base + 20, () => takeB(G, u, b, { type: 'crank', b: b.id, at, lab: 'pump' }));
    if (B.engine && lab.siege && G.foes.length && base < h.cost && h.reach([at])) h.bid(base - 15, () => fetchTo(G, u, b, [[b.type === 'ballista' ? 'dart' : 'boulder']], { type: 'fire', b: b.id, at, lab: 'siege' }), HOLD);
    if (b.holds && b.tame && lab.train && base + 8 < h.cost && h.reach(spots(G, at, 'any'))) h.bid(base + 8, () => takeB(G, u, b, { type: 'tame', b: b.id, at, lab: 'train' }));
    if (B.shop && b.orders.length && !b.hum) seekOrders(h, lab, b, at, base);
  }
}
const takeB = (G, u, b, j) => { b.w = u.id; assign(G, u, j); };
function startBuild(G, u, b, B, at) {
  let r = b.type === 'cage' ? gather(G, u, [['fullcage']]) : { miss: 1 };
  if (r.miss) r = gather(G, u, B.need, buildSel(b));
  if (r.miss) {
    // The other tiles of the same work want the same thing, so nobody needs to ask for each one.
    for (const o of b.wk ? G.buildings.values() : [b]) if (o === b || (o.wk === b.wk && o.type === b.type && !o.built && !o.w)) { o.wait = G.tick + 90; o.lack = r.miss[0]; }
    return false;
  }
  b.lack = null; b.w = u.id;
  assign(G, u, { type: 'build', b: b.id, at, lab: 'build' }, r.got);
  return true;
}
function fetchTo(G, u, b, need, j) {
  const r = gather(G, u, need);
  if (r.miss) { b.wait = G.tick + 100; b.lack = r.miss[0]; return false; }
  b.lack = null; b.w = u.id;
  assign(G, u, j, r.got);
  return true;
}
function seekOrders(h, lab, b, at, base) {
  const { G, u } = h;
  for (const o of b.orders) {
    const r = RECIPES[o.r];
    if (!lab[r.lab] || o.wait > G.tick || o.pause) continue;
    if (b.master && b.master !== u.id) continue;
    const cost = base + 8 - skill(u, r.lab) * 2;
    if (cost >= h.cost || !h.reach([at])) continue;
    if (o.mode === 'keep' && stockOf(G, r, o) >= o.n) { o.wait = G.tick + 60; continue; }
    if (!landHas(G, r)) { o.wait = G.tick + 300; o.lack = r.special; continue; }
    h.bid(cost, () => {
      const g = gather(G, u, needsOf(b, r), orderSel(o, r));
      if (g.miss) { o.wait = G.tick + 80; o.lack = g.miss[1] || g.miss[0]; return false; }
      o.lack = null; b.w = u.id;
      assign(G, u, { type: 'make', b: b.id, at, o: o.id, r: o.r, lab: r.lab }, g.got);
      return true;
    });
    break;
  }
}
function seekFarms(h) {
  const { G, u, c, me } = h;
  for (const [i, f] of G.farm) {
    if (f.w || f.wait > G.tick || (f.crop && !f.ripe)) continue;
    const cost = dist(u.i, i) + (f.ripe ? 3 : 8) - skill(u, 'farm');
    if (cost >= h.cost || c[i] !== me || !allowed(G, u, i)) continue;
    if (f.ripe) { h.bid(cost, () => { f.w = u.id; assign(G, u, { type: 'reap', farm: i, at: i, lab: 'farm' }); }); continue; }
    const z = G.zones.find(q => q.id === G.zAt[i]);
    const cr = z && (z.plan ? z.plan[season(G)] : z.crop);
    if (!cr || !CROPS[cr].seasons.includes(season(G))) { f.wait = G.tick + 300; continue; }
    h.bid(cost, () => {
      const s = findItem(G, u, ['seed', cr]);
      if (!s) { f.wait = G.tick + 150; z.lack = G.tick; return false; }
      f.w = u.id;
      assign(G, u, { type: 'sow', farm: i, at: i, crop: cr, lab: 'farm' }, [s]);
      return true;
    });
  }
}

// ---- stockpiles and hauling ----
const BINNED = new Set(['bars', 'gems', 'cloth', 'goods', 'dress', 'gear']);
function room(G, z, i, cat) {
  let n = 0, bin = false;
  for (const id of G.itemsAt.get(i) || []) { const it = G.items.get(id); if (it.t === 'bin') bin = true; else n++; }
  return (bin && BINNED.has(cat) ? 12 : 3) - n - (G.incoming.get(i) || 0);
}
export const accepts = (z, it) => z.type === 'stock' && z.cats[ITEMS[it.t].cat] && (!z.minQ || (it.q || 0) >= z.minQ);
const wantsBin = (G, z) => z.cats && Object.keys(z.cats).some(c => z.cats[c] && BINNED.has(c)) && z.tiles.find(i => !itemsOn(G, i).some(it => it.t === 'bin') && !G.incoming.get(i));
export function computeLoose(G) {
  G.loose = [];
  G.incoming.clear();
  for (const u of G.units) if (!u.gone && u.job && u.job.type === 'haul') G.incoming.set(u.job.at, (G.incoming.get(u.job.at) || 0) + u.job.items.length);
  const S = zonesOf(G, 'stock'), dump = zonesOf(G, 'dump'), coffins = builts(G, 'coffin').some(b => !b.who && !b.w), open = {};
  for (const z of S) for (const c in z.cats) if (z.cats[c] && !open[c]) open[c] = z.tiles.some(i => room(G, z, i, c) > 0);
  const binZone = S.some(z => wantsBin(G, z) !== undefined);
  for (const it of G.items.values()) {
    if (!free(it) || !G.seen[it.i]) continue;
    if (it.mark === 'dump') { if (dump.length) G.loose.push(it.id); continue; }
    if (it.mole) { if (coffins) G.loose.push(it.id); continue; }
    const cat = ITEMS[it.t].cat, zi = G.zAt[it.i], z = zi && S.find(q => q.id === zi);
    if (it.t === 'bin' && binZone && !(z && wantsBinHere(z))) { G.loose.push(it.id); continue; }
    if (!open[cat] || (z && accepts(z, it))) continue;
    // A field of loose stone does not hide the food from the haulers.
    if (URGENT[cat] || G.loose.length < 500) G.loose.push(it.id);
  }
}
const wantsBinHere = z => Object.keys(z.cats).some(c => z.cats[c] && BINNED.has(c));
const URGENT = { food: 6, corpse: 6, drink: 8, refuse: 9 };
const canDrop = (G, u, c, i) => c[i] === c[u.i] && (!G.bAt[i] || G.walk[i] === 1) && allowed(G, u, i);
const LATER = 200; // this much more than everyday work, so it comes last
function seekHauls(h) {
  const { G, u, c, me } = h;
  let way; // whether this mole can get to a dump at all, or urgent goods would use up all their tries
  for (const id of G.loose) {
    const it = G.items.get(id);
    if (!it || !free(it) || it.hw > G.tick) continue;
    const dump = it.mark === 'dump', rush = dump && it.dp < 0;
    if (h.top === RUSH && !rush) continue;
    const cost = dist(u.i, it.i) + (it.mole ? 2 : URGENT[ITEMS[it.t].cat] || 15) + (dump && it.dp > 0 ? LATER : 0);
    const first = rush && h.top === 0; // it takes the place of any everyday work
    if ((!first && cost >= h.cost) || c[it.i] !== me || !allowed(G, u, it.i)) continue;
    if (rush) { way ??= zonesOf(G, 'dump').some(z => z.tiles.some(i => canDrop(G, u, c, i))); if (!way) continue; }
    h.bid(cost, () => haul(G, u, it), rush ? RUSH : 0);
  }
}
function haul(G, u, it) {
  if (it.mole) return bury(G, u, it);
  const c = comps(G), cat = ITEMS[it.t].cat;
  let bt = -1, bd = 1e9;
  const look = (i, extra) => { if (!canDrop(G, u, c, i)) return; const d = dist(it.i, i) + extra; if (d < bd) { bd = d; bt = i; } };
  if (it.mark === 'dump') for (const z of zonesOf(G, 'dump')) for (const i of z.tiles) look(i, 0);
  else if (it.t === 'bin') { for (const z of zonesOf(G, 'stock')) { const i = wantsBin(G, z); if (i !== undefined) look(i, 0); } }
  if (bt < 0 && it.mark !== 'dump') for (const z of zonesOf(G, 'stock')) if (accepts(z, it)) for (const i of z.tiles) { const n = room(G, z, i, cat); if (n > 0) look(i, (3 - Math.min(3, n)) * 2 + (z.prio ? -40 : 0)); }
  if (bt < 0) { it.hw = G.tick + 140; return false; }
  const its = [it], heavy = it.t === 'boulder' || it.t === 'log';
  const barrows = heavy ? [...ofType(G, 'barrow')].length : 0;
  const cap = !heavy || barrows > G.units.filter(o => o.job && o.job.barrow).length ? 4 : 1;
  if (it.mark !== 'dump' && it.t !== 'bin' && cap > 1) {
    const z = G.zones.find(q => q.id === G.zAt[bt]), left = z ? room(G, z, bt, cat) : 1;
    for (const o of itemsOn(G, it.i)) if (its.length < Math.min(cap, left) && o !== it && free(o) && !o.mark && ITEMS[o.t].cat === cat && !(o.hw > G.tick) && o.t !== 'bin') its.push(o);
  }
  G.incoming.set(bt, (G.incoming.get(bt) || 0) + its.length);
  assign(G, u, { type: 'haul', at: bt, lab: 'haul', barrow: heavy && cap > 1 ? 1 : 0 }, its);
  u.heavy = heavy && cap === 1 ? 1 : 0;
  return true;
}
function bury(G, u, it) {
  const c = comps(G), l = builts(G, 'coffin').filter(q => !q.who && !q.w && c[q.tiles[0]] === c[u.i]), b = l.find(q => inCrypt(G, q)) || l[0];
  if (!b) { it.hw = G.tick + 200; return false; }
  b.w = u.id;
  assign(G, u, { type: 'bury', b: b.id, at: b.tiles[0], lab: 'haul' }, [it]);
  return true;
}

// ---- care of the hurt ----
export function careStep(p) {
  const w = p.wo.filter(q => q.lv > 1 && (!q.done || q.inf > 20));
  if (!w.length) return null;
  if (!p.diag) return { k: 'diag', lab: 'diagnose', need: null, t: 50 };
  const stuck = w.find(q => q.x & LODGED);
  if (stuck) return { k: 'pull', w: stuck, lab: 'surgery', need: null, t: 60 };
  const bleed = w.find(q => !q.sut && q.lv > 2 && q.bl > .01);
  if (bleed) return { k: 'sut', w: bleed, lab: 'surgery', need: ['thread'], t: 70 };
  const bone = w.find(q => q.lv === 4 && !q.set && partsOf(p)[q.p].bone);
  if (bone) return { k: 'set', w: bone, lab: 'bones', need: ['splint'], t: 80 };
  const dirty = w.find(q => !q.clean);
  if (dirty) return { k: 'clean', w: dirty, lab: 'heal', need: ['soap'], opt: 1, t: 40 };
  return { k: 'done', w: w[0], lab: 'heal', need: ['cloth'], opt: 1, t: 50 };
}
const docs = { diagnose: 'diagnose', surgery: 'surgery', bones: 'bones', heal: 'heal' };
function seekCare(h, lab) {
  const { G, u } = h;
  for (const p of folk(G)) {
    if (p === u || p.care || p.berserk) continue;
    const base = dist(u.i, p.i);
    if (base - 20 >= h.cost || !h.reach([p.i])) continue;
    const st = needsCare(p) && (p.asleep || p.abed || downed(G, p)) ? careStep(p) : null;
    if (st && lab[docs[st.lab]] && allowed(G, u, p.i) && !(p.careWait > G.tick)) {
      h.bid(base - 20 - skill(u, st.lab), () => {
        let its = [];
        if (st.need) { const it = findItem(G, u, st.need); if (it) its = [it]; else if (!st.opt) { p.careWait = G.tick + 120; p.lack = st.need[0]; if (st.k === 'sut' || st.k === 'set') st.w.done = st.w.inf <= 20 && G.tick - st.w.t > TPD * 2; return false; } }
        p.care = u.id; p.lack = null;
        assign(G, u, { type: 'tend', who: p.id, at: p.i, lab: st.lab, st: st.k }, its);
        return true;
      });
      continue;
    }
    if (lab.nurse && downed(G, p) && !p.abed && !p.carriedBy) { const b = freeBed(G, p); if (b) h.bid(base - 18, () => { p.care = u.id; b.w = 0; assign(G, u, { type: 'rescue', who: p.id, at: p.i, bed: b.id, lab: 'nurse' }); }); }
    if (lab.nurse && (p.abed || downed(G, p)) && (p.hu > 55 || p.th2 > 50)) h.bid(base - 10, () => {
      const it = p.th2 > 50 ? findItem(G, u, ['drink']) : findItem(G, u, ['meal']) || findItem(G, u, ['cookable'], null, edible);
      p.care = u.id;
      assign(G, u, { type: 'feed', who: p.id, at: p.i, lab: 'nurse', wat: !it }, it ? [it] : []);
    });
  }
}
export function freeBed(G, p) {
  const z = zonesOf(G, 'hospital'), used = new Set(G.units.filter(o => o !== p && (o.abed || o.asleep)).map(o => o.i)), c = comps(G);
  const beds = builts(G, 'bed').filter(b => !used.has(b.tiles[0]) && c[b.tiles[0]] === c[p.i]);
  return beds.find(b => z.some(q => inZone(G, q, b.tiles[0]))) || beds.find(b => p.bed === b.id) || null;
}

// ---- beasts of the farm ----
function seekHerds(h, lab) {
  const { G, u, c, me } = h;
  for (const a of G.units) {
    if (a.gone || !a.tamed || a.handler || c[a.i] !== me) continue;
    const d = UNITS[a.k], cost = dist(u.i, a.i) + 6;
    if (cost >= h.cost || !allowed(G, u, a.i)) continue;
    const w = type => h.bid(cost, () => { a.handler = u.id; assign(G, u, { type, who: a.id, at: a.i, lab: { slaughter: 'butcher', milk: 'cheese', shear: 'herd', pasture: 'herd', drill: 'train' }[type], end: G.tick + 500 }); });
    if (a.cull && lab.butcher) w('slaughter');
    else if (d.milk && a.fem && !a.child && a.milkAt < G.tick && lab.cheese && [...ofType(G, 'bucket')].length) w('milk');
    else if (d.wool && !a.child && a.woolAt < G.tick && lab.herd) w('shear');
    else if (a.pen && lab.herd) { const z = G.zones.find(q => q.id === a.pen); if (z && !inZone(G, z, a.i) && !(a.penWait > G.tick)) w('pasture'); } else if (a.drill && lab.train) w('drill');
  }
}
// ---- things to do when little else presses ----
function seekSpare(h, lab) {
  const { G, u } = h, R = G.rng;
  if (lab.clean && G.dirty && G.dirty.length) { const i = G.dirty.find(q => h.c[q] === h.me && !G.units.some(o => o.job && o.job.type === 'clean' && o.job.at === q)); if (i !== undefined && allowed(G, u, i)) h.bid(50, () => { assign(G, u, { type: 'clean', at: i, lab: 'clean' }); }); }
  if (h.cost < 1e9) return;
  if (lab.haul) { const z = zonesOf(G, 'pond').find(q => q.tiles.some(i => pondLow(G, i))); if (z && G.shore.length) { const b = findItem(G, u, ['bucket']); if (b) { h.bid(70, () => { assign(G, u, { type: 'fill', z: z.id, at: b.i, lab: 'haul' }, [b]); }); return; } } }
  if (G.alarm) return;
  if (lab.hunt && G.tick % 3 === 0) {
    const prey = near(G, u, G.units.filter(p => !p.gone && !p.tamed && (UNITS[p.k].prey || p.k === 'boar') && G.seen[p.i] && dist(u.i, p.i) < 50 && allowed(G, u, p.i)), p => p.i);
    if (prey) { h.bid(80, () => { assign(G, u, { type: 'hunt', who: prey.id, at: prey.i, lab: 'hunt', end: G.tick + 600 }); }); return; }
  }
  if (lab.fish && G.shore.length && rnd(R) < .3 && countFood(G) < hungry(G)) { const s = shoreFor(G, u, true); if (s >= 0) h.bid(90, () => { assign(G, u, { type: 'fish', at: s, lab: 'fish' }); }); }
}
const pondLow = (G, i) => { let k = i; while (k >= L && G.tile[k] === T.AIR) k -= L; return k !== i && G.water[k] < 4 && G.walk[k] !== 0; };
export function shoreFor(G, u, fishing) {
  const c = comps(G), fz = fishing ? zonesOf(G, 'fishing') : [];
  let b = -1, bd = 1e9;
  for (const i of G.shore) {
    if (c[i] !== c[u.i] || !allowed(G, u, i) || (fz.length && !fz.some(z => inZone(G, z, i)))) continue;
    if (fishing && G.wells.has(i)) continue;
    const d = dist(u.i, i) + rnd(G.rng) * 5 - (!fishing && G.wells.has(i) ? 12 : 0);
    if (d < bd) { bd = d; b = i; }
  }
  return b;
}

// ---- running a job ----
const WORK = { undo: 40, build: 55, reload: 40, pull: 12, sow: 22, reap: 22, haul: 1, bury: 40, tend: 70, fish: 130, eat: 25, drink: 14, clean: 25, tame: 220, crank: 200, fire: 40, feed: 15, wear: 8, relic: 700, slaughter: 30, milk: 50, shear: 60, pasture: 4, drill: 160, pet: 20 };
const DIGT = { dig: 45, stair: 50, ramp: 50, pit: 50 }, OTHERT = { chop: 70, pick: 25, smooth: 60, engrave: 120, unmake: 40 };
function workFor(G, j) {
  if (j.type === 'make') return RECIPES[j.r].t;
  if (j.type !== 'desig') return WORK[j.type] || 50;
  return DIGT[j.k] ? DIGT[j.k] * (MATS[G.mat[j.at]].h || 1) : OTHERT[j.k];
}
export function dropJob(G, u, wait = 60) {
  const j = u.job;
  if (!j) return;
  if (j.d !== undefined) { const d = G.desig.get(j.d); if (d) d.fail = G.tick + wait + ri(G.rng, 0, 60); }
  if (j.type === 'haul') { for (const id of j.items) { const it = G.items.get(id); if (it) it.hw = G.tick + 150; } endHaul(G, j); }
  if (j.b) { const b = G.buildings.get(j.b); if (b) b.wait = G.tick + 60; }
  u.heavy = 0;
  release(G, u);
}
function endHaul(G, j) {
  const n = (G.incoming.get(j.at) || 1) - j.items.length;
  if (n > 0) G.incoming.set(j.at, n); else G.incoming.delete(j.at);
}
// Collect the next needed item. True while still fetching.
export function fetching(G, u, j) {
  if (j.f >= j.items.length) return false;
  const it = G.items.get(j.items[j.f]);
  if (!it || (it.res && it.res !== u.id)) { dropJob(G, u); return true; }
  if (it.held === u.id) { j.f++; return true; }
  if (it.i < 0) { dropJob(G, u); return true; }
  const r = go(G, u, [it.i]);
  if (r < 0) { it.hw = G.tick + 200; dropJob(G, u); return true; }
  if (r) { lift(G, u, it); j.f++; u.cd = 2; }
  return true;
}
function lift(G, u, it) {
  if (it.n > 1 && ['drink', 'meal', 'seed', 'crop', 'fish', 'meat', 'cheese'].includes(it.t) && ['eat', 'drink', 'sow', 'feed'].includes(u.job.type)) { // take one from the stack
    it.n--; it.res = 0;
    const o = { ...it };
    delete o.id; delete o.i;
    const one = addItem(G, it.t, it.m, -1, { ...o, n: 1, res: u.id, held: u.id, part: 1 });
    u.job.items[u.job.f] = one.id;
    u.carry.push(one.id);
    return;
  }
  moveItem(G, it, -1);
  it.held = u.id;
  u.carry.push(it.id);
}
// Use up food or drink. A whole barrel leaves the barrel behind.
export const consume = (G, it, i) => { if (it.part) delItem(G, it); else takeOne(G, it, i); };
const ON_WHO = new Set(['tend', 'feed', 'slaughter', 'milk', 'shear', 'pasture', 'drill']);
function goals(G, u, j, b) {
  if (j.type === 'desig') return spots(G, j.at, j.k);
  if (j.type === 'build') return spots(G, j.at, footing(b.type));
  if (['undo', 'pull', 'crank', 'tame'].includes(j.type)) return spots(G, j.at, 'any');
  if (ON_WHO.has(j.type)) {
    const p = G.unitById.get(j.who);
    if (!p || p.gone || (j.end && G.tick > j.end) || (j.type === 'tend' && !p.asleep && !p.abed && !downed(G, p))) return null;
    j.at = p.i;
    const g = near8(p.i).filter(i => G.walk[i] === 1);
    g.push(p.i);
    return g;
  }
  return [j.at];
}
export function runJob(G, u) {
  const j = u.job;
  if (SPECIAL[j.type]) return SPECIAL[j.type](G, u, j);
  const b = j.b && G.buildings.get(j.b);
  if (j.b && !b) return dropJob(G, u);
  if (fetching(G, u, j)) return undefined;
  if (j.type === 'desig') { const d = G.desig.get(j.d); if (!d) return release(G, u); j.k = d.t; }
  const g = goals(G, u, j, b);
  if (!g) return release(G, u);
  if (!g.length) return dropJob(G, u);
  const r = go(G, u, g);
  if (r < 0) return dropJob(G, u, 150);
  if (!r) return undefined;
  return work(G, u, j, b);
}
function work(G, u, j, b) {
  const sk = j.lab ? skill(u, j.lab) : 0, need = workFor(G, j);
  u.face = j.at; u.working = G.tick;
  let rate = (1 + sk * .11) * (.9 + (u.focus || 0)) * (u.stress > 60 ? .75 : 1);
  if (j.lab === 'dig') rate *= bonus(u, 'dig');
  if (j.lab === 'fish') rate *= bonus(u, 'fish');
  j.p += rate;
  if (j.type === 'desig' && DIGT[j.k]) {
    if (G.tick % 8 === 0) { sound(G, 'dig'); fx(G, j.at, '·', MATS[G.mat[j.at]].c, 5); }
    if (j.p < 3 && damp(G, u, j)) return;
  } else if (G.tick % 12 === 0 && (j.type === 'make' || j.type === 'build')) sound(G, 'tap');
  j.need = need;
  if (j.p < need) return;
  if (j.lab) train(G, u, j.lab, need / 7);
  FINISH[j.type](G, u, j, b);
}
function damp(G, u, j) {
  if (G.warned.has(j.at)) return false;
  const nb = [...near4(j.at), j.at + L < N ? j.at + L : j.at];
  if (j.k === 'pit' || j.k === 'stair') nb.push(j.at - L);
  const wet = nb.some(k => G.water[k] > 2 || (G.tile[k] === T.WALL && G.flag[k] & F.AQUIFER)), hot = nb.some(k => G.tile[k] === T.EMBER || G.mag[k] > 1);
  if (!wet && !hot) return false;
  G.warned.add(j.at);
  G.desig.delete(j.at);
  jobDone(u);
  say(G, `${u.name} stopped digging, because ${hot ? 'the rock is hot. There is lava' : 'the stone is wet. There is water'} close by! Mark the tile again to dig anyway.`, 1, j.at);
  return true;
}

const FINISH = {
  desig: finishMark,
  haul(G, u, j) { endHaul(G, j); u.heavy = 0; for (const it of carried(G, u)) { if (it.mark === 'dump') { it.mark = 0; it.forbid = 1; } moveItem(G, it, j.at); } jobDone(u); },
  bury(G, u, j, b) {
    const [it] = carried(G, u);
    b.w = 0;
    jobDone(u);
    if (!it) return;
    b.who = it.of; b.uid = it.uid;
    delItem(G, it);
    const d = G.dead.find(q => q.id === b.uid);
    if (d) d.rest = 1;
    for (const g of G.units) if (g.k === 'ghost' && g.of === b.uid) { g.gone = true; say(G, `The ghost of ${b.who} is gone, and will not come back.`, 1, j.at); }
    say(G, `${b.who} was buried.`, 0, j.at);
    for (const m of folk(G)) { m.th = m.th.filter(t => t.k !== 'unburied'); think(G, m, 'rite', 'went to a good funeral', 4, 3); }
  },
  build(G, u, j, b) {
    const its = carried(G, u), lead = its.find(it => ITEMS[it.t].cat === 'furn') || its[0];
    b.used = its.map(it => ({ t: it.t, m: it.m, q: it.q, name: it.name, desc: it.desc, val: it.val }));
    b.m = lead ? lead.m : 0; b.q = lead ? lead.q : 0; b.v = lead ? itemValue(lead) : 0; b.w = 0;
    const c = its.find(it => it.who);
    if (c) b.holds = c.who;
    its.forEach(it => delItem(G, it));
    jobDone(u);
    complete(G, b);
  },
  show(G, u, j, b) {
    const [it] = carried(G, u);
    b.w = 0; b.want = 0; jobDone(u);
    if (!it) return;
    if (b.type === 'tapestry') { hang(G, b, it); return; }
    unshow(G, b);
    moveItem(G, it, -1); it.held = it.res = b.id; b.show = it.id;
    G.roomCache.clear();
    say(G, `${itemName(it)} is now on display.`, 0, j.at);
  },
  undo(G, u, j, b) { b.w = 0; jobDone(u); removeBuilding(G, b, true); },
  reload(G, u, j, b) { carried(G, u).forEach(it => delItem(G, it)); b.sprung = false; b.w = 0; jobDone(u); },
  pull(G, u, j, b) { b.pull = false; b.w = 0; jobDone(u); if (b.type === 'bell') ringBell(G, b, u); else signal(G, b.ch, b); },
  crank(G, u, j, b) { b.w = 0; jobDone(u); },
  fire: fireEngine,
  tame(G, u, j, b) {
    b.w = 0; b.tame = 0; jobDone(u);
    const a = G.held.find(q => q.id === b.holds);
    if (!a) return;
    if (rnd(G.rng) > .4 + skill(u, 'train') * .06) { b.tame = 1; say(G, `${first(u)} is taming ${a.name}. It needs more time.`); return; }
    a.tamed = 1; a.name = `a tame ${UNITS[a.k].n}`;
    say(G, `${u.name} has tamed ${a.name}!`, 0, j.at);
  },
  sow(G, u, j) { const s = carried(G, u)[0], f = G.farm.get(j.at); if (s) takeOne(G, s, u.i); if (f) { f.w = 0; f.crop = j.crop; f.g = 0; f.sk = skill(u, 'farm'); } jobDone(u); },
  reap(G, u, j) {
    const f = G.farm.get(j.at), R = G.rng;
    jobDone(u);
    if (!f || !f.ripe) return;
    const n = 2 + (rnd(R) < .3 + f.sk * .06 ? 1 : 0) + (rnd(R) < f.sk * .05 ? 1 : 0) + (rnd(R) < f.sk * .025 ? 1 : 0);
    addItem(G, 'crop', f.crop, j.at, { n });
    addSeeds(G, f.crop, j.at, 1 + (rnd(R) < .4 ? 1 : 0));
    G.stats.crops += n;
    Object.assign(f, { ripe: false, crop: null, g: 0, w: 0 });
  },
  make,
  relic: makeRelic,
  tend(G, u, j) {
    const p = G.unitById.get(j.who), its = carried(G, u), st = p && careStep(p), s = skill(u, j.lab);
    jobDone(u);
    if (p) p.care = 0;
    if (!st || st.k !== j.st) { its.forEach(it => moveItem(G, it, u.i)); return; }
    its.forEach(it => takeOne(G, it, u.i));
    if (st.k === 'diag') p.diag = 1;
    if (st.k === 'pull') { st.w.x &= ~LODGED; st.w.bl += .02; }
    if (st.k === 'sut') { st.w.sut = 1; st.w.bl *= .3; }
    if (st.k === 'set') st.w.set = 1;
    if (st.k === 'clean') { st.w.clean = 1; if (its.length) st.w.inf = Math.max(0, st.w.inf - 25 - s * 3); else st.w.inf = Math.max(0, st.w.inf - 5); }
    if (st.k === 'done') { st.w.done = 1; st.w.ease = .6; st.w.inf = Math.min(st.w.inf, 19); if (!careStep(p)) p.diag = 0; }
    refresh(p);
    think(G, p, 'tend', 'got good medical care', 6, 3);
    meet(u, 'help');
  },
  feed(G, u, j) {
    const p = G.unitById.get(j.who), it = carried(G, u)[0];
    jobDone(u);
    if (p) p.care = 0;
    meet(u, 'help');
    if (!p) { if (it) moveItem(G, it, u.i); return; }
    if (!it || it.t === 'drink') p.th2 = Math.max(0, p.th2 - 85); else p.hu = Math.max(0, p.hu - 80);
    if (it) consume(G, it, u.i);
    think(G, p, 'fed', 'was brought food or drink in bed', 5, 2);
  },
  fish(G, u) { if (rnd(G.rng) < .5 + skill(u, 'fish') * .04) addItem(G, 'fish', G.flag[u.i] & F.OUTSIDE ? 'brook trout' : 'cave eel', u.i, { n: ri(G.rng, 1, 3) }); jobDone(u); },
  clean(G, u, j) { G.flag[j.at] &= ~F.BLOOD; if (G.flag[j.at] & F.SMOOTH) G.flag[j.at] &= ~F.MUD; G.dirty = G.dirty.filter(i => i !== j.at); jobDone(u); },
  slaughter(G, u, j) { const a = G.unitById.get(j.who); jobDone(u); if (a) die(G, a, `was butchered by ${u.name}`); },
  milk(G, u, j) { const a = G.unitById.get(j.who); jobDone(u); if (!a) return; a.handler = 0; a.milkAt = G.tick + TPD * 4; addItem(G, 'milk', 'milk', u.i); },
  shear(G, u, j) { const a = G.unitById.get(j.who); jobDone(u); if (!a) return; a.handler = 0; a.woolAt = G.tick + TPD * 12; addItem(G, 'wool', 'wool', u.i); addItem(G, 'wool', 'wool', u.i); },
  pasture(G, u, j) {
    const a = G.unitById.get(j.who), z = a && G.zones.find(q => q.id === a.pen);
    if (!z) { if (a) a.handler = 0; jobDone(u); return; }
    const c = comps(G), t = z.tiles.filter(i => c[i] === c[u.i] && G.walk[i] === 1);
    if (!t.length) { a.penWait = G.tick + 400; a.handler = 0; jobDone(u); return; }
    u.job = { type: 'lead', who: a.id, at: pick(G.rng, t), items: [], f: 0, p: 0 };
  },
  drill(G, u, j) { const a = G.unitById.get(j.who); jobDone(u); if (!a) return; a.handler = 0; if (rnd(G.rng) < .5 + skill(u, 'train') * .05) { a.drill = 0; a.warBeast = 1; a.lvl = 5; a.name = a.name.replace(/^an? /, 'a war '); say(G, `${u.name} trained ${a.name}. It will now fight for you.`, 0, u.i); } },
};
SPECIAL.lead = (G, u, j) => {
  const a = G.unitById.get(j.who);
  if (!a || a.gone) return release(G, u);
  const r = go(G, u, [j.at]);
  if (r < 0) { a.penWait = G.tick + 400; return release(G, u); }
  if (dist(a.i, u.i) > 1) { a.i = u.from; a.from = u.from; }
  a.cd = 5;
  if (r) { a.i = a.from = u.i; release(G, u); }
  return undefined;
};
SPECIAL.rescue = (G, u, j) => {
  const p = G.unitById.get(j.who), b = G.buildings.get(j.bed);
  if (!p || p.gone || !b) { if (p) p.carriedBy = 0; return release(G, u); }
  if (!j.got) {
    const r = go(G, u, [p.i]);
    if (r < 0) return release(G, u);
    if (r) { j.got = 1; p.carriedBy = u.id; release(G, p); }
    return undefined;
  }
  const r = go(G, u, [b.tiles[0]]);
  p.i = p.from = u.i; p.path = null;
  if (r < 0) { p.carriedBy = 0; return release(G, u); }
  if (r) { p.carriedBy = 0; p.abed = 1; think(G, p, 'rescued', 'was carried to safety', 10, 5); meet(u, 'help'); train(G, u, 'nurse', 20); release(G, u); }
  return undefined;
};
SPECIAL.fill = (G, u, j) => {
  if (fetching(G, u, j)) return undefined;
  const z = G.zones.find(q => q.id === j.z);
  if (!z) return release(G, u);
  if (!j.wet) {
    if (j.sh === undefined) j.sh = shoreFor(G, u);
    const r = j.sh < 0 ? -1 : go(G, u, [j.sh]);
    if (r < 0) return release(G, u);
    if (r) { j.wet = 1; u.cd = 10; }
    return undefined;
  }
  const t = z.tiles.find(i => pondLow(G, i));
  if (t === undefined) return release(G, u);
  const r = go(G, u, near8(t).filter(i => G.walk[i] === 1));
  if (r < 0) return release(G, u);
  if (r) { let k = t; while (k >= L && G.tile[k] === T.AIR) k -= L; G.water[k] = Math.min(7, G.water[k] + 2); G.active.add(k); fx(G, t, '~', '#80b0ff', 10); release(G, u); }
  return undefined;
};
SPECIAL.hunt = (G, u, j) => {
  const p = G.unitById.get(j.who);
  if (!p || p.gone || G.tick > j.end || G.alarm) return release(G, u);
  const d = dist(u.i, p.i), w = weaponOf(G, u), bolts = w && w.t === 'bow' ? bestBolts(G, u) : null;
  if (bolts && d <= 9 && sees(G, u.i, p.i)) { u.path = null; if (u.cd <= 0) { shoot(G, u, p, w, bolts); p.scare = G.tick + 80; train(G, u, 'hunt', 8); } return undefined; }
  if (d <= 1) { u.path = null; if (u.cd <= 0) { attack(G, u, p); train(G, u, 'hunt', 8); p.scare = G.tick + 80; } return undefined; }
  if (d <= 4 && !w && u.cd <= 0 && sees(G, u.i, p.i) && rnd(G.rng) < .3) { // throw a stone
    u.cd = 16; G.shots.push({ a: u.i, b: p.i, t: G.tick, n: 5, ch: '•' }); p.scare = G.tick + 80;
    if (rnd(G.rng) < .35 + skill(u, 'hunt') * .05) { strike(G, p, pickPart(G, p, 0), 5 + rnd(G.rng) * 4, 'blunt', u, `was brought down by ${u.name}`); train(G, u, 'hunt', 12); }
    return undefined;
  }
  if (G.tick % 14 === 0) u.path = null;
  if (go(G, u, [p.i, ...near8(p.i)].filter(i => G.walk[i] === 1)) < 0) release(G, u);
  return undefined;
};
function fireEngine(G, u, j, b) {
  const its = carried(G, u), at = mid(b), bolt = b.type === 'ballista', s = skill(u, 'siege');
  b.w = 0;
  jobDone(u);
  const f = G.foes.filter(q => !q.gone && range(q.i, at) > (bolt ? 1 : 6) && range(q.i, at) < 45 && (bolt || Z(q.i) !== Z(at) ? sees(G, at, q.i) : true)).sort((p, q) => dist(p.i, at) - dist(q.i, at))[0];
  if (!f || !its.length) { its.forEach(it => moveItem(G, it, at)); b.wait = G.tick + 20; return; }
  const m = its[0].m;
  its.forEach(it => delItem(G, it));
  G.shots.push({ a: at, b: f.i, t: G.tick, n: 4 + dist(at, f.i) / 4, ch: bolt ? '→' : '●' });
  sound(G, 'gate');
  if (rnd(G.rng) > .4 + s * .05) { line(G, `${u.name} fires the ${b.type} and misses.`, u, f); if (!bolt) addItem(G, 'boulder', m, f.i); return; }
  line(G, `${u.name} fires the ${b.type} at ${f.name}!`, u, f);
  const hit = bolt ? G.foes.filter(q => dist(q.i, f.i) < 2) : [f];
  for (const q of hit) strike(G, q, pickPart(G, q, 0), bolt ? 30 : 26, bolt ? 'pierce' : 'blunt', u, `was struck by a ${b.type}`);
  if (!bolt) addItem(G, 'boulder', m, f.i);
}

// ---- finishing a mark on the land ----
function spoil(G, u, i, t, m) {
  const R = G.rng;
  if (t !== T.WALL) return;
  if (m.k === 'stone' && rnd(R) < .42 + skill(u, 'dig') * .012) addItem(G, 'boulder', m.id, i);
  else if (m.k === 'ore' || m.k === 'fuel') addItem(G, 'ore', m.id, i);
  else if (m.k === 'gem') { addItem(G, 'gem', m.id, i); say(G, `${u.name} found ${m.n}!`, 0, i); }
  G.stats.dug++;
  if (G.flag[i] & F.AQUIFER || near4(i).some(j => G.tile[j] === T.WALL && G.flag[j] & F.AQUIFER)) G.seeps.push(i);
  G.flag[i] &= ~F.AQUIFER;
  if (m.n === 'heartsilver ore') G.deepAt = i;
  else if (m.k === 'ore' && !G.found[m.n]) { G.found[m.n] = 1; say(G, `${u.name} found ${m.n}! You can smelt it into metal.`, 1, i); }
}
const DONE = {
  dig(G, u, i, t, m) { if (t !== T.WALL) return; setTile(G, i, u.i === i + L ? T.STAIR : T.FLOOR); spoil(G, u, i, t, m); if (i + L < N && G.tile[i + L] === T.WALL) settle(G, i, crush); },
  stair(G, u, i, t, m) { setTile(G, i, T.STAIR); spoil(G, u, i, t, m); },
  ramp(G, u, i, t, m) {
    if (t !== T.WALL) return;
    setTile(G, i, T.RAMP);
    const up = i + L;
    if (up < N && [T.WALL, T.FLOOR, T.SHRUB].includes(G.tile[up]) && !G.bAt[up]) { setTile(G, up, T.AIR); settle(G, up, crush); }
    spoil(G, u, i, t, m);
  },
  pit(G, u, i, t, m) {
    if (i < L) return;
    const b = i - L;
    if (G.tile[b] === T.WALL && MATS[G.mat[b]].k !== 'bedrock') setTile(G, b, T.RAMP);
    const o = near8(i).find(j => G.walk[j] === 1);
    setTile(G, i, T.AIR);
    if (u.i === i && o !== undefined) u.i = u.from = o;
    spoil(G, u, i, t, m);
    settle(G, i, crush);
    G.compDirty = true;
  },
  chop(G, u, i, t) {
    const under = t === T.FUNGUS;
    let wood = M.lanternstalk;
    if (!under) wood = G.wood[i % L] || M.oak; else if (G.mat[i] === M.bloodcap) wood = M.bloodcap;
    if (wood === M.bloodcap) G.mat[i] = M.granite;
    setTile(G, i, T.FLOOR);
    if (G.flag[i] & F.OUTSIDE) G.flag[i] |= F.GRASS;
    for (let k = 0, n = ri(G.rng, 2, 3); k < n; k++) addItem(G, 'log', wood, i);
    G.stats.felled = (G.stats.felled || 0) + 1;
    sound(G, 'chop');
  },
  pick(G, u, i, t) {
    if (t !== T.SHRUB) return;
    const out = G.flag[i] & F.OUTSIDE, R = G.rng;
    setTile(G, i, T.FLOOR);
    if (out) G.flag[i] |= F.GRASS;
    const glad = out && G.site.align === 'glad' && rnd(R) < .1, crop = glad ? WILD_PLANTS.glad : pick(R, out ? WILD_PLANTS.over : WILD_PLANTS.under);
    addItem(G, 'crop', crop, i, { n: 1 + (rnd(R) < .35 + skill(u, 'gather') * .06 ? 1 : 0) + (rnd(R) < skill(u, 'gather') * .05 ? 1 : 0) });
    if (rnd(R) < .5) addSeeds(G, crop, i, 1);
  },
  smooth(G, u, i) { G.flag[i] = (G.flag[i] | F.SMOOTH) & ~F.MUD; G.roomCache.clear(); },
  engrave(G, u, i) {
    const R = G.rng, ev = pick(R, G.world.events), q = qualityRoll(G, skill(u, 'engrave'));
    G.flag[i] |= F.ENGRAVED;
    const own = pick(R, ['a creature admiring a pebble', 'an enormous beet', 'three weasels falling down a hole', 'a door, slightly ajar', 'the moon as moles imagine it', 'a very good sandwich', 'a feast with one empty chair', 'two friends mending a boat']);
    G.engr.set(i, `${QUAL[q] ? `A ${QUAL[q]}`.replace('A e', 'An e') : 'A plain'} engraving by ${u.name}. ${rnd(R) < .75 ? `It shows this scene from the year ${ev.y}: ${plain(G.world, ev.t)}` : `It shows ${own}.`}`);
    meet(u, 'craft');
    G.roomCache.clear();
  },
  unmake(G, u, i) { unmake(G, i); },
};
function finishMark(G, u, j) {
  const i = j.at, d = G.desig.get(i), t = G.tile[i], m = MATS[G.mat[i]];
  G.desig.delete(i);
  jobDone(u);
  if (!d) return;
  DONE[d.t](G, u, i, t, m);
  G.redraw = true;
  if (t === T.WALL && G.ground) G.ground = {};
  const broke = reveal(G, i);
  if (broke > 25 && !(G.flag[i] & F.OUTSIDE)) {
    const n = (G.caves = (G.caves || 0) + 1);
    if (n <= 3) { say(G, 'You broke into a huge cave! Dangerous animals can come out of it. Wall up the hole, or keep a squad near it.', 2, i); chronicle(G, `{s${G.home}} broke into the caverns below.`); }
  }
}
