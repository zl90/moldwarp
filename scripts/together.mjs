// People who play together, and people who fight each other, in every kind of place. It looks for friendly fire, for fights
// that never end, for copies that drift apart and for broken states.
//   node scripts/together.mjs [kind or all] [first seed, 1] [number of seeds, 3]
// Kinds: build (two accounts, one burrow), storm (allies take a town), gate (allies meet a horde at the door of a friend),
// pact (two guilds in one battle, and people who change sides in it), halls (an assault under the ground), castle (an assault above it).
import assert from 'node:assert/strict';
import { realm, player, begin, work, oddOrder, stare, goodSpot, arm, settle, makeRng } from '../test/realm-kit.js';
import { sound } from '../test/sound.js';
import { check } from '../test/helpers.js';
import { setDown, rush } from '../test/tell.js';
import { hashOf } from '../src/realm/pack.js';
import { countOf, playersOf, livingLords } from '../src/realm/state.js';
import * as War from '../src/realm/war.js';
import * as S from '../src/sim/core.js';
import { teamOf } from '../src/sim/host.js';
import { W, L, F } from '../src/data.js';
import { rnd, ri, pick } from '../src/rng.js';

const [kind = 'all', first = 1, many = 3] = [process.argv[2], ...process.argv.slice(3).map(Number)];
class Stage { // a realm, its players, and eyes on every blow
  constructor(rules, seed) {
    Object.assign(this, realm(rules, 4)); this.seed = seed; this.dice = new Set();
    this.C.R.rng = makeRng(seed); this.rng = makeRng(seed * 7919); this.links = []; this.age = new Map(); this.steps = 0;
    this.seen = { blows: 0, below: 0, roofed: 0, open: 0, friendly: [], teams: new Set() };
  }
  async join(name, sq, side) { const l = await player(this.C, name, sq, side); l.late = 0; this.links.push(l); if (!side && sq !== null) this.C.burrow(l.side).G.rng = makeRng(this.seed * 31 + this.links.length); return l; }
  leave(l) { l.close(); this.links = this.links.filter(q => q !== l); }
  async turn(n = 10) {
    for (let k = 0; k < n; k++) {
      this.C.step(); this.steps++;
      for (const r of this.C.rooms.values()) this.watch(r);
      await settle();
      for (const l of this.links) { if (l.late > 0) { l.late--; continue; } if (rnd(this.rng) < .01) l.late = ri(this.rng, 2, 40); await l.work; l.run(200, 1000); } // each device stops now and then
      if (this.steps % 100 === 0) { sound(this.C, this.age); assert.deepEqual(this.io.faults, []); for (const l of this.links) assert.equal(l.faults, 0, `a copy went astray in ${l.room && l.room.r}`); }
      if (this.steps % 1500 === 0) for (const r of this.C.rooms.values()) check(r.G);
    }
  }
  watch(r) {
    const G = r.G, s = this.seen;
    if (r.kind === 'field' && !this.dice.has(r.id) && !r.viewers.size) { G.rng = makeRng(this.seed * 977 + this.dice.size); this.dice.add(r.id); } // another seed, another battle
    for (const e of G.combat) {
      if (e.t !== G.tick || !e.a || !e.b || e.told) continue;
      Object.defineProperty(e, 'told', { value: 1 });
      const a = G.unitById.get(e.a), b = G.unitById.get(e.b);
      if (!a || !b) continue;
      const p = teamOf(G, a), q = teamOf(G, b);
      if (p && p === q && !/ spar\.$/.test(e.txt) && !a.berserk && !b.berserk) s.friendly.push(`${r.id} at ${e.t}: ${e.txt} (${p})`);
      s.blows++; s.teams.add([p, q].sort().join(' against '));
      const z = Math.floor(b.i / L); if (z < G.surf[b.i % L]) s.below++; else if (G.flag[b.i] & F.OUTSIDE) s.open++; else s.roofed++;
    }
  }
  async ask(l, k, o = {}) { let r = null; l.ask(k, o).then(q => { r = q; }); for (let n = 0; n < 60 && !r; n++) await this.turn(1); assert.ok(r, `${k} got no answer`); return r; }
  async must(l, k, o) { const r = await this.ask(l, k, o); assert.ok(!r.why, `${k}: ${r.why}`); return r; }
  async until(fn, most, what) { for (let k = 0; k < most; k += 10) { if (fn()) return k; await this.turn(10); } throw new Error(`${what} never happened`); }
  async view(l, at) { await this.must(l, at === undefined ? 'enter' : 'watch', at === undefined ? { r: 'home' } : { at }); await this.until(() => l.G && l.room, 200, 'the map'); }
  same() { for (const l of this.links) { if (!l.G || !l.room) continue; const r = this.C.rooms.get(l.room.r); if (!r) continue; r.flush(); } }
  async agree() { // stop the clock and compare every copy with the realm, unit by unit
    this.same(); await settle();
    for (const l of this.links) {
      l.late = 0; await l.work;
      if (!l.G || !l.room) continue;
      l.run(1e6, 1e6);
      const r = this.C.rooms.get(l.room.r);
      if (!r) continue;
      assert.equal(l.G.tick, r.G.tick); assert.equal(hashOf(l.G), hashOf(r.G), 'a copy differs from the realm');
      const see = G => JSON.stringify([[...G.units].map(u => [u.id, u.i, u.blood, u.wo, u.eq, u.name]), [...G.items.values()].map(i => [i.id, i.t, i.i, i.n]), [...G.desig.keys()], G.bands, [...G.buildings.values()].map(b => [b.id, b.type, b.built])]);
      assert.equal(see(l.G), see(r.G), 'a copy differs from the realm in some detail');
    }
  }
  seat(l) { return this.R.sides[l.side].seat; }
  async raise(l, n = 9) { const r = await this.must(l, 'raise', { squads: this.C.burrow(l.side).G.squads.slice(0, n).map(s => s.id) }); return this.R.hosts.find(h => h.id === r.host); }
  lead(l) { if (l.G && l.G.bands.some(b => b.side === l.side) && rnd(this.rng) < .15) { const G = l.G, foe = G.units.find(u => !u.gone && teamOf(G, u) && teamOf(G, u) !== this.R.sides[l.side].team); l.order('band', pick(this.rng, [{ b: 0, k: 'fight' }, { b: 0, k: 'fight' }, { b: 0, k: 'hold' }, { b: 0, k: 'move', at: G.start }, ...(foe ? [{ b: 0, k: 'kill', who: foe.id }] : [])])); } }
  async fight(done, most, what) { for (let k = 0; k < most; k += 10) { if (done()) { for (const l of this.links) l.G && l.order('band', { b: 0, k: 'fight' }); return; } for (const l of this.links) this.lead(l); await this.turn(10); if (k > most / 2) for (const l of this.links) l.G && l.order('band', { b: 0, k: 'fight' }); } throw new Error(`${what} never ended`); }
}
const near = (s, l, far) => (l ? goodSpot(s.R, s.w, s.seat(l), far + ri(s.rng, 0, 2)) : goodSpot(s.R, s.w, ri(s.rng, 0, s.w.ww * s.w.wh - 1)));
// A tree or damp stone can stop the first shaft, so it is marked again, as a player would do.
function shaft(l) { // on dry ground: a stream floods a shaft in its bank
  const G = l.G, x = S.X(G.start), y = S.Y(G.start), z = S.Z(G.start), dry = ([p, q]) => { for (let v = -2; v <= 2; v++) for (let u = -2; u <= 3; u++) if (!G.tile[x + p + u + (y + q + v) * W + z * L]) return false; return true; };
  const [p, q] = [[2, 0], [-5, -5], [7, -5], [0, -5]].find(dry) || [2, 0];
  if (G.stats.dug < 40) l.order('mark', { t: 'stair', r: { x0: x + p, y0: y + q, x1: x + p + 1, y1: y + q }, z, depth: 6, prio: 0 });
}
async function ally(s, p, q) { const g = s.R.sides[p.self].guild || (await s.must(p, 'guild', { act: 'make', name: `Guild of ${p.self}` })).guild; await s.must(p, 'guild', { act: 'invite', to: q.self }); await s.must(q, 'guild', { act: 'join', g }); }
const RIVALS = { pvp: true, window: 60, warn: 6, truce: 200, shieldDays: 0, shieldFolk: 0 };

