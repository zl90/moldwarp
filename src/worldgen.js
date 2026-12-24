// World generation: terrain physics-ish passes, then a year-by-year history simulation.
import { BIOMES, NAMES, SUR1, SUR2, PL1, PL2 } from './data.js';
import { makeRng, rnd, ri, pick, fbm, noise, hash2 } from './rng.js';

export const WW = 64, WH = 48, WN = WW * WH;
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const inW = (x, y) => x >= 0 && y >= 0 && x < WW && y < WH;
const SEA = .36, PEAK = .74;

// ---------- terrain ----------
export function genTerrain(seed) {
  const el = new Float32Array(WN), rain = new Float32Array(WN), temp = new Float32Array(WN), drain = new Float32Array(WN), wild = new Float32Array(WN), flow = new Float32Array(WN), down = new Int32Array(WN).fill(-1);
  const rng = makeRng(seed ^ 0x51ed);
  // 1. elevation: fractal base + a few mountain ridges, falling to sea at the rim
  const ridges = Array.from({ length: 4 }, () => ({ x: 8 + rnd(rng) * (WW - 16), y: 6 + rnd(rng) * (WH - 12), a: rnd(rng) * Math.PI, l: 7 + rnd(rng) * 12, h: .22 + rnd(rng) * .2 }));
  for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
    let e = fbm(x * .075, y * .075, seed) * .95 + .06;
    for (const r of ridges) {
      const dx = x - r.x + (noise(x * .2, y * .2, seed + 8) - .5) * 6, dy = y - r.y + (noise(x * .2, y * .2, seed + 9) - .5) * 6;
      const u = Math.abs(dx * Math.cos(r.a) + dy * Math.sin(r.a)), v = Math.abs(-dx * Math.sin(r.a) + dy * Math.cos(r.a));
      if (u < r.l) e += r.h * Math.exp(-v * v / 5) * (1 - u / r.l * .7);
    }
    const edge = Math.min(x, y * 1.2, WW - 1 - x, (WH - 1 - y) * 1.2); if (edge < 6) e -= (6 - edge) * .055;
    el[x + y * WW] = Math.max(0, Math.min(1, e));
  }
  // 2. erosion: material creeps downhill, faster on steep slopes
  for (let k = 0; k < 14; k++) for (let y = 1; y < WH - 1; y++) for (let x = 1; x < WW - 1; x++) {
    const i = x + y * WW; let lo = i;
    for (const [dx, dy] of D8) { const j = x + dx + (y + dy) * WW; if (el[j] < el[lo]) lo = j; }
    const d = el[i] - el[lo]; if (d > .05) { const m = (d - .05) * .22; el[i] -= m; el[lo] += m * .7; }
  }
  // 3. prevailing westerly wind carries rain and drops it on rising ground (rain shadow behind)
  for (let y = 0; y < WH; y++) {
    let wet = 1;
    for (let x = 0; x < WW; x++) {
      const i = x + y * WW, e = el[i];
      if (e < SEA) { wet = Math.min(1, wet + .16); rain[i] = wet; continue; }
      const lift = x ? Math.max(0, e - el[i - 1]) : 0, drop = Math.min(wet, wet * (.035 + lift * 3.2));
      wet -= drop; rain[i] = Math.min(1, drop * 5.5 + fbm(x * .11, y * .11, seed + 21) * .6);
    }
  }
  for (let y = 1; y < WH - 1; y++) for (let x = 1; x < WW - 1; x++) { const i = x + y * WW; rain[i] = (rain[i] * 2 + rain[i - WW] + rain[i + WW]) / 4; }
  // 4. temperature from latitude and height; drainage; wildness
  for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
    const i = x + y * WW;
    temp[i] = Math.max(0, Math.min(1, .08 + y / WH * .85 - Math.max(0, el[i] - .5) * .7 + (noise(x * .1, y * .1, seed + 31) - .5) * .2));
    drain[i] = fbm(x * .14, y * .14, seed + 41); wild[i] = fbm(x * .09, y * .09, seed + 51);
  }
  // 5. rivers: fill pits (priority flood) then accumulate rainfall downstream
  const fill = Float32Array.from(el), order = [], done = new Uint8Array(WN), open = [];
  const push = i => { open.push(i); let c = open.length - 1; while (c) { const p = (c - 1) >> 1; if (fill[open[p]] <= fill[open[c]]) break;[open[p], open[c]] = [open[c], open[p]]; c = p; } };
  const pop = () => { const r = open[0], e = open.pop(); if (open.length) { open[0] = e; let c = 0; for (;;) { let m = c; const a = 2 * c + 1; if (a < open.length && fill[open[a]] < fill[open[m]]) m = a; if (a + 1 < open.length && fill[open[a + 1]] < fill[open[m]]) m = a + 1; if (m === c) break;[open[m], open[c]] = [open[c], open[m]]; c = m; } } return r; };
  for (let i = 0; i < WN; i++) { const x = i % WW, y = (i / WW) | 0; if (el[i] < SEA || !x || !y || x === WW - 1 || y === WH - 1) { done[i] = 1; push(i); } }
  while (open.length) {
    const i = pop(); order.push(i); const x = i % WW, y = (i / WW) | 0;
    for (const [dx, dy] of D8) { if (!inW(x + dx, y + dy)) continue; const j = x + dx + (y + dy) * WW; if (done[j]) continue; done[j] = 1; down[j] = i; fill[j] = Math.max(fill[j], fill[i] + 1e-5); push(j); }
  }
  for (let k = order.length - 1; k >= 0; k--) { const i = order[k]; if (el[i] < SEA) continue; flow[i] += .25 + rain[i]; if (down[i] >= 0) flow[down[i]] += flow[i]; }
  // 6. biomes
  const biome = new Array(WN), river = new Uint8Array(WN), volc = new Uint8Array(WN);
  for (let i = 0; i < WN; i++) {
    const e = el[i], r = rain[i], t = temp[i]; let b;
    if (e < SEA) b = 'sea'; else if (fill[i] - el[i] > .012) b = 'lake'; else if (e > PEAK) b = 'mountain';
    else if (t < .22) b = 'tundra'; else if (r > .55 && drain[i] < .42) b = 'marsh';
    else if (e > .61 || t < .34) b = r > .3 ? 'pine' : 'moor'; else if (r > .52) b = 'forest'; else if (r > .42) b = 'birch'; else if (r > .31) b = 'grass'; else b = t > .5 ? 'dunes' : 'moor';
    biome[i] = b; if (e >= SEA && flow[i] > 9 && b !== 'lake') river[i] = flow[i] > 30 ? 2 : 1;
    if (e > .66 && hash2(i, 7, seed) > .965) volc[i] = 1;
  }
  return { seed, el, rain, temp, drain, wild, flow, down, biome, river, volc };
}

