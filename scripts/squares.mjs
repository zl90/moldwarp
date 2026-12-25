// A battle on every square of a world map, sea and mountain and town included. Each must open, be fought, and end.
//   node scripts/squares.mjs [seed, 4] [every n-th square, 1]
import assert from 'node:assert/strict';
import { makeWorld } from '../test/bot.js';
import { check } from '../test/helpers.js';
import { newField, join } from '../src/sim/field.js';
import { hordeMen } from '../src/realm/men.js';
import { pack, unpack, hashOf } from '../src/realm/pack.js';
import { strip, revive } from '../src/sim/core.js';
import { tick } from '../src/sim/sim.js';
import { makeRng, ri } from '../src/rng.js';
import { useWorld } from '../src/world/dims.js';

const [seed = 4, step = 1] = process.argv.slice(2).map(Number), w = makeWorld(seed, 40, 'pocket'), rng = makeRng(seed), by = {};
useWorld(w);
let bad = 0, id = 1, longest = 0;
for (let sq = 0; sq < w.ww * w.wh; sq += step) {
  const b = w.biome[sq], o = by[b] = by[b] || { n: 0, ticks: 0, draws: 0 };
  try {
    const G = newField(w, sq, { sides: { 1: { id: 1, n: 'Reds', col: '#f66', team: 'a' }, 2: { id: 2, n: 'Blues', col: '#66f', team: 'b' } } }), dir = ri(rng, 0, 3), [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][dir], n = ri(rng, 1, 14);
    join(G, { host: 11, side: 1, dx, dy, bands: [{ n: 'Red band', men: hordeMen(rng, () => id++, n, 'fox', 3) }] });
    join(G, { host: 12, side: 2, dx: -dx, dy: -dy, bands: [{ n: 'Blue band', men: hordeMen(rng, () => id++, ri(rng, 1, 14), 'rat', 3) }] });
    const over = () => G.deeds.find(d => d.k === 'over');
    let k = 0, twin = null;
    for (; k < 9000 && !over(); k++) { tick(G); if (k === 100) twin = revive(unpack(pack(strip(G)))); else if (twin && k < 400) tick(twin); if (twin && k === 399) assert.equal(hashOf(twin), hashOf(G), 'a copy went astray'); }
    assert.ok(over(), 'the battle never ends');
    check(G);
    o.n++; o.ticks += k; if (!over().team) o.draws++; longest = Math.max(longest, k);
  } catch (e) { bad++; if (bad < 8) console.log(`FAIL square ${sq} (${b}): ${e.stack.split('\n').slice(0, 5).join('\n')}`); }
}
for (const [b, o] of Object.entries(by)) console.log(`${bad ? '    ' : 'ok  '} ${b}: ${o.n} battles, ${Math.round(o.ticks / o.n)} ticks on average, ${o.draws} without a winner`);
console.log(`${bad ? 'FAIL' : 'ok  '} ${Object.values(by).reduce((n, o) => n + o.n, 0)} battles, the longest took ${longest} ticks, ${bad} faults`);
process.exit(bad ? 1 : 0);
