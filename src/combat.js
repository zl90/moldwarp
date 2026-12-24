// Fighting, wounds and death.
import { T, L, UNITS, ITEMS, MATS, PARTS, QMUL, TPD } from './data.js';
import { rnd, ri, pick } from './rng.js';
import { say, think, fx, train, skill, addItem, release, moveItem, moles, hostile, sound, chronicle } from './core.js';
import { F } from './data.js';

const poss = u => u.name;
export function armour(G, u) { let a = UNITS[u.k].arm || 0; for (const s of ['helm', 'mail', 'shield']) { const it = G.items.get(u.eq[s]); if (it) a += ITEMS[it.t].arm * (MATS[it.m].arm || .7) * (1 + (it.q || 0) * .12); } return a; }
export function attack(G, a, b) {
  const R = G.rng, d = UNITS[a.k]; a.cd = 9; a.lunge = G.tick; a.face = b.i;
  const w = G.items.get(a.eq.weapon), fs = skill(a, 'fight') + (a.lvl || 0), ds = skill(b, 'dodge') + (b.lvl || 0);
  if (a.k === 'mole') train(G, a, 'fight', 6); if (b.k === 'mole') train(G, b, 'dodge', 5);
  const verb = pick(R, w ? ITEMS[w.t].verb : d.verb), nm = w ? ` with a ${MATS[w.m].n} ${ITEMS[w.t].n}` : '';
  const line = t => { G.combat.push({ t: G.tick, txt: t[0].toUpperCase() + t.slice(1) }); if (G.combat.length > 160) G.combat.shift(); };
  if (rnd(R) > (b.asleep || b.down ? .97 : .68 + fs * .03 - ds * .035)) { line(`${poss(a)} lunges at ${poss(b)}, who ${pick(R, ['ducks', 'rolls aside', 'scrabbles clear', 'parries'])}.`); return; }
  let dmg = d.dmg; if (w) dmg = Math.max(dmg, ITEMS[w.t].dmg * (MATS[w.m].dmg || .8) * (1 + (w.q || 0) * .12));
  dmg *= (.7 + rnd(R) * .7) * (1 + fs * .07) * (a.berserk ? 1.3 : 1); const soak = armour(G, b) * (.5 + rnd(R) * .5); dmg = Math.max(.5, dmg - soak);
  const part = pick(R, PARTS), sev = dmg / UNITS[b.k].hp; b.hp -= dmg; sound(G, 'hit'); fx(G, b.i, '*', '#ff6050', 5);
  if (sev > .12) { b.bleed = Math.min(1, b.bleed + sev * .5); b.wo.push({ p: part, s: sev > .3 ? 2 : 1 }); if (b.wo.length > 8) b.wo.shift(); G.flag[b.i] |= F.BLOOD; }
  line(`${poss(a)} ${verb} ${poss(b)} in the ${part}${nm}, ${dmg < 1.5 ? 'but it glances off' : sev > .3 ? 'and something breaks' : sev > .12 ? 'opening a wound' : 'bruising it'}!`);
  if (b.hp <= 0) { a.kills = (a.kills || 0) + 1; if (hostile(b)) { a.slew = a.slew || []; a.slew.push(b.name); } die(G, b, `was slain by ${a.name}`, a); }
  else if (b.asleep) { release(G, b); }
}
export function hurt(G, u, n, how) { u.hp -= n; if (u.hp <= 0) die(G, u, how); }
export function die(G, u, how, by) {
  if (u.gone) return; u.gone = true; release(G, u); const d = UNITS[u.k];
  for (const s in u.eq) { const it = G.items.get(u.eq[s]); if (it) { it.held = 0; it.res = 0; moveItem(G, it, u.i); } } u.eq = {};
  if (u.loot) { const it = G.items.get(u.loot); if (it) { it.held = 0; it.res = 0; moveItem(G, it, u.i); } }
  if (u.k === 'mole') {
    say(G, `${u.name} ${how}.`, 2, u.i); G.dead.push({ n: u.name, how, t: G.tick }); G.stats.deaths++; chronicle(G, `${u.name} of ${G.name} ${how}.`);
    addItem(G, 'corpse', 0, u.i, { of: u.name, mole: 1, dt: G.tick });
    for (const m of moles(G)) if (m !== u) { const f = m.fr.includes(u.id); think(G, m, 'death' + u.id, f ? `is grieving for their friend ${u.name}` : 'saw a burrow-mate lost', f ? -22 : -6, f ? 8 : 4); }
  } else {
    if (hostile(u)) { G.stats.slain++; say(G, `${u.name} ${how}.`, 1, u.i); for (const m of moles(G)) think(G, m, 'win', 'is glad an enemy has fallen', 5, 3); } 
    if (!u.unlit) addItem(G, 'corpse', 0, u.i, { of: u.name, kind: u.k, dt: G.tick });
    if (u.beast !== undefined) { const b = G.world.beasts[u.beast]; b.alive = false; chronicle(G, `{b${b.id}} was slain at ${G.name}${by && by.k === 'mole' ? ` by ${by.name}` : ''}.`); say(G, `${u.name} is dead! The tale will be told for ages.`, 2, u.i); }
  }
}