// named geographic regions by flood fill of similar biomes
const R1 = ['The Whispering', 'The Hollow', 'The Sallow', 'The Grey', 'The Merry', 'The Broken', 'The Long', 'The Drowsing', 'The Kindly', 'The Crooked', 'The Forgotten', 'The Bitter', 'The Honeyed', 'The Nettled', 'The Moonlit', 'The Hungry'];
const R2 = { sea: ['Deep', 'Reach', 'Water'], lake: ['Mere', 'Tarn', 'Pool'], mountain: ['Teeth', 'Spines', 'Peaks'], forest: ['Oaks', 'Wood', 'Boughs'], birch: ['Downs', 'Birches'], pine: ['Pines', 'Heights'], marsh: ['Marsh', 'Fen', 'Mire'], moor: ['Moor', 'Heath'], dunes: ['Barrens', 'Wastes'], grass: ['Meadows', 'Plains'], tundra: ['Frost', 'Snows'] };
function nameRegions(w, rng) {
  w.region = new Int16Array(WN).fill(-1); w.regions = [];
  for (let s = 0; s < WN; s++) {
    if (w.region[s] >= 0) continue; const id = w.regions.length, b = w.biome[s], st = [s]; let n = 0; w.region[s] = id;
    while (st.length) { const i = st.pop(); n++; const x = i % WW, y = (i / WW) | 0; for (const [dx, dy] of D8.slice(0, 4)) if (inW(x + dx, y + dy)) { const j = x + dx + (y + dy) * WW; if (w.region[j] < 0 && w.biome[j] === b) { w.region[j] = id; st.push(j); } } }
    w.regions.push({ n: pick(rng, R1) + ' ' + pick(rng, R2[b]), b, size: n });
  }
}

