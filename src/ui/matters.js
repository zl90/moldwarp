// Notices: the few matters that wait for the player. A toast goes away by itself, but a notice stays until the player closes it or opens it.
// This file works out what they are, and knows nothing of the page. notices.js shows them.
import { TPD, ITEMS } from '../data.js';
import { OFFICES } from '../sim/life.js';
import { needsCare } from '../sim/body.js';

// ---------- what counts as important ----------
// Events of the news that can cost lives or the burrow. Everything else in the news is only a toast.
const EVENTS = [
  [/^The monster .* is (attacking|climbing up)/, 'claw'], [/^A moon-beast is attacking/, 'claw'], [/turned into a moon-beast/, 'claw'], [/got up and is attacking/, 'claw'], [/^You dug too much heartsilver/, 'claw'], [/^You broke into a huge cave/, 'claw'],
  [/kidnapped .* and got away/, 'boot'], [/^The ghost of/, 'mask'], [/lost control and is attacking/, 'fist'], [/could not make their treasure, and/, 'candle'],
  [/left behind legendary loot/, 'crown'], [/a relic that was lost long ago/, 'crown'],
  [/cannot reach the others/, 'boot'], [/^Food is almost gone/, 'leaf'], [/^Part of the burrow collapsed/, 'ruin'],
];
const signFor = e => { const q = e.lvl > 1 && EVENTS.find(([re]) => re.test(e.txt)); return q ? q[1] : ''; };
const firstPart = s => (/^.*?[.!?](?= |$)/.exec(s) || [s])[0].replace(/\.$/, '');

function request(G, p) {
  const a = { k: `p${p.id}`, sign: 'hand', lvl: 1, txt: firstPart(p.n), go: ['fopen', { k: 'ask' }] };
  if (p.k === 'tribute') return { ...a, sign: 'crown', lvl: 2, txt: `${G.lord.n} wants tribute`, go: ['tlord'] };
  if (p.k === 'join') { const u = G.unitById.get(p.who); if (!u || u.gone) return { ...a, lvl: 0, txt: `${u ? u.name : 'The visitor'} left without an answer` }; }
  return a;
}
function fromBurrow(G, word) { // word: names what somebody needs
  const l = G.petitions.map(p => request(G, p)), c = G.caravan, L = G.lord;
  if (L && L.plan === 'march') l.push({ k: `m${L.next}`, sign: 'flag', lvl: 2, txt: `${L.n} is coming to attack`, go: ['tlord'] });
  if (c && c.here && !c.leaving) l.push({ k: `c${c.leave}`, sign: 'coin', lvl: 1, txt: 'Traders are here', go: ['trade'], over: 'The traders have left' });
  if (G.raid) { const u = G.units.find(q => q.raid && !q.gone); l.push({ k: `r${G.raid.t}`, sign: 'sword', lvl: 2, txt: 'Raiders are attacking', go: u ? ['goto', { k: u.i }] : ['news'], over: 'The attack is over' }); }
  for (const m of G.mandates) l.push({ k: `n${m.by}${m.end}`, sign: 'crown', lvl: 1, txt: `The ${OFFICES[m.by].n} wants ${m.n} new ${ITEMS[m.t].n}${m.n > 1 ? 's' : ''}`, go: ['law'], over: `The ${OFFICES[m.by].n} did not get what they wanted`, end: m.end });
  for (const u of G.units) {
    if (u.k !== 'mole' || u.gone) continue;
    if (u.hum && u.hum.lack) l.push({ k: `h${u.id}.${u.hum.end}`, sign: 'bulb', lvl: 1, txt: `${u.name} needs ${/^an? /.test(u.hum.lack) ? u.hum.lack : word([u.hum.lack])} for a treasure`, go: ['unit', { k: u.id }] });
    if (!u.wo.length || !needsCare(u)) continue;
    const bad = u.wo.find(w => w.inf > 20), health = ['fopen', { k: 'health' }];
    if (u.lack) l.push({ k: `w${u.id}.${u.lack}`, sign: 'heart', lvl: 2, txt: `${u.name} needs ${word([u.lack])} for a wound`, many: n => `${n} hurt moles need ${ITEMS[u.lack].n}${u.lack === 'thread' ? '' : 's'}`, group: `w${u.lack}`, go: health });
    else if (bad) l.push({ k: `i${u.id}.${bad.t}`, sign: 'heart', lvl: 2, txt: `${u.name} has an infected wound`, many: n => `${n} moles have infected wounds`, group: 'i', go: health });
  }
  return l;
}
function fromGuild(L) {
  const c = L && L.club, l = [];
  if (!c) return l;
  const who = id => (L.sideOf(id) || {}).who, add = (k, txt, tab) => l.push({ k, sign: 'house', lvl: 1, txt, go: ['g_tab', { k: tab }] });
  for (const id of c.g ? c.g.asks : []) if (who(id)) add(`ga${id}`, `${who(id)} asks to join your guild`, 'mine');
  for (const id of c.wants) if (who(id)) add(`gw${id}`, `${who(id)} asks to build in your burrow`, 'share');
  for (const id of c.calls) { const g = L.map.get(`u${id}`); if (g) add(`gc${id}`, `${g.n} invites you to join`, 'mine'); }
  return l;
}
// What happened once: it is noted when it happens, and it stays after the news has forgotten it.
function fromNews(G, since) {
  const l = [];
  for (const e of G.log) { const sign = e.t >= since && signFor(e); if (sign) l.push({ k: `e${e.t}.${e.txt}`, sign, lvl: sign === 'crown' ? 1 : 2, txt: firstPart(e.txt), go: e.i >= 0 ? ['goto', { k: e.i }] : ['news'], once: 1 }); }
  for (const d of G.dead) if (d.t >= since) l.push({ k: `d${d.id}`, sign: 'grave', lvl: 2, txt: `${d.n} ${d.how}`, group: 'd', go: ['fopen', { k: 'dead' }], once: 1 });
  return l;
}
const MANY = { d: n => `${n} moles died` };

