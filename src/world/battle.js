// War in detail: armies and their captains, tactics and ground, sieges that last for years, duels, wounds and captives.
import { rnd, pick } from '../rng.js';
import { BODIES } from '../data/bodies.js';
import { PEOPLES } from './peoples.js';
import { markNear } from './lands.js';
import { record, kill, lose, ruin, liveSites, livingFigs, civPop, gap, claim, atWar } from './history.js';
import { knows, refugees, unsettle } from './realms.js';
import { oathAgainst, tie } from './lives.js';

const cap = s => s[0].toUpperCase() + s.slice(1);
const adult = (w, f) => w.year - f.born > 17;
// ---- wounds of the great ----
const HIT = BODIES.folk.filter(p => !/[ob]/.test(p.f) && p.z >= .25);
const heft = HIT.reduce((a, p) => a + Math.sqrt(p.z), 0);
const FATAL = ['head', 'neck', 'throat', 'chest', 'belly', 'chest', 'belly'];
function where(r) { let n = rnd(r) * heft; for (const p of HIT) { n -= Math.sqrt(p.z); if (n <= 0) return p; } return HIT[0]; }
const NICK = [[/eye/, ['One-Eye', 'the Squinter']], [/ear/, ['Half-Ear', 'Lop-Ear']], [/tail/, ['Stump-Tail', 'the Docked']], [/claw|toe/, ['Nine-Claws', 'the Short-Pawed']], [/leg|knee|hip|hindpaw/, ['the Lame', 'Stiff-Leg']], [/arm|elbow|shoulder|forepaw/, ['the One-Armed', 'Hook-Paw']], [/jaw|teeth|snout/, ['Crook-Jaw', 'the Lisper']]];
export function hurt(w, f, by, how) {
  const r = w.rng, p = where(r), gone = p.sev && !p.f.includes('n') && rnd(r) < (p.z < 1 ? .6 : .16);
  f.hurts = f.hurts || [];
  const old = f.hurts.find(h => h.p === p.n);
  if (old && old.gone) return null;
  const h = { p: p.n, y: w.year, by: by ? by.id : null, how, gone: gone ? 1 : 0 };
  if (f.hurts.length < 8) f.hurts.push(h);
  const nick = NICK.find(q => q[0].test(p.n));
  if (gone && nick && !f.called && rnd(r) < .7) { f.called = pick(r, nick[1]); h.nick = 1; }
  return h;
}
const nth = n => `${n}${(n % 100 > 10 && n % 100 < 14 ? '' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10]) || 'th'}`;
const ARM = ['a sword', 'an axe', 'a spear', 'a maul', 'a hooked knife', 'a long pike', 'a broken blade', 'bare claws'];
// Two named fighters meet. Returns who won, and a telling of it.
export function duel(w, a, b, place) {
  const r = w.rng, might = f => f.brave + (f.fame || 0) * .08 + f.kills * .05 - (f.hurts || []).filter(h => h.gone).length * .15 + rnd(r) * 1.3 - Math.max(0, w.year - f.born - 60) * .02;
  const [k, d] = might(a) >= might(b) ? [a, b] : [b, a], first = rnd(r) < .4 ? hurt(w, k, d, 'cut') : null, wa = pick(r, ARM);
  let t = '';
  if (first) t += first.gone ? `{f${d.id}} wounded {f${k.id}}, who lost their ${first.p}. ` : `{f${d.id}} wounded {f${k.id}} in the ${first.p}. `;
  const end = rnd(r);
  if (end < .55) {
    kill(w, d, `killed by ${k.n}`); k.kills++; k.fame = (k.fame || 0) + 1;
    t += `{f${k.id}} struck {f${d.id}} in the ${pick(r, FATAL)} with ${wa} and killed them${place ? ` ${place}` : ''}.`;
    oathAgainst(w, d, k);
    return { win: k, lost: d, t, dead: true };
  }
  const h = hurt(w, d, k, 'cut'), spot = place ? ` ${place}` : '';
  if (h) t += `{f${k.id}} beat {f${d.id}} with ${wa}${spot}. {f${d.id}} ${h.gone ? 'lost their' : 'was badly hurt in the'} ${h.p}, but lived${h.nick ? `, and was called ${d.called} from then on` : ''}.`; else t += `{f${k.id}} knocked {f${d.id}} down${spot}, but let them live.`;
  tie(w, k, d, 'foe');
  return { win: k, lost: d, t, dead: false, beaten: true };
}

