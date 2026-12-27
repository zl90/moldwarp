// Local site generation: 96x96 tiles, 32 levels. Surface, soils, stone, three caverns, the ember sea, and what lies under it.
import { W, H, D, L, N, T, F, M, MATS, BASE, BIOMES } from '../data.js';
import { ROCKS } from '../world/lands.js';
import { ROOM } from './posts.js';
import { makeRng, rnd, ri, pick, fbm, noise } from '../rng.js';

export const CAVES = [{ z: 16, th: .55, tall: 1 }, { z: 11, th: .55, tall: 1 }, { z: 6, th: .56, tall: 1 }];
export const EMBER_Z = [2, 3];
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

export function genSite(info) {
  const B = BIOMES[info.biome], s = info.seed, rng = makeRng(s);
  const S = {
    B, s, rng, info, tile: new Uint8Array(N), mat: new Uint8Array(N), water: new Uint8Array(N), mag: new Uint8Array(N), seen: new Uint8Array(N), flag: new Uint16Array(N), surf: new Uint8Array(L), wood: new Uint8Array(L),
  };
  if (info.field) return genField(S);
  const stream = waterCourse(S);
  shapeLand(S, stream);
  fillStrata(S);
  veins(S);
  CAVES.forEach((c, k) => cavern(S, c, k));
  emberSea(S);
  if (info.volcano) fireMountain(S);
  if (info.aquifer) aquifer(S);
  cutStream(S, stream);
  dressSurface(S);
  revealSky(S);
  return { tile: S.tile, mat: S.mat, water: S.water, mag: S.mag, seen: S.seen, flag: S.flag, surf: S.surf, wood: S.wood };
}

