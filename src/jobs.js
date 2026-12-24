// Jobs: how moles find, travel to and finish work.
import { W, H, D, L, N, T, F, M, MATS, ITEMS, RECIPES, BUILD, CROPS, UNITS, LABORS, QUAL, TPD, itemName, itemValue } from './data.js';
import { rnd, ri, pick } from './rng.js';
import { findPath, dist, near8, near4 } from './path.js';
import * as C from './core.js';
import { relicName, relicType, plain } from './worldgen.js';
const { say, think, setTile, addItem, moveItem, delItem, useOne, skill, train, comps, release, season, sound } = C;

// Extra job handlers registered by sim.js (avoids a circular import).
export const EXT = {};
export function matches(spec, it) {
  const [k, , mn] = spec, m = MATS[it.m];
  if (mn && m.n !== mn) return false;
  switch (k) {
    case 'any': return it.t === 'boulder' || it.t === 'block' || it.t === 'log';
    case 'rock': return it.t === 'boulder' || it.t === 'block';
    case 'fuel': return it.t === 'charcoal' || (it.t === 'ore' && m.k === 'fuel');
    case 'ore': return it.t === 'ore' && !!m.bar;
    case 'brewable': return it.t === 'crop' && !!(CROPS[m.n] && CROPS[m.n].drink);
    case 'cookable': return (it.t === 'crop' && m.n !== 'silkroot') || it.t === 'meat' || it.t === 'fish';
    case 'carcass': return it.t === 'corpse' && !it.mole && !!UNITS[it.kind].meat;
    default: return it.t === k;
  }
}
export const free = it => !it.res && !it.forbid && it.i >= 0;
export function findItem(G, u, pred, not) {
  const c = comps(G), me = c[u.i]; let b = null, bd = 1e9;
  for (const it of G.items.values()) { if (!free(it) || !pred(it) || (not && not.includes(it.id))) continue; const d = dist(u.i, it.i); if (d < bd && c[it.i] === me) { bd = d; b = it; } }
  return b;
}
function gather(G, u, needs, matSel) {
  const got = [], ids = [];
  for (const n of needs) { for (let k = 0; k < (n[2] && typeof n[2] === 'number' ? n[2] : 1); k++) { const it = findItem(G, u, it => matches([n[0], null, typeof n[2] === 'string' ? n[2] : null], it) && (!matSel || matSel(n, it)), ids); if (!it) return null; got.push(it); ids.push(it.id); } }
  return got;
}
export function assign(G, u, j, items = []) { for (const it of items) it.res = u.id; j.items = items.map(i => i.id); j.f = 0; j.p = 0; u.job = j; u.path = null; }

// Where can a worker stand to work on tile i?
export function spots(G, i, kind) {
  const w = G.walk, o = near8(i).filter(j => w[j] === 1), t = G.tile;
  if (kind === 'stair' || kind === 'smooth') { if (i + L < N && t[i + L] === T.STAIR && w[i + L] === 1) o.push(i + L); if (i >= L && t[i - L] === T.STAIR && w[i - L] === 1) o.push(i - L); }
  if (w[i] === 1 && kind !== 'pit' && kind !== 'wall') o.push(i);
  if (kind === 'pit' && !o.length && w[i] === 1) o.push(i);
  if (kind === 'ramp') for (const j of near8(i)) if (t[i + L] === T.AIR && w[j + L] === 1) o.push(j + L);
  return o;
}
const DLAB = { dig: 'dig', stair: 'dig', ramp: 'dig', pit: 'dig', chop: 'chop', pick: 'gather', smooth: 'engrave', engrave: 'engrave' };
const outside = (G, i) => (G.flag[i] & F.OUTSIDE);

