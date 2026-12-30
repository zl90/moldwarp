// Fighting, wounds and death. Every blow lands on one body part, and must get through armour, coat, muscle and bone.
import { allyFalls, askBell } from './bell.js';
import { lordFalls } from './warlord.js';
import { fade, legacy } from './crypt.js';
import { leave } from './spoils.js';
import { W, N, T, F, UNITS, ITEMS, MATS, TPD, COMBAT, COAT } from '../data.js';
import { rnd, pick, cbrt, log2 } from '../rng.js';
import { say, fx, addItem, release, moveItem, delItem, folk, hostile, sound, chronicle, ofType, near8, Z } from './core.js';
import { sees, dist, range, X, Y } from './path.js';
import { deed } from './men.js';
import { partsOf, partLevel, addWound, tough, sizeOf, downed, lost, works, refresh, stamina, spend, health, LAMED, NUMBED, ARTERY, LODGED } from './body.js';
import { an, learns, skill, train, think, dreamed, first, meet, bond } from './units.js';

const cap = s => s[0].toUpperCase() + s.slice(1);
export function line(G, txt, a, b) {
  G.combat.push({ t: G.tick, txt: cap(txt), a: a ? a.id : 0, b: b ? b.id : 0 });
  if (G.combat.length > 260) G.combat.shift();
}
export const weaponOf = (G, u) => { const w = G.items.get(u.eq.weapon); return w && (u.paws === undefined || u.paws > 0) ? w : null; };
const fightSkill = (u, s) => (u.lvl || 0) + skill(u, s);
const fleshy = u => !UNITS[u.k].noflesh && !UNITS[u.k].undead;

