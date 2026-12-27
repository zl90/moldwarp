import test from 'node:test';
import assert from 'node:assert/strict';
import { realm, turn, player, enter, begin, work, oddOrder, stare, goodSpot, makeRng, settle, arm } from './realm-kit.js';
import { hashOf, unpack } from '../src/realm/pack.js';
import { Core } from '../src/realm/core.js';
import * as War from '../src/realm/war.js';
import { die } from '../src/sim/combat.js';
import { dist } from '../src/sim/path.js';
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

const swear = async (C, l, a, b) => { // two burrows in one guild
  const g = C.R.sides[a.self].guild || (await send(C, l, a, 'guild', { act: 'make', name: `Guild of ${a.self}` })).guild;
  assert.ok((await send(C, l, a, 'guild', { act: 'invite', to: b.self })).ok); assert.ok((await send(C, l, b, 'guild', { act: 'join', g })).ok);
};
test('two friends share a siege, its truce and its victory, and nobody dies after the burrow gave in', async () => {
  const { C, R, w, io } = realm({ pvp: true, warn: 40, truce: 500, shieldDays: 0, shieldFolk: 0 });
  const d = await player(C, 'Dunmoss', goodSpot(R, w)), a = await player(C, 'Ashdown', goodSpot(R, w, R.sides[d.side].seat, 4)), b = await player(C, 'Birchwick', goodSpot(R, w, R.sides[d.side].seat, 4)), l = [d, a, b];
  arm(C, d.side, 5); arm(C, a.side, 10); arm(C, b.side, 10);
  for (const q of l) await enter(C, q);
  await swear(C, l, a, b);
  for (const q of [a, b]) { const r = await send(C, l, q, 'raise', { squads: squads(q) }); assert.ok((await send(C, l, q, 'march', { h: r.host, to: R.sides[d.side].seat, goal: 'siege' })).ok); }
  const G = C.burrow(d.side).G;
  await until(C, l, () => G.assault && G.assault.hosts.length === 2, 6000, 'the common assault');
  d.order('yield', {});
  await turn(C, l, 2);
  assert.ok(G.assault.over && !G.units.some(u => u.enemy && u.host), 'they still fight');
  assert.ok(!G.alarm);
  const blows = G.combat.filter(e => e.a && e.b).length;
  await turn(C, l, 40);
  assert.equal(G.combat.filter(e => e.a && e.b).length, blows, 'somebody struck a blow after the end');
  await until(C, l, () => !R.sieges.length, 3000, 'the end of the siege');
  for (const q of [a, b]) { assert.ok(War.truceBetween(R, q.side, d.side)); assert.equal(R.sides[q.side].won, 1); }
  assert.equal(R.sides[d.side].lost, 1);
  await same(C, d); healthy(C, io);
});
test('attackers who lose half of their fighters run, and take no more orders', async () => {
  const { C, R, w } = realm({ pvp: true, warn: 5, shieldDays: 0, shieldFolk: 0 });
  const a = await player(C, 'Ashdown', goodSpot(R, w)), b = await player(C, 'Birchwick', goodSpot(R, w, R.sides[a.side].seat, 4)), l = [a, b];
  arm(C, a.side, 10); await enter(C, a); await enter(C, b);
  const r = await send(C, l, a, 'raise', { squads: squads(a) });
  await send(C, l, a, 'march', { h: r.host, to: R.sides[b.side].seat, goal: 'siege' });
  const G = C.burrow(b.side).G;
  await until(C, l, () => G.assault, 4000, 'the assault');
  await enter(C, a, 'watch', { at: R.sides[b.side].seat });
  for (const u of G.units.filter(q => q.host === r.host).slice(0, 6)) die(G, u, 'fell');
  await turn(C, [], 12);
  assert.ok(G.assault.broken);
  a.order('band', { b: 0, k: 'fight' }); await turn(C, [], 6);
  assert.ok(G.bands.every(q => q.order.k === 'leave'));
  await until(C, [], () => !R.sieges.length, 4000, 'the end of the siege');
  assert.equal(R.sides[b.side].won, 1);
});
test('a guild that is founded before the gates ends the siege, and whoever leaves it parts from the camp', async () => {
  const { C, R, w, io } = realm({ pvp: true, warn: 400, shieldDays: 0, shieldFolk: 0 });
  const a = await player(C, 'Ashdown', goodSpot(R, w)), b = await player(C, 'Birchwick', goodSpot(R, w, R.sides[a.side].seat, 4)), l = [a, b];
  arm(C, a.side, 10); arm(C, b.side, 5); await enter(C, a); await enter(C, b);
  const r = await send(C, l, a, 'raise', { squads: squads(a) }), h = R.hosts.find(q => q.id === r.host);
  await send(C, l, a, 'march', { h: r.host, to: R.sides[b.side].seat, goal: 'siege' });
  await until(C, l, () => R.sieges.length, 4000, 'the siege');
  await swear(C, l, a, b); await turn(C, l, 40);
  assert.equal(R.sieges.length, 0); assert.equal(h.k, 'inside'); assert.ok(C.burrow(b.side).G.units.some(u => u.host === h.id && !u.enemy)); // the besiegers are guests now
  const q = await send(C, l, b, 'raise', { squads: squads(b) }), to = (h.at % w.ww) > 5 ? h.at - 1 : h.at + 1;
  for (const [p, id] of [[a, r.host], [b, q.host]]) await send(C, l, p, 'march', { h: id, to });
  await until(C, l, () => [r.host, q.host].every(id => { const o = R.hosts.find(p => p.id === id); return o.k === 'camp' && o.at === to; }), 6000, 'the common camp');
  assert.ok((await send(C, l, b, 'guild', { act: 'leave' })).ok);
  await turn(C, l, 60);
  const at = R.hosts.filter(o => o.k === 'camp').map(o => o.at);
  assert.equal(new Set(at).size, at.length, 'enemies share one camp');
  healthy(C, io);
});
test('a friend at the gates goes in to help, fights beside the burrow, and comes out again', async () => {
  const { C, R, w, io } = realm({ pvp: false });
  const a = await player(C, 'Ashdown', goodSpot(R, w)), b = await player(C, 'Birchwick', goodSpot(R, w, R.sides[a.side].seat, 4)), l = [a, b];
  arm(C, a.side, 10); arm(C, b.side, 10); await enter(C, a); await enter(C, b);
  const r = await send(C, l, b, 'raise', { squads: squads(b) }), h = R.hosts.find(q => q.id === r.host), seat = R.sides[a.side].seat;
  await send(C, l, b, 'march', { h: h.id, to: seat - 1 }); await until(C, l, () => h.k === 'camp' && h.at === seat - 1, 6000, 'the way');
  War.sendRaid(C, R.sides[a.side], 6, 1);
  const G = C.burrow(a.side).G;
  for (let k = 0; k < 6000 && !G.raid; k++) { for (const q of R.hosts) if (q !== h && q.k === 'march') q.due = Math.min(q.due, R.t); await turn(C, l, 1); }
  assert.ok(G.raid);
  await send(C, l, b, 'march', { h: h.id, to: seat }); h.due = R.t; await turn(C, l, 30);
  assert.equal(h.k, 'inside');
  assert.ok(G.units.some(u => u.host === h.id && !u.enemy));
  for (const u of G.units.filter(q => q.raid)) die(G, u, 'fell');
  await until(C, l, () => !G.raid, 3000, 'the end of the raid'); await turn(C, l, 60);
  assert.equal(h.k, 'inside', 'guests stay until they are called away');
  await send(C, l, b, 'march', { h: h.id, to: R.sides[b.side].seat }); assert.ok(!G.units.some(u => u.host === h.id && !u.gone)); assert.equal(h.k, 'march');
  for (let k = 0; k < 300 && R.hosts.includes(h); k++) { h.due = R.t; await turn(C, l, 10); }
  await turn(C, l, 6); assert.equal(C.burrow(b.side).G.away.length, 0, 'the way home');
  await same(C, a); healthy(C, io);
});
test('a squad that is stationed does not run after a far enemy', async () => {
  const { C, R, w } = realm({}), a = await player(C, 'Ashdown', goodSpot(R, w)); arm(C, a.side, 5); await enter(C, a);
  const G = C.burrow(a.side).G, s = G.squads[0], men = () => G.units.filter(u => u.squad === s.id && !u.gone);
  a.order('sqorder', { s: s.id, o: { k: 'station', at: G.start } }); a.order('alarm', {});
  await turn(C, [a], 120);
  War.sendRaid(C, R.sides[a.side], 3, 1);
  for (let k = 0; k < 6000 && !G.raid; k++) { for (const q of R.hosts) if (q.k === 'march') q.due = Math.min(q.due, R.t); await turn(C, [a], 1); }
  const far = () => G.units.filter(u => u.raid && !u.gone).every(u => dist(u.i, G.start) > 24);
  let seen = 0;
  for (let k = 0; k < 60 && far(); k++) { await turn(C, [a], 1); seen++; assert.ok(men().every(u => dist(u.i, G.start) < 24 && !(u.job && u.job.type === 'fight')), 'a soldier left the post'); }
  assert.ok(seen > 0, 'the raiders came too near at once');
});