// ---- find work ----
export function findWork(G, u) {
  const c = comps(G), me = c[u.i], lab = u.lab; let best = null, bc = 1e9; const alarm = G.alarm;
  const reach = s => { for (const j of s) if (c[j] === me) return true; return false; };
  // designations
  if (lab.dig || lab.chop || lab.gather || lab.engrave) for (const [i, d] of G.desig) {
    if (d.w || d.fail > G.tick || !lab[DLAB[d.t]]) continue; if (alarm && outside(G, i)) continue;
    const cost = dist(u.i, i) + (d.t === 'dig' || DLAB[d.t] === 'dig' ? 8 : 12) + (DLAB[d.t] === 'dig' && skill(u, 'dig') > 2 ? -6 : 0); if (cost >= bc) continue;
    if (!reach(spots(G, i, d.t))) continue; bc = cost; best = () => { d.w = u.id; assign(G, u, { type: 'desig', d: i, at: i, lab: DLAB[d.t] }); return true; };
  }
  // buildings: construct, dismantle, bills, reload, patients
  for (const b of G.buildings.values()) {
    if (b.w || b.wait > G.tick) continue; const at = b.tiles[b.tiles.length >> 1], B = BUILD[b.type]; if (alarm && outside(G, at)) continue;
    const base = dist(u.i, at);
    if (b.undo) { if (lab.build && base + 4 < bc && reach(spots(G, at, 'any'))) { bc = base + 4; best = () => { b.w = u.id; assign(G, u, { type: 'undo', b: b.id, at }); return true; }; } continue; }
    if (!b.built) {
      if (!lab.build || base + 6 >= bc || !reach(spots(G, at, B.cons ? 'wall' : 'any'))) continue; bc = base + 6;
      best = () => { const sel = b.mat; const it = gather(G, u, B.need, sel ? (n, x) => n[0] === 'any' || n[0] === 'rock' ? (sel === 'wood' ? x.t === 'log' : x.t !== 'log') : true : null); if (!it) { b.wait = G.tick + 80; b.lack = 1; return false; } b.lack = 0; b.w = u.id; assign(G, u, { type: 'build', b: b.id, at, lab: 'build' }, it); return true; }; continue;
    }
    if (b.type === 'trap' && b.sprung && lab.build && base + 9 < bc && reach([at])) { bc = base + 9; best = () => { const it = gather(G, u, [['boulder']]); if (!it) { b.wait = G.tick + 100; return false; } b.w = u.id; assign(G, u, { type: 'reload', b: b.id, at }, it); return true; }; }
    if (b.pull && b.type === 'lever' && base - 20 < bc && reach(spots(G, at, 'any'))) { bc = base - 20; best = () => { b.w = u.id; assign(G, u, { type: 'pull', b: b.id, at }); return true; }; }
    if (B.shop && b.orders.length && !b.hum) for (const o of b.orders) {
      const R = RECIPES[o.r]; if (!lab[R.lab] || o.wait > G.tick || o.pause) continue; if (o.mode === 'keep' && stock(G, R, o) >= o.n) continue;
      const cost = base + 10 - skill(u, R.lab) * 2; if (cost >= bc || !reach([at])) continue; bc = cost;
      best = () => { const it = gather(G, u, needsOf(G, b, R), (n, x) => orderMat(o, R, n, x)); if (!it) { o.wait = G.tick + 70; o.lack = 1; return false; } o.lack = 0; b.w = u.id; assign(G, u, { type: 'make', b: b.id, at, o: o.id, r: o.r, lab: R.lab }, it); return true; }; break;
    }
  }
  // farms
  if (lab.farm) for (const [i, f] of G.farm) {
    if (f.w || f.wait > G.tick) continue; if (alarm && outside(G, i)) continue; const cost = dist(u.i, i) + (f.ripe ? 5 : 11); if (cost >= bc || c[i] !== me) continue;
    if (f.ripe) { bc = cost; best = () => { f.w = u.id; assign(G, u, { type: 'reap', farm: i, at: i, lab: 'farm' }); return true; }; }
    else if (!f.crop) { const z = G.zones.find(z => z.id === G.zAt[i]), cr = z && z.crop; if (!cr || !CROPS[cr].seasons.includes(season(G))) { f.wait = G.tick + 300; continue; } bc = cost; best = () => { const s = findItem(G, u, it => it.t === 'seed' && it.m === M[cr]); if (!s) { f.wait = G.tick + 150; z.lack = G.tick; return false; } f.w = u.id; assign(G, u, { type: 'sow', farm: i, at: i, crop: cr, lab: 'farm' }, [s]); return true; }; }
  }
  // hauling
  if (lab.haul) for (const id of G.loose) { const it = G.items.get(id); if (!it || !free(it) || it.hw > G.tick) continue; if (alarm && outside(G, it.i)) continue; const cost = dist(u.i, it.i) + (it.mole ? 4 : it.t === 'corpse' ? 12 : ITEMS[it.t].cat === 'food' ? 12 : 18); if (cost >= bc || c[it.i] !== me) continue; bc = cost; best = () => haul(G, u, it); }
  if (lab.heal) for (const p of C.moles(G)) if (p !== u && p.asleep && p.wo.length && !p.tended && dist(u.i, p.i) < bc && c[p.i] === me) { bc = dist(u.i, p.i); best = () => { p.tended = u.id; assign(G, u, { type: 'tend', who: p.id, at: p.i, lab: 'heal' }); return true; }; }
  if (!alarm && bc > 200 && lab.hunt && G.tick % 3 === 0) { const prey = G.units.filter(p => !p.gone && UNITS[p.k].prey && G.seen[p.i] && c[p.i] === me && dist(u.i, p.i) < 45).sort((a, b) => dist(u.i, a.i) - dist(u.i, b.i))[0]; if (prey) { assign(G, u, { type: 'hunt', who: prey.id, at: prey.i, lab: 'hunt', end: G.tick + 500 }); return true; } }
  if (!best && lab.fish && !alarm && G.shore && rnd(G.rng) < .25 && countFood(G) < C.moles(G).length * 7) { const s = shoreFor(G, u); if (s >= 0) { assign(G, u, { type: 'fish', at: s, lab: 'fish' }); return true; } }
  return best ? best() : false;
}
export const countFood = G => { let n = 0; for (const it of G.items.values()) if (ITEMS[it.t].eat && it.m !== M.silkroot) n += it.n; return n; };
export const countDrink = G => { let n = 0; for (const it of G.items.values()) if (it.t === 'drink') n += it.n; return n; };
export function shoreFor(G, u) { const c = comps(G); let b = -1, bd = 1e9; for (const i of G.shore) { const d = dist(u.i, i) + rnd(G.rng) * 5; if (d < bd && c[i] === c[u.i] && !(G.alarm && outside(G, i))) { bd = d; b = i; } } return b; }
function orderMat(o, R, n, x) { if (n[0] === 'bar' && !n[2]) { if (o.mat) return MATS[x.m].n === o.mat; if (['spear', 'maul', 'helm', 'mail', 'shield'].includes(R.out)) return !['gold', 'silver', 'tin'].includes(MATS[x.m].n); } if (n[0] === 'ore' && o.mat) return MATS[x.m].bar === o.mat; return true; }
export function needsOf(G, b, R) { return b.hot ? R.need.filter(n => n[0] !== 'fuel') : R.need; }
export function stock(G, R, o) { let n = 0; const mat = R.mat || (R.lab === 'smith' ? o.mat : null); const wood = R.lab === 'carpentry'; for (const it of G.items.values()) if (it.t === R.out && (!mat || MATS[it.m].n === mat) && (R.out !== 'door' && R.out !== 'table' && R.out !== 'chair' && R.out !== 'coffin' || (MATS[it.m].k === 'wood') === wood)) n += R.out === 'drink' || R.out === 'meal' ? it.n : 1; return n; }

