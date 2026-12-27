// Taking land: what stands in the way of a claim, the fight or the work that it needs, the prize, and what an owner can do with land.
// What each square is like comes from lots.js. This file knows what players did with it.
import { DAY, WILD_SIDE, addHost, dropHost, hostsAt, hostile, siteOn, seatOf, countOf, menOfHost, mightOfHost, landLimit, playersOf, townsOf, tell, nid, pick } from './state.js';
import { lotAt, dareOf, harvest, cart, shares, guardsWord, titleOf, needWord, rankFor, RANKS, RES, POSTS, CREW, TAME, BOON, VARIETY } from './lots.js';
import { truceBetween, shielded, startFight, fightAt, placeOf } from './war.js';
import { hordeMen } from './men.js';
import { NAMES } from '../data/names.js';
import { UNITS, M } from '../data.js';

const REST = 3 * DAY; // beaten guards need this long to get their strength back
export function upgrade(R) { R.lots = R.lots || {}; R.slain = R.slain || []; }
const book = (R, sq) => (R.lots[sq] = R.lots[sq] || {});
export const lotOf = (C, sq) => lotAt(C.w, sq, C.R.slain);
export const dareAt = (C, sq) => dareOf(lotOf(C, sq), C.R.sides[C.R.land[sq]], C.R.lots[sq], C.R.t);
export const freeRing = (C, sq) => { const d = dareAt(C, sq); return !d.mark && !d.beast && d.t < 3; }; // the fields around a new burrow, which nobody has to fight for

// ---- who owns what ----
export function loose(C, sq) { // nobody owns it any more
  const R = C.R, o = book(R, sq);
  delete R.land[sq]; delete o.g;
  o.lv = 0; delete o.w; o.c = R.t + TAME;
}
export function give(C, sq, side) {
  const R = C.R, o = book(R, sq);
  R.land[sq] = side;
  o.lv = 0; delete o.g; delete o.w;
  if (R.sides[side].kind === 'player') o.c = R.t + TAME;
}
export function whyNot(C, side, sq) {
  const R = C.R, me = R.sides[side], was = R.sides[R.land[sq]], town = siteOn(R, C.w, sq);
  if (R.land[sq] === side) return 'You already own this land.';
  if (seatOf(R, sq)) return 'You cannot claim the ground under a burrow.';
  if (town && R.sites[town.id].side !== side) return 'There is a town here. You can only own this land if you own the town.';
  if (was && !hostile(R, was.id, side)) return `This land belongs to ${was.n}, your ally.`;
  if (was && was.kind === 'player' && truceBetween(R, was.id, side)) return `You have a truce with ${was.n}. You cannot take their land until it ends.`;
  if (was && was.kind === 'player' && shielded(R, was)) return `This land belongs to ${was.n}. Their burrow is new or small, so nobody can take land from it yet.`;
  const n = C.landsOf(side).length, most = landLimit(me);
  return n >= most ? `You already own ${n} squares of land, and that is your limit. Each new mole in your burrow raises it by 1, and each new rank by 3.` : '';
}

// ---- a claim begins ----
const have = (h, sq) => !!h.pack && h.pack.sq === sq;
export const bill = (C, h, sq) => { const d = dareAt(C, sq); return d.need.length && !have(h, sq) ? d.need : null; };
export const few = (C, h, sq) => { const d = dareAt(C, sq); return countOf(h) < d.men ? `This needs at least ${d.men} fighters in one war party.` : ''; };
// A war party stands on the square and wants it. Answers why it cannot be done, or nothing.
export function tryClaim(C, h) {
  const R = C.R, sq = h.at, why = whyNot(C, h.side, sq) || few(C, h, sq) || (bill(C, h, sq) ? `They need ${needWord(bill(C, h, sq))} for this.` : '');
  h.goal = null; h.claim = 0;
  if (why) return why;
  const d = dareAt(C, sq), was = R.sides[R.land[sq]];
  if (d.g.length) { fight(C, h, d); return ''; }
  if (d.k === 'folk') { win(C, h, []); return ''; }
  h.since = R.t; h.claim = R.t + d.stay;
  if (was && was.kind === 'player') C.warn(was.id, `${R.sides[h.side].n} is taking your land ${placeOf(C, sq)}.`, { at: sq });
  return '';
}
export function claimBeat(C, h) { // for a war party in camp
  const R = C.R;
  if (h.work) buildBeat(C, h);
  if (h.claim) {
    if (R.t < h.claim) return;
    h.claim = 0;
    const why = whyNot(C, h.side, h.at);
    if (why) C.note(h.side, why); else if (!dareAt(C, h.at).g.length) win(C, h, []);
    return;
  }
  if (R.t - h.since !== 15 || seatOf(R, h.at) || R.land[h.at] === h.side) return;
  const town = siteOn(R, C.w, h.at), was = R.sides[R.land[h.at]];
  if ((town && R.sites[town.id].side !== h.side) || (was && !hostile(R, was.id, h.side))) return;
  const d = dareAt(C, h.at), why = whyNot(C, h.side, h.at);
  if (why) { if (!was || was.kind !== 'player') C.note(h.side, why); return; }
  if (d.k === 'quiet') win(C, h, []); else C.to(h.side, { k: 'note', txt: `${h.n}: ${sayDare(d)} Tap here to see what you need to claim this land.`, lvl: 1, at: h.at, map: 1 });
}
export function sayDare(d) {
  if (d.g.length) return `${cap(guardsWord(d.g))} ${d.g.length === 1 && d.g[0].n === 1 ? 'guards' : 'guard'} this land.`;
  return d.need.length ? `This land needs ${needWord(d.need)}.` : 'Nobody guards this land.';
}
const cap = s => s[0].toUpperCase() + s.slice(1);

