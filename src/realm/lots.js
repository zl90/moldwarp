// What every square of the world map is like for those who want to own it: who guards it, what it gives, and what it is worth.
// The answer comes from the land itself, so the server and every page work out the same thing, and nobody has to send it.
import { hash2 } from '../rng.js';
import { BIOMES } from '../data/biomes.js';
import { WORTH } from '../data/creatures.js';

// ---- goods ----
// l: what comes home for one share. food: it goes into the larder in one heap. metal: a cave makes more of it.
export const RES = {
  timber: { n: 'timber', l: ['log', '', 1.5] }, stone: { n: 'stone', l: ['block', '', 1.5], metal: 1 }, clay: { n: 'clay', l: ['clay', 'nothing', 1.5], metal: 1 },
  copper: { n: 'copper', l: ['bar', 'copper', 1], metal: 1 }, tin: { n: 'tin', l: ['bar', 'tin', 1], metal: 1 }, iron: { n: 'iron', l: ['bar', 'iron', 1], metal: 1 },
  silver: { n: 'silver', l: ['bar', 'silver', 1], metal: 1 }, gold: { n: 'gold', l: ['bar', 'gold', 1], metal: 1 }, coal: { n: 'charcoal', l: ['charcoal', 'nothing', 1.5], metal: 1 },
  gems: { n: 'gems', l: ['gem', '', 1] }, fish: { n: 'fish', l: ['fish', 'brook trout', 3], food: 1 }, grain: { n: 'grain', l: ['crop', 'barrowcorn', 4], food: 1 }, fruit: { n: 'berries', l: ['crop', 'hedgeberry', 4], food: 1 },
  honey: { n: 'honey', l: ['honey', 'honey', 2], food: 1 }, rice: { n: 'rice', l: ['crop', 'marsh rice', 4], food: 1 }, hide: { n: 'leather', l: ['hide', 'hide', 1] },
  wool: { n: 'woollen cloth', l: ['cloth', 'wool', 1] }, flax: { n: 'linen cloth', l: ['cloth', 'linen', 1] }, dye: { n: 'dye', l: ['dye', 'dimble dye', 1] }, silk: { n: 'web silk', l: ['cloth', 'web silk', 1] },
  glass: { n: 'glass', l: ['glass', 'clear glass', 1] }, heart: { n: 'heartsilver', l: ['bar', 'heartsilver', 1], metal: 1 },
};
const WOOD = { forest: 'oak', birch: 'birch', pine: 'pine', fernwood: 'ferntree', mangrove: 'willow', marsh: 'willow', savanna: 'ash', grass: 'ash' };
const STONE = { desert: 'sandstone', dunes: 'sandstone', mountain: 'granite', tundra: 'slate' };
// How likely each kind of goods is, in parts of a hundred.
const GROWS = {
  forest: { timber: 50, fruit: 18, honey: 14, hide: 18 }, birch: { timber: 46, honey: 24, fruit: 16, dye: 14 }, pine: { timber: 56, hide: 30, fruit: 14 }, fernwood: { timber: 46, fruit: 22, silk: 14, dye: 18 },
  mangrove: { timber: 34, fish: 40, rice: 26 }, marsh: { rice: 40, fish: 24, coal: 20, dye: 16 }, moor: { wool: 42, coal: 34, hide: 24 }, grass: { grain: 44, wool: 24, flax: 18, honey: 14 },
  savanna: { hide: 44, grain: 30, flax: 26 }, desert: { glass: 46, gems: 22, copper: 32 }, dunes: { glass: 44, clay: 40, tin: 16 }, tundra: { hide: 66, wool: 18, coal: 16 },
  glacier: { gems: 52, silver: 48 }, mountain: { iron: 32, stone: 16, copper: 17, tin: 10, coal: 11, silver: 9, gold: 5 }, lake: { fish: 100 }, sea: { fish: 100 },
};
const ORES = { stone: 40, iron: 20, copper: 18, coal: 14, tin: 8 }, RICH = new Set(['iron', 'silver', 'gold', 'gems', 'silk']);
const draw = (T, v) => { let x = v * Object.values(T).reduce((a, b) => a + b, 0); for (const k in T) { x -= T[k]; if (x < 0) return k; } return Object.keys(T)[0]; };

