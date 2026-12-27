// Small parts of the world history: who did what, plain words for things, pictures, and rows of events.
import { getRef, ageName, an, liveSites, duty } from '../world/history.js';
import { MARK } from '../world/lands.js';
import { PEOPLES } from '../world/peoples.js';
import { BIOMES } from '../data/biomes.js';
import { skinOf, hasView } from '../art/tales.js';
import { esc, cap, btn } from './dom.js';
import { ic } from './glyphs.js';
import { pic } from './icons.js';

export const T = { w: null };

// Text of an event with a link for each name. A figure who is named again in the same event is called by the first name only.
export function rich(w, t, low) {
  const met = new Map();
  let s = '', p = 0;
  for (const m of t.matchAll(/\{(\w\d+)\}/g)) {
    const first = met.get(m[1]);
    if (first) { s += esc(t.slice(p, m.index) + first); p = m.index + m[0].length; continue; }
    const o = getRef(w, m[1]), n = o ? o.n : '???';
    s += esc(t.slice(p, m.index)) + `<a class="ref" role="link" tabindex="0" data-a="ref" data-k="${m[1]}">${esc((m.index === 0 && !low) || /[.?!] $/.test(t.slice(0, m.index)) ? cap(n) : n)}</a>`;
    if (m[1][0] === 'f') { const f = n.split(' ')[0]; met.set(m[1], [...met.values()].includes(f) ? n : f); }
    p = m.index + m[0].length;
  }
  return s + esc(t.slice(p));
}
export const ref = (k, id) => (id === null || id === undefined ? 'unknown' : rich(T.w, `{${k}${id}}`, true));
export const Ref = (k, id) => rich(T.w, `{${k}${id}}`);
export function refs(k, ids, most = 10) {
  const l = ids.slice(0, most).map(i => ref(k, i));
  if (ids.length > most) l.push(`${num(ids.length - most)} more`);
  return l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;
}
export const count = (n, a, many = `${a}s`) => `${n ? num(n) : 'no'} ${n === 1 ? a : many}`;
export const num = n => n.toLocaleString('en');
export function span(o) {
  if (o.end === o.start) return `Year ${o.start}`;
  return o.end === null || o.end === undefined ? `Since year ${o.start}` : `Years ${o.start} to ${o.end}`;
}

// ---------- what belongs to whom, worked out once for each world ----------
const KNOWN = new WeakMap();
export function index() {
  const w = T.w;
  let x = KNOWN.get(w);
  if (x && x.n === w.events.length) return x;
  x = { n: w.events.length, ev: new Map(), slew: new Map(), made: new Map(), wrote: new Map(), sang: new Map(), fought: new Map(), led: new Map(), gang: new Map(), war: new Map(), horde: new Map(), home: new Map() };
  const put = (m, k, v) => { if (k === null || k === undefined) return; if (m.has(k)) m.get(k).push(v); else m.set(k, [v]); };
  for (const e of w.events) for (const k of new Set([...e.t.matchAll(/\{(\w\d+)\}/g)].map(m => m[1]))) put(x.ev, k, e);
  for (const b of w.beasts) put(x.slew, b.slayer, b);
  for (const a of w.relics) put(x.made, a.maker, a);
  for (const b of w.books) put(x.wrote, b.by, b);
  for (const a of w.arts) put(x.sang, a.by, a);
  for (const h of w.hordes) put(x.led, h.leader, h);
  for (const m of w.bands) put(x.gang, m.leader, m);
  for (const f of w.figs) put(x.home, f.site, f);
  for (const b of w.battles || []) { put(x.war, b.war, b); put(x.horde, b.horde, b); for (const f of new Set([b.ga, b.gb, ...(b.who || [])])) put(x.fought, f, b); }
  KNOWN.set(w, x);
  return x;
}
export const of = (m, id) => index()[m].get(id) || [];

