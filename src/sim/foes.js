// Everything that is not a neighbour: wildlife, thieves, raiders, sieges, dreads, ghosts and the unlit.
import { W, H, L, N, T, F, M, MATS, ITEMS, UNITS, BIOMES, TPD, BUILD, itemName, itemValue } from '../data.js';
import { rnd, ri, pick } from '../rng.js';
import { findPath, dist, range, near8, sees, oneStep } from './path.js';
import { comps, meeting, day, say, free, addItem, moveItem, delItem, folk, hostile, chronicle, year, setTile, reveal, sound, fx, ofType, release, X, Y, Z } from './core.js';
import { an, addUnit, step, think } from './units.js';
import { go } from './jobs.js';
import { attack, shoot, breathe, strike, pickPart, weaponOf, line } from './combat.js';
import { removeBuilding, signal } from './build.js';
import { wander } from './folk.js';
import { makeBeast } from '../world/peoples.js';
import { liveSites } from '../world/history.js';
import { downed, refresh } from './body.js';
import { askBell } from './bell.js';
import { bladeName } from './riddle.js';
import { deed, recordOf } from './men.js';

// ---- where things come from ----
export function edge(G) {
  const R = G.rng, c = comps(G)[meeting(G)];
  for (let t = 0; t < 160; t++) {
    const s = ri(R, 0, 3);
    let x = ri(R, 0, W - 1), y = ri(R, 0, H - 1);
    if (s === 0) x = 0; else if (s === 1) x = W - 1; else if (s === 2) y = 0; else y = H - 1;
    const i = x + y * W + G.surf[x + y * W] * L;
    if (G.walk[i] === 1 && (t > 90 || G.comp[i] === c) && !G.water[i] && !(G.flag[i] & F.ICE)) return i;
  }
  return -1;
}
const CAVE_Z = [0, 16, 11, 6];
export function spawnWild(G, cave) {
  const R = G.rng, kinds = cave ? Object.keys(UNITS).filter(k => UNITS[k].cave && UNITS[k].cave <= cave) : BIOMES[G.biome].fauna;
  const k = pick(R, kinds);
  for (let t = 0; t < 60; t++) {
    let i;
    if (cave) { i = ri(R, 1, W - 2) + ri(R, 1, H - 2) * W + CAVE_Z[ri(R, UNITS[k].cave || 1, 3)] * L; if (G.walk[i] !== 1 || !(G.flag[i] & F.MUD) || G.units.some(m => m.k === 'mole' && dist(m.i, i) < 15)) continue; } else { i = edge(G); if (i < 0) continue; }
    const n = UNITS[k].pack ? 3 : 1;
    let u = null;
    for (let q = 0; q < n; q++) u = addUnit(G, k, i);
    if (!cave && G.site.align === 'blight' && day(G) > 5 && rnd(R) < .2) { u.name = `a rotting ${UNITS[k].n}`; u.enemy = 1; }
    return u;
  }
  return null;
}
export function wildTick(G, u) {
  if (u.cd > 0 || downed(G, u)) return undefined;
  const d = UNITS[u.k], R = G.rng;
  if (d.pred && G.tick % 5 === 0) {
    const p = G.units.find(q => q !== u && !q.gone && dist(q.i, u.i) <= 1 && (UNITS[q.k].prey || (q.tamed && !q.warBeast && q.k !== 'cow') || (q.k === 'mole' && (q.child || downed(G, q)))));
    if (p) return attack(G, u, p);
  }
  if (u.foe && G.tick - u.hitAt < 200) {
    const f = G.unitById.get(u.foe);
    if (f && !f.gone && dist(f.i, u.i) <= 1 && !d.prey) return attack(G, u, f);
  }
  if (d.angry && G.tick % 7 === 0) { const m = G.units.find(q => q.k === 'mole' && !q.gone && dist(q.i, u.i) <= 1); if (m && rnd(R) < .4) return attack(G, u, m); }
  if (u.scare > G.tick || (u.wo.length && d.prey)) {
    const m = G.units.find(q => q.k === 'mole' && !q.gone && dist(q.i, u.i) < 12);
    if (m) { runFrom(G, u, m.i); return undefined; }
  }
  return wander(G, u, .04);
}
function runFrom(G, u, from) {
  let b = -1, bd = -1;
  for (const j of oneStep(G, u.i)) { const q = dist(j, from) + rnd(G.rng); if (q > bd) { bd = q; b = j; } }
  if (b >= 0) step(G, u, b);
}
// ---- leaving the map ----
export function leave(G, u) {
  if (u.exit === undefined) u.exit = edge(G);
  if (u.exit < 0 || u.i === u.exit) return depart(G, u);
  if (go(G, u, [u.exit], u.key ? 2 : 1) < 0) { u.exit = undefined; u.stuck = (u.stuck || 0) + 1; if (u.stuck > 200) depart(G, u); }
  return undefined;
}
export function depart(G, u) {
  if (u.host) deed(G, { k: 'left', host: u.host, man: recordOf(G, u) });
  u.gone = true;
  if (u.loot) {
    const it = G.items.get(u.loot);
    if (it) {
      say(G, `${u.name} got away with something from your goods: ${itemName(it)}.`, 2);
      if (it.rid !== undefined) { chronicle(G, `{a${it.rid}} was stolen from {s${G.home}}.`); const a = G.world.relics[it.rid]; if (a) a.state = 'lost'; }
      delItem(G, it);
    }
  }
  if (u.grab) {
    const c = G.unitById.get(u.grab);
    if (c && !c.gone) { c.gone = true; say(G, `${u.name} kidnapped ${c.name} and got away!`, 2); chronicle(G, `${c.name} was stolen from {s${G.home}} as a child.`); G.taken.push({ n: c.name, t: G.tick, u: c }); for (const p of folk(G)) if (c.parents.includes(p.id)) think(G, p, 'stolen', 'had a child kidnapped', -40, 25); }
  }
  for (const s in u.eq) { const it = G.items.get(u.eq[s]); if (it) delItem(G, it); }
}
// What a monster can do from a few steps away. True when it did.
export function special(G, u, m) {
  const t = G.tick, far = dist(u.i, m.i), breath = u.power && u.power !== 'none', web = UNITS[u.k].web && far > 1;
  if (!(breath || web) || far >= 6 || u.breath > t || Z(u.i) !== Z(m.i) || !sees(G, u.i, m.i)) return false;
  if (breath) { breathe(G, u, m); return true; }
  u.breath = t + 260; m.webbed = t + 70; m.out = Math.max(m.out, t + 25); G.flag[m.i] |= F.WEB;
  line(G, `${u.name} throws a web over ${m.name}!`, u, m);
  return true;
}
// ---- the enemy at large ----
export function foeTick(G, u) {
  const d = UNITS[u.k], t = G.tick;
  if (u.berserk && t > u.berserk) { u.berserk = 0; think(G, u, 'vent', 'calmed down again', 20, 5); return undefined; }
  if (u.cd > 0) return undefined;
  if (d.ghost) return ghostTick(G, u);
  if (downed(G, u)) return undefined;
  if (u.webbed > t) return undefined;
  if (d.thief) return thiefTick(G, u);
  if (d.snatch) return snatchTick(G, u);
  if (u.until && t > u.until) return leave(G, u);
  if (d.boss && !d.unlit && !u.until && u.kills && u.kills.filter(k => k.k === 'mole').length >= Math.max(3, folk(G).length * .12)) { u.until = t; say(G, `${u.name} has killed enough, and is leaving.`, 1, u.i); }
  const best = quarry(G, u);
  if (!best) return wander(G, u, .1);
  const bd = dist(u.i, best.i);
  if (special(G, u, best)) return undefined;
  const w = weaponOf(G, u);
  if (w && w.t === 'bow' && bd > 1 && range(u.i, best.i) <= 12 && u.ammo > 0 && sees(G, u.i, best.i)) { u.ammo--; const b = { id: 0, t: 'bolt', m: w.m, n: 99 }; shoot(G, u, best, w, b); u.cd += 8; u.path = null; return undefined; }
  if (bd <= 1) { u.path = null; u.last = best.id; return attack(G, u, best); }
  if (d.cave && bd > 14) return wander(G, u, .05);
  if (batter(G, u, d)) return undefined;
  if (u.wait > t) return wander(G, u, .06);
  return hunt(G, u, best);
}
function quarry(G, u) {
  let best = null, bd = 1e9;
  for (const m of G.units) {
    if (m.gone || m === u) continue;
    const prey = m.k === 'mole' || m.k === 'trader' || m.k === 'guest' || m.k === 'ally' || (m.k === 'host' && !m.enemy) || (m.tamed && dist(m.i, u.i) < 8) || (u.berserk && hostile(m));
    if (!prey || (m.k === 'mole' && m.enemy && !u.berserk)) continue;
    const q = dist(u.i, m.i) + (u.last === m.id ? -2 : 0) + (m.k === 'mole' || m.k === 'ally' || m.k === 'host' ? 0 : 6) + (downed(G, m) ? 4 : 0) - (u.lord && G.lord && G.lord.trait === 'proud' && bladeName(G, m) ? 12 : 0);
    if (q < bd) { bd = q; best = m; }
  }
  return best;
}
export function batter(G, u, d) {
  const door = near8(u.i).map(j => G.buildings.get(G.bAt[j])).find(b => b && b.built && (b.type === 'door' || b.type === 'hatch') && b.locked);
  if (!door || u.key || !(u.path || u.angry)) return false;
  const hard = MATS[door.m || 0].hard || (MATS[door.m || 0].k === 'stone' ? 1.2 : .7);
  door.hp = (door.hp ?? 70 * hard) - d.pw * (d.breaker ? 3 : .8);
  u.cd = 10; u.lunge = G.tick; u.face = door.tiles[0];
  fx(G, door.tiles[0], '!', '#ffcc40', 6);
  sound(G, 'hit');
  if (door.hp <= 0) { say(G, `${u.name} broke down ${an(BUILD[door.type].n.toLowerCase())}!`, 2, u.i); removeBuilding(G, door, false); }
  return true;
}
export function hunt(G, u, best) {
  if (G.tick % 15 === u.id % 15) u.path = null;
  if (!u.path || !u.path.length) {
    const c = comps(G), stuck = G.noWay && G.noWay.c === c[u.i] && G.tick - G.noWay.t < 80 && c[best.i] !== c[u.i];
    u.path = stuck ? null : findPath(G, u.i, [best.i], 2, 60000);
    if (!u.path && !stuck) G.noWay = { c: c[u.i], t: G.tick };
    if (!u.path) { u.wait = G.tick + 90; if (u.sapper) dig(G, u, best.i); return undefined; }
  }
  const n = u.path[0];
  if (n === undefined) { u.path = null; return undefined; }
  if (G.walk[n] === 1 || (G.walk[n] === 2 && u.key)) { u.path.shift(); step(G, u, n); trapCheck(G, u); } else if (G.walk[n] === 2) u.angry = 1; else u.path = null;
  return undefined;
}
// Sappers tunnel straight at their quarry when there is no other way.
function dig(G, u, to) {
  u.wait = G.tick + 45;
  const x = X(u.i), y = Y(u.i), z = Z(u.i), dx = Math.sign(X(to) - x), dy = Math.sign(Y(to) - y), dz = Math.sign(Z(to) - z);
  let j = u.i + (Math.abs(X(to) - x) >= Math.abs(Y(to) - y) ? dx : dy * W);
  if (dz && dx === 0 && dy === 0) j = u.i + dz * L;
  if (j === u.i || j < L || j >= N) return;
  const a = X(j), b = Y(j);
  if (a < 1 || b < 1 || a > W - 2 || b > H - 2 || MATS[G.mat[j]].h > 2) return;
  if (dz < 0 && G.tile[j - L] === T.WALL && G.tile[j] !== T.WALL) { setTile(G, j, T.AIR); setTile(G, j - L, T.RAMP); } else if (G.tile[j] === T.WALL) setTile(G, j, T.FLOOR);
  if (!u.dug) { u.dug = 1; say(G, 'The raiders are digging a tunnel into your burrow!', 2, j); }
  G.redraw = true;
  if (G.seen[j]) reveal(G, j);
  if (G.walk[j] === 1) step(G, u, j);
}
export function trapCheck(G, u) {
  const id = G.bAt[u.i], b = id ? G.buildings.get(id) : null;
  if (!b || !b.built || UNITS[u.k].ghost) return;
  if (b.type === 'plate') { if (!(b.next > G.tick)) { b.next = G.tick + 60; signal(G, b.ch, b, false); say(G, `${u.name} stepped on a pressure plate and set it off.`, 0, u.i); } return; }
  if (b.sprung || u.trapped === b.id || UNITS[u.k].boss && b.type === 'ctrap') return;
  if (b.type === 'trap') {
    u.trapped = b.id; b.sprung = true;
    addItem(G, 'boulder', b.used ? b.used[1].m : M.granite, u.i);
    fx(G, u.i, '●', '#ccc', 12); sound(G, 'hit');
    say(G, `A trap dropped a stone on ${u.name}!`, 0, u.i);
    strike(G, u, pickPart(G, u, 0), 20 + rnd(G.rng) * 16, 'blunt', null, 'was crushed by a falling stone trap');
  } else if (b.type === 'wtrap') {
    u.trapped = b.id;
    const w = b.used && b.used[1], I = w ? ITEMS[w.t] : ITEMS.sword, force = I.pw * (w ? MATS[w.m].edge || .7 : 1) * 1.6;
    fx(G, u.i, '╳', '#e0e8f0', 12); sound(G, 'hit');
    for (let k = 0; k < 2 && !u.gone; k++) if (rnd(G.rng) < .85) strike(G, u, pickPart(G, u, 0), force * (.7 + rnd(G.rng) * .7), I.kind, null, 'was cut down by a blade trap');
    if (rnd(G.rng) < .12) { b.sprung = true; say(G, 'A blade trap is stuck. A mechanic must free it.', 0, b.tiles[0]); }
  } else if (b.type === 'ctrap') {
    b.sprung = true; u.trapped = b.id;
    cage(G, u, b.used ? b.used[1].m : M.oak, b.tiles[0]);
  }
}
export function cage(G, u, m, i) {
  release(G, u);
  if (u.host) { deed(G, { k: 'dead', host: u.host, uid: u.uid, n: u.name, how: 'was caught in a cage', by: 'a trap', byHost: 0 }); u.host = 0; u.band = 0; }
  u.gone = false; u.job = null; u.path = null;
  G.units.splice(G.units.indexOf(u), 1);
  G.unitById.delete(u.id);
  G.held.push(u);
  addItem(G, 'cage', m, i, { who: u.id, whoN: u.name });
  say(G, `${u.name} was caught in a cage trap!`, 1, i);
}
function thiefTick(G, u) {
  if (u.loot || u.wo.length) return leave(G, u);
  const seen = G.units.find(m => m.k === 'mole' && !m.child && !m.asleep && !m.gone && dist(m.i, u.i) <= 2);
  if (seen && !u.spotted) { u.spotted = 1; say(G, `${seen.name} spotted ${u.name}!`, 1, u.i); }
  if (u.spotted && rnd(G.rng) < .08) u.scared = 1;
  if (u.scared) return leave(G, u);
  let it = G.items.get(u.tgt);
  if (!it || it.i < 0) {
    const c = comps(G);
    let bv = 5;
    it = null;
    for (const o of G.items.values()) if (free(o) && c[o.i] === c[u.i] && !['stone', 'wood', 'refuse', 'corpse', 'furn'].includes(ITEMS[o.t].cat)) { const v = itemValue(o) * (.6 + rnd(G.rng)); if (v > bv) { bv = v; it = o; } }
    if (!it) return leave(G, u);
    u.tgt = it.id;
  }
  const r = go(G, u, [it.i]);
  if (r < 0) return leave(G, u);
  if (r) { moveItem(G, it, -1); it.res = u.id; u.loot = it.id; say(G, `${u.name} is stealing from you! Catch the thief before they reach the edge of the map. Stolen: ${itemName(it)}.`, 1, u.i); }
  return trapCheck(G, u);
}
function snatchTick(G, u) {
  if (u.grab) { const c = G.unitById.get(u.grab); if (c) { c.i = c.from = u.i; c.path = null; } if (!c || c.gone) u.grab = 0; return leave(G, u); }
  if (u.wo.length) return leave(G, u);
  const c = comps(G), kid = folk(G).filter(k => k.child && c[k.i] === c[u.i]).sort((a, b) => dist(a.i, u.i) - dist(b.i, u.i))[0];
  if (!kid) return leave(G, u);
  if (dist(kid.i, u.i) <= 1) { release(G, kid); u.grab = kid.id; kid.carriedBy = u.id; say(G, `${u.name} grabbed ${kid.name}! Stop them before they reach the edge of the map.`, 2, u.i); return undefined; }
  if (G.tick % 12 === 0) u.path = null;
  if (go(G, u, [kid.i, ...near8(kid.i)].filter(i => G.walk[i] === 1)) < 0) return leave(G, u);
  return trapCheck(G, u);
}
// ---- ghosts ----
function ghostTick(G, u) {
  const m = folk(G)[ri(G.rng, 0, Math.max(0, folk(G).length - 1))];
  if (!m) return;
  if (!u.path && rnd(G.rng) < .3) { const n = near8(u.i); u.from = u.i; u.i = pick(G.rng, n); u.mt = G.tick; u.dur = 6; u.cd = 6; }
  if (rnd(G.rng) < .004) { u.i = u.from = m.i; think(G, m, 'ghost', `was scared by the ghost of ${u.of1}`, -9, 3); fx(G, m.i, 'G', '#c0d8f0', 20); }
}
export function raiseGhost(G, d) {
  const c = [...ofType(G, 'corpse')].find(it => it.uid === d.id), i = c && c.i >= 0 ? c.i : G.start;
  addUnit(G, 'ghost', i, { name: `the ghost of ${d.n}`, of: d.id, of1: d.n, col: d.col, peo: d.peo });
  say(G, `The ghost of ${d.n} is scaring your moles. Bury the body in a coffin, or build a memorial slab.`, 2, i);
}
// ---- raids ----
const ARMS = ['sword', 'axe', 'spear', 'maul', 'dagger'];
export function arm(G, u, t, m, q = 0) { const it = addItem(G, t, m, -1, { q }); it.res = it.held = u.id; u.eq[ITEMS[t].wear || t] = it.id; }
export function raid(G, force) {
  const R = G.rng, w = G.world, y = year(G), rich = G.wealth || 0;
  const foes = w.civs.filter(c => c.alive && ['weasel', 'fox', 'rat'].includes(c.p) && liveSites(w, c).length);
  const near = G.site.foe && w.civs[G.site.foe.civ].alive ? w.civs[G.site.foe.civ] : null, civ = near || (foes.length ? pick(R, foes) : null);
  const most = Math.max(2, Math.ceil(folk(G).length * (.12 + y * .06)));
  const n = force || Math.min(34, most, Math.round((y ? 2 + y * 2 : 1) + rich / 9000 + (G.site.risk || 1) + rnd(R) * 1.5)), e = edge(G);
  G.lastRaid = G.tick;
  if (e < 0) return;
  const cap = civ && civ.leader !== null && civ.leader !== undefined ? w.figs[civ.leader] : null;
  const kind = { weasel: 'weasel', fox: 'foxguard', rat: 'rat' }[civ ? civ.p : 'weasel'];
  band(G, e, n, kind, G.tick + TPD * 4, y, cap);
  G.raid = { n, k0: G.stats.deaths, civ: civ ? civ.id : null, t: G.tick };
  G.stats.raids = (G.stats.raids || 0) + 1;
  say(G, `${n} raiders${civ ? ` from ${civ.n}` : ''} are attacking! Sound the alarm, or send your squads to fight.`, 2, e, 'fight');
  chronicle(G, `${civ ? `{c${civ.id}}` : 'Raiders'} attacked {s${G.home}} with ${n} warriors.`);
  askBell(G, 'danger');
}
// A band of raiders steps onto the map at tile e, armed as the years allow.
export function band(G, e, n, kind, until, y, cap = null) {
  const R = G.rng;
  let metal = 'copper';
  if (y > 0) metal = 'bronze';
  if (y > 2) metal = 'iron';
  for (let k = 0; k < n; k++) {
    let kk = kind;
    if (k === 0 && y > 0) kk = 'stoat'; else if (y > 1 && k % 7 === 6) kk = 'wildcat'; else if (k % 3 === 2) kk = pick(R, ['weasel', 'rat', 'foxguard']);
    const u = addUnit(G, kk, e, { until, lvl: Math.min(8, y + ri(R, 0, y ? 2 : 0)), raid: 1, sapper: y > 2 && k % 5 === 4 ? 1 : 0 });
    if (kk === 'stoat') { u.name = `Captain ${pick(R, ['Rusktooth', 'Splitear', 'Vane', 'Mags', 'Dregg', 'Sallow', 'Nettleback'])}`; u.lvl += 3; if (cap) u.title = `sworn to ${cap.n}`; }
    if (kk === 'wildcat') continue;
    if (k % 4 === 3) { arm(G, u, 'bow', 'oak'); u.ammo = 14; } else arm(G, u, pick(R, ARMS), metal);
    if (rnd(R) < .3 + y * .12) arm(G, u, 'helm', metal);
    if (rnd(R) < .15 + y * .1) arm(G, u, 'mail', y > 2 ? metal : 'hide');
    if (rnd(R) < .4) arm(G, u, 'shield', 'oak');
  }
}
export function raidWatch(G) {
  const r = G.units.filter(u => u.raid && !u.gone);
  if (!r.length) { say(G, 'The raid is over. All raiders are gone.', 1); if (!G.raid.lord) chronicle(G, `{s${G.home}} stood against the raiders.`, 0); G.raid = null; return; }
  if (G.raid.over) return;
  const few = r.length <= G.raid.n * .4, sated = G.stats.deaths - G.raid.k0 >= 3 + year(G) * 2;
  if (!few && !sated) return;
  G.raid.over = 1;
  for (const u of r) u.until = G.tick;
  say(G, few ? 'You beat the raiders! The rest are running away.' : 'The raiders have killed enough, and are leaving.', 1);
}
// ---- great beasts ----
export function dread(G) {
  const e = edge(G), w = G.world;
  if (e < 0) return;
  let b = w.beasts.filter(q => q.alive && q.rank === 'dread').sort((a, q) => (q.id === G.site.beast) - (a.id === G.site.beast))[0];
  if (!b) { b = makeBeast(G.rng); b.id = w.beasts.length; b.home = b.at = G.site.i; b.born = w.year; w.beasts.push(b); }
  addUnit(G, 'dread', e, { name: b.n, beast: b.id, desc: b.desc, power: b.power, lvl: 6, body: b.body });
  say(G, `The monster ${b.n} is attacking! ${b.desc}`, 2, e, 'fight');
  chronicle(G, `{b${b.id}} came to {s${G.home}}.`);
}
export function lesser(G) {
  const e = edge(G), b = G.world.beasts.filter(q => q.alive && q.rank === 'lesser')[0];
  if (e < 0 || !b) return;
  addUnit(G, 'lesser', e, { name: b.n, beast: b.id, desc: b.desc, lvl: 3 });
  say(G, `The monster ${b.n} is attacking! ${b.desc}`, 2, e, 'fight');
}
export function moonbeast(G) {
  const e = edge(G);
  if (e < 0) return;
  addUnit(G, 'moonbeast', e, { name: 'a moon-beast', until: G.tick + TPD * .8, lvl: 3 });
  say(G, 'A moon-beast is attacking! It is a giant wolf, and moles that it bites can turn into one.', 2, e, 'fight');
}
// Creatures of the deep come up through opened caverns.
export function deepVisitor(G) {
  const u = spawnWild(G, Math.min(3, G.caves));
  if (u && UNITS[u.k].hostile) return;
  if (year(G) > 1 && rnd(G.rng) < .25) {
    const b = makeBeast(G.rng), k = spawnWild(G, 3);
    if (!k) return;
    k.gone = true;
    addUnit(G, 'dread', k.i, { name: b.n, desc: b.desc, power: b.power, lvl: 4, pwx: .8 });
    say(G, `The monster ${b.n} is climbing up from the caves! ${b.desc}`, 2, k.i, 'fight');
  }
}
export function heart(G, i) {
  G.hearts++;
  if (G.hearts === 1) { say(G, 'You found heartsilver, the rarest metal! Careful: if you dig out too much of it, monsters will come.', 2, i); chronicle(G, `{s${G.home}} struck heartsilver.`); }
  if (G.hearts !== 7 && !(G.hearts > 7 && G.hearts % 10 === 0)) return;
  const s = near8(i).filter(j => G.walk[j]);
  for (let k = 0; k < 4 + (G.hearts > 7 ? 3 : 0); k++) addUnit(G, 'unlit', s.length ? pick(G.rng, s) : i, { lvl: 5 });
  say(G, 'You dug too much heartsilver. Monsters of darkness are coming out of the hole!', 2, i, 'fight');
  chronicle(G, `The unlit were loosed beneath {s${G.home}}.`);
}
// In blighted country the dead do not always lie still.
export function restless(G) {
  for (const it of [...ofType(G, 'corpse')]) {
    if (it.i < 0 || it.res || it.still || day(G) < 6 || !UNITS[it.kind] || UNITS[it.kind].size < 40 || rnd(G.rng) > .07) continue;
    const u = addUnit(G, 'husk', it.i, { name: `the walking corpse of ${it.of}`, peo: it.peo, rose: { of: it.of, uid: it.uid, kind: it.kind, mole: it.mole, peo: it.peo } });
    delItem(G, it);
    say(G, `${u.name} got up and is attacking! Bury the dead sooner to stop this.`, 2, u.i, 'fight');
    return;
  }
}
// The moonbitten change when the moon is full, and change back at dawn.
export function moonTurn(G, on) {
  for (const u of [...G.units]) {
    if (on && u.k === 'mole' && u.curse === 'moon' && !u.child) { release(G, u); u.k = 'moonbeast'; u.was = u.name; u.name = `the beast that was ${u.name}`; u.wo = []; u.blood = 100; refresh(u); say(G, `${u.was} turned into a moon-beast under the full moon, and is attacking!`, 2, u.i, 'fight'); } else if (!on && u.k === 'moonbeast' && u.was) { u.k = 'mole'; u.name = u.was; u.was = null; u.wo = []; u.blood = 60; u.path = null; refresh(u); say(G, `${u.name} is a mole again, and remembers nothing.`, 1, u.i); }
  }
}
