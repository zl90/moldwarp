// Loot: what captains, monsters and warlords leave behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { itemValue, ITEMS, MATS } from '../src/data.js';
import * as C from '../src/sim/core.js';
import { addUnit } from '../src/sim/units.js';
import { die } from '../src/sim/combat.js';
import { equip } from '../src/sim/squads.js';
import { gear } from '../src/sim/men.js';
import { LEGEND } from '../src/sim/spoils.js';
import { genTerrain } from '../src/world/terrain.js';
import { startHistory, stepYear } from '../src/world/history.js';
import { makeRng } from '../src/rng.js';
import { newField, join } from '../src/sim/field.js';
import { hordeMen, newLord, lordRecord } from '../src/realm/men.js';
import { tick } from '../src/sim/sim.js';
import { game, check } from './helpers.js';

const slay = (G, k, o = {}) => { const had = new Set(G.items.keys()), hero = C.folk(G)[0]; die(G, addUnit(G, k, G.start, { name: `Old ${k}`, ...o }), 'was struck down', hero); return [...G.items.values()].filter(i => !had.has(i.id) && i.t !== 'corpse'); };

test('monsters and warlords leave legendary loot, and captains leave good loot and sometimes better', () => {
  const G = game(), n = { 1: 0, 2: 0, 3: 0 };
  for (const k of ['dread', 'warlord']) {
    const l = slay(G, k, k === 'dread' ? { beast: G.world.beasts.find(b => b.alive).id } : {}), best = l.filter(i => i.rare);
    assert.equal(best.length, 1); assert.equal(best[0].rare, 3); assert.equal(itemValue(best[0]), LEGEND); assert.ok(best[0].name && best[0].desc && best[0].q === 5);
    assert.equal(MATS[best[0].m].n, 'heartsilver'); assert.ok(l.some(i => i.t === 'cutgem'));
  }
  for (let k = 0; k < 300; k++) { const [it] = slay(G, 'stoat').filter(i => i.rare); n[it.rare]++; assert.equal(ITEMS[it.t].cat, 'gear'); }
  assert.ok(n[1] > 170 && n[2] > 35 && n[3] > 2 && n[3] < 30, JSON.stringify(n));
  for (let k = 0; k < 40; k++) assert.ok(slay(G, 'lesser').some(i => i.rare > 1), 'a horror left nothing rare');
  assert.deepEqual(slay(G, 'rat'), []); assert.deepEqual(slay(G, 'moonbeast', { was: 'Wort' }), [], 'a cursed mole left loot');
  check(G); check(C.revive(structuredClone(C.strip(G))));
});
test('a monster gives back the relic that it stole, and only once', () => {
  const G = game(), b = G.world.beasts.find(q => q.alive), a = G.world.relics[0];
  Object.assign(a, { state: 'hoarded by', beast: b.id, at: null });
  assert.equal(slay(G, 'dread', { beast: b.id }).filter(i => i.rid === a.id).length, 1);
  assert.equal(a.state, 'held at'); assert.equal(a.at, G.home);
  assert.equal(slay(G, 'dread', { beast: b.id }).filter(i => i.rid === a.id).length, 0);
});
test('fighters take the loot into use, and it keeps its worth on a journey', () => {
  const G = game(), u = C.folk(G)[0], it = slay(G, 'warlord').find(i => i.rare);
  Object.assign(it, { t: 'sword' }); // any weapon will do for the test
  G.byT.clear(); for (const q of G.items.values()) { if (!G.byT.has(q.t)) G.byT.set(q.t, new Set()); G.byT.get(q.t).add(q); }
  G.squads.push({ id: 1, n: 'Test', men: [u.id], uni: 'light', wpn: null, order: { k: 'train' } }); u.squad = 1; u.eqAt = 0;
  assert.ok(equip(G, u)); assert.equal(u.eq.weapon ? G.items.get(u.eq.weapon).id : u.job.items[0], it.id);
  const g = gear(it); assert.equal(g.rare, 3); assert.equal(g.val, LEGEND); assert.equal(g.name, it.name);
});
test('the winners of a battle on the world map carry the loot of a warlord home', () => {
  const w = genTerrain(4, { size: 'pocket' }); startHistory(w, 12); while (w.year < 12) stepYear(w);
  let uid = 1;
  const R = makeRng(3), id = () => uid++, G = newField(w, 300, { realm: { id: 'f', side: 0, team: '' }, sides: { 1: { id: 1, n: 'Lord', col: '#f66', team: 'a' }, 2: { id: 2, n: 'Many', col: '#66f', team: 'b' } } });
  join(G, { host: 11, side: 1, dx: -1, dy: 0, bands: [{ n: 'Lord', men: [lordRecord(R, id, newLord(R), 0, 0)] }] });
  join(G, { host: 12, side: 2, dx: 1, dy: 0, bands: [{ n: 'Many', men: hordeMen(R, id, 20, 'rat', 4) }] });
  for (let k = 0; k < 5000 && !G.field.over; k++) tick(G);
  assert.equal(G.field.over && G.field.over.team, 'b');
  const { loot } = G.deeds.find(d => d.k === 'over');
  assert.equal(loot[0].rare, 3, 'the best loot does not come first'); assert.equal(loot[0].val, LEGEND);
});
