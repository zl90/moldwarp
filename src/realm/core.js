// The heart of a shared realm. It runs every battlefield and every burrow that is awake, and tells each player what happens.
// It knows nothing of sockets or files, so the same code runs on a server and inside a web page.
import { M, ITEMS, W, H, D } from '../data.js';
import { strip, revive, initRuntime, RUNTIME, folk, day } from '../sim/core.js';
import { tick, newGame } from '../sim/sim.js';
import { newField } from '../sim/field.js';
import { obey, valid, forHosts } from '../sim/orders.js';
import { teamOf, hostUnits, stockFor, ready } from '../sim/host.js';
import { recordOf, mightOf } from '../sim/men.js';
import { menOf } from '../sim/squads.js';
import { downed } from '../sim/body.js';
import { POINTS, GOODS, BEASTS, spent } from '../sim/embark.js';
import { SKILLS } from '../data/skills.js';
import { siteInfo } from '../world/site.js';
import { useWorld } from '../world/dims.js';
import { pack, unpack, viewOf, namesOf, hashOf } from './pack.js';
import { VISITORS, freshColor, addHost, hostLimit, partiesOf, hostsAt, seatOf, tell, nid, playersOf, scoreOf, countOf, menOfHost, mightOfHost, dropHost, siteOn, livingLords } from './state.js';
import * as War from './war.js';
import * as Guild from './guild.js';
import * as Claim from './claim.js';
import { POSTS, needWord } from './lots.js';
import { cleanName } from './names.js';
import { heading, validSquare, apart, around } from './map.js';

export const RATE = { 0: 0, 1: 1, 2: 2.2, 4: 4.5, 8: 9 };
const BEAT = 10, LINGER = 200, KEEP = new Set(['onAlert', 'onSound', 'looking']);
// Everybody who runs the same map throws away what was worked out along the way, so that a newcomer starts equal.
export function rebase(G) { for (const k of RUNTIME) if (!KEEP.has(k)) delete G[k]; initRuntime(G); }
export function peek(G, fn) { const was = G.looking; G.looking = 1; try { return fn(); } finally { G.looking = was; } }
const copy = o => JSON.parse(JSON.stringify(o));

class Room {
  constructor(C, id, G, o) { this.C = C; this.id = id; this.G = G; this.kind = o.kind; this.side = o.side || 0; this.fight = o.fight || null; this.visit = o.visit || 0; this.viewers = new Set(); this.queue = []; this.log = []; this.sent = G.tick; this.idle = 0; this.read = G.deedN || 0; this.lastDay = day(G); this.saved = C.steps; this.gone = false; }
  order(by, name, args, conn, q) { this.queue.push([by, name, copy(args), conn || null, q || 0]); }
  apply() {
    const G = this.G;
    while (this.queue.length) {
      const [by, name, args, conn, q] = this.queue.shift();
      if (name === '_rebase') { this.C.welcome(this, conn); continue; }
      const mine = copy(args);
      let res;
      G.looking = 0;
      try { res = obey(G, name, args, by); } finally { G.looking = 1; }
      this.log.push([G.tick, by, name, mine, conn ? conn.id : 0, q]);
      if (name[0] === '_') this.C.answered(this, name, mine, res);
    }
  }
  step() {
    const G = this.G;
    G.looking = 0;
    try { tick(G); } finally { G.looking = 1; }
    this.apply();
    if (G.tick % 50 === 0 && this.viewers.size) this.log.push([G.tick, 0, '_hash', hashOf(G), 0, 0]);
    this.C.hear(this);
  }
  flush() {
    if (!this.viewers.size) { this.log.length = 0; this.sent = this.G.tick; return; }
    if (this.sent === this.G.tick && !this.log.length && this.pace === this.C.R.speed) return;
    const m = { k: 'turn', r: this.id, to: this.G.tick, s: this.C.R.speed };
    if (this.log.length) m.o = this.log;
    for (const c of this.viewers) c.send(m);
    this.log = []; this.sent = this.G.tick; this.pace = this.C.R.speed;
  }
}

