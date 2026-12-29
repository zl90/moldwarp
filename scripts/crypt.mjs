// Plays the crypt on several maps: how long six vigils take, and what the risen dead change in a raid.
// Use: node scripts/crypt.mjs [maps]
import { TPD } from '../src/data.js';
import { xpFor } from '../src/data/skills.js';
import * as C from '../src/sim/core.js';
import { addFolk } from '../src/sim/units.js';
import { addZone } from '../src/sim/zones.js';
import { die } from '../src/sim/combat.js';
import { raid } from '../src/sim/foes.js';
import { LANTERNS, restersOf, guardsOf } from '../src/sim/crypt.js';
import { encode, decode } from '../src/store.js';
import { game, run, rect, yard, build, give, check } from '../test/helpers.js';

const MAPS = +process.argv[2] || 6, FOES = [4, 8];
const copy = G => C.revive(decode(encode(C.strip(G))));
const feed = G => { if (C.ofType(G, 'meal').size < 40 || !C.ofType(G, 'meal').size) give(G, 'meal', 'granite', 40); if ((C.ofType(G, 'drink').size || 0) < 30) give(G, 'drink', 'granite', 40); };
const total = {};
for (let seed = 1; seed <= MAPS; seed++) {
  const G = game(seed), y = yard(G), x = y.x0 + 8, r = y.y0 + 5;
  for (let k = 0; k < 10; k++) addFolk(G, G.start, {});
  for (let k = 0; k < 4; k++) build(G, 'coffin', x + k * 2, r, y.z);
  const z = addZone(G, 'crypt', rect(x - 1, r - 1, x + 8, r + 2), y.z), l = C.folk(G).slice(0, 4);
  l.forEach((u, k) => { u.sk.fight = u.sk.axe = xpFor(3 + k); die(G, u, 'was old'); });
  let t = 0, laid = 0;
  while (z.lit !== LANTERNS && t < 60 * TPD) { feed(G); run(G, 60); t += 60; if (!laid && restersOf(G, z).length === 4) laid = t; }
  check(G);
  console.log(`map ${seed}: ${C.folk(G).length} moles, all four buried after ${(laid / TPD).toFixed(1)} days, ${z.lit || 0} lanterns after ${(t / TPD).toFixed(1)} days, ${guardsOf(G, z)} can rise`);
  for (const n of FOES) for (const wake of [0, 1]) {
    const B = copy(G), q = B.zones.find(o => o.type === 'crypt'), was = C.folk(B).length;
    if (!wake) q.still = 1;
    raid(B, n);
    const came = B.units.filter(u => u.raid && !u.gone).length;
    let k = 0;
    for (; k < 6 * TPD && B.raid; k += 20) run(B, 20);
    const lost = was - C.folk(B).length, key = `${n} ${wake ? 'with' : 'without'}`, sum = total[key] ||= { lost: 0, came: 0, days: 0 };
    sum.lost += lost; sum.came += came; sum.days += k / TPD;
    run(B, 60);
    if (B.units.some(u => u.shade && !u.gone)) throw new Error('a guardian stayed');
    check(B);
  }
}
for (const [k, s] of Object.entries(total)) console.log(`force ${k} the dead: ${(s.came / MAPS).toFixed(1)} raiders, ${(s.lost / MAPS).toFixed(1)} moles lost, ${(s.days / MAPS).toFixed(1)} days`);
