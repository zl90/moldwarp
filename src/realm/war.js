// The war for the world map: marches, meetings, sieges, towns that change hands, and the warlords’ own plans.
// Every function takes the core `C`, which holds the realm (C.R), its world (C.w) and the running battlefields.
import { DAY, VISITORS, WILD_SIDE, addHost, dropHost, hostsAt, hostile, siteOn, seatOf, isFoe, garrison, countOf, menOfHost, tell, livingLords, lordsOf, playersOf, riseLords, chief, rest, nid, chance, ri, pick, townsOf } from './state.js';
import { hordeMen } from './men.js';
import { route, crossing, apart, heading, around, lengthOf, validSquare } from './map.js';
import { siteInfo } from '../world/site.js';
import * as Claim from './claim.js';

const CLAIM = 15; // beats that the soldiers of a warlord must stand on a square to take it
const fighters = n => `${n} ${n === 1 ? 'fighter' : 'fighters'}`;
const nameOf = (R, id) => (R.sides[id] ? R.sides[id].n : 'Somebody');
export const fightAt = (R, sq) => R.fights.find(f => f.at === sq);
export const siegeOf = (R, side) => R.sieges.find(s => s.side === side);
const WAITS = 120; // beats that a war party waits for orders at its own gate, before it goes back inside
export const busy = h => h.k === 'field' || h.k === 'inside';

