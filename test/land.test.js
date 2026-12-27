// Land: what guards it, how it is won, what it gives, and how it is lost again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { realm, turn, player, enter, goodSpot, settle, arm, memory } from './realm-kit.js';
import { makeWorld } from './bot.js';
import { sound } from './sound.js';
import { check } from './helpers.js';
import * as C_ from '../src/sim/core.js';
import { Core } from '../src/realm/core.js';
import { newRealm, addHost, countOf, landLimit, hostLimit, partiesOf, livingLords, siteOn, seatOf } from '../src/realm/state.js';
import { around, apart } from '../src/realm/map.js';
import { hordeMen } from '../src/realm/men.js';
import * as Claim from '../src/realm/claim.js';
import * as War from '../src/realm/war.js';
import { lotAt, dareOf, harvest, strengthOf, guardsWord, titleOf, pointsOf, rankFor, RES, BOON, RANKS, POSTS, TAME, NEED } from '../src/realm/lots.js';
import { ITEMS, M } from '../src/data.js';
import { isUp, broken } from '../src/sim/posts.js';
import { hashOf, pack, unpack } from '../src/realm/pack.js';

const until = async (C, links, fn, most = 6000, what = 'it') => { for (let k = 0; k < most; k += 10) { if (fn()) return k; await turn(C, links, 10); } throw new Error(`${what} never happened`); };
const ask = async (C, links, link, k, o) => { const p = link.ask(k, o); await turn(C, links, 4); return p; };
const free = (R, w, sq) => !R.land[sq] && !siteOn(R, w, sq) && !seatOf(R, sq);
function find(C, ok) { // a free square of that kind, the first there is
  const { R, w } = C;
  for (let sq = 0; sq < w.ww * w.wh; sq++) if (free(R, w, sq) && ok(Claim.dareAt(C, sq), sq)) return sq;
  return -1;
}
const beside = (C, sq) => around(C.w, sq).find(q => !seatOf(C.R, q) && !siteOn(C.R, C.w, q) && !C.R.hosts.some(h => h.at === q));
async function band(C, links, a, n = 0) { // the squads of a player as one war party
  const p = a.ask('raise', { squads: C.burrow(a.side).G.squads.map(s => s.id).slice(0, n || 99) });
  await turn(C, links, 4);
  const r = await p;
  assert.ok(r.ok, r.why);
  return C.R.hosts.find(h => h.id === r.host);
}
const put = (h, at) => { Object.assign(h, { at, from: at, k: 'camp', path: [], goal: null, claim: 0 }); };
async function strong(rules, seed, n = 20) {
  const o = realm(rules, seed), a = await player(o.C, 'Ashdown', goodSpot(o.R, o.w));
  arm(o.C, a.side, n);
  a.G || await turn(o.C, [a], 2);
  return { ...o, a, me: o.R.sides[a.side] };
}
async function take(C, links, a, h, sq) { // send a war party that stands next to it, and wait for the end
  put(h, beside(C, sq));
  const r = await ask(C, links, a, 'march', { h: h.id, to: sq, goal: 'claim' });
  if (r.why) return r.why;
  await until(C, links, () => !C.R.hosts.includes(h) || C.R.land[sq] === h.side || (h.k === 'camp' && !h.goal && !h.claim), 12000, 'the end of the claim');
  return '';
}

test('the same land is the same for everybody, and every kind of land makes sense', () => {
  const w = makeWorld(7, 60, 'small'), again = makeWorld(7, 60, 'small'), kinds = {}, words = new Set();
  for (let sq = 0; sq < w.ww * w.wh; sq++) {
    const l = lotAt(w, sq);
    assert.deepEqual({ ...l, mark: 0, site: 0, beast: 0 }, { ...lotAt(again, sq), mark: 0, site: 0, beast: 0 });
    kinds[l.k] = (kinds[l.k] || 0) + 1;
    assert.ok(RES[l.res], `${l.res} is no kind of goods`);
    assert.ok(l.t >= 1 && l.t <= 5 && pointsOf(l) > 0);
    assert.equal(l.g.length > 0, l.s > 0, 'guards have a strength, and nobody else');
    if (l.g.length) { assert.equal(l.s, strengthOf(l.g)); const t = guardsWord(l.g); assert.ok(!/undefined|NaN/.test(t), t); words.add(l.g[0].k); }
    if (l.k === 'quiet') assert.equal(l.t, 1);
    if (l.g.length && l.t < 4) assert.ok(l.s < 80, `${l.k} of tier ${l.t} has a strength of ${l.s}`);
    for (const [k, n] of l.need) assert.ok(NEED[k] && n > 0);
    assert.ok(!/undefined/.test(titleOf(l)));
  }
  for (const k of ['quiet', 'beasts', 'outlaws', 'dead', 'hard', 'folk', 'vigil', 'lair']) assert.ok(kinds[k], `no ${k} in the whole world: ${JSON.stringify(kinds)}`);
  assert.ok(kinds.quiet > 300 && words.size >= 5);
  for (const r of Object.values(RES)) { assert.ok(ITEMS[r.l[0]], r.l[0]); if (r.l[1]) assert.ok(M[r.l[1]] !== undefined, r.l[1]); }
});