// ---- tactics: each suits some ground, and beats some others ----
const TACTICS = {
  wall: { n: 'a wall of shields', beats: ['charge', 'swarm'], on: ['grass', 'savanna', 'moor'], t: 'locked their shields together and did not step back' }, charge: { n: 'one great charge', beats: ['bows', 'swarm'], on: ['grass', 'savanna', 'dunes'], t: 'ran at the enemy in one great, roaring charge' },
  bows: { n: 'archers on high ground', beats: ['wall', 'tunnel'], on: ['pine', 'birch', 'mountain'], t: 'held the high ground and filled the sky with arrows' }, ambush: { n: 'an ambush', beats: ['charge', 'wall'], on: ['forest', 'fernwood', 'mangrove', 'marsh', 'pine'], t: 'lay hidden until the enemy had walked past' },
  swarm: { n: 'a swarm from every side', beats: ['bows', 'ambush'], on: ['marsh', 'moor', 'dunes'], t: 'came from every side at once' }, tunnel: { n: 'tunnels under the battlefield', beats: ['wall', 'charge'], on: ['birch', 'grass', 'forest'], t: 'dug all night and came up behind the enemy' },
  feint: { n: 'a false retreat', beats: ['charge', 'swarm'], on: ['savanna', 'desert', 'tundra'], t: 'pretended to run away, then turned and fought' }, night: { n: 'an attack at night', beats: ['bows', 'feint'], on: ['desert', 'forest', 'moor'], t: 'blew out every lantern and attacked in the dark' },
};
const PLANS = Object.keys(TACTICS);
function plan(w, c, g, biome) { // a clever captain weighs more plans before choosing
  const r = w.rng, n = 1 + Math.round((g ? g.clever : .3) * 3);
  let best = null, bs = -1;
  for (let k = 0; k < n; k++) {
    const t = pick(r, PLANS);
    if (t === 'tunnel' && c.p !== 'mole' && c.p !== 'badger') continue;
    const s = (TACTICS[t].on.includes(biome) ? 1 : 0) + rnd(r) * .5;
    if (s > bs) { bs = s; best = t; }
  }
  return best || 'wall';
}
const suits = (t, biome) => (TACTICS[t].on.includes(biome) ? 1.15 : 1);
const tops = (a, b) => (TACTICS[a].beats.includes(b) ? 1.25 : 1);
const general = (w, c) => (c.general !== null && w.figs[c.general].dead === null && !w.figs[c.general].captive ? w.figs[c.general] : null);
function muster(w, c, n) { return livingFigs(w, c).filter(f => adult(w, f) && !f.captive && f.curse !== 'hollow' && w.year - f.born < 75).sort((a, b) => b.brave + b.kills * .1 - a.brave - a.kills * .1).slice(0, n); }
const arms = c => 1 + ['steel', 'crossbow', 'plate'].filter(k => knows(c, k)).length * .08;
export const troops = (w, c) => ((PEOPLES[c.p].foe ? 25 : 0) + civPop(w, c) * PEOPLES[c.p].war) * arms(c);

