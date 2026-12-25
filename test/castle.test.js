// Building above the ground: single parts, whole plans, great works, roofs, archers on walls, and old saves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { W, L, N, T, F, BUILD, TPD } from '../src/data.js';
import * as C from '../src/sim/core.js';
import { PLANS, firstSizes, draft } from '../src/sim/plans.js';
import * as K from '../src/sim/works.js';
import { unmake, signal, roomValue, removeBuilding } from '../src/sim/build.js';
import { designate, addZone } from '../src/sim/zones.js';
import { findPath, sees, range } from '../src/sim/path.js';
import { cover } from '../src/sim/combat.js';
import { addUnit, addFolk } from '../src/sim/units.js';
import { arm, edge } from '../src/sim/foes.js';
import { newSquad, enlist } from '../src/sim/squads.js';
import { setDown, rush } from './tell.js';
import { game, run, give, rect, yard, build, check } from './helpers.js';

const at = (x, y, z) => x + y * W + z * L;
const GOODS = { metal: ['bar', 'iron'], log: ['log', 'oak'], glass: ['glass', 'clear glass'], cloth: ['cloth', 'linen'], bed: ['bed', 'oak'], bell: ['bell', 'bronze'] };
const moles = G => C.folk(G).filter(u => !u.child);
function crew(G) { for (const u of moles(G)) { u.sk.build = 9000; for (const l in u.lab) u.lab[l] = 1; } }
function stock(G, P) { // everything that a plan takes, beside the cart
  const b = K.bill(P);
  for (let q = 0; q < b.any + 60; q++) give(G, 'block', 'granite', 1, {}, G.start + (q % 9) - 4 + W * (((q / 9) | 0) % 9 - 4));
  for (const t in b.parts) for (const [k] of BUILD[t].need) { const [i, m] = GOODS[k] || [k, 'granite']; give(G, i, m, b.parts[t] + 2); }
}
function toil(G, done, most) { // work without hunger, sleep, beasts or bad moods
  for (let k = 0; k < most && !done(); k++) {
    for (const u of [...G.units]) if (u.k !== 'mole') { u.gone = true; }
    G.units = G.units.filter(u => u.k === 'mole');
    for (const u of moles(G)) { u.hu = u.th2 = u.ti = u.stress = 0; u.asleep = false; }
  
    run(G, 20);
  }
  return done();
}
// Every choice that the tool offers for a plan.
function* choices(kind) {
  const p = PLANS[kind], span = r => { const o = []; if (!r) return [undefined]; for (let v = r[0]; v <= r[1]; v += r[2]) o.push(v); return o; };
  for (const a of span(p.a && p.a.slice(1, 4))) for (const b of span(p.b && p.b.slice(1, 4))) for (const f of span(p.f && [p.f[0], p.f[1], 1])) yield { a, b, f, pave: 1, turn: 0 };
}

