// Draws each frame: the cached land, then everything that moves.
import { W, H, L, T, UNITS, TPD, BASE } from '../data.js';
import { hostile, season } from '../sim/core.js';
import { teamOf } from '../sim/host.js';
import { health, needsCare } from '../sim/body.js';
import { folkSprite, lookOf } from '../art/folk.js';
import { beastSprite, TWO_LEGS, SCALE } from '../art/beasts.js';
import { itemArt } from '../art/things.js';
import { canvas, shade } from '../art/paint.js';
import { hash2 } from '../rng.js';
import { cellKey, paintCell, itemColour } from './cell.js';
import { doneAt } from '../sim/works.js';
import { glyph } from './glyph.js';

// The land lives in a wrap-around buffer a little larger than the screen, so panning repaints only new tiles.
const buf = { cv: null, x: null, cw: 0, ch: 0, ts: 0, keys: null };
const clearView = () => { buf.keys.fill(NaN); };
export const forget = () => { if (buf.keys) clearView(); };
function fit(V) {
  const cw = Math.min(W + 2, Math.ceil(V.w / V.ts) + 2), ch = Math.min(H + 2, Math.ceil(V.h / V.ts) + 2);
  if (buf.cv && buf.cw === cw && buf.ch === ch && buf.ts === V.ts && buf.asc === V.ascii) return;
  Object.assign(buf, { cw, ch, ts: V.ts, asc: V.ascii, cv: canvas(cw * V.ts, ch * V.ts), keys: new Float64Array(cw * ch).fill(NaN) });
  buf.x = buf.cv.getContext('2d', { alpha: false });
  buf.x.imageSmoothingEnabled = false;
}
let seasonWas = '';
function drawLand(ctx, G, V, now) {
  fit(V);
  const look = `${G.id}${season(G)}${G.snow}`;
  if (look !== seasonWas) { seasonWas = look; clearView(); }
  const { ts } = V, { cw, ch } = buf, ph = Math.floor(now / 700) % 2, blink = Math.floor(now / 400) % 2;
  const x0 = Math.max(0, Math.floor(V.x)), y0 = Math.max(0, Math.floor(V.y)), x1 = Math.min(W - 1, Math.floor(V.x + V.w / ts)), y1 = Math.min(H - 1, Math.floor(V.y + V.h / ts));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = x + y * W + V.z * L, a = x % cw, b = y % ch, k = a + b * cw, key = cellKey(G, V, i, x, y, ph, blink) + i * 4294967296;
    if (buf.keys[k] === key) continue;
    buf.keys[k] = key;
    const c = buf.x;
    c.save(); c.beginPath(); c.rect(a * ts, b * ts, ts, ts); c.clip();
    paintCell(c, G, V, i, x, y, a * ts, b * ts, ph, blink);
    c.restore();
  }
  const ox = Math.round(-V.x * ts), oy = Math.round(-V.y * ts);
  for (let y = y0; y <= y1;) { // copy the buffer in as few pieces as its wrap allows
    const b = y % ch, h = Math.min(ch - b, y1 - y + 1);
    for (let x = x0; x <= x1;) { const a = x % cw, w = Math.min(cw - a, x1 - x + 1); ctx.drawImage(buf.cv, a * ts, b * ts, w * ts, h * ts, ox + x * ts, oy + y * ts, w * ts, h * ts); x += w; }
    y += h;
  }
}
export const LETTER = { mole: 'm', mouse: 'u', hedgehog: 'h', squirrel: 'q', otter: 'o', vole: 'v', badger: 'b', hare: 'l', toad: 't' };
const TINT = ['#f0d0a0', '#e8b8e0', '#a8d0f8', '#b8e8a8', '#f0e090', '#f8b8a0'];
export function unitGlyph(u, blink = 0) {
  const d = UNITS[u.k];
  if (!['mole', 'guest', 'trader', 'ally', 'host'].includes(u.k)) return [d.g, d.c];
  let g = LETTER[u.peo] || d.g;
  if (u.squad || u.k === 'trader' || u.k === 'ally' || u.k === 'host') g = g.toUpperCase();
  if (u.child) g = '·' + g;
  if (u.berserk) return ['!', '#ff5050'];
  if (u.asleep) return [g, '#808098'];
  if (u.hum && blink) return [g, '#70f0ff'];
  if (u.k !== 'mole') return [g, u.k === 'host' && u.peo === 'mole' ? TINT[u.col || 0] : d.c];
  return [g.slice(-1), u.child ? shade(TINT[u.col], -.3) : TINT[u.col]];
}
export const portrait = (G, u) => (TWO_LEGS.has(u.k) ? folkSprite(lookOf(G, u), false) : beastSprite(u, false));
// In a shared realm it depends on who is looking.
export const foeOf = (G, V, u) => { if (!V.team || !G.realm) return hostile(u); const t = teamOf(G, u); return !!t && t !== V.team; };
const sideCol = (G, u) => (u.side && G.sides && G.sides[u.side] ? G.sides[u.side].col : null);
// Is there open air between creature and viewer?
function inView(G, u, z) {
  const uz = (u.i / L) | 0;
  if (uz > z || uz < z - 5 || !G.seen[u.i]) return false;
  for (let q = u.i + L, n = z - uz; n > 0; n--, q += L) if (G.tile[q] !== T.AIR) return false;
  return true;
}
function drawUnits(ctx, G, V, now, px, py) {
  const { ts, z } = V, asc = V.ascii, blink = Math.floor(now / 350) % 2, list = [];
  for (const u of G.units) {
    if (u.gone || !inView(G, u, z)) continue;
    const ux = u.i % W, uy = ((u.i / W) | 0) % H, fx = u.from % W, fy = ((u.from / W) | 0) % H;
    let p = Math.min(1, (G.tick + (V.frac || 0) - u.mt) / (u.dur || 3));
    if (asc || Math.abs(fx - ux) > 1 || Math.abs(fy - uy) > 1) p = 1;
    const x = fx + (ux - fx) * p, y = fy + (uy - fy) * p, X = px(x), Y = py(y);
    if (X < -ts * 3 || Y < -ts * 2 || X > V.w + ts || Y > V.h + ts * 3) continue;
    if (ux !== fx) u.flip = ux < fx; else if (u.lunge > G.tick - 6 && u.face !== undefined && u.face % W !== ux) u.flip = u.face % W < ux;
    list.push({ u, X, Y, y, ux, uy, p, low: ((u.i / L) | 0) < z });
  }
  list.sort((a, b) => a.y - b.y || a.u.id - b.u.id);
  for (const o of list) (asc ? asciiUnit : spriteUnit)(ctx, G, V, o, now, blink);
  for (const { u, X, Y } of list) marks(ctx, G, V, u, X, Y, blink);
}
function asciiUnit(ctx, G, V, { u, X, Y }, now, blink) {
  const { ts } = V, [g, c] = unitGlyph(u, blink), hurt = u.wo.some(w => w.bl > .02) && blink;
  const col = sideCol(G, u);
  ctx.fillStyle = foeOf(G, V, u) ? '#2c0c10' : '#0a080e';
  ctx.fillRect(X, Y, ts, ts);
  if (col) { ctx.fillStyle = col; ctx.fillRect(X, Y + ts - Math.max(2, ts * .1), ts, Math.max(2, ts * .1)); }
  ctx.drawImage(glyph(g, hurt ? '#ff4040' : c, ts), X, Y);
}
// A creature on a lower level is darker, like the ground that it stands on.
const dims = new WeakMap();
function dimmed(img) {
  let c = dims.get(img);
  if (c) return c;
  c = canvas(img.width, img.height);
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = .4; x.fillStyle = '#0c1222'; x.fillRect(0, 0, c.width, c.height);
  dims.set(img, c);
  return c;
}
function spriteUnit(ctx, G, V, { u, X, Y, ux, uy, p, low }, now) {
  const { ts } = V, two = TWO_LEGS.has(u.k), k = (SCALE[u.k] || 1) * (u.peo === 'badger' ? 1.15 : 1) * (u.child && !two ? .65 : 1), w = ts * (two ? 1.25 : 1.35) * k, h = ts * (two ? 1.5 : 1.35) * k;
  let dy = 0;
  if (p < 1) dy = -Math.abs(Math.sin(p * Math.PI)) * ts * .09;
  if (u.lunge > G.tick - 4 && u.face !== undefined) { X += Math.sign(u.face % W - ux) * ts * .22; Y += Math.sign(((u.face / W) | 0) % H - uy) * ts * .22; } else if (u.job && ['make', 'build', 'desig', 'relic'].includes(u.job.type) && p >= 1 && !u.path) dy -= (Math.floor(now / 160 + u.id) % 2) * ts / 16;
  if (UNITS[u.k].fly && !u.asleep) dy -= ts * .1;
  if (u.k === 'ghost' || u.shade) dy -= ts * (.15 + Math.sin(now / 400 + u.id) * .08);
  const deep = G.water[u.i] > 3, col = sideCol(G, u);
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  if (u.k !== 'ghost' && !u.shade && !deep) { ctx.beginPath(); ctx.ellipse(X + ts / 2, Y + ts * .93, w * .33, ts * .09, 0, 0, 7); ctx.fill(); }
  if (col) { ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, ts * .07); ctx.beginPath(); ctx.ellipse(X + ts / 2, Y + ts * .9, ts * .42, ts * .15, 0, 0, 7); ctx.stroke(); }
  const art = two ? folkSprite(lookOf(G, u), u.flip) : beastSprite(u, u.flip), img = low ? dimmed(art) : art, out = (u.out > G.tick || u.prone > G.tick) && !u.asleep;
  if (out) { ctx.save(); ctx.translate(X + ts / 2, Y + ts * .7); ctx.rotate(u.flip ? -1.45 : 1.45); ctx.drawImage(img, -w / 2, -h * .6, w, h); ctx.restore(); } else if (deep) ctx.drawImage(img, 0, 0, img.width, img.height * .6, X + ts / 2 - w / 2, Y + ts * .95 - h * .6, w, h * .6); else ctx.drawImage(img, X + ts / 2 - w / 2, Y + ts - h + dy, w, h);
  if (u.carry.length) { const it = G.items.get(u.carry[u.carry.length - 1]); if (it) ctx.drawImage(itemArt(it.t, itemColour(it), '#f0b050'), X + ts * .2, Y - ts * .5 + dy, ts * .62, ts * .62); }
}
function marks(ctx, G, V, u, X, Y, blink) {
  const { ts } = V, over = Y - ts * (V.ascii ? .1 : .42), hp = health(u), foe = foeOf(G, V, u);
  if (hp < .97 || V.sel === u.id) { const w = ts - 2; ctx.fillStyle = '#200c10'; ctx.fillRect(X + 1, over - 3, w, Math.max(2, ts * .07)); ctx.fillStyle = foe ? '#ff5050' : '#70e070'; ctx.fillRect(X + 1, over - 3, w * hp, Math.max(2, ts * .07)); }
  if (V.sel === u.id) { ctx.strokeStyle = '#ffe080'; ctx.lineWidth = 2; ctx.strokeRect(X, Y, ts, ts); }
  let sign = null;
  if (u.asleep) sign = ['z', '#c0d0ff']; else if (u.berserk) sign = ['!', '#ff4040']; else if (u.hum) sign = ['✶', '#70f0ff']; else if (u.k === 'mole' && needsCare(u)) sign = ['✚', '#ff7070']; else if (u.k === 'mole' && u.stress > 60) sign = ['↯', '#ffa050']; else if (u.k === 'mole' && (u.hu > 100 || u.th2 > 100)) sign = ['!', '#ffd050'];
  if (sign && blink) ctx.drawImage(glyph(sign[0], sign[1], ts), X + ts * .45, over - ts * .5, ts * .7, ts * .7);
}
function drawFx(ctx, G, V, now, px, py) {
  const { ts, z } = V;
  for (const f of G.fx) {
    if (((f.i / L) | 0) !== z || !G.seen[f.i]) continue;
    const a = Math.max(0, 1 - (G.tick - f.t) / f.life);
    ctx.globalAlpha = a;
    ctx.drawImage(glyph(f.ch, f.c, ts), px(f.i % W), py(((f.i / W) | 0) % H) - (1 - a) * ts * .5);
  }
  ctx.globalAlpha = 1;
  for (const s of G.shots) {
    if (((s.a / L) | 0) !== z && ((s.b / L) | 0) !== z) continue;
    const p = Math.min(1, (G.tick + (V.frac || 0) - s.t) / s.n), ax = s.a % W, ay = ((s.a / W) | 0) % H, bx = s.b % W, by = ((s.b / W) | 0) % H;
    const X = px(ax + (bx - ax) * p) + ts / 2, Y = py(ay + (by - ay) * p) + ts / 2;
    ctx.save(); ctx.translate(X, Y); ctx.rotate(Math.atan2(by - ay, bx - ax)); ctx.drawImage(glyph(s.ch, '#f0e8d0', ts), -ts / 2, -ts / 2); ctx.restore();
  }
}
// ---- light, night and weather ----
let glowArt = null;
function glow() {
  if (glowArt) return glowArt;
  glowArt = canvas(64);
  const x = glowArt.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,200,110,.55)'); g.addColorStop(.5, 'rgba(255,170,80,.2)'); g.addColorStop(1, 'rgba(255,150,60,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return glowArt;
}
const LIT = { lantern: 3.4, smelter: 3.2, smithy: 3.2, glassworks: 3, kiln: 3, kitchen: 2.6, burner: 2.6, altar: 2.2, still: 2.2 };
function drawLight(ctx, G, V, now, px, py) {
  const { ts, z } = V, hr = (G.tick % TPD) / TPD, sky = z >= BASE - 2, night = Math.max(0, Math.cos((hr - .02) * Math.PI * 2)), dark = sky ? night * .46 : 0;
  if (dark > .02) { ctx.fillStyle = `rgba(14,18,60,${dark})`; ctx.fillRect(0, 0, V.w, V.h); } else if (!sky && !V.ascii) { ctx.fillStyle = 'rgba(16,10,30,.16)'; ctx.fillRect(0, 0, V.w, V.h); }
  if (V.ascii) return;
  ctx.globalCompositeOperation = 'lighter';
  for (const b of G.buildings.values()) {
    if (!LIT[b.type] || !b.built) continue;
    const i = b.tiles[b.tiles.length >> 1];
    if (((i / L) | 0) !== z) continue;
    const s = ts * LIT[b.type] * 2 * (1 + Math.sin(now / 260 + b.id) * .03), X = px(i % W) + ts / 2 - s / 2, Y = py(((i / W) | 0) % H) + ts / 2 - s / 2;
    if (X > V.w || Y > V.h || X + s < 0 || Y + s < 0) continue;
    ctx.globalAlpha = sky ? .25 + night * .5 : .6;
    ctx.drawImage(glow(), X, Y, s, s);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
function drawWeather(ctx, G, V, now) {
  const k = G.weather.k, r = V.w / 400;
  if (V.z < BASE - 1 || !G.weather || k === 'clear') return;
  if (k === 'cloud' || k === 'mist' || k === 'ash') { ctx.fillStyle = { cloud: 'rgba(60,70,90,.1)', mist: 'rgba(200,210,220,.22)', ash: 'rgba(140,60,90,.22)' }[k]; ctx.fillRect(0, 0, V.w, V.h); return; }
  const snow = k === 'snow', n = k === 'storm' ? 110 : 60;
  ctx.fillStyle = snow ? '#ffffffd0' : 'rgba(150,190,240,.45)';
  for (let q = 0; q < n; q++) {
    const a = hash2(q, 1, 1), b = hash2(q, 2, 2);
    if (snow) ctx.fillRect((a * V.w + Math.sin(now / 900 + q) * 12 * r + now * .02 * r) % V.w, (b * V.h + now * (.05 + a * .05) * r) % V.h, 3 * r, 3 * r); else ctx.fillRect((a * V.w + now * .12 * r) % V.w, (b * V.h + now * (.7 + a * .3) * r) % V.h, 1.2 * r, 12 * r);
  }
  if (k === 'storm' && Math.floor(now / 90) % 80 === 0) { ctx.fillStyle = 'rgba(220,230,255,.35)'; ctx.fillRect(0, 0, V.w, V.h); }
}
function drawTool(ctx, G, V, now, px, py) {
  const { ts } = V;
  for (const s of G.squads) {
    const o = s.order, pts = o.pts || (o.at === undefined ? [] : [o.at]);
    for (const i of pts) if (((i / L) | 0) === V.z) ctx.drawImage(glyph('⚑', o.k === 'patrol' ? '#ffb060' : '#ff6060', ts), px(i % W), py(((i / W) | 0) % H));
  }
  for (const b of G.bands) if (b.order.at !== undefined && G.sides[b.side] && G.sides[b.side].team === V.team && ((b.order.at / L) | 0) === V.z) ctx.drawImage(glyph('⚑', G.sides[b.side].col, ts), px(b.order.at % W), py(((b.order.at / W) | 0) % H));
  if (G.riddle && G.riddle.mark >= 0 && ((G.riddle.mark / L) | 0) === V.z) ctx.drawImage(glyph('?', '#ffe080', ts), px(G.riddle.mark % W), py(((G.riddle.mark / W) | 0) % H));
  if (V.rect) {
    const r = V.rect, X = px(Math.min(r.x0, r.x1)), Y = py(Math.min(r.y0, r.y1)), w = Math.abs(r.x1 - r.x0) + 1, h = Math.abs(r.y1 - r.y0) + 1;
    ctx.fillStyle = r.bad ? 'rgba(255,80,80,.3)' : 'rgba(255,224,128,.25)'; ctx.fillRect(X, Y, w * ts, h * ts);
    ctx.strokeStyle = r.bad ? '#ff6060' : '#ffe080'; ctx.lineWidth = Math.max(2, ts / 14); ctx.strokeRect(X, Y, w * ts, h * ts);
    if (w * h > 1) { ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.max(14, ts * .5) | 0}px sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(`${w}×${h}`, X + 3, Y - 6); ctx.fillText(`${w}×${h}`, X + 3, Y - 6); }
  }
  if (V.mark && now < V.mark.t && ((V.mark.i / L) | 0) === V.z) { const s = ts * (1 + ((V.mark.t - now) % 600) / 600), X = px(V.mark.i % W) + ts / 2, Y = py(((V.mark.i / W) | 0) % H) + ts / 2; ctx.strokeStyle = '#ffe080'; ctx.lineWidth = 2; ctx.strokeRect(X - s / 2, Y - s / 2, s, s); }
}
// The parts of a great work that are still to come, or of a plan that the player holds over the map.
const GHOST = { wall: ['#e0c89c', '▓'], support: ['#e0c89c', 'I'], slit: ['#e0c89c', '¦'], battlement: ['#e0c89c', 'Π'], stair: ['#60e0ff', 'X'], ramp: ['#c8b090', '▲'], floor: ['#c8b090', '·'], roof: ['#e88868', '≈'], open: ['#90c878', '·'], yard: ['#90c878', ' '] };
function ghosts(ctx, V, px, py, list, bad) {
  const { ts } = V;
  for (const [x, y, part] of list) {
    const X = px(x), Y = py(y);
    if (X < -ts || Y < -ts || X > V.w || Y > V.h) continue;
    const [c, g] = GHOST[part] || ['#ffd860', '+'], wrong = bad && bad.has(x + y * W);
    ctx.fillStyle = wrong ? 'rgba(255,70,70,.55)' : `${c}${part === 'yard' || part === 'open' ? '22' : '4c'}`;
    ctx.fillRect(X, Y, ts, ts);
    if (g !== ' ' || wrong) ctx.drawImage(glyph(wrong ? '×' : g, wrong ? '#ffd0c8' : c, ts), X, Y);
  }
}
function drawWorks(ctx, G, V, px, py) {
  for (const w of G.works) {
    if (w.done) continue;
    const [x0, y0, z, a, b, n] = w.size;
    if (V.z < z - 1 || V.z >= z + n || px(x0) > V.w || py(y0) > V.h || px(x0 + a) < 0 || py(y0 + b) < 0) continue;
    const l = [];
    for (const c of w.cells) if (((c[0] / L) | 0) === V.z && !c[3] && !G.bAt[c[0]] && !G.desig.has(c[0]) && c[1] !== 'yard' && c[1] !== 'cut' && !doneAt(G, c)) l.push([c[0] % W, ((c[0] / W) | 0) % H, c[1]]);
    ghosts(ctx, V, px, py, l);
  }
  const p = V.plan;
  if (!p) return;
  ghosts(ctx, V, px, py, p.at(V.z), p.bad);
  ctx.strokeStyle = p.why ? '#ff6060' : '#ffe080'; ctx.lineWidth = Math.max(2, V.ts / 14);
  ctx.strokeRect(px(p.x0), py(p.y0), p.w * V.ts, p.h * V.ts);
}
// Friends on the same map: what they just marked, and where they look.
function tag(ctx, V, txt, col, X, Y) {
  ctx.font = `800 ${Math.round(Math.max(13, Math.min(18, V.css * .5)) * V.ts / V.css)}px sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.strokeStyle = '#000'; ctx.lineWidth = 4 * V.ts / V.css; ctx.lineJoin = 'round'; ctx.strokeText(txt, X, Y); ctx.fillStyle = col; ctx.fillText(txt, X, Y);
}
function drawFriends(ctx, V, now, px, py) {
  const { ts } = V;
  for (const g of V.glow || []) {
    if (g.t < now || g.z !== V.z) continue;
    const X = px(Math.min(g.x0, g.x1)), Y = py(Math.min(g.y0, g.y1)), w = (Math.abs(g.x1 - g.x0) + 1) * ts, h = (Math.abs(g.y1 - g.y0) + 1) * ts, a = Math.min(1, (g.t - now) / 900);
    ctx.globalAlpha = a * .22; ctx.fillStyle = g.col; ctx.fillRect(X, Y, w, h);
    ctx.globalAlpha = a; ctx.strokeStyle = g.col; ctx.lineWidth = Math.max(2, ts / 9); ctx.strokeRect(X, Y, w, h);
    tag(ctx, V, g.n, g.col, X + 2, Y - 6);
    ctx.globalAlpha = 1;
  }
  for (const p of V.peers || []) {
    if (!p.at || p.at[2] !== V.z) continue;
    const X = px(p.at[0]) + ts / 2, Y = py(p.at[1]) + ts / 2, r = ts * .5;
    ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(4, ts / 6); ctx.beginPath(); ctx.arc(X, Y, r, 0, 7); ctx.stroke();
    ctx.strokeStyle = p.col; ctx.lineWidth = Math.max(2, ts / 11); ctx.stroke();
    tag(ctx, V, p.n, p.col, X + r + 4, Y + 5);
  }
}
export function drawMap(ctx, G, V, now) {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#08070b'; ctx.fillRect(0, 0, V.w, V.h);
  const px = x => Math.round(x * V.ts + Math.round(-V.x * V.ts)), py = y => Math.round(y * V.ts + Math.round(-V.y * V.ts));
  drawLand(ctx, G, V, now);
  drawUnits(ctx, G, V, now, px, py);
  drawFx(ctx, G, V, now, px, py);
  drawLight(ctx, G, V, now, px, py);
  drawWeather(ctx, G, V, now);
  drawWorks(ctx, G, V, px, py);
  drawTool(ctx, G, V, now, px, py);
  drawFriends(ctx, V, now, px, py);
}
