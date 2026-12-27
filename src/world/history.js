// The history simulator. Each call to stepYear plays one year for every people, figure, beast and war.
import { makeRng, rnd, ri, pick } from '../rng.js';
import { WW, WN, useWorld, inWorld, wx, wy, wdist } from './dims.js';
import { nameRegions, landPath } from './terrain.js';
import { warYear, captives, hordeBattle, duel } from './battle.js';
import { startLore, firstLore, trade, plagues, outbreak, politics, succession, regency, larder, refugees, unsettle, decade } from './realms.js';
import { life, oathAgainst, fame } from './lives.js';
import { PEOPLES, personName, placeName, civName, relicName, relicType, makeBeast, makeLesser, makeGod, orderName, makeBook, makeArt, bandName, warName, spireName, fresh, VALUES, houseName, hordeName, DISHES, RIDDLES } from './peoples.js';

const BARE = new Set(['mountain', 'lake', 'sea', 'glacier']);
export const isBare = b => BARE.has(b);

// ---------- references: {f12} in an event means figure 12 ----------
const POOLS = { f: 'figs', s: 'sites', c: 'civs', a: 'relics', b: 'beasts', w: 'wars', g: 'gods', o: 'orders', k: 'books', t: 'arts', m: 'bands', r: 'regions', h: 'hordes', l: 'marks', x: 'battles', p: 'plagues', d: 'lore' };
export const getRef = (w, ref) => (w[POOLS[ref[0]]] || [])[+ref.slice(1)];
// What a figure does, for readers who do not know the titles of each people.
export function duty(f) { const P = PEOPLES[f.p]; if (f.role === P.title) return 'leader'; return f.role === P.general ? 'army leader' : f.role.toLowerCase(); }
export const refName = (w, ref) => { const o = getRef(w, ref); return o ? o.n : '???'; };
export const an = n => `${/^[aeiou]/i.test(n) ? 'an' : 'a'} ${n}`;
const cap = s => s[0].toUpperCase() + s.slice(1);
export const plain = (w, t) => cap(t.replace(/\{(\w\d+)\}/g, (_, r) => refName(w, r))).replace(/([.?!] )the /g, '$1The ');

const NAMES = new WeakMap(); // the names of all figures of a world, so that no two are called the same
function known(w) { let s = NAMES.get(w); if (!s) NAMES.set(w, s = new Set(w.figs.map(f => f.n))); return s; }
const named = l => n => l.some(o => o.n === n);
// Limits that grow with the land. They change nothing in worlds up to the size huge.
const most = (least, per) => Math.max(least, Math.round(WN / per));
export function record(w, k, t, big = 0) { w.events.push({ y: w.year, k, t, big }); }

// ---------- setting up ----------
export function startHistory(w, years) {
  useWorld(w);
  const r = w.rng = makeRng(w.seed ^ 0xabcdef), P = w.params;
  nameRegions(w, r);
  Object.assign(w, {
    name: pick(r, ['Under', 'Mother', 'Elder', 'Lower', 'Quiet', 'Thistle', 'Dusk', 'Far']) + pick(r, ['loam', 'root', 'hearth', 'mire', 'barrow', 'heath', 'fallow', 'marl']),
    year: 0, endYear: years, civs: [], sites: [], figs: [], relics: [], beasts: [], wars: [], gods: [], orders: [], books: [], arts: [], bands: [], hordes: [], battles: [], plagues: [], captives: [],
    events: [], siteAt: {}, roads: [], roadAt: new Uint8Array(WN), snaps: [], ages: [], dead: 0,
  });
  startLore(w);
  record(w, 'age', `The history of ${w.name} began, and the first peoples went to look for a home.`, 1);
  const scale = Math.sqrt(WN / 3072);
  const more = WN > 30000 ? 1.8 : 1, dreads = Math.round(more * (3 + 4 * scale) * [.4, 1, 1.8][P.beasts]), lesser = Math.round(more * (4 + 7 * scale) * [.4, 1, 1.8][P.beasts]);
  for (let k = 0; k < dreads; k++) placeBeast(w, makeBeast(r, named(w.beasts)), true);
  for (let k = 0; k < lesser; k++) placeBeast(w, makeLesser(r, named(w.beasts)), false);
  const per = Math.max(1, Math.round(scale * [.7, 1.15, 1.8][P.civs]));
  const kinds = Object.keys(PEOPLES);
  for (let k = 0; k < per; k++) for (const p of kinds) if (k < 1 || p === 'mole' || PEOPLES[p].foe || rnd(r) < .8) foundCiv(w, p);
  while (w.civs.filter(c => c.p === 'mole').length < 2) foundCiv(w, 'mole', true);
  setAge(w);
  snapshot(w);
  return w;
}

function placeBeast(w, b, loud) {
  const r = w.rng;
  const at = randomLand(w, i => !BARE.has(w.biome[i]) || w.biome[i] === 'mountain', i => w.wild[i]);
  if (at < 0) return;
  b.id = w.beasts.length; b.home = b.at = at; b.born = w.year;
  w.beasts.push(b);
  if (loud) record(w, 'beast', `{b${b.id}} appeared in {r${w.region[at]}}. It was ${b.desc[0].toLowerCase()}${b.desc.slice(1)}`, w.year ? 1 : 0);
  else if (rnd(r) < .4) record(w, 'beast', `{b${b.id}}, a ${b.body}, made a lair in {r${w.region[at]}}.`);
}
function randomLand(w, ok, score = () => 0) {
  let best = -1, bs = -1;
  for (let t = 0; t < 260; t++) {
    const i = Math.floor(rnd(w.rng) * WN);
    if (w.biome[i] === 'sea' || w.biome[i] === 'lake' || w.siteAt[i] !== undefined || !ok(i)) continue;
    const s = score(i) + rnd(w.rng) * .4;
    if (s > bs) { bs = s; best = i; }
    if (t > 40 && best >= 0) break;
  }
  return best;
}

function siteScore(w, p, i, near) {
  const P = PEOPLES[p], b = w.biome[i];
  if (w.siteAt[i] !== undefined || !P.like[b] || b === 'lake') return -99;
  let s = P.like[b] + rnd(w.rng) * 3 + w.rain[i] * 2;
  if (w.river[i]) s += P.river ? 6 : 2;
  if (p === 'mole' && w.el[i] > .55) s += 2;
  if (!P.foe && w.blight[i] > .62) s -= 3;
  for (const o of w.live || []) {
    const d = wdist(o.at, i);
    if (d < 2.6) return -99;
    if (d < 6 && o.p !== p) s -= 2;
  }
  if (near !== undefined) s -= wdist(near, i) * .35;
  return s;
}

