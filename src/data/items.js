// Items. cat: stockpile category. g: ASCII glyph. v: base value. q: 1 if craftsmanship varies.
import { MATS } from './materials.js';
export const CATS = {
  stone: 'Stone', wood: 'Wood', ore: 'Ore & fuel', bars: 'Bars & blocks', gems: 'Gems', food: 'Food', seeds: 'Seeds & spores', drink: 'Drink', cont: 'Barrels, bins & bags', furn: 'Furniture',
  cloth: 'Cloth & leather', goods: 'Finished goods', dress: 'Clothing', gear: 'Weapons & armour', animal: 'Animals & cages', corpse: 'Dead bodies', refuse: 'Rubbish',
};
const W1 = (n, g, v, o) => ({ n, cat: 'gear', g, v, wear: 'weapon', q: 1, ...o });
const A1 = (n, g, v, o) => ({ n, cat: 'gear', g, v, q: 1, armour: 1, ...o });
const FU = (n, g, v, o) => ({ n, cat: 'furn', g, v, q: 1, ...o });
export const ITEMS = {
  boulder: { n: 'boulder', cat: 'stone', g: '•', v: 1 }, block: { n: 'block', cat: 'bars', g: '▪', v: 2 }, log: { n: 'log', cat: 'wood', g: '=', v: 2 },
  ore: { n: '', cat: 'ore', g: '*', v: 1 }, charcoal: { n: 'charcoal', cat: 'ore', g: '*', v: 3, nomat: 1 }, bar: { n: 'bar', cat: 'bars', g: '≡', v: 2 },
  gem: { n: 'rough', pre: 1, cat: 'gems', g: '◊', v: 1 }, cutgem: { n: 'cut', pre: 1, cat: 'gems', g: '♦', v: 3, q: 1 },
  crop: { n: '', cat: 'food', g: '%', v: 1, eat: 1 }, seed: { n: 'spores', cat: 'seeds', g: ':', v: .5 }, meat: { n: 'meat', cat: 'food', g: '%', v: 2, eat: 1, nomat: 1 }, fish: { n: '', cat: 'food', g: 'α', v: 2, eat: 1 },
  egg: { n: 'eggs', cat: 'food', g: '°', v: 2, eat: 1, nomat: 1 }, cheese: { n: 'cheese', cat: 'food', g: '%', v: 3, eat: 2, nomat: 1 }, honey: { n: 'honey', cat: 'food', g: '%', v: 3, eat: 2, nomat: 1 }, flour: { n: 'flour', pre: 0, cat: 'food', g: '%', v: 3, nomat: 1 }, meal: { n: 'hot meal', cat: 'food', g: '%', v: 6, eat: 3, nomat: 1, q: 1 },
  milk: { n: 'pail of milk', cat: 'food', g: 'u', v: 3, nomat: 1 }, tallow: { n: 'tallow', cat: 'food', g: '%', v: 1, nomat: 1 }, oil: { n: 'jug of oil', cat: 'food', g: 'u', v: 3, nomat: 1 },
  drink: { n: '', cat: 'drink', g: '~', v: 3, q: 1 }, barrel: { n: 'barrel', cat: 'cont', g: 'o', v: 4 }, bin: { n: 'bin', cat: 'cont', g: '□', v: 4 }, bag: { n: 'bag', cat: 'cont', g: 'δ', v: 3 }, bucket: { n: 'bucket', cat: 'cont', g: 'u', v: 3 }, cage: { n: 'cage', cat: 'animal', g: '‼', v: 10 },
  bed: FU('bed', 'Θ', 10), table: FU('table', '╤', 10), chair: FU('stool', '╥', 8), door: FU('door', '+', 8), hatch: FU('hatch', '¤', 8), statue: FU('statue', 'Ω', 25), coffin: FU('coffin', '▭', 10), chest: FU('chest', '⌂', 10), cabinet: FU('cabinet', 'π', 10), rack: FU('weapon rack', 'Γ', 10), stand: FU('armour stand', 'Π', 10), slab: FU('memorial slab', '┬', 10),
  gate: FU('floodgate', '#', 15), gear: FU('cogs', '¤', 12), dummy: FU('training post', 'I', 10), target: FU('archery target', 'X', 10), lantern: FU('lantern', '¡', 14), altar: FU('altar', '╦', 20), bookcase: FU('bookcase', '≣', 12), pedestal: FU('pedestal', '¶', 12), window: FU('window', '▫', 12), pipe: FU('pipe', '║', 6), screw: FU('pump screw', '╫', 8), nest: FU('nest box', '∪', 6), hive: FU('hive', '⌂', 6), quern: FU('hand mill', 'o', 10), harp: FU('great harp', '♪', 30), bell: FU('great bell', '∆', 40), panel: { n: 'tapestry panel', cat: 'goods', g: '▒', v: 45, q: 1, nomat: 1 }, spike: FU('spike', '↑', 10), splint: { n: 'splint', cat: 'goods', g: '/', v: 4, q: 1 }, crutch: { n: 'crutch', cat: 'goods', g: '†', v: 6, q: 1 }, barrow: { n: 'wheelbarrow', cat: 'furn', g: '∂', v: 12, q: 1 }, cart: { n: 'minecart', cat: 'furn', g: '∩', v: 20, q: 1 },
  trinket: { n: 'trinket', cat: 'goods', g: '"', v: 9, q: 1 }, mug: { n: 'mug', cat: 'goods', g: 'c', v: 7, q: 1 }, toy: { n: 'toy', cat: 'goods', g: '&', v: 9, q: 1 }, pipes: { n: 'reed pipes', cat: 'goods', g: '♪', v: 14, q: 1 }, jewel: { n: 'jewelled ring', cat: 'goods', g: 'ö', v: 30, q: 1 }, idol: { n: 'figurine', cat: 'goods', g: '¥', v: 12, q: 1 }, book: { n: 'book', cat: 'goods', g: '∞', v: 40, nomat: 1 }, blankbook: { n: 'blank book', cat: 'goods', g: '∞', v: 10, nomat: 1 }, paper: { n: 'paper', cat: 'goods', g: '-', v: 3, nomat: 1 },
  thread: { n: 'thread', cat: 'cloth', g: '§', v: 2 }, cloth: { n: 'cloth', cat: 'cloth', g: '≈', v: 4, q: 1 }, skin: { n: 'raw skin', cat: 'refuse', g: '[', v: 1, nomat: 1 }, hide: { n: 'leather', cat: 'cloth', g: '[', v: 4, nomat: 1 }, wool: { n: 'raw wool', cat: 'cloth', g: '§', v: 2, nomat: 1 }, dye: { n: 'blue dye', cat: 'cloth', g: '∙', v: 10, nomat: 1 }, soap: { n: 'soap', cat: 'goods', g: '-', v: 8, nomat: 1 }, potash: { n: 'potash', cat: 'bars', g: '-', v: 4, nomat: 1 }, ash: { n: 'ash', cat: 'bars', g: '-', v: 2, nomat: 1 }, clay: { n: 'clay', cat: 'stone', g: '•', v: 1, nomat: 1 }, sand: { n: 'bag of sand', cat: 'stone', g: 'δ', v: 1, nomat: 1 }, glass: { n: 'glass', cat: 'bars', g: '◊', v: 2 }, plaster: { n: 'plaster', cat: 'goods', g: '∙', v: 3, nomat: 1 },
  tunic: { n: 'waistcoat', cat: 'dress', g: '[', v: 12, wear: 'tunic', q: 1 }, trousers: { n: 'trousers', cat: 'dress', g: '[', v: 10, wear: 'trousers', q: 1 }, boots: { n: 'shoes', cat: 'dress', g: '[', v: 8, wear: 'shoes', q: 1 }, cloak: { n: 'cloak', cat: 'dress', g: '[', v: 14, wear: 'cloak', q: 1 }, hood: { n: 'hood', cat: 'dress', g: '^', v: 8, wear: 'hood', q: 1 },
  spear: W1('spear', '/', 14, { kind: 'pierce', skill: 'spear', pw: 7, verb: ['stabs', 'skewers', 'jabs'] }), sword: W1('short sword', '/', 16, { kind: 'cut', skill: 'sword', pw: 8, verb: ['slashes', 'cuts', 'hacks'] }), axe: W1('battle axe', '⚒', 16, { kind: 'cut', skill: 'axe', pw: 9.5, verb: ['hacks', 'hews', 'chops'] }), maul: W1('war hammer', '\\', 14, { kind: 'blunt', skill: 'maul', pw: 9, verb: ['bashes', 'pounds', 'clobbers'] }), pick: W1('pick', '\\', 14, { kind: 'pierce', skill: 'dig', pw: 7.5, verb: ['strikes', 'spikes'] }), dagger: W1('dagger', '/', 8, { kind: 'pierce', skill: 'knife', pw: 5, verb: ['stabs', 'pricks'] }), whip: W1('whip', '~', 8, { kind: 'cut', skill: 'whip', pw: 5, verb: ['lashes', 'whips'] }),
  bow: W1('crossbow', '}', 16, { kind: 'blunt', skill: 'maul', pw: 4, ranged: 1, verb: ['clubs', 'bashes'] }), bolt: { n: 'bolts', cat: 'gear', g: '-', v: 1, kind: 'pierce', pw: 8 },
  shield: A1('shield', ')', 12, { wear: 'shield', block: 1 }), helm: A1('helmet', '^', 12, { wear: 'helm', cover: ['head'], ar: 1 }), mail: A1('mail coat', ']', 22, { wear: 'mail', cover: ['chest', 'belly', 'arm', 'neck'], ar: .8 }), plate: A1('breastplate', ']', 28, { wear: 'plate', cover: ['chest', 'belly'], ar: 1.3 }), gaunt: A1('gauntlets', '"', 12, { wear: 'gaunt', cover: ['paw'], ar: 1 }), greaves: A1('leg armour', '"', 14, { wear: 'greaves', cover: ['leg', 'foot'], ar: 1 }),
  boltthrower: { n: 'ballista parts', cat: 'furn', g: '╬', v: 30, q: 1 }, stonethrower: { n: 'catapult parts', cat: 'furn', g: '╬', v: 30, q: 1 }, dart: { n: 'ballista bolt', cat: 'gear', g: '→', v: 10, q: 1 },
  bone: { n: 'bones', cat: 'refuse', g: '⌐', v: 1, nomat: 1 }, corpse: { n: 'remains', cat: 'refuse', g: '‡', v: 0, nomat: 1 }, limb: { n: 'cut-off limb', cat: 'refuse', g: '‡', v: 0, nomat: 1 }, relic: { n: 'relic', cat: 'goods', g: '✶', v: 400 }, note: { n: 'coins', cat: 'goods', g: '$', v: 5, nomat: 0 },
};
export const QUAL = ['', 'neat', 'fine', 'splendid', 'exquisite', 'masterful'];
export const QMUL = [1, 1.5, 2, 3, 5, 10];
export const QMARK = [['', ''], ['-', '-'], ['+', '+'], ['*', '*'], ['≡', '≡'], ['☼', '☼']];

