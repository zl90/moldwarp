import test from 'node:test';
import assert from 'node:assert/strict';
import { W, L, T, F, M, RECIPES, BUILD, TPD, UNITS, ITEMS } from '../src/data.js';
import * as C from '../src/sim/core.js';
import { encode, decode } from '../src/store.js';
import { designate, addZone } from '../src/sim/zones.js';
import { placeBuilding, addOrder, signal } from '../src/sim/build.js';
import { findPath } from '../src/sim/path.js';
import { addUnit } from '../src/sim/units.js';
import { die, attack } from '../src/sim/combat.js';
import { addWound } from '../src/sim/body.js';
import { raiseGhost, raid } from '../src/sim/foes.js';
import { makeCaravan, trade, priceOf, migrants } from '../src/sim/visitors.js';
import { startHum } from '../src/sim/folk.js';
import { newSquad, enlist } from '../src/sim/squads.js';
import { retire } from '../src/sim/sim.js';
import { obey } from '../src/sim/orders.js';
import { Bot, start } from './bot.js';
import { cellKey } from '../src/render/cell.js';
import { game, run, give, rect, yard, build, comfort, check } from './helpers.js';

const at = (x, y, z) => x + y * W + z * L;
const live = (G, n, each = 50) => { for (let k = 0; k < n; k += each) { comfort(G); run(G, each); } };

