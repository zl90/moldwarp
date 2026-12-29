// Hosts: bands of fighters that march over the world map, and fight wherever they meet an enemy.
// They walk on a battlefield of open ground, or into a burrow, and take their orders while the fight goes on.
import { W, H, L, UNITS, ITEMS, MATS, F, TPD, itemValue, itemName } from '../data.js';
import { rnd, pick } from '../rng.js';
import { dist, range, sees, oneStep, X, Y } from './path.js';
import { comps, meeting, say, hostile, folk, delItem, addItem, release, sound, chronicle, day, free, ofType } from './core.js';
import { step, think, bond, first, train } from './units.js';
import { go } from './jobs.js';
import { attack, shoot, weaponOf } from './combat.js';
import { downed } from './body.js';
import { edge, leave, depart, hunt, batter, trapCheck, special } from './foes.js';
import { menOf } from './squads.js';
import { sellable, migrants } from './visitors.js';
import { askBell } from './bell.js';
import { recordOf, enterMan, mergeMan, deed } from './men.js';
import { labour, yardOf, wallOf, isUp } from './posts.js';
import { legacy } from './crypt.js';

export const WILD = 'wild';
const fighters = n => `${n} ${n === 1 ? 'fighter' : 'fighters'}`;
// ---- who stands with whom ----
export function teamOf(G, u) {
  if (u.side) return G.sides[u.side] ? G.sides[u.side].team : WILD;
  if (hostile(u)) return WILD;
  if (UNITS[u.k].wild && !u.tamed) return '';
  return G.realm && G.realm.team ? G.realm.team : 'home';
}
export const bandOf = (G, u) => G.bands.find(b => b.id === u.band);
export const standing = (G, u) => !u.gone && !downed(G, u);
export const menIn = (G, b) => b.men.map(id => G.unitById.get(id)).filter(u => u && !u.gone);

