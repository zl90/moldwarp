// The world history on screen: every thing in a world has a page, and no page shows a hole.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRealm } from '../src/realm/make.js';
import { T, evs, index } from '../src/ui/talebits.js';
import { PAGES } from '../src/ui/talepages.js';

const POOLS = { f: 'figs', s: 'sites', c: 'civs', a: 'relics', b: 'beasts', w: 'wars', g: 'gods', o: 'orders', k: 'books', t: 'arts', m: 'bands', r: 'regions', h: 'hordes', l: 'marks', x: 'battles', p: 'plagues', d: 'lore' };
const HOLE = /undefined|NaN|\bnull\b|\?\?\?|\[object/;

test('every page of the world history is complete', () => {
  const { world: w } = makeRealm({ id: 'x', seed: 11, rules: { size: 'small', years: 200 } });
  T.w = w;
  let n = 0;
  for (const [k, pool] of Object.entries(POOLS)) {
    for (const o of w[pool]) {
      const html = PAGES[k](o) + evs(index().ev.get(k + o.id) || []);
      assert.ok(!HOLE.test(html), `${pool} ${o.id} (${o.n}): ${(HOLE.exec(html) || {}).input?.slice(Math.max(0, html.search(HOLE) - 80), html.search(HOLE) + 40)}`);
      n++;
    }
  }
  assert.ok(n > 1000);
});
test('a vast world has room for a hundred players', () => {
  const { world: w, R } = makeRealm({ id: 'x', seed: 11, rules: { size: 'vast', years: 200 } });
  for (const pool of ['civs', 'sites', 'relics', 'beasts', 'wars', 'hordes', 'battles', 'regions']) assert.equal(new Set(w[pool].map(o => o.n)).size, w[pool].length, `two ${pool} have the same name`);
  assert.equal(w.figs.filter(f => f.dead === null && w.year > f.dies + 1 && !['bloodless', 'hollow'].includes(f.curse)).length, 0, 'somebody forgot to die');
  assert.ok(Object.values(R.sides).filter(s => s.kind === 'lord').length >= 20, 'too few warlords');
  assert.ok(w.beasts.filter(b => b.alive).length >= 8, 'too few living monsters');
  assert.ok(w.sites.filter(s => s.pop > 0).length > 400, 'too few towns');
});