export class Core {
  // io: { save(key, bytes), load(key) → bytes or null (may be a promise), drop(key), zip(bytes), log(text) }
  constructor(R, world, io) {
    this.R = R; this.w = world; this.io = io; this.names = namesOf(world); this.rooms = new Map(); this.conns = new Set(); this.opening = new Map(); this.steps = 0; this.bank = 0; this.ticks = 0; this.seen = new Map(); this.landSeen = ''; this.nconn = 1; this.packing = new Set(); this.clubStir = false; this.end = null;
    Guild.upgrade(R); Claim.upgrade(R);
  }
  // ---- players ----
  // side: who this is. o.as: the burrow of a friend that they were running when the line broke. o.who: the name of the player.
  connect(send, side = 0, o = {}) {
    const c = { id: this.nconn++, send, self: side, side, who: o.who || '', account: o.account || null, room: null, chatAt: -99, tokens: 60, looks: 12, queue: null, at: null, club: '' };
    if (o.as && Number.isInteger(o.as) && Guild.mayBuild(this.R, side, o.as)) c.side = o.as;
    this.conns.add(c);
    this.greet(c);
    return c;
  }
  greet(c) {
    c.club = ''; this.clubStir = true;
    c.send({ k: 'welcome', you: c.id, side: c.side, self: c.self, realm: { id: this.R.id, name: this.R.name, rules: this.R.rules }, map: this.view(true) });
    if (!c.side) return;
    for (const id of [c.side, c.self]) if (this.R.sides[id]) this.R.sides[id].seen = this.R.t;
    this.wake(c.side);
  }
  disconnect(c) { this.leave(c); this.conns.delete(c); }
  present(side) { for (const c of this.conns) if (c.side === side) return true; return false; }
  to(side, m) { // those who help in another burrow still hear what concerns their own
    const s = this.R.sides[side];
    for (const c of this.conns) if (c.side === side) c.send(m); else if (c.self === side) c.send({ ...m, end: undefined, txt: `${s.n}: ${m.txt}` });
  }
  tellPerson(self, m) { for (const c of this.conns) if (c.self === self) c.send(m); }
  fellows(guild, txt, but = 0, o = {}) { for (const s of Guild.membersOf(this.R, guild)) if (s.id !== but) this.tellPerson(s.id, { k: 'note', txt, lvl: 1, page: 'guild', ...o }); }
  alarm(side, txt, o) { const g = Guild.guildOf(this.R, side); if (g) this.fellows(g.id, txt, side, { lvl: 2, page: undefined, ...o }); } // a member is in danger
  // A person takes over a burrow, or goes back to their own.
  role(c, side, why = '') { c.side = side; c.send({ k: 'role', side, self: c.self, why }); if (c.room) c.room.stirred = true; }
  roles() { // rights may be gone, so look at everybody who runs the burrow of a friend
    for (const c of this.conns) if (c.side !== c.self && !Guild.mayBuild(this.R, c.self, c.side)) { const s = this.R.sides[c.side]; this.role(c, c.self, `You can no longer build in ${s ? s.n : 'that burrow'}.`); if (c.room && !this.mayStay(c, c.room)) this.putOut(c, 'You can no longer look inside that burrow.'); }
  }
  known(c, id) { c.self = c.side = id; this.role(c, id); if (this.onFound) this.onFound(c, id); }
  clubs() { // what only some may know: the code, the requests and the words of a guild
    this.clubStir = false;
    for (const c of this.conns) { const m = Guild.clubOf(this.R, c.self), t = m ? JSON.stringify(m) : ''; if (m && t !== c.club) { c.club = t; c.send(m); } }
  }
  note(side, txt) { this.to(side, { k: 'note', txt, lvl: 1 }); }
  warn(side, txt, o = {}) { this.to(side, { k: 'note', txt, lvl: 2, ...o }); }
  async receive(c, m) {
    if (!m || typeof m !== 'object') return;
    if (m.k === 'o') { this.orderFrom(c, m); return; }
    if (m.k === 'at') { this.stand(c, m); return; }
    const fn = typeof m.k === 'string' && Object.hasOwn(TALK, m.k) ? TALK[m.k] : null;
    if (!fn) return;
    if (c.tokens < 1) { if (m.q) c.send({ k: 're', q: m.q, why: 'Too many actions at once. Wait a moment, then try again.' }); return; }
    c.tokens--;
    let r;
    try { r = await fn.call(this, c, m); } catch (e) { this.io.log(`${m.k}: ${e.stack || e}`); r = { why: 'Something went wrong on the server. Try again.' }; }
    if (!r || !r.why) this.stir = true;
    if (m.q) c.send({ k: 're', q: m.q, ...(r || { ok: 1 }) });
  }
  // Where somebody looks, so that those who build together can see each other. The simulation knows nothing of it.
  stand(c, { x, y, z }) {
    if (!c.room || c.tokens < 1 || ![[x, W], [y, H], [z, D]].every(([v, n]) => Number.isInteger(v) && v >= 0 && v < n)) return;
    c.tokens--; c.at = [x, y, z]; c.room.stirred = true;
  }
  peers(r) { // only friends see each other: an attacker must not learn where the defender looks
    r.stirred = false;
    const by = new Map(), teamOf_ = c => (this.R.sides[c.self] ? this.R.sides[c.self].team : '');
    for (const c of r.viewers) { const t = teamOf_(c); by.set(t, [...(by.get(t) || []), c]); }
    for (const [t, l] of by) {
      const m = { k: 'peers', r: r.id, l: t ? l.map(c => { const s = this.R.sides[c.self]; return { id: c.id, side: s.id, n: s.who || s.n, col: s.col, b: r.kind === 'burrow' && c.side === r.side ? 1 : 0, at: c.at }; }) : [] };
      if (l.length > 1 || l.some(c => c.met)) for (const c of l) { c.met = l.length > 1; c.send(m); }
    }
  }
  orderFrom(c, m) {
    const room = c.room, name = typeof m.n === 'string' ? m.n : '_', a = m.a || {}, bad = () => c.send({ k: 'nay', q: m.q });
    if (!room || !c.side || room.gone || c.tokens < 1 || name[0] === '_' || !valid(name, a)) { bad(); return; }
    const own = room.kind === 'burrow' && room.side === c.side;
    if (name === 'yield' && c.self !== c.side) { bad(); return; } // only the owner can give a burrow away
    if (!own && (!forHosts(name) || name === 'yield')) { bad(); return; }
    c.tokens--;
    room.order(c.side, name, a, c, m.q || 0);
  }
  // ---- rooms ----
  burrow(side) { const r = this.rooms.get(`b${side}`); return r && !r.gone ? r : null; }
  isOpen(sq) { const s = seatOf(this.R, sq); return !!(s && this.burrow(s.id)); }
  sys(side, name, args) { // the realm speaks to a burrow, now or when it wakes
    const r = this.burrow(side), s = this.R.sides[side];
    if (r) { r.order(0, name, args); return; }
    if (!s || s.kind !== 'player' || ['_warn', '_cheer', '_sides', '_realm', '_slain'].includes(name)) return;
    s.inbox = [...(s.inbox || []), [name, copy(args)]].slice(-150);
  }
  sidesFor(ids) { const o = {}; for (const id of ids) { const s = this.R.sides[id]; if (s) o[id] = { id, n: s.n, col: s.col, team: s.team, kind: s.kind }; } return o; }
  add(id, G, o) { const r = new Room(this, id, G, o); G.looking = 1; this.rooms.set(id, r); G.onAlert = (lvl, txt, i) => { if (lvl > 1 && r.kind === 'burrow') for (const c of this.conns) if (c.side === r.side && c.room !== r) c.send({ k: 'note', txt, lvl: 1, home: 1 }); }; return r; }
  async wake(side) {
    const id = `b${side}`, s = this.R.sides[side];
    if (this.rooms.has(id)) { this.rooms.get(id).idle = 0; return this.rooms.get(id); }
    if (!s || s.seat === null) return null;
    if (!this.opening.has(id)) this.opening.set(id, (async () => {
      const b = await this.io.load(id);
      if (!b) { this.fallen(null, s, `${s.n} is lost, because the server could not open it.`); this.stir = true; throw new Error('the file is missing'); } // a crash right after the founding: the player can found a burrow again
      useWorld(this.w);
      const r = this.add(id, revive(unpack(b, this.names.from)), { kind: 'burrow', side });
      this.settle(r, s);
      this.shutLook(s.seat, 'awake'); // visitors who saw the copy go into the burrow itself
      return r;
    })().catch(e => { this.io.log(`wake ${id}: ${e.message}`); return null; }).finally(() => this.opening.delete(id)));
    return this.opening.get(id);
  }
  // A burrow and the realm are saved at different moments. After a crash their tales may differ, and are made to agree.
  settle(r, s) {
    const G = r.G, R = this.R, post = s.inbox || [];
    r.order(0, '_realm', { set: { team: s.team } });
    r.order(0, '_sides', { sides: this.sidesFor(Object.keys(R.sides)) });
    if (R.slain.length) r.order(0, '_slain', { ids: [...R.slain] });
    for (const [n, a] of post) r.order(0, n, a);
    s.inbox = [];
    this.muster(r, s, post);
    this.guests(r, s);
    for (const m of G.away) if (m.host && !R.hosts.some(h => h.id === m.host && h.side === s.id)) r.order(0, '_home', { host: m.host, men: peek(G, () => m.men.map(u => recordOf(G, u))) });
    for (const h of partiesOf(R, s.id)) { if (!G.away.some(m => m.host === h.id)) dropHost(R, h); else if (h.k === 'home') this.home(h); }
    this.census(s, r);
  }
  // The same fighters must stand in the host on the map and on the list at home.
  muster(r, s, post) {
    const R = this.R, into = new Map(post.filter(([n]) => n === '_merge').map(([, a]) => [a.b, a.a])), lists = new Map();
    const last = id => { while (into.has(id)) id = into.get(id); return id; };
    for (const m of r.G.away) if (m.host) { const id = last(m.host); lists.set(id, [...(lists.get(id) || []), ...m.men.map(u => u.id)]); }
    const mine = partiesOf(R, s.id);
    for (const h of mine) if (!lists.has(h.id)) { // home knows of a merger that the map forgot
      const p = mine.find(q => q !== h && q.at === h.at && (lists.get(q.id) || []).some(id => menOfHost(h).some(m => m.uid === id)));
      if (p) { p.bands.push(...h.bands); if (h.loot) p.loot = [...(p.loot || []), ...h.loot]; dropHost(R, h); }
    }
    for (const h of mine) {
      const l = lists.get(h.id);
      if (!l || !R.hosts.includes(h)) continue;
      const had = new Set(l), here = new Set(menOfHost(h).map(m => m.uid));
      h.bands = h.bands.map(b => ({ ...b, men: b.men.filter(m => had.has(m.uid)) })).filter(b => b.men.length);
      if (!countOf(h)) { dropHost(R, h); continue; } // the host had only just set out, so its folk turn back
      for (const uid of l) if (!here.has(uid)) for (const m of r.G.away) if (m.host && last(m.host) === h.id && m.men.some(u => u.id === uid)) r.order(0, '_fell', { host: h.id, uid, how: 'died far from home' });
    }
  }
  guests(r, s) { // hosts of others inside this burrow
    const G = r.G, R = this.R;
    for (const id of new Set(G.units.filter(u => u.host).map(u => u.host))) { const h = R.hosts.find(q => q.id === id); if (!h || h.k !== 'inside' || hostUnits(G, id).length !== countOf(h)) r.order(0, '_purge', { host: id }); }
    for (const h of [...R.hosts]) if (h.k === 'inside' && h.at === s.seat && hostUnits(G, h.id).length !== countOf(h)) { h.k = 'camp'; const g = War.siegeOf(R, s.id); if (g && g.hosts.includes(h.id)) { h.k = 'siege'; g.k = 'camp'; } else if (R.sides[h.side].kind === 'player') h.goal = null; else dropHost(R, h); } // the folk of a player stay in camp, because their burrow still waits for them
  }
  census(s, r) { if (this.present(s.id)) s.seen = this.R.t; peek(r.G, () => { const l = folk(r.G); s.folk = l.length + r.G.away.reduce((n, m) => n + m.men.length, 0); s.guard = l.filter(u => u.squad && !u.child).length; s.wealth = r.G.wealth; s.day = day(r.G); s.n = r.G.name; }); }
  score(s) { return scoreOf(this.R, s); }
  refresh(s) { return Claim.refresh(this, s); }
  landsOf(side) { const R = this.R, l = []; for (const k in R.land) if (R.land[k] === side) l.push(Number(k)); return l; }
  crowd(r, txt) { for (const c of r.viewers) c.send({ k: 'note', txt, lvl: 2 }); }
  home(h) { // a host stands before its own gates
    const r = this.burrow(h.side);
    if (!r) { h.k = 'home'; return; }
    const [dx, dy] = heading(this.w, h.from, h.at);
    r.order(0, '_home', { host: h.id, men: menOfHost(h), dx: -dx, dy: -dy });
    if (h.loot && h.loot.length) this.goods(h.side, h.loot, 'Your war party brought home');
    if (h.pack) this.goods(h.side, h.pack.l, 'Your war party brought back the supplies');
    dropHost(this.R, h);
    r.saved = -1e9;
  }
  goods(side, list, from) {
    const l = list.map(g => (Array.isArray(g) ? { t: g[0], m: M[g[1]] || 0, n: g[2], ...(g[0] === 'drink' ? { bm: M.oak } : {}), ...(g[3] || {}) } : g)).filter(g => ITEMS[g.t]);
    if (l.length) this.sys(side, '_goods', { list: l, from });
  }
  arrived(h) { this.to(h.side, { k: 'note', txt: `${h.n} arrived ${War.placeOf(this, h.at)}. Tap here to go to them.`, lvl: 1, at: h.at, go: 1 }); }
  lost(h) { if (this.R.sides[h.side].kind === 'player' && h.lot === undefined) this.warn(h.side, `Your war party ${h.n} is lost. Nobody survived.`, { at: h.at }); }
  // Goods from the stores of a burrow for work on the land. Answers what was taken, or null.
  pay(side, need) {
    const r = this.burrow(side), id = nid(this.R);
    if (!r) return Promise.resolve(null);
    r.paying = r.paying || new Map();
    return new Promise(done => { r.paying.set(id, done); r.order(0, '_pay', { id, need }); });
  }
  // Everything that a war party needs before it can claim a square. Answers why it cannot go, or nothing.
  async supply(c, h, sq) {
    const why = Claim.whyNot(this, c.side, sq) || Claim.few(this, h, sq), need = Claim.bill(this, h, sq);
    if (why || !need) return why;
    if (!this.burrow(c.side)) return 'Your burrow is still loading. Try again in a moment.';
    if (this.packing.has(h.id)) return 'They are still packing. Try again in a moment.';
    this.packing.add(h.id);
    const l = await this.pay(c.side, need);
    this.packing.delete(h.id);
    if (!l) return `You need ${needWord(need)} in your burrow for this.`;
    if (h.pack) this.goods(c.side, h.pack.l, 'Your war party sent back the supplies');
    if (this.R.hosts.includes(h) && (!War.busy(h) || War.hostSeat(this.R, h))) { h.pack = { sq, l }; return ''; }
    this.goods(c.side, l, 'These supplies were not used');
    return 'This war party cannot leave now.';
  }
  // ---- battlefields ----
  openField(f, hosts) {
    this.shutLook(f.at, 'A battle started here.');
    useWorld(this.w);
    const G = newField(viewOf(this.w), f.at, { id: `${this.R.id}f${f.id}`, season: Math.floor(this.R.t / 420) % 4, realm: { id: this.R.id, side: 0, team: '' }, sides: this.sidesFor(Object.keys(this.R.sides)), fight: f.look ? 0 : 1, posts: this.postsOn(f.at) });
    f.fight = f.look ? 0 : 1;
    const r = this.add(f.look ? `l${f.at}` : `f${f.id}`, G, { kind: 'field', fight: f });
    for (const h of hosts) this.enter(f, h, r);
    if (f.look) this.keepers(r);
    return r;
  }
  // What the owner of a square built there, as the ground needs to know it.
  postsOn(sq) {
    const o = this.R.lots[sq], l = [], own = this.R.sides[this.R.land[sq]];
    if (!o || !own || own.kind !== 'player') return null;
    for (const k in POSTS) if (o.lv & POSTS[k].bit) l.push([k, 1, 1]); else if (o.w && o.w[k] !== undefined) l.push([k, o.w[k], POSTS[k].work]);
    return l.length ? { side: own.id, l } : null;
  }
  fortFor(sq, side) { const o = this.R.lots[sq], own = this.R.sides[this.R.land[sq]]; return !!o && !!(o.lv & POSTS.fort.bit) && !!own && own.team === this.R.sides[side].team; }
  keepers(r) { // whoever looks at a fort sees those who live in it
    const sq = r.fight.at, side = this.R.land[sq];
    if (!side || !this.fortFor(sq, side) || Claim.dareAt(this, sq).k !== 'fort') return;
    r.order(0, '_join', { host: -1, side, inner: 1, fort: 1, calm: 1, bands: Claim.keepers(this, sq) });
  }
  raised(sq, k) { // the work went on. Whoever stands there sees it
    const r = this.rooms.get(`l${sq}`), p = r && !r.visit && this.postsOn(sq), q = p && p.l.find(o => o[0] === k);
    if (!q) return;
    r.order(0, '_raise', { k, d: q[1], n: q[2] });
    if (k === 'fort' && q[1] === q[2]) this.keepers(r);
  }
  toil(h) { const r = this.rooms.get(`l${h.at}`); if (r && !r.visit) r.order(0, '_toil', { host: h.id, w: h.work.k }); }
  enter(f, h, r = this.rooms.get(f.look ? `l${f.at}` : `f${f.id}`)) {
    if (!r) return;
    let [dx, dy] = heading(this.w, h.from, h.at);
    if (!dx && !dy && h.k !== 'guard' && h.site === undefined && h.lot === undefined) dx = h.id % 2 ? 1 : -1;
    const guard = h.site !== undefined || h.lot !== undefined, fort = !f.look && this.fortFor(f.at, h.side), rest = h.work && h.work.sq === h.at ? { k: 'build', w: h.work.k } : { k: 'hold' };
    if (f.hold && guard) [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][(h.id + (h.wave || 0)) % 4]; // they come from all sides, and those who hold the ground stand in the middle
    r.order(0, '_join', { host: h.id, side: h.side, dx: -dx, dy: -dy, inner: fort || (f.hold ? !guard && h.side === f.by : guard) ? 1 : 0, ...(fort ? { fort: 1 } : {}), ...(h.more ? { more: h.more } : {}), ...(f.lot === undefined ? {} : { mercy: 1 }), calm: f.look ? 1 : 0, at: f.look ? this.spotOf(h) : undefined, bands: f.look ? h.bands.map(b => ({ ...b, order: rest })) : h.bands });
  }
  shutLook(at, why = 'The war party left this place.') {
    const r = this.rooms.get(`l${at}`);
    if (!r) return;
    for (const h of hostsAt(this.R, at)) this.takeBack(r, h, '', true);
    this.close(r, why);
  }
  close(r, why) {
    r.gone = true;
    this.rooms.delete(r.id);
    r.flush();
    for (const c of r.viewers) { c.room = null; c.send({ k: 'out', r: r.id, why }); }
    r.viewers.clear();
  }
  // Read a host back from a map. Those who lie helpless on a field that was lost stay there, but the guards of some land let them crawl away.
  takeBack(r, h, winner, stood = false) {
    const G = r.G;
    peek(G, () => {
      const l = hostUnits(G, h.id);
      if (stood && l.length) h.spot = [h.at, l[0].i];
      for (const u of l) {
        if (winner && teamOf(G, u) !== winner && downed(G, u) && !(r.fight && r.fight.lot !== undefined && this.R.sides[h.side].kind === 'player')) { this.fell(h, u.uid, `died of wounds after the battle ${War.placeOf(this, h.at)}`); continue; }
        this.keep(h, recordOf(G, u));
      }
    });
  }
  spotOf(h) { return h.spot && h.spot[0] === h.at ? h.spot[1] : undefined; } // where they stood when somebody last saw them on this square
  keep(h, rec) { for (const b of h.bands) { const k = b.men.findIndex(m => m.uid === rec.uid); if (k >= 0) { rec.kills = (b.men[k].kills || 0) + (rec.kills || 0); b.men[k] = rec; } } }
  fell(h, uid, how) {
    let dead = null;
    for (const b of h.bands) { const k = b.men.findIndex(m => m.uid === uid); if (k >= 0) [dead] = b.men.splice(k, 1); }
    h.bands = h.bands.filter(b => b.men.length);
    if (dead && this.R.sides[h.side].kind === 'player' && h.lot === undefined) this.sys(h.side, '_fell', { host: h.id, uid, how });
    return dead;
  }
  // What happened on a map since the last tick, as far as the realm must know it.
  hear(r) {
    const G = r.G, R = this.R, news = r.visit ? [] : G.deeds.filter(d => d.q > r.read), touched = new Set(); // what happens in a copy did not happen
    for (const d of news) {
      r.read = d.q;
      const h = d.host ? R.hosts.find(q => q.id === d.host) : null;
      if (d.k === 'dead' && h) {
        const s = R.sides[h.side], by = d.byHost ? (R.hosts.find(q => q.id === d.byHost) || {}).side : r.side;
        this.fell(h, d.uid, `${d.how} ${War.placeOf(this, r.kind === 'burrow' ? R.sides[r.side].seat : r.fight.at)}`);
        if (by && R.sides[by]) R.sides[by].slain = (R.sides[by].slain || 0) + 1;
        if (s.kind === 'lord' && s.man === d.uid) War.lordDies(this, s, by || 0, `was killed by ${d.by || 'somebody'}${by && R.sides[by] ? ` of ${R.sides[by].n}` : ''}`);
        touched.add(h);
      } else if (d.k === 'left' && h) { this.keep(h, d.man); touched.add(h); } else if (d.k === 'yield' || d.k === 'held') War.siegeResult(this, r.side, d);
      else if (d.k === 'beast') Claim.slay(this, d.id, d.by || r.side || (r.fight && r.fight.by) || 0); // whoever bleeds to death was killed by nobody in particular
      else if (d.k === 'wave' && r.fight && r.fight.lot !== undefined) Claim.nextWave(this, r);
      else if (d.k === 'over') { this.fieldOver(r, d); return; }
    }
    for (const h of touched) if (!hostUnits(G, h.id).length && !r.queue.some(q => q[2].host === h.id)) this.cleared(r, h);
    if (r.kind === 'burrow') this.watchBurrow(r);
  }
  cleared(r, h) { // nobody of this host is left on the map
    const R = this.R;
    if (!countOf(h)) { dropHost(R, h); this.lost(h); if (r.fight) r.fight.hosts = r.fight.hosts.filter(id => id !== h.id); this.gaveUp(h); return; }
    if (r.kind === 'field') { r.fight.hosts = r.fight.hosts.filter(id => id !== h.id); h.k = 'camp'; War.retreatFrom(this, h, r.fight.at); return; }
    const s = R.sides[r.side], friend = R.sides[h.side].kind === 'player' && R.sides[h.side].team === s.team && !R.sieges.some(q => q.hosts.includes(h.id));
    h.k = 'camp'; h.goal = null;
    if (friend) { h.since = R.t; h.out = 0; h.armed = 0; h.stay = 1; if (r.G.raid || r.G.assault) War.retreatFrom(this, h, h.at); return; } // friends who fell back wait outside, the others stay at the gate
    this.gaveUp(h);
    War.retreatFrom(this, h, h.at);
    if (R.sides[h.side].kind === 'player' && R.hosts.includes(h)) War.goHome(this, h);
  }
  gaveUp(h) { // a host leaves its siege, alive or dead, and the last one to go settles who won
    const s = this.R.sieges.find(q => q.hosts.includes(h.id));
    if (!s) return;
    s.hosts = s.hosts.filter(id => id !== h.id);
    if (s.hosts.length) return;
    if (s.k === 'fight') War.siegeResult(this, s.side, { k: 'held' });
    War.endSiege(this, s);
  }
  fieldOver(r, d) {
    const f = r.fight, R = this.R;
    for (const id of f.hosts) { const h = R.hosts.find(q => q.id === id); if (h) this.takeBack(r, h, d.team); }
    for (const c of r.viewers) c.send({ k: 'note', txt: d.team ? `The battle is over. ${this.teamName(f, d.team)} won.` : 'The battle is over, and neither side won.', lvl: 2, end: 1 });
    War.fightOver(this, f, d.team, d.loot);
    this.close(r, 'The battle is over.');
    this.io.drop(r.id);
  }
  teamName(f, team) { const l = [...new Set(f.hosts.map(id => this.R.hosts.find(h => h.id === id)).filter(h => h && this.R.sides[h.side].team === team).map(h => this.R.sides[h.side].n))]; return `${l.join(' and ') || 'The other side'}`; }
  watchBurrow(r) {
    const G = r.G, R = this.R, s = R.sides[r.side], d = day(G);
    if (d !== r.lastDay) { r.lastDay = d; this.census(s, r); War.burrowDay(this, s, G, d); }
    if (G.over) this.fallen(r, s);
  }
  makeRoom() { // a full realm gives up the burrow whose player was away for the longest time, a month at least
    const l = playersOf(this.R).filter(s => !this.rooms.has(`b${s.id}`) && !this.opening.has(`b${s.id}`) && !War.siegeOf(this.R, s.id) && this.R.t - (s.seen || s.born || 0) > this.R.rules.stale).sort((a, b) => (a.seen || 0) - (b.seen || 0));
    if (l.length) this.fallen(null, l[0], `${l[0].n} is gone, because its player was away for too long.`);
  }
  fallen(r, s, how = `${s.n} is lost. Nobody there survived.`) {
    const R = this.R;
    tell(R, how, 3);
    for (const h of R.hosts.filter(q => q.side === s.id)) dropHost(R, h);
    for (const sq of this.landsOf(s.id)) Claim.loose(this, sq);
    s.hold = 0; s.pts = 0; s.boons = [];
    for (const k in R.sites) if (R.sites[k].side === s.id) R.sites[k].side = 0;
    for (const q of [...R.sieges]) if (q.side === s.id) { for (const id of q.hosts) { const h = R.hosts.find(p => p.id === id); if (h) h.k = 'camp'; } War.endSiege(this, q); }
    const inside = hostsAt(R, s.seat).filter(h => h.k === 'inside');
    if (r) for (const h of inside) this.takeBack(r, h, '');
    for (const h of inside) { h.k = 'camp'; h.goal = null; }
    s.seat = null; s.folk = 0; s.inbox = []; s.help = []; s.wants = []; s.share = 0;
    this.roles(); this.clubStir = true;
    if (r) this.close(r, 'fallen');
    for (const h of inside) if (R.sides[h.side].kind !== 'player') War.retreatFrom(this, h, h.at);
    this.io.drop(`b${s.id}`);
  }
  answered(r, name, args, res) {
    if (name === '_pay') { const f = r.paying && r.paying.get(args.id); if (f) { r.paying.delete(args.id); f(res || null); } return; }
    if (name !== '_muster') return;
    const h = this.R.hosts.find(q => q.id === args.host), wait = r.mustering && r.mustering.get(args.host);
    if (!h) return;
    if (!res) dropHost(this.R, h); else { h.bands = copy(res.bands); h.k = 'camp'; h.since = this.R.t; r.saved = -1e9; }
    if (wait) { wait(res ? { ok: 1, host: h.id } : { why: 'Nobody in these squads can leave now. They are hurt, asleep or away.' }); r.mustering.delete(args.host); }
  }
  // ---- watching ----
  async join(c, id) {
    if (c.looks < 1) { // a map is large, so after a dozen in a row the next one takes a moment. Only the last wish counts
      if (c.queue) c.queue(false);
      if (!await new Promise(f => { c.queue = f; })) return null;
    }
    c.looks--;
    let r = this.rooms.get(id);
    if (!r && id === `b${c.side}`) r = await this.wake(c.side);
    if (!r || r.gone || !this.conns.has(c)) return null;
    this.leave(c);
    r.order(0, '_rebase', {}, c);
    if (!this.R.speed) { r.apply(); r.flush(); }
    return r;
  }
  welcome(r, c) {
    const G = r.G;
    if (!this.conns.has(c)) return;
    r.flush();
    for (const v of r.viewers) v.send({ k: 'turn', r: r.id, to: G.tick, s: this.R.speed, o: [[G.tick, 0, '_rebase', {}, 0, 0]] });
    G.looking = 0;
    rebase(G);
    G.looking = 1;
    c.room = r; c.at = null; c.met = false; r.viewers.add(c); r.idle = 0; r.stirred = true;
    c.send({ k: 'snap', r: r.id, kind: r.kind, side: r.side, t: G.tick, s: this.R.speed, visit: r.visit, fight: r.fight ? { id: r.fight.id, at: r.fight.at, look: r.fight.look ? 1 : 0 } : null }, this.io.zip(pack(strip(G), this.names.to)));
  }
  // Friends may look at each other's burrows. An enemy may only while fighters of theirs are inside.
  mayStay(c, r) {
    if (r.kind !== 'burrow' || r.side === c.side || r.side === c.self || this.friendly(c, r.side)) return true;
    const R = this.R, me = R.sides[c.side], s = R.sides[r.side];
    return !!me && !!s && hostsAt(R, s.seat).some(h => h.side === c.side && h.k === 'inside');
  }
  friendly(c, side) { const p = this.R.sides[c.self], s = this.R.sides[side]; return !!p && !!s && p.team === s.team; }
  // The burrow of a friend who is away. Nobody may change it, so visitors walk about in a copy that is thrown away afterward.
  async visitSleeping(s) {
    const id = `l${s.seat}`;
    if (this.rooms.has(id)) return true;
    if (!this.opening.has(id)) this.opening.set(id, (async () => {
      const b = await this.io.load(`b${s.id}`);
      if (!b || s.seat === null || this.burrow(s.id) || this.rooms.has(id)) return;
      useWorld(this.w);
      const G = revive(unpack(b, this.names.from)), f = { id, at: s.seat, hosts: [], t: this.R.t, look: 1 };
      const r = this.add(id, G, { kind: 'field', fight: f, visit: s.id });
      r.order(0, '_sides', { sides: this.sidesFor(Object.keys(this.R.sides)) }); r.order(0, '_realm', { set: { team: s.team } });
      let n = 0;
      for (const h of hostsAt(this.R, s.seat)) if (h.k === 'camp' && !h.stay && War.isFriend(this.R, h, s) && (n += countOf(h)) <= VISITORS) { f.hosts.push(h.id); this.enter(f, h, r); }
    })().catch(e => this.io.log(`visit ${id}: ${e.message}`)).finally(() => this.opening.delete(id)));
    await this.opening.get(id);
    return this.rooms.has(id);
  }
  putOut(c, why) { const r = c.room; this.leave(c); c.send({ k: 'out', r: r.id, why }); }
  leave(c) { if (!c.room) return; c.room.viewers.delete(c); c.room.stirred = true; c.room = null; }
  // ---- the clock ----
  step() {
    this.steps++;
    for (const c of this.conns) { c.tokens = Math.min(60, c.tokens + 3); c.looks = Math.min(12, c.looks + .34); if (c.queue && c.looks >= 1) { const go = c.queue; c.queue = null; go(true); } }
    this.bank += RATE[this.R.speed] ?? 1;
    let n = Math.floor(this.bank);
    this.bank -= n;
    while (n-- > 0) {
      useWorld(this.w);
      for (const r of [...this.rooms.values()]) this.guard(r, () => r.step());
      if (++this.ticks % BEAT === 0) War.beat(this);
    }
    if (!this.R.speed) for (const r of this.rooms.values()) this.guard(r, () => r.apply());
    if (this.steps % 2 === 0) for (const r of this.rooms.values()) { r.flush(); if (r.stirred) this.peers(r); }
    if (this.clubStir) this.clubs();
    if (this.steps % 10 === 0) this.tidy();
    if (this.steps % 10 === 0 || (this.stir && this.steps % 3 === 0)) { this.stir = false; this.broadcast(); } // what somebody did just now shows at once
  }
  guard(r, fn) { // a fault on one map must never stop the others
    if (r.gone) return;
    try { fn(); } catch (e) {
      this.io.log(`room ${r.id}: ${e.stack}`);
      for (const c of r.viewers) c.room = null;
      const l = [...r.viewers];
      r.gone = true; this.rooms.delete(r.id);
      for (const c of l) c.send({ k: 'out', r: r.id, why: 'fault' });
      if (r.fight) { for (const id of r.fight.hosts) { const h = this.R.hosts.find(q => q.id === id); if (h && (h.lot !== undefined || h.site !== undefined)) dropHost(this.R, h); else if (h) { h.k = 'camp'; h.goal = null; } } this.R.fights = this.R.fights.filter(f => f !== r.fight); }
    }
  }
  tidy() {
    for (const c of this.conns) if (this.R.sides[c.self]) this.R.sides[c.self].seen = this.R.t;
    for (const r of [...this.rooms.values()]) {
      if (r.kind === 'field') { if (r.fight.look && !r.viewers.size) { r.idle += 10; if (r.idle > 50) this.shutLook(r.fight.at); } continue; }
      for (const c of [...r.viewers]) if (!this.mayStay(c, r)) this.putOut(c, 'gates');
      if (this.steps - r.saved > 1200) this.saveRoom(r);
      const siege = War.siegeOf(this.R, r.side), seat = this.R.sides[r.side].seat, needed = this.present(r.side) || r.G.raid || r.G.assault || (siege && siege.k === 'fight') || r.queue.length || hostsAt(this.R, seat).some(h => h.k === 'inside' && !War.hostSeat(this.R, h));
      r.idle = needed ? 0 : r.idle + 10;
      if (r.idle <= LINGER) continue;
      for (const h of hostsAt(this.R, seat)) if (War.hostSeat(this.R, h)) War.fetchOut(this, h); // guests alone do not keep a burrow awake
      this.guard(r, () => r.apply());
      this.census(this.R.sides[r.side], r); this.saveRoom(r); this.close(r, 'asleep');
    }
    if (this.steps % 300 === 0) this.saveRealm();
  }
  saveRoom(r) { r.saved = this.steps; return this.io.save(r.id, pack(strip(r.G), this.names.to)); }
  saveRealm() { return this.io.save('realm', pack(this.R)); }
  async saveAll() { const l = [this.saveRealm()]; for (const r of this.rooms.values()) if (r.kind === 'burrow' || !r.fight.look) l.push(this.saveRoom(r)); await Promise.all(l); }
  // Open again the battles that were running when the realm was put away.
  async resume() {
    const R = this.R;
    R.nid += 1e5; // a burrow that sleeps may know numbers that were given out after the realm was last saved, so none of them may come again
    for (const s of playersOf(R)) if (R.hosts.some(h => h.side === s.id)) await this.wake(s.id); // first of all, who is still in which host
    for (const f of [...R.fights]) {
      const hosts = f.hosts.map(id => R.hosts.find(h => h.id === id)).filter(Boolean), b = await this.io.load(`f${f.id}`);
      if (b) { useWorld(this.w); const G = revive(unpack(b, this.names.from)), ok = hosts.every(h => hostUnits(G, h.id).length === countOf(h)); if (ok) { this.add(`f${f.id}`, G, { kind: 'field', fight: f }); continue; } }
      if (hosts.length > 1) this.openField(f, hosts); else { R.fights.splice(R.fights.indexOf(f), 1); for (const h of hosts) if (h.lot !== undefined || h.site !== undefined) dropHost(R, h); else h.k = 'camp'; }
    }
    for (const s of playersOf(R)) if (R.hosts.some(h => h.k === 'inside' && h.at === s.seat)) await this.wake(s.id);
    for (const s of playersOf(R)) { const r = this.burrow(s.id); if (r) this.guests(r, s); }
    for (const g of [...R.sieges]) { g.hosts = g.hosts.filter(id => R.hosts.some(h => h.id === id)); if (!g.hosts.length) War.endSiege(this, g); }
    this.teams();
  }
  // ---- the map that everybody sees ----
  entries() {
    const R = this.R, m = new Map(), land = {};
    for (const k in R.land) (land[R.land[k]] = land[R.land[k]] || []).push(Number(k));
    for (const s of Object.values(R.sides)) m.set(`s${s.id}`, { id: s.id, kind: s.kind, n: s.n, who: s.who, col: s.col, team: s.team, seat: s.seat, folk: s.folk, guard: s.guard, day: s.day, score: s.score || 0, guild: s.guild || 0, rank: s.rank || 0, help: s.help || [], share: s.share || 0, roam: s.kind === 'player' && s.born === undefined ? 1 : 0, won: s.won || 0, lost: s.lost || 0, slain: s.slain || 0, lords: s.lords || 0, dead: s.dead ? 1 : 0, awake: s.kind === 'player' && this.burrow(s.id) ? 1 : 0, land: land[s.id] || [], pts: s.pts || 0, hold: s.hold || 0, boons: s.boons || [], beasts: s.beasts || 0, power: s.power || 0, lord: s.lord, young: s.kind === 'player' && R.rules.pvp && War.shielded(R, s) ? 1 : 0, trib: s.tribute && s.tribute.until > R.t ? s.tribute.to : 0, truce: s.truce ? Object.keys(s.truce).filter(k => s.truce[k] > R.t).map(Number) : [] });
    for (const h of R.hosts) if (h.bands.length) m.set(`h${h.id}`, { id: h.id, side: h.side, n: h.n, at: h.at, from: h.from, path: h.path.slice(0, 80), due: h.due, since: h.since, k: h.k, c: countOf(h), m: Math.round(mightOfHost(h)), goal: h.goal ? h.goal.k : '', loot: h.loot ? h.loot.length : 0, bands: h.bands.map(b => [b.n, b.men.length]), hurt: menOfHost(h).filter(q => (q.blood ?? 100) < 70 || (q.wo && q.wo.length)).length, inside: h.k === 'inside' ? 1 : 0, stay: h.stay ? 1 : 0, claim: h.claim || 0, work: h.work && h.work.sq === h.at ? h.work.k : '', lot: h.lot ?? -1, pack: h.pack ? h.pack.sq : -1 });
    for (const f of R.fights) m.set(`f${f.id}`, { id: f.id, at: f.at, hosts: f.hosts, t: f.t });
    for (const s of R.sieges) m.set(`g${s.id}`, { id: s.id, side: s.side, by: s.by, at: s.at, k: s.k, due: s.due, hosts: s.hosts });
    for (const id in R.sites) { const o = R.sites[id]; if (o.side || o.pop !== this.w.sites[id].pop) m.set(`t${id}`, { id: Number(id), side: o.side, pop: o.pop }); }
    for (const g of Object.values(R.guilds)) m.set(`u${g.id}`, { id: g.id, n: g.n, lead: g.lead, open: g.open });
    m.set('age', R.age);
    m.set('slain', R.slain);
    const lots = {};
    for (const k in R.lots) { const o = R.lots[k], q = [o.f || 0, o.lv || 0, o.c || 0, o.g ? [o.g.n, o.g.s, o.g.until] : 0, ...(o.w ? [Object.fromEntries(Object.entries(o.w).map(([a, v]) => [a, Math.floor(v / POSTS[a].work * 100)]))] : [])]; if (o.g || o.f || o.lv || o.w || o.c > R.t) (lots[k >> 8] = lots[k >> 8] || {})[k] = q; }
    for (const k in lots) m.set(`l${k}`, lots[k]); // in pieces, so that one new square does not send all of them again
    if (this.end) m.set('end', this.end);
    m.set('news', R.news.filter(n => !n.side).slice(-40));
    m.set('chat', R.chat.slice(-40));
    return m;
  }
  // The world of this server will end. Everybody sees when, counted in beats, because the clock of a phone can be wrong.
  announce(p) {
    if (!p) { this.end = null; return; }
    const due = this.R.t + Math.round(p.left);
    if (!this.end || Math.abs(this.end.due - due) > 2 || this.end.why !== p.why) { this.end = { due, why: p.why, back: p.back }; this.stir = true; }
  }
  view(full) {
    const now = this.entries(), set = {}, del = [];
    if (full) { for (const [k, v] of now) set[k] = v; return { t: this.R.t, s: this.R.speed, set, del, full: 1 }; }
    for (const [k, v] of now) { const s = JSON.stringify(v); if (this.seen.get(k) !== s) { this.seen.set(k, s); set[k] = v; } }
    for (const k of this.seen.keys()) if (!now.has(k)) { this.seen.delete(k); del.push(k); }
    return { t: this.R.t, s: this.R.speed, set, del };
  }
  broadcast() { if (!this.conns.size) return; const v = { k: 'map', ...this.view(false) }; for (const c of this.conns) c.send(v); }
}

