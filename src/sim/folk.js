// The daily life of folk: hunger, sleep, fear, friendship, faith, moods and the Hum.
import { F, MATS, ITEMS, BUILD, NEEDS, TPD, itemName } from '../data.js';
import { rnd, ri, pick } from '../rng.js';
import { dist, near8, near4, sees, oneStep } from './path.js';
import { SPECIAL, comps, meeting, say, free, moveItem, release, assign, jobDone, folk, hostile, ofType, zonesOf, inZone, fx, year, carried, chronicle, Z } from './core.js';
import { an, skill, train, think, step, meet, bond, friendly, first, ageOf } from './units.js';
import { findItem, builts, edible, allowed } from './match.js';
import { findWork, runJob, go, shoreFor, fetching, consume, freeBed } from './jobs.js';
import { roomValue, removeBuilding, mid } from './build.js';
import { addSeeds, writeBook } from './craft.js';
import { attack, die, brawl } from './combat.js';
import { needsCare, downed, canUse } from './body.js';
import { soldierTick, onDuty, equip, squadOf, nearPost } from './squads.js';
import { partake } from './feast.js';
import { vigilCall, vigilEnds } from './crypt.js';
import { admirePanel } from './tapestry.js';

export function folkTick(G, u) {
  const t = G.tick;
  u.hu += .042; u.th2 += .056; u.ti += u.asleep ? 0 : .048;
  if (t % 60 === u.id % 60) feel(G, u);
  if (u.gone) return undefined;
  if (u.carriedBy) { const c = G.unitById.get(u.carriedBy); if (!c || c.gone || !c.job || c.job.type !== 'rescue') u.carriedBy = 0; else return undefined; }
  if (downed(G, u)) return lieDown(G, u);
  if (u.child) return childTick(G, u);
  if (u.jailed > t) return jailTick(G, u);
  if (t % 4 === u.id % 4 && G.foes.length) danger(G, u);
  const j = u.job;
  if (j) {
    if (j.type === 'fight') return fight(G, u);
    if (j.type === 'flee') return flee(G, u);
    const busy = (j.type === 'make' || j.type === 'relic' || j.type === 'build') && j.f >= j.items.length;
    if (!busy && u.th2 > 95 && !['drink', 'eat', 'sleep', 'rescue'].includes(j.type) && need(G, u)) return undefined;
    if (u.job) runJob(G, u);
    return undefined;
  }
  if (u.cd > 0) return undefined;
  if ((u.ready || 0) > t && !pressed(u)) return soldierTick(G, u); // an enemy is near, and they are on duty
  if (u.abed) return patient(G, u);
  if (need(G, u)) return undefined;
  if (u.hum) return humTick(G, u);
  if (u.gloom > t) return wander(G, u, .04);
  if (u.squad && onDuty(G, u)) return soldierTick(G, u);
  if (t % 30 === u.id % 30 && dress(G, u)) return undefined;
  if (t % 6 === u.id % 6 && t >= (u.lazy || 0)) {
    if (leisureCalls(G, u)) return undefined;
    if (findWork(G, u)) return undefined;
    u.lazy = t + 14;
    u.idle = (u.idle || 0) + 1;
    if (rnd(G.rng) < .5 && leisure(G, u, 70)) return undefined;
  }
  return idle(G, u);
}