// ---------- peoples ----------
export const PEOPLES = {
  mole: { n: 'mole-folk', civ: ['Realm', 'Delvings', 'Undermark', 'Commonwarren'], title: 'Elder', site: 'burrow', like: { forest: 3, birch: 3, pine: 4, moor: 2, grass: 2, marsh: 1 }, war: .5, life: [55, 90], c: '#e8c89a', elect: 1 },
  weasel: { n: 'weasels', civ: ['Clan', 'Pack', 'Red Company', 'Long Tooth'], title: 'Warlord', site: 'den', like: { moor: 4, dunes: 3, grass: 2, tundra: 2, pine: 1 }, war: 1.6, life: [30, 50], c: '#e0663a', foe: 1 },
  hedgehog: { n: 'hedgehogs', civ: ['Quill Road', 'Bramble League', 'Hedgemoot'], title: 'Reeve', site: 'hedge-town', like: { birch: 4, grass: 3, forest: 2 }, war: .4, life: [45, 75], c: '#a8c060', trade: 1 },
  vole: { n: 'water voles', civ: ['River Cantons', 'Reed Council', 'Paddle Guild'], title: 'Ferrymaster', site: 'river-port', like: { marsh: 3, forest: 2, birch: 2, grass: 2 }, river: 1, war: .3, life: [35, 60], c: '#60b0d8', trade: 1 },
  toad: { n: 'toads', civ: ['Bog Court', 'Croaking Throne', 'Wet Assembly'], title: 'Baron', site: 'bog-hall', like: { marsh: 6, dunes: 1, moor: 1 }, war: .7, life: [60, 130], c: '#88a048', trade: 1 },
};
const WN1 = { weasel: ['Snikt', 'Redtooth', 'Vask', 'Issen', 'Larder-Jack', 'Skiv', 'Mordle', 'Ratch', 'Sallow Meg', 'Crimp', 'Nail', 'Thresh'], hedgehog: ['Bristow', 'Prunella', 'Hodge', 'Apple Tam', 'Quillet', 'Burdock', 'Old Spindle', 'Maudlin', 'Teazle'], vole: ['Eddy', 'Rill', 'Sculla', 'Withy', 'Paddock', 'Brook', 'Tibbet', 'Osier'], toad: ['Glorp', 'Baron Wartle', 'Umbrous', 'Madam Squelch', 'Pondicus', 'Grommel', 'Slaith', 'Bulbo'] };
const EPI = ['the Stout', 'the Damp', 'Half-Ear', 'the Unwashed', 'the Clever', 'Thrice-Bitten', 'the Mild', 'the Dreadful', 'Pebble-Eyes', 'the Quiet', 'the Generous', 'Lanternjaw', 'the Tardy', 'the Bold'];
const SN = { weasel: [['Gnaw', 'Red', 'Bone', 'Skulk', 'Rip', 'Ash'], ['den', 'hole', 'scar', 'fang', 'pit']], hedgehog: [['Apple', 'Quill', 'Leaf', 'Snug', 'Bram'], ['hedge', 'ton', 'stead', 'garth', 'market']], vole: [['Reed', 'Ripple', 'Osier', 'Plash', 'Mill'], ['bank', 'ford', 'wharf', 'lock', 'weir']], toad: [['Gloop', 'Murk', 'Squelch', 'Sump', 'Ooze'], ['hall', 'mere', 'wallow', 'court', 'bog']] };
const RA = ['Patient', 'Sorrowful', 'Laughing', 'Ninth', 'Buried', 'Gilded', 'Weeping', 'Honest', 'Thirsty', 'Waking', 'Second-Best', 'Unfinished'], RB = ['Lantern', 'Root', 'Moon', 'Thumb', 'Kettle', 'Worm', 'Whisker', 'Threshold', 'Acorn', 'Hour', 'Spoon', 'Candle'], RT = ['crown', 'goblet', 'spear', 'mask', 'ring', 'chest', 'horn', 'shield', 'music box', 'walking stick'];
const BB = ['worm', 'centipede', 'heron', 'pike', 'toad', 'beetle', 'owl', 'slug', 'eel', 'hound'], BC = ['wrapped in cold mist', 'plated in rust', 'covered in blinking eyes', 'made of wet clay', 'trailing black feathers', 'glowing from within', 'dripping hot wax', 'overgrown with thorns'], BP = ['It hums as it hunts.', 'Lanterns gutter when it is near.', 'It smells of old rain.', 'It weeps constantly.', 'Its shadow moves on its own.', 'It speaks only in riddles.'];
const BN1 = ['Oth', 'Mur', 'Skar', 'Vel', 'Gru', 'Hesh', 'Nog', 'Ulm', 'Yss', 'Dra'], BN2 = ['amoth', 'gash', 'undre', 'ithrax', 'olloch', 'errow', 'umbel', 'azzik'];
export const relicName = r => `The ${pick(r, RA)} ${pick(r, RB)}`;
export const relicType = r => pick(r, RT);
export function makeBeast(r) {
  const body = pick(r, BB); return { n: pick(r, BN1) + pick(r, BN2), body, desc: `A colossal ${body} ${pick(r, BC)}. ${pick(r, BP)}`, kills: 0, alive: true };
}
export const refName = (w, ref) => { const o = getRef(w, ref); return o ? o.n : '???'; };
export function getRef(w, ref) { return ({ f: w.figs, s: w.sites, c: w.civs, a: w.relics, b: w.beasts, w: w.wars }[ref[0]] || [])[+ref.slice(1)]; }
export const plain = (w, t) => t.replace(/\{(\w\d+)\}/g, (_, r) => refName(w, r));

