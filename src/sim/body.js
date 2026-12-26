// Bodies: wounds, blood, pain, consciousness, infection and natural healing.
import { UNITS, BODIES, FOLK, TPD, levelOf, F } from '../data.js';
import { rnd, cbrt } from '../rng.js';

export const LEVEL = ['', 'bruised', 'cut open', 'torn', 'broken', 'gone'];
export const partsOf = u => BODIES[UNITS[u.k].body];
export const sizeOf = u => (u.peo && FOLK[u.peo] ? FOLK[u.peo].size : UNITS[u.k].size) * (u.child ? .45 : 1) * (u.bulk || 1);
export const tough = u => cbrt(sizeOf(u)) * 2.5 * (.85 + (u.at ? u.at.tough : .5) * .3);
export const skill = (u, s) => levelOf(u.sk[s]);

export const partLevel = (u, p) => u.wo.reduce((a, w) => (w.p === p ? Math.max(a, w.lv) : a), 0);
export const LAMED = 1, NUMBED = 2, ARTERY = 4, LODGED = 8; // what else a wound (w.x) did: cut a tendon, cut a nerve, opened an artery, left a point inside
// Gone, or hanging from something that is gone.
export function lost(u, k) {
  const P = partsOf(u);
  for (let i = k; i >= 0; i = P[i].up) if (partLevel(u, i) === 5) return true;
  return false;
}
function useless(u, P, k) {
  if (u.wo.some(w => w.p === k && (w.lv > 3 || (w.x & 3)))) return true;
  return !!u.scars && u.scars.some(s => s.nerve && s.p === k);
}
// Does it still do its work? A paw is no use on a broken arm, nor without most of its claws.
export function works(u, k) {
  const P = partsOf(u);
  for (let i = k; i >= 0; i = P[i].up) if (useless(u, P, i)) return false;
  const c = P[k].kids.filter(i => P[i].f.includes('c'));
  return !c.length || c.filter(i => useless(u, P, i)).length <= c.length / 2;
}
// How many parts with this flag still work.
export function working(u, flag) {
  let have = 0, all = 0;
  partsOf(u).forEach((q, k) => { if (q.f.includes(flag)) { all++; if (works(u, k)) have++; } });
  return [have, all];
}
const share = ([a, b]) => (b ? a / b : 1);
export function refresh(u) { // cached after each change to wounds
  const P = partsOf(u), gr = working(u, 'g'), ey = working(u, 'e');
  const spine = f => P.some((q, k) => q.f.includes(f) && (u.wo.some(w => w.p === k && w.lv > 2) || useless(u, P, k)));
  u.legs = share(working(u, 's'));
  u.paws = gr[1] ? gr[0] : 2;
  u.eyes = share(ey);
  u.blind = ey[1] > 0 && ey[0] === 0;
  u.lung = share(working(u, 'r'));
  if (spine('u')) { u.legs = 0; u.paws = 0; } else if (spine('d')) u.legs = 0;
  u.pain = Math.min(100, u.wo.reduce((a, w) => a + [0, 3, 8, 16, 26, 22][w.lv] * (w.ease || 1) * (P[w.p].z < .5 ? .5 : 1) + (w.x & LODGED ? 5 : 0), 0) * (UNITS[u.k].nopain ? 0 : 1));
}
// ---- breath: effort tires a body, and rest gives it back ----
export const tireless = u => !!(UNITS[u.k].nopain || UNITS[u.k].noflesh || UNITS[u.k].undead);
export function stamina(G, u) {
  if (tireless(u)) return 100;
  const cap = u.lung !== undefined && u.lung < 1 ? 45 : 100;
  return Math.min(cap, (u.wd === undefined ? 100 : u.wd) + (G.tick - (u.wt || 0)) * .25);
}
export function spend(G, u, n) {
  const had = stamina(G, u);
  u.wd = Math.max(0, had - n * (1.35 - (u.at ? u.at.tough : .5) * .7));
  u.wt = G.tick;
  return had > 15 && u.wd <= 15;
}
export const health = u => Math.max(0, Math.min(1, (u.blood / 100) * (1 - u.pain / 260) * (u.wo.some(w => w.inf > 40) ? .8 : 1)));
export const downed = (G, u) => u.out > G.tick || (u.legs !== undefined && u.legs < .34 && !(u.eq && u.eq.crutch && u.paws !== 0));
export const needsCare = u => u.wo.some(w => (w.lv > 1 && !w.done) || w.inf > 20);