// In a fight for land nobody strikes at a fighter of a player who lies on the ground, and friends tie up their wounds.
const spared = (G, u) => !!G.field && !!G.field.mercy && !!u.side && !!G.sides[u.side] && G.sides[u.side].kind === 'player' && downed(G, u);
export function tend(G, u) {
  if (!spared(G, u)) return;
  for (const w of u.wo) w.bl = 0;
  u.blood = Math.max(u.blood, 10);
  if (u.blood < 32) u.out = Math.max(u.out, G.tick + 100); // too weak to get up again in this battle
}
// ---- how a soldier of a host behaves ----
function quarry(G, u, b, my, far) {
  let best = null, bd = far;
  for (const m of G.units) {
    if (m.gone || m === u || m.peace || m.i === undefined || UNITS[m.k].ghost) continue;
    const t = teamOf(G, m);
    if (!t || t === my) continue;
    if (m.child || (m.tamed && !m.warBeast) || spared(G, m)) continue;
    const d = dist(u.i, m.i) + (u.last === m.id ? -2 : 0) + (downed(G, m) ? 9 : 0) + (m.k === 'mole' && !m.squad ? 14 : 0) + (m.k === 'trader' || m.k === 'guest' ? 30 : 0);
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}
const boltsOf = (G, u) => { const it = G.items.get(u.eq.quiver); return it && it.n > 0 ? it : null; };
function volley(G, u, m, reach) { // true when the archer used this moment to shoot
  const w = weaponOf(G, u);
  if (!w || w.t !== 'bow' || dist(u.i, m.i) <= 1 || range(u.i, m.i) > reach || !sees(G, u.i, m.i)) return false;
  let b = boltsOf(G, u);
  if (!b && u.ammo > 0) { u.ammo--; b = { id: 0, t: 'bolt', m: w.m, n: 99 }; }
  if (!b) return false;
  u.path = null;
  shoot(G, u, m, w, b);
  if (b.id && !G.items.has(b.id)) delete u.eq.quiver;
  return true;
}
// Where each of a band stands around the point that they were sent to.
function slotOf(G, u, b, at) {
  const k = Math.max(0, b.men.indexOf(u.id)), c = b.spots && b.spots.at === at ? b.spots.l : null;
  if (c) return c[k % c.length];
  const l = [], seen = new Set([at]), q = [at];
  for (let h = 0; h < q.length && l.length < b.men.length + 4 && h < 400; h++) {
    if (G.walk[q[h]] === 1) l.push(q[h]);
    if (G.walk[q[h]] !== 1 && q[h] !== at) continue;
    for (const j of oneStep(G, q[h])) if (!seen.has(j)) { seen.add(j); q.push(j); }
  }
  b.spots = { at, l: l.length ? l : [at] };
  return b.spots.l[k % b.spots.l.length];
}
export function hostTick(G, u) {
  const t = G.tick;
  if (u.cd > 0 || downed(G, u) || u.webbed > t) return undefined;
  const b = bandOf(G, u), o = b ? b.order : { k: 'leave' };
  if (!b || o.k === 'leave' || (u.until && t > u.until)) return retreat(G, u, b);
  const my = teamOf(G, u), firm = o.k === 'hold' || o.k === 'move' || o.k === 'build';
  let m = o.k === 'kill' ? G.unitById.get(o.who) : null;
  if (o.k === 'kill' && (!m || m.gone || teamOf(G, m) === my)) { b.order = { k: 'fight' }; m = null; }
  // Whoever stands right beside us comes first, whatever the order says.
  const close = quarry(G, u, b, my, firm ? 4 : 1e9);
  if (close && special(G, u, close)) return undefined;
  if (close && dist(u.i, close.i) <= 1) { u.path = null; u.last = close.id; return attack(G, u, close); }
  if (firm) {
    const f = close || nearShot(G, u, my);
    if (f && volley(G, u, f, 14)) return undefined;
    if (close && o.k !== 'move' && !o.fort) return hunt(G, u, close);
    if (o.k === 'build') return labour(G, u, o.w);
    const at = slotOf(G, u, b, o.at ?? u.i);
    if (u.i !== at) { if (go(G, u, [at], u.key ? 2 : 1) < 0) roam(G, u, .1); else if (!welcome(G, my)) trapCheck(G, u); }
    return undefined;
  }
  m = m || close;
  if (!m) return roam(G, u, .06);
  if (volley(G, u, m, 13)) return undefined;
  if (dist(u.i, m.i) <= 1) { u.path = null; return attack(G, u, m); }
  if (batter(G, u, UNITS[u.k])) return undefined;
  if (u.wait > t) return roam(G, u, .06);
  return hunt(G, u, m);
}
const welcome = (G, team) => !G.field && !!G.realm && team === G.realm.team; // friends are told where the traps are
function nearShot(G, u, my) {
  const w = weaponOf(G, u);
  if (!w || w.t !== 'bow') return null;
  let best = null, bd = 15;
  for (const m of G.units) { if (m.gone || m === u || m.peace) continue; const t = teamOf(G, m); if (!t || t === my || m.child) continue; const d = range(u.i, m.i); if (d < bd && sees(G, u.i, m.i)) { bd = d; best = m; } }
  return best;
}
function roam(G, u, p) {
  if (rnd(G.rng) >= p) return undefined;
  const n = oneStep(G, u.i);
  if (n.length) step(G, u, pick(G.rng, n));
  return undefined;
}
function retreat(G, u, b) {
  if (u.exit === undefined && b && b.edge >= 0) u.exit = b.edge;
  return leave(G, u);
}
// ---- arriving ----
// The way in: the middle of the side that the host came from.
const side = (d, max) => { if (!d) return max >> 1; return d > 0 ? max - 1 : 0; };
export function gate(G, dx, dy) {
  const c = comps(G), home = G.field ? c[G.start] : c[meeting(G)];
  const gx = side(dx, W), gy = side(dy, H);
  let best = -1, bd = 1e9;
  for (let k = 0; k < W * H; k++) {
    const x = X(k), y = Y(k);
    if (x && y && x < W - 1 && y < H - 1) continue;
    const i = k + G.surf[k] * L;
    if (G.walk[i] !== 1 || G.flag[i] & F.ICE) continue;
    const d = Math.abs(x - gx) + Math.abs(y - gy) + (c[i] === home ? 0 : 500);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
function spread(G, at, n) { // the first n standing places around a tile
  const l = [], seen = new Set([at]), q = [at];
  for (let h = 0; h < q.length && l.length < n; h++) { l.push(q[h]); for (const j of oneStep(G, q[h])) if (!seen.has(j)) { seen.add(j); q.push(j); } }
  return l.length ? l : [at];
}
function inward(G, i) { // a dozen steps from the edge, so that nobody pitches a camp on the rim of the map
  const c = comps(G), x = X(i), y = Y(i), tx = Math.max(13, Math.min(W - 14, x)), ty = Math.max(13, Math.min(H - 14, y));
  let best = i, bd = 1e9;
  for (let b = ty - 12; b <= ty + 12; b++) for (let a = tx - 12; a <= tx + 12; a++) {
    const j = a + b * W + G.surf[a + b * W] * L, d = Math.abs(a - tx) + Math.abs(b - ty);
    if (d < bd && G.walk[j] === 1 && c[j] === c[i] && !G.water[j]) { bd = d; best = j; }
  }
  return best;
}
// a: { host, side, n, dx, dy, foe, bands: [{ n, men, order }] }
export function arrive(G, a) {
  let at = a.inner ? G.start : gate(G, a.dx || 0, a.dy || 0);
  const door = at;
  if (Number.isInteger(a.at) && G.walk[a.at] === 1) at = a.at; // they were on this ground before, and stand where they stood
  if (at < 0) at = edge(G);
  if (at < 0) at = G.start;
  else if (a.calm && G.field) at = inward(G, door);
  const hall = a.calm && !G.field && at === door ? meeting(G) : -1; // guests come in by the edge of the map, and walk to where the folk gather
  const all = a.bands.reduce((s, b) => s + b.men.length, 0), fort = a.fort && isUp(G, 'fort');
  let k = 0, spots = spread(G, at, all);
  for (const b of a.bands) {
    if (!b.men.length) continue;
    if (fort) { // those who hold a fort wait behind the gate, and their archers stand over it
      const post = b.up ? wallOf(G) : yardOf(G);
      spots = spread(G, post, b.up ? b.men.length : all);
      b.order = { k: 'hold', at: post, fort: b.up ? 2 : 1 };
    }
    const band = { id: G.nid++, host: a.host, side: a.side, n: b.n, men: [], order: hall >= 0 && b.order && b.order.k === 'hold' ? { k: 'move', at: hall } : b.order || { k: 'fight' }, edge: a.inner ? gate(G, 0, 1) : door, size: b.men.length };
    for (const r of b.men) {
      const u = enterMan(G, r, spots[k++ % spots.length], { host: a.host, band: band.id, side: a.side, ...(a.foe ? { enemy: 1, raid: 1 } : {}), ...(fort ? { key: 1 } : {}) });
      if (u.peo === 'mole' || r.sapper) u.sapper = 1;
      band.men.push(u.id);
    }
    G.bands.push(band);
  }
  return at;
}
export const hostUnits = (G, host) => G.units.filter(u => u.host === host && !u.gone);
export function tidyBands(G) { // a band with nobody left is struck from the list
  if (G.bands.some(b => !menIn(G, b).length)) G.bands = G.bands.filter(b => menIn(G, b).length);
}
// ---- an assault on a burrow ----
export function assault(G, a) {
  const at = arrive(G, { ...a, foe: 1 }), n = a.bands.reduce((s, b) => s + b.men.length, 0), s = G.sides[a.side];
  if (!G.assault) G.assault = { t: G.tick, hosts: [], side: a.side, k0: G.stats.deaths, adults: folk(G).filter(u => !u.child).length, n: 0, over: '' };
  G.assault.hosts.push(a.host); G.assault.n += n;
  G.alarm = true;
  sound(G, 'drum');
  say(G, `${s ? s.n : 'An enemy'} is attacking your burrow with ${fighters(n)}!`, 2, at, 'fight');
  askBell(G, 'danger');
  chronicle(G, `${s ? s.n : 'An enemy'} attacked {s${G.home}} with ${fighters(n)}.`);
}
export const lossLimit = G => Math.max(3, Math.ceil(G.assault.adults * .3));
export const breakPoint = G => Math.ceil(G.assault.n / 2); // with fewer than this on their feet, the attackers run
export const lossesOf = G => G.stats.deaths - G.assault.k0;
function assaultTick(G) {
  const a = G.assault, foes = G.units.filter(u => (u.enemy || u.peace) && u.host && !u.gone);
  if (a.over && G.tick - a.end > TPD) for (const u of foes) if (u.peace) depart(G, u); // the last of them are carried away
  if (!foes.some(u => !u.gone)) {
    if (!a.over) { deed(G, { k: 'held', side: a.side }); say(G, 'You won! The attackers are beaten, and your burrow is safe.', 2, -1, 'fight'); chronicle(G, `{s${G.home}} won against ${G.sides[a.side] ? G.sides[a.side].n : 'its enemies'}.`); for (const m of folk(G)) think(G, m, 'heldout', 'stood firm when the burrow was attacked', 14, 12); }
    G.assault = null; G.alarm = false;
    return;
  }
  if (a.over || a.broken) return;
  if (foes.filter(u => standing(G, u)).length < breakPoint(G)) {
    a.broken = 1;
    for (const b of G.bands) if (a.hosts.includes(b.host)) b.order = { k: 'leave' };
    say(G, 'The attackers are leaving the burrow.', 2, -1, 'fight');
    return;
  }
  if (lossesOf(G) >= lossLimit(G)) { yieldTo(G, 'losses'); return; }
  const guard = folk(G).some(u => u.squad && standing(G, u)) || G.units.some(u => u.host && !u.enemy && standing(G, u)), at = meeting(G);
  a.free = !guard && foes.some(u => standing(G, u) && dist(u.i, at) < 9) ? (a.free || 0) + 10 : 0;
  if (a.free >= 500) { yieldTo(G, 'taken'); return; }
  if (G.tick - a.t > TPD * 7) { say(G, 'The attack took too long. The attackers go home with nothing.', 1, -1, 'fight'); for (const b of G.bands) if (b.host && a.hosts.includes(b.host)) b.order = { k: 'leave' }; }
}
// The burrow gives in. The victors carry off a share of the goods, and nobody else is hurt.
export function yieldTo(G, why) {
  const a = G.assault;
  if (!a || a.over) return;
  a.over = why; a.end = G.tick;
  for (const u of G.units) if (u.host && !u.gone && a.hosts.includes(u.host)) { delete u.enemy; delete u.raid; u.peace = 1; u.path = null; } // both sides lay down their weapons
  for (const u of G.units) if (u.job && u.job.type === 'fight') release(G, u);
  G.alarm = !!G.raid;
  const goods = plunder(G, .12), worth = goods.reduce((s, it) => s + it.v, 0);
  for (const b of G.bands) if (a.hosts.includes(b.host)) b.order = { k: 'leave' };
  deed(G, { k: 'yield', side: a.side, why, goods });
  say(G, `Your burrow surrendered. ${G.sides[a.side] ? G.sides[a.side].n : 'The enemy'} takes goods worth ${worth} acorns and leaves.`, 2, -1, 'fight');
  chronicle(G, `{s${G.home}} surrendered to ${G.sides[a.side] ? G.sides[a.side].n : 'its enemies'}.`);
  for (const m of folk(G)) think(G, m, 'yielded', 'remembers the day that the burrow surrendered', -12, 12);
}
const light = it => { const o = { t: it.t, m: it.m, n: it.n, q: it.q }; for (const k of ['drink', 'dish', 'bm', 'name', 'desc', 'val', 'deco']) if (it[k] !== undefined) o[k] = it[k]; return o; };
function plunder(G, share) {
  const l = sellable(G).filter(it => !it.hero && it.rid === undefined && !['bell', 'panel'].includes(it.t) && ITEMS[it.t].cat !== 'food' && ITEMS[it.t].cat !== 'drink').sort((p, q) => itemValue(q) - itemValue(p) || p.id - q.id), most = G.wealth * share, out = [];
  let sum = 0;
  for (const it of l) {
    const v = itemValue(it);
    if (sum + v > most) continue;
    out.push({ ...light(it), v }); sum += v;
    delItem(G, it);
    if (out.length >= 40) break;
  }
  return out;
}
// ---- the home side of a host ----
export const ready = (G, u) => !u.child && !u.berserk && u.blood > 55 && !downed(G, u) && !u.away; // whoever sleeps is woken
function muster(G, { host, squads }) {
  const bands = [], left = [];
  for (const id of squads) {
    const s = G.squads.find(q => q.id === id);
    if (!s) continue;
    const men = menOf(G, s).filter(u => ready(G, u));
    if (!men.length) continue;
    const recs = [];
    for (const u of men) { release(G, u); u.path = null; u.asleep = 0; recs.push(recordOf(G, u)); left.push(u); G.units.splice(G.units.indexOf(u), 1); G.unitById.delete(u.id); }
    bands.push({ n: s.n, squad: s.id, men: recs });
  }
  if (!left.length) return null;
  G.away.push({ id: G.nid++, host, squad: bands[0].squad, k: 'host', back: Infinity, men: left, d: 0 });
  G.folkCache = null;
  say(G, `${left.length === 1 ? '1 mole' : `${left.length} moles`} left the burrow with ${bands.map(b => b.n).join(' and ')}.`, 1);
  chronicle(G, `${fighters(left.length)} set out from {s${G.home}}.`, 0);
  return { bands, n: left.length };
}
function mourn(G, u, how) {
  u.gone = true;
  G.dead.push({ id: u.id, n: u.name, how, t: G.tick, col: u.col, hat: u.hat, peo: u.peo, came: u.came, rest: 1, ...legacy(u) });
  G.stats.deaths++;
  say(G, `${u.name} ${how}.`, 2, -1, 'death');
  chronicle(G, `${u.name} of {s${G.home}} ${how}.`, 0);
  for (const f of folk(G)) if (f.fr.includes(u.id) || f.spouse === u.id) { think(G, f, `death${u.id}`, `is grieving for ${first(u)}`, -24, 10); if (f.spouse === u.id) f.spouse = 0; f.fr = f.fr.filter(q => q !== u.id); }
  for (const s of G.squads) s.men = s.men.filter(i => i !== u.id);
  for (const k in u.eq) { const it = G.items.get(u.eq[k]); if (it) delItem(G, it); }
}
function fell(G, { host, uid, how }) {
  const m = G.away.find(q => q.host === host), u = m && m.men.find(q => q.id === uid);
  if (!u) return;
  m.men.splice(m.men.indexOf(u), 1);
  if (!m.men.length) G.away.splice(G.away.indexOf(m), 1);
  mourn(G, u, how);
}
function homecoming(G, { host, men, dx, dy }) {
  const m = G.away.find(q => q.host === host);
  if (!m) return 0;
  let at = gate(G, dx || 0, dy || 0);
  if (at < 0) at = meeting(G);
  const spots = spread(G, at, m.men.length), back = [];
  G.away.splice(G.away.indexOf(m), 1);
  for (const u of m.men) {
    const r = men.find(q => q.uid === u.id);
    if (!r) { mourn(G, u, 'died far from home'); continue; }
    mergeMan(G, u, r);
    if (r.kills) { u.kills = u.kills || []; for (let k = 0; k < r.kills; k++) u.kills.push({ n: 'an enemy in battle', y: day(G), k: 'weasel' }); }
    u.gone = false; u.i = u.from = spots[back.length % spots.length]; u.mt = G.tick; u.job = null; u.path = null; u.cd = 0; u.hu = 45; u.th2 = 45; u.ti = 55;
    G.units.push(u); G.unitById.set(u.id, u); back.push(u);
  }
  G.folkCache = null;
  for (const u of back) { think(G, u, 'homeagain', 'came home from the war', 12, 6); train(G, u, 'fight', 40); }
  for (let k = 1; k < back.length; k++) bond(G, back[k - 1], back[k], 8);
  if (back.length) say(G, `${back.length === 1 ? '1 mole' : `${back.length} moles`} came home from the war map.`, 2, at, 'folk');
  return back.length;
}
function goods(G, { list, from, dx, dy }) {
  let at = meeting(G);
  if (dx || dy) { const g = gate(G, dx, dy); if (g >= 0) at = g; }
  let n = 0;
  for (const g of list.slice(0, 160)) { if (!ITEMS[g.t]) continue; const o = { ...g }; delete o.v; addItem(G, g.t, g.m, at, o); n += g.n || 1; }
  if (n) say(G, `${from}: ${words(list)}.`, 1, at, 'trade');
  return n;
}
export function words(list) {
  const m = new Map();
  for (const g of list) { const k = itemName({ ...g, n: 1, q: 0 }); m.set(k, (m.get(k) || 0) + (g.n || 1)); }
  const l = [...m], s = l.slice(0, 5).map(([k, n]) => (n > 1 ? `${n} × ${k}` : k));
  return s.join(', ') + (l.length > 5 ? `, and ${l.length - 5} other kinds` : '');
}
// Supplies for a claim or an outpost leave the stores. Answers what was taken, or null when there is not enough of something.
const MEANS = { log: ['log'], block: ['block'], cloth: ['cloth', 'hide'], bar: ['bar'], food: ['meal', 'crop', 'fish', 'meat', 'cheese', 'egg', 'honey'] };
const PLAIN = new Set(['silver', 'gold', 'steel', 'heartsilver']); // nobody packs these by mistake
const spare = (G, k) => MEANS[k].flatMap(t => [...ofType(G, t)]).filter(it => free(it) && !it.rid && !(k === 'bar' && PLAIN.has(MATS[it.m].n)));
export const stockFor = G => Object.fromEntries(Object.keys(MEANS).map(k => [k, spare(G, k).reduce((n, it) => n + it.n, 0)]));
function pay(G, { need }) {
  const have = stockFor(G), out = [];
  if (need.some(([k, n]) => have[k] < n)) return null;
  for (const [k, n] of need) {
    let left = n;
    for (const it of spare(G, k).sort((a, b) => (a.q || 0) - (b.q || 0) || itemValue(a) / a.n - itemValue(b) / b.n || a.id - b.id)) {
      if (left <= 0) break;
      const u = Math.min(left, it.n);
      out.push({ ...light(it), n: u });
      left -= u;
      if (u === it.n) delItem(G, it); else it.n -= u;
    }
  }
  return out;
}
// The enemies of the realm come as a horde. Inside a burrow they fight as raiders always did.
function hordeIn(G, { host, side, men, dx, dy, lord, title }) {
  let e = gate(G, dx || 0, dy || 0);
  if (e < 0) e = edge(G);
  if (e < 0) return;
  const spots = spread(G, e, men.length);
  men.forEach((r, k) => enterMan(G, r, spots[k % spots.length], { host, side, raid: 1, enemy: 1, until: G.tick + TPD * 4, exit: e }));
  G.raid = { n: men.length, k0: G.stats.deaths, civ: null, t: G.tick, host, ...(lord ? { chief: 1 } : {}) };
  G.stats.raids = (G.stats.raids || 0) + 1; G.lastRaid = G.tick;
  sound(G, 'drum');
  say(G, `${title} attacked your burrow with ${fighters(men.length)}!`, 2, e, 'fight');
  chronicle(G, `${title} attacked {s${G.home}} with ${fighters(men.length)}.`);
  askBell(G, 'danger');
}
// ---- the watch over all of it ----
export function hostWatch(G) {
  if (G.bands.length) tidyBands(G);
  if (G.assault) assaultTick(G);
}

// ---- orders ----
const whole = Number.isInteger, tile = (G, i) => whole(i) && i >= 0 && i < G.walk.length && G.walk[i] === 1;
function command(G, a, by) {
  const l = G.bands.filter(b => b.side === by && (a.b === 0 || b.id === a.b) && !(G.assault && (G.assault.over || (G.assault.broken && G.assault.hosts.includes(b.host)))));
  if (!l.length) return false;
  if ((a.k === 'move' || a.k === 'hold') && a.at !== undefined && !tile(G, a.at)) return false;
  for (const b of l) {
    b.spots = null;
    if (a.k === 'fight' || a.k === 'leave') b.order = { k: a.k };
    else if (a.k === 'move') b.order = { k: 'move', at: a.at };
    else if (a.k === 'hold') { const m = menIn(G, b)[0]; b.order = { k: 'hold', at: a.at ?? (m ? m.i : G.start) }; } else if (a.k === 'kill' && whole(a.who)) b.order = { k: 'kill', who: a.who };
    else return false;
    for (const u of menIn(G, b)) { u.path = null; u.wait = 0; if (a.k !== 'leave') u.exit = undefined; }
  }
  return true;
}
// What a player may order here. `by` is the side of the player.
export const WAR = {
  band: [{ b: 'int', k: 'text' }, command],
  yield: [{}, (G, a, by) => { if (!G.assault || !G.realm || by !== G.realm.side) return false; yieldTo(G, 'asked'); return true; }],
};
// When somebody joins or leaves a guild, the hosts of players inside a burrow become friends or enemies of it.
function turncoats(G) {
  if (G.field) return;
  for (const u of G.units) {
    const s = u.host && u.side ? G.sides[u.side] : null;
    if (!s || s.kind !== 'player' || u.peace) continue;
    if (s.team === G.realm.team) { delete u.enemy; delete u.raid; } else if (!u.enemy) { u.enemy = 1; u.raid = 1; }
  }
  if (!G.assault || G.units.some(u => u.enemy && u.host && !u.gone)) return;
  G.assault = null; G.alarm = false;
  say(G, 'You are on the same side now, so the fighting stops.', 2, -1, 'fight');
}
// What only the realm itself may order.
export const SYSTEM = {
  _muster: muster, _fell: fell, _home: homecoming, _goods: goods, _horde: hordeIn, _arrive: (G, a) => { arrive(G, a); }, _assault: assault,
  _merge(G, { a, b }) { const p = G.away.find(m => m.host === a), q = G.away.find(m => m.host === b); if (!p || !q) return; p.men.push(...q.men); G.away.splice(G.away.indexOf(q), 1); },
  _purge(G, { host }) {
    for (const u of G.units) if (u.host === host) { u.gone = true; for (const s in u.eq) { const it = G.items.get(u.eq[s]); if (it) delItem(G, it); } }
    G.bands = G.bands.filter(b => b.host !== host);
    if (G.raid && G.raid.host === host) G.raid = null;
    if (G.assault) { G.assault.hosts = G.assault.hosts.filter(h => h !== host); if (!G.assault.hosts.length) { G.assault = null; G.alarm = false; } }
  },
  _sides(G, { sides }) { for (const k in sides) G.sides[k] = sides[k]; turncoats(G); },
  _realm(G, { set }) { Object.assign(G.realm, set); turncoats(G); },
  _news(G, { txt, lvl, k }) { say(G, txt, lvl || 0, -1, k || 'world'); },
  _warn(G, { txt }) { sound(G, 'drum'); say(G, txt, 2, -1, 'fight'); for (const u of folk(G)) think(G, u, 'drums', 'lay awake and listened to the drums', u.fa.nerve > 60 ? -2 : -6, 2); },
  _rally(G, { host }) { for (const b of G.bands) if (b.host === host && b.order.k !== 'leave') b.order = { k: 'fight' }; }, // visitors take up arms when the enemy comes
  _withdraw(G, { host }) { for (const b of G.bands) if (b.host === host) b.order = { k: 'leave' }; for (const u of G.units) if (u.host === host && u.until) u.until = G.tick; },
  _cheer(G, { txt, v, days, key, why }) { if (txt) say(G, txt, 2, -1, 'fight'); for (const u of folk(G)) think(G, u, key || 'realmjoy', why || 'heard good news from the war', v || 12, days || 10); },
  _pay: pay,
  _toil(G, { host, w }) { for (const b of G.bands) if (b.host === host) { b.spots = null; b.order = w ? { k: 'build', w } : { k: 'hold' }; for (const u of menIn(G, b)) { u.path = null; u.spot = undefined; u.wait = 0; } } },
  _settlers(G, { n, txt }) { migrants(G, n, txt); },
  _slain(G, { ids }) { for (const id of ids) { const b = G.world.beasts[id]; if (b && b.alive && !G.units.some(u => u.beast === id && !u.gone)) { b.alive = false; b.died = G.world.year; } } }, // killed somewhere else
};
