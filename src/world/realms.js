// The long work of peoples: goods and roads, discoveries, sickness, laws, thrones, treaties and faith.
import { rnd, ri, pick } from '../rng.js';
import { WN, wdist } from './dims.js';
import { PEOPLES, SPHERES, orderName } from './peoples.js';
import { ROCK, markNear } from './lands.js';
import { record, kill, lose, liveSites, livingFigs, civPop, startWar, atWar, gap, newLeader } from './history.js';
import { fame } from './lives.js';

const cap = s => s[0].toUpperCase() + s.slice(1);
const adult = (w, f) => w.year - f.born > 17;
const cut = (l, n) => { if (l.length > n) l.splice(0, l.length - n); };

// ---- goods: what the land gives ----
const near = (w, i, b) => { for (const d of [1, -1, w.ww, -w.ww]) if (w.biome[i + d] === b) return true; return false; };
const GOODS = [
  ['salt', (w, i, b) => (b === 'desert' || near(w, i, 'sea') ? 3 : 0)], ['wool', (w, i, b) => ({ moor: 3, grass: 2, tundra: 1 }[b] || 0)], ['timber', (w, i, b) => ({ forest: 2, pine: 3, fernwood: 3 }[b] || 0)], ['honey', (w, i, b) => ({ birch: 3, grass: 1, forest: 1 }[b] || 0)],
  ['smoked fish', (w, i) => (w.river[i] || near(w, i, 'sea') || near(w, i, 'lake') ? 2 : 0)], ['amber', (w, i, b) => (b === 'pine' && near(w, i, 'sea') ? 4 : 0)], ['pepper', (w, i, b) => ({ savanna: 3, fernwood: 2, mangrove: 1 }[b] || 0)], ['peat', (w, i, b) => ({ marsh: 2, moor: 1 }[b] || 0)], ['reed paper', (w, i, b) => ({ marsh: 2, mangrove: 3 }[b] || 0)], ['fine glass', (w, i, b) => ({ desert: 2, dunes: 2 }[b] || 0)], ['frost wine', (w, i, b) => (b === 'tundra' ? 4 : 0)],
  ['barley', (w, i) => (w.soil && w.soil[i] > .6 ? 3 : 0)], ['cider', (w, i, b) => (b === 'birch' || b === 'forest' ? 1.5 : 0)], ['iron', (w, i) => ({ basalt: 3, marble: 1 }[rock(w, i)] || 0)], ['silver', (w, i) => (rock(w, i) === 'slate' ? 3 : 0)], ['coal', (w, i) => (rock(w, i) === 'sandstone' ? 1.5 : 0)], ['tin', (w, i) => (rock(w, i) === 'granite' ? 3 : 0)], ['marble', (w, i) => (rock(w, i) === 'marble' ? 3 : 0)], ['clay pots', (w, i, b) => (b === 'dunes' || rock(w, i) === 'chalk' ? 1.2 : 0)],
];
const rock = (w, i) => (w.rock ? ROCK[w.rock[i]] : '');
export function goods(w, s) {
  if (!s.goods) s.goods = GOODS.map(([n, f]) => [n, f(w, s.at, w.biome[s.at]) * (.6 + rnd(w.rng) * .8)]).filter(q => q[1] > .6).sort((a, b) => b[1] - a[1]).slice(0, 3).map(q => q[0]);
  return s.goods;
}
export function trade(w) {
  const r = w.rng;
  for (const R of w.roads) {
    const a = w.sites[R.a], b = w.sites[R.b];
    if (a.pop <= 0 || b.pop <= 0 || atWar(w, a.civ, b.civ)) continue;
    const ga = goods(w, a), gb = goods(w, b), v = Math.sqrt(a.pop * b.pop) * .02 * (1 + [...ga.filter(g => !gb.includes(g)), ...gb.filter(g => !ga.includes(g))].length * .2);
    a.wealth += v; b.wealth += v; R.vol = (R.vol || 0) + v;
    for (const [s, t] of [[a, b], [b, a]]) {
      const g = goods(w, s).find(q => !goods(w, t).includes(q) && !(t.buys || []).includes(q));
      if (!g || rnd(r) > .05) continue;
      t.buys = [...(t.buys || []), g];
      if (s.civ !== t.civ || rnd(r) < .25) record(w, 'trade', `The first ${g} from {s${s.id}} reached {s${t.id}}, ${pick(r, ['and soon no table was without it', 'and prices were argued over for a month', 'and the old folk said it would never last', 'and a guild was formed to tax it'])}.`);
    }
    if (R.vol > 400 && !R.great && rnd(r) < .1) { R.great = w.year; record(w, 'trade', `The road between {s${a.id}} and {s${b.id}} was paved and lit from end to end, and carts now ran on it by night.`, rnd(r) < .3 ? 1 : 0); }
  }
  for (const s of w.live) if (s.pop > 260 && s.wealth > 900 && !s.city && s.kind !== 'spire') { s.city = w.year; record(w, 'found', `{s${s.id}} had grown rich on ${goods(w, s)[0] || 'gossip'}. It walled in its orchards and began to call itself a city.`, 1); }
}