// ---------- plain words ----------
const PLACE = { burrow: 'mole burrow', 'hedge-town': 'hedgehog town', 'river-port': 'water vole port', 'bog-hall': 'toad town', drey: 'squirrel town', hall: 'mouse town', holt: 'otter town', sett: 'badger town', den: 'weasel den', camp: 'fox camp', warrens: 'rat town', spire: 'tower of the walking dead' };
export const placeKind = s => PLACE[s.kind] || s.kind;
export const CURSE = { bloodless: 'vampire', moonbitten: 'moon-beast', hollow: 'undead' };
export const squares = n => count(n, 'map square');
export const isLeader = f => f.dead === null && f.civ !== null && T.w.civs[f.civ].alive && T.w.civs[f.civ].leader === f.id;
const JOBS = { commoner: 'citizen', champion: 'fighter', 'warlord of the horde': 'horde leader' };
export const roleOf = f => JOBS[f.role] || duty(f);
export const one = f => PEOPLES[f.p].one;
export function lived(f) {
  if (f.dead === null) return `${f.curse === 'hollow' ? 'Undead' : 'Alive'}, aged ${T.w.year - f.born}`;
  return `Died in year ${f.dead}, aged ${f.dead - f.born}`;
}
const foldName = l => (l.length > 1 ? `${l[0].n} and ${count(l.length - 1, 'other')}` : l[0].n);
// The one thing that a figure is remembered for.
export function deed(f) {
  const slew = of('slew', f.id).slice().sort((a, b) => (b.rank === 'dread') - (a.rank === 'dread')), led = of('led', f.id), made = of('made', f.id), gang = of('gang', f.id);
  if (slew.length) return `Killed the monster ${foldName(slew)}`;
  if (led.length) return `Led ${led[0].n}`;
  if (f.curse) return `${cap(CURSE[f.curse])}, ${count(f.kills, 'victim')}`;
  if (isLeader(f)) return `Leads ${T.w.civs[f.civ].n}`;
  if (f.kills > 4) return `Killed ${f.kills} in fights`;
  if (f.saint) return 'Honoured as a saint';
  if (gang.length) return `Led the outlaws called ${gang[0].n}`;
  if (made.length) return `Made ${foldName(made)}`;
  return cap(roleOf(f));
}
export function fameOf(f) {
  let n = (f.fame || 0) * 4 + Math.min(60, f.kills) + (f.saint ? 8 : 0) + (f.called ? 6 : 0) + of('led', f.id).length * 20 + of('made', f.id).length * 3;
  for (const b of of('slew', f.id)) n += b.rank === 'dread' ? 40 : 8;
  return n;
}
export const danger = b => (b.rank === 'dread' ? 3 : 1) + (b.power !== 'none' && b.power ? 1 : 0) + (b.kills > 60 ? 1 : 0);
export const POWER = { fire: 'Breathes fire', dust: 'Breathes choking dust', web: 'Traps its prey in webs', frost: 'Breathes frost' };
export const emptied = a => (T.w.beasts[a.beast].alive ? '' : 'empty ');
export function whereIs(a) { // a short answer without links, for a card
  const w = T.w;
  if (a.state === 'held at') return `Kept in ${w.sites[a.at].n}`;
  if (a.state === 'stolen by') return `Stolen by ${w.bands[a.band].n}`;
  if (a.state === 'hoarded by') return `In the ${emptied(a)}lair of ${w.beasts[a.beast].n}`;
  return a.state === 'hidden' ? 'Hidden, with a riddle' : 'Lost';
}
export function siteLine(s) {
  if (s.player && s.ruin === null) return 'Your burrow';
  if (s.kind === 'spire') return s.ruin === null ? `Tower with ${count(s.husks, 'walking dead', 'walking dead')}` : `Fallen tower, ${s.how}`;
  return s.pop > 0 ? `${cap(placeKind(s))}, ${count(s.pop, 'inhabitant')}` : `Ruin since year ${s.ruin}`;
}
export const civPeople = c => liveSites(T.w, c).reduce((a, s) => a + s.pop, 0);
// A horde fights under its own name.
export const battleWinner = x => (x.horde !== null && x.win === x.a ? T.w.hordes[x.horde].n : T.w.civs[x.win].n);
export function warWinner(v) { if (v.end === null || v.sa === v.sb) return null; return v.sa > v.sb ? v.a : v.b; }

// ---------- pictures ----------
const VERMIN = ['rat', 'weasel', 'fox'];
export function facePic(f, cls) {
  let s = VERMIN.includes(f.p) ? 'v' : '';
  if (f.sex === 'f') s += 'f';
  if (isLeader(f)) s += 'l';
  if (f.curse === 'hollow') s += 'h'; else if (f.curse) s += 'm';
  if (f.kills > 9 || of('slew', f.id).length || of('led', f.id).length) s += 's';
  return pic(`a:${f.p}:${f.id % 6},${1 + (f.id * 7) % 5}:${s}`, cls);
}
export const folkPic = (p, cls) => pic(`a:${p}:0,1:l${VERMIN.includes(p) ? 'v' : ''}`, cls);
export const beastPic = (b, cls) => pic(`m:${b.body}:${b.rank === 'dread' ? skinOf(b.desc) : -1}:${b.n}`, cls);
export const relicPic = (a, cls) => pic(`r:${a.type}:${a.n}`, cls);
const view = (k, cls = '') => pic(`l:${k}`, `view ${cls}`);
export const placePic = (s, cls) => view(s.ruin !== null && !s.player ? 'ruin' : s.kind, cls);
export const markPic = (m, cls) => view(m.k, cls);
const VIEW = { mountain: 'peak', glacier: 'peak', tundra: 'peak', lake: 'lake', sea: 'isle', marsh: 'river', mangrove: 'river', dunes: 'chasm', desert: 'chasm' };
export const regionPic = (r, cls) => view(VIEW[r.b] || 'oak', cls);
export const signPic = (k, cls = '') => `<i class="sg k-${k} ${cls}">${ic(KIND[k][1])}</i>`;
// A picture for anything that has a key, or a sign.
export function picOf(key, cls) {
  const o = getRef(T.w, key), k = key[0];
  if (k === 'f') return facePic(o, cls);
  if (k === 'b') return beastPic(o, cls);
  if (k === 'a') return relicPic(o, cls);
  if (k === 's') return placePic(o, cls);
  if (k === 'c') return folkPic(o.p, cls);
  if (k === 'l') return hasView(o.k) ? markPic(o, cls) : signPic('travel', cls);
  if (k === 'r') return regionPic(o, cls);
  if (k === 'h' || k === 'm') return facePic(T.w.figs[o.leader], cls);
  return signPic({ w: 'war', x: 'war', g: 'faith', o: 'faith', k: 'culture', t: 'song', p: 'woe', d: 'learn' }[k], cls);
}

