// Whole games from the first day, played by people who build a real burrow and take land with the squads that it can spare.
// It looks for broken states all the time, and tells how the country of each player grew, so that the land can be tuned.
//   node scripts/lands.mjs [first seed, 1] [number of games, 3] [days, 140] [players, 3] [pvp]
import assert from 'node:assert/strict';
import { memory, goodSpot, player, turn, makeRng } from '../test/realm-kit.js';
import { sound } from '../test/sound.js';
import { check } from '../test/helpers.js';
import { Bot } from '../test/bot.js';
import { makeRealm } from '../src/realm/make.js';
import { unpack, pack } from '../src/realm/pack.js';
import { Core } from '../src/realm/core.js';
import { countOf, mightOfHost, landLimit, partiesOf, menOfHost, siteOn, seatOf } from '../src/realm/state.js';
import * as Claim from '../src/realm/claim.js';
import { RANKS, POSTS, guardsWord } from '../src/realm/lots.js';
import { around, apart } from '../src/realm/map.js';
import { stockFor } from '../src/sim/host.js';
import { newSquad, enlist } from '../src/sim/squads.js';
import { folk, day } from '../src/sim/core.js';
import { rnd } from '../src/rng.js';

const [first = 1, many = 3, days = 140, crowd = 3] = process.argv.slice(2, 6).map(Number), pvp = process.argv.includes('pvp');
const STYLE = [{ n: 'careful', dare: .55, keep: .7 }, { n: 'steady', dare: .8, keep: .5 }, { n: 'bold', dare: 1.15, keep: .35 }];
class Player {
  constructor(link, C, k, rng) { link.on.note = m => { if (/lost|limit|need|cannot|Nobody/.test(m.txt)) this.log.push(`      [${m.txt}]`); };
    Object.assign(this, { link, k, rng, style: STYLE[k % 3], bot: new Bot(C.burrow(link.side).G), won: 0, lost: 0, tried: {}, beat: {}, fell: 0, out: null, log: [], posts: { lodge: 0, fort: 0 }, no: {}, fights: [] }); }
  why(r, what) { if (r.why) { const k = `${what}: ${r.why.replace(/\d+/g, 'N')}`; this.no[k] = (this.no[k] || 0) + 1; } return r; }
  async day(C) {
    const R = C.R, r = C.burrow(this.link.side), s = R.sides[this.link.side];
    if (!r || s.seat === null) return;
    const G = r.G, d = day(G);
    G.looking = 0;
    this.bot.G = G; this.bot.step();
    const men = folk(G).filter(u => !u.child), want = Math.max(3, Math.floor(men.length / 3));
    let n = men.filter(u => u.squad).length;
    for (const u of men.filter(q => !q.squad && !q.hum).sort((a, b) => (b.sk.fight || 0) - (a.sk.fight || 0))) {
      if (n >= want) break;
      let q = G.squads.find(p => p.men.length < 6);
      if (!q) { if (G.squads.length > 4) break; q = newSquad(G); q.uni = 'light'; }
      enlist(G, u, q); n++;
    }
    G.looking = 1;
    if (d >= 4 && !process.argv.includes('peace')) await this.war(C, s, G);
  }
  ask(k, o) { return this.link.ask(k, o); }
  targets(C, s, from, might, n) { // good land in reach, the best first
    const { R, w } = C, own = C.landsOf(s.id), l = [], seen = new Set(), stock = stockFor(C.burrow(s.id).G);
    for (const sq of own) for (const a of around(w, sq)) for (const q of around(w, a)) {
      if (seen.has(q) || R.land[q] === s.id) continue;
      seen.add(q);
      if (Claim.whyNot(C, s.id, q)) continue;
      const o = Claim.dareAt(C, q);
      if (o.s > might * this.style.dare || n < o.men || o.need.some(([k, v]) => stock[k] < v)) continue;
      l.push([(o.t + (o.mark ? 4 : 0) + (Claim.lotOf(C, q).res === 'iron' ? 1 : 0)) / (3 + apart(w, from, q)), q, o]);
    }
    return l.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  }
  async war(C, s, G) {
    const R = C.R, h = R.hosts.find(q => q.id === this.out);
    if (this.out && !h) { this.out = null; }
    if (this.aim) { // what came of the last claim
      const { sq, k, t } = this.aim;
      if (R.land[sq] === s.id) { this.won++; this.beat[k + t] = (this.beat[k + t] || 0) + 1; this.fights.push([this.aim.s / this.aim.m, 1]); this.aim = null; } else if (!h || (h.k === 'camp' && !h.claim && !h.goal)) { this.lost++; this.fights.push([this.aim.s / this.aim.m, 0]); this.log.push(`day ${day(G)}${h ? '' : ' (they are not out any more)'}: ${this.aim.w} beat ${this.aim.n} (${this.aim.m} against ${this.aim.s})`); this.aim = null; }
    }
    if (h) {
      if (h.k !== 'camp' || h.claim) return;
      if (!process.argv.includes('nobuild') && await this.build(C, s, G, h)) return;
      const hurt = menOfHost(h).filter(m => (m.blood ?? 100) < 70 || (m.wo && m.wo.length)).length, l = this.targets(C, s, h.at, mightOfHost(h), countOf(h));
      if (hurt > countOf(h) * (1 - this.style.keep) || (h.loot || []).length > 25 || !l.length || G.raid) { this.why(await this.ask('march', { h: h.id, to: s.seat }), 'home'); return; }
      await this.send(C, h, l[0]);
      return;
    }
    if (G.raid || G.assault || partiesOf(R, s.id).length || day(G) % 2) return;
    const r = this.why(await this.ask('squads', {}), 'squads');
    if (r.why || !r.l.length) return;
    const l = r.l.filter(q => q.men), m = l.reduce((n, q) => n + q.m, 0), n = l.reduce((a, q) => a + q.men, 0), t = this.targets(C, s, s.seat, m, n);
    if (!t.length || n < 2) return;
    const u = this.why(await this.ask('raise', { squads: l.map(q => q.id) }), 'raise');
    if (u.why) return;
    this.out = u.host;
    const q = R.hosts.find(p => p.id === u.host);
    if (q) await this.send(C, q, t[0]);
  }
  async send(C, h, [, sq, o]) {
    const m = mightOfHost(h), n = countOf(h);
    this.tried[o.k + o.t] = (this.tried[o.k + o.t] || 0) + 1;
    const r = this.why(await this.ask('march', { h: h.id, to: sq, goal: 'claim' }), 'claim');
    if (!r.why) this.aim = { sq, k: o.k, t: o.t, m: Math.round(m), s: o.s, n: `${n} moles`, w: guardsWord(o.g) || o.k };
  }
  // The war party stays on some land of ours and builds there. Answers true while it is busy with that.
  async build(C, s, G, h) {
    const R = C.R, stock = stockFor(G), at = h.at, r = o => (R.lots[o] || {}), sites = C.landsOf(s.id).filter(q => !seatOf(R, q) && !siteOn(R, C.w, q));
    if (h.work) { if (menOfHost(h).length && !G.raid) return true; return false; }
    for (const what of ['lodge', 'fort']) {
      const go = q => !(r(q).lv & POSTS[what].bit) && (Claim.begun(C, q, what) || POSTS[what].need.every(([k, n]) => stock[k] >= n * 2));
      if (R.land[at] === s.id && sites.includes(at) && go(at)) { const had = Claim.begun(C, at, what); if (!this.why(await this.ask('post', { h: h.id, what }), what).why) { this.posts[what] += had ? 0 : 1; return true; } }
    }
    return false;
  }
}
async function game(seed) {
  const io = memory(), rng = makeRng(seed * 7919), age = new Map(), links = [], ps = [];
  let { world: w, R } = makeRealm({ id: `g${seed}`, name: 'Test', seed: seed * 101 + 3, rules: { size: seed % 2 ? 'small' : 'medium', years: 80, pvp } }), C = new Core(R, w, io);
  const spots = [];
  let raids = 0, kept = 0;
  try {
    for (let k = 0; k < crowd; k++) { const l = await player(C, ['Ashdown', 'Birchwood', 'Cloverfield', 'Dewdrop', 'Elderbank'][k], goodSpot(R, w, k ? spots[0] : null, 9)); links.push(l); spots.push(R.sides[l.side].seat); C.R.sides[l.side].stay = 1; ps.push(new Player(l, C, k, rng)); }
    for (let d = 0; d < days; d++) {
      for (const p of ps) { const q = p.day(C); let done = false; q.finally(() => { done = true; }); for (let k = 0; k < 400 && !done; k++) { C.step(); await new Promise(f => { setTimeout(f, 0); }); } await q; }
      await turn(C, [], 580);
      sound(C, age); for (const [k, n] of age) if (n > 100) age.delete(k);
      if (d % 9 === 0) for (const r of C.rooms.values()) check(r.G);
      assert.deepEqual(io.faults, []);
      for (const s of ps) { const o = R.sides[s.link.side]; if (o.seat !== null) { assert.ok(Number.isFinite(o.pts ?? 0) && (o.boons || []).length <= 9); } }
      for (const n of R.news) if (!n.seen && /took land from/.test(n.txt)) { n.seen = 1; raids++; }
      if (rnd(rng) < .02) { // the server stops and starts again
        kept++;
        await C.saveAll();
        const old = links.map(l => l.side);
        C = new Core(unpack(pack(R)), w, io); R = C.R; age.clear();
        await C.resume();
        for (const [k, side] of old.entries()) { links[k] = await player(C, '', 0, side); ps[k].link = links[k]; }
        await turn(C, links, 4);
      }
      if ((d + 1) % 28 === 0) for (const p of ps) { const s = R.sides[p.link.side]; if (s.seat === null) continue; const l = C.landsOf(s.id), h = Claim.countryOf(C, s); p.log.push(`   day ${d + 1}: ${s.folk} moles, ${l.length}/${landLimit(s)} squares, ${s.pts} points, ${RANKS[s.hold || 0].n}, ${h.list.length} goods a week of ${h.res.size} kinds, ${h.far.length} cut off, boons ${s.boons.join(' ') || 'none'}, wealth ${Math.round(s.wealth)}, happy ${mood(C, s)}`); }
    }
    console.log(`ok   game ${seed} on ${w.ww} × ${w.wh}: ${days} days, ${kept} restarts, ${raids} times somebody took land from an owner, ${R.slain.length} old monsters dead`);
    for (const p of ps) { const s = R.sides[p.link.side]; console.log(` ${s.n} (${p.style.n})${s.seat === null ? ' LOST' : ''}: score ${s.score}, claims ${p.won} won ${p.lost} lost, dead ${dead(C, s)}, lodges ${p.posts.lodge}, forts ${p.posts.fort} begun, ${C.landsOf(s.id).filter(q => (R.lots[q] || {}).lv & 1).length} and ${C.landsOf(s.id).filter(q => (R.lots[q] || {}).lv & 2).length} stand, beaten ${JSON.stringify(p.beat)}, tried ${JSON.stringify(p.tried)}, refused ${JSON.stringify(p.no)}\n${p.log.join('\n')}`); }
    return [0, ps.flatMap(p => p.fights)];
  } catch (e) { console.log(`FAIL game ${seed} at beat ${R.t}: ${e.stack.split('\n').slice(0, 9).join('\n')}`); return [1, []]; }
}
const dead = (C, s) => { const r = C.burrow(s.id), m = {}; if (!r) return '?'; for (const q of r.G.dead) { const k = q.how.replace(/ (by|in|at|from|after|near) .*/, '') + (/ in the | in [A-Z]/.test(q.how) ? ' (away)' : ''); m[k] = (m[k] || 0) + 1; } return `${r.G.stats.deaths} ${JSON.stringify(m)}`; };
const mood = (C, s) => { const r = C.burrow(s.id); if (!r) return '?'; const l = folk(r.G).filter(u => !u.child); return Math.round(l.reduce((n, u) => n + (u.mood ?? u.hap ?? 0), 0) / Math.max(1, l.length)); };
let bad = 0;
const all = [];
for (let k = first; k < first + many; k++) { const [n, l] = await game(k); bad += n; all.push(...l); }
const bin = [[0, .01], [.01, .3], [.3, .5], [.5, .7], [.7, .9], [.9, 1.1], [1.1, 9]].map(([a, b]) => { const l = all.filter(q => q[0] >= a && q[0] < b); return `${a}-${b}: ${l.length ? `${Math.round(l.filter(q => q[1]).length / l.length * 100)}% of ${l.length}` : 'none'}`; });
console.log(`claims won by the strength of the guards against the war party: ${bin.join(', ')}`);
console.log(bad ? `${bad} games failed` : 'all games passed');
process.exit(bad ? 1 : 0);
