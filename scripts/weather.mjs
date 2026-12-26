// Bad lines. One burrow and one battle, watched and led by many devices at once, each of them behind a line with its own
// faults: a long way, jitter, stalls, a trickle, cuts, and lines that die without a word. No copy may go astray, and every
// device must find its way back by itself.
//   node scripts/weather.mjs [seconds, 90] [seed, 1]
import assert from 'node:assert/strict';
import net from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WS from 'ws';
import { serve } from '../server/main.mjs';
import { Wire } from '../src/net/wire.js';
import { Link } from '../src/net/link.js';
import { hashOf } from '../src/realm/pack.js';
import { livingLords } from '../src/realm/state.js';
import * as War from '../src/realm/war.js';
import { kit } from '../src/sim/embark.js';
import { begin, oddOrder, stare, goodSpot, arm, makeRng } from '../test/realm-kit.js';
import { rnd, ri, pick } from '../src/rng.js';

globalThis.WebSocket = globalThis.WebSocket || WS;
const [secs = 90, seed = 1] = process.argv.slice(2).map(Number), rng = makeRng(seed);
const wait = ms => new Promise(r => { setTimeout(r, ms); }), now = () => performance.now();
const until = async (fn, ms, what) => { for (let k = 0; k < ms; k += 30) { if (fn()) return; await wait(30); } throw new Error(`${what} never happened`); };