export function startHistory(w, years) {
  const rng = w.rng = makeRng(w.seed ^ 0xabcdef);
  nameRegions(w, rng);
  Object.assign(w, { name: `${pick(rng, ['Under', 'Mother', 'Elder', 'Lower', 'Quiet'])}${pick(rng, ['loam', 'root', 'hearth', 'mire', 'barrow', 'heath'])}`, year: 0, endYear: years, civs: [], sites: [], figs: [], relics: [], beasts: [], wars: [], events: [], siteAt: {} });
  const ages = ['mole', 'mole', 'weasel', 'weasel', 'hedgehog', 'hedgehog', 'vole', 'toad'];
  log(w, `The world of ${w.name} cooled, and things began to dig.`);
  for (let k = 0; k < 7; k++) { const land = pickLand(w, c => ['mountain', 'marsh', 'moor', 'tundra', 'pine', 'dunes'].includes(w.biome[c])); if (land < 0) continue; const b = makeBeast(rng); b.id = w.beasts.length; b.at = land; w.beasts.push(b); log(w, `{b${b.id}} stirred in ${w.regions[w.region[land]].n}. ${b.desc}`); }
  for (const p of ages) foundCiv(w, p);
  return w;
}
function log(w, t, big) { w.events.push({ y: w.year, t, big: big ? 1 : 0 }); }
function pickLand(w, ok) { let best = -1; for (let t = 0; t < 400; t++) { const i = Math.floor(rnd(w.rng) * WN); if (!BIOMES[w.biome[i]].no || w.biome[i] === 'mountain') if (ok(i) && !w.siteAt[i]) { best = i; break; } } return best; }
const distc = (a, b) => Math.hypot(a % WW - b % WW, ((a / WW) | 0) - ((b / WW) | 0));
function siteScore(w, p, i, near) {
  const P = PEOPLES[p], b = w.biome[i]; if (BIOMES[b].no || w.siteAt[i] !== undefined || !P.like[b]) return -1;
  let s = P.like[b] + (w.river[i] ? (P.river ? 6 : 2) : 0) + rnd(w.rng) * 3;
  for (const o of w.sites) if (o.pop > 0) { const d = distc(o.at, i); if (d < 3) return -1; if (d < 6 && o.p !== p) s -= 2; }
  if (near !== undefined) s -= distc(near, i) * .35; return s;
}
function placeName(w, p) { const r = w.rng; for (let t = 0; t < 20; t++) { const n = p === 'mole' ? pick(r, PL1) + pick(r, PL2) : pick(r, SN[p][0]) + pick(r, SN[p][1]); if (!w.sites.some(s => s.n === n)) return n; } return 'New ' + pick(r, PL1) + pick(r, PL2); }
function addFig(w, civ, o = {}) {
  const r = w.rng, p = w.civs[civ].p, P = PEOPLES[p];
  const base = p === 'mole' ? pick(r, NAMES) + ' ' + (o.fam || pick(r, SUR1) + pick(r, SUR2)) : pick(r, WN1[p]) + ' ' + pick(r, EPI);
  const f = { id: w.figs.length, n: base, civ, p, born: o.born ?? w.year - ri(r, 18, 30), dies: 0, dead: null, role: o.role || 'commoner', kills: 0, parent: o.parent ?? null, kids: [], spouse: null, brave: rnd(r), deeds: 0 };
  f.dies = f.born + ri(r, P.life[0], P.life[1]); w.figs.push(f); if (o.parent != null) w.figs[o.parent].kids.push(f.id); return f;
}
function foundCiv(w, p) {
  const r = w.rng; let best = -1, bs = 0;
  for (let t = 0; t < 900; t++) { const i = Math.floor(rnd(r) * WN), s = siteScore(w, p, i); if (s > bs) { bs = s; best = i; } }
  if (best < 0) return;
  const id = w.civs.length, n = p === 'weasel' ? `the ${pick(r, ['Bloodless', 'Ragged', 'Grinning', 'Sleepless', 'Rust'])} ${pick(r, PEOPLES[p].civ)}` : `the ${pick(r, ['Old', 'Western', 'Lamplit', 'Steadfast', 'Upper', 'Mossy', 'Second'])} ${pick(r, PEOPLES[p].civ)}`;
  const c = { id, n, p, sites: [], leader: null, alive: true, rel: {}, col: PEOPLES[p].c }; w.civs.push(c);
  const s = newSite(w, id, best, ri(r, 60, 140)), f = addFig(w, id, { role: PEOPLES[p].title }); c.leader = f.id;
  log(w, `{f${f.id}} gathered the ${PEOPLES[p].n} at {s${s.id}} in ${w.regions[w.region[best]].n} and founded {c${id}}.`, 1);
}
function newSite(w, civ, at, pop) { const p = w.civs[civ].p, s = { id: w.sites.length, n: placeName(w, p), civ, p, at, pop, founded: w.year, kind: PEOPLES[p].site, ruin: null }; w.sites.push(s); w.siteAt[at] = s.id; w.civs[civ].sites.push(s.id); return s; }
const liveSites = (w, c) => c.sites.map(i => w.sites[i]).filter(s => s.civ === c.id && s.pop > 0);
const nPop = (w, c) => liveSites(w, c).reduce((a, s) => a + s.pop, 0);
function kill(w, f, how) { f.dead = w.year; f.how = how; }
function livingFigs(w, c) { return w.figs.filter(f => f.civ === c.id && f.dead === null); }
function ruin(w, s, how) { s.pop = 0; s.ruin = w.year; s.how = how; const c = w.civs[s.civ]; if (!liveSites(w, c).length && c.alive) { c.alive = false; for (const f of livingFigs(w, c)) if (rnd(w.rng) < .6) kill(w, f, 'lost in the fall of their people'); log(w, `With the loss of {s${s.id}}, {c${c.id}} passed out of history.`, 1); } }