// ---- stockpiles ----
const CAP = 4;
export function accepts(z, it) { return z.type === 'stock' && z.cats[ITEMS[it.t].cat]; }
export function computeLoose(G) {
  G.loose = []; G.incoming.clear(); for (const u of G.units) if (!u.gone && u.job && u.job.type === 'haul') G.incoming.set(u.job.at, (G.incoming.get(u.job.at) || 0) + 1);
  const S = G.zones.filter(z => z.type === 'stock'); const coffins = [...G.buildings.values()].filter(b => b.type === 'coffin' && b.built && !b.who && !b.w);
  const room = {}; for (const z of S) { z.space = 0; for (const i of z.tiles) z.space += Math.max(0, CAP - ((G.itemsAt.get(i) || []).length)); for (const c in z.cats) if (z.cats[c]) room[c] = (room[c] || 0) + z.space; }
  for (const it of G.items.values()) {
    if (!free(it)) continue; if (it.mole) { if (coffins.length) G.loose.push(it.id); continue; }
    if (!G.seen[it.i]) continue; const cat = ITEMS[it.t].cat; if (!room[cat]) continue; const zi = G.zAt[it.i]; if (zi) { const z = S.find(z => z.id === zi); if (z && accepts(z, it)) continue; } G.loose.push(it.id); if (G.loose.length > 400) break;
  }
}
function haul(G, u, it) {
  if (it.mole) { const b = [...G.buildings.values()].find(b => b.type === 'coffin' && b.built && !b.who && !b.w && comps(G)[b.tiles[0]] === comps(G)[u.i]); if (!b) { it.hw = G.tick + 200; return false; } b.w = u.id; assign(G, u, { type: 'bury', b: b.id, at: b.tiles[0], lab: 'haul' }, [it]); return true; }
  let bt = -1, bd = 1e9; const c = comps(G), me = c[u.i];
  for (const z of G.zones) if (z.type === 'stock' && accepts(z, it) && z.space > 0) for (const i of z.tiles) { const n = (G.itemsAt.get(i) || []).length + (G.incoming.get(i) || 0); if (n >= CAP || c[i] !== me || G.bAt[i]) continue; const d = dist(it.i, i) + n * 2; if (d < bd) { bd = d; bt = i; } }
  if (bt < 0) { it.hw = G.tick + 120; return false; }
  G.incoming.set(bt, (G.incoming.get(bt) || 0) + 1); assign(G, u, { type: 'haul', at: bt, lab: 'haul' }, [it]); return true;
}

