// The tales of the burrow: feasts, the old riddle, the warlord, the great bell and the tapestry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { W, L, M, TPD, BUILD, ITEMS } from '../src/data.js';
import * as C from '../src/sim/core.js';
import { encode, decode } from '../src/store.js';
import { designate, addZone } from '../src/sim/zones.js';
import { addOrder, removeBuilding } from '../src/sim/build.js';
import { addUnit } from '../src/sim/units.js';
import { die, weaponOf } from '../src/sim/combat.js';
import { answer } from '../src/sim/visitors.js';
import { callFeast, feastBar, feastTick, feastWord, menuOf } from '../src/sim/feast.js';
import { COUNT, newRiddle, hintsOf, ponder, markSearch, goalOf, heroBlades, giveBlade } from '../src/sim/riddle.js';
import { newLord, lordDay, reply, siege, tributeOf, tributeWords, TRAITS } from '../src/sim/warlord.js';
import { COMPANY, SWORN, askBell, befriend, hamperBar, pactsOf, sendHamper } from '../src/sim/bell.js';
import { sceneOf, untold, wantNext } from '../src/sim/tapestry.js';
import { Bot, start } from './bot.js';
import { game, run, give, rect, yard, build, comfort, check } from './helpers.js';

const live = (G, n, each = 50) => { for (let k = 0; k < n && !G.over; k += each) { comfort(G); run(G, each); } };
const until = (G, n, ok) => { for (let k = 0; k < n && !ok(); k += 25) { comfort(G); run(G, 25); } return ok(); };
const logged = (G, re) => G.log.some(l => re.test(l.txt));
const hush = G => { for (const u of C.folk(G)) u.relic = 1; }; // keep the Hum away

// ---- the great table ----
function larder(G) {
  const n = C.folk(G).length;
  give(G, 'meal', M.nothing, 3, { n, q: 3, dish: 'a turnip stew' }); give(G, 'drink', M.gloomcap, 2, { n: 10, drink: 'gloomcap stout' }); give(G, 'flour', M.barrowcorn, 6); give(G, 'cheese', M.nothing, 6); give(G, 'honey', M.nothing, 6); give(G, 'crop', M['field turnip'], 6);
}
test('the player can call a feast, and it uses up the food on its menu', () => {
  const G = game(), y = yard(G);
  hush(G);
  assert.match(feastBar(G), /tavern/);
  addZone(G, 'tavern', rect(y.x0 + 2, y.y0 + 2, y.x0 + 9, y.y0 + 7), y.z);
  for (const t of ['meal']) for (const it of [...C.ofType(G, t)]) C.delItem(G, it);
  assert.match(feastBar(G), /hot meal/);
  larder(G);
  assert.equal(feastBar(G), '');
  const menu = menuOf(G).filter(m => m.ok), sum = t => [...C.ofType(G, t)].reduce((a, it) => a + it.n, 0), flour = sum('flour');
  assert.ok(menu.length >= 5, `${menu.length} courses`);
  assert.ok(callFeast(G));
  assert.ok(!callFeast(G), 'two feasts at once');
  assert.deepEqual(G.feast.menu, menu.map(m => m.dish), 'the feast serves what the menu said');
  assert.ok(sum('flour') < flour, 'no flour was used');
  assert.ok(until(G, TPD * 2, () => !G.feast), 'the feast never ends');
  const f = G.feasts[0];
  assert.ok(f.score > 40 && feastWord(f.score));
  assert.ok(f.toast && f.song && f.tale && f.champ, JSON.stringify(f));
  assert.ok(C.folk(G).some(u => u.th.some(t => t.k === 'party')), 'nobody enjoyed it');
  assert.match(feastBar(G), /still full/);
  check(G);
});
test('a feast from an older save ends without trouble', () => {
  const G = game();
  G.feast = { n: 'Harvest Table', at: [G.start], z: 'hall', end: G.tick + 200 };
  live(G, 400);
  assert.equal(G.feast, null);
  G.feast = { n: 'Harvest Table', at: [G.start], z: 'hall', end: G.tick };
  feastTick(G);
  assert.equal(G.feast, null);
});

