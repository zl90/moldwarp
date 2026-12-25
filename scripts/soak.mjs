// A long war played by people who do anything at all: odd orders, marches to random squares, storms, sieges, pacts,
// lost connections, and a server that dies without a word. It looks for broken states the whole time.
//   node scripts/soak.mjs [first seed, 1] [number of seeds, 4] [steps, 12000]
import assert from 'node:assert/strict';
import { realm, turn, player, enter, begin, work, oddOrder, stare, goodSpot, arm, settle, makeRng } from '../test/realm-kit.js';
import { check } from '../test/helpers.js';
import { unpack } from '../src/realm/pack.js';
import { Core } from '../src/realm/core.js';
import { countOf, seatOf, playersOf } from '../src/realm/state.js';
import * as War from '../src/realm/war.js';
import { rnd, ri, pick } from '../src/rng.js';

const [first = 1, many = 4, steps = 12000] = process.argv.slice(2).map(Number);
const KINDS = new Set(['camp', 'march', 'siege', 'field', 'inside', 'mustering', 'guard', 'home']);
function sound(C, age) { // what must hold in a realm at any moment
  const R = C.R, ids = new Set();
  for (const h of R.hosts) {
    const who = `host ${h.n} (${h.k}) of ${R.sides[h.side] && R.sides[h.side].n}`;
    assert.ok(R.sides[h.side], `${who} has no side`); assert.ok(!ids.has(h.id), `${who} is there twice`); ids.add(h.id);
    assert.ok(KINDS.has(h.k), who); assert.ok(h.at >= 0 && h.at < C.w.ww * C.w.wh, `${who} is off the map`);
    if (h.k !== 'mustering') assert.ok(countOf(h) > 0, `${who} is empty`);
    if (h.k === 'field') assert.ok(R.fights.some(f => f.at === h.at && f.hosts.includes(h.id)), `${who} fights nowhere`);
    if (h.k === 'siege') assert.ok(R.sieges.some(s => s.hosts.includes(h.id)), `${who} lays siege to nothing`);
    if (h.k === 'march') assert.ok(h.path.length && h.due >= R.t - 1, `${who} stands still on the march`);
    if (h.k === 'inside') { const s = seatOf(R, h.at); assert.ok(s && C.burrow(s.id), `${who} is inside nothing`); }
    const key = `${h.id}${h.k}`;
    age.set(key, (age.get(key) || 0) + 1);
    if (['mustering', 'field', 'inside'].includes(h.k)) assert.ok(age.get(key) < 130, `${who} is stuck`);
    const men = h.bands.flatMap(b => b.men.map(m => m.uid)); assert.equal(new Set(men).size, men.length, `${who} holds somebody twice`);
  }
  const at = R.fights.map(f => f.at); assert.equal(new Set(at).size, at.length, 'two battles on one square');
  for (const f of R.fights) { assert.ok(C.rooms.get(`f${f.id}`), 'a battle has no field'); for (const id of f.hosts) assert.ok(ids.has(id), 'a lost host is in a battle'); }
  for (const s of R.sieges) { assert.ok(R.sides[s.side].seat !== null, 'a siege of a burrow that is gone'); for (const id of s.hosts) assert.ok(ids.has(id), 'a lost host is in a siege'); }
  for (const k in R.land) assert.ok(R.sides[R.land[k]] && !(R.sides[R.land[k]].kind === 'player' && R.sides[R.land[k]].seat === null), 'land of nobody');
  for (const s of playersOf(R)) {
    const r = C.burrow(s.id);
    assert.ok(R.hosts.filter(h => h.side === s.id).length <= R.rules.hosts, `${s.n} has too many hosts`);
    if (r && !r.queue.length) for (const m of r.G.away) if (m.host) assert.ok(ids.has(m.host), `folk of ${s.n} are away with a host that is gone`);
    if (r) for (const h of R.hosts) if (h.side === s.id && h.k !== 'mustering' && !r.queue.length) { const m = r.G.away.find(q => q.host === h.id); assert.ok(m, `${h.n} is unknown at home`); assert.deepEqual(m.men.map(u => u.id).sort(), h.bands.flatMap(b => b.men.map(q => q.uid)).sort(), `${h.n} and its burrow count differently`); }
  }
  const text = JSON.stringify([...C.entries()], (k, v) => { assert.ok(typeof v !== 'number' || Number.isFinite(v), `${k} is not a number`); return v; });
  assert.ok(!/undefined|NaN|\[object/.test(text), (text.match(/.{60}(undefined|NaN|\[object).{40}/) || [])[0]);
}
async function settler(C, name, R, w) { // hosts wander, so the first choice may be taken
  const near = goodSpot(R, w);
  for (const sq of [near, ...Array.from({ length: w.ww * w.wh }, (_, i) => i)]) try { return await player(C, name, sq); } catch { /* the next place */ }
  throw new Error('there is no room left on the map');
}
async function war(seed) {
  let { C, R, w, io } = realm({ pvp: true, window: 60, warn: 6, truce: 200, shieldDays: 0, shieldFolk: 0 }, 4);
  const rng = makeRng(seed * 7919), age = new Map(), tally = { orders: 0, asks: 0, no: 0, battles: 0, sieges: 0, raids: 0, crashes: 0, drops: 0, fallen: 0 }, links = [];
  C.R.rng = makeRng(seed);
  for (let k = 0; k < 4; k++) { const l = await player(C, `Burrow ${k}`, goodSpot(R, w, k ? R.sides[links[0].side].seat : null, 4)); arm(C, l.side, 14); links.push(l); await enter(C, l); begin(l); }
  const seen = new Set();
  try {
    for (let k = 0; k < steps; k += 10) {
      for (const [n, l] of links.entries()) {
        const s = R.sides[l.side], own = R.hosts.filter(h => h.side === l.side), others = Object.values(R.sides).filter(q => q.seat !== null && q.seat !== undefined && q.id !== l.side);
        if (s.seat === null) { tally.fallen++; l.side = 0; l.close(); links[n] = await settler(C, `Again ${k}`, R, w); arm(C, links[n].side, 14); await enter(C, links[n]); continue; }
        if (l.G && rnd(rng) < .5) { const [name, o] = oddOrder(rng, l.G); l.order(name, o); tally.orders++; stare(l.G, rng); }
        if (l.G && !l.G.field && rnd(rng) < .02) work(l);
        if (l.G && l.G.bands.length && rnd(rng) < .5) l.order('band', { b: 0, k: pick(rng, ['fight', 'fight', 'fight', 'hold', 'move', 'leave']), at: l.G.start });
        if (rnd(rng) < .25) {
          const h = own.length ? pick(rng, own) : null, to = rnd(rng) < .6 && others.length ? pick(rng, others).seat : ri(rng, 0, w.ww * w.wh - 1), home = C.burrow(l.side);
          const [what, o] = pick(rng, [['raise', { squads: home ? home.G.squads.map(q => q.id).slice(0, ri(rng, 1, 3)) : [] }], ['march', { h: h && h.id, to, goal: pick(rng, ['storm', 'siege', 'siege']) }], ['march', { h: h && h.id, to: pick(rng, others.filter(q => q.kind === 'player').map(q => q.seat).concat(to)), goal: 'siege' }], ['march', { h: h && h.id, to: s.seat }], ['march', { h: h && h.id, to: h ? h.at + ri(rng, -2, 2) : 0 }], ['halt', { h: h && h.id }], ['merge', { a: own[0] && own[0].id, b: own[1] && own[1].id }],
            ['pact', { to: pick(rng, others.map(q => q.id)), act: pick(rng, [undefined, 'accept', 'refuse', 'break']) }], ['chat', { t: 'hello' }], ['enter', { r: 'home' }], ['watch', { at: h ? h.at : to }], ['watch', { at: to }], ['rename', { h: h && h.id, name: 'The <Bold>' }]]);
          if (h && h.k === 'march' && ['march', 'halt'].includes(what) && rnd(rng) < .9) continue; // most marches reach their end
          tally.asks++;
          l.ask(what, o).then(r => { if (r.why) tally.no++; });
        }
      }
      if (rnd(rng) < .006) { const s = pick(rng, playersOf(R)); if (C.burrow(s.id) && !C.burrow(s.id).G.raid) { War.sendRaid(C, s, ri(rng, 2, 8), 1); tally.raids++; } }
      if (rnd(rng) < .004) { const lord = pick(rng, Object.values(R.sides).filter(q => q.kind === 'lord' && !q.dead && q.seat !== null)), s = pick(rng, playersOf(R)); if (lord && C.burrow(s.id)) War.lordMarch(C, lord, s); }
      if (rnd(rng) < .01) { const n = ri(rng, 0, links.length - 1), side = links[n].side; links[n].close(); tally.drops++; await turn(C, links.filter((q, i) => i !== n), ri(rng, 1, 260)); if (R.sides[side].seat !== null) { links[n] = await player(C, '', 0, side); await turn(C, links, 4); links[n].ask('enter', { r: 'home' }); } else links[n] = await player(C, '', 0, side); }
      if (rnd(rng) < .002) { // the server dies, and starts again from whatever it had saved
        tally.crashes++;
        if (rnd(rng) < .5) await C.saveRealm();
        if (!io.m.get('realm')) await C.saveAll();
        const old = links.map(q => q.side);
        for (const r of C.rooms.values()) if (r.kind === 'burrow' && !io.m.get(r.id)) await C.saveRoom(r);
        C = new Core(unpack(io.m.get('realm')), w, io); R = C.R; age.clear();
        await C.resume();
        for (const [n, side] of old.entries()) { links[n] = R.sides[side] ? await player(C, '', 0, side) : await settler(C, `New ${k}`, R, w); }
        await turn(C, links, 20);
        for (const l of links) l.ask('enter', { r: 'home' });
      }
      await turn(C, links, 10);
      for (const f of R.fights) if (!seen.has(f.id)) { seen.add(f.id); tally.battles++; } for (const f of R.sieges) if (!seen.has(f.id)) { seen.add(f.id); tally.sieges++; }
      if (k % 100 === 0) sound(C, age);
      if (k % 600 === 0) for (const r of C.rooms.values()) check(r.G);
      assert.deepEqual(io.faults.filter(t => !/the file is missing/.test(t)), []); // a crash can lose a burrow that had just fallen
      for (const l of links) assert.equal(l.faults, 0, `the copy of ${R.sides[l.side] && R.sides[l.side].n} went astray, in ${l.room && l.room.r}`);
    }
    await settle();
    console.log(`ok   seed ${seed}: ${JSON.stringify(tally)}, day ${Math.floor(R.t / 60)}`);
    return 0;
  } catch (e) { console.log(`FAIL seed ${seed} at beat ${R.t}: ${e.stack.split('\n').slice(0, 7).join('\n')}\n     ${JSON.stringify(tally)}`); return 1; }
}
let bad = 0;
for (let s = first; s < first + many; s++) bad += await war(s);
process.exit(bad ? 1 : 0);
