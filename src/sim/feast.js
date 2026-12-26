// The Great Table: feasts with a menu from the stores, toasts, songs, an eating contest, and guests from over the hill.
import { MATS, FOLK, TPD, DPS } from '../data.js';
import { rnd, ri, pick, hash2 } from '../rng.js';
import { comps, day, season, say, free, folk, ofType, zonesOf, takeOne, chronicle, fx, worldYear, inZone } from './core.js';
import { an, addFolk, skill, think, train, first, bond, meet } from './units.js';
import { roomValue } from './build.js';
import { edge } from './foes.js';
import { befriend, askBell } from './bell.js';
import { holder } from './life.js';
import { plain } from '../world/history.js';

export const FEASTS = ['Feast of First Buds', 'Midsummer Bonfire', 'Harvest Table', 'Long Night Supper'];
const WHEN = [3, 3, 6, 3], REST = TPD * 4, LONG = TPD * .6;
const CALLED = ['Lanternlight Supper', 'Table of Good Neighbours', 'Muddy Boots Supper', 'Supper for No Reason at All', 'Feast of the Second Helping', 'Rainy Day Table'];
// What the best cook of each people is proud of.
const PRIDE = {
  mole: ['root-cellar crumble under a gravy crust', 'turnip and barrowcorn dumplings'], mouse: ['seven-seed loaf stuffed with leeks', 'a chestnut pasty for every plate'], hedgehog: ['cider-baked onions with a crackling top', 'slow pot roast of parsnips'], squirrel: ['toasted acorn cutlets with plum sauce', 'hazelnut loaf in a pine-nut crust'],
  otter: ['river chowder with pepper-weed', 'reed-smoked trout on a plank'], vole: ['watermint fishcakes', 'marsh rice baked in dock leaves'], badger: ['a honey-glazed chestnut roast', 'iron-pan potatoes with thyme'], hare: ['a leek pudding as tall as a leveret', 'nine-vegetable pie with a second lid'],
};
const of = it => MATS[it.m].n, SAVORY = ['gloomcap', 'field turnip', 'emberbeet', 'oilnut'], BERRY = ['hedgeberry', 'sweet clover'];
export const COURSES = [
  { k: 'main', n: 'Main dish', need: 'one hot meal for everyone', ok: it => it.t === 'meal', types: ['meal'] },
  { k: 'soup', n: 'Soup', need: 'fish or vegetables', ok: it => it.t === 'fish' || SAVORY.includes(of(it)), types: ['fish', 'crop'] },
  { k: 'bread', n: 'Bread', need: 'flour', ok: () => true, types: ['flour'] },
  { k: 'cheese', n: 'Cheese board', need: 'cheese or eggs', ok: () => true, types: ['cheese', 'egg'] },
  { k: 'sweet', n: 'Pudding', need: 'honey, hedgeberries or clover', ok: it => it.t === 'honey' || BERRY.includes(of(it)), types: ['honey', 'crop'] },
  { k: 'cup', n: 'Drinks', need: 'drinks', ok: () => true, types: ['drink'] },
];
const DISH = {
  main: (it, c, h, best) => (best && skill(best, 'cook') > 2 ? h(PRIDE[best.peo] || PRIDE.mole) : it.dish || 'a plain stew'),
  soup: (it, c, h) => `${h(['peppered', 'creamy', 'twice-simmered', 'smoky'])} ${of(it)} ${it.t === 'fish' ? 'chowder' : 'soup'}`,
  bread: (it, c, h) => h(['a plaited loaf as long as an otter', 'seeded rolls, still steaming', 'flat loaves with salt and oil', 'a loaf baked in the shape of a mole']),
  cheese: (it, c, h) => (it.t === 'egg' ? h(['pickled eggs with mustard', 'baked eggs in their shells']) : h(['a wheel of old yellow cheese', 'soft white cheese with herbs'])),
  sweet(it, c, h) {
    if (it.t === 'honey') return h(['honey sponge with cracked nuts', 'warm honey dumplings']);
    return of(it) === 'hedgeberry' ? h(['hedgeberry roly-poly', 'a hedgeberry tart with a lattice lid']) : h(['clover custard', 'clover shortcake']);
  },
  cup: it => `${it.drink || 'gloomcap stout'}, straight from the barrel`,
};
const WORDS = [[85, 'a legendary feast'], [65, 'a great feast'], [45, 'a good feast'], [25, 'a simple feast'], [0, 'a poor feast']];
export const feastWord = s => WORDS.find(w => s >= w[0])[1];
export const feastPlace = G => zonesOf(G, 'tavern')[0] || zonesOf(G, 'hall')[0];