test('every plan of every size stands on its own feet and can be walked', () => {
  let n = 0;
  for (const kind in PLANS) for (const o of choices(kind)) {
    const P = draft(kind, o), name = `${kind} ${JSON.stringify(o)}`, has = (x, y, k) => P.get(x, y, k), CARRY = new Set(['wall', 'support', 'slit']);
    n++;
    assert.ok(P.w <= 60 && P.h <= 60, name);
    P.eachFit((x, y, k, t) => { assert.ok(BUILD[t], `${name}: ${t}`); assert.ok(['floor', 'open'].includes(has(x, y, k)), `${name}: ${t} has no floor`); });
    P.each((x, y, k, p) => {
      assert.ok(x >= 0 && y >= 0 && x < P.w && y < P.h && k < 9, name);
      if (k && CARRY.has(p)) assert.ok(has(x, y, k - 1) && has(x, y, k - 1) !== 'yard', `${name}: ${p} at ${x},${y},${k} hangs in the air`);
      if (k && p === 'stair') assert.equal(has(x, y, k - 1), 'stair', `${name}: a stair at ${x},${y},${k} leads nowhere`);
    });
    // walk in from the outside, up the stairs and through the doors
    const open = (x, y, k) => { const p = has(x, y, k), f = P.fit.get(P.key(x, y, k)); if (f === 'pane' || f === 'statue') return false; if (p) return !CARRY.has(p) && p !== 'battlement'; return (k && CARRY.has(has(x, y, k - 1))) || (!k); };
    const seen = new Set(), q = [];
    const go = (x, y, k) => { const key = `${x},${y},${k}`; if (x < -1 || y < -1 || x > P.w || y > P.h || seen.has(key) || !open(x, y, k)) return; seen.add(key); q.push([x, y, k]); };
    go(-1, -1, 0);
    while (q.length) {
      const [x, y, k] = q.pop();
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (!a || !b || (open(x + a, y, k) && open(x, y + b, k))) go(x + a, y + b, k);
      if (has(x, y, k) === 'stair') { if (has(x, y, k + 1) === 'stair') go(x, y, k + 1); if (k && has(x, y, k - 1) === 'stair') go(x, y, k - 1); }
    }
    const lost = [];
    P.each((x, y, k, p) => { if ((p === 'floor' || p === 'open' || p === 'stair') && open(x, y, k) && !seen.has(`${x},${y},${k}`)) lost.push([x, y, k]); });
    assert.equal(lost.length, 0, `${name}: nobody can reach ${JSON.stringify(lost.slice(0, 4))}`);
  }
  assert.ok(n > 200, `${n} sizes`);
});
test('a quarter turn keeps every part, and four turns change nothing', () => {
  for (const kind in PLANS) {
    const o = firstSizes(kind), A = draft(kind, o), b = K.bill(A), four = A.turned(4);
    for (let turn = 1; turn < 4; turn++) { const P = draft(kind, { ...o, turn }); assert.deepEqual(K.bill(P), b); assert.equal(P.w, turn % 2 ? A.h : A.w); assert.equal(P.rooms.length, A.rooms.length); }
    assert.equal(A.turned(1).turned(3).c.size, A.c.size);
    A.each((x, y, k, p) => assert.equal(A.turned(1).turned(3).get(x, y, k) === p && four.get(x, y, k) === p, true)) || 0;
    if (A.c.size > 300) continue;
  }
});

for (const [kind, o] of [['house', { a: 9 }], ['tower', { f: 4 }], ['curtain', { a: 15, f: 2, turn: 1 }], ['gatehouse', { turn: 2 }], ['cloister', {}]]) {
  test(`folk raise and furnish a ${PLANS[kind].word}`, () => {
    const G = game(), y = yard(G, 60, 50), P = draft(kind, { ...firstSizes(kind), ...o });
    crew(G); stock(G, P);
    const { work: w, why } = K.startWork(G, kind, { ...firstSizes(kind), ...o }, y.x0 + 3, y.y0 + 3);
    assert.ok(w, why);
    assert.ok(toil(G, () => w.done, 1100), `${kind} stopped at stage ${w.stage}: ${JSON.stringify(w.block)} ${JSON.stringify(K.missing(G, w))}`);
    const p = K.progress(G, w);
    assert.equal(p.n, p.all); assert.equal(p.fit, 0);
    assert.ok(!G.log.some(l => /collapsed/.test(l.txt)), 'it fell down');
    assert.ok(G.log.some(l => l.txt.includes(`${w.name} is finished`)));
    check(G);
    // climb to the highest stair from the yard
    let top = -1;
    for (const c of w.cells) if (c[1] === 'stair' && c[0] > top) top = c[0];
    if (top >= 0) assert.ok(findPath(G, moles(G)[0].i, [top]), 'nobody can climb it');
    const back = C.revive(structuredClone(C.strip(G)));
    assert.deepEqual(back.works, G.works);
    run(back, 200); check(back);
  });
}