// ---- travel ----
export function go(G, u, goals, lvl = 1) { // returns 1 arrived, 0 moving, -1 impossible
  if (goals.includes(u.i)) { u.path = null; return 1; }
  if (!u.path || !u.path.length || !goals.includes(u.path[u.path.length - 1])) { if (lvl === 1) { const c = comps(G); if (!goals.some(j => c[j] === c[u.i])) return -1; } u.path = findPath(G, u.i, goals, lvl); if (!u.path) return -1; if (!u.path.length) return 1; }
  if (u.cd > 0) return 0; const n = u.path[0];
  if (!G.walk[n] || G.walk[n] > lvl) { u.path = null; return 0; }
  if (G.walk[n] === 2) return 0; u.path.shift(); C.step(G, u, n); return goals.includes(u.i) ? 1 : 0;
}

// ---- run a job one tick ----
const WORK = { undo: 40, build: 60, reload: 40, pull: 15, sow: 25, reap: 25, haul: 1, bury: 40, tend: 70, fish: 130, eat: 25, drink: 15, train: 60 };
export function runJob(G, u) {
  if (EXT[u.job.type]) return EXT[u.job.type](G, u);
  const j = u.job, fail = (wait = 60) => { if (j.d !== undefined) { const d = G.desig.get(j.d); if (d) d.fail = G.tick + wait + ri(G.rng, 0, 60); } if (j.type === 'haul') { const it = G.items.get(j.items[0]); if (it) it.hw = G.tick + 150; } endHaul(G, j); if (j.type === 'tend') { const p = G.unitById.get(j.who); if (p) p.tended = 0; } release(G, u); };
  if (j.f < j.items.length) { // fetch
    const it = G.items.get(j.items[j.f]); if (!it || (it.res && it.res !== u.id)) return fail(); if (it.held === u.id) { j.f++; return; }
    const r = go(G, u, [it.i]); if (r < 0) { it.hw = G.tick + 200; return fail(); } if (r) { moveItem(G, it, -1); it.held = u.id; u.carry.push(it.id); j.f++; u.cd = 2; } return;
  }
  let g; const b = j.b && G.buildings.get(j.b); if (j.b && !b) return fail();
  if (j.type === 'desig') { const d = G.desig.get(j.d); if (!d) return release(G, u); g = spots(G, j.at, d.t); j.k = d.t; }
  else if (j.type === 'build') g = spots(G, j.at, BUILD[b.type].cons ? 'wall' : 'any'); else if (j.type === 'undo' || j.type === 'pull') g = spots(G, j.at, 'any');
  else if (j.type === 'hunt' || j.type === 'tend') { const p = G.unitById.get(j.who); if (!p || p.gone || (j.type === 'hunt' && G.tick > j.end) || (j.type === 'tend' && !p.asleep)) { if (p) p.tended = 0; return release(G, u); } if (j.type === 'hunt') { if (dist(u.i, p.i) <= 5 && ((u.i / L) | 0) === ((p.i / L) | 0)) { u.path = null; if (u.cd <= 0) { u.cd = 14; C.fx(G, p.i, '-', '#fff', 4); G.attack(G, u, p); if (!p.gone) { p.scare = G.tick + 60; } } return; } if (G.tick % 12 === 0) u.path = null; } g = near8(p.i).filter(i => G.walk[i] === 1); g.push(p.i); }
  else g = [j.at];
  if (!g.length) return fail(); const r = go(G, u, g); if (r < 0) return fail(150); if (!r || j.type === 'hunt') return;
  if (j.type === 'sleep') return; // handled by needs
  // work
  const sk = j.lab ? skill(u, j.lab) : 0; let need = WORK[j.type] || 50;
  if (j.type === 'make') need = RECIPES[j.r].t; else if (j.type === 'relic') need = 700;
  else if (j.type === 'desig') { const h = MATS[G.mat[j.at]].h || 1; need = { dig: 45 * h, stair: 50 * h, ramp: 50 * h, pit: 50 * h, chop: 70, pick: 25, smooth: 70, engrave: 130 }[j.k]; }
  u.face = j.at; u.working = G.tick; j.p += (1 + sk * .16) * (u.tr.includes('idle') ? .85 : 1) * (u.mood < 25 ? .7 : 1);
  if (j.type === 'desig' && DLAB[j.k] === 'dig') { if (G.tick % 8 === 0) { sound(G, 'dig'); C.fx(G, j.at, '·', MATS[G.mat[j.at]].c, 5); } if (j.p < 3 && damp(G, u, j)) return; } else if (G.tick % 12 === 0 && (j.type === 'make' || j.type === 'build')) sound(G, 'tap');
  j.need = need; if (j.p < need) return; if (j.lab) train(G, u, j.lab, need / 8); finish(G, u, j, b);
}
const endHaul = (G, j) => { if (j.type === 'haul') { const n = (G.incoming.get(j.at) || 1) - 1; if (n > 0) G.incoming.set(j.at, n); else G.incoming.delete(j.at); } };
function damp(G, u, j) {
  if (G.warned.has(j.at)) return false; const near = [...near4(j.at), j.at + L < N ? j.at + L : j.at]; if (j.k === 'pit' || j.k === 'stair') near.push(j.at - L);
  const wet = near.some(k => G.water[k] > 2), hot = near.some(k => G.tile[k] === T.EMBER); if (!wet && !hot) return false;
  G.warned.add(j.at); G.desig.delete(j.at); u.job = null; u.path = null; say(G, `${u.name} stopped digging: the ${hot ? 'rock is scorching' : 'stone is damp'}! Mark it again to dig anyway.`, 1, j.at); return true;
}
const done = (G, u) => { u.job = null; u.path = null; };
const carried = (G, u) => { const r = u.carry.map(id => G.items.get(id)).filter(Boolean); u.carry = []; for (const it of r) { it.res = 0; it.held = 0; } return r; };
export function qualityRoll(G, s) { let q = 0; while (q < 5 && rnd(G.rng) < .18 + s * .075 - q * .06) q++; return q; }

