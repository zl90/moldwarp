// The title picture: a hill cut open. Birches stand on it, folk go about their work inside it, and something sleeps
// below. The sky follows the player's own clock and the turf follows the month.
import { canvas, shade, blend } from '../art/paint.js';
import { hash2 } from '../rng.js';
import { folkSprite } from '../art/folk.js';
import { plant } from '../art/tiles.js';
import { partArt, itemArt } from '../art/things.js';
import { skyAt } from './gauge.js';
import { turfOf } from './skin.js';

const pen = x => (a, b, w, h, c) => { x.fillStyle = c; x.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h)); };
const LAYERS = [['#5c3f28', 0], ['#6e4630', .2], ['#5d5a58', .42], ['#474a52', .66], ['#332b30', .86]];
const seasonNow = () => [3, 3, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3][new Date().getMonth()];
const wave = (x, a, b, n) => Math.sin(x / a + n) * b + Math.sin(x / (a * .37) + n * 2) * b * .4;

function birch(r, x, base, tall, w, turf, bare) {
  for (let y = 0; y < tall; y++) {
    const lean = Math.round(Math.sin(y / 40 + x) * 2);
    r(x + lean, base - y, w, 1, '#dedbd4'); r(x + lean, base - y, 1, 1, '#ffffff'); r(x + lean + w - 1, base - y, 1, 1, '#a49c98');
    if (hash2(x, y, 3) > .86) r(x + lean + (hash2(x, y, 4) > .5 ? 0 : 1), base - y, Math.max(2, w - 2), 1, '#3a302e');
  }
  r(x - 1, base - 1, w + 2, 2, '#4a403c');
  const l = [turf.a, turf.b, turf.c];
  for (let k = 0; k < 9; k++) { const y = base - tall * (.55 + k * .055), d = k % 2 ? 1 : -1; for (let q = 0; q < 7 + (k * 5) % 6; q++) r(x + w / 2 + d * q, y - q * .7, 1, 1, '#5a4c48'); }
  if (bare) return;
  for (let k = 0; k < 95; k++) { const a = hash2(k, x, 5) * 6.28, q = Math.sqrt(hash2(k, x, 6)), px = x + w / 2 + Math.cos(a) * q * 23, py = base - tall * .84 + Math.sin(a) * q * tall * .3; r(px, py, 3 + k % 3, 2 + k % 2, l[k % 3]); }
}

