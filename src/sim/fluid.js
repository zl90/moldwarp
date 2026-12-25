// Cellular fluids. Water and emberflow fall, level out and meet as emberglass. Springs refill, wet stone seeps.
import { T, F, L, N, M, MATS } from '../data.js';
import { rnd } from '../rng.js';
import { near4 } from './path.js';
import { refreshWalk, setTile, fx, itemsOn, delItem, wake } from './core.js';

function open(G, i) {
  const t = G.tile[i];
  if (t === T.WALL || t === T.TREE || t === T.FUNGUS || t === T.EMBER) return false;
  const b = G.bAt[i] ? G.buildings.get(G.bAt[i]) : null;
  if (!b || !b.built) return true;
  if (b.type === 'gate') return b.open;
  if (b.type === 'pane') return false;
  if (b.type === 'door') return !b.locked;
  if (b.type === 'drawbridge' && b.up) return i !== b.tiles[0];
  return true;
}
// Can fluid fall from i to the tile below?
function falls(G, i) {
  const t = G.tile[i], b = i - L;
  if (b < 0 || !open(G, b)) return false;
  if (t === T.STAIR) return G.tile[b] === T.STAIR;
  if (t !== T.AIR) return false;
  const o = G.bAt[i] ? G.buildings.get(G.bAt[i]) : null;
  return !(o && o.built && o.type === 'hatch' && o.locked);
}
function meet(G, i) { // water and emberflow together
  G.water[i] = 0; G.mag[i] = 0;
  setTile(G, i, T.WALL, M.emberglass);
  fx(G, i, '≈', '#ffffff', 14);
}
// A spring pushes through full tiles on its own level, and tops up the nearest one with room.
// This is what fills a long moat to the brim.
function press(G, w, i, opt, changed) {
  const seen = new Set([i]), q = [i];
  let n = 4;
  for (let k = 0; k < q.length && k < 600; k++) for (const j of near4(q[k])) {
    if (seen.has(j) || !open(G, j) || opt.source(G, j) || G.tile[j] === T.AIR) continue;
    seen.add(j);
    if (w[j] === 7) { q.push(j); continue; }
    w[j]++;
    changed(j);
    if (!--n) return true;
  }
  return n < 4;
}
function run(G, w, other, set, opt) {
  const next = new Set();
  let budget = opt.budget, pushes = 4;
  const changed = i => {
    next.add(i);
    for (const j of near4(i)) if (w[j]) next.add(j);
    if (i + L < N && w[i + L]) next.add(i + L);
    refreshWalk(G, i);
    G.redraw = true;
    if (!w[i]) return;
    if (other[i]) { meet(G, i); return; }
    if (opt.magma) scorch(G, i);
    else if (G.tile[i] === T.FLOOR) G.flag[i] = (G.flag[i] | F.MUD) & ~F.BLOOD;
  };
  for (const i of set) {
    if (budget-- < 0) { next.add(i); continue; }
    const src = opt.source(G, i), v = src ? 7 : w[i];
    if (!v || (!src && !open(G, i))) continue;
    if (falls(G, i) || (src && opt.magma && i >= L && G.tile[i - L] === T.AIR)) {
      const b = i - L, m = Math.min(v, 7 - w[b]);
      if (m > 0) { w[b] += m; if (!src) w[i] -= m; changed(i); changed(b); continue; }
    }
    if (v === 1 && !src) { if (rnd(G.rng) < opt.dry) { w[i] = 0; changed(i); } else next.add(i); continue; }
    const x = near4(i), o = (rnd(G.rng) * 4) | 0;
    let left = v, moved = false;
    for (let k = 0; k < x.length; k++) {
      const j = x[(k + o) % x.length];
      if (!open(G, j) || w[j] >= left - 1 || opt.source(G, j)) continue;
      const m = Math.max(1, (left - w[j]) >> 2);
      w[j] += m;
      if (!src) { w[i] -= m; left -= m; }
      moved = true;
      changed(j);
      if (left < 2) break;
    }
    if (moved) changed(i);
    else if (src) { if (!pushes) next.add(i); else if (press(G, w, i, opt, changed)) { next.add(i); pushes--; } }
  }
  return next;
}
function scorch(G, i) {
  for (const it of itemsOn(G, i)) if (!['stone', 'metal'].includes(MATS[it.m].k) || !it.m) delItem(G, it);
  if (G.tile[i] === T.SHRUB) setTile(G, i, T.FLOOR);
  G.flag[i] &= ~(F.GRASS | F.MUD);
}
const WATER = { budget: 1600, dry: .02, magma: false, source: (G, i) => G.flag[i] & F.SOURCE };
const MAGMA = { budget: 500, dry: .002, magma: true, source: (G, i) => G.tile[i] === T.EMBER };
export function fluidTick(G) {
  if (G.active.size && G.tick % 3 === 0) G.active = run(G, G.water, G.mag, G.active, WATER);
  if (G.activeM.size && G.tick % 9 === 0) G.activeM = run(G, G.mag, G.water, G.activeM, MAGMA);
  if (G.tick % 45 === 0 && G.seeps.length) seep(G);
}
// Wet stone weeps into any space opened beside it.
function seep(G) {
  G.seeps = G.seeps.filter(i => {
    if (G.tile[i] === T.WALL || !near4(i).some(j => G.tile[j] === T.WALL && G.flag[j] & F.AQUIFER && !(G.flag[j] & F.SMOOTH))) return false;
    if (G.water[i] < 4) { G.water[i]++; wake(G, i); refreshWalk(G, i); }
    return true;
  });
}
export { open as fluidOpen };