// ---- the riddle ----
const word = l => Number(Object.keys(COUNT).find(n => l.toLowerCase().startsWith(COUNT[n].toLowerCase())));
const TURN = { dawn: 1, dusk: -1, snows: -W, noon: W }, FACE = [[/morning sun/, 1], [/evening sun/, -1], [/snow/, -W], [/noonday/, W]];
function solve(r) { // read the verses as a player must, and use nothing else
  const [, b, c] = r.verses, first = FACE.find(f => f[0].test(b[1]))[1], second = TURN[b[4].match(/the (\w+) and/)[1]];
  const col = r.stone % L + first * word(b[3]) + second * word(b[5]);
  return { col, down: word(c[3]), side: TURN[c[4].match(/the (\w+),/)[1]] * word(c[5]) };
}
test('the verses lead to the blade, step by step', () => {
  for (const seed of [2, 5, 7]) {
    const G = game(seed);
    hush(G);
    assert.ok(newRiddle(G), `seed ${seed} has no trail`);
    const r = G.riddle, s = solve(r);
    assert.equal(s.col, r.spot % L, 'the second verse points to the casket');
    assert.equal(r.spot + s.side - s.down * L, r.tomb, 'the third verse points to the tomb');
    for (let k = 0; k < 3; k++) assert.equal(hintsOf(G, r, k).length, 2);
    assert.equal(G.seen[r.tomb], 0, 'the tomb is hidden');
    // A wrong place costs a search and nothing else.
    markSearch(G, G.start);
    assert.ok(until(G, 4000, () => r.tries === 1), 'nobody searched');
    assert.equal(r.step, 0);
    // Thinking gives a hint.
    assert.ok(ponder(G)); assert.ok(!ponder(G));
    assert.ok(until(G, TPD * 2, () => r.hints[0] === 1), 'nobody thought about it');
    markSearch(G, r.stone);
    assert.ok(until(G, 6000, () => r.step === 1), 'the stone was not read');
    markSearch(G, r.spot);
    assert.ok(until(G, 6000, () => r.step === 2), 'the casket was not found');
    assert.match(markSearch(G, r.tomb), /dig a way/);
    designate(G, 'stair', rect(C.X(r.spot), C.Y(r.spot), C.X(r.spot), C.Y(r.spot)), C.Z(r.spot), C.Z(r.spot) - C.Z(r.tomb) + 1);
    const go = () => { designate(G, 'dig', rect(Math.min(C.X(r.spot), C.X(r.tomb)), Math.min(C.Y(r.spot), C.Y(r.tomb)), Math.max(C.X(r.spot), C.X(r.tomb)), Math.max(C.Y(r.spot), C.Y(r.tomb))), C.Z(r.tomb)); };
    go();
    for (let k = 0; k < 40 && !r.done; k++) { live(G, 1000); designate(G, 'stair', rect(C.X(r.spot), C.Y(r.spot), C.X(r.spot), C.Y(r.spot)), C.Z(r.spot), C.Z(r.spot) - C.Z(r.tomb) + 1); go(); if (r.mark < 0) markSearch(G, r.tomb); }
    assert.ok(r.done, `seed ${seed}: the blade was not found`);
    const [it] = heroBlades(G);
    assert.equal(it.name, r.name);
    assert.equal(G.world.relics[r.rid].state, 'held at');
    // Somebody bears it, and somebody else takes it up when they fall.
    assert.ok(until(G, 4000, () => { const u = G.unitById.get(it.bearer); return u && u.eq.weapon === it.id; }), 'nobody took it up');
    const u = G.unitById.get(it.bearer), other = C.folk(G).find(q => q !== u && !q.child);
    assert.equal(weaponOf(G, u), it);
    giveBlade(G, it, other);
    assert.ok(until(G, 4000, () => other.eq.weapon === it.id), 'it did not change paws');
    assert.notEqual(u.eq.weapon, it.id);
    die(G, other, 'was slain');
    assert.ok(until(G, 6000, () => it.bearer !== other.id && G.unitById.get(it.bearer).eq.weapon === it.id), 'nobody took it up again');
    check(G);
  }
});

