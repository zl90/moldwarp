// All pixel art is drawn here in code: 16x16 sprites, cached by name + colours.
import { hash2 } from './rng.js';
const cache = new Map();
const mk = (n = 16) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
export function shade(hex, f) { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; const m = f < 0 ? 0 : 255, a = Math.abs(f); r = Math.round(r + (m - r) * a); g = Math.round(g + (m - g) * a); b = Math.round(b + (m - b) * a); return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`; }
export function spr(key, fn) { let c = cache.get(key); if (!c) { c = mk(); const x = c.getContext('2d'); const r = (a, b, w, h, col) => { x.fillStyle = col; x.fillRect(a, b, w, h); }; fn(r, x); cache.set(key, c); } return c; }
// art(rows, palette): text pixel maps, '.' = clear
const art = (r, rows, pal, ox = 0, oy = 0) => rows.forEach((s, y) => { for (let x = 0; x < s.length; x++) if (s[x] !== '.') r(ox + x, oy + y, 1, 1, pal[s[x]] || s[x]); });
const speck = (r, seed, n, cols, x0 = 0, y0 = 0, w = 16, h = 16) => { for (let k = 0; k < n; k++) r(x0 + ((hash2(k, seed, 1) * w) | 0), y0 + ((hash2(k, seed, 2) * h) | 0), 1, 1, cols[k % cols.length]); };

export const ground = (c, v, kind) => spr(`g${c}${v}${kind}`, r => {
  r(0, 0, 16, 16, c); const d = shade(c, -.13), l = shade(c, .1);
  if (kind === 'grass') { speck(r, v, 14, [d, l]); for (let k = 0; k < 4; k++) { const x = (hash2(k, v, 5) * 14) | 0, y = 2 + ((hash2(k, v, 6) * 12) | 0); r(x, y, 1, 2, shade(c, .2)); r(x + 1, y - 1, 1, 2, shade(c, -.2)); } }
  else if (kind === 'soil') { speck(r, v, 22, [d, l, d]); if (v % 2) { r(4, 9, 2, 1, shade(c, -.25)); r(11, 4, 1, 1, shade(c, .22)); } }
  else if (kind === 'mud') { speck(r, v, 18, [d, shade(c, -.2)]); r(2 + v, 5, 4, 1, shade(c, .12)); r(8, 11 - v, 5, 1, shade(c, .1)); }
  else if (kind === 'smooth') { r(0, 0, 16, 1, l); r(0, 0, 1, 16, l); r(15, 0, 1, 16, d); r(0, 15, 16, 1, d); r(3 + v * 2, 6, 3, 1, shade(c, .06)); }
  else { speck(r, v, 16, [d, l]); r(2 + v * 2, 4 + v, 3, 1, d); r(9, 11 - v, 4, 1, d); }
});
// wall: mask bits N1 E2 S4 W8 = open neighbour
export const wall = (c, v, mask, kind, ore) => spr(`w${c}${v}${mask}${kind}${ore || ''}`, r => {
  const top = shade(c, -.42), face = shade(c, -.08); r(0, 0, 16, 16, top); speck(r, v + 9, 12, [shade(c, -.5), shade(c, -.34)]);
  if (mask & 4) { r(0, 7, 16, 9, face); r(0, 7, 16, 1, shade(c, .22)); r(0, 15, 16, 1, shade(c, -.5)); if (kind === 'smooth') { r(0, 11, 16, 1, shade(c, -.25)); r(5, 8, 1, 3, shade(c, -.25)); r(11, 12, 1, 3, shade(c, -.25)); } else { speck(r, v, 9, [shade(c, -.25), shade(c, .12)], 0, 8, 16, 7); r(2 + v * 2, 10, 3, 1, shade(c, -.25)); r(9, 12 - v % 2, 4, 1, shade(c, -.25)); } }
  if (mask & 1) r(0, 0, 16, 2, shade(c, .08)); if (mask & 8) r(0, 0, 2, 16, shade(c, .02)); if (mask & 2) r(14, 0, 2, 16, shade(c, -.2));
  if (ore) { const o = [[3, 3], [10, 2], [6, 6], [12, 9], [3, 11], [8, 12]]; for (const [x, y] of o) { r(x, y, 2, 2, ore); r(x, y, 1, 1, shade(ore, .5)); r(x + 1, y + 1, 1, 1, shade(ore, -.3)); } }
});
export const misc = (n, c = '#888888', c2 = '#444444') => spr(`m${n}${c}${c2}`, (r, x) => {
  const d = shade(c, -.3), l = shade(c, .28), dd = shade(c, -.55);
  switch (n) {
    case 'ramp': for (let k = 0; k < 5; k++) { r(0, 15 - k * 3, 16, 1, shade(c, -.25 + k * .1)); r(0, 13 - k * 3, 16, 2, shade(c, -.12 + k * .08)); } r(7, 4, 2, 1, dd); r(6, 5, 4, 1, dd); r(5, 6, 6, 1, dd); break;
    case 'stair': r(2, 1, 12, 14, '#17131c'); r(3, 1, 2, 14, '#8a6236'); r(11, 1, 2, 14, '#8a6236'); for (let k = 0; k < 5; k++) { r(4, 2 + k * 3, 8, 1, '#b98d52'); r(4, 3 + k * 3, 8, 1, '#5d3f20'); } break;
    case 'water': r(0, 0, 16, 16, c); r(1, 3, 5, 1, l); r(9, 6, 5, 1, l); r(3, 11, 6, 1, l); r(12, 13, 3, 1, l); break;
    case 'water2': r(0, 0, 16, 16, c); r(4, 2, 5, 1, l); r(11, 8, 4, 1, l); r(1, 9, 5, 1, l); r(7, 13, 5, 1, l); break;
    case 'ember': r(0, 0, 16, 16, '#7a1c10'); r(1, 2, 7, 3, '#d8481c'); r(9, 6, 6, 4, '#d8481c'); r(2, 9, 5, 4, '#d8481c'); r(3, 3, 3, 1, '#ffc040'); r(11, 7, 3, 1, '#ffc040'); r(3, 11, 2, 1, '#ffc040'); break;
    case 'tree': r(7, 10, 3, 6, '#5d4026'); r(7, 10, 1, 6, '#7a5634'); r(3, 2, 10, 8, c); r(1, 4, 14, 5, c); r(5, 0, 6, 3, c); r(3, 2, 5, 3, l); r(2, 5, 3, 2, l); r(9, 7, 5, 2, d); r(5, 9, 6, 1, d); r(10, 3, 2, 1, l); break;
    case 'pine': r(7, 12, 2, 4, '#5d4026'); r(7, 0, 2, 2, c); r(5, 2, 6, 3, c); r(4, 5, 8, 3, c); r(2, 8, 12, 4, c); r(6, 2, 2, 1, l); r(5, 5, 3, 1, l); r(3, 8, 4, 1, l); r(8, 11, 6, 1, d); r(8, 7, 4, 1, d); break;
    case 'bare': r(7, 6, 2, 10, '#6d543c'); r(4, 3, 1, 4, '#6d543c'); r(5, 6, 3, 1, '#6d543c'); r(9, 5, 3, 1, '#6d543c'); r(11, 2, 1, 4, '#6d543c'); r(7, 2, 1, 5, '#6d543c'); r(3, 2, 2, 1, '#e8f0f8'); r(10, 1, 3, 1, '#e8f0f8'); break;
    case 'lstalk': r(7, 6, 3, 10, '#9fb0c8'); r(7, 6, 1, 10, '#d0dcec'); r(2, 3, 13, 4, '#4a78c0'); r(4, 1, 9, 3, '#6498e0'); r(5, 1, 3, 1, '#c0e0ff'); r(4, 4, 2, 2, '#d8f4ff'); r(9, 3, 2, 2, '#d8f4ff'); r(12, 5, 2, 1, '#d8f4ff'); break;
    case 'shrub': r(4, 8, 8, 6, c); r(3, 10, 10, 4, c); r(5, 7, 4, 3, l); r(5, 10, 2, 2, c2); r(9, 9, 2, 2, c2); r(8, 12, 2, 2, c2); break;
    case 'cap': r(7, 10, 2, 5, '#d8d0dc'); r(4, 7, 8, 3, c); r(5, 6, 6, 1, l); r(6, 8, 1, 1, '#fff'); r(9, 7, 1, 1, '#fff'); r(3, 13, 1, 2, '#d8d0dc'); r(2, 12, 3, 1, c); break;
    case 'crop0': for (const a of [3, 8, 13]) { r(a - 1, 12, 3, 1, '#3c2a1c'); r(a, 10, 1, 2, '#a8c070'); } break;
    case 'crop1': for (const a of [3, 8, 13]) { r(a, 8, 1, 5, '#88a058'); r(a - 1, 9, 1, 1, c); r(a + 1, 7, 1, 2, c); } break;
    case 'crop2': for (const a of [3, 8, 13]) { r(a, 7, 1, 7, '#88a058'); r(a - 1, 5, 3, 3, c); r(a - 1, 5, 1, 1, l); } break;
    case 'tilled': for (let k = 1; k < 16; k += 4) { r(0, k, 16, 2, 'rgba(0,0,0,.28)'); r(0, k + 2, 16, 1, 'rgba(255,255,255,.07)'); } break;
    // furniture
    case 'bed': r(3, 1, 10, 14, d); r(4, 2, 8, 12, '#d8ccb0'); r(4, 6, 8, 8, '#a04848'); r(4, 6, 8, 1, '#c87060'); r(5, 3, 6, 2, '#f4ecd8'); r(3, 1, 10, 1, l); break;
    case 'table': r(1, 4, 14, 7, c); r(1, 4, 14, 1, l); r(1, 10, 14, 1, d); r(2, 11, 2, 4, d); r(12, 11, 2, 4, d); r(5, 6, 3, 2, d); break;
    case 'chair': r(4, 7, 8, 3, c); r(4, 7, 8, 1, l); r(4, 10, 2, 5, d); r(10, 10, 2, 5, d); r(7, 10, 2, 3, d); break;
    case 'door': r(2, 0, 12, 16, dd); r(3, 1, 10, 15, c); r(6, 1, 1, 15, d); r(9, 1, 1, 15, d); r(3, 4, 10, 1, d); r(3, 11, 10, 1, d); r(11, 8, 1, 2, '#f0d060'); break;
    case 'lock': r(5, 7, 6, 5, '#e8c040'); r(6, 4, 1, 3, '#e8c040'); r(9, 4, 1, 3, '#e8c040'); r(6, 4, 4, 1, '#e8c040'); r(7, 9, 2, 2, '#503808'); break;
    case 'gate': r(0, 0, 16, 16, dd); for (let k = 1; k < 16; k += 4) { r(k, 0, 2, 16, c); r(k, 0, 1, 16, l); } r(0, 5, 16, 1, d); r(0, 11, 16, 1, d); r(6, 0, 4, 3, c2); break;
    case 'gateopen': r(0, 0, 2, 16, c); r(14, 0, 2, 16, c); r(0, 0, 16, 2, d); r(6, 0, 4, 3, c2); break;
    case 'lever': r(4, 11, 8, 4, c); r(4, 11, 8, 1, l); r(7, 4, 2, 8, '#9a7448'); r(6, 2, 4, 3, c2); break;
    case 'trap': r(2, 2, 12, 12, 'rgba(0,0,0,.35)'); r(3, 3, 10, 10, c); r(3, 3, 10, 1, l); r(5, 5, 6, 6, d); r(7, 7, 2, 2, '#d04030'); break;
    case 'trap0': r(2, 2, 12, 12, 'rgba(0,0,0,.35)'); r(4, 4, 8, 8, dd); r(7, 7, 2, 2, '#604030'); break;
    case 'statue': r(3, 13, 10, 3, d); r(4, 12, 8, 1, l); r(5, 5, 6, 7, c); r(5, 2, 6, 4, c); r(4, 7, 1, 3, c); r(11, 7, 1, 3, c); r(5, 2, 2, 8, l); r(3, 4, 2, 1, c); r(6, 3, 1, 1, dd); break;
    case 'coffin': r(3, 1, 10, 14, dd); r(4, 2, 8, 12, c); r(4, 2, 8, 1, l); r(7, 4, 2, 7, d); r(5, 6, 6, 2, d); break;
    case 'chest': r(2, 5, 12, 9, c); r(2, 5, 12, 1, l); r(2, 9, 12, 1, d); r(2, 13, 12, 1, d); r(7, 8, 2, 3, '#f0d060'); break;
    case 'lantern': r(3, 3, 10, 10, 'rgba(255,220,120,.18)'); r(7, 8, 2, 7, d); r(5, 14, 6, 1, d); r(5, 3, 6, 5, '#ffd870'); r(6, 4, 3, 2, '#fff8d8'); r(5, 2, 6, 1, d); break;
    case 'dummy': r(7, 3, 2, 12, '#8a6236'); r(3, 6, 10, 2, '#a87c48'); r(5, 2, 6, 5, '#d8c088'); r(6, 4, 1, 1, '#402818'); r(9, 4, 1, 1, '#402818'); r(5, 14, 6, 2, '#5d4026'); break;
    // items
    case 'boulder': r(4, 8, 8, 6, c); r(5, 7, 5, 1, l); r(4, 8, 3, 2, l); r(9, 11, 3, 3, d); r(4, 13, 8, 1, d); break;
    case 'block': r(3, 8, 10, 6, c); r(3, 8, 10, 1, l); r(3, 13, 10, 1, d); r(12, 8, 1, 6, d); break;
    case 'log': r(2, 8, 11, 5, d); r(2, 8, 11, 1, c); r(2, 10, 11, 1, c); r(11, 8, 3, 5, shade('#c8a070', .1)); r(12, 10, 1, 1, '#8a6236'); break;
    case 'ore': r(4, 9, 8, 5, '#5a565e'); r(5, 8, 5, 1, '#77737c'); r(5, 9, 2, 2, c); r(9, 10, 2, 2, c); r(7, 12, 2, 1, l); break;
    case 'bar': r(3, 9, 10, 4, c); r(4, 8, 8, 1, l); r(3, 12, 10, 1, d); break;
    case 'gem': r(6, 8, 4, 1, l); r(5, 9, 6, 2, c); r(6, 11, 4, 1, c); r(7, 12, 2, 1, d); r(6, 9, 1, 1, '#ffffff'); break;
    case 'crop': r(5, 9, 6, 4, c); r(6, 8, 4, 1, l); r(7, 6, 1, 2, '#88a058'); r(6, 13, 4, 1, d); break;
    case 'seed': r(5, 11, 1, 1, c); r(8, 10, 1, 1, c); r(10, 12, 1, 1, l); r(7, 13, 1, 1, c); break;
    case 'meat': r(4, 9, 7, 4, '#b85048'); r(5, 9, 4, 1, '#e08878'); r(11, 10, 3, 1, '#f0e8d8'); break;
    case 'fish': r(4, 9, 7, 3, '#88a8b0'); r(4, 9, 6, 1, '#c0d8e0'); r(11, 8, 2, 5, '#6888a0'); r(5, 10, 1, 1, '#102030'); break;
    case 'meal': r(3, 11, 10, 3, '#a87848'); r(3, 11, 10, 1, '#d0a060'); r(4, 9, 8, 2, '#d89040'); r(6, 8, 2, 1, '#88a058'); r(6, 5, 1, 2, 'rgba(255,255,255,.5)'); r(9, 4, 1, 3, 'rgba(255,255,255,.5)'); break;
    case 'barrel': r(4, 6, 8, 9, c); r(5, 5, 6, 1, d); r(5, 6, 2, 9, l); r(4, 8, 8, 1, '#606068'); r(4, 12, 8, 1, '#606068'); break;
    case 'drink': r(4, 6, 8, 9, c); r(5, 5, 6, 1, c2); r(5, 6, 2, 9, l); r(4, 8, 8, 1, '#606068'); r(4, 12, 8, 1, '#606068'); r(7, 10, 2, 2, c2); break;
    case 'cloth': r(3, 9, 10, 4, c); r(3, 9, 10, 1, l); r(3, 11, 10, 1, d); break;
    case 'trinket': r(6, 8, 4, 5, c); r(7, 7, 2, 1, l); r(5, 13, 6, 1, d); r(6, 8, 1, 3, l); break;
    case 'gear': r(5, 7, 6, 6, c); r(7, 5, 2, 10, c); r(3, 9, 10, 2, c); r(7, 9, 2, 2, '#17131c'); r(5, 7, 6, 1, l); break;
    case 'spear': for (let k = 0; k < 9; k++) r(3 + k, 13 - k, 1, 1, '#a87c48'); r(11, 3, 3, 3, c); r(13, 2, 1, 1, l); break;
    case 'maul': for (let k = 0; k < 7; k++) r(3 + k, 13 - k, 1, 1, '#a87c48'); r(8, 3, 5, 5, c); r(8, 3, 5, 1, l); break;
    case 'shield': r(4, 6, 8, 5, c); r(5, 11, 6, 2, c); r(7, 13, 2, 1, c); r(4, 6, 8, 1, l); r(7, 7, 2, 5, d); break;
    case 'helm': r(4, 8, 8, 5, c); r(5, 7, 6, 1, l); r(4, 12, 8, 1, d); r(7, 9, 2, 4, dd); break;
    case 'mail': r(4, 6, 8, 8, c); r(2, 6, 12, 3, c); r(4, 6, 8, 1, l); r(5, 9, 1, 1, d); r(8, 10, 1, 1, d); r(10, 8, 1, 1, d); break;
    case 'bone': r(4, 10, 8, 1, '#e8e0cc'); r(3, 9, 2, 3, '#e8e0cc'); r(11, 9, 2, 3, '#e8e0cc'); break;
    case 'corpse': r(3, 10, 9, 4, c); r(3, 10, 9, 1, l); r(11, 11, 3, 2, '#e8a8a0'); r(5, 14, 6, 1, '#882828'); break;
    case 'relic': r(3, 4, 10, 10, 'rgba(255,230,140,.25)'); r(5, 6, 6, 6, '#ffe070'); r(6, 7, 3, 3, '#fff8d0'); r(7, 4, 2, 10, 'rgba(255,240,160,.7)'); r(3, 8, 10, 2, 'rgba(255,240,160,.7)'); break;
    default: r(5, 9, 6, 5, c); r(5, 9, 6, 1, l);
  }
});

// ---- creatures. Original designs: moles are round, velvety, big-pawed and overdressed ----
const COATS = ['#a83c3c', '#3c6ca8', '#4a8c4c', '#b88a30', '#7a4c9c', '#3c9090'], FUR = ['#4a4250', '#5a4a44', '#3c3a48', '#6a5a50', '#544858', '#433c38'];
export const mole = u => { const k = `u${u.col}${u.hat}${u.warden ? 1 : 0}${u.asleep ? 1 : 0}${u.eq.weapon ? 1 : 0}${u.eq.mail ? 1 : 0}${u.flip ? 1 : 0}${u.berserk ? 1 : 0}${u.hum ? 1 : 0}`; return spr(k, (r, x) => {
  if (u.flip) { x.translate(16, 0); x.scale(-1, 1); } const f = FUR[u.col], l = shade(f, .18), d = shade(f, -.35), c = u.eq.mail ? '#a8b0bc' : COATS[(u.col * 5 + u.hat) % 6], P = '#f0a8a0';
  if (u.asleep) { r(2, 9, 12, 5, f); r(3, 8, 9, 1, l); r(12, 11, 2, 2, P); r(4, 10, 6, 4, c); r(10, 10, 2, 1, '#17131c'); return; }
  r(3, 14, 10, 1, 'rgba(0,0,0,.3)'); r(4, 6, 8, 8, f); r(3, 8, 10, 5, f); r(5, 3, 7, 5, f); r(5, 3, 5, 1, l); r(4, 9, 8, 4, c); r(4, 9, 8, 1, shade(c, .25)); r(8, 9, 1, 4, shade(c, -.35)); r(9, 11, 1, 1, '#ffe080');
  r(11, 5, 3, 2, f); r(13, 5, 2, 2, P); r(10, 4, 1, 1, '#0c0a10'); r(9, 4, 1, 1, u.berserk ? '#ff3030' : u.hum ? '#70f0ff' : '#e8e4f0');
  r(1, 9, 3, 3, P); r(12, 9, 3, 3, P); r(1, 12, 1, 1, '#f8f0e0'); r(3, 12, 1, 1, '#f8f0e0'); r(12, 12, 1, 1, '#f8f0e0'); r(14, 12, 1, 1, '#f8f0e0'); r(4, 14, 3, 1, P); r(9, 14, 3, 1, P);
  if (u.warden) { r(4, 1, 8, 3, '#8c94a4'); r(4, 1, 8, 1, '#c8d0dc'); r(7, 0, 2, 1, '#d04040'); } else if (u.hat === 1) { r(4, 2, 9, 1, '#6b4a2e'); r(6, 0, 5, 2, '#8a6236'); } else if (u.hat === 2) { r(5, 1, 7, 2, '#c89a48'); r(11, 1, 2, 2, '#fff4b0'); } else if (u.hat === 3) { r(5, 1, 6, 2, '#a04848'); r(4, 2, 1, 4, '#a04848'); } else if (u.hat === 4) { r(6, 0, 4, 3, '#282430'); r(4, 2, 8, 1, '#282430'); r(6, 2, 4, 1, '#c04848'); }
  if (u.eq.weapon) { r(14, 1, 1, 11, '#a87c48'); r(13, 0, 3, 2, '#d8e0ec'); }
}); };
export const critter = (k, c, flip, peo) => spr(`k${k}${c}${flip ? 1 : 0}${peo || ''}`, (r, x) => {
  if (flip) { x.translate(16, 0); x.scale(-1, 1); } const l = shade(c, .3), d = shade(c, -.35), E = '#0c0a10'; r(3, 14, 10, 1, 'rgba(0,0,0,.28)');
  switch (k) {
    case 'rabbit': r(4, 9, 7, 5, c); r(9, 7, 4, 4, c); r(10, 3, 1, 4, c); r(12, 3, 1, 4, l); r(12, 8, 1, 1, E); r(3, 10, 1, 2, '#fff'); break;
    case 'deer': r(3, 7, 8, 4, c); r(3, 11, 1, 4, d); r(5, 11, 1, 4, d); r(9, 11, 1, 4, d); r(10, 4, 2, 4, c); r(11, 3, 4, 3, c); r(13, 4, 1, 1, E); r(11, 0, 1, 3, '#e8dcc0'); r(13, 0, 1, 3, '#e8dcc0'); r(2, 7, 1, 2, '#fff'); break;
    case 'pheasant': r(4, 8, 7, 4, c); r(0, 9, 4, 1, d); r(10, 5, 3, 4, '#2c7858'); r(13, 6, 2, 1, '#f0c040'); r(12, 6, 1, 1, '#ff5040'); r(6, 12, 1, 3, '#c09040'); r(9, 12, 1, 3, '#c09040'); break;
    case 'fox': r(4, 8, 7, 4, c); r(0, 9, 4, 2, c); r(0, 9, 1, 2, '#fff'); r(10, 5, 4, 4, c); r(10, 3, 1, 2, d); r(13, 3, 1, 2, d); r(14, 7, 2, 1, '#fff'); r(12, 6, 1, 1, E); r(5, 12, 1, 3, d); r(9, 12, 1, 3, d); break;
    case 'boar': r(2, 6, 10, 7, c); r(3, 5, 7, 1, d); r(11, 7, 4, 4, c); r(15, 9, 1, 2, '#d09088'); r(13, 11, 2, 1, '#fff'); r(13, 8, 1, 1, E); r(3, 13, 2, 2, d); r(9, 13, 2, 2, d); break;
    case 'blindnewt': r(3, 9, 9, 3, c); r(0, 10, 3, 1, c); r(11, 8, 3, 3, l); r(4, 12, 1, 2, d); r(9, 12, 1, 2, d); r(11, 6, 1, 2, '#f06080'); break;
    case 'cavecrab': r(3, 7, 10, 5, c); r(4, 6, 8, 1, l); r(0, 5, 3, 3, c); r(13, 5, 3, 3, c); r(5, 4, 1, 2, '#ffe080'); r(10, 4, 1, 2, '#ffe080'); r(2, 12, 1, 3, d); r(5, 12, 1, 3, d); r(10, 12, 1, 3, d); r(13, 12, 1, 3, d); break;
    case 'gloomspider': r(5, 6, 6, 6, c); r(6, 4, 4, 3, d); r(6, 5, 1, 1, '#ff5050'); r(9, 5, 1, 1, '#ff5050'); for (const s of [0, 1]) for (let q = 0; q < 4; q++) r(s ? 11 : 1, 4 + q * 3, 4, 1, d); r(7, 8, 2, 2, '#e0d0ff'); break;
    case 'magpie': r(4, 7, 7, 5, '#20242e'); r(6, 9, 4, 3, '#f0f0f4'); r(0, 9, 5, 1, '#30508c'); r(10, 4, 4, 4, '#20242e'); r(14, 6, 2, 1, '#c0c0c8'); r(12, 5, 1, 1, '#ffffff'); r(6, 12, 1, 3, '#888'); r(9, 12, 1, 3, '#888'); break;
    case 'weasel': case 'stoat': r(5, 6, 6, 8, c); r(6, 9, 4, 4, k === 'stoat' ? '#6a2c80' : '#f4e4c8'); r(6, 2, 6, 5, c); r(6, 1, 1, 1, c); r(10, 1, 1, 1, c); r(12, 4, 2, 2, l); r(10, 3, 1, 1, '#c01818'); r(2, 12, 4, 1, c); r(6, 14, 2, 1, d); r(9, 14, 2, 1, d); r(5, 7, 6, 1, '#5a3828'); r(13, 2, 1, 11, '#8a6236'); r(12, 1, 3, 2, '#c8d0dc'); if (k === 'stoat') { r(6, 0, 5, 1, '#e8c040'); r(6, 1, 1, 1, '#e8c040'); r(10, 1, 1, 1, '#e8c040'); } break;
    case 'badger': r(2, 6, 11, 8, '#50505c'); r(8, 2, 7, 6, '#f0f0f0'); r(9, 2, 1, 6, '#202028'); r(13, 2, 1, 6, '#202028'); r(13, 4, 1, 1, '#ff4040'); r(3, 7, 7, 3, '#7a7a88'); r(1, 12, 4, 3, '#30303a'); r(9, 12, 4, 3, '#30303a'); r(1, 14, 1, 1, '#fff'); r(9, 14, 1, 1, '#fff'); break;
    case 'dread': r(1, 4, 14, 11, '#5c1430'); r(3, 2, 10, 4, '#8c2048'); r(0, 7, 2, 6, '#8c2048'); r(14, 7, 2, 6, '#8c2048'); r(4, 4, 3, 2, '#ffe040'); r(9, 4, 3, 2, '#ffe040'); r(5, 4, 1, 2, E); r(10, 4, 1, 2, E); r(4, 9, 8, 3, E); for (let q = 4; q < 12; q += 2) { r(q, 9, 1, 1, '#fff'); r(q + 1, 11, 1, 1, '#fff'); } r(3, 0, 1, 2, '#e8d8c0'); r(12, 0, 1, 2, '#e8d8c0'); break;
    case 'unlit': r(3, 3, 10, 11, '#120a24'); r(2, 6, 12, 7, '#1c1038'); r(5, 1, 6, 3, '#120a24'); r(5, 5, 2, 2, '#a060ff'); r(9, 5, 2, 2, '#a060ff'); r(3, 14, 2, 2, '#1c1038'); r(8, 14, 2, 2, '#1c1038'); r(12, 13, 2, 3, '#1c1038'); break;
    case 'trader': { const b = peo === 'toad' ? '#7c9c44' : peo === 'vole' ? '#a07850' : '#8a6c4c'; if (peo === 'hedgehog') { r(2, 4, 9, 10, '#5a4430'); for (let q = 0; q < 8; q++) r(1 + (q % 4) * 2, 3 + (q >> 2) * 4, 1, 3, '#d8c8a0'); } r(5, 6, 7, 8, b); r(7, 3, 6, 5, shade(b, .15)); r(13, 5, 2, 2, peo === 'toad' ? b : '#402c28'); r(10, 4, 1, 1, E); if (peo === 'toad') { r(8, 2, 2, 2, '#f0e060'); r(8, 3, 1, 1, E); } r(5, 9, 7, 4, '#3c7c70'); r(0, 7, 4, 6, '#a87c48'); r(0, 7, 4, 1, '#d0a060'); break; }
    default: r(4, 6, 8, 8, c); r(10, 8, 1, 1, E);
  }
});
export const SHOPC = { carpenter: ['#8a6236', '#d8b070'], mason: ['#7c7a84', '#b8b6c4'], crafter: ['#8a5c7c', '#e0a8d0'], still: ['#6a5434', '#c87838'], kitchen: ['#8c4c3c', '#f0a060'], loom: ['#5c6c8c', '#d8e0f0'], smelter: ['#4c4848', '#ff8030'], smithy: ['#44464e', '#ffb040'], post: ['#7a6a3c', '#f0d880'] };
// 48x48 workshop art, returned as one canvas
export function shopArt(type) {
  const k = 'S' + type; let c = cache.get(k); if (c) return c; c = mk(48); const x = c.getContext('2d'), r = (a, b, w, h, col) => { x.fillStyle = col; x.fillRect(a, b, w, h); }; const [b, a] = SHOPC[type], d = shade(b, -.4), l = shade(b, .25);
  r(1, 1, 46, 46, 'rgba(0,0,0,.35)'); for (let q = 0; q < 6; q++) { r(2, 2 + q * 7.4 | 0, 44, 7, q % 2 ? shade(b, -.5) : shade(b, -.56)); } r(1, 1, 46, 2, d); r(1, 45, 46, 2, d); r(1, 1, 2, 46, d); r(45, 1, 2, 46, d);
  const bench = (X, Y, w, h) => { r(X, Y, w, h, b); r(X, Y, w, 2, l); r(X, Y + h - 2, w, 2, d); };
  if (type === 'carpenter') { bench(6, 7, 36, 11); r(10, 9, 16, 3, a); r(30, 8, 3, 7, '#c8d0dc'); r(28, 15, 9, 2, '#8a5030'); r(7, 32, 14, 4, a); r(9, 36, 14, 4, shade(a, -.2)); r(30, 30, 10, 10, a); r(33, 33, 4, 4, d); }
  if (type === 'mason') { bench(6, 7, 20, 12); r(10, 5, 11, 9, a); r(31, 8, 11, 11, a); r(31, 8, 11, 2, '#fff'); r(8, 30, 9, 9, shade(a, -.2)); r(19, 33, 7, 6, a); r(32, 30, 2, 10, '#a87c48'); r(29, 29, 8, 3, '#606878'); }
  if (type === 'crafter') { bench(6, 7, 36, 11); r(10, 9, 3, 4, '#70f0c0'); r(16, 8, 4, 5, '#f0c040'); r(24, 9, 5, 3, a); r(34, 8, 3, 5, '#ff6070'); r(8, 30, 10, 9, d); r(10, 32, 6, 5, a); r(30, 29, 11, 11, b); r(34, 33, 3, 3, '#f0c040'); }
  if (type === 'still') { r(7, 7, 14, 17, '#c87838'); r(9, 5, 10, 3, '#e8a868'); r(9, 9, 3, 13, '#f0b880'); r(20, 11, 11, 2, '#c87838'); r(30, 11, 2, 9, '#c87838'); for (const q of [25, 35]) { r(q, 28, 9, 12, '#8a6236'); r(q, 31, 9, 1, '#606068'); r(q, 37, 9, 1, '#606068'); } r(8, 28, 12, 9, '#ff8030'); r(10, 30, 7, 5, '#ffd060'); }
  if (type === 'kitchen') { r(6, 5, 17, 14, '#5c5458'); r(9, 10, 11, 8, '#ff7030'); r(11, 13, 6, 5, '#ffd060'); bench(27, 7, 15, 11); r(30, 9, 5, 4, '#d85048'); r(37, 8, 2, 6, '#c8d0dc'); r(9, 29, 14, 10, '#3c3a44'); r(10, 28, 12, 3, '#d89040'); r(30, 30, 10, 8, a); }
  if (type === 'loom') { r(7, 6, 3, 21, '#8a6236'); r(27, 6, 3, 21, '#8a6236'); r(7, 6, 23, 3, '#a87c48'); for (let q = 11; q < 27; q += 2) r(q, 9, 1, 15, a); r(10, 17, 17, 7, '#c05868'); r(35, 9, 7, 7, '#c05868'); r(35, 19, 7, 7, '#5888c8'); r(10, 33, 26, 7, a); r(10, 35, 26, 2, '#c05868'); }
  if (type === 'smelter') { r(6, 5, 25, 25, '#6a6468'); r(6, 5, 25, 3, '#8a848c'); r(11, 13, 15, 15, '#2a1814'); r(13, 17, 11, 11, '#ff6020'); r(15, 20, 7, 8, '#ffd040'); r(35, 7, 7, 9, '#c0703a'); r(35, 20, 7, 6, '#26262c'); r(8, 35, 11, 5, '#d8d8c8'); r(22, 35, 11, 5, '#e8c040'); }
  if (type === 'smithy') { r(6, 5, 16, 15, '#6a6468'); r(9, 9, 10, 10, '#ff6020'); r(11, 12, 6, 6, '#ffd040'); r(26, 13, 16, 5, '#8c94a4'); r(29, 18, 9, 4, '#686e7c'); r(26, 22, 15, 3, '#8c94a4'); r(26, 13, 16, 1, '#e0e8f4'); r(8, 30, 3, 11, '#a87c48'); r(5, 29, 9, 4, '#707888'); r(28, 31, 13, 9, '#3c6ca8'); r(29, 32, 11, 2, '#80b0e0'); }
  if (type === 'post') { r(5, 5, 38, 11, '#c04848'); for (let q = 5; q < 43; q += 10) r(q, 5, 5, 11, '#f0e8d0'); r(5, 16, 2, 14, '#8a6236'); r(41, 16, 2, 14, '#8a6236'); bench(8, 21, 32, 8); r(12, 18, 5, 4, '#f0c040'); r(21, 18, 5, 4, '#70b0e0'); r(30, 17, 5, 5, '#a87c48'); r(8, 34, 9, 7, '#a87c48'); r(28, 34, 11, 7, '#8a6236'); }
  cache.set(k, c); return c;
}
// ---- glyph cache for ASCII mode ----
let gsz = 0; const gc = new Map();
export function glyph(ch, col, size) { if (gsz !== size) { gc.clear(); gsz = size; } const k = ch + col; let c = gc.get(k); if (!c) { c = mk(size); const x = c.getContext('2d'); x.fillStyle = col; x.font = `bold ${Math.round(size * .92)}px "DejaVu Sans Mono", Menlo, Consolas, "Roboto Mono", monospace`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, size / 2, size * .55); gc.set(k, c); } return c; }
