// Guilds, and people with accounts of their own who build one burrow together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { realm, player, enter, turn, goodSpot, arm, begin, work, oddOrder, stare, makeRng } from './realm-kit.js';
import { sound } from './sound.js';
import { check } from './helpers.js';
import { hashOf, pack, unpack } from '../src/realm/pack.js';
import { Core } from '../src/realm/core.js';
import * as War from '../src/realm/war.js';
import { membersOf } from '../src/realm/guild.js';

const send = async (C, l, link, k, o) => { const p = link.ask(k, o); await turn(C, l, 4); return p; };
const until = async (C, l, fn, most = 4000, what = 'it') => { for (let k = 0; k < most; k += 10) { if (fn()) return; await turn(C, l, 10); } throw new Error(`${what} never happened`); };
const healthy = (C, io) => { assert.deepEqual(io.faults, []); sound(C, new Map()); for (const r of C.rooms.values()) check(r.G); };
async function same(C, l) { // every copy equals the realm
  for (const r of C.rooms.values()) r.flush();
  for (const q of l) { await q.work; if (!q.G) continue; q.run(1e6, 1e6); const r = C.rooms.get(q.room.r); assert.equal(q.G.tick, r.G.tick); assert.equal(hashOf(q.G), hashOf(r.G)); assert.equal(q.faults, 0); }
}
const heard = link => { const l = []; link.on.note = n => l.push(n); return l; };
const box = (x, y, dx, dy) => ({ x0: x, y0: y, x1: x + dx, y1: y + dy });
const at = G => [G.start % 96, Math.floor(G.start / 96) % 96, Math.floor(G.start / 9216)];
async function guild(C, l, a, ...others) { // a founds it, and the others follow an invitation
  const r = await send(C, l, a, 'guild', { act: 'make', name: 'The Late Lanterns' });
  assert.ok(r.ok, r.why);
  for (const q of others) { if (!q.self) await send(C, l, q, 'guild', { act: 'code', code: 'nothing' }); assert.ok((await send(C, l, a, 'guild', { act: 'invite', to: q.self })).ok); const j = await send(C, l, q, 'guild', { act: 'join', g: r.guild }); assert.ok(j.ok && !j.asked, j.why); }
  return C.R.guilds[r.guild];
}

test('two people with accounts of their own build one burrow together, and one of them has no burrow', async () => {
  const { C, R, w, io } = realm({}), a = await player(C, 'Ashdown', goodSpot(R, w), 0, { who: 'Ada' }), b = await player(C, '', null, 0, { who: 'Bryn' }), l = [a, b], rng = makeRng(5);
  await enter(C, a); begin(a);
  assert.equal(b.self, 0);
  const g = await guild(C, l, a, b), notes = heard(a), told = heard(b);
  assert.equal(R.sides[b.self].seat, null); assert.equal(membersOf(R, g.id).length, 2);
  // a member may look, but not touch
  const seat = R.sides[a.side].seat, G = C.burrow(a.side).G, [x, y, z] = at(G);
  await enter(C, b, 'watch', { at: seat });
  b.order('mark', { t: 'dig', r: box(x + 20, y, 3, 3), z: z - 5 }); b.order('alarm', {}); await turn(C, l, 8);
  assert.ok(!G.alarm && !G.desig.has(x + 20 + y * 96 + (z - 5) * 9216), 'somebody who may only look gave an order');
  assert.match((await send(C, l, b, 'play', { side: a.side })).why, /not allowed to build/);
  // ask, and be let in
  assert.ok((await send(C, l, b, 'help', { act: 'ask', to: a.self })).ok);
  assert.match(notes.at(-1).txt, /Bryn asks to build/); assert.deepEqual(a.club.wants, [b.self]);
  assert.ok((await send(C, l, a, 'help', { act: 'let', to: b.self })).ok);
  assert.match(told.at(-1).txt, /Ada lets you build in Ashdown/); assert.equal(told.at(-1).play, a.self);
  assert.ok((await send(C, l, b, 'play', { side: a.side })).ok);
  assert.equal(b.side, a.side); assert.notEqual(b.self, a.self); assert.ok(b.helping && !a.helping);
  await enter(C, b);
  a.order('mark', { t: 'dig', r: box(x - 9, y - 8, 4, 4), z: z - 5 }); b.order('mark', { t: 'dig', r: box(x + 5, y - 8, 4, 4), z: z - 5 });
  b.order('build', { type: 'wall', r: box(x + 6, y + 10, 5, 0), z, turn: 0, mat: null }); b.order('sqnew', {}); await turn(C, l, 8);
  for (const q of [a, b]) { assert.ok(q.G.desig.has(x - 9 + (y - 8) * 96 + (z - 5) * 9216)); assert.ok(q.G.desig.has(x + 5 + (y - 8) * 96 + (z - 5) * 9216)); assert.equal(q.G.squads.length, 2); }
  b.order('unmark', { i: x - 9 + (y - 8) * 96 + (z - 5) * 9216 }); await turn(C, l, 6);
  assert.ok(!a.G.desig.has(x - 9 + (y - 8) * 96 + (z - 5) * 9216), 'one cannot rub out what the other marked');
  for (let k = 0; k < 120; k++) { if (k % 20 === 5) work(k % 40 === 5 ? a : b); for (const q of l) if (k % 4 === 0) { const [n, o] = oddOrder(rng, q.G); q.order(n, o); } stare(b.G, rng); await turn(C, l, 20); }
  await same(C, l);
  assert.ok(G.stats.dug > 40);
  healthy(C, io);
});

