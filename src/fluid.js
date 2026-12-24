// Simple cellular water: falls, levels out, springs refill.
import { T, F, L, D, N } from './data.js';
import { rnd } from './rng.js';
import { near4 } from './path.js';
import { refreshWalk } from './core.js';
const open = (G, i) => { const t = G.tile[i]; if (t === T.WALL || t === T.TREE || t === T.FUNGUS || t === T.EMBER) return false; const b = G.bAt[i]; if (b) { const o = G.buildings.get(b); if (o && o.built && ((o.type === 'gate' && !o.open) || (o.type === 'door' && o.locked))) return false; } return true; };
export function fluidTick(G) {
  if (!G.active.size) return; const w = G.water, next = new Set(); let budget = 1500;
  const ch = (i) => { next.add(i); for (const j of near4(i)) if (w[j]) next.add(j); if (i + L < N && w[i + L]) next.add(i + L); if ((w[i] >= 5) === (G.walk[i] > 0)) refreshWalk(G, i); if (w[i] && G.tile[i] === T.FLOOR) G.flag[i] = (G.flag[i] | F.MUD) & ~F.BLOOD; };
  for (const i of G.active) {
    if (budget-- < 0) { next.add(i); continue; } let v = w[i]; if (!v) continue; const src = G.flag[i] & F.SOURCE;
    const b = i - L;
    if (b >= 0 && open(G, b) && w[b] < 7 && (G.tile[i] === T.AIR || (G.tile[i] === T.STAIR && G.tile[b] === T.STAIR))) { const m = Math.min(v, 7 - w[b]); w[b] += m; if (!src) w[i] -= m; ch(i); ch(b); continue; }
    if (b >= 0 && G.tile[b] === T.EMBER && G.tile[i] === T.AIR) { w[i] = 0; ch(i); continue; }
    if (v === 1) { if (rnd(G.rng) < .02) { w[i] = 0; ch(i); } else next.add(i); continue; }
    const x = near4(i); let moved = false; const o = (rnd(G.rng) * 4) | 0;
    for (let k = 0; k < x.length; k++) { const j = x[(k + o) % x.length]; if (!open(G, j) || w[j] >= w[i] - 1 || (G.flag[j] & F.SOURCE)) continue; const m = Math.max(1, (w[i] - w[j]) >> 2); w[j] += m; if (!src) w[i] -= m; moved = true; ch(j); if (w[i] < 2) break; }
    if (moved) ch(i);
  }
  G.active = next;
}
