// The crypt: a zone with coffins and memorial slabs, where the dead still help the living.
// Moles keep vigils there. A vigil eases grief, teaches a little of what the dead mole knew, and lights a lantern.
// When all lanterns burn and raiders come, the buried rise as guardians and fight. Then the lanterns go out, and the vigils begin again.
import { TPD } from '../data.js';
import { pick } from '../rng.js';
import { xpFor, levelOf, LABORS } from '../data/skills.js';
import { near8, near4 } from './path.js';
import { comps, say, addItem, delItem, folk, chronicle, sound, fx, inZone, zonesOf, meeting } from './core.js';
import { addFolk, think, train } from './units.js';
import { builts } from './match.js';
import { roomValue, mid } from './build.js';
import { downed } from './body.js';
import { onDuty } from './squads.js';
import { allyTick } from './bell.js';

export const LANTERNS = 6;
const MOST = 6; // guardians in one raid
const NAMES = ['The Quiet Barrow', 'The Long Rest', 'The Lantern Barrow', 'The Low Barrow', 'The Still Bank', 'The Old Roots'];
const ARMS = { sword: 'sword', axe: 'axe', maul: 'maul', spear: 'spear', knife: 'dagger', whip: 'whip', wrestle: 'spear', shot: 'spear' };
export const cryptName = n => (n < NAMES.length ? NAMES[n] : `Crypt ${n + 1}`);
// What the burrow keeps of somebody who died: the work they knew best, and how they fought.
const top = (u, l) => l.reduce((a, k) => ((u.sk[k] || 0) > a[1] ? [k, Math.round(u.sk[k])] : a), ['', 0]);
export const legacy = u => ({ knew: top(u, Object.keys(LABORS)), arms: top(u, Object.keys(ARMS)), fought: Math.round(u.sk.fight || 0) });

const GRAVES = ['coffin', 'slab'];
export const restersOf = (G, z) => GRAVES.flatMap(t => builts(G, t)).filter(b => b.uid && inZone(G, z, b.tiles[0])).map(b => ({ b, d: G.dead.find(d => d.id === b.uid) })).filter(q => q.d);
export const inCrypt = (G, b) => zonesOf(G, 'crypt').some(z => inZone(G, z, b.tiles[0]));
// A finer crypt wakes more of the dead, and they fight better.
export function gradeOf(G, z, l = restersOf(G, z)) {
  const v = l.length ? roomValue(G, l[0].b.tiles[0]) : 0;
  return [100, 250, 600].filter(n => v >= n).length;
}
export const guardsOf = (G, z, l = restersOf(G, z)) => Math.min(MOST, l.length, 2 + gradeOf(G, z, l));
const level = q => (q.d.fought ? levelOf(q.d.fought) : 0);
const strongest = l => [...l].sort((a, b) => level(b) - level(a) || a.d.id - b.d.id);

// ---- vigils ----
const footOf = (G, b, c, me) => [mid(b), ...near8(mid(b))].find(i => G.walk[i] === 1 && c[i] === me);
const grieves = (u, d) => u.th.some(t => t.k === `death${d.id}` && t.v < 0);
export function cryptDay(G) {
  const zs = zonesOf(G, 'crypt');
  if (!zs.length) return;
  const c = comps(G), busy = new Set();
  for (const u of folk(G)) u.vigil = 0;
  for (const z of zs) {
    const l = restersOf(G, z);
    if (!l.length) continue;
    const n = folk(G).length >= 15 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const can = folk(G).filter(u => !u.child && !busy.has(u.id) && !u.hum && !u.abed && !u.berserk && !(u.squad && onDuty(G, u)) && l.some(q => footOf(G, q.b, c, c[u.i]) !== undefined));
      if (!can.length) break;
      const sad = can.filter(u => l.some(q => grieves(u, q.d))), u = pick(G.rng, sad.length ? sad : can), open = l.filter(q => footOf(G, q.b, c, c[u.i]) !== undefined);
      const mine = open.filter(q => grieves(u, q.d)), q = pick(G.rng, mine.length ? mine : open);
      busy.add(u.id);
      u.vigil = q.b.id;
    }
  }
}
export function vigilCall(G, u) { // the mole goes when it is free
  const b = G.buildings.get(u.vigil);
  u.vigil = 0;
  if (!b || !b.uid) return false;
  const c = comps(G), at = footOf(G, b, c, c[u.i]);
  if (at === undefined) return false;
  u.job = { type: 'act', k: 'vigil', b: b.id, at, end: G.tick + 160, items: [], f: 0 };
  return true;
}
export function vigilEnds(G, u, j) {
  const b = G.buildings.get(j.b), d = b && G.dead.find(q => q.id === b.uid), z = b && zonesOf(G, 'crypt').find(q => inZone(G, q, b.tiles[0]));
  if (!d) return;
  think(G, u, 'vigil', `kept a vigil for ${d.n}`, 7, 4);
  for (const t of u.th) if (t.k === `death${d.id}` && t.v < 0) t.v = Math.round(t.v / 2);
  const [k, xp] = d.knew || ['', 0];
  if (k && (u.sk[k] || 0) < xp) { train(G, u, k, 60 + 20 * levelOf(xp)); u.sk[k] = Math.min(u.sk[k], xp); } // nobody learns more here than the dead knew
  fx(G, b.tiles[0], '*', '#ffd880', 30);
  if (!z || (z.lit || 0) >= LANTERNS) return;
  z.lit = (z.lit || 0) + 1;
  if (z.lit === LANTERNS) say(G, `All ${LANTERNS} lanterns burn in ${z.n}. The dead will rise and fight when raiders come.`, 1, b.tiles[0], 'folk');
}

