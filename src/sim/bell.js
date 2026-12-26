// The Great Bell, and the sworn companies beyond the hills who come when it calls for help.
import { M, NAMES, FOLK, TPD } from '../data.js';
import { rnd, hash2 } from '../rng.js';
import { xpFor } from '../data/skills.js';
import { dist, near8, sees } from './path.js';
import { comps, say, addItem, folk, chronicle, sound, fx, release, year, free, ofType, takeOne } from './core.js';
import { addFolk, think, first } from './units.js';
import { go } from './jobs.js';
import { builts } from './match.js';
import { mid } from './build.js';
import { attack, shoot, weaponOf } from './combat.js';
import { downed } from './body.js';
import { edge, leave } from './foes.js';
import { invite } from './feast.js';
import { wander } from './folk.js';

export const SWORN = 40;
const REST = TPD * 7;
// The four companies. Their names and captains are drawn from the site, so every burrow has its own neighbors.
export const COMPANY = {
  otter: { n: ['the Reedwater Crew', 'the Millrace Spears', 'the Low Ferry Crew'], seat: 'a bend in the river', arm: 'spear', skill: 'spear', way: 'They fight with spears, side by side.' },
  squirrel: { n: ['the High Bough Archers', 'the Pinecone Volley', 'the Crow’s Nest Watch'], seat: 'the tall trees', arm: 'bow', skill: 'shot', way: 'They shoot crossbows from a distance and rarely miss.' },
  hare: { n: ['the Daybreak Runners', 'the Windrow Blades', 'the Milestone Company'], seat: 'the open hills', arm: 'sword', skill: 'sword', way: 'They fight with swords, and they arrive first.' },
  badger: { n: ['the Keeper of Cinder Hill', 'the Hermit of the Old Forge', 'the Lone Shield of Greywold'], seat: 'a hill far to the north', arm: 'maul', skill: 'maul', way: 'One badger with a huge hammer and strong armour. That is usually enough.' },
};
export function pactsOf(G) {
  if (G.pacts) return G.pacts;
  const h = (k, l) => l[Math.floor(hash2(k, 31, G.site.seed) * l.length)];
  G.pacts = Object.keys(COMPANY).map((k, i) => ({ k, n: h(i, COMPANY[k].n), lead: NAMES[(Math.floor(hash2(9, 31, G.site.seed) * NAMES.length) + i * 7) % NAMES.length], trust: 8 + Math.floor(hash2(i, 5, G.site.seed) * 14), sworn: 0, rest: 0, helped: 0, lost: 0, gift: 0 }));
  return G.pacts;
}
export const has = p => (p.k === 'badger' ? 'has' : 'have');
export function befriend(G, n, k) {
  for (const p of pactsOf(G)) {
    if (k && p.k !== k) continue;
    p.trust = Math.max(0, Math.min(100, p.trust + n));
    if (p.trust >= SWORN && !p.sworn) {
      p.sworn = 1;
      say(G, `${p.n} ${has(p)} become your ${p.k === 'badger' ? 'ally' : 'allies'}! ${builts(G, 'bell').length ? 'Help will come when your great bell rings during a raid.' : 'Build a great bell. Help will come when it rings during a raid.'}`, 1, -1, 'folk');
      chronicle(G, `${p.n[0].toUpperCase()}${p.n.slice(1)} swore an oath of friendship to {s${G.home}}.`);
    } else if (p.trust < SWORN - 15 && p.sworn) { p.sworn = 0; say(G, `${p.n} ${p.k === 'badger' ? 'is' : 'are'} no longer your ${p.k === 'badger' ? 'ally' : 'allies'}, because trust fell too low. Send food to win it back.`, 1, -1, 'folk'); }
  }
}
// ---- a hamper for the neighbors ----
const HAMPER = [['meal', 6], ['drink', 6]];
const stock = (G, t) => { let n = 0; for (const it of ofType(G, t)) if (free(it)) n += it.n; return n; };
export function hamperBar(G, k) {
  const p = pactsOf(G).find(q => q.k === k);
  if (p.gift > G.tick) return `They are still eating your last gift. Wait ${Math.ceil((p.gift - G.tick) / TPD)} more day${p.gift - G.tick > TPD ? 's' : ''}.`;
  if (HAMPER.some(([t, n]) => stock(G, t) < n + folk(G).length)) return `You need at least ${6 + folk(G).length} hot meals and ${6 + folk(G).length} drinks. Then you can send 6 of each, and enough stays for everyone at home.`;
  return '';
}
export function sendHamper(G, k) {
  if (hamperBar(G, k)) return false;
  const p = pactsOf(G).find(q => q.k === k);
  for (const [t, n] of HAMPER) { let left = n; while (left-- > 0) { const it = [...ofType(G, t)].filter(free).sort((a, b) => a.n - b.n || a.id - b.id)[0]; takeOne(G, it, it.i); } }
  p.gift = G.tick + TPD * 4;
  say(G, `You sent 6 hot meals and 6 drinks to ${p.n}. Their trust grows by 12.`, 0, -1, 'folk');
  befriend(G, 12, k);
  return true;
}
// ---- ringing ----
const RANK = { danger: 3, toll: 2, feast: 1, joy: 0 };
export function askBell(G, why) { // the burrow rings by itself, unless the player keeps the bell still
  const b = builts(G, 'bell').find(q => !q.still);
  if (!b || (b.pull && RANK[b.why] >= RANK[why])) return;
  b.pull = true; b.why = why; b.wait = 0;
}
export function ringBell(G, b, u) {
  const why = b.why === 'danger' && !G.raid && !G.foes.length ? 'joy' : b.why || 'joy';
  b.why = null; b.rung = G.tick;
  G.stats.rings = (G.stats.rings || 0) + 1;
  sound(G, 'bell');
  for (const i of [mid(b), ...near8(mid(b))]) fx(G, i, '♪', '#ffe080', 24);
  RING[why](G, b, u);
}
const RING = {
  danger(G, b) {
    for (const u of folk(G)) if (u.squad && u.asleep) { release(G, u); u.asleep = false; }
    const l = pactsOf(G).filter(p => p.sworn && p.rest <= G.tick && !G.coming.some(c => c.k === p.k));
    if (!G.raid) { say(G, 'The great bell rings: enemies are near!', 1, mid(b), 'fight'); return; }
    for (const p of l) G.coming.push({ k: p.k, t: G.tick + 160 - (b.q || 0) * 12 + (p.k === 'hare' ? -50 : 0) });
    say(G, l.length ? `The great bell calls for help. ${l.map(p => p.n).join(' and ')} will come to fight for you.` : 'The great bell rings, but no ally is ready to come. See More, then Allies.', 1, mid(b), 'fight');
    const L = G.lord;
    if (L && G.raid.lord && L.trait === 'superstitious' && !G.raid.bell) {
      G.raid.bell = 1;
      let n = 0;
      for (const f of G.units) if (f.raid && !f.lord && !f.gone && f.until > G.tick && rnd(G.rng) < .35) { f.until = G.tick; n++; }
      if (n) say(G, `The great bell scared off ${n} raider${n > 1 ? 's' : ''} of ${L.n}!`, 1, mid(b), 'fight');
    }
  },
  feast(G) { for (const u of folk(G)) think(G, u, 'bell', 'heard the bell ring for the feast', 3, 2); invite(G, 1 + (rnd(G.rng) < .5 ? 1 : 0)); },
  toll(G, b) {
    const d = G.dead[G.dead.length - 1];
    if (!d) return;
    say(G, `The bell tolls for ${d.n}.`, 0, mid(b), 'death');
    for (const u of folk(G)) {
      think(G, u, 'toll', `heard the bell ring for ${d.n}, who died`, 4, 4);
      for (const o of u.th) if (o.k === `death${d.id}` && o.v < 0) o.v = Math.round(o.v * .75);
    }
  },
  joy(G, b, u) { if (G.tick - (G.joyAt || -1e9) > TPD) { G.joyAt = G.tick; for (const m of folk(G)) think(G, m, 'bell', 'heard the great bell ring out', 4, 2); } say(G, `${u ? first(u) : 'Somebody'} rang the great bell. Everybody liked the sound.`, 0, mid(b)); },
};
// ---- help on the road ----
export function helpWatch(G) {
  for (const c of [...G.coming]) {
    const p = pactsOf(G).find(q => q.k === c.k);
    if (G.raid && !G.raid.over && G.tick < c.t) continue;
    G.coming.splice(G.coming.indexOf(c), 1);
    if (!G.raid || G.raid.over) { say(G, `${p.n} went back home, because the raid is over.`, 0, -1, 'folk'); continue; }
    muster(G, p);
  }
  for (const p of pactsOf(G)) if (p.here && !G.units.some(u => u.k === 'ally' && u.co === p.k && !u.gone)) homeward(G, p);
}
function muster(G, p) {
  const R = G.rng, e = edge(G), C = COMPANY[p.k], lone = p.k === 'badger', n = lone ? 1 : 2 + Math.round(p.trust / 25), y = Math.min(5, year(G));
  if (e < 0) return;
  for (let k = 0; k < n; k++) {
    const u = addFolk(G, e, { peo: p.k, fem: rnd(R) < .5 });
    Object.assign(u, { k: 'ally', co: p.k, lvl: (lone ? 8 : 4) + y, until: G.tick + TPD * 5, squad: 0, desc: `From ${p.n}, here to help ${G.name}.` });
    if (k === 0) u.name = `${p.lead} of ${p.n}`;
    u.sk.fight = u.sk.dodge = xpFor(u.lvl - 1); u.sk[C.skill] = xpFor(u.lvl);
    const give = (t, m, slot = 'weapon') => { const it = addItem(G, t, m, -1, { q: lone ? 3 : 1 }); it.res = it.held = u.id; u.eq[slot] = it.id; };
    if (C.arm === 'bow') { give('bow', 'ash'); u.ammo = 30; } else { give(C.arm, lone ? 'steel' : 'iron'); give('shield', 'oak', 'shield'); }
    if (lone || k === 0) give('helm', 'iron', 'helm');
    if (lone) give('mail', 'steel', 'mail');
  }
  p.here = 1; p.rest = G.tick + REST; p.helped++;
  sound(G, 'horn');
  say(G, `Help is here! ${p.n} ${has(p)} come to fight for you.`, 1, e, 'fight');
  chronicle(G, `${p.n[0].toUpperCase()}${p.n.slice(1)} answered the bell of {s${G.home}} and stood with its folk.`);
  for (const m of folk(G)) think(G, m, 'horns', `saw ${p.n} come to help`, 10, 5);
}
function homeward(G, p) {
  p.here = 0;
  befriend(G, -8, p.k);
  say(G, `${p.n} ${has(p)} gone home. Their trust in you drops by 8, because they risked their lives.`, 0, -1, 'folk');
}
export function allyFalls(G, u) {
  const p = pactsOf(G).find(q => q.k === u.co);
  if (p) { p.lost++; befriend(G, -5, p.k); }
  for (const m of folk(G)) think(G, m, 'allydead', `is sad that ${u.name} died while helping us`, -6, 5);
}
export function allyTick(G, u) {
  if (u.cd > 0 || u.out > G.tick || downed(G, u)) { if (G.tick > u.until + TPD * 2) u.exit = u.i; if (u.exit === u.i) leave(G, u); return undefined; }
  const c = comps(G), t = G.tick;
  let f = null, bd = 1e9;
  for (const q of G.foes) { if (q.gone) continue; const d = dist(u.i, q.i); if (d < bd && (c[q.i] === c[u.i] || sees(G, u.i, q.i))) { bd = d; f = q; } }
  if (!f) return !G.raid || t > u.until ? leave(G, u) : wander(G, u, .08);
  const w = weaponOf(G, u);
  if (w && w.t === 'bow' && bd > 1 && bd <= 12 && u.ammo > 0 && sees(G, u.i, f.i)) { u.ammo--; u.path = null; shoot(G, u, f, w, { id: 0, t: 'bolt', m: M.iron, n: 99 }); return undefined; }
  if (bd <= 1) { u.path = null; return attack(G, u, f); }
  if (t % 12 === u.id % 12) u.path = null;
  const g = [f.i, ...near8(f.i)].filter(i => G.walk[i] === 1);
  if (!g.length || go(G, u, g) < 0) wander(G, u, .15);
  return undefined;
}
export const companyWord = p => { if (p.sworn) return 'your allies'; if (p.trust >= 25) return 'good neighbours'; return p.trust >= 12 ? 'neighbours' : 'strangers'; };
export const captainOf = p => `${p.lead}, ${/^[aeiou]/.test(FOLK[p.k].one) ? 'an' : 'a'} ${FOLK[p.k].one}`;