// ---- marching ----
export function march(C, h, to, goal = null) {
  if (busy(h) || !validSquare(C.w, to)) return false;
  const p = route(C.w, h.at, to);
  lift(C, h);
  h.stay = 0;
  h.goal = goal; h.since = C.R.t; h.claim = 0; h.work = null;
  if (!p.length) { h.path = []; h.k = 'camp'; reached(C, h); return true; }
  h.k = 'march'; h.path = p; h.due = C.R.t + crossing(C.w, h.at, p[0]);
  return true;
}
export function halt(C, h) { if (h.k === 'march') { h.k = 'camp'; h.path = []; h.goal = null; h.since = C.R.t; atGate(C, h); } }
// Whoever comes to their own gate goes in, however they got there.
function atGate(C, h) {
  const own = C.R.sides[h.side];
  if (own.kind !== 'player' || own.seat !== h.at || !C.R.hosts.includes(h)) return false;
  h.k = 'home'; h.goal = null; h.path = [];
  C.home(h);
  return true;
}
export const goHome = (C, h) => { const s = C.R.sides[h.side]; return s && s.seat !== null && s.seat !== undefined ? march(C, h, s.seat, { k: 'home', to: s.seat }) : false; };
function lift(C, h) { // a host that marches off leaves its siege
  const s = C.R.sieges.find(q => q.hosts.includes(h.id));
  if (!s) return;
  s.hosts = s.hosts.filter(id => id !== h.id);
  if (!s.hosts.length) endSiege(C, s, 'The attackers left.');
}
function move(C, h) {
  const R = C.R, to = h.path.shift();
  h.from = h.at; h.at = to; h.since = R.t;
  if (h.path.length) h.due = R.t + crossing(C.w, to, h.path[0]); else h.k = 'camp';
  if (meetFoes(C, h)) return;
  C.shutLook(to, 'more'); // whoever looks at the camp again sees the newcomers too
  if (!h.path.length) reached(C, h);
}
// Two hostile hosts on one square fight for it.
function meetFoes(C, h) {
  const R = C.R, f = fightAt(R, h.at);
  if (f) { f.hosts.push(h.id); if (!f.sides.includes(h.side)) f.sides.push(h.side); h.k = 'field'; h.path = []; C.enter(f, h); return true; }
  const foes = hostsAt(R, h.at).filter(q => q !== h && !busy(q) && hostile(R, q.side, h.side) && q.k !== 'home');
  if (!foes.length) return false;
  const g = Claim.garrison(C, h);
  startFight(C, h.at, [h, ...(g ? [g] : []), ...hostsAt(R, h.at).filter(q => q !== h && !busy(q) && q.k !== 'home' && (foes.includes(q) || !hostile(R, q.side, h.side)))], g ? { lot: h.at, by: h.side, dare: 'fort' } : {});
  return true;
}
export function startFight(C, at, hosts, o = {}) { // o: a fight for land, with its square and the side that wants it
  const R = C.R, f = { id: nid(R), at, hosts: hosts.map(h => h.id), sides: [...new Set(hosts.map(h => h.side))], t: R.t, look: 0, ...(o.lot === undefined ? {} : { lot: o.lot, by: o.by, dare: o.dare, hold: o.hold || 0 }) };
  R.fights.push(f);
  for (const h of hosts) { lift(C, h); h.k = 'field'; h.path = []; h.claim = 0; }
  C.openField(f, hosts);
  const a = nameOf(R, hosts[0].side), b = hosts.find(h => hostile(R, h.side, hosts[0].side));
  if (b) for (const s of new Set(hosts.map(h => h.side))) if (R.sides[s].kind === 'player' && hosts.find(h => h.side === s).lot === undefined) C.warn(s, o.txt || `Battle ${placeOf(C, at)}! ${a} against ${nameOf(R, b.side)}.`, { fight: f.id, at });
  return f;
}
export function placeOf(C, sq) {
  const s = siteOn(C.R, C.w, sq), b = seatOf(C.R, sq);
  if (b) return `at ${b.n}`;
  return s ? `at ${s.n}` : `in ${C.w.regions[C.w.region[sq]].n}`;
}
// ---- the end of a march ----
function reached(C, h) {
  const R = C.R, g = h.goal || { k: 'go' }, own = R.sides[h.side];
  h.k = 'camp'; h.path = []; h.since = R.t;
  if (atGate(C, h)) return;
  if (g.k === 'claim' && own.kind === 'player') { const why = Claim.tryClaim(C, h); if (why) C.note(h.side, why); return; }
  const town = siteOn(R, C.w, h.at), burrow = seatOf(R, h.at);
  if (town && R.sites[town.id].side !== h.side && R.sites[town.id].pop > 0 && own.kind === 'player') { if (g.k === 'storm') storm(C, h, town); else C.arrived(h); return; }
  if (burrow && burrow.id !== h.side) { if (own.kind === 'player') { if (g.k === 'siege') besiege(C, h, burrow); else if (!visit(C, h, burrow)) C.arrived(h); } else fallUpon(C, h, burrow); return; }
  if (own.kind !== 'player') npcAt(C, h); else C.arrived(h);
}
export const canStorm = (C, side, town) => { const o = C.R.sites[town.id], s = o && o.side ? C.R.sides[o.side] : null; if (!o || !(o.pop > 0)) return false; if (s) return hostile(C.R, side, s.id) && !(s.kind === 'player' && truceBetween(C.R, side, s.id)); return isFoe(C.w, town); };
function storm(C, h, town) {
  const R = C.R;
  if (!canStorm(C, h.side, town)) { C.note(h.side, `You cannot attack ${town.n}, because it is not hostile to you.`); return; }
  const own = R.sides[R.sites[town.id].side];
  if (own && own.kind === 'player') { takeTown(C, h.side, town); return; }
  const g = garrison(R, C.w, town);
  startFight(C, h.at, [h, g]).site = town.id;
}
function takeTown(C, side, town) {
  const R = C.R, o = R.sites[town.id], was = R.sides[o.side];
  o.side = side; o.pop = Math.max(12, Math.round(o.pop * .6)); o.held = R.t;
  Claim.give(C, town.at, side);
  for (const sq of around(C.w, town.at)) if (!seatOf(R, sq) && ((was && R.land[sq] === was.id) || (!R.land[sq] && Claim.freeRing(C, sq)))) Claim.give(C, sq, side);
  if (R.sides[side].kind === 'player') C.refresh(R.sides[side]);
  tell(R, `${nameOf(R, side)} captured ${town.n}${was ? ` from ${was.n}` : ''}.`, 2);
  if (was && was.kind === 'lord') { was.site = null; was.seat = null; if (!was.dead) flee(C, was); }
}
function flee(C, lord) { // a warlord without a seat looks for another town of their kind
  const R = C.R, l = C.w.sites.filter(s => R.sites[s.id] && R.sites[s.id].pop > 0 && !R.sites[s.id].side && isFoe(C.w, s));
  if (!l.length) { lordDies(C, lord, 0, 'lost their last town and is gone for good'); return; }
  const s = pick(R.rng, l);
  lord.site = s.id; lord.seat = s.at; R.sites[s.id].side = lord.id; R.land[s.at] = lord.id; lord.wounds = 1; lord.next = R.t + DAY * 10;
  tell(R, `${lord.n} fled to ${s.n} and is building a new army there.`, 1);
}
export function lordDies(C, lord, by, how) {
  const R = C.R;
  if (lord.dead) return;
  lord.dead = R.t || 1;
  const p = R.sides[by];
  if (p) p.lords = (p.lords || 0) + 1;
  tell(R, `${lord.n}, who led ${lord.lord.horde}, ${how}.`, 3);
  for (const k in R.land) if (R.land[k] === lord.id && Number(k) !== lord.seat) delete R.land[k];
  for (const h of R.hosts.filter(q => q.side === lord.id && !busy(q))) if (h.k !== 'guard') dropHost(R, h);
  for (const s of playersOf(R)) C.sys(s.id, '_cheer', { txt: `The warlord ${lord.n} is defeated! ${lord.lord.horde[0].toUpperCase()}${lord.lord.horde.slice(1)} breaks up, and your moles are happy.`, v: by === s.id ? 24 : 12, days: 14 });
  if (lord.site !== null && R.sites[lord.site]) R.sites[lord.site].side = 0;
  if (!livingLords(R).length) { R.age.over = R.t; tell(R, `The last warlord is defeated! The ${ordinal(R.age.n)} round of the war is over. Highest score: ${leader(R)}. New warlords appear in 10 days.`, 3); }
}
const ordinal = n => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][n - 1] || `${n}th`;
const leader = R => { const l = playersOf(R).sort((a, b) => (b.score || 0) - (a.score || 0)); return l.length ? l[0].n : 'nobody'; };