test('quiet land is won by a camp, and guarded land is not', async () => {
  const { C, R, io, a, me } = await strong({}, 4), links = [a], h = await band(C, links, a);
  const calm = find(C, d => d.k === 'quiet'), wild = find(C, d => d.k === 'beasts');
  put(h, calm); h.since = R.t;
  await until(C, links, () => R.land[calm] === a.side, 400, 'the claim');
  assert.ok(h.loot.length, 'the first who takes land finds something');
  const n = h.loot.length;
  assert.ok((await ask(C, links, a, 'release', { sq: calm })).ok);
  assert.equal(R.land[calm], undefined);
  put(h, calm); h.since = R.t;
  await until(C, links, () => R.land[calm] === a.side, 400, 'the second claim');
  assert.equal(h.loot.length, n, 'a prize comes only once');
  put(h, wild); h.since = R.t;
  await turn(C, links, 260);
  assert.equal(R.land[wild], undefined, 'a camp took land from its guards');
  assert.equal(R.fights.length, 0);
  assert.ok((await ask(C, links, a, 'claim', { h: h.id })).ok);
  assert.equal(R.fights.length, 1);
  await until(C, links, () => !R.fights.length, 9000, 'the end of the fight');
  assert.equal(R.land[wild], a.side);
  assert.ok(me.pts > 9 && h.loot.length > n);
  assert.deepEqual(io.faults, []);
  assert.equal(a.faults, 0);
  sound(C, new Map());
});

test('every kind of guard can be beaten by a strong war party, and the field is the same on two machines', async () => {
  const { C, R, w, io, a, me } = await strong({}, 4, 40), links = [a], h = await band(C, links, a), done = {};
  me.folk = 200;
  for (const [k, ok] of Object.entries({ outlaws: d => d.k === 'outlaws', dead: d => d.k === 'dead', vigil: d => d.k === 'vigil' && !d.need.length, ruin: d => d.site && d.k !== 'spire' && d.g.length, wonder: d => d.mark && d.k === 'beasts', lair: d => d.k === 'lair' && d.t === 4 })) {
    const sq = find(C, ok);
    if (sq < 0) continue;
    for (const b of h.bands) for (const m of b.men) { m.blood = 100; m.wo = []; }
    put(h, beside(C, sq));
    const d = Claim.dareAt(C, sq), waves = d.waves, r = await ask(C, links, a, 'march', { h: h.id, to: sq, goal: 'claim' });
    assert.ok(r.ok, `${k}: ${r.why}`);
    await until(C, links, () => R.fights.length, 900, `the ${k} fight`);
    const G = await enter(C, a, 'watch', { at: sq });
    let most = 0;
    await until(C, links, () => { const f = R.fights[0]; if (f) { most = Math.max(most, f.wave || 0); if (C.rooms.get(`f${f.id}`)) check(C.rooms.get(`f${f.id}`).G); } return !f; }, 9000, `the end of the ${k} fight`);
    assert.ok(G && R.hosts.includes(h), `${k} (${guardsWord(d.g)}) beat ${d.s}`);
    assert.equal(R.land[sq], a.side, `${k} was not won`);
    assert.equal(most, waves - 1, `${k} came in ${most + 1} waves`);
    assert.ok(!R.hosts.some(q => q.lot !== undefined), 'guards are left behind');
    done[k] = d;
    if (d.beast) assert.ok(R.slain.includes(d.beast.id) && !C.burrow(a.side).G.world.beasts[d.beast.id].alive && w.beasts[d.beast.id].alive, 'the monster is dead for all, and the old tales stay as they are');
    if (d.beast) assert.ok(me.beasts === 1 && h.loot.some(g => (g[3] || {}).name === `a tooth of ${d.beast.n}`), `${me.beasts} monsters, ${JSON.stringify(h.loot.slice(0, 4))}`);
    sound(C, new Map());
  }
  assert.ok(done.outlaws && done.dead && done.vigil && done.lair, Object.keys(done).join());
  assert.equal(a.faults, 0);
  assert.deepEqual(io.faults, []);
  // The treasure goes home with them.
  const G = C.burrow(a.side).G, named = h.loot.filter(g => Array.isArray(g) && g[3] && g[3].name).map(g => g[3].name);
  put(h, beside(C, me.seat));
  await ask(C, links, a, 'march', { h: h.id, to: me.seat });
  await until(C, links, () => !R.hosts.includes(h), 900, 'the way home');
  await turn(C, links, 5);
  for (const n of named) assert.ok([...G.items.values()].some(it => it.name === n), `${n} did not arrive`);
});

