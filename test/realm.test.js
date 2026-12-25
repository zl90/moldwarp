import test from 'node:test';
import assert from 'node:assert/strict';
import { realm, turn, player, enter, begin, work, oddOrder, stare, goodSpot, makeRng, settle, arm } from './realm-kit.js';
import { hashOf, unpack } from '../src/realm/pack.js';
import { Core } from '../src/realm/core.js';
import * as War from '../src/realm/war.js';
import { die } from '../src/sim/combat.js';
import { check } from './helpers.js';

const same = async (core, link) => { const r = core.rooms.get(link.room.r); r.flush(); await settle(); await link.work; link.run(1e5, 1e5); assert.equal(link.G.tick, r.G.tick); assert.equal(hashOf(link.G), hashOf(r.G), 'the copy of the player differs from the realm'); };

test('two machines keep the same burrow, whatever orders come and whoever joins', async () => {
  const { C, R, w, io } = realm(), rng = makeRng(77);
  const a = await player(C, 'Ashdown', goodSpot(R, w));
  await enter(C, a);
  begin(a);
  let b = null;
  for (let k = 0; k < 420; k++) {
    if (k % 20 === 5) work(a);
    if (k % 3 === 0) { const [n, o] = oddOrder(rng, a.G); a.order(n, o); }
    if (k === 100 || k === 250) { b = await player(C, '', 0, a.side); await enter(C, b); }
    if (k === 200 || k === 330) { b.close(); b = null; }
    const l = b ? [a, b] : [a];
    await turn(C, l, 20);
    stare(a.G, rng);
    if (k % 60 === 59) { await same(C, a); check(a.G); }
  }
  assert.equal(a.faults, 0, `the copies differed ${a.faults} times`);
  if (b) assert.equal(b.faults, 0);
  assert.deepEqual(io.faults, []);
  assert.ok(a.G.stats.dug > 40, `only ${a.G.stats.dug} tiles were dug`);
});

const until = async (C, links, fn, most = 4000, what = 'it') => { for (let k = 0; k < most; k += 10) { if (fn()) return k; await turn(C, links, 10); } throw new Error(`${what} never happened`); };
const squads = link => link.G.squads.map(s => s.id);
const send = async (C, links, link, k, o) => { const p = link.ask(k, o); await turn(C, links, 4); return p; };
const healthy = (C, io) => { assert.deepEqual(io.faults, []); for (const r of C.rooms.values()) check(r.G); };

test('a host marches out, storms a town of the vermin while the player gives orders, and comes home', async () => {
  const { C, R, w, io } = realm(), town = w.sites.filter(s => War.canStorm(C, 0, s) || (s.pop > 0 && ['rat', 'fox', 'weasel'].includes(w.civs[s.civ].p) && !R.sites[s.id].side)).sort((a, b) => a.pop - b.pop)[0];
  const a = await player(C, 'Ashdown', goodSpot(R, w, town.at, 5));
  arm(C, a.side, 15);
  const G = await enter(C, a), before = C.burrow(a.side).G.units.filter(u => u.k === 'mole').length;
  const r = await send(C, [a], a, 'raise', { squads: squads(a) });
  assert.ok(r.ok, r.why);
  assert.ok(G.away.length === 1 && G.away[0].men.length >= 10);
  const m = await send(C, [a], a, 'march', { h: r.host, to: town.at, goal: 'storm' });
  assert.ok(m.ok, m.why);
  await until(C, [a], () => R.fights.length, 3000, 'the battle');
  const f = await enter(C, a, 'watch', { at: town.at });
  assert.ok(f.field && f.bands.length === 4, `${f.bands.length} bands`);
  a.order('band', { b: 0, k: 'hold', at: f.start }); a.order('band', { b: 0, k: 'fight' });
  await until(C, [a], () => !R.fights.length, 7000, 'the end of the battle');
  assert.equal(a.G, null, 'the field is closed when the battle is over');
  assert.equal(R.sites[town.id].side, a.side, 'the town was not taken');
  assert.equal(a.faults, 0);
  await enter(C, a);
  const h = R.hosts.find(q => q.side === a.side);
  assert.ok(h && h.loot.length > 2);
  await send(C, [a], a, 'march', { h: h.id, to: R.sides[a.side].seat });
  await until(C, [a], () => !R.hosts.some(q => q.side === a.side), 3000, 'the homecoming');
  await turn(C, [a], 6);
  const now = C.burrow(a.side).G;
  assert.equal(now.away.length, 0);
  assert.ok(now.units.filter(u => u.k === 'mole').length + now.stats.deaths >= before, 'somebody was lost on the way');
  assert.ok(R.sides[a.side].score >= 10);
  await same(C, a);
  healthy(C, io);
});