test('friends in one burrow see each other, and a besieger does not', async () => {
  const { C, R, w } = realm({ pvp: true, warn: 5, shieldDays: 0, shieldFolk: 0 });
  const a = await player(C, 'Ashdown', goodSpot(R, w), 0, { who: 'Ada' }), b = await player(C, '', null, 0, { who: 'Bryn' }), z = await player(C, 'Zeal', goodSpot(R, w, R.sides[a.side].seat, 4), 0, { who: 'Zed' }), l = [a, b, z];
  arm(C, z.side, 15); arm(C, a.side, 10); await enter(C, a); await enter(C, z); await guild(C, l, a, b);
  assert.ok((await send(C, l, a, 'help', { act: 'all', v: 1 })).ok);
  assert.ok((await send(C, l, b, 'play', { side: a.side })).ok); await enter(C, b);
  b.look(10, 20, 18); await turn(C, l, 6);
  assert.deepEqual(a.peers.map(p => [p.n, p.b, p.at]), [['Bryn', 1, [10, 20, 18]]]);
  b.look(1e9, 0, 0); b.look('x', 0, 0); b.look(-1, 0, 0); await turn(C, l, 6);
  assert.deepEqual(a.peers[0].at, [10, 20, 18]);
  const others = []; a.on.other = (n, o) => others.push(n); b.order('alarm', {}); await turn(C, l, 6); assert.deepEqual(others, ['alarm']);
  const r = await send(C, l, z, 'raise', { squads: z.G.squads.map(s => s.id) });
  await send(C, l, z, 'march', { h: r.host, to: R.sides[a.side].seat, goal: 'siege' });
  await until(C, l, () => C.burrow(a.side).G.assault, 4000, 'the assault');
  await enter(C, z, 'watch', { at: R.sides[a.side].seat }); a.look(5, 6, 7); await turn(C, l, 6);
  assert.deepEqual(z.peers, []); assert.equal(a.peers.length, 1); assert.deepEqual(b.peers[0].at, [5, 6, 7]);
  // the friend fights for the burrow, but cannot give it away
  b.order('yield', {}); await turn(C, l, 6); assert.ok(!C.burrow(a.side).G.assault || C.burrow(a.side).G.assault.over !== 'yield');
  assert.ok(!R.news.some(n => /surrendered/.test(n.txt)));
  b.leave(); await turn(C, l, 6); assert.deepEqual(a.peers, []);
  await same(C, l);
});