test('a wall has a top to walk on, and a roof keeps the rain out until it goes', () => {
  const G = game(), y = yard(G), z = y.z, x = y.x0 + 5, q = y.y0 + 5, i = at(x, q, z);
  assert.ok(G.flag[i] & F.OUTSIDE);
  build(G, 'wall', x, q, z);
  assert.equal(G.tile[i], T.WALL); assert.equal(G.tile[i + L], T.FLOOR); assert.ok(G.flag[i + L] & F.CAP); assert.equal(G.walk[i + L], 1);
  build(G, 'roof', x + 1, q, z + 1);
  assert.ok(!(G.flag[i + 1] & F.OUTSIDE), 'the roof gives no shelter'); assert.ok(G.flag[i + 1 + L] & F.OUTSIDE);
  build(G, 'wall', x, q, z + 1); // a second storey takes the place of the cap
  assert.equal(G.tile[i + L], T.WALL); assert.ok(G.flag[i + 2 * L] & F.CAP);
  unmake(G, i + 1 + L);
  assert.ok(G.flag[i + 1] & F.OUTSIDE, 'the sky did not come back');
  unmake(G, i + L);
  assert.equal(G.tile[i + L], T.FLOOR); assert.equal(G.tile[i + 2 * L], T.AIR); assert.equal(G.walk[i + L], 1);
  unmake(G, i);
  assert.equal(G.tile[i + L], T.AIR); assert.equal(G.tile[i], T.FLOOR);
});
test('what loses its walls comes down, with everything on it', () => {
  const G = game(), y = yard(G), z = y.z, x = y.x0 + 6, q = y.y0 + 6;
  build(G, 'support', x, q, z);
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (a || b) build(G, 'floor', x + a, q + b, z + 1);
  build(G, 'statue', x + 2, q, z + 1);
  const n = G.buildings.size;
  unmake(G, at(x, q, z));
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) assert.equal(G.tile[at(x + a, q + b, z + 1)], T.AIR, `${a},${b} still hangs there`);
  assert.equal(G.buildings.size, n - 1);
  assert.ok(G.flag[at(x + 1, q, z)] & F.OUTSIDE);
  check(G);
});
test('a battlement stops feet but not bolts, and hides the archer', () => {
  const G = game(), y = yard(G), z = y.z, x = y.x0 + 6, q = y.y0 + 8;
  for (let a = 0; a < 5; a++) { build(G, 'wall', x + a, q, z); build(G, 'wall', x + a, q + 1, z); build(G, 'battlement', x + a, q + 1, z + 1); }
  const up = at(x + 2, q, z + 1), far = at(x + 2, q + 7, z), near = at(x + 2, q - 5, z);
  assert.equal(G.walk[at(x + 2, q + 1, z + 1)], 0); assert.equal(G.walk[up], 1);
  assert.ok(sees(G, up, far), 'the archer cannot see over the battlement'); assert.ok(sees(G, far, up)); assert.ok(sees(G, up, near));
  assert.ok(!sees(G, at(x + 2, q - 2, z), at(x + 2, q + 3, z)), 'folk see through the wall');
  assert.ok(range(up, far) > 7);
  assert.ok(cover(G, far, up) && !cover(G, far, near), 'no cover behind the battlement');
});
test('archers on a wall shoot the foes below, and stay where they are', () => {
  let hits = 0, shots = 0;
  for (const seed of [5, 7, 11]) {
    const G = game(seed), y = yard(G), z = y.z, x = y.x0 + 10, q = y.y0 + 12;
    for (let a = 0; a < 7; a++) { build(G, 'wall', x + a, q, z); build(G, 'wall', x + a, q + 1, z); build(G, 'battlement', x + a, q + 1, z + 1); }
    const post = at(x + 3, q, z + 1), sq = newSquad(G), men = moles(G).slice(0, 3);
    sq.uni = 'archer'; sq.order = { k: 'station', at: post };
    men.forEach((u, k) => {
      enlist(G, u, sq); u.sk.shot = 6000; u.job = null; u.i = u.from = post + k - 1; arm(G, u, 'bow', 'oak', 2);
      const it = C.addItem(G, 'bolt', 'iron', -1, { n: 40 }); it.res = it.held = u.id; u.eq.quiver = it.id;
    });
    const foe = addUnit(G, 'rat', at(x + 3, q + 8, z), { raid: 1, until: G.tick + 9000 });
    const cut = foe.blood;
    for (let k = 0; k < 250 && !foe.gone; k++) { for (const u of men) u.hu = u.th2 = u.ti = 0; foe.cd = 5; foe.i = foe.from = at(x + 3, q + 8, z); run(G, 1); shots += G.shots.length ? 1 : 0; }
    if (foe.gone || foe.blood < cut || foe.wo.length) hits++;
    for (const u of men) assert.ok(u.gone || ((u.i / L) | 0) === z + 1, `${u.name} left the wall`);
  }
  assert.ok(shots > 0, 'nobody shot'); assert.equal(hits, 3);
});
test('a lever drops the portcullis, and glass and banners make a room finer', () => {
  const G = game(), y = yard(G), z = y.z, x = y.x0 + 5, q = y.y0 + 5;
  const p = build(G, 'portcullis', x, q, z, { ch: 3 }), i = p.tiles[0];
  assert.equal(G.walk[i], 1);
  signal(G, 3, p); assert.equal(G.walk[i], 0); assert.ok(sees(G, i - 2, i + 2), 'bolts cannot pass the bars');
  signal(G, 2, p); assert.equal(G.walk[i], 0);
  signal(G, 3, p); assert.equal(G.walk[i], 1);
  for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) { const rim = a % 6 === 0 || b % 6 === 0; if (rim && !(a === 3 && b === 0) && !(a === 3 && b === 6)) build(G, 'wall', x + 8 + a, q + b, z); }
  for (let a = 1; a < 6; a++) for (let b = 1; b < 6; b++) build(G, 'roof', x + 8 + a, q + b, z + 1);
  build(G, 'door', x + 11, q, z);
  const mid = at(x + 11, q + 3, z), bare = (build(G, 'door', x + 11, q + 6, z), G.roomCache.clear(), roomValue(G, mid));
  removeBuilding(G, G.buildings.get(G.bAt[at(x + 11, q + 6, z)]), false);
  const w = build(G, 'pane', x + 11, q + 6, z);
  G.roomCache.clear();
  assert.ok(roomValue(G, mid) > bare + 10, `${roomValue(G, mid)} against ${bare}`);
  assert.equal(G.walk[w.tiles[0]], 0);
});