test('raiders and a warlord march over the map and fight inside a burrow that is awake', async () => {
  const { C, R, w, io } = realm(), a = await player(C, 'Ashdown', goodSpot(R, w));
  arm(C, a.side, 15);
  await enter(C, a);
  const s = R.sides[a.side];
  War.sendRaid(C, s, 5, 1);
  await until(C, [a], () => a.G.raid, 3000, 'the raid');
  assert.ok(a.G.units.some(u => u.host && u.raid));
  await until(C, [a], () => !a.G.raid, 6000, 'the end of the raid');
  const lord = Object.values(R.sides).find(q => q.kind === 'lord');
  War.lordMarch(C, lord, s);
  await until(C, [a], () => a.G.raid, 6000, 'the coming of the warlord');
  assert.ok(a.G.units.some(u => u.k === 'warlord'));
  await until(C, [a], () => !a.G.raid || a.G.over, 6000, 'the end of the fight with the warlord');
  await turn(C, [a], 40);
  assert.ok(!R.hosts.some(h => h.k === 'inside'));
  assert.equal(a.faults, 0);
  await same(C, a);
  healthy(C, io);
});

test('in a realm of rivals, one burrow lays siege to another, and the defender may give in', async () => {
  const { C, R, w, io } = realm({ pvp: true, window: 300, warn: 5, shieldDays: 0, shieldFolk: 0 });
  const a = await player(C, 'Ashdown', goodSpot(R, w)), b = await player(C, 'Birchwick', goodSpot(R, w, R.sides[a.side].seat, 5)), l = [a, b];
  arm(C, a.side, 20); arm(C, b.side, 5);
  await enter(C, a); await enter(C, b);
  const r = await send(C, l, a, 'raise', { squads: squads(a) });
  assert.ok((await send(C, l, a, 'march', { h: r.host, to: R.sides[b.side].seat, goal: 'siege' })).ok);
  await until(C, l, () => b.G.assault, 3000, 'the assault');
  const f = await enter(C, a, 'watch', { at: R.sides[b.side].seat });
  assert.equal(f.realm.side, b.side, 'the attacker sees the burrow under attack');
  a.order('alarm', {}); await turn(C, l, 6); // a guest may not give orders to the burrow
  assert.ok(f.alarm);
  await turn(C, l, 300);
  if (b.G.assault) b.order('yield', {});
  await until(C, l, () => !b.G.assault, 6000, 'the end of the assault');
  await until(C, l, () => !R.sieges.length, 2000, 'the end of the siege');
  assert.ok(War.truceBetween(R, a.side, b.side));
  assert.ok(R.sides[a.side].won || R.sides[b.side].won);
  assert.equal(a.faults + b.faults, 0);
  await same(C, b);
  await turn(C, l, 12);
  assert.equal(a.room, null, 'the attacker still looks into the burrow after the siege');
  // The besieger comes home, and the realm can be put away and opened again.
  await until(C, l, () => !R.hosts.some(h => h.side === a.side), 4000, 'the march home');
  healthy(C, io);
  await C.saveAll();
  const again = new Core(unpack(io.m.get('realm')), w, io);
  await again.resume();
  const c = await player(again, '', 0, b.side);
  await enter(again, c);
  assert.equal(c.G.name, 'Birchwick');
  await turn(again, [c], 60);
  await same(again, c);
});

test('a player cannot drown a realm in requests, and an empty burrow makes room in a full realm', async () => {
  const { C, R, w, io } = realm({ cap: 1, stale: 50 }), a = await player(C, 'Ashdown', goodSpot(R, w));
  await enter(C, a);
  let maps = 0;
  const conn = a.wire.conn, send = conn.send;
  conn.send = (m, b) => { if (m.k === 'snap') maps++; send(m, b); };
  for (let k = 0; k < 40; k++) conn.send && C.receive(conn, { k: 'sync' });
  await turn(C, [a], 10);
  assert.ok(maps <= 9, `${maps} maps were sent at once`);
  await turn(C, [a], 120);
  await same(C, a);
  const none = await player(C, 'Birchwick', goodSpot(R, w, R.sides[a.side].seat, 9)).catch(e => e.message);
  assert.match(none, /full/);
  a.close();
  for (let k = 0; k < 1200; k++) C.step();
  await settle();
  const b = await player(C, 'Birchwick', goodSpot(R, w, null));
  assert.equal(R.sides[a.side].seat, null);
  assert.equal(await io.load(`b${a.side}`), null);
  await enter(C, b);
  assert.equal(b.G.name, 'Birchwick');
  healthy(C, io);
});

