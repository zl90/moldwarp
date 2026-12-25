// Paints one map tile, as pixel art or as ASCII. Results are kept until something on the tile changes.
import { W, H, L, T, F, M, MATS, ITEMS, BUILD, CROPS, BIOMES, TPD, CHANNELS, ZONES } from '../data.js';
import { ground, wall, water, ember, plant, treeLook, shadow, parapet, slitMark } from '../art/tiles.js';
import { partArt, itemArt, shopArt, shopColours, wheelArt } from '../art/things.js';
import { tapestryArt } from '../art/panels.js';
import { shade, blend } from '../art/paint.js';
import { hash2 } from '../rng.js';
import { season } from '../sim/core.js';
import { glyph } from './glyph.js';

export const MARK = {
  dig: ['#ffd860', '×'], stair: ['#60e0ff', 'X'], ramp: ['#a0ff80', '▲'], pit: ['#ff9050', '▽'], chop: ['#ff7060', '♠'], pick: ['#80ff90', '"'], smooth: ['#d0d0ff', '='], engrave: ['#ff90ff', '&'], unmake: ['#ff6060', '⌧'],
};
const GEMMY = new Set(['ore', 'gem', 'fuel']);
const BOX = ['○', '║', '═', '╚', '║', '║', '╔', '╠', '═', '╝', '═', '╩', '╗', '╣', '╦', '╬'];
const NIL = '#0c0a10';
const solid = (G, x, y, j) => x < 0 || y < 0 || x >= W || y >= H || !G.seen[j] || G.tile[j] === T.WALL || (G.tile[j] === T.FORT && !!(G.flag[j] & F.SLIT));
// Which neighbours carry a parapet on.
const joins = (G, i) => [i - W, i + 1, i + W, i - 1].reduce((m, j, k) => m | (G.tile[j] === T.FORT || G.tile[j] === T.WALL ? 1 << k : 0), 0);
function openMask(G, i, x, y) {
  let m = 0;
  if (!solid(G, x, y - 1, i - W)) m |= 1;
  if (!solid(G, x + 1, y, i + 1)) m |= 2;
  if (!solid(G, x, y + 1, i + W)) m |= 4;
  if (!solid(G, x - 1, y, i - 1)) m |= 8;
  if (!solid(G, x + 1, y - 1, i - W + 1)) m |= 16;
  if (!solid(G, x + 1, y + 1, i + W + 1)) m |= 32;
  if (!solid(G, x - 1, y + 1, i + W - 1)) m |= 64;
  if (!solid(G, x - 1, y - 1, i - W - 1)) m |= 128;
  return m;
}
// Look down through open air to the first thing worth seeing.
export function sink(G, i) {
  let d = 0;
  while (G.tile[i] === T.AIR && i >= L && d < 8 && !G.water[i] && !G.mag[i] && !G.bAt[i]) { i -= L; d++; }
  return [i, d];
}
const mix = (h, v) => { h = Math.imul(h ^ v, 0x5bd1e995); return h ^ (h >>> 15); };
// A number that changes whenever the picture of tile i would change.
export function cellKey(G, V, i, x, y, ph, blink) {
  if (!G.seen[i]) return G.desig.has(i) ? markKey(G, i, blink, mix(1, rim(G, i))) : 1;
  const [k, d] = sink(G, i);
  let h = mix(7919, k);
  h = mix(h, G.tile[k] | (G.mat[k] << 4) | (d << 14) | (G.water[k] << 18) | (G.mag[k] << 22));
  h = mix(h, G.flag[k] | (G.seen[k] << 17));
  h = mix(h, openMask(G, k, x, y));
  if (G.tile[k] === T.FORT) h = mix(h, 211 + joins(G, k));
  if (G.water[k] || G.mag[k] || G.tile[k] === T.EMBER) h = mix(h, ph + 11);
  if (G.bAt[k]) {
    const b = G.buildings.get(G.bAt[k]);
    if (b) h = mix(h, b.id * 64 + (b.built ? 1 : 2 + (blink ? 1 : 0)) + (b.open ? 4 : 0) + (b.up ? 8 : 0) + (b.sprung ? 16 : 0) + (b.locked ? 32 : 0) + (b.undo ? 7 + blink : 0) + (b.lack ? 5 : 0) + ((b.ch || 0) << 12) + ((b.show || b.holds || b.who ? 1 : 0) << 16) + (b.on && ph ? 1 << 17 : 0) + (b.upAt && G.tick - b.upAt < 20 ? 1 << 18 : 0) + ((b.panels ? b.panels.length : 0) << 20));
    if (b && b.type === 'table' && laid(G, k)) h = mix(h, 31);
    if (b && b.type === 'bell' && G.tick - (b.rung || -99) < 60) h = mix(h, 37 + ph);
  }
  const a = G.itemsAt.get(k);
  if (a) { const it = G.items.get(a[a.length - 1]); if (it) h = mix(mix(h, it.id * 8 + (it.forbid ? 1 : 0) + (it.mark ? 2 : 0) + (it.melt ? 4 : 0)), a.length + (it.t === 'relic' ? blink * 1000 : 0)); }
  const f = G.farm.get(k);
  if (f) h = mix(h, 97 + (f.crop ? M[f.crop] * 8 + (f.ripe ? 3 : (f.g / (CROPS[f.crop].days * TPD) * 2.99) | 0) : 0));
  h = markKey(G, i, blink, h);
  if (k !== i) h = markKey(G, k, blink, h);
  if (V.zones) h = mix(h, zoneSum(G, V, i));
  else if (G.zAt[i]) h = mix(h, G.zAt[i]);
  return h | 0;
}
function markKey(G, i, blink, h) {
  const q = G.desig.get(i);
  return q ? mix(h, q.t.charCodeAt(0) * 9 + q.t.length + (q.w || blink ? 1000 : 0) + (q.p || 0) * 5000) : h;
}
// Which sides of a marked tile have no mark beside them.
const rim = (G, i) => [i - W, i + 1, i + W, i - 1].reduce((m, j, k) => m | (G.desig.has(j) ? 0 : 1 << k), 0);
function mark(P, i) {
  const q = P.G.desig.get(i);
  if (!q || !MARK[q.t]) return;
  const [col, g] = MARK[q.t];
  P.fill(col + (P.blink || q.w ? '66' : '3c'));
  P.ch(g, col);
  if (q.p) P.fill(q.p > 0 ? '#80a0ff' : '#ff5050', .78, .06, .16, .16);
}
// Ground that nobody has seen shows nothing of what is there, but it must show the player's own marks.
function unseen(P, i) {
  const { G, V, x, y } = P;
  if (!V.ascii && hash2(x, y, V.z) > .93) P.fill('#14111a', .3, .4, .12, .12);
  if (!G.desig.has(i)) return;
  mark(P, i);
  const m = rim(G, i), w = Math.max(1, P.s >> 4) / P.s, col = MARK[G.desig.get(i).t][0];
  if (m & 1) P.fill(col, 0, 0, 1, w);
  if (m & 2) P.fill(col, 1 - w, 0, w, 1);
  if (m & 4) P.fill(col, 0, 1 - w, 1, w);
  if (m & 8) P.fill(col, 0, 0, w, 1);
}
function zoneSum(G, V, i) { let n = 3; for (const z of G.zones) if (G.zset.get(z.id).has(i)) n = n * 31 + z.id; return n + (V.zone || 0) * 7; }

