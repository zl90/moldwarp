// Two instruments of the status display. The sky glass shows the hour, the season and the weather. The core sample shows
// every level of the hill, coloured by what has been seen there, with the galleries, the folk, any foes and any marked work shown beside it.
import { W, H, D, L, T, F, MATS, BASE } from '../data.js';
import { season, hour } from '../sim/core.js';
import { foeOf } from '../render/frame.js';
import { V } from './state.js';
import { shade, blend } from '../art/paint.js';
import { turfOf } from './skin.js';

// ---------- the sky glass: 22 × 22 ----------
const SKY = [[0, '#141c38'], [4.5, '#26305a'], [6, '#c87860'], [7, '#d8b898'], [8, '#6fb0c8'], [16, '#5aa0c0'], [18.5, '#d88048'], [20.5, '#3a3460'], [24, '#141c38']];
export function skyAt(h) {
  const k = SKY.findIndex(q => q[0] > h), b = SKY[k < 0 ? SKY.length - 1 : k], a = SKY[Math.max(0, (k < 0 ? SKY.length : k) - 1)];
  return blend(a[1], b[1], b[0] === a[0] ? 0 : (h - a[0]) / (b[0] - a[0]));
}
const GREY = { cloud: .45, rain: .6, storm: .75, snow: .4, mist: .6, ash: .5 };
export function drawSky(cv, G) {
  const x = cv.getContext('2d'), h = hour(G), k = G.weather.k, day = h > 5.5 && h < 18.8, r = (a, b, w, q, c) => { x.fillStyle = c; x.fillRect(a, b, w, q); };
  let sky = skyAt(h);
  if (GREY[k]) sky = blend(sky, k === 'ash' ? '#8c4c74' : '#707880', GREY[k]);
  r(0, 0, 22, 22, sky); r(0, 11, 22, 6, shade(sky, .14));
  if (!day && !GREY[k]) for (const [a, b] of [[4, 4], [10, 2], [16, 6], [7, 9], [18, 11]]) r(a, b, 1, 1, '#e8e4d0');
  const p = day ? (h - 5.5) / 13.3 : ((h + 24 - 18.8) % 24) / 10.7, sx = Math.round(p * 20 - 1), sy = Math.round(13 - Math.sin(p * Math.PI) * 10);
  if (day) { r(sx, sy + 1, 5, 3, '#ffd860'); r(sx + 1, sy, 3, 5, '#ffd860'); r(sx + 1, sy + 1, 2, 2, '#fff4b8'); } else { r(sx, sy, 4, 4, '#e8e6d8'); r(sx + 2, sy, 2, 2, sky); }
  if (k !== 'clear') { const c = k === 'storm' ? '#565c68' : '#c8ccd0'; r(3, 5, 10, 3, c); r(5, 3, 5, 2, c); r(11, 8, 9, 3, shade(c, -.12)); r(13, 6, 4, 2, shade(c, -.12)); }
  if (k === 'rain' || k === 'storm') for (const [a, b] of [[4, 10], [8, 12], [12, 13], [16, 12], [6, 14], [18, 14]]) r(a, b, 1, 2, '#a8d0f0');
  if (k === 'snow') for (const [a, b] of [[4, 10], [8, 13], [12, 12], [16, 14], [18, 12], [6, 15]]) r(a, b, 1, 1, '#ffffff');
  if (k === 'storm') { r(10, 9, 2, 2, '#fff0a0'); r(9, 11, 2, 2, '#fff0a0'); }
  const t = turfOf(season(G)), g = day ? 0 : -.35;
  r(0, 17, 22, 5, shade('#4a3626', g)); r(0, 16, 22, 2, shade(t.a, g)); r(3, 15, 7, 1, shade(t.a, g)); r(4, 15, 4, 1, shade(t.c, g)); r(13, 15, 1, 1, shade(t.c, g)); r(17, 15, 2, 1, shade(t.b, g));
}

