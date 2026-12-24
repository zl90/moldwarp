// Local site generation (the 80x80x20 play area).
import { W, H, D, L, N, T, F, M, MATS, BIOMES } from './data.js';
import { makeRng, rnd, ri, pick, fbm, noise } from './rng.js';

// Build a fresh site. Returns the raw arrays; sim.js populates units and goods.
export function genSite(info, biome) {
  const B = BIOMES[biome], s = info.seed, rng = makeRng(s);
  const tile = new Uint8Array(N), mat = new Uint8Array(N), water = new Uint8Array(N), seen = new Uint8Array(N), flag = new Uint8Array(N), surf = new Uint8Array(L);
  const base = 14;
  // brook centre line
  const vert = rnd(rng) < .5, bo = 18 + rnd(rng) * (W - 36);
  const brookAt = t => bo + (noise(t * .07, 3.3, s + 5) - .5) * 26 + (noise(t * .2, 9, s + 6) - .5) * 6;
  // dry sites still get one small spring, so nobody is doomed from the start
  const sx = ri(rng, 26, W - 27), sy = ri(rng, 26, H - 27);
  const bdist = (x, y) => info.brook ? Math.abs(vert ? x - brookAt(y) : y - brookAt(x)) : Math.hypot(x - sx, y - sy) - .8;
  const isBrook = (x, y) => bdist(x, y) < 1.5;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let h = fbm(x * .045, y * .045, s + 1) * (B.hilly ? 8 : 5.5) - (B.hilly ? 3.2 : 2.2);
    h = Math.max(0, Math.min(3, Math.round(h)));
    if (bdist(x, y) < 5) h = 0; else if (bdist(x, y) < 8) h = Math.min(h, 1);
    surf[x + y * W] = base + h;
  }
  // no steps greater than one level
  for (let pass = 0; pass < 4; pass++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let mn = 99;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = y + dy; if (a >= 0 && b >= 0 && a < W && b < H) mn = Math.min(mn, surf[a + b * W]); }
    if (surf[x + y * W] > mn + 1) surf[x + y * W] = mn + 1;
  }
  const stones = [
    pick(rng, [M.chalk, M.limestone, M.sandstone]), info.marble ? M.marble : M.limestone, M.slate, pick(rng, [M.slate, M.granite]), M.granite, M.basalt,
  ];
  for (let z = 0; z < D; z++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = x + y * W + z * L, h = surf[x + y * W];
    if (z > h) { tile[i] = T.AIR; flag[i] = F.OUTSIDE; continue; }
    const dep = h - z;
    let m;
    if (z === 0) m = M.rootrock;
    else if (dep <= B.soil - (noise(x * .1, y * .1, s + 40) > .6 ? 1 : 0)) m = (noise(x * .09, y * .09, s + 41 + z) > .68) ? M['red clay'] : M[B.sm];
    else m = stones[z >= 10 ? 0 : z >= 8 ? 1 : z >= 6 ? 2 : z >= 5 ? 3 : z >= 3 ? 4 : 5];
    mat[i] = m;
    if (z === h) { tile[i] = T.FLOOR; flag[i] = F.OUTSIDE | F.GRASS; } else tile[i] = T.WALL;
  }
  // ore and gem veins
  const vein = (m, zlo, zhi, count, size) => {
    for (let c = 0; c < count; c++) {
      let x = ri(rng, 2, W - 3), y = ri(rng, 2, H - 3); const z = ri(rng, zlo, zhi);
      let dx = rnd(rng) - .5, dy = rnd(rng) - .5;
      for (let k = 0; k < size; k++) {
        const i = (x | 0) + (y | 0) * W + z * L;
        if (tile[i] === T.WALL && MATS[mat[i]].k === 'stone') mat[i] = m;
        x += dx * 2 + rnd(rng) - .5; y += dy * 2 + rnd(rng) - .5;
        if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) break;
      }
    }
  };
  const R = info.metal === 'Rich' ? 1.5 : 1;
  vein(M['copper ore'], 7, 12, 22 * R, 14); vein(M['tin ore'], 7, 12, 14 * R, 11); vein(M.coal, 6, 12, 20 * R, 14);
  vein(M['iron ore'], 3, 10, 24 * R, 13); vein(M['silver ore'], 3, 8, 11 * R, 9); vein(M['gold ore'], 2, 6, 10 * R, 8);
  vein(M.garnet, 6, 12, 14, 3); vein(M.amber, 8, 12, 14, 3); vein(M['moss agate'], 7, 12, 14, 3); vein(M.moonstone, 4, 8, 12, 3); vein(M.amethyst, 3, 7, 12, 3); vein(M['fire opal'], 1, 4, 10, 3);
  vein(M['heartsilver ore'], 1, 2, 9, 9);
  // caverns
  for (const [z, th, sd] of [[7, .56, 60], [3, .57, 70]]) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const v = fbm(x * .06, y * .06, s + sd), i = x + y * W + z * L;
    if (v > th) {
      tile[i] = T.FLOOR; flag[i] = F.MUD; 
      if (v > th + .13) { water[i] = 7; } 
      else { const r = rnd(rng); if (r < .07) tile[i] = T.FUNGUS; else if (r < .1) { tile[i] = T.SHRUB; } }
    }
  }
  // emberflow
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { if (fbm(x * .07, y * .07, s + 80) > .58) { const i = x + y * W + L; tile[i] = T.EMBER; mat[i] = M.basalt; } }
  // surface: brook, trees, shrubs, slopes
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const h = surf[x + y * W], i = x + y * W + h * L;
    if (isBrook(x, y)) {
      tile[i] = T.AIR; flag[i] = F.OUTSIDE; const b = i - L; tile[b] = T.FLOOR; mat[b] = M.sand; water[b] = 7; flag[b] = F.SOURCE | F.OUTSIDE; surf[x + y * W] = h - 1; continue;
    }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const h = surf[x + y * W], i = x + y * W + h * L; if (flag[i] & F.SOURCE) continue;
    let up = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const a = x + dx, b = y + dy; if (a >= 0 && b >= 0 && a < W && b < H && surf[a + b * W] > h) up = true; }
    if (up) { tile[i] = T.RAMP; continue; }
    if (x < 1 || y < 1 || x > W - 2 || y > H - 2) continue;
    const r = rnd(rng), clump = noise(x * .12, y * .12, s + 20) * 1.8;
    if (r < B.tree * clump) { tile[i] = T.TREE; } else if (r > 1 - B.shrub) tile[i] = T.SHRUB;
  }
  for (let i = 0; i < N; i++) if (flag[i] & F.OUTSIDE) seen[i] = 1;
  // walls touching open sky are visible
  for (let z = 1; z < D; z++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = x + y * W + z * L; if (tile[i] !== T.WALL) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = y + dy; if (a >= 0 && b >= 0 && a < W && b < H && (flag[a + b * W + z * L] & F.OUTSIDE)) seen[i] = 1; }
  }
  return { tile, mat, water, seen, flag, surf };
}