const variant = (x, y) => (hash2(x, y, 3) * 8) | 0;
export function paintCell(c, G, V, i, x, y, X, Y, ph, blink) {
  const s = V.ts;
  const P = { c, G, V, s, X, Y, ph, blink, x, y, asc: V.ascii, put: (img, dx = 0, dy = 0, z = 1) => c.drawImage(img, X + dx * s, Y + dy * s, s * z, s * z), fill: (col, a = 0, b = 0, w = 1, h = 1) => { c.fillStyle = col; c.fillRect(X + a * s, Y + b * s, w * s, h * s); }, ch: (g, col, bg) => { if (bg) { c.fillStyle = bg; c.fillRect(X, Y, s, s); } c.drawImage(glyph(g, col, s), X, Y); } };
  P.fill('#08070b');
  if (!G.seen[i]) { unseen(P, i); return; }
  const [k, d] = sink(G, i);
  if (d && !G.seen[k]) P.fill('#0c1018'); else {
    if (P.asc) asciiLand(P, k); else land(P, k);
    farm(P, k); building(P, k); item(P, k);
    if (d) mark(P, k);
    if (d) { if (P.asc) P.fill(`rgba(8,10,20,${Math.min(.82, .25 + d * .14)})`); else P.fill(`rgba(12,18,34,${Math.min(.8, .16 + d * .14)})`); }
  }
  zones(P, i);
  mark(P, i);
}
const grassColour = (G, i) => {
  if (!(G.flag[i] & F.OUTSIDE)) return '#3c6c64';
  const g = BIOMES[G.biome].grass, s = season(G);
  if (G.snow) return '#dce6ee';
  if (s === 2) return shade(g, .1);
  return s === 3 ? shade(g, -.12) : g;
};
function groundKind(G, i, m, gr) {
  const fl = G.flag[i];
  if (fl & F.ICE) return 'ice';
  if (gr) { if (G.snow && fl & F.OUTSIDE) return 'snow'; return fl & F.OUTSIDE ? 'grass' : 'moss'; }
  if (fl & F.ROOF) return 'tiles';
  if (fl & (F.BUILT | F.CAP)) return m.k === 'wood' ? 'planks' : 'paved';
  if (fl & F.SMOOTH) return 'smooth';
  if (fl & F.MUD) return 'mud';
  return m.k === 'soil' ? 'soil' : 'rock';
}
function wallKind(fl, m) {
  if (fl & F.ENGRAVED) return 'engraved';
  if (m.k === 'wood') return 'planks';
  if (fl & F.SMOOTH) return 'smooth';
  return m.k === 'soil' ? 'soil' : 'r';
}
const roofColour = c => blend(c, '#a8482c', .5);
const hostRock = (G, m) => (GEMMY.has(m.k) ? MATS[G.site.rock ? M[G.site.rock] || M.slate : M.slate].c : m.c);
function land(P, i) {
  const { G, x, y } = P, t = G.tile[i], m = MATS[G.mat[i]], fl = G.flag[i], v = variant(x, y), base = fl & F.ROOF ? roofColour(m.c) : hostRock(G, m), mask = openMask(G, i, x, y);
  if (t === T.FORT) { if (fl & F.SLIT) { P.put(wall(base, v % 4, mask, wallKind(fl, m))); P.put(slitMark(mask & 4 ? 1 : 0)); } else P.put(parapet(m.c, joins(G, i))); return; }
  if (t === T.WALL) { P.put(wall(base, v % 4, mask, wallKind(fl, m), base === m.c ? '' : m.c, m.k === 'gem')); return; }
  if (t === T.EMBER || G.mag[i]) { P.put(ember(P.ph)); return; }
  const gr = fl & F.GRASS, gc = grassColour(G, i), floor = gr ? gc : base;
  const kind = groundKind(G, i, m, gr);
  if (t !== T.AIR) P.put(ground(kind === 'rock' ? shade(floor, -.2) : floor, v, kind)); else P.fill('#0c1420');
  if (fl & F.ENGRAVED) P.put(plant('carved'));
  if (fl & F.TRACK) P.put(plant('track'));
  if (t === T.RAMP) P.put(plant('ramp', floor)); else if (t === T.STAIR) P.put(plant('stair', m.k === 'wood' ? m.c : '#a87c4c'));
  const lee = (mask & 1 ? 0 : 1) | (mask & 8 ? 0 : 8) | (mask & 2 ? 0 : 2);
  if (lee && t !== T.AIR) P.put(shadow(lee));
  if (fl & F.BLOOD) P.put(plant('blood1'));
  if (G.water[i]) P.put(water(G.water[i], P.ph ^ ((x + y) & 1), !!(fl & F.SOURCE)));
  growth(P, i, t, fl, v);
  if (fl & F.WEB) P.put(plant('web'));
}
function growth(P, i, t, fl, v) {
  const { G } = P;
  if (t === T.TREE) { const [n, c] = treeLook(MATS[G.wood[i % L]] ? MATS[G.wood[i % L]].n : 'oak', season(G), v); P.put(plant(n, c, v % 3), -.12, -.24, 1.24); } else if (t === T.FUNGUS) P.put(plant((v + i) % 5 ? 'stalk' : 'blood'), 0, -.1, 1.1);
  else if (t === T.SHRUB) { if (fl & F.OUTSIDE) P.put(v % 3 ? plant('bush', season(G) === 2 ? '#a88c3c' : '#5a8c3c', v % 4, ['#5868c0', '#d04858', '#e8c848'][v % 3]) : plant('stalks', '#8ca050', v % 4, '#d8b858')); else P.put(plant('caps', '#888888', 0, ['#8d6aa8', '#c84848', '#dfe4d0', '#5a78d8'][v % 4])); }
}
const WATCH = ['`', '.', ',', "'", '.', ',', '`', '.'];
function asciiLand(P, i) {
  const { G, x, y } = P, t = G.tile[i], m = MATS[G.mat[i]], fl = G.flag[i], v = variant(x, y), gc = grassColour(G, i);
  if (t === T.WALL) { asciiWall(P, i, m, fl); return; }
  if (t === T.FORT) { P.ch(fl & F.SLIT ? '¦' : 'Π', shade(m.c, .25), shade(m.c, -.68)); return; }
  if (t === T.EMBER || G.mag[i]) { P.ch(P.ph ? '≈' : '~', '#ff9040', '#7a1c10'); return; }
  if (G.water[i]) { const n = G.water[i], deep = n > 3; P.ch((P.ph + x + y) % 2 ? '≈' : '~', deep ? '#5ca4f0' : '#80c8f0', deep ? '#0c2450' : '#10202c'); return; }
  if (t === T.TREE) { const [n, c] = treeLook(MATS[G.wood[i % L]] ? MATS[G.wood[i % L]].n : 'oak', season(G), v); P.ch({ pine: '↑', fern: 'Ψ', willow: '♣', bare: 'Ƴ' }[n] || (v % 2 ? '♣' : '♠'), n === 'bare' ? '#a09080' : shade(c, .15), NIL); return; }
  if (t === T.FUNGUS) { P.ch('♠', (v + i) % 5 ? '#78b0f0' : '#d05060', NIL); return; }
  if (t === T.SHRUB) { P.ch('"', fl & F.OUTSIDE ? ['#a0c860', '#c0c050', '#80b0e0'][v % 3] : '#b080d0', NIL); return; }
  if (t === T.RAMP) { P.ch('▲', fl & F.GRASS ? gc : shade(m.c, .1), NIL); return; }
  if (t === T.STAIR) { P.ch('X', '#d0b070', NIL); return; }
  if (t === T.AIR) { P.ch(' ', '#fff', NIL); return; }
  if (fl & F.WEB) { P.ch('╳', '#d0c8f0', NIL); return; }
  if (fl & F.TRACK) { P.ch('╫', '#a8a0a0', NIL); return; }
  if (fl & F.ICE) { P.ch('░', '#c8e8ff', '#1c3040'); return; }
  if (fl & F.BLOOD) { P.ch('.', '#e02828', NIL); return; }
  if (fl & F.GRASS) { P.ch(WATCH[v], shade(gc, (v % 4) * .06), NIL); return; }
  if (fl & F.ENGRAVED) { P.ch('◘', shade(m.c, .2), NIL); return; }
  if (fl & F.ROOF) { P.ch('≈', shade(roofColour(m.c), .1), shade(roofColour(m.c), -.7)); return; }
  if (fl & (F.SMOOTH | F.BUILT | F.CAP)) { P.ch('+', shade(m.c, -.12), NIL); return; }
  P.ch(fl & F.MUD ? '~' : WATCH[v], fl & F.MUD ? '#7c5c3c' : shade(m.c, -.05), NIL);
}
function asciiWall(P, i, m, fl) {
  const { G } = P, base = hostRock(G, m), dark = shade(base, -.72);
  if (fl & F.SMOOTH) {
    let k = 0;
    [i - W, i + 1, i + W, i - 1].forEach((j, n) => { if ((G.tile[j] === T.WALL || G.tile[j] === T.FORT) && G.flag[j] & F.SMOOTH) k |= 1 << n; });
    P.ch(BOX[k], shade(m.c, fl & F.ENGRAVED ? .5 : .15), fl & F.ENGRAVED ? shade(m.c, -.5) : NIL);
    return;
  }
  if (m.k === 'gem') P.ch('♦', shade(m.c, .15), dark); else if (GEMMY.has(m.k)) P.ch('£', shade(m.c, .15), dark); else P.ch(m.k === 'soil' ? '▒' : '▓', shade(m.c, -.25), shade(m.c, -.72));
}
function farm(P, i) {
  const f = P.G.farm.get(i);
  if (!f) return;
  const c = f.crop ? MATS[M[f.crop]].c : '', st = f.crop ? Math.min(1, (f.g / (CROPS[f.crop].days * TPD) * 2) | 0) : 0;
  if (P.asc) { if (!f.crop) P.ch('≈', '#7a5636', '#1c140e'); else P.ch(f.ripe ? '♣' : ['.', 'τ'][st], c, '#1c140e'); return; }
  P.put(plant('tilled'));
  if (f.crop) P.put(plant(f.ripe ? 'crop2' : `crop${st}`, c));
}
const GLOW = { portcullis: b => (b.open ? 'raised' : 'portcullis'), gate: b => (b.open ? 'gateopen' : 'gate'), trap: b => (b.sprung ? 'trap0' : 'trap'), wtrap: b => (b.sprung ? 'trap0' : 'wtrap'), ctrap: b => (b.sprung ? 'trap0' : 'ctrap'), drawbridge: b => (b.up ? 'bridgeup' : 'bridge') };
const ASCII_B = { portcullis: b => (b.open ? '∩' : '‡'), gate: b => (b.open ? '∩' : '#'), door: b => (b.locked ? 'Φ' : '+'), trap: b => (b.sprung ? '_' : '^'), wtrap: b => (b.sprung ? '_' : '^'), ctrap: b => (b.sprung ? '_' : '^'), drawbridge: b => (b.up ? '▓' : '═') };
const PATTERN = ['╔', '═', '╗', '║', ' ', '║', '╚', '═', '╝'];
function bodyColour(b, m) { // a bell shows its metal, and everything else its main material
  if (b.type === 'bell') return MATS[(b.used && b.used[0] && b.used[0].m) || M.bronze].c;
  if (b.type === 'portcullis') return MATS[(b.used && b.used[0] && b.used[0].m) || M.iron].c;
  return b.m ? m.c : '#8a6236';
}
function building(P, i) {
  const { G, c, s, X, Y } = P, b = G.buildings.get(G.bAt[i]);
  if (!b) return;
  const B = BUILD[b.type], m = MATS[b.m || 0], col = bodyColour(b, m), k = b.tiles.indexOf(i), ch = b.ch === undefined ? '#f0d060' : CHANNELS[b.ch];
  c.globalAlpha = b.built ? 1 : .45;
  if (b.type === 'waterwheel') {
    if (P.asc) P.ch('☼', P.ph && b.on ? '#e0c080' : '#a87c48', NIL); else { const w = wheelArt(b.turn ? 1 : 0); if (b.turn) c.drawImage(w, 0, k * 16, 16, 16, X, Y, s, s); else c.drawImage(w, k * 16, 0, 16, 16, X, Y, s, s); }
  } else if (b.type === 'tapestry') {
    if (P.asc) P.ch(b.panels && b.panels.length ? '▒' : '░', ['#d8a838', '#c05048', '#6090c0'][k], '#3c1c1c'); else c.drawImage(tapestryArt(b.panels), k * 16, 0, 16, 16, X, Y, s, s);
  } else if (b.tiles.length === 9) {
    if (P.asc) { const [d, a] = shopColours(b.type); P.ch(k === 4 ? B.g : PATTERN[k], k === 4 ? '#ffffff' : a, shade(d, -.62)); } else c.drawImage(shopArt(b.type), (k % 3) * 16, ((k / 3) | 0) * 16, 16, 16, X, Y, s, s);
  } else if (P.asc) P.ch(ASCII_B[b.type] ? ASCII_B[b.type](b) : B.g, b.ch === undefined ? shade(col, .25) : ch, '#16131c');
  else { P.put(partArt(GLOW[b.type] ? GLOW[b.type](b) : b.type, col, ch)); if (b.locked) P.put(partArt('lock', col), .28, .3, .5); if (b.type === 'spikes' && b.upAt && G.tick - b.upAt < 20) P.ch('↑', '#e0e8f0'); }
  c.globalAlpha = 1;
  if (b.built && b.type === 'table' && laid(G, i)) { if (P.asc) P.ch('%', '#ffd070', '#2c1c10'); else P.put(itemArt(DISHES[(i + b.id) % 5], '#a87c48', '#f0b050'), .1, -.12, .8); }
  if (b.type === 'bell' && G.tick - (b.rung || -99) < 60) P.ch(P.ph ? '(' : ')', '#ffe080');
  if (b.show && b.built) { const it = G.items.get(b.show); if (it) P.put(itemArt(it.t, MATS[it.m].c), .1, -.18, .8); }
  if (b.holds) { const u = G.held.find(q => q.id === b.holds); if (u) P.ch((u.name.replace(/^(a|an|the) /, '')[0] || '?'), '#ff9080'); }
  if (!b.built && k === b.tiles.length >> 1 && P.blink) P.ch(b.lack ? '!' : '?', b.lack ? '#ff8060' : '#ffe080');
  if (b.undo && P.blink) P.ch('×', '#ff5050');
}
// Is a feast on, and is this table at it?
const laid = (G, i) => { const f = G.feast; if (!f || !f.menu) return false; const z = G.zones.find(q => q.type === f.z && q.tiles.includes(f.at[0])); return !!z && G.zset.get(z.id).has(i); };
const DISHES = ['meal', 'cheese', 'meal', 'honey', 'drink'];
const NEUTRAL = '#8a6a58';
export function itemColour(it) { const m = MATS[it.t === 'drink' ? it.bm || M.oak : it.m] || MATS[0]; if (it.dyed) return '#5078e8'; return m.id ? m.c : NEUTRAL; }
function item(P, i) {
  const { G, c, s, X, Y } = P, a = G.itemsAt.get(i);
  if (!a || !a.length) return;
  const it = G.items.get(a[a.length - 1]);
  if (!it) return;
  if (P.asc) P.ch(ITEMS[it.t].g, it.t === 'relic' && P.blink ? '#ffffff' : shade(it.t === 'drink' ? '#f0b050' : itemColour(it), .15), NIL);
  else {
    const furn = ITEMS[it.t].cat === 'furn', art = itemArt(it.t, itemColour(it), it.t === 'drink' ? '#f0b050' : '#f0d060');
    if (a.length > 1) { const u = G.items.get(a[a.length - 2]); if (u) P.put(itemArt(u.t, itemColour(u)), -.16, -.14, .8); }
    if (furn) P.put(art, .15, .2, .7); else P.put(art, a.length > 1 ? .1 : 0, a.length > 1 ? .06 : 0, a.length > 1 ? .9 : 1);
    if (a.length > 2 && s > 20) { c.fillStyle = '#ffffffb0'; c.font = `${(s * .27) | 0}px monospace`; c.textAlign = 'right'; c.textBaseline = 'alphabetic'; c.fillText(a.length, X + s - 1, Y + s * .28); }
  }
  if (it.forbid) P.ch('⊘', '#ff6060'); else if (it.mark) P.ch('↓', '#e0c080'); else if (it.melt) P.ch('♨', '#ff9040');
}
function zones(P, i) {
  const { G, V } = P;
  if (!V.zones) { const z = G.zAt[i] && G.zones.find(q => q.id === G.zAt[i]); if (z) P.fill(`rgba(${ZONES[z.type].c},.13)`); return; }
  for (const z of G.zones) {
    const S = G.zset.get(z.id);
    if (!S.has(i)) continue;
    const c = ZONES[z.type].c, w = Math.max(1, P.s >> 4) / P.s;
    P.fill(`rgba(${c},${V.zone === z.id ? .4 : .2})`);
    if (!S.has(i - W)) P.fill(`rgb(${c})`, 0, 0, 1, w);
    if (!S.has(i + W)) P.fill(`rgb(${c})`, 0, 1 - w, 1, w);
    if (!S.has(i - 1)) P.fill(`rgb(${c})`, 0, 0, w, 1);
    if (!S.has(i + 1)) P.fill(`rgb(${c})`, 1 - w, 0, w, 1);
  }
}