const KINDS = {
  // Two people, each with their own account, build in one burrow at the same time. A second device of the owner comes and goes.
  async build(s) {
    const a = await s.join('Ashdown', near(s)); arm(s.C, a.side, 10); await s.view(a);
    const b = await s.join('Helper', null); const { guild } = await s.must(a, 'guild', { act: 'make', name: 'The Diggers' }); await s.must(b, 'guild', { act: 'code', code: s.R.guilds[guild].code }); await s.must(a, 'help', { act: 'let', to: b.self }); await s.must(b, 'play', { side: a.side }); await s.view(b);
    assert.ok(b.self !== a.self && b.side === a.side && b.helping, 'the helper is not another person in the same burrow');
    begin(a);
    const G0 = s.C.burrow(a.side).G, x = S.X(G0.start), y = S.Y(G0.start), z = S.Z(G0.start) - 5, box = (p, q, u, v) => ({ x0: p, y0: q, x1: u, y1: v });
    // both mark at once, partly the same ground, and one of them unmarks what the other marked
    a.order('mark', { t: 'dig', r: box(x - 8, y - 8, x + 2, y - 3), z }); b.order('mark', { t: 'dig', r: box(x - 2, y - 8, x + 12, y - 3), z });
    a.order('sqnew', {}); b.order('sqnew', {});
    b.order('build', { type: 'wall', r: box(x + 6, y + 6, x + 12, y + 6), z: z + 5, turn: 0, mat: null }); a.order('build', { type: 'wall', r: box(x + 6, y + 6, x + 6, y + 12), z: z + 5, turn: 0, mat: null });
    await s.turn(30); await s.agree();
    assert.ok([...G0.desig.keys()].some(i => i % W < x - 4 && Math.floor(i / L) === z) && [...G0.desig.keys()].some(i => i % W > x + 6 && Math.floor(i / L) === z), 'the marks of one of them are missing');
    const was = G0.stats.dug;
    let c = null;
    for (let k = 0; k < 400; k++) {
      if (k > 60) for (const l of [a, b]) if (rnd(s.rng) < .3) { const [n, o] = oddOrder(s.rng, l.G); l.order(n, o); }
      if (k % 20 === 5 && k < 300) shaft(a);
      if (k % 30 === 7) work(k % 60 === 7 ? a : b);
      if (k % 90 === 40) { c = await s.join('', 0, a.side); await s.view(c); }
      if (k % 90 === 80) { s.leave(c); c = null; }
      if (k === 200) { War.sendRaid(s.C, s.R.sides[a.side], 6, 1); }
      stare(a.G, s.rng); await s.turn(20);
      if (k % 40 === 0) await s.agree();
      if (G0.over) break;
    }
    await s.agree();
    assert.ok(G0.stats.dug - was > 100, `only ${G0.stats.dug - was} tiles were dug`);
    return `${G0.stats.dug} tiles dug, ${G0.buildings.size} buildings`;
  },
  // Three allies take the town of a warlord together. They arrive one after the other.
  async storm(s) {
    const lord = livingLords(s.R).sort((p, q) => s.R.sites[p.site].pop - s.R.sites[q.site].pop)[0], l = [];
    for (let k = 0; k < 3; k++) { const q = await s.join(`Burrow ${k}`, goodSpot(s.R, s.w, lord.seat, 7)); arm(s.C, q.side, 10); l.push(q); }
    await s.turn(5);
    const hosts = []; for (const q of l) { await s.view(q); hosts.push(await s.raise(q)); }
    for (const [k, q] of l.entries()) { await s.must(q, 'march', { h: hosts[k].id, to: lord.seat, goal: 'storm' }); await s.turn(ri(s.rng, 0, 60)); }
    await s.until(() => s.R.fights.length, 6000, 'the storm');
    for (const q of l) if (hosts[l.indexOf(q)].k === 'field') await s.view(q, lord.seat);
    let together = 0;
    for (let k = 0; k < 9000 && s.R.fights.length; k += 10) {
      const f = s.R.fights[0]; if (f && f.sides.length > 2) together++;
      for (const [n, q] of l.entries()) { if (hosts[n].k === 'field' && (!q.room || q.room.kind !== 'field')) await s.ask(q, 'watch', { at: lord.seat }); s.lead(q); }
      if (k > 5000) for (const q of l) q.G && q.order('band', { b: 0, k: 'fight' });
      await s.turn(10);
      if (k % 500 === 0) await s.agree();
    }
    assert.ok(!s.R.fights.length, 'the storm never ended');
    return `${together ? 'together' : 'one after the other'}, the town belongs to ${s.R.sides[s.R.sites[lord.site].side] ? s.R.sides[s.R.sites[lord.site].side].n : 'nobody'}`;
  },
  // A horde marches on one burrow. A friend visits it, then stands before its gates, and another comes when the horde is already inside.
  async gate(s) {
    const a = await s.join('Ashdown', near(s)), b = await s.join('Birchwick', near(s, a, 4)), c = await s.join('Copperhill', near(s, a, 6));
    arm(s.C, a.side, 10); arm(s.C, b.side, 10); arm(s.C, c.side, 10);
    for (const l of [a, b, c]) await s.view(l);
    begin(a);
    const hb = await s.raise(b), lord = livingLords(s.R)[0];
    await s.must(b, 'march', { h: hb.id, to: s.seat(a) }); await s.until(() => hb.k === 'inside' && hb.at === s.seat(a), 6000, 'the arrival of the friend');
    await s.view(b, s.seat(a)); assert.equal(b.G.name, 'Ashdown', 'a friend may look at the burrow that they guard');
    b.order('alarm', {}); await s.turn(8); assert.ok(!s.C.burrow(a.side).G.alarm, 'a guest gave an order to the burrow');
    await s.must(b, 'visit', { h: hb.id, out: true }); await s.until(() => hb.k === 'camp', 600, 'the watch at the gate');
    const horde = War.lordMarch(s.C, lord, s.R.sides[a.side]);
    await s.until(() => horde.k !== 'march' || !s.R.hosts.includes(horde), 9000, 'the coming of the horde');
    assert.equal(horde.k, 'field', 'the friend did not meet the horde'); await s.turn(5);
    await s.view(b, s.seat(a)); await s.fight(() => !s.R.fights.length, 9000, 'the battle at the gate');
    // now a raid that finds nobody at the gate, and a friend who comes late
    await s.view(c); const hc = await s.raise(c), beside = s.seat(a) + (hc.at % s.w.ww > s.seat(a) % s.w.ww ? 1 : -1);
    await s.must(c, 'march', { h: hc.id, to: beside }); await s.until(() => !s.R.hosts.includes(hc) || (hc.k === 'camp' && hc.at === beside), 6000, 'the way of the second friend');
    if (s.R.hosts.includes(hb) && hb.k === 'camp') { await s.must(b, 'march', { h: hb.id, to: s.seat(b) }); await s.until(() => !s.R.hosts.includes(hb), 6000, 'the way home'); }
    War.sendRaid(s.C, s.R.sides[a.side], 8, 1);
    await s.view(a); await s.until(() => s.C.burrow(a.side).G.raid || s.R.fights.length, 9000, 'the raid');
    if (s.R.hosts.includes(hc) && hc.k === 'camp') { await s.must(c, 'march', { h: hc.id, to: s.seat(a) }); await s.until(() => !s.R.hosts.includes(hc) || hc.at === s.seat(a), 6000, 'the late friend'); }
    const G = s.C.burrow(a.side).G, needs = !!G.raid && s.R.hosts.includes(hc) && hc.k !== 'field'; if (needs) { await s.turn(25); if (!G.raid) return 'the raid ended as the friend came'; }
    const helped = G.units.some(u => u.host === hc.id && !u.gone); if (needs) { assert.ok(helped, 'the friend stands outside while the enemy is inside'); await s.view(c, s.seat(a)); }
    for (let k = 0; k < 9000 && G.raid && !G.over; k += 10) { s.lead(c); await s.turn(10); } assert.ok(!G.raid, 'the raid never ended');
    if (s.R.hosts.includes(hc) && hc.k === 'inside') { await s.turn(60); await s.must(a, 'sendout', { h: hc.id }); await s.until(() => hc.k !== 'inside' || !s.R.hosts.includes(hc), 2000, 'the friend leaving the burrow'); }
    await s.agree();
    return `horde of ${horde.n} met by ${hb.n}, late friend ${helped ? 'fought inside' : 'came too late'}`;
  },
  // Two guilds of two in the open. Then somebody leaves in the middle of the battle, or joins the enemy.
  async pact(s) {
    const l = []; for (const n of ['Ashdown', 'Birchwick', 'Copperhill', 'Dunmoss']) { l.push(await s.join(n, near(s, l[0], 4))); arm(s.C, l.at(-1).side, 10); }
    for (const q of l) await s.view(q);
    const swear = async (p, q) => { await ally(s, p, q); assert.equal(s.R.sides[p.side].team, s.R.sides[q.side].team); };
    await swear(l[0], l[1]); await swear(l[2], l[3]);
    const hosts = []; for (const q of l) hosts.push(await s.raise(q));
    const at = s.seat(l[0]) + (s.seat(l[0]) % s.w.ww > 20 ? -2 : 2);
    for (const [k, q] of l.entries()) await s.must(q, 'march', { h: hosts[k].id, to: at });
    await s.until(() => s.R.fights.some(f => f.hosts.length === 4) || (s.R.fights.length === 0 && hosts.some(h => !s.R.hosts.includes(h))), 9000, 'the battle');
    for (const [k, q] of l.entries()) if (hosts[k].k === 'field') await s.ask(q, 'watch', { at }); // some may be beaten before they look
    for (let k = 0; k < 12; k++) { for (const q of l) s.lead(q); await s.turn(10); }
    await s.agree();
    const what = pick(s.rng, ['nothing', 'break', 'peace']);
    if (what === 'break') await s.must(l[1], 'guild', { act: 'leave' });
    if (what === 'peace') { await s.must(l[2], 'guild', { act: 'leave' }); await ally(s, l[0], l[2]); }
    s.seen.friendly = s.seen.friendly.filter(() => false); const before = s.seen.teams; s.seen.teams = new Set();
    await s.turn(10); s.seen.friendly = [];
    await s.fight(() => !s.R.fights.length, 9000, 'the battle');
    await s.turn(30);
    // nobody may camp quietly beside an enemy
    for (const h of s.R.hosts) for (const q of s.R.hosts) if (h.at === q.at && h.k === 'camp' && q.k === 'camp') assert.equal(s.R.sides[h.side].team, s.R.sides[q.side].team, `${h.n} camps beside an enemy`);
    s.seen.teams = before;
    return `${what} in the middle, ${s.R.hosts.filter(h => l.some(q => q.side === h.side)).map(h => `${s.R.sides[h.side].n} ${countOf(h)}`).join(', ')}`;
  },
  // Every second seed holds one place with everybody. The others spread their squads out.
  halls: s => assault(s, async (G, d) => { // the defenders wait deep in their halls
    begin(d); for (let k = 0; k < 15; k++) { await s.turn(400); shaft(d); }
    const z = S.Z(G.start) - 5, deep = [...Array(L).keys()].map(k => k + z * L).filter(i => G.walk[i] === 1 && Math.abs(i % W - S.X(G.start)) < 12);
    if (deep.length < 30) return `the land here is too wet to dig, ${deep.length} tiles`;
    G.squads.forEach((q, k) => d.order('sqorder', { s: q.id, o: { k: 'station', at: deep[s.seed % 2 ? (k * 17) % deep.length : 0] } }));
    if (!G.alarm) d.order('alarm', {});
    await s.turn(500);
    return z;
  }),
  castle: s => assault(s, async (G, d) => { // a castle stands around them
    const kindOf = pick(s.rng, ['castle', 'abbey', 'tower', 'castle']); let w = null;
    G.looking = 0; for (const p of [kindOf, 'castle', 'tower', 'house']) { w = setDown(G, p); if (w) break; } if (w) rush(G, w); G.looking = 1;
    assert.ok(w && w.done, 'nothing was built'); for (const l of s.links) if (l.room && l.room.r === `b${d.side}`) await s.view(l);
    const up = w.cells.map(q => q[0]).filter(i => G.walk[i] === 1), top = up.sort((p, q) => q - p);
    assert.ok(up.length, 'nobody can walk in it');
    G.squads.forEach((q, k) => d.order('sqorder', { s: q.id, o: { k: 'station', at: s.seed % 2 && k % 2 ? up[(k * 31) % up.length] : top[0] } }));
    await s.turn(600);
  }),
};
// Two allies lay siege to one burrow, and all three watch and give orders.
async function assault(s, prepare) {
  const d = await s.join('Dunmoss', near(s)), a = await s.join('Ashdown', near(s, d, 4)), b = await s.join('Birchwick', near(s, d, 5));
  arm(s.C, d.side, ri(s.rng, 2, 6) * 5); arm(s.C, a.side, 10); arm(s.C, b.side, 10); for (const l of [d, a, b]) await s.view(l);
  await ally(s, a, b);
  const G = s.C.burrow(d.side).G; const dry = await prepare(G, d); if (typeof dry === 'string') return dry;
  const ha = await s.raise(a), hb = await s.raise(b);
  await s.must(a, 'march', { h: ha.id, to: s.seat(d), goal: 'siege' }); await s.turn(ri(s.rng, 0, 120)); await s.must(b, 'march', { h: hb.id, to: s.seat(d), goal: 'siege' });
  await s.until(() => G.assault, 9000, 'the assault');
  const men = G.units.filter(u => u.squad && !u.gone).length, guard = new Set(G.units.filter(u => u.squad).map(u => u.id)); let both = 0, how = '', left = 20, k1 = 0; const w0 = [...s.seen.friendly];
  for (let k = 0; k < 12000 && s.R.sieges.length; k += 10) {
    for (const [l, h] of [[a, ha], [b, hb]]) { if (h.k === 'inside' && (!l.room || l.room.r !== `b${d.side}`)) await s.ask(l, 'watch', { at: s.seat(d) }); s.lead(l); }
    if (ha.k === 'inside' && hb.k === 'inside') both++;
    if (G.assault && !how) { const dead = G.stats.deaths - G.assault.k0; left = G.units.filter(u => u.enemy && u.host && !u.gone).length; if (G.assault.over) { how = `${G.assault.over} after ${dead} of ${G.assault.adults} fell (${G.dead.slice(-dead).filter(q => guard.has(q.id)).length} soldiers)`; left = G.units.filter(u => u.peace && !u.gone).length; k1 = G.stats.deaths; if (process.env.LOUD) console.log('over', G.tick - G.assault.t, G.dead.slice(-dead).map(q => `${q.peo}/${q.how}/${q.t - G.assault.t}`)); } }
    await s.turn(10); if (k % 1000 === 0) await s.agree();
  }
  assert.ok(!s.R.sieges.length, 'the siege never ended'); assert.ok(w0.length === 0);
  await s.turn(60); await s.agree();
  const t = q => War.truceBetween(s.R, q.side, d.side);
  assert.ok(t(a), 'no truce with the first'); if (both) assert.ok(t(b), 'no truce with the friend who fought beside them');
  await s.until(() => !s.R.hosts.some(h => [a.side, b.side].includes(h.side)), 9000, 'the way home');
  return `${both ? 'both inside' : 'one inside'}, ${men} soldiers against 20, ${how || 'thrown back'}, ${left} attackers left${how ? `, ${G.stats.deaths - k1} died later` : ''}`;
}
let bad = 0;
for (const k of kind === 'all' ? Object.keys(KINDS) : kind.split(',')) for (let seed = first; seed < first + many; seed++) {
  const s = new Stage(['pact', 'halls', 'castle'].includes(k) ? RIVALS : {}, seed), e = s.seen;
  const seen = () => `${e.blows} blows (${e.below} under the ground, ${e.roofed} under a roof, ${e.open} in the open)`;
  try {
    const t = await KINDS[k](s);
    for (const r of s.C.rooms.values()) check(r.G);
    sound(s.C, s.age); assert.ok(playersOf(s.R).length); assert.equal(e.friendly.length, 0, `friendly fire: ${e.friendly.slice(0, 4).join(' | ')}`);
    console.log(`ok   ${k} ${seed}: ${t}. ${seen()}`);
  } catch (x) { bad++; console.log(`FAIL ${k} ${seed} at beat ${s.R.t}: ${x.stack.split('\n').slice(0, 6).join('\n')}\n     ${seen()}`); }
}
process.exit(bad ? 1 : 0);
