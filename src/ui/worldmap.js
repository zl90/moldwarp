// World map view: a pannable, zoomable canvas with several layers, in pixel art or in ASCII.
import { BIOMES } from '../data/biomes.js';
import { PEOPLES } from '../world/peoples.js';
import { WW, WH, WN, useWorld, wx, wy, wdist } from '../world/dims.js';
import { ROCKS, ROCK } from '../world/lands.js';
import { shade } from '../art/paint.js';
import { hash2 } from '../rng.js';

const C = 12;
const WET = new Set(['sea', 'lake']);
export const LAYERS = [['biome', 'Land'], ['civ', 'Towns'], ['el', 'Height'], ['rain', 'Rain'], ['temp', 'Warmth'], ['wild', 'Wildness'], ['blight', 'Curse'], ['rock', 'Rock'], ['soil', 'Soil'], ['faith', 'Trade']];
// What the colours of a layer mean, for the key below the map.
export const keyOf = (w, layer) => ({
  el: [['#1c3350', 'Sea'], ['hsl(68 40% 32%)', 'Low'], ['hsl(52 40% 48%)', 'Hills'], ['hsl(32 40% 68%)', 'Peaks']], rain: [['hsl(58 60% 45%)', 'Dry'], ['hsl(130 60% 45%)', 'Medium'], ['hsl(200 60% 45%)', 'Wet']],
  temp: [['hsl(200 60% 50%)', 'Cold'], ['hsl(120 60% 50%)', 'Mild'], ['hsl(20 60% 50%)', 'Hot']], wild: [['hsl(90 55% 36%)', 'Calm'], ['hsl(40 55% 45%)', 'Wild'], ['hsl(0 55% 52%)', 'Very wild']],
  blight: [['#5cc09c', 'Healthy'], ['#5a6a5c', 'Normal'], ['#5c4860', 'Uneasy'], ['#7a2c6c', 'Cursed']], rock: w.rock ? ROCK.map(k => [ROCKS[k].c, ROCKS[k].n]) : [], soil: [['hsl(25 45% 24%)', 'Thin'], ['hsl(70 45% 34%)', 'Medium'], ['hsl(115 45% 46%)', 'Rich']],
  civ: Object.values(PEOPLES).filter(P => w.civs.some(c => c.alive && PEOPLES[c.p] === P)).map(P => [P.c, P.n]),
}[layer] || []);