test('harsh land needs supplies and enough fighters, and what is not used comes back', async () => {
  const { C, R, io, a, me } = await strong({}, 4), links = [a], G = C.burrow(a.side).G, h = await band(C, links, a), sq = find(C, d => d.k === 'hard' && d.need.some(q => q[0] === 'cloth'));
  assert.ok(sq >= 0);
  const d = Claim.dareAt(C, sq), stock = async k => (await ask(C, links, a, 'squads', {})).stock[k];
  G.looking = 0; for (const it of [...G.items.values()]) if (['cloth', 'hide'].includes(it.t)) C_.delItem(G, it); G.looking = 1;
  put(h, beside(C, sq));
  assert.match((await ask(C, links, a, 'march', { h: h.id, to: sq, goal: 'claim' })).why, /You need \d+ pieces of cloth/);
  G.looking = 0; for (let k = 0; k < 6; k++) C_.addItem(G, 'hide', 'hide', G.start); G.looking = 1;
  const men = h.bands[0].men.slice();
  h.bands = [{ ...h.bands[0], men: men.slice(0, 1) }];
  assert.match((await ask(C, links, a, 'march', { h: h.id, to: sq, goal: 'claim' })).why, /at least 3 fighters/);
  assert.equal(await stock('cloth'), 6, 'a claim that cannot start costs nothing');
  h.bands = [{ ...h.bands[0], men }];
  const food = await stock('food');
  assert.ok((await ask(C, links, a, 'march', { h: h.id, to: sq, goal: 'claim' })).ok);
  const paid = d.need.find(q => q[0] === 'cloth')[1], ate = d.need.find(q => q[0] === 'food')[1];
  assert.equal(await stock('cloth'), 6 - paid);
  assert.ok(await stock('food') <= food - ate);
  await until(C, links, () => h.claim, 900, 'the camp');
  assert.ok((await ask(C, links, a, 'march', { h: h.id, to: sq, goal: 'claim' })).ok, 'supplies are paid once for each place');
  assert.equal(await stock('cloth'), 6 - paid);
  await until(C, links, () => h.claim, 900, 'the second camp');
  const t0 = R.t;
  await until(C, links, () => R.land[sq] === a.side, 900, 'the claim');
  assert.ok(R.t - t0 >= 35, `it took only ${R.t - t0} beats`);
  assert.equal(h.pack, null);
  // Supplies for a place that nobody took come home again.
  const next = find(C, (q, s) => q.k === 'hard' && s !== sq && q.need.length === 2);
  G.looking = 0; for (let k = 0; k < 6; k++) C_.addItem(G, 'hide', 'hide', G.start); G.looking = 1;
  const was = await stock('cloth');
  put(h, beside(C, next));
  assert.ok((await ask(C, links, a, 'march', { h: h.id, to: next, goal: 'claim' })).ok);
  assert.ok(await stock('cloth') < was);
  put(h, beside(C, me.seat));
  await ask(C, links, a, 'march', { h: h.id, to: me.seat });
  await until(C, links, () => !R.hosts.includes(h), 900, 'the way home');
  await turn(C, links, 4);
  assert.ok(await stock('cloth') >= was);
  assert.deepEqual(io.faults, []);
});