function foundCiv(w, p, force) {
  const r = w.rng, P = PEOPLES[p];
  w.live = w.sites.filter(s => s.pop > 0);
  let best = -1, bs = 0;
  for (let t = 0; t < 1200; t++) {
    const i = Math.floor(rnd(r) * WN), s = siteScore(w, p, i);
    if (s > bs) { bs = s; best = i; }
  }
  if (best < 0 && force) best = randomLand(w, i => !BARE.has(w.biome[i]));
  if (best < 0) return;
  const n = fresh(() => civName(r, p), named(w.civs));
  const id = w.civs.length;
  const c = { id, n, p, sites: [], live: [], leader: null, general: null, alive: true, rel: {}, col: P.c, gods: [], values: [pick(r, VALUES), pick(r, VALUES)], founded: w.year, tribute: null, calm: 70, laws: [] };
  firstLore(w, c);
  w.civs.push(c);
  for (let k = 0, m = ri(r, 1, 3); k < m; k++) { const g = makeGod(r, p, named(w.gods)); g.id = w.gods.length; g.civ = id; w.gods.push(g); c.gods.push(g.id); }
  const s = newSite(w, id, best, ri(r, 70, 150));
  const f = addFig(w, id, { role: P.title, site: s.id });
  c.leader = f.id;
  for (let k = 0; k < 5; k++) addFig(w, id, { site: s.id });
  record(w, 'found', `{f${f.id}} led a group of ${P.n} to {r${w.region[best]}}. There they built {s${s.id}} and founded {c${id}}, under the protection of the god {g${c.gods[0]}}.`, 1);
}

function newSite(w, civ, at, pop, kind) {
  const p = w.civs[civ].p;
  const s = { id: w.sites.length, n: placeName(w.rng, p, n => w.sites.some(q => q.n === n)), civ, p, at, pop, peak: pop, founded: w.year, kind: kind || PEOPLES[p].site, ruin: null, feats: [], wealth: 0 };
  w.sites.push(s); w.siteAt[at] = s.id; w.civs[civ].sites.push(s.id);
  return s;
}

export function addFig(w, civ, o = {}) {
  const r = w.rng, c = w.civs[civ], P = PEOPLES[c.p];
  const f = {
    id: w.figs.length, n: personName(r, c.p, o.fam, n => known(w).has(n)), civ, p: c.p, sex: rnd(r) < .5 ? 'f' : 'm', born: o.born ?? w.year - ri(r, 18, 30), dies: 0, dead: null,
    role: o.role || 'commoner', kills: 0, parents: o.parents || [], kids: [], spouse: null, site: o.site ?? (c.sites.length ? pick(r, c.sites) : null),
    brave: rnd(r), clever: rnd(r), pious: rnd(r), cruel: rnd(r) * (P.foe ? 1.4 : .9), greed: rnd(r), curse: null, order: null,
  };
  f.dies = f.born + ri(r, P.life[0], P.life[1]);
  w.figs.push(f); c.live.push(f.id); known(w).add(f.n);
  for (const q of f.parents) w.figs[q].kids.push(f.id);
  return f;
}
export const liveSites = (w, c) => c.sites.map(i => w.sites[i]).filter(s => s.civ === c.id && s.pop > 0);
export const civPop = (w, c) => liveSites(w, c).reduce((a, s) => a + s.pop, 0);
export const livingFigs = (w, c) => c.live.map(i => w.figs[i]);
const age = (w, f) => w.year - f.born;
const adult = (w, f) => age(w, f) > 17;

export function kill(w, f, how) {
  if (f.dead !== null) return;
  f.dead = w.year; f.how = how;
  const c = w.civs[f.civ], k = c.live.indexOf(f.id);
  if (k >= 0) c.live.splice(k, 1);
}
export function lose(w, s, n) { n = Math.max(0, Math.min(s.pop, Math.round(n))); s.pop -= n; w.dead += n; return n; }

export function ruin(w, s, how) {
  s.pop = 0; s.ruin = w.year; s.how = how;
  const c = w.civs[s.civ];
  if (liveSites(w, c).length || !c.alive) return;
  c.alive = false;
  for (const f of livingFigs(w, c)) if (rnd(w.rng) < .6) kill(w, f, 'died when their people fell');
  record(w, 'fall', `{s${s.id}} was lost, and that was the end of {c${c.id}}.`, 1);
}

// ---------- one year ----------
// Worlds made by older versions lack some records.
function upgrade(w) {
  w.battles = w.battles || []; w.plagues = w.plagues || []; w.captives = w.captives || [];
  if (!w.lore) startLore(w);
}
export function stepYear(w) {
  useWorld(w);
  upgrade(w);
  w.year++;
  w.live = w.sites.filter(s => s.pop > 0);
  const r = w.rng;
  // now and then, a bad summer across a whole latitude
  const dearth = rnd(r) < .025 ? { y: rnd(r), hard: .3 + rnd(r) * .4 } : null;
  if (dearth) record(w, 'woe', `${pick(r, ['The summer never came', 'Frost lay on the fields until midsummer', 'The rains failed', 'Ash fell from a volcano far away'])}, and many went hungry.`, 1);
  for (const c of w.civs) {
    if (!c.alive) { scattered(w, c); continue; }
    const S = liveSites(w, c);
    if (!S.length) continue;
    for (const s of S) growSite(w, c, s, dearth);
    folk(w, c);
    offices(w, c);
    expand(w, c, liveSites(w, c));
    politics(w, c, S);
    if (rnd(r) < .09) diplomacy(w, c);
    if (rnd(r) < .02 && !PEOPLES[c.p].foe) civilStrife(w, c);
  }
  for (const v of w.wars) if (v.end === null) campaign(w, v);
  captives(w);
  trade(w);
  plagues(w);
  beasts(w);
  spires(w);
  bands(w);
  hordes(w);
  riddles(w);
  for (const s of w.live) if (s.pop < 6 && s.ruin === null && !s.player && s.kind !== 'spire') { if (s.pop > 0) record(w, 'fall', `The last families left {s${s.id}}.`); ruin(w, s, 'everyone left after hard years'); }
  for (const c of w.civs) if (c.alive && !liveSites(w, c).length) { c.alive = false; record(w, 'fall', `{c${c.id}} lost their last town, and their people were scattered.`, 1); }
  if (w.year % 5 === 0) returning(w);
  if (w.year % Math.max(5, Math.round(w.endYear / 50)) === 0 || w.year === w.endYear) snapshot(w);
  if (w.year % 10 === 0) { setAge(w); decade(w); }
}

