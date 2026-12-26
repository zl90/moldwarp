// The lost blade: a hero of long ago hid a weapon under this very hill, and left three verses to find it by.
import { W, H, L, T, F, FOLK, ITEMS, MATS, M, TPD } from '../data.js';
import { rnd, ri, pick, hypot } from '../rng.js';
import { near8, dist } from './path.js';
import { SPECIAL, comps, meeting, day, say, setTile, addItem, moveItem, folk, chronicle, fx, sound, release, jobDone, refreshWalk, X, Y, Z } from './core.js';
import { an, skill, think, train } from './units.js';
import { go } from './jobs.js';
import { wear } from './folk.js';
import { personName } from '../world/peoples.js';

// The verses never give a number. They name a thing that everybody can count.
export const COUNT = {
  3: 'a milking stool’s own legs', 4: 'the seasons of a year', 5: 'the claws upon one paw', 6: 'a beetle’s walking legs', 7: 'the days that make a week', 8: 'a spider’s walking legs', 9: 'one short of two paws’ claws', 10: 'the claws upon two paws', 11: 'one short of a dozen eggs', 12: 'a dozen speckled eggs',
  14: 'the days that make two weeks', 16: 'the legs of two fat spiders', 18: 'the legs of three stout beetles', 20: 'the claws upon four paws', 24: 'the hours of a day and night',
};
const NUMS = Object.keys(COUNT).map(Number);
const DIR = { east: [1, 0], west: [-1, 0], north: [0, -1], south: [0, 1] };
const FACE = { east: 'go where the morning sun will ride', west: 'go where the evening sun will hide', north: 'go where the snow is last to bide', south: 'go where the noonday sun stands wide' };
const TURN = { east: 'the dawn', west: 'the dusk', north: 'the snows', south: 'the noon' };
const PLACE = {
  hill: ['I stand upon the rising hill.', 'I kept a watch, and keep it still.'], trees: ['I stand among the whispering trees,', 'with moss for boots up to my knees.'],
  water: ['I stand where running water speaks,', 'and ducks go by with muddy beaks.'], grass: ['I stand where only grasses grow,', 'and watch the beetles come and go.'],
};
const BLADES = {
  sword: ['Thornkeeper', 'Larksong', 'the Long Promise', 'Winterbite'], axe: ['Old Hewer', 'the Oak’s Regret', 'Morrowbright', 'Splitwind'], spear: ['the Heron’s Beak', 'Farewell', 'Candlepoint', 'Reedsinger'], maul: ['the Last Word', 'Doorknocker', 'Thunder’s Aunt', 'the Quiet Mountain'],
};
const DEEDS = ['held the ford alone for a night and a day', 'broke the siege of a hall with a kitchen door for a shield', 'walked into the enemy camp and walked out with every prisoner', 'fought until the bells rang, and then went home to supper', 'stood last on the wall, and was still standing at dawn'];
const JUNK = ['an old boot, with a family of beetles in it', 'a very ordinary spoon', 'three worms and a button', 'half a clay pipe', 'nothing but honest dirt', 'a note that says “not here”'];
export const BOON = 1.45;

