// Squads: who serves, what they wear, what they are told to do.
import { ITEMS, MATS, TPD } from '../data.js';
import { rnd, pick } from '../rng.js';
import { dist, range, near8, sees, oneStep, Z } from './path.js';
import { SPECIAL, comps, release, assign, moveItem, day, folk, zonesOf, say, hostile, sound } from './core.js';
import { train, skill, think, meet, step, bond } from './units.js';
import { findItem, builts } from './match.js';
import { go } from './jobs.js';
import { shoot, bestBolts, weaponOf, useBolt, line } from './combat.js';
import { canUse } from './body.js';
import { wear } from './folk.js';
import { holder } from './life.js';

export const UNIFORMS = {
  heavy: { n: 'Heavy', d: 'Metal armour from head to toe, a shield and a weapon. Safe, but tiring.', slots: { weapon: 'melee', shield: 1, helm: 1, plate: 1, mail: 1, gaunt: 1, greaves: 1 } },
  light: { n: 'Light', d: 'A helmet, a mail coat, a shield and a weapon.', slots: { weapon: 'melee', shield: 1, helm: 1, mail: 1 } },
  archer: { n: 'Archer', d: 'A crossbow, a helmet and a mail coat. Needs crossbow bolts.', slots: { weapon: 'bow', helm: 1, mail: 1 } },
};
export const ORDERS = { off: 'Off duty', train: 'Train', station: 'Guard a spot', patrol: 'Patrol', kill: 'Attack an enemy' };
const NAMES = ['The Low Lanterns', 'Bramble Company', 'The Iron Whiskers', 'Dusk Watch', 'The Steady Paws', 'Kettle Guard', 'The Third Shovel', 'Old Thunder', 'The Unbeaten Drum', 'Hedge Knights'];
const MELEE = ['sword', 'axe', 'spear', 'maul', 'pick', 'dagger', 'whip'];