// ---- the warlord ----
const foes = G => G.units.filter(u => u.raid && !u.gone);
function warned(seed = 5) { const G = game(seed); G.peace = false; hush(G); newLord(G); G.lord.next = 0; lordDay(G); return G; }
test('a warlord asks for tribute, and can be paid', () => {
  const G = warned(), L0 = G.lord;
  assert.equal(L0.plan, 'asked');
  assert.ok(TRAITS[L0.trait]);
  assert.equal(G.petitions.filter(p => p.k === 'tribute').length, 1);
  give(G, 'trinket', M.gold, 30, { q: 2 });
  const t = tributeOf(G), had = t.list.length;
  assert.ok(t.ok && t.sum >= L0.ask.v && had && tributeWords(t.list));
  assert.ok(reply(G, true));
  assert.ok(t.list.every(it => !G.items.has(it.id)), 'the tribute was not sent');
  assert.equal(L0.plan, 'away'); assert.equal(L0.paid, 1); assert.equal(G.petitions.length, 0);
  check(G);
});
test('a tribute that the stores cannot meet is not taken', () => {
  const G = warned();
  G.lord.ask.v = 1e6;
  const n = G.items.size;
  assert.ok(!reply(G, true));
  assert.equal(G.items.size, n); assert.equal(G.lord.plan, 'asked');
  G.tick += TPD * 4; lordDay(G); // silence is an answer
  assert.equal(G.lord.plan, 'march'); assert.equal(G.petitions.length, 0);
});
test('a refused warlord marches, and a hurt one runs, keeps the scar and returns', () => {
  const G = warned(), L0 = G.lord;
  L0.trait = 'cunning';
  answer(G, L0.ask.id, false);
  assert.equal(L0.plan, 'march');
  assert.ok(siege(G, 6));
  const u = G.units.find(q => q.lord);
  assert.equal(foes(G).length, 7); assert.equal(u.name, L0.n);
  assert.ok(!siege(G, 6), 'two sieges at once');
  u.blood *= .2;
  assert.ok((run(G, 200), L0.scars.length === 1), 'no scar');
  for (const q of foes(G)) q.until = 0;
  G.peace = true;
  for (let k = 0; k < TPD * 6 && L0.plan === 'siege'; k += 100) { comfort(G); run(G, 100); if (!foes(G).length) { G.peace = false; lordDay(G); G.peace = true; } }
  assert.equal(L0.plan, 'away'); assert.equal(L0.power, 1);
  check(G);
});
test('the death of a warlord breaks the horde and frees captives', () => {
  const G = warned(), L0 = G.lord;
  reply(G, false); siege(G, 5);
  const u = G.units.find(q => q.lord), by = C.folk(G).find(q => !q.child), n = C.folk(G).length;
  die(G, u, 'was slain', by);
  assert.ok(L0.dead); assert.equal(L0.by, by.name);
  assert.ok([...G.items.values()].some(it => /banner/.test(it.name || '')));
  const p = G.petitions.find(q => q.k === 'captives');
  assert.ok(p && p.c > 1);
  G.peace = true;
  answer(G, p.id, true);
  assert.equal(C.folk(G).length, n + p.c);
  assert.ok(until(G, TPD * 5, () => !foes(G).length), 'the horde did not leave');
  check(G);
});

// ---- the bell ----
test('sworn friends answer the bell, fight and go home', () => {
  const G = game(5), y = yard(G);
  hush(G);
  const b = build(G, 'bell', y.x0 + 6, y.y0 + 6, y.z);
  assert.ok(!G.pacts || !pactsOf(G).some(p => p.sworn));
  befriend(G, 100);
  assert.ok(pactsOf(G).every(p => p.sworn && p.trust >= SWORN));
  const more = () => { if (!G.foes.some(q => !q.gone)) addUnit(G, 'weasel', y.x0 + 1 + (y.y0 + 1) * W + y.z * L, { until: G.tick + TPD * 4, raid: 1 }); return true; };
  more();
  G.raid = { n: 1, k0: G.stats.deaths, civ: null, t: G.tick };
  askBell(G, 'danger');
  assert.ok(until(G, 3000, () => G.stats.rings), 'nobody rang it');
  assert.ok(until(G, 3000, () => more() && G.units.some(u => u.k === 'ally')), 'nobody came');
  assert.ok(until(G, 2000, () => more() && pactsOf(G).every(p => p.helped)), JSON.stringify(G.coming));
  const l = G.units.filter(u => u.k === 'ally');
  for (const k of Object.keys(COMPANY)) assert.ok(l.some(u => u.co === k), k);
  for (const f of G.units.filter(q => q.k === 'weasel' && !q.gone)) die(G, f, 'was slain', l[0]);
  assert.ok(until(G, TPD * 6, () => !G.units.some(u => u.k === 'ally' && !u.gone)), 'they never left');
  assert.ok(pactsOf(G).every(p => !p.here));
  assert.ok(!b.pull);
  check(G);
});
test('the bell tolls for the dead, and a still bell does not', () => {
  const G = game(5), y = yard(G), b = build(G, 'bell', y.x0 + 6, y.y0 + 6, y.z);
  hush(G);
  b.still = 1;
  die(G, C.folk(G)[0], 'was slain');
  live(G, 1500);
  assert.ok(!logged(G, /tolls/));
  b.still = 0;
  die(G, C.folk(G)[0], 'was slain');
  assert.ok(until(G, 3000, () => logged(G, /The bell tolls for/)), 'silence');
});
test('a hamper costs food and wins trust', () => {
  const G = game(5);
  for (const t of ['meal', 'drink']) for (const it of [...C.ofType(G, t)]) C.delItem(G, it);
  assert.match(hamperBar(G, 'otter'), /You need at least/);
  give(G, 'meal', M.nothing, 5, { n: 5 }); give(G, 'drink', M.gloomcap, 5, { n: 5 });
  const t0 = pactsOf(G).map(p => p.trust);
  assert.ok(sendHamper(G, 'otter'));
  assert.equal([...C.ofType(G, 'meal')].reduce((a, it) => a + it.n, 0), 19);
  assert.equal(pactsOf(G)[0].trust, t0[0] + 12); assert.equal(pactsOf(G)[1].trust, t0[1]);
  assert.match(hamperBar(G, 'otter'), /still eating/);
});

