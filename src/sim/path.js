// Walkability, connectivity and A*.
import { W, H, D, L, N, T } from '../data.js';
export const DX = [1, -1, 0, 0, 1, -1, 1, -1], DY = [0, 0, 1, -1, 1, 1, -1, -1];
export const X = i => i % W, Y = i => ((i / W) | 0) % H, Z = i => (i / L) | 0;
export const at = (x, y, z) => x + y * W + z * L;

// walk: 0 no, 1 yes, 2 barred (raiders can batter it down)
export function calcWalk(G, i) {
  const t = G.tile[i], id = G.bAt[i], b = id ? G.buildings.get(id) : null, live = b && b.built;
  if (live) {
    if (b.type === 'hatch') return b.locked ? 2 : 1;
    if (b.type === 'drawbridge') return bridgeWalk(b, i);
    if (b.type === 'door' && b.locked) return 2;
    if ((b.type === 'gate' || b.type === 'portcullis') && !b.open) return 0;
    if (b.type === 'well' || b.type === 'pane') return 0;
  }
  if (t !== T.FLOOR && t !== T.RAMP && t !== T.STAIR && t !== T.SHRUB) return 0;
  return G.water[i] >= 5 || G.mag[i] ? 0 : 1;
}
// Lowered, a bridge is a floor. Raised, its first tile is a wall and the rest are gone.
const bridgeWalk = (b, i) => { if (!b.up) return 1; return i === b.tiles[0] ? 0 : 0; };

const buf = new Int32Array(40);
// Fills buf with the tiles one step from i. buf[39] is the count.
export function steps(G, i, lvl) {
  let n = 0;
  const w = G.walk, t = G.tile, x = i % W, y = ((i / W) | 0) % H, z = (i / L) | 0;
  const ok = j => w[j] && w[j] <= lvl;
  for (let k = 0; k < 8; k++) {
    const a = x + DX[k], b = y + DY[k];
    if (a < 0 || b < 0 || a >= W || b >= H) continue;
    const j = i + DX[k] + DY[k] * W;
    if (ok(j) && (k < 4 || ok(i + DX[k]) || ok(i + DY[k] * W))) buf[n++] = j;
    if (z < D - 1 && t[i] === T.RAMP && t[i + L] === T.AIR && !w[i + L] && ok(j + L) && t[j + L] !== T.AIR) buf[n++] = j + L;
    if (z > 0 && t[j - L] === T.RAMP && t[j] === T.AIR && !w[j] && ok(j - L)) buf[n++] = j - L;
  }
  if (z < D - 1 && t[i] === T.STAIR && t[i + L] === T.STAIR && ok(i + L)) buf[n++] = i + L;
  if (z > 0 && t[i] === T.STAIR && t[i - L] === T.STAIR && ok(i - L)) buf[n++] = i - L;
  buf[39] = n;
  return buf;
}
// The tiles a creature can enter with one step, by the same rules as a path. Never squeezes between two corners.
export const oneStep = (G, i, lvl = 1) => { const b = steps(G, i, lvl); return Array.from(b.subarray(0, b[39])); };
const q = new Int32Array(N);
export function calcComp(G) {
  const c = G.comp, w = G.walk, t = G.tile;
  let n = 0, links = 0;
  c.fill(0);
  // Each unbroken row of walkable tiles gets a number. A diagonal step always has a straight way around it, so rows
  // that touch by a side are all that matters on one level.
  for (let i = w.indexOf(1); i >= 0; i = w.indexOf(1, i)) {
    const end = i - i % W + W, back = i % L >= W;
    n++;
    root[n] = n; first[n] = i;
    for (let was = 0; i < end && w[i] === 1; i++) {
      c[i] = n;
      if (t[i] === T.RAMP || t[i] === T.STAIR) q[links++] = i;
      const o = back ? c[i - W] : 0;
      if (o && o !== was) merge(n, o);
      was = o;
    }
  }
  for (let h = 0; h < links; h++) { // ramps and stairs join the levels
    const i = q[h], up = i + L;
    if (up >= N) continue;
    if (t[i] === T.STAIR) { if (t[up] === T.STAIR && w[up] === 1) merge(c[i], c[up]); continue; }
    if (t[up] !== T.AIR || w[up]) continue;
    const x = i % W, y = ((i / W) | 0) % H;
    for (let k = 0; k < 8; k++) {
      const a = x + DX[k], b = y + DY[k], j = up + DX[k] + DY[k] * W;
      if (a >= 0 && b >= 0 && a < W && b < H && w[j] === 1 && t[j] !== T.AIR) merge(c[i], c[j]);
    }
  }
  let id = 0;
  for (let k = 1; k <= n; k++) { // the first row of each region is its root
    const v = name[k] = root[k] === k ? ++id : name[find(k)];
    for (let i = first[k], end = i - i % W + W; i < end && w[i] === 1; i++) c[i] = v;
  }
  G.compN = id; G.compDirty = false;
}
const root = new Int32Array(N + 1), name = new Int32Array(N + 1), first = new Int32Array(N + 1);
function find(k) { while (root[k] !== k) { root[k] = root[root[k]]; k = root[k]; } return k; }
function merge(a, b) { a = find(a); b = find(b); if (a < b) root[b] = a; else root[a] = b; }