// ---- the guards ----
const plain = (R, q, o = {}) => ({ uid: nid(R), k: q.k, name: q.name || `a ${UNITS[q.k].n}`, lvl: q.lvl || 0, blood: 100, arms: [], sk: {}, ...o });
const FOLK = [['bow', 'ash'], ['axe', 'bronze'], ['bow', 'ash'], ['spear', 'bronze']];
export function recruit(R, k) {
  const [t, m] = FOLK[k % 4];
  return { uid: nid(R), k: 'host', peo: 'mole', name: pick(R.rng, NAMES), blood: 100, at: { str: .5, agi: .5, tough: .5, heal: .5, wit: .5 }, sk: { fight: 500, [t === 'bow' ? 'shot' : t]: 900, dodge: 300, shield: 300 }, arms: [['weapon', { t, m: M[m] }], ['helm', { t: 'helm', m: M.copper }], ['shield', { t: 'shield', m: M.oak }]], ...(t === 'bow' ? { bolts: { m: M.iron, n: 30 } } : {}) };
}
function soldiers(C, d, q) {
  const R = C.R;
  if (q.k === 'outlaw') return hordeMen(R.rng, () => nid(R), q.n, ['rat', 'fox', 'weasel'][d.sq % 3], q.y);
  if (q.k === 'soldier') { const s = R.sides[R.land[d.sq]]; return hordeMen(R.rng, () => nid(R), q.n, { fox: 'fox', weasel: 'weasel' }[s.lord.sp] || 'rat', 1, { sworn: s.n }); }
  if (q.k === 'militia') return Array.from({ length: q.n }, (_, k) => recruit(R, k));
  const b = q.beast === undefined ? null : C.w.beasts[q.beast];
  return Array.from({ length: q.n }, () => plain(R, q, { ...(q.power ? { power: q.power } : {}), ...(b ? { beast: b.id, desc: b.desc, body: b.body, power: b.power } : {}) }));
}
const muster = (C, d) => { const o = C.R.lots[d.sq], old = d.left && o.g.men; return old ? old.map(m => ({ ...m, uid: nid(C.R) })) : d.g.flatMap(q => soldiers(C, d, q)); };
function guard(C, d, wave = 0) {
  const R = C.R, side = d.k === 'fort' || d.k === 'patrol' ? R.land[d.sq] : WILD_SIDE;
  return addHost(R, side, d.sq, cap(guardsWord(d.g)), d.k === 'fort' ? keepers(C, d.sq) : [{ n: cap(guardsWord(d.g)).slice(0, 40), men: muster(C, d) }], { k: 'guard', lot: d.sq, dare: d.k, wave, ...(d.waves > 1 && !wave ? { more: d.waves - 1 } : {}) });
}
function fight(C, h, d) {
  const R = C.R, pals = hostsAt(R, h.at).filter(q => q !== h && q.k === 'camp' && R.sides[q.side].kind === 'player' && !hostile(R, q.side, h.side)), g = guard(C, d);
  for (const q of pals) q.goal = null;
  startFight(C, h.at, [h, ...pals, g], { lot: h.at, by: h.side, dare: d.k, hold: d.waves > 1 ? 1 : 0, txt: `Your squads are fighting ${guardsWord(d.g)} ${placeOf(C, h.at)}!` });
  if (d.k === 'fort') C.warn(R.land[d.sq], `${R.sides[h.side].n} is attacking your fort ${placeOf(C, d.sq)}!`, { fight: R.fights[R.fights.length - 1].id, at: d.sq });
}
// Those who live in a fort. Their archers stand over the gate, and the others behind it.
export function keepers(C, sq) {
  const l = muster(C, dareAt(C, sq)), bow = m => !!m.bolts;
  return [{ n: 'Guards', men: l.filter(m => !bow(m)) }, { n: 'Archers', men: l.filter(bow), up: 1 }];
}
// An enemy walks into the camp of a war party beside a fort, so the guards of the fort join in.
export function garrison(C, h) {
  const d = dareAt(C, h.at);
  return d.k === 'fort' && hostile(C.R, C.R.land[h.at], h.side) ? guard(C, d) : null;
}
export function defend(C, h) { // raiders of a warlord reach land with a fort on it. True when the guards came out
  const d = dareAt(C, h.at);
  if (d.k !== 'fort' || !hostile(C.R, C.R.land[h.at], h.side)) return false;
  startFight(C, h.at, [h, guard(C, d)], { lot: h.at, by: h.side, dare: d.k });
  C.warn(C.R.land[d.sq], `${C.R.sides[h.side].n} is attacking your fort ${placeOf(C, d.sq)}!`, { at: d.sq });
  return true;
}
export function nextWave(C, r) {
  const R = C.R, f = r.fight, l = lotOf(C, f.lot), old = f.hosts.map(id => R.hosts.find(h => h.id === id)).find(h => h && h.lot === f.lot), n = (f.wave || 0) + 1;
  if (old) { dropHost(R, old); f.hosts = f.hosts.filter(id => id !== old.id); }
  f.wave = n;
  const h = guard(C, l, n);
  h.k = 'field'; f.hosts.push(h.id);
  C.enter(f, h, r);
  C.crowd(r, `Wave ${n + 1} of ${l.waves} is coming: ${guardsWord(l.g)}.`);
}
// ---- the end of a fight for land ----
// Answers the war party that won the land, or null.
export function settle(C, f, hosts, winners) {
  const R = C.R, sq = f.lot, g = hosts.filter(h => h.lot === sq), left = g.filter(h => countOf(h) && winners.includes(h));
  const d = dareAt(C, sq);
  for (const h of g) {
    if (h.dare !== 'fort' && h.dare !== 'patrol' && countOf(h) && d.k === h.dare) weaken(R, sq, h, d);
    if (R.hosts.includes(h)) dropHost(R, h);
  }
  const mine = winners.filter(h => h.lot === undefined && R.hosts.includes(h));
  if (left.length || !mine.length) return null;
  if (f.dare === 'fort') {
    if (!hostile(R, R.land[sq], mine[0].side)) return null; // the guards fell, but their friends held the fort
    ruin(R, sq);
  }
  const first = mine.find(h => h.side === f.by) || mine.find(h => R.sides[h.side].kind === 'player');
  if (!first || R.sides[first.side].kind !== 'player') return null;
  const why = whyNot(C, first.side, sq);
  book(R, sq).c = R.t + TAME; // the guards are dead, whoever owns the land now
  delete book(R, sq).g;
  // The monster of a lair is dead by now, and the land forgot it. The prize is for the lair as it was.
  if (why) C.note(first.side, why); else win(C, first, mine.filter(h => h !== first && R.sides[h.side].kind === 'player'), f.dare === 'lair' ? lotAt(C.w, sq) : undefined);
  if (f.dare === 'fort') ruin(R, sq); // the walls still stand, more or less, and the new owner can repair them
  return first;
}
function ruin(R, sq) { const o = book(R, sq); o.lv &= ~POSTS.fort.bit; o.w = { ...(o.w || {}), fort: Math.round(POSTS.fort.work * .4) }; }
function weaken(R, sq, h, d) { // those who are left lick their wounds, and are easier to beat for some days
  const men = menOfHost(h), all = d.g.reduce((n, q) => n + q.n, 0), s = Math.round(mightOfHost(h));
  if (d.waves > 1 || (men.length === all && s >= d.s * .9)) return;
  book(R, sq).g = { men, n: men.length, s: Math.min(d.s, s), until: R.t + REST };
}

