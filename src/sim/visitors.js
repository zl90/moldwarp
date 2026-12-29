// Those who come and go: caravans, migrants, travellers, petitions, and squads sent into the wide world.
import { M, MATS, ITEMS, UNITS, FOLK, LABORS, TPD, itemValue, CATS } from '../data.js';
import { rnd, ri, pick } from '../rng.js';
import { dist } from './path.js';
import { comps, meeting, say, addItem, delItem, folk, chronicle, year, free, zonesOf, release, worldYear, inZone } from './core.js';
import { addUnit, addFolk, think, train, skill, an, first, bond } from './units.js';
import { go } from './jobs.js';
import { builts } from './match.js';
import { edge, leave } from './foes.js';
import { attack } from './combat.js';
import { wander } from './folk.js';
import { mid } from './build.js';
import { menOf } from './squads.js';
import { befriend } from './bell.js';
import { reply, welcome } from './warlord.js';
import { PEOPLES } from '../world/peoples.js';
import { wdist, useWorld } from '../world/dims.js';
import { legacy } from './crypt.js';

// ---- caravans ----
const SPECIAL_STOCK = {
  hedgehog(a, R) { a('meal', 'nothing', ri(R, 2, 4), { n: 8, q: 2, dish: 'bramble pie' }); a('seed', 'hedgeberry', 2, { n: 6 }); a('dye', 'dimble dye', 2); },
  vole(a, R) { a('fish', 'brook trout', 3, { n: 5 }); a('pipe', 'pine', 2); a('bucket', 'willow', 2); a('cloth', 'linen', ri(R, 2, 4), { q: 1 }); },
  toad(a, R) { a('gem', pick(R, ['moonstone', 'amethyst', 'garnet']), 3); a('trinket', 'gold', 1, { q: 3 }); a('drink', 'gloomcap', 2, { n: 10, drink: 'bog brandy', q: 2, bm: M.willow }); },
  squirrel(a, R) { a('log', 'oak', ri(R, 6, 12)); a('bow', 'ash', ri(R, 1, 2), { q: 2 }); a('bolt', 'oak', 2, { n: 25 }); a('crop', 'oilnut', 3, { n: 5 }); },
  mouse(a, R) { a('meal', 'nothing', 3, { n: 8, q: 3, dish: pick(R, ['chestnut pasty', 'barley pottage', 'honey cake']) }); a('blankbook', 'paper', ri(R, 1, 3)); a('soap', 'soapstuff', 3); a('cheese', 'cheese', 2, { n: 5 }); },
  otter(a, R) { a('fish', 'brook trout', 4, { n: 6 }); a('hide', 'hide', ri(R, 2, 5)); a('dagger', 'bronze', 1, { q: 1 }); },
  badger(a, R) { a('bar', 'iron', ri(R, 3, 6)); a('bar', 'steel', ri(R, 1, 3)); a('mail', 'iron', 1, { q: 2 }); a('axe', 'steel', 1, { q: 2 }); a('charcoal', 'nothing', 6); },
  mole(a, R) { a('bar', 'bronze', ri(R, 2, 4)); a('gear', 'granite', 3); a('pick', 'copper', 1); a('drink', 'gloomcap', 3, { n: 10, drink: 'gloomcap stout', q: 1, bm: M.oak }); },
};
const RARE = ['relic', 'corpse', 'limb'];
export function makeCaravan(G) {
  const R = G.rng, w = G.world, civs = G.site.traders.filter(t => w.civs[t.civ].alive && t.d < 60);
  if (!civs.length) { say(G, 'No traders live near enough to visit you.'); return; }
  const cv = w.civs[pick(R, civs).civ], P = PEOPLES[cv.p], post = builts(G, 'post')[0], e = edge(G);
  if (!post || e < 0) { say(G, `Traders from ${cv.n} passed by, because they found no trading post that they can walk to. Build one near the edge of the map.`, 1); return; }
  const g = [], W1 = Math.min(4, 1 + year(G));
  const add = (t, m, n, o = {}) => { for (let k = 0; k < n; k++) g.push({ id: `g${g.length}`, t, m: M[m] || 0, n: 1, q: 0, ...o }); };
  add('drink', 'gloomcap', ri(R, 1, 3), { n: 10, drink: 'cider', bm: M.oak }); add('log', 'oak', ri(R, 2, 6)); add('cloth', 'silkroot thread', ri(R, 1, 4)); add('hide', 'hide', ri(R, 0, 3)); add('barrel', 'pine', ri(R, 1, 4)); add('bag', 'linen', ri(R, 0, 2));
  for (const c of ['gloomcap', 'barrowcorn', 'silkroot', 'emberbeet', 'dimblewort']) add('seed', c, 1, { n: 4 });
  for (const m of ['copper', 'tin', 'iron', 'bronze']) add('bar', m, ri(R, 0, 1 + W1));
  add('coal' in M ? 'ore' : 'charcoal', 'coal', ri(R, 1, 4)); add('bone', 'bone', 2); add('thread', 'linen', 2);
  SPECIAL_STOCK[cv.p]((...a) => add(...a), R);
  const asked = G.asks && G.asks[cv.id];
  if (asked) for (const t of asked) add(t, askMat(t), ri(R, 3, 6), { q: 1, dear: 1 });
  const beasts = ['hen', 'duck', 'sheep', 'goat', 'pig', 'hound', 'kit'];
  for (let k = 0; k < 3; k++) { const b = pick(R, beasts); g.push({ id: `b${k}`, t: 'cage', m: M.pine, n: 1, q: 0, beast: b, whoN: an(UNITS[b].n) }); }
  G.caravan = { civ: cv.id, p: cv.p, name: cv.n[0].toUpperCase() + cv.n.slice(1), post: post.id, goods: g, leave: G.tick + TPD * 2.4, here: false, leaving: false, mood: 3, want: pick(R, ['goods', 'dress', 'gems', 'food', 'furn', 'drink', 'gear']) };
  for (let k = 0; k < 4; k++) {
    const u = addUnit(G, 'trader', e, { name: `${an(P.one)} ${['trader', 'porter', 'porter', 'guard'][k]}`, tint: P.c, peo: FOLK[cv.p] ? cv.p : null, col: ri(R, 0, 5), hat: 6, lvl: k === 3 ? 6 : 1, crew: 1 });
    if (k === 3) { const it = addItem(G, 'spear', 'iron', -1); it.res = it.held = u.id; u.eq.weapon = it.id; }
  }
  say(G, `Traders from ${cv.n} are coming to your trading post! They pay extra for this: ${CATS[G.caravan.want].toLowerCase()}.`, 2, e, 'trade');
}
const askMat = t => ({ bar: 'iron', log: 'oak', cloth: 'linen', hide: 'hide', charcoal: 'nothing', ore: 'iron ore', gem: 'garnet', blankbook: 'paper', soap: 'soapstuff', seed: 'barrowcorn', gear: 'granite' }[t] || 'nothing');
export const ASKABLE = ['bar', 'log', 'cloth', 'hide', 'charcoal', 'gem', 'blankbook', 'soap', 'seed'];
export const priceOf = (G, g) => Math.ceil((g.beast ? UNITS[g.beast].price * 1.6 : itemValue(g)) * (1.45 - Math.min(.35, brokerSkill(G) * .025)) * (g.dear ? 1.3 : 1));
export const offerOf = (G, it) => Math.max(1, Math.round(itemValue(it) * (G.caravan && ITEMS[it.t].cat === G.caravan.want ? 1.6 : 1)));
export const broker = G => { const u = G.unitById.get(G.offices.broker) || G.unitById.get(G.offices.elder); return u && !u.gone ? u : null; };
const brokerSkill = G => { const b = broker(G); return b ? skill(b, 'appraise') : 0; };
export const sellable = G => [...G.items.values()].filter(it => free(it) && !it.hero && !RARE.includes(it.t) && !it.mole && ITEMS[it.t].cat !== 'corpse' && ITEMS[it.t].cat !== 'refuse' && it.t !== 'boulder' && comps(G)[it.i] > 0);
export function traderTick(G, u) {
  const c = G.caravan;
  if (u.cd > 0 || u.out > G.tick) return undefined;
  const foe = G.foes.find(f => !f.gone && dist(f.i, u.i) <= 1);
  if (foe) return attack(G, u, foe);
  if (!c || c.leaving) return leave(G, u);
  const p = G.buildings.get(c.post);
  if (!p) { c.leaving = true; return undefined; }
  if (dist(u.i, mid(p)) > 2) { if (go(G, u, p.tiles) < 0) wander(G, u, .1); return undefined; }
  if (!c.here) { c.here = true; say(G, 'The traders are ready at your trading post. Tap More, then Trade.', 1, u.i, 'trade'); }
  return wander(G, u, .01);
}
export function trade(G, sell, buy, gift) {
  const c = G.caravan, s = sell.map(id => G.items.get(id)).filter(it => it && free(it)), b = buy.map(id => c.goods.find(g => g.id === id)).filter(Boolean);
  const vs = s.reduce((a, i) => a + offerOf(G, i), 0), vb = b.reduce((a, i) => a + priceOf(G, i), 0);
  if (vs < vb) { c.mood--; if (c.mood <= 0) { c.leaving = true; say(G, `${c.name} are leaving, because your offers were too low.`, 1, -1, 'trade'); } return { ok: false, vs, vb, mood: c.mood }; }
  const p = G.buildings.get(c.post), at = () => pick(G.rng, p.tiles), br = broker(G);
  if (br) train(G, br, 'appraise', 30 + vs / 20);
  for (const it of s) delItem(G, it);
  for (const g of b) {
    c.goods.splice(c.goods.indexOf(g), 1);
    if (g.beast) { addBeast(G, g.beast, at()); continue; }
    const o = { ...g };
    delete o.id; delete o.dear;
    addItem(G, g.t, g.m, at(), o);
  }
  if (vs > vb * 1.25 || gift) { c.mood = Math.min(5, c.mood + 1); G.goodwill = (G.goodwill || 0) + 2; befriend(G, 2); }
  G.stats.trades += vs;
  if (s.length && b.length) G.dealt = 1;
  return { ok: true, vs, vb };
}
export function addBeast(G, k, i, o = {}) {
  return addUnit(G, k, i, { name: an(UNITS[k].n), tamed: 1, milkAt: G.tick + TPD, woolAt: G.tick + TPD * 6, born: worldYear(G), day0: G.tick, ...o });
}
// ---- newcomers ----
const FOLKS = ['mole', 'mole', 'mole', 'mole', 'mole', 'mouse', 'hedgehog', 'squirrel', 'otter', 'vole', 'badger', 'hare'];
export function migrants(G, n, why = '') {
  const R = G.rng, e = edge(G);
  if (e < 0) return;
  let left = n, came = 0;
  while (left > 0) {
    const peo = pick(R, FOLKS), kin = left > 2 && rnd(R) < .35, a = settler(G, e, { peo });
    left--; came++;
    if (!kin) continue;
    const b = settler(G, e, { peo, fem: !a.fem });
    a.spouse = b.id; b.spouse = a.id; a.rel[b.id] = b.rel[a.id] = 85; a.fr.push(b.id); b.fr.push(a.id);
    left--; came++;
    for (let k = 0, m = Math.min(left, ri(R, 0, 2)); k < m; k++) { const c = addFolk(G, e, { peo, child: 1, born: worldYear(G) - ri(R, 2, 6), parents: [a.id, b.id], name: `${pick(R, ['Pip', 'Dot', 'Button', 'Tuppy', 'Bean', 'Crumb', 'Wick', 'Midge'])} ${a.name.split(' ')[1]}` }); a.kids.push(c.id); b.kids.push(c.id); left--; came++; }
  }
  if (year(G) > 0 && G.world.params.secrets && rnd(R) < .05) { const l = folk(G).filter(u => !u.child); const v = l[l.length - 1]; v.curse = 'blood'; }
  G.stats.migrants += came;
  say(G, why ? `${why}.` : `${came} newcomer${came > 1 ? 's have' : ' has'} come to live in your burrow.`, why ? 1 : 2, e, 'folk');
}
// Captives from a broken horde come in at the edge of the map.
export function freed(G, n) {
  const e = edge(G);
  if (e < 0) return 0;
  for (let k = 0; k < n; k++) { const u = settler(G, e, { peo: pick(G.rng, FOLKS) }); u.freed = 1; think(G, u, 'free', 'was a prisoner, and has a home now', 25, 40); }
  G.stats.migrants += n;
  say(G, `${n} freed prisoners came to live in your burrow.`, 1, e, 'folk');
  return n;
}
function settler(G, e, o) {
  const R = G.rng, u = addFolk(G, e, o);
  u.sk[pick(R, Object.keys(LABORS))] = ri(R, 150, 2200);
  if (rnd(R) < .5) u.sk[pick(R, Object.keys(LABORS))] = ri(R, 80, 900);
  if (rnd(R) < .3) { u.sk.fight = ri(R, 80, 900); u.sk[pick(R, ['sword', 'axe', 'spear', 'maul', 'shot'])] = ri(R, 80, 1100); }
  u.sk.social = ri(R, 0, 500); u.sk.appraise = ri(R, 0, 400);
  for (const [t, s] of [['tunic', 'tunic'], ['trousers', 'trousers']]) { const it = addItem(G, t, 'linen', -1); it.res = it.held = u.id; u.eq[s] = it.id; }
  return u;
}
// ---- travellers at the tavern ----
const GUESTS = { bard: { sk: 'music', n: 'bard' }, scholar: { sk: 'scholar', n: 'scholar' }, sellsword: { sk: 'sword', n: 'hired fighter' }, pilgrim: { sk: 'pray', n: 'pilgrim' }, healer: { sk: 'surgery', n: 'healer' }, neighbour: { sk: 'social', n: 'neighbour' } };
export function guests(G) {
  const R = G.rng, draw = ['tavern', 'library', 'temple'].filter(t => zonesOf(G, t).length);
  if (!draw.length || G.raid || G.units.filter(u => u.k === 'guest').length > 5 || rnd(R) > .3 + draw.length * .12) return;
  const e = edge(G), at = pick(R, draw);
  if (e < 0) return;
  const kind = { tavern: pick(R, ['bard', 'sellsword', 'healer']), library: 'scholar', temple: 'pilgrim' }[at], peo = pick(R, Object.keys(FOLK)), K = GUESTS[kind];
  const u = addFolk(G, e, { peo });
  u.k = 'guest'; u.kind = kind; u.goal = at; u.until = G.tick + TPD * ri(R, 3, 7); u.lvl = kind === 'sellsword' ? 6 : 1;
  u.sk[K.sk] = ri(R, 900, 5000);
  say(G, `${u.name}, ${an(FOLK[peo].one)} ${K.n}, is visiting.`, 0, e, 'folk');
}
export function guestTick(G, u) {
  if (u.cd > 0 || u.out > G.tick) return undefined;
  const foe = G.foes.find(f => !f.gone && dist(f.i, u.i) <= 1);
  if (foe) return attack(G, u, foe);
  if (G.tick > u.until) {
    if (!u.asked && !G.petitions.some(p => p.who === u.id) && rnd(G.rng) < .3 && folk(G).length < 100) { u.asked = 1; u.until += TPD * 3; G.petitions.push({ id: G.nid++, k: 'join', who: u.id, t: G.tick, n: `${u.name}, ${an(FOLK[u.peo].one)} ${GUESTS[u.kind].n}, wants to live here for good.` }); say(G, `${u.name} wants to live here. Tap Folk, then Requests, to answer.`, 1, u.i, 'folk'); return undefined; }
    return leave(G, u);
  }
  const z = zonesOf(G, u.goal)[0];
  if (!z) return leave(G, u);
  if (!inZone(G, z, u.i)) { u.goalI = u.goalI && z.tiles.includes(u.goalI) ? u.goalI : pick(G.rng, z.tiles); if (go(G, u, [u.goalI]) < 0) { u.goalI = 0; u.lost = (u.lost || 0) + 1; if (u.lost > 60) return leave(G, u); } return undefined; }
  if (u.kind === 'bard' && G.tick % 260 === u.id % 260) {
    const w = G.world, a = w.arts.length ? pick(G.rng, w.arts) : null;
    G.show = `${first(u)} sing ${a ? a.n : 'an old song'}`;
    for (const m of folk(G)) if (dist(m.i, u.i) < 8) think(G, m, 'music', `heard ${G.show}`, 8, 3);
  }
  return wander(G, u, .02);
}
export function answer(G, id, yes) {
  const p = G.petitions.find(q => q.id === id);
  if (!p) return;
  if (p.k === 'tribute') { if (!reply(G, yes)) say(G, 'You do not have enough goods to pay.', 1); return; }
  G.petitions.splice(G.petitions.indexOf(p), 1);
  if (p.k === 'join') {
    const u = G.unitById.get(p.who);
    if (!u || u.gone) return;
    if (!yes) { u.until = G.tick; return; }
    u.k = 'mole'; u.until = 0; u.came = G.tick; u.path = null; u.hu = 30; u.th2 = 30; u.ti = 20;
    say(G, `${u.name} lives in your burrow now.`, 1, u.i, 'folk');
    G.stats.migrants++;
  } else if (p.k === 'captives') welcome(G, p, yes);
  else if (yes) { p.ok = 1; p.end = G.tick + TPD * 28; G.promises.push(p); say(G, `You agreed. You have 28 days to mark a temple zone and choose their god for it.`, 0); } else for (const m of folk(G)) if (p.side.includes(m.id)) think(G, m, 'refused', 'did not get what they asked for', -8, 8);
}
// Followers of a god ask for a temple. Workers of one trade ask for a guildhall.
export function askFor(G) {
  const R = G.rng, by = {}, f = folk(G).filter(u => !u.child);
  if (G.petitions.length + G.promises.length > 2) return;
  for (const u of f) if (u.god !== null) (by[u.god] = by[u.god] || []).push(u.id);
  const g = Object.entries(by).filter(([k, v]) => v.length >= 6 && !zonesOf(G, 'temple').some(z => z.god === +k) && !G.refused[`t${k}`]).sort((a, b) => b[1].length - a[1].length)[0];
  if (g && rnd(R) < .3) { G.refused[`t${g[0]}`] = 1; G.petitions.push({ id: G.nid++, k: 'temple', god: +g[0], side: g[1], t: G.tick, n: `${g[1].length} followers of ${G.world.gods[g[0]].n} ask for a temple of their own.` }); say(G, `The followers of ${G.world.gods[g[0]].n} want something from you. Tap Folk, then Requests, to answer.`, 1); }
}
export function promises(G) {
  for (const p of [...G.promises]) {
    const kept = p.k === 'temple' && zonesOf(G, 'temple').some(z => z.god === p.god);
    if (!kept && G.tick < p.end) continue;
    G.promises.splice(G.promises.indexOf(p), 1);
    for (const m of folk(G)) if (p.side.includes(m.id)) think(G, m, 'promise', kept ? 'is glad that you kept your promise' : 'is upset that you broke your promise', kept ? 14 : -14, 14);
    say(G, kept ? 'You kept your promise, and your moles are happy about it.' : 'You broke your promise, and some moles are upset.', 1);
  }
}

