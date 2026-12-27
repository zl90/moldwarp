// Battle in the open. Every square of the world map has its own ground, and hosts that meet there fight on it, blow by blow.
import { TPD, L, W, H, ITEMS, M } from '../data.js';
import { makeRng } from '../rng.js';
import { genSite } from './site.js';
import { blank, initRuntime, sound } from './core.js';
import { spawnWild } from './foes.js';
import { WILD, arrive, teamOf, standing, menIn, tidyBands } from './host.js';
import { deed } from './men.js';
import { raisePost, gateOut, isUp, bar, broken } from './posts.js';
import { siteInfo } from '../world/site.js';
import { PEOPLES } from '../world/peoples.js';
import { BIOMES } from '../data/biomes.js';
import { useWorld, WW } from '../world/dims.js';

export const LONGEST = TPD * 8; // a battle that nobody wins ends by itself
// What the ground of a square is like. The same square always has the same ground.
export function fieldInfo(w, sq) {
  useWorld(w);
  const o = siteInfo(w, sq % WW, Math.floor(sq / WW)), B = BIOMES[o.biome], s = w.siteAt[sq] === undefined ? null : w.sites[w.siteAt[sq]];
  const c = s && w.civs[s.civ], village = s && !s.player && s.pop > 0 ? { pop: s.pop, foe: c && PEOPLES[c.p].foe ? 1 : 0, stone: c && ['badger', 'mole'].includes(c.p) ? 1 : 0 } : null;
  return { ...o, field: 1, brook: !!o.river || !!B.wet, traders: [], village, aquifer: false };
}
// o.posts: what the owner of the land built here, as { side, l: [[kind, done, of]] }.
export function newField(world, sq, o = {}) {
  const info = fieldInfo(world, sq), { clear, ...g } = genSite(info), wood = BIOMES[info.biome].wood;
  const G = blank({
    id: o.id || `f${sq}`, name: info.region, world, site: info, biome: info.biome, home: -1, y0: world.year, ...g, tick: Math.floor(TPD * .4) + (o.season || 0) * 7 * TPD, rng: makeRng((o.seed || info.seed) ^ 4242),
    field: { sq, t0: 0, quiet: 0, over: null, fight: 0, clear, wood: M[wood && wood[0]] || M.oak }, realm: o.realm || { id: 'field', side: 0, team: '' }, sides: o.sides || {},
  });
  G.field.t0 = G.tick;
  initRuntime(G);
  if (o.posts && clear) {
    for (const [k, d, n] of o.posts.l) raisePost(G, k, d, n);
    G.field.owner = o.posts.side;
    if (isUp(G, 'fort') && o.fight) bar(G);
  }
  G.start = G.field.up && G.field.up.fort !== undefined ? gateOut(G) : middle(G);
  if (!info.village) for (let k = 0; k < 3; k++) spawnWild(G);
  return G;
}
function middle(G) {
  let best = -1, bd = 1e9;
  for (let k = 0; k < W * H; k++) {
    const i = k + G.surf[k] * L, d = Math.abs(k % W - 48) + Math.abs(Math.floor(k / W) - 48);
    if (d < bd && G.walk[i] === 1) { bd = d; best = i; }
  }
  return best;
}
export function fieldTick(G, unitTick) {
  const t = ++G.tick;
  if (G.fx.length && t % 4 === 0) G.fx = G.fx.filter(f => t - f.t < f.life);
  if (G.shots.length && t % 4 === 0) G.shots = G.shots.filter(s => t - s.t < s.n);
  if (G.units.some(u => u.gone)) { for (const u of G.units) if (u.gone) G.unitById.delete(u.id); G.units = G.units.filter(u => !u.gone); }
  for (const u of G.units.slice()) if (!u.gone) unitTick(G, u, t);
  if (t % 10 === 0) { tidyBands(G); watch(G); }
}
export function forces(G) { // the fighters still on their feet, by team
  const m = {};
  for (const u of G.units) if (u.host && standing(G, u)) { const k = teamOf(G, u); m[k] = (m[k] || 0) + 1; }
  return m;
}
function watch(G) {
  const f = G.field;
  if (!f.fight || f.over) return;
  const m = forces(G), l = Object.keys(m), own = isUp(G, 'fort') && G.sides[f.owner] ? G.sides[f.owner].team : '';
  if (own && !f.open && broken(G)) { f.open = 1; for (const b of G.bands) if (b.order.fort === 1) b.order = { k: 'hold', at: b.order.at }; } // the gate is down, so those behind it fight whoever comes through. The archers stay on the wall
  f.quiet = l.length < 2 ? f.quiet + 10 : 0;
  if (f.quiet >= 60 && f.more > 0 && l.length && l[0] !== WILD) { // another wave comes before anybody has won
    f.more--; f.quiet = -400;
    deed(G, { k: 'wave' });
    return;
  }
  if (f.quiet >= 60) { settle(G, l[0] || ''); return; }
  if (G.tick - f.t0 < LONGEST) return;
  if (own && m[own]) { settle(G, own); return; } // the walls held
  const best = l.sort((a, b) => m[b] - m[a])[0];
  settle(G, m[best] > (m[l[1]] || 0) * 1.25 ? best : '');
}
function settle(G, team) {
  G.field.over = { team, t: G.tick };
  const loot = [...G.items.values()].filter(it => it.i >= 0 && ITEMS[it.t].cat === 'gear').slice(0, 60).map(it => ({ t: it.t, m: it.m, q: it.q, ...(it.name ? { name: it.name } : {}), ...(it.hero ? { hero: it.hero } : {}) }));
  deed(G, { k: 'over', team, loot });
}
export function join(G, a) { // a host walks onto the field
  arrive(G, a);
  if (a.more) G.field.more = a.more;
  if (a.mercy) G.field.mercy = 1;
  const teams = new Set(G.bands.filter(b => menIn(G, b).length).map(b => (G.sides[b.side] ? G.sides[b.side].team : 'wild')));
  if (teams.size > 1 && !G.field.fight) { G.field.fight = 1; G.field.t0 = G.tick; }
}
export function raise(G, { k, d, n }) { // the work goes on while somebody looks
  if (!G.field || !G.field.clear) return;
  raisePost(G, k, d, n);
  if (!isUp(G, k)) return;
  for (const b of G.bands) if (b.order.k === 'build' && b.order.w === k) b.order = { k: 'hold' };
  sound(G, 'bell');
}
