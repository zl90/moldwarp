// Puts a fort and a lodge on the ground of many squares of every kind, and makes sure that people can live in them and walk round them.
//   node scripts/posts.mjs [squares of each kind of land, 12] [show]
import assert from 'node:assert/strict';
import { makeWorld } from '../test/bot.js';
import { newField } from '../src/sim/field.js';
import { sizeOf, isUp, yardOf, wallOf, gateOut, bar, raisePost, ROOM } from '../src/sim/posts.js';
import { hashOf } from '../src/realm/pack.js';
import { findPath } from '../src/sim/path.js';
import { comps } from '../src/sim/core.js';
import { gate } from '../src/sim/host.js';
import { check } from '../test/helpers.js';
import { W, L, T, F } from '../src/data.js';

const many = Number(process.argv[2]) || 12, show = process.argv.includes('show'), side = { 5: { id: 5, n: 'Ashdown', col: '#fff', team: 'a', kind: 'player' } };
const G_ = { [T.WALL]: '#', [T.FLOOR]: '.', [T.RAMP]: '^', [T.STAIR]: '>', [T.TREE]: 'T', [T.SHRUB]: '"', [T.EMBER]: '~', [T.FORT]: 'M', [T.AIR]: ' ' }, B_ = { door: '+', bed: 'b', table: 't', chair: 'c', lantern: '!', banner: 'P', chest: 'x', cabinet: 'x' };
function draw(G, z) { const c = G.field.clear, o = []; for (let y = -2; y < ROOM.h + 2; y++) { let s = ''; for (let x = -2; x < ROOM.w + 2; x++) { const i = c.x + x + (c.y + y) * W + (c.z + z) * L, b = G.bAt[i] && G.buildings.get(G.bAt[i]); s += G.water[i] ? '~' : (b && B_[b.type]) || G_[G.tile[i]] || '?'; } o.push(s); } return o.join('\n'); }
let n = 0, bad = 0;
for (const seed of [4, 9, 21]) {
  const w = makeWorld(seed, 60, 'small'), of = new Map();
  for (let sq = 7; sq < w.ww * w.wh; sq += 13) { if (w.siteAt[sq] !== undefined && w.sites[w.siteAt[sq]].pop > 0) continue; const k = `${w.biome[sq]}${w.river[sq] ? ' river' : ''}`, l = of.get(k) || []; if (l.length < many) l.push(sq); of.set(k, l); }
  for (const [k, l] of of) for (const sq of l) {
    n++;
    try {
      const all = { side: 5, l: [['fort', 1, 1], ['lodge', 1, 1]] }, G = newField(w, sq, { posts: all, sides: side }), c = G.field.clear, bare = newField(w, sq, { sides: side });
      if (show && l[0] === sq && seed === 4) console.log(`${k} ${sq}\n${draw(G, 0)}`); if (show && n === 1) console.log(`${draw(G, 1)}\n${draw(G, 2)}`);
      assert.ok(isUp(G, 'fort') && isUp(G, 'lodge'));
      const count = {}; for (const b of G.buildings.values()) count[b.type] = (count[b.type] || 0) + 1;
      assert.deepEqual(count, { door: 6, lantern: count.lantern, banner: 5, bed: 4, table: 1, chair: 1, chest: 5, cabinet: 1 }, 'some of the furniture is missing');
      for (let y = 0; y < ROOM.h; y++) for (let x = 0; x < ROOM.w; x++) { const i = c.x + x + (c.y + y) * W; assert.ok(!G.water[i + c.z * L] && G.surf[i] === c.z, 'the clearing is wet or steep'); }
      const cp = comps(G), out = gateOut(G);
      assert.equal(G.walk[out], 1);
      for (const [q, what] of [[yardOf(G), 'yard'], [wallOf(G), 'wall over the gate']]) assert.ok(G.walk[q] === 1 && cp[q] === cp[out], `nobody can get to the ${what}`);
      for (const b of G.buildings.values()) if (b.type === 'bed' || b.type === 'chest') assert.equal(cp[b.tiles[0]], cp[out], `nobody can get to the ${b.type}`);
      const was = comps(bare)[bare.start];
      for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const e = gate(G, dx, dy), f = gate(bare, dx, dy); if (comps(bare)[f] === was) assert.equal(cp[e], cp[out], `the way from ${dx},${dy} is shut`); }
      bar(G); G.lastComp = -99;
      assert.notEqual(comps(G)[yardOf(G)], comps(G)[out], 'there is a hole in the wall');
      assert.ok(findPath(G, out, [yardOf(G)], 2), 'nobody could ever break in');
      // Built bit by bit, or all at once, it is the same place in the end.
      const S = newField(w, sq, { posts: { side: 5, l: [['fort', 0, 1800], ['lodge', 0, 600]] }, sides: side }), one = newField(w, sq, { posts: { side: 5, l: [['fort', 0, 1800], ['lodge', 0, 600]] }, sides: side });
      for (let d = 7; d < 1800; d += 173) raisePost(S, 'fort', d, 1800);
      raisePost(S, 'fort', 1800, 1800); raisePost(S, 'lodge', 1, 1); raisePost(one, 'fort', 1, 1); raisePost(one, 'lodge', 1, 1);
      assert.equal(Buffer.compare(Buffer.from(S.tile), Buffer.from(one.tile)), 0); assert.equal(Buffer.compare(Buffer.from(S.tile), Buffer.from(newField(w, sq, { posts: all, sides: side }).tile)), 0);
      if (n % 9 === 0) { check(G); assert.equal(hashOf(newField(w, sq, { posts: all, sides: side })), hashOf(newField(w, sq, { posts: all, sides: side }))); }
      for (let i = 0; i < G.tile.length; i++) if (G.tile[i] === T.TREE && G.flag[i] & F.BUILT) assert.fail('a tree in a wall');
    } catch (e) { bad++; console.log(`FAIL ${k} ${sq} of world ${seed}: ${e.message.split('\n')[0]}${process.env.LOUD ? e.stack : ''}`); }
  }
}
console.log(`${n} squares, ${bad} faults, ${sizeOf('fort')} parts in a fort and ${sizeOf('lodge')} in a lodge`);
process.exit(bad ? 1 : 0);