function finish(G, u, j, b) {
  const R = G.rng, at = j.at;
  switch (j.type) {
    case 'desig': finishDesig(G, u, j); break;
    case 'haul': { const [it] = carried(G, u); if (it) moveItem(G, it, at); endHaul(G, j); done(G, u); break; }
    case 'bury': { const [it] = carried(G, u); if (it) { b.who = it.of; delItem(G, it); say(G, `${b.who} has been laid to rest.`, 0, at); for (const m of C.moles(G)) { m.th = m.th.filter(t => t.k !== 'unburied'); think(G, m, 'rite', 'attended a decent burial', 4, 3); } } b.w = 0; done(G, u); break; }
    case 'build': { const its = carried(G, u); b.used = its.map(it => ({ t: it.t, m: it.m, q: it.q, name: it.name, desc: it.desc, val: it.val })); its.forEach(it => { delItem(G, it); }); b.m = its[0] ? its[0].m : 0; b.q = its[0] ? its[0].q : 0; b.v = its[0] ? itemValue(its[0]) : 0; b.w = 0; done(G, u); completeBuilding(G, b, u); break; }
    case 'undo': removeBuilding(G, b, true); done(G, u); break;
    case 'reload': carried(G, u).forEach(it => delItem(G, it)); b.sprung = false; b.w = 0; done(G, u); break;
    case 'pull': b.pull = false; b.w = 0; done(G, u); pullLever(G, b); break;
    case 'sow': { const s = carried(G, u)[0], f = G.farm.get(at); if (s) { if (s.n > 1) { s.n--; moveItem(G, s, u.i); } else delItem(G, s); } if (f) { f.w = 0; f.crop = j.crop; f.g = 0; f.sk = skill(u, 'farm'); } done(G, u); break; }
    case 'reap': { const f = G.farm.get(at); if (f && f.ripe) { const n = 1 + (rnd(R) < .35 + f.sk * .08 ? 1 : 0) + (rnd(R) < f.sk * .06 ? 1 : 0); addItem(G, 'crop', f.crop, at, { n }); addSeeds(G, f.crop, at, 1 + (rnd(R) < .4 ? 1 : 0)); f.ripe = false; f.crop = null; f.g = 0; f.w = 0; G.stats.crops += n; } done(G, u); break; }
    case 'make': make(G, u, j, b); break;
    case 'relic': { const its = carried(G, u); const r = { t: 'relic', m: its[0] ? its[0].m : 0, name: relicName(R), type: relicType(R) }; const val = 600 + its.reduce((a, i) => a + itemValue(i), 0) * 12 + ri(R, 0, 900); its.forEach(it => delItem(G, it)); const mats = its.map(i => MATS[i.m].n || ITEMS[i.t].n).filter((x, i, a) => a.indexOf(x) === i); const evs = G.world.events.filter(e => e.big), ev = pick(R, evs); r.desc = `A ${r.type} of ${mats.join(', ')}. ${pick(R, ['It bears an image of this scene:', 'Around the rim is written:', 'Inlaid upon it is a memory:'])} ${plain(G.world, ev.t)} ${pick(R, ['It is warm to the touch.', 'It hums faintly at dusk.', 'No one can agree on its colour.', 'It is slightly heavier than it should be.'])}`; addItem(G, 'relic', r.m, at, { name: r.name, desc: r.desc, val, q: 5, by: u.name }); chronicle2(G, `${u.name} heard the Hum and made ${r.name}, a ${r.type}.`); say(G, `${u.name} has created ${r.name}, a ${r.type}!`, 2, at); u.hum = null; b.hum = 0; b.w = 0; u.sk[j.lab] = (u.sk[j.lab] || 0) + 1500; think(G, u, 'relic', 'made a relic and is deeply content', 40, 40); for (const m of C.moles(G)) think(G, m, 'arel', 'marvelled at a new relic', 8, 6); done(G, u); break; }
    case 'tend': { const p = G.unitById.get(j.who); if (p) { p.tended = 0; p.bleed = 0; p.hp = Math.min(UNITS.mole.hp, p.hp + 6 + skill(u, 'heal') * 2); p.wo.shift(); think(G, p, 'tend', 'was looked after kindly', 6, 3); } done(G, u); break; }
    case 'fish': if (rnd(R) < .55 + skill(u, 'fish') * .05) addItem(G, 'fish', 'brook trout', u.i, { n: ri(R, 1, 2) }); done(G, u); break;
    case 'eat': { const it = carried(G, u)[0]; if (it) { const k = ITEMS[it.t].eat; u.hu = Math.max(0, u.hu - (k === 'meal' ? 85 : 60)); if (k === 'meal') think(G, u, 'meal', it.q >= 3 ? 'ate a superb meal' : 'ate a proper hot meal', 6 + it.q * 2, 2); else think(G, u, 'meal', 'ate something raw', -3, 1); if (it.t === 'crop' && rnd(R) < .7) addSeeds(G, MATS[it.m].n, u.i, 1); if (it.n > 1) { it.n--; moveItem(G, it, u.i); } else delItem(G, it); dine(G, u, at); } done(G, u); break; }
    case 'drink': { const it = carried(G, u)[0]; if (it) { u.th2 = Math.max(0, u.th2 - 85); if (u.last === it.drink) think(G, u, 'drink', 'is bored of the same old drink', -2, 1); else think(G, u, 'drink', it.q >= 3 ? 'drank something magnificent' : 'enjoyed a good drink', 5 + it.q, 2); u.last = it.drink; if (it.n > 1) { it.n--; moveItem(G, it, u.i); } else { const m = it.bm; delItem(G, it); addItem(G, 'barrel', m || M.oak, u.i); } } else { u.th2 = Math.max(0, u.th2 - 70); think(G, u, 'drink', 'had to drink plain water', -5, 1.5); } done(G, u); break; }
    case 'train': train(G, u, 'fight', 7); train(G, u, 'dodge', 4); if (u.hu > 60 || u.th2 > 60 || rnd(R) < .2) done(G, u); else j.p = 0; think(G, u, 'train', 'enjoyed a bout of practice', 2, 2); break;
    default: done(G, u);
  }
}
const chronicle2 = (G, t) => C.chronicle(G, t + ` (${G.name})`);
export function addSeeds(G, crop, at, n) { let tot = 0; for (const it of G.items.values()) if (it.t === 'seed' && it.m === M[crop]) tot += it.n; if (tot > 60) return; const l = (G.itemsAt.get(at) || []).map(id => G.items.get(id)).find(it => it.t === 'seed' && it.m === M[crop] && !it.res); if (l) l.n += n; else addItem(G, 'seed', crop, at, { n }); }
function dine(G, u, at) { const b = G.buildings.get(G.bAt[at]); if (b && b.type === 'chair') { const v = G.roomValue(G, at); think(G, u, 'dine', v > 150 ? 'dined in a magnificent hall' : v > 50 ? 'dined in a handsome room' : 'ate at a table', v > 150 ? 12 : v > 50 ? 8 : 4, 2); } else think(G, u, 'dine', 'ate without a table', -4, 1.5); }