// ---- how they feel ----
function feel(G, u) {
  const t = G.tick;
  u.th = u.th.filter(o => o.e > t);
  if (u.hu > 100) think(G, u, 'hungry', 'is very hungry', -22, .3);
  if (u.hu > 110 || u.th2 > 110) cutOff(G, u);
  if (u.th2 > 100) think(G, u, 'thirsty', 'is very thirsty', -22, .3);
  if (u.pain > 30) think(G, u, 'pain', 'is in pain', -10, .3);
  if (u.hu > 175) { u.blood -= 3; if (u.blood <= 0) return die(G, u, 'starved to death'); }
  if (u.th2 > 155) { u.blood -= 4; if (u.blood <= 0) return die(G, u, 'died of thirst'); }
  let low = 0, sum = 0, n = 0;
  for (const k in u.need) { u.need[k] = Math.max(0, u.need[k] - (k === 'family' && !hasFamily(u) ? 0 : .85)); sum += u.need[k]; n++; if (u.need[k] < 8) low++; }
  u.focus = Math.max(-.12, Math.min(.14, (sum / n - 45) / 260));
  if (low > 3 && !u.child) think(G, u, 'unmet', 'has no free time for the things they enjoy', -Math.min(12, low * 1.5), 1);
  if (G.flag[u.i] & F.OUTSIDE) { if (G.weather.wet) think(G, u, 'wet', G.weather.k === 'snow' ? 'was out in the snow' : 'was caught in the rain', u.like === 'the smell of rain' ? 5 : -3, .7); u.lastSun = t; if (u.need) u.need.roam = Math.min(100, u.need.roam + 6); }
  let m = 52 + (u.fa.cheer - 50) * .16;
  for (const o of u.th) m += o.v * .8;
  m = Math.max(0, Math.min(100, m));
  u.mood += (m - u.mood) * .12;
  u.stress += (45 - u.mood) * .022 * (1.25 - u.fa.stress / 200);
  u.stress = Math.max(-60, Math.min(120, u.stress));
  if (u.stress > 75 && t > (u.calm || 0) && !u.hum && !u.child && rnd(G.rng) < .035) breakdown(G, u);
  if (u.curse === 'blood' && rnd(G.rng) < .03) u.thirsty = 1;
  return undefined;
}
// Say so when somebody is shut away from everyone else.
function cutOff(G, u) {
  if (G.tick - (u.cutAt || -1e9) < TPD * 2) return;
  const c = comps(G), ms = folk(G), same = ms.filter(o => c[o.i] === c[u.i]).length;
  if (same * 2 > ms.length) return;
  u.cutAt = G.tick;
  say(G, `${u.name} cannot reach the others and is getting hungry. Dig a way to them, or build a bridge over the water.`, 2, u.i);
}
const hasFamily = u => u.spouse || u.kids.length || u.parents.length;
function breakdown(G, u) {
  const R = G.rng;
  u.calm = G.tick + TPD * 5;
  release(G, u);
  if (u.stress > 108 && rnd(R) < .35) { u.berserk = G.tick + TPD * .5; say(G, `${u.name} lost control and is attacking everyone! Keep the others away.`, 2, u.i); return; }
  if (u.fa.temper > 55 && u.fa.cheer < 60 && rnd(R) < .8) {
    say(G, `${u.name} is very unhappy and is breaking things!`, 1, u.i);
    const near1 = folk(G).filter(o => o !== u && dist(o.i, u.i) < 6), b = [...G.buildings.values()].filter(q => q.built && BUILD[q.type].grp === 'Furniture' && dist(q.tiles[0], u.i) < 25);
    if (near1.length && rnd(R) < .5) brawl(G, u, pick(R, near1));
    else if (b.length) { const x = pick(R, b); say(G, `${u.name} smashed ${an(BUILD[x.type].n.toLowerCase())}.`, 0, u.i); removeBuilding(G, x, false); G.crimes.push({ t: G.tick, who: u.id, k: 'damage', n: `smashing a ${BUILD[x.type].n.toLowerCase()}`, state: 'open' }); }
  } else { u.gloom = G.tick + TPD * 1.5; say(G, `${u.name} is too sad to work. Better food, rooms and free time help.`, 1, u.i); }
  u.stress -= 32;
  think(G, u, 'vent', 'let their anger out', 12, 4);
}
function lieDown(G, u) {
  if (u.job) release(G, u);
  u.path = null;
  return undefined;
}
function patient(G, u) {
  if (!needsCare(u) && u.legs > .4) { u.abed = 0; return undefined; }
  if (u.hu > 90 || u.th2 > 80) { if (u.legs > .3) { u.abed = 0; need(G, u); return undefined; } }
  if (!u.asleep && u.ti > 40) { u.job = { type: 'sleep', items: [], at: u.i }; }
  return undefined;
}
// ---- danger ----
const NEAR = 16, RESTS = new Set(['eat', 'drink', 'sleep', 'haul']), pressed = u => u.hu > 105 || u.th2 > 100 || u.ti > 110; // nothing else matters to them any more
function danger(G, u) {
  const j = u.job;
  let f = null, fd = 99;
  for (const o of G.foes) { if (o.gone || o === u) continue; const d = dist(u.i, o.i); if (d < fd && (d <= 1 || !downed(G, o))) { fd = d; f = o; } }
  if (!f) return; // nobody runs from a foe that lies helpless on the ground
  const soldier = u.squad && onDuty(G, u);
  if (soldier) { // supper, a bed and a far enemy all wait while somebody swings at them
    if (!canUse(u)) return;
    const call = fd < NEAR || G.raid || (G.assault && !G.assault.over), able = u.blood > 50 && !pressed(u);
    if (fd <= 1) { const q = j && j.type === 'fight' ? G.unitById.get(j.who) : null; if (!q || q.gone || dist(u.i, q.i) > 1) { release(G, u); u.job = { type: 'fight', items: [], who: f.id }; } } else if (call && able && j && RESTS.has(j.type)) release(G, u);
    if (call && able) u.ready = G.tick + 20;
    return;
  }
  if (fd <= 1 && canUse(u) && (u.fa.nerve > (u.eq.weapon ? 30 : 52) || rnd(G.rng) < .2)) { if (!j || j.type !== 'fight') { release(G, u); u.job = { type: 'fight', items: [], who: f.id }; } return; }
  if (fd < 7 && (!j || (j.type !== 'flee' && j.type !== 'fight')) && Z(f.i) === Z(u.i) && sees(G, u.i, f.i)) {
    if (j && j.type === 'sleep' && u.asleep) return;
    release(G, u);
    u.job = { type: 'flee', items: [], from: f.i, end: G.tick + 45 };
    think(G, u, 'scare', `was frightened by ${f.name}`, u.fa.nerve > 65 ? -2 : -6, 1);
  }
}
function flee(G, u) {
  const j = u.job;
  if (G.tick > j.end) return release(G, u);
  if (u.cd > 0) return undefined;
  let b = u.i, bd = dist(u.i, j.from);
  for (const k of oneStep(G, u.i)) { const d = dist(k, j.from) + rnd(G.rng) * .8; if (d > bd) { bd = d; b = k; } }
  if (b !== u.i) step(G, u, b);
  return undefined;
}
export function fight(G, u) {
  const f = G.unitById.get(u.job.who);
  if (!f || f.gone || !hostile(f)) return release(G, u);
  const d = dist(u.i, f.i);
  if (d <= 1) { u.path = null; if (u.cd <= 0) attack(G, u, f); return undefined; }
  if (u.cd > 0) return undefined;
  if (d > 70 || (!u.squad && d > 3)) return release(G, u);
  const s = u.squad ? squadOf(G, u) : null;
  if (s && s.order.k === 'station' && d > 2 && !nearPost(s.order.at, f.i, 3)) return release(G, u); // nobody is lured away from their post
  if (G.tick % 8 === 0) u.path = null;
  const g = [f.i, ...near8(f.i)].filter(i => G.walk[i] === 1);
  if (!g.length || go(G, u, g) < 0) release(G, u);
  return undefined;
}
// ---- needs of the body ----
export function need(G, u) {
  if (G.tick < (u.nx || 0)) return false;
  if (u.th2 > 55 && seekDrink(G, u)) return true;
  if (u.hu > 60 && seekFood(G, u)) return true;
  if ((u.ti > 75 || (needsCare(u) && u.ti > 4)) && seekBed(G, u)) return true;
  u.nx = G.tick + 15;
  return false;
}
// Hunger and thirst are stronger than an alarm or a ward. Nobody starves beside a full store that is one step outside.
const AWAY = 400;
function mayFetch(G, u, i, want) { // what a tile costs more than its distance, or -1
  if (allowed(G, u, i)) return 0;
  return want > 115 ? AWAY : -1;
}
function slip(G, u, what) {
  if (G.tick - (G.slipAt || -1e9) < TPD) return;
  G.slipAt = G.tick;
  say(G, G.alarm ? `${u.name} went outside during the alarm, because there is no ${what} inside.` : `${u.name} left the keep-in zone, because there is no ${what} in it.`, 2, u.i);
}
function seekDrink(G, u) {
  const c = comps(G);
  let best = null, bs = 1e9;
  for (const it of ofType(G, 'drink')) {
    const far = free(it) && c[it.i] === c[u.i] ? mayFetch(G, u, it.i, u.th2) : -1;
    if (far < 0) continue;
    const s = far + dist(u.i, it.i) - it.q * 3 + (it.drink === u.last ? 6 : 0);
    if (s < bs) { bs = s; best = it; }
  }
  if (best) { if (!allowed(G, u, best.i)) slip(G, u, 'drink'); release(G, u); assign(G, u, { type: 'drink', at: placeToSit(G, u, best.i, 'tavern') }, [best]); return true; }
  if (u.th2 < 68) return false;
  const s = shoreFor(G, u);
  if (s < 0) return false;
  release(G, u);
  assign(G, u, { type: 'drink', at: s });
  return true;
}
function seekFood(G, u) {
  const c = comps(G);
  let best = null, bs = 1e9;
  for (const t in ITEMS) {
    const e = ITEMS[t].eat;
    if (!e) continue;
    for (const it of ofType(G, t)) {
      const far = free(it) && edible(it) && c[it.i] === c[u.i] ? mayFetch(G, u, it.i, u.hu) : -1;
      if (far < 0) continue;
      const s = far + dist(u.i, it.i) + (3 - e) * 20 - it.q * 4 + (it.t === 'crop' && it.keep ? 30 : 0);
      if (s < bs) { bs = s; best = it; }
    }
  }
  if (!best) return false;
  if (!allowed(G, u, best.i)) slip(G, u, 'food');
  release(G, u);
  assign(G, u, { type: 'eat', at: placeToSit(G, u, best.i) }, [best]);
  return true;
}
function placeToSit(G, u, from, zone) {
  const c = comps(G), taken = new Set(G.units.map(o => (o.job && o !== u ? o.job.at : -1)));
  let at = from, sd = 45;
  for (const b of builts(G, 'chair')) {
    const i = b.tiles[0];
    if (taken.has(i) || c[i] !== c[u.i] || !near4(i).some(k => { const q = G.buildings.get(G.bAt[k]); return q && q.type === 'table' && q.built; })) continue;
    const d = dist(from, i) - (zone && zonesOf(G, zone).some(z => inZone(G, z, i)) ? 15 : 0);
    if (d < sd) { sd = d; at = i; }
  }
  return at;
}
function seekBed(G, u) {
  const c = comps(G), R = G.rng;
  if (needsCare(u)) { const h = freeBed(G, u); if (h && zonesOf(G, 'hospital').some(z => inZone(G, z, h.tiles[0]))) { release(G, u); u.job = { type: 'sleep', items: [], at: h.tiles[0], ill: 1 }; return true; } }
  let bed = G.buildings.get(u.bed);
  if (!bed || !bed.built || c[bed.tiles[0]] !== c[u.i]) {
    u.bed = 0; bed = null;
    const sp = u.spouse && G.unitById.get(u.spouse), sb = sp && G.buildings.get(sp.bed);
    const own = new Set(G.units.map(o => o.bed)), wards = zonesOf(G, 'hospital');
    if (sb && sb.built && c[sb.tiles[0]] === c[u.i]) bed = sb;
    let bd = 1e9;
    if (!bed) for (const b of builts(G, 'bed')) {
      const i = b.tiles[0];
      if (own.has(b.id) || c[i] !== c[u.i] || wards.some(z => inZone(G, z, i))) continue;
      const d = dist(u.i, i) - Math.min(30, roomValue(G, i) / 5) + rnd(R);
      if (d < bd) { bd = d; bed = b; }
    }
    if (bed) u.bed = bed.id;
  }
  if (!bed && u.ti < 90 && !needsCare(u)) return false;
  release(G, u);
  u.job = { type: 'sleep', items: [], at: bed ? bed.tiles[0] : u.i };
  return true;
}
SPECIAL.sleep = (G, u, j) => {
  const r = go(G, u, [j.at]);
  if (r < 0) return release(G, u);
  if (!r) return undefined;
  u.asleep = true;
  u.ti -= .4;
  if (j.ill && needsCare(u)) u.abed = 1;
  if (u.ti > 0 && !(u.ti < 40 && (u.hu > 105 || u.th2 > 105))) return undefined;
  const b = G.buildings.get(G.bAt[u.i]), out = G.flag[u.i] & F.OUTSIDE;
  if (b && b.type === 'bed') {
    const v = roomValue(G, u.i);
    if (v > 250) think(G, u, 'sleep', 'slept in a wonderful bedroom', 14, 3); else if (v > 40) think(G, u, 'sleep', 'slept in a nice bedroom', 9, 3); else think(G, u, 'sleep', 'slept in a bed', 4, 3);
  } else think(G, u, 'sleep', out ? 'slept out in the open' : 'slept on the cold floor', out ? -8 : -6, 2);
  release(G, u);
  return undefined;
};
SPECIAL.eat = (G, u, j) => {
  if (fetching(G, u, j)) return undefined;
  if (go(G, u, [j.at]) < 0) j.at = u.i;
  if (u.i !== j.at || ++j.p < 25) return undefined;
  const it = carried(G, u)[0];
  jobDone(u);
  if (!it) return undefined;
  const e = ITEMS[it.t].eat;
  u.hu = Math.max(0, u.hu - [0, 60, 72, 90][e]);
  if (e === 3) { think(G, u, 'meal', `ate ${it.q > 2 ? 'a wonderful' : 'some hot'} ${it.dish || 'meal'}`, 6 + it.q * 2, 2); meet(u, 'feast', 25 + it.q * 20); } else if (e === 2) think(G, u, 'meal', 'ate something simple and good', 2, 1); else think(G, u, 'meal', 'ate something raw', -3, 1);
  if (it.t === 'crop' && rnd(G.rng) < .7) addSeeds(G, MATS[it.m].n, u.i, 1);
  consume(G, it, u.i);
  table(G, u);
  return undefined;
};
function table(G, u) {
  const b = G.buildings.get(G.bAt[u.i]);
  if (!b || b.type !== 'chair') return think(G, u, 'dine', 'ate without a table', -4, 1.5);
  const v = roomValue(G, u.i);
  if (v > 350) think(G, u, 'dine', 'ate in a magnificent dining room', 12, 2); else if (v > 90) think(G, u, 'dine', 'ate in a nice dining room', 8, 2); else think(G, u, 'dine', 'ate at a table', 4, 2);
  const o = near8(u.i).map(i => G.units.find(q => q !== u && q.k === 'mole' && q.i === i)).find(Boolean);
  if (o) { bond(G, u, o, 6); meet(u, 'friends', 25); }
  return undefined;
}
SPECIAL.drink = (G, u, j) => {
  if (fetching(G, u, j)) return undefined;
  if (go(G, u, [j.at]) < 0) j.at = u.i;
  if (u.i !== j.at || ++j.p < 14) return undefined;
  const it = carried(G, u)[0];
  jobDone(u);
  if (!it) {
    u.th2 = Math.max(0, u.th2 - 70);
    if (G.wells.has(u.i)) think(G, u, 'drink', 'drank clean water from a well', 0, 1); else think(G, u, 'drink', 'had to drink dirty water', -5, 1.5);
    return undefined;
  }
  u.th2 = Math.max(0, u.th2 - 85);
  if (u.last === it.drink) think(G, u, 'drink', 'is bored of the same old drink', -2, 1); else think(G, u, 'drink', it.q >= 3 ? `drank a magnificent ${it.drink}` : `enjoyed some ${it.drink}`, 5 + it.q, 2);
  meet(u, 'drink');
  u.last = it.drink;
  consume(G, it, u.i);
  return undefined;
};
// ---- clothes ----
const WEAR = { tunic: ['tunic'], trousers: ['trousers'], shoes: ['boots'], cloak: ['cloak'], hood: ['hood'] };
function dress(G, u) {
  if (u.dressAt > G.tick) return false;
  u.dressAt = G.tick + 300;
  for (const s in WEAR) {
    const cur = G.items.get(u.eq[s]);
    if (cur && !(cur.worn > 2)) continue;
    const it = findItem(G, u, [WEAR[s][0]], null, x => !(x.worn > 1));
    if (it) { wear(G, u, s, it); return true; }
  }
  return false;
}
export function wear(G, u, slot, it) { assign(G, u, { type: 'wear', slot, it: it.id, at: it.i }, [it]); }
SPECIAL.wear = (G, u, j) => {
  const it = G.items.get(j.it);
  if (!it || it.i < 0) return release(G, u);
  const r = go(G, u, [it.i]);
  if (r < 0) { it.hw = G.tick + 200; return release(G, u); }
  if (!r) return undefined;
  const o = G.items.get(u.eq[j.slot]);
  if (o) { o.held = 0; o.res = 0; moveItem(G, o, u.i); }
  moveItem(G, it, -1);
  it.res = u.id; it.held = u.id;
  u.eq[j.slot] = it.id;
  jobDone(u);
  if (ITEMS[it.t].cat === 'dress') { think(G, u, 'clothes', `has ${/s$/.test(ITEMS[it.t].n) ? 'new' : 'a new'} ${ITEMS[it.t].n}`, 4 + it.q, 8); if (it.q > 2) meet(u, 'shop'); }
  return undefined;
};
export function unequip(G, u, slots) {
  for (const s of slots) {
    const it = G.items.get(u.eq[s]);
    if (it) { it.held = 0; it.res = 0; moveItem(G, it, u.i); }
    delete u.eq[s];
  }
}
// ---- spare time ----
export function wander(G, u, p) {
  if (u.cd > 0 || rnd(G.rng) > p) return;
  const o = oneStep(G, u.i).filter(j => !(G.flag[j] & F.ICE));
  if (!o.length) return;
  step(G, u, pick(G.rng, o));
  u.cd += 3; u.dur = u.cd;
}
// What meets each need: zones to use, how long, and what happens.
const PLACES = { friends: ['tavern', 'hall'], family: ['hall', 'tavern'], drink: ['tavern'], pray: ['temple'], learn: ['library', 'guild'], art: ['museum'], music: ['tavern', 'temple'], rest: ['hall'], roam: [], fight: ['barracks'], help: ['hospital'], shop: ['museum'] };
function leisureCalls(G, u) {
  if (G.feast && G.feast.end > G.tick && G.feast.at.length && !G.alarm) { u.job = { type: 'act', k: 'party', at: pick(G.rng, G.feast.at), end: G.tick + 260, items: [], f: 0 }; return true; }
  if (u.vigil && !G.alarm && !G.raid && vigilCall(G, u)) return true;
  if (rnd(G.rng) > .05 || G.alarm) return false;
  return leisure(G, u, 12);
}
export function leisure(G, u, below) {
  let k = null, lo = below;
  for (const n in NEEDS) { const v = u.need[n] + rnd(G.rng) * 10; if (v < lo && (PLACES[n] || n === 'roam') && !(n === 'family' && !hasFamily(u)) && !(n === 'pray' && u.god === null)) { const at = spotFor(G, u, n); if (at >= 0) { lo = v; k = [n, at]; } } }
  if (!k) return false;
  u.job = { type: 'act', k: k[0], at: k[1], end: G.tick + ri(G.rng, 140, 260), items: [], f: 0 };
  return true;
}
function spotFor(G, u, n) {
  const c = comps(G);
  if (n === 'roam') { if (G.alarm) return -1; const s = near8(meeting(G)).filter(i => c[i] === c[u.i] && G.walk[i] === 1); return s.length ? pick(G.rng, s) : -1; }
  for (const ty of PLACES[n]) for (const z of zonesOf(G, ty)) {
    if (z.god !== undefined && z.god !== null && n === 'pray' && z.god !== u.god && rnd(G.rng) < .5) continue;
    for (let k = 0; k < 6; k++) { const i = pick(G.rng, z.tiles); if (c[i] === c[u.i] && G.walk[i] === 1 && allowed(G, u, i)) return i; }
  }
  return -1;
}
const ACT = {
  friends(G, u) { const o = mate(G, u, 4); if (o) { bond(G, u, o, 14); train(G, u, 'social', 12); meet(o, 'friends', 40); think(G, u, 'chat', `had a chat with ${first(o)}`, 4, 1.5); courting(G, u, o); } },
  family(G, u) { think(G, u, 'fam', 'spent time with family', 7, 3); },
  drink(G, u) { think(G, u, 'tav', 'had a drink in the tavern', 3, 1); },
  pray(G, u) { const g = G.world.gods[u.god]; train(G, u, 'pray', 20); think(G, u, 'pray', `prayed${g ? ` to ${g.n}` : ' in silence'}`, 6 + Math.min(8, roomValue(G, u.i) / 60), 4); },
  learn(G, u) {
    const shelves = builts(G, 'bookcase').filter(b => b.books && b.books.length), bk = shelves.length ? G.items.get(pick(G.rng, pick(G.rng, shelves).books)) : null;
    train(G, u, 'scholar', 25);
    if (bk) think(G, u, 'read', `read ${bk.title}`, 7, 4); else think(G, u, 'read', 'learned about a new idea', 3, 2);
  },
  art(G, u) { think(G, u, 'gallery', 'enjoyed the art in the gallery', 8, 4); },
  music(G, u) { const g = G.show; train(G, u, 'dance', 10); think(G, u, 'music', g ? `heard ${g}` : 'sang an old song with others', g ? 9 : 3, 3); },
  rest(G, u) { think(G, u, 'rest', 'had a good rest', 4, 2); },
  roam(G, u) { think(G, u, 'roam', 'went for a walk outside', 4, 2); },
  fight(G, u) { train(G, u, 'fight', 20); think(G, u, 'bout', 'enjoyed a practice fight', 3, 2); },
  help(G, u) { think(G, u, 'help', 'visited the sick', 5, 3); },
  shop(G, u) { think(G, u, 'fine', 'looked at beautiful things', 4, 2); },
  vigil(G, u, j) { vigilEnds(G, u, j); },
  party(G, u) { partake(G, u); for (const k of ['friends', 'feast', 'music', 'drink', 'rest']) meet(u, k); const o = mate(G, u, 5); if (o) { bond(G, u, o, 20); courting(G, u, o); } },
};
const mate = (G, u, d) => { const l = folk(G).filter(o => o !== u && !o.child && !o.asleep && dist(o.i, u.i) <= d); return l.length ? pick(G.rng, l) : null; };
SPECIAL.act = (G, u, j) => {
  const r = go(G, u, [j.at]);
  if (r < 0 || (G.alarm && G.flag[j.at] & F.OUTSIDE)) return release(G, u);
  if (!r) { if (G.tick > j.end + 300) release(G, u); return undefined; }
  u.acting = j.k;
  if (j.k === 'music' || j.k === 'party') { if (G.tick % 24 === u.id % 24) { u.lunge = G.tick; if (rnd(G.rng) < .3) fx(G, u.i, '♪', '#ffd880', 14); } if (rnd(G.rng) < .01) perform(G, u); }
  if (u.hu > 85 || u.th2 > 85) return release(G, u);
  if (G.tick < j.end) return undefined;
  ACT[j.k](G, u, j);
  meet(u, j.k);
  u.acting = null;
  return release(G, u);
};
function perform(G, u) {
  const w = G.world, a = w.arts.length ? pick(G.rng, w.arts) : null, s = skill(u, 'music');
  train(G, u, a && a.kind === 'dance' ? 'dance' : 'music', 15);
  G.show = `${first(u)} ${a && a.kind === 'dance' ? 'dance' : 'sing'} ${a ? a.n : 'an old song'}`;
  if (s > 5 && !u.famed) { u.famed = 1; say(G, `${u.name} is now famous in the burrow for singing.`, 0, u.i); }
}
function idle(G, u) {
  const R = G.rng, z = zonesOf(G, 'hall')[0];
  let home = meeting(G);
  if (z) home = z.tiles[(u.id * 7 + ((G.tick / 400) | 0)) % z.tiles.length]; else if (G.alarm) home = -1;
  if (home >= 0 && dist(u.i, home) > (z ? 1 : 6) && comps(G)[home] === G.comp[u.i] && allowed(G, u, home)) { if (u.path || rnd(R) < .06) go(G, u, [home]); return undefined; }
  u.path = null;
  wander(G, u, .035);
  if (rnd(R) < .004) { const o = mate(G, u, 3); if (o) chat(G, u, o); }
  if (rnd(R) < .012) admire(G, u);
  return undefined;
}
function chat(G, u, o) {
  const R = G.rng, clash = Math.abs(u.fa.temper - o.fa.kind) > 60 && rnd(R) < .4;
  fx(G, u.i, '…', '#fff', 14);
  if (clash) { bond(G, u, o, -9); think(G, u, 'spat', `argued with ${first(o)}`, -5, 2); if (friendly(u, o) < -50 && rnd(R) < .15) brawl(G, u, o); return; }
  bond(G, u, o, ri(R, 3, 9));
  train(G, u, 'social', 6);
  meet(u, 'friends', 30);
  think(G, u, 'chat', `had a chat with ${first(o)}`, 4, 1.5);
  courting(G, u, o);
}
const RELATED = (a, b) => a.parents.includes(b.id) || b.parents.includes(a.id) || a.parents.some(p => b.parents.includes(p));
function courting(G, u, o) {
  if (u.spouse || o.spouse || u.child || o.child || u.fem === o.fem || u.peo !== o.peo || RELATED(u, o) || friendly(u, o) < 65 || rnd(G.rng) > .3) return;
  u.spouse = o.id; o.spouse = u.id;
  for (const [a, b] of [[u, o], [o, u]]) { think(G, a, 'wed', `married ${b.name}`, 28, 20); a.bed = u.bed || o.bed; }
  say(G, `${u.name} and ${o.name} are married!`, 1, u.i);
  chronicle(G, `${u.name} and ${o.name} were wed at {s${G.home}}.`, 0);
}
function admire(G, u) {
  const b = near8(u.i).map(k => G.buildings.get(G.bAt[k])).find(q => q && q.built && ['statue', 'pedestal', 'lantern', 'window', 'altar', 'bell', 'tapestry'].includes(q.type));
  if (b && b.type === 'tapestry' && admirePanel(G, u, b)) { meet(u, 'art', 55); return; }
  if (b) { think(G, u, 'art', b.type === 'pedestal' ? 'admired a treasure' : `admired ${an(BUILD[b.type].n.toLowerCase())}`, 3 + Math.min(9, (b.q || 0) * 2), 2); meet(u, 'art', 40); }
  if (G.flag[u.i] & F.ENGRAVED) { think(G, u, 'eng', 'admired an engraving', 5, 2); meet(u, 'art', 30); }
}
// ---- the young ----
function childTick(G, u) {
  if (G.foes.length && G.tick % 6 === 0) { const f = G.foes.find(q => !q.gone && dist(q.i, u.i) < 6 && !downed(G, q)); if (f && (!u.job || u.job.type !== 'flee')) { release(G, u); u.job = { type: 'flee', items: [], from: f.i, end: G.tick + 50 }; } }
  if (u.job) { if (u.job.type === 'flee') return flee(G, u); return runJob(G, u); }
  if (u.cd > 0) return undefined;
  if (ageOf(G, u) < 1) { // babies ride along with a parent
    u.hu = Math.min(u.hu, 40); u.th2 = Math.min(u.th2, 40); u.ti = 0;
    const p = u.parents.map(i => G.unitById.get(i)).find(q => q && !q.gone);
    if (p) { u.i = u.from = p.i; }
    return undefined;
  }
  if (need(G, u)) return undefined;
  if (rnd(G.rng) < .003) { const toy = findItem(G, u, ['toy']); if (toy) think(G, u, 'toy', `played with ${an(itemName(toy))}`, 8, 3); const o = folk(G).find(q => q !== u && q.child && dist(q.i, u.i) < 8); if (o) { bond(G, u, o, 15); think(G, u, 'play', `played with ${first(o)}`, 6, 2); } }
  if (rnd(G.rng) < .01) { const p = u.parents.map(i => G.unitById.get(i)).find(q => q && !q.gone); if (p && dist(p.i, u.i) > 5 && comps(G)[p.i] === G.comp[u.i]) { u.job = { type: 'act', k: 'rest', at: p.i, end: G.tick + 80, items: [], f: 0 }; return undefined; } }
  return idle(G, u);
}
function jailTick(G, u) {
  const z = zonesOf(G, 'jail')[0];
  if (u.job && ['eat', 'drink', 'sleep'].includes(u.job.type)) return runJob(G, u);
  if (u.job) release(G, u);
  if (u.cd > 0) return undefined;
  if (need(G, u)) return undefined;
  if (z && !inZone(G, z, u.i)) go(G, u, [z.tiles[u.id % z.tiles.length]]); else wander(G, u, .02);
  think(G, u, 'jail', 'is locked up', -8, .5);
  return undefined;
}