// ---- burrows under attack ----
export const truceBetween = (R, a, b) => { const p = R.sides[a], q = R.sides[b]; return ((p.truce && p.truce[b]) || 0) > R.t || ((q.truce && q.truce[a]) || 0) > R.t; };
export function shielded(R, s) { return (s.day || 0) < R.rules.shieldDays || (s.folk || 0) < R.rules.shieldFolk; }
export function whyNoSiege(C, side, target) {
  const R = C.R, me = R.sides[side];
  if (!R.rules.pvp) return 'Players cannot attack each other on this Co-op server.';
  if (!hostile(R, side, target.id)) return 'This burrow belongs to your guild, so you cannot attack it.';
  if (shielded(R, target)) return 'This burrow is new or small, so nobody can attack it yet.';
  if (shielded(R, me)) return `Your own burrow is still protected. To attack players, it must be ${R.rules.shieldDays} days old and have ${R.rules.shieldFolk} moles.`;
  return truceBetween(R, side, target.id) ? 'You have a truce with this burrow. You cannot attack it until the truce ends.' : '';
}
function besiege(C, h, target) {
  const R = C.R, why = whyNoSiege(C, h.side, target);
  if (why) { C.note(h.side, why); return; }
  const old = siegeOf(R, target.id);
  if (old) {
    if (hostile(R, old.by, h.side)) return;
    old.hosts.push(h.id); h.k = 'siege';
    if (old.k === 'fight') sendIn(C, old, h);
    return;
  }
  const awake = !!C.burrow(target.id), s = { id: nid(R), side: target.id, by: h.side, at: h.at, hosts: [h.id], with: [], k: 'camp', t: R.t, due: R.t + (awake ? R.rules.warn : R.rules.window), awake };
  R.sieges.push(s); h.k = 'siege';
  tell(R, `${nameOf(R, h.side)} is about to attack ${target.n}.`, 2);
  C.warn(target.id, `${nameOf(R, h.side)} is outside your gate with ${fighters(countOf(h))}! Get ready to defend.`, { at: h.at });
  C.alarm(target.id, `${nameOf(R, h.side)} is about to attack ${target.n}, a burrow of your guild!`, { at: h.at });
  if (awake) C.sys(target.id, '_warn', { txt: `${nameOf(R, h.side)} is outside your gate with ${fighters(countOf(h))}! The attack starts in about a minute.` });
}
function sendIn(C, s, h) {
  h.k = 'inside';
  s.with = [...new Set([...(s.with || []), h.side])]; // all who fought share the end of it
  const [dx, dy] = heading(C.w, h.from, h.at);
  C.sys(s.side, '_sides', { sides: C.sidesFor([h.side]) });
  C.sys(s.side, '_assault', { host: h.id, side: h.side, dx: -dx, dy: -dy, bands: h.bands });
}
function siegeBeat(C, s) {
  const R = C.R, target = R.sides[s.side];
  let hosts = s.hosts.map(id => R.hosts.find(h => h.id === id)).filter(Boolean);
  const friends = s.k === 'done' ? [] : hosts.filter(h => !hostile(R, h.side, s.side));
  if (friends.length) { // they joined one guild during the siege
    for (const h of friends) if (h.k === 'siege') { h.k = 'camp'; h.goal = null; h.since = R.t; }
    hosts = hosts.filter(h => !friends.includes(h));
    s.hosts = hosts.map(h => h.id); s.with = (s.with || []).filter(id => hostile(R, id, s.side));
    if (!hosts.length) { endSiege(C, s, 'Both sides are in the same guild now, so the attack stopped.'); return; }
    if (!hostile(R, s.by, s.side)) s.by = hosts[0].side;
  }
  if (!hosts.length) { endSiege(C, s); return; }
  if (s.k === 'camp') {
    if (!s.awake && C.burrow(s.side)) { s.awake = true; s.due = Math.min(s.due, R.t + R.rules.grace); C.sys(s.side, '_warn', { txt: `${nameOf(R, s.by)} is outside your gate. The attack starts soon!` }); }
    if (R.t < s.due) return;
    if (!C.burrow(s.side)) { C.wake(s.side); return; }
    s.k = 'fight'; s.t1 = R.t;
    tell(R, `The attack on ${target.n} started.`, 1);
    for (const h of hosts) sendIn(C, s, h);
  }
}
export function endSiege(C, s, why) {
  const R = C.R, k = R.sieges.indexOf(s);
  if (k >= 0) R.sieges.splice(k, 1);
  if (why && R.sides[s.side]) { tell(R, `${why} ${R.sides[s.side].n} is safe.`, 1); C.sys(s.side, '_news', { txt: why, lvl: 1 }); }
}
export function siegeResult(C, side, d) {
  const R = C.R, s = siegeOf(R, side), t = R.sides[side];
  if (!s) return;
  const by = R.sides[s.by], until = R.t + R.rules.truce, all = [...new Set([s.by, ...(s.with || [])])].filter(id => R.sides[id]), names = all.map(id => nameOf(R, id)).join(' and ');
  t.truce = { ...(t.truce || {}), ...Object.fromEntries(all.map(id => [id, until])) };
  if (d.k === 'yield') {
    for (const id of all) R.sides[id].won = (R.sides[id].won || 0) + 1;
    t.lost = (t.lost || 0) + 1;
    t.tribute = { to: s.by, until: R.t + DAY * 28 };
    tell(R, `${t.n} surrendered to ${names}.`, 3);
    for (const id of all) C.warn(id, `${t.n} surrendered to ${id === s.by ? 'you' : `your ally ${by.n}`}! ${id === s.by ? 'Your' : 'Their'} fighters take some of its goods.`, { at: s.at, end: 1 });
    const h = R.hosts.find(q => s.hosts.includes(q.id) && q.side === s.by) || R.hosts.find(q => s.hosts.includes(q.id));
    if (h && d.goods.length) h.loot = [...(h.loot || []), ...d.goods];
  } else { t.won = (t.won || 0) + 1; tell(R, `${t.n} won against the attack by ${names}.`, 3); for (const id of all) { R.sides[id].lost = (R.sides[id].lost || 0) + 1; C.warn(id, `Your attack on ${t.n} failed.`, { at: s.at, end: 1 }); } }
  s.k = 'done';
}
// The hordes of the realm do not wait. They fall upon a burrow whose folk are awake, and pass by one that sleeps.
function fallUpon(C, h, target) {
  const R = C.R, room = C.burrow(target.id);
  if (!room) { h.k = 'camp'; h.goal = null; h.due = 0; turnBack(C, h); return; }
  if (room.G.raid || room.G.assault) { h.k = 'camp'; h.goal = { k: 'raid', to: h.at }; h.wait = R.t + 20; return; }
  const [dx, dy] = heading(C.w, h.from, h.at), lord = menOfHost(h).find(m => m.lord), own = R.sides[h.side];
  h.k = 'inside';
  C.sys(target.id, '_sides', { sides: C.sidesFor([h.side]) });
  C.sys(target.id, '_horde', { host: h.id, side: h.side, dx: -dx, dy: -dy, men: menOfHost(h), lord: !!lord, title: lord ? `${own.n}, leader of ${own.lord.horde},` : `Raiders from ${h.home || 'the wild'}` });
  tell(R, `${lord ? own.n : `Raiders${h.home ? ` from ${h.home}` : ''}`} attacked ${target.n}.`, 1);
}
function turnBack(C, h) {
  const own = C.R.sides[h.side], to = h.den ?? (own ? own.seat : null);
  if (to === null || to === undefined || h.at === to) { dropHost(C.R, h); return; }
  march(C, h, to, { k: 'den', to });
}
function npcAt(C, h) {
  const R = C.R, g = h.goal;
  if (g && g.k === 'den') { dropHost(R, h); return; }
  if (g && g.k === 'land') { // they stay long enough to make the square their own
    if (!Claim.defend(C, h)) h.wait = R.t + CLAIM + 5;
    return;
  }
  turnBack(C, h);
}
// ---- after a battle ----
export function fightOver(C, f, team, loot) {
  const R = C.R, hosts = f.hosts.map(id => R.hosts.find(h => h.id === id)).filter(Boolean), alive = hosts.filter(h => countOf(h) > 0);
  R.fights = R.fights.filter(q => q !== f);
  for (const h of hosts) if (!countOf(h)) { dropHost(R, h); C.lost(h); }
  const winners = alive.filter(h => R.sides[h.side].team === team), losers = alive.filter(h => !winners.includes(h));
  for (const h of alive) { h.k = 'camp'; h.path = []; h.since = R.t; }
  if (!f.fight) { for (const h of alive) if (h.goal && h.goal.k === 'go') h.goal = null; return; }
  const sides = f.sides, won = sides.filter(s => R.sides[s].team === team), beat = sides.filter(s => R.sides[s].team !== team);
  if (f.lot !== undefined && !hosts.some(h => h.lot === undefined && R.sides[h.side].kind === 'player' && h.side !== f.by)) quiet(C, f, won, beat);
  else if (team && !beat.length) tell(R, `${won.map(s => nameOf(R, s)).join(' and ')} stopped their battle ${placeOf(C, f.at)}, because they are on the same side now.`, 2);
  else if (team) {
    tell(R, `${won.map(s => nameOf(R, s)).join(' and ')} won against ${beat.map(s => nameOf(R, s)).join(' and ')} ${placeOf(C, f.at)}.`, 2);
    for (const s of won) R.sides[s].won = (R.sides[s].won || 0) + 1;
    for (const s of beat) R.sides[s].lost = (R.sides[s].lost || 0) + 1;
  } else tell(R, `Neither side won the battle ${placeOf(C, f.at)}.`, 1);
  const first = winners.find(h => R.sides[h.side].kind === 'player');
  if (first && loot.length) first.loot = [...(first.loot || []), ...loot].slice(0, 80);
  if (f.lot !== undefined) Claim.settle(C, f, hosts, winners);
  const guard = f.site !== undefined, town = guard ? C.w.sites[f.site] : null;
  if (guard && first) {
    takeTown(C, first.side, town);
    first.loot = [...(first.loot || []), ...spoils(R, R.sites[town.id].pop)];
    for (const h of losers) if (h.site === town.id) dropHost(R, h);
  } else if (guard) { const g = hosts.find(h => h.site === town.id); R.sites[town.id].pop = Math.max(10, R.sites[town.id].pop - 4); if (g) dropHost(R, g); }
  for (const h of losers) if (R.hosts.includes(h)) retreatFrom(C, h, f.at);
  for (const h of winners) if (R.hosts.includes(h)) { if (atGate(C, h)) continue; if (R.sides[h.side].kind !== 'player') { if (h.goal && h.goal.to !== undefined) march(C, h, h.goal.to, h.goal); else turnBack(C, h); } else if (h.goal && h.goal.k !== 'storm') march(C, h, h.goal.to ?? h.at, h.goal); else h.goal = null; }
}
// A fight against the guards of some land is the business of its two sides, and no news for the whole world.
function quiet(C, f, won, beat) {
  const place = placeOf(C, f.at), s = f.by;
  if (C.R.sides[s] && C.R.sides[s].kind === 'player' && !won.includes(s)) C.warn(s, beat.includes(s) ? `Your squads lost the battle ${place}. The guards are still there.` : `Nobody won the battle ${place}.`, { at: f.at });
}
// Beaten hosts, and those that broke off, fall back a square.
export function retreatFrom(C, h, at) {
  const R = C.R, own = R.sides[h.side];
  if (own.kind !== 'player') { turnBack(C, h); return; }
  const back = around(C.w, at).filter(sq => !hostsAt(R, sq).some(q => hostile(R, q.side, h.side)) && !fightAt(R, sq)).sort((a, b) => apart(C.w, a, own.seat ?? at) - apart(C.w, b, own.seat ?? at) || a - b)[0];
  if (back === undefined) return;
  h.from = at; h.at = back; h.k = 'camp'; h.goal = null; h.work = null; h.since = R.t;
  atGate(C, h);
}
function spoils(R, pop) {
  const l = [];
  for (let k = 0, n = 3 + Math.min(12, Math.round(pop / 12)); k < n; k++) l.push(pick(R.rng, SPOILS)(R));
  return l;
}
const SPOILS = [R => ['bar', pick(R.rng, ['iron', 'copper', 'silver', 'bronze']), 1], () => ['cloth', 'linen', 1], () => ['hide', 'hide', 1], () => ['trinket', 'gold', 1], () => ['gem', 'garnet', 1], () => ['drink', 'gloomcap', 8, { drink: 'raiders’ grog' }], () => ['meal', 'nothing', 6, { dish: 'cold stew' }]];