function make(G, u, j, b) {
  const R = G.rng, r = RECIPES[j.r], its = carried(G, u), s = skill(u, r.lab), at = b.tiles[4] ?? j.at; let mat = its[0] ? its[0].m : 0;
  if (r.mat) mat = M[r.mat]; else if (j.r === 'f_smelt') mat = M[MATS[its[0].m].bar];
  const n = r.qty || 1, q = ['bed', 'table', 'chair', 'door', 'chest', 'statue', 'coffin', 'gate', 'lantern', 'trinket', 'tunic', 'spear', 'maul', 'shield', 'helm', 'mail', 'cutgem', 'cloth'].includes(r.out);
  if (r.out === 'drink') { const c = MATS[its[0].m].n; addSeeds(G, c, at, 1); const crop = its[0], bar = its[1]; addItem(G, 'drink', crop.m, at, { drink: CROPS[c].drink, n: 8, q: qualityRoll(G, s), bm: bar.m }); if (crop.n > 1) { crop.n--; moveItem(G, crop, at); its.shift(); } }
  else if (r.out === 'meal') { addItem(G, 'meal', 0, at, { n: 6, q: qualityRoll(G, s) }); for (const it of [...its]) if (it.n > 1) { it.n--; moveItem(G, it, at); its.splice(its.indexOf(it), 1); } }
  else if (j.r === 'k_butcher') { const d = UNITS[its[0].kind]; for (let k = 0; k < d.meat; k++) addItem(G, 'meat', 'flesh', at, { n: 2 }); addItem(G, 'bone', 'bone', at); if (d.meat > 1) addItem(G, 'hide', 'hide', at); }
  else for (let k = 0; k < n; k++) { const it = addItem(G, r.out, mat, at, { q: q ? qualityRoll(G, s) : 0 }); if (it.q === 5) { say(G, `${u.name} has made a masterful ${MATS[mat].n} ${ITEMS[r.out].n}!`, 0, at); think(G, u, 'mast', 'made something masterful', 12, 6); } }
  if (j.r === 'l_cloth' && its[0].n > 1) { its[0].n--; moveItem(G, its[0], at); its.shift(); }
  its.forEach(it => { if (it.n > 1 && it.t === 'crop') { it.n--; moveItem(G, it, at); } else delItem(G, it); }); G.stats.made++; G.made[r.out] = (G.made[r.out] || 0) + n;
  const o = b.orders.find(o => o.id === j.o); if (o) { if (o.mode === 'n') { o.n--; if (o.n <= 0) { b.orders.splice(b.orders.indexOf(o), 1); say(G, `${r.n}: order finished.`, 0, at); } } if (b.orders.length > 1 && b.orders.includes(o)) { b.orders.splice(b.orders.indexOf(o), 1); b.orders.push(o); } }
  b.w = 0; done(G, u);
}