function placeOf(w, at, site) {
  if (site) return site.n;
  const m = markNear(w, at, 3);
  return m ? m.n : w.regions[w.region[at]].n;
}
function open(w, k, name, o) {
  let n = `the ${k === 'siege' ? 'Siege' : 'Battle'} of ${name}`;
  const c = w.battles.filter(q => q.n.endsWith(` of ${name}`) && q.n.includes(k === 'siege' ? 'Siege' : 'Battle')).length;
  if (c) n = n.replace('the ', `the ${['Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'][c - 1] || nth(c + 1)} `);
  const b = { id: w.battles.length, n, k, y: w.year, end: w.year, war: null, horde: null, site: null, win: null, na: 0, nb: 0, la: 0, lb: 0, ga: null, gb: null, notes: [], ...o };
  w.battles.push(b);
  return b;
}
const LUCK = ['A cold rain turned the field to soup.', 'Fog hid both armies from each other until noon.', 'The sun set red, and both sides thought that it was a good sign.', 'A flock of crows followed the drums all morning.', 'Snow began to fall, and everyone’s boots froze.', 'Somebody’s stew caught fire, and the smoke hid everything.'];

// ---- a year of war ----
export function warYear(w, v) {
  const r = w.rng;
  let A = w.civs[v.a], B = w.civs[v.b];
  if (!A.alive || !B.alive) return false;
  if (v.siege) { besiege(w, v); return true; }
  if (rnd(r) < .3) [A, B] = [B, A];
  if (rnd(r) >= .62) return true;
  const g = gap(w, A, B);
  if (!g.pair) return false;
  const [bf, bs] = g.pair, n = rnd(r);
  if ((bs.feats.includes('walls') || bs.pop > 160) && n < .4 && troops(w, A) > bs.pop * .5) startSiege(w, v, A, B, bf, bs);
  else if (n < .75) field(w, v, A, B, bf, bs);
  else storm(w, v, A, B, bf, bs);
  return true;
}
function duels(w, x, A, B, odds) {
  const r = w.rng, a = muster(w, A, 4), b = muster(w, B, 4);
  x.who = [...a, ...b].map(f => f.id);
  for (let k = 0; k < 3; k++) {
    const p = a.filter(f => f.dead === null), q = b.filter(f => f.dead === null);
    if (!p.length || !q.length || rnd(r) > odds) continue;
    const d = duel(w, pick(r, p), pick(r, q), pick(r, x.k === 'field' ? ['in the mud', 'on the bridge', 'while everyone watched', 'knee-deep in the river', 'under the flag', '', ''] : ['before the gates', 'on the wall', 'by torchlight', 'in a hole in the wall', 'on the stairs', '', '']));
    x.notes.push(`${d.t} {f${d.win.id}} fought for {c${d.win.civ}}.`);
    if (d.beaten && rnd(r) < .3) take(w, x, d.lost, w.civs[d.win.civ]);
  }
  for (const f of [...a, ...b]) if (f.dead === null && rnd(r) < .1) { const h = hurt(w, f, null, 'battle'); if (h && h.gone) x.notes.push(`{f${f.id}} lost their ${h.p} in the battle${h.nick ? `, and was called ${f.called} from then on` : ''}.`); }
}
function take(w, x, f, by) {
  f.captive = { by: by.id, y: w.year };
  w.captives.push(f.id);
  x.notes.push(`{f${f.id}} was tied up and taken prisoner by {c${by.id}}.`);
}
// Two armies in open country between two settlements.
function field(w, v, A, B, bf, bs) {
  const r = w.rng, road = w.roads.find(q => (q.a === bf.id && q.b === bs.id) || (q.b === bf.id && q.a === bs.id));
  const at = road ? road.p[Math.floor(road.p.length * (.3 + rnd(r) * .4))] : bs.at, biome = w.biome[at], ga = general(w, A), gb = general(w, B), ta = plan(w, A, ga, biome), tb = plan(w, B, gb, biome);
  const most = s => s.pop * 1.4 + 60, na = Math.round(Math.min(most(bf), troops(w, A) * (.35 + rnd(r) * .4) + 12)), nb = Math.round(Math.min(most(bs), troops(w, B) * (.35 + rnd(r) * .4) + 12) + v.allies.reduce((a, o) => a + (B.id === v.b && w.civs[o].alive ? troops(w, w.civs[o]) * .2 : 0), 0));
  const x = open(w, 'field', placeOf(w, at, at === bs.at ? bs : null), { war: v.id, at, a: A.id, b: B.id, na, nb, ga: ga && ga.id, gb: gb && gb.id, ta: TACTICS[ta].n, tb: TACTICS[tb].n });
  if (rnd(r) < .35) x.notes.push(pick(r, LUCK));
  x.notes.push(`${ga ? `{f${ga.id}}` : `The army of {c${A.id}}`} ${TACTICS[ta].t}. ${gb ? `{f${gb.id}}` : `The army of {c${B.id}}`} ${TACTICS[tb].t}.`);
  duels(w, x, A, B, .45);
  const pa = na * suits(ta, biome) * tops(ta, tb) * (.6 + rnd(r) * .8) * (1 + (ga ? ga.clever * .3 : 0)), pb = nb * suits(tb, biome) * tops(tb, ta) * (.6 + rnd(r) * .8) * (1 + (gb ? gb.clever * .3 : 0));
  finish(w, v, x, A, B, bf, bs, pa > pb, .16, .1);
  const W2 = w.civs[x.win], L = x.win === A.id ? B : A, close = Math.max(pa, pb) / Math.min(pa, pb) < 1.15;
  record(w, 'war', `{c${W2.id}} ${close ? 'only just beat' : pick(r, ['beat', 'crushed', 'easily beat', 'drove away'])} {c${L.id}} at {x${x.id}}. ${x.la + x.lb} died.${closing(x)}`, x.la + x.lb > 90 ? 1 : 0);
}
const closing = x => { const d = x.notes.find(n => /and killed them|from then on/.test(n)); return d ? ` ${d}` : ''; };
function finish(w, v, x, A, B, bf, bs, aWins, loseA, loseB) {
  const r = w.rng, hard = .7 + rnd(r) * .6;
  x.la = lose(w, bf, Math.min(bf.pop - 8, x.na * (aWins ? loseB : loseA) * hard + 2));
  x.lb = lose(w, bs, Math.min(bs.pop * .45, x.nb * (aWins ? loseA : loseB) * hard + 2));
  x.win = aWins ? A.id : B.id;
  unsettle(aWins ? B : A, 6);
  if (!v) return;
  v.dead += x.la + x.lb; v.battles++;
  if (x.win === v.a) v.sa++; else v.sb++;
}
// The attackers go straight for a town.
function storm(w, v, A, B, bf, bs) {
  const r = w.rng, ga = general(w, A), gb = general(w, B), walls = bs.feats.includes('walls');
  const na = Math.round(Math.min(bf.pop * 1.5 + 60, troops(w, A) * (.4 + rnd(r) * .4) + 15)), nb = Math.round(bs.pop * .55 + Math.min(bs.pop, troops(w, B) * .2));
  const x = open(w, 'storm', bs.n, { war: v.id, at: bs.at, site: bs.id, a: A.id, b: B.id, na, nb, ga: ga && ga.id, gb: gb && gb.id, ta: pick(r, ['ladders and rams', 'a rush at dawn', 'fire arrows', 'a stolen password', 'ropes and hooks on the river side']), tb: walls ? 'the town walls' : pick(r, ['barricades of furniture', 'every cook with a ladle', 'the narrow lanes']) });
  duels(w, x, A, B, .4);
  const won = na * (.5 + rnd(r)) * (1 + (ga ? ga.clever * .3 : 0)) > nb * (.5 + rnd(r)) * (walls ? 1.4 : 1) * (1 + (gb ? gb.clever * .3 : 0));
  finish(w, v, x, A, B, bf, bs, won, .2, .12);
  if (!won) record(w, 'war', `{c${B.id}} defended {s${bs.id}} against {c${A.id}} at {x${x.id}}. ${x.la + x.lb} died.${closing(x)}`);
  else spoils(w, v, x, A, B, bf, bs);
}
// What becomes of a town that falls.
function spoils(w, v, x, A, B, bf, bs) {
  const r = w.rng, c = bs.civ;
  let tail = closing(x);
  const a = w.relics.find(q => q.at === bs.id && q.state === 'held at');
  if (a && rnd(r) < .7) { a.at = bf.id; tail += ` The relic called {a${a.id}} was stolen and taken to {s${bf.id}}.`; }
  if (bs.feats.includes('library') && rnd(r) < .3) { bs.feats = bs.feats.filter(f => f !== 'library'); tail += ' The library burned for three days.'; x.notes.push('The library burned for three days.'); }
  if (rnd(r) < .36) {
    claim(w, bs, A);
    record(w, 'war', `{c${A.id}} took {s${bs.id}} from {c${B.id}} at {x${x.id}}.${tail}`, 1);
    if (!liveSites(w, B).length && B.alive) { B.alive = false; record(w, 'fall', `{c${B.id}} lost their last town, and their people were scattered.`, 1); }
  } else if (bs.pop < 45) {
    record(w, 'war', `{c${A.id}} burned {s${bs.id}} to the ground after {x${x.id}}.${tail}`, 1);
    refugees(w, bs, bs.pop, c);
    ruin(w, bs, `burned to the ground by ${A.n}`);
  } else {
    const n = lose(w, bs, bs.pop * .22);
    refugees(w, bs, Math.round(n * .5), c);
    record(w, 'war', `{c${A.id}} robbed and wrecked {s${bs.id}} after {x${x.id}}. ${x.la + x.lb} died in the battle, and ${Math.round(n / 2)} more died after it.${tail}`);
  }
}
// ---- sieges ----
function startSiege(w, v, A, B, bf, bs) {
  const ga = general(w, A), gb = general(w, B), x = open(w, 'siege', bs.n, { war: v.id, at: bs.at, site: bs.id, a: A.id, b: B.id, na: Math.round(Math.min(bf.pop * 1.5 + 80, troops(w, A) * .6 + 20)), nb: Math.round(bs.pop * .6), ga: ga && ga.id, gb: gb && gb.id, end: null, ta: pick(w.rng, ['trenches and patience', 'wooden towers on wheels', 'cutting off the water', 'machines that throw stones']), tb: 'cellars full of food' });
  v.siege = { x: x.id, from: bf.id, food: 1 + rnd(w.rng) * 1.5 + (bs.feats.includes('market') ? .7 : 0) };
  record(w, 'war', `{c${A.id}} surrounded {s${bs.id}} with trenches. {x${x.id}} began.`, bs.pop > 200 ? 1 : 0);
}
const TIMES = [x => `They ate the last of the ${pick(x, ['cheese', 'turnips', 'candles', 'boots', 'seed corn'])}.`, x => `Defenders ran out of the gate and burned ${pick(x, ['two siege towers', 'the cook tents', 'the enemy’s boats'])}.`, () => 'Both sides stopped for a day to share a midwinter pudding.', x => `A tunnel under the ${pick(x, ['east wall', 'gatehouse', 'brewery'])} fell in on the diggers.`, () => 'Somebody inside sang from the wall every night, badly.', () => 'A fever spread through the trenches.'];
function besiege(w, v) {
  const r = w.rng, S = v.siege, x = w.battles[S.x], bs = w.sites[x.site], bf = w.sites[S.from], A = w.civs[x.a], B = w.civs[x.b], long = w.year - x.y;
  const stop = () => { x.end = w.year; v.siege = null; };
  if (bs.pop < 8 || bf.pop < 8 || bs.civ !== B.id || bf.civ !== A.id) { stop(); x.win = B.id; return; }
  S.food -= .7 + rnd(r) * .5;
  const cold = lose(w, bf, Math.min(bf.pop - 8, x.na * .06)), inside = lose(w, bs, bs.pop * (S.food < 0 ? .16 : .05));
  x.la += cold; x.lb += inside; v.dead += cold + inside;
  if (x.notes.length < 9) x.notes.push(`In year ${w.year}: ${pick(r, TIMES)(r)}`);
  if (rnd(r) < .4) duels(w, x, A, B, .3);
  const help = v.allies.map(o => w.civs[o]).find(o => o.alive && B.id === v.b);
  if (help && rnd(r) < .3) {
    stop(); x.win = B.id; v.battles++; if (B.id === v.a) v.sa++; else v.sb++;
    record(w, 'war', `{c${help.id}} came over the hill with drums, and {x${x.id}} ended after ${years(long)}.`, 1);
  } else if (S.food < 0 && rnd(r) < .6) {
    stop(); x.win = A.id; v.battles++; if (A.id === v.a) v.sa++; else v.sb++;
    x.notes.push(`The starving defenders of {s${bs.id}} opened the gates.`);
    unsettle(B, 12);
    spoils(w, v, x, A, B, bf, bs);
  } else if (rnd(r) < .22) {
    stop(); x.win = B.id; v.battles++; if (B.id === v.a) v.sa++; else v.sb++;
    record(w, 'war', `After ${years(long)}, {c${A.id}} gave up {x${x.id}} and went home. ${x.la + x.lb} had died.`, x.la + x.lb > 100 ? 1 : 0);
  }
}
const years = n => { if (n < 1) return 'one season'; return n === 1 ? 'a year' : `${n} years`; };