test('smallholders join for a gift, and send settlers', async () => {
  const { C, R, io, a } = await strong({}, 4), links = [a], G = C.burrow(a.side).G, h = await band(C, links, a), sq = find(C, d => d.k === 'folk'), d = Claim.dareAt(C, sq);
  G.looking = 0;
  for (let k = 0; k < 20; k++) for (const [t, m] of [['cloth', 'linen'], ['block', 'chalk'], ['log', 'oak'], ['bar', 'iron']]) C_.addItem(G, t, m, G.start);
  G.looking = 1;
  const n = C_.folk(G).length;
  assert.equal(await take(C, links, a, h, sq), '');
  assert.equal(R.land[sq], a.side, `${d.need} was not enough`);
  await turn(C, links, 4);
  assert.ok(C_.folk(G).length > n, 'nobody came');
  assert.deepEqual(io.faults, []);
});

test('guards who win are weaker for some days, and the wounded crawl home', async () => {
  const { C, R, io, a } = await strong({}, 4, 5), links = [a], h = await band(C, links, a), sq = find(C, d => (d.k === 'outlaws' || d.k === 'beasts') && d.t >= 3 && d.waves === 1);
  const d = Claim.dareAt(C, sq);
  for (const b of h.bands) for (const m of b.men) { m.sk = {}; m.arms = m.arms.filter(q => q[0] === 'weapon'); m.blood = 60; }
  await take(C, links, a, h, sq);
  assert.equal(R.land[sq], undefined, 'five tired moles won');
  const o = R.lots[sq], now = Claim.dareAt(C, sq);
  assert.ok(o && o.g, 'nobody of the guards was hurt');
  {
    assert.ok(now.left && now.s <= d.s && now.until > R.t);
    const again = o.g.n;
    R.t += 3 * 60 + 1;
    assert.ok(!Claim.dareAt(C, sq).left, `${again} are still weak`);
  }
  assert.ok(!R.hosts.some(q => q.lot !== undefined));
  assert.deepEqual(io.faults, []);
  sound(C, new Map());
});

test('land gives goods by its kind, and roads home, lodges, sets and wonders change how much', () => {
  const w = makeWorld(7, 60, 'small'), seat = 40 * 64 + 30, sum = (l, t) => l.list.filter(g => g[0] === t).reduce((n, g) => n + g[2], 0), all = [];
  for (let sq = 0; sq < w.ww * w.wh; sq++) all.push([sq, lotAt(w, sq)]);
  const [sq, one] = all.find(([q, l]) => l.res === 'fish' && l.t === 1 && q !== seat) || all.find(([q, l]) => l.res === 'fish' && q !== seat), x = harvest(w, [seat, sq], [seat], {}), far = x.far.length;
  assert.equal(far, apart(w, seat, sq) < 2 ? 0 : 1);
  assert.ok(sum(x, 'fish') > 0);
  assert.ok(sum(harvest(w, [seat, sq], [seat], { [sq]: { lv: POSTS.lodge.bit } }), 'fish') >= sum(x, 'fish') * 1.4, 'a lodge gives twice as much');
  const three = all.filter(([, l]) => l.res === 'fish' && l.t === one.t).slice(0, 3).map(q => q[0]);
  assert.ok(sum(harvest(w, [seat, ...three], [seat], {}), 'fish') > sum(harvest(w, [seat, ...three.slice(0, 1)], [seat], {}), 'fish') * 3, 'three of a kind help each other');
  for (const k of Object.keys(BOON)) { const m = all.find(([, l]) => l.mark && l.mark.k === k); if (m) assert.ok(harvest(w, [m[0]], [], {}).boons.includes(k)); }
  assert.deepEqual([0, 24, 25, 60, 119, 120, 999].map(rankFor), [0, 0, 1, 2, 2, 3, 5]);
  const s = { folk: 7, hold: 2, boons: ['peak', 'stones'] };
  assert.equal(landLimit(s), 10 + 7 + 6 + 5);
  assert.equal(hostLimit({ rules: { hosts: 3 } }, s), 4);
});