// ---- the Hum: a creature is seized by inspiration ----
const HUMS = [['carpenter', 'carpentry', ['log']], ['mason', 'stone', ['boulder']], ['crafter', 'craft', ['boulder']], ['smithy', 'metal', ['metal']], ['loom', 'weave', ['cloth']], ['jeweller', 'gemcut', ['gem']], ['leather', 'leather', ['hide']], ['glassworks', 'glass', ['glass']]];
const EXTRA = ['gem', 'bone', 'cloth', 'metal', 'log', 'boulder', 'hide', 'cutgem'];
const MUTTER = { gem: 'uncut gems', bone: 'bones', cloth: 'cloth', metal: 'metal bars', log: 'a log', boulder: 'a boulder', hide: 'leather', cutgem: 'cut gems', glass: 'glass' };
const KINDS = { bright: 'has a brilliant idea and wants to make a treasure', quiet: 'is quietly drawing plans and wants to make a treasure', borrowed: 'is humming a strange tune and wants to make a treasure', bleak: 'has dark dreams and wants to make a treasure from them' };
export function startHum(G, u) {
  const R = G.rng, has = new Set([...G.buildings.values()].filter(b => b.built).map(b => b.type));
  const h = HUMS.map(q => [q, (u.sk[q[1]] || 0) + (has.has(q[0]) ? 250 : 0) + rnd(R) * 100]).sort((a, b) => b[1] - a[1])[0][0]; // never draw a number inside a sort: browsers compare in different orders
  const kind = u.stress > 40 ? 'bleak' : pick(R, ['bright', 'bright', 'quiet', 'borrowed']), needs = [h[2]];
  const pool = year(G) ? EXTRA : ['log', 'boulder', 'bone', 'cloth'];
  for (let k = 0, n = 1 + ri(R, 0, Math.min(4, year(G) + 1)); k < n; k++) needs.push([kind === 'bleak' && k === 0 ? 'bone' : pick(R, pool)]);
  release(G, u);
  u.hum = { shop: h[0], lab: h[1], needs, end: G.tick + TPD * 9, kind };
  u.humKind = kind;
  say(G, `${u.name} ${KINDS[kind]}. They need ${an(BUILD[h[0]].n.toLowerCase())} within 9 days. If you have none, build one.`, 2, u.i);
}
function humTick(G, u) {
  const h = u.hum;
  let b = [...G.buildings.values()].find(q => q.hum === u.id);
  if (G.tick > h.end) {
    u.hum = null;
    if (b) b.hum = 0;
    if (rnd(G.rng) < .35) { u.berserk = G.tick + TPD * 1.5; say(G, `${u.name} could not make their treasure, lost control and is attacking everyone!`, 2, u.i); } else { say(G, `${u.name} could not make their treasure, and is too sad to work.`, 2, u.i); think(G, u, 'hollow', 'could not make the treasure they dreamed of', -45, 20); u.gloom = G.tick + TPD * 4; }
    return undefined;
  }
  if (!b) {
    b = builts(G, h.shop).find(q => !q.w && !q.hum && comps(G)[mid(q)] === comps(G)[u.i]);
    if (!b) { h.lack = an(BUILD[h.shop].n.toLowerCase()); return wander(G, u, .05); }
    b.hum = u.id;
    say(G, `${u.name} took over the ${BUILD[h.shop].n.toLowerCase()} to make a treasure.`, 1, mid(b));
  }
  if (G.tick % 20 === 0) {
    const got = [], not = new Set();
    let miss = null;
    for (const n of h.needs) { const it = findItem(G, u, n, not); if (!it) { miss = n[0]; break; } got.push(it); not.add(it.id); }
    if (!miss) { h.lack = null; b.w = u.id; assign(G, u, { type: 'relic', b: b.id, at: mid(b), lab: h.lab }, got); return undefined; }
    if (h.lack !== miss) { h.lack = miss; say(G, `${u.name} needs ${MUTTER[miss] || miss} for the treasure, and there is none in reach.`, 1, u.i); }
  }
  if (dist(u.i, mid(b)) > 1) go(G, u, [mid(b)]);
  return undefined;
}
// ---- library work: scholars fill blank books, and shelve what is loose ----
export function libraryDay(G) {
  const shelves = builts(G, 'bookcase');
  for (const it of [...ofType(G, 'book')]) {
    if (it.i < 0 || it.res) continue;
    const s = shelves.find(b => !b.books || b.books.length < 8);
    if (!s) break;
    s.books = s.books || [];
    s.books.push(it.id);
    moveItem(G, it, -1); it.held = s.id; it.res = s.id;
  }
  if (!zonesOf(G, 'library').length) return;
  const bl = [...ofType(G, 'blankbook')].find(free), w = folk(G).filter(u => !u.child && skill(u, 'scholar') > 1 && !u.hum).sort((a, b) => b.sk.scholar - a.sk.scholar)[0];
  if (bl && w && rnd(G.rng) < .25 + skill(w, 'scholar') * .04) { writeBook(G, w, bl); train(G, w, 'scholar', 120); }
}
export { equip };