// ---- captives: ransomed, freed, turned or killed ----
export function captives(w) {
  const r = w.rng;
  w.captives = w.captives.filter(id => {
    const f = w.figs[id];
    if (f.dead !== null || !f.captive) return false;
    const by = w.civs[f.captive.by], own = w.civs[f.civ], free = () => { f.captive = null; return false; };
    if (!by.alive || !own.alive) { record(w, 'family', `{f${f.id}} walked out of an empty prison, and nobody stopped them.`); return free(); }
    if (w.year === f.captive.y || rnd(r) > .35) return true;
    const n = rnd(r), at = liveSites(w, by)[0];
    if (n < .4) { record(w, 'trade', `{c${own.id}} bought {f${f.id}} free from {c${by.id}} for ${pick(r, ['forty barrels of stout', 'a cart of silver', 'three good bells', 'a promise and a goat', 'their own weight in cheese'])}.`); return free(); }
    if (n < .65) { record(w, 'crime', `{f${f.id}} escaped from {s${at.id}} ${pick(r, ['in a laundry cart', 'down a drain', 'dressed as a cook', 'by digging with a spoon'])}, after ${years(w.year - f.captive.y)} as a prisoner.`); f.fame = (f.fame || 0) + 1; return free(); }
    if (n < .8 && !atWar(w, by.id, own.id)) { record(w, 'war', `{c${by.id}} sent {f${f.id}} home as a sign of peace.`); return free(); }
    if (n < .9) { kill(w, f, `put to death by ${by.n}`); record(w, 'death', `{c${by.id}} put {f${f.id}} to death in {s${at.id}}.`, f.id === own.leader ? 1 : 0); own.rel[by.id] = Math.min(own.rel[by.id] || 0, -2); return false; }
    const k = own.live.indexOf(f.id);
    if (k >= 0) own.live.splice(k, 1);
    by.live.push(f.id); f.civ = by.id; f.site = at.id;
    record(w, 'rule', `{f${f.id}} was a prisoner of {c${by.id}}, came to like them, and joined them.`);
    return free();
  });
}
// ---- the march of a horde on a town ----
export function hordeBattle(w, h, t, hero) {
  const r = w.rng, f = w.figs[h.leader], c = w.civs[t.civ];
  const x = open(w, 'storm', t.n, { horde: h.id, at: t.at, site: t.id, a: h.civ, b: c.id, na: h.size, nb: Math.round(t.pop * .5), ga: f.id, gb: hero ? hero.id : null, ta: pick(r, ['huge numbers and a lot of noise', 'fire and drums', 'a hundred ladders']), tb: t.feats.includes('walls') ? 'the town walls' : 'locked gates' });
  if (rnd(r) < .4) x.notes.push(pick(r, LUCK));
  x.notes.push(`{h${h.id}} came with ${pick(r, ['loud drums', 'burning torches', 'stolen bells', 'flags made of torn sails'])}. ${cap(t.house || 'the town')} rang its bell all night.`);
  return x;
}
export { years };