test('the weekly carts, the ranks and their settlers arrive', async () => {
  const { C, R, io, a, me } = await strong({}, 4), links = [a], G = C.burrow(a.side).G;
  me.folk = 200;
  let n = 0;
  for (let sq = 0; sq < C.w.ww * C.w.wh && n < 26; sq++) if (free(R, C.w, sq)) { Claim.give(C, sq, a.side); n++; }
  const folk = C_.folk(G).length;
  C.refresh(me);
  await turn(C, links, 3);
  assert.ok(me.hold >= 1, `${me.pts} points give no rank`);
  assert.ok(C_.folk(G).length >= folk + RANKS[1].folk);
  const hold = me.hold, c = Claim.countryOf(C, me), before = G.items.size;
  assert.ok(c.list.length > 5);
  while (R.t % 420 !== 419) R.t++;
  await turn(C, links, 12);
  assert.ok(G.items.size > before + 4, 'no goods came');
  C.refresh(me);
  assert.equal(me.hold, hold, 'a rank comes once');
  assert.ok(C.score(me) >= me.pts);
  assert.deepEqual(io.faults, []);
});

const stock = (G, n) => { G.looking = 0; for (let k = 0; k < n; k++) { C_.addItem(G, 'block', 'chalk', G.start); C_.addItem(G, 'log', 'oak', G.start); } G.looking = 1; };
const built = (R, sq, k) => (R.lots[sq] || {}).lv & POSTS[k].bit;
test('only a war party on the spot can build. The work takes days, stops when they leave, and shows on the ground', async () => {
  const { C, R, io, a, me } = await strong({}, 4), links = [a], G = C.burrow(a.side).G, own = C.landsOf(a.side).filter(q => q !== me.seat), sq = own[0];
  for (const o of [{ sq, what: 'lodge' }, { h: 7, what: 'fort' }, { what: 'fort' }]) assert.match((await ask(C, links, a, 'post', o)).why, /need a war party in camp/);
  const h = await band(C, links, a);
  assert.match((await ask(C, links, a, 'post', { h: h.id, what: 'lodge' })).why, /belongs to you/, 'they built in their own burrow');
  put(h, sq);
  assert.match((await ask(C, links, a, 'post', { h: h.id, what: 'fort' })).why, /40 stone blocks and 10 logs/);
  assert.ok((await ask(C, links, a, 'post', { h: h.id, what: 'toString' })).why);
  stock(G, 90);
  const blocks = () => [...G.items.values()].filter(it => it.t === 'block').length, had = blocks();
  R.sides[90] = { id: 90, kind: 'player', n: 'X', team: 'x', seat: null };
  const wild = beside(C, sq);
  R.land[wild] = 90; put(h, wild);
  assert.match((await ask(C, links, a, 'post', { h: h.id, what: 'fort' })).why, /belongs to you/);
  delete R.land[wild]; delete R.sides[90]; put(h, sq);
  assert.ok((await ask(C, links, a, 'post', { h: h.id, what: 'fort' })).ok);
  assert.equal(blocks(), had - 40);
  assert.ok(!built(R, sq, 'fort'), 'the fort stood there at once');
  await turn(C, links, 40);
  await enter(C, a, 'watch', { at: sq });
  assert.ok(isUp(a.G, 'fort') === false && a.G.field.up.fort > 0, 'nothing shows on the ground');
  const men = Claim.hands(h), t0 = R.t, was = a.G.field.up.fort;
  assert.ok(a.G.bands.every(b => b.order.k === 'build'));
  await turn(C, links, 300);
  assert.ok(a.G.field.up.fort > was + 10, 'the walls do not grow');
  assert.equal(a.map.get(`l${sq >> 8}`)[sq][4].fort, Math.floor(R.lots[sq].w.fort / POSTS.fort.work * 100));
  assert.equal(a.map.get(`h${h.id}`).work, 'fort');
  // They leave, and nobody goes on. What stands there stays, and costs nothing when they come back.
  await ask(C, links, a, 'march', { h: h.id, to: wild });
  const left = R.lots[sq].w.fort;
  await turn(C, links, 200);
  assert.equal(R.lots[sq].w.fort, left, 'the walls grew by themselves');
  put(h, sq);
  await enter(C, a, 'watch', { at: sq });
  assert.ok(a.G.field.up.fort >= was + 10 && a.G.bands.every(b => b.order.k === 'hold'));
  assert.ok((await ask(C, links, a, 'post', { h: h.id, what: 'fort' })).ok);
  assert.equal(blocks(), had - 40, 'they paid twice');
  await turn(C, links, 3);
  assert.ok(a.G.bands.every(b => b.order.k === 'build'), 'they do not work');
  await until(C, links, () => built(R, sq, 'fort'), 40000, 'the fort');
  assert.ok(R.t - t0 >= POSTS.fort.work / men, 'it was built too fast');
  await turn(C, links, 10);
  assert.ok(isUp(a.G, 'fort') && !broken(a.G));
  assert.equal(a.G.bands.filter(b => b.host === -1).reduce((n, b) => n + b.men.length, 0), 6, 'nobody moved in');
  check(C.rooms.get(`l${sq}`).G);
  assert.match((await ask(C, links, a, 'post', { h: h.id, what: 'fort' })).why, /already/);
  assert.ok(!h.work);
  assert.ok((await ask(C, links, a, 'post', { h: h.id, what: 'lodge' })).ok);
  await until(C, links, () => built(R, sq, 'lodge'), 40000, 'the lodge');
  assert.equal(R.lots[sq].w, undefined);
  // The owner can look at the fort when no squads are there, and sees those who live in it.
  await ask(C, links, a, 'march', { h: h.id, to: wild });
  await enter(C, a, 'watch', { at: sq });
  assert.equal(a.G.units.filter(u => u.host).length, 6);
  assert.equal(a.faults, 0);
  assert.deepEqual(io.faults, []);
});