// ---- A* with a reusable heap ----
const g = new Float32Array(N), from = new Int32Array(N), mark = new Uint32Array(N), closed = new Uint32Array(N), goal = new Uint32Array(N);
const hp = new Int32Array(N * 2), hk = new Float32Array(N * 2);
let run = 0, hn = 0;
function push(i, k) {
  let c = hn++;
  while (c) { const p = (c - 1) >> 1; if (hk[p] <= k) break; hp[c] = hp[p]; hk[c] = hk[p]; c = p; }
  hp[c] = i; hk[c] = k;
}
function pop() {
  const r = hp[0];
  hn--;
  if (!hn) return r;
  const i = hp[hn], k = hk[hn];
  let c = 0;
  for (;;) {
    let m = 2 * c + 1;
    if (m >= hn) break;
    if (m + 1 < hn && hk[m + 1] < hk[m]) m++;
    if (hk[m] >= k) break;
    hp[c] = hp[m]; hk[c] = hk[m]; c = m;
  }
  hp[c] = i; hk[c] = k;
  return r;
}
// goals: array of tile indices. Returns the steps after s, [] if already there, or null.
export function findPath(G, s, goals, lvl = 1, cap = 60000) {
  run++; hn = 0;
  let gx = 0, gy = 0, gz = 0;
  for (const t of goals) { if (t === s) return []; goal[t] = run; gx = X(t); gy = Y(t); gz = Z(t); }
  if (!goals.length) return null;
  const slack = goals.length > 1 ? 2 : 0;
  const h = i => Math.max(0, Math.max(Math.abs(X(i) - gx), Math.abs(Y(i) - gy), Math.abs(Z(i) - gz)) - slack);
  g[s] = 0; mark[s] = run; from[s] = -1;
  push(s, h(s));
  let count = 0;
  while (hn) {
    const i = pop();
    if (closed[i] === run) continue;
    closed[i] = run;
    if (goal[i] === run) {
      const p = [];
      for (let c = i; c !== s; c = from[c]) p.push(c);
      return p.reverse();
    }
    if (++count > cap || hn > N) return null;
    const b = steps(G, i, lvl), m = b[39];
    for (let k = 0; k < m; k++) {
      const j = b[k];
      if (closed[j] === run) continue;
      const diag = X(j) !== X(i) && Y(j) !== Y(i);
      let c = g[i] + (diag ? 1.3 : 1);
      if (G.walk[j] === 2) c += 12;
      if (G.water[j] > 2) c += 3;
      if (mark[j] !== run || c < g[j]) { mark[j] = run; g[j] = c; from[j] = i; push(j, c + h(j)); }
    }
  }
  return null;
}
export const dist = (a, b) => Math.max(Math.abs(X(a) - X(b)), Math.abs(Y(a) - Y(b))) + 3 * Math.abs(Z(a) - Z(b));
export function near8(i, out = []) {
  const x = X(i), y = Y(i);
  for (let k = 0; k < 8; k++) { const a = x + DX[k], b = y + DY[k]; if (a >= 0 && b >= 0 && a < W && b < H) out.push(i + DX[k] + DY[k] * W); }
  return out;
}
export function near4(i) {
  const x = X(i), y = Y(i), o = [];
  for (let k = 0; k < 4; k++) { const a = x + DX[k], b = y + DY[k]; if (a >= 0 && b >= 0 && a < W && b < H) o.push(i + DX[k] + DY[k] * W); }
  return o;
}
// How far a shot flies. Height counts for less than it does on foot.
export const range = (a, b) => Math.max(Math.abs(X(a) - X(b)), Math.abs(Y(a) - Y(b))) + Math.abs(Z(a) - Z(b));
function blocks(G, i) {
  const t = G.tile[i];
  if (t === T.WALL || t === T.TREE || t === T.FUNGUS || G.walk[i] === 2) return true;
  const o = G.bAt[i] ? G.buildings.get(G.bAt[i]) : null;
  return !!(o && o.built && (o.type === 'pane' || (o.type === 'gate' && !o.open)));
}
// Straight line of sight. Walls, shut doors and glass block it, and battlements and arrow slits do not.
// Between levels the line leaves the higher end flat and comes down through open air.
export function sees(G, a, b) {
  if (Z(a) < Z(b)) return sees(G, b, a);
  let x = X(a), y = Y(a), z = Z(a);
  const x1 = X(b), y1 = Y(b), drop = z - Z(b), low = Z(b), n = Math.max(Math.abs(x1 - x), Math.abs(y1 - y)), sx = (x1 - x) / (n || 1), sy = (y1 - y) / (n || 1);
  if (drop > 6 || (drop && !n)) return false;
  for (let k = 1; k <= n; k++) {
    x += sx; y += sy;
    const last = k === n, to = last ? low : low + Math.max(1, Math.ceil(drop * (1 - k / n))), c = Math.round(x) + Math.round(y) * W;
    if (!drop) { if (!last && blocks(G, c + z * L)) return false; continue; }
    if (blocks(G, c + z * L)) return false;
    while (z > to) { if (G.tile[c + z * L] !== T.AIR || G.walk[c + z * L]) return false; z--; if (!last && blocks(G, c + z * L)) return false; }
  }
  return true;
}
