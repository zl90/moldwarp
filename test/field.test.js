import test from 'node:test';
import assert from 'node:assert/strict';
import { W, H, L, F, BIOMES } from '../src/data.js';
import { genTerrain } from '../src/world/terrain.js';
import { startHistory, stepYear } from '../src/world/history.js';
import { useWorld, WN } from '../src/world/dims.js';
import { makeRng } from '../src/rng.js';
import { newField, join } from '../src/sim/field.js';
import { gate } from '../src/sim/host.js';
import { hordeMen, newLord, lordRecord } from '../src/realm/men.js';
import { tick } from '../src/sim/sim.js';
import { comps } from '../src/sim/core.js';
import { check } from './helpers.js';
import { pack, unpack, viewOf, namesOf, hashOf } from '../src/realm/pack.js';
import { strip, revive } from '../src/sim/core.js';

export function world(seed = 4, size = 'pocket', years = 25) {
  const w = genTerrain(seed, { size });
  startHistory(w, years);
  while (w.year < years) stepYear(w);
  return w;
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
export const sides = { 1: { id: 1, n: 'The Reds', col: '#f66', team: 'a' }, 2: { id: 2, n: 'The Blues', col: '#66f', team: 'b' } };
export function clash(w, sq, n = 8, m = 8) {
  const R = makeRng(sq + 1), G = newField(w, sq, { sides }), ids = () => R.s % 1e6 + (ids.n = (ids.n || 0) + 1);
  join(G, { host: 11, side: 1, dx: -1, dy: 0, bands: [{ n: 'Red band', men: hordeMen(R, ids, n, 'fox', 2) }] });
  join(G, { host: 12, side: 2, dx: 1, dy: 0, bands: [{ n: 'Blue band', men: hordeMen(R, ids, m, 'rat', 2) }] });
  return G;
}
test('every kind of square has ground that can be crossed from side to side', () => {
  const seen = {};
  for (const seed of [4, 9, 31]) {
    const w = world(seed);
    useWorld(w);
    for (let i = 0; i < WN; i++) {
      const b = w.biome[i], key = `${b}${w.river[i] || 0}${w.volc[i] ? 'v' : ''}${w.siteAt[i] !== undefined ? 's' : ''}`;
      if ((seen[key] = (seen[key] || 0) + 1) > 2) continue;
      const G = newField(w, i), c = comps(G);
      assert.ok(G.start >= 0, `${key} has no middle`);
      for (const [dx, dy] of DIRS) {
        const g = gate(G, dx, dy);
        assert.ok(g >= 0 && c[g] === c[G.start], `${key} at ${i}: no way in from ${dx},${dy}`);
        assert.ok(!(G.flag[g] & F.ICE));
      }
      let open = 0;
      for (let k = 0; k < W * H; k++) if (c[k + G.surf[k] * L] === c[G.start]) open++;
      assert.ok(open > 2200, `${key} at ${i}: only ${open} open tiles`);
    }
  }
  const met = new Set(Object.keys(seen).map(k => k.replace(/[0-9].*/, '')));
  for (const b of ['sea', 'mountain', 'lake', 'forest', 'marsh']) assert.ok(met.has(b), `no ${b} was tried`);
  assert.ok(Object.keys(BIOMES).length >= 16);
});
test('two hosts fight blow by blow until one of them holds the field', () => {
  const w = world(4);
  let won = 0;
  for (const sq of [300, 700, 1100, 40]) {
    const G = clash(w, sq, 10, 7);
    for (let k = 0; k < 5200 && !G.field.over; k++) { tick(G); if (k % 200 === 0) check(G); }
    assert.ok(G.field.over, `the battle at ${sq} never ended`);
    if (G.field.over.team) won++;
    assert.ok(G.combat.length > 20, 'hardly a blow was struck');
    assert.ok(G.deeds.some(d => d.k === 'over'));
  }
  assert.ok(won >= 3, `only ${won} of 4 battles had a winner`);
});
test('a battle can be sent to another machine, and goes on in the same way there', () => {
  const w = world(4), names = namesOf(w), G = clash(viewOf(w), 500, 9, 9), R = makeRng(1);
  for (let k = 0; k < 150; k++) tick(G);
  const bytes = pack(strip(G), names.to), A = revive(unpack(bytes, names.from)), B = revive(unpack(bytes, names.from));
  assert.equal(A.world.biome, w.biome, 'the heavy parts of the world are shared');
  A.rng.s = B.rng.s;
  for (let k = 0; k < 600; k++) { tick(A); tick(B); assert.equal(hashOf(A), hashOf(B), `tick ${k}`); }
  assert.ok(lordRecord(R, () => 1, newLord(R), 2, 1).lord);
});
test('the packed form keeps every value', () => {
  const s = { a: 1 }, h = [1, , 3], o = { u: undefined, n: null, z: -0, nan: NaN, inf: Infinity, f: .1 + .2, big: 2 ** 45, neg: -7, s: 'ééx', m: new Map([[1, s], ['k', new Set([s, 2])]]), t: new Int32Array([1, -2]), h, same: s, l: [{ a: 1 }, { a: 2 }] };
  const r = unpack(pack(o));
  assert.deepEqual(r, o);
  assert.ok(Object.is(r.z, -0) && r.same === r.m.get(1) && r.m.get('k').has(r.same) && !(1 in r.h));
  assert.deepEqual(Object.keys(r), Object.keys(o));
});
test('no list is sorted by chance, because browsers compare in different orders', async () => {
  const { readdir, readFile } = await import('node:fs/promises'), root = new URL('../src/', import.meta.url), bad = [];
  for (const d of ['sim', 'realm', 'world']) for (const f of await readdir(new URL(`${d}/`, root))) {
    const text = await readFile(new URL(`${d}/${f}`, root), 'utf8');
    for (let at = text.indexOf('.sort('); at >= 0; at = text.indexOf('.sort(', at + 1)) {
      let k = at + 5, deep = 0;
      do { if (text[k] === '(') deep++; else if (text[k] === ')') deep--; k++; } while (deep && k < text.length);
      if (/\b(rnd|ri|pick|chance)\(/.test(text.slice(at, k))) bad.push(`${d}/${f}: ${text.slice(at, k)}`);
    }
  }
  assert.deepEqual(bad, []);
});
