// Attacks on forts, on ground of every kind: hordes, war parties of moles, one more war party inside, and attackers who only wait.
// It tells who wins against the strength of the attackers, with a fort and without, so that a fort can be tuned.
//   node scripts/forts.mjs [seed, 4] [battles, 160]
import assert from 'node:assert/strict';
import { makeWorld } from '../test/bot.js';
import { check } from '../test/helpers.js';
import { newField, join } from '../src/sim/field.js';
import { broken } from '../src/sim/posts.js';
import { hordeMen } from '../src/realm/men.js';
import { recruit } from '../src/realm/claim.js';
import { mightOf } from '../src/sim/men.js';
import { pack, unpack, hashOf } from '../src/realm/pack.js';
import { strip, revive } from '../src/sim/core.js';
import { tick } from '../src/sim/sim.js';
import { obey } from '../src/sim/orders.js';
import { makeRng, ri, pick } from '../src/rng.js';
import { useWorld } from '../src/world/dims.js';

const [seed = 4, many = 160] = process.argv.slice(2).map(Number), w = makeWorld(seed, 60, 'small'), rng = makeRng(seed * 31), R = { rng, nid: 1 };
useWorld(w);
const land = Array.from({ length: w.ww * w.wh }, (_, q) => q).filter(q => !(w.siteAt[q] !== undefined && w.sites[w.siteAt[q]].pop > 0));
const kinds = [...new Set(land.map(q => w.biome[q]))].map(b => land.filter(q => w.biome[q] === b));
const guards = () => { const l = Array.from({ length: 6 }, (_, k) => recruit(R, k)); return [{ n: 'Guards', men: l.filter(m => !m.bolts) }, { n: 'Archers', men: l.filter(m => m.bolts), up: 1 }]; };
const moles = (n, m) => Array.from({ length: n }, (_, k) => { const r = recruit(R, k); r.sk = { fight: 1200, sword: 1500, axe: 1500, spear: 1500, shot: 1500, dodge: 700, shield: 700 }; r.arms = r.arms.map(([s, it]) => [s, { ...it }]); if (m) r.arms.push(['mail', { t: 'mail', m }]); return r; });
const might = l => l.reduce((n, r) => n + mightOf(r), 0), sides = { 1: { id: 1, n: 'Reds', col: '#f66', team: 'a', kind: 'player' }, 2: { id: 2, n: 'Blues', col: '#66f', team: 'b', kind: 'player' }, 3: { id: 3, n: 'Greens', col: '#6f6', team: 'b', kind: 'player' } };
const tally = {}, bins = {};
let bad = 0, longest = 0;
function battle(sq, men, kind, fort, more) {
  const G = newField(w, sq, { sides, fight: 1, posts: fort ? { side: 2, l: [['fort', 1, 1], ...(sq % 2 ? [['lodge', 1, 1]] : [])] } : null }), [dx, dy] = pick(rng, [[1, 0], [-1, 0], [0, 1], [0, -1]]), g = guards(), mg = might(g.flatMap(b => b.men));
  join(G, { host: 12, side: 2, dx: 0, dy: 0, inner: 1, ...(fort ? { fort: 1 } : {}), bands: g, mercy: 1 });
  if (more) join(G, { host: 13, side: 3, dx: 0, dy: 0, inner: 1, fort: 1, bands: [{ n: 'Friends', men: more }] });
  join(G, { host: 11, side: 1, dx, dy, bands: [{ n: 'Red band', men }] });
  if (kind === 'waits') obey(G, 'band', { b: 0, k: 'hold' }, 1);
  const over = () => G.deeds.find(d => d.k === 'over');
  let k = 0, twin = null, opened = 0;
  for (; k < 9000 && !over(); k++) { tick(G); if (fort && !opened && broken(G)) opened = k; if (k === 300) twin = revive(unpack(pack(strip(G)))); else if (twin && k < 700) tick(twin); if (twin && k === 699) assert.equal(hashOf(twin), hashOf(G), 'a copy went astray'); }
  assert.ok(over(), 'the battle never ends');
  check(G);
  longest = Math.max(longest, k);
  return { won: over().team === 'a', k, opened, draw: !over().team, r: (fort ? 126 : mg) / might(men), left: G.units.filter(u => u.host === 11 && !u.gone).length };
}
for (let q = 0; q < many; q++) {
  const l = kinds[q % kinds.length], sq = pick(rng, l), kind = ['horde', 'moles', 'moles', 'horde', 'waits', 'friends'][q % 6], n = ri(rng, 3, 16);
  try {
    const make = () => (kind === 'horde' ? hordeMen(rng, () => R.nid++, n, pick(rng, ['rat', 'fox', 'weasel']), q % 5) : moles(n, q % 2 ? 30 : 0)), men = make();
    const a = battle(sq, men, kind, true, kind === 'friends' ? moles(5) : null), t = tally[kind] = tally[kind] || { n: 0, won: 0, draws: 0, ticks: 0, never: 0, open: 0, openTo: 0 };
    t.n++; t.won += a.won ? 1 : 0; t.draws += a.draw ? 1 : 0; t.ticks += a.k; if (a.opened) { t.open += a.opened; t.openTo++; } else t.never++;
    if (kind === 'horde' || kind === 'moles') { const b = battle(sq, men, kind, false), z = Math.min(12, Math.floor(a.r / .2)); const c = bins[z] = bins[z] || { n: 0, fort: 0, field: 0 }; c.n++; c.fort += a.won ? 1 : 0; c.field += b.won ? 1 : 0; }
  } catch (e) { bad++; if (bad < 8) console.log(`FAIL square ${sq} (${w.biome[sq]}), ${n} ${kind}: ${e.stack.split('\n').slice(0, 5).join('\n')}`); }
}
for (const [k, t] of Object.entries(tally)) console.log(`${k}: ${t.n} battles, attackers won ${t.won}, no winner ${t.draws}, ${Math.round(t.ticks / t.n)} ticks on average, gate broken after ${Math.round(t.open / Math.max(1, t.openTo))} ticks, never broken ${t.never}`);
for (const [z, c] of Object.entries(bins)) console.log(`guards / attackers ${(z * .2).toFixed(1)}: ${c.n} attackers, won against a fort ${Math.round(c.fort / c.n * 100)}%, without one ${Math.round(c.field / c.n * 100)}%`);
console.log(`${bad ? 'FAIL' : 'ok  '} ${many} forts, the longest battle took ${longest} ticks, ${bad} faults`);
process.exit(bad ? 1 : 0);