// ---- tiers and wonders ----
export const TIERS = ['', 'Easy', 'Fair', 'Hard', 'Deadly', 'Legendary'];
export const POINTS = [0, 1, 2, 3, 5, 8], WONDER = 3; // for the score
const SHARE = [0, 1, 1.5, 2, 3, 4], MIGHT = [0, 0, 18, 48, 105, 200]; // how much the land gives, and how strong its guards are
// Each kind of landmark gives its owner something that no other land gives. Two of a kind do not count twice.
export const BOON = {
  stones: 'You can have 1 more war party out.', spring: 'Your wounded fighters heal twice as fast in camp.', oak: 'Your moles are happier.', falls: 'Your land gives twice as much food.',
  cave: 'Your land gives half as much stone and metal again.', chasm: 'You get 2 more gems every 7 days.', volcano: 'You get 2 bars of steel every 7 days.', peak: 'You can own 5 more squares of land.', isle: 'You get a jewel every 7 days.',
};
export const RANKS = [
  { n: 'Homestead', at: 0 }, { n: 'Holding', at: 25, folk: 2 }, { n: 'Shire', at: 60, folk: 3 }, { n: 'March', at: 120, folk: 4 }, { n: 'High Burrow', at: 200, folk: 5 }, { n: 'Crownland', at: 320, folk: 6 },
];
export const RANK_LAND = 3; // squares that each rank adds to the limit
export const rankFor = pts => { let k = 0; while (k + 1 < RANKS.length && pts >= RANKS[k + 1].at) k++; return k; };
// What a war party can build on the land of its owner, while it camps there. work: how long one fighter would need, in beats.
export const POSTS = {
  lodge: { bit: 1, n: 'Lodge', need: [['log', 15]], work: 600, say: 'The land gives twice as many goods.', done: 'This land gives twice as many goods now.' },
  fort: { bit: 2, n: 'Fort', need: [['block', 40], ['log', 10]], work: 1800, say: 'Six guards live there. Anybody who wants this land must break the gate and beat them.', done: 'Six guards moved in, and they defend this land for you.' },
};
export const MILITIA = 6, CREW = 12; // guards in a fort, and the most who can work on one square at the same time
// What travellers must bring, by the item that is asked for. `food` is anything that can be eaten.
export const NEED = { log: ['log', 'logs'], cloth: ['piece of cloth or leather', 'pieces of cloth or leather'], food: ['portion of food', 'portions of food'], block: ['stone block', 'stone blocks'], bar: ['metal bar', 'metal bars'] };
export const needWord = l => l.map(([k, n]) => `${n} ${NEED[k][n === 1 ? 0 : 1]}`).join(' and ');
const HARD = {
  sea: { need: [['log', 6]], say: 'Your squads must build rafts to get about here.' }, lake: { need: [['log', 4]], say: 'Your squads must build rafts to get about here.' },
  mountain: { need: [['cloth', 2], ['food', 10]], say: 'Nothing grows on these cliffs, so your squads must bring warm cloth and food.' }, glacier: { need: [['cloth', 4], ['food', 10]], say: 'It is bitterly cold, so your squads must bring warm cloth and food.' },
};
const WANTS = [[['food', 15]], [['cloth', 4]], [['block', 6]], [['log', 8]], [['bar', 3]]];
const PACKS = {
  pine: ['wolfling'], tundra: ['wolfling'], moor: ['wolfling'], birch: ['wolfling', 'boar'], mountain: ['wolfling', 'crawler'], glacier: ['wolfling'], forest: ['boar', 'wolfling'], grass: ['boar', 'adder'], savanna: ['boar', 'monitor'],
  desert: ['monitor', 'adder'], dunes: ['adder', 'monitor'], fernwood: ['monitor', 'adder'], mangrove: ['monitor'], marsh: ['adder', 'monitor'],
};
const LVL = 1.2; // how much stronger each level makes a fighter, as in mightOf
const MANY = { wolfling: ['wolf', 'wolves'], boar: ['wild boar', 'wild boars'], monitor: ['monitor lizard', 'monitor lizards'], adder: ['adder', 'adders'], gloomspider: ['gloom spider', 'gloom spiders'], crawler: ['cave crawler', 'cave crawlers'], deepone: ['drowned walker', 'drowned walkers'], husk: ['walking corpse', 'walking corpses'], wildcat: ['wildcat', 'wildcats'], emberling: ['emberling', 'emberlings'], outlaw: ['outlaw', 'outlaws'], unlit: ['unlit one', 'unlit ones'], lesser: ['monster', 'monsters'], dread: ['monster', 'monsters'], militia: ['guard', 'guards'], soldier: ['soldier', 'soldiers'] };
export const guardsWord = g => g.map(q => q.name || `${q.n} ${(MANY[q.k] || [q.k, `${q.k}s`])[q.n === 1 ? 0 : 1]}`).join(' and ');