// Those who outlived their people grow old like everybody else.
function scattered(w, c) { for (const f of livingFigs(w, c)) if (w.year >= f.dies && f.curse !== 'bloodless' && f.curse !== 'hollow') kill(w, f, 'died of old age'); }

// Peoples who were scattered gather again, so no kind is gone for good.
function returning(w) {
  const alive = p => w.civs.filter(c => c.alive && c.p === p).length, want = Math.max(1, Math.round(WN / 2600));
  if (!alive('mole')) foundCiv(w, 'mole', true);
  for (const p of ['weasel', 'rat', 'fox']) if (alive(p) < want && rnd(w.rng) < .35) foundCiv(w, p, true);
}

export function snapshot(w) {
  w.snaps.push({ y: w.year, s: w.sites.filter(s => s.pop > 0).map(s => [s.id, s.civ, s.pop]) });
}

function capacity(w, c, s) {
  const P = PEOPLES[c.p];
  return (130 + (w.river[s.at] ? 150 : 0) + (w.soil ? w.soil[s.at] * 330 : w.rain[s.at] * 260) + (P.like[w.biome[s.at]] || 0) * 45 + (P.foe ? 90 : 0) + s.feats.length * 25 + (s.roads || 0) * 40 + Math.min(120, Math.sqrt(s.wealth) * 2)) * larder(c);
}
function growSite(w, c, s, dearth) {
  const r = w.rng, most = capacity(w, c, s);
  let rate = .035 * (1 - s.pop / most);
  if (dearth && Math.abs(dearth.y - wy(s.at) / w.wh) < .22) rate -= dearth.hard * .4;
  s.pop = Math.max(0, Math.round(s.pop + s.pop * rate + (rnd(r) - .5) * 3));
  s.peak = Math.max(s.peak, s.pop);
  s.wealth += s.pop * .01;
  if (s.pop < 6) { record(w, 'fall', `The last families left {s${s.id}}.`); ruin(w, s, 'everyone left'); return; }
  if (rnd(r) < .0018) disaster(w, s);
  if (s.pop > 90 && rnd(r) < .0006) outbreak(w, s);
  if (c.p === 'mole' && w.year - s.founded > 60 && rnd(r) < .0011) dugTooDeep(w, s);
  if (s.pop > 130 && rnd(r) < .012) buildFeature(w, c, s);
  if (s.house && rnd(r) < .01) record(w, 'culture', `A great feast was held at ${s.house} in {s${s.id}}. ${pick(r, ['The best dish was', 'Everybody asked for more of', 'Nothing was left of'])} the ${pick(r, DISHES)}.`);
}
function disaster(w, s) {
  const r = w.rng, k = lose(w, s, s.pop * (.15 + rnd(r) * .35));
  unsettle(w.civs[s.civ], 6);
  if (rnd(r) < .25) record(w, 'woe', `${pick(r, ['The granary of', 'The great cellar under', 'A hillside above'])} {s${s.id}} collapsed. ${k} died.`, k > 80 ? 1 : 0);
  else if (w.river[s.at]) record(w, 'woe', `The river rose and flooded the lower halls of {s${s.id}}. ${k} died.`, k > 80 ? 1 : 0);
  else record(w, 'woe', `A fire burned through {s${s.id}} in the night. ${k} died.`, k > 80 ? 1 : 0);
}
function dugTooDeep(w, s) {
  const k = lose(w, s, s.pop * .6);
  record(w, 'woe', `{s${s.id}} dug too deep in search of heartsilver. Something came up out of the dark, and ${k} moles were never seen again.`, 1);
  if (s.pop < 40) ruin(w, s, 'the moles dug too deep');
}
const FEATURES = {
  temple: ['a temple', 'faith'], library: ['a library', 'learning'], market: ['a great market', 'trade'], walls: ['a ring of walls', 'valour'],
  house: ['a guest house', 'feasting'], tavern: ['a famous tavern', 'song'], academy: ['a school of healers', 'learning'], monument: ['a monument', 'craft'], tombs: ['a deep tomb', 'family'],
};
function buildFeature(w, c, s) {
  const r = w.rng, open = Object.keys(FEATURES).filter(k => !s.feats.includes(k));
  if (!open.length) return;
  const liked = open.filter(k => c.values.includes(FEATURES[k][1]));
  const k = liked.length && rnd(r) < .7 ? pick(r, liked) : pick(r, open);
  s.feats.push(k);
  if (k === 'temple') {
    const g = pick(r, c.gods), o = { id: w.orders.length, n: fresh(() => orderName(r), named(w.orders)), god: g, seat: s.id, y: w.year, civ: c.id };
    w.orders.push(o);
    record(w, 'faith', `{o${o.id}} built a temple to the god {g${g}} in {s${s.id}}.`, rnd(r) < .2 ? 1 : 0);
  } else if (k === 'house') {
    s.house = houseName(r);
    record(w, 'found', `{s${s.id}} opened ${s.house}, a guest house for travellers.`, rnd(r) < .3 ? 1 : 0);
  } else if (k === 'monument') {
    const f = [...w.figs].reverse().find(q => q.civ === c.id && q.dead !== null && q.role !== 'commoner');
    record(w, 'culture', f ? `{s${s.id}} built a monument to {f${f.id}}.` : `{s${s.id}} built a monument to nobody in particular.`);
  } else record(w, 'found', `{s${s.id}} built ${FEATURES[k][0]}.`);
}