const worn = (G, b, r) => ['helm', 'mail', 'plate', 'gaunt', 'greaves'].some(s => { const it = G.items.get(b.eq[s]); return it && ITEMS[it.t].cover.includes(r); });
function coverOf(G, b, part) {
  let a = 0;
  const { r } = partsOf(b)[part];
  for (const s of ['helm', 'mail', 'plate', 'gaunt', 'greaves']) {
    const it = G.items.get(b.eq[s]);
    if (it && ITEMS[it.t].cover.includes(r)) a += ITEMS[it.t].ar * (MATS[it.m].hard || .5) * (1 + (it.q || 0) * .1);
  }
  for (const s of ['tunic', 'cloak', 'trousers', 'hood', 'shoes']) if (G.items.get(b.eq[s])) a += .05;
  return a * (1 + fightSkill(b, 'armourUse') * .02) + (UNITS[b.k].hide || 0) + (b.hide || 0);
}
// Choose where a blow lands. aim: skill, which favours the head. gap: look for a weak or bare spot as well.
export function pickPart(G, b, aim, gap) {
  const P = partsOf(b);
  let tot = 0;
  const w = P.map((p, k) => {
    if (p.f.includes('o') || lost(b, k)) return 0;
    let v = p.z;
    if (aim && (p.r === 'head' || p.r === 'neck')) v *= 1 + aim * .12;
    if (gap) v = Math.sqrt(p.z) * (p.f.includes('a') || p.f.includes('e') || p.f.includes('j') ? 2.5 : 1) / (.4 + coverOf(G, b, k));
    tot += v;
    return v;
  });
  let r = rnd(G.rng) * tot;
  for (let k = 0; k < P.length; k++) { r -= w[k]; if (w[k] && r <= 0) return k; }
  return 0;
}
// What lies under each region, with how much of it there is to hit.
function beneath(G, b, r) {
  const l = partsOf(b).map((p, k) => ({ p, k })).filter(({ p, k }) => p.f.includes('o') && p.r === r && partLevel(b, k) < 5);
  let n = rnd(G.rng) * l.reduce((a, q) => a + q.p.z, 0);
  for (const q of l) { n -= q.p.z; if (n <= 0) return q.k; }
  return -1;
}
const HOW = {
  cut: { 2: 'opening the skin and fat', 3: 'tearing the muscle', 4: 'cutting to the bone and splitting it', soft: 'laying it wide open' },
  pierce: { 2: 'piercing the skin and fat', 3: 'running deep into the muscle', 4: 'driving through and splitting the bone', soft: 'running it clean through' },
  blunt: { 2: 'splitting the skin', 3: 'crushing the muscle', 4: 'and the bone breaks', soft: 'crushing it' },
  heat: { 2: 'blistering the skin', 3: 'burning it to the muscle', 4: 'charring it to the bone', soft: 'charring it' },
};
const GRAZE = { cut: 'scratching', pierce: 'pricking', blunt: 'bruising it under', heat: 'singeing' };
const END = { eye: 'and the eye is blinded', eyes: 'and the eyes are blinded', teeth: 'and they are knocked out', fangs: 'and they snap off' };
function phrase(b, P, lv, kind) {
  if (lv === 1 && /(eyes?|teeth|fangs|claw)$/.test(P.n)) return 'leaving a small mark'; // no fur grows there
  if (lv === 1) return `${GRAZE[kind]} the ${COAT[UNITS[b.k].body]}`;
  if (lv === 5) { const e = END[P.n.split(' ').pop()]; return e || (kind === 'heat' ? 'and it burns away' : 'and it comes clean off'); }
  if (lv === 3 && !P.bone && P.z < 2) return { cut: 'slitting it', pierce: 'piercing it', blunt: 'bruising it badly', heat: 'burning it badly' }[kind];
  return lv === 4 && !P.bone ? HOW[kind].soft : HOW[kind][lv];
}
function level(r, kind) {
  if (r < .22) return 0;
  if (r < .5) return 1;
  if (r < .95) return 2;
  if (r < 1.55) return kind === 'blunt' && r > 1.15 ? 4 : 3;
  if (r < 2.3 || kind === 'blunt') return 4;
  return 5;
}
// Strike b with some force. Returns the phrase for the log. b.hitLv keeps how deep it went.
export function strike(G, b, part, force, kind, by, how, o) {
  const P = partsOf(b)[part], cov = coverOf(G, b, part);
  const soak = cov * (kind === 'blunt' ? 2.6 : 4.8) * (.75 + rnd(G.rng) * .5);
  b.hitLv = 0;
  if (kind === 'heat' && UNITS[b.k].fireproof) return 'but it does nothing at all';
  let lv = level((force - soak) / tough(b) * P.fr, kind);
  if (!lv && worn(G, b, P.r)) return 'but the armour stops it';
  if (!lv) return cov > .4 ? `but the thick ${COAT[UNITS[b.k].body]} stops it` : 'but it does no harm';
  if (lv === 5 && !P.sev) lv = 4;
  return land(G, b, part, lv, kind, by, how, o);
}
// A wound of a known depth, with all that follows from it.
function land(G, b, part, lv, kind, by, how, o = {}) {
  const P = partsOf(b)[part], old = partLevel(b, part), limb = P.r === 'arm' || P.r === 'leg' || P.r === 'wing' || P.f.includes('j');
  b.hitLv = lv;
  let txt = phrase(b, P, lv, kind);
  const x = deeper(G, b, P, lv, kind, limb, o);
  const w = addWound(G, b, part, lv, kind, x);
  if (by && lv > 2) w.by = by.name;
  if (!fleshy(b) && b.wo.reduce((a, q) => a + q.lv, 0) >= (UNITS[b.k].undead ? 9 : 14)) { die(G, b, how, by); return `${txt}, and it falls apart`; }
  if (b.k === 'mole') meetPain(G, b, lv);
  if (lv === 5 && P.z >= .5 && P.n !== 'teeth') addItem(G, 'limb', 0, b.i, { of: b.name, part: P.n, dt: G.tick });
  if (P.f.includes('n') && lv === 5) { die(G, b, 'was beheaded', by); return txt; }
  if (P.f.includes('b') && lv >= 4) { die(G, b, how, by); return txt; }
  if (kind === 'blunt' && P.r === 'head' && lv > 1 && P.z >= 1) { b.out = G.tick + lv * 22; txt += ', leaving them dazed'; }
  if (x & ARTERY) txt += ', and it bleeds heavily';
  if (x & LAMED) txt += ', and a tendon tears';
  if (x & NUMBED) txt += ', and a nerve is cut';
  if (x & LODGED) txt += ', and the point gets stuck in the wound';
  if (lv >= 3) txt += inward(G, b, P, lv, kind, by, how, old);
  if (b.gone) return txt;
  if (lv >= 3 && (P.r === 'arm' || P.r === 'paw' || P.n.endsWith('shoulder'))) txt += letGo(G, b, P);
  if (lv >= 3 && (P.r === 'leg' || P.r === 'foot') && !P.f.includes('c') && !(b.prone > G.tick) && !UNITS[b.k].fly && rnd(G.rng) < (lv - 2) * .3) { floor(G, b, 24); txt += ', and they fall'; }
  return txt;
}
function deeper(G, b, P, lv, kind, limb, o) {
  if (!fleshy(b) || lv < 3 || lv > 4) return 0;
  const R = G.rng, sharp = kind === 'cut' || kind === 'pierce';
  let x = 0;
  if (P.f.includes('a') && sharp && rnd(R) < (P.r === 'neck' ? .5 : .16)) x |= ARTERY;
  if (limb && sharp && rnd(R) < .18) x |= LAMED;
  if (limb && kind !== 'heat' && rnd(R) < .07) x |= NUMBED;
  if (o.shot && kind === 'pierce' && rnd(R) < .4) x |= LODGED;
  return x;
}
// A deep blow may go on into whatever lies beneath.
function inward(G, b, P, lv, kind, by, how, old) {
  if (P.f.includes('o') || rnd(G.rng) >= (P.z >= 5 ? .26 : .12) + (lv - 3) * .22 + (old > 2 ? .12 : 0)) return '';
  const k = beneath(G, b, P.r);
  return k < 0 ? '' : organ(G, b, k, Math.min(4, lv), kind, by, how);
}
function organ(G, b, k, lv, kind, by, how) {
  const { n, f } = partsOf(b)[k], many = /s$/.test(n) && n !== 'guts';
  const w = addWound(G, b, k, lv, kind);
  if (by) w.by = by.name;
  const hit = `, and the ${n} ${many || n === 'guts' ? 'are' : 'is'} ${f.includes('i') && lv > 3 ? 'broken' : 'hit'}`;
  if (f.includes('v') || (f.includes('b') && lv > 3)) { die(G, b, how, by); return hit; }
  if (f.includes('b')) b.out = G.tick + 120;
  if (f.includes('i') && lv > 3 && rnd(G.rng) < .4) {
    const lung = partsOf(b).findIndex(p => p.f.includes('r'));
    if (lung >= 0 && partLevel(b, lung) < 4) { addWound(G, b, lung, 4, 'pierce'); return `${hit}, driving into the lungs`; }
  }
  if (f.includes('u') && fleshy(b)) {
    if (lv > 3 && rnd(G.rng) < .5) { die(G, b, how, by); return `${hit}, and they stop breathing`; }
    return `${hit}, and they cannot move`;
  }
  if (f.includes('d') && fleshy(b)) { if (rnd(G.rng) < .3) w.x = NUMBED; refresh(b); return `${hit}, and they cannot feel their legs`; }
  if (f.includes('m') && fleshy(b)) { spend(G, b, 25); return `${hit}, and they feel sick`; }
  if (f.includes('r')) return `${hit}, and they fight for breath`;
  return hit;
}
const meetPain = (G, b, lv) => { if (lv > 2) think(G, b, 'hurt', 'was badly wounded', -8, 3); };
function floor(G, b, n) { b.prone = Math.max(b.prone || 0, G.tick + n); b.cd = Math.max(b.cd, 9); }
export const prone = (G, u) => u.prone > G.tick;
// The right paw holds the weapon, until it cannot.
function letGo(G, b, P) {
  const it = G.items.get(b.eq.weapon), k = partsOf(b).findIndex(p => p.n === 'right forepaw');
  if (!it || k < 0 || !(P.n.startsWith('right') || b.paws === 0) || works(b, k) || rnd(G.rng) < .3) return '';
  drop(G, b, it);
  return `, and the ${ITEMS[it.t].n} falls from their grip`;
}
function drop(G, b, it) {
  delete b.eq.weapon;
  it.held = 0; it.res = 0;
  moveItem(G, it, b.i);
  b.eqAt = G.tick + 60;
}

