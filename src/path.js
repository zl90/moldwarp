// Walkability, connectivity and A*.
import { W, H, D, L, N, T } from './data.js';
const DX = [1, -1, 0, 0, 1, -1, 1, -1], DY = [0, 0, 1, -1, 1, 1, -1, -1];

// walk: 0 no, 1 yes, 2 barred door (raiders can batter it)
export function calcWalk(G, i) {
  const t = G.tile[i];
  if (t !== T.FLOOR && t !== T.RAMP && t !== T.STAIR && t !== T.SHRUB) return 0;
  if (G.water[i] >= 5) return 0;
  const b = G.bAt[i]; if (b) { const o = G.buildings.get(b); if (o && o.built) { if (o.type === 'door' && o.locked) return 2; if (o.type === 'gate' && !o.open) return 0; } }
  return 1;
}
// Calls fn(j) for each tile reachable in one step from i. lvl: highest walk value allowed.
const buf = new Int32Array(40);
export function steps(G, i, lvl) {
  let n = 0; const w = G.walk, t = G.tile, x = i % W, y = ((i / W) | 0) % H, z = (i / L) | 0;
  const ok = j => w[j] && w[j] <= lvl;
  for (let k = 0; k < 8; k++) {
    const a = x + DX[k], b = y + DY[k]; if (a < 0 || b < 0 || a >= W || b >= H) continue;
    const j = i + DX[k] + DY[k] * W;
    if (ok(j)) { if (k < 4 || ok(i + DX[k]) || ok(i + DY[k] * W)) buf[n++] = j; }
    if (z < D - 1 && t[i] === T.RAMP && t[i + L] === T.AIR && ok(j + L) && t[j + L] !== T.AIR) buf[n++] = j + L;
    if (z > 0 && t[j - L] === T.RAMP && t[j] === T.AIR && ok(j - L)) buf[n++] = j - L;
  }
  if (t[i] === T.STAIR) { if (z < D - 1 && t[i + L] === T.STAIR && ok(i + L)) buf[n++] = i + L; if (z > 0 && t[i - L] === T.STAIR && ok(i - L)) buf[n++] = i - L; }
  buf[39] = n; return buf;
}
const q = new Int32Array(N);
export function calcComp(G) {
  const c = G.comp; c.fill(0); let id = 0;
  for (let s = 0; s < N; s++) {
    if (c[s] || G.walk[s] !== 1) continue; id++; let h = 0, e = 0; q[e++] = s; c[s] = id;
    while (h < e) { const b = steps(G, q[h++], 1), n = b[39]; for (let k = 0; k < n; k++) if (!c[b[k]]) { c[b[k]] = id; q[e++] = b[k]; } }
  }
  G.compN = id; G.compDirty = false;
}
const g = new Float32Array(N), from = new Int32Array(N), mark = new Uint32Array(N), closed = new Uint32Array(N), goal = new Uint32Array(N); let run = 0;
const hp = new Int32Array(N), hk = new Float32Array(N); let hn = 0;
function push(i, k) { let c = hn++; while (c) { const p = (c - 1) >> 1; if (hk[p] <= k) break; hp[c] = hp[p]; hk[c] = hk[p]; c = p; } hp[c] = i; hk[c] = k; }
function pop() { const r = hp[0]; hn--; if (hn) { const i = hp[hn], k = hk[hn]; let c = 0; for (;;) { let m = 2 * c + 1; if (m >= hn) break; if (m + 1 < hn && hk[m + 1] < hk[m]) m++; if (hk[m] >= k) break; hp[c] = hp[m]; hk[c] = hk[m]; c = m; } hp[c] = i; hk[c] = k; } return r; }
// goals: array of tile indices. Returns array of steps (excluding start), [] if already there, null if none.
export function findPath(G, s, goals, lvl = 1, cap = 40000) {
  run++; hn = 0; let gx = 0, gy = 0, gz = 0, n = 0;
  for (const t of goals) { if (t === s) return []; goal[t] = run; gx = t % W; gy = ((t / W) | 0) % H; gz = (t / L) | 0; n++; }
  if (!n) return null; const slack = n > 1 ? 2 : 0;
  const h = i => Math.max(0, Math.max(Math.abs(i % W - gx), Math.abs(((i / W) | 0) % H - gy), Math.abs(((i / L) | 0) - gz)) - slack);
  g[s] = 0; mark[s] = run; from[s] = -1; push(s, h(s)); let cnt = 0;
  while (hn) {
    const i = pop(); if (closed[i] === run) continue; closed[i] = run;
    if (goal[i] === run) { const p = []; let c = i; while (c !== s) { p.push(c); c = from[c]; } p.reverse(); return p; }
    if (++cnt > cap) return null;
    const b = steps(G, i, lvl), m = b[39], y = ((i / W) | 0);
    for (let k = 0; k < m; k++) {
      const j = b[k]; if (closed[j] === run) continue;
      const diag = j % W !== i % W && ((j / W) | 0) !== y, c = g[i] + (diag ? 1.3 : 1) + (G.walk[j] === 2 ? 12 : 0) + (G.water[j] > 2 ? 3 : 0);
      if (mark[j] !== run || c < g[j]) { mark[j] = run; g[j] = c; from[j] = i; push(j, c + h(j)); }
    }
  }
  return null;
}
export function dist(a, b) { return Math.max(Math.abs(a % W - b % W), Math.abs(((a / W) | 0) % H - ((b / W) | 0) % H)) + 3 * Math.abs(((a / L) | 0) - ((b / L) | 0)); }
export function near8(i, out = []) { const x = i % W, y = ((i / W) | 0) % H; for (let k = 0; k < 8; k++) { const a = x + DX[k], b = y + DY[k]; if (a >= 0 && b >= 0 && a < W && b < H) out.push(i + DX[k] + DY[k] * W); } return out; }
export function near4(i) { const x = i % W, y = ((i / W) | 0) % H, o = []; for (let k = 0; k < 4; k++) { const a = x + DX[k], b = y + DY[k]; if (a >= 0 && b >= 0 && a < W && b < H) o.push(i + DX[k] + DY[k] * W); } return o; }