test('a burrow that sleeps is safe until its time runs out, and its host is remembered', async () => {
  const { C, R, w, io } = realm({ pvp: true, window: 120, warn: 5, shieldDays: 0, shieldFolk: 0 });
  const a = await player(C, 'Ashdown', goodSpot(R, w)), b = await player(C, 'Birchwick', goodSpot(R, w, R.sides[a.side].seat, 4)), seat = R.sides[b.side].seat, bs = b.side;
  arm(C, a.side, 20); arm(C, b.side, 10);
  await enter(C, a);
  b.close();
  await until(C, [a], () => !C.burrow(bs), 600, 'the sleep of the burrow');
  const r = await send(C, [a], a, 'raise', { squads: squads(a) });
  await send(C, [a], a, 'march', { h: r.host, to: seat, goal: 'siege' });
  await until(C, [a], () => R.sieges.length, 3000, 'the siege');
  await turn(C, [a], 500);
  assert.ok(!C.burrow(bs), 'the burrow woke too soon');
  await until(C, [a], () => C.burrow(bs) && C.burrow(bs).G.assault, 1500, 'the assault');
  await until(C, [a], () => !R.sieges.length, 9000, 'the end of the siege');
  await until(C, [a], () => !C.burrow(bs), 900, 'peace');
  assert.ok(R.sides[bs].folk > 0);
  healthy(C, io);
});

test('after a crash a host and its burrow agree on who is alive, whichever of them was saved last', async () => {
  for (const older of ['realm', 'burrow']) {
    const { C, R, w, io } = realm(), a = await player(C, 'Ashdown', goodSpot(R, w));
    arm(C, a.side, 15);
    await enter(C, a);
    const r = await send(C, [a], a, 'raise', { squads: squads(a) }), h = R.hosts.find(q => q.id === r.host), id = `b${a.side}`;
    await C.saveAll();
    const early = new Map(io.m), gone = h.bands[0].men[0].uid;
    C.fell(h, gone, 'was lost');
    await turn(C, [a], 5);
    await C.saveAll();
    io.m.set(older === 'realm' ? 'realm' : id, early.get(older === 'realm' ? 'realm' : id));
    const again = new Core(unpack(io.m.get('realm')), w, io);
    await again.resume();
    assert.ok(again.R.nid > R.nid, 'numbers can be given out twice');
    await turn(again, [], 5);
    const home = again.burrow(a.side).G, k = again.R.hosts.find(q => q.id === r.host), ids = l => l.sort((x, y) => x - y);
    assert.deepEqual(ids(home.away.find(m => m.host === r.host).men.map(u => u.id)), ids(k.bands.flatMap(b => b.men.map(m => m.uid))));
    assert.ok(home.dead.some(d => d.id === gone), `the ${older} is older, and the dead walk again`);
  }
});

test('a burrow that dies does not hold the raiders inside it for ever, and a lost file can be founded again', async () => {
  const { C, R, w, io } = realm(), a = await player(C, 'Ashdown', goodSpot(R, w)), side = R.sides[a.side], was = side.seat;
  arm(C, a.side, 5);
  War.sendRaid(C, side, 6, 1);
  await until(C, [a], () => R.hosts.some(h => h.k === 'inside'), 4000, 'the raid');
  C.fallen(C.burrow(a.side), side);
  assert.ok(!R.hosts.some(h => h.k === 'inside'), 'raiders are inside nothing');
  const b = await player(C, 'Birchwick', goodSpot(R, w, was, 8));
  await C.saveAll();
  io.m.delete(`b${b.side}`);
  const again = new Core(unpack(io.m.get('realm')), w, io);
  await again.wake(b.side);
  assert.equal(again.R.sides[b.side].seat, null);
});

test('the defenders win their siege at the moment that the last attacker is gone', async () => {
  const { C, R, w } = realm({ pvp: true, warn: 5, shieldDays: 0, shieldFolk: 0 });
  const a = await player(C, 'Ashdown', goodSpot(R, w)), b = await player(C, 'Birchwick', goodSpot(R, w, R.sides[a.side].seat, 4));
  arm(C, a.side, 5); arm(C, b.side, 20);
  await enter(C, a); await enter(C, b);
  const r = await send(C, [a, b], a, 'raise', { squads: squads(a) });
  await send(C, [a, b], a, 'march', { h: r.host, to: R.sides[b.side].seat, goal: 'siege' });
  await until(C, [a, b], () => C.burrow(b.side).G.assault, 4000, 'the assault');
  for (const u of C.burrow(b.side).G.units.filter(q => q.host === r.host)) die(C.burrow(b.side).G, u, 'fell');
  await turn(C, [a, b], 30);
  assert.equal(R.sieges.length, 0);
  assert.equal(R.sides[b.side].won, 1);
  assert.ok(War.truceBetween(R, a.side, b.side));
});