// ---- what a player may say ----
const own = (C, c, id) => C.R.hosts.find(h => h.id === id && h.side === c.side);
const TALK = {
  sync(c) { if (c.room) this.join(c, c.room.id); },
  async enter(c, { r }) {
    if (r === 'home') return (await this.join(c, `b${c.side}`)) ? { ok: 1 } : { why: 'Your burrow could not be opened. Try again.' };
    return { why: 'This place does not exist.' };
  },
  async watch(c, { at }) { // a battle, an assault, or the quiet ground under the feet of a host
    const R = this.R, me = R.sides[c.side], f = War.fightAt(R, at), here = hostsAt(R, at), friend = h => R.sides[h.side].team === me.team;
    if (!me) return { why: 'You have no burrow on this server yet. Start one first.' };
    if (f) return here.some(friend) && await this.join(c, `f${f.id}`) ? { ok: 1 } : { why: 'You can only watch a battle if you or an ally has squads there.' };
    const b = seatOf(R, at);
    if (b) {
      if (b.id === c.side) return (await this.join(c, `b${b.id}`)) ? { ok: 1 } : { why: 'Your burrow could not be opened. Try again.' };
      if (b.team !== me.team && !here.some(h => h.side === c.side && h.k === 'inside')) return { why: 'You can only look inside an enemy burrow while your squads are attacking it.' };
      if (this.burrow(b.id)) { for (const h of here) if (h.side === c.side && h.k === 'camp') War.visit(this, h, b); return (await this.join(c, `b${b.id}`)) ? { ok: 1 } : { why: 'That burrow could not be opened. Try again.' }; }
      return await this.visitSleeping(b) && await this.join(c, `l${at}`) ? { ok: 1 } : { why: 'That burrow could not be opened. Try again.' };
    }
    const mine = here.filter(h => friend(h) && h.k === 'camp');
    if (!mine.length && !((this.postsOn(at) || {}).l && R.sides[R.land[at]].team === me.team)) return { why: 'You have no squads there. Send some first.' };
    if (!this.rooms.has(`l${at}`)) this.openField({ id: `l${at}`, at, hosts: mine.map(h => h.id), t: R.t, look: 1 }, mine);
    return (await this.join(c, `l${at}`)) ? { ok: 1 } : { why: 'That place could not be opened. Try again.' };
  },
  leave(c) { this.leave(c); },
  found(c, { sq, plan, name }) {
    const R = this.R, w = this.w;
    if (R.sides[c.self] && R.sides[c.self].seat !== null) return { why: 'You already have a burrow on this server.' };
    if (!validSquare(w, sq)) return { why: 'That place is not on the map. Choose another.' };
    if (playersOf(R).length >= R.rules.cap) this.makeRoom();
    if (playersOf(R).length >= R.rules.cap) return { why: 'This server is full. Choose another server.' };
    const info = siteInfo(w, sq % w.ww, Math.floor(sq / w.ww)), bad = badPlan(plan), n = cleanName(name) || 'New Burrow';
    if (!info.ok) return { why: 'You cannot start a burrow there. Choose open land.' };
    if (bad) return { why: bad };
    const land = R.sides[R.land[sq]];
    if (playersOf(R).some(s => apart(w, s.seat, sq) < 3) || (land && land.kind === 'player')) return { why: 'Another burrow is too close. Choose a place at least 3 squares away from it.' };
    if (livingLords(R).some(s => s.seat !== null && apart(w, s.seat, sq) < 4)) return { why: 'That is too close to an enemy warlord. Choose a place at least 4 squares away.' };
    if (hostsAt(R, sq).length) return { why: 'A war party is camping there. Choose another place.' };
    const id = c.self || nid(R), old = R.sides[id] || {}, team = Guild.teamFor(R, { id, guild: old.guild });
    R.sides[id] = { ...old, id, kind: 'player', n, who: c.who || old.who || 'you', col: old.col || freshColor(R), guild: old.guild || 0, help: [], wants: [], share: 0, team, seat: sq, born: R.t, folk: 7, guard: 0, wealth: 0, day: 0, inbox: [], raided: 0, truce: {} };
    const mine = copy(plan);
    for (const q of mine.crew) { q.name = cleanName(q.name, 32); if (!q.name) delete q.name; }
    useWorld(w);
    const G = newGame(viewOf(w), siteInfo(w, sq % w.ww, Math.floor(sq / w.ww)), mine, n, { id: `${R.id}-${id}-${R.t}`, realm: { id: R.id, side: id, team, burrow: 1 }, sides: this.sidesFor([...Object.keys(R.sides)]) });
    Claim.give(this, sq, id);
    for (const q of around(w, sq)) if (R.land[q] === undefined && !siteOn(R, w, q) && Claim.freeRing(this, q)) Claim.give(this, q, id);
    const r = this.add(`b${id}`, G, { kind: 'burrow', side: id });
    r.saved = -1e9;
    if (R.slain.length) r.order(0, '_slain', { ids: [...R.slain] });
    this.refresh(R.sides[id]); R.sides[id].score = this.score(R.sides[id]);
    this.known(c, id);
    tell(R, `${n} is a new burrow in ${info.region}.`, 1);
    this.broadcast(); // the player must know their burrow on the map before the answer comes
    return { ok: 1, side: id };
  },
  raise(c, { squads, name }) {
    const R = this.R, r = this.burrow(c.side), s = R.sides[c.side];
    if (!r) return { why: 'Your burrow is still loading. Try again in a moment.' };
    if (!Array.isArray(squads) || !squads.length || squads.length > 12 || !squads.every(Number.isInteger)) return { why: 'Choose at least one squad.' };
    if (partiesOf(R, c.side).length >= hostLimit(R, s)) return { why: `You already have ${hostLimit(R, s)} war parties out, and that is the limit. Bring one home first.` };
    if (r.G.assault || r.G.raid) return { why: 'Nobody can leave while enemies are inside your burrow. Defeat them first.' };
    if (War.siegeOf(R, c.side)) return { why: 'Nobody can leave while enemies are outside your gate.' };
    const first = r.G.squads.find(q => q.id === squads[0]);
    const h = addHost(R, c.side, s.seat, cleanName(name) || (first ? first.n : 'War party'), [], { k: 'mustering' });
    r.mustering = r.mustering || new Map();
    return new Promise(done => { r.mustering.set(h.id, done); r.order(0, '_muster', { host: h.id, squads }); });
  },
  async march(c, { h, to, goal }) {
    const R = this.R, o = own(this, c, h);
    if (!o || o.k === 'mustering' || o.k === 'home') return { why: 'This war party cannot leave now.' };
    const guests = War.hostSeat(R, o);
    if (War.busy(o) && !guests) return { why: 'They are in a battle. Go to the battle and tap Retreat first.' };
    if (!validSquare(this.w, to)) return { why: 'That place is not on the map. Choose another.' };
    let k = 'go';
    const town = siteOn(R, this.w, to), b = seatOf(R, to);
    if (goal === 'storm') { if (!town || !War.canStorm(this, c.side, town)) return { why: 'You cannot attack this place. Only hostile towns can be attacked.' }; k = 'storm'; }
    if (goal === 'siege') { const why = b ? War.whyNoSiege(this, c.side, b) : 'There is no burrow there to attack.'; if (why) return { why }; k = 'siege'; }
    if (b && b.id === c.side) k = 'home';
    if (goal === 'claim') {
      const why = await this.supply(c, o, to);
      if (why) return { why };
      k = 'claim';
    }
    if (War.hostSeat(R, o)) War.fetchOut(this, o); else this.shutLook(o.at);
    return War.march(this, o, to, { k, to }) ? { ok: 1 } : { why: 'They cannot get there. Choose another place.' };
  },
  async claim(c, { h }) { // a war party that already camps on the land that it wants
    const o = own(this, c, h);
    if (!o || o.k !== 'camp') return { why: 'This war party must camp on the land first.' };
    const why = await this.supply(c, o, o.at) || (o.k === 'camp' ? Claim.tryClaim(this, o) : 'This war party must camp on the land first.');
    return why ? { why } : { ok: 1 };
  },
  async post(c, { h, what }) { // a war party builds on the land under its feet. The goods come from the burrow
    const o = own(this, c, h), why = Claim.whyNoPost(this, o, what);
    if (why) return { why };
    const sq = o.at;
    if (Claim.begun(this, sq, what)) { Claim.post(this, o, what); return { ok: 1 }; }
    if (this.packing.has(o.id)) return { why: 'They are still packing. Try again in a moment.' };
    if (!this.burrow(c.side)) return { why: 'Your burrow is still loading. Try again in a moment.' };
    this.packing.add(o.id);
    const l = await this.pay(c.side, POSTS[what].need);
    this.packing.delete(o.id);
    if (!l) return { why: `You need ${needWord(POSTS[what].need)} in your burrow for this.` };
    const gone = !this.R.hosts.includes(o) || o.at !== sq, late = gone ? 'Your war party is not there any more.' : Claim.whyNoPost(this, o, what);
    if (late || Claim.begun(this, sq, what)) this.goods(c.side, l, 'These supplies were not used'); // or a friend was faster
    if (late) return { why: late };
    Claim.post(this, o, what);
    return { ok: 1 };
  },
  release(c, { sq }) {
    const why = c.self === c.side ? Claim.whyKeep(this, c.side, sq) : 'Only the owner of the burrow can give up land.';
    if (why) return { why };
    Claim.loose(this, sq); this.refresh(this.R.sides[c.side]);
    return { ok: 1 };
  },
  halt(c, { h }) { const o = own(this, c, h); if (o) War.halt(this, o); return o ? { ok: 1 } : { why: 'This war party does not exist any more.' }; },
  // At the burrow of a friend: go in again after a retreat, or stand guard outside.
  visit(c, { h, out }) {
    const o = own(this, c, h), t = o && seatOf(this.R, o.at);
    if (!o || !War.isFriend(this.R, o, t) || !(o.k === 'camp' || o.k === 'inside')) return { why: 'This war party is not at the burrow of a friend.' };
    if (!out) { o.stay = 0; o.full = 0; if (o.k === 'camp') War.visit(this, o, t); return { ok: 1 }; }
    if (o.k === 'inside') War.fetchOut(this, o); else this.shutLook(o.at);
    o.stay = 1;
    return { ok: 1 };
  },
  // The owner of a burrow sends guests out of the door.
  sendout(c, { h }) {
    const o = this.R.hosts.find(q => q.id === h), t = o && War.hostSeat(this.R, o);
    if (!t || t.id !== c.side) return { why: 'They are not visiting you.' };
    War.fetchOut(this, o); o.stay = 1;
    this.note(o.side, `${t.n} asked ${o.n} to wait outside.`);
    return { ok: 1 };
  },
  gift(c, { h }) { // what a war party carries can go to the friend whom they visit
    const o = own(this, c, h), t = o && seatOf(this.R, o.at);
    if (!o || !War.isFriend(this.R, o, t) || !(o.k === 'camp' || o.k === 'inside')) return { why: 'This war party is not at the burrow of a friend.' };
    if (!o.loot || !o.loot.length) return { why: 'They carry no loot.' };
    this.goods(t.id, o.loot, `A gift from ${this.R.sides[c.side].n}`);
    o.loot = [];
    return { ok: 1 };
  },
  squads(c) { // who is at home and could be sent out, for the page that sends them
    const r = this.burrow(c.side);
    if (!r) return { why: 'Your burrow is still loading. Try again in a moment.' };
    return { ok: 1, l: peek(r.G, () => r.G.squads.map(s => { const all = menOf(r.G, s).filter(u => !u.child), m = all.filter(u => ready(r.G, u)); return { id: s.id, n: s.n, men: m.length, all: all.length, armed: m.filter(u => u.eq.weapon).length, m: m.reduce((n, u) => n + mightOf(recordOf(r.G, u)), 0) }; })), stock: peek(r.G, () => stockFor(r.G)) };
  },
  merge(c, { a, b }) {
    const p = own(this, c, a), q = own(this, c, b);
    if (!p || !q || p === q || p.at !== q.at || p.k !== 'camp' || q.k !== 'camp') return { why: 'Both war parties must camp at the same place. Bring them together first.' };
    const r = this.burrow(c.side);
    if (!r) return { why: 'Your burrow is still loading. Try again in a moment.' };
    this.shutLook(p.at, 'Your war parties merged.');
    p.bands.push(...q.bands); if (q.loot) p.loot = [...(p.loot || []), ...q.loot];
    r.order(0, '_merge', { a: p.id, b: q.id });
    dropHost(this.R, q);
    return { ok: 1 };
  },
  ...Guild.TALK,
  chat(c, { t, g }) {
    const R = this.R, s = R.sides[c.self], txt = (typeof t === 'string' ? t : '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200);
    if (!txt || this.steps - c.chatAt < 15) return { why: 'Wait a moment before you send another message.' };
    c.chatAt = this.steps;
    if (g) return Guild.say(this, c, txt);
    R.chat.push({ id: nid(R), t: R.t, who: s ? s.n : c.who || 'A traveller', by: c.self, col: s ? s.col : '#ccc', txt });
    if (R.chat.length > 80) R.chat.shift();
    this.broadcast();
    return { ok: 1 };
  },
  rename(c, { h, name }) { const o = own(this, c, h), n = cleanName(name); if (o && n) o.n = n; return { ok: 1 }; },
};
Core.prototype.teams = function teams() { for (const s of playersOf(this.R)) this.sys(s.id, '_realm', { set: { team: s.team } }); for (const r of this.rooms.values()) r.order(0, '_sides', { sides: this.sidesFor(Object.keys(this.R.sides)) }); };
export function badPlan(p) {
  const table = (o, T, most) => o && typeof o === 'object' && Object.entries(o).every(([k, v]) => Object.hasOwn(T, k) && Number.isInteger(v) && v >= 0 && v <= most);
  if (!p || !table(p.goods, GOODS, 60) || !table(p.beasts, BEASTS, 20) || !Array.isArray(p.crew) || p.crew.length !== 7) return 'Something is wrong with your starting supplies. Go back and choose them again.';
  for (const c of p.crew) if (!c || !table(c.sk, SKILLS, 5) || (c.peo && c.peo !== 'mole') || (c.name && typeof c.name !== 'string') || Object.values(c.sk).reduce((a, n) => a + n, 0) > 12) return 'Something is wrong with the skills of one of your moles. Change them and try again.';
  return spent(p) > POINTS ? 'You spent too many points. Remove some goods, animals or skills.' : '';
}
