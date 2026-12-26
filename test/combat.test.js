// Bodies, wounds and fighting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BODIES } from '../src/data.js';
import * as C from '../src/sim/core.js';
import * as B from '../src/sim/body.js';
import { attack } from '../src/sim/combat.js';
import { addUnit } from '../src/sim/units.js';
import { careStep } from '../src/sim/jobs.js';
import { game } from './helpers.js';

const fighter = (o = {}) => { const G = game(5), u = C.folk(G)[0]; Object.assign(u, o); return [G, u]; };
const at = (u, n) => B.partsOf(u).findIndex(p => p.n === n);
test('every body is well formed', () => {
  for (const [k, P] of Object.entries(BODIES)) {
    assert.equal(new Set(P.map(p => p.n)).size, P.length, `${k} repeats a part`);
    assert.ok(P.some(p => /[vb]/.test(p.f)), `${k} cannot be slain`);
    for (const p of P) assert.ok(p.up === -1 || P[p.up], `${k}: ${p.n} hangs from nothing`);
  }
  assert.ok(BODIES.folk.length > 50);
});
test('a lost arm takes the paw and its claws, and the grip with them', () => {
  const [G, u] = fighter();
  B.addWound(G, u, at(u, 'left thumb claw'), 2, 'cut');
  B.addWound(G, u, at(u, 'left arm'), 5, 'cut');
  assert.equal(u.paws, 1);
  assert.ok(B.lost(u, at(u, 'left thumb claw')) && !B.lost(u, at(u, 'right thumb claw')));
  assert.equal(u.wo.length, 1, 'wounds on lost parts go with them');
});
test('a paw needs its claws, and a spine carries everything', () => {
  const [G, u] = fighter();
  for (const c of ['thumb', 'fore', 'middle']) B.addWound(G, u, at(u, `right ${c} claw`), 5, 'cut');
  assert.equal(u.paws, 1);
  B.addWound(G, u, at(u, 'lower spine'), 3, 'pierce');
  assert.equal(u.legs, 0);
  assert.ok(B.downed(G, u));
});
test('deep wounds heal into scars', () => {
  const [G, u] = fighter();
  B.addWound(G, u, at(u, 'chest'), 3, 'cut').by = 'a rat';
  for (let k = 0; k < 400 && u.wo.length; k++) B.mend(G, u, 1);
  assert.equal(u.wo.length, 0);
  assert.match(B.scarText(u, u.scars[0]), /long scar on the chest, from a rat/);
});
test('fights show the whole range of moves and never write nonsense', () => {
  const G = game(5), seen = new Set(), all = [];
  for (let r = 0; r < 120; r++) {
    const a = C.folk(G)[0], kinds = ['rat', 'wolfling', 'wildcat', 'lesser', 'adder', 'husk', 'unlit', 'gloomspider', 'crow'], b = addUnit(G, kinds[r % kinds.length], a.i, { lvl: r % 6 });
    Object.assign(a, { wo: [], blood: 100, out: 0, prone: 0, wd: 100, scars: [] });
    B.refresh(a);
    G.combat = [];
    for (let t = 0; t < 60 && !a.gone && !b.gone; t++) { G.tick += 4; attack(G, a, b); if (!b.gone && !a.gone) attack(G, b, a); }
    for (const l of G.combat) { all.push(l.txt); assert.ok(!/undefined|NaN|null|\s{2}/.test(l.txt), l.txt); }
    G.units = G.units.filter(u => u !== b);
    if (a.gone) G.units = G.units.filter(u => u !== a);
    if (C.folk(G).length < 2) break;
  }
  for (const w of ['breaks free', 'grabs', 'throws', 'holds it tight', 'teeth', 'gasping', 'full strength', 'darts in']) if (all.some(t => t.includes(w))) seen.add(w);
  assert.ok(seen.size >= 6, `only saw ${[...seen].join(', ')}`);
});
test('a doctor draws a lodged point before stitching', () => {
  const [G, u] = fighter();
  B.addWound(G, u, at(u, 'left leg'), 3, 'pierce', B.LODGED);
  u.diag = 1;
  assert.equal(careStep(u).k, 'pull');
  u.wo[0].x = 0;
  assert.equal(careStep(u).k, 'sut');
});
