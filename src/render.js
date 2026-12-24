// Map renderer: tiles, things, creatures; sprite mode and ASCII mode.
import { W, H, D, L, T, F, M, MATS, ITEMS, BUILD, UNITS, CROPS, BIOMES, TPD } from './data.js';
import { ground, wall, misc, mole, critter, shopArt, SHOPC, glyph, shade } from './sprites.js';
import { season, hostile } from './core.js';
import { hash2 } from './rng.js';
export const CH = ['#e0584c', '#5890e0', '#58b868', '#e0b840'];
const DCOL = { dig: '#ffd860', stair: '#60e0ff', ramp: '#a0ff80', pit: '#ff9050', chop: '#ff7060', pick: '#80ff90', smooth: '#d0d0ff', engrave: '#ff90ff' };
const DGL = { dig: '×', stair: 'X', ramp: '▲', pit: '▽', chop: '♠', pick: '"', smooth: '=', engrave: '&' };
const FG = { AIR: '#28344c' };

export function drawMap(ctx, G, V, now) {
  const { w, h, ts, z } = V, asc = V.ascii, S = season(G); ctx.imageSmoothingEnabled = false; ctx.fillStyle = '#08070b'; ctx.fillRect(0, 0, w, h);
  const x0 = Math.max(0, Math.floor(V.x)), y0 = Math.max(0, Math.floor(V.y)), x1 = Math.min(W - 1, Math.ceil(V.x + w / ts)), y1 = Math.min(H - 1, Math.ceil(V.y + h / ts));
  const px = x => Math.round((x - V.x) * ts), py = y => Math.round((y - V.y) * ts), anim = Math.floor(now / 600) % 2, blink = Math.floor(now / 350) % 2;
  const put = (img, X, Y, s = ts) => ctx.drawImage(img, X, Y, s, s), G1 = (ch, col, X, Y, bg) => { if (bg) { ctx.fillStyle = bg; ctx.fillRect(X, Y, ts, ts); } ctx.drawImage(glyph(ch, col, ts), X, Y); };
  const cell = (i, x, y, X, Y) => {
    const t = G.tile[i], m = MATS[G.mat[i]], fl = G.flag[i], v = (hash2(x, y, 3) * 4) | 0, out = fl & F.OUTSIDE, wat = G.water[i];
    let base = m.k === 'ore' || m.k === 'gem' || m.k === 'fuel' ? MATS[M.slate].c : m.c; const gr = fl & F.GRASS, gc = S === 3 ? '#c8d4dc' : S === 2 ? shade(BIOMES[G.biome].grass, .08) : BIOMES[G.biome].grass;
    if (asc) {
      if (t === T.WALL) { const o = m.k === 'ore' || m.k === 'gem' || m.k === 'fuel'; if (fl & F.ENGRAVED) G1('◘', shade(m.c, .4), X, Y, shade(m.c, -.55)); else if (fl & F.SMOOTH) G1('▤', shade(m.c, .1), X, Y, shade(m.c, -.6)); else G1(o ? (m.k === 'gem' ? '♦' : '≈') : m.k === 'soil' ? '▒' : '▓', o ? shade(m.c, .1) : shade(m.c, -.25), X, Y, shade(o ? base : m.c, -.72)); }
      else if (t === T.EMBER) G1(anim ? '≈' : '~', '#ff9040', X, Y, '#7a1c10');
      else if (wat > 0) { G1(anim ^ (x + y & 1) ? '≈' : '~', wat > 4 ? '#6cb0f0' : '#90d0f0', X, Y, wat > 4 ? '#143058' : '#142434'); }
      else if (t === T.FLOOR) G1(fl & F.ENGRAVED ? '◦' : fl & F.SMOOTH ? '+' : gr ? [',', '.', '`', "'"][v] : fl & F.MUD ? '~' : '·', gr ? shade(gc, v * .06) : shade(m.c, -.05), X, Y, gr ? shade(gc, -.8) : '#0e0c12');
      else if (t === T.RAMP) G1('▲', gr || out ? gc : shade(m.c, .1), X, Y, '#0e0c12'); else if (t === T.STAIR) G1('X', '#d0b070', X, Y, '#0e0c12');
      else if (t === T.TREE) G1(G.wood === 'pine' ? '↑' : '♣', S === 3 ? '#a09888' : S === 2 ? '#d08838' : '#58b050', X, Y, shade(gc, -.82)); else if (t === T.FUNGUS) G1('♠', '#78b0f0', X, Y, '#0e1018'); else if (t === T.SHRUB) G1('"', out ? '#a0c860' : '#b080d0', X, Y, '#0e1010');
    } else {
      if (t === T.WALL) { const op = (a, b, j) => a < 0 || b < 0 || a >= W || b >= H ? 0 : G.seen[j] && G.tile[j] !== T.WALL; const mk = (op(x, y - 1, i - W) ? 1 : 0) | (op(x + 1, y, i + 1) ? 2 : 0) | (op(x, y + 1, i + W) ? 4 : 0) | (op(x - 1, y, i - 1) ? 8 : 0); put(wall(base, v, mk, fl & F.SMOOTH ? 'smooth' : 'r', base !== m.c ? m.c : ''), X, Y); if (fl & F.ENGRAVED && (mk & 4)) { ctx.fillStyle = 'rgba(255,230,160,.55)'; const q = ts / 16; ctx.fillRect(X + 4 * q, Y + 9 * q, 8 * q, q); ctx.fillRect(X + 6 * q, Y + 11 * q, 4 * q, 3 * q); } return; }
      if (t === T.EMBER) { put(misc('ember'), X, Y); return; }
      put(ground(gr ? gc : base, v, gr ? 'grass' : fl & F.SMOOTH ? 'smooth' : fl & F.MUD ? 'mud' : m.k === 'soil' ? 'soil' : 'rock'), X, Y);
      if (fl & F.ENGRAVED) { ctx.strokeStyle = 'rgba(255,230,160,.5)'; ctx.lineWidth = Math.max(1, ts / 16); ctx.strokeRect(X + ts * .25, Y + ts * .25, ts * .5, ts * .5); }
      if (wat > 0) { ctx.globalAlpha = .4 + wat * .075; put(misc(anim ? 'water' : 'water2', '#3468a8'), X, Y); ctx.globalAlpha = 1; }
      if (t === T.RAMP) put(misc('ramp', gr ? gc : base), X, Y); else if (t === T.STAIR) put(misc('stair'), X, Y);
      else if (t === T.TREE) put(S === 3 && G.wood !== 'pine' ? misc('bare') : misc(G.wood === 'pine' ? 'pine' : 'tree', G.wood === 'pine' ? '#2f6b4a' : S === 2 ? ['#c8702c', '#d89a34', '#a84c2c', '#c8702c'][v] : G.wood === 'birch' ? '#7cae48' : G.wood === 'willow' ? '#6f8c48' : '#3f8a3c'), X, Y); else if (t === T.FUNGUS) put(misc('lstalk'), X, Y); else if (t === T.SHRUB) put(out ? misc('shrub', '#5a8c3c', '#5868c0') : misc('cap', '#8d6aa8'), X, Y);
      if (fl & F.BLOOD) { ctx.fillStyle = 'rgba(150,20,20,.5)'; const q = ts / 16; ctx.fillRect(X + 4 * q, Y + 6 * q, 5 * q, 3 * q); ctx.fillRect(X + 8 * q, Y + 10 * q, 3 * q, 2 * q); }
    }
  };
  const things = (i, X, Y, x, y) => {
    const f = G.farm.get(i); if (f) { if (asc) { if (f.crop) G1(f.ripe ? '♣' : f.g > 1200 ? 'τ' : '.', MATS[M[f.crop]].c, X, Y, '#1c140e'); else G1('≈', '#6b4a2e', X, Y, '#1c140e'); } else { put(misc('tilled'), X, Y); if (f.crop) put(misc(f.ripe ? 'crop2' : f.g > CROPS[f.crop].days * TPD * .5 ? 'crop1' : 'crop0', MATS[M[f.crop]].c), X, Y); } }
    const b = G.buildings.get(G.bAt[i]); if (b) {
      const B = BUILD[b.type], c = MATS[b.m] && b.m ? MATS[b.m].c : '#8a6236', k = b.tiles.indexOf(i); ctx.globalAlpha = b.built ? 1 : .45;
      if (B.w === 3) { if (asc) { const cc = SHOPC[b.type], g = k === 4 ? B.g : ['╔', '═', '╗', '║', ' ', '║', '╚', '═', '╝'][k]; G1(g, k === 4 ? '#ffffff' : cc[1], X, Y, shade(cc[0], -.6)); } else ctx.drawImage(shopArt(b.type), (k % 3) * 16, ((k / 3) | 0) * 16, 16, 16, X, Y, ts, ts); }
      else if (asc) { const g = b.type === 'gate' ? (b.open ? '∩' : '#') : b.type === 'door' && b.locked ? 'Φ' : b.type === 'trap' && b.sprung ? '_' : B.g; G1(g, b.type === 'gate' || b.type === 'lever' ? CH[b.ch] : shade(c, .25), X, Y, '#16131c'); }
      else { const n = b.type === 'gate' ? (b.open ? 'gateopen' : 'gate') : b.type === 'trap' && b.sprung ? 'trap0' : b.type === 'wall' ? 'block' : b.type === 'floor' ? 'cloth' : b.type; put(misc(n, c, b.ch !== undefined ? CH[b.ch] : '#444444'), X, Y); if (b.type === 'door' && b.locked) put(misc('lock'), X + ts * .25, Y + ts * .25, ts * .5); }
      ctx.globalAlpha = 1; if (!b.built && k === (b.tiles.length >> 1) && blink) G1(b.lack ? '!' : '?', b.lack ? '#ff8060' : '#ffe080', X, Y); if (b.undo && blink) G1('×', '#ff5050', X, Y);
    }
    const a = G.itemsAt.get(i); if (a && a.length) { const it = G.items.get(a[a.length - 1]); if (it) { if (asc) G1(ITEMS[it.t].g, it.t === 'relic' ? (blink ? '#fff' : '#ffe070') : it.t === 'drink' ? '#f0b050' : shade(MATS[it.m].c === '#000' ? '#c09070' : MATS[it.m].c, .15), X, Y, '#0e0c12'); else { const c = MATS[it.t === 'drink' ? it.bm || M.oak : it.m].c, art = { chair: 'chair', cutgem: 'gem', charcoal: 'ore', tunic: 'mail', hide: 'cloth' }[it.t] || it.t; const small = ITEMS[it.t].cat === 'furn' && it.t !== 'gear'; put(misc(art, it.t === 'charcoal' ? '#26262c' : c === '#000' ? '#8a6a58' : c, it.t === 'drink' ? '#f0b050' : '#444444'), small ? X + ts * .15 : X, small ? Y + ts * .2 : Y, small ? ts * .7 : ts); if (a.length > 1 && ts > 20) { ctx.fillStyle = '#ffffffaa'; ctx.font = `${ts * .28 | 0}px monospace`; ctx.textAlign = 'right'; ctx.fillText(a.length, X + ts - 1, Y + ts * .3); } } if (it.forbid) G1('⊘', '#ff6060', X, Y); } }
  };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const X = px(x), Y = py(y), i = x + y * W + z * L;
    if (!G.seen[i]) { if (!asc && hash2(x, y, z) > .93) { ctx.fillStyle = '#14111a'; ctx.fillRect(X + ts * .3, Y + ts * .4, ts * .12, ts * .12); } }
    else { let k = i, d = 0; while (G.tile[k] === T.AIR && k >= L && d < 7 && !(G.water[k] > 0)) { k -= L; d++; }
      if (d && !G.seen[k]) { ctx.fillStyle = '#0c1018'; ctx.fillRect(X, Y, ts, ts); }
      else { cell(k, x, y, X, Y); things(k, X, Y, x, y); if (d) { ctx.fillStyle = G.water[k] ? 'rgba(10,20,44,.1)' : `rgba(12,18,34,${Math.min(.8, .2 + d * .15)})`; ctx.fillRect(X, Y, ts, ts); } } }
    if (G.zAt[i]) { const zn = G.zones.find(q => q.id === G.zAt[i]); if (zn && (V.showZones || zn.type === 'stock')) { ctx.fillStyle = zn.type === 'stock' ? 'rgba(230,190,110,.13)' : zn.type === 'farm' ? 'rgba(120,220,110,.16)' : 'rgba(120,170,255,.16)'; ctx.fillRect(X, Y, ts, ts); if (V.zone === zn.id && blink) { ctx.strokeStyle = '#ffe080'; ctx.lineWidth = 1; ctx.strokeRect(X + .5, Y + .5, ts - 1, ts - 1); } } }
    const ds = G.desig.get(i); if (ds) { ctx.fillStyle = DCOL[ds.t] + (blink || ds.w ? '66' : '40'); ctx.fillRect(X, Y, ts, ts); G1(DGL[ds.t], DCOL[ds.t], X, Y); }
  }
  // creatures
  for (const u of G.units) {
    if (u.gone || !G.seen[u.i]) continue; let uz = (u.i / L) | 0; if (uz > z || uz < z - 5) continue; const ux = u.i % W, uy = ((u.i / W) | 0) % H; let k = u.i + (z - uz) * L, vis = true; for (let q = k; q > u.i; q -= L) if (G.tile[q] !== T.AIR) { vis = false; break; } if (!vis) continue;
    const fx = u.from % W, fy = ((u.from / W) | 0) % H; let p = asc || G.paused ? 1 : Math.min(1, (G.tick + V.frac - u.mt) / (u.dur || 3)); if (Math.abs(fx - ux) > 1 || Math.abs(fy - uy) > 1) p = 1; let X = px(fx + (ux - fx) * p), Y = py(fy + (uy - fy) * p); if (X < -ts || Y < -ts || X > w || Y > h) continue; if (ux !== fx) u.flip = ux < fx; else if (u.face !== undefined && u.working > G.tick - 4 && u.face % W !== ux) u.flip = u.face % W < ux;
    const d = UNITS[u.k], hb = u.bleed > 0 && blink;
    if (asc) { const mc = ['#f0d0a0', '#e8b8e0', '#a8d0f8', '#b8e8a8', '#f0e090', '#f8b8a0']; G1(u.k === 'mole' ? (u.berserk ? '!' : u.warden ? 'M' : 'm') : d.g, hb ? '#ff5050' : u.k === 'mole' ? (u.asleep ? '#808098' : u.hum && blink ? '#70f0ff' : mc[u.col]) : u.col || d.c, X, Y, '#08070b'); }
    else { if (u.working > G.tick - 3) Y -= (Math.floor(now / 120) % 2) * ts / 16; if (u.lunge > G.tick - 3 && u.face !== undefined) { X += Math.sign(u.face % W - ux) * ts * .25; Y += Math.sign((((u.face / W) | 0) % H) - uy) * ts * .25; } const big = d.boss ? 1.7 : u.k === 'badger' ? 1.25 : 1; put(u.k === 'mole' ? mole(u) : critter(u.k, d.c, u.flip, u.peo), X - ts * (big - 1) / 2, Y - ts * (big - 1), ts * big); if (u.carry && u.carry.length) { const it = G.items.get(u.carry[u.carry.length - 1]); if (it) put(misc({ cutgem: 'gem', charcoal: 'ore', tunic: 'mail', hide: 'cloth' }[it.t] || it.t, MATS[it.m].c === '#000' ? '#8a6a58' : MATS[it.m].c), X + ts * .3, Y - ts * .25, ts * .6); } if (u.asleep && blink) G1('z', '#c0d0ff', X + ts * .3, Y - ts * .4); }
    if (u.hp < d.hp * .98 || V.sel === u.id) { ctx.fillStyle = '#200c10'; ctx.fillRect(X + 1, Y - 3, ts - 2, 3); ctx.fillStyle = hostile(u) ? '#ff5050' : '#70e070'; ctx.fillRect(X + 1, Y - 3, (ts - 2) * Math.max(0, u.hp / d.hp), 2); }
    if (V.sel === u.id) { ctx.strokeStyle = '#ffe080'; ctx.lineWidth = 2; ctx.strokeRect(X, Y, ts, ts); } if (uz < z) { ctx.fillStyle = 'rgba(12,18,34,.35)'; ctx.fillRect(X, Y, ts, ts); }
  }
  for (const f of G.fx) if (((f.i / L) | 0) === z) { const a = Math.max(0, 1 - (G.tick - f.t) / f.life); ctx.globalAlpha = a; G1(f.ch, f.c, px(f.i % W), py(((f.i / W) | 0) % H) - (1 - a) * ts * .5); ctx.globalAlpha = 1; }
  // night over the surface
  const hr = (G.tick % TPD) / TPD, n = z >= 14 ? Math.max(0, Math.cos((hr - .02) * Math.PI * 2)) * .42 : 0; if (n > .02) { ctx.fillStyle = `rgba(14,18,60,${n})`; ctx.fillRect(0, 0, w, h); }
  if (S === 3 && z >= 14 && !asc) { ctx.fillStyle = '#ffffffcc'; for (let k = 0; k < 40; k++) { const a = hash2(k, 1, 1), b = hash2(k, 2, 2); ctx.fillRect((a * w + Math.sin(now / 900 + k) * 12 + now * .01) % w, (b * h + now * (.03 + a * .03)) % h, 2, 2); } }
  if (G.station >= 0 && ((G.station / L) | 0) === z) G1('⚑', '#ff6060', px(G.station % W), py(((G.station / W) | 0) % H));
  // placement preview
  if (V.rect) { const r = V.rect, X = px(Math.min(r.x0, r.x1)), Y = py(Math.min(r.y0, r.y1)), ww = (Math.abs(r.x1 - r.x0) + 1) * ts, hh = (Math.abs(r.y1 - r.y0) + 1) * ts; ctx.fillStyle = r.bad ? 'rgba(255,80,80,.3)' : 'rgba(255,224,128,.25)'; ctx.fillRect(X, Y, ww, hh); ctx.strokeStyle = r.bad ? '#ff6060' : '#ffe080'; ctx.lineWidth = 2; ctx.strokeRect(X, Y, ww, hh); ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.max(12, ts * .5) | 0}px sans-serif`; ctx.textAlign = 'left'; ctx.fillText(`${Math.abs(r.x1 - r.x0) + 1}×${Math.abs(r.y1 - r.y0) + 1}`, X + 3, Y - 5); }
  if (V.mark && now < V.mark.t) { const X = px(V.mark.i % W), Y = py(((V.mark.i / W) | 0) % H), s = ts * (1 + ((V.mark.t - now) % 600) / 600); ctx.strokeStyle = '#ffe080'; ctx.lineWidth = 2; ctx.strokeRect(X + ts / 2 - s / 2, Y + ts / 2 - s / 2, s, s); }
}