// ---- the land ----
const known = new WeakMap();
function bookOf(w) { // where the landmarks and the monsters are, and every square that somebody asked about
  let b = known.get(w);
  if (b) return b;
  b = { lots: new Map(), marks: new Map(), beasts: new Map() };
  for (const m of w.marks || []) if (BOON[m.k] && !b.marks.has(m.at)) b.marks.set(m.at, m);
  for (const q of w.beasts) if (q.alive) { const o = b.beasts.get(q.at); if (!o || (o.rank !== 'dread' && q.rank === 'dread')) b.beasts.set(q.at, q); }
  known.set(w, b);
  return b;
}
export const marksOf = w => bookOf(w).marks;
export const beastsOf = w => bookOf(w).beasts;
// k: the challenge. t: how hard, 1 to 5. res: the goods. g: the guards. s: their strength. need: what to bring. men: the fewest that can go. stay: beats in camp.
export function lotAt(w, sq, slain = null) {
  const b = bookOf(w), key = slain && slain.length && b.beasts.has(sq) && slain.includes(b.beasts.get(sq).id) ? -sq - 1 : sq;
  let l = b.lots.get(key);
  if (!l) { if (b.lots.size > 6000) b.lots.clear(); l = make(w, sq, b, key < 0); b.lots.set(key, l); }
  return l;
}
function make(w, sq, b, dead) {
  const x = sq % w.ww, y = Math.floor(sq / w.ww), h = n => hash2(x + n * 17, y + n * 31, w.seed + 900 + n), biome = w.biome[sq], wild = w.wild[sq], blight = w.blight[sq];
  const mark = b.marks.get(sq) || null, beast = dead ? null : b.beasts.get(sq) || null, id = w.siteAt[sq], site = id === undefined ? null : w.sites[id], bare = !!BIOMES[biome].no;
  let res = draw(GROWS[biome] || GROWS.grass, h(1));
  if (!bare && w.el[sq] > .56 && h(2) < .45) res = draw(ORES, h(3));
  if (!bare && w.river[sq] && h(2) > .8) res = 'fish';
  const o = { sq, k: 'quiet', t: 1, res, mark, beast: null, site: null, g: [], s: 0, need: [], men: 1, stay: 15, waves: 1, biome };
  if (site && site.kind === 'spire' && site.ruin === null) { o.site = site; o.res = 'heart'; return guard(o, 'spire', 5, [{ k: 'unlit', n: 6, lvl: 5 }]); }
  if (beast) return lair(o, beast, h);
  if (site && !(site.pop > 0)) { o.site = site; const t = h(4) < .35 ? 4 : 3; return blight > .55 || h(5) < .4 ? walkers(o, t, h) : outlaws(o, t, h, 'ruin'); }
  if (mark) return wonder(o, mark, h, bare, biome);
  if (bare && !(wild > .6 && h(6) < .4 && PACKS[biome])) return Object.assign(o, { k: 'hard', t: 2, need: HARD[biome].need, men: biome === 'lake' || biome === 'sea' ? 2 : 3, stay: 45 });
  if (blight > .64) return walkers(o, wild > .6 ? 3 : 2 + (h(4) < .25 ? 1 : 0), h);
  let odds = .72;
  if (wild < .4) odds = .25; else if (wild <= .6) odds = .45;
  if (RICH.has(res)) odds += .3;
  if (h(5) >= odds) return wild < .62 && h(6) < .16 ? Object.assign(o, { k: 'folk', t: 2, need: WANTS[Math.floor(h(7) * WANTS.length)] }) : o;
  let t = 2;
  if (h(4) < (wild > .6 ? .5 : .16)) t = 3;
  if (wild > .66 && h(8) < .22) t = 4;
  return h(9) < .34 ? outlaws(o, t, h, 'camp') : pack(o, t, h, PACKS[biome] || PACKS.grass);
}
const guard = (o, k, t, g) => Object.assign(o, { k, t, g, s: strengthOf(g) });
const aim = (t, h) => MIGHT[t] * (.8 + h(10) * .4);
// So many of one kind that they are about as strong as they are meant to be. When there are too many of them, they are fewer and tougher.
function some(k, might) {
  let lvl = 0;
  while (might / (WORTH[k] + lvl * LVL) > 12 && lvl < 9) lvl++;
  return { k, n: Math.max(1, Math.min(16, Math.round(might / (WORTH[k] + lvl * LVL)))), ...(lvl ? { lvl } : {}) };
}
function pack(o, t, h, kinds) {
  const m = aim(t, h), a = kinds[Math.floor(h(11) * kinds.length)], b = kinds.find(k => k !== a);
  return guard(o, 'beasts', t, t > 2 && b ? [some(a, m * .65), some(b, m * .35)] : [some(a, m)]);
}
function walkers(o, t, h) { return guard(o, 'dead', t, [some('husk', aim(t, h))]); }
const TIMES = [0, 0, 0, 1, 3, 5], EACH = [0, 0, 7.5, 11, 14.5, 19];
function outlaws(o, t, h, what) { return Object.assign(guard(o, 'outlaws', t, [{ k: 'outlaw', n: Math.max(2, Math.round(aim(t, h) / EACH[t])), y: TIMES[t], t }]), { what }); }
function lair(o, b, h) {
  o.beast = b;
  if (b.rank === 'dread') return guard(o, 'lair', 5, [{ k: 'dread', n: 1, lvl: 9, name: b.n, beast: b.id }, { k: 'crawler', n: 4 + Math.floor(h(4) * 4), lvl: 2 }]);
  return guard(o, 'lair', 4, [{ k: 'lesser', n: 1, lvl: 6, name: b.n, beast: b.id }, some(b.id % 2 ? 'wolfling' : 'boar', 55)]);
}
function wonder(o, m, h, bare, biome) {
  const t = h(4) < .4 ? 4 : 3, s = aim(t, h);
  switch (m.k) {
    case 'stones': return Object.assign(guard(o, 'vigil', t, [some('husk', s * .62)]), { waves: 3 });
    case 'peak': return Object.assign(guard(o, 'vigil', t, [some('wolfling', s * .62)]), { waves: 3, need: HARD.mountain.need, men: 3 });
    case 'cave': return guard(o, 'beasts', t, [some('gloomspider', s)]);
    case 'chasm': return guard(o, 'beasts', t, [some('crawler', s)]);
    case 'falls': return guard(o, 'beasts', t, [some('deepone', s)]);
    case 'volcano': return guard(o, 'beasts', 4, [{ k: 'lesser', n: 1, lvl: 2, name: 'a horror of living fire', power: 'fire' }, { k: 'emberling', n: 7, lvl: 6 }]);
    case 'oak': return guard(o, 'beasts', t, [some('wildcat', s)]);
    case 'isle': return Object.assign(outlaws(o, t, h, 'pirate'), { need: HARD.sea.need, men: 3 });
    case 'spring': return pack(o, 3, h, bare ? PACKS.mountain : PACKS[biome] || PACKS.grass);
    default: return o;
  }
}
const OURS = { militia: 21, soldier: 14 };
const each = q => (q.k === 'outlaw' ? EACH[q.t] : (WORTH[q.k] || OURS[q.k]) + (q.lvl || 0) * LVL);
export const strengthOf = g => Math.round(g.reduce((a, q) => a + each(q) * q.n, 0));

