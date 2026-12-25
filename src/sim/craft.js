// Workshop recipes: what they need, what comes out, how good it is.
import { M, MATS, ITEMS, RECIPES, CROPS, UNITS, F, itemValue, itemName } from '../data.js';
import { rnd, ri, pick } from '../rng.js';

import { say, addItem, delItem, moveItem, takeOne, carried, jobDone, chronicle, folk, ofType, itemsOn, fx } from './core.js';
import { an, skill, bonus, think, dreamed, meet, train } from './units.js';

import { mid } from './build.js';
import { weave } from './tapestry.js';
import { relicName, relicType, makeBook, DISHES } from '../world/peoples.js';
import { plain } from '../world/history.js';

export function qualityRoll(G, s, bias = 0) { let q = 0; while (q < 5 && rnd(G.rng) < .16 + s * .052 + bias - q * .06) q++; return q; }
export const needsOf = (b, r) => (b.hot ? r.need.filter(n => n[0] !== 'fuel') : r.need);
export const SOFT = ['gold', 'silver', 'tin', 'lead', 'zinc'], HARDWARE = ['sword', 'axe', 'spear', 'maul', 'pick', 'dagger', 'bow', 'bolt', 'dart', 'helm', 'mail', 'plate', 'gaunt', 'greaves', 'shield'];
// Which exact item may an order use?
export function orderSel(o, r) {
  return (n, x) => {
    const m = MATS[x.m];
    if (n[0] === 'metal') { if (o.mat) return m.n === o.mat; return !HARDWARE.includes(r.out) || !SOFT.includes(m.n); }
    if (n[0] === 'ore' && o.mat) return m.bar === o.mat;
    if (n[0] === 'boulder' || n[0] === 'log' || n[0] === 'gem' || n[0] === 'cloth' || n[0] === 'brewable') { if (o.mat) return m.n === o.mat; }
    if (r.special === 'dye' && n[0] === 'cloth') return !x.dyed;
    return true;
  };
}
const kindOf = r => ({ carpentry: 'wood', stone: 'stone' }[r.lab]);
export function stockOf(G, r, o) {
  let n = 0;
  const mat = r.mat || o.mat, k = ['door', 'table', 'chair', 'coffin', 'chest', 'cabinet', 'altar', 'pedestal', 'hatch', 'rack', 'stand'].includes(r.out) ? kindOf(r) : null;
  for (const it of ofType(G, r.out)) {
    if (it.held && it.i < 0) continue; // worn, shelved or in somebody’s paws
    const m = MATS[it.m];
    if (mat && m.n !== mat && !(r.special === 'smelt' && m.n === mat)) continue;
    if (k && m.k !== k) continue;
    n += ['drink', 'meal', 'bolt', 'cheese', 'flour', 'note'].includes(r.out) ? it.n : 1;
  }
  return n;
}
export function addSeeds(G, crop, at, n) {
  let tot = 0;
  for (const it of ofType(G, 'seed')) if (it.m === M[crop]) tot += it.n;
  if (tot > 80) return;
  const l = itemsOn(G, at).find(it => it.t === 'seed' && it.m === M[crop] && !it.res);
  if (l) l.n += n; else addItem(G, 'seed', crop, at, { n });
}
const useAll = (G, its, at) => { for (const it of its) if (['crop', 'meat', 'fish', 'egg', 'cheese', 'honey', 'flour', 'thread', 'paper'].includes(it.t)) takeOne(G, it, at); else delItem(G, it); };