export function stepYear(w) {
  const r = w.rng; w.year++;
  for (const c of w.civs) {
    if (!c.alive) continue; const P = PEOPLES[c.p], S = liveSites(w, c); if (!S.length) continue;
    for (const s of S) {
      const cap = 150 + (w.river[s.at] ? 160 : 0) + w.rain[s.at] * 260 + (P.like[w.biome[s.at]] || 0) * 40;
      s.pop = Math.max(0, Math.round(s.pop + s.pop * .035 * (1 - s.pop / cap) + (rnd(r) - .5) * 3)); if (s.pop < 6) { log(w, `The last families left {s${s.id}}.`); ruin(w, s, 'abandoned'); }
      if (rnd(r) < .0016) { const k = Math.round(s.pop * (.2 + rnd(r) * .35)); s.pop -= k; log(w, rnd(r) < .5 ? `The ${pick(r, ['Sneezing', 'Grey', 'Itching', 'Sleeping'])} Pox carried off ${k} souls in {s${s.id}}.` : `${w.river[s.at] ? 'The river rose' : 'Heavy rains came'} and drowned the lower halls of {s${s.id}}. ${k} were lost.`); }
      if (c.p === 'mole' && w.year - s.founded > 60 && rnd(r) < .0011) { const k = Math.round(s.pop * .6); s.pop -= k; log(w, `{s${s.id}} dug too deep after heartsilver. Something unlit came up the shafts and ${k} moles were never seen again.`, 1); if (s.pop < 40) ruin(w, s, 'dug too deep'); }
    }
    // people
    let figs = livingFigs(w, c);
    for (const f of figs) if (w.year >= f.dies) { kill(w, f, 'old age'); if (f.role !== 'commoner') log(w, `{f${f.id}}, ${f.role.toLowerCase()} of {c${c.id}}, died in bed aged ${w.year - f.born}.`); }
    figs = figs.filter(f => f.dead === null);
    if (figs.length < 14 && rnd(r) < .3) figs.push(addFig(w, c.id, { role: rnd(r) < .35 ? 'champion' : 'commoner' }));
    for (const f of figs) {
      const age = w.year - f.born;
      if (f.spouse === null && age > 18 && age < 45 && rnd(r) < .05) { const m = figs.find(o => o !== f && o.spouse === null && w.year - o.born > 18 && o.parent !== f.id && f.parent !== o.id && (o.parent === null || o.parent !== f.parent)); if (m) { f.spouse = m.id; m.spouse = f.id; log(w, `{f${f.id}} married {f${m.id}}.`); } }
      if (f.spouse !== null && w.figs[f.spouse].dead === null && age < 45 && f.kids.length < 4 && figs.length < 22 && rnd(r) < .05) { const k = addFig(w, c.id, { born: w.year, parent: f.id, fam: c.p === 'mole' ? f.n.split(' ').pop() : undefined, role: 'commoner' }); w.figs[f.spouse].kids.push(k.id); figs.push(k); }
      if (age > 20 && c.p === 'mole' && rnd(r) < .0045 || age > 20 && c.p !== 'mole' && rnd(r) < .0006) {
        const s = pick(r, liveSites(w, c)); if (s) { const a = { id: w.relics.length, n: relicName(r), type: relicType(r), maker: f.id, made: w.year, at: s.id, state: 'held at' }; w.relics.push(a); f.role = f.role === 'commoner' ? 'relic-maker' : f.role; log(w, c.p === 'mole' ? `{f${f.id}} heard the Hum, shut the door for ${ri(r, 3, 40)} days, and emerged with {a${a.id}}, a ${a.type}.` : `{f${f.id}} presented {a${a.id}}, a ${a.type}, to {s${s.id}}.`); }
      }
      if (age > 20 && f.role === 'champion' && rnd(r) < .012) hunt(w, c, f);
    }
    // succession
    const L = c.leader !== null ? w.figs[c.leader] : null;
    if (!L || L.dead !== null) {
      const adults = livingFigs(w, c).filter(f => w.year - f.born > 16); let n = L && !P.elect ? adults.find(f => f.parent === L.id) : null; const heir = !!n;
      if (!n) n = adults.length ? pick(r, adults) : addFig(w, c.id); n.role = P.title; c.leader = n.id;
      log(w, heir ? `{f${n.id}} inherited the leadership of {c${c.id}} from {f${L.id}}.` : P.elect ? `{f${n.id}} was elected Elder of {c${c.id}}, promising ${pick(r, ['wider tunnels', 'cheaper stout', 'a ban on whistling', 'no more beet soup', 'peace', 'better hats'])}.` : `{f${n.id}} seized the leadership of {c${c.id}}.`);
    }
    // expansion
    const big = S.filter(s => s.pop > 190); if (big.length && S.length < 9 && rnd(r) < .06) {
      const from = pick(r, big); let best = -1, bs = -3;
      for (let t = 0; t < 120; t++) { const x = from.at % WW + ri(r, -11, 11), y = ((from.at / WW) | 0) + ri(r, -11, 11); if (!inW(x, y)) continue; const i = x + y * WW, sc = siteScore(w, c.p, i, from.at); if (sc > bs && sc !== -1) { bs = sc; best = i; } }
      if (best >= 0) { const n = ri(r, 30, 60); from.pop -= n; const s = newSite(w, c.id, best, n); log(w, `Settlers from {s${from.id}} founded {s${s.id}} in ${w.regions[w.region[best]].n}.`); }
    }
    // diplomacy
    if (rnd(r) < .05) {
      const others = w.civs.filter(o => o.alive && o.id !== c.id && !w.wars.some(v => v.end === null && ((v.a === c.id && v.b === o.id) || (v.b === c.id && v.a === o.id))));
      const o = others.map(o => [o, minDist(w, c, o)]).sort((a, b) => a[1] - b[1])[0];
      if (o && o[1] < 22) {
        const hate = P.war * .35 + (c.p !== o[0].p ? .1 : -.1) - (c.rel[o[0].id] || 0) * .15;
        if (rnd(r) < hate) startWar(w, c, o[0]); else if ((c.rel[o[0].id] || 0) < 3 && !P.foe && rnd(r) < .5) { c.rel[o[0].id] = (c.rel[o[0].id] || 0) + 1; o[0].rel[c.id] = c.rel[o[0].id]; log(w, `{c${c.id}} and {c${o[0].id}} ${pick(r, ['opened a trade road', 'signed an accord', 'exchanged gifts of cheese', 'agreed on the price of salt'])}.`); }
      }
    }
  }
  for (const v of w.wars) if (v.end === null) battle(w, v);
  // beasts
  for (const b of w.beasts) if (b.alive && rnd(r) < .022) {
    const near = w.sites.filter(s => s.pop > 0).sort((a, q) => distc(a.at, b.at) - distc(q.at, b.at)).slice(0, 3); if (!near.length) continue;
    const s = pick(r, near), k = Math.min(s.pop, Math.round(s.pop * (.1 + rnd(r) * .4)) + 3); s.pop -= k; b.kills += k;
    const def = livingFigs(w, w.civs[s.civ]).filter(f => f.role === 'champion' && w.year - f.born > 18)[0];
    if (def && rnd(r) < .3) { b.alive = false; b.died = w.year; def.kills++; def.deeds++; def.role = 'beast-slayer'; log(w, `{b${b.id}} fell upon {s${s.id}}, killing ${k}, until {f${def.id}} struck it down with a ${pick(r, ['maul', 'spear', 'soup ladle', 'broken stool', 'borrowed shovel'])}.`, 1); }
    else { if (def && rnd(r) < .5) { kill(w, def, `slain by ${b.n}`); } const a = w.relics.find(a => a.at === s.id && a.state === 'held at'); if (a && rnd(r) < .5) { a.state = 'hoarded by'; a.at = null; a.beast = b.id; } log(w, `{b${b.id}} came to {s${s.id}} and killed ${k}${def && def.dead === w.year ? `, {f${def.id}} among them` : ''}${a && a.beast === b.id ? `, and carried off {a${a.id}}` : ''}.`, 1); if (s.pop < 12) { log(w, `{s${s.id}} was left in ruins.`); ruin(w, s, `destroyed by ${b.n}`); } }
  }
  if (w.beasts.filter(b => b.alive).length < 3 && rnd(r) < .02) { const at = pickLand(w, () => true); if (at >= 0) { const b = makeBeast(r); b.id = w.beasts.length; b.at = at; w.beasts.push(b); log(w, `{b${b.id}} clawed its way up from the dark beneath ${w.regions[w.region[at]].n}.`, 1); } }
}
function hunt(w, c, f) { const b = w.beasts.filter(b => b.alive)[0]; if (!b) return; const r = w.rng; if (rnd(r) < .2 + f.brave * .2) { b.alive = false; b.died = w.year; f.kills++; f.role = 'beast-slayer'; const a = w.relics.find(a => a.beast === b.id && a.state === 'hoarded by'), s = liveSites(w, c)[0]; log(w, `{f${f.id}} tracked {b${b.id}} to its lair and killed it${a && s ? `, bringing home {a${a.id}}` : ''}.`, 1); if (a && s) { a.state = 'held at'; a.at = s.id; } } else { b.kills++; kill(w, f, `slain hunting ${b.n}`); log(w, `{f${f.id}} went looking for {b${b.id}}, and found it.`); } }
function minDist(w, a, b) { let m = 99; for (const s of liveSites(w, a)) for (const t of liveSites(w, b)) m = Math.min(m, distc(s.at, t.at)); return m; }
function startWar(w, a, b) {
  const r = w.rng, v = { id: w.wars.length, n: `the War of the ${pick(r, ['Stolen Cheese', 'Three Ditches', 'Broken Lantern', 'Left Paw', 'Empty Barrel', 'Wet Boots', 'Insulted Aunt', 'Last Acorn', 'Two Bridges', 'Salted Well'])}`, a: a.id, b: b.id, start: w.year, end: null, battles: 0, dead: 0, sa: 0, sb: 0 };
  if (w.wars.some(o => o.n === v.n)) v.n = v.n.replace('the War', `the ${pick(r, ['Second', 'Other', 'Renewed', 'Autumn', 'Bitter'])} War`); w.wars.push(v); a.rel[b.id] = b.rel[a.id] = -2;
  log(w, `{c${a.id}} marched on {c${b.id}} over ${pick(r, ['a disputed bridge', 'an insult at a wedding', 'grazing rights', 'a stolen relic', 'hunger', 'nothing anyone can remember'])}. So began {w${v.id}}.`, 1);
}
function battle(w, v) {
  const r = w.rng; let A = w.civs[v.a], B = w.civs[v.b]; if (!A.alive || !B.alive) { v.end = w.year; return; }
  if (rnd(r) < .3) [A, B] = [B, A]; const from = liveSites(w, A), to = liveSites(w, B); if (!from.length || !to.length) { v.end = w.year; return; }
  if (rnd(r) < .6) {
    let bs = null, bd = 99, bf = from[0]; for (const s of from) for (const t of to) { const d = distc(s.at, t.at); if (d < bd) { bd = d; bs = t; bf = s; } }
    const pa = nPop(w, A) * PEOPLES[A.p].war * (.5 + rnd(r)), pd = (bs.pop * 1.6 + nPop(w, B) * .4) * (.5 + PEOPLES[B.p].war * .5) * (.5 + rnd(r));
    const la = Math.min(bf.pop - 5, ri(r, 5, 40)), ld = Math.min(bs.pop, ri(r, 8, 60)); bf.pop -= Math.max(0, la); bs.pop -= ld; v.dead += Math.max(0, la) + ld; v.battles++;
    const hero = f => livingFigs(w, f).filter(x => x.role === 'champion' && w.year - x.born > 18); const ha = hero(A)[0], hb = hero(B)[0]; let tail = '';
    if (ha && hb && rnd(r) < .5) { const [k, d] = rnd(r) < .5 ? [ha, hb] : [hb, ha]; kill(w, d, `slain by ${k.n}`); k.kills++; tail = ` {f${k.id}} slew {f${d.id}} before the gates.`; }
    if (pa > pd) {
      A.id === v.a ? v.sa++ : v.sb++; const a = w.relics.find(a => a.at === bs.id && a.state === 'held at'); if (a && rnd(r) < .7) { a.at = bf.id; tail += ` {a${a.id}} was carried off to {s${bf.id}}.`; }
      if (rnd(r) < .35) { bs.civ = A.id; A.sites.push(bs.id); log(w, `{c${A.id}} took {s${bs.id}} from {c${B.id}}.${tail}`, 1); if (!liveSites(w, B).length) { B.alive = false; log(w, `{c${B.id}} was no more.`, 1); } }
      else if (bs.pop < 45) { log(w, `{c${A.id}} razed {s${bs.id}}.${tail}`, 1); ruin(w, bs, `razed by ${A.n}`); } else { bs.pop -= Math.round(bs.pop * .2); log(w, `{c${A.id}} sacked {s${bs.id}}.${tail}`); }
    } else log(w, `{c${B.id}} held {s${bs.id}} against {c${A.id}}. ${Math.max(0, la) + ld} fell.${tail}`);
  }
  if (rnd(r) < .1 + v.battles * .04) { v.end = w.year; const win = v.sa === v.sb ? null : v.sa > v.sb ? v.a : v.b; log(w, win === null ? `{w${v.id}} ended in a weary truce after ${v.dead} deaths.` : `{w${v.id}} ended. {c${win}} had the better of it. ${v.dead} dead.`, 1); }
}
export function ageName(w) { const n = w.beasts.filter(b => b.alive).length; return n >= 6 ? 'the Age of Dreads' : n >= 4 ? 'the Age of Lanterns' : n >= 2 ? 'the Age of Hedges' : 'the Quiet Age'; }