function waterCourse({ rng, s, info }) {
  const vert = rnd(rng) < .5, bo = 22 + rnd(rng) * (W - 44), wide = [1.4, 1.9, 3.4][info.river || 0];
  const line = t => bo + (noise(t * .06, 3.3, s + 5) - .5) * 30 + (noise(t * .2, 9, s + 6) - .5) * 6;
  const sx = ri(rng, 30, W - 31), sy = ri(rng, 30, H - 31);
  const off = (x, y) => {
    if (info.brook) return Math.abs(vert ? x - line(y) : y - line(x)) - wide + 1.5;
    return Math.hypot(x - sx, y - sy) - .8;
  };
  return { off, isWater: (x, y) => off(x, y) < 1.5 };
}
function shapeLand({ B, s, surf, info }, stream) {
  const hilly = B.hilly || info.hills;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let h = fbm(x * .042, y * .042, s + 1) * (hilly ? 9 : 5.5) - (hilly ? 3.4 : 2.2);
    h = Math.max(0, Math.min(4, Math.round(h)));
    const o = stream.off(x, y);
    if (o < 5) h = 0; else if (o < 8) h = Math.min(h, 1);
    surf[x + y * W] = BASE + h;
  }
  // no step greater than one level
  for (let pass = 0; pass < 5; pass++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let mn = 99;
    for (const [dx, dy] of D8) if (inside(x + dx, y + dy)) mn = Math.min(mn, surf[x + dx + (y + dy) * W]);
    if (surf[x + y * W] > mn + 1) surf[x + y * W] = mn + 1;
  }
}
function fillStrata({ B, s, rng, info, tile, mat, flag, surf }) {
  const geo = ROCKS[info.rock], upper = M[pick(rng, geo ? geo.top : ['chalk', 'limestone', 'sandstone'])], mid = info.marble ? M.marble : M.limestone, low = geo ? M[geo.low] : pick(rng, [M.slate, M.schist]);
  const bands = [[19, upper], [17, mid], [13, low], [10, pick(rng, [M.slate, M.granite, M.schist])], [5, M.granite], [0, M.basalt]];
  const stoneAt = z => bands.find(b => z >= b[0])[1];
  for (let z = 0; z < D; z++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = x + y * W + z * L, h = surf[x + y * W];
    if (z > h) { tile[i] = T.AIR; flag[i] = F.OUTSIDE; continue; }
    const thick = B.soil - (noise(x * .1, y * .1, s + 40) > .6 ? 1 : 0);
    if (z === 0) mat[i] = M.rootrock;
    else if (h - z <= thick) {
      const n = noise(x * .09, y * .09, s + 41 + z);
      mat[i] = M[B.sm];
      if (n > .68 && info.clay) mat[i] = M['red clay'];
      else if (n < .25 && info.sand) mat[i] = M.sand;
    } else mat[i] = stoneAt(z + Math.round((noise(x * .05, y * .05, s + 43) - .5) * 2));
    tile[i] = T.WALL;
    if (z === h) { tile[i] = T.FLOOR; flag[i] = F.OUTSIDE | (mat[i] === M.sand || (B.bare && h > BASE) ? 0 : F.GRASS); }
  }
}
function veins({ rng, info, tile, mat }) {
  const geo = ROCKS[info.rock], vein = (name, zlo, zhi, many, size) => {
    const count = many * (geo && geo.ore[name] ? geo.ore[name] : 1);
    for (let c = 0; c < count; c++) {
      let x = ri(rng, 2, W - 3), y = ri(rng, 2, H - 3);
      const z = ri(rng, zlo, zhi), dx = rnd(rng) - .5, dy = rnd(rng) - .5;
      for (let k = 0; k < size; k++) {
        const i = (x | 0) + (y | 0) * W + z * L;
        if (tile[i] === T.WALL && MATS[mat[i]].k === 'stone') mat[i] = M[name];
        x += dx * 2 + rnd(rng) - .5; y += dy * 2 + rnd(rng) - .5;
        if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) break;
      }
    }
  };
  const R = { Rich: 1.7, Fair: 1.1, Poor: .55 }[info.metal];
  vein('copper ore', 12, 21, 40 * R, 14); vein('tin ore', 12, 21, 26 * R, 11); vein('zinc ore', 10, 20, 16 * R, 10); vein('lead ore', 9, 20, 16 * R, 11); vein('coal', 9, 21, 38 * R, 15);
  vein('iron ore', 5, 17, 46 * R, 13); vein('silver ore', 4, 14, 20 * R, 9); vein('gold ore', 4, 10, 17 * R, 8);
  vein('garnet', 9, 21, 22, 3); vein('amber', 14, 21, 20, 3); vein('moss agate', 10, 20, 22, 3); vein('moonstone', 7, 14, 18, 3); vein('amethyst', 5, 13, 18, 3); vein('fire opal', 2, 6, 14, 3); vein('sapphire', 2, 8, 9, 2);
}
function cavern({ s, rng, tile, mat, water, flag }, { z, th, tall }, k) {
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const v = fbm(x * .055, y * .055, s + 60 + k * 11), i = x + y * W + z * L;
    if (v <= th) continue;
    tile[i] = T.FLOOR; flag[i] = F.MUD;
    if (tall && v > th + .035) tile[i + L] = T.AIR;
    if (v > th + .135 - k * .01) { water[i] = 7; continue; }
    const r = rnd(rng);
    if (r < .075) { tile[i] = T.FUNGUS; if (k === 2 && rnd(rng) < .5) mat[i] = M.bloodcap; } else if (r < .115) tile[i] = T.SHRUB; else if (r < .5) flag[i] |= F.GRASS;
  }
}
function emberSea({ s, tile, mat, flag, rng }) {
  for (const z of EMBER_Z) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (fbm(x * .06, y * .06, s + 80) <= .46 + (z - 2) * .06) continue;
    const i = x + y * W + z * L;
    tile[i] = T.EMBER; mat[i] = M.basalt;
  }
  // heartsilver spires rise through the ember, and are hollow at the root
  for (let c = 0; c < 6; c++) {
    const x = ri(rng, 8, W - 9), y = ri(rng, 8, H - 9);
    for (let z = 1; z <= 5; z++) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const d = Math.hypot(dx, dy), i = x + dx + (y + dy) * W + z * L;
      if (d > 2.3 || (z === 5 && d > 1.2) || (z > 3 && tile[i] !== T.WALL)) continue;
      tile[i] = T.WALL; mat[i] = d < 1.5 ? M['heartsilver ore'] : M.basalt;
      if (z === 1 && d < 1) { tile[i] = T.FLOOR; mat[i] = M.basalt; }
    }
  }
  // the unlit halls
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const i = x + y * W + L;
    if (fbm(x * .08, y * .08, s + 95) > .55 && mat[i] !== M['heartsilver ore']) { tile[i] = T.FLOOR; mat[i] = M.basalt; flag[i] |= F.SMOOTH; }
  }
}
function fireMountain({ rng, tile, mat, flag, surf }) {
  const cx = ri(rng, 14, W - 15), cy = ri(rng, 14, H - 15);
  for (let z = 3; z < BASE + 5; z++) for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
    const x = cx + dx, y = cy + dy, d = Math.hypot(dx, dy), i = x + y * W + z * L, top = surf[x + y * W];
    if (d > 4.2 || z > top) continue;
    if (d < 2.6) { tile[i] = z === top ? T.AIR : T.EMBER; mat[i] = M.basalt; if (z === top) flag[i] = F.OUTSIDE; } else if (tile[i] !== T.FLOOR || z === top) { mat[i] = M.basalt; flag[i] &= ~F.GRASS; if (z < top) tile[i] = T.WALL; }
  }
}
function aquifer({ s, tile, flag, surf }) {
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = x + y * W + (surf[x + y * W] - 4) * L;
    if (tile[i] === T.WALL && noise(x * .05, y * .05, s + 77) > .42) flag[i] |= F.AQUIFER;
  }
}
function cutStream(S, stream) {
  const { tile, mat, water, flag, surf } = S;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!stream.isWater(x, y) || onSite(S, x, y)) continue;
    const c = x + y * W, i = c + surf[c] * L, b = i - L;
    if (tile[i] === T.EMBER || tile[b] === T.EMBER) continue;
    tile[i] = T.AIR; flag[i] = F.OUTSIDE;
    tile[b] = T.FLOOR; mat[b] = M.sand; water[b] = 7; flag[b] = F.SOURCE | F.OUTSIDE;
    surf[c]--;
  }
}
function dressSurface({ B, s, rng, tile, mat, flag, surf, wood }) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = x + y * W, h = surf[c], i = c + h * L;
    if (flag[i] & F.SOURCE || tile[i] !== T.FLOOR) continue;
    if (D8.some(([dx, dy]) => inside(x + dx, y + dy) && surf[x + dx + (y + dy) * W] > h)) { tile[i] = T.RAMP; continue; }
    if (x < 1 || y < 1 || x > W - 2 || y > H - 2 || mat[i] === M.basalt) continue;
    const r = rnd(rng), clump = noise(x * .12, y * .12, s + 20) * 1.8;
    if (r < B.tree * clump) { tile[i] = T.TREE; wood[c] = M[pick(rng, B.wood)]; } else if (r > 1 - B.shrub) tile[i] = T.SHRUB;
  }
}
function revealSky({ tile, flag, seen }) {
  for (let i = 0; i < N; i++) if (flag[i] & F.OUTSIDE) seen[i] = 1;
  for (let z = 1; z < D; z++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = x + y * W + z * L;
    if (tile[i] !== T.WALL) continue;
    if (D8.some(([dx, dy]) => inside(x + dx, y + dy) && flag[i + dx + dy * W] & F.OUTSIDE)) seen[i] = 1;
  }
}