// ---- a line with a character: far (ms one way), jitter (ms), slow (bytes a second), stall, cut and dead (seconds between two of them) ----
async function lineTo(port, way) {
  const open = new Set(), o = { ...way, cuts: 0, deaths: 0, bytes: 0 };
  const between = s => now() + s * 1000 * (.6 + rnd(rng) * .8);
  const server = net.createServer(a => {
    const b = net.connect(port, 'localhost'), pair = { a, b, dead: false, stop: 0, ways: [] };
    open.add(pair);
    const end = () => { open.delete(pair); a.destroy(); b.destroy(); };
    for (const [p, q] of [[a, b], [b, a]]) {
      let due = 0; const road = []; pair.ways.push(road);
      p.setNoDelay(true);
      p.on('data', d => {
        o.bytes += d.length;
        due = Math.max(due, pair.stop, now() + (o.far || 0) + rnd(rng) * (o.jitter || 0)) + (o.slow ? d.length / o.slow * 1000 : 0); // in order, as TCP does it
        if (due - now() > 2000 && o.slow) { p.pause(); setTimeout(() => p.resume(), due - now() - 1000); }
        road.push([due, d, q]);
      });
      p.on('error', () => {});
      p.on('close', () => { if (!pair.dead) setTimeout(end, 50); });
    }
  });
  await new Promise(r => { server.listen(0, r); });
  let stall = between(o.stall || 1e9), cut = between(o.cut || 1e9), dead = between(o.dead || 1e9);
  const clock = setInterval(() => {
    const t = now();
    for (const p of open) for (const l of p.ways) while (l.length && l[0][0] <= t) { const [, d, q] = l.shift(); if (!p.dead && !q.destroyed) q.write(d); }
    if (t > stall) { stall = between(o.stall); for (const p of open) p.stop = t + ri(rng, 500, 4000); }
    if (t > cut) { cut = between(o.cut); for (const p of open) { o.cuts++; p.a.destroy(); p.b.destroy(); } }
    if (t > dead) { dead = between(o.dead); for (const p of open) if (!p.dead) { o.deaths++; p.dead = true; if (process.env.LOUD) console.log('dead', Math.round(now())); } } // nothing passes, and nobody is told
  }, 5);
  return { o, port: server.address().port, calm() { stall = cut = dead = Infinity; o.far = 5; o.jitter = 0; o.slow = 0; }, close() { clearInterval(clock); server.close(); for (const p of open) { p.a.destroy(); p.b.destroy(); } } };
}
const WAYS = {
  near: { far: 10 }, phone: { far: 60, jitter: 80 }, ocean: { far: 400, jitter: 200 }, stalls: { far: 50, stall: 6 }, trickle: { far: 80, slow: 40000 }, tunnel: { far: 50, cut: 9 }, silence: { far: 50, dead: 30 }, pocket: { far: 40, sleep: 25 },
};
// A device does what the page does: it opens its map again whenever it is welcomed.
class Device {
  constructor(name, line, who, where) { Object.assign(this, { name, line, who, where, felt: [], back: [], lost: 0, doubt: 0, down: 0, asleep: 0, worst: 0 }); }
  async start() {
    const w = this.wire = new Wire(`ws://localhost:${this.line.port}/play`, { m: new Map(), async get(k) { return this.m.get(k); }, async set(k, v) { this.m.set(k, v); } });
    const r = await w.sign(this.who); if (r.why) throw new Error(`${this.name}: ${r.why}`);
    const l = this.link = new Link(w);
    l.on = { welcome: () => this.open(), out: () => {}, fault: e => { throw e; } };
    w.on = { back: () => { if (process.env.LOUD) console.log(this.name, 'back', Math.round(now())); }, lost: n => { if (process.env.LOUD) console.log(this.name, 'lost', Math.round(now()), w.quiet, w.large); this.lost++; this.doubt += n; if (!this.down) this.down = now(); }, refused: why => { throw new Error(why); } };
    let last = now();
    this.clock = setInterval(() => { const t = now(); if (t < this.asleep) return; l.run(t - last, 25); last = t; if (l.G && !this.down) this.worst = Math.max(this.worst, l.to - l.G.tick); }, 33);
    await w.join('r', l);
  }
  async open() { if (!this.link.mine) return; const at = this.where(); const r = await this.link.ask(at === null ? 'enter' : 'watch', at === null ? { r: 'home' } : { at }); if (r.ok) { const G = this.link.G; until(() => this.link.G && this.link.G !== G, 60000, 'map').then(() => { if (this.down) { this.back.push(now() - this.down); this.down = 0; } }, () => {}); } }
  order(n, a) { const t = now(); this.link.order(n, a, () => this.felt.push(now() - t)); }
  end() { clearInterval(this.clock); this.wire.close(); }
}
const data = await mkdtemp(join(tmpdir(), 'moldwarp-weather-')), logs = [];
const s = await serve({ port: 0, data, realms: [{ id: 'r', name: 'Weather', seed: 11, rules: { pvp: false, size: 'pocket', years: 20 } }], log: t => logs.push(t) });
const core = s.realms.get('r').core, R = core.R, lines = [], devices = [];
const device = async (name, way, who, where = () => null) => { const l = await lineTo(s.port, way); lines.push(l); const d = new Device(name, l, who, where); await d.start(); devices.push(d); return d; };
let bad = 0;
try {
  const pass = 'a long password', a = await device('founder', WAYS.near, { name: 'Ada', pass, make: 1 }), b = await device('friend', WAYS.phone, { name: 'Bryn', pass, make: 1 });
  await until(() => a.link.me && b.link.me, 20000, 'the welcome');
  const sq = goodSpot(R, core.w), f = await a.link.ask('found', { sq, plan: kit('wardens'), name: 'Ashdown' }); assert.ok(f.ok, f.why);
  const g = await b.link.ask('found', { sq: goodSpot(R, core.w, sq, 4), plan: kit('wardens'), name: 'Birchwick' }); assert.ok(g.ok, g.why);
  arm(core, f.side, 10); arm(core, g.side, 10); await a.open(); await b.open();
  await until(() => a.link.G && b.link.G, 20000, 'the maps');
  begin(a.link);
  for (const n of Object.keys(WAYS).slice(1)) await device(n, WAYS[n], { name: 'Ada', pass });
  // a second place at the same time: the friend and a horde of vermin in a battle that is led over a bad line
  const lord = livingLords(R)[0], raiseUp = async (d, side) => { const r = await d.link.ask('raise', { squads: core.burrow(side).G.squads.map(q => q.id) }); return r.host; };
  const host = await raiseUp(b, g.side); assert.ok(host, 'no host'); const h = R.hosts.find(q => q.id === host), post = sq;
  await b.link.ask('march', { h: host, to: post }); h.due = R.t; // no need to wait for the whole way
  await until(() => { if (h.k === 'march') h.due = Math.min(h.due, R.t); return h.k === 'camp' && h.at === post; }, 60000, 'the arrival');
  const horde = War.lordMarch(core, lord, R.sides[f.side]);
  await until(() => { if (horde.k === 'march') horde.due = Math.min(horde.due, R.t); return R.fights.length; }, 60000, 'the battle');
  b.where = () => (R.fights.length ? post : null);
  b.line.o.cut = 0; await b.open(); await until(() => b.link.room && b.link.room.kind === 'field', 20000, 'the sight of the battle');
  const end = now() + secs * 1000;
  let fights = 1, raids = 0;
  for (let k = 0; now() < end; k++) {
    for (const d of devices) {
      if (!d.link.G || !d.link.room || d.down || now() < d.asleep) continue;
      if (d.line.o.sleep && rnd(rng) < .1 / d.line.o.sleep) { d.asleep = now() + ri(rng, 3000, 20000); d.slept = (d.slept || 0) + 1; continue; } // the page sleeps, but its line lives on
      stare(d.link.G, rng);
      if (rnd(rng) < .25) { if (d.link.room.kind === 'field' || d === b) d.order('band', { b: 0, k: pick(rng, ['fight', 'fight', 'hold', 'back']) === 'hold' ? 'hold' : 'fight' }); else d.order(...oddOrder(rng, d.link.G)); }
    }
    if (k % 100 === 50 && !core.burrow(f.side).G.raid) { War.sendRaid(core, R.sides[f.side], 4, 1); raids++; }
    for (const q of R.hosts) if (q.k === 'march') q.due = Math.min(q.due, R.t + 5);
    if (!R.fights.length && b.link.room && b.link.room.kind === 'field') { fights++; }
    await wait(100);
  }
  // calm weather: everybody comes home, and every copy is compared with the realm
  for (const l of lines) l.calm();
  b.where = () => null;
  await wait(13000); // a line that died just now is found out first
  for (const d of devices) d.asleep = 0;
  await until(() => devices.every(d => !d.down), 40000, 'the return of everybody');
  await b.open();
  await until(() => devices.every(d => d.link.G && d.link.room && d.link.room.kind === 'burrow' && d.link.to - d.link.G.tick < 30), 60000, 'calm');
  core.step = () => {}; // stop the clock of the realm, so that all copies come to the same tick
  for (const r of core.rooms.values()) r.flush();
  for (const d of devices) {
    const r = core.rooms.get(d.link.room.r);
    await until(() => d.link.G.tick === r.G.tick && !d.link.events.length, 20000, `${d.name} at the same tick`);
    assert.equal(hashOf(d.link.G), hashOf(r.G), `${d.name} sees another burrow`);
  }
  const mid = (l, q) => (l.length ? Math.round([...l].sort((x, y) => x - y)[Math.min(l.length - 1, Math.floor(l.length * q))]) : 0);
  console.log(`${secs} seconds, ${raids} raids, ${fights} battles, tick ${core.burrow(f.side).G.tick}\nline      orders  felt after (half, 9 of 10)  farthest behind  times lost  back after (half, longest)  orders in doubt  astray`);
  for (const d of devices) {
    console.log(`${d.name.padEnd(9)} ${String(d.felt.length).padStart(6)}  ${`${mid(d.felt, .5)} ms, ${mid(d.felt, .9)} ms`.padStart(27)}  ${`${d.worst} ticks`.padStart(15)}  ${String(d.lost).padStart(10)}  ${d.back.length ? `${(mid(d.back, .5) / 1000).toFixed(1)} s, ${(Math.max(...d.back) / 1000).toFixed(1)} s`.padStart(26) : '-'.padStart(26)}  ${String(d.doubt).padStart(15)}  ${String(d.link.faults).padStart(6)}`);
    if (d.link.faults) { bad++; console.log(`FAIL ${d.name} went astray`); }
  }
} catch (e) { bad++; console.log('FAIL', e.stack); }
const faults = logs.filter(l => /Error|room /.test(l)); if (faults.length) { bad++; console.log('FAIL', faults.slice(0, 4).join('\n')); }
for (const d of devices) d.end();
for (const l of lines) l.close();
await s.close(); await rm(data, { recursive: true, force: true });
console.log(bad ? 'FAIL' : 'ok   every device kept its copy and found its way back');
process.exit(bad ? 1 : 0);