// ---------- the core sample: 46 wide, five pixels to a level ----------
const ROW = 5;
let strata = null;
function survey(G) { // the commonest thing seen on each level, and how much of it is dug out
  const t = turfOf(season(G)), out = [];
  for (let z = 0; z < D; z++) {
    const n = new Map();
    let open = 0, seen = 0;
    for (let y = 2; y < H; y += 4) for (let x = 2; x < W; x += 4) {
      const i = x + y * W + z * L;
      if (!G.seen[i]) continue;
      const q = G.tile[i];
      seen++;
      if (q === T.AIR) continue;
      let c = MATS[G.mat[i]].c;
      if (q === T.EMBER || G.mag[i]) c = '#e8501c'; else if (G.water[i]) c = '#3f7cb8'; else if (G.flag[i] & F.GRASS) c = t.a;
      n.set(c, (n.get(c) || 0) + 1);
      if (z < BASE && q !== T.WALL) open++;
    }
    const top = [...n].sort((a, b) => b[1] - a[1])[0];
    let c = null;
    if (top) c = top[0]; else if (seen) c = z >= BASE ? '#7fb2c6' : '#0e0b0a';
    out.push({ c, open });
  }
  return out;
}
let at = 0;
export function drawCore(cv, G, z, force) {
  const now = performance.now(), x = cv.getContext('2d'), r = (a, b, w, h, c) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
  if (!strata || force === 'new' || now - at > 1800) { strata = survey(G); at = now; }
  x.clearRect(0, 0, cv.width, cv.height);
  const folk = new Uint8Array(D), foes = new Uint8Array(D), work = new Uint8Array(D);
  for (const i of G.desig.keys()) work[(i / L) | 0] = 1;
  for (const b of G.buildings.values()) if (!b.built) work[(b.tiles[0] / L) | 0] = 1;
  for (const u of G.units) { if (u.gone) continue; const q = (u.i / L) | 0; if (u.k === 'mole') folk[q]++; else if (foeOf(G, V, u) && G.seen[u.i]) foes[q]++; }
  for (let q = 0; q < D; q++) {
    const y = (D - 1 - q) * ROW, s = strata[q];
    if (!s.c) { r(6, y, 14, ROW, '#120e0c'); r(8 + (q * 5) % 9, y + 2, 2, 1, '#3a2e27'); } else {
      r(6, y, 14, ROW, s.c); r(6, y, 14, 1, shade(s.c, .16)); r(6, y, 2, ROW, shade(s.c, .1)); r(17, y, 3, ROW, shade(s.c, -.28));
      r(9 + (q * 7) % 7, y + 2, 2, 1, shade(s.c, -.22));
      if (s.open) { const w = Math.min(11, 2 + Math.round(Math.sqrt(s.open))); r(13 - (w >> 1), y + 1, w, 3, '#17110e'); r(13, y + 2, 1, 1, '#ffcf70'); }
    }
    if (folk[q]) r(22, y + 1, folk[q] > 9 ? 4 : 2, 3, '#efe8d8');
    if (foes[q]) r(27, y + 1, 2, 3, '#ff5a48');
    if (work[q]) r(30, y + 1, 2, 3, '#ffd860');
  }
  r(5, 0, 1, D * ROW, '#0c0908'); r(20, 0, 1, D * ROW, '#0c0908');
  const y = (D - 1 - z) * ROW;
  r(2, y - 1, 21, 1, '#ffc94d'); r(2, y + ROW, 21, 1, '#ffc94d'); r(2, y, 2, ROW, '#ffc94d'); r(22, y, 1, ROW, '#ffc94d');
}
export const coreSize = [32, D * ROW];
// Slide a finger along the core to change level.
export function coreTouch(cv, go) {
  const pick = e => { const b = cv.getBoundingClientRect(); go(Math.max(0, Math.min(D - 1, D - 1 - Math.floor((e.clientY - b.top) / b.height * D)))); };
  cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic events */ } pick(e); });
  cv.addEventListener('click', () => {}); // without this Chrome gives a touch near the ends to the arrow beside it
  cv.addEventListener('pointermove', e => { if (e.buttons || e.pressure > 0) pick(e); });
}