// ---- what it is worth ----
export const pointsOf = l => POINTS[l.t] + (l.mark ? WONDER : 0);
const material = (l, res) => { if (res === 'timber') return WOOD[l.biome] || 'oak'; if (res === 'stone') return STONE[l.biome] || 'limestone'; return ['garnet', 'amber', 'moss agate', 'moonstone', 'amethyst', 'fire opal', 'sapphire'][l.sq % 7]; };
export const shares = l => SHARE[l.t];
// The goods of so many shares as a list for the cart. Things that cannot lie in one heap come one by one.
export function cart(l, n, res = l.res) {
  const [t, m, one] = RES[res].l, k = Math.floor(one * n + .5), mat = m || material(l, res);
  if (k < 1) return [];
  return RES[res].food ? [[t, mat, k]] : Array.from({ length: k }, () => [t, mat, 1]);
}
export const titleOf = l => {
  if (l.beast) return `The lair of ${l.beast.n}`;
  if (l.site) return l.k === 'spire' ? `${l.site.n}, a dark spire` : `The ruins of ${l.site.n}`;
  return l.mark ? l.mark.n[0].toUpperCase() + l.mark.n.slice(1) : '';
};

// ---- who stands in the way now ----
export const DAYS = 60, TAME = 14 * DAYS; // beats in a day, and how long land that nobody owns stays free of guards
// q: the owner now, or nothing. o: what happened to this square so far (R.lots). now: the beat.
export function dareOf(l, q, o, now) {
  if (q && q.kind === 'player') return o && o.lv & POSTS.fort.bit ? foes(l, 'fort', [{ k: 'militia', n: MILITIA }]) : free(l);
  if (q && q.kind === 'lord') return foes(l, 'patrol', [{ k: 'soldier', n: 4 + Math.round(q.power || 0) }]);
  if (o && o.c > now) return free(l);
  if (o && o.g && o.g.until > now) return { ...l, s: o.g.s, left: o.g.n, until: o.g.until };
  return l;
}
const foes = (l, k, g) => ({ ...l, k, g, s: strengthOf(g), need: [], men: 1, waves: 1 });
const free = l => ({ ...l, k: 'quiet', g: [], s: 0, need: [], men: 1, stay: 15, waves: 1 });