export function baseName(it, d, m) {
  if (it.t === 'corpse') return `${it.of || 'someone'}${it.mole ? '’s remains' : ' carcass'}`;
  if (it.t === 'limb') return `${it.of || 'someone'}’s ${it.part || 'limb'}`;
  if (it.t === 'drink') return it.drink || 'gloomcap stout';
  if (it.t === 'cage' && it.who) return `cage holding ${it.whoN || 'something'}`;
  if (it.t === 'book') return it.title || 'a book';
  if (it.t === 'thread') return m.n.endsWith('thread') ? m.n : `${m.n} thread`;
  if (it.t === 'cloth') return `${m.n.replace(' thread', '')} cloth`;
  if (it.t === 'seed' && m.k === 'plant' && !m.under) return `${m.n} ${['gloomcap', 'silkroot', 'emberbeet', 'dimblewort', 'mournbell'].includes(m.n) ? 'spores' : 'seeds'}`;
  if (['ore', 'crop', 'fish', 'glass'].includes(it.t)) return m.n;
  if (d.nomat) return d.n;
  if (m.n === 'hide' && it.t !== 'hide') return `leather ${d.n}`;
  return d.pre ? `${d.n} ${m.n}` : `${m.n.replace(' thread', '')} ${d.n}`;
}
export function itemName(it) {
  if (it.name) return it.name;
  const d = ITEMS[it.t], m = MATS[it.m] || MATS[0];
  let s = baseName(it, d, m);
  if (it.dyed) s = `blue ${s}`;
  if (it.q) s = `${QUAL[it.q]} ${s}`;
  if (it.deco) s += ` set with ${it.deco}`;
  if (it.worn > 2) s = `tattered ${s}`;
  if (it.n > 1) s += ` (${it.n})`;
  return s;
}
export function itemValue(it) {
  if (it.t === 'relic' || it.hero) return it.val || 400;
  if (it.rare > 2 && it.val) return it.val;
  const m = MATS[it.m] || MATS[0], d = ITEMS[it.t];
  let v = d.v * Math.max(1, d.nomat ? 1 : m.v || 1) * QMUL[it.q || 0] * (it.n || 1);
  if (it.dyed) v *= 1.4;
  if (it.decoV) v += it.decoV;
  if (it.worn) v /= 1 + it.worn;
  return Math.max(1, Math.round(v));
}