// ---- the land is won ----
export function win(C, h, pals, l = lotOf(C, h.at)) {
  const R = C.R, sq = h.at, me = R.sides[h.side], was = R.sides[R.land[sq]], o = book(R, sq), first = !o.f, res = RES[l.res].n;
  const d = dareAt(C, sq);
  give(C, sq, h.side);
  o.f = 1; h.claim = 0;
  if (have(h, sq)) h.pack = null;
  if (first) {
    h.loot = [...prize(C, l), ...(h.loot || [])].slice(0, 120);
    for (const q of pals) q.loot = [...cart(l, shares(l)), ...(q.loot || [])].slice(0, 120);
    if (d.k === 'folk') C.sys(h.side, '_settlers', { n: 1 + sq % 2, txt: sq % 2 ? 'Two young smallholders from your new land came to live with you' : 'A young smallholder from your new land came to live with you' });
  }
  const name = (titleOf(l) || `the land ${placeOf(C, sq)}`).replace(/^The /, 'the ');
  if (was && was.id !== h.side) { tell(R, `${me.n} took land from ${was.n} ${placeOf(C, sq)}.`, 0); if (was.kind === 'player') C.note(was.id, `${me.n} took a square of your land ${placeOf(C, sq)}.`); } else if (first && (l.t > 3 || l.mark)) tell(R, `${me.n} claimed ${titleOf(l) || `a dangerous piece of land ${placeOf(C, sq)}`}.`, l.t > 4 ? 2 : 1);
  C.to(h.side, { k: 'note', txt: `You own ${name} now! Every 7 days, you get ${res} from there.${l.mark ? ` ${BOON[l.mark.k]}` : ''}${first ? ` ${h.n} found treasure there. Bring them home to get it.` : ''}`, lvl: 1, at: sq, map: 1 });
  C.refresh(me);
}
const A = ['Thorn', 'Ember', 'Moss', 'Rime', 'Bramble', 'Dusk', 'Hazel', 'Storm', 'Lantern', 'Otter', 'Barrow', 'Harrow'], B = ['wake', 'song', 'bite', 'guard', 'light', 'fall', 'root', 'whisper', 'heart', 'helm', 'brand', 'ward'];
function treasure(R, l) { // a thing with a name, from the hoard of those who are gone
  const t = pick(R.rng, l.t > 3 ? ['sword', 'axe', 'maul', 'mail', 'shield', 'helm', 'bow', 'jewel'] : ['mug', 'jewel', 'dagger', 'cloak', 'pipes', 'helm']), wood = t === 'shield' || t === 'bow' || t === 'pipes';
  let m = l.t > 4 ? 'heartsilver' : 'steel';
  if (wood) m = 'ash'; else if (t === 'cloak') m = 'web silk'; else if (t === 'jewel' || t === 'mug') m = l.t > 3 ? 'gold' : 'silver';
  return [t, m, 1, { q: Math.min(5, l.t), name: `the ${pick(R.rng, A)}${pick(R.rng, B)}` }];
}
const FINDS = [R => ['bar', pick(R.rng, ['iron', 'copper', 'silver', 'bronze']), 1], R => ['gem', pick(R.rng, ['garnet', 'amber', 'amethyst']), 1], () => ['cloth', 'linen', 1], () => ['hide', 'hide', 1], () => ['trinket', 'silver', 1], () => ['drink', 'gloomcap', 6, { drink: 'old mead' }], () => ['honey', 'honey', 4]];
// Only the first who ever takes a square finds what was hidden there.
export function prize(C, l) {
  const R = C.R, list = cart(l, shares(l) + 1);
  for (let k = 0; k < [0, 0, 2, 4, 8, 12][l.t]; k++) list.push(pick(R.rng, FINDS)(R));
  if (l.t > 3 || l.k === 'outlaws' && l.t > 2 || (l.site && l.t > 2)) list.unshift(treasure(R, l));
  if (l.k === 'spire') list.unshift(['bar', 'heartsilver', 1], ['bar', 'heartsilver', 1], ['bar', 'heartsilver', 1]);
  if (l.beast) {
    list.unshift(['trinket', 'bone', 1, { q: 4, name: `a tooth of ${l.beast.n}` }]);
    for (const a of C.w.relics) if (a.state === 'hoarded by' && a.beast === l.beast.id) list.unshift(['relic', 'gold', 1, { name: a.n, desc: a.desc || `A ${a.type} made in ${a.made}. It lay in the lair of ${l.beast.n}.`, val: 2400, q: 5, rid: a.id }]);
  }
  return list;
}
export function slay(C, id, by) { // one of the monsters of the old tales is dead, wherever it was killed
  const R = C.R, b = C.w.beasts[id], s = R.sides[by];
  if (!b || !b.alive || R.slain.includes(id)) return;
  R.slain.push(id);
  if (s && s.kind === 'player') s.beasts = (s.beasts || 0) + 1;
  tell(R, `${b.n} is dead${s && s.kind === 'player' ? `. ${s.n} killed the monster` : ''}.`, 3);
  for (const q of playersOf(R)) if (C.burrow(q.id)) C.sys(q.id, '_slain', { ids: [id] });
}