const cookOf = G => { let b = null; for (const u of folk(G)) if (!u.child && (!b || (u.sk.cook || 0) > (b.sk.cook || 0))) b = u; return b; };
function larder(G, C) { // what the stores hold for one course, best first
  const c = comps(G), l = [];
  for (const t of C.types) for (const it of ofType(G, t)) if (free(it) && !it.mark && c[it.i] > 0 && C.ok(it)) l.push(it);
  return l.sort((a, b) => b.q - a.q || a.id - b.id);
}
// The menu as it stands now. The same stores always give the same dishes, so the page and the feast agree.
export function menuOf(G) {
  const n = folk(G).length, best = cookOf(G);
  return COURSES.map((C, k) => {
    const l = larder(G, C), have = l.reduce((a, it) => a + it.n, 0), want = C.k === 'main' ? n : Math.ceil(n / 4);
    const h = list => list[Math.floor(hash2(G.feasts.length, k, G.site.seed) * list.length)];
    return { k: C.k, n: C.n, need: C.need, have, want, ok: have >= want && want > 0, dish: l.length ? DISH[C.k](l[0], C, h, best) : '', q: l.length ? l[0].q : 0 };
  });
}
// Why can the player not call a feast now? Empty when nothing stands in the way.
export function feastBar(G) {
  if (G.feast && G.feast.end > G.tick) return 'A feast is on now.';
  if (!feastPlace(G)) return 'You need a place to eat. Tap Zones and mark a tavern or a meeting hall first.';
  if (G.raid || G.alarm || G.foes.length) return 'You cannot hold a feast while there is an enemy or an alarm.';
  if ((G.feastNext || 0) > G.tick) return `Everyone is still full. Wait ${Math.max(1, Math.ceil((G.feastNext - G.tick) / TPD))} more day${G.feastNext - G.tick > TPD ? 's' : ''}.`;
  if (!menuOf(G)[0].ok) return `You need ${folk(G).length} hot meals, one for each inhabitant. Cook more in a kitchen.`;
  return '';
}
export const nextName = G => (G.lord && G.lord.dead && !G.lord.toasted ? 'Supper of the Broken Drum' : CALLED[Math.floor(hash2(G.feasts.length, 77, G.site.seed) * CALLED.length)]);
export function callFeast(G) {
  if (feastBar(G)) return false;
  const n = nextName(G);
  if (n === 'Supper of the Broken Drum') G.lord.toasted = 1;
  begin(G, n);
  return true;
}
// The four great feasts of the year come by themselves.
export function feastDay(G) {
  const s = season(G);
  if (day(G) % DPS !== WHEN[s] || !feastPlace(G) || G.raid || G.alarm || G.feast) return;
  if (!menuOf(G)[0].ok) { if (folk(G).length > 9) say(G, `The yearly ${FEASTS[s]} is cancelled, because there is not a hot meal for everyone.`, 1); return; }
  begin(G, FEASTS[s]);
}
function begin(G, n) {
  const z = feastPlace(G), at = z.tiles.filter(i => G.walk[i] === 1);
  if (!at.length) return;
  const menu = menuOf(G).filter(m => m.ok), best = cookOf(G);
  for (const m of menu) {
    const C = COURSES.find(c => c.k === m.k);
    let left = m.k === 'main' ? Math.ceil(m.want * .6) : m.want;
    for (const it of larder(G, C)) while (left > 0 && G.items.has(it.id)) { left--; const last = it.n <= 1; takeOne(G, it, it.i); if (last) break; }
  }
  const score = Math.min(100, Math.round(menu.length * 10 + Math.min(20, (best ? skill(best, 'cook') : 0) * 2) + menu.reduce((a, m) => a + m.q, 0) + Math.min(12, roomValue(G, at[0]) / 50)));
  G.feast = { n, at, z: z.type, t: G.tick, end: G.tick + LONG, menu: menu.map(m => m.dish), sweet: (menu.find(m => m.k === 'sweet') || menu[0]).dish, cook: best ? best.name : '', score, beat: 0, guests: 0, champ: '' };
  G.feastNext = G.tick + REST;
  say(G, `The ${n} begins! It has ${menu.length} course${menu.length > 1 ? 's' : ''}. Everybody who eats there gets happier.`, 1, at[0]);
  if (best) { think(G, best, 'proud', `cooked for the ${n}`, 10, 7); train(G, best, 'cook', 60); }
  invite(G, ri(G.rng, 0, 2) + (menu.length > 3 ? 1 : 0));
  askBell(G, 'feast');
}
// Neighbors who smell the cooking.
export function invite(G, n) {
  const f = G.feast, R = G.rng, e = n > 0 && !G.raid ? edge(G) : -1;
  if (e < 0 || !f || !f.menu) return;
  const who = [];
  for (let k = 0; k < n && f.guests < 6; k++) {
    const u = addFolk(G, e, { peo: pick(R, Object.keys(FOLK)) });
    Object.assign(u, { k: 'guest', kind: 'neighbour', goal: f.z, until: Math.round(f.end + TPD * .3), lvl: 1, asked: rnd(R) < .8 ? 1 : 0 });
    u.sk.social = 900;
    who.push(`${first(u)} (${an(FOLK[u.peo].one)})`);
    f.guests++;
  }
  f.score = Math.min(100, f.score + who.length * 3);
  if (who.length) { befriend(G, who.length * 2); say(G, `Guests are coming to the feast: ${who.join(', ')}.`, 0, e, 'folk'); }
}
const seated = (G, f) => { const z = zonesOf(G, f.z).find(q => q.tiles.includes(f.at[0])); return z ? folk(G).filter(u => !u.asleep && inZone(G, z, u.i)) : []; };
const BEATS = [[.3, toast], [.48, song], [.66, contest], [.84, tale]];
export function feastTick(G) {
  const f = G.feast;
  if (!f.menu) { if (f.end <= G.tick) G.feast = null; return; } // a feast from an old save
  if (G.raid || G.alarm) { say(G, `The ${f.n} stopped early, because there is danger!`, 1, f.at[0]); G.feast = null; return; }
  if (G.tick >= f.end) { finish(G, f); return; }
  const b = BEATS[f.beat];
  if (!b || G.tick - f.t < (f.end - f.t) * b[0]) return;
  f.beat++;
  const l = seated(G, f);
  if (l.length > 1) b[1](G, f, l);
}
function toast(G, f, l) {
  const by = l.find(u => u === holder(G, 'elder')) || l.slice().sort((a, b) => (b.sk.social || 0) - (a.sk.social || 0))[0];
  const lost = G.dead.filter(d => G.tick - d.t < TPD * 28), d = lost.length ? lost[lost.length - 1] : null;
  let to = pick(G.rng, ['the spade, the spoon and the open door', 'full stores and dry boots', 'whoever left the last dumpling']);
  if (d) to = `${d.n}, who is not at the table`; else if (G.lord && G.lord.dead) to = 'the end of the warlord';
  f.toast = `${by.name} made a toast to ${to}`;
  say(G, `${f.toast}.`, 0, by.i, 'folk');
  for (const u of l) {
    think(G, u, 'toast', `made a toast to ${to}`, d ? 6 : 4, 5);
    if (d) for (const o of u.th) if (o.k === `death${d.id}` && o.v < 0) o.v = Math.round(o.v * .6);
    fx(G, u.i, '∪', '#ffd880', 16);
  }
  train(G, by, 'social', 40);
}
function song(G, f, l) {
  const w = G.world, a = w.arts.length ? pick(G.rng, w.arts) : null, by = l.slice().sort((p, q) => (q.sk.music || 0) - (p.sk.music || 0))[0];
  G.show = `${first(by)} sing ${a ? a.n : 'an old song'}`;
  f.song = `${by.name} led the singing of ${a ? a.n : 'an old song'}`;
  say(G, `${f.song}.`, 0, by.i, 'folk');
  train(G, by, 'music', 60);
  for (const u of l) { meet(u, 'music'); fx(G, u.i, '♪', '#ffd880', 18); }
}
// Three set to over the pudding. Big folk have the room for it, and hungry folk have the will.
function contest(G, f, l) {
  const R = G.rng, m = l.filter(u => !u.child).map(u => [u, (FOLK[u.peo] ? FOLK[u.peo].size : 50) / 30 + u.hu / 40 + (u.champ || 0) + rnd(R) * 4]).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (m.length < 2) return;
  const [a, b] = m, n = 4 + Math.round(a[1]);
  a[0].champ = (a[0].champ || 0) + 1;
  f.champ = a[0].name; f.bowls = n;
  think(G, a[0], 'champ', `won the pudding contest with ${n} bowls`, 14, 10);
  think(G, b[0], 'second', 'almost won the pudding contest', 3, 4);
  b[0].ti = Math.min(90, b[0].ti + 15);
  bond(G, a[0], b[0], 12);
  say(G, `${a[0].name} ate ${n} bowls and won the pudding contest. ${b[0].name} had to lie down.`, 0, a[0].i, 'folk');
}
function tale(G, f, l) {
  const R = G.rng, w = G.world, big = w.events.filter(e => e.big && !/undefined/.test(e.t)), e = pick(R, big.length ? big : w.events), by = l.slice().sort((p, q) => ageKey(p) - ageKey(q))[0];
  f.tale = `${by.name} told the tale of the year ${e.y}: ${plain(w, e.t)}`;
  say(G, f.tale, 0, by.i, 'folk');
  for (const u of l) { think(G, u, 'tale', 'heard an old tale by the fire', 4, 4); meet(u, 'learn', 40); if (u.child) train(G, u, 'scholar', 40); }
}
const ageKey = u => u.born;
function finish(G, f) {
  G.feast = null;
  const word = feastWord(f.score), dish = f.menu[0];
  G.feasts.unshift({ n: f.n, y: worldYear(G), t: G.tick, score: f.score, menu: f.menu, guests: f.guests, champ: f.champ, bowls: f.bowls || 0, cook: f.cook, toast: f.toast || '', song: f.song || '', tale: f.tale || '' });
  G.feasts.length = Math.min(G.feasts.length, 40);
  say(G, `The ${f.n} is over. It was ${word}, with a score of ${f.score} out of 100.`, 1, f.at[0], 'folk');
  chronicle(G, `{s${G.home}} held the ${f.n}, ${word}, with ${dish}.`, f.score >= 65 ? 1 : 0);
  if (f.score >= 65) befriend(G, 3);
}
// What somebody takes away from the table. Called when they get up.
export function partake(G, u) {
  const f = G.feast || G.feasts[0];
  if (!f || !f.menu) { think(G, u, 'party', 'danced and ate at the feast', 12, 6); return; }
  think(G, u, 'party', `ate ${pick(G.rng, f.menu.filter(d => !/barrel$/.test(d)))} at the ${f.n}`, 8 + Math.round(f.score * .14), 7);
  u.hu = Math.max(0, u.hu - 50); u.th2 = Math.max(0, u.th2 - 55);
}