// Rooms are found from the shape of the screen, so that the menu never hides all of them.
function plan(w, h, wide, room2) {
  const g = Math.round(h * (wide ? .4 : .36)), R = [];
  if (wide) {
    const c = w / 2 - 62;
    R.push({ x: 8, y: g + 16, w: c - 16, k: 'hall' }, { x: 8, y: g + 58, w: c - 34, k: 'dig' }, { x: w / 2 + 70, y: g + 16, w: c - 16, k: 'cellar' }, { x: w / 2 + 88, y: g + 58, w: c - 34, k: 'sleep' });
  } else {
    R.push({ x: 7, y: g + 12, w: w - 14, k: 'hall' });
    if (g + 84 < room2) R.push({ x: 7, y: g + 54, w: w - 14, k: 'dig' });
  }
  return { g, R };
}
function backdrop(w, h, wide, hour, s, room2) {
  const c = canvas(w, h), x = c.getContext('2d'), r = pen(x), { g, R } = plan(w, h, wide, room2), turf = turfOf(s), night = hour < 5.5 || hour > 18.8, dim = v => (night ? blend(v, '#141c38', .5) : v);
  const top = blend(skyAt(hour), '#1c1613', .22), low = blend(skyAt(hour), '#e8b888', night ? .1 : .26);
  for (let y = 0; y < g + 8; y += 3) r(0, y, w, 3, blend(top, low, Math.min(1, y / g)));
  if (night) for (let k = 0; k < 70; k++) r(hash2(k, 1, 1) * w, hash2(k, 2, 1) * g * .8, 1, 1, k % 4 ? '#8c90b8' : '#f0ead8');
  const p = night ? ((hour + 24 - 18.8) % 24) / 10.7 : (hour - 5.5) / 13.3, sx = w * (.12 + p * .7), sy = g * (.74 - Math.sin(p * Math.PI) * .25);
  if (night) { r(sx + 2, sy, 8, 12, '#ece8d8'); r(sx, sy + 2, 12, 8, '#ece8d8'); r(sx + 3, sy + 3, 2, 2, '#c8c4b8'); r(sx + 7, sy + 6, 2, 2, '#c8c4b8'); } else { r(sx + 2, sy, 10, 14, '#ffe08a'); r(sx, sy + 2, 14, 10, '#ffe08a'); r(sx + 3, sy + 3, 8, 8, '#fff6c8'); }
  for (const [n, col, a] of [[1, .55, 30], [2, .3, 18]]) for (let q = 0; q < w; q++) { const y = g - a + wave(q, 26 + n * 7, 6, n * 4 + 1); r(q, y, 1, g - y + 8, blend(dim(turf.b), low, col)); if (hash2(q, n, 8) > .8) r(q, y - 3 - hash2(q, n, 9) * 4, 2, 6, blend(dim(turf.b), low, col - .12)); }
  const ground = q => g + Math.round(wave(q, 34, 2.4, 1));
  const deep = h - g;
  for (let y = g - 6; y < h; y++) for (let q = 0; q < w; q += 2) {
    const e = ground(q);
    if (y < e) continue;
    const f = (y - e + wave(q, 21, 3, y > g + deep * .5 ? 5 : 2)) / deep;
    let col = LAYERS[0][0];
    for (const [k, from] of LAYERS) if (f >= from) col = k;
    const n = hash2(q, y, 11);
    if (n > .93) col = shade(col, .14); else if (n < .1) col = shade(col, -.2);
    r(q, y, 2, 1, col);
  }
  for (let k = 0; k < w * deep / 420; k++) { const a = hash2(k, 5, 12) * w, b = g + 12 + hash2(k, 6, 12) * (deep - 18), n = 3 + hash2(k, 7, 12) * 5; r(a, b, n, 3, 'rgba(255,240,220,.09)'); r(a + 1, b - 1, n - 2, 1, 'rgba(255,240,220,.14)'); r(a, b + 3, n, 1, 'rgba(0,0,0,.25)'); }
  // the emberflow, with the heat above it
  for (let q = 0; q < w; q++) { const y = h - 7 - wave(q, 17, 2, 3); for (let k = 1; k < 5; k++) r(q, y - k * 4, 1, 4, `rgba(255,96,30,${.2 - k * .042})`); r(q, y, 1, 20, '#c23c14'); r(q, y, 1, 1, '#ffc050'); r(q, y + 1, 1, 1, '#f07024'); }
  const trees = wide ? [[w * .07, 78, 7], [w * .19, 58, 5], [w * .83, 66, 6], [w * .94, 84, 7]] : [[w * .06, 66, 6], [w * .9, 74, 7]];
  for (const [a, tall, n] of trees) birch(r, Math.round(a), ground(Math.round(a)) + 2, Math.min(tall, g * (wide ? .72 : .6)), n, { a: dim(turf.a), b: dim(turf.b), c: dim(turf.c) }, s === 3);
  for (let q = 0; q < w; q++) { const e = ground(q), n = hash2(q, 1, 13); r(q, e - 1 - n * 2.4, 1, 4 + n * 2, dim(q % 3 ? turf.a : turf.b)); if (n > .5) r(q, e - 1 - n * 2.4, 1, 1, dim(turf.c)); r(q, e + 3, 1, 1, 'rgba(0,0,0,.35)'); }
  for (let q = 14; q < w - 20; q += 23) if (hash2(q, 2, 14) > .45) x.drawImage(plant(s === 3 ? 'caps' : 'bush', dim(turf.b), 0, dim(turf.dot[0])), q, ground(q) - 12);
  for (const o of R) room(r, x, o);
  if (!wide && R[1]) { const a = w - 34; r(a, R[0].y + TALL - 4, 11, R[1].y - R[0].y - TALL + 7, '#1a1310'); r(a + 1, R[0].y + TALL - 14, 1, R[1].y - R[0].y + 12, '#8a6236'); r(a + 9, R[0].y + TALL - 14, 1, R[1].y - R[0].y + 12, '#8a6236'); for (let y = R[0].y + TALL - 12; y < R[1].y + TALL - 4; y += 4) r(a + 1, y, 9, 1, '#b08850'); }
  const door = R[0].x + (wide ? R[0].w * .6 : w * .3); // a shaft up to the light, with a round door on the hill
  const e = ground(Math.round(door));
  r(door, e - 1, 12, R[0].y - e + 3, '#1a1310'); for (let y = e + 1; y < R[0].y + 2; y += 4) r(door + 2, y, 8, 1, '#8a6236');
  r(door - 3, e - 11, 18, 12, '#6b4a2e'); r(door - 1, e - 14, 14, 4, dim(turf.a)); r(door - 4, e - 11, 20, 2, dim(turf.b)); r(door + 1, e - 9, 10, 10, '#a83c3c'); r(door + 1, e - 9, 10, 1, '#d06858'); r(door + 8, e - 4, 1, 1, '#ffd070');
  return { c, R, g, smoke: [door + 17, e - 13] };
}
const TALL = 27;
function room(r, x, o) {
  r(o.x - 1, o.y + 1, o.w + 2, TALL - 2, '#1a1310'); r(o.x + 1, o.y - 1, o.w - 2, TALL + 1, '#1a1310');
  r(o.x, o.y + 1, o.w, TALL - 3, '#33251d'); for (let k = 0; k < o.w / 7; k++) r(o.x + hash2(k, o.y, 1) * (o.w - 4), o.y + 2 + hash2(k, o.y, 2) * 18, 3, 1, k % 2 ? '#403026' : '#291d17');
  r(o.x, o.y + TALL - 3, o.w, 3, '#7c5a3c'); r(o.x, o.y + TALL - 3, o.w, 1, '#a87c54');
  for (let q = o.x + 10; q < o.x + o.w - 6; q += 34) { r(q, o.y, 2, TALL - 3, '#5d4026'); r(q - 3, o.y, 8, 2, '#7a5634'); }
  const put = (img, a) => { if (a > o.x + 2 && a < o.x + o.w - 16) x.drawImage(img, Math.round(a), o.y + TALL - 18); }, wood = '#a87c48', stone = '#a0a0ac';
  const at = f => o.x + o.w * f;
  if (o.k === 'hall') { put(partArt('table', wood), at(.44)); put(itemArt('mug', '#c0a070'), at(.44) + 1); put(partArt('chair', wood), at(.56)); put(partArt('bookcase', wood), at(.7)); } else if (o.k === 'cellar') for (let k = 0; k < 5; k++) put(itemArt(k % 2 ? 'drink' : 'barrel', '#8a6236', '#f0b050'), at(.08 + k * .17)); else if (o.k === 'sleep') { put(partArt('bed', wood), at(.15)); put(partArt('bed', wood), at(.45)); put(partArt('cabinet', wood), at(.7)); } else for (let k = 0; k < 3; k++) put(itemArt('boulder', stone), at(.1 + k * .24));
}

