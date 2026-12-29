// The crypt: burials, vigils, lessons, and the dead who rise when raiders come.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TPD, W, L, T, F, M } from '../src/data.js';
import { xpFor } from '../src/data/skills.js';
import * as C from '../src/sim/core.js';
import { addZone } from '../src/sim/zones.js';
import { die } from '../src/sim/combat.js';
import { raid } from '../src/sim/foes.js';
import { obey } from '../src/sim/orders.js';
import { LANTERNS, restersOf, rise, whyAsleep, cryptDay, guardsOf } from '../src/sim/crypt.js';
import { encode, decode } from '../src/store.js';
import { game, run, rect, yard, build, comfort, check } from './helpers.js';

const live = (G, n) => { for (let k = 0; k < n; k += 20) { comfort(G); run(G, 20); } };
const set = (graves = 2) => {
  const G = game(), y = yard(G), x = y.x0 + 8, r = y.y0 + 5;
  build(G, 'coffin', x + 12, r, y.z); // a coffin elsewhere, which is older
  for (let k = 0; k < graves; k++) build(G, 'coffin', x + k * 2, r, y.z);
  return { G, y, z: addZone(G, 'crypt', rect(x - 1, r - 1, x + 6, r + 2), y.z) };
};
const bury = (G, z, n) => { for (let k = 0; k < 6000 && restersOf(G, z).length < n; k += 100) live(G, 100); assert.equal(restersOf(G, z).length, n, 'the dead do not lie in the crypt'); };

test('the dead go to the crypt first, and vigils light lanterns, ease grief and teach', () => {
  const { G, z } = set(1), [d, pal] = C.folk(G), here = C.folk(G);
  assert.ok(z.n);
  d.sk.stone = xpFor(9) + 5; pal.fr.push(d.id); for (const u of C.folk(G)) if (u !== d) u.sk.stone = 0;
  die(G, d, 'was old');
  bury(G, z, 1);
  assert.deepEqual(restersOf(G, z)[0].d.knew, ['stone', xpFor(9) + 5]);
  const before = pal.th.find(t => t.k === `death${d.id}`).v;
  assert.ok(before < 0);
  z.lit = 0; for (const u of C.folk(G)) if (u !== pal) u.th = u.th.filter(t => t.k !== `death${d.id}`);
  cryptDay(G); assert.ok(pal.vigil, 'the friend does not go first');
  for (let k = 0; k < 900 && !z.lit; k += 20) live(G, 20);
  assert.equal(z.lit, 1); assert.ok(pal.sk.stone > 100, `learned ${pal.sk.stone}`);
  assert.ok(pal.th.find(t => t.k === `death${d.id}`).v > before);
  live(G, TPD * 12);
  assert.equal(z.lit, LANTERNS); 
  for (const u of here) if (u !== d) assert.ok((u.sk.stone || 0) <= xpFor(9) + 5, `${u.n || u.name} ${u.sk.stone}`);
  check(G); check(C.revive(decode(encode(C.strip(G)))));
});
test('the dead rise once all lanterns burn and raiders come, and then they are gone', () => {
  const { G, z } = set(3), l = C.folk(G).slice(0, 2), n = C.folk(G).length;
  l[0].sk.fight = l[0].sk.axe = xpFor(7);
  for (const u of l) die(G, u, 'was old');
  bury(G, z, 2);
  assert.equal(guardsOf(G, z), 2);
  assert.ok(whyAsleep(G, z)); assert.equal(rise(G, z), false);
  z.lit = LANTERNS; z.still = 1;
  raid(G, 3); live(G, 40);
  assert.ok(!G.units.some(u => u.shade), 'they rose without a call');
  const items = [...G.items.values()].filter(i => i.t !== 'corpse').length, deaths = G.stats.deaths;
  assert.equal(obey(G, 'zwake', { z: z.id }), true);
  const up = G.units.filter(u => u.shade);
  assert.equal(up.length, 2); assert.equal(z.lit, 0); assert.equal(C.folk(G).length, n - 2);
  assert.ok(up.some(u => u.lvl >= 7));
  die(G, up[0], 'was struck down'); // a guardian leaves no body, no goods and no new death
  assert.equal(G.stats.deaths, deaths); assert.equal([...G.items.values()].filter(i => i.t !== 'corpse').length, items + 2);
  const foes = G.units.filter(u => u.raid && !u.gone);
  assert.ok(foes.length);
  for (let k = 0; k < 4000 && G.raid; k += 20) live(G, 20);
  live(G, 60);
  assert.equal(G.raid, null); assert.ok(!G.units.some(u => u.shade && !u.gone), 'a guardian stayed after the raid');
  check(G);
});
test('a finer crypt wakes more of the dead', () => {
  const { G, z } = set(4), l = C.folk(G).slice(0, 4);
  for (const u of l) die(G, u, 'was old');
  bury(G, z, 4);
  assert.equal(guardsOf(G, z), 2);
  const { b } = restersOf(G, z)[0], x0 = C.X(b.tiles[0]) - 1, y0 = C.Y(b.tiles[0]) - 1, h = C.Z(b.tiles[0]);
  for (let y = y0 - 1; y <= y0 + 4; y++) for (let x = x0 - 1; x <= x0 + 11; x++) { // rock walls and carved floors, with a roof
    const i = x + y * W + h * L, edge = y === y0 - 1 || y === y0 + 4 || x === x0 - 1 || x === x0 + 11;
    G.flag[i] &= ~F.OUTSIDE; G.flag[i] |= F.ENGRAVED;
    if (edge) C.setTile(G, i, T.WALL, M.granite);
  }
  G.roomCache.clear();
  assert.ok(guardsOf(G, z) >= 4, `${guardsOf(G, z)}`);
});
