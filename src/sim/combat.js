// Fighting, wounds and death. Every blow lands on a body part and must get through whatever covers it.
import { T, F, UNITS, ITEMS, MATS, TPD, COMBAT } from '../data.js';
import { rnd, pick } from '../rng.js';
import { say, fx, addItem, release, moveItem, delItem, folk, hostile, sound, chronicle, ofType, near8, Z } from './core.js';
import { sees, dist } from './path.js';
import { partsOf, partLevel, addWound, tough, sizeOf, downed } from './body.js';
import { skill, train, think, dreamed, first, meet, bond } from './units.js';

const cap = s => s[0].toUpperCase() + s.slice(1);
export function line(G, txt, a, b) {
  G.combat.push({ t: G.tick, txt: cap(txt), a: a ? a.id : 0, b: b ? b.id : 0 });
  if (G.combat.length > 260) G.combat.shift();
}
export const weaponOf = (G, u) => { const w = G.items.get(u.eq.weapon); return w && (u.paws === undefined || u.paws > 0) ? w : null; };
const fightSkill = (u, s) => (u.lvl || 0) + skill(u, s);

function coverOf(G, b, part) {
  let a = 0;
  const n = partsOf(b)[part].n;
  for (const s of ['helm', 'mail', 'plate', 'gaunt', 'greaves']) {
    const it = G.items.get(b.eq[s]);
    if (it && ITEMS[it.t].cover.some(c => n.includes(c))) a += ITEMS[it.t].ar * (MATS[it.m].hard || .5) * (1 + (it.q || 0) * .1);
  }
  for (const s of ['tunic', 'cloak', 'trousers', 'hood', 'shoes']) if (G.items.get(b.eq[s])) a += .05;
  return a * (1 + fightSkill(b, 'armourUse') * .02) + (UNITS[b.k].hide || 0) + (b.hide || 0);
}
function pickPart(G, b, aim) {
  const P = partsOf(b);
  let tot = 0;
  const w = P.map((p, k) => {
    if (p.f.includes('o') || partLevel(b, k) === 5) return 0;
    let v = p.z;
    if (aim && /head|neck/.test(p.n)) v *= 1 + aim * .12;
    tot += v;
    return v;
  });
  let r = rnd(G.rng) * tot;
  for (let k = 0; k < P.length; k++) { r -= w[k]; if (w[k] && r <= 0) return k; }
  return 0;
}
const INSIDE = { head: ['skull'], chest: ['heart', 'lungs'], belly: ['liver', 'guts'], body: ['heart', 'lungs', 'guts', 'cold heart'] };
const SEVER = /arm|leg|paw|wing|ear|tail|neck|beak/;
const HOW = { cut: ['', 'bruising it', 'cutting it open', 'tearing it', 'shattering the bone', 'and it comes clean off'], pierce: ['', 'bruising it', 'piercing it', 'running it through', 'splitting the bone', 'and it comes clean off'], blunt: ['', 'bruising it', 'splitting the skin', 'mashing it', 'and the bone breaks', 'crushing it utterly'], heat: ['', 'singeing it', 'burning it', 'burning it badly', 'charring it to the bone', 'and it burns away'] };