function finishDesig(G, u, j) {
  const i = j.at, R = G.rng, d = G.desig.get(i), t = G.tile[i], m = MATS[G.mat[i]]; G.desig.delete(i); done(G, u); if (!d) return;
  const spoil = () => { if (t !== T.WALL) return; if (m.k === 'stone' && rnd(R) < .4) addItem(G, 'boulder', m.id, i); else if (m.k === 'ore' || m.k === 'fuel') addItem(G, 'ore', m.id, i); else if (m.k === 'gem') { addItem(G, 'gem', m.id, i); say(G, `${u.name} found ${m.n}!`, 0, i); } G.stats.dug++; if (m.n === 'heartsilver ore') G.deep(G, i); else if (m.k === 'ore' && !G.found[m.n]) { G.found[m.n] = 1; say(G, `${u.name} struck ${m.n}!`, 1, i); } };
  if (d.t === 'dig') { if (t !== T.WALL) return; setTile(G, i, T.FLOOR); spoil(); }
  else if (d.t === 'stair') { setTile(G, i, T.STAIR); spoil(); }
  else if (d.t === 'ramp') { if (t !== T.WALL) return; setTile(G, i, T.RAMP); if (i + L < N && [T.WALL, T.FLOOR, T.SHRUB].includes(G.tile[i + L]) && !G.bAt[i + L]) setTile(G, i + L, T.AIR); spoil(); }
  else if (d.t === 'pit') { if (i < L) return; setTile(G, i, T.AIR); if (G.tile[i - L] === T.WALL && MATS[G.mat[i - L]].k !== 'bedrock') { setTile(G, i - L, T.RAMP); } spoil(); G.compDirty = true; }
  else if (d.t === 'chop') { const wood = t === T.FUNGUS ? 'lanternstalk' : G.wood; setTile(G, i, T.FLOOR); if (outside(G, i)) G.flag[i] |= F.GRASS; for (let k = 0, n = ri(R, 2, 3); k < n; k++) addItem(G, 'log', wood, i); sound(G, 'chop'); }
  else if (d.t === 'pick') { if (t !== T.SHRUB) return; setTile(G, i, T.FLOOR); if (outside(G, i)) { G.flag[i] |= F.GRASS; const n = 1 + (rnd(R) < .3 + skill(u, 'gather') * .1 ? 1 : 0); addItem(G, 'crop', rnd(R) < .75 ? 'hedgeberry' : 'silkroot', i, { n }); } else addItem(G, 'crop', rnd(R) < .7 ? 'gloomcap' : 'silkroot', i, { n: 1 }); }
  else if (d.t === 'smooth') G.flag[i] |= F.SMOOTH;
  else if (d.t === 'engrave') { G.flag[i] |= F.ENGRAVED; const ev = pick(R, G.world.events), q = qualityRoll(G, skill(u, 'engrave')); G.engr.set(i, `A ${QUAL[q] || 'plain'} engraving by ${u.name}. ${rnd(R) < .75 ? `It shows this scene from the year ${ev.y}: ${plain(G.world, ev.t)}` : `It shows ${pick(R, ['a mole admiring a pebble', 'an enormous beet', 'three weasels falling down a shaft', 'a door, slightly ajar', 'the moon as moles imagine it', 'a very good sandwich'])}.`}`); }
  const broke = C.reveal(G, i); if (broke > 25) { say(G, 'You have broken into a vast cavern! Something moves in the dark.', 2, i); C.chronicle(G, `${G.name} broke into the caverns below.`); G.cavern = 1; }
  G.shoreDirty = true;
}