const LOOK = { col: 0, hat: 1, tint: 0, tool: '', fem: false };
const CAST = {
  hall: [['mole', 0, 'mug', .14, .3, 2], ['hedgehog', 1, '', .5, 0, 3], ['mouse', 2, '', .74, .12, 3]], dig: [['mole', 3, 'pick', .72, 0, 2], ['mole', 1, '', .2, .35, 1]],
  cellar: [['badger', 0, '', .2, .5, 3], ['otter', 2, 'hammer', .75, .1, 2]], sleep: [['squirrel', 1, '', .3, .4, 5]],
};
export function playScene(cv) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let made = null, key = '', last = 0;
  const x = cv.getContext('2d');
  function draw(now) {
    if (!cv.isConnected) return;
    if (!still) requestAnimationFrame(draw);
    if (made && now - last < 60) return;
    last = now;
    const W = cv.clientWidth, H = cv.clientHeight, d = new Date(), hour = d.getHours() + d.getMinutes() / 60;
    if (!W || !H) return;
    const px = Math.max(2, Math.min(5, Math.round(Math.min(W / 150, H / 200)))), w = Math.ceil(W / px), h = Math.ceil(H / px), wide = w > 280, menu = cv.parentNode.querySelector('.btns button'), low = menu ? Math.floor(menu.getBoundingClientRect().top / px) : 0, k = `${w},${h},${low},${Math.floor(hour * 4)}`;
    if (k !== key) { key = k; cv.width = w; cv.height = h; made = backdrop(w, h, wide, hour, seasonNow(), low); }
    const r = pen(x), t = now / 1000;
    x.drawImage(made.c, 0, 0);
    for (let q = 0; q < 5; q++) { const a = (t * .22 + q / 5) % 1; r(made.smoke[0] + Math.sin(a * 7 + q) * 3 + a * 9, made.smoke[1] - a * 34, 2 + a * 4, 2 + a * 3, `rgba(230,226,216,${.34 * (1 - a)})`); }
    for (const o of made.R) {
      for (const [sp, col, tool, f, go, pace] of CAST[o.k]) {
        const s = Math.sin(t / pace + f * 9), img = folkSprite({ ...LOOK, sp, col, hat: (col * 2 + 1) % 6, tool }, Math.cos(t / pace + f * 9) < 0 && go > 0), step = go ? Math.abs(Math.sin(t * 6 + f * 5)) : 0, dig = tool === 'pick' ? Math.max(0, Math.sin(t * 5)) * 2 : 0;
        x.drawImage(img, Math.round(o.x + Math.max(1, Math.min(o.w - 21, o.w * f + s * go * o.w * .4)) + dig), Math.round(o.y + TALL - 26 - step));
      }
      const l = o.x + o.w * .36, glow = 15 + Math.sin(t * 3 + o.x) * 1.2;
      x.globalCompositeOperation = 'lighter';
      for (const [q, a] of [[2.2, .05], [1.5, .07], [.8, .1]]) { x.fillStyle = `rgba(255,176,80,${a})`; x.beginPath(); x.ellipse(l + 2, o.y + 8, glow * q, Math.min(TALL / 2, glow * q * .8), 0, 0, 7); x.fill(); }
      x.globalCompositeOperation = 'source-over';
      r(l + 1, o.y, 2, 4, '#4a3a30'); r(l, o.y + 4, 4, 5, '#8a6a3a'); r(l + 1, o.y + 5, 2, 3, '#ffe9a0');
    }
    for (let q = 0; q < 6; q++) { const a = (t * .3 + q * .19) % 1; r(hash2(q, 1, 21) * w, h - 8 - a * 26, 1, 1, `rgba(255,190,90,${1 - a})`); }
    sleeper(r, w, h, t);
  }
  requestAnimationFrame(draw);
}
function sleeper(r, w, h, t) { // it opens one eye now and then
  const a = (t + 6) % 19, lid = a > 16 ? Math.min(3, Math.floor(Math.min(a - 16, 19 - a) * 5)) : 0, X = w * .5 - 14, y = h - 15;
  for (let q = -30; q < 60; q++) { const top = y + 3 + ((q - 14) / 15) ** 4 * .5; if (top < h) r(X + q, top, 1, h - top, '#1a1012'); }
  for (const [q, n] of [[-3, 6], [29, 6], [4, 3], [22, 3]]) r(X + q, y + 4 - n, 2, n + 3, '#1a1012');
  for (const e of [X + 4, X + 20]) { r(e, y + 5, 6, 1, '#4a2a22'); if (lid) { r(e, y + 5 - (lid >> 1), 6, lid, '#ffb428'); r(e + 2, y + 5 - (lid >> 1), 2, lid, '#3a0c08'); } }
}
