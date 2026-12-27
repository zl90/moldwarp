// Small pictures for menus. A canvas names its picture in data-s and is painted when the sheet is drawn.
import { M, MATS, ITEMS, BUILD, FOLK } from '../data.js';
import { itemArt, partArt, shopArt, wheelArt, shopColours } from '../art/things.js';
import { folkSprite } from '../art/folk.js';
import { plant } from '../art/tiles.js';
import { panelArt, panelGlyphs, tapestryArt } from '../art/panels.js';
import { beastArt, relicArt, placeArt } from '../art/tales.js';
import { planModel, plot, workModel } from '../art/model.js';
import { draft, firstSizes } from '../sim/plans.js';
import { workOf } from '../sim/works.js';
import { portrait, unitGlyph, LETTER } from '../render/frame.js';
import { glyph } from '../render/glyph.js';
import { app, V } from './state.js';
import { itemColour } from '../render/cell.js';

export const pic = (s, cls = '') => `<canvas data-s="${s}" class="${cls}"></canvas>`;
export const itemPic = it => pic(`i:${it.t}:${itemColour(it)}`);
const PLACES = { peak: '▲', volcano: '▲', river: '≈', lake: '≈', isle: '○', falls: '≈', spring: '○', chasm: '▼', cave: '∩', stones: '║', oak: '♣', spire: '╫', ruin: '∩' };
const PLAIN = { col: 0, hat: 1, tint: 0, tool: '', fem: false };
const find = id => { const G = app.G; return G.unitById.get(id) || G.held.find(u => u.id === id) || G.away.flatMap(m => m.men).find(u => u.id === id); };
function panelOf(a, b) {
  if (a === 'item') { const it = app.G.items.get(b); return it && it.panel; }
  const B = app.G.buildings.get(+a);
  return B && B.panels && B.panels[b];
}
function source(code) {
  const [k, a, b, d] = code.split(':');
  if (k === 'k') { const [w, d, f, turn, pave] = (b || '').split(',').map(n => +n || undefined), P = draft(a, b ? { a: w, b: d, f, turn, pave } : firstSizes(a)); return [V.ascii ? plot(P) : planModel(P, code)]; }
  if (k === 'w') { const w = workOf(app.G, a); return w ? [workModel(app.G, w, V.ascii)] : null; }
  if (k === 'u') { const u = find(+a); if (!u) return null; const [g, c] = unitGlyph(u); return [portrait(app.G, u), g, c]; }
  if (k === 'f') return [folkSprite({ ...PLAIN, sp: a, col: +b || 0 }, false), a[0], FOLK[a].fur[0]];
  if (k === 'v') return [folkSprite({ ...PLAIN, sp: a, hat: 0, vermin: true, lord: 1, mail: true, tool: 'sword' }, false), 'Y', '#ff5a4a'];
  if (k === 'a') { // a figure of the world history: people, fur, hat, and signs
    const [col, hat] = b.split(',').map(Number), has = f => (d || '').includes(f), vermin = has('v');
    return [folkSprite({ ...PLAIN, sp: a, col, hat: vermin ? 0 : hat, tint: 0, tool: has('s') ? 'sword' : '', fem: has('f'), vermin, lord: has('l'), mail: has('s'), mad: has('m'), husk: has('h') }, false), a[0], vermin ? '#ff5a4a' : '#e0c890'];
  }
  if (k === 'm') return [beastArt(a, +b, d), a[0].toUpperCase(), '#ff5a4a'];
  if (k === 'r') return [relicArt(a, b), '☼', '#f0c25c'];
  if (k === 'l') return [placeArt(a), PLACES[a] || '⌂', '#c8b888'];
  if (k === 't' || k === 's') { // a panel from a tapestry, a loose panel, or a sketch of one to come
    const p = k === 's' ? { sc: a, seed: 7, q: 0, cast: [{ sp: 'mole', col: 0, hat: 0 }, { sp: 'mole', col: 2, hat: 0 }] } : panelOf(a, +b);
    return p ? [V.ascii ? panelGlyphs(p, c => LETTER[c.sp] || 'm') : panelArt(p)] : null;
  }
  if (k === 'p') return [plant(a, b || '#7a9a48', 0, '#e06070'), '♣', '#80c060'];
  if (k === 'b') {
    const B = BUILD[a];
    if (B.shop || B.engine || a === 'windmill') return [shopArt(a), B.g, shopColours(a)[1]];
    if (a === 'tapestry') return [tapestryArt(['found', 'feast', 'wed', 'lord', 'deep', 'oath', 'leaf'].map(sc => ({ sc }))), B.g, '#d8a838'];
    if (a === 'waterwheel') return [wheelArt(0), B.g, '#c09060'];
    if (a === 'bell') return [partArt(a, MATS[M.bronze].c), B.g, '#e8c060'];
    return [partArt(a, B.need.some(n => ['log', 'any', 'boltthrower'].includes(n[0])) ? '#a87c48' : '#a0a0ac', '#f0d060'), B.g, '#e0c080'];
  }
  return [itemArt(a, b || MATS[1].c), ITEMS[a].g, b];
}
export function paint(cv) {
  const got = source(cv.dataset.s);
  if (!got) return;
  const [img, g, c] = got, use = V.ascii && g ? glyph(g, c || '#e0d0b0', 32) : img;
  cv.width = use.width; cv.height = use.height;
  const x = cv.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(use, 0, 0);
}
export const paintAll = el => el.querySelectorAll('canvas[data-s]').forEach(paint);