const px = (x, c, X, Y, w, h) => { x.fillStyle = c; x.fillRect(X, Y, w, h); };
const ICON = {
  mountain(x, X, Y, i, w) {
    const tall = w.el[i] > .82;
    px(x, '#6c6c78', X + 1, Y + 8, 10, 3); px(x, '#8a8a96', X + 2, Y + 5, 8, 4); px(x, '#a4a4b0', X + 4, Y + 3, 4, 3);
    px(x, '#5a5a66', X + 7, Y + 5, 3, 6); if (tall) px(x, '#f0f4f8', X + 4, Y + 2, 4, 3);
  },
  forest(x, X, Y, i) { trees(x, X, Y, i, '#2c5c2a', '#57964c'); },
  birch(x, X, Y, i) { if (i % 2) trees(x, X, Y, i, '#5c8038', '#a2c46a', 1); },
  fernwood(x, X, Y, i) { trees(x, X, Y, i, '#134a28', '#36904c'); },
  pine(x, X, Y, i) {
    for (const [a, b] of [[1 + i % 2, 1], [6 + i % 3, 5]]) { px(x, '#1c4436', X + a, Y + b + 2, 5, 3); px(x, '#24584a', X + a + 1, Y + b, 3, 3); px(x, '#3f7c64', X + a + 1, Y + b, 1, 1); }
  },
  marsh(x, X, Y, i) { px(x, '#3f6478', X + 1 + i % 4, Y + 7, 5, 2); px(x, '#8aa060', X + 3, Y + 3, 1, 4); px(x, '#8aa060', X + 8, Y + 2, 1, 4); },
  mangrove(x, X, Y, i) { px(x, '#2f5a70', X + i % 3, Y + 7, 7, 3); trees(x, X, Y - 1, i, '#28503c', '#4c8c68', 1); },
  moor(x, X, Y, i) { px(x, '#a07898', X + 2 + i % 3, Y + 3, 2, 1); px(x, '#6a4e66', X + 7, Y + 7, 3, 1); },
  grass(x, X, Y, i) { px(x, '#b2cc78', X + 2 + i % 4, Y + 3, 1, 2); px(x, '#74924a', X + 8 - i % 3, Y + 8, 2, 1); },
  savanna(x, X, Y, i) { px(x, '#d8c868', X + 2 + i % 4, Y + 4, 2, 1); if (i % 5 === 0) trees(x, X, Y, i, '#6e7a34', '#94a048', 1); },
  desert(x, X, Y, i) { px(x, '#ecd698', X + i % 3, Y + 3, 6, 1); px(x, '#bc9e58', X + 3 + i % 3, Y + 8, 6, 1); },
  dunes(x, X, Y, i) { px(x, '#c8a066', X + i % 4, Y + 4, 5, 1); px(x, '#946e40', X + 4, Y + 9, 5, 1); },
  tundra(x, X, Y, i) { px(x, '#d8e4e2', X + i % 5, Y + 3, 5, 2); px(x, '#94a6a0', X + 6, Y + 8, 2, 1); },
  glacier(x, X, Y, i) { px(x, '#ffffff', X + i % 4, Y + 2, 5, 1); px(x, '#c0d6e4', X + 4, Y + 7 + i % 2, 6, 1); },
  sea(x, X, Y, i) { if (i % 3 === 0) px(x, '#3a5f88', X + 2 + i % 5, Y + 4 + i % 4, 4, 1); },
  lake(x, X, Y, i) { if (i % 2) px(x, '#5c90bc', X + 3, Y + 5, 4, 1); },
};
function trees(x, X, Y, i, d, l, few) {
  const at = few ? [[3 + i % 4, 3]] : [[1 + i % 2, 1], [6, 2 + i % 3], [2 + i % 3, 6]];
  for (const [a, b] of at) { px(x, d, X + a, Y + b + 1, 5, 4); px(x, l, X + a + 1, Y + b, 3, 2); }
}

function layerColour(w, i, m) {
  const b = w.biome[i], wet = WET.has(b);
  const flat = wet ? '#1a2a42' : null;
  switch (m) {
    case 'el': return `hsl(${wet ? 215 : 100 - w.el[i] * 80} 40% ${w.el[i] * 80}%)`;
    case 'rain': return flat || `hsl(${40 + w.rain[i] * 180} 60% 45%)`;
    case 'temp': return flat || `hsl(${240 - w.temp[i] * 240} 60% 50%)`;
    case 'wild': return flat || `hsl(${130 - w.wild[i] * 150} 55% ${30 + w.wild[i] * 25}%)`;
    case 'rock': return flat || (w.rock ? ROCKS[ROCK[w.rock[i]]].c : '#777');
    case 'soil': return flat || (w.soil ? `hsl(${10 + w.soil[i] * 110} 45% ${16 + w.soil[i] * 32}%)` : '#777');
    case 'blight': return flat || blightColour(w.blight[i]);
    default: return BIOMES[b].c;
  }
}
function blightColour(v) {
  if (v > .64) return '#7a2c6c';
  if (v > .55) return '#5c4860';
  return v < .34 ? '#5cc09c' : '#5a6a5c';
}