test('a friend raises and leads the host of a burrow, and goes back to their own', async () => {
  const { C, R, w, io } = realm({ pvp: true, shieldDays: 0, shieldFolk: 0 }), a = await player(C, 'Ashdown', goodSpot(R, w)), b = await player(C, 'Birchwick', goodSpot(R, w, R.sides[a.side].seat, 5)), l = [a, b];
  arm(C, a.side, 10); arm(C, b.side, 5); await enter(C, a); await enter(C, b); await guild(C, l, a, b);
  const own = b.side;
  await send(C, l, a, 'help', { act: 'let', to: b.self }); await send(C, l, b, 'play', { side: a.side }); await enter(C, b);
  assert.equal(b.G.name, 'Ashdown');
  const r = await send(C, l, b, 'raise', { squads: b.G.squads.map(s => s.id) }), h = R.hosts.find(q => q.id === r.host);
  assert.equal(h.side, a.side);
  assert.ok((await send(C, l, b, 'march', { h: h.id, to: R.sides[a.side].seat - 1 })).ok); assert.ok((await send(C, l, a, 'halt', { h: h.id })).ok);
  assert.equal(R.sides[own].n, 'Birchwick');
  // a word about their own burrow still reaches them
  const notes = heard(b); C.warn(own, 'Something stirs.'); await turn(C, l, 2); assert.equal(notes.at(-1).txt, 'Birchwick: Something stirs.');
  assert.ok((await send(C, l, b, 'play', { side: b.self })).ok); await enter(C, b); assert.equal(b.G.name, 'Birchwick');
  assert.match((await send(C, l, b, 'march', { h: h.id, to: 5 })).why, /cannot leave now/);
  await same(C, l); healthy(C, io);
});

test('the right to build ends with the guild, at once', async () => {
  for (const end of ['stop', 'kick', 'leave', 'share', 'fallen']) {
    const { C, R, w, io } = realm({ pvp: true }), a = await player(C, 'Ashdown', goodSpot(R, w)), b = await player(C, '', null, 0, { who: 'Bryn' }), l = [a, b];
    await enter(C, a); await guild(C, l, a, b);
    if (end === 'share') await send(C, l, a, 'help', { act: 'all', v: 1 }); else await send(C, l, a, 'help', { act: 'let', to: b.self });
    await send(C, l, b, 'play', { side: a.side }); await enter(C, b); assert.equal(b.G.name, 'Ashdown');
    const G = C.burrow(a.side).G; let why = ''; b.on.role = m => { why = m.why; };
    if (end === 'stop') await send(C, l, a, 'help', { act: 'stop', to: b.self });
    if (end === 'share') await send(C, l, a, 'help', { act: 'all', v: 0 });
    if (end === 'kick') await send(C, l, a, 'guild', { act: 'kick', to: b.self });
    if (end === 'leave') await send(C, l, b, 'guild', { act: 'leave' });
    if (end === 'fallen') { C.fallen(C.burrow(a.side), R.sides[a.side]); await turn(C, l, 6); }
    assert.equal(b.side, b.self, end); assert.match(why, /can no longer build/);
    const was = G.alarm; b.order('alarm', {}); await turn(C, l, 12); assert.equal(G.alarm, was, `${end}: the order was obeyed`);
    assert.equal(!!b.room, end === 'stop' || end === 'share', `${end}: only members may look on`);
    if (end === 'kick' || end === 'leave') assert.deepEqual(R.sides[a.self].help, []);
    healthy(C, io);
  }
});