export function addWound(G, u, p, lv, how, x = 0) {
  const P = partsOf(u)[p];
  const w = { p, lv, how, bl: 0, inf: 0, heal: 0, t: G.tick };
  if (x) w.x = x;
  if (lv >= 2 && !UNITS[u.k].noflesh && !UNITS[u.k].undead) w.bl = [0, 0, .035, .075, .05, .22][lv] * Math.min(1.6, .5 + P.z / 10) * (how === 'blunt' && !P.f.includes('y') ? .35 : 1);
  if (P.f.includes('y')) w.bl *= 1.5;
  if (x & ARTERY) w.bl = w.bl * 1.6 + .05;
  if (how === 'heat') w.bl = 0;
  if (lv === 5) { const P2 = partsOf(u); u.wo = u.wo.filter(q => { for (let i = P2[q.p].up; i >= 0; i = P2[i].up) if (i === p) return false; return true; }); }
  u.wo.push(w);
  if (u.wo.length > 24) { const k = u.wo.findIndex(q => q.lv < 2); u.wo.splice(Math.max(0, k), 1); }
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
  if (u.wo.some(w => w.lv > 1 && partsOf(u)[w.p].f.includes('m')) && rnd(G.rng) < .015) { u.hu = Math.min(120, (u.hu || 0) + 12); u.wd = Math.max(0, stamina(G, u) - 30); u.wt = G.tick; }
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
    w.heal += rate * (u.asleep ? 1.7 : 1) * (w.done ? 2 : 1) * (w.x & LODGED ? .5 : 1) * (.7 + (u.at ? u.at.heal : .5) * .6) / [1, .6, 1.6, 3.2, 6][w.lv];
    if (w.heal >= 10) {
      if (w.lv > 2) w.worst = Math.max(w.worst || 0, w.lv);
      w.lv--; w.heal = 0; changed = true;
      if (w.lv < 2) { w.bl = 0; w.inf = 0; scar(G, u, w); }
    }
  }
  const n = u.wo.length;
  u.wo = u.wo.filter(w => w.lv > 0);
  if (changed || n !== u.wo.length) refresh(u);
}
// A deep wound leaves a mark. A cut nerve does not always knit again.
function scar(G, u, w) {
  const numb = !!(w.x & NUMBED) && rnd(G.rng) < .3;
  w.x = 0;
  if (!w.worst && !numb) return;
  u.scars = u.scars || [];
  if (u.scars.length < 12 || numb) u.scars.push({ p: w.p, lv: w.worst || 2, how: w.how, t: w.t, ...(w.by && { by: w.by }), ...(numb && { nerve: 1 }) });
}
const isBone = (u, w) => partsOf(u)[w.p].bone && !partsOf(u)[w.p].f.includes('c');
export const canUse = u => u.paws === undefined || u.paws > 0;
const MARK = { cut: 'a long scar', pierce: 'a round scar', blunt: 'a badly healed bone', heat: 'a burn scar' };
export const scarText = (u, s) => `${MARK[s.how] || 'a scar'} on the ${partsOf(u)[s.p].n}${s.by ? `, from ${s.by}` : ''}${s.nerve ? '. It has no feeling left' : ''}`;
const RUIN = { eye: 'put out', eyes: 'put out', teeth: 'knocked out', fangs: 'knocked out' };
function state(P, w) {
  if (w.lv === 5) return RUIN[P.n.split(' ').pop()] || 'gone';
  if (w.how === 'heat') return ['', 'singed', 'burned', 'badly burned', 'charred'][w.lv];
  if (w.lv === 4 && !P.bone) return w.how === 'blunt' ? 'crushed' : 'ruined';
  if (w.lv === 2 && w.how === 'blunt') return 'split';
  if (w.lv === 3 && !P.bone) return { cut: 'deeply cut', pierce: 'pierced', blunt: 'badly bruised' }[w.how] || LEVEL[3];
  if (w.lv === 3) return { cut: 'cut to the muscle', pierce: 'stabbed right through', blunt: 'badly crushed' }[w.how] || LEVEL[3];
  return LEVEL[w.lv];
}
export function describe(u) {
  return u.wo.filter(w => w.lv > 0).sort((a, b) => b.lv - a.lv).map(w => {
    const P = partsOf(u)[w.p], x = w.x || 0;
    const tags = [x & ARTERY && w.bl > .01 && 'artery cut', x & LAMED && 'tendon cut', x & NUMBED && 'nerve cut', x & LODGED && 'a sharp piece is stuck in it', w.bl > .02 && (P.f.includes('o') ? 'bleeding inside' : 'bleeding'), w.inf > 20 && 'infected', w.sut && 'stitched', w.set && 'splinted', w.done && 'bandaged'].filter(Boolean);
    return { p: w.p, txt: `${P.n} ${state(P, w)}${tags.length ? ` (${tags.join(', ')})` : ''}`, bad: w.lv > 2 || w.inf > 20 || w.bl > .02 };
  });
}