// ---- discoveries ----
const LORE = [
  ['bronze', 'the making of bronze', [], 'war'], ['iron', 'the smelting of iron', ['bronze'], 'war'], ['steel', 'the making of steel', ['iron'], 'war'], ['plate', 'plate armour', ['steel'], 'war'], ['crossbow', 'the crossbow', ['iron'], 'war'], ['engine', 'the stone-thrower', ['crossbow'], 'war'],
  ['rotation', 'the resting of fields', [], 'food'], ['plough', 'the heavy plough', ['iron', 'rotation'], 'food'], ['terrace', 'hillside terraces', ['rotation'], 'food'], ['cellars', 'deep cold cellars', [], 'food'], ['cheese', 'cave-ripened cheese', ['cellars'], 'food'], ['stout', 'the slow brewing of stout', ['cellars'], 'food'],
  ['mill', 'the water-mill', [], 'craft'], ['windmill', 'the windmill', ['mill'], 'craft'], ['pump', 'the great screw pump', ['mill'], 'craft'], ['arch', 'the stone arch', [], 'craft'], ['glass', 'clear glass', [], 'craft'], ['lens', 'the grinding of lenses', ['glass'], 'craft'], ['clock', 'the weight-driven clock', ['iron', 'mill'], 'craft'], ['light', 'the lighthouse', ['lens', 'arch'], 'craft'],
  ['paper', 'paper-making', [], 'mind'], ['print', 'printing from carved blocks', ['paper'], 'mind'], ['maps', 'maps drawn to scale', ['paper'], 'mind'], ['stars', 'the charting of stars', ['lens'], 'mind'], ['notes', 'the writing down of tunes', ['paper'], 'mind'], ['bank', 'the letter of credit', ['paper'], 'mind'], ['law', 'a written code of law', ['paper'], 'mind'],
  ['splint', 'the setting of bones', [], 'heal'], ['soap', 'the washing of wounds', [], 'heal'], ['stitch', 'the stitching of deep cuts', ['splint'], 'heal'], ['poxcure', 'the cure of the pox', ['soap', 'lens'], 'heal'],
];
export const FIELD = { war: 'arms', food: 'the larder', craft: 'engines and building', mind: 'learning', heal: 'healing' };
export function startLore(w) { w.lore = LORE.map(([k, n, need, f], id) => ({ id, k, n, need, f, y: null, civ: null, by: null })); }
export const knows = (c, k) => !!(c.knows && c.knows[k] !== undefined);
export function firstLore(w, c) { c.knows = {}; for (const k of ['cellars', 'splint', 'mill', 'arch']) if (rnd(w.rng) < .45) c.knows[k] = 0; if (rnd(w.rng) < .6) c.knows.bronze = 0; }
function study(w, c, S) {
  const r = w.rng, minds = S.reduce((a, s) => a + s.pop / 2500 + (s.feats.includes('library') ? .012 : 0) + (s.feats.includes('academy') ? .008 : 0), 0) * (c.values.includes('learning') ? 1.6 : 1) * (c.values.includes('craft') ? 1.2 : 1);
  const ready = l => !knows(c, l.k) && l.need.every(k => knows(c, k));
  if (rnd(r) < Math.min(.12, .004 + minds * .12)) {
    const l = pick(r, w.lore.filter(ready));
    if (l) {
      const f = livingFigs(w, c).filter(q => adult(w, q) && !q.captive).sort((a, b) => b.clever - a.clever)[ri(r, 0, 1)];
      c.knows[l.k] = w.year;
      if (l.y === null) {
        l.y = w.year; l.civ = c.id; l.by = f ? f.id : null;
        if (f) { if (f.role === 'commoner') f.role = 'inventor'; fame(w, f, 2); }
        record(w, 'learn', `${f ? `{f${f.id}}` : 'Somebody'} of {c${c.id}} worked out {d${l.id}}, ${pick(r, ['after nine failures', 'by accident', 'for a bet', 'while looking for something else', 'and was laughed at for a year', 'and set fire to a shed in doing so'])}. No people had known it before.`, 1);
      } else record(w, 'learn', `{c${c.id}} worked out {d${l.id}} for themselves.`);
    }
  }
  if (rnd(r) > .2) return;
  const o = pick(r, w.civs);
  if (!o.alive || o === c || !o.knows || (o.rel[c.id] || 0) < 1) return;
  const l = pick(r, w.lore.filter(q => ready(q) && knows(o, q.k)));
  if (!l) return;
  c.knows[l.k] = w.year;
  record(w, 'learn', `{c${c.id}} learned {d${l.id}} from {c${o.id}}${pick(r, [', in return for a recipe', '', ' by watching closely', ' from a travelling tinker', ' out of a borrowed book'])}.`);
}
function forgetting(w) {
  for (const l of w.lore) {
    if (l.y === null || w.civs.some(c => c.alive && knows(c, l.k))) continue;
    if (!l.lost) record(w, 'learn', `Nobody was left who knew {d${l.id}}. It passed out of memory.`, 1);
    l.lost = w.year; l.y = null;
  }
}
const better = (c, l) => l.filter(k => knows(c, k)).length;
export const larder = c => 1 + better(c, ['rotation', 'plough', 'terrace', 'cellars', 'cheese', 'mill']) * .07;
export const healers = c => 1 - better(c, ['soap', 'stitch', 'splint', 'poxcure']) * .13;