// ---- what land does for its owner ----
export const countryOf = (C, s) => harvest(C.w, C.landsOf(s.id), [s.seat, ...townsOf(C.R, s.id).map(id => C.w.sites[id].at)], C.R.lots, C.R.slain);
export function refresh(C, s) { // points, boons and rank, after land changed hands
  const R = C.R, c = countryOf(C, s);
  s.pts = c.pts; s.boons = c.boons;
  for (const now = rankFor(s.pts); (s.hold || 0) < now;) {
    s.hold = (s.hold || 0) + 1;
    const q = RANKS[s.hold];
    tell(R, `${s.n} is a ${q.n} now.`, 1);
    C.to(s.id, { k: 'note', txt: `Your country has grown. ${s.n} is a ${q.n} now! ${q.folk} settlers are coming to live with you, and you can own 3 more squares of land.`, lvl: 1, page: 'lands' });
    C.sys(s.id, '_settlers', { n: q.folk, txt: `${q.folk} settlers arrived, because they heard that ${s.n} is a ${q.n} now` });
  }
  return c;
}
export function weekly(C, s) { // the carts from the land, and the mood that good land brings
  const c = countryOf(C, s), n = c.res.size;
  if (c.boons.includes('oak')) C.sys(s.id, '_cheer', { txt: '', v: 10, days: 8, key: 'oldoak', why: 'is glad that the ancient tree is safe' });
  if (n >= VARIETY) C.sys(s.id, '_cheer', { txt: '', v: 10, days: 8, key: 'plenty', why: 'loves the many good things that come from the land' });
  return c.list;
}
// ---- an owner at work ----
// Only a war party that camps on the land can build there. Answers why it cannot, or nothing.
export function whyNoPost(C, h, k) {
  const P = Object.hasOwn(POSTS, k) ? POSTS[k] : null, R = C.R;
  if (!P) return 'This cannot be built.';
  if (!h || h.k !== 'camp') return 'You need a war party in camp on this land to build here. Send squads there first.';
  const sq = h.at, own = R.sides[R.land[sq]], o = R.lots[sq];
  if (!own || own.kind !== 'player' || hostile(R, own.id, h.side) || seatOf(R, sq) || siteOn(R, C.w, sq)) return 'You can only build on land that belongs to you or to your guild, outside burrows and towns.';
  if (o && o.lv & P.bit) return 'This is already built here.';
  return fightAt(R, sq) ? 'There is a battle here. Wait until it is over.' : '';
}
export const begun = (C, sq, k) => { const o = C.R.lots[sq]; return !!o && !!o.w && o.w[k] !== undefined; }; // the goods are there already
export function post(C, h, k) { // they start to build, or go on with what somebody left unfinished
  const o = book(C.R, h.at);
  o.w = { ...(o.w || {}) }; o.w[k] = o.w[k] || 0;
  h.work = { k, sq: h.at }; h.claim = 0;
  C.raised(h.at, k);
  C.toil(h);
}
export const hands = h => Math.max(1, Math.min(CREW, menOfHost(h).filter(m => (m.blood ?? 100) >= 70).length)); // the wounded rest
function buildBeat(C, h) {
  const R = C.R, { k, sq } = h.work, o = book(R, sq), own = R.sides[R.land[sq]];
  if (sq !== h.at || !own || hostile(R, own.id, h.side) || !o.w || o.w[k] === undefined) { h.work = null; return; }
  o.w[k] += hands(h);
  if (o.w[k] < POSTS[k].work) { if (R.t % 2) C.raised(sq, k); return; }
  delete o.w[k];
  if (!Object.keys(o.w).length) delete o.w;
  o.lv = (o.lv || 0) | POSTS[k].bit;
  for (const q of hostsAt(R, sq)) if (q.work && q.work.k === k) q.work = null;
  for (const id of new Set([own.id, h.side])) C.to(id, { k: 'note', txt: `The ${POSTS[k].n.toLowerCase()} ${placeOf(C, sq)} is finished! ${POSTS[k].done} Tap here to see it.`, lvl: 1, at: sq, go: 1 });
  C.raised(sq, k);
}
export const whyKeep = (C, side, sq) => { const R = C.R; if (R.land[sq] !== side) return 'You do not own this land.'; if (seatOf(R, sq) || siteOn(R, C.w, sq)) return 'You cannot give up your burrow or a town.'; return fightAt(R, sq) ? 'There is a battle here. Wait until it is over.' : ''; };