test('friends build together, a battle stops the work, and squads beside a fort fight from inside it', async () => {
  const { C, R, w, io, a, me } = await strong({ pvp: true, shieldDays: 0, shieldFolk: 0 }, 4), b = await player(C, 'Birchwood', goodSpot(R, w, me.seat, 8)), links = [a, b], sq = C.landsOf(a.side).find(q => q !== me.seat);
  arm(C, b.side, 9); stock(C.burrow(a.side).G, 60);
  const h = await band(C, links, a, 1), q = await band(C, links, b);
  put(h, sq); put(q, beside(C, sq));
  assert.ok((await ask(C, links, a, 'post', { h: h.id, what: 'fort' })).ok);
  R.sides[b.side].team = me.team; put(q, sq);
  await turn(C, links, 21);
  const slow = R.lots[sq].w.fort; await turn(C, links, 100); const one = R.lots[sq].w.fort - slow;
  assert.ok((await ask(C, links, b, 'post', { h: q.id, what: 'fort' })).ok, 'a friend cannot help');
  const from = R.lots[sq].w.fort; await turn(C, links, 100);
  assert.ok(R.lots[sq].w.fort - from > one * 1.4, 'two parties are not faster than one');
  // Soldiers of a warlord come by. Nobody builds in a battle, and the winners go on afterward.
  const lord = livingLords(R)[0], raid = (n, y) => { const f = addHost(R, lord.id, beside(C, sq), 'Soldiers', [{ n: 'Company', men: hordeMen(R.rng, () => R.nid++, n, 'rat', y) }]); War.march(C, f, sq, { k: 'land', to: sq }); return f; };
  raid(3, 0);
  await until(C, links, () => R.fights.length, 900, 'the raid');
  assert.ok(C.rooms.get(`f${R.fights[0].id}`).G.field.up.fort > 0, 'the battle is not beside the walls');
  const still = R.lots[sq].w.fort; await turn(C, links, 60);
  if (R.fights.length) assert.equal(R.lots[sq].w.fort, still);
  await until(C, links, () => !R.fights.length, 6000, 'the end of the raid');
  await until(C, links, () => built(R, sq, 'fort'), 30000, 'the fort');
  raid(8, 1);
  await until(C, links, () => R.fights.length, 900, 'the second raid');
  await turn(C, links, 3);
  const G = C.rooms.get(`f${R.fights[0].id}`).G, inside = u => G.sides[u.side].team === me.team;
  assert.equal(G.units.filter(u => u.host && inside(u)).length, 6 + countOf(h) + countOf(q), 'the guards of the fort stayed in bed');
  assert.ok(G.units.filter(u => u.host && inside(u)).every(u => u.key) && !broken(G));
  await enter(C, a, 'watch', { at: sq });
  a.order('band', { b: 0, k: 'fight' });
  await until(C, links, () => !R.fights.length, 9000, 'the end of the second raid');
  assert.equal(R.land[sq], a.side); assert.ok(built(R, sq, 'fort'), 'the fort is gone, but its side won');
  assert.ok(R.hosts.every(o => o.lot === undefined));
  // Land that is given up keeps nothing.
  await ask(C, links, a, 'release', { sq });
  assert.equal(R.lots[sq].lv, 0); assert.equal(R.lots[sq].w, undefined);
  assert.equal(a.faults + b.faults, 0);
  assert.deepEqual(io.faults, []);
});

