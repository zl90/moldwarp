// How many burrows can one server carry? It fills a realm with burrows that are all awake and busy, and measures each step.
// A step takes a tenth of a second at the common speed, so a mean of 100 ms is the very end of what one core can do.
//   node scripts/load.mjs [numbers of burrows, 10,25,50] [steps to measure, 600]
import zlib from 'node:zlib';
import { player, enter, begin, arm, turn, settle } from '../test/realm-kit.js';
import { makeRealm } from '../src/realm/make.js';
import { Core } from '../src/realm/core.js';
import { siteInfo } from '../src/world/site.js';
import { playersOf, livingLords, siteOn } from '../src/realm/state.js';
import { apart } from '../src/realm/map.js';

const sizes = (process.argv[2] || '10,25,50').split(',').map(Number), steps = Number(process.argv[3]) || 600;
const { world, R } = makeRealm({ id: 'load', name: 'Load', seed: 41207, rules: { size: 'small', years: 60, cap: 500 } });
let saved = 0;
const C = new Core(R, world, { save(k, b) { saved += b.length; }, load: () => null, drop() {}, zip: b => zlib.gzipSync(b, { level: 2 }), log: t => console.log('fault', t.slice(0, 300)) });
const taken = new Set();
function place() { // the server lets nobody settle too near to somebody else
  for (let i = 0; i < world.ww * world.wh; i++) {
    if (taken.has(i)) continue;
    taken.add(i);
    const s = siteInfo(world, i % world.ww, Math.floor(i / world.ww));
    if (s.ok && !siteOn(R, world, i) && !playersOf(R).some(q => apart(world, q.seat, i) < 3) && !livingLords(R).some(q => apart(world, q.seat, i) < 4)) return i;
  }
  throw new Error('there is no room left in this world');
}
let sent = 0;
for (const n of sizes) {
  while (playersOf(R).length < n) {
    const l = await player(C, `Burrow ${playersOf(R).length}`, place());
    arm(C, l.side, 8);
    await enter(C, l); begin(l); await turn(C, [l], 4); l.leave();
    l.hear = m => { sent += JSON.stringify(m).length; };
  }
  await settle();
  for (let k = 0; k < 300; k++) C.step(); // the work begins
  const all = [];
  sent = 0; saved = 0;
  for (let k = 0; k < steps; k++) { const t = performance.now(); C.step(); all.push(performance.now() - t); }
  await settle();
  all.sort((a, b) => a - b);
  const mean = all.reduce((a, b) => a + b, 0) / steps, folk = playersOf(R).reduce((a, s) => a + s.folk, 0), at = q => all[Math.floor(all.length * q)].toFixed(1);
  console.log(`${n} burrows awake, ${folk} folk: mean ${mean.toFixed(1)} ms a step, half under ${at(.5)}, 99 of 100 under ${at(.99)}, longest ${all[all.length - 1].toFixed(0)}. Memory ${Math.round(process.memoryUsage().rss / 1048576)} MB, map messages ${(sent / n / (steps / 10) / 1024).toFixed(1)} KB a second for each player, saves ${(saved / 1048576 / (steps / 10)).toFixed(2)} MB a second.`);
}
process.exit(0);