// ---- guardians ----
export function whyAsleep(G, z) { // why nobody can rise now, or ''
  if (!G.raid || G.raid.over) return 'The dead rise only while raiders attack.';
  if (!restersOf(G, z).length) return 'Nobody rests here yet.';
  if ((z.lit || 0) < LANTERNS) return 'Not all lanterns burn yet.';
  return '';
}
export function cryptWatch(G) {
  if (!G.raid || G.raid.over) return;
  for (const z of zonesOf(G, 'crypt')) if (!z.still && !whyAsleep(G, z)) rise(G, z);
}
export function rise(G, z) {
  if (whyAsleep(G, z)) return false;
  const c = comps(G), all = restersOf(G, z), g = gradeOf(G, z, all), l = strongest(all).slice(0, guardsOf(G, z, all)), home = meeting(G), up = [];
  for (const q of l) {
    const at = footOf(G, q.b, c, c[home]) ?? home, lvl = Math.max(3, Math.min(9, level(q))) + g, [k] = q.d.arms && q.d.arms[0] ? q.d.arms : ['spear'], arm = ARMS[k];
    const u = addFolk(G, at, { peo: q.d.peo || 'mole', col: q.d.col, hat: q.d.hat });
    Object.assign(u, { k: 'ally', shade: 1, name: `${q.d.n}`, lvl, until: G.tick + TPD * 3, squad: 0, desc: `${q.d.n} died, and rose from ${z.n} to guard ${G.name}.` });
    u.sk = { fight: xpFor(lvl - 1), dodge: xpFor(lvl - 1), [k === 'shot' || k === 'wrestle' ? 'spear' : k]: xpFor(lvl) };
    for (const [t, m, s] of [[arm, 'iron', 'weapon'], ['shield', 'oak', 'shield']]) { const it = addItem(G, t, m, -1, { q: g }); it.res = it.held = u.id; u.eq[s] = it.id; }
    for (const i of [at, ...near4(at)]) fx(G, i, '*', '#c0d8f0', 26);
    up.push(q.d.n);
  }
  z.lit = 0; z.rose = (z.rose || 0) + 1;
  G.folkCache = null;
  sound(G, 'bell');
  say(G, `The lanterns go out in ${z.n}, and the dead rise to fight for you: ${up.join(', ')}.`, 1, l[0].b.tiles[0], 'fight');
  chronicle(G, `The dead of {s${G.home}} rose from ${z.n} and fought beside the living.`);
  for (const m of folk(G)) think(G, m, 'risen', 'saw the dead rise to protect the burrow', 8, 5);
  return true;
}
export function shadeTick(G, u) {
  if (!G.raid || G.tick > u.until || downed(G, u) || u.blood < 25) return fade(G, u);
  return allyTick(G, u);
}
export function fade(G, u) { // they leave nothing behind, and nobody dies twice
  if (u.gone) return undefined;
  u.gone = true;
  for (const s in u.eq) { const it = G.items.get(u.eq[s]); if (it) { it.held = 0; it.res = 0; delItem(G, it); } }
  u.eq = {};
  fx(G, u.i, '*', '#c0d8f0', 26);
  return undefined;
}