test('a fort must be beaten first', async () => {
  const { C, R, w, io, a, me } = await strong({ pvp: true, shieldDays: 0, shieldFolk: 0 }, 4), b = await player(C, 'Birchwood', goodSpot(R, w, me.seat, 8)), links = [a, b], sq = C.landsOf(b.side).find(q => q !== R.sides[b.side].seat);
  R.lots[sq] = { ...R.lots[sq], lv: 3 };
  await turn(C, links, 12);
  assert.equal(b.map.get(`l${sq >> 8}`)[sq][1], 3, 'the page does not know what stands there');
  const d = Claim.dareAt(C, sq);
  assert.equal(d.k, 'fort');
  // Soldiers of a warlord meet the guards of the fort, and lose or win. The owner may give orders to them.
  const lord = livingLords(R)[0], at = beside(C, sq), foe = addHost(R, lord.id, at, 'Soldiers', [{ n: 'Company', men: hordeMen(R.rng, () => R.nid++, 2, 'rat', 0) }]);
  War.march(C, foe, sq, { k: 'land', to: sq });
  await until(C, links, () => R.fights.length, 600, 'the raid');
  await enter(C, b, 'watch', { at: sq });
  const field = C.rooms.get(`f${R.fights[0].id}`).G, ours = field.bands.find(q => q.side === b.side);
  assert.ok(ours.order.fort, 'the guards do not hold the fort');
  b.order('band', { b: 0, k: 'hold' });
  await turn(C, links, 4);
  assert.equal(ours.order.k, 'hold', 'the guards do not listen to their owner');
  b.order('band', { b: 0, k: 'fight' });
  await until(C, links, () => !R.fights.length, 6000, 'the end of the raid');
  assert.equal(R.land[sq], b.side);
  assert.equal(R.lots[sq].lv, 3, 'the fort still stands');
  assert.equal(partiesOf(R, b.side).length, 0, 'the guards of a fort are not a war party');
  sound(C, new Map());
  const h = await band(C, links, a);
  assert.equal(await take(C, links, a, h, sq), '');
  assert.equal(R.land[sq], a.side);
  assert.equal(R.lots[sq].lv, 0, 'the winner found the buildings standing');
  assert.ok(R.lots[sq].w.fort > 0 && R.lots[sq].w.lodge === undefined, 'the broken fort cannot be repaired');
  assert.equal(me.beasts || 0, 0);
  assert.equal(b.faults, 0);
  assert.deepEqual(io.faults, []);
  sound(C, new Map());
});

test('a horde that beats a fort takes the land', async () => {
  const { C, R, io, a } = await strong({}, 4), links = [a], sq = C.landsOf(a.side).find(q => q !== R.sides[a.side].seat), lord = livingLords(R)[0];
  R.lots[sq] = { ...R.lots[sq], lv: POSTS.fort.bit };
  const foe = addHost(R, lord.id, beside(C, sq), 'Soldiers', [{ n: 'Company', men: hordeMen(R.rng, () => R.nid++, 22, 'rat', 3) }]);
  War.march(C, foe, sq, { k: 'land', to: sq });
  await until(C, links, () => R.land[sq] === lord.id, 9000, 'the loss of the land');
  assert.equal(R.lots[sq].lv, 0);
  await until(C, links, () => !R.hosts.includes(foe) || foe.k === 'march', 900, 'the way home');
  const d = Claim.dareAt(C, sq);
  assert.equal(d.k, 'patrol');
  const h = await band(C, links, a);
  assert.equal(await take(C, links, a, h, sq), '');
  assert.equal(R.land[sq], a.side, 'the land did not come back');
  assert.deepEqual(io.faults, []);
});