// ---- laying the trail ----
const openGround = (G, i) => i >= 0 && G.walk[i] === 1 && G.flag[i] & F.OUTSIDE && G.tile[i] === T.FLOOR && !G.bAt[i] && !G.zAt[i] && G.seen[i] && !G.water[i] && !(G.flag[i] & (F.ICE | F.SOURCE | F.BUILT | F.CAP));
const surf = (G, x, y) => (x < 4 || y < 4 || x > W - 5 || y > H - 5 ? -1 : x + y * W + G.surf[x + y * W] * L);
function lookOfPlace(G, i) {
  let wet = 0, wood = 0;
  for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const j = i + a + b * W; if (G.water[j] > 2 || (j >= L && G.tile[j] === T.AIR && G.water[j - L] > 2)) wet++; if (G.tile[j] === T.TREE) wood++; }
  if (wet) return 'water';
  if (wood > 2) return 'trees';
  return Z(i) > Z(G.start) ? 'hill' : 'grass';
}
// Is there solid, dry, untouched rock all about i, with room for a tomb?
function solidRock(G, i) {
  const x = X(i), y = Y(i), z = Z(i);
  if (x < 4 || y < 4 || x > W - 5 || y > H - 5 || z < 3) return false;
  for (let c = -1; c <= 1; c++) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
    const j = i + a + b * W + c * L;
    if (G.tile[j] !== T.WALL || G.seen[j] || G.water[j] || G.mag[j] || G.flag[j] & F.AQUIFER || G.desig.has(j) || MATS[G.mat[j]].k === 'bedrock') return false;
  }
  return true;
}
const step = (i, d, n) => i + DIR[d][0] * n + DIR[d][1] * n * W;
function trail(G) {
  const R = G.rng, c = comps(G), sx = X(G.start), sy = Y(G.start), home = c[meeting(G)];
  for (let t = 0; t < 900; t++) {
    const stone = surf(G, ri(R, 5, W - 6), ri(R, 5, H - 6)), d = stone < 0 ? 0 : hypot(X(stone) - sx, Y(stone) - sy);
    if (!openGround(G, stone) || c[stone] !== home || d < 14 || d > 46 || near8(stone).filter(j => G.walk[j] === 1).length < 6) continue;
    for (let k = 0; k < 40; k++) {
      const flat = rnd(R) < .5, d1 = pick(R, flat ? ['east', 'west'] : ['north', 'south']), d2 = pick(R, flat ? ['north', 'south'] : ['east', 'west']), n1 = pick(R, NUMS), n2 = pick(R, NUMS);
      const x = X(stone) + DIR[d1][0] * n1 + DIR[d2][0] * n2, y = Y(stone) + DIR[d1][1] * n1 + DIR[d2][1] * n2, spot = surf(G, x, y);
      if (!openGround(G, spot) || c[spot] !== home || dist(spot, G.start) < 6) continue;
      for (let q = 0; q < 12; q++) {
        const down = ri(R, 6, 14), d3 = pick(R, Object.keys(DIR)), n3 = pick(R, NUMS.slice(0, 8)), tomb = step(spot, d3, n3) - down * L;
        if (!COUNT[down] || tomb < 3 * L || !solidRock(G, tomb)) continue;
        return { stone, spot, tomb, legs: [[d1, n1], [d2, n2]], last: [d3, n3, down] };
      }
    }
  }
  return null;
}
const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
export const wayTo = (a, b) => COMPASS[(Math.round(Math.atan2(Y(b) - Y(a), X(b) - X(a)) / (Math.PI / 4)) + 8) % 8];
function plant(G, type, i, m) {
  const b = { id: G.nid++, type, tiles: [i], built: true, w: 0, wait: 0, orders: [], mat: null, turn: 0, used: [], m: M[m], q: 0, v: 1 };
  G.buildings.set(b.id, b);
  G.bAt[i] = b.id;
  refreshWalk(G, i);
}
function heroOf(G, R) { // somebody real from the old histories, when there is one
  const w = G.world, l = w.figs.filter(f => f.dead !== null && FOLK[f.p] && w.year - f.dead > 5 && f.brave > .55);
  if (l.length) { const f = pick(R, l.slice(-60)); return { n: f.n, peo: f.p, fig: f.id, sex: f.sex }; }
  const peo = pick(R, Object.keys(FOLK).filter(k => k !== 'hare'));
  return { n: personName(R, peo), peo, fig: null, sex: rnd(R) < .5 ? 'f' : 'm' };
}
export function newRiddle(G) {
  const R = G.rng, t = trail(G);
  if (!t) return false;
  const hero = heroOf(G, R), type = Object.keys(BLADES)[(G.blades + Math.floor(G.site.seed % 4)) % 4], w = G.world, names = BLADES[type].filter(n => !w.relics.some(a => a.n === n));
  const name = names.length ? pick(R, names) : `the ${hero.n.split(' ')[0]} blade`, deed = pick(R, DEEDS);
  const desc = `${an(ITEMS[type].n).replace(/^a/, 'A')} of old steel that never rusts. It belonged to ${hero.n}, ${an(FOLK[hero.peo].one)} who ${deed}.`;
  const rid = w.relics.length;
  w.relics.push({ id: rid, n: name, type: ITEMS[type].n, maker: hero.fig, made: Math.max(1, w.year - ri(R, 20, 60)), at: null, state: 'hidden', kept: 1, riddle: 'Scrape off my moss, and you will read the road to one of famous deed', desc });
  plant(G, 'waystone', t.stone, 'granite');
  for (const i of [t.tomb, ...near8(t.tomb)]) { setTile(G, i, T.FLOOR, M.marble); G.flag[i] |= F.SMOOTH; }
  plant(G, 'cairn', t.tomb, 'marble');
  const place = PLACE[lookOfPlace(G, t.stone)], [[d1, n1], [d2, n2]] = t.legs, [d3, n3, down] = t.last;
  G.riddle = {
    ...t, hero, deed, type, name, desc, rid, step: 0, hints: [0, 0, 0], think: null, mark: -1, tries: 0, t: G.tick, done: 0,
    verses: [
      [...place, `Go ${wayTo(G.start, t.stone)} from your oldest door,`, `${dist(t.stone, G.start) > 28 ? 'a morning’s walk' : 'a short, brisk walk'} and a little more.`, 'Scrape off my moss, and you will read', 'the road to one of famous deed.'],
      ['Lean your back against my side,', `${FACE[d1]}.`, 'Count your paces, one by one:', `${COUNT[n1]}, and then be done.`, `Turn to ${TURN[d2]} and count once more`, `${COUNT[n2]}. Dig at my door.`],
      [`No ${ITEMS[type].n} lies under this lid.`, `Look deeper for what ${hero.n.split(' ')[0]} hid.`, 'Go down as many floors as these:', `${COUNT[down]}, if you please.`, `Walk to ${TURN[d3]}, and count once more`, `${COUNT[n3]}. You are at the door.`],
    ],
  };
  const l = folk(G), kid = l.find(u => u.child) || pick(R, l);
  think(G, kid, 'verse', 'found an old riddle on a scrap of paper', 6, 5);
  say(G, `${kid.name} found an old riddle that leads to a hidden weapon! See More, then The old riddle.`, 1, kid.i);
  return true;
}
export function riddleDay(G) {
  const r = G.riddle;
  if (r && !r.done) return;
  if (day(G) < 7 || G.raid || (r && G.tick - r.done < TPD * 56) || !folk(G).length || rnd(G.rng) > .4) return;
  newRiddle(G);
}
// ---- thinking about it ----
const paces = (n, d) => `${n} tile${n === 1 ? '' : 's'} ${d}`;
export function hintsOf(G, r = G.riddle, s = r.step) {
  const [[d1, n1], [d2, n2]] = r.legs, [d3, n3, down] = r.last, x = X(r.stone) - X(G.start), y = Y(r.stone) - Y(G.start);
  return [
    ['The verse describes a carved stone. It stands on open ground, up on the surface.', `The stone is ${paces(Math.abs(x), x < 0 ? 'west' : 'east')} and ${paces(Math.abs(y), y < 0 ? 'north' : 'south')} of the spot where your settlers arrived.`],
    [`The first number of steps is ${n1}, and the second is ${n2}. One step is one tile.`, `From the stone, go ${paces(n1, d1)}, then ${paces(n2, d2)}. Search that tile.`],
    [`Go down ${down} levels, then ${n3} tiles to one side.`, `Start where the silver box was. Go ${down} levels straight down, then ${paces(n3, d3)}. Dig a way there and search.`],
  ][s];
}
export const goalOf = (r, s = r.step) => [r.stone, r.spot, r.tomb][s];
export const wisest = G => folk(G).filter(u => !u.child).sort((a, b) => skill(b, 'scholar') * 2 + b.at.wit * 4 - skill(a, 'scholar') * 2 - a.at.wit * 4 || a.id - b.id)[0];
export function ponder(G) { // the player asks the wisest head in the burrow
  const r = G.riddle, u = wisest(G);
  if (!r || r.done || r.think || r.hints[r.step] >= 2 || !u) return false;
  r.think = { who: u.id, end: G.tick + Math.round(TPD * (.9 - Math.min(.5, skill(u, 'scholar') * .05))) };
  return true;
}
export function riddleTick(G) { // called every hundred ticks
  const r = G.riddle;
  bladeCare(G);
  if (!r || r.done || !r.think || G.tick < r.think.end) return;
  const u = G.unitById.get(r.think.who);
  r.think = null;
  if (!u || u.gone) { say(G, 'Nobody worked out the hint for the old riddle. Ask for it again.', 0); return; }
  r.hints[r.step]++;
  train(G, u, 'scholar', 120);
  think(G, u, 'solved', 'solved a part of an old riddle', 8, 5);
  say(G, `${u.name} worked out a hint for the old riddle. See More, then The old riddle.`, 1, u.i);
}
// ---- searching ----
const about = (G, i) => [i, ...near8(i)].filter(j => G.walk[j] === 1);
export function markSearch(G, i) { // returns what to tell the player
  const r = G.riddle;
  if (!r || r.done) return 'There is no open riddle to search for.';
  if (G.tile[i] === T.AIR && !G.bAt[i]) return 'There is only air there. Choose a tile with ground.';
  r.mark = i;
  for (const u of G.units) if (u.job && u.job.type === 'search') release(G, u);
  const c = comps(G), me = folk(G)[0];
  if (me && !about(G, i).some(j => c[j] === c[me.i])) return 'The tile is marked. Nobody can reach it yet, so dig a way to it.';
  return 'The tile is marked. Somebody will search there soon.';
}
export function seekRiddle(h) {
  const { G, u } = h, r = G.riddle;
  if (!r || r.done || r.mark < 0 || G.alarm || G.raid || G.units.some(o => o.job && o.job.type === 'search')) return;
  const base = dist(u.i, r.mark) - 12;
  if (base < h.cost && h.reach(about(G, r.mark))) h.bid(base, () => { u.job = { type: 'search', at: r.mark, items: [], f: 0, p: 0 }; });
}
SPECIAL.search = (G, u, j) => {
  const r = G.riddle;
  if (!r || r.done || r.mark !== j.at) return release(G, u);
  const at = about(G, j.at), k = at.length ? go(G, u, at) : -1;
  if (k < 0) return release(G, u);
  if (!k) return undefined;
  u.face = j.at; u.working = G.tick;
  if (++j.p % 12 === 0) { u.lunge = G.tick; sound(G, 'dig'); fx(G, j.at, '·', '#c8a878', 6); }
  if (j.p < 90) return undefined;
  jobDone(u);
  return searched(G, u, j.at);
};
const close = (a, b) => Z(a) === Z(b) && Math.max(Math.abs(X(a) - X(b)), Math.abs(Y(a) - Y(b))) <= 1;
export function searched(G, u, i) {
  const r = G.riddle, goal = goalOf(r);
  r.mark = -1;
  // Miners who break into the tomb by chance have no need of the verses.
  if (close(i, r.tomb)) { found(G, u, r); return; }
  if (!close(i, goal)) {
    r.tries++;
    const d = Z(i) === Z(goal) ? dist(i, goal) : 99;
    say(G, `${u.name} searched the wrong tile, and found ${pick(G.rng, JUNK)}.${d <= 6 ? ' But the right tile is very close.' : ''}`, 1, i);
    return;
  }
  r.step++; r.think = null;
  think(G, u, 'clue', 'found a clue to an old secret', 10, 7);
  if (r.step === 1) say(G, `${u.name} found the second verse on the old stone! See More, then The old riddle.`, 1, i);
  else {
    const it = addItem(G, 'trinket', 'silver', u.i, { q: 3, name: `the silver box of ${r.hero.n}`, desc: `A small silver box. It held a verse and a piece of ${FOLK[r.hero.peo].one} fur.` });
    say(G, `${u.name} dug up ${it.name}. The last verse is inside! See More, then The old riddle.`, 1, i);
  }
}
function found(G, u, r) {
  const w = G.world, a = w.relics[r.rid];
  r.done = G.tick; r.step = 3; r.by = u.name; G.blades++;
  const it = addItem(G, r.type, 'steel', u.i, { q: 5, name: r.name, desc: r.desc, hero: 1, boon: BOON, val: 3200, rid: r.rid });
  r.item = it.id;
  a.state = 'held at'; a.at = G.home;
  chronicle(G, `${u.name} followed three old verses to the tomb of ${r.hero.fig === null ? r.hero.n : `{f${r.hero.fig}}`} and brought {a${r.rid}} back into the light at {s${G.home}}.`);
  fx(G, u.i, '✶', '#ffe080', 60); sound(G, 'horn');
  say(G, `${u.name} has found ${r.name}, the ${ITEMS[r.type].n} of ${r.hero.n}!`, 2, u.i);
  for (const m of folk(G)) think(G, m, 'blade', `saw the famous weapon ${r.name}`, 14, 20);
  choose(G, it);
}
// ---- the bearer ----
const worthy = (G, u) => u.fa.nerve + u.fa.kind * .7 + skill(u, 'fight') * 6 + (u.squad ? 40 : 0);
function choose(G, it) {
  const l = folk(G).filter(u => !u.child && !u.berserk).sort((a, b) => worthy(G, b) - worthy(G, a) || a.id - b.id);
  if (!l.length) return;
  say(G, `${l[0].name} now carries ${it.name}. To choose somebody else, see More, then The old riddle.`, 1, l[0].i);
  giveBlade(G, it, l[0]);
}
export function giveBlade(G, it, u) {
  const o = G.unitById.get(it.held);
  if (o && o !== u && o.eq && o.eq.weapon === it.id) { delete o.eq.weapon; it.held = 0; it.res = 0; moveItem(G, it, o.i); }
  it.bearer = u.id; it.forbid = 0; it.mark = 0; it.melt = 0;
  think(G, u, 'bearer', `was chosen to carry ${it.name}`, 20, 28);
}
export const heroBlades = G => [...G.items.values()].filter(it => it.hero);
function bladeCare(G) { // the bearer keeps the blade at hand, and somebody new takes it up when they fall
  if (!G.blades) return;
  for (const it of heroBlades(G)) {
    const u = it.bearer && G.unitById.get(it.bearer), away = G.away.some(m => m.men.some(q => q.id === it.bearer));
    if (away) continue;
    if (!u || u.gone || u.k !== 'mole') { if (it.i >= 0 && !it.res && folk(G).some(q => !q.child)) choose(G, it); continue; }
    if (it.i < 0 || it.res || it.forbid || u.asleep || u.abed || u.out > G.tick || (u.job && ['fight', 'flee', 'eat', 'drink', 'sleep', 'rescue'].includes(u.job.type)) || comps(G)[it.i] !== comps(G)[u.i]) continue;
    release(G, u);
    wear(G, u, 'weapon', it);
  }
}
export const bladeName = (G, u) => { const it = u.eq && G.items.get(u.eq.weapon); return it && it.hero ? it.name : ''; };