// ---------- people ----------
function folk(w, c) {
  const r = w.rng;
  for (const f of livingFigs(w, c)) {
    if (w.year < f.dies || f.curse === 'bloodless' || f.curse === 'hollow') continue;
    kill(w, f, 'died of old age');
    if (f.role !== 'commoner') record(w, 'death', `{f${f.id}}, ${duty(f)} of {c${c.id}}, died in bed at the age of ${age(w, f)}.`);
  }
  if (c.live.length < 14 && rnd(r) < .4) addFig(w, c.id, { role: rnd(r) < .35 ? 'champion' : 'commoner' });
  for (const f of livingFigs(w, c)) {
    if (f.dead !== null) continue;
    life(w, c, f);
    if (f.dead === null && f.civ === c.id && adult(w, f) && !f.captive) { love(w, c, f); ambition(w, c, f); }
    if (f.curse && f.dead === null) curseYear(w, c, f);
  }
}
function love(w, c, f) {
  const r = w.rng, a = age(w, f);
  if (a > 45) return;
  if (f.spouse === null) {
    if (rnd(r) > .06) return;
    const m = livingFigs(w, c).find(o => o !== f && o.sex !== f.sex && o.spouse === null && adult(w, o) && age(w, o) < 50 && !f.parents.includes(o.id) && !o.parents.includes(f.id) && !o.parents.some(q => f.parents.includes(q)));
    if (!m || m.captive) return;
    f.spouse = m.id; m.spouse = f.id;
    if (f.role !== 'commoner' || m.role !== 'commoner' || rnd(r) < .2) record(w, 'family', `{f${f.id}} married {f${m.id}}${f.site !== null ? ` in {s${f.site}}` : ''}.`);
    return;
  }
  const s = w.figs[f.spouse];
  if (f.sex !== 'f' || s.dead !== null || f.kids.length > 4 || c.live.length > 26 || rnd(r) > .1) return;
  const k = addFig(w, c.id, { born: w.year, parents: [f.id, s.id], fam: c.p === 'mole' ? f.n.split(' ').pop() : undefined, site: f.site });
  if (f.role !== 'commoner' || s.role !== 'commoner') record(w, 'family', `{f${k.id}} was born to {f${f.id}} and {f${s.id}}.`);
}
function ambition(w, c, f) {
  const r = w.rng, P = PEOPLES[c.p], S = liveSites(w, c);
  if (!S.length) return;
  if (rnd(r) < .0042 * P.craft) makeRelic(w, c, f, pick(r, S));
  if (rnd(r) < .006 * (.3 + f.clever)) {
    const b = { id: w.books.length, ...makeBook(r), by: f.id, y: w.year, at: f.site };
    w.books.push(b);
    if (f.role === 'commoner') f.role = 'scholar';
    record(w, 'culture', `{f${f.id}} wrote {k${b.id}}, ${an(b.kind)}.`);
  }
  if (rnd(r) < .003) {
    const a = { id: w.arts.length, ...makeArt(r), by: f.id, y: w.year };
    w.arts.push(a);
    if (f.role === 'commoner') f.role = 'bard';
    record(w, 'culture', `{f${f.id}} composed {t${a.id}}, ${an(a.mood)} ${a.kind}.`);
  }
  if (f.role === 'champion' && rnd(r) < .014) hunt(w, c, f);
  if (f.pious > .8 && f.role === 'commoner' && rnd(r) < .01) preach(w, c, f);
  if (f.brave > .85 && f.role === 'commoner' && rnd(r) < .02) f.role = 'champion';
  if (f.cruel > .85 && f.role !== P.title && rnd(r) < .006) murder(w, c, f);
  if (f.pious < .15 && rnd(r) < .0012 && w.orders.length) defile(w, c, f);
  if (f.clever > .82 && !f.curse && age(w, f) > 40 && rnd(r) < .0016 * w.params.secrets) hollowPact(w, c, f);
}
function makeRelic(w, c, f, s) {
  const r = w.rng, a = { id: w.relics.length, n: fresh(() => relicName(r), named(w.relics)), type: relicType(r), maker: f.id, made: w.year, at: s.id, state: 'held at' };
  w.relics.push(a);
  if (f.role === 'commoner') f.role = 'relic-maker';
  if (c.p === 'mole') record(w, 'relic', `{f${f.id}} had a strange and wonderful idea, worked behind a locked door for ${ri(r, 3, 40)} days, and came out with {a${a.id}}, ${an(a.type)}.`, rnd(r) < .15 ? 1 : 0);
  else record(w, 'relic', `{f${f.id}} made {a${a.id}}, ${an(a.type)}, and gave it to {s${s.id}}.`);
}
function preach(w, c, f) {
  const r = w.rng, g = pick(r, w.gods);
  f.role = 'prophet';
  if (!c.gods.includes(g.id)) {
    c.gods.push(g.id);
    record(w, 'faith', `{f${f.id}} dreamed of the god {g${g.id}} and led many in {c${c.id}} to a new faith.`, rnd(r) < .15 ? 1 : 0);
  } else record(w, 'faith', `{f${f.id}} preached about the god {g${g.id}} in the streets of {s${f.site}}.`);
}
function murder(w, c, f) {
  const r = w.rng, v = livingFigs(w, c).find(o => o !== f && o.site === f.site && adult(w, o)) || livingFigs(w, c).find(o => o !== f && adult(w, o));
  if (!v) return;
  kill(w, v, `murdered by ${f.n}`); f.kills++;
  oathAgainst(w, v, f);
  const why = pick(r, ['over a card game', 'for an inheritance', 'over a borrowed ladder', 'in a jealous rage', 'and would not say why']);
  if (rnd(r) < .6) {
    record(w, 'crime', `{f${f.id}} murdered {f${v.id}} ${why}, and was thrown out of {c${c.id}}.`, v.role === PEOPLES[c.p].title ? 1 : 0);
    exile(w, c, f);
  } else record(w, 'crime', `{f${v.id}} was found dead in {s${v.site ?? c.sites[0]}}. Nobody ever found out who did it.`);
}
function exile(w, c, f) {
  const r = w.rng;
  let b = w.bands.find(q => q.alive && q.size < 40 && rnd(r) < .4);
  if (!b) {
    const home = c.sites.length ? w.sites[c.sites[0]].at : 0;
    const at = nearLand(w, home, 9);
    b = { id: w.bands.length, n: fresh(() => bandName(r), named(w.bands)), leader: f.id, at, size: ri(r, 4, 12), alive: true, y: w.year, robberies: 0 };
    w.bands.push(b);
    record(w, 'crime', `{f${f.id}} formed a gang of outlaws in {r${w.region[at]}}. They called themselves {m${b.id}}.`);
  } else b.size++;
  f.role = 'outlaw'; f.band = b.id;
}
function nearLand(w, at, d) {
  for (let t = 0; t < 60; t++) {
    const x = wx(at) + ri(w.rng, -d, d), y = wy(at) + ri(w.rng, -d, d);
    if (!inWorld(x, y)) continue;
    const i = x + y * WW;
    if (!BARE.has(w.biome[i]) && w.siteAt[i] === undefined) return i;
  }
  return at;
}

