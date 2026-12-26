// Guilds: players who stand together. Members never fight each other, talk among themselves, and may look into each other's burrows.
// The owner of a burrow decides which members may also build in it. A member needs no burrow of their own for that.
// A person is a side of the realm (`c.self`). The burrow that they run at the moment is `c.side`, their own or that of a friend.
import { freshColor, nid, tell } from './state.js';
import { part } from './war.js';
import { cleanName } from './names.js';

export const SIZE = 12;
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', KEEP = 60, OPEN_ASKS = 20;
const newCode = () => [...globalThis.crypto.getRandomValues(new Uint8Array(8))].map(b => LETTERS[b % LETTERS.length]).join(''); // the dice of the realm can be foreseen, so they must not make a secret
const drop = (l, x) => (l || []).filter(q => q !== x);
export const guildOf = (R, side) => (R.sides[side] && R.guilds[R.sides[side].guild]) || null;
export const membersOf = (R, id) => Object.values(R.sides).filter(s => s.guild === id).sort((a, b) => a.joined - b.joined || a.id - b.id);
export const teamFor = (R, s) => { if (!R.rules.pvp) return 'free'; return s.guild ? `g${s.guild}` : `p${s.id}`; };
export const together = (R, a, b) => !!guildOf(R, a) && guildOf(R, a) === guildOf(R, b);
export function mayBuild(R, self, side) { // may this person run that burrow?
  const s = R.sides[side];
  if (self === side) return true;
  return !!s && s.seat !== null && together(R, self, side) && (!!s.share || (s.help || []).includes(self));
}
// Realms from before the guilds had pacts. Each pact of several burrows becomes a guild.
export function upgrade(R) {
  if (R.guilds) return;
  R.guilds = {}; R.pacts = []; R.rules.guild = R.rules.guild || SIZE;
  const pacts = new Map();
  for (const s of Object.values(R.sides)) if (s.kind === 'player') { s.guild = 0; if (s.seat !== null && R.rules.pvp) pacts.set(s.team, [...(pacts.get(s.team) || []), s]); }
  for (const l of pacts.values()) if (l.length > 1) { const g = create(R, l[0], `The pact of ${l[0].n}`.slice(0, 28).trim()); for (const s of l) Object.assign(s, { guild: g.id, rank: 0, joined: R.t }); }
  for (const s of Object.values(R.sides)) if (s.kind === 'player') s.team = teamFor(R, s);
}
function create(R, s, n) {
  const g = { id: nid(R), n, lead: s.id, code: newCode(), open: 0, asks: [], calls: [], chat: [], t: R.t };
  R.guilds[g.id] = g;
  return g;
}
// Somebody without a burrow becomes known to the realm when they first deal with others.
export function person(C, c) {
  const R = C.R;
  if (R.sides[c.self]) return R.sides[c.self];
  const id = nid(R), n = cleanName(c.who) || 'A traveler';
  const s = R.sides[id] = { id, kind: 'player', n, who: n, col: freshColor(R), seat: null, folk: 0, guard: 0, wealth: 0, day: 0, seen: R.t, inbox: [], truce: {}, guild: 0 };
  s.team = teamFor(R, s);
  C.known(c, id);
  return s;
}
function join(C, s, g, word = 'joined') {
  const R = C.R;
  if (membersOf(R, g.id).length >= R.rules.guild) return { why: `${g.n} is full. A guild holds ${R.rules.guild} players at most.` };
  s.guild = g.id; s.rank = 0; s.joined = R.t; s.team = teamFor(R, s);
  for (const o of Object.values(R.guilds)) { o.asks = drop(o.asks, s.id); o.calls = drop(o.calls, s.id); }
  C.teams(); part(C, s.id);
  tell(R, `${s.n} ${word} ${g.n}.`, 1);
  C.fellows(g.id, `${s.who} joined our guild.`, s.id);
  return { ok: 1 };
}
export function leave(C, s, how = 'left') {
  const R = C.R, g = R.guilds[s.guild];
  if (!g) return;
  const rest = membersOf(R, g.id).filter(q => q !== s);
  s.guild = 0; s.rank = 0; s.team = teamFor(R, s); s.help = []; s.wants = [];
  for (const q of rest) { q.help = drop(q.help, s.id); q.wants = drop(q.wants, s.id); }
  tell(R, `${s.n} ${how} ${g.n}.`, 1);
  if (!rest.length) delete R.guilds[g.id];
  else if (g.lead === s.id) { const q = rest.find(p => p.rank) || rest[0]; g.lead = q.id; q.rank = 0; C.fellows(g.id, `${q.who} leads our guild now.`); }
  C.teams(); part(C, s.id);
}
const chief = (g, s) => g.lead === s.id, officer = (g, s) => chief(g, s) || !!s.rank;
const NO = { why: 'Your rank in the guild does not allow that.' }, GONE = { why: 'That is no longer possible.' };
const mateOf = (R, s, to) => { const q = Number.isInteger(to) ? R.sides[to] : null; return q && q !== s && s.guild && q.guild === s.guild ? q : null; };