test('a plan says why it does not fit, and clears trees by itself', () => {
  const G = game(), y = yard(G, 40, 26), P = draft('tower', firstSizes('tower')), sv = (a, b) => K.survey(G, P, a, b);
  assert.equal(sv(y.x0 + 5, y.y0 + 5).why, ''); assert.equal(sv(y.x0 + 5, y.y0 + 5).z, y.z);
  assert.match(sv(0, 20).why, /edge/);
  const i = at(y.x0 + 6, y.y0 + 6, y.z);
  G.water[i] = 6; assert.match(sv(y.x0 + 5, y.y0 + 5).why, /water/); assert.equal(sv(y.x0 + 5, y.y0 + 5).bad.size, 1); G.water[i] = 0;
  build(G, 'statue', y.x0 + 6, y.y0 + 6, y.z); assert.match(sv(y.x0 + 5, y.y0 + 5).why, /built/);
  assert.ok(K.startWork(G, 'tower', firstSizes('tower'), y.x0 + 5, y.y0 + 5).why); assert.equal(G.works.length, 0);
  const t = at(y.x0 + 16, y.y0 + 6, y.z);
  C.setTile(G, t, T.TREE);
  const { work } = K.startWork(G, 'tower', firstSizes('tower'), y.x0 + 14, y.y0 + 5);
  assert.ok(work); crew(G); stock(G, P); // the tree lies on the plan
  assert.ok(toil(G, () => work.up, 900), JSON.stringify(work.block));
  assert.equal(G.tile[t], T.FLOOR);
});
test('pause, leave out, stop, mend and order', () => {
  const G = game(), y = yard(G), o = firstSizes('house'), P = draft('house', o);
  crew(G); stock(G, P);
  const { work: w } = K.startWork(G, 'house', { ...o, mat: 'blocks' }, y.x0 + 2, y.y0 + 2), mine = () => [...G.buildings.values()].filter(b => b.wk === w.id);
  const first = mine().length; assert.ok(first > 4 && first <= K.AT_ONCE);
  assert.ok(mine().every(b => b.mat === 'blocks'));
  K.hold(G, w, true); assert.equal(mine().filter(b => !b.built).length, 0); run(G, 100); assert.equal(mine().length, 0);
  K.hold(G, w, false); assert.ok(mine().length > 0);
  const c = w.cells.find(q => q[1] === 'wall'), all = K.progress(G, w).all;
  assert.equal(K.leaveOut(G, c[0]), 1); assert.equal(K.progress(G, w).all, all - 1); assert.equal(K.pending(G, c[0]), null);
  assert.ok(toil(G, () => w.done, 900), JSON.stringify([w.stage, w.block, K.missing(G, w)]));
  assert.notEqual(G.tile[c[0]], T.WALL, 'the tile left out was built');
  const gone = w.cells.find(q => q[1] === 'wall')[0], news = G.log.filter(l => /is finished/.test(l.txt)).length;
  unmake(G, gone);
  const p = K.progress(G, w); assert.ok(p.n < p.all);
  give(G, 'block', 'granite', 20);
  K.mend(G, w);
  assert.ok(toil(G, () => w.done, 300)); assert.equal(G.tile[gone], T.WALL);
  assert.equal(G.log.filter(l => /is finished/.test(l.txt)).length, news, 'the same news came twice');
  const s = K.startWork(G, 'tower', firstSizes('tower'), y.x0 + 20, y.y0 + 2).work;
  for (const it of [...C.ofType(G, 'door')]) C.delItem(G, it);
  assert.ok(K.shortOf(G, s).some(q => q[0] === 'door'));
  assert.match(K.orderFor(G, 'door', 3).why, /You need/);
  const shop = build(G, 'mason', y.x0 + 12, y.y0 + 15, y.z);
  assert.equal(K.orderFor(G, 'block', 10).shop, 'mason'); assert.equal(shop.orders[0].n, 3);
  K.orderFor(G, 'block', 10); assert.equal(shop.orders.length, 1);
  K.dropWork(G, s); assert.ok(!G.works.includes(s)); assert.ok(![...G.buildings.values()].some(b => b.wk === s.id && !b.built));
  check(G);
});
test('a door on a hillside gets a way out, and a cliff is refused', () => {
  const G = game(), y = yard(G), z = y.z, x0 = y.x0 + 10, y0 = y.y0 + 6, o = firstSizes('tower'), P = draft('tower', o), hill = (a, b, h) => {
    for (let k = 0; k < h; k++) C.setTile(G, at(a, b, z + k), T.WALL, G.mat[at(a, b, z - 1)]);
    C.setTile(G, at(a, b, z + h), T.FLOOR, G.mat[at(a, b, z - 1)]); G.surf[a + b * W] = z + h; G.seen[at(a, b, z + h)] = 1;
  };
  for (let a = x0 - 1; a < x0 + 8; a++) for (let b = y0 + 3; b < y0 + 12; b++) hill(a, b, 1); // higher ground in front, and under the front wall
  for (let a = x0 - 2; a < x0 + 9; a++) for (let b = y0 + 2; b < y0 + 13; b++) { const i = at(a, b, z); if (G.tile[i] === T.FLOOR) C.setTile(G, i, T.RAMP); }
  crew(G); stock(G, P);
  const s = K.survey(G, P, x0, y0);
  assert.equal(s.why, ''); assert.equal(s.steps.length, 1);
  const { work: w } = K.startWork(G, 'tower', o, x0, y0);
  assert.ok(toil(G, () => w.up, 1500), JSON.stringify([w.stage, w.block]));
  const c = C.comps(G); let stair = -1;
  for (const q of w.cells) if (q[1] === 'stair') stair = Math.max(stair, q[0]);
  assert.equal(c[stair], c[at(x0 + 2, y0 + 9, z + 1)], 'nobody can get in from the hill');
  const far = y.x0 + 25;
  for (let a = far - 1; a < far + 7; a++) for (let b = y0 + 5; b < y0 + 9; b++) hill(a, b, 3);
  assert.match(K.survey(G, P, far, y0).why, /cliff/);
  check(G);
});
test('two plans never share ground, and nobody is left on a wall or shut in', () => {
  const G = game(), y = yard(G), z = y.z, o = firstSizes('house');
  const { work: w } = K.startWork(G, 'house', o, y.x0 + 4, y.y0 + 4);
  assert.match(K.startWork(G, 'tower', firstSizes('tower'), y.x0 + 8, y.y0 + 6).why, /Another plan/);
  assert.ok(K.startWork(G, 'tower', firstSizes('tower'), y.x0 + 14, y.y0 + 4).work);
  for (let k = 0; k < 2; k++) build(G, 'wall', y.x0 + 15, y.y0 + 12, z + k);
  const u = moles(G)[0], top = at(y.x0 + 15, y.y0 + 12, z + 2);
  G.works[1].size[4] = 20;
  u.job = null; u.i = u.from = top; u.path = null;
  C.comps(G);
  for (let k = 0; k < 40; k++) { u.job = null; u.asleep = false; K.worksTick(G); }
  assert.notEqual(u.i, top, 'left on the wall'); assert.equal((u.i / L) | 0, z);
  K.dropWork(G, w); assert.equal(K.startWork(G, 'tower', firstSizes('tower'), y.x0 + 4, y.y0 + 4).why, undefined);
});
test('a great work takes only a share of the folk', () => {
  const most = hands => {
    const G = game(), y = yard(G, 60, 50), P = draft('keep', firstSizes('keep'));
    for (let k = 0; k < 13; k++) addFolk(G, G.start, {});
    crew(G); stock(G, P); give(G, 'meal', 'oak', 40, { n: 5 }); give(G, 'drink', 'oak', 40, { n: 5 });
    for (let k = 0; k < 60; k++) for (const u of moles(G)) u.lab.haul = 0;
    const { work: w } = K.startWork(G, 'keep', firstSizes('keep'), y.x0 + 3, y.y0 + 3); w.hands = hands;
    let sum = 0;
    for (let k = 0; k < 60; k++) { for (const u of moles(G)) { u.hu = u.th2 = u.ti = 0; u.asleep = false; } run(G, 10); sum += moles(G).filter(u => u.job && u.job.type === 'build').length; }
    return sum / 60;
  };
  assert.ok(most(0) <= most(2) + .5);
});
test('a run of wall goes up several levels, or only round the edge', () => {
  const G = game(), y = yard(G), z = y.z, r = rect(y.x0 + 3, y.y0 + 3, y.x0 + 9, y.y0 + 8);
  crew(G); give(G, 'block', 'granite', 120);
  const { work: w } = K.startRun(G, 'wall', r, z, 3, 1, null);
  assert.equal(w.cells.length, 22 * 3);
  assert.ok(toil(G, () => !G.works.includes(w), 900), 'the run is still in the list');
  for (let k = 0; k < 3; k++) { assert.equal(G.tile[at(r.x0, r.y0, z + k)], T.WALL); assert.equal(G.tile[at(r.x1, r.y0 + 2, z + k)], T.WALL); assert.notEqual(G.tile[at(r.x0 + 2, r.y0 + 2, z + k)], T.WALL); }
  assert.ok(K.startRun(G, 'wall', r, z, 2, 1, null).why, 'walls went on top of walls');
  assert.equal(designate(G, 'unmake', r, z + 2), 22);
});
test('an old save learns what a roof is', () => {
  const G = game(), y = yard(G), z = y.z, x = y.x0 + 5, q = y.y0 + 5, i = at(x, q, z);
  build(G, 'floor', x, q, z + 1);
  G.flag[i] |= F.OUTSIDE; // as version 2.3 left it
  const o = structuredClone(C.strip(G));
  delete o.works;
  const R = C.revive(o);
  assert.deepEqual(R.works, []); assert.ok(!(R.flag[i] & F.OUTSIDE)); assert.ok(R.flag[i + 1] & F.OUTSIDE);
  run(R, TPD / 4); check(R);
});
test('a castle in a living burrow survives a month of play', () => {
  const G = game(9), y = yard(G, 60, 50), P = draft('castle', firstSizes('castle'));
  crew(G); stock(G, P);
  const r = K.startWork(G, 'castle', { ...firstSizes('castle'), mat: 'stone' }, y.x0 + 2, y.y0 + 2);
  assert.ok(r.work, r.why);
  G.peace = false;
  for (let d = 0; d < 28 && !G.over; d++) { run(G, TPD); check(G); }
  const p = K.progress(G, r.work);
  assert.ok(p.n > 40, `${p.n} of ${p.all}`);
  for (let i = 0; i < N; i++) if (G.flag[i] & F.CAP) assert.equal(G.tile[i], T.FLOOR);
});
test('a plan does not take a farm, or the ground outside a door', () => {
  const G = game(), y = yard(G), o = firstSizes('house'), P = draft('house', o), sv = (a, b) => K.survey(G, P, a, b);
  const farm = addZone(G, 'farm', { x0: y.x0 + 6, y0: y.y0 + 6, x1: y.x0 + 8, y1: y.y0 + 8 }, y.z);
  assert.ok(farm);
  assert.match(sv(y.x0 + 5, y.y0 + 5).why, /farm/i);
  assert.equal(sv(y.x0 + 20, y.y0 + 5).why, '');
  for (let a = 0; a < P.w; a++) build(G, 'wall', y.x0 + 20 + a, y.y0 + 5 + P.h, y.z);
  assert.notEqual(sv(y.x0 + 20, y.y0 + 5).why, '', 'a door opens on a wall');
});
test('a wall on the first tile of the burrow stops nobody from coming or going', () => {
  const G = game();
  give(G, 'block', 'granite', 5);
  assert.equal(C.meeting(G), G.start);
  const had = K.inStore(G, 'blocks'); assert.ok(had >= 5);
  C.setTile(G, G.start, T.FORT, 'granite');
  assert.equal(K.inStore(G, 'blocks'), had - 5, 'goods inside a wall are counted');
  const m = C.meeting(G), c = C.comps(G);
  assert.notEqual(m, G.start); assert.equal(G.walk[m], 1);
  assert.equal(c[m], c[C.folk(G)[0].i]);
  for (let k = 0; k < 20; k++) { const e = edge(G); assert.ok(e >= 0); assert.equal(c[e], c[m], 'visitors land where they cannot walk in'); }
  run(G, 400); check(G);
});
test('castles and abbeys stand on wild ground, and folk reach every storey', () => {
  let built = 0;
  for (const seed of [21, 5, 3, 9]) for (const kind of ['castle', 'abbey']) {
    const G = game(seed), w = setDown(G, kind);
    if (!w) continue; // some land has no room for a whole abbey
    rush(G, w);
    assert.ok(w.done, `${kind} on land ${seed}: ${JSON.stringify([w.stage, w.block])}`);
    G.compDirty = true; G.tick += 9;
    const c = C.comps(G), home = c[C.meeting(G)], levels = new Set();
    for (const q of w.cells) if (q[1] === 'stair') { assert.equal(c[q[0]], home, `a stair of the ${kind} on land ${seed} is cut off`); levels.add((q[0] / L) | 0); }
    assert.ok(levels.size >= 3);
    run(G, 200); check(G); built++;
  }
  assert.ok(built >= 6, `${built} built`);
});