// ---------- curses and secrets ----------
function defile(w, c, f) {
  const r = w.rng, o = pick(r, w.orders);
  f.curse = rnd(r) < .5 ? 'moonbitten' : 'bloodless';
  const tail = f.curse === 'moonbitten' ? 'From then on, they turned into a wild beast at every full moon.' : 'From then on, they were a vampire. They had no shadow, did not grow old, and drank blood.';
  record(w, 'curse', `{f${f.id}} drank the holy lamp oil in the temple of {o${o.id}}, and {g${o.god}} put a curse on them. ${tail}`, 1);
}
function curseYear(w, c, f) {
  const r = w.rng, S = liveSites(w, c);
  if (!S.length) return;
  if (f.curse === 'moonbitten' && rnd(r) < .22) {
    const s = pick(r, S), k = lose(w, s, ri(r, 1, 9));
    f.kills += k;
    if (rnd(r) < .14) { kill(w, f, 'killed in the shape of a beast'); record(w, 'curse', `The beast that attacked {s${s.id}} was killed at last. In the morning, the body was that of {f${f.id}}.`, 1); } else record(w, 'curse', `A moon-beast came to {s${s.id}} at the full moon and killed ${k}.`);
  } else if (f.curse === 'bloodless' && rnd(r) < .25) {
    const s = pick(r, S), k = lose(w, s, ri(r, 1, 5));
    f.kills += k; f.site = s.id;
    if (rnd(r) < .05) { kill(w, f, 'burned as a vampire'); record(w, 'curse', `{f${f.id}} was caught in {s${s.id}} and burned at dawn. The vampire had killed ${f.kills} in secret.`, 1); } else if (rnd(r) < .3) record(w, 'curse', `${cap(['one', 'two', 'three', 'four', 'five'][k - 1] || 'some')} ${k === 1 ? 'inhabitant' : 'inhabitants'} of {s${s.id}} ${k === 1 ? 'was' : 'were'} found dead, with no blood left.`);
  }
}
function hollowPact(w, c, f) {
  const r = w.rng, at = nearLand(w, w.sites[f.site ?? c.sites[0]].at, 12);
  f.curse = 'hollow'; f.role = 'undead scholar';
  if (w.siteAt[at] !== undefined) return;
  const s = { id: w.sites.length, n: fresh(() => spireName(r), named(w.sites)), civ: c.id, p: c.p, at, pop: 0, peak: 0, founded: w.year, kind: 'spire', ruin: null, feats: ['library'], wealth: 0, husks: ri(r, 5, 15), master: f.id };
  for (let k = 2; w.sites.some(q => q.n === s.n); k++) s.n = `${s.n.replace(/ \d+$/, '')} ${k}`;
  w.sites.push(s); w.siteAt[at] = s.id; f.site = s.id;
  record(w, 'curse', `{f${f.id}} was afraid of death and used forbidden magic to become undead. They built {s${s.id}}, a tower of the walking dead, in {r${w.region[at]}}.`, 1);
}
function spires(w) {
  const r = w.rng;
  for (const s of w.sites) {
    if (s.kind !== 'spire' || s.ruin !== null) continue;
    s.husks += rnd(r) < .3 ? 1 : 0;
    if (rnd(r) > .035) continue;
    const t = w.live.filter(q => q.pop > 0).sort((a, b) => wdist(a.at, s.at) - wdist(b.at, s.at))[0];
    if (!t || wdist(t.at, s.at) > 22) continue;
    const m = w.figs[s.master], strength = s.husks * (.6 + rnd(r)), defence = t.pop * .28 * (t.feats.includes('walls') ? 1.4 : 1);
    if (strength > defence) {
      const k = lose(w, t, t.pop * (.2 + rnd(r) * .5));
      s.husks += Math.round(k * .5);
      record(w, 'curse', `The walking dead of {s${s.id}} attacked {s${t.id}}. ${k} died, and half of them rose again and joined the walking dead.`, 1);
      if (t.pop < 15) ruin(w, t, 'emptied by the walking dead');
    } else {
      const k = lose(w, t, ri(r, 2, 14));
      s.husks = Math.round(s.husks * .4);
      if (rnd(r) < .3) {
        s.ruin = w.year; s.how = 'torn down';
        kill(w, m, 'killed when their tower was torn down');
        record(w, 'curse', `{s${t.id}} lost ${k} in a fight with the walking dead, but won. Then they marched to {s${s.id}} and tore down the tower of {f${m.id}}.`, 1);
      } else record(w, 'curse', `{s${t.id}} drove away the walking dead of {s${s.id}}. ${k} died.`);
    }
  }
}
function bands(w) {
  const r = w.rng;
  for (const b of w.bands) {
    if (!b.alive || rnd(r) > .1) continue;
    const t = w.live.filter(s => s.pop > 0 && wdist(s.at, b.at) < 14);
    if (!t.length) continue;
    const s = pick(r, t);
    b.robberies++;
    if (rnd(r) < .22) {
      b.alive = false;
      const L = w.figs[b.leader];
      if (L.dead === null) kill(w, L, 'hanged as an outlaw');
      record(w, 'crime', `{s${s.id}} caught {m${b.id}} and hanged their leader, {f${L.id}}.`);
    } else if (rnd(r) < .35) {
      const a = w.relics.find(q => q.at === s.id && q.state === 'held at');
      if (a) { a.state = 'stolen by'; a.at = null; a.band = b.id; record(w, 'crime', `{m${b.id}} crept into {s${s.id}} and stole the relic called {a${a.id}}.`, 1); } else record(w, 'crime', `{m${b.id}} robbed travellers on the road to {s${s.id}}.`);
      b.size += ri(r, 0, 2);
    }
  }
}