// ---- what a player may do ----
const ACTS = {
  make(C, s, g, { name }) {
    const n = cleanName(name);
    if (g) return { why: 'Leave your guild first.' };
    if (n.length < 3) return { why: 'The name of a guild has 3 letters or more.' };
    if (Object.values(C.R.guilds).some(q => q.n.toLowerCase() === n.toLowerCase())) return { why: 'Another guild has that name.' };
    const o = create(C.R, s, n), r = join(C, s, o, 'founded');
    return { ...r, guild: o.id };
  },
  join(C, s, g, { g: id }) { // walk in through an open door, follow an invitation, or knock
    const o = Number.isInteger(id) ? C.R.guilds[id] : null;
    if (!o) return GONE;
    if (g) return { why: 'Leave your guild first.' };
    if (o.open || o.calls.includes(s.id)) return join(C, s, o);
    if (o.asks.includes(s.id)) return { ok: 1, asked: 1 };
    if (o.asks.length >= OPEN_ASKS) return { why: 'Too many players wait at the door of this guild.' };
    o.asks.push(s.id);
    for (const q of membersOf(C.R, o.id)) if (officer(o, q)) C.tellPerson(q.id, { k: 'note', txt: `${s.who} asks to join our guild. Tap here to answer.`, lvl: 1, page: 'guild' });
    return { ok: 1, asked: 1 };
  },
  code(C, s, g, { code }) {
    const t = typeof code === 'string' ? code.toUpperCase().replace(/[^A-Z0-9]/g, '') : '', o = t.length === 8 ? Object.values(C.R.guilds).find(q => q.code === t) : null;
    if (!o) return { why: 'No guild has this code.' };
    if (g === o) return { ok: 1 };
    return g ? { why: 'Leave your guild first.' } : join(C, s, o);
  },
  refuse(C, s, g, { g: id }) { const o = Number.isInteger(id) ? C.R.guilds[id] : null; if (o) { o.calls = drop(o.calls, s.id); o.asks = drop(o.asks, s.id); } return { ok: 1 }; },
  leave(C, s, g) { if (!g) return GONE; leave(C, s); return { ok: 1 }; },
  invite(C, s, g, { to }) {
    const q = Number.isInteger(to) ? C.R.sides[to] : null;
    if (!g || !officer(g, s)) return NO;
    if (!q || q.kind !== 'player') return GONE;
    if (q.guild) return { why: 'That player is in a guild already.' };
    if (g.asks.includes(q.id)) return join(C, q, g);
    if (g.calls.length >= OPEN_ASKS * 2) return { why: 'Too many invitations wait for an answer.' };
    if (!g.calls.includes(q.id)) { g.calls.push(q.id); C.tellPerson(q.id, { k: 'note', txt: `${s.who} invites you to join ${g.n}. Tap here to answer.`, lvl: 1, page: 'guild' }); }
    return { ok: 1 };
  },
  let(C, s, g, { to }) { const q = Number.isInteger(to) ? C.R.sides[to] : null; if (!g || !officer(g, s)) return NO; return q && !q.guild && g.asks.includes(q.id) ? join(C, q, g) : GONE; },
  deny(C, s, g, { to }) { if (!g || !officer(g, s)) return NO; g.asks = drop(g.asks, to); g.calls = drop(g.calls, to); return { ok: 1 }; },
  kick(C, s, g, { to }) {
    const q = mateOf(C.R, s, to);
    if (!q) return GONE;
    if (chief(g, q) || !officer(g, s) || (q.rank && !chief(g, s))) return NO;
    leave(C, q, 'was sent away from');
    C.tellPerson(q.id, { k: 'note', txt: `You are no longer in ${g.n}.`, lvl: 2 });
    return { ok: 1 };
  },
  rank(C, s, g, { to, v }) { // 0 member, 1 captain, 2 leader
    const q = mateOf(C.R, s, to);
    if (!q) return GONE;
    if (!chief(g, s) || ![0, 1, 2].includes(v)) return NO;
    if (v === 2) { g.lead = q.id; q.rank = 0; s.rank = 1; C.fellows(g.id, `${q.who} leads our guild now.`); } else { q.rank = v; C.tellPerson(q.id, { k: 'note', txt: v ? `You are a captain of ${g.n} now. You may invite players.` : `You are no longer a captain of ${g.n}.`, lvl: 1, page: 'guild' }); }
    return { ok: 1 };
  },
  set(C, s, g, { open, fresh, name }) {
    if (!g || !chief(g, s)) return NO;
    if (name !== undefined) { const n = cleanName(name); if (n.length < 3 || Object.values(C.R.guilds).some(q => q !== g && q.n.toLowerCase() === n.toLowerCase())) return { why: 'Choose another name.' }; g.n = n; }
    if (open !== undefined) g.open = open ? 1 : 0;
    if (fresh) g.code = newCode();
    return { ok: 1 };
  },
};
// The right to build in the burrow of a friend.
const HELP = {
  ask(C, s, { to }) {
    const q = mateOf(C.R, s, to);
    if (!q || q.seat === null) return GONE;
    if (mayBuild(C.R, s.id, q.id)) return { ok: 1, may: 1 };
    if (!(q.wants || []).includes(s.id)) { q.wants = [...(q.wants || []), s.id]; C.tellPerson(q.id, { k: 'note', txt: `${s.who} asks to build with you in ${q.n}. Tap here to answer.`, lvl: 1, page: 'share' }); }
    return { ok: 1 };
  },
  let(C, s, { to }) {
    const q = mateOf(C.R, s, to);
    if (!q || s.seat === null) return GONE;
    s.wants = drop(s.wants, q.id);
    if (!(s.help || []).includes(q.id)) { s.help = [...(s.help || []), q.id]; C.tellPerson(q.id, { k: 'note', txt: `${s.who} lets you build in ${s.n}. Tap here to go there.`, lvl: 1, play: s.id }); }
    return { ok: 1 };
  },
  stop(C, s, { to }) { s.help = drop(s.help, to); s.wants = drop(s.wants, to); return { ok: 1 }; },
  all(C, s, { v }) { if (s.seat === null || !s.guild) return GONE; s.share = v ? 1 : 0; if (v) s.wants = []; return { ok: 1 }; },
};
const actOf = (list, k) => (typeof k === 'string' && Object.hasOwn(list, k) ? list[k] : null);
export const TALK = {
  guild(c, m) {
    if (this.R.rules.solo) return { why: 'You are alone in this realm.' };
    const fn = actOf(ACTS, m.act);
    if (!fn) return GONE;
    const s = person(this, c), r = fn(this, s, guildOf(this.R, s.id), m);
    this.clubStir = true; this.roles();
    if (!r.why) this.broadcast(); // the page draws the answer from the map, so the map comes first
    return r;
  },
  help(c, m) {
    const s = this.R.sides[c.self], fn = actOf(HELP, m.act);
    if (!s || !fn) return GONE;
    const r = fn(this, s, m);
    this.clubStir = true; this.roles();
    if (!r.why) this.broadcast();
    return r;
  },
  play(c, { side }) { // run another burrow, or your own again
    if (!Number.isInteger(side) || !mayBuild(this.R, c.self, side)) return { why: 'You may not build in this burrow.' };
    if (c.side !== side) this.role(c, side);
    if (side) this.wake(side);
    return { ok: 1 };
  },
};
export function say(C, c, txt) {
  const g = guildOf(C.R, c.self), s = C.R.sides[c.self];
  if (!g) return { why: 'You are in no guild.' };
  g.chat.push({ id: nid(C.R), t: C.R.t, who: s.who, by: s.id, col: s.col, txt });
  g.chat = g.chat.slice(-KEEP);
  C.clubStir = true;
  return { ok: 1 };
}
// What only this person may know.
export function clubOf(R, self) {
  const s = R.sides[self], g = guildOf(R, self);
  if (!s) return null;
  return { k: 'club', g: g ? { id: g.id, code: officer(g, s) ? g.code : '', asks: officer(g, s) ? g.asks : [], calls: officer(g, s) ? g.calls : [], chat: g.chat.slice(-40) } : null, calls: Object.values(R.guilds).filter(q => q.calls.includes(self)).map(q => q.id), asked: Object.values(R.guilds).filter(q => q.asks.includes(self)).map(q => q.id), wants: s.wants || [], asking: Object.values(R.sides).filter(q => (q.wants || []).includes(self)).map(q => q.id) };
}