// ---- the beat ----
export function beat(C) {
  const R = C.R;
  R.t++;
  for (const h of [...R.hosts]) {
    if (!R.hosts.includes(h)) continue;
    if (h.k === 'march' && R.t >= h.due) move(C, h);
    else if (h.k === 'camp') camp(C, h);
    else if (h.k === 'inside') guest(C, h);
  }
  for (const s of [...R.sieges]) siegeBeat(C, s);
  if (R.t % 60 === 0) rest(R);
  if (R.t % 10 === 0) count(C);
  if (R.t % DAY === 0) dayOf(C);
  if (R.t % (DAY * 7) === 0) levy(C);
  if (R.age.over && R.t - R.age.over > DAY * 10) { R.age = { n: R.age.n + 1, t0: R.t, over: 0 }; for (const s of lordsOf(R)) if (s.dead) delete R.sides[s.id]; riseLords(R, C.w); tell(R, `A new round of the war begins! New enemy warlords: ${livingLords(R).map(s => s.n).join(', ')}.`, 3); }
}
// ---- friends under one roof ----
const inNeed = r => !!r && !!(r.G.raid || (r.G.assault && !r.G.assault.over));
export const isFriend = (R, h, t) => !!t && t.id !== h.side && !hostile(R, t.id, h.side);
export const hostSeat = (R, h) => { const t = seatOf(R, h.at); return h.k === 'inside' && R.sides[h.side].kind === 'player' && isFriend(R, h, t) ? t : null; }; // the friend whose guests they are
// A war party at the burrow of a friend walks in, stands there in the flesh, and takes orders. A burrow that sleeps lets nobody in:
// its visitors stay in camp, and see a copy of it instead (`look` in core.js).
export function visit(C, h, t = seatOf(C.R, h.at)) {
  const R = C.R, r = t && C.burrow(t.id);
  if (!r || h.stay || busy(h) || !isFriend(R, h, t)) return false;
  const crowd = hostsAt(R, h.at).filter(q => q !== h && q.k === 'inside' && isFriend(R, q, t)).reduce((n, q) => n + countOf(q), 0), need = inNeed(r);
  if (crowd + countOf(h) > VISITORS) { if (!h.full) { h.full = 1; C.note(h.side, `${t.n} is full of visitors. ${h.n} waits outside until there is room.`); } return false; }
  const [dx, dy] = heading(C.w, h.from, h.at);
  C.shutLook(h.at, 'awake');
  h.k = 'inside'; h.goal = null; h.path = []; h.out = 0; h.full = 0; h.armed = need ? 1 : 0;
  C.sys(t.id, '_sides', { sides: C.sidesFor([h.side]) });
  C.sys(t.id, '_arrive', { host: h.id, side: h.side, dx: -dx, dy: -dy, calm: need ? 0 : 1, at: C.spotOf(h), bands: h.bands.map(b => ({ ...b, order: { k: need ? 'fight' : 'hold' } })) });
  if (need) C.warn(h.side, `Enemies are inside ${t.n}. ${h.n} went in to help!`, { at: h.at, go: 1 });
  else C.to(h.side, { k: 'note', txt: `${h.n} arrived in ${t.n} and went inside. Tap here to go to them.`, lvl: 1, at: h.at, go: 1 });
  C.sys(t.id, '_news', { txt: need ? `${h.n} from ${nameOf(R, h.side)} came to help you with ${fighters(countOf(h))}!` : `${h.n} from ${nameOf(R, h.side)} came to visit with ${fighters(countOf(h))}.`, lvl: need ? 2 : 1, k: 'fight' });
  return true;
}
// Take guests out of a burrow at once, wherever they stand in it.
export function fetchOut(C, h) {
  const t = seatOf(C.R, h.at), r = t && C.burrow(t.id);
  if (r) { C.takeBack(r, h, '', true); C.sys(t.id, '_purge', { host: h.id }); }
  h.k = 'camp'; h.since = C.R.t; h.out = 0; h.armed = 0;
}
// Guests stay until their player calls them away. They fight when the burrow is attacked. Whoever is no friend any more must go.
function guest(C, h) {
  const R = C.R, t = seatOf(R, h.at), r = t && C.burrow(t.id);
  if (!r || R.sides[h.side].kind !== 'player' || R.sieges.some(s => s.hosts.includes(h.id))) return;
  if (!hostile(R, t.id, h.side)) {
    const need = inNeed(r);
    if (need && !h.armed) { C.sys(t.id, '_rally', { host: h.id }); C.warn(h.side, `Enemies are inside ${t.n}! ${h.n} is fighting them.`, { at: h.at, go: 1 }); }
    h.armed = need ? 1 : 0; h.out = 0;
    return;
  }
  if (!h.out) { h.out = R.t; C.sys(t.id, '_withdraw', { host: h.id }); return; }
  if (R.t - h.out < 40) return;
  fetchOut(C, h);
  retreatFrom(C, h, h.at);
}
// Whoever leaves a guild does not stay in the camp of those who are enemies now.
export function part(C, side) {
  const R = C.R;
  for (const h of R.hosts.filter(q => q.side === side && (q.k === 'camp' || q.k === 'siege'))) {
    if (!hostsAt(R, h.at).some(q => q !== h && !busy(q) && q.k !== 'home' && hostile(R, q.side, side))) continue;
    lift(C, h);
    C.shutLook(h.at);
    h.k = 'camp';
    retreatFrom(C, h, h.at);
  }
}
function camp(C, h) {
  const R = C.R, own = R.sides[h.side];
  if (own.kind === 'player' && own.seat === h.at) { if (R.t - h.since >= WAITS) { C.note(h.side, `${h.n} went back into your burrow, because you did not send them anywhere.`); atGate(C, h); } return; }
  if (own.kind === 'player' && (!h.full || R.t % 30 === 0) && visit(C, h)) return;
  if (h.wait && R.t >= h.wait) { h.wait = 0; if (h.goal && h.goal.k === 'raid') { const b = seatOf(R, h.at); if (b) fallUpon(C, h, b); return; } if (own.kind !== 'player') { claim(C, h); turnBack(C, h); return; } }
  if (own.kind === 'player') Claim.claimBeat(C, h);
}
function claim(C, h) { // only for the soldiers of a warlord. What players do is in claim.js
  const R = C.R, own = R.sides[h.side], sq = h.at, was = R.sides[R.land[sq]];
  if (R.land[sq] === h.side || seatOf(R, sq) || (siteOn(R, C.w, sq) && R.sites[siteOn(R, C.w, sq).id].side !== h.side)) return;
  if (was && (!hostile(R, was.id, h.side) )) return;
  Claim.give(C, sq, h.side);
  if (was) { tell(R, `${own.n} took land from ${was.n} ${placeOf(C, sq)}.`, 0); if (was.kind === 'player') C.note(was.id, `${own.n} took a square of your land ${placeOf(C, sq)}.`); }
}
function count(C) {
  const R = C.R;
  for (const s of playersOf(R)) { const r = C.burrow(s.id); if (r) C.census(s, r); C.refresh(s); s.score = C.score(s); }
}
function dayOf(C) {
  const R = C.R;
  for (const id in R.sites) { const o = R.sites[id], w = C.w.sites[id]; if (o.pop > 0 && o.pop < w.pop && R.t % (DAY * 3) === 0) o.pop++; }
  for (const lord of livingLords(R)) if (R.t >= lord.next) lordActs(C, lord);
}
// ---- goods from the land ----
function levy(C) {
  const R = C.R;
  for (const s of playersOf(R)) {
    if (!C.burrow(s.id)) continue;
    const list = Claim.weekly(C, s);
    for (const id of townsOf(R, s.id)) list.push(pick(R.rng, SPOILS)(R), pick(R.rng, SPOILS)(R), pick(R.rng, SPOILS)(R), ...(C.w.sites[id].pop > 80 ? [pick(R.rng, SPOILS)(R)] : []));
    if (list.length) C.goods(s.id, list, 'Your land and towns sent you goods');
  }
}
// ---- raids on the burrows that are awake ----
// The same odds as in a burrow that plays alone, but the raiders march over the map, and all can see them come.
export function burrowDay(C, s, G, d) {
  const R = C.R, day = d % 7, season = Math.floor(d / 7) % 4, y = Math.floor(d / 28), n = s.folk;
  if (day !== 3 || !(n >= 12 || s.wealth > 7000) || G.raid || G.assault || G.peace || d - (s.raided || 0) < 13) return;
  if (!chance(R, y === 0 ? [0, .15, .4, .1][season] : .22 + (G.site.risk || 1) * .11)) return;
  const most = Math.max(2, Math.ceil(n * (.12 + y * .06))), size = Math.min(34, most, Math.round((y ? 2 + y * 2 : 1) + s.wealth / 9000 + (G.site.risk || 1) + R.t % 3 * .5));
  sendRaid(C, s, size, y);
  s.raided = d;
}
export function sendRaid(C, s, n, y) {
  const R = C.R, w = C.w, towns = w.sites.filter(q => R.sites[q.id] && R.sites[q.id].pop > 0 && isFoe(w, q) && !(R.sides[R.sites[q.id].side] || { kind: '' }).lord && (R.sides[R.sites[q.id].side] || { kind: '' }).kind !== 'player').sort((a, b) => apart(w, a.at, s.seat) - apart(w, b.at, s.seat)), t = towns[0];
  const men = hordeMen(R.rng, () => nid(R), Math.max(1, n), t ? w.civs[t.civ].p : 'weasel', Math.min(6, y));
  let at = t ? t.at : s.seat;
  if (!t || apart(w, at, s.seat) > 9) { const p = route(w, s.seat, at), k = Math.min(p.length - 1, 7); at = k >= 0 ? p[k] : around(w, s.seat)[ri(R.rng, 0, 3)]; }
  const h = addHost(R, WILD_SIDE, at, t ? `Raiders from ${t.n}` : 'Raiders', [{ n: 'Raiders', men }], { home: t ? t.n : '', den: t ? t.at : at });
  march(C, h, s.seat, { k: 'raid', to: s.seat });
  const far = Math.max(1, Math.round(lengthOf(w, h.at, h.path) / DAY));
  C.sys(s.id, '_warn', { txt: `Raiders${t ? ` from ${t.n}` : ''} are coming to attack you with ${fighters(n)}. They arrive in about ${far === 1 ? 'a day' : `${far} days`}.` });
  return h;
}
// ---- the plans of a warlord ----
function lordActs(C, lord) {
  const R = C.R, w = C.w;
  lord.next = R.t + DAY * ri(R.rng, 8, 15);
  if (lord.seat === null || R.hosts.some(h => h.side === lord.id && h.k !== 'guard')) return;
  const awake = playersOf(R).filter(s => C.burrow(s.id) && apart(w, s.seat, lord.seat) < 30), able = awake.filter(s => (s.folk >= 12 || s.wealth > 8000) && s.day >= 18 && !C.burrow(s.id).G.raid);
  const land = Object.keys(R.land).map(Number).filter(sq => { const o = R.sides[R.land[sq]]; return o && o.kind === 'player' && !seatOf(R, sq) && !siteOn(R, w, sq) && C.burrow(o.id) && apart(w, sq, lord.seat) < 26; }).sort((a, b) => apart(w, a, lord.seat) - apart(w, b, lord.seat));
  const target = able.length ? able.sort((a, b) => (b.score || 0) / 10 - apart(w, b.seat, lord.seat) - (a.score || 0) / 10 + apart(w, a.seat, lord.seat))[0] : null;
  if (target && (chance(R, .6) || !land.length)) { lordMarch(C, lord, target); return; }
  if (land.length) {
    const sq = land[0], o = R.sides[R.land[sq]], y = Math.floor((o.day || 0) / 28), n = Math.max(3, Math.min(16, Math.round(3 + (o.folk || 7) * .12 + lord.power)));
    const h = addHost(R, lord.id, lord.seat, `Soldiers of ${lord.lord.horde}`, [{ n: 'Company', men: hordeMen(R.rng, () => nid(R), n, kindOf(lord), Math.min(6, y), { sworn: lord.n }) }]);
    march(C, h, sq, { k: 'land', to: sq });
    C.note(o.id, `Soldiers of ${lord.lord.horde} are coming to take your land ${placeOf(C, sq)}.`);
    return;
  }
  lord.power = Math.min(8, lord.power + .5);
}
const kindOf = lord => ({ stoat: 'weasel', wildcat: 'rat' }[lord.lord.sp] || lord.lord.sp);
export function lordMarch(C, lord, s) {
  const R = C.R, y = Math.floor((s.day || 0) / 28), small = lord.lord.trait === 'brutal' ? .7 : 1, n = Math.min(32, Math.max(3, Math.round((s.folk * (.14 + y * .06) + lord.power) * small))), men = hordeMen(R.rng, () => nid(R), n, kindOf(lord), Math.min(6, y), { sworn: lord.n });
  men.unshift(chief(R, lord, Math.min(6, y)));
  const h = addHost(R, lord.id, lord.seat, lord.lord.horde, [{ n: 'Horde', men }], { home: lord.n });
  march(C, h, s.seat, { k: 'raid', to: s.seat });
  tell(R, `The warlord ${lord.n} set out to attack with ${n + 1} fighters.`, 1);
  C.sys(s.id, '_warn', { txt: `The warlord ${lord.n} is coming to attack you with ${n + 1} fighters of ${lord.lord.horde}! You can hear their drums.` });
  C.warn(s.id, `The warlord ${lord.n} is coming to attack ${s.n}. Tap here to see where they are.`, { at: h.at });
  C.alarm(s.id, `The warlord ${lord.n} is coming to attack ${s.n}, a burrow of your guild.`, { at: h.at });
  return h;
}
export function riskAt(C, sq) { return siteInfo(C.w, sq % C.w.ww, Math.floor(sq / C.w.ww)).danger; }
