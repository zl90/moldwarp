import test from 'node:test';
import assert from 'node:assert/strict';
import { cbrt, log2, hypot } from '../src/rng.js';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { genTerrain, DEFAULTS } from '../src/world/terrain.js';
import { startHistory, stepYear, getRef, plain } from '../src/world/history.js';
import { siteInfo, findSites } from '../src/world/site.js';
import { SIZES } from '../src/world/dims.js';
import { ITEMS, RECIPES, BUILD, MATS, M, CROPS, UNITS } from '../src/data.js';
import { typesOf } from '../src/sim/match.js';
import { newGame } from '../src/sim/sim.js';
import { kit, KITS, GOODS, spent, POINTS } from '../src/sim/embark.js';
import { folk } from '../src/sim/core.js';
import { makeWorld } from './bot.js';
import { run, check } from './helpers.js';

const info = (w, i) => siteInfo(w, i % w.ww, (i / w.ww) | 0);

test('a seed always gives the same world and history', () => {
  const a = makeWorld(3, 80), b = makeWorld(3, 80);
  assert.equal(JSON.stringify(a.events), JSON.stringify(b.events));
  assert.equal(JSON.stringify(a.sites), JSON.stringify(b.sites));
  assert.notEqual(JSON.stringify(a.events), JSON.stringify(makeWorld(4, 80).events));
});
test('every size of world can be made', () => {
  for (const size of Object.keys(SIZES)) {
    const w = genTerrain(9, { ...DEFAULTS, size });
    startHistory(w, 12);
    while (w.year < 12) stepYear(w);
    assert.ok(w.civs.length >= 3, `${size}: ${w.civs.length} peoples`);
    assert.ok(findSites(w, {}).length > 20, `${size} has nowhere to settle`);
  }
});
test('long histories stay sound, and every name in them resolves', () => {
  for (const s of [1, 2, 6]) {
    const w = makeWorld(s, 300);
    assert.ok(w.events.length > 300);
    for (const e of w.events) {
      for (const m of e.t.matchAll(/\{(\w\d+)\}/g)) assert.ok(getRef(w, m[1]), `${m[1]} in ${e.t}`);
      assert.ok(!/undefined|NaN|\[object|\?\?\?/.test(plain(w, e.t)), e.t);
      assert.ok(e.y >= 0 && e.y <= 300);
    }
    assert.ok(w.sites.every(q => q.pop >= 0 && Number.isFinite(q.pop)));
    assert.ok(w.figs.length > 100 && w.events.some(e => e.k === 'war') && w.beasts.length > 0);
    structuredClone(w); // it must fit in the browser’s database
  }
});
test('recipes, buildings and crops refer to real things', () => {
  for (const [k, r] of Object.entries(RECIPES)) {
    if (r.out) assert.ok(ITEMS[r.out], `${k} makes ${r.out}`);
    assert.ok(BUILD[r.shop] && BUILD[r.shop].shop, `${k} is made at ${r.shop}`);
    if (r.mat) assert.ok(M[r.mat] !== undefined, `${k}: ${r.mat}`);
    for (const n of r.need) { for (const t of typesOf(n[0])) assert.ok(ITEMS[t], `${k} needs ${t}`); if (n[1]) assert.ok(M[n[1]] !== undefined, `${k} needs ${n[1]}`); }
  }
  for (const [k, b] of Object.entries(BUILD)) for (const n of b.need) for (const t of typesOf(n[0])) assert.ok(ITEMS[t], `${k} needs ${t}`);
  for (const [k, B] of Object.entries(BUILD)) if (B.grp === 'Furniture') assert.ok(Object.values(RECIPES).some(r => typesOf(B.need[0][0]).includes(r.out)), `nobody can make a ${k}`);
  for (const m of MATS) if (m.bar) assert.equal(MATS[M[m.bar]].k, 'metal', m.n);
  for (const c in CROPS) assert.ok(M[c] !== undefined, c);
  for (const [k, g] of Object.entries(GOODS)) assert.ok(ITEMS[g[0]] && (g[1] === 'wood' || M[g[1]] !== undefined), k);
  for (const k in UNITS) assert.ok(UNITS[k].n && UNITS[k].body, k);
});
test('every starting kit is within its budget', () => { for (const k in KITS) assert.ok(spent(kit(k)) <= POINTS, `${k}: ${spent(kit(k))}`); });
test('every kind of land can be settled, and the first days are safe', () => {
  const seen = new Set();
  for (const s of [1, 5, 9]) {
    const w = makeWorld(s, 20);
    for (let i = 3; i < w.ww * w.wh; i += 5) {
      const q = info(w, i);
      if (!q.ok || seen.has(q.biome) || q.align === 'blight') continue; // the dead walk on blighted land
      seen.add(q.biome);
      const G = newGame(w, q, kit('balanced'), 'Trydeep');
      assert.ok(G.start > 0 && G.walk[G.start] === 1, q.biome);
      run(G, 900);
      assert.equal(folk(G).length, 7, `${q.biome}: ${G.dead.map(d => d.how)}`);
      check(G);
      w.siteAt[q.i] = undefined;
      w.sites.pop();
    }
  }
  assert.ok(seen.size >= 8, [...seen].join());
});
test('the offline file list matches the source folder', () => {
  const root = new URL('..', import.meta.url), walk = d => readdirSync(new URL(d, root)).flatMap(f => (statSync(new URL(`${d}${f}`, root)).isDirectory() ? walk(`${d}${f}/`) : [`${d}${f}`]));
  const listed = [...readFileSync(new URL('sw.js', root), 'utf8').matchAll(/'(src\/[^']+)'/g)].map(m => m[1]).sort();
  assert.deepEqual(listed, walk('src/').filter(f => f.endsWith('.js')).sort());
});
test('the game, the package and its lock file have one version', () => {
  const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), v = JSON.parse(read('package.json')).version;
  assert.match(read('src/version.js'), new RegExp(`'${v.replaceAll('.', '\\.')}'`));
  assert.equal(JSON.parse(read('package-lock.json')).version, v);
});
test('every offline file exists and is copied by the deploy job', () => {
  const root = new URL('..', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8');
  const list = read('sw.js').match(/FILES = \[([\s\S]*?)\];/)[1], copied = read('.github/workflows/deploy.yml').match(/cp -r (.*) _site\//)[1].split(' ');
  for (const [, f] of list.matchAll(/'([^']+)'/g)) { if (f === './') continue; assert.ok(statSync(new URL(f, root)).size > 0, f); assert.ok(copied.includes(f.split('/')[0]), `${f} is not deployed`); }
  for (const [, f] of read('style.css').matchAll(/url\((fonts\/[^)]+)\)/g)) assert.ok(list.includes(f), `${f} is not kept for offline play`);
});
test('the land has plates, rock, soil and landmarks', () => {
  const w = makeWorld(7, 10, 'medium');
  assert.ok(new Set(w.plate).size > 4 && new Set(w.rock).size >= 5);
  const k = new Set(w.marks.map(m => m.k));
  for (const q of ['river', 'peak', 'lake', 'stones']) assert.ok(k.has(q), `no ${q}`);
  assert.equal(new Set(w.marks.map(m => m.n)).size, w.marks.length, 'two landmarks share a name');
  for (const m of w.marks) if (m.into !== null && m.into !== undefined) assert.equal(w.marks[m.into].k, 'river');
  for (let i = 0; i < w.soil.length; i++) assert.ok(w.soil[i] >= 0 && w.soil[i] <= 1);
});
test('history has battles, sieges, plagues, discoveries, laws, wounds and vengeance', () => {
  const w = makeWorld(3, 250, 'medium'), kinds = new Set(w.events.map(e => e.k));
  for (const k of ['war', 'learn', 'travel', 'oath', 'trade', 'faith', 'rule', 'woe']) assert.ok(kinds.has(k), k);
  assert.deepEqual([...new Set(w.battles.map(x => x.k))].sort(), ['field', 'siege', 'storm']);
  assert.ok(w.plagues.length > 0 && w.lore.filter(l => l.y !== null).length > 15);
  assert.ok(w.figs.some(f => f.hurts && f.hurts.some(h => h.gone)) && w.figs.some(f => f.called) && w.figs.some(f => f.ties));
  assert.ok(w.civs.some(c => c.laws.length));
  for (const x of w.battles) for (const n of x.notes) assert.ok(!/undefined|NaN|\?\?\?/.test(plain(w, n)), n);
  for (const c of w.civs) if (c.alive) assert.ok(w.sites.some(s => s.civ === c.id && s.pop > 0), `${c.n} lives nowhere`);
});
test('a world from an older version still moves forward', () => {
  const w = makeWorld(4, 60);
  for (const k of ['battles', 'plagues', 'captives', 'lore', 'marks', 'riverId', 'rock', 'soil', 'plate', 'push']) delete w[k];
  for (const c of w.civs) for (const k of ['calm', 'laws', 'knows', 'truce']) delete c[k];
  for (const v of w.wars) delete v.siege;
  for (let k = 0; k < 60; k++) stepYear(w);
  assert.equal(w.year, 120);
  assert.ok(siteInfo(w, 20, 20).biome);
});

test('the exact roots and logarithms agree with those of the browser', () => {
  for (let k = 1; k < 4000; k++) {
    const x = (k * .37) ** 2 / 50;
    assert.ok(Math.abs(cbrt(x) / Math.cbrt(x) - 1) < 1e-14, `cbrt ${x}`); assert.ok(Math.abs(log2(x) - Math.log2(x)) < 1e-11, `log2 ${x}`); assert.ok(Math.abs(hypot(x, k) / Math.hypot(x, k) - 1) < 1e-14, `hypot ${x}`);
  }
  assert.equal(cbrt(0), 0); assert.equal(log2(8), 3); assert.equal(hypot(3, 4), 5);
});