test('digs a shaft and a room, and hauls stone to a stockpile', () => {
  const G = game(), y = yard(G), [x, sy, z] = [y.x0 + 5, y.y0 + 5, y.z];
  designate(G, 'stair', rect(x, sy, x, sy), z, 4);
  designate(G, 'dig', rect(x + 1, sy, x + 6, sy + 5), z - 1);
  live(G, 5000);
  assert.equal(G.tile[at(x, sy, z - 1)], T.STAIR);
  assert.ok(G.stats.dug > 30, `dug ${G.stats.dug}`);
  const s = addZone(G, 'stock', rect(x + 1, sy, x + 6, sy + 5), z - 1, { cats: { stone: 1 } });
  live(G, 4000);
  assert.ok(s.tiles.reduce((a, i) => a + C.itemsOn(G, i).filter(o => o.t === 'boulder').length, 0) >= 12);
  check(G);
});
test('the priority of the Dump tool decides when goods are thrown away', () => {
  const set = (prio, where = {}) => { // rocks far from the zone, and a lot of digging close to the moles
    const G = game(), y = yard(G), x = y.x0 + 2, rocks = [];
    for (let k = 0; k < 6; k++) rocks.push(...give(G, 'boulder', 'granite', 1, {}, at(y.x0 + 30 + k, y.y0 + 20, y.z)));
    if (!where.none) addZone(G, 'dump', rect(x, y.y0 + 2, x + 2, y.y0 + 4), y.z);
    designate(G, 'dig', rect(y.x0 + 10, y.y0 + 8, y.x0 + 24, y.y0 + 16), y.z - 1);
    designate(G, 'stair', rect(y.x0 + 15, y.y0 + 12, y.x0 + 15, y.y0 + 12), y.z, 2);
    designate(G, 'dump', rect(y.x0 + 30, y.y0 + 20, y.x0 + 35, y.y0 + 20), y.z, 1, prio);
    return { G, y, left: () => rocks.filter(r => r.mark).length };
  };
  const spent = prio => { const q = set(prio); let t = 0; while (q.left() && t < 9000) { live(q.G, 50); t += 50; } check(q.G); return [t, q.G.desig.size]; };
  const [first, marks] = spent(-1), [usual] = spent(0), later = set(1);
  assert.ok(first < 1200, `urgent rocks took ${first} ticks`);
  assert.ok(first < usual, `urgent ${first}, normal ${usual}`);
  assert.ok(marks > 60, 'the moles went digging first');
  live(later.G, 1200);
  assert.ok(later.left() > 0 && later.G.stats.dug > 5, 'the rocks came before the digging');
  designate(later.G, 'dump', rect(later.y.x0 + 30, later.y.y0 + 20, later.y.x0 + 35, later.y.y0 + 20), later.y.z, 1, -1); // a second stroke changes the priority
  live(later.G, 1200);
  assert.equal(later.left(), 0);
});
test('urgent dumping stops nobody from work when there is no way to the dump, and never delays the care of the hurt', () => {
  const G = game(), y = yard(G), [x, sy, z] = [y.x0 + 5, y.y0 + 5, y.z];
  give(G, 'boulder', 'granite', 200, {}, at(x + 20, sy + 12, z));
  const D = addZone(G, 'dump', rect(x + 10, sy, x + 10, sy), z), wall = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) wall.push(at(x + 10 + a, sy + b, z));
  for (const i of wall) C.setTile(G, i, T.WALL, M.granite);
  designate(G, 'dump', rect(x + 20, sy + 12, x + 20, sy + 12), z, 1, -1);
  designate(G, 'stair', rect(x, sy, x, sy), z, 2);
  designate(G, 'dig', rect(x + 1, sy, x + 4, sy + 4), z - 1);
  live(G, 3000);
  assert.ok(G.stats.dug > 10, `dug ${G.stats.dug}`);
  assert.equal([...G.items.values()].filter(q => q.mark && q.t === 'boulder').length, 200);
  C.setTile(G, at(x + 9, sy, z), T.FLOOR, M.granite); // now there is a way
  const p = C.folk(G)[0];
  addWound(G, p, 12, 3, 'cut');
  p.abed = 1;
  let tended = false;
  for (let k = 0; k < 300 && !tended; k++) { live(G, 5, 5); tended = C.folk(G).some(u => u.job && u.job.type === 'tend'); }
  assert.ok(tended, 'nobody helped');
  live(G, 1500);
  assert.ok(D.tiles.some(i => C.itemsOn(G, i).length > 5), 'nothing was dumped');
});
test('rock under stairs that lead nowhere is dug from above, and the stairs go on', () => {
  const G = game(), y = yard(G), [x, sy, z] = [y.x0 + 5, y.y0 + 5, y.z], me = C.folk(G)[0];
  designate(G, 'stair', rect(x, sy, x, sy), z, 1);
  live(G, 600);
  assert.equal(G.tile[at(x, sy, z)], T.STAIR);
  designate(G, 'dig', rect(x - 1, sy, x + 2, sy + 2), z - 1);
  live(G, 3000);
  assert.equal(G.desig.size, 0, 'rock is left');
  assert.equal(G.tile[at(x, sy, z - 1)], T.STAIR);
  assert.equal(G.tile[at(x + 1, sy, z - 1)], T.FLOOR);
  assert.equal(C.comps(G)[at(x + 2, sy + 2, z - 1)], C.comps(G)[me.i]);
  // rock beside a room that moles can already walk to stays a floor, although stairs end above it
  C.setTile(G, at(x + 3, sy, z), T.STAIR, M.granite);
  designate(G, 'dig', rect(x + 3, sy, x + 3, sy), z - 1);
  live(G, 600);
  assert.equal(G.tile[at(x + 3, sy, z - 1)], T.FLOOR);
});
test('a pit opens to the level below, and a ramp climbs back', () => {
  const G = game(), y = yard(G), [x, sy, z] = [y.x0 + 5, y.y0 + 5, y.z];
  designate(G, 'pit', rect(x, sy, x + 1, sy), z);
  live(G, 1500);
  assert.equal(G.tile[at(x, sy, z)], T.AIR);
  const p = findPath(G, at(x - 1, sy, z), [at(x, sy, z - 1)]);
  assert.ok(p && p.length, 'no way down');
  check(G);
});
test('every workshop recipe can be made', () => {
  const G = game(), y = yard(G, 60, 30), shops = [...new Set(Object.values(RECIPES).map(r => r.shop))], b = {};
  shops.forEach((s, k) => { b[s] = build(G, s, y.x0 + 2 + (k % 11) * 5, y.y0 + 2 + ((k / 11) | 0) * 5, y.z); });
  for (const u of C.folk(G)) u.relic = 1; // keep the Hum away from the materials
  const SAMPLE = { boulder: 'granite', ore: 'iron ore', crop: 'barrowcorn', bar: 'iron', log: 'oak', gem: 'garnet', barrel: 'oak', cloth: 'linen', block: 'granite', cutgem: 'garnet', glass: 'clear glass', thread: 'linen', paper: 'paper', hide: 'hide', skin: 'hide', bone: 'bone' };
  const BY = { fuel: ['charcoal', 'nothing'], flux: ['boulder', 'limestone'], brewable: ['crop', 'gloomcap'], threshable: ['crop', 'silkroot'], millable: ['crop', 'barrowcorn'], fullcage: ['cage', 'oak'], cookable: ['meat', 'meat'], carcass: ['corpse', 'nothing', { kind: 'deer', of: 'a deer', dt: 0 }], metal: ['bar', 'iron'], any: ['boulder', 'granite'], rock: ['boulder', 'granite'], decorable: ['idol', 'granite'], meltable: ['trinket', 'copper', { melt: 1 }], fat: ['tallow', 'nothing'], weapon: ['spear', 'iron'] };
  for (const [k, r] of Object.entries(RECIPES)) {
    if (['web', 'clay', 'sand'].includes(r.special)) continue; // these gather from the land
    for (const [n, mat] of r.need) {
      const [t, m, o] = BY[n] || [n, SAMPLE[n] || 'nothing', {}];
      give(G, t, mat || (M[m] === undefined ? 'nothing' : m), 1, { ...o, ...(t === 'corpse' ? { dt: G.tick } : {}) }, b[r.shop].tiles[4]);
    }
    for (const u of C.folk(G)) { u.relic = 1; for (const l in u.lab) u.lab[l] = 1; }
    addOrder(G, b[r.shop], k, 'n', 1);
    const before = G.stats.made;
    for (let q = 0; q < 60 && b[r.shop].orders.length; q++) live(G, 50);
    assert.equal(b[r.shop].orders.length, 0, `${k} was never finished: ${JSON.stringify([b[r.shop].orders, C.folk(G).map(u => [u.job && u.job.type, u.abed, u.hum && 1, u.out > G.tick, u.gloom > G.tick])])} ${G.log.slice(-4).map(l => l.txt)}`);
    assert.ok(G.stats.made > before && (!r.out || G.made[r.out] > 0), k);
  }
  check(G);
});
test('every building can be placed and finished', () => {
  const G = game(), y = yard(G, 80, 30);
  let k = 0;
  for (const type of Object.keys(BUILD)) {
    if (['waterwheel', 'hatch', 'well', 'floor', 'drawbridge'].includes(type)) continue; // these need water or a hole
    const x = y.x0 + 2 + (k % 15) * 5, r = y.y0 + 2 + ((k / 15) | 0) * 5;
    k++;
    build(G, type, x, r, y.z);
  }
  live(G, 300);
  check(G);
});
test('building uses real materials and real hands', () => {
  const G = game(), y = yard(G);
  give(G, 'boulder', 'granite', 3); give(G, 'bed', 'oak', 1);
  const a = placeBuilding(G, 'mason', y.x0 + 3, y.y0 + 3, y.z), b = placeBuilding(G, 'bed', y.x0 + 9, y.y0 + 3, y.z);
  live(G, 3000);
  assert.ok(a.built && b.built);
  assert.equal([...C.ofType(G, 'bed')].filter(i => i.i >= 0).length, 0);
  check(G);
});
test('a farm, a stillhouse and a kitchen feed a settlement for a year', () => {
  const G = game(5), bot = new Bot(G);
  bot.run(28);
  assert.ok(G.stats.crops > 20, `reaped ${G.stats.crops}`);
  assert.ok(G.made.drink > 0 && G.made.meal > 0);
  assert.ok(C.folk(G).length >= 7);
  assert.ok(!G.dead.some(d => /starv|thirst/.test(d.how)), JSON.stringify(G.dead.map(d => d.how)));
  check(G);
});
test('water runs into a tunnel and finds its level', () => {
  const G = game(), y = yard(G), [x, sy, z] = [y.x0 + 5, y.y0 + 5, y.z - 1];
  for (let k = 0; k < 8; k++) { C.setTile(G, at(x + k, sy, z), T.FLOOR); C.wake(G, at(x + k, sy, z)); }
  G.water[at(x, sy, z)] = 7; G.flag[at(x, sy, z)] |= F.SOURCE; C.wake(G, at(x, sy, z)); C.wake(G, at(x + 1, sy, z));
  run(G, 900);
  for (let k = 0; k < 8; k++) assert.equal(G.water[at(x + k, sy, z)], 7, `tile ${k}`);
  check(G);
});
test('emberflow meets water and turns to stone', () => {
  const G = game(), y = yard(G), [x, sy, z] = [y.x0 + 5, y.y0 + 5, y.z - 1];
  for (let k = 0; k < 6; k++) C.setTile(G, at(x + k, sy, z), T.FLOOR);
  G.water[at(x, sy, z)] = 7; G.mag[at(x + 5, sy, z)] = 7;
  for (let k = 0; k < 6; k++) C.wake(G, at(x + k, sy, z));
  G.active.add(at(x, sy, z)); G.activeM.add(at(x + 5, sy, z));
  run(G, 900);
  assert.ok([0, 1, 2, 3, 4, 5].some(k => G.tile[at(x + k, sy, z)] === T.WALL), 'no stone formed');
  check(G);
});
test('stone cut loose from the hill falls', () => {
  const G = game(), y = yard(G), [x, sy, z] = [y.x0 + 8, y.y0 + 8, y.z];
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C.setTile(G, at(x + a, sy + b, z + 2), T.FLOOR, M.granite);
  C.setTile(G, at(x + 1, sy + 1, z), T.WALL, M.granite); C.setTile(G, at(x + 1, sy + 1, z + 1), T.WALL, M.granite);
  designate(G, 'dig', rect(x + 1, sy + 1, x + 1, sy + 1), z);
  live(G, 1200);
  assert.equal(G.tile[at(x, sy, z + 2)], T.AIR, 'the slab still hangs in the air');
  assert.ok(G.log.some(l => /collapsed/.test(l.txt)));
  check(G);
});
test('a lever works a gate and a drawbridge', () => {
  const G = game(), y = yard(G), g = build(G, 'gate', y.x0 + 5, y.y0 + 5, y.z, { ch: 2 }), d = build(G, 'drawbridge', y.x0 + 9, y.y0 + 5, y.z, { ch: 2 }), l = build(G, 'lever', y.x0 + 5, y.y0 + 9, y.z, { ch: 2 });
  assert.equal(G.walk[g.tiles[0]], 1);
  l.pull = true;
  live(G, 900);
  assert.equal(g.open, false); assert.equal(G.walk[g.tiles[0]], 0); assert.ok(d.up);
  signal(G, 2, l);
  assert.equal(g.open, true); assert.equal(G.walk[g.tiles[0]], 1); assert.ok(!d.up);
  check(G);
});
test('a windmill drives a millstone', () => {
  const G = game(), y = yard(G), m = build(G, 'windmill', y.x0 + 4, y.y0 + 4, y.z), size = BUILD.windmill.w, s = build(G, 'millstone', y.x0 + 4 + size, y.y0 + 5, y.z);
  give(G, 'crop', 'barrowcorn', 4, {}, at(y.x0 + 4 + size, y.y0 + 7, y.z));
  G.wind = 1;
  for (let k = 0; k < 20 && ![...C.ofType(G, 'flour')].length; k++) { G.wind = 1; live(G, 100); }
  assert.ok(m.built && s.built && [...C.ofType(G, 'flour')].length, 'no flour was milled');
});
test('a caravan arrives, trades fairly and leaves', () => {
  const G = game(), y = yard(G);
  build(G, 'post', y.x0 + 18, y.y0 + 12, y.z);
  assert.ok(G.site.traders.length);
  makeCaravan(G);
  assert.ok(G.caravan, 'no caravan came');
  const c = G.caravan;
  for (let k = 0; k < 40 && !c.here; k++) live(G, 50);
  assert.ok(c.here, 'they never reached the post');
  const g = c.goods[0], n = c.goods.length;
  assert.equal(trade(G, [], [g.id]).ok, false);
  const pay = give(G, 'trinket', 'gold', 1 + Math.ceil(priceOf(G, g) / 20), { q: 3 });
  assert.ok(trade(G, pay.map(i => i.id), [g.id]).ok);
  assert.equal(c.goods.length, n - 1);
  live(G, TPD * 4);
  assert.notEqual(G.caravan, c);
  check(G);
});
test('a squad arms itself and beats a weasel', () => {
  const G = game(5), y = yard(G);
  give(G, 'spear', 'iron', 5); give(G, 'mail', 'iron', 5); give(G, 'helm', 'iron', 5); give(G, 'shield', 'oak', 5);
  const s = newSquad(G);
  for (const u of C.folk(G).slice(0, 5)) { u.sk.fight = 4000; u.sk.spear = 4000; enlist(G, u, s); }
  live(G, 1200);
  assert.ok(s.men.filter(id => G.unitById.get(id).eq.weapon).length >= 4, 'they are unarmed');
  const w = addUnit(G, 'weasel', at(y.x0 + 3, y.y0 + 3, y.z), { lvl: 1 });
  live(G, 2400);
  assert.ok(w.gone, 'the weasel lives');
  assert.ok(G.combat.length > 0 && G.stats.slain > 0);
  check(G);
});
test('fights only name real body parts, for every creature', () => {
  const G = game(), y = yard(G), me = C.folk(G)[0];
  for (const k of Object.keys(UNITS)) {
    if (UNITS[k].ghost || ['mole', 'trader', 'guest'].includes(k)) continue;
    const u = addUnit(G, k, at(y.x0 + 5, y.y0 + 5, y.z), { lvl: 3 });
    for (let n = 0; n < 12 && !u.gone; n++) { me.blood = 100; me.pain = 0; me.wo = []; me.out = 0; u.cd = me.cd = 0; attack(G, me, u); if (!u.gone) attack(G, u, me); if (me.gone) { me.gone = false; } }
    u.gone = true;
  }
  for (const c of G.combat) assert.ok(!/undefined|NaN|\[object/.test(c.txt), c.txt);
});
test('the wounded are carried to bed and tended', () => {
  const G = game(), y = yard(G), z = addZone(G, 'hospital', rect(y.x0 + 3, y.y0 + 3, y.x0 + 8, y.y0 + 6), y.z);
  assert.ok(z);
  build(G, 'bed', y.x0 + 4, y.y0 + 4, y.z);
  give(G, 'thread', 'linen', 6); give(G, 'cloth', 'linen', 6); give(G, 'splint', 'oak', 4); give(G, 'soap', 'soapstuff', 4); give(G, 'bucket', 'oak', 2);
  const u = C.folk(G)[6];
  addWound(G, u, 1, 3, 'cut');
  u.ti = 60;
  for (const m of C.folk(G)) for (const l in m.lab) m.lab[l] = 1;
  for (let k = 0; k < 80 && u.wo.some(w => !w.done); k++) { for (const m of C.folk(G)) { m.hu = m.th2 = 0; if (m !== u) m.ti = 0; } run(G, 50); }
  assert.ok(!u.gone);
  assert.ok(u.wo.every(w => w.done), 'nobody dressed the wound');
  check(G);
});
test('the dead are buried, and a slab quiets a ghost', () => {
  const G = game(), y = yard(G), [a, b] = C.folk(G);
  build(G, 'coffin', y.x0 + 4, y.y0 + 4, y.z);
  die(G, a, 'choked on a plum stone');
  live(G, 1500);
  assert.ok([...G.buildings.values()].some(q => q.type === 'coffin' && q.who === a.name), 'the body lies unburied');
  die(G, b, 'fell asleep in the snow');
  const d = G.dead.find(q => q.id === b.id);
  raiseGhost(G, d);
  assert.ok(G.units.some(u => u.k === 'ghost'));
  build(G, 'slab', y.x0 + 8, y.y0 + 4, y.z);
  run(G, 2);
  assert.ok(!G.units.some(u => u.k === 'ghost' && !u.gone));
  check(G);
});
test('the Hum ends in a relic when its needs are met', () => {
  const G = game(), y = yard(G);
  ['carpenter', 'mason', 'crafter', 'smithy', 'loom', 'jeweller', 'tailor', 'leather', 'smelter'].forEach((s, k) => build(G, s, y.x0 + 2 + (k % 6) * 5, y.y0 + 2 + ((k / 6) | 0) * 5, y.z));
  for (const [t, m] of [['log', 'oak'], ['boulder', 'granite'], ['gem', 'garnet'], ['cutgem', 'garnet'], ['bone', 'bone'], ['cloth', 'linen'], ['bar', 'silver'], ['bar', 'iron'], ['hide', 'hide'], ['thread', 'linen'], ['block', 'granite']]) give(G, t, m, 6);
  const u = C.folk(G)[0];
  startHum(G, u);
  live(G, TPD * 6);
  const r = [...C.ofType(G, 'relic')][0];
  assert.ok(r, G.log.slice(-4).map(l => l.txt).join(' '));
  assert.ok(r.desc && !/undefined/.test(r.desc), r.desc);
  check(G);
});
test('a raid comes, and ends', () => {
  const G = game(), y = yard(G);
  assert.ok(y);
  raid(G, 4);
  assert.ok(G.raid && G.units.filter(u => u.raid).length === 4);
  for (let k = 0; k < 8 && G.raid && !G.over; k++) run(G, TPD);
  assert.equal(G.raid, null);
});
test('a save continues exactly as the first run did', () => {
  const G = start(5), bot = new Bot(G);
  bot.run(20);
  check(G);
  const s = encode(C.strip(G)), A = C.revive(decode(s)), B = C.revive(decode(s)), Q = C.revive(structuredClone(C.strip(G)));
  for (const X of [A, B, Q]) run(X, 1500);
  const key = X => JSON.stringify([X.tick, X.stats, X.wealth, X.units.map(u => [u.id, u.i, Math.round(u.hu || 0)]), X.items.size]);
  assert.equal(key(A), key(B));
  assert.equal(key(A), key(Q));
  check(A);
});
test('a retired settlement joins the history of its world', () => {
  const G = game(), w = retire(G, false), s = w.sites[G.home];
  assert.equal(s.pop, 7); assert.ok(!s.player);
  const G2 = game(6), w2 = retire(G2, true);
  assert.equal(w2.sites[G2.home].pop, 0); assert.ok(w2.sites[G2.home].ruin !== null);
});
test('migrants bring families', () => { const G = game(); for (let k = 0; k < 6; k++) migrants(G, 8); assert.ok(C.folk(G).some(u => u.child && u.parents.length === 2)); live(G, 600); check(G); });
for (const seed of [1, 3, 8]) {
  test(`a scripted settlement lives through two years, seed ${seed}`, () => {
    const G = start(seed), bot = new Bot(G);
    bot.run(56, (g, d) => { if (d % 7 === 0) check(g); });
    assert.ok(!G.over, 'it fell');
    assert.ok(G.stats.dug > 300 && G.stats.made > 60, JSON.stringify(G.stats));
    assert.ok(C.folk(G).length >= 7, `${C.folk(G).length} folk live`);
    check(G);
  });
}

test('marks on ground that nobody has seen change the picture of the tile', () => {
  const G = game(), y = yard(G), x = y.x0 + 5, r = y.y0 + 5, z = y.z - 4, i = at(x, r, z), V = { z, ascii: false, zones: false };
  const key = () => cellKey(G, V, i, x, r, 0, 0), seen = new Set([key()]);
  assert.equal(G.seen[i], 0, 'the tile must be out of sight');
  for (const tool of ['dig', 'stair', 'ramp', 'pit']) {
    assert.ok(designate(G, tool, rect(x, r, x, r), z) || tool === 'pit', tool);
    if (!G.desig.has(i)) continue;
    assert.ok(!seen.has(key()), `${tool} looks the same as something else`);
    seen.add(key());
    designate(G, 'cancel', rect(x, r, x, r), z);
  }
  designate(G, 'dig', rect(x, r, x, r), z);
  const lone = key();
  designate(G, 'dig', rect(x + 1, r, x + 1, r), z);
  assert.notEqual(key(), lone, 'the border must follow the marked area');
  designate(G, 'cancel', rect(x, r, x + 1, r), z);
  assert.equal(key(), [...seen][0], 'rubbing out a mark must bring the dark back');
});

test('nobody starves behind an alarm while there is food outside', () => {
  const G = game(8), y = yard(G);
  for (const it of [...G.items.values()]) if (ITEMS[it.t].eat || it.t === 'drink') C.delItem(G, it);
  give(G, 'meal', 'nothing', 9, {}, at(y.x0 + 4, y.y0 + 4, y.z)); for (let k = 0; k < 9; k++) give(G, 'drink', 'gloomcap', 1, { n: 10, bm: M.oak }, at(y.x0 + 5, y.y0 + 5, y.z)); for (let k = 0; k < 9; k++) give(G, 'meal', 'nothing', 1, { n: 10 }, at(y.x0 + 6, y.y0 + 5, y.z));
  G.alarm = true;
  run(G, TPD * 9);
  assert.equal(G.dead.length, 0, G.dead.map(d => d.how).join());
  assert.ok(G.log.some(l => /went outside during the alarm/.test(l.txt)));
  assert.ok(G.log.some(l => /alarm is still on/.test(l.txt)));
});

test('a parent with a name of one word has children with a whole name', () => {
  const G = game(), [a, b] = C.folk(G);
  a.name = 'Elder'; a.spouse = b.id; b.spouse = a.id; a.due = 1;
  for (let d = 0; d < 40 && !a.kids.length; d++) { a.due = 1; comfort(G); run(G, TPD); }
  assert.ok(a.kids.length);
  check(G);
  for (const k of a.kids) assert.match(G.unitById.get(k).name, /^\S+ \S+$/);
});
test('a squad takes up its earlier order when its target is gone', () => {
  const G = game(), y = yard(G), sq = newSquad(G), men = C.folk(G).filter(u => !u.child).slice(0, 2);
  for (const u of men) enlist(G, u, sq);
  const at = y.x0 + 5 + (y.y0 + 5) * W + y.z * L, foe = () => addUnit(G, 'fox', y.x0 + 30 + (y.y0 + 20) * W + y.z * L, {});
  for (const o of [{ k: 'off' }, { k: 'station', at }, { k: 'patrol', pts: [at, at + 3] }, { k: 'train' }]) {
    obey(G, 'sqorder', { s: sq.id, o });
    const a = foe(), b = foe();
    obey(G, 'sqorder', { s: sq.id, o: { k: 'kill', who: a.id } });
    obey(G, 'sqorder', { s: sq.id, o: { k: 'kill', who: b.id } }); // another target does not make them forget
    assert.equal(sq.order.who, b.id);
    for (const f of [a, b]) { f.gone = true; G.unitById.delete(f.id); }
    for (let k = 0; k < 90 && sq.order.k === 'kill'; k++) { live(G, 10, 10); }
    assert.deepEqual(sq.order, o);
  }
});
test('urgent marks come before everyday work, and a second stroke changes the priority', () => {
  const set = prio => { // loose rocks and ripe work beside the moles, and the marks far away
    const G = game(), y = yard(G), far = rect(y.x0 + 30, y.y0 + 18, y.x0 + 33, y.y0 + 20);
    give(G, 'boulder', 'granite', 60, {}, at(y.x0 + 6, y.y0 + 6, y.z));
    addZone(G, 'stock', rect(y.x0 + 8, y.y0 + 4, y.x0 + 17, y.y0 + 9), y.z, { cats: { stone: 1 } });
    for (let x = far.x0; x <= far.x1; x++) for (let k = far.y0; k <= far.y1; k++) C.setTile(G, at(x, k, y.z), T.WALL, M.granite);
    for (const [n, u] of C.folk(G).entries()) u.i = u.from = at(y.x0 + 5 + n, y.y0 + 5, y.z); // beside the rocks
    designate(G, 'dig', far, y.z, 1, prio);
    return { G, y, far };
  };
  const spent = prio => { const { G } = set(prio); let t = 0; while (G.desig.size && t < 6000) { live(G, 25, 25); t += 25; } check(G); return t; };
  const first = spent(-1), usual = spent(0);
  assert.ok(first < 900 && first < usual, `urgent ${first}, normal ${usual}`);
  const { G, y, far } = set(0);
  assert.equal(designate(G, 'dig', far, y.z, 1, 0), 0);
  assert.equal(designate(G, 'dig', far, y.z, 1, -1), 12);
  assert.ok([...G.desig.values()].every(d => d.p === -1));
  const p = C.folk(G)[0]; // the hurt do not wait for the digging
  addWound(G, p, 12, 3, 'cut'); p.abed = 1;
  let tended = false;
  for (let k = 0; k < 40 && !tended; k++) { live(G, 5, 5); tended = C.folk(G).some(u => u.job && u.job.type === 'tend'); }
  assert.ok(tended, 'nobody helped');
});