function level(r, kind) {
  if (r < .22) return 0;
  if (r < .5) return 1;
  if (r < .95) return 2;
  if (r < 1.55) return kind === 'blunt' && r > 1.15 ? 4 : 3;
  if (r < 2.3 || kind === 'blunt') return 4;
  return 5;
}
// Strike b with some force. Returns the phrase for the log.
export function strike(G, b, part, force, kind, by, how) {
  const P = partsOf(b)[part], cov = coverOf(G, b, part);
  const soak = cov * (kind === 'blunt' ? 2.6 : 4.8) * (.75 + rnd(G.rng) * .5);
  if (kind === 'heat' && UNITS[b.k].fireproof) return 'but it does nothing at all';
  let lv = level((force - soak) / tough(b), kind);
  if (!lv) return cov > .4 ? 'but the armour turns it aside' : 'but it glances off';
  if (lv === 5 && !SEVER.test(P.n)) lv = 4;
  addWound(G, b, part, lv, kind);
  let txt = HOW[kind][lv];
  const D1 = UNITS[b.k];
  if ((D1.undead || D1.noflesh) && b.wo.reduce((a, w) => a + w.lv, 0) >= (D1.undead ? 9 : 14)) { die(G, b, how, by); return `${txt}, and it falls apart`; }
  if (b.k === 'mole') meetPain(G, b, lv);
  const old = partLevel(b, part);
  if (lv === 5) addItem(G, 'limb', 0, b.i, { of: b.name, part: P.n, dt: G.tick });
  if (P.f.includes('n') && lv === 5) { die(G, b, 'was beheaded', by); return txt; }
  if (kind === 'blunt' && /head|skull/.test(P.n) && lv > 1) { b.out = G.tick + lv * 22; txt += ', leaving them dazed'; }
  if (P.f.includes('b') && lv >= 4) { die(G, b, how, by); return txt; }
  if (lv >= 3 && INSIDE[P.n] && rnd(G.rng) < .16 + (lv - 3) * .16 + (old > 2 ? .1 : 0)) txt += organ(G, b, pick(G.rng, INSIDE[P.n]), lv, kind, by, how);
  return txt;
}
function organ(G, b, name, lv, kind, by, how) {
  const k = partsOf(b).findIndex(p => p.n === name);
  if (k < 0) return '';
  const f = partsOf(b)[k].f;
  addWound(G, b, k, Math.min(4, lv), kind);
  if (f.includes('v') || (f.includes('b') && lv > 3)) die(G, b, how, by);
  else if (f.includes('b')) b.out = G.tick + 120;
  return `, and the ${name} is hit`;
}
const meetPain = (G, b, lv) => { if (lv > 2) think(G, b, 'hurt', 'was badly wounded', -8, 3); };

