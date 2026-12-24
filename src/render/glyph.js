// Letters for the ASCII view, drawn once per size and colour.
import { canvas } from '../art/paint.js';

let size = 0;
const cache = new Map();
export function glyph(ch, col, n) {
  if (n !== size) { cache.clear(); size = n; }
  const k = ch + col;
  let c = cache.get(k);
  if (c) return c;
  if (cache.size > 3000) cache.clear();
  c = canvas(n);
  const x = c.getContext('2d');
  x.fillStyle = col;
  x.font = `bold ${Math.round(n * .92)}px "DejaVu Sans Mono", Menlo, Consolas, "Roboto Mono", monospace`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(ch, n / 2, n * .54);
  cache.set(k, c);
  return c;
}