// what a prospective site looks like, and who is nearby
export function siteInfo(w, x, y) {
  const i = x + y * WW, b = w.biome[i], B = BIOMES[b], near = k => { let best = null, bd = 1e9; for (const c of w.civs) if (c.alive && k(c)) for (const s of liveSites(w, c)) { const d = distc(s.at, i); if (d < bd) { bd = d; best = c; } } return best && { civ: best.id, d: Math.round(bd) }; };
  const foe = near(c => PEOPLES[c.p].foe), wild = w.wild[i], beasts = w.beasts.filter(q => q.alive).map(q => [q.id, distc(q.at, i)]).sort((a, c) => a[1] - c[1]);
  const risk = (foe ? Math.max(0, 14 - foe.d) / 7 : 0) + wild * 1.6 + (beasts[0] && beasts[0][1] < 8 ? .8 : 0);
  return { x, y, i, biome: b, ok: !B.no && w.siteAt[i] === undefined, taken: w.siteAt[i], region: w.regions[w.region[i]].n, seed: (w.seed ^ Math.imul(i + 1, 73856093)) >>> 0, brook: !!w.river[i] || w.rain[i] > .5 || !!B.wet, metal: hash2(x, y, w.seed + 4) + w.el[i] > 1.05 ? 'Rich' : 'Fair', marble: hash2(x, y, w.seed + 5) > .5, soil: B.soil, wild, temp: w.temp[i], risk, danger: risk < .9 ? 'Low' : risk < 1.8 ? 'Moderate' : 'High', foe, home: near(c => c.p === 'mole'), traders: ['hedgehog', 'vole', 'toad'].map(p => near(c => c.p === p)).filter(Boolean), beast: beasts[0] ? beasts[0][0] : null };
}
export function packWorld(w) { const o = { ...w }; for (const k in o) if (ArrayBuffer.isView(o[k])) o[k] = { _t: o[k].constructor.name, d: Array.from(o[k], v => Math.round(v * 1e4) / 1e4) }; return o; }
export function unpackWorld(o) { const T = { Float32Array, Int32Array, Uint8Array, Int16Array }, w = { ...o }; for (const k in w) if (w[k] && w[k]._t) w[k] = T[w[k]._t].from(w[k].d); return w; }