// ---------- the ground of one square of the world map ----------
// Open country, where hosts meet. It has no depths to dig in, and every side of it can be reached from the middle.
function genField(S) {
  const { B, info } = S, stream = B.flood ? { off: () => 99, isWater: () => false } : waterCourse(S);
  if (!info.brook) { stream.off = () => 99; stream.isWater = () => false; }
  shapeLand(S, stream);
  if (!info.village) S.clear = clearing(S, stream);
  fillStrata(S);
  if (B.flood) flood(S); else cutStream(S, stream);
  if (info.volcano) lavaPools(S);
  dressSurface(S);
  if (info.village) village(S);
  openWays(S);
  S.seen.fill(1);
  return { tile: S.tile, mat: S.mat, water: S.water, mag: S.mag, seen: S.seen, flag: S.flag, surf: S.surf, wood: S.wood, clear: S.clear || null };
}
// Level, dry ground near the middle, where the owner of the land can build. The slopes around it stay gentle.
function clearing({ surf }, stream) {
  let best = null, bd = 1e9;
  for (let y = 4; y <= H - 4 - ROOM.h; y += 2) for (let x = 4; x <= W - 4 - ROOM.w; x += 2) {
    const d = (x + ROOM.w / 2 - W / 2) ** 2 + (y + ROOM.h / 2 - H / 2) ** 2;
    if (d >= bd) continue;
    let wet = 0;
    for (let b = 0; b <= ROOM.h; b += 2) for (let a = 0; a <= ROOM.w; a += 2) if (stream.off(x + a, y + b) < 4) wet++;
    if (d + wet * 1e4 < bd) { bd = d + wet * 1e4; best = [x, y]; }
  }
  const [cx, cy] = best;
  let sum = 0;
  for (let y = 0; y < ROOM.h; y++) for (let x = 0; x < ROOM.w; x++) sum += surf[cx + x + (cy + y) * W];
  const z = Math.round(sum / (ROOM.w * ROOM.h));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = x + y * W, d = Math.max(cx - x, x - cx - ROOM.w + 1, cy - y, y - cy - ROOM.h + 1, 0);
    surf[c] = Math.min(z + d, Math.max(z - d, surf[c]));
  }
  return { x: cx, y: cy, z };
}
const onSite = ({ clear: c }, x, y, r = 0) => !!c && x >= c.x - r && y >= c.y - r && x < c.x + ROOM.w + r && y < c.y + ROOM.h + r;
// The sea and the lakes are fought over in the shallows, between sandbars.
function flood(S) {
  const { s, tile, mat, water, flag, surf } = S;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = x + y * W, i = c + surf[c] * L, v = fbm(x * .05, y * .05, s + 21);
    mat[i] = M.sand; flag[i] = F.OUTSIDE | F.SOURCE; tile[i] = T.FLOOR;
    if (v > .56 || onSite(S, x, y)) { flag[i] = F.OUTSIDE; continue; }
    water[i] = v > .4 ? 3 : 7;
  }
}
function lavaPools(S) {
  const { rng, tile, mat, flag, surf } = S;
  for (let k = 0; k < 4; k++) {
    const cx = ri(rng, 12, W - 13), cy = ri(rng, 12, H - 13);
    if (Math.hypot(cx - W / 2, cy - H / 2) < 16 || onSite(S, cx, cy, 5)) continue;
    for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) {
      const d = Math.hypot(x - cx, y - cy), c = x + y * W, i = c + surf[c] * L;
      if (d > 3.4) continue;
      mat[i] = M.basalt; flag[i] &= ~F.GRASS;
      if (d < 2 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => surf[c + dx + dy * W] === surf[c])) tile[i] = T.EMBER;
    }
  }
}
// Straight ways from the middle to each side and corner: no trees, and a ford through any deep water.
const WAYS = [[0, 0], [48, 0], [95, 0], [0, 48], [95, 48], [0, 95], [48, 95], [95, 95]];
function openWays(S) {
  const { tile, water, flag, surf, mat } = S;
  for (const [ex, ey] of WAYS) for (let k = 0; k <= 96; k++) for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) {
    const x = Math.round(48 + (ex - 48) * k / 96) + q, y = Math.round(48 + (ey - 48) * k / 96) + r;
    if (!inside(x, y)) continue;
    const c = x + y * W, i = c + surf[c] * L;
    if (tile[i] === T.TREE || tile[i] === T.EMBER || (tile[i] === T.WALL && flag[i] & F.BUILT)) {
      tile[i] = T.FLOOR; flag[i] &= ~(F.BUILT | F.SMOOTH);
      if (tile[i + L] === T.FLOOR) { tile[i + L] = T.AIR; flag[i + L] = F.OUTSIDE; }
    }
    if (water[i] > 3) water[i] = 3;
    if (D8.some(([dx, dy]) => inside(x + dx, y + dy) && surf[x + dx + (y + dy) * W] > surf[c])) tile[i] = T.RAMP;
    else if (flag[i] & F.SOURCE && !S.B.flood) mat[i] = M.sand;
  }
}
// Huts, and a palisade when the people who live here expect trouble.
function village(S) {
  const { rng, info, tile, mat, flag, surf } = S, v = info.village, wood = M[pick(rng, S.B.wood)], stuff = v.stone ? M.limestone : wood;
  const wall = (x, y) => {
    const c = x + y * W, i = c + surf[c] * L;
    if (!inside(x, y) || flag[i] & F.SOURCE || tile[i] === T.RAMP || tile[i] === T.EMBER) return;
    tile[i] = T.WALL; mat[i] = stuff; flag[i] = F.OUTSIDE | F.BUILT | F.SMOOTH;
    tile[i + L] = T.FLOOR; mat[i + L] = stuff; flag[i + L] = F.CAP | F.OUTSIDE;
  };
  if (v.foe) for (let a = 0; a < 720; a++) {
    const t = a / 720 * Math.PI * 2;
    if (Math.abs(Math.sin(t * 2 + .4)) < .12) continue; // four gaps
    wall(Math.round(48 + Math.cos(t) * 26), Math.round(48 + Math.sin(t) * 26));
  }
  for (let k = 0, n = Math.min(14, 3 + Math.round(v.pop / 12)); k < n; k++) {
    const t = k / n * Math.PI * 2 + .35, r = 11 + (k % 2) * 8, x0 = Math.round(48 + Math.cos(t) * r) - 3, y0 = Math.round(48 + Math.sin(t) * r) - 2, w = ri(rng, 5, 6), h = ri(rng, 4, 5), door = ri(rng, 1, w - 2), top = rnd(rng) < .5;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const rim = !x || !y || x === w - 1 || y === h - 1, gap = x === door && y === (top ? 0 : h - 1);
      if (rim && !gap) { wall(x0 + x, y0 + y); continue; }
      const c = x0 + x + (y0 + y) * W, i = c + surf[c] * L;
      if (tile[i] === T.TREE || tile[i] === T.SHRUB) tile[i] = T.FLOOR;
      flag[i] &= ~F.GRASS;
    }
  }
}