// ---- the wide world ----
export const MISSIONS = { raid: 'Raid it', scout: 'Scout it', rescue: 'Free prisoners', relic: 'Find the relic', treaty: 'Make friends' };
export function targets(G) {
  const w = G.world;
  useWorld(w);
  const out = [];
  for (const s of w.sites) {
    if (s.player) continue;
    const d = Math.round(wdist(s.at, G.site.i));
    if (d > 45) continue;
    const c = w.civs[s.civ], foe = c && PEOPLES[c.p].foe && s.pop > 0, relics = w.relics.filter(a => a.at === s.id && a.state === 'held at');
    const kinds = [];
    if (foe) kinds.push('raid', 'scout'); else if (s.pop > 0) kinds.push('treaty');
    if (foe && G.taken.length) kinds.push('rescue');
    if (relics.length && (foe || s.pop <= 0)) kinds.push('relic');
    if (!kinds.length) continue;
    out.push({ s, d, foe, relics, kinds });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, 40);
}
export function sendOut(G, squad, siteId, k) {
  const men = menOf(G, squad).filter(u => !u.child && !u.asleep && u.blood > 60);
  if (!men.length) return false;
  const t = targets(G).find(q => q.s.id === siteId);
  if (!t) return false;
  const m = { id: G.nid++, squad: squad.id, site: siteId, k, back: G.tick + Math.round(TPD * (1.5 + t.d * .22)), men: [], d: t.d };
  for (const u of men) { release(G, u); u.path = null; m.men.push(u); G.units.splice(G.units.indexOf(u), 1); }
  G.away.push(m);
  G.folkCache = null;
  say(G, `${squad.n} set out for ${t.s.n}.`, 1);
  return true;
}
export function missions(G) {
  for (const m of [...G.away]) if (!m.host && G.tick > m.back) { G.away.splice(G.away.indexOf(m), 1); comeHome(G, m); }
}
function strength(G, u) { const w = G.items.get(u.eq.weapon); let s = 4 + skill(u, 'fight') + (w ? (MATS[w.m].edge || .6) * 3 + skill(u, ITEMS[w.t].skill) : 0); for (const k of ['mail', 'helm', 'shield', 'plate']) if (u.eq[k]) s += 2; return s; }
function comeHome(G, m) {
  const R = G.rng, w = G.world, s = w.sites[m.site], foe = PEOPLES[w.civs[s.civ].p].foe && s.pop > 0, e = Math.max(edge(G), meeting(G)), sq = G.squads.find(q => q.id === m.squad), name = sq ? sq.n : 'The squad';
  const ours = m.men.reduce((a, u) => a + strength(G, u), 0), theirs = foe ? 10 + s.pop * .35 : 6 + rnd(R) * 12, win = ours * (.6 + rnd(R) * .8) > theirs * (m.k === 'scout' ? .3 : 1);
  const lost = [];
  for (const u of m.men) {
    const risk = { raid: .3, relic: .16, rescue: .24, scout: .04, treaty: .01 }[m.k] * (win ? .35 : 1.2) * Math.min(1.4, theirs / Math.max(1, ours) + .3);
    if (rnd(R) < risk) { lost.push(u); u.gone = true; G.unitById.delete(u.id); G.dead.push({ id: u.id, n: u.name, how: `fell at ${s.n}`, t: G.tick, col: u.col, hat: u.hat, peo: u.peo, came: u.came, rest: 1, ...legacy(u) }); G.stats.deaths++; for (const f of folk(G)) if (f.fr.includes(u.id) || f.spouse === u.id) think(G, f, `death${u.id}`, `is grieving for ${first(u)}`, -24, 10); if (sq) sq.men = sq.men.filter(i => i !== u.id); for (const k in u.eq) { const it = G.items.get(u.eq[k]); if (it) delItem(G, it); } continue; }
    u.i = u.from = e; u.hu = 40; u.th2 = 40; u.ti = 60; u.job = null; u.path = null;
    G.units.push(u);
    train(G, u, 'fight', m.k === 'raid' ? 250 : 60);
    for (const v of m.men) if (v !== u) bond(G, u, v, 10);
  }
  G.folkCache = null;
  const tail = lost.length ? ` ${lost.map(first).join(', ')} did not come back.` : '';
  if (!win && m.k !== 'treaty') { say(G, `${name} returned from ${s.n} with nothing.${tail}`, 2, e); chronicle(G, `Warriors of {s${G.home}} were driven off from {s${s.id}}.`); return; }
  RESULT[m.k](G, m, s, e, name, tail);
}
const RESULT = {
  raid(G, m, s, e, name, tail) {
    const R = G.rng, k = Math.min(s.pop, Math.round(s.pop * (.1 + rnd(R) * .25)));
    s.pop -= k;
    if (s.pop < 8) { s.pop = 0; s.ruin = G.world.year; s.how = `sacked by ${G.name}`; }
    for (let q = 0; q < 2 + m.men.length; q++) { const t = pick(R, ['bar', 'cloth', 'hide', 'trinket', 'drink', 'gem', 'note']); addItem(G, t, { bar: pick(R, ['iron', 'copper', 'silver']), cloth: 'linen', hide: 'hide', trinket: 'gold', drink: 'gloomcap', gem: 'garnet', note: 'silver' }[t], e, t === 'drink' ? { n: 8, drink: 'raiders’ grog', bm: M.oak } : { n: t === 'note' ? 20 : 1 }); }
    say(G, `${name} raided ${s.n} and came home with loot.${tail}`, 2, e);
    chronicle(G, `Warriors of {s${G.home}} raided {s${s.id}}${s.pop ? '' : ' and left it a ruin'}.`);
  },
  scout(G, m, s, e, name, tail) { s.known = 1; say(G, `${name} scouted ${s.n}: about ${s.pop} live there, ${s.feats.length ? `with ${s.feats.map(f => (typeof f === 'string' ? f : f.k || 'walls')).slice(0, 3).join(', ')}` : 'with no walls'}.${tail}`, 1, e); },
  rescue(G, m, s, e, name, tail) {
    const t = G.taken.shift();
    if (!t) return;
    const u = t.u;
    u.gone = false; u.i = u.from = e; u.carriedBy = 0; u.path = null; u.job = null; u.wo = []; u.blood = 100;
    G.units.push(u); G.unitById.set(u.id, u); G.folkCache = null;
    for (const p of folk(G)) if (u.parents.includes(p.id)) think(G, p, 'stolen', 'has a stolen child home again', 45, 30);
    say(G, `${name} brought ${u.name} home from ${s.n}!${tail}`, 2, e); chronicle(G, `${u.name} was brought home to {s${G.home}} from {s${s.id}}.`);
  },
  relic(G, m, s, e, name, tail) {
    const a = G.world.relics.find(q => q.at === s.id && q.state === 'held at');
    if (!a) return;
    a.at = G.home;
    addItem(G, 'relic', pick(G.rng, ['gold', 'silver', 'steel', 'marble']), e, { name: a.n, desc: a.desc || `A ${a.type} made in ${a.made}.`, val: 2400, q: 5, rid: a.id });
    say(G, `${name} brought home ${a.n}, ${an(a.type)}!${tail}`, 2, e); chronicle(G, `Warriors of {s${G.home}} carried {a${a.id}} home from {s${s.id}}.`);
  },
  treaty(G, m, s, e, name) { G.goodwill = (G.goodwill || 0) + 6; befriend(G, 9); const c = s.civ; if (!G.site.traders.some(t => t.civ === c)) G.site.traders.push({ civ: c, site: s.id, d: m.d }); say(G, `${name} made friends at ${s.n}. Traders from there will visit you.`, 1, e); },
};