// ---------- events ----------
export const KIND = {
  war: ['Wars', 'sword'], beast: ['Monsters', 'claw'], rule: ['Rulers', 'crown'], found: ['New places', 'house'], fall: ['Lost places', 'ruin'], relic: ['Relics', 'gem'], curse: ['Curses', 'moon'], woe: ['Disasters', 'storm'], crime: ['Crime', 'mask'], oath: ['Revenge', 'fist'],
  learn: ['Discoveries', 'bulb'], travel: ['Journeys', 'boot'], faith: ['Faith', 'candle'], culture: ['Books and songs', 'quill'], family: ['Families', 'heart'], trade: ['Trade', 'coin'], death: ['Deaths', 'grave'], fort: ['Your burrow', 'flag'], age: ['Ages', 'sun'], song: ['Songs', 'bell'],
};
// Events under a heading for each year. On the page of a figure, the heading also tells the age.
export function evs(l, born, dead) {
  let s = '', y = null;
  const age = () => { if (born === undefined || y < born || (dead !== null && y > dead)) return ''; return y === born ? 'born' : `aged ${y - born}`; };
  for (const e of l) {
    if (e.y !== y) { y = e.y; s += `<h4 class="yr">Year ${y}<small>${age()}</small></h4>`; }
    s += `<div class="evt${e.big ? ' big' : ''}">${signPic(e.k)}<p>${rich(T.w, e.t)}</p></div>`;
  }
  return s || '<p class="dim">Nothing is recorded here.</p>';
}

// ---------- cards ----------
// A card opens the page of the thing that it shows. The label says why the card is there.
export const tile = (key, name, line, o = {}) => btn(`${o.pic || picOf(key)}<span>${o.label ? `<em>${esc(o.label)}</em>` : ''}<b>${esc(cap(name))}</b><small>${esc(line)}</small>${o.more ? `<small class="${o.tone || ''}">${esc(o.more)}</small>` : ''}</span>`, 'ref', { k: key, cls: `card pic tl ${o.cls || ''}` });
export const tiles = l => (l.length ? `<div class="grid tls">${l.join('')}</div>` : '');
export const stats = l => `<div class="nums">${l.filter(Boolean).map(([n, t]) => `<div><b>${typeof n === 'number' ? num(n) : n}</b><small>${t}</small></div>`).join('')}</div>`;
export const stamp = (t, tone) => `<em class="stamp ${tone}">${esc(t)}</em>`;
export const pips = (n, most = 5) => `<span class="pips" role="img" aria-label="${n} of ${most}">${Array.from({ length: most }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('')}</span>`;
// The number of inhabitants through the years, as a small filled line.
export function curve(vals, years, col) {
  const max = Math.max(1, ...vals), n = vals.length - 1;
  if (n < 1 || max < 2) return '';
  const pts = vals.map((v, k) => `${(k / n * 100).toFixed(1)},${(30 - v / max * 28).toFixed(1)}`).join(' ');
  return `<div class="curve"><svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,30 ${pts} 100,30" fill="${col}"></polygon></svg><div><span>Year ${years[0]}</span><span>Highest: ${num(max)}</span><span>Year ${years[n]}</span></div></div>`;
}
export const popCurve = (pick, col) => curve(T.w.snaps.map(s => s.s.reduce((a, q) => a + (pick(q) ? q[2] : 0), 0)), T.w.snaps.map(s => s.y), col);
// Two numbers against each other.
export const versus = (a, b, ca, cb) => `<div class="vsbar"><i style="flex:${a};background:${ca}"></i><i style="flex:${b};background:${cb}"></i></div>`;
export const mapBtn = at => btn(`${ic('map')} Show on map`, 'lmap', { k: at });
export { getRef, ageName, an, liveSites, esc, cap, btn, ic, MARK, PEOPLES, BIOMES, pic };
