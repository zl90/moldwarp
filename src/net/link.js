// The player’s end of a shared realm. It keeps a copy of the map that the player looks at, runs it in step with the realm,
// and passes orders on. The realm may be a server far away, or a core that runs inside this page.
import { revive } from '../sim/core.js';
import { tick } from '../sim/sim.js';
import { obey } from '../sim/orders.js';
import { unpack, namesOf, hashOf } from '../realm/pack.js';
import { rebase } from '../realm/core.js';

const TPS = { 0: 0, 1: 10, 2: 22, 4: 45, 8: 90 }, LATE = 3, LOST = 3000; // LATE in seconds: more than this is not shown step by step. LOST in ticks: more than this needs a new copy.
export async function gunzip(b) { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }

export class Link {
  constructor(wire) {
    this.wire = wire; this.G = null; this.room = null; this.me = 0; this.side = 0; this.self = 0; this.club = null; this.peers = []; this.realm = null; this.names = null; this.world = null;
    this.map = new Map(); this.t = 0; this.mapAt = 0; this.speed = 1; this.events = []; this.to = 0; this.bank = 0; this.frac = 0; this.q = 1; this.calls = new Map(); this.waits = new Map(); this.given = new Set(); this.faults = 0; this.on = {}; this.work = Promise.resolve();
  }
  emit(k, ...a) { if (this.on[k]) this.on[k](...a); }
  setWorld(w) { this.world = w; this.names = namesOf(w); }
  // ---- messages ----
  hear(m, bytes) { this.work = this.work.then(() => this.take(m, bytes)).catch(e => { console.error(e); this.emit('fault', e); }); return this.work; }
  async take(m, bytes) {
    if (m.k === 'turn') { if (this.room && m.r === this.room.r) { if (m.o) this.events.push(...m.o); this.to = Math.max(this.to, m.to); this.pace(m.s); this.emit('turn'); } return; }
    if (m.k === 'map') { this.chart(m); return; }
    if (m.k === 'welcome') { this.me = m.you; this.side = m.side; this.self = m.self; this.realm = m.realm; this.peers = []; this.chart(m.map); this.emit('welcome', m); return; }
    if (m.k === 'snap') { await this.open(m, bytes); return; }
    if (m.k === 're') { const f = this.waits.get(m.q); this.waits.delete(m.q); if (f) f(m); return; }
    if (m.k === 'role') { this.side = m.side; this.self = m.self; this.emit('role', m); return; }
    if (m.k === 'club') { this.club = m; this.emit('club', m); return; }
    if (m.k === 'peers') { if (this.room && this.room.r === m.r) { const was = this.peers; this.peers = m.l.filter(p => p.id !== this.me); this.emit('peers', this.peers, was); } return; }
    if (m.k === 'nay') { this.calls.delete(m.q); this.given.delete(m.q); return; }
    if (m.k === 'out') { if (this.room && this.room.r === m.r) { const was = this.room; this.room = null; this.G = null; this.events = []; this.peers = []; this.calls.clear(); this.emit('out', m, was); } return; }
    this.emit(m.k, m);
  }
  pace(s) { if (s !== undefined && s !== this.speed) { if (s) this.lastPace = s; this.speed = s; this.emit('speed', s); } }
  chart(m) {
    if (m.full) this.map.clear();
    for (const k in m.set) this.map.set(k, m.set[k]);
    for (const k of m.del) this.map.delete(k);
    this.t = m.t; this.mapAt = performance.now(); this.pace(m.s);
    this.emit('map');
  }
  async open(m, bytes) {
    const raw = bytes[0] === 31 && bytes[1] === 139 ? await gunzip(bytes) : bytes, G = revive(unpack(raw, this.names.from)), again = this.room && this.room.r === m.r;
    G.looking = 1;
    this.astray = false; if (!again) this.peers = []; this.room = m; this.G = G; this.events = []; this.to = m.t; this.bank = 0; this.calls.clear(); this.given.clear(); this.pace(m.s);
    this.emit('open', G, m, again);
  }
  // ---- running the map in step with the realm ----
  run(dt, budget = 30) {
    const G = this.G;
    if (!G || this.astray) return;
    if (this.lag > LOST) { this.stray(0); return; }
    const lag = this.lag, rate = TPS[this.speed] || 10;
    this.act();
    if (lag <= 0) { this.bank = 0; this.frac = Math.min(1, this.frac + dt / 1000 * rate); return; }
    // Stay a little behind the realm, so that the picture runs smoothly. Hurry when far behind.
    const slack = Math.max(2, rate / 4), hurry = lag > slack * 2 ? 1 + (lag - slack * 2) / slack : 1;
    this.bank = Math.min(lag, this.bank + dt / 1000 * rate * Math.min(hurry, 60) * (lag < slack / 2 ? .85 : 1));
    const end = performance.now() + budget;
    while (this.bank >= 1 && G.tick < this.to && performance.now() < end && this.G === G) { this.once(); this.bank--; }
    this.frac = Math.min(1, this.bank);
  }
  // How many ticks this copy is behind the realm, and whether that is too many to play them before the eyes of the player.
  get lag() { return this.G && !this.astray ? this.to - this.G.tick : 0; }
  get late() { return this.lag > LATE * (TPS[this.speed] || 10); }
  rush(budget) { // go straight to the present, with no picture in between
    const G = this.G;
    if (!G || this.astray) return;
    if (this.lag > LOST) { this.stray(0); return; }
    const end = performance.now() + budget;
    this.act(); this.bank = this.frac = 0;
    while (this.G === G && this.lag > 0 && performance.now() < end) this.once();
  }
  once() {
    const G = this.G;
    G.looking = 0;
    try { tick(G); } finally { G.looking = 1; }
    this.act();
  }
  act() { // carry out the orders that belong to this very tick
    const G = this.G;
    if (this.astray) return;
    while (this.events.length && this.events[0][0] <= G.tick) {
      const [t, by, name, a, conn, q] = this.events.shift();
      if (name === '_hash') { if (t === G.tick && a !== hashOf(G)) { this.stray(); return; } continue; }
      let res;
      G.looking = 0;
      try { if (name === '_rebase') rebase(G); else res = obey(G, name, a, by); } finally { G.looking = 1; }
      if (conn === this.me) this.given.delete(q);
      if (conn === this.me && this.calls.has(q)) { const f = this.calls.get(q); this.calls.delete(q); f(res); }
      if (conn && conn !== this.me) this.emit('other', name, a, conn);
    }
  }
  stray(n = 1) { // this copy is no longer the same as the realm’s, so ask for a new one
    this.faults += n; this.astray = true; this.events = []; this.to = this.G.tick;
    if (n) this.emit('stray', this.faults);
    this.wire.send({ k: 'sync' });
  }
  // ---- speaking to the realm ----
  order(name, a = {}, then) { const q = this.q++; this.given.add(q); if (then) this.calls.set(q, then); this.wire.send({ k: 'o', n: name, a, q }); }
  ask(k, o = {}) { const q = this.q++; return new Promise(done => { const late = setTimeout(() => { if (this.waits.delete(q)) done({ why: 'The server did not answer. Try again.' }); }, 60000); this.waits.set(q, r => { clearTimeout(late); done(r); }); this.wire.send({ ...o, k, q }); }); }
  cut() { // the line is gone: no answer will come any more. It returns how many orders are in doubt.
    const l = [...this.waits.values()], n = this.given.size;
    this.waits.clear(); this.calls.clear(); this.given.clear();
    for (const f of l) f({ why: 'The connection broke. When you are back online, check whether it worked.' });
    return n;
  }
  leave() { this.room = null; this.peers = []; this.G = null; this.events = []; this.calls.clear(); this.wire.send({ k: 'leave' }); }
  close() { this.wire.close(); }
  // ---- friends ----
  look(x, y, z) { this.wire.send({ k: 'at', x, y, z }); }
  get helping() { return this.side !== this.self; } // is this the burrow of somebody else?
  get person() { return this.map.get(`s${this.self}`); }
  mayBuild(id) { // the same rule as in the realm
    const s = this.sideOf(id), p = this.person;
    return !!s && !!p && s.seat !== null && (id === this.self || (!!p.guild && p.guild === s.guild && (!!s.share || s.help.includes(this.self))));
  }
  // ---- reading the chart ----
  all(c) { const l = []; for (const [k, v] of this.map) if (k[0] === c && k[1] >= '0' && k[1] <= '9') l.push(v); return l; }
  sideOf(id) { return this.map.get(`s${id}`); }
  get mine() { return this.map.get(`s${this.side}`); }
  get now() { return this.t + (this.speed ? Math.min(1.5, (performance.now() - this.mapAt) / 1000 * (TPS[this.speed] / 10)) : 0); }
}
// A wire to a core in the same page. Everything passes through text, as it would over the net, so that nothing is shared by accident.
export function localWire(core, side, o) {
  const wire = { core, conn: null, link: null, send(m) { core.receive(wire.conn, JSON.parse(JSON.stringify(m))); }, close() { core.disconnect(wire.conn); } };
  wire.open = link => { wire.link = link; link.setWorld(core.w); wire.conn = core.connect((m, bytes) => link.hear(JSON.parse(JSON.stringify(m)), bytes), side, o); };
  return wire;
}