// ---- close quarters ----
const crowd = (G, b) => G.units.reduce((n, u) => n + (!u.gone && u.tg === b.id && G.tick - u.tgT < 30 && dist(u.i, b.i) <= 1 ? 1 : 0), 0);
// Who wins a trial of strength: weight, muscle, wrestling and wind all count.
function contest(G, a, b) {
  const might = u => sizeOf(u) * (.7 + (u.at ? u.at.str : .5) * .6) * (.6 + stamina(G, u) / 250) * (prone(G, u) ? .7 : 1);
  const p = .5 + .22 * log2(might(a) / might(b)) + (fightSkill(a, 'wrestle') - fightSkill(b, 'wrestle')) * .035;
  return rnd(G.rng) < Math.max(.06, Math.min(.94, p));
}
const holdOf = (G, a) => { const h = a.hold, b = h && G.unitById.get(h.who); if (!b || b.gone || dist(a.i, b.i) > 1 || downed(G, a)) { a.hold = null; return null; } return b; };
const heldBy = (G, b) => { const a = b.grip && G.unitById.get(b.grip); if (!a || a.gone || !a.hold || a.hold.who !== b.id || holdOf(G, a) !== b) { b.grip = 0; return null; } return a; };
function avoid(G, a, b, sk, ranged, ease = 0) {
  if (b.asleep || downed(G, b) || b.webbed > G.tick) return '';
  const R = G.rng, wind = stamina(G, b), mob = Math.max(0, crowd(G, b) - 1);
  const edge = sk * .028 + ease + (a.berserk ? .1 : 0) - (a.numb > 20 ? .15 : 0) - (a.blind ? .3 : 0) + (prone(G, b) ? .15 : 0) + (heldBy(G, b) ? .12 : 0) + Math.min(.18, mob * .05) + (wind < 25 ? .1 : 0) - (prone(G, a) ? .12 : 0);
  const sh = b.paws === 0 ? null : G.items.get(b.eq.shield);
  if (sh && rnd(R) < Math.max(.05, .2 + fightSkill(b, 'shield') * .03 - edge * .5)) { if (learns(b)) train(G, b, 'shield', 12); spend(G, b, 1); return 'catches it on a shield'; }
  if (rnd(R) < Math.max(.04, (ranged ? .16 : .3) + fightSkill(b, 'dodge') * .032 - edge - (1 - (b.legs ?? 1)) * .15)) { if (learns(b)) train(G, b, 'dodge', 10); spend(G, b, 2); return pick(R, prone(G, b) ? ['rolls away', 'twists away'] : ['ducks', 'rolls aside', 'scrambles away', 'jumps back', 'leans out of reach']); }
  const w = weaponOf(G, b);
  if (!ranged && w && rnd(R) < .08 + fightSkill(b, ITEMS[w.t].skill) * .02 - edge * .3) { spend(G, b, 1); return 'parries'; }
  return '';
}
// Other ways to use a weapon: the wrong end of it, or a different stroke.
const ALT = {
  sword: [['pierce', .95, ['thrusts at', 'lunges at'], ''], ['blunt', .55, ['strikes'], 'the handle of ']], axe: [['blunt', .65, ['strikes', 'shoves'], 'the flat of ']], spear: [['blunt', .5, ['trips', 'cracks'], 'the shaft of '], ['cut', .6, ['slashes'], 'the edge of ']],
  maul: [['blunt', .6, ['jabs'], 'the handle of ']], dagger: [['cut', .9, ['slashes', 'slits'], ''], ['blunt', .5, ['raps'], 'the handle of ']], pick: [['blunt', .6, ['clubs'], 'the handle of ']], whip: [['blunt', .5, ['cracks'], 'the handle of ']],
};
// The way a fighter goes in. force, cd and ease (how hard to avoid) all change with it.
const STYLE = {
  plain: { f: 1, cd: 0, ease: 0, cost: 4, say: '' }, quick: { f: .75, cd: -2, ease: .1, cost: 3, say: 'darts in and ' }, heavy: { f: 1.35, cd: 3, ease: -.09, cost: 8, say: 'swings with full strength and ' },
  aimed: { f: .95, cd: 1, ease: -.03, cost: 4, say: 'finds a weak spot and ', gap: 1 }, charge: { f: 1.25, cd: 2, ease: .02, cost: 8, say: 'charges in and ', knock: .35 }, last: { f: .7, cd: 2, ease: -.08, cost: 1, say: 'wearily ' },
};
function styleOf(G, a, b, sk) {
  const wind = stamina(G, a), big = sizeOf(a) > sizeOf(b) * 1.3;
  if (wind < 12) return STYLE.last;
  if (a.i !== a.from && G.tick - a.mt < 7 && wind > 40 && rnd(G.rng) < (big ? .5 : .2)) return STYLE.charge;
  const n = rnd(G.rng) * 10;
  if (n < 1.5) return wind > 35 ? STYLE.heavy : STYLE.plain;
  if (n < 3 + Math.min(1, sk * .1)) return STYLE.quick;
  return n < 3 + Math.min(3, sk * .3) && !UNITS[a.k].undead ? STYLE.aimed : STYLE.plain;
}
const their = (a, what) => (learns(a) ? `their ${what}` : an(what));
export function attack(G, a, b, answer) {
  const w = weaponOf(G, a), W = w && ITEMS[w.t];
  if (!answer) { a.cd = 8 + (w && w.t === 'maul' ? 2 : 0); a.tg = b.id; a.tgT = G.tick; }
  a.lunge = G.tick; a.face = b.i;
  const sn = W ? W.skill : 'wrestle', fury = a.trance > G.tick;
  const sk = fightSkill(a, sn) + fightSkill(a, 'fight') * .4 + (fury ? 4 : 0);
  if (learns(a)) { train(G, a, sn, 10); train(G, a, 'fight', 6); meet(a, 'fight', 30); }
  b.foe = a.id; b.hitAt = G.tick;
  if (!answer) {
    rage(G, a);
    if (escape(G, a) || wrestle(G, a, b, sk, w)) return;
    if (G.items.get(a.eq.shield) && a.paws > 1 && rnd(G.rng) < .07 && stamina(G, a) > 30) { bash(G, a, b, sk); return; }
  }
  blow(G, a, b, sk, w, W, answer);
}
// Hard pressed veterans sometimes go very calm, and very dangerous.
function rage(G, a) {
  if (a.trance > G.tick || fightSkill(a, 'disc') < 3 || crowd(G, a) < 3 || rnd(G.rng) > .06) return;
  a.trance = G.tick + 160;
  line(G, `${a.name} is surrounded, becomes very calm, and fights much harder!`, a);
}
function blow(G, a, b, sk, w, W, answer) {
  const R = G.rng, d = UNITS[a.k], st = answer ? STYLE.quick : styleOf(G, a, b, sk);
  let force = d.pw * (a.pwx || 1), kind = d.kind || 'blunt', verb = pick(R, W ? W.verb : (a.verb || d.verb)), end = '';
  const part = pickPart(G, b, sk, st.gap), P = partsOf(b)[part];
  if (W && !W.ranged) {
    const m = MATS[w.m], hard = coverOf(G, b, part) > 1.1, alt = ALT[w.t] && rnd(R) < (hard ? .35 : .15) ? pick(R, ALT[w.t].filter(q => !hard || q[0] === 'blunt')) : null;
    kind = alt ? alt[0] : W.kind;
    if (alt) { verb = pick(R, alt[2]); end = alt[3]; }
    force = Math.max(force, W.pw * (alt ? alt[1] : 1) * (kind === 'blunt' ? .6 + (m.wt || 1) * .7 : m.edge || .55) * (1 + (w.q || 0) * .08) * (w.boon || 1));
  }
  const withW = W ? ` with ${end}${w.hero ? w.name : their(a, `${MATS[w.m].n} ${W.n}`)}` : '';
  if (!answer) { a.cd = Math.max(5, a.cd + st.cd); if (spend(G, a, st.cost + (W && W.kind === 'blunt' ? 1.5 : 0) + (a.eq.plate ? .8 : 0) + (a.eq.mail ? .5 : 0))) line(G, `${a.name} is gasping for breath.`, a); }
  const miss = avoid(G, a, b, sk, false, st.ease);
  if (miss) { line(G, `${a.name} strikes at ${b.name}, who ${miss}.`, a, b); if (!answer) riposte(G, a, b, miss, st); return; }
  const wind = stamina(G, a);
  force *= st.f * cbrt(sizeOf(a) / 60) * (.55 + rnd(R) * .9) * (1 + sk * .035) * (a.at ? .85 + a.at.str * .3 : 1) * (a.berserk ? 1.3 : 1) * (wind < 25 ? .82 : 1) * (prone(G, a) ? .75 : 1) * (heldBy(G, a) ? .8 : 1);
  sound(G, 'hit');
  fx(G, b.i, '*', '#ff6050', 5);
  const res = strike(G, b, part, force, kind, a, `was killed by ${a.name}`);
  line(G, `${a.name} ${st.say}${verb} ${b.name} in the ${P.n}${withW}, ${res}!`, a, b);
  if (b.gone) return;
  if (st.knock && rnd(R) < st.knock * Math.min(2, sizeOf(a) / sizeOf(b))) { floor(G, b, 26); line(G, `${b.name} is knocked down!`, a, b); }
  if (d.venom && b.hitLv && fleshy(b)) { b.numb += 14; if (b.numb > 45) { b.out = G.tick + 120; line(G, `${b.name} is paralysed by the venom.`, a, b); } }
  if (a.k === 'moonbeast' && b.k === 'mole' && !b.curse && rnd(R) < .12) b.curse = 'moon';
  if (b.asleep) release(G, b);
  waver(G, b);
}
function riposte(G, a, b, miss, st) {
  const w = weaponOf(G, b), open = st === STYLE.heavy ? .15 : 0;
  if (!(miss === 'parries' || miss.startsWith('catches')) || prone(G, b) || heldBy(G, b) || rnd(G.rng) > .06 + open + fightSkill(b, w ? ITEMS[w.t].skill : 'wrestle') * .02) return;
  line(G, `${b.name} strikes back at once.`, b, a);
  attack(G, b, a, true);
}
function bash(G, a, b, sk) {
  spend(G, a, 6);
  const miss = avoid(G, a, b, sk, false);
  if (miss) { line(G, `${a.name} swings a shield at ${b.name}, who ${miss}.`, a, b); return; }
  const part = pickPart(G, b, sk), res = strike(G, b, part, 4 * cbrt(sizeOf(a) / 60) * (.7 + rnd(G.rng) * .7) * (1 + sk * .03), 'blunt', a, `was killed by ${a.name}`);
  line(G, `${a.name} slams a shield into ${b.name}’s ${partsOf(b)[part].n}, ${res}!`, a, b);
  sound(G, 'hit');
  if (!b.gone && contest(G, a, b)) { floor(G, b, 24); line(G, `${b.name} is knocked down!`, a, b); }
}
// Raiders are in it for the plunder. When it goes badly, some of them run.
function waver(G, b) {
  if (!b.raid || UNITS[b.k].boss || UNITS[b.k].undead || b.until <= G.tick || (health(b) > .45 && stamina(G, b) > 8)) return;
  if (rnd(G.rng) > .12 - (b.lvl || 0) * .008) return;
  b.until = G.tick;
  line(G, `${b.name} gives up the fight and runs.`, b);
}
// ---- wrestling ----
function escape(G, a) {
  const h = heldBy(G, a);
  if (!h) return false;
  spend(G, a, 5);
  if (contest(G, a, h)) { h.hold = null; a.grip = 0; line(G, `${a.name} breaks free of ${h.name}.`, a, h); return rnd(G.rng) < .5; }
  if (h.hold.k === 'choke') { line(G, `${a.name} claws at ${h.name}’s grip, but cannot break it.`, a, h); return true; }
  return false;
}
function wrestle(G, a, b, sk, w) {
  const body = UNITS[a.k].body, on = holdOf(G, a);
  if (on && on !== b) { a.hold = null; return false; }
  if (on) return press(G, a, b, sk, body);
  if (UNITS[a.k].undead ? rnd(G.rng) > .1 : stamina(G, a) < 25) return false;
  if (sizeOf(b) > sizeOf(a) * 3 || !fleshy(b) || prone(G, a)) return false;
  const jaws = body !== 'folk' && UNITS[a.k].verb.some(v => /bite|savage|worr|snap|lash|crush/.test(v)), odds = jaws ? .12 : .02 + (w ? 0 : .08 + fightSkill(a, 'wrestle') * .012);
  if (body === 'shade' || body === 'bird' || (body !== 'folk' && !jaws) || rnd(G.rng) > odds) return false;
  spend(G, a, 5);
  const miss = avoid(G, a, b, sk, false);
  if (miss) { line(G, `${a.name} ${jaws ? 'snaps at' : 'grabs at'} ${b.name}, who ${miss}.`, a, b); return true; }
  const P = partsOf(b), l = P.map((p, k) => k).filter(k => !P[k].f.includes('o') && !P[k].f.includes('c') && P[k].z >= .8 && !lost(b, k) && /arm|paw|leg|foot|neck|tail|wing/.test(P[k].r)), k = pick(G.rng, l.length ? l : [0]);
  a.hold = { who: b.id, k: jaws ? 'jaws' : 'grip', p: k, n: 0 };
  b.grip = a.id; b.cd = Math.max(b.cd, 6);
  line(G, jaws ? `${a.name} sinks its teeth into ${b.name}’s ${P[k].n} and hangs on!` : `${a.name} grabs ${b.name} by the ${P[k].n}!`, a, b);
  if (jaws) strike(G, b, k, UNITS[a.k].pw * (a.pwx || 1) * cbrt(sizeOf(a) / 60) * .7, UNITS[a.k].kind, a, `was killed by ${a.name}`);
  return true;
}
// The holder presses the advantage: shake, throw, twist or choke.
function press(G, a, b, sk, body) {
  const h = a.hold, P = partsOf(b), p = P[h.p], how = `was killed by ${a.name}`, won = contest(G, a, b);
  spend(G, a, 5);
  b.cd = Math.max(b.cd, 5);
  if (lost(b, h.p)) { a.hold = null; return false; }
  if (h.k === 'jaws') {
    if (++h.n > 5 || !won) { if (h.n > 5) a.hold = null; return false; }
    line(G, `${a.name} shakes ${b.name} by the ${p.n}, ${strike(G, b, h.p, UNITS[a.k].pw * (a.pwx || 1) * cbrt(sizeOf(a) / 60) * (.8 + rnd(G.rng) * .8) * (1 + sk * .03), UNITS[a.k].kind, a, how)}!`, a, b);
    return true;
  }
  if (!won) return false;
  if (h.k === 'choke') {
    if (++h.n > 5) { line(G, `${a.name} chokes ${b.name} to death.`, a, b); a.hold = null; die(G, b, `was strangled by ${a.name}`, a); return true; }
    if (h.n > 2) b.out = Math.max(b.out, G.tick + 40);
    line(G, `${a.name} squeezes ${b.name}’s throat harder.`, a, b);
    return true;
  }
  if (p.r === 'neck' && body === 'folk') { h.k = 'choke'; h.n = 0; line(G, `${a.name} gets both paws around ${b.name}’s throat!`, a, b); return true; }
  if (h.k === 'lock') {
    const j = joint(P, h.p);
    a.hold = null;
    line(G, `${a.name} wrenches ${b.name}’s ${P[j].n}, ${land(G, b, j, P[j].bone ? 4 : 3, 'blunt', a, how)}!`, a, b);
    return true;
  }
  if (/arm|paw|leg|foot/.test(p.r) && rnd(G.rng) < .5) { h.k = 'lock'; line(G, `${a.name} twists ${b.name}’s ${p.n} and holds it tight.`, a, b); return true; }
  a.hold = null;
  const k = pickPart(G, b, 0);
  line(G, `${a.name} throws ${b.name} to the ground, and they land on the ${P[k].n}, ${strike(G, b, k, 5.5 * cbrt(sizeOf(b) / 60) * (.6 + rnd(G.rng) * .8), 'blunt', a, how)}!`, a, b);
  if (!b.gone) floor(G, b, 34);
  return true;
}
function joint(P, k) { for (let i = k; i >= 0; i = P[i].up) if (P[i].f.includes('j')) return i; return k; }
// ---- distance ----
// A battlement or an arrow slit right in front of somebody stops many bolts.
export function cover(G, from, to) {
  const j = to + Math.sign(X(from) - X(to)) + Math.sign(Y(from) - Y(to)) * W;
  return j >= 0 && j < N && G.tile[j] === T.FORT;
}
export function shoot(G, a, b, bow, bolts) {
  const R = G.rng, sk = fightSkill(a, 'shot'), d = range(a.i, b.i), aim = (Z(a.i) > Z(b.i) ? .1 : 0) - (cover(G, a.i, b.i) ? .3 : 0);
  a.cd = Math.max(14, 34 - sk); a.lunge = G.tick; a.face = b.i;
  if (learns(a)) train(G, a, 'shot', 12);
  const m = MATS[bolts.m];
  useBolt(G, bolts);
  G.shots.push({ a: a.i, b: b.i, t: G.tick, n: 3 + d / 3, ch: '-' });
  sound(G, 'chop');
  b.foe = a.id; b.hitAt = G.tick;
  if (rnd(R) > .42 + sk * .045 + aim - d * .015 - (1 - (a.eyes ?? 1)) * .15) { line(G, `${a.name} shoots at ${b.name} and misses.`, a, b); return; }
  const miss = avoid(G, a, b, sk, true);
  if (miss) { line(G, `${a.name} shoots at ${b.name}, who ${miss}.`, a, b); return; }
  const force = ITEMS.bolt.pw * (m.edge || .55) * (.7 + rnd(R) * .7) * (1 + sk * .03) * (1 + (bow.q || 0) * .06), part = pickPart(G, b, sk);
  const res = strike(G, b, part, force, 'pierce', a, `was shot by ${a.name}`, { shot: 1 });
  line(G, `${a.name}’s ${m.n} bolt hits ${b.name} in the ${partsOf(b)[part].n}, ${res}!`, a, b);
}
export function useBolt(G, it) { if (it.n > 1) it.n--; else delItem(G, it); }
// Breath of a dread: a cone of fire, frost or dust.
export function breathe(G, a, b) {
  a.cd = 30; a.breath = G.tick + 220;
  const NAME = { fire: 'fire', frost: 'freezing air', dust: 'choking dust', web: 'sticky webs' }[a.power];
  const C1 = { fire: '#ff8030', frost: '#b0e8ff', dust: '#c0b080', web: '#e8e0f8' }[a.power];
  line(G, `${a.name} breathes ${NAME}!`, a, b);
  say(G, `${a.name} breathes ${NAME}!`, 0, a.i);
  for (const i of [b.i, ...near8(b.i)]) {
    if (G.tile[i] === T.WALL) continue;
    fx(G, i, '≈', C1, 16);
    if (a.power === 'fire') G.flag[i] &= ~F.GRASS;
    if (a.power === 'web') G.flag[i] |= F.WEB;
    for (const u of G.units) {
      if (u.i !== i || u.gone || u === a) continue;
      if (a.power === 'web') { u.webbed = G.tick + 120; u.out = Math.max(u.out, G.tick + 30); } else if (a.power === 'dust') { u.out = Math.max(u.out, G.tick + 40); u.numb += 15; } else strike(G, u, pickPart(G, u, 0), 9 + rnd(G.rng) * 7, a.power === 'fire' ? 'heat' : 'pierce', a, a.power === 'fire' ? `was burned by ${a.name}` : `was frozen by ${a.name}`);
    }
  }
}
// Harm with no attacker: falls, crushing, heat.
export function harm(G, u, n, how, kind = 'blunt') {
  if (u.gone) return;
  const hits = 1 + (n > 14 ? 1 : 0) + (n > 28 ? 1 : 0);
  for (let k = 0; k < hits && !u.gone; k++) strike(G, u, pickPart(G, u, 0), n * (.6 + rnd(G.rng) * .7), kind, null, how);
  if (!u.gone && n > 40) die(G, u, how);
  if (!u.gone) u.why = how;
}
export const crush = (G, u, n) => harm(G, u, n, 'was crushed by falling rock');

