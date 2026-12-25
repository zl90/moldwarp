// Brings every tale of a burrow to life at once, for screenshots and for the interface audit.
import { W, TPD } from '../src/data.js';
import * as C from '../src/sim/core.js';
import { canPlace, placeBuilding, complete } from '../src/sim/build.js';
import { newRiddle, giveBlade } from '../src/sim/riddle.js';
import { newLord, lordDay } from '../src/sim/warlord.js';
import { befriend, pactsOf } from '../src/sim/bell.js';
import { hang } from '../src/sim/tapestry.js';
import { addFolk, addUnit } from '../src/sim/units.js';
import { arm } from '../src/sim/foes.js';

export const SCENES = ['found', 'blade', 'lord', 'oath', 'feast', 'raid', 'relic', 'beast', 'wed', 'birth', 'war', 'book', 'deep', 'office', 'child', 'year', 'grave', 'leaf'];
export function put(G, type, r = 24) { // the free place nearest the start
  const x = C.X(G.start), y = C.Y(G.start), z = C.Z(G.start);
  for (let d = 2; d < r; d++) for (let a = -d; a <= d; a++) for (let b = -d; b <= d; b++) {
    if (Math.max(Math.abs(a), Math.abs(b)) !== d || !canPlace(G, type, x + a, y + b, z).tiles) continue;
    const q = placeBuilding(G, type, x + a, y + b, z);
    complete(G, q);
    return q;
  }
  return null;
}
export function tell(G) {
  const l = C.folk(G).filter(u => !u.child), bell = put(G, 'bell'), frame = put(G, 'tapestry'), cast = l.slice(0, 2).map(u => ({ sp: u.peo, col: u.col, hat: u.hat || 0, fem: u.fem }));
  G.riddle = null;
  newRiddle(G);
  if (G.riddle) { G.riddle.hints = [2, 1, 0]; G.riddle.tries = 2; }
  const w = G.world, rid = w.relics.length;
  w.relics.push({ id: rid, n: 'Larksong', type: 'sword', maker: null, made: 12, at: G.home, state: 'held at', desc: 'A sword of old steel that has never rusted.' });
  const it = C.addItem(G, 'sword', 'steel', G.start, { q: 5, name: 'Larksong', desc: 'A sword of old steel that has never rusted.', hero: 1, boon: 1.45, val: 3200, rid });
  G.blades = 1;
  giveBlade(G, it, l[0]);
  newLord(G);
  G.lord.next = 0; G.lord.scars = ['a notched ear']; G.lord.met = 1; G.lord.trait = 'superstitious';
  G.raid = null;
  G.peace = false; lordDay(G); G.peace = true;
  befriend(G, 35);
  pactsOf(G)[1].rest = G.tick + TPD * 3; pactsOf(G)[1].helped = 1;
  if (frame) SCENES.slice(0, 11).forEach((sc, k) => { const p = C.addItem(G, 'panel', 'linen', G.start, { q: k % 5, panel: { sc, y: 61, txt: `A trial picture for “${sc}”, with words that run over more than one line on a phone.`, cast, by: l[1].name, q: k % 5, seed: k } }); hang(G, frame, p); });
  C.addItem(G, 'panel', 'linen', G.start, { q: 1, panel: { sc: 'leaf', y: 62, txt: 'A border of oak leaves, acorns and one hidden snail.', cast: [], by: l[1].name, q: 1, seed: 30 } });
  G.feasts.unshift({ n: 'Harvest Table', y: 61, t: G.tick, score: 72, menu: ['turnip and barrowcorn dumplings', 'smoky brook trout chowder', 'gloomcap stout, straight from the barrel'], guests: 3, champ: l[0].name, bowls: 9, cook: l[1].name, toast: `${l[0].name} raised a cup to full stores and dry boots`, song: `${l[1].name} led the singing of an old round in four parts`, tale: '' });
  const near = k => G.start + k + 2 * W, spot = k => [0, 1, 2, 3, -1, -2, -3].map(d => near(k + d)).find(i => G.walk[i] === 1) || G.start;
  ['otter', 'squirrel', 'hare', 'badger'].forEach((peo, k) => {
    const u = addFolk(G, spot(k * 2 - 3), { peo });
    Object.assign(u, { k: 'ally', co: peo, lvl: 5, until: G.tick + TPD * 9, squad: 0, desc: 'Sworn friends of the burrow.' });
  });
  const u = addUnit(G, 'warlord', spot(6) - 2 * W * (G.walk[spot(6) - 2 * W] === 1 ? 1 : 0), { name: G.lord.n, until: G.tick + TPD, lord: 1, boss: 1, sp: G.lord.sp, lvl: 8, desc: 'Leader of a horde.' });
  arm(G, u, 'sword', 'iron', 2);
  return { bell, frame, waystone: G.riddle && G.bAt[G.riddle.stone], cairn: G.riddle && G.bAt[G.riddle.tomb], lord: u.id };
}