// ---------- the memory ----------
// box: { seen: the last tick that was read, gone: what the player closed, kept: what is open }
export const newBox = G => ({ seen: Math.max(0, G.tick - TPD), gone: [], kept: {} });
export function gather(box, G, link, word) { // brings the box up to date, and returns the keys that are new
  if (G.tick < box.seen) Object.assign(box, newBox(G)); // an older world was put back
  const now = [...fromBurrow(G, word), ...fromGuild(link), ...fromNews(G, box.seen)], live = new Set(now.map(a => a.k)), gone = new Set(box.gone), fresh = [];
  for (const [k, a] of Object.entries(box.kept)) {
    if (live.has(k) || a.once) continue;
    if (a.over && (!a.end || G.tick >= a.end)) box.kept[k] = { k, sign: a.sign, lvl: 0, txt: a.over, go: a.go[0] === 'goto' ? ['news'] : a.go, once: 1 };
    else delete box.kept[k]; // it was answered or solved
  }
  for (const a of now) { if (gone.has(a.k)) continue; if (!box.kept[a.k]) fresh.push(a.k); box.kept[a.k] = a; }
  box.gone = box.gone.filter(k => live.has(k));
  box.seen = G.tick;
  return fresh;
}
export function listOf(box) { // one row for each matter: several deaths are one row
  const rows = new Map();
  for (const a of Object.values(box.kept)) { const id = a.group || a.k, r = rows.get(id); if (r) { r.keys.push(a.k); r.last = a; } else rows.set(id, { id, keys: [a.k], last: a }); }
  return [...rows.values()].map(({ id, keys, last: a }) => {
    const many = a.many || MANY[a.group];
    return { id, keys, sign: a.sign, lvl: a.lvl, go: a.go, txt: keys.length > 1 && many ? many(keys.length) : a.txt };
  }).sort((a, b) => b.lvl - a.lvl);
}
export function drop(box, keys) { for (const k of keys) { delete box.kept[k]; box.gone.push(k); } }