test('friends on the same ground join the fight and get a share, and nobody can take what they may not', async () => {
  const { C, R, w, io, a, me } = await strong({}, 4), b = await player(C, 'Birchwood', goodSpot(R, w, me.seat, 8)), links = [a, b];
  arm(C, b.side, 10);
  assert.ok((await ask(C, links, a, 'guild', { act: 'make', name: 'The Late Lanterns' })).ok);
  assert.ok((await ask(C, links, a, 'guild', { act: 'set', open: 1 })).ok);
  assert.ok((await ask(C, links, b, 'guild', { act: 'join', g: me.guild })).ok);
  const h = await band(C, links, a), q = await band(C, links, b), sq = find(C, d => d.k === 'beasts' && d.t === 3 && d.waves === 1);
  put(q, sq); q.since = R.t;
  assert.equal(await take(C, links, a, h, sq), '');
  assert.equal(R.land[sq], a.side);
  assert.ok(q.loot && q.loot.length, 'the friend got nothing');
  assert.match(Claim.whyNot(C, b.side, sq), /your ally/);
  const theirs = C.landsOf(b.side).find(s => s !== R.sides[b.side].seat);
  R.sides[b.side].team = `p${b.side}`;
  assert.match(Claim.whyNot(C, a.side, theirs), /new or small/);
  assert.match(Claim.whyNot(C, a.side, R.sides[b.side].seat), /under a burrow/);
  const town = w.sites.find(s => R.sites[s.id] && R.sites[s.id].pop > 0);
  assert.match(Claim.whyNot(C, a.side, town.at), /town/);
  me.folk = -9;
  assert.match(Claim.whyNot(C, a.side, find(C, d => d.k === 'quiet')), /your limit/);
  assert.deepEqual(io.faults, []);
});

test('a server that stops in the middle of a fight for land goes on, and an old world gets the new land', async () => {
  const { C, R, w, io, a } = await strong({}, 4), links = [a], h = await band(C, links, a), sq = find(C, d => d.k === 'vigil' && !d.need.length);
  put(h, beside(C, sq));
  assert.ok((await ask(C, links, a, 'march', { h: h.id, to: sq, goal: 'claim' })).ok);
  await until(C, links, () => R.fights.length && R.fights[0].wave, 6000, 'the second wave');
  for (const lose of [false, true]) {
    await C.saveAll();
    const io2 = memory();
    for (const [k, v] of io.m) io2.m.set(k, v);
    if (lose) for (const k of [...io2.m.keys()]) if (k[0] === 'f') io2.m.delete(k); // the field was not saved
    const C2 = new Core(unpack(io2.m.get('realm')), w, io2);
    await C2.resume();
    const mine = C2.R.hosts.find(q => q.id === h.id);
    await until(C2, [], () => !C2.R.fights.length, 9000, 'the end of the fight');
    assert.equal(C2.R.land[sq], a.side, `lose=${lose} ${mine.k}`);
    assert.ok(!C2.R.hosts.some(q => q.lot !== undefined));
    assert.deepEqual(io2.faults, []);
    sound(C2, new Map());
  }
  // A world from before the land had guards.
  const old = unpack(pack(R));
  delete old.lots; delete old.slain;
  for (const s of Object.values(old.sides)) { delete s.pts; delete s.boons; delete s.hold; }
  const C3 = new Core(old, w, memory()), s = C3.R.sides[a.side];
  assert.ok(C3.view(true).set.slain && Number.isFinite(C3.score(s)) && Number.isFinite(landLimit(s)));
  C3.refresh(s);
  assert.ok(s.pts >= C3.landsOf(a.side).length);
  await settle();
});

test('a page works out the same as the server', async () => {
  const { C, R, w, a } = await strong({}, 4), links = [a], h = await band(C, links, a);
  put(h, find(C, d => d.k === 'quiet')); h.since = R.t;
  await until(C, links, () => h.loot, 600, 'a claim');
  await turn(C, links, 12);
  const side = sq => a.all('s').find(s => s.land.includes(sq)), rec = sq => { const q = (a.map.get(`l${sq >> 8}`) || {})[sq]; return q && { f: q[0], lv: q[1], c: q[2], ...(q.length > 3 ? { g: { n: q[3], s: q[4], until: q[5] } } : {}) }; };
  for (let sq = 0; sq < w.ww * w.wh; sq++) {
    const p = dareOf(lotAt(w, sq, a.map.get('slain')), side(sq), rec(sq), R.t), q = Claim.dareAt(C, sq);
    assert.deepEqual([p.k, p.s, p.t, p.need, p.men], [q.k, q.s, q.t, q.need, q.men], `square ${sq}`);
  }
  assert.ok(TAME > 0 && newRealm(w).lots && countOf(h) && hashOf(C.burrow(a.side).G));
});