test('a guild has a leader, captains, a code, requests and a place for private words', async () => {
  const { C, R, w, io } = realm({ pvp: true, guild: 4 }), a = await player(C, 'Ashdown', goodSpot(R, w), 0, { who: 'Ada' }), l = [a];
  for (const who of ['Bryn', 'Cole', 'Dara', 'Eve']) l.push(await player(C, '', null, 0, { who }));
  const [, b, c, d, e] = l, act = (q, what, o) => send(C, l, q, 'guild', { act: what, ...o }), no = async (q, what, o) => assert.ok((await act(q, what, o)).why, `${what} was allowed`);
  assert.match((await act(a, 'make', { name: '<>' })).why, /3 letters/);
  const g = await guild(C, l, a, b);
  await no(b, 'invite', { to: a.self }); await no(b, 'set', { open: 1 }); await no(b, 'kick', { to: a.self }); await no(b, 'rank', { to: a.self, v: 0 }); await no(b, 'make', { name: 'Another' });
  assert.equal(b.club.g.code, '', 'a plain member sees the code'); assert.equal(a.club.g.code, g.code);
  assert.match((await act(c, 'make', { name: 'the late LANTERNS' })).why, /has that name/);
  assert.equal((await act(c, 'join', { g: g.id })).asked, 1); assert.equal(R.sides[c.self].guild, 0);
  assert.deepEqual(a.club.g.asks, [c.self]); assert.deepEqual(b.club.g.asks, []); assert.deepEqual(c.club.asked, [g.id]);
  await no(b, 'let', { to: c.self });
  assert.ok((await act(a, 'rank', { to: b.self, v: 1 })).ok); assert.ok((await act(b, 'let', { to: c.self })).ok); assert.equal(R.sides[c.self].guild, g.id);
  await no(b, 'kick', { to: a.self }); await no(c, 'kick', { to: b.self });
  assert.ok((await act(d, 'code', { code: ` ${g.code.toLowerCase().slice(0, 4)}-${g.code.slice(4)} ` })).ok); await no(e, 'code', { code: g.code }); // it is full
  assert.equal(membersOf(R, g.id).length, 4);
  // words that stay in the guild
  const p = send(C, l, c, 'chat', { t: 'Soup <at> eight', g: 1 }); assert.ok((await p).ok);
  assert.equal(d.club.g.chat.at(-1).txt, 'Soup <at> eight'); assert.equal(d.club.g.chat.at(-1).who, 'Cole'); assert.equal(e.club && e.club.g, null); assert.ok(!(e.map.get('chat') || []).length);
  assert.ok((await send(C, l, e, 'chat', { t: 'Hello', g: 1 })).why);
  // the leader goes, and a captain follows
  const old = g.code; await act(a, 'set', { fresh: 1, name: 'The Early Lanterns', open: 1 }); assert.notEqual(g.code, old); assert.equal(g.n, 'The Early Lanterns');
  assert.ok((await act(a, 'leave')).ok); assert.equal(g.lead, b.self); assert.notEqual(R.sides[a.self].team, R.sides[b.self].team);
  assert.ok((await act(e, 'join', { g: g.id })).ok); assert.equal(R.sides[e.self].guild, g.id, 'the door is open');
  assert.ok((await act(b, 'kick', { to: e.self })).ok); await act(b, 'rank', { to: c.self, v: 2 }); assert.equal(g.lead, c.self); assert.equal(R.sides[b.self].rank, 1);
  for (const q of [b, c, d]) await act(q, 'leave');
  assert.deepEqual(R.guilds, {}); healthy(C, io);
  for (const what of ['constructor', '__proto__', 'toString', null, 5]) await no(a, what, {});
  for (const what of ['constructor', '__proto__', 'ask', 'let', 'all']) assert.ok((await send(C, l, e, 'help', { act: what, to: a.self })).why);
});

test('somebody who built with others can found a burrow later, and keeps the guild', async () => {
  const { C, R, w, io } = realm({ pvp: true }), a = await player(C, 'Ashdown', goodSpot(R, w)), b = await player(C, '', null, 0, { who: 'Bryn' }), l = [a, b], ids = []; C.onFound = (c, id) => ids.push(id);
  await enter(C, a); const g = await guild(C, l, a, b); await send(C, l, a, 'help', { act: 'let', to: b.self }); await send(C, l, b, 'play', { side: a.side });
  const me = b.self, plan = (await import('../src/sim/embark.js')).kit('wardens');
  const r = await send(C, l, b, 'found', { sq: goodSpot(R, w, R.sides[a.side].seat, 6), plan, name: 'Birchwick' });
  assert.ok(r.ok, r.why); assert.equal(r.side, me); assert.equal(b.side, me); assert.equal(R.sides[me].guild, g.id); assert.equal(R.sides[me].team, R.sides[a.side].team); assert.deepEqual(ids, [me, me]);
  await enter(C, b); assert.equal(b.G.name, 'Birchwick'); assert.equal(b.G.realm.team, `g${g.id}`);
  assert.match(War.whyNoSiege(C, me, R.sides[a.side]), /your guild/);
  healthy(C, io);
});

