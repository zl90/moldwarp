// Looks for broken states in a shared realm. It is a file of its own because browsers load realm-kit.js, and they know no node:assert.
import assert from 'node:assert/strict';
import { playersOf, countOf, seatOf } from '../src/realm/state.js';

const KINDS = new Set(['camp', 'march', 'siege', 'field', 'inside', 'mustering', 'guard', 'home']);
export function sound(C, age) { // what must hold in a realm at any moment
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