// ---- sickness ----
const P1 = ['Sneezing', 'Grey', 'Itching', 'Sleeping', 'Blue', 'Shaking', 'Whistling', 'Purple', 'Silent', 'Yawning'], P2 = ['Pox', 'Fever', 'Rot', 'Cough', 'Ague', 'Sickness'];
const SIGN = ['Those who had it could not stop laughing.', 'Their whiskers fell out first.', 'They slept for three days, and most did not wake.', 'It began with a sneeze and ended with a shovel.', 'Their claws turned black.', 'They forgot the names of their own children.', 'It passed over the old and took the young.'];
export function outbreak(w, s) {
  const r = w.rng;
  if (w.plagues.filter(p => p.end === null).length > 1 + WN / 9000) return;
  let n = '';
  for (let k = 0; k < 20; k++) { n = `the ${pick(r, P1)} ${pick(r, P2)}`; if (!w.plagues.some(p => p.n === n)) break; }
  if (w.plagues.some(p => p.n === n)) n = `${n} of ${w.year}`;
  const p = { id: w.plagues.length, n, sign: pick(r, SIGN), start: w.year, end: null, from: s.id, dead: 0, been: [s.id], now: [[s.id, 0]], deadly: .08 + rnd(r) * .22, quick: .2 + rnd(r) * .4 };
  w.plagues.push(p);
  record(w, 'woe', `{p${p.id}} broke out in {s${s.id}}. ${p.sign}`, 1);
}
export function plagues(w) {
  const r = w.rng;
  for (const p of w.plagues) {
    if (p.end !== null) continue;
    const next = [];
    for (const [id, t] of p.now) {
      const s = w.sites[id];
      if (s.pop <= 0) continue;
      const c = w.civs[s.civ], k = lose(w, s, s.pop * p.deadly * (.6 + rnd(r) * .8) * healers(c));
      p.dead += k; unsettle(c, 3);
      if (k > 60) record(w, 'woe', `{p${p.id}} took ${k} in {s${s.id}}.`);
      for (const f of livingFigs(w, c)) if (f.site === id && !f.curse && rnd(r) < p.deadly * .5) { kill(w, f, `carried off by ${p.n}`); if (f.role !== 'commoner') record(w, 'death', `{f${f.id}} was carried off by {p${p.id}} in {s${s.id}}.`, f.id === c.leader ? 1 : 0); }
      if (t < 1 && rnd(r) < .5) next.push([id, t + 1]);
      const shut = rnd(r) < .25, links = new Set(w.roads.filter(R => R.a === id || R.b === id).map(R => (R.a === id ? R.b : R.a)));
      if (shut && t === 0 && links.size) { record(w, 'woe', `{s${s.id}} shut its gates and let nobody in or out until {p${p.id}} had burned itself away.`); continue; }
      for (const q of w.live) if (q.pop > 0 && !p.been.includes(q.id) && p.been.length < 60 && rnd(r) < p.quick * (links.has(q.id) ? 1 : 0) + (wdist(q.at, s.at) < 5 ? .08 : 0)) { p.been.push(q.id); next.push([q.id, 0]); }
    }
    p.now = next;
    if (next.length && w.year - p.start > 2 && rnd(r) < .15) {
      const c = w.civs[w.sites[pick(r, next)[0]].civ], f = livingFigs(w, c).filter(q => adult(w, q)).sort((a, b) => b.clever - a.clever)[0];
      if (f) { p.cure = f.id; p.now = []; if (f.role === 'commoner') f.role = 'healer'; fame(w, f, 2); record(w, 'woe', `{f${f.id}} found that ${pick(r, ['boiled willow bark', 'fresh air and vinegar', 'mouldy bread', 'garlic by the bucket', 'plain clean water'])} would cure {p${p.id}}, and gave the secret away for nothing.`, 1); }
    }
    if (!p.now.length) { p.end = w.year; record(w, 'woe', `{p${p.id}} had run its course. It killed ${p.dead} in ${p.been.length} ${p.been.length === 1 ? 'settlement' : 'settlements'}.`, p.dead > 150 ? 1 : 0); }
  }
}
// ---- the homeless ----
export function refugees(w, s, n, civ) {
  if (n < 8) return;
  const r = w.rng, c = w.civs[civ], t = w.live.filter(q => q.pop > 0 && q !== s && q.kind !== 'spire' && wdist(q.at, s.at) < 18 && (q.civ === civ || (!PEOPLES[w.civs[q.civ].p].foe && !PEOPLES[c.p].foe && !atWar(w, q.civ, civ)))).sort((a, b) => wdist(a.at, s.at) - wdist(b.at, s.at))[0];
  if (!t) return;
  const o = w.civs[t.civ], L = o.leader !== null ? w.figs[o.leader] : null;
  if (t.civ !== civ && L && L.cruel > .6 && rnd(r) < .7) { c.rel[o.id] = (c.rel[o.id] || 0) - 1; record(w, 'woe', `${n} homeless folk of {s${s.id}} came to {s${t.id}}. {f${L.id}} had the gates barred, and it was not forgiven.`); return; }
  t.pop += n;
  record(w, 'woe', `${n} homeless folk of {s${s.id}} came to {s${t.id}} and were given ${pick(r, ['the cellars', 'the old barns', 'a street of their own', 'soup, blankets and a very long lecture', 'work on the walls'])}.`);
}