function avoid(G, a, b, sk, ranged) {
  if (b.asleep || downed(G, b) || b.webbed > G.tick) return '';
  const R = G.rng, edge = sk * .028 + (a.berserk ? .1 : 0) - (a.numb > 20 ? .15 : 0) - (a.blind ? .3 : 0);
  const sh = G.items.get(b.eq.shield);
  if (sh && rnd(R) < Math.max(.05, .2 + fightSkill(b, 'shield') * .03 - edge * .5)) { if (b.k === 'mole') train(G, b, 'shield', 12); return 'catches it on a shield'; }
  if (rnd(R) < Math.max(.04, (ranged ? .16 : .3) + fightSkill(b, 'dodge') * .032 - edge)) { if (b.k === 'mole') train(G, b, 'dodge', 10); return pick(R, ['ducks', 'rolls aside', 'scrabbles clear', 'jumps back']); }
  const w = weaponOf(G, b);
  if (!ranged && w && rnd(R) < .08 + fightSkill(b, ITEMS[w.t].skill) * .02 - edge * .3) return 'parries';
  return '';
}
export function attack(G, a, b) {
  const R = G.rng, d = UNITS[a.k], w = weaponOf(G, a), W = w && ITEMS[w.t];
  a.cd = 8 + (w && w.t === 'maul' ? 2 : 0); a.lunge = G.tick; a.face = b.i;
  const sn = W ? W.skill : 'wrestle', sk = fightSkill(a, sn) + fightSkill(a, 'fight') * .4;
  if (a.k === 'mole') { train(G, a, sn, 10); train(G, a, 'fight', 6); meet(a, 'fight', 30); }
  b.foe = a.id; b.hitAt = G.tick;
  const withW = W ? ` with ${a.k === 'mole' ? 'their' : 'a'} ${MATS[w.m].n} ${W.n}` : '';
  const verb = pick(R, W ? W.verb : (a.verb || d.verb));
  const miss = avoid(G, a, b, sk, false);
  if (miss) { line(G, `${a.name} strikes at ${b.name}, who ${miss}.`, a, b); return; }
  let force = d.pw * (a.pwx || 1);
  let kind = d.kind || 'blunt';
  if (W && !W.ranged) { const m = MATS[w.m]; force = Math.max(force, W.pw * (W.kind === 'blunt' ? .6 + (m.wt || 1) * .7 : m.edge || .55) * (1 + (w.q || 0) * .08)); kind = W.kind; }
  force *= Math.cbrt(sizeOf(a) / 60) * (.55 + rnd(R) * .9) * (1 + sk * .035) * (a.at ? .85 + a.at.str * .3 : 1) * (a.berserk ? 1.3 : 1);
  const part = pickPart(G, b, sk), pn = partsOf(b)[part].n;
  sound(G, 'hit');
  fx(G, b.i, '*', '#ff6050', 5);
  const res = strike(G, b, part, force, kind, a, `was slain by ${a.name}`);
  line(G, `${a.name} ${verb} ${b.name} in the ${pn}${withW}, ${res}!`, a, b);
  if (b.gone) return;
  if (d.venom && res.includes('ing') && !UNITS[b.k].noflesh) { b.numb += 14; if (b.numb > 45) { b.out = G.tick + 120; line(G, `${b.name} goes limp as the venom takes hold.`, a, b); } }
  if (a.k === 'moonbeast' && b.k === 'mole' && !b.curse && rnd(R) < .12) b.curse = 'moon';
  if (b.asleep) release(G, b);
}
// ---- distance ----
export function shoot(G, a, b, bow, bolts) {
  const R = G.rng, sk = fightSkill(a, 'shot'), d = dist(a.i, b.i);
  a.cd = Math.max(14, 34 - sk); a.lunge = G.tick; a.face = b.i;
  if (a.k === 'mole') train(G, a, 'shot', 12);
  const m = MATS[bolts.m];
  useBolt(G, bolts);
  G.shots.push({ a: a.i, b: b.i, t: G.tick, n: 3 + d / 3, ch: '-' });
  sound(G, 'chop');
  b.foe = a.id; b.hitAt = G.tick;
  if (rnd(R) > .42 + sk * .045 - d * .015) { line(G, `${a.name} shoots at ${b.name} and misses.`, a, b); return; }
  const miss = avoid(G, a, b, sk, true);
  if (miss) { line(G, `${a.name} shoots at ${b.name}, who ${miss}.`, a, b); return; }
  const force = ITEMS.bolt.pw * (m.edge || .55) * (.7 + rnd(R) * .7) * (1 + sk * .03) * (1 + (bow.q || 0) * .06), part = pickPart(G, b, sk);
  const res = strike(G, b, part, force, 'pierce', a, `was shot by ${a.name}`);
  line(G, `${a.name}’s ${m.n} bolt hits ${b.name} in the ${partsOf(b)[part].n}, ${res}!`, a, b);
}
export function useBolt(G, it) { if (it.n > 1) it.n--; else delItem(G, it); }
// Breath of a dread: a cone of fire, frost or dust.
export function breathe(G, a, b) {
  a.cd = 30; a.breath = G.tick + 220;
  const NAME = { fire: 'a gout of flame', frost: 'a killing frost', dust: 'choking dust', web: 'sticky webs' }[a.power];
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
  u.gone = true;
  release(G, u);
  for (const s in u.eq) { const it = G.items.get(u.eq[s]); if (it) { it.held = 0; it.res = 0; moveItem(G, it, u.i); } }
  u.eq = {};
  if (u.loot) { const it = G.items.get(u.loot); if (it) { it.held = 0; it.res = 0; moveItem(G, it, u.i); } }
  if (by) { by.kills = by.kills || []; by.kills.push({ n: u.name, y: Math.floor(G.tick / TPD), k: u.k }); }
  if (u.k === 'mole') folkDies(G, u, how, by); else otherDies(G, u, how, by);
}
function folkDies(G, u, how, by) {
  say(G, `${u.name} ${how}.`, 2, u.i, 'death');
  G.dead.push({ id: u.id, n: u.name, how, t: G.tick, col: u.col, hat: u.hat, peo: u.peo, came: u.came, rest: 0 });
  G.stats.deaths++;
  chronicle(G, `${u.name} of {s${G.home}} ${how}.`, 0);
  addItem(G, 'corpse', 0, u.i, { of: u.name, uid: u.id, mole: 1, peo: u.peo, dt: G.tick, kind: 'mole' });
  if (by && by.k === 'mole' && !u.berserk && !u.enemy) G.crimes.push({ t: G.tick, who: by.id, k: 'murder', n: `the killing of ${u.name}`, state: 'open' });
  for (const m of folk(G)) {
    if (m === u) continue;
    if (m.spouse === u.id) { m.spouse = 0; think(G, m, `death${u.id}`, `is broken by the loss of ${u.fem ? 'a wife' : 'a husband'}`, -34, 14); } else if (u.parents.includes(m.id)) think(G, m, `death${u.id}`, 'has lost a child', -38, 16);
    else if (m.parents.includes(u.id)) think(G, m, `death${u.id}`, 'has lost a parent', -28, 12);
    else if (m.fr.includes(u.id)) think(G, m, `death${u.id}`, `is grieving for ${first(u)}`, -20, 8);
    else if (Z(m.i) === Z(u.i) && dist(m.i, u.i) < 12 && sees(G, m.i, u.i)) think(G, m, 'saw', 'saw somebody die', -10 + (m.sk.disc ? 4 : 0), 5);
    m.fr = m.fr.filter(f => f !== u.id);
  }
}
function otherDies(G, u, how, by) {
  const d = UNITS[u.k];
  if (hostile(u)) {
    G.stats.slain++;
    say(G, `${u.name} ${how}.`, u.boss || d.boss ? 2 : 0, u.i, 'fight');
    for (const m of folk(G)) think(G, m, 'win', 'is glad an enemy has fallen', 4, 3);
  } else if (u.tamed || d.tame) say(G, `${u.name} ${how}.`, 0, u.i);
  if (u.owner) { const o = G.unitById.get(u.owner); if (o && !o.gone) think(G, o, 'petdead', `misses ${u.name} dreadfully`, -18, 9); }
  if (u.rose) addItem(G, 'corpse', 0, u.i, { ...u.rose, still: 1, dt: G.tick });
  else if (!d.unlit && !d.ghost && !d.pest && !d.undead && u.k !== 'emberling') addItem(G, 'corpse', 0, u.i, { of: u.name, uid: u.id, kind: u.k, dt: G.tick, peo: u.peo });
  if (u.k === 'trader' || u.k === 'guest') { G.goodwill = (G.goodwill || 0) - 8; for (const m of folk(G)) think(G, m, 'guestdead', 'is ashamed that a guest died here', -5, 4); }
  if (u.beast !== undefined) {
    const b = G.world.beasts[u.beast];
    b.alive = false; b.died = G.world.year;
    const hero = by && by.k === 'mole' ? by : null;
    chronicle(G, `{b${b.id}} was slain at {s${G.home}}${hero ? ` by ${hero.name}` : ''}.`);
    say(G, `${u.name} is dead! The tale will be told for ages.`, 2, u.i, 'fight');
    if (hero) dreamed(G, hero, 'hero');
  }
  if (by && by.k === 'mole' && by.kills && by.kills.filter(k => UNITS[k.k].hostile).length >= 5) dreamed(G, by, 'hero');
}
export const bestBolts = (G, u) => { let b = null, v = 0; for (const it of ofType(G, 'bolt')) if ((!it.res || it.res === u.id) && it.n > 0) { const q = MATS[it.m].edge || .5; if (q > v) { v = q; b = it; } } return b; };
export function combatSkills(u) { return Object.keys(COMBAT).filter(k => skill(u, k) > 0).sort((a, b) => u.sk[b] - u.sk[a]); }
// Two folk come to blows. Nobody means to kill, but accidents happen.
export function brawl(G, a, b) {
  line(G, `${a.name} and ${b.name} come to blows!`, a, b);
  say(G, `${a.name} started a fist fight with ${b.name}!`, 0, a.i);
  strike(G, b, pickPart(G, b, 0), 2.5 + rnd(G.rng) * 3, 'blunt', null, 'died in a brawl');
  if (!b.gone) strike(G, a, pickPart(G, a, 0), 2 + rnd(G.rng) * 3, 'blunt', null, 'died in a brawl');
  bond(G, a, b, -25);
  G.crimes.push({ t: G.tick, who: a.id, k: 'brawl', n: `brawling with ${b.name}`, state: 'open' });
}
export { pickPart };
