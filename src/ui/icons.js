// Small pictures for menus. A canvas names its picture in data-s and is painted when the sheet is drawn.
import { MATS, ITEMS, BUILD, FOLK } from '../data.js';
import { itemArt, partArt, shopArt, wheelArt, shopColours } from '../art/things.js';
import { folkSprite } from '../art/folk.js';
import { plant } from '../art/tiles.js';
import { portrait, unitGlyph } from '../render/frame.js';
import { glyph } from '../render/glyph.js';
import { app, V } from './state.js';
import { itemColour } from '../render/cell.js';

export const pic = (s, cls = '') => `<canvas data-s="${s}" class="${cls}"></canvas>`;
export const itemPic = it => pic(`i:${it.t}:${itemColour(it)}`);
const PLAIN = { col: 0, hat: 1, tint: 0, tool: '', fem: false };
const find = id => { const G = app.G; return G.unitById.get(id) || G.held.find(u => u.id === id) || G.away.flatMap(m => m.men).find(u => u.id === id); };
function source(code) {
  const [k, a, b] = code.split(':');
  if (k === 'u') { const u = find(+a); if (!u) return null; const [g, c] = unitGlyph(u); return [portrait(app.G, u), g, c]; }
  if (k === 'f') return [folkSprite({ ...PLAIN, sp: a, col: +b || 0 }, false), a[0], FOLK[a].fur[0]];
  if (k === 'p') return [plant(a, b || '#7a9a48', 0, '#e06070'), '♣', '#80c060'];
  if (k === 'b') {
    const B = BUILD[a];
    if (B.shop || B.engine || a === 'windmill') return [shopArt(a), B.g, shopColours(a)[1]];
    if (a === 'waterwheel') return [wheelArt(0), B.g, '#c09060'];
    return [partArt(a, B.need.some(n => ['log', 'any', 'boltthrower'].includes(n[0])) ? '#a87c48' : '#a0a0ac', '#f0d060'), B.g, '#e0c080'];
  }
  return [itemArt(a, b || MATS[1].c), ITEMS[a].g, b];
}
export function paint(cv) {
  const got = source(cv.dataset.s);
  if (!got) return;
  const [img, g, c] = got, use = V.ascii ? glyph(g, c || '#e0d0b0', 32) : img;
  cv.width = use.width; cv.height = use.height;
  const x = cv.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(use, 0, 0);
}
export const paintAll = el => el.querySelectorAll('canvas[data-s]').forEach(paint);