// ---------- hordes: a warlord binds the vermin under one banner and marches ----------
function hordes(w) {
  const r = w.rng, live = w.hordes.filter(h => h.end === null);
  if (live.length < 1 + WN / 9000 && w.year > 15 && rnd(r) < .012 * most(1, 14000)) raiseHorde(w);
  for (const h of live) march(w, h);
}
function raiseHorde(w) {
  const r = w.rng, foes = w.civs.filter(c => c.alive && PEOPLES[c.p].foe && liveSites(w, c).length);
  if (!foes.length) return;
  const c = pick(r, foes), f = livingFigs(w, c).filter(q => adult(w, q) && !q.curse).sort((a, b) => b.cruel + b.brave - a.cruel - a.brave)[0];
  if (!f) return;
  const n = fresh(() => hordeName(r), named(w.hordes));
  const S = liveSites(w, c)[0], h = { id: w.hordes.length, n, leader: f.id, civ: c.id, at: S.at, size: ri(r, 80, 200) + Math.round(civPop(w, c) * .15), start: w.year, end: null, burned: 0 };
  w.hordes.push(h);
  f.role = 'warlord of the horde';
  record(w, 'war', `{f${f.id}} called for war, and raiders from every ditch in {r${w.region[S.at]}} came to join {h${h.id}}.`, 1);
}
function march(w, h) {
  const r = w.rng, f = w.figs[h.leader];
  if (f.dead !== null) { h.end = w.year; record(w, 'war', `{f${f.id}} was dead. Without a leader, {h${h.id}} quarrelled and broke up.`); return; }
  if (rnd(r) > .6) return;
  const t = w.live.filter(s => s.pop > 0 && !PEOPLES[w.civs[s.civ].p].foe).sort((a, b) => wdist(a.at, h.at) - wdist(b.at, h.at))[ri(r, 0, 2)];
  if (!t) return;
  const c = w.civs[t.civ], hero = livingFigs(w, c).filter(q => adult(w, q)).sort((a, b) => b.brave - a.brave)[0];
  h.at = t.at;
  const x = hordeBattle(w, h, t, hero);
  let guard = t.pop * .5 * (t.feats.includes('walls') ? 1.6 : 1) * (.5 + rnd(r));
  if (t.house) guard *= 1.3;
  if (hero && rnd(r) < .1 + hero.brave * .22) {
    const blade = w.relics.find(a => a.state === 'held at' && a.at !== null && w.sites[a.at]?.civ === c.id && ['spear', 'maul', 'shield'].includes(a.type));
    kill(w, f, `killed by ${hero.n}`); hero.kills++; hero.role = 'hero'; h.end = w.year;
    fame(w, hero, 3); oathAgainst(w, f, hero);
    const k = lose(w, t, ri(r, 5, 30));
    x.win = c.id; x.lb = k; x.la = Math.round(h.size * .4); x.notes.push(`{f${hero.id}} killed {f${f.id}} at the gate.`);
    record(w, 'war', `{h${h.id}} came to {s${t.id}}, and {x${x.id}} began. When the gate broke, {f${hero.id}} walked out alone${blade ? ` with {a${blade.id}}` : ` with ${pick(r, ['a bell-rope', 'a hay fork', 'a borrowed sword', 'nothing but a lantern'])}`} and killed {f${f.id}}. By nightfall, the horde had run away. ${k} defenders died.`, 1);
    const a = { id: w.arts.length, n: `“The Ballad of ${hero.n.split(' ')[0]} at the Gate”`, kind: 'ballad', mood: 'rousing', by: hero.id, y: w.year };
    w.arts.push(a);
    record(w, 'culture', `{t${a.id}} was sung for the first time, in {s${t.id}}.`);
    return;
  }
  if (h.size > guard) {
    const k = lose(w, t, t.pop * (.3 + rnd(r) * .5));
    h.burned++; h.size += Math.round(k * .1) - ri(r, 5, 25);
    x.win = h.civ; x.lb = Math.round(k * .5); x.la = ri(r, 5, 25); unsettle(c, 10);
    if (hero && rnd(r) < .3) { const d = duel(w, f, hero, 'among the burning roofs'); x.notes.push(d.t); }
    record(w, 'war', `{h${h.id}} burned {s${t.id}} after {x${x.id}} and drove ${k} from their homes.`, 1);
    refugees(w, t, Math.round(k * .45), c.id);
    if (t.pop < 30) ruin(w, t, `burned by ${h.n}`);
  } else {
    x.win = c.id; x.la = ri(r, 20, 70); x.lb = lose(w, t, ri(r, 2, 14));
    h.size -= x.la;
    record(w, 'war', `{s${t.id}} shut its gates, and {h${h.id}} could not break in at {x${x.id}}.`);
  }
  if (h.size < 40) { h.end = w.year; f.role = 'outlaw'; record(w, 'war', `{h${h.id}} was beaten and broken up, and {f${f.id}} fled with a few followers.`, 1); }
}
// Relics are hidden behind riddles, and sometimes found by the young and stubborn.
function riddles(w) {
  const r = w.rng;
  if (rnd(r) > .05) return;
  const lost = w.relics.find(a => a.state === 'hidden' && !a.kept);
  if (lost && rnd(r) < .4) {
    const s = pick(r, w.live.filter(q => q.pop > 0)), c = s && w.civs[s.civ], f = c && livingFigs(w, c).find(q => age(w, q) > 9 && q.clever > .5);
    if (!f) return;
    lost.state = 'held at'; lost.at = s.id; f.role = f.role === 'commoner' ? 'finder' : f.role;
    record(w, 'relic', `{f${f.id}} solved the riddle “${lost.riddle}” and brought {a${lost.id}} back to {s${s.id}}.`, 1);
    return;
  }
  const a = w.relics.find(q => q.state === 'held at' && rnd(r) < .1);
  if (!a) return;
  const s = w.sites[a.at], f = livingFigs(w, w.civs[s.civ]).find(q => adult(w, q));
  if (!f) return;
  a.state = 'hidden'; a.at = null; a.riddle = pick(r, RIDDLES);
  record(w, 'relic', `{f${f.id}} was afraid of thieves, hid {a${a.id}} and left only a riddle: “${a.riddle}.”`);
}

// ---------- rulers ----------
function offices(w, c) {
  const r = w.rng, P = PEOPLES[c.p], old = c.leader !== null ? w.figs[c.leader] : null;
  if (!old || old.dead !== null) {
    const adults = livingFigs(w, c).filter(f => adult(w, f) && !f.band && !f.captive && f.curse !== 'hollow');
    const heir = old && !P.elect ? succession(w, c, old, adults) : null;
    const n = heir || (adults.length ? pick(r, adults) : addFig(w, c.id));
    n.role = P.title; c.leader = n.id;
    if (heir) { if (c.regent !== heir.id && adult(w, heir)) record(w, 'rule', `{f${n.id}} inherited the leadership of {c${c.id}} from {f${old.id}}.`); }
    else if (P.elect) record(w, 'rule', `{f${n.id}} was elected leader of {c${c.id}} and promised ${pick(r, ['wider tunnels', 'cheaper beer', 'a ban on whistling', 'no more beet soup', 'peace', 'better hats', 'dry cellars', 'fewer meetings'])}.`);
    else record(w, 'rule', `{f${n.id}} ${pick(r, ['seized', 'talked their way into', 'bought', 'won'])} the leadership of {c${c.id}}.`);
  }
  regency(w, c);
  if (c.general === null || w.figs[c.general].dead !== null) {
    const g = livingFigs(w, c).filter(f => adult(w, f) && f.id !== c.leader).sort((a, b) => b.brave + b.kills * .2 - a.brave - a.kills * .2)[0];
    if (g) { c.general = g.id; if (g.role === 'commoner' || g.role === 'champion') g.role = P.general; }
  }
}
export function newLeader(w, c, f) { c.leader = f.id; if (c.general === f.id) c.general = null; }
export function claim(w, s, c) { s.civ = c.id; if (!c.sites.includes(s.id)) c.sites.push(s.id); }
function civilStrife(w, c) {
  const r = w.rng, S = liveSites(w, c);
  if (S.length < 4 || w.civs.length > most(60, 800) || rnd(r) < .7) return;
  const far = S.slice().sort((a, b) => wdist(b.at, S[0].at) - wdist(a.at, S[0].at))[0];
  const rebel = livingFigs(w, c).find(f => adult(w, f) && f.id !== c.leader && f.id !== c.general);
  if (!rebel) return;
  const n = fresh(() => civName(r, c.p), named(w.civs));
  const id = w.civs.length;
  const d = { id, n, p: c.p, sites: [], live: [], leader: rebel.id, general: null, alive: true, rel: { [c.id]: -1 }, col: c.col, gods: [...c.gods], values: [pick(r, VALUES), pick(r, VALUES)], founded: w.year, tribute: null, calm: 70, laws: [], knows: { ...c.knows } };
  w.civs.push(d);
  c.rel[id] = -1;
  c.live.splice(c.live.indexOf(rebel.id), 1);
  d.live.push(rebel.id); rebel.civ = id; rebel.role = PEOPLES[c.p].title; rebel.site = far.id;
  for (const s of S) if (s === far || (s !== S[0] && wdist(s.at, far.at) < 7)) { s.civ = id; d.sites.push(s.id); }
  record(w, 'rule', `{f${rebel.id}} led the town of {s${far.id}} out of {c${c.id}} ${pick(r, ['because of the taxes', 'after a quarrel about the gods', 'after a terrible banquet', 'in the name of freedom'])}, and founded {c${id}}.`, 1);
}

