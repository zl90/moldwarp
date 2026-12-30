// Notices stay until the player closes them. Only matters of weight become one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as C from '../src/sim/core.js';
import { addWound } from '../src/sim/body.js';
import { answer } from '../src/sim/visitors.js';
import { TPD } from '../src/data.js';
import { game } from './helpers.js';
import { newBox, gather as read, listOf, drop } from '../src/ui/matters.js';

const gather = (box, G, link) => read(box, G, link, ([k]) => `a ${k}`);
const texts = box => listOf(box).map(r => r.txt);
const start = () => { const G = game(), box = newBox(G); G.log = []; gather(box, G, null); return [G, box]; };

test('a request stays until it is closed or answered', () => {
  const [G, box] = start(), u = C.folk(G)[0];
  G.petitions.push({ id: 900, k: 'join', who: u.id, t: G.tick, n: `${u.name}, a mouse bard, wants to live here for good.` });
  assert.deepEqual(gather(box, G, null), ['p900']);
  G.tick += TPD * 30;
  assert.deepEqual(gather(box, G, null), []);
  assert.deepEqual(texts(box), [`${u.name}, a mouse bard, wants to live here for good`]);
  drop(box, ['p900']); gather(box, G, null);
  assert.deepEqual(texts(box), [], 'a closed notice came back');
  G.petitions.push({ id: 901, k: 'temple', side: [], t: G.tick, n: '6 followers of Oam ask for a temple of their own.' });
  gather(box, G, null); answer(G, 901, false); gather(box, G, null);
  assert.deepEqual(texts(box), [], 'an answered request stayed');
});
test('traders who leave do not take their notice with them', () => {
  const [G, box] = start();
  G.caravan = { civ: 0, here: true, leaving: false, leave: G.tick + 50 }; gather(box, G, null);
  assert.deepEqual(texts(box), ['Traders are here']);
  G.caravan = null; gather(box, G, null); gather(box, G, null);
  assert.deepEqual(texts(box), ['The traders have left']);
  drop(box, listOf(box)[0].keys); gather(box, G, null);
  assert.equal(listOf(box).length, 0);
});
test('deaths share one row, and news of no weight makes none', () => {
  const [G, box] = start();
  G.tick += 5;
  C.say(G, 'A sheep bled to death after a fight with a wild dog.', 0); C.say(G, 'The attackers are leaving the burrow.', 2, -1, 'fight');
  C.say(G, 'Food is almost gone. Your moles will gather wild plants.', 2, 5);
  G.dead.push({ id: 71, n: 'Moss', how: 'bled to death', t: G.tick }); gather(box, G, null);
  assert.deepEqual(texts(box).sort(), ['Food is almost gone', 'Moss bled to death']);
  G.dead.push({ id: 72, n: 'Dock', how: 'was killed by a rat', t: G.tick }); gather(box, G, null); // in the same moment
  assert.ok(texts(box).includes('2 moles died'));
  const again = JSON.parse(JSON.stringify(box)); // the page was loaded again, and the news is long
  G.log = []; G.tick += TPD * 9; gather(again, G, null);
  assert.deepEqual(texts(again).sort(), ['2 moles died', 'Food is almost gone']);
  drop(again, listOf(again).flatMap(r => r.keys)); gather(again, G, null);
  assert.equal(listOf(again).length, 0);
});
test('a wound that waits for goods, and an infected one', () => {
  const [G, box] = start(), [a, b] = C.folk(G);
  addWound(G, a, 1, 4, 'blunt'); a.lack = 'splint'; addWound(G, b, 1, 3, 'cut'); b.wo[0].inf = 40;
  gather(box, G, null);
  assert.deepEqual(texts(box).sort(), [`${a.name} needs a splint for a wound`, `${b.name} has an infected wound`].sort());
  a.wo = []; b.wo = []; gather(box, G, null);
  assert.equal(listOf(box).length, 0, 'a healed mole still has a notice');
});
test('every event that makes a notice is still written in the game', () => {
  const src = readdirSync(new URL('../src/sim/', import.meta.url)).map(f => readFileSync(new URL(`../src/sim/${f}`, import.meta.url), 'utf8')).join('\n');
  for (const t of ['The monster ${b.n} is attacking!', 'is climbing up from the caves!', "'A moon-beast is attacking!", 'turned into a moon-beast', 'got up and is attacking!', "'You dug too much heartsilver", "'You broke into a huge cave", 'and got away!', 'The ghost of ', 'lost control and is attacking', 'could not make their treasure, and', 'cannot reach the others', "'Food is almost gone", 'Part of the burrow collapsed', "left behind ${rare === 3 ? 'legendary'", 'a relic that was lost long ago']) assert.ok(src.includes(t), t);
});
