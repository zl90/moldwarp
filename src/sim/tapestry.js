// The Tapestry: weavers sew the burrow’s own history, one panel at a time.
import { ITEMS, QMUL } from '../data.js';
import { ri, pick } from '../rng.js';
import { folk, say, delItem, free, ofType, takeOne, addItem, worldYear } from './core.js';
import { think } from './units.js';
import { builts } from './match.js';
import { pactsOf } from './bell.js';
import { plain } from '../world/history.js';

export const ROOM = 12; // panels on one tapestry
// Which picture tells an event. The first rule that fits wins.
const RULES = [
  [/broke ground/, 'found'], [/\} raised /, 'build'], [/three old verses/, 'blade'], [/marched on|who led the/, 'lord'], [/swore an oath|answered the bell/, 'oath'], [/ held the /, 'feast'], [/attacked/, 'raid'], [/heard the Hum|had a great idea|\{a\d+\} home|\{a\d+\} was stolen/, 'relic'], [/\{b\d+\}/, 'beast'], [/were wed/, 'wed'], [/was born/, 'birth'],
  [/stood against|driven off|raided/, 'war'], [/ wrote /, 'book'], [/caverns|heartsilver|unlit/, 'deep'], [/ became /, 'office'], [/brought home|as a child/, 'child'], [/counted|carried on|fell silent/, 'year'],
];
export const sceneOf = t => { const r = RULES.find(q => q[0].test(t)); return r ? r[1] : 'grave'; };
const SMALL = ['year', 'office', 'book'];
// Everything that happened here and is not sewn yet. The great days come first, and the rest in order.
export function untold(G) {
  const home = `{s${G.home}}`, l = G.world.events.filter(e => e.k === 'fort' && !e.sewn && e.y >= G.y0 && e.t.includes(home));
  const rank = e => { if (e.want) return 0; return e.big && !SMALL.includes(sceneOf(e.t)) ? 1 : 2; };
  return l.map((e, i) => [e, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(q => q[0]);
}
export function wantNext(G, e) { for (const o of G.world.events) if (o.want) delete o.want; e.want = 1; }
const lookOf = u => ({ sp: u.peo || 'mole', col: u.col || 0, hat: u.hat || 0, fem: !!u.fem });
function cast(G, txt) { // the folk who are named in the story, or two who were there
  const all = [...folk(G), ...G.dead.filter(d => d.peo)], n = all.filter(u => txt.includes(u.name || u.n)).slice(0, 3).map(lookOf), l = folk(G), pact = pactsOf(G).find(p => txt.toLowerCase().includes(p.n.toLowerCase()));
  if (pact) return [lookOf(pick(G.rng, l.length ? l : [{}])), { sp: pact.k, col: 1, hat: 0, fem: false }];
  while (n.length < 2 && l.length) n.push(lookOf(pick(G.rng, l)));
  return n;
}
export function sew(G, u, q) { // one panel, ready to hang
  const e = untold(G)[0], base = { by: u.name, q, seed: ri(G.rng, 0, 9999) };
  if (!e) return { ...base, sc: 'leaf', y: worldYear(G), txt: 'A border of oak leaves, acorns and one hidden snail.', cast: [] };
  e.sewn = 1; delete e.want;
  const txt = plain(G.world, e.t);
  return { ...base, sc: sceneOf(e.t), y: e.y, txt, cast: cast(G, txt) };
}
export function weave(G, u, its, at, q) {
  const p = sew(G, u, q);
  addItem(G, 'panel', its[0].m, at, { q, panel: p, desc: `Year ${p.y}: ${p.txt}` });
  delItem(G, its[0]); takeOne(G, its[1], at); takeOne(G, its[2], at);
  think(G, u, 'sewed', 'sewed a picture of our story', 6, 4);
}
const price = p => ITEMS.panel.v * QMUL[p.q || 0];
export function hang(G, b, it) {
  const p = it.panel || { sc: 'leaf', y: worldYear(G), txt: 'A border of leaves.', cast: [], by: '', q: it.q, seed: it.id };
  b.panels = b.panels || [];
  b.panels.push({ ...p, m: it.m });
  delItem(G, it);
  b.v = Math.min(3000, 30 + b.panels.reduce((a, k) => a + price(k), 0));
  b.q = Math.round(b.panels.reduce((a, k) => a + (k.q || 0), 0) / b.panels.length);
  G.roomCache.clear();
  G.redraw = true;
  say(G, `A new picture hangs on the tapestry. ${p.sc === 'leaf' ? '' : `It shows a story from the year ${p.y}.`}`.trim(), 0, b.tiles[1]);
  for (const m of folk(G)) think(G, m, 'panel', 'saw the new picture on the tapestry', 4, 3);
}
export function tapestryWatch(G) { // every hundred ticks: send finished panels to a tapestry with room
  const l = builts(G, 'tapestry').filter(b => !b.want && (b.panels || []).length < ROOM);
  if (!l.length) return;
  const taken = new Set([...G.buildings.values()].map(b => b.want).filter(Boolean));
  for (const it of ofType(G, 'panel')) if (free(it) && !it.mark && !taken.has(it.id)) { const b = l.shift(); if (!b) return; b.want = it.id; }
}
export function takeDown(G, b) { // panels come off as goods, and can hang again elsewhere
  for (const p of b.panels || []) addItem(G, 'panel', p.m, b.tiles[0], { q: p.q, panel: p, desc: `Year ${p.y}: ${p.txt}` });
  b.panels = [];
}
export function admirePanel(G, u, b) {
  const p = b.panels && b.panels.length ? pick(G.rng, b.panels) : null;
  if (!p) return false;
  think(G, u, 'art', p.sc === 'leaf' ? 'looked for the snail on the tapestry' : `showed a friend the year ${p.y} on the tapestry`, 6 + p.q * 2, 3);
  return true;
}
