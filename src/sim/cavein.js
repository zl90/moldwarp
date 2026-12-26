// Cave-ins. Any block of the world cut loose from its surroundings falls.
import { T, F, L, N, W, H, MATS } from '../data.js';
import { X, Y, near4 } from './path.js';
import { setTile, say, fx, addItem, sound, itemsOn, delItem, sky } from './core.js';
import { removeBuilding } from './build.js';
const solid = t => t !== T.AIR;
const carries = t => t === T.WALL || t === T.STAIR || t === T.FORT;
const LIMIT = 1400;

function linked(G, i, f) {
  for (const j of near4(i)) if (solid(G.tile[j])) f(j);
  if (i + L < N && carries(G.tile[i]) && solid(G.tile[i + L])) f(i + L);
  if (i >= L && carries(G.tile[i - L])) f(i - L);
}
const anchored = i => i < L || X(i) === 0 || Y(i) === 0 || X(i) === W - 1 || Y(i) === H - 1;

// Call after tile i stops holding things up. hurt(G, unit, force) is passed in to avoid an import loop.
export function settle(G, i, crush) {
  const starts = near4(i);
  if (i + L < N) starts.push(i + L, ...near4(i + L)); // the top of a wall may be gone already, with a floor still beside it
  const ok = new Set();
  let fell = 0;
  for (const s of starts) {
    if (!solid(G.tile[s]) || ok.has(s)) continue;
    const seen = new Set([s]), st = [s];
    let held = false;
    while (st.length) {
      const c = st.pop();
      if (anchored(c) || seen.size > LIMIT || ok.has(c)) { held = true; break; }
      linked(G, c, j => { if (!seen.has(j)) { seen.add(j); st.push(j); } });
    }
    if (held) { for (const c of seen) ok.add(c); continue; }
    fell += collapse(G, seen, crush);
  }
  if (fell) { say(G, `Part of the burrow collapsed, because nothing held it up! Tiles that fell: ${fell}.`, 2, i); sound(G, 'gate'); }
}
function collapse(G, set, crush) {
  const L0 = [...set].sort((a, b) => a - b);
  for (const c of L0) {
    const t = G.tile[c], m = G.mat[c], wall = t === T.WALL, cap = G.flag[c] & F.CAP, b = G.bAt[c] && G.buildings.get(G.bAt[c]);
    if (b) removeBuilding(G, b, true);
    setTile(G, c, T.AIR);
    let to = c;
    while (to >= L && G.tile[to] === T.AIR) to -= L;
    fx(G, to, '▒', '#c0b0a0', 20);
    for (const u of G.units) if (!u.gone && (u.i === to || u.i === c)) crush(G, u, wall ? 30 : 12);
    if (wall && c - to >= L && G.tile[to] !== T.WALL && G.tile[to] !== T.EMBER) {
      for (const it of itemsOn(G, to)) if (it.t !== 'relic') delItem(G, it);
      setTile(G, to, T.WALL, m);
    } else if (MATS[m].k === 'stone' && !cap) addItem(G, 'boulder', m, to);
    G.flag[c] &= ~F.BUILT;
    sky(G, c);
  }
  G.compDirty = true;
  return L0.length;
}