// ---- coming home, and visits ----
const home = async (C, l, a, R) => { await turn(C, l, 6); const G = C.burrow(a.side).G; assert.equal(R.hosts.filter(h => h.side === a.side).length, 0, 'a war party is still out'); assert.equal(G.away.length, 0); return G; };
test('a war party comes home from everywhere: its own gate, a halt, a walk back, and without any orders', async () => {
  const { C, R, w, io } = realm({}), a = await player(C, 'Ashdown', goodSpot(R, w)), l = [a], seat = R.sides[a.side].seat;
  arm(C, a.side, 5); const G = await enter(C, a), folk = () => C.burrow(a.side).G.units.filter(u => u.k === 'mole' && !u.gone).length, n = folk(), out = async () => { const r = await send(C, l, a, 'raise', { squads: squads(a).slice(0, 1) }); assert.ok(r.ok, r.why); return R.hosts.find(h => h.id === r.host); };
  assert.ok(G);
  let h = await out(); assert.equal(h.at, seat); assert.ok((await send(C, l, a, 'march', { h: h.id, to: seat })).ok); await home(C, l, a, R); assert.equal(folk(), n); // straight back in
  h = await out(); await send(C, l, a, 'march', { h: h.id, to: seat + 1 }); await send(C, l, a, 'halt', { h: h.id }); await home(C, l, a, R); // stopped on the doorstep
  h = await out(); await send(C, l, a, 'march', { h: h.id, to: seat + 1 }); await until(C, l, () => h.k === 'camp' && h.at === seat + 1, 3000, 'the way'); await enter(C, a, 'watch', { at: seat + 1 });
  assert.ok((await send(C, l, a, 'march', { h: h.id, to: seat })).ok); assert.equal(a.G, null); await until(C, l, () => !R.hosts.includes(h), 3000, 'the way back'); await home(C, l, a, R);
  await enter(C, a); h = await out(); await until(C, l, () => !R.hosts.includes(h), 1500, 'the end of the wait'); await home(C, l, a, R); assert.equal(folk(), n);
  h = await out(); War.retreatFrom(C, h, seat + 1); await home(C, l, a, R); // beaten next door, and pushed back to the own gate
  assert.equal(folk(), n); await same(C, a); healthy(C, io);
});
test('a war party walks about in the burrow of a friend, gives its loot, and goes home', async () => {
  const { C, R, w, io } = realm({ pvp: false }), a = await player(C, 'Ashdown', goodSpot(R, w)), b = await player(C, 'Birchwick', goodSpot(R, w, R.sides[a.side].seat, 4)), l = [a, b], seat = R.sides[a.side].seat;
  arm(C, b.side, 5); await enter(C, a); await enter(C, b);
  const r = await send(C, l, b, 'raise', { squads: squads(b) }), h = R.hosts.find(q => q.id === r.host), G = C.burrow(a.side).G;
  h.loot = [{ t: 'trinket', m: 0, n: 1 }];
  await send(C, l, b, 'march', { h: h.id, to: seat }); await until(C, l, () => h.k === 'inside', 6000, 'the way');
  await enter(C, b, 'watch', { at: seat }); assert.equal(b.room.r, `b${a.side}`);
  const men = () => G.units.filter(u => u.host === h.id && !u.gone); assert.equal(men().length, 5);
  assert.ok(await new Promise(done => { b.order('band', { b: 0, k: 'move', at: G.start }, done); turn(C, l, 6); }), 'the order was refused');
  await until(C, l, () => men().some(u => dist(u.i, G.start) < 4), 3000, 'the walk'); await turn(C, l, 300); assert.equal(h.k, 'inside');
  b.order('alarm', {}); b.order('mark', { t: 'dig', r: { x0: 5, y0: 5, x1: 8, y1: 8 }, z: 15, depth: 1, prio: 0 }); const marks = G.desig.size; await turn(C, l, 6); assert.ok(!G.alarm && G.desig.size === marks, 'a guest gave orders to the burrow');
  const had = G.items.size; assert.ok((await send(C, l, b, 'gift', { h: h.id })).ok); await turn(C, l, 4); assert.ok(G.items.size > had); assert.equal(h.loot.length, 0);
  assert.match((await send(C, l, b, 'sendout', { h: h.id })).why, /visiting/); assert.ok((await send(C, l, a, 'sendout', { h: h.id })).ok); await turn(C, l, 30); assert.equal(h.k, 'camp'); assert.equal(men().length, 0);
  assert.ok((await send(C, l, b, 'visit', { h: h.id })).ok); await turn(C, l, 4); assert.equal(h.k, 'inside'); assert.equal(men().length, 5);
  await until(C, l, () => men().some(u => dist(u.i, G.start) < 6), 100, 'they stand where they stood');
  const wild = R.sides[a.side]; War.sendRaid(C, wild, 3, 1); for (let k = 0; k < 6000 && !G.raid; k++) { for (const q of R.hosts) if (q !== h && q.k === 'march') q.due = Math.min(q.due, R.t); await turn(C, l, 1); }
  await turn(C, l, 20); assert.ok(G.bands.filter(q => q.host === h.id).every(q => q.order.k === 'fight'), 'guests do not take up arms');
  await send(C, l, b, 'march', { h: h.id, to: R.sides[b.side].seat }); for (let k = 0; k < 300 && R.hosts.includes(h); k++) { h.due = R.t; await turn(C, l, 10); }
  await turn(C, l, 6); assert.equal(C.burrow(b.side).G.away.length, 0); await same(C, a); healthy(C, io);
});
test('visitors of a sleeping burrow walk in a copy, and step into the burrow itself when its owner comes back', async () => {
  const { C, R, w, io } = realm({ pvp: false }), a = await player(C, 'Ashdown', goodSpot(R, w)), b = await player(C, 'Birchwick', goodSpot(R, w, R.sides[a.side].seat, 4)), seat = R.sides[a.side].seat, as = a.side;
  arm(C, b.side, 5); await enter(C, a); await enter(C, b); const r = await send(C, [a, b], b, 'raise', { squads: squads(b) }), h = R.hosts.find(q => q.id === r.host);
  await send(C, [a, b], b, 'march', { h: h.id, to: seat }); await until(C, [a, b], () => h.k === 'inside', 6000, 'the way'); await enter(C, b, 'watch', { at: seat });
  a.close(); await until(C, [b], () => !C.burrow(as), 600, 'the sleep: guests alone must not keep a burrow awake'); assert.equal(h.k, 'camp'); assert.equal(b.G, null);
  const kept = io.m.get(`b${as}`); await enter(C, b, 'watch', { at: seat }); assert.equal(b.room.visit, as); assert.ok(b.G.units.filter(u => u.host === h.id).length === 5);
  b.order('band', { b: 0, k: 'move', at: b.G.start }); await turn(C, [b], 400); assert.equal(io.m.get(`b${as}`), kept, 'the copy was saved over the burrow'); assert.equal(b.faults, 0);
  const again = await player(C, '', null, as); await turn(C, [b, again], 30); assert.ok(C.burrow(as)); assert.equal(h.k, 'inside'); assert.equal(b.G, null); assert.ok(![...C.rooms.keys()].includes(`l${seat}`));
  await enter(C, b, 'watch', { at: seat }); assert.equal(b.room.r, `b${as}`); await enter(C, again); await turn(C, [b, again], 60); await same(C, b); healthy(C, io);
});

test('a page that was away goes straight to the present, and asks for a new copy after a long time', async () => {
  const { C, R, w } = realm(), a = await player(C, 'Ashdown', goodSpot(R, w));
  await enter(C, a);
  begin(a);
  await turn(C, [a], 40);
  await turn(C, [], 400);
  await a.work;
  assert.ok(a.late && a.lag > 300, `only ${a.lag} ticks behind`);
  a.rush(1e5);
  assert.equal(a.lag, 0);
  assert.ok(!a.late);
  await same(C, a);
  await turn(C, [], 3200);
  await a.work;
  const old = a.G;
  a.rush(1e5);
  await turn(C, [a], 10);
  assert.notEqual(a.G, old, 'no new copy came');
  await same(C, a);
  assert.equal(a.faults, 0);
});