function expand(w, c, S) {
  const r = w.rng, big = S.filter(s => s.pop > 190), limit = 7 + Math.round(WN / 1200);
  if (!big.length || S.length >= limit || rnd(r) > .07) return;
  const from = pick(r, big);
  let best = -1, bs = -3;
  for (let t = 0; t < 120; t++) {
    const x = wx(from.at) + ri(r, -11, 11), y = wy(from.at) + ri(r, -11, 11);
    if (!inWorld(x, y)) continue;
    const i = x + y * WW, sc = siteScore(w, c.p, i, from.at);
    if (sc > bs) { bs = sc; best = i; }
  }
  if (best < 0) return;
  const n = ri(r, 30, 60);
  from.pop -= n;
  const s = newSite(w, c.id, best, n);
  w.live.push(s);
  record(w, 'found', `Settlers from {s${from.id}} founded {s${s.id}} in {r${w.region[best]}}.`);
  if (w.roads.length < most(160, 150)) road(w, from, s);
}
function road(w, a, b) {
  const p = landPath(w, a.at, b.at);
  if (!p || p.length > 60) return false;
  w.roads.push({ a: a.id, b: b.id, p });
  for (const i of p) w.roadAt[i] = 1;
  a.roads = (a.roads || 0) + 1; b.roads = (b.roads || 0) + 1;
  return true;
}