test('a friend keeps the burrow awake, comes back to it after a broken line, and it is all there after a restart', async () => {
  const { C, R, w, io } = realm({}), a = await player(C, 'Ashdown', goodSpot(R, w)), b = await player(C, '', null, 0, { who: 'Bryn' }), l = [a, b], side = a.side;
  await enter(C, a); await guild(C, l, a, b); await send(C, l, a, 'help', { act: 'let', to: b.self }); await send(C, l, b, 'play', { side }); await enter(C, b);
  a.close(); await turn(C, [b], 500); assert.ok(C.burrow(side), 'the burrow fell asleep under the hands of a friend'); assert.ok(b.G);
  const self = b.self; b.close(); await turn(C, [], 400); assert.ok(!C.burrow(side));
  const c = await player(C, '', null, self, { as: side }); assert.equal(c.side, side); await enter(C, c); assert.equal(c.G.name, 'Ashdown'); c.close();
  // looking on does not keep it awake, and a guest of a sleeping burrow sees a copy
  const d = await player(C, '', null, self); await enter(C, d, 'watch', { at: R.sides[side].seat }); d.close();
  await turn(C, [], 400); assert.ok(!C.burrow(side)); const e = await player(C, '', null, self); await enter(C, e, 'watch', { at: R.sides[side].seat }); assert.equal(e.room.visit, side); assert.ok(!C.burrow(side)); e.close(); await turn(C, [], 80);
  await C.saveAll();
  const again = new Core(unpack(io.m.get('realm')), w, io); await again.resume();
  const f = await player(again, '', null, self, { as: side }); assert.equal(f.side, side); await enter(again, f); assert.equal(f.G.name, 'Ashdown'); await turn(again, [f], 60); await same(again, [f]);
  const stranger = await player(again, '', null, 0, { as: side }); assert.equal(stranger.side, 0, 'a stranger may take over a burrow');
});

test('a realm from before the guilds turns its pacts into guilds', () => {
  const { R, w } = realm({ pvp: true }), old = unpack(pack(R)); delete old.guilds; delete old.rules.guild; old.pacts = [{ from: 501, to: 503, t: 1 }];
  for (const [id, team, seat] of [[501, 'p501', 5], [502, 'p501', 25], [503, 'p50388', 45], [504, 'p504', null]]) old.sides[id] = { id, kind: 'player', n: `Burrow ${id}`, who: 'x', col: '#fff', team, seat, truce: {}, inbox: [], born: 1 };
  const C = new Core(old, w, { log() {} }), S = old.sides, g = Object.values(old.guilds);
  assert.equal(g.length, 1); assert.equal(g[0].lead, 501); assert.equal(S[501].team, S[502].team); assert.equal(S[501].guild, g[0].id); assert.equal(S[503].team, 'p503'); assert.equal(S[504].guild, 0); assert.equal(old.rules.guild, 12);
  assert.ok(C.entries().get(`u${g[0].id}`));
});
test('a burrow from the very first moment of a realm counts as a burrow, and somebody without one does not', async () => {
  const { C, R, w } = realm({ pvp: true }), a = await player(C, 'Ashdown', goodSpot(R, w, 0));
  R.sides[a.side].born = 0; // on a device, the clock stands still until the first burrow is there
  const b = await player(C, 'Bryn', null); b.ask('guild', { act: 'make', name: 'The Wanderers' }); await turn(C, [a, b], 60);
  assert.equal(C.entries().get(`s${a.side}`).roam, 0); assert.equal(C.entries().get(`s${b.self}`).roam, 1);
});
test('nonsense in place of a word is refused, and leaves no trace in the log', async () => {
  const { C, R, w, io } = realm({ pvp: true }), a = await player(C, 'Ashdown', goodSpot(R, w, 0)), odd = [{ toString: 1, valueOf: 1 }, [{ toString: 1 }], null, 7, '__proto__', 'constructor', undefined], l = [];
  for (const k of ['guild', 'help', 'play']) for (const act of odd) l.push(a.ask(k, { act, to: act, g: act, name: act, code: act, side: act }));
  for (const act of ['make', 'join', 'code', 'invite', 'let', 'rank', 'set', 'kick', 'ask', 'all']) for (const v of odd) for (const k of ['guild', 'help']) l.push(a.ask(k, { act, to: v, g: v, name: v, code: v, v, open: v }));
  let done = 0; for (const p of l) p.then(() => { done++; });
  await turn(C, [a], 80);
  assert.equal(done, l.length); assert.deepEqual(io.faults, []);
});
