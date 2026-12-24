// Bodies: wounds, blood, pain, consciousness, infection and natural healing.
import { UNITS, BODIES, FOLK, TPD, levelOf, F } from '../data.js';
import { rnd } from '../rng.js';

export const LEVEL = ['', 'bruised', 'cut open', 'torn', 'broken', 'gone'];
export const partsOf = u => BODIES[UNITS[u.k].body];
export const sizeOf = u => (u.peo && FOLK[u.peo] ? FOLK[u.peo].size : UNITS[u.k].size) * (u.child ? .45 : 1) * (u.bulk || 1);
export const tough = u => Math.cbrt(sizeOf(u)) * 2.5 * (.85 + (u.at ? u.at.tough : .5) * .3);
export const skill = (u, s) => levelOf(u.sk[s]);

export const partLevel = (u, p) => u.wo.reduce((a, w) => (w.p === p ? Math.max(a, w.lv) : a), 0);
// How many parts with this flag still work.
export function working(u, flag) {
  const P = partsOf(u);
  let have = 0, all = 0;
  P.forEach((q, k) => { if (q.f.includes(flag)) { all++; if (partLevel(u, k) < 4) have++; } });
  return [have, all];
}
export function refresh(u) { // cached after each change to wounds
  const st = working(u, 's'), gr = working(u, 'g'), ey = working(u, 'e');
  u.legs = st[1] ? st[0] / st[1] : 1;
  u.paws = gr[1] ? gr[0] : 2;
  u.blind = ey[1] > 0 && ey[0] === 0;
  u.pain = Math.min(100, u.wo.reduce((a, w) => a + [0, 3, 8, 16, 26, 22][w.lv] * (w.ease || 1), 0) * (UNITS[u.k].nopain ? 0 : 1));
}
export const health = u => Math.max(0, Math.min(1, (u.blood / 100) * (1 - u.pain / 260) * (u.wo.some(w => w.inf > 40) ? .8 : 1)));
export const downed = (G, u) => u.out > G.tick || (u.legs !== undefined && u.legs < .34 && !(u.eq && u.eq.crutch));
export const needsCare = u => u.wo.some(w => (w.lv > 1 && !w.done) || w.inf > 20);

export function addWound(G, u, p, lv, how) {
  const P = partsOf(u)[p], size = P.z;
  const w = { p, lv, how, bl: 0, inf: 0, heal: 0, t: G.tick };
  if (lv >= 2 && !UNITS[u.k].noflesh && !UNITS[u.k].undead) w.bl = [0, 0, .035, .075, .05, .22][lv] * Math.min(1.6, .5 + size / 10) * (how === 'blunt' ? .35 : 1);
  if (how === 'heat') w.bl = 0;
  u.wo.push(w);
  if (u.wo.length > 14) u.wo.splice(u.wo.findIndex(q => q.lv < 2) >= 0 ? u.wo.findIndex(q => q.lv < 2) : 0, 1);
  if (w.bl > .04) G.flag[u.i] |= F.BLOOD;
  refresh(u);
  return w;
}
// Runs every 10 ticks for hurt creatures. Returns a cause of death, or ''.
export function bodyTick(G, u) {
  let bl = 0;
  for (const w of u.wo) {
    if (w.bl > 0) { bl += w.bl; w.bl = Math.max(0, w.bl - .0012 - (w.sut ? .01 : 0)); }
    if (w.lv > 1 && w.lv < 5 && !w.clean && G.tick - w.t > TPD * .6 && rnd(G.rng) < .0012) w.inf = Math.max(w.inf, 1);
    if (w.inf > 0) w.inf += w.clean ? -.35 : .12;
    if (w.inf > 130) return 'died of an infected wound';
  }
  u.blood += (UNITS[u.k].noflesh ? 0 : .05) - bl * 10;
  if (u.blood > 100) u.blood = 100;
  if (u.numb > 0) u.numb -= 1;
  if (u.blood <= 0) return 'bled to death';
  if (u.blood < 32 && rnd(G.rng) < .1) u.out = Math.max(u.out, G.tick + 60);
  if (u.pain > 62 && rnd(G.rng) < .06) u.out = Math.max(u.out, G.tick + 50);
  return '';
}
// Wounds close with time, faster when tended and at rest.
export function mend(G, u, rate = 1) {
  let changed = false;
  for (const w of u.wo) {
    if (w.lv === 5) { if (w.bl <= 0) w.ease = .1; continue; }
    if (w.lv === 4 && !w.set && isBone(u, w) && rnd(G.rng) < .7) continue;
    w.heal += rate * (u.asleep ? 1.7 : 1) * (w.done ? 2 : 1) * (.7 + (u.at ? u.at.heal : .5) * .6) / [1, .6, 1.6, 3.2, 6][w.lv];
    if (w.heal >= 10) { w.lv--; w.heal = 0; changed = true; if (w.lv < 2) { w.bl = 0; w.inf = 0; } }
  }
  const n = u.wo.length;
  u.wo = u.wo.filter(w => w.lv > 0);
  if (changed || n !== u.wo.length) refresh(u);
}
const isBone = (u, w) => /arm|leg|paw|wing|skull|chest/.test(partsOf(u)[w.p].n);
export const canUse = u => u.paws === undefined || u.paws > 0;
export function describe(u) {
  return u.wo.filter(w => w.lv > 0).sort((a, b) => b.lv - a.lv).map(w => {
    const tags = [w.bl > .02 && 'bleeding', w.inf > 20 && 'infected', w.sut && 'stitched', w.set && 'splinted', w.done && 'dressed'].filter(Boolean);
    return { txt: `${partsOf(u)[w.p].n} ${LEVEL[w.lv]}${tags.length ? ` (${tags.join(', ')})` : ''}`, bad: w.lv > 2 || w.inf > 20 || w.bl > .02 };
  });
}