// The land never changes, so it is painted once per layer and graphics mode.
let base = null, baseKey = '';
function paintBase(w, layer, ascii) {
  const key = `${w.seed}|${w.ww}|${layer}|${ascii}`;
  if (key === baseKey) return base;
  baseKey = key;
  base = document.createElement('canvas');
  base.width = WW * C; base.height = WH * C;
  const x = base.getContext('2d');
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'bold 12px "DejaVu Sans Mono", Menlo, Consolas, monospace';
  const dim = layer === 'civ' || layer === 'faith', art = layer === 'biome' || dim;
  for (let i = 0; i < WN; i++) {
    const X = wx(i) * C, Y = wy(i) * C, b = w.biome[i];
    let col = layerColour(w, i, layer);
    if (w.blight[i] > .64 && art && !WET.has(b)) col = shade(col, -.3);
    if (ascii) { px(x, '#0a0a10', X, Y, C, C); x.fillStyle = dim ? shade(col, -.5) : col; x.fillText(BIOMES[b].g, X + 6, Y + 7); continue; }
    px(x, col, X, Y, C, C);
    if (!art) continue;
    shore(x, w, i, X, Y, b);
    if (ICON[b]) ICON[b](x, X, Y, i + ((hash2(i, 1, 1) * 9) | 0), w);
  }
  drawRivers(x, w, ascii);
  if (dim && !ascii) { x.fillStyle = 'rgba(12,10,18,.5)'; x.fillRect(0, 0, base.width, base.height); }
  return base;
}
function shore(x, w, i, X, Y, b) {
  if (WET.has(b)) return;
  const s = '#e4d8a8';
  if (wx(i) && w.biome[i - 1] === 'sea') px(x, s, X, Y, 1, C);
  if (wx(i) < WW - 1 && w.biome[i + 1] === 'sea') px(x, s, X + C - 1, Y, 1, C);
  if (wy(i) && w.biome[i - WW] === 'sea') px(x, s, X, Y, C, 1);
  if (wy(i) < WH - 1 && w.biome[i + WW] === 'sea') px(x, s, X, Y + C - 1, C, 1);
}
function drawRivers(x, w, ascii) {
  for (let i = 0; i < WN; i++) {
    if (w.volc[i]) { px(x, '#4a2020', wx(i) * C + 3, wy(i) * C + 3, 6, 6); px(x, '#ff6030', wx(i) * C + 4, wy(i) * C + 3, 4, 3); }
    if (!w.river[i] || WET.has(w.biome[i])) continue;
    const X = wx(i) * C + 6, Y = wy(i) * C + 6, d = w.down[i];
    if (ascii) { px(x, '#0a0a10', X - 6, Y - 6, C, C); x.fillStyle = '#58a0e8'; x.fillText('~', X, Y + 1); continue; }
    x.strokeStyle = '#4c90d0'; x.lineWidth = w.river[i] * 1.8; x.lineCap = 'round';
    x.beginPath(); x.moveTo(X, Y);
    if (d >= 0) x.lineTo(wx(d) * C + 6, wy(d) * C + 6);
    x.stroke();
  }
}

const SITE_GLYPH = { burrow: 'Ω', den: 'v', warrens: 'w', 'hedge-town': '#', 'river-port': '≡', 'bog-hall': 'O', drey: '†', hall: '∩', holt: '≋', sett: 'Π', camp: '^', spire: 'I', settlement: 'Ω' };
function siteIcon(x, X, Y, s, col, big) {
  px(x, '#120c16', X + 1, Y + 1, 10, 10);
  const k = big ? 8 : 6, o = (C - k) / 2;
  px(x, shade(col, -.35), X + o, Y + o, k, k);
  px(x, col, X + o, Y + o, k, k - 2);
  px(x, '#120c16', X + 5, Y + 6, 2, 3);
  if (big) { px(x, shade(col, .35), X + o, Y + o, k, 2); px(x, '#fff2b0', X + 3, Y + 5, 1, 1); px(x, '#fff2b0', X + 8, Y + 5, 1, 1); }
}

// How much one turn of the wheel zooms. A trackpad sends many small turns, and a pinch on it comes with ctrlKey.
export function wheelZoom(e) {
  const d = e.deltaY * ([1, 32, 400][e.deltaMode] || 1);
  return Math.abs(e.deltaX) > Math.abs(e.deltaY) ? 1 : Math.exp(-Math.max(-120, Math.min(120, d)) * (e.ctrlKey ? .012 : .0016));
}