export function die(G, u, how, by) {
  if (u.gone) return;
  if (u.shade) { fade(G, u); return; }
  u.gone = true;
  u.hold = null;
  if (u.host) deed(G, { k: 'dead', host: u.host, uid: u.uid, n: u.name, how, by: by ? by.name : '', byHost: by && by.host ? by.host : 0 });
  release(G, u);
  for (const s in u.eq) { const it = G.items.get(u.eq[s]); if (it) { it.held = 0; it.res = 0; moveItem(G, it, u.i); } }
  u.eq = {};
  if (u.loot) { const it = G.items.get(u.loot); if (it) { it.held = 0; it.res = 0; moveItem(G, it, u.i); } }
  if (by) { by.kills = by.kills || []; by.kills.push({ n: u.name, y: Math.floor(G.tick / TPD), k: u.k }); }
  if (u.k === 'mole') folkDies(G, u, how, by); else otherDies(G, u, how, by);
}
function folkDies(G, u, how, by) {
  say(G, `${u.name} ${how}.`, 2, u.i, 'death');
  G.dead.push({ id: u.id, n: u.name, how, t: G.tick, col: u.col, hat: u.hat, peo: u.peo, came: u.came, rest: 0, ...legacy(u) });
  G.stats.deaths++;
  askBell(G, 'toll');
  chronicle(G, `${u.name} of {s${G.home}} ${how}.`, 0);
  addItem(G, 'corpse', 0, u.i, { of: u.name, uid: u.id, mole: 1, peo: u.peo, dt: G.tick, kind: 'mole' });
  if (by && by.k === 'mole' && !u.berserk && !u.enemy) G.crimes.push({ t: G.tick, who: by.id, k: 'murder', n: `the killing of ${u.name}`, state: 'open' });
  for (const m of folk(G)) {
    if (m === u) continue;
    if (m.spouse === u.id) { m.spouse = 0; think(G, m, `death${u.id}`, `is heartbroken after losing ${u.fem ? 'a wife' : 'a husband'}`, -34, 14); } else if (u.parents.includes(m.id)) think(G, m, `death${u.id}`, 'has lost a child', -38, 16);
    else if (m.parents.includes(u.id)) think(G, m, `death${u.id}`, 'has lost a parent', -28, 12);
    else if (m.fr.includes(u.id)) think(G, m, `death${u.id}`, `is sad about the death of ${first(u)}`, -20, 8);
    else if (Z(m.i) === Z(u.i) && dist(m.i, u.i) < 12 && sees(G, m.i, u.i)) think(G, m, 'saw', 'saw somebody die', -10 + (m.sk.disc ? 4 : 0), 5);
    m.fr = m.fr.filter(f => f !== u.id);
  }
}
function otherDies(G, u, how, by) {
  const d = UNITS[u.k];
  if (hostile(u)) {
    G.stats.slain++;
    say(G, `${u.name} ${how}.`, u.boss || d.boss ? 2 : 0, u.i, 'fight');
    for (const m of folk(G)) think(G, m, 'win', 'is glad that an enemy died', 4, 3);
  } else if (u.tamed || d.tame) say(G, `${u.name} ${how}.`, 0, u.i);
  if (u.lord) lordFalls(G, u, by);
  if (u.k === 'ally') allyFalls(G, u);
  if (u.owner) { const o = G.unitById.get(u.owner); if (o && !o.gone) think(G, o, 'petdead', `misses ${u.name} very much`, -18, 9); }
  if (u.rose) addItem(G, 'corpse', 0, u.i, { ...u.rose, still: 1, dt: G.tick });
  else if (!d.unlit && !d.ghost && !d.pest && !d.undead && u.k !== 'emberling') addItem(G, 'corpse', 0, u.i, { of: u.name, uid: u.id, kind: u.k, dt: G.tick, peo: u.peo });
  if (u.k === 'trader' || u.k === 'guest') { G.goodwill = (G.goodwill || 0) - 8; for (const m of folk(G)) think(G, m, 'guestdead', 'is ashamed that a guest died here', -5, 4); }
  if (u.beast !== undefined) {
    const b = G.world.beasts[u.beast];
    b.alive = false; b.died = G.world.year;
    deed(G, { k: 'beast', id: b.id, by: by && by.side ? by.side : 0 });
    const hero = by && by.k === 'mole' ? by : null;
    chronicle(G, `{b${b.id}} was slain at {s${G.home}}${hero ? ` by ${hero.name}` : ''}.`);
    say(G, `The monster ${u.name} is dead! You won.`, 2, u.i, 'fight');
    if (hero) dreamed(G, hero, 'hero');
  }
  leave(G, u, by);
  if (by && by.k === 'mole' && by.kills && by.kills.filter(k => UNITS[k.k].hostile).length >= 5) dreamed(G, by, 'hero');
}
export const bestBolts = (G, u) => { let b = null, v = 0; for (const it of ofType(G, 'bolt')) if ((!it.res || it.res === u.id) && it.n > 0) { const q = MATS[it.m].edge || .5; if (q > v) { v = q; b = it; } } return b; };
export function combatSkills(u) { return Object.keys(COMBAT).filter(k => skill(u, k) > 0).sort((a, b) => u.sk[b] - u.sk[a]); }
// Two folk come to blows. Nobody means to kill, but accidents happen.
export function brawl(G, a, b) {
  line(G, `${a.name} and ${b.name} start a fist fight!`, a, b);
  say(G, `${a.name} started a fist fight with ${b.name}!`, 0, a.i);
  strike(G, b, pickPart(G, b, 0), 2.5 + rnd(G.rng) * 3, 'blunt', null, 'died in a fist fight');
  if (!b.gone) strike(G, a, pickPart(G, a, 0), 2 + rnd(G.rng) * 3, 'blunt', null, 'died in a fist fight');
  bond(G, a, b, -25);
  G.crimes.push({ t: G.tick, who: a.id, k: 'brawl', n: `fighting with ${b.name}`, state: 'open' });
}
