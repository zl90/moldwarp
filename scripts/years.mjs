// Long games of one burrow, without a server: a scripted player builds and trades, somebody else gives odd orders in between, and enemies come.
// Now and then the game is saved and opened again. The opened copy must go on exactly like the one that was never put away.
//   node scripts/years.mjs [first seed, 1] [number of seeds, 4] [years, 12] [odd orders per day, 6]
import assert from 'node:assert/strict';
import { start, Bot } from '../test/bot.js';
import { check } from '../test/helpers.js';
import { oddOrder, stare, makeRng } from '../test/realm-kit.js';
import { TPD } from '../src/data.js';
import { tick } from '../src/sim/sim.js';
import { strip, revive, folk } from '../src/sim/core.js';
import { carryOut } from '../src/sim/orders.js';
import { pack, unpack, hashOf } from '../src/realm/pack.js';
import { ri, rnd } from '../src/rng.js';

const [first = 1, many = 4, years = 12, odd = 6] = process.argv.slice(2).map(Number);
let bad = 0;
for (let seed = first; seed < first + many; seed++) {
  let G, last = '', worst = 0;
  const t0 = performance.now();
  try {
    G = start(seed, seed % 2 ? 'balanced' : 'wardens');
    const rng = makeRng(seed * 104729), bot = new Bot(G), days = years * 28;
    for (let d = 0; d < days && !G.over; d++) {
      bot.step();
      const twin = d % 40 === 39 ? revive(unpack(pack(strip(G)))) : null;
      if (twin) { const again = revive(unpack(pack(strip(G)))); bot.G = G = again; }
      const when = new Set(Array.from({ length: odd }, () => ri(rng, 0, TPD - 1)));
      for (let k = 0; k < TPD && !G.over; k++) {
        if (when.has(k)) { const [n, a] = oddOrder(rng, G); last = `${n} ${JSON.stringify(a).slice(0, 200)}`; const b = structuredClone(a); carryOut(G, n, a, 1); if (twin) carryOut(twin, n, b, 1); if (rnd(rng) < .2) stare(G, rng); }
        const a = performance.now();
        tick(G);
        worst = Math.max(worst, performance.now() - a);
        if (twin) { tick(twin); if (k % 60 === 0) assert.equal(hashOf(twin), hashOf(G), 'two copies of one save went apart'); }
      }
      if (d % 5 === 0) check(G);
    }
    check(G);
    console.log(`ok   seed ${seed}: day ${Math.floor(G.tick / TPD)}, ${folk(G).length} folk, ${G.dead.length} dead, ${G.items.size} things, wealth ${G.wealth}${G.over ? `, over: ${JSON.stringify(G.over).slice(0, 60)}` : ''}, ${((performance.now() - t0) / G.tick).toFixed(2)} ms a tick, longest ${worst.toFixed(0)} ms, save ${(pack(strip(G)).length / 1e6).toFixed(1)} MB`);
  } catch (e) { bad++; console.log(`FAIL seed ${seed}, day ${G ? Math.floor(G.tick / TPD) : 0}, last order ${last}: ${e.stack.split('\n').slice(0, 8).join('\n')}`); }
}
process.exit(bad ? 1 : 0);