export class WorldMap {
  constructor(canvas, world) {
    this.cv = canvas; this.w = world; this.layer = 'biome'; this.ascii = false; this.sel = -1; this.hits = null; this.snap = null; this.onPick = null; this.under = null; this.over = null; this.more = null;
    this.zoom = 1; this.x = 0; this.y = 0; this.pts = new Map(); this.dirty = true;
    canvas.addEventListener('pointerdown', e => this.down(e));
    canvas.addEventListener('pointermove', e => this.move(e));
    for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => this.up(e));
    canvas.addEventListener('wheel', e => { e.preventDefault(); const f = wheelZoom(e); if (f !== 1) this.zoomAt(e.offsetX, e.offsetY, f); }, { passive: false });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    new ResizeObserver(() => { if (canvas.isConnected && canvas.clientWidth) this.resize(); }).observe(canvas); // the phone was turned
  }
  get dpr() { return Math.min(3, window.devicePixelRatio || 1); }
  get fit() { return Math.min(this.cv.clientWidth / (WW * C), this.cv.clientHeight / (WH * C)) || 1; }
  get scale() { return this.fit * this.zoom; }
  resize() {
    const r = this.dpr, mid = this.half && [this.x + this.half[0], this.y + this.half[1]]; // keep the middle in the middle
    if (mid) { this.x = mid[0] - this.cv.clientWidth / this.scale / 2; this.y = mid[1] - this.cv.clientHeight / this.scale / 2; }
    this.cv.width = Math.round(this.cv.clientWidth * r); this.cv.height = Math.round(this.cv.clientHeight * r);
    this.clamp(); this.draw();
  }
  clamp() {
    const s = this.scale, vw = this.cv.clientWidth / s, vh = this.cv.clientHeight / s, mw = WW * C, mh = WH * C, edge = this.zoom > 1.2 ? 84 / s : 0; // room beyond the edge, so that nothing covers the outer squares
    this.x = vw >= mw ? (mw - vw) / 2 : Math.max(-edge, Math.min(mw - vw + edge, this.x));
    this.y = vh >= mh ? (mh - vh) / 2 : Math.max(-edge, Math.min(mh - vh + edge, this.y));
    this.half = [vw / 2, vh / 2];
  }
  zoomAt(px0, py0, f) {
    const s = this.scale, X = px0 / s + this.x, Y = py0 / s + this.y;
    this.zoom = Math.max(1, Math.min(12, this.zoom * f));
    this.x = X - px0 / this.scale; this.y = Y - py0 / this.scale;
    this.clamp(); this.draw();
  }
  reveal(i) { // move the map only if that square is outside the view
    const s = this.scale, X = (wx(i) + .5) * C, Y = (wy(i) + .5) * C, m = C * 1.5, vw = this.cv.clientWidth / s, vh = this.cv.clientHeight / s;
    if (X < this.x + m || Y < this.y + m || X > this.x + vw - m || Y > this.y + vh - m) this.centre(i);
  }
  centre(i) {
    this.x = (wx(i) + .5) * C - this.cv.clientWidth / this.scale / 2;
    this.y = (wy(i) + .5) * C - this.cv.clientHeight / this.scale / 2;
    this.clamp(); this.draw();
  }
  down(e) {
    if (e.button === 1) e.preventDefault();
    this.cv.setPointerCapture?.(e.pointerId);
    this.pts.set(e.pointerId, e);
    const a = [...this.pts.values()];
    if (a.length === 1) this.g = { x: e.clientX, y: e.clientY, mx: this.x, my: this.y, moved: false, other: e.button !== 0 };
    if (a.length === 2) this.g = { two: true, d: Math.hypot(a[0].clientX - a[1].clientX, a[0].clientY - a[1].clientY), moved: true };
  }
  move(e) {
    if (!this.pts.has(e.pointerId) || !this.g) return;
    this.pts.set(e.pointerId, e);
    const a = [...this.pts.values()], g = this.g;
    if (g.two && a.length >= 2) {
      const d = Math.hypot(a[0].clientX - a[1].clientX, a[0].clientY - a[1].clientY), b = this.cv.getBoundingClientRect();
      this.zoomAt((a[0].clientX + a[1].clientX) / 2 - b.left, (a[0].clientY + a[1].clientY) / 2 - b.top, d / Math.max(10, g.d));
      g.d = d;
      return;
    }
    if (g.two) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (Math.hypot(dx, dy) > 7) g.moved = true;
    if (!g.moved) return;
    this.x = g.mx - dx / this.scale; this.y = g.my - dy / this.scale;
    this.clamp(); this.draw();
  }
  up(e) {
    const g = this.g;
    this.pts.delete(e.pointerId);
    if (this.pts.size) return;
    this.g = null;
    if (!g || g.moved || g.other || e.type === 'pointercancel') return;
    const b = this.cv.getBoundingClientRect();
    const X = Math.floor(((e.clientX - b.left) / this.scale + this.x) / C), Y = Math.floor(((e.clientY - b.top) / this.scale + this.y) / C);
    if (X < 0 || Y < 0 || X >= WW || Y >= WH) return;
    if (this.onPick) this.onPick(X, Y);
  }
  draw() {
    const { w, cv } = this, x = cv.getContext('2d'), s = this.scale * this.dpr;
    if (!w || !cv.width) return;
    useWorld(w);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.imageSmoothingEnabled = s < 1;
    px(x, '#07070c', 0, 0, cv.width, cv.height);
    x.setTransform(s, 0, 0, s, -this.x * s, -this.y * s);
    x.drawImage(paintBase(w, this.layer, this.ascii), 0, 0);
    if (this.layer === 'civ') this.territory(x);
    if (this.under) this.under(x, C);
    this.roads(x);
    if (this.hits) { x.fillStyle = 'rgba(255,224,96,.45)'; for (const i of this.hits) x.fillRect(wx(i) * C + 2, wy(i) * C + 2, C - 4, C - 4); }
    this.sites(x);
    if (this.layer !== 'civ') this.beasts(x);
    if (this.over) this.over(x, C);
    if (this.layer !== 'civ' && !this.snap && (this.zoom >= 2 || this.more)) this.names(x);
    if (this.sel >= 0) { x.strokeStyle = '#fff0a0'; x.lineWidth = 2; x.strokeRect(wx(this.sel) * C - 1, wy(this.sel) * C - 1, C + 2, C + 2); }
  }
  list() { // sites as [site, civ, pop], now or at a replayed moment
    const { w } = this;
    if (this.snap) return this.snap.s.map(([s, c, p]) => [w.sites[s], c, p]);
    return w.sites.map(s => [s, s.civ, s.pop]);
  }
  territory(x) {
    const { w } = this, L = this.list().filter(q => q[2] > 0);
    for (const [s, c, p] of L) {
      const r = 2 + Math.sqrt(p) / 4.4, X = wx(s.at), Y = wy(s.at);
      x.fillStyle = `${w.civs[c].col}60`;
      for (let dy = -Math.ceil(r); dy <= r; dy++) for (let dx = -Math.ceil(r); dx <= r; dx++) {
        const a = X + dx, b = Y + dy, d = Math.hypot(dx, dy);
        if (d > r || a < 0 || b < 0 || a >= WW || b >= WH) continue;
        const i = a + b * WW;
        if (WET.has(w.biome[i]) || L.some(q => q[0] !== s && wdist(q[0].at, i) < d)) continue;
        x.fillRect(a * C, b * C, C, C);
      }
    }
  }
  roads(x) {
    const { w } = this;
    if (this.snap || !w.roads.length) return;
    x.strokeStyle = this.layer === 'faith' ? '#ffd870' : 'rgba(214,180,120,.75)'; x.lineWidth = this.layer === 'faith' ? 3 : 1.6;
    x.setLineDash([4, 2]);
    for (const r of w.roads) {
      if (w.sites[r.a].pop <= 0 || w.sites[r.b].pop <= 0) continue;
      x.beginPath();
      r.p.forEach((i, k) => (k ? x.lineTo(wx(i) * C + 6, wy(i) * C + 6) : x.moveTo(wx(i) * C + 6, wy(i) * C + 6)));
      x.stroke();
    }
    x.setLineDash([]);
  }
  sites(x) {
    const { w } = this;
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'bold 13px "DejaVu Sans Mono", Menlo, monospace';
    for (const [s, c, p] of this.list()) {
      const X = wx(s.at) * C, Y = wy(s.at) * C;
      if (s.kind === 'spire' && s.ruin === null) { px(x, '#0c0814', X + 3, Y, 6, 12); px(x, '#a070f0', X + 5, Y + 2, 2, 8); px(x, '#e0c0ff', X + 5, Y + 2, 2, 2); continue; }
      if (p > 0) {
        const col = PEOPLES[w.civs[c].p].c;
        if (this.ascii) { px(x, '#0a0a10', X, Y, C, C); x.fillStyle = col; x.fillText(SITE_GLYPH[s.kind] || 'o', X + 6, Y + 7); } else siteIcon(x, X, Y, s, col, p > 180);
      } else if (this.layer !== 'civ') { px(x, '#120c16', X + 2, Y + 4, 8, 6); px(x, '#a89ca4', X + 3, Y + 5, 2, 4); px(x, '#a89ca4', X + 7, Y + 6, 2, 3); }
      if (s.player) { x.strokeStyle = '#ffffff'; x.lineWidth = 1; x.strokeRect(X + .5, Y + .5, C - 1, C - 1); }
    }
  }
  names(x) { // landmarks and towns, the greatest first, wherever there is room
    const { w } = this, f = 11 / this.scale, box = [], vw = this.cv.clientWidth / this.scale, vh = this.cv.clientHeight / this.scale;
    const L = w.sites.filter(s => s.pop > 0).map(s => [s.at, s.n, s.pop / 20 + (s.player ? 99 : 0), '#fff0c8']);
    for (const m of w.marks || []) L.push([m.k === 'river' ? this.midway(m) : m.at, m.n.replace(/^the /, ''), m.k === 'river' ? m.len * .7 : 7, m.k === 'river' || m.k === 'lake' ? '#a8d8ff' : '#e8d8f0']);
    if (this.more) L.push(...this.more());
    x.font = `600 ${f}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = f * .28; x.lineJoin = 'round'; x.strokeStyle = 'rgba(10,8,16,.85)';
    const least = 26 / this.zoom ** 1.5;
    for (const [i, n, v, c] of L.sort((a, b) => b[2] - a[2])) {
      const X = (wx(i) + .5) * C, Y = wy(i) * C - 1.5 - f * .6, h = x.measureText(n).width / 2 + f * .3;
      if (v < least || X - h < this.x || X + h > this.x + vw || Y < this.y + f || Y > this.y + vh || box.some(b => Math.abs(b[0] - X) < b[2] + h && Math.abs(b[1] - Y) < f * 1.25)) continue;
      box.push([X, Y, h]);
      x.strokeText(n, X, Y); x.fillStyle = c; x.fillText(n, X, Y);
    }
  }
  midway(m) { let i = m.from; for (let k = 0; k < m.len / 2 && this.w.down[i] >= 0; k++) i = this.w.down[i]; return i; }
  beasts(x) {
    if (this.snap) return;
    for (const b of this.w.beasts) {
      if (!b.alive || b.rank !== 'dread') continue;
      const X = wx(b.at) * C, Y = wy(b.at) * C;
      px(x, '#30061a', X + 2, Y + 2, 8, 8); px(x, '#ff4070', X + 3, Y + 4, 2, 2); px(x, '#ff4070', X + 7, Y + 4, 2, 2); px(x, '#ff90a8', X + 4, Y + 8, 4, 1);
    }
  }
}