// ---- unrest, laws and thrones ----
export function unsettle(c, n) { c.calm = Math.max(0, Math.min(100, (c.calm ?? 70) - n)); }
const LAWS = ['no shovel may be left on a stair', 'every household must keep a lamp in the window', 'all quarrels must be heard before supper', 'the last cheese belongs to the eldest', 'no bell may be rung before dawn', 'debts die with the debtor', 'nobody may be turned from a hearth in winter', 'whistling below ground is forbidden', 'every child must learn to swim', 'hats must be removed for funerals and soup', 'one barrel in ten goes to the poor', 'all weights must be tested twice a year', 'no blade may be drawn in a market', 'orphans are the children of the whole town', 'bridges belong to everyone', 'the dead must be buried within three days', 'riddles have no standing in court', 'nobody may own a river', 'a promise made over stout is still a promise', 'graves must be dug by friends', 'thieves must mend what they broke', 'no tax may be raised in a hungry year'];
const HARSH = ['every home owes the crown one child in arms', 'talk of the old rulers is treason', 'all grain belongs to the garrison', 'nobody may walk abroad after dark', 'debtors must row', 'songs must be approved'];
export function politics(w, c, S) {
  const r = w.rng, P = PEOPLES[c.p], L = c.leader !== null ? w.figs[c.leader] : null;
  if (!c.knows) firstLore(w, c);
  c.calm = (c.calm ?? 70) + (rnd(r) * 3 - .6);
  if (c.calm > 100) c.calm = 100;
  study(w, c, S);
  faith(w, c, S);
  if (!L || L.dead !== null) return;
  if (rnd(r) < .018) decree(w, c, L);
  if (c.tribute !== null) vassal(w, c, L);
  if (c.calm < 22 && rnd(r) < .12) revolt(w, c, L, S);
  else if (L.cruel > .7 && rnd(r) < .01) plot(w, c, L);
  if (!P.foe && rnd(r) < .012) match(w, c, L);
  if (rnd(r) < .006) games(w, c, S);
}
function decree(w, c, L) {
  const r = w.rng, harsh = L.cruel > .75, l = pick(r, harsh ? HARSH : LAWS);
  c.laws = c.laws || [];
  const old = c.laws.find(q => q.t === l);
  if (old) { c.laws.splice(c.laws.indexOf(old), 1); record(w, 'rule', `{f${L.id}} struck down the law of {c${c.id}} that ${l}. ${pick(r, ['There was dancing.', 'Few had obeyed it.', 'The old folk grumbled.'])}`); return; }
  c.laws.push({ t: l, y: w.year, by: L.id }); cut(c.laws, 9);
  unsettle(c, harsh ? 14 : -4);
  record(w, 'rule', `{f${L.id}} made it law in {c${c.id}} that ${l}.`);
}
function vassal(w, c, L) {
  const r = w.rng, o = w.civs[c.tribute];
  if (!o.alive) { c.tribute = null; return; }
  for (const s of liveSites(w, c)) s.wealth *= .985;
  if (rnd(r) > .035 + L.brave * .03) return;
  c.tribute = null;
  const g = gap(w, o, c);
  record(w, 'rule', `{f${L.id}} sent {c${o.id}} an empty chest instead of the yearly tribute.`, 1);
  if (g.pair && rnd(r) < .6 && !atWar(w, c.id, o.id)) startWar(w, o, c, g, 'an empty tribute chest');
}
function revolt(w, c, L, S) {
  const r = w.rng, s = pick(r, S), f = livingFigs(w, c).filter(q => adult(w, q) && q !== L && !q.captive && !q.band).sort((a, b) => b.brave - a.brave)[0], why = pick(r, ['bread', 'the war', 'the taxes', 'the sickness', 'one arrest too many']);
  if (f && rnd(r) < .5) {
    const dead = lose(w, s, ri(r, 5, 40));
    c.calm = 60; f.role = PEOPLES[c.p].title;
    if (rnd(r) < .4) kill(w, L, 'dragged from the council chamber'); else { L.role = 'exile'; L.site = null; }
    newLeader(w, c, f); fame(w, f, 2);
    record(w, 'rule', `{s${s.id}} rose over ${why}. ${dead} died in the streets, {f${L.id}} was ${L.dead !== null ? 'dragged from the council chamber' : 'sent away in a cart'}, and {f${f.id}} was carried in on a door to rule {c${c.id}}.`, 1);
  } else { const dead = lose(w, s, ri(r, 10, 60)); c.calm = 40; record(w, 'rule', `{s${s.id}} rose over ${why}, and {f${L.id}} put the rising down. ${dead} died.`, dead > 40 ? 1 : 0); }
}
function plot(w, c, L) {
  const r = w.rng, f = livingFigs(w, c).find(q => adult(w, q) && q !== L && !q.captive && (q.clever > .6 || q.brave > .7));
  if (!f) return;
  if (rnd(r) < .5) { kill(w, L, `poisoned by ${f.n}`); f.kills++; f.role = PEOPLES[c.p].title; newLeader(w, c, f); record(w, 'rule', `{f${f.id}} put something in the soup of {f${L.id}}, and by morning ruled {c${c.id}}.`, 1); } else { kill(w, f, `hanged by ${L.n}`); unsettle(c, 5); record(w, 'rule', `{f${f.id}} plotted against {f${L.id}} of {c${c.id}}, talked in their sleep, and was hanged.`); }
}
// Marriages between ruling families tie peoples together.
function match(w, c, L) {
  const r = w.rng, single = (q, l) => livingFigs(w, q).find(f => adult(w, f) && w.year - f.born < 45 && f.spouse === null && !f.captive && (f === l || f.parents.includes(l.id)));
  const a = single(c, L);
  if (!a) return;
  for (const o of w.civs) {
    if (o === c || !o.alive || o.p !== c.p || (o.rel[c.id] || 0) < 0 || o.leader === null || atWar(w, c.id, o.id)) continue;
    const b = single(o, w.figs[o.leader]);
    if (!b || b.sex === a.sex) continue;
    a.spouse = b.id; b.spouse = a.id;
    c.rel[o.id] = o.rel[c.id] = 4;
    record(w, 'family', `{f${a.id}} of {c${c.id}} married {f${b.id}} of {c${o.id}}. ${pick(r, ['The feast lasted nine days.', 'It rained, and nobody minded.', 'Both families wept, for different reasons.'])} The two peoples were bound together by it.`, 1);
    return;
  }
}
const SPORT = ['wrestling', 'the barrel race', 'archery', 'the long leap', 'pudding-eating', 'river swimming', 'the riddle ring', 'stone-lifting'];
function games(w, c, S) {
  const r = w.rng, s = pick(r, S), l = livingFigs(w, c).filter(q => adult(w, q) && !q.captive), f = pick(r, l);
  if (!f || !S.length) return;
  const g = pick(r, SPORT);
  fame(w, f, 1); unsettle(c, -6);
  record(w, 'culture', `Games were held at {s${s.id}}, and {f${f.id}} won the ${g.replace(/^the /, '')}${rnd(r) < .3 ? ', to the disgust of everyone who had bet otherwise' : ''}.`);
}
// Heirs who are too young, and heirs who are too many.
export function succession(w, c, old, adults) {
  const r = w.rng, kids = old.kids.map(i => w.figs[i]).filter(f => f.dead === null && f.civ === c.id && !f.captive), grown = kids.filter(f => adults.includes(f));
  if (grown.length > 1 && rnd(r) < .4) {
    const [a, b] = grown;
    unsettle(c, 12);
    if (rnd(r) < .5) { const [k, d] = a.brave + rnd(r) > b.brave + rnd(r) ? [a, b] : [b, a]; kill(w, d, `killed in the quarrel over the seat of ${c.n}`); k.kills++; record(w, 'rule', `{f${a.id}} and {f${b.id}} both claimed the seat of {f${old.id}}. {c${c.id}} fought itself for a winter. {f${d.id}} did not live to see the spring.`, 1); return k; }
    record(w, 'rule', `{f${a.id}} and {f${b.id}} both claimed the seat of {f${old.id}}. ${pick(r, ['They settled it with a coin.', 'The council locked them in a cellar until one gave way.', 'They asked the oldest cook to decide.'])}`);
    return a;
  }
  if (grown.length) return grown[0];
  const child = kids[0];
  if (child && adults.length && rnd(r) < .7) {
    const g = adults.slice().sort((a, b) => b.clever - a.clever)[0];
    child.role = PEOPLES[c.p].title; c.regent = g.id;
    if (g.role === 'commoner') g.role = 'regent';
    record(w, 'rule', `{f${child.id}} came to rule {c${c.id}} at the age of ${w.year - child.born}. {f${g.id}} was named regent.`, 1);
    return child;
  }
  return null;
}
export function regency(w, c) {
  if (c.regent === undefined || c.regent === null) return;
  const r = w.rng, g = w.figs[c.regent], k = w.figs[c.leader];
  if (g.dead !== null || k.dead !== null || k.id === g.id) { c.regent = null; return; }
  if (adult(w, k)) { c.regent = null; record(w, 'rule', `{f${k.id}} came of age and took the seat of {c${c.id}} from {f${g.id}}${g.greed > .7 ? ', who had to be asked four times' : ', who gave it gladly'}.`); return; }
  if (g.cruel + g.greed > 1.35 && rnd(r) < .12) { kill(w, k, 'vanished in the night'); c.regent = null; g.role = PEOPLES[c.p].title; newLeader(w, c, g); unsettle(c, 18); record(w, 'rule', `{f${k.id}} vanished in the night, aged ${w.year - k.born}. {f${g.id}} wept loudly, and kept the seat of {c${c.id}}.`, 1); }
}