export function newSquad(G) {
  const used = new Set(G.squads.map(s => s.n)), n = NAMES.find(q => !used.has(q)) || `Squad ${G.squads.length + 1}`;
  const s = { id: G.nid++, n, men: [], uni: 'light', wpn: null, order: { k: 'train' } };
  G.squads.push(s);
  return s;
}
export function enlist(G, u, s) {
  discharge(G, u);
  if (!s) return;
  s.men.push(u.id);
  u.squad = s.id;
  release(G, u);
}
export function discharge(G, u) {
  const s = G.squads.find(q => q.id === u.squad);
  if (s) s.men = s.men.filter(i => i !== u.id);
  u.squad = 0;
  for (const k of ['weapon', 'shield', 'helm', 'plate', 'mail', 'gaunt', 'greaves']) {
    const it = G.items.get(u.eq[k]);
    if (it) { it.held = 0; it.res = 0; moveItem(G, it, u.i); }
    delete u.eq[k];
  }
}
export function disband(G, s) { for (const id of [...s.men]) { const u = G.unitById.get(id); if (u) discharge(G, u); } G.squads.splice(G.squads.indexOf(s), 1); }
export const squadOf = (G, u) => G.squads.find(s => s.id === u.squad);
export const menOf = (G, s) => s.men.map(i => G.unitById.get(i)).filter(u => u && !u.gone);
export function onDuty(G, u) {
  const s = squadOf(G, u);
  if (!s) return false;
  if (G.alarm || G.raid) return true;
  if (s.order.k === 'off') return false;
  if (s.order.k === 'train') return s.full || (day(G) + u.id) % 2 === 0;
  return true;
}
const worth = it => (MATS[it.m].hard || .4) * (ITEMS[it.t].ar || 1) * (1 + (it.q || 0) * .1);
const edge = it => { const m = MATS[it.m], d = ITEMS[it.t]; return d.pw * (d.kind === 'blunt' ? .6 + (m.wt || .6) * .7 : m.edge || .5) * (1 + (it.q || 0) * .08) * (it.boon || 1); };
export function equip(G, u) {
  if (u.eqAt > G.tick || !canUse(u)) return false;
  u.eqAt = G.tick + 90;
  const s = squadOf(G, u);
  if (!s) return false;
  const U = UNIFORMS[s.uni].slots;
  for (const slot in U) {
    const cur = G.items.get(u.eq[slot]), weapon = slot === 'weapon', score = weapon ? edge : worth;
    if (cur && cur.bearer === u.id) continue;
    const types = weapon ? weaponTypes(U.weapon, s) : [slot];
    const now = cur && types.includes(cur.t) ? score(cur) : 0;
    let best = null, bs = now * 1.12 + .01;
    for (const t of types) { const it = findItem(G, u, [t], null, x => score(x) > bs && (!x.hero || x.bearer === u.id)); if (it) { bs = score(it); best = it; } }
    if (best) { wear(G, u, slot, best); return true; }
  }
  if (U.weapon === 'bow' && !myBolts(G, u)) { const it = findItem(G, u, ['bolt']); if (it) { assign(G, u, { type: 'quiver', at: it.i }, [it]); return true; } }
  return false;
}
function weaponTypes(k, s) { if (k === 'bow') return ['bow']; return s.wpn ? [s.wpn] : MELEE; }
export const myBolts = (G, u) => { const it = G.items.get(u.eq.quiver); return it && it.n > 0 ? it : null; };
SPECIAL.quiver = (G, u, j) => {
  const it = G.items.get(j.items[0]);
  if (!it || it.i < 0) return release(G, u);
  const r = go(G, u, [it.i]);
  if (r < 0) return release(G, u);
  if (r) { moveItem(G, it, -1); it.held = it.res = u.id; u.eq.quiver = it.id; u.job = null; }
  return undefined;
};
// How near to their post an enemy must come before soldiers leave it. On other levels they wait, because a file of soldiers on a
// stair fights one by one. So whoever wants the top of the wall must climb to them.
const GUARD = 14;
export const nearPost = (at, i, more = 0) => dist(at, i) <= (Z(at) === Z(i) ? GUARD : 3) + more;
function target(G, u, s) {
  if (s.order.k === 'kill') { const f = G.unitById.get(s.order.who); if (f && !f.gone) return f; s.order = s.order.then || { k: 'train' }; say(G, `${s.n}: their target is gone. Their order is again: ${ORDERS[s.order.k]}.`, 1); }
  const at = s.order.k === 'station' ? s.order.at : -1, reach = G.alarm || G.raid ? 70 : 24, c = comps(G);
  let b = null, bd = reach;
  for (const f of G.foes) { if (f.gone || !hostile(f) || f === u) continue; const d = dist(u.i, f.i); if (d < bd && (at < 0 || d < 3 || nearPost(at, f.i)) && (c[f.i] === c[u.i] || sees(G, u.i, f.i))) { bd = d; b = f; } }
  return b;
}
export function soldierTick(G, u) {
  const s = squadOf(G, u);
  if (!s) return undefined;
  if (G.foes.length && s.order.k === 'station') { const r = holdPost(G, u, s); if (r !== null) return r; }
  if (G.foes.length || s.order.k === 'kill') { const f = target(G, u, s); if (f) return engage(G, u, f); }
  if (equip(G, u)) return undefined;
  const o = s.order;
  if (o.k === 'station' || o.k === 'patrol') return post(G, u, s, o);
  if (o.k === 'train' && G.tick % 10 === u.id % 10) return drill(G, u);
  if (rnd(G.rng) < .02) { const n = oneStep(G, u.i); if (n.length && u.cd <= 0) step(G, u, pick(G.rng, n)); }
  return undefined;
}
// Archers at their post stay there. They shoot at what they can see, and fight only what comes to them.
function holdPost(G, u, s) {
  const w = weaponOf(G, u);
  if (!w || w.t !== 'bow' || !myBolts(G, u)) return null;
  let f = null, bd = 15;
  for (const o of G.foes) { const d = range(u.i, o.i); if (!o.gone && o !== u && d < bd && sees(G, u.i, o.i)) { bd = d; f = o; } }
  if (f) return engage(G, u, f);
  return post(G, u, s, s.order);
}
function engage(G, u, f) {
  const w = weaponOf(G, u), d = dist(u.i, f.i), b = w && w.t === 'bow' ? myBolts(G, u) || bestBolts(G, u) : null;
  if (b && d > 1 && range(u.i, f.i) <= 14 && sees(G, u.i, f.i)) {
    u.path = null;
    if (u.cd <= 0) { shoot(G, u, f, w, b); if (b.n <= 0 || !G.items.has(b.id)) delete u.eq.quiver; }
    return undefined;
  }
  u.job = { type: 'fight', items: [], who: f.id };
  return undefined;
}
function post(G, u, s, o) {
  const pts = o.pts || [o.at], k = o.k === 'patrol' ? Math.floor(G.tick / 260) % pts.length : 0, at = pts[k];
  if (dist(u.i, at) > 3) { const g = [at, ...near8(at)].filter(i => G.walk[i] === 1); if (g.length) go(G, u, g); return undefined; }
  if (u.cd <= 0 && rnd(G.rng) < .03) { const n = oneStep(G, u.i); if (n.length) step(G, u, pick(G.rng, n)); }
  return undefined;
}
// Practice: butts for archers, posts and sparring partners for the rest.
function drill(G, u) {
  if (u.cd > 0) return undefined;
  const w = weaponOf(G, u), c = comps(G), bow = w && w.t === 'bow';
  if (bow) {
    const t = builts(G, 'target').find(b => !b.w && c[b.tiles[0]] === c[u.i]), bolts = myBolts(G, u);
    if (t && bolts) { t.w = u.id; u.job = { type: 'butts', b: t.id, at: t.tiles[0], items: [], f: 0, p: 0 }; return undefined; }
  }
  const yard = zonesOf(G, 'barracks'), pal = folk(G).find(o => o !== u && o.squad && !o.job && dist(o.i, u.i) < 25 && onDuty(G, o) && c[o.i] === c[u.i]);
  if (yard.length && pal && rnd(G.rng) < .6) {
    const at = pick(G.rng, yard[0].tiles);
    if (c[at] === c[u.i]) for (const o of [u, pal]) o.job = { type: 'spar', who: o === u ? pal.id : u.id, at, items: [], f: 0, end: G.tick + 320, lead: o === u };
    return undefined;
  }
  const d = builts(G, 'dummy').find(b => !b.w && c[b.tiles[0]] === c[u.i]);
  if (d) { d.w = u.id; u.job = { type: 'post', b: d.id, at: d.tiles[0], items: [], f: 0, p: 0 }; }
  return undefined;
}
const weaponSkill = (G, u) => { const w = weaponOf(G, u); return w ? ITEMS[w.t].skill : 'wrestle'; };
const tired = u => u.hu > 65 || u.th2 > 60 || u.ti > 78;
SPECIAL.post = (G, u, j) => {
  const r = go(G, u, near8(j.at).filter(i => G.walk[i] === 1).concat(j.at));
  if (r < 0 || tired(u) || G.foes.length) return release(G, u);
  if (!r) return undefined;
  if (G.tick % 14 === 0) { u.lunge = G.tick; u.face = j.at; train(G, u, weaponSkill(G, u), 5); train(G, u, 'fight', 3); sound(G, 'tap'); }
  if (++j.p > 300) { meet(u, 'fight'); think(G, u, 'train', 'enjoyed some fighting practice', 2, 2); release(G, u); }
  return undefined;
};
SPECIAL.butts = (G, u, j) => {
  const s = near8(j.at).flatMap(i => near8(i)).filter(i => G.walk[i] === 1 && dist(i, j.at) === 2), b = myBolts(G, u);
  const r = s.length ? go(G, u, s) : -1;
  if (r < 0 || tired(u) || !b || G.foes.length) return release(G, u);
  if (!r) return undefined;
  if (G.tick % 26 === 0) { u.lunge = G.tick; u.face = j.at; G.shots.push({ a: u.i, b: j.at, t: G.tick, n: 4, ch: '-' }); train(G, u, 'shot', 12); if (rnd(G.rng) < .3) useBolt(G, b); }
  if (++j.p > 300) { meet(u, 'fight'); release(G, u); }
  return undefined;
};
SPECIAL.spar = (G, u, j) => {
  const o = G.unitById.get(j.who);
  if (!o || o.gone || !o.job || o.job.type !== 'spar' || G.tick > j.end || tired(u) || G.foes.length) return release(G, u);
  if (dist(u.i, o.i) > 1) { if (go(G, u, j.lead ? [j.at] : [o.i, ...near8(o.i)].filter(i => G.walk[i] === 1)) < 0) release(G, u); return undefined; }
  if (G.tick % 16 === u.id % 16) {
    u.lunge = G.tick; u.face = o.i;
    train(G, u, weaponSkill(G, u), holder(G, 'captain') ? 13 : 9); // a captain teaches them train(G, u, 'fight', 4); train(G, u, 'dodge', 7);
    if (G.items.get(u.eq.shield)) train(G, u, 'shield', 7);
    if (G.items.get(u.eq.mail) || G.items.get(u.eq.plate)) train(G, u, 'armourUse', 5);
    train(G, u, 'disc', 3);
    if (skill(o, 'teach') > 2) train(G, u, weaponSkill(G, u), 5);
    train(G, u, 'teach', 1);
    if (rnd(G.rng) < .02) { line(G, `${u.name} and ${o.name} spar.`, u, o); bond(G, u, o, 4); }
  }
  meet(u, 'fight', 1);
  return undefined;
};
// Soldiers eat into their rations and get bored of long postings.
export function squadDay(G) {
  for (const s of G.squads) for (const u of menOf(G, s)) {
    if (s.order.k === 'station' && (s.since = s.since || G.tick) && G.tick - s.since > TPD * 6) think(G, u, 'posting', 'has stood guard for too long', -6, 1);
    if (s.order.k !== 'station') s.since = 0;
  }
}