// ---- what a whole country gives ----
// lands: the squares of one owner. homes: the burrow and the towns, which the carts must reach. lots: R.lots.
export function harvest(w, lands, homes, lots, slain) {
  const own = new Set(lands), near = new Set(), q = homes.filter(sq => own.has(sq)), by = new Map(), kinds = new Set(), n = new Map(), heap = new Map();
  for (const sq of q) near.add(sq);
  while (q.length) {
    const sq = q.pop(), x = sq % w.ww;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = sq + dx + dy * w.ww; if (x + dx >= 0 && x + dx < w.ww && own.has(j) && !near.has(j)) { near.add(j); q.push(j); } }
  }
  for (const sq of lands) { const l = lotAt(w, sq, slain); by.set(sq, l); if (l.mark) kinds.add(l.mark.k); if (!homes.includes(sq)) n.set(l.res, (n.get(l.res) || 0) + 1); }
  let pts = 0;
  for (const [sq, l] of by) {
    pts += pointsOf(l);
    if (homes.includes(sq)) continue;
    const R = RES[l.res], v = giveOf(l, { lodge: lots[sq] && lots[sq].lv & POSTS.lodge.bit, far: !near.has(sq), set: n.get(l.res) >= SET, boon: (R.food && kinds.has('falls') && 2) || (R.metal && kinds.has('cave') && 1.5) || 1 }), k = `${l.res}|${R.l[1] || material(l, l.res)}`;
    const o = heap.get(k) || { l, v: 0 };
    o.v += v; heap.set(k, o);
  }
  const list = [...heap.values()].flatMap(o => cart(o.l, RES[o.l.res].food ? o.v : Math.min(o.v, MOST / RES[o.l.res].l[2])));
  if (kinds.has('chasm')) list.push(['gem', 'sapphire', 1], ['gem', 'amethyst', 1]);
  if (kinds.has('volcano')) list.push(['bar', 'steel', 1], ['bar', 'steel', 1]);
  if (kinds.has('isle')) list.push(['jewel', 'silver', 1, { q: 3 }]);
  return { list, pts, boons: [...kinds].sort(), res: n, far: lands.filter(sq => !near.has(sq)) };
}
export const SET = 3, VARIETY = 6, MOST = 16; // lands of one kind that work together, kinds of goods that make moles happy, and the most of one thing on a cart
export const giveOf = (l, o) => shares(l) * (o.lodge ? 2 : 1) * (o.far ? .5 : 1) * (o.set ? 1.5 : 1) * (o.boon || 1);
