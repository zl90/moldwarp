// What captains, monsters and warlords leave behind. rare: 1 good, 2 rare, 3 legendary.
import { ITEMS, itemName } from '../data.js';
import { rnd, pick, ri } from '../rng.js';
import { an } from '../world/history.js';
import { year, say, addItem, chronicle, fx, sound } from './core.js';

const A = ['Thorn', 'Ember', 'Moss', 'Rime', 'Bramble', 'Dusk', 'Hazel', 'Storm', 'Lantern', 'Otter', 'Barrow', 'Harrow'], B = ['wake', 'song', 'bite', 'guard', 'light', 'fall', 'root', 'whisper', 'heart', 'helm', 'brand', 'ward'];
export const lootName = R => `the ${pick(R, A)}${pick(R, B)}`;
export const RARITY = ['', 'Good', 'Rare', 'Legendary'];
export const LEGEND = 3000; // the worth of a legendary thing, in coins
const WEAPONS = ['sword', 'axe', 'maul', 'spear'], ARMOUR = ['mail', 'helm', 'shield', 'plate', 'greaves', 'gaunt'];
// Each kind: the odds of a legendary and of a rare thing (the rest is good), how many gems, and whether it leaves a tooth.
const one = (t, metal) => (t === 'gaunt' || t === 'greaves' ? `${metal} ${ITEMS[t].n}` : an(`${metal} ${ITEMS[t].n}`)); // nobody says "a gauntlets"
const LEAVES = {
  stoat: { best: .04, rare: .25, gems: [0, 2] }, moonbeast: { best: .05, rare: .4, gems: [0, 1], tooth: 1 },
  lesser: { best: .2, rare: 1, gems: [2, 4], tooth: 1 }, dread: { best: 1, rare: 1, gems: [5, 9], tooth: 1 }, warlord: { best: 1, rare: 1, gems: [4, 7] },
};
const rung = (R, o) => { const x = rnd(R); if (x < o.best) return 3; return x < o.rare ? 2 : 1; };
const metalFor = (G, t, rare) => {
  if (rare === 3) return 'heartsilver';
  if (t === 'shield') return 'oak';
  if (rare === 2) return 'steel';
  return year(G) > 2 ? 'steel' : 'iron';
};
export function leave(G, u, by) {
  const o = LEAVES[u.k], R = G.rng;
  if (!o || u.was || u.tamed) return; // a mole under the curse of the moon has nothing
  if (G.field && (u.k === 'dread' || u.k === 'lesser')) return; // the prize of a lair is found when the land is won
  const rare = rung(R, u.k === 'dread' && u.beast === undefined ? LEAVES.lesser : o), t = pick(R, rnd(R) < .5 ? WEAPONS : ARMOUR), metal = metalFor(G, t, rare);
  const it = addItem(G, t, metal, u.i, { q: rare === 1 ? ri(R, 2, 3) : rare + 2, rare });
  if (rare > 1) {
    it.name = lootName(R);
    it.desc = `${RARITY[rare]} ${ITEMS[t].n}. It belonged to ${u.name}${by && by.k === 'mole' ? `, until ${by.name} won the fight` : ''}.`;
  }
  if (rare === 3) it.val = LEGEND;
  const what = rare > 1 ? `${it.name}, ${one(t, metal)}` : itemName(it);
  say(G, `${u.name} left behind ${rare === 3 ? 'legendary' : `some ${RARITY[rare].toLowerCase()}`} loot: ${what}.`, rare === 3 ? 2 : 1, u.i, 'fight');
  if (rare === 3) { fx(G, u.i, '✶', '#ffe080', 60); sound(G, 'horn'); }
  if (G.field) return; // a war party carries home only weapons and armour
  for (let k = ri(R, ...o.gems); k > 0; k--) addItem(G, 'cutgem', pick(R, ['garnet', 'amber', 'amethyst']), u.i);
  if (o.tooth) addItem(G, 'trinket', 'bone', u.i, { q: 4, name: `a tooth of ${u.name}` });
  if (rare === 3) chronicle(G, `{s${G.home}} won ${it.name} from ${u.beast === undefined ? u.name : `{b${u.beast}}`}.`, 0);
  if (u.beast !== undefined) hoard(G, u);
}
function hoard(G, u) { // the relics that a monster of the old tales stole long ago
  for (const a of G.world.relics) {
    if (a.state !== 'hoarded by' || a.beast !== u.beast) continue;
    a.state = 'held at'; a.at = G.home;
    addItem(G, 'relic', 'gold', u.i, { name: a.n, desc: a.desc || `A ${a.type} made in ${a.made}. ${u.name} stole it long ago.`, val: 2400, q: 5, rid: a.id });
    say(G, `${u.name} carried ${a.n}, a relic that was lost long ago. It is yours now!`, 2, u.i);
    chronicle(G, `{a${a.id}} was won back from {b${u.beast}} at {s${G.home}}.`);
  }
}