// ---- faith ----
function faith(w, c, S) {
  const r = w.rng;
  if (!c.gods.length || rnd(r) > .03) return;
  const mine = w.orders.filter(o => o.civ === c.id && !o.gone), o = pick(r, mine), n = rnd(r);
  if (n < .3 && o) schism(w, c, o, S);
  else if (n < .55) canonise(w, c);
  else if (n < .8 && o) {
    const to = markNear(w, w.sites[o.seat].at, 14, ['stones', 'spring', 'oak', 'peak', 'cave', 'falls', 'isle']), f = livingFigs(w, c).filter(q => adult(w, q)).sort((a, b) => b.pious - a.pious)[0];
    if (to && f) { if (!to.holy) { to.holy = o.god; } fame(w, f, 1); record(w, 'faith', `{f${f.id}} led the faithful of {o${o.id}} on foot to {l${to.id}}, which they hold holy to {g${o.god}}.`, rnd(r) < .1 ? 1 : 0); }
  } else if (o) {
    const s = w.sites[o.seat];
    if (s.civ !== c.id || s.pop <= 0) { o.gone = w.year; record(w, 'faith', `{o${o.id}} lost its temple in {s${s.id}}, and its last keeper put out the lamp.`); return; }
    o.folk = (o.folk || 20) + ri(r, 5, 60);
    record(w, 'faith', `{o${o.id}} ${pick(r, [`fed ${ri(r, 40, 300)} hungry folk through the winter`, 'opened a school beside its temple', 'cast a bell that can be heard three valleys away', 'took a vow of silence, and broke it over breakfast', 'began to copy every book it could borrow'])} in {s${s.id}}.`);
  }
}
function schism(w, c, o, S) {
  const r = w.rng, f = livingFigs(w, c).filter(q => adult(w, q) && !q.captive).sort((a, b) => b.pious - a.pious)[0], s = S.find(q => q.id !== o.seat);
  if (!f || !s) return;
  let n = orderName(r);
  for (let k = 0; k < 12 && w.orders.some(q => q.n === n); k++) n = orderName(r);
  const q = { id: w.orders.length, n, god: o.god, seat: s.id, y: w.year, civ: c.id, from: o.id, by: f.id };
  w.orders.push(q);
  if (f.role === 'commoner') f.role = 'preacher';
  unsettle(c, 5);
  record(w, 'faith', `{f${f.id}} nailed ${ri(r, 3, 40)} complaints to the door of {o${o.id}}, chiefly about ${pick(r, ['candles', 'the date of midsummer', 'whether {g} has whiskers', 'singing', 'the price of blessings', pick(r, SPHERES)]).replace('{g}', `{g${o.god}}`)}, and founded {o${q.id}} in {s${s.id}}.`, rnd(r) < .25 ? 1 : 0);
}
function canonise(w, c) {
  const r = w.rng, l = [];
  for (let k = w.figs.length - 1; k >= 0 && l.length < 5; k--) { const f = w.figs[k]; if (f.civ === c.id && f.dead !== null && !f.saint && f.cruel < .5 && !f.curse && (f.role !== 'commoner' || f.pious > .85)) l.push(f); }
  const f = pick(r, l);
  if (!f) return;
  f.saint = w.year;
  record(w, 'faith', `{c${c.id}} began to call {f${f.id}} a saint, after ${pick(r, ['a spring rose from the grave', 'a lamp on the tomb burned for a year', 'a lame child walked', 'the bees would not leave the stone', 'three people dreamed the same dream'])}.`, f.role !== 'commoner' && rnd(r) < .3 ? 1 : 0);
}
export function decade(w) { if (w.lore) forgetting(w); }
export const strength = (w, c) => civPop(w, c);
export { cap };