// ---- the tapestry ----
test('weavers sew what happened here, and the panels hang', () => {
  const G = game(5), y = yard(G), loom = build(G, 'loom', y.x0 + 2, y.y0 + 2, y.z), b = build(G, 'tapestry', y.x0 + 10, y.y0 + 3, y.z);
  hush(G);
  assert.equal(sceneOf(untold(G)[0].t), 'found');
  C.chronicle(G, `Skarn and the Long Horde marched on {s${G.home}} with 9 warriors.`);
  C.chronicle(G, `Moss Digger and Fern Digger were wed at {s${G.home}}.`);
  const wed = untold(G).find(e => /wed/.test(e.t));
  wantNext(G, wed);
  assert.equal(untold(G)[0], wed);
  give(G, 'cloth', M.linen, 4); give(G, 'thread', M.linen, 8);
  for (const u of C.folk(G)) for (const l in u.lab) u.lab[l] = 1;
  addOrder(G, loom, 'l_panel', 'n', 4);
  assert.ok(until(G, TPD * 4, () => (b.panels || []).length === 4), `${(b.panels || []).length} panels hang`);
  assert.deepEqual(b.panels.map(p => p.sc).slice(0, 1), ['wed']);
  assert.deepEqual(new Set(b.panels.map(p => p.sc)), new Set(['wed', 'found', 'lord', 'leaf']));
  for (const p of b.panels) assert.ok(p.txt && !/[{}]|undefined/.test(p.txt), p.txt);
  assert.ok(b.v > 100);
  removeBuilding(G, b);
  assert.equal([...C.ofType(G, 'panel')].filter(it => it.panel).length, 4, 'the panels were lost');
  check(G);
});
test('every kind of event has a picture, and every new building and good is real', () => {
  const G = start(3);
  new Bot(G).run(30);
  for (const e of untold(G)) assert.ok(sceneOf(e.t));
  for (const k of ['bell', 'tapestry', 'waystone', 'cairn']) assert.ok(BUILD[k]);
  assert.ok(ITEMS.bell && ITEMS.panel);
});

// ---- saves ----
test('a save in the middle of every tale continues exactly', () => {
  const G = start(5);
  new Bot(G).run(12);
  G.peace = false;
  newRiddle(G); ponder(G); markSearch(G, goalOf(G.riddle)); befriend(G, 100); newLord(G); siege(G, 5);
  G.coming.push({ k: 'hare', t: G.tick + 50 });
  run(G, 300);
  const s = encode(C.strip(G)), A = C.revive(decode(s)), B = C.revive(decode(s)), D = C.revive(structuredClone(C.strip(G)));
  for (const Q of [A, B, D]) run(Q, 1500);
  for (const Q of [B, D]) { assert.equal(Q.rng.s ?? Q.rng, A.rng.s ?? A.rng); assert.equal(Q.units.length, A.units.length); assert.deepEqual(Q.lord, A.lord); assert.deepEqual(Q.riddle, A.riddle); assert.deepEqual(Q.pacts, A.pacts); assert.deepEqual(Q.units.map(u => u.i), A.units.map(u => u.i)); }
  check(A);
});
test('a save from before the tales gains them', () => {
  const G = start(5);
  new Bot(G).run(6);
  const o = decode(encode(C.strip(G)));
  for (const k of ['feasts', 'riddle', 'blades', 'lord', 'coming', 'pacts']) delete o[k];
  const A = C.revive(o);
  assert.deepEqual(A.feasts, []); assert.equal(A.blades, 0);
  new Bot(A).run(6);
  check(A);
});