// ---- buildings ----
export function canPlace(G, type, x, y, z) {
  const B = BUILD[type], tiles = []; if (x < 0 || y < 0 || x + B.w > W || y + B.h > H) return null;
  for (let dy = 0; dy < B.h; dy++) for (let dx = 0; dx < B.w; dx++) { const i = x + dx + (y + dy) * W + z * L; tiles.push(i); if (G.bAt[i] || !G.seen[i]) return null; const t = G.tile[i];
    if (B.cons) { if (type === 'floor' ? t !== T.AIR && t !== T.RAMP : type === 'stair' ? ![T.FLOOR, T.AIR, T.RAMP, T.SHRUB].includes(t) : ![T.FLOOR, T.AIR, T.RAMP, T.SHRUB].includes(t)) return null; }
    else if ((t !== T.FLOOR && t !== T.SHRUB) || G.water[i] > 3) return null; }
  return tiles;
}
export function placeBuilding(G, type, x, y, z, mat) {
  const tiles = canPlace(G, type, x, y, z); if (!tiles) return null; const b = { id: G.nid++, type, tiles, built: false, w: 0, wait: 0, orders: [], mat: mat || null };
  if (type === 'gate' || type === 'lever') b.ch = G.lastCh || 0; if (type === 'gate') b.open = true; G.buildings.set(b.id, b); for (const i of tiles) { G.bAt[i] = b.id; G.desig.delete(i); } return b;
}
function completeBuilding(G, b, u) {
  const B = BUILD[b.type], i = b.tiles[0]; sound(G, 'build');
  if (B.cons) { G.buildings.delete(b.id); G.bAt[i] = 0; for (const v of G.units) if (v.i === i && b.type === 'wall' && !v.gone) { const o = near8(i).find(j => G.walk[j] === 1); if (o) v.i = v.from = o; } if (b.type === 'wall') { for (const id of [...(G.itemsAt.get(i) || [])]) { const o = near8(i).find(j => G.walk[j] === 1); if (o) moveItem(G, G.items.get(id), o); } G.water[i] = 0; } setTile(G, i, b.type === 'wall' ? T.WALL : b.type === 'floor' ? T.FLOOR : T.STAIR, b.m); G.flag[i] = (G.flag[i] | F.SMOOTH) & ~(F.GRASS | F.MUD); C.reveal(G, i); G.shoreDirty = true; return; }
  b.built = true; for (const t of b.tiles) { if (G.tile[t] === T.SHRUB) setTile(G, t, T.FLOOR); refreshWalk(G, t); }
  if (B.shop) { b.hot = (b.type === 'smelter' || b.type === 'smithy') && hotNear(G, b.tiles[4]); say(G, `${B.n} is ready.${b.hot ? ' The emberflow keeps it hot: no fuel needed!' : ''}`, 0, b.tiles[4]); } if (b.type === 'coffin') computeLoose(G);
}
const refreshWalk = C.refreshWalk;
function hotNear(G, i) { const x = i % W, y = ((i / W) | 0) % H, z = (i / L) | 0; for (let dz = -1; dz <= 1; dz++) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const a = x + dx, b = y + dy, c = z + dz; if (a >= 0 && b >= 0 && c >= 0 && a < W && b < H && c < D && G.tile[a + b * W + c * L] === T.EMBER) return true; } return false; }
export function removeBuilding(G, b, give) { for (const u of G.units) if (u.job && u.job.b === b.id) release(G, u); if (give && b.used) for (const o of b.used) addItem(G, o.t, o.m, b.tiles[0], { q: o.q, name: o.name, desc: o.desc, val: o.val }); G.buildings.delete(b.id); for (const i of b.tiles) { G.bAt[i] = 0; refreshWalk(G, i); C.wake(G, i); } for (const u of G.units) if (u.bed === b.id) u.bed = 0; }
export function pullLever(G, b) { let n = 0; for (const g of G.buildings.values()) if (g.type === 'gate' && g.built && g.ch === b.ch) { g.open = !g.open; n++; refreshWalk(G, g.tiles[0]); G.compDirty = true; C.wake(G, g.tiles[0]); if (!g.open) for (const u of G.units) if (!u.gone && u.i === g.tiles[0]) { const o = near8(u.i).find(j => G.walk[j] === 1); if (o) u.i = u.from = o; } } sound(G, 'gate'); say(G, n ? `A lever is thrown. ${n} gate${n > 1 ? 's' : ''} moved.` : 'A lever is thrown, but nothing is on its channel.', 0, b.tiles[0]); }