// ---------- between peoples ----------
export const atWar = (w, a, b) => w.wars.some(v => v.end === null && ((v.a === a && v.b === b) || (v.a === b && v.b === a)));
export function gap(w, a, b) {
  let m = 999, best = null;
  for (const s of liveSites(w, a)) for (const t of liveSites(w, b)) { const d = wdist(s.at, t.at); if (d < m) { m = d; best = [s, t]; } }
  return { d: m, pair: best };
}
function diplomacy(w, c) {
  const r = w.rng, P = PEOPLES[c.p];
  let o = null, g = null;
  for (const q of w.civs) {
    if (!q.alive || q === c || atWar(w, c.id, q.id)) continue;
    const k = gap(w, c, q);
    if (!g || k.d + rnd(r) * 8 < g.d) { g = k; o = q; }
  }
  if (!o || g.d > 24) return;
  const rel = c.rel[o.id] || 0;
  const hate = P.war * .3 + (c.p !== o.p ? .08 : -.12) - rel * .13 + (c.values.includes('peace') ? -.12 : 0) + (c.values.includes('valour') ? .08 : 0);
  if (rnd(r) < hate && !((c.truce || {})[o.id] > w.year)) return startWar(w, c, o, g);
  if (P.foe || PEOPLES[o.p].foe) {
    if (rnd(r) < .3) kidnap(w, P.foe ? c : o, P.foe ? o : c);
    return undefined;
  }
  if (rel >= 4) return undefined;
  c.rel[o.id] = o.rel[c.id] = rel + 1;
  if (rel < 2 && w.roads.length < most(160, 150) && road(w, g.pair[0], g.pair[1])) record(w, 'trade', `{c${c.id}} and {c${o.id}} opened a trade road between {s${g.pair[0].id}} and {s${g.pair[1].id}}.`);
  else if (rel === 3) record(w, 'trade', `{c${c.id}} and {c${o.id}} promised to help each other in every war.`, 1);
  else record(w, 'trade', `{c${c.id}} and {c${o.id}} ${pick(r, ['signed an agreement', 'exchanged gifts of cheese', 'agreed on the price of salt', 'held a joint festival', 'settled an old quarrel over fishing'])}.`);
  return undefined;
}
function kidnap(w, foe, prey) {
  const pup = livingFigs(w, prey).find(f => age(w, f) < 12);
  if (!pup) return;
  prey.live.splice(prey.live.indexOf(pup.id), 1);
  foe.live.push(pup.id);
  pup.civ = foe.id; pup.stolen = w.year; pup.role = 'champion'; pup.site = foe.sites[0];
  record(w, 'crime', `{c${foe.id}} stole {f${pup.id}} from bed at night, and brought the child up as one of their own.`, 1);
}
export function startWar(w, a, b, g, cause) {
  const r = w.rng;
  const n = fresh(() => warName(r), named(w.wars));
  const v = { id: w.wars.length, n, a: a.id, b: b.id, start: w.year, end: null, battles: 0, dead: 0, sa: 0, sb: 0, allies: [] };
  w.wars.push(v);
  a.rel[b.id] = b.rel[a.id] = -2;
  const relic = w.relics.find(q => q.state === 'held at' && q.at !== null && w.sites[q.at].civ === b.id && w.figs[q.maker]?.civ === a.id);
  let why = pick(r, ['a bridge that both sides wanted', 'an insult at a wedding', 'grazing land', 'hunger', 'something that nobody can remember', 'a badly translated letter']);
  if (cause) why = cause;
  else if (relic) why = `the relic called {a${relic.id}}, which they wanted back`;
  else if (g.d < 6) why = `the crowded land around {s${g.pair[1].id}}`;
  else if (!a.gods.some(q => b.gods.includes(q)) && rnd(r) < .3) why = `a quarrel about the god {g${b.gods[0]}}`;
  record(w, 'war', `{c${a.id}} attacked {c${b.id}} because of ${why}. This was the start of {w${v.id}}.`, 1);
  for (const o of w.civs) if (o.alive && o !== a && o !== b && (o.rel[b.id] || 0) >= 4 && !atWar(w, o.id, a.id)) { v.allies.push(o.id); record(w, 'war', `{c${o.id}} kept their promise and joined the war on the side of {c${b.id}}.`); }
}
function campaign(w, v) {
  if (!warYear(w, v)) { endWar(w, v); return; }
  if (!w.civs[v.a].alive || !w.civs[v.b].alive || (!v.siege && rnd(w.rng) < .1 + v.battles * .04)) endWar(w, v);
}
function endWar(w, v) {
  const r = w.rng;
  v.end = w.year;
  if (v.siege) { w.battles[v.siege.x].end = w.year; v.siege = null; }
  const X = w.civs[v.a], Y = w.civs[v.b], until = w.year + ri(r, 5, 25);
  X.truce = { ...X.truce, [Y.id]: until }; Y.truce = { ...Y.truce, [X.id]: until };
  if (v.sa === v.sb) { record(w, 'war', `{w${v.id}} ended without a winner. ${v.dead || 'Nobody'} died.`, 1); return; }
  const win = v.sa > v.sb ? v.a : v.b, los = v.sa > v.sb ? v.b : v.a, L = w.civs[los];
  if (L.alive && w.civs[win].alive && rnd(r) < .3) { L.tribute = win; record(w, 'war', `{w${v.id}} ended. {c${los}} lost, and had to pay a tax to {c${win}} every year. ${v.dead || 'Nobody'} died.`, 1); } else if (L.alive && rnd(r) < .4) record(w, 'war', `{w${v.id}} ended. {c${los}} lost, and gave {c${win}} ${pick(r, ['the right to fish in one river', 'forty carts of timber', 'a written apology', 'two bridges and a mill', 'the right to hold a market', 'a promise of twenty years of peace'])}. ${v.dead || 'Nobody'} died.`, 1); else record(w, 'war', `{w${v.id}} ended. {c${win}} won. ${v.dead || 'Nobody'} died.`, 1);
}
// ---------- beasts ----------
function beasts(w) {
  const r = w.rng;
  for (const b of w.beasts) {
    if (!b.alive || rnd(r) > (b.rank === 'dread' ? .024 : .02)) continue;
    const near = w.live.filter(s => s.pop > 0).sort((p, q) => wdist(p.at, b.at) - wdist(q.at, b.at)).slice(0, 3);
    if (!near.length) continue;
    rampage(w, b, pick(r, near));
  }
  if (w.year < w.endYear * .9 && w.beasts.filter(b => b.alive && b.rank === 'dread').length < most(3, 5000) && rnd(r) < .015 * most(1, 4000)) {
    const b = makeBeast(r, named(w.beasts));
    placeBeast(w, b, true);
  }
}
function rampage(w, b, s) {
  const r = w.rng, great = b.rank === 'dread', c = w.civs[s.civ];
  const k = lose(w, s, great ? s.pop * (.1 + rnd(r) * .4) + 3 : ri(r, 2, 16));
  b.kills += k;
  const def = livingFigs(w, c).find(f => (f.role === 'champion' || f.id === c.general) && adult(w, f));
  if (def && rnd(r) < (great ? .2 : .5)) {
    b.alive = false; b.died = w.year; b.slayer = def.id; def.kills++;
    fame(w, def, great ? 3 : 1);
    if (def.role === 'champion') def.role = great ? 'monster-slayer' : 'champion';
    record(w, 'beast', `{b${b.id}} attacked {s${s.id}} and killed ${k}, until {f${def.id}} killed it with a ${pick(r, ['maul', 'spear', 'soup ladle', 'broken stool', 'borrowed shovel', 'bread knife'])}.`, great ? 1 : 0);
    return;
  }
  let tail = '';
  if (def && rnd(r) < .4) { kill(w, def, `killed by ${b.n}`); tail += `. {f${def.id}} was one of the dead`; }
  const a = w.relics.find(q => q.at === s.id && q.state === 'held at');
  if (great && a && rnd(r) < .5) { a.state = 'hoarded by'; a.at = null; a.beast = b.id; tail += `. It carried off the relic called {a${a.id}}`; }
  record(w, 'beast', `{b${b.id}} came to {s${s.id}} and killed ${k}${tail}.`, great ? 1 : 0);
  if (s.pop < 12) { record(w, 'fall', `{s${s.id}} was left in ruins.`); ruin(w, s, `destroyed by ${b.n}`); }
}
function hunt(w, c, f) {
  const r = w.rng, S = liveSites(w, c), from = S[0];
  if (!from) return;
  const b = w.beasts.filter(q => q.alive && wdist(q.at, from.at) < 32).sort((p, q) => wdist(p.at, from.at) - wdist(q.at, from.at))[0]; // nobody walks across a vast world
  if (!b) return;
  if (rnd(r) > (b.rank === 'dread' ? .08 : .4) + f.brave * (b.rank === 'dread' ? .12 : .2)) {
    b.kills++; kill(w, f, `killed while hunting ${b.n}`);
    record(w, 'beast', `{f${f.id}} went to hunt {b${b.id}}, and did not come back.`);
    return;
  }
  b.alive = false; b.died = w.year; b.slayer = f.id; f.kills++; fame(w, f, b.rank === 'dread' ? 3 : 1);
  if (b.rank === 'dread') f.role = 'monster-slayer';
  const a = w.relics.find(q => q.beast === b.id && q.state === 'hoarded by');
  if (a) { a.state = 'held at'; a.at = from.id; }
  record(w, 'beast', `{f${f.id}} tracked {b${b.id}} to its lair and killed it.${a ? ` They brought home {a${a.id}}.` : ''}`, b.rank === 'dread' ? 1 : 0);
}

// ---------- ages ----------
export function ageOf(w) {
  const d = w.beasts.filter(b => b.rank === 'dread'), alive = d.filter(b => b.alive).length, part = d.length ? alive / d.length : 0;
  const spires = w.sites.filter(s => s.kind === 'spire' && s.ruin === null).length, wars = w.wars.filter(v => v.end === null).length;
  if (spires >= most(4, 7000)) return 'the Hollow Age';
  if (part > .75) return 'the Age of Dreads';
  if (wars >= 4 + w.civs.length / 6) return 'the Age of Quarrels';
  if (part > .45) return 'the Age of Lanterns';
  if (part > .1) return 'the Age of Hedges';
  return 'the Quiet Age';
}
function setAge(w) {
  const n = ageOf(w), last = w.ages[w.ages.length - 1];
  if (last && last.n === n) return;
  w.ages.push({ n, y: w.year });
  if (last) record(w, 'age', `${cap(last.n)} ended, and ${n} began.`, 1);
}
export const ageName = w => (w.ages.length ? w.ages[w.ages.length - 1].n : 'the First Morning');
