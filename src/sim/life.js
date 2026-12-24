// The turning of days: families, offices, law, beasts, weather and the household of the burrow.
import { T, F, L, N, W, H, M, MATS, ITEMS, UNITS, BUILD, CROPS, TPD, DPS, BIOMES, LABORS, itemValue } from '../data.js';
import { rnd, ri, pick } from '../rng.js';
import { dist, near8, near4, oneStep } from './path.js';
import { say, folk, addItem, delItem, itemsOn, ofType, setTile, chronicle, day, year, season, worldYear, zonesOf, inZone as within, free, wake, refreshWalk, release, comps, moveItem } from './core.js';
import { addFolk, think, skill, dreamed, first, train, an, GROWN, ageOf, step, meet } from './units.js';
import { roomValue } from './build.js';
import { builts, near } from './match.js';
import { die, harm, attack } from './combat.js';
import { addBeast } from './visitors.js';
import { wander } from './folk.js';
import { raiseGhost } from './foes.js';
import { mend, partsOf, lost } from './body.js';

// ---- offices ----
export const OFFICES = {
  elder: { n: 'Elder', d: 'Speaks for the burrow. Chosen by the folk.', sk: 'leader', elect: 1, at: 1 }, steward: { n: 'Steward', d: 'Turns your work orders into workshop tasks.', sk: 'organise', at: 1 }, ledger: { n: 'Ledger-keeper', d: 'Counts the stores. Without one, stock counts are guesses.', sk: 'ledger', at: 1 }, broker: { n: 'Broker', d: 'Gets better prices from caravans.', sk: 'appraise', at: 1 },
  physician: { n: 'Chief physician', d: 'Tracks the health of all. The hurt heal faster.', sk: 'diagnose', at: 1 }, captain: { n: 'Captain of the Watch', d: 'Leads the squads and steadies them.', sk: 'fight', at: 1 }, sheriff: { n: 'Sheriff', d: 'Brings the guilty to the lock-up.', sk: 'judge', at: 20 }, reeve: { n: 'Reeve', d: 'A noble. Makes demands and expects fine rooms.', sk: 'social', at: 45, noble: 1 },
};
export const holder = (G, k) => { const u = G.unitById.get(G.offices[k]); return u && !u.gone && u.k === 'mole' ? u : null; };
export const officesOf = (G, u) => Object.keys(OFFICES).filter(k => G.offices[k] === u.id).map(k => OFFICES[k].n);
export const FANCY = { elder: 60, reeve: 250 };
export function officeDay(G) {
  const ms = folk(G).filter(u => !u.child), n = ms.length;
  if (!n) return;
  for (const k of ['elder', 'reeve']) {
    if (holder(G, k) || n < Math.max(k === 'elder' ? 1 : 0, OFFICES[k].at) || (k === 'reeve' && (G.wealth || 0) < 60000)) continue;
    const u = ms.slice().sort((a, b) => (b.sk[OFFICES[k].sk] || 0) + (b.sk.social || 0) + b.fr.length * 60 - (a.sk[OFFICES[k].sk] || 0) - (a.sk.social || 0) - a.fr.length * 60).find(q => !Object.values(G.offices).includes(q.id)) || ms[0];
    appoint(G, k, u);
    if (n >= 12) { say(G, `${u.name} is now ${OFFICES[k].n} of ${G.name}!`, 1, u.i); chronicle(G, `${u.name} became ${OFFICES[k].n} of {s${G.home}}.`); }
  }
  for (const k in FANCY) {
    const u = holder(G, k);
    if (!u || n < 20) continue;
    const bed = G.buildings.get(u.bed), v = bed ? roomValue(G, bed.tiles[0]) : 0;
    if (v < FANCY[k]) think(G, u, 'rooms', 'finds these quarters beneath their station', -7, 1.5); else think(G, u, 'rooms', 'has rooms befitting their office', 7, 3);
  }
}
export function appoint(G, k, u) { G.offices[k] = u ? u.id : 0; if (u) dreamed(G, u, 'office'); }
const WANT = ['statue', 'trinket', 'table', 'chair', 'door', 'bed', 'barrel', 'lantern', 'mug', 'chest', 'cabinet', 'toy'];
export function mandateDay(G) {
  const R = G.rng;
  for (const k of ['elder', 'reeve']) {
    const u = holder(G, k);
    if (!u || folk(G).length < 14 || G.mandates.some(m => m.by === k) || rnd(R) > .12) continue;
    const t = pick(R, WANT), n = ri(R, 1, 3);
    G.mandates.push({ by: k, t, n, base: G.made[t] || 0, end: G.tick + TPD * 9 });
    say(G, `The ${OFFICES[k].n}, ${u.name}, wants ${n} new ${ITEMS[t].n}${n > 1 ? 's' : ''} within nine days.`, 1, u.i);
  }
  for (const m of [...G.mandates]) {
    const u = holder(G, m.by), got = (G.made[m.t] || 0) - m.base >= m.n;
    if (!got && G.tick < m.end && u) continue;
    G.mandates.splice(G.mandates.indexOf(m), 1);
    if (!u) continue;
    if (got) { say(G, `The ${OFFICES[m.by].n}’s demand is met.`, 1); think(G, u, 'mandate', 'was obeyed', 14, 8); } else {
      say(G, `The ${OFFICES[m.by].n}’s demand was ignored.`, 1); think(G, u, 'mandate', 'was ignored by everyone', -20, 8);
      const p = m.by === 'reeve' ? pick(R, folk(G).filter(q => q !== u && !q.child)) : null;
      if (p) G.crimes.push({ t: G.tick, who: p.id, k: 'mandate', n: 'ignoring the Reeve’s demand', state: 'open' });
    }
  }
}
// ---- the law ----
const TERM = { brawl: .7, damage: 1, mandate: 1, murder: 8, blood: 12 };
export function lawDay(G) {
  const sh = holder(G, 'sheriff'), jail = zonesOf(G, 'jail').length > 0;
  for (const c of G.crimes) {
    if (c.state !== 'open') continue;
    const u = G.unitById.get(c.who);
    if (!u || u.gone) { c.state = 'closed'; continue; }
    if (!sh || !(G.law ?? 1)) { if (G.tick - c.t > TPD * 10) c.state = 'forgotten'; continue; }
    if (rnd(G.rng) > .35 + skill(sh, 'judge') * .06) continue;
    train(G, sh, 'judge', 80);
    convict(G, c, jail);
  }
  if (G.crimes.length > 40) G.crimes = G.crimes.slice(-40);
}
export function convict(G, c, jail = zonesOf(G, 'jail').length > 0) {
  const u = G.unitById.get(c.who);
  c.state = 'punished';
  if (!u) return;
  if (jail) { release(G, u); u.jailed = G.tick + TPD * TERM[c.k]; say(G, `${u.name} is locked up for ${c.n}.`, 1, u.i); } else { think(G, u, 'told', 'was given a stern talking-to', -9, 4); say(G, `${u.name} was given a stern talking-to for ${c.n}.`, 0, u.i); }
}
// ---- families ----
export function familyDay(G) {
  const R = G.rng, ms = folk(G);
  for (const u of ms) {
    if (u.child) { if (ageOf(G, u) >= GROWN) growUp(G, u); continue; }
    if (u.fem && u.spouse && !u.due && ageOf(G, u) < 46 && u.kids.length < 6 && ms.length < (G.cap || 120) && G.kidsOn !== false && rnd(R) < .02) { const s = G.unitById.get(u.spouse); if (s && !s.gone && u.mood > 30) u.due = G.tick + TPD * 9; }
    if (u.due && G.tick > u.due) birth(G, u);
    if (ageOf(G, u) > 75 && rnd(R) < .006) { die(G, u, 'died peacefully of old age'); continue; }
    for (const s in u.eq) { const it = G.items.get(u.eq[s]); if (it && ITEMS[it.t].cat === 'dress' && rnd(R) < .02) { it.worn = (it.worn || 0) + 1; if (it.worn > 3) think(G, u, 'rags', 'is dressed in rags', -8, 4); } }
    if (!u.eq.tunic && year(G) > 0) think(G, u, 'bare', 'has nothing smart to wear', -4, 1.5);
    if (u.bed && rnd(R) < .1) think(G, u, 'home', 'feels at home here', 5, 5);
    if (!u.lastSun) u.lastSun = G.tick; else if (G.tick - u.lastSun > TPD * 28 && u.peo !== 'mole') think(G, u, 'dark', 'misses the sky', -5, 2);
  }
}
function growUp(G, u) { u.child = 0; for (const k in LABORS) u.lab[k] = ['hunt', 'siege', 'pump', 'trap'].includes(k) ? 0 : 1; say(G, `${u.name} has grown up.`, 0, u.i); }
function birth(G, u) {
  const R = G.rng, s = G.unitById.get(u.spouse), n = rnd(R) < .12 ? 2 : 1;
  u.due = 0;
  for (let k = 0; k < n; k++) {
    const c = addFolk(G, u.i, { peo: u.peo, child: 1, born: worldYear(G), parents: [u.id, u.spouse].filter(Boolean), hat: 6 });
    c.name = `${c.name.split(' ')[0]} ${u.name.split(' ')[1]}`;
    u.kids.push(c.id);
    if (s) s.kids.push(c.id);
    say(G, `${u.name} has given birth to ${c.name}.`, 1, u.i, 'folk');
    chronicle(G, `${c.name} was born at {s${G.home}}.`, 0);
  }
  for (const p of [u, s]) if (p) { think(G, p, 'baby', 'has a new child', 25, 14); dreamed(G, p, 'family'); }
}
// ---- the blood-drinker ----
export function bloodNight(G) {
  const v = folk(G).find(u => u.curse === 'blood');
  if (!v || !v.thirsty) return;
  const p = folk(G).filter(u => u !== v && u.asleep && comps(G)[u.i] === comps(G)[v.i]);
  if (!p.length) return;
  const x = pick(G.rng, p);
  v.thirsty = 0; x.blood -= 45 + rnd(G.rng) * 45;
  if (x.blood <= 0) { die(G, x, 'was found drained of blood'); G.crimes.push({ t: G.tick, who: v.id, k: 'blood', n: `drinking the blood of ${x.name}`, state: 'open', hid: rnd(G.rng) < .6 ? 1 : 0 }); } else think(G, x, 'pale', 'woke pale and cold, with a sore neck', -8, 5);
}
// ---- beasts ----
export function herdDay(G) {
  const R = G.rng, tame = G.units.filter(u => u.tamed && !u.gone), nests = builts(G, 'nest');
  for (const a of tame) {
    const d = UNITS[a.k];
    if (a.child && G.tick - a.day0 > TPD * 10) { a.child = 0; a.name = an(d.n); }
    if (a.child) continue;
    if (d.eggs && a.fem && season(G) < 3) { const b = near(G, a, nests, q => q.tiles[0]); if (b && dist(a.i, b.tiles[0]) < 30 && itemsOn(G, b.tiles[0]).length < 3 && rnd(R) < .6) { addItem(G, 'egg', 'egg', b.tiles[0], { n: ri(R, 2, 5) }); continue; } }
    const kin = tame.filter(q => q.k === a.k), cap = d.pet ? 8 : 14;
    if (a.fem && kin.length < cap && kin.some(q => !q.fem && !q.child) && rnd(R) < (d.eggs ? .05 : .025)) { const n = d.eggs || a.k === 'pig' ? 3 : 1; for (let k = 0; k < n; k++) addBeast(G, a.k, a.i, { child: 1, name: `a young ${d.n}`, pen: a.pen }); say(G, `${a.name} has had young.`, 0, a.i); }
    if (d.pet && !a.owner && rnd(R) < .15) { const o = pick(R, folk(G).filter(q => !q.child && !q.pet)); if (o) { o.pet = a.id; a.owner = o.id; a.name = `${pick(R, ['Biscuit', 'Soot', 'Mister Paws', 'Thunder', 'Pudding', 'Socks', 'Lady', 'Gristle', 'Bramble', 'Tuft'])} the ${d.n}`; say(G, `${a.name} has adopted ${o.name}.`, 0, a.i); think(G, o, 'pet', `was adopted by ${a.name}`, 12, 14); } }
  }
  if (season(G) < 3 && day(G) % 4 === 0) for (const b of builts(G, 'hive')) if (itemsOn(G, b.tiles[0]).length < 2) addItem(G, 'honey', 'honey', b.tiles[0], { n: 4 });
}
export function beastTick(G, u) {
  const d = UNITS[u.k];
  if (u.cd > 0 || u.out > G.tick) return undefined;
  if ((u.warBeast || d.war) && G.foes.length) {
    const f = G.foes.filter(q => !q.gone && dist(q.i, u.i) < (u.warBeast ? 14 : 4)).sort((a, b) => dist(a.i, u.i) - dist(b.i, u.i))[0];
    if (f) { if (dist(f.i, u.i) <= 1) return attack(G, u, f); return chase(G, u, f.i); }
  } else if (u.foe && G.tick - u.hitAt < 60) { const f = G.unitById.get(u.foe); if (f && !f.gone && dist(f.i, u.i) <= 1) return attack(G, u, f); }
  if (u.handler) { const h = G.unitById.get(u.handler); if (!h || h.gone || !h.job || h.job.who !== u.id) u.handler = 0; else return undefined; }
  if (d.graze) { graze(G, u, d); if (u.gone) return undefined; }
  if (u.owner && rnd(G.rng) < .06) { const o = G.unitById.get(u.owner); if (o && !o.gone && dist(o.i, u.i) > 3 && dist(o.i, u.i) < 40) return chase(G, u, o.i); if (o && dist(o.i, u.i) <= 3 && rnd(G.rng) < .1) think(G, o, 'petplay', `had a moment with ${u.name}`, 5, 2); }
  const z = u.pen && G.zones.find(q => q.id === u.pen);
  if (z && within(G, z, u.i)) { const o = oneStep(G, u.i).filter(j => within(G, z, j)); if (o.length && rnd(G.rng) < .04) { step(G, u, pick(G.rng, o)); u.cd += 4; } return undefined; }
  return wander(G, u, .03);
}
function chase(G, u, i) {
  let b = u.i, bd = dist(u.i, i);
  for (const j of oneStep(G, u.i)) { const q = dist(j, i); if (q < bd) { bd = q; b = j; } }
  if (b !== u.i) step(G, u, b);
}
function graze(G, u, d) {
  u.hu = (u.hu || 0) + .05 * d.graze;
  if (u.hu < 20 || G.tick % 5) return;
  const i = [u.i, ...near8(u.i)].find(j => G.flag[j] & F.GRASS && G.tile[j] === T.FLOOR);
  if (i !== undefined) { u.hu = Math.max(0, u.hu - 28); if (rnd(G.rng) < .35) { G.flag[i] &= ~F.GRASS; G.redraw = true; } return; }
  if (u.hu > 260) { say(G, `${u.name} is starving. Grazers need a pasture with grass.`, 1, u.i); u.hu = 200; harm(G, u, 14, 'starved'); }
}
// ---- weather and seasons ----
const NAMES = { clear: 'Clear', cloud: 'Cloudy', rain: 'Rain', storm: 'Storm', snow: 'Snow', mist: 'Mist', ash: 'Weeping mist' };
export const weatherName = G => NAMES[G.weather.k];
export function newWeather(G) {
  const R = G.rng, s = season(G), t = G.site.temp + [.02, .16, 0, -.24][s], wet = G.site.rain;
  let k = 'clear';
  const r = rnd(R);
  if (r < wet * .42) k = 'rain'; else if (r < wet * .5) k = 'storm'; else if (r < wet * .8) k = 'cloud'; else if (r > .96) k = 'mist';
  if ((k === 'rain' || k === 'storm') && t < .3) k = 'snow';
  if (G.site.align === 'blight' && rnd(R) < .08) { k = 'ash'; say(G, 'A weeping mist rolls over the land. Keep folk indoors.', 1); }
  G.weather = { k, wet: ['rain', 'storm', 'snow'].includes(k), cold: t };
  G.wind = k === 'storm' ? 1 : .1 + rnd(R) * .7;
  freeze(G, t < .16);
  const snow = t < .24 && s === 3;
  if (snow !== G.snow) { G.snow = snow; G.redraw = true; }
}
// In hard cold, streams wear a lid of ice.
function freeze(G, on) {
  if (!!G.frozen === on) return;
  G.frozen = on;
  for (let c = 0; c < L; c++) {
    const b = c + G.surf[c] * L, i = b + L;
    if (i >= N || !(G.flag[b] & F.SOURCE) || G.bAt[i]) continue;
    if (on) { if (G.tile[i] === T.AIR) { G.tile[i] = T.FLOOR; G.mat[i] = M.ice; G.flag[i] |= F.ICE; refreshWalk(G, i); } } else if (G.flag[i] & F.ICE) {
      G.flag[i] &= ~F.ICE; setTile(G, i, T.AIR); wake(G, b);
      for (const u of G.units) if (u.i === i && !u.gone) { const o = near8(i).find(j => G.walk[j] === 1 && !(G.flag[j] & F.ICE)); if (o !== undefined) u.i = u.from = o; }
    }
  }
  G.compDirty = true; G.shoreDirty = true; G.redraw = true;
  say(G, on ? 'The water has frozen over.' : 'The ice has broken up.', 0);
}
export function landDay(G) { // plants spread, grass returns, trees grow
  const R = G.rng, B = BIOMES[G.biome], s = season(G);
  for (let k = 0; k < 90; k++) {
    const c = ri(R, 1, W - 2) + ri(R, 1, H - 2) * W, i = c + G.surf[c] * L;
    if (G.tile[i] !== T.FLOOR || G.bAt[i] || G.flag[i] & (F.BUILT | F.SMOOTH | F.ICE | F.TRACK) || MATS[G.mat[i]].k !== 'soil' || G.mat[i] === M.sand) continue;
    if (!(G.flag[i] & F.GRASS)) { if (s < 3 && !G.farm.has(i) && near4(i).some(j => G.flag[j] & F.GRASS)) { G.flag[i] |= F.GRASS; G.redraw = true; } continue; }
    if (s > 2 || G.zAt[i] || G.itemsAt.has(i) || dist(i, G.start) < 5 || G.units.some(u => u.i === i)) continue;
    const r = rnd(R);
    if (r < B.shrub * .5) setTile(G, i, T.SHRUB); else if (r < B.shrub * .5 + B.tree * .25) { setTile(G, i, T.TREE); G.wood[c] = M[pick(R, B.wood)]; } else continue;
    G.redraw = true;
  }
  if (!G.caves) return;
  for (let k = 0; k < 120; k++) { // cave moss creeps into any muddy or earthen hall
    const i = ri(R, 1, W - 2) + ri(R, 1, H - 2) * W + ri(R, 4, 24) * L;
    if (G.tile[i] !== T.FLOOR || G.flag[i] & (F.GRASS | F.BUILT | F.SMOOTH | F.OUTSIDE) || G.bAt[i] || G.zAt[i] || !(G.flag[i] & F.MUD || MATS[G.mat[i]].k === 'soil')) continue;
    if (rnd(R) < .75) G.flag[i] |= F.GRASS; else if (rnd(R) < .3 && !G.itemsAt.has(i) && !G.units.some(u => u.i === i)) setTile(G, i, rnd(R) < .6 ? T.SHRUB : T.FUNGUS);
    G.redraw = true;
  }
}
export function farmTick(G) {
  for (const [i, f] of G.farm) {
    if (!f.crop || f.ripe) continue;
    if (G.water[i] > 3) { f.crop = null; continue; }
    f.g += 10;
    if (f.g > CROPS[f.crop].days * TPD) f.ripe = true;
  }
}
// Food left lying about spoils. Drink and prepared stores keep.
export function decay(G) {
  const ms = folk(G);
  for (const it of [...G.items.values()]) {
    if (it.i < 0) continue;
    const age = G.tick - (it.dt || (it.dt = G.tick));
    if (it.t === 'corpse' || it.t === 'limb') {
      if (it.mole) { if (age > TPD * 2) for (const m of ms) think(G, m, 'unburied', 'is troubled by the unburied dead', -7, 1); if (age > TPD * 1.2) stink(G, ms, it.i); continue; }
      if (age > TPD * 1.2) stink(G, ms, it.i);
      if (age > TPD * 3) { const i = it.i, bony = it.t === 'corpse' && UNITS[it.kind] && UNITS[it.kind].meat; delItem(G, it); if (bony) addItem(G, 'bone', 'bone', i); }
    } else if (['meat', 'fish', 'milk', 'skin'].includes(it.t) && !G.zAt[it.i] && age > TPD * 2.5 && !it.res) { stink(G, ms, it.i); delItem(G, it); }
  }
}
function stink(G, ms, i) { if (G.flag[i] & F.OUTSIDE) return; for (const m of ms) if (dist(m.i, i) < 5) think(G, m, 'stench', 'was sickened by a foul stench', -6, .5); }
export function ghostDay(G) {
  if (!folk(G).length) return;
  for (const d of G.dead) if (!d.rest && !d.ghost && G.tick - d.t > TPD * 9 && rnd(G.rng) < .2) { d.ghost = 1; raiseGhost(G, d); }
}
export function wealthOf(G) {
  let v = 0;
  for (const it of G.items.values()) v += it.t === 'boulder' ? 0 : itemValue(it);
  for (const b of G.buildings.values()) if (b.built) v += b.v || 1;
  return Math.round(v + G.stats.dug * .5 + G.engr.size * 12);
}
export function healDay(G) {
  const doc = holder(G, 'physician') ? 1.25 : 1;
  for (const u of G.units) {
    if (!u.wo.length) continue;
    for (let k = 0; k < 4; k++) mend(G, u, doc);
    if (u.k === 'mole' && !u.eq.crutch && lame(u)) { const c = [...ofType(G, 'crutch')].find(free); if (c) { u.eq.crutch = c.id; c.res = c.held = u.id; take(G, c); } }
  }
}
// A leg that will not mend: something is gone, or its feeling is.
const lame = u => partsOf(u).some((p, k) => /leg|foot/.test(p.r) && !p.f.includes('c') && lost(u, k)) || (u.legs < 1 && (u.scars || []).some(s => s.nerve)) || (u.legs < .34 && u.wo.some(w => w.x & 3));
function take(G, c) { moveItem(G, c, -1); }
// ---- feasts, at the turn of each season ----
const FEASTS = ['Feast of First Buds', 'Midsummer Bonfire', 'Harvest Table', 'Long Night Supper'];
export function feastDay(G) {
  const s = season(G), z = zonesOf(G, 'tavern')[0] || zonesOf(G, 'hall')[0];
  if (day(G) % DPS !== [3, 3, 6, 3][s] || !z || G.raid || G.alarm) return;
  let meals = 0;
  for (const it of ofType(G, 'meal')) meals += it.n;
  if (meals < folk(G).length) { if (folk(G).length > 9) say(G, `It is time for the ${FEASTS[s]}, but there are not enough hot meals.`, 1); return; }
  G.feast = { n: FEASTS[s], at: z.tiles.filter(i => G.walk[i] === 1), end: G.tick + TPD * .55 };
  say(G, `The ${FEASTS[s]} begins! There will be songs, and second helpings.`, 1, z.tiles[0]);
}
// ---- the steward shares out work orders ----
export function stewardTick(G, RECIPES, stockOf) {
  if (!G.work.length || !holder(G, 'steward')) return;
  for (const o of [...G.work]) {
    const r = RECIPES[o.r];
    if (o.mode === 'keep') { const have = stockOf(G, r, o); if (have >= o.n || pending(G, o) > 0) continue; }
    if (o.mode === 'n' && (o.done || 0) >= o.n) { G.work.splice(G.work.indexOf(o), 1); say(G, `Work order finished: ${r.n}.`, 0); continue; }
    const left = o.mode === 'n' ? o.n - (o.done || 0) - pending(G, o) : 2;
    if (left <= 0) continue;
    const shops = builts(G, r.shop).filter(b => b.orders.length < 5).sort((a, b) => a.orders.length - b.orders.length);
    if (!shops.length) { o.lack = BUILD[r.shop].n; continue; }
    o.lack = null;
    shops[0].orders.push({ id: G.nid++, r: o.r, mode: 'n', n: 1, mat: o.mat, wait: 0, from: o.id });
  }
  train(G, holder(G, 'steward'), 'organise', 2);
}
const pending = (G, o) => { let n = 0; for (const b of G.buildings.values()) for (const q of b.orders) if (q.from === o.id) n++; return n; };
// ---- carts ----
export function carts(G) {
  const stops = builts(G, 'stop').filter(b => b.ch !== undefined);
  for (const a of stops) {
    if (a.role !== 'load' || a.run > G.tick) continue;
    const b = stops.find(q => q !== a && q.ch === a.ch && q.role !== 'load'), ca = [...ofType(G, 'cart')].length;
    if (!b || !ca) continue;
    const n = rails(G, a.tiles[0], b.tiles[0]);
    a.ok = n > 0;
    if (!n) continue;
    const load = [a.tiles[0], ...near8(a.tiles[0])].flatMap(i => itemsOn(G, i)).filter(it => free(it) && !it.mole).slice(0, 12);
    if (!load.length) continue;
    a.run = G.tick + n * 2 + 60;
    for (const it of load) { moveItem(G, it, b.tiles[0]); it.hw = 0; }
    G.shots.push({ a: a.tiles[0], b: b.tiles[0], t: G.tick, n: 20, ch: '∩' });
  }
}
function rails(G, a, b) {
  const seen = new Map([[a, 1]]), q = [a];
  while (q.length) {
    const i = q.shift();
    if (i === b) return seen.get(i);
    for (const j of [...near4(i), i + L, i - L, ...near4(i).map(k => k + L), ...near4(i).map(k => k - L)]) if (j >= 0 && j < N && !seen.has(j) && (G.flag[j] & F.TRACK || j === b)) { seen.set(j, seen.get(i) + 1); q.push(j); }
  }
  return 0;
}
// Guildhalls: masters pass on their craft.
export function guildDay(G) {
  if (!zonesOf(G, 'guild').length) return;
  const ms = folk(G).filter(u => !u.child);
  for (const k in LABORS) {
    const m = ms.filter(u => skill(u, k) >= 8).sort((a, b) => b.sk[k] - a.sk[k])[0];
    if (!m || rnd(G.rng) > .25) continue;
    const p = ms.filter(u => u !== m && (u.sk[k] || 0) > 60 && skill(u, k) < skill(m, k) - 2);
    if (!p.length) continue;
    const s = pick(G.rng, p);
    train(G, s, k, 160 + skill(m, 'teach') * 30); train(G, m, 'teach', 60); meet(s, 'learn');
    think(G, s, 'taught', `learned something from ${first(m)}`, 6, 4);
  }
}