const SPECIAL = {
  brew(G, u, r, its, at, q) {
    const [crop, bar] = its, c = MATS[crop.m].n;
    addSeeds(G, c, at, 1);
    addItem(G, 'drink', crop.m, at, { drink: CROPS[c].drink, n: 10, q, bm: bar.m });
    takeOne(G, crop, at); delItem(G, bar);
  },
  meal(G, u, r, its, at, q) {
    const parts = [...new Set(its.map(i => (i.t === 'crop' || i.t === 'fish' ? MATS[i.m].n : ITEMS[i.t].n)))];
    const best = r.bonus ? pick(G.rng, DISHES) : `${parts.join(' and ')} ${pick(G.rng, ['stew', 'pie', 'hotpot', 'bake'])}`;
    for (const it of its) if (it.t === 'crop' && rnd(G.rng) < .7) addSeeds(G, MATS[it.m].n, at, 1);
    addItem(G, 'meal', 0, at, { n: r.n1, q: Math.min(5, q + (r.bonus || 0)), dish: best, name: undefined });
    useAll(G, its, at);
  },
  butcher(G, u, r, its, at) {
    const c = its[0], d = UNITS[c.kind], n = d.meat;
    for (let k = 0; k < Math.ceil(n / 3); k++) addItem(G, 'meat', 'flesh', at, { n: 4 });
    for (let k = 0; k < 1 + Math.floor(n / 6); k++) addItem(G, 'bone', 'bone', at);
    if (n > 3) addItem(G, 'tallow', 'tallow', at);
    if (n > 1) for (let k = 0; k < 1 + Math.floor(n / 8); k++) addItem(G, 'skin', 'hide', at);
    delItem(G, c);
  },
  thresh(G, u, r, its, at) { const c = CROPS[MATS[its[0].m].n]; addSeeds(G, MATS[its[0].m].n, at, 1); addItem(G, 'thread', c.thresh, at); takeOne(G, its[0], at); },
  mill(G, u, r, its, at) { addSeeds(G, MATS[its[0].m].n, at, 1); addItem(G, 'flour', 'flour', at, { n: 5 }); takeOne(G, its[0], at); },
  cloth(G, u, r, its, at, q) { addItem(G, 'cloth', its[0].m, at, { q }); takeOne(G, its[0], at); },
  panel(G, u, r, its, at, q) { weave(G, u, its, at, q); },
  dye(G, u, r, its) { const c = its[0]; c.dyed = 1; delItem(G, its[1]); c.keep = 1; },
  smelt(G, u, r, its, at) { for (let k = 0; k < 2; k++) addItem(G, 'bar', MATS[its[0].m].bar, at); useAll(G, its, at); },
  melt(G, u, r, its, at) { addItem(G, 'bar', its[0].m, at); useAll(G, its, at); },
  deco(G, u, r, its) { const [g, x] = its; x.deco = MATS[g.m].n; x.decoV = itemValue(g) * 2; delItem(G, g); x.keep = 1; think(G, u, 'deco', 'set a gem just so', 4, 2); },
  web(G, u, r, its, at) { const i = [...webs(G)][0]; if (i === undefined) return; G.flag[i] &= ~F.WEB; addItem(G, 'thread', 'web silk', at); },
  sand(G, u, r, its, at) { delItem(G, its[0]); addItem(G, 'sand', 'sand', at); },
  clay(G, u, r, its, at) { addItem(G, 'clay', 'red clay', at); },
};
export function* webs(G) { for (let i = 0; i < G.flag.length; i++) if (G.flag[i] & F.WEB && G.seen[i] && G.walk[i] === 1) yield i; }
// Some recipes need something about the land.
export function landHas(G, r) {
  if (r.special === 'sand') return groundOf(G, 'sand');
  if (r.special === 'clay') return groundOf(G, 'clay');
  if (r.special === 'web') return !webs(G).next().done;
  return true;
}
function groundOf(G, k) {
  if (!G.ground) G.ground = {};
  const c = G.ground[k];
  if (c && (c.v || G.tick - c.t < 600)) return c.v;
  let v = false;
  for (let i = 0; i < G.mat.length && !v; i++) if (MATS[G.mat[i]][k] && G.walk[i] === 1 && G.seen[i] && !(G.flag[i] & F.BUILT)) v = true;
  G.ground[k] = { v, t: G.tick };
  return v;
}
export function make(G, u, j, b) {
  const r = RECIPES[j.r], its = carried(G, u), at = mid(b), s = skill(u, r.lab);
  const like = ['carpentry', 'stone', 'craft', 'sew'].includes(r.lab) ? 'craft' : { cook: 'cook', weapon: 'smith', armour: 'smith', metal: 'smith', smelt: 'smith' }[r.lab];
  const q = r.out && ITEMS[r.out].q ? qualityRoll(G, s, (bonus(u, like) - 1) * .3 + (u.focus || 0)) : 0;
  let mat = its[r.matIx || 0] ? its[r.matIx || 0].m : 0;
  if (r.mat) mat = M[r.mat];
  if (r.special) SPECIAL[r.special](G, u, r, its, at, q);
  else {
    for (let k = 0; k < (r.qty || 1); k++) {
      const d = ITEMS[r.out], qq = d.q && k ? qualityRoll(G, s) : q;
      const it = addItem(G, r.out, d.nomat ? 0 : mat, at, { q: qq, n: r.n1 || 1 });
      if (r.out === 'cutgem' || r.out === 'jewel') it.m = mat;
      if (qq === 5) master(G, u, it);
    }
    useAll(G, its, at);
  }
  for (const it of its) if (it.keep) { delete it.keep; it.res = 0; moveItem(G, it, at); }
  meet(u, 'craft', 60);
  G.stats.made++;
  if (r.out) G.made[r.out] = (G.made[r.out] || 0) + (r.qty || 1);
  closeOrder(G, b, j.o, r);
  b.w = 0;
  jobDone(u);
}
function master(G, u, it) {
  it.by = u.name;
  G.stats.masters = (G.stats.masters || 0) + 1;
  say(G, `${u.name} has made a masterwork: ${itemName(it).replace('masterful ', '')}!`, 0, it.i);
  think(G, u, 'mast', 'made a masterwork', 14, 7);
  dreamed(G, u, 'mast');
}
function closeOrder(G, b, id, r) {
  const o = b.orders.find(q => q.id === id);
  if (!o) return;
  if (o.mode === 'n') {
    o.n--;
    if (o.from) { const w = G.work.find(q => q.id === o.from); if (w) w.done = (w.done || 0) + 1; }
    if (o.n <= 0) { b.orders.splice(b.orders.indexOf(o), 1); if (!o.from) say(G, `${r.n}: order finished.`, 0, mid(b)); return; }
  }
  if (b.orders.length > 1) { b.orders.splice(b.orders.indexOf(o), 1); b.orders.push(o); }
}
export function makeRelic(G, u, j, b) {
  const R = G.rng, its = carried(G, u), at = mid(b), w = G.world;
  const val = 600 + its.reduce((a, i) => a + itemValue(i), 0) * 12 + ri(R, 0, 900);
  const mats = [...new Set(its.map(i => (ITEMS[i.t].nomat ? ITEMS[i.t].n : MATS[i.m].n)))];
  const type = relicType(R), name = relicName(R), big = w.events.filter(e => e.big && e.k !== 'fort'), ev = pick(R, big.length ? big : w.events);
  const where = pick(R, ['It bears an image of this scene:', 'Around the rim is written:', 'Inlaid upon it is a memory:']), odd = pick(R, ['It is warm to the touch.', 'It hums faintly at dusk.', 'No one can agree on its colour.', 'It is slightly heavier than it ought to be.', 'It smells of rain.', 'It casts two shadows.']);
  const desc = `${an(type).replace('a', 'A')} of ${mats.length > 1 ? `${mats.slice(0, -1).join(', ')} and ${mats.at(-1)}` : mats[0]}. ${where} ${plain(w, ev.t)} ${odd}`;
  its.forEach(it => delItem(G, it));
  const it = addItem(G, 'relic', its[0] ? its[0].m : 0, at, { name, desc, val, q: 5, by: u.name });
  const id = w.relics.length;
  w.relics.push({ id, n: name, type, maker: null, made: w.year, at: G.home, state: 'held at', desc });
  it.rid = id;
  chronicle(G, `${u.name} heard the Hum and made {a${id}}, ${an(type)}, at {s${G.home}}.`);
  say(G, `${u.name} has created ${name}, ${an(type)}!`, 2, at);
  u.hum = null; b.hum = 0; b.w = 0; u.relic = 2;
  train(G, u, j.lab, u.humKind === 'borrowed' ? 0 : 1800);
  think(G, u, 'relic', 'made a relic and is deeply content', 45, 60);
  dreamed(G, u, 'relic');
  u.stress = Math.min(u.stress, -20);
  for (const m of folk(G)) think(G, m, 'arel', 'marvelled at a new relic', 8, 6);
  fx(G, at, '✶', '#ffe080', 40);
  jobDone(u);
}
// A scholar fills a blank book.
export function writeBook(G, u, blank) {
  const w = G.world, k = makeBook(G.rng), title = k.n, q = qualityRoll(G, skill(u, 'scholar'));
  const at = blank.i >= 0 ? blank.i : u.i;
  delItem(G, blank);
  const id = w.books.length;
  w.books.push({ id, ...k, y: w.year, by: null, author: u.name, at: G.home });
  addItem(G, 'book', 0, at, { title, q, by: u.name });
  chronicle(G, `${u.name} wrote {k${id}} at {s${G.home}}.`, 0);
  say(G, `${u.name} has finished writing ${title}.`, 0, at);
  dreamed(G, u, 'book');
  think(G, u, 'book', 'finished a book', 12, 8);
}
