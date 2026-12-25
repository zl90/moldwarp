// Animals and monsters. 24×24 pixels, facing right, feet on the bottom row.
import { UNITS } from '../data/creatures.js';
import { hash2 } from '../rng.js';
import { sprite, shade } from './paint.js';

const INK = '#120e18', WHITE = '#f4efe6';
function quad(r, c, o) { // a four-legged beast: w body width, h height, leg length, plus its trimmings
  const { w = 12, h = 6, leg = 4, neck = 2, hw = 5, hh = 4, snout = 2, ear = 'short', tail = 'short', belly, wool } = o, l = shade(c, .2), d = shade(c, -.3), by = 23 - leg - h, bx = 10 - (w >> 1);
  r(bx + 1, 23 - leg, 2, leg, d); r(bx + w - 4, 23 - leg, 2, leg, d); r(bx + 3, 23 - leg, 2, leg, c); r(bx + w - 2, 23 - leg, 2, leg, c);
  r(bx, by, w, h, c); r(bx + 1, by - 1, w - 2, 1, l);
  if (belly) r(bx + 1, by + h - 2, w - 2, 2, belly);
  if (wool) for (let k = 0; k < 10; k++) r(bx + (k * 4) % w, by - 1 + (k * 3) % h, 2, 2, k % 2 ? l : shade(c, -.1));
  const hx = bx + w - 2, hy = by - neck - 1;
  r(hx, hy + 2, 3, neck + 2, c); r(hx + 1, hy, hw, hh, c); r(hx + 1, hy, hw, 1, l); r(hx + 1 + hw, hy + 1, snout, hh - 1, o.nose || l); r(hx + hw, hy + 1, 1, 1, INK);
  if (ear === 'short') { r(hx + 1, hy - 2, 2, 2, d); } else if (ear === 'long') { r(hx + 1, hy - 5, 1, 5, c); r(hx + 3, hy - 5, 1, 5, l); } else if (ear === 'antler') { r(hx + 1, hy - 5, 1, 5, '#e0d0a8'); r(hx - 1, hy - 5, 2, 1, '#e0d0a8'); r(hx + 4, hy - 5, 1, 5, '#e0d0a8'); r(hx + 5, hy - 4, 2, 1, '#e0d0a8'); } else if (ear === 'horn') { r(hx + 1, hy - 2, 1, 2, '#e8dcc0'); r(hx + 4, hy - 2, 1, 2, '#e8dcc0'); r(hx, hy - 3, 1, 1, '#e8dcc0'); }
  if (tail === 'short') r(bx - 1, by, 1, 2, l); else if (tail === 'long') { r(bx - 3, by + 1, 3, 1, c); r(bx - 4, by - 3, 1, 4, c); } else if (tail === 'bushy') { r(bx - 4, by, 4, 3, c); r(bx - 5, by + 1, 2, 2, WHITE); } else if (tail === 'puff') r(bx - 2, by + 1, 2, 2, WHITE); else if (tail === 'curl') { r(bx - 2, by - 1, 2, 1, c); r(bx - 2, by, 1, 2, c); }
}
function bird(r, c, o = {}) {
  const { leg = 3, neck = 1, s = 7, comb, tail = 3 } = o, by = 23 - leg - 5, l = shade(c, .25), d = shade(c, -.3);
  r(9, 23 - leg, 1, leg, '#d09040'); r(12, 23 - leg, 1, leg, '#d09040'); r(7, by, s, 5, c); r(8, by - 1, s - 2, 1, l); r(8, by + 2, s - 3, 2, d); r(7 - tail, by - 1, tail, 2, d);
  r(6 + s, by - 2 - neck, 3, 4 + neck, o.head || c); r(9 + s, by - 1 - neck, 2, 1, '#f0b040'); r(7 + s, by - 1 - neck, 1, 1, INK);
  if (comb) r(6 + s, by - 4 - neck, 3, 2, '#d83c30');
}
function snake(r, c, o = {}) { const l = shade(c, .25), d = shade(c, -.3), t = o.t || 2; r(2, 21, 7, t, c); r(8, 19, 3, t + 1, c); r(10, 21, 6, t, c); r(15, 17, 3, t + 3, c); r(16, 15, 5, 3 + (t > 2 ? 2 : 0), c); r(19, 16, 1, 1, '#ffe040'); r(21, 17, 2, 1, '#e04040'); for (let k = 3; k < 16; k += 3) r(k, 21, 1, 1, k % 2 ? d : l); }
function bug(r, c, o = {}) {
  const l = shade(c, .3), d = shade(c, -.35);
  for (let k = 0; k < 3; k++) { r(5 + k * 5, 20, 1, 3, d); r(3 + k * 5, 18, 1, 2, d); }
  r(4, 12, 14, 8, c); r(6, 10, 10, 2, c); r(6, 11, 8, 1, l); r(11, 11, 1, 9, d); r(17, 14, 4, 5, d); r(19, 15, 1, 1, '#ffe080');
  if (o.horn) { r(20, 11, 1, 4, d); r(21, 10, 1, 2, d); }
}
const DRAW = {
  rabbit: (r, c) => quad(r, c, { w: 7, h: 5, leg: 2, neck: 0, hw: 4, snout: 1, ear: 'long', tail: 'puff' }), deer: (r, c) => quad(r, c, { w: 12, h: 5, leg: 7, neck: 4, hw: 4, ear: 'antler', tail: 'puff', belly: '#e8d0a8' }), fox: (r, c) => quad(r, c, { w: 11, h: 5, leg: 5, neck: 1, snout: 3, tail: 'bushy' }), boar: (r, c) => { quad(r, c, { w: 14, h: 8, leg: 4, neck: 0, hw: 5, hh: 6, snout: 2, nose: '#c08878', tail: 'curl' }); r(19, 17, 1, 2, WHITE); r(4, 9, 9, 1, shade(c, -.4)); },
  wolfling: (r, c) => quad(r, c, { w: 13, h: 6, leg: 6, neck: 1, snout: 3, tail: 'bushy', belly: '#d8d8e0' }), monitor(r, c) { quad(r, c, { w: 14, h: 4, leg: 2, neck: 0, hw: 5, hh: 3, ear: '', tail: '' }); r(0, 19, 5, 2, c); for (let k = 5; k < 16; k += 3) r(k, 17, 1, 2, shade(c, .3)); }, frog(r, c) { r(6, 16, 10, 6, c); r(12, 12, 6, 6, c); r(14, 11, 2, 2, '#f0e060'); r(15, 11, 1, 1, INK); r(4, 19, 4, 4, shade(c, -.25)); r(14, 21, 5, 2, shade(c, -.25)); r(8, 17, 5, 1, shade(c, .3)); r(13, 17, 5, 1, '#d8e0a0'); },
  pheasant: (r, c) => bird(r, c, { tail: 6, head: '#2c7858' }), crow: (r, c) => bird(r, c), heron: (r, c) => bird(r, c, { leg: 8, neck: 5, s: 7 }), cavefowl: (r, c) => bird(r, c, { tail: 1 }), hen: (r, c) => bird(r, c, { comb: 1 }), duck: (r, c) => bird(r, '#d8d4c8', { leg: 2, head: c, neck: 1 }),
  adder: (r, c) => snake(r, c), crawler: (r, c) => { snake(r, c, { t: 4 }); for (let k = 2; k < 17; k += 2) r(k, 23, 1, 1, shade(c, -.4)); },
  blindnewt(r, c) { quad(r, c, { w: 11, h: 3, leg: 2, neck: 0, hw: 4, hh: 3, ear: '', tail: 'long' }); r(16, 14, 1, 3, '#f06080'); }, cavecrab(r, c) { bug(r, c); r(0, 8, 5, 4, c); r(19, 7, 5, 4, c); r(2, 11, 2, 4, shade(c, -.3)); r(20, 10, 2, 4, shade(c, -.3)); r(8, 7, 1, 4, c); r(13, 7, 1, 4, c); r(7, 6, 3, 2, '#ffe890'); r(12, 6, 3, 2, '#ffe890'); },
  gloomspider(r, c) { for (let k = 0; k < 4; k++) { r(1 + k, 10 + k * 3, 6, 1, shade(c, -.4)); r(1 + k, 11 + k * 3, 1, 3, shade(c, -.4)); r(16, 10 + k * 3, 6, 1, shade(c, -.4)); r(21, 11 + k * 3, 1, 3, shade(c, -.4)); } r(5, 9, 10, 9, c); r(7, 8, 6, 1, shade(c, .3)); r(13, 12, 6, 6, shade(c, -.2)); for (const q of [14, 16, 18]) r(q, 13, 1, 1, '#ff5050'); r(8, 11, 3, 3, '#e0d0ff'); },
  deepone(r, c) { r(5, 5, 12, 14, c); r(3, 8, 3, 11, shade(c, -.2)); r(17, 8, 3, 11, shade(c, .1)); r(7, 1, 9, 7, c); r(8, 3, 2, 2, '#f0f8a0'); r(12, 3, 2, 2, '#f0f8a0'); r(9, 6, 6, 1, INK); r(7, 19, 3, 5, shade(c, -.3)); r(12, 19, 3, 5, shade(c, -.3)); r(6, 9, 2, 8, '#6c8c4c'); r(13, 7, 1, 9, '#6c8c4c'); },
  emberling(r) { r(8, 8, 8, 12, '#c83818'); r(9, 6, 6, 13, '#ff8030'); r(10, 9, 4, 9, '#ffc850'); r(10, 3, 2, 4, '#ff8030'); r(14, 5, 1, 3, '#ff6020'); r(10, 11, 1, 2, INK); r(13, 11, 1, 2, INK); r(9, 20, 2, 3, '#a02c14'); r(13, 20, 2, 3, '#a02c14'); },
  sheep: (r, c) => quad(r, c, { w: 13, h: 8, leg: 4, neck: 0, hw: 4, snout: 2, nose: '#4a4048', wool: 1, tail: 'puff' }), goat: (r, c) => { quad(r, c, { w: 11, h: 6, leg: 5, neck: 2, hw: 4, ear: 'horn' }); r(19, 14, 1, 3, WHITE); }, cow: (r, c) => { quad(r, c, { w: 15, h: 8, leg: 5, neck: 0, hw: 5, hh: 5, ear: 'horn', nose: '#e8b8a8', tail: 'long' }); r(5, 11, 4, 4, WHITE); r(11, 14, 3, 3, WHITE); }, pig: (r, c) => quad(r, c, { w: 13, h: 7, leg: 3, neck: 0, hw: 4, hh: 5, snout: 2, nose: '#d88078', tail: 'curl' }),
  hound: (r, c) => { quad(r, c, { w: 11, h: 5, leg: 5, neck: 1, hw: 5, tail: 'long' }); r(14, 11, 2, 4, shade(c, -.4)); }, kit: (r, c) => { quad(r, c, { w: 8, h: 4, leg: 3, neck: 0, hw: 4, snout: 1, tail: 'long' }); r(8, 16, 1, 3, shade(c, -.4)); r(11, 16, 1, 3, shade(c, -.4)); }, beetle: (r, c) => { bug(r, c, { horn: 1 }); r(6, 6, 9, 5, '#8a6236'); r(6, 6, 9, 1, '#b08850'); }, vole_pest(r, c) { r(10, 12, 2, 3, c); r(7, 11, 3, 2, WHITE); r(12, 11, 3, 2, WHITE); },
  moonbeast(r) { const c = '#8c90b8', d = '#5c6088'; quad(r, c, { w: 14, h: 8, leg: 7, neck: 2, hw: 6, hh: 5, snout: 4, tail: 'bushy' }); r(5, 6, 9, 3, d); r(19, 9, 1, 2, WHITE); r(21, 9, 1, 2, WHITE); r(17, 5, 2, 1, '#ffffa0'); },
  unlit(r) { r(5, 5, 13, 15, '#140a28'); r(3, 9, 17, 9, '#1c1040'); r(8, 2, 7, 5, '#140a28'); r(8, 7, 2, 2, '#b070ff'); r(13, 7, 2, 2, '#b070ff'); r(9, 12, 5, 1, '#6030a0'); for (let k = 0; k < 6; k++) r(4 + k * 3, 19 + (k % 3), 2, 4 - (k % 3), '#1c1040'); r(1, 10, 2, 8, '#140a28'); r(20, 10, 2, 8, '#140a28'); },
};
// Dreads and horrors: no two alike. The name decides the shape.
function monster(r, seed, big) {
  const R = k => hash2(seed, k, 77), hue = ['#8c2048', '#2c6c5c', '#6c4c9c', '#8c5c20', '#3c5c8c', '#5c6c2c', '#9c3c20', '#4c4c5c'][(R(1) * 8) | 0], l = shade(hue, .3), d = shade(hue, -.4), legs = 2 + ((R(2) * 3) | 0) * 2;
  r(4, 9, 15, 10, hue); r(3, 11, 17, 7, hue); r(6, 8, 10, 1, l);
  for (let k = 0; k < legs; k++) r(4 + Math.round(k * 14 / legs), 18, 2, 5, d);
  r(13, 3, 9, 8, hue); r(14, 3, 7, 1, l); r(16, 9, 7, 2, INK); for (let k = 16; k < 23; k += 2) r(k, 9, 1, 1, WHITE);
  if (R(3) < .4) { r(17, 5, 3, 3, '#ffe040'); r(18, 5, 1, 3, INK); } else { r(15, 5, 2, 2, '#ffe040'); r(19, 5, 2, 2, '#ffe040'); }
  if (R(4) < .5) { r(14, 0, 1, 3, '#e8d8c0'); r(20, 0, 1, 3, '#e8d8c0'); } else { r(13, 1, 2, 2, d); r(20, 1, 2, 2, d); }
  if (R(5) < .45) { r(1, 2, 9, 3, l); r(3, 5, 6, 3, l); r(0, 1, 3, 2, d); } // wings
  if (R(6) < .5) for (let k = 5; k < 14; k += 2) r(k, 6, 1, 3, d); // spines
  if (R(7) < .6) { r(0, 13, 4, 2, hue); r(0, 10, 2, 4, hue); if (R(8) < .5) r(0, 8, 3, 3, '#d0d0d8'); }
  for (let k = 0; k < 7; k++) r(5 + ((R(10 + k) * 12) | 0), 10 + ((R(20 + k) * 7) | 0), 1 + (big ? 1 : 0), 1, k % 2 ? l : d);
}
export function beastSprite(u, flip) {
  const c = UNITS[u.k].c, boss = u.k === 'dread' || u.k === 'lesser';
  let seed = 0;
  if (boss) for (const ch of u.name) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
  return sprite(`B${u.k}${seed}${flip ? 'f' : ''}`, (r, x) => {
    if (flip) { x.translate(24, 0); x.scale(-1, 1); }
    if (boss) monster(r, seed, u.k === 'dread'); else if (DRAW[u.k]) DRAW[u.k](r, c); else quad(r, c, {});
  }, 24, 24);
}
export const TWO_LEGS = new Set(['mole', 'trader', 'guest', 'thief', 'snatcher', 'weasel', 'rat', 'foxguard', 'stoat', 'wildcat', 'warlord', 'ally', 'host', 'husk', 'ghost']);
// How large to draw each creature, against one tile.
export const SCALE = { wildcat: 1.35, warlord: 1.4, dread: 2.6, lesser: 1.9, moonbeast: 1.4, unlit: 1.4, deepone: 1.2, cow: 1.1, beetle: 1.15, rabbit: .8, hen: .75, duck: .75, crow: .7, frog: .75, kit: .85, pheasant: .8, cavefowl: .7, blindnewt: .85, adder: .85, vole_pest: .5 };
