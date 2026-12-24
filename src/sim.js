// The colony simulation: setup, daily life, foes, visitors and seasons.
import { W, H, D, L, N, T, F, M, MATS, ITEMS, RECIPES, BUILD, CROPS, UNITS, BIOMES, LOADOUTS, LABORS, CATS, NAMES, TPD, DPS, SEASONS, itemName, itemValue } from './data.js';
import { makeRng, rnd, ri, pick } from './rng.js';
import { genSite } from './world.js';
import { PEOPLES, refName, makeBeast } from './worldgen.js';
import { findPath, dist, near8, near4 } from './path.js';
import * as C from './core.js';
import * as J from './jobs.js';
import { attack, die, hurt } from './combat.js';
import { fluidTick } from './fluid.js';
const { say, think, addItem, moveItem, delItem, addUnit, addMole, moles, hostile, release, comps, skill, train, season, year, day } = C;

export function hook(G) { // methods attached at runtime (never saved)
  G.attack = attack; G.roomValue = roomValue; G.deep = deep; G.incoming = new Map(); G.roomCache = new Map(); G.shoreDirty = true; G.shore = [];
}
export const HOOKS = ['attack', 'roomValue', 'deep', 'incoming', 'roomCache', 'shoreDirty', 'shore'];

export function newGame(world, site, loadout, name) {
  const g = genSite(site, site.biome), B = BIOMES[site.biome];
  const G = { v: 1, name, world, site, biome: site.biome, wood: B.wood, ...g, tick: Math.floor(TPD * .3), nid: 1, rng: makeRng(site.seed ^ 777), units: [], items: new Map(), buildings: new Map(), zones: [], desig: new Map(), farm: new Map(), engr: new Map(), warned: new Set(), log: [], combat: [], dead: [], found: {}, made: {}, stats: { dug: 0, made: 0, deaths: 0, slain: 0, crops: 0, trades: 0, migrants: 0 }, alarm: false, station: -1, caravan: null, elder: 0, mandate: null, over: false, speed: 1, hearts: 0, goals: {} };
  hook(G); C.initRuntime(G);
  // arrival point: open ground near the middle, not across water
  let best = -1, bd = 1e9; for (let y = 10; y < H - 10; y++) for (let x = 10; x < W - 10; x++) { const i = x + y * W + G.surf[x + y * W] * L; if (G.tile[i] !== T.FLOOR || G.water[i]) continue; if (near8(i).filter(j => G.tile[j] === T.FLOOR && !G.water[j]).length < 8) continue; let hill = 0; for (let k = 0; k < W; k += 1) if (G.tile[i - x + k] === T.WALL && Math.abs(k - x) < 12) hill = 1; const s = Math.hypot(x - W / 2, y - H / 2) - hill * 14; if (s < bd) { bd = s; best = i; } }
  G.start = best; const spots = [best, ...near8(best)], at = () => pick(G.rng, spots);
  for (let k = 0; k < 7; k++) { const u = addMole(G, at()); u.sk[pick(G.rng, Object.keys(LABORS))] = 200; }
  const m = moles(G); m[0].sk.dig = 420; m[1].sk.dig = 300; m[2].sk.chop = 250; m[2].sk.carpentry = 300; m[3].sk.stone = 300; m[3].sk.build = 200; m[4].sk.farm = 350; m[4].sk.brew = 200; m[5].sk.cook = 250; m[5].sk.heal = 200; m[6].sk.fight = 300; m[6].sk.dodge = 200;
  for (const [t, n] of Object.entries(LOADOUTS[loadout].items)) for (let k = 0; k < n; k++) {
    if (t === 'drink') addItem(G, t, 'gloomcap', at(), { n: 10, drink: pick(G.rng, ['gloomcap stout', 'barrow ale']), bm: M[B.wood] });
    else if (t === 'meal') addItem(G, t, 0, at(), { n: 12 }); else if (t === 'seed') addItem(G, t, ['gloomcap', 'gloomcap', 'barrowcorn', 'silkroot'][k % 4], at(), { n: 3 });
    else addItem(G, t, t === 'block' || t === 'gear' ? 'granite' : t === 'cloth' ? 'silk' : ['spear', 'helm', 'shield'].includes(t) ? 'copper' : B.wood, at());
  }
  for (let k = 0; k < 5; k++) spawnWild(G);
  C.chronicle(G, `Seven moles set out from ${site.home ? refName(world, 'c' + site.home.civ) : 'the old country'} and broke ground at ${name}.`);
  say(G, `Seven moles have arrived in ${site.region}. ${name} begins here. Dig!`, 1, best);
  return G;
}

// ---- rooms ----
export function roomValue(G, i) {
  const c = G.roomCache.get(i); if (c && G.tick - c.t < 300) return c.v; const q = [i], s = new Set(q); let v = 0, big = false; const bs = new Set();
  while (q.length) { const k = q.pop(); if (s.size > 160) { big = true; break; } if (G.flag[k] & F.ENGRAVED) v += 10; else if (G.flag[k] & F.SMOOTH) v += 2; const b = G.buildings.get(G.bAt[k]); if (b && b.built) { if (b.type === 'door' || b.type === 'gate') continue; if (!bs.has(b.id)) { bs.add(b.id); v += Math.min(120, b.v || 1); } } if (G.tile[k] === T.STAIR || G.tile[k] === T.RAMP) continue; for (const j of near4(k)) if (!s.has(j)) { if (G.tile[j] === T.WALL) { if (G.flag[j] & F.ENGRAVED) v += 6; else if (G.flag[j] & F.SMOOTH) v += 1; s.add(j); } else { s.add(j); q.push(j); } } }
  if (big || (G.flag[i] & F.OUTSIDE)) v = Math.min(v, 20) * .3; v = Math.round(v); G.roomCache.set(i, { t: G.tick, v }); return v;
}
export const wealth = G => { let v = 0; for (const it of G.items.values()) v += itemValue(it); for (const b of G.buildings.values()) if (b.built) v += b.v || 1; return Math.round(v + G.stats.dug * .5); };

// ---- main tick ----
export function tick(G) {
  if (G.over) return; G.tick++; const t = G.tick;
  if (t % 3 === 0) fluidTick(G);
  if (t % 20 === 0) { J.computeLoose(G); if (G.shoreDirty) { G.shoreDirty = false; const s = []; for (let i = L; i < N; i++) if (G.walk[i] === 1 && G.seen[i] && G.water[i] < 2 && near4(i).some(j => (G.water[j] >= 4) || (G.tile[j] === T.AIR && G.water[j - L] >= 4))) s.push(i); G.shore = s; } }
  if (t % 10 === 0) for (const [i, f] of G.farm) { if (!f.crop) continue; if (G.water[i] > 3) { f.crop = null; continue; } if (!f.ripe) { f.g += 10; if (f.g > CROPS[f.crop].days * TPD) f.ripe = true; } }
  if (G.fx.length && t % 4 === 0) G.fx = G.fx.filter(f => t - f.t < f.life);
  if (G.units.some(u => u.gone)) { for (const u of G.units) if (u.gone) G.unitById.delete(u.id); G.units = G.units.filter(u => !u.gone); }
  const foes = G.foes = G.units.filter(u => hostile(u) && G.seen[u.i]);
  for (const u of G.units.slice()) { if (u.gone) continue; if (u.cd > 0) u.cd--; physics(G, u); if (u.gone) continue; if (u.k === 'mole' && !u.berserk) moleTick(G, u, foes); else if (hostile(u)) foeTick(G, u); else if (u.k === 'trader') traderTick(G, u); else wildTick(G, u); }
  if (t % 100 === 0) slow(G); if (t % TPD === 0) newDay(G);
  if (!moles(G).length) { G.over = true; C.chronicle(G, `${G.name} fell silent. ${G.stats.dug} tiles had been dug.`); say(G, `${G.name} has fallen silent. No moles remain.`, 2); }
}
function physics(G, u) {
  const i = u.i, t = G.tile[i];
  if (t === T.AIR) { let n = 0, k = i; while (k >= L && G.tile[k] === T.AIR) { k -= L; n++; } u.i = u.from = k; u.path = null; if (UNITS[u.k].thief) return; if (G.water[k] < 3) hurt(G, u, n * 7 - 3, 'fell to their death'); return; }
  if (t === T.EMBER) return die(G, u, 'was lost to the emberflow'); if (t === T.WALL) { const o = near8(i).find(j => G.walk[j] === 1); if (o) u.i = u.from = o; return; }
  if (G.water[i] >= 6 && G.tick % 10 === 0 && !UNITS[u.k].boss) { hurt(G, u, 3, 'drowned'); if (u.gone) return; const o = near8(i).find(j => G.walk[j] === 1); if (o) { u.i = u.from = o; u.path = null; } }
  if (u.bleed > 0 && G.tick % 20 === 0) { u.bleed = Math.max(0, u.bleed - .035); hurt(G, u, u.bleed * .9, 'bled to death'); }
}

// ---- moles ----
function moleTick(G, u, foes) {
  const t = G.tick; u.hu += .065; u.th2 += .08; u.ti += .05;
  if (u.hu > 170) { if (t % 50 === 0) hurt(G, u, 1.5, 'starved to death'); if (u.gone) return; } if (u.th2 > 150) { if (t % 40 === 0) hurt(G, u, 2, 'died of thirst'); if (u.gone) return; }
  if (t % 60 === u.id % 60) { u.th = u.th.filter(o => o.e > t); if (u.hu > 100) think(G, u, 'hungry', 'is starving', -20, .3); if (u.th2 > 100) think(G, u, 'thirsty', 'is parched', -20, .3); let m = 55 + (u.tr.includes('cheerful') ? 8 : 0) - (u.tr.includes('gloomy') ? 8 : 0) + (u.tr.includes('easily pleased') ? 5 : 0); for (const o of u.th) m += o.v; m = Math.max(0, Math.min(100, m)); u.mood += (m - u.mood) * .12; if (u.hp < UNITS.mole.hp && u.hu < 100) u.hp = Math.min(UNITS.mole.hp, u.hp + (u.asleep ? .8 : .25)); if (rnd(G.rng) < .02 && u.wo.length) u.wo.shift(); if (u.mood < 10 && t > (u.calm || 0) && rnd(G.rng) < .02 && !u.hum) { u.calm = t + TPD * 4; tantrum(G, u); } }
  const j = u.job;
  // danger
  if (foes.length && t % 4 === u.id % 4) {
    let f = null, fd = 99; for (const o of foes) { if (o.gone || o === u) continue; const d = dist(u.i, o.i); if (d < fd) { fd = d; f = o; } }
    if (f && (u.warden || fd <= 1) && fd < (u.warden ? (G.alarm || G.station >= 0 ? 60 : 30) : 2) && !(u.th2 > 120)) { if (!j || j.type !== 'fight') { release(G, u); u.job = { type: 'fight', items: [], who: f.id }; } }
    else if (f && fd < 7 && !u.warden && (!j || j.type !== 'flee') && !u.tr.includes('brave')) { release(G, u); u.job = { type: 'flee', items: [], from: f.i, end: t + 40 }; think(G, u, 'scare', `was frightened by ${f.name}`, -5, 1); }
  }
  if (u.job && u.job.type === 'fight') return fight(G, u);
  if (u.job && u.job.type === 'flee') { if (t > u.job.end) { release(G, u); return; } if (u.cd <= 0) { let b = u.i, bd = dist(u.i, u.job.from); for (const k of near8(u.i)) if (G.walk[k] === 1) { const d = dist(k, u.job.from) + rnd(G.rng) * .8; if (d > bd) { bd = d; b = k; } } if (b !== u.i) C.step(G, u, b); } return; }
  if (u.job && u.job.type === 'sleep') { const r = J.go(G, u, [u.job.at]); if (r < 0) return release(G, u); if (r) { u.asleep = true; u.ti -= .4; if (u.ti <= 0 || (u.ti < 40 && (u.hu > 105 || u.th2 > 105))) { u.asleep = false; u.tended = 0; const b = G.buildings.get(G.bAt[u.i]); if (b && b.type === 'bed') { const v = roomValue(G, u.i); think(G, u, 'sleep', v > 80 ? 'slept like royalty' : v > 25 ? 'slept in a cosy room' : 'slept in a bed', v > 80 ? 14 : v > 25 ? 9 : 4, 3); } else think(G, u, 'sleep', (G.flag[u.i] & F.OUTSIDE) ? 'slept out in the open' : 'slept on the cold floor', (G.flag[u.i] & F.OUTSIDE) ? -9 : -6, 2); release(G, u); } } return; }
  if (u.job) { const busy = ['make', 'relic', 'build'].includes(u.job.type) && u.job.f >= u.job.items.length; if (!busy && u.th2 > 95 && !['drink', 'eat'].includes(u.job.type) && need(G, u)) return; if (u.job) J.runJob(G, u); return; }
  if (u.cd > 0) return; if (need(G, u)) return;
  if (u.hum && humTick(G, u)) return;
  if (u.warden) { if (t % 6 === u.id % 6 && equip(G, u)) return; if (G.station >= 0) { if (dist(u.i, G.station) > 3) { const s = [G.station, ...near8(G.station)].filter(i => G.walk[i] === 1); if (s.length) { const r = J.go(G, u, s); if (r >= 0) return; } } return wander(G, u, .03); } if (t % 8 === u.id % 8 && rnd(G.rng) < .3) { const d = [...G.buildings.values()].find(b => b.type === 'dummy' && b.built && !b.w && comps(G)[b.tiles[0]] === comps(G)[u.i]); if (d) { d.w = u.id; J.assign(G, u, { type: 'train', b: d.id, at: d.tiles[0] }); return; } } }
  else if (t % 30 === u.id % 30 && dress(G, u)) return;
  if (t % 6 === u.id % 6 && t >= (u.lazy || 0)) { if (J.findWork(G, u)) return; u.lazy = t + 12; u.idle = 1; }
  idle(G, u);
}
function need(G, u) {
  if (G.tick < (u.nx || 0)) return false; const c = comps(G);
  if (u.th2 > 55) { release(G, u); let best = null, bs = 1e9; for (const it of G.items.values()) if (it.t === 'drink' && J.free(it) && c[it.i] === c[u.i]) { const d = dist(u.i, it.i) - it.q * 3 + (it.drink === u.last ? 6 : 0); if (d < bs) { bs = d; best = it; } } if (best) { J.assign(G, u, { type: 'drink', at: best.i }, [best]); return true; } if (u.th2 > 70) { const s = J.shoreFor(G, u); if (s >= 0) { J.assign(G, u, { type: 'drink', at: s }); return true; } } }
  if (u.hu > 60) { let best = null, bs = 1e9; for (const it of G.items.values()) { const e = ITEMS[it.t].eat; if (!e || it.m === M.silkroot || !J.free(it) || c[it.i] !== c[u.i]) continue; const d = dist(u.i, it.i) + (e === 'meal' ? -it.q * 4 : 40); if (d < bs) { bs = d; best = it; } } if (best) { release(G, u); let at = best.i, sd = 40; for (const b of G.buildings.values()) if (b.type === 'chair' && b.built && c[b.tiles[0]] === c[u.i] && near4(b.tiles[0]).some(k => { const q = G.buildings.get(G.bAt[k]); return q && q.type === 'table' && q.built; }) && !G.units.some(o => o !== u && !o.gone && o.job && o.job.at === b.tiles[0])) { const d = dist(best.i, b.tiles[0]); if (d < sd) { sd = d; at = b.tiles[0]; } } J.assign(G, u, { type: 'eat', at }, [best]); return true; } }
  if (u.ti > 75 || (u.hp < 18 && u.wo.length && u.ti > 5)) { release(G, u); let bed = G.buildings.get(u.bed); if (!bed || !bed.built || c[bed.tiles[0]] !== c[u.i]) { u.bed = 0; bed = null; const own = new Set(G.units.map(o => o.bed)); let bd = 1e9; for (const b of G.buildings.values()) if (b.type === 'bed' && b.built && !b.undo && !own.has(b.id) && c[b.tiles[0]] === c[u.i]) { const d = dist(u.i, b.tiles[0]) - Math.min(20, roomValue(G, b.tiles[0]) / 5); if (d < bd) { bd = d; bed = b; } } if (bed) u.bed = bed.id; } if (bed || u.ti > 92 || u.hp < 18) { u.job = { type: 'sleep', items: [], at: bed ? bed.tiles[0] : u.i }; return true; } }
  u.nx = G.tick + 15; return false;
}
function wander(G, u, p) { if (u.cd > 0 || rnd(G.rng) > p) return; const o = near8(u.i).filter(j => G.walk[j] === 1 && G.comp[j] === G.comp[u.i]); if (o.length) { C.step(G, u, pick(G.rng, o)); u.cd += 3; u.dur = u.cd; } }
function idle(G, u) {
  const R = G.rng, z = G.zones.find(z => z.type === 'hall'), home = z ? z.tiles[(u.id * 7 + ((G.tick / 400) | 0)) % z.tiles.length] : G.alarm ? -1 : G.start;
  if (home >= 0 && dist(u.i, home) > (z ? 1 : 6) && comps(G)[home] === G.comp[u.i]) { if (u.path || rnd(R) < .06) J.go(G, u, [home]); return; } u.path = null; wander(G, u, .035);
  if (rnd(R) < .004) { const o = G.units.find(o => o !== u && o.k === 'mole' && !o.gone && !o.asleep && dist(o.i, u.i) <= 3); if (o) { train(G, u, 'social', 5); if (!u.fr.includes(o.id) && u.fr.length < 6 && rnd(R) < .3) { u.fr.push(o.id); if (!o.fr.includes(u.id)) o.fr.push(u.id); think(G, u, 'friend', `made friends with ${o.name}`, 10, 6); } else think(G, u, 'chat', `had a natter with ${o.name.split(' ')[0]}`, 4, 1.5); C.fx(G, u.i, '…', '#fff', 14); } }
  if (rnd(R) < .01) { const b = near8(u.i).map(k => G.buildings.get(G.bAt[k])).find(b => b && b.built && b.type === 'statue'); if (b) think(G, u, 'art', 'admired a statue', 4 + Math.min(8, (b.q || 0) * 2), 2); if ((G.flag[u.i] & F.ENGRAVED)) think(G, u, 'eng', 'admired an engraving', 5, 2); }
}
function wearFrom(G, u, slot, types, score) { const cur = G.items.get(u.eq[slot]), cs = cur ? score(cur) : 0, c = comps(G); let b = null, bs = cs + .3; for (const it of G.items.values()) if (types.includes(it.t) && J.free(it) && c[it.i] === c[u.i]) { const s = score(it); if (s > bs) { bs = s; b = it; } } if (!b) return false; u.job = { type: 'wear', items: [], slot, it: b.id, at: b.i }; b.res = u.id; u.job.items = [b.id]; u.job.f = 1; return true; }
const gs = it => (MATS[it.m].dmg || .8) * (1 + (it.q || 0) * .12);
function doWear(G, u) { const j = u.job, it = G.items.get(j.it); if (!it || it.i < 0) return release(G, u); const r = J.go(G, u, [it.i]); if (r < 0) return release(G, u); if (r) { const o = G.items.get(u.eq[j.slot]); if (o) { o.held = 0; o.res = 0; moveItem(G, o, u.i); } moveItem(G, it, -1); it.res = u.id; it.held = u.id; u.eq[j.slot] = it.id; u.job = null; if (j.slot === 'tunic') think(G, u, 'tunic', 'has a smart new waistcoat', 6, 10); } }
function equip(G, u) { return wearFrom(G, u, 'weapon', ['spear', 'maul'], gs) || wearFrom(G, u, 'mail', ['mail'], gs) || wearFrom(G, u, 'helm', ['helm'], gs) || wearFrom(G, u, 'shield', ['shield'], gs); }
function dress(G, u) { return !u.eq.tunic && wearFrom(G, u, 'tunic', ['tunic'], () => 1); }
export function unequip(G, u) { for (const s of ['weapon', 'mail', 'helm', 'shield']) { const it = G.items.get(u.eq[s]); if (it) { it.held = 0; it.res = 0; moveItem(G, it, u.i); } delete u.eq[s]; } }
function fight(G, u) {
  const f = G.unitById.get(u.job.who); if (!f || f.gone || !hostile(f)) return release(G, u); const d = dist(u.i, f.i);
  if (d <= 1) { u.path = null; if (u.cd <= 0) attack(G, u, f); return; } if (u.cd > 0) return; if (d > 70 || (!u.warden && d > 3)) return release(G, u);
  if (G.tick % 8 === 0) u.path = null; const g = [f.i, ...near8(f.i)].filter(i => G.walk[i] === 1); if (!g.length || J.go(G, u, g) < 0) release(G, u);
}
function tantrum(G, u) { if (rnd(G.rng) < .1) { u.berserk = G.tick + TPD * .4; release(G, u); say(G, `${u.name} has gone wild with despair and is attacking everyone!`, 2, u.i); } else { say(G, `${u.name} is throwing a tantrum!`, 1, u.i); const b = [...G.buildings.values()].filter(b => b.built && BUILD[b.type].grp === 'Furniture' && dist(b.tiles[0], u.i) < 20); if (b.length) { const x = pick(G.rng, b); J.removeBuilding(G, x, false); say(G, `${u.name} smashed a ${BUILD[x.type].n.toLowerCase()}.`, 0, u.i); } think(G, u, 'vent', 'vented their feelings', 25, 5); } }

// ---- the Hum: a mole is seized by inspiration ----
const HUMS = [['carpenter', 'carpentry', [['log']]], ['mason', 'stone', [['boulder']]], ['crafter', 'craft', [['boulder']]], ['smithy', 'smith', [['bar']]], ['loom', 'weave', [['cloth']]]];
const EXTRA = [['gem'], ['bone'], ['cloth'], ['bar'], ['log'], ['boulder'], ['hide'], ['cutgem']];
export function startHum(G, u) {
  const h = HUMS.slice().sort((a, b) => (u.sk[b[1]] || 0) - (u.sk[a[1]] || 0) + (rnd(G.rng) - .5) * 100)[0], needs = [...h[2]]; const n = 1 + ri(G.rng, 0, Math.min(3, year(G) + 1)); for (let k = 0; k < n; k++) needs.push(pick(G.rng, year(G) ? EXTRA : [['log'], ['boulder'], ['bone'], ['cloth']]));
  u.hum = { shop: h[0], lab: h[1], needs, end: G.tick + TPD * 9 }; release(G, u); say(G, `${u.name} has gone quiet and hears the Hum of the deep stone. They need a ${BUILD[h[0]].n.toLowerCase()}.`, 2, u.i);
}
function humTick(G, u) {
  const h = u.hum; if (G.tick > h.end) { u.hum = null; const b = [...G.buildings.values()].find(b => b.hum === u.id); if (b) b.hum = 0; if (rnd(G.rng) < .4) { u.berserk = G.tick + TPD * 2; say(G, `${u.name} could not answer the Hum, and something in them has snapped!`, 2, u.i); } else { say(G, `The Hum has left ${u.name} hollow and grieving.`, 2, u.i); think(G, u, 'hollow', 'lost the Hum, and part of themselves', -45, 14); } return true; }
  let b = [...G.buildings.values()].find(b => b.hum === u.id); if (!b) { b = [...G.buildings.values()].find(b => b.type === h.shop && b.built && !b.w && !b.hum && !b.undo && comps(G)[b.tiles[4]] === comps(G)[u.i]); if (!b) { h.lack = 'a ' + BUILD[h.shop].n.toLowerCase(); wander(G, u, .05); return true; } b.hum = u.id; say(G, `${u.name} has claimed the ${BUILD[h.shop].n.toLowerCase()}.`, 1, b.tiles[4]); }
  if (G.tick % 20 === 0) { const got = [], ids = []; let miss = null; for (const n of h.needs) { const it = J.findItem(G, u, it => J.matches(n, it), ids); if (!it) { miss = n[0]; break; } got.push(it); ids.push(it.id); } if (!miss) { h.lack = null; b.w = u.id; J.assign(G, u, { type: 'relic', b: b.id, at: b.tiles[4], lab: h.lab }, got); return true; } if (h.lack !== miss) { h.lack = miss; say(G, `${u.name} mutters: “${{ gem: 'rough stones that glitter…', bone: 'bones… clean bones…', cloth: 'something woven…', bar: 'bright metal…', log: 'the heart of a tree…', boulder: 'good honest rock…', hide: 'a tanned skin…', cutgem: 'gems, cut and shining…' }[miss] || miss}”`, 1, u.i); } }
  if (dist(u.i, b.tiles[4]) > 1) J.go(G, u, [b.tiles[4]]); return true;
}

// ---- wild things ----
function spawnWild(G, cave) {
  const R = G.rng, k = cave ? pick(R, ['blindnewt', 'blindnewt', 'cavecrab', 'gloomspider']) : pick(R, G.biome === 'forest' || G.biome === 'pine' ? ['deer', 'deer', 'rabbit', 'boar', 'fox'] : ['rabbit', 'rabbit', 'pheasant', 'deer', 'fox']);
  for (let t = 0; t < 60; t++) { let i; if (cave) { i = ri(R, 1, W - 2) + ri(R, 1, H - 2) * W + pick(R, [7, 7, 3]) * L; if (G.walk[i] !== 1 || !(G.flag[i] & F.MUD) || moles(G).some(m => dist(m.i, i) < 15)) continue; } else { i = edge(G); if (i < 0) continue; } return addUnit(G, k, i, { name: 'a ' + UNITS[k].n }); }
}
export function edge(G) { const R = G.rng, c = comps(G)[G.start]; for (let t = 0; t < 80; t++) { const s = ri(R, 0, 3), x = s === 0 ? 0 : s === 1 ? W - 1 : ri(R, 0, W - 1), y = s === 2 ? 0 : s === 3 ? H - 1 : ri(R, 0, H - 1), i = x + y * W + G.surf[x + y * W] * L; if (G.walk[i] === 1 && G.comp[i] === c && !G.water[i]) return i; } return -1; }
function wildTick(G, u) {
  if (u.cd > 0) return; const d = UNITS[u.k], R = G.rng;
  if (d.pred && G.tick % 5 === 0) { const p = G.units.find(p => !p.gone && (UNITS[p.k].prey || (p.k === 'mole' && !p.warden && p.hp < 25)) && dist(p.i, u.i) <= 1); if (p) return attack(G, u, p); }
  if (u.scare > G.tick || (u.hp < d.hp && d.prey)) { const m = moles(G).filter(m => dist(m.i, u.i) < 12)[0]; if (m) { let b = -1, bd = -1; for (const j of near8(u.i)) if (G.walk[j] === 1) { const q = dist(j, m.i) + rnd(R); if (q > bd) { bd = q; b = j; } } if (b >= 0) C.step(G, u, b); return; } }
  if (u.hp < d.hp && !d.prey && !d.pred) { const m = moles(G).find(m => dist(m.i, u.i) <= 1); if (m) return attack(G, u, m); }
  wander(G, u, .04);
}
const doorNear = (G, u) => near8(u.i).map(j => G.buildings.get(G.bAt[j])).find(b => b && b.built && b.type === 'door' && b.locked);
function leave(G, u) { if (u.exit === undefined) u.exit = edge(G); if (u.exit < 0 || u.i === u.exit) { u.gone = true; if (u.loot) { const it = G.items.get(u.loot); if (it) { say(G, `${u.name} escaped with ${itemName(it)}!`, 2); if (it.t === 'relic') C.chronicle(G, `${it.name} was stolen from ${G.name}.`); delItem(G, it); } } for (const s in u.eq) { const it = G.items.get(u.eq[s]); if (it) delItem(G, it); } return; } if (J.go(G, u, [u.exit], 1) < 0) { u.exit = undefined; u.stuck = (u.stuck || 0) + 1; if (u.stuck > 200) u.gone = true; } }
function foeTick(G, u) {
  const d = UNITS[u.k], R = G.rng; if (u.berserk && G.tick > u.berserk) { u.berserk = 0; think(G, u, 'vent', 'came back to their senses', 20, 5); return; }
  if (u.cd > 0) return;
  if (d.thief) { if (u.loot || u.hp < d.hp) return leave(G, u); if (!u.tgt || !G.items.get(u.tgt) || G.items.get(u.tgt).i < 0) { const c = comps(G); let b = null, bv = 5; for (const it of G.items.values()) if (J.free(it) && c[it.i] === c[u.i] && !['stone', 'wood', 'refuse'].includes(ITEMS[it.t].cat)) { const v = itemValue(it) * (.6 + rnd(R)); if (v > bv) { bv = v; b = it; } } if (!b) return leave(G, u); u.tgt = b.id; } const it = G.items.get(u.tgt), r = J.go(G, u, [it.i]); if (r < 0) return leave(G, u); if (r) { moveItem(G, it, -1); it.res = u.id; u.loot = it.id; say(G, `${u.name} has snatched ${itemName(it)}! Stop, thief!`, 1, u.i); } return trapCheck(G, u); }
  if (u.until && G.tick > u.until) return leave(G, u); trapCheck(G, u); if (u.gone) return;
  let best = null, bd = 1e9; for (const m of G.units) if (!m.gone && m !== u && (m.k === 'mole' || m.k === 'trader' || (u.berserk && m.k !== 'mole' && hostile(m))) ) { const q = dist(u.i, m.i) + (u.last === m.id ? -2 : 0); if (q < bd) { bd = q; best = m; } }
  if (!best) return wander(G, u, .1); if (bd <= 1) { u.path = null; u.last = best.id; return attack(G, u, best); }
  if (d.cave && bd > 14) return wander(G, u, .05);
  const door = doorNear(G, u); if (door && (u.path || u.angry)) { door.hp = (door.hp ?? 60) - d.dmg; u.cd = 10; C.fx(G, door.tiles[0], '!', '#ffcc40', 6); C.sound(G, 'hit'); if (door.hp <= 0) { say(G, `${u.name} has battered down a door!`, 2, u.i); J.removeBuilding(G, door, false); } return; }
  if (u.wait > G.tick) return wander(G, u, .06); if (G.tick % 15 === u.id % 15) u.path = null;
  if (!u.path || !u.path.length) { u.path = findPath(G, u.i, [best.i], 2, 60000); if (!u.path) { u.wait = G.tick + 60; return; } u.pt = best.i; }
  if (u.path.length && G.walk[u.path[0]] === 1) C.step(G, u, u.path.shift()); else if (u.path.length && G.walk[u.path[0]] === 2) u.angry = 1; else u.path = null;
}
function trapCheck(G, u) { const b = G.buildings.get(G.bAt[u.i]); if (b && b.type === 'trap' && b.built && !b.sprung && u.trapped !== b.id) { u.trapped = b.id; b.sprung = true; addItem(G, 'boulder', b.used ? b.used[1].m : M.granite, u.i); C.fx(G, u.i, '●', '#ccc', 12); C.sound(G, 'hit'); say(G, `A deadfall crashes down on ${u.name}!`, 0, u.i); hurt(G, u, 24 + rnd(G.rng) * 28, 'was crushed by a deadfall'); } }
export function deep(G, i) { G.hearts++; if (G.hearts === 1) { say(G, 'Heartsilver! It sings under the claw. The old tales say: never take too much.', 2, i); C.chronicle(G, `${G.name} struck heartsilver.`); } if (G.hearts === 6 || (G.hearts > 6 && G.hearts % 9 === 0)) { const s = near8(i).filter(j => G.walk[j]); for (let k = 0; k < 3 + (G.hearts > 6 ? 2 : 0); k++) addUnit(G, 'unlit', s.length ? pick(G.rng, s) : i, { name: 'an unlit one', unlit: 1 }); say(G, 'The lanterns go out. Something unlit pours from the broken vein!', 2, i); C.chronicle(G, `The unlit were loosed beneath ${G.name}.`); } }

// ---- visitors ----
function traderTick(G, u) { const c = G.caravan; if (u.cd > 0) return; const foe = G.foes.find(f => !f.gone && dist(f.i, u.i) <= 1); if (foe) return attack(G, u, foe); if (!c || c.leaving) return leave(G, u); const p = G.buildings.get(c.post); if (!p) { c.leaving = true; return; } if (dist(u.i, p.tiles[4]) > 2) { if (J.go(G, u, p.tiles) < 0) wander(G, u, .1); } else { if (!c.here) { c.here = true; say(G, `${c.name} has unpacked at the trading post.`, 1, u.i); } wander(G, u, .01); } }
export function makeCaravan(G) {
  const R = G.rng, civs = G.site.traders.filter(t => G.world.civs[t.civ].alive); if (!civs.length) { say(G, 'No caravans travel this way. The roads are silent.'); return; } const cv = G.world.civs[pick(R, civs).civ], P = PEOPLES[cv.p], post = [...G.buildings.values()].find(b => b.type === 'post' && b.built), e = edge(G);
  if (!post || e < 0) { say(G, `Traders from ${cv.n} passed by, but found no trading post.`, 1); return; }
  const g = [], add = (t, m, n, o = {}) => { for (let k = 0; k < n; k++) g.push({ id: 'g' + g.length, t, m: M[m] || 0, n: 1, q: 0, ...o }); }, W1 = Math.min(3, 1 + year(G));
  add('drink', 'gloomcap', ri(R, 2, 4), { n: 10, drink: cv.p === 'toad' ? 'bog brandy' : cv.p === 'vole' ? 'reed gin' : 'cider', bm: M.oak }); add('meal', 'nothing', ri(R, 1, 4), { n: 8, q: 1 }); add('log', 'oak', ri(R, 2, 8)); add('cloth', 'silk', ri(R, 1, 5)); add('hide', 'hide', ri(R, 1, 3)); add('barrel', 'pine', ri(R, 1, 3)); for (const c of ['gloomcap', 'barrowcorn', 'silkroot', 'emberbeet']) add('seed', c, 1, { n: 4 });
  for (const m of ['copper', 'tin', 'iron', 'bronze']) add('bar', m, ri(R, 0, 2 + W1)); add('bar', 'steel', ri(R, 0, W1)); add('charcoal', 'nothing', ri(R, 1, 4)); if (cv.p === 'hedgehog') { add('spear', 'iron', ri(R, 0, 2), { q: 1 }); add('mail', 'iron', ri(R, 0, 1), { q: 1 }); } if (cv.p === 'toad') { add('gem', pick(R, ['moonstone', 'amethyst', 'garnet']), 2); add('trinket', 'gold', 1, { q: 3 }); } add('bone', 'bone', 2);
  G.caravan = { civ: cv.id, name: cv.n[0].toUpperCase() + cv.n.slice(1), post: post.id, goods: g, leave: G.tick + TPD * 2.2, here: false, leaving: false, mood: 1 }; for (let k = 0; k < 3; k++) addUnit(G, 'trader', e, { name: `a ${P.n.replace(/s$/, '')} ${k ? 'porter' : 'trader'}`, col: P.c, peo: cv.p }); say(G, `A caravan from ${cv.n} has arrived!`, 2, e);
}
export function trade(G, sell, buy) { // ids of own items, ids of goods
  const c = G.caravan, s = sell.map(id => G.items.get(id)).filter(it => it && J.free(it)), b = buy.map(id => c.goods.find(g => g.id === id)).filter(Boolean); const vs = s.reduce((a, i) => a + itemValue(i), 0), vb = b.reduce((a, i) => a + Math.ceil(itemValue(i) * 1.25), 0);
  if (vs < vb) return { ok: false, vs, vb }; const p = G.buildings.get(c.post); for (const it of s) delItem(G, it); for (const g of b) { const { id, ...o } = g; addItem(G, g.t, g.m, p.tiles[ri(G.rng, 0, 8)], { ...o, id: G.nid++ }); c.goods.splice(c.goods.indexOf(g), 1); }
  G.stats.trades += vs; G.soldRelic = s.some(i => i.t === 'relic'); return { ok: true, vs, vb };
}
export const priceOf = g => Math.ceil(itemValue(g) * 1.25);

function raid(G) {
  const R = G.rng, y = year(G), foe = G.site.foe && G.world.civs[G.site.foe.civ], w = wealth(G); const n = Math.min(22, Math.round(2 + y * 1.6 + w / 6000 + (G.site.risk || 1))), e = edge(G); if (e < 0) return;
  const cap = foe && foe.leader !== null ? G.world.figs[foe.leader].n : 'Captain Redtooth'; const until = G.tick + TPD * 4;
  for (let k = 0; k < n; k++) { const kk = k === 0 && y > 0 ? 'stoat' : y > 1 && k % 6 === 5 ? 'badger' : 'weasel', u = addUnit(G, kk, e, { until, lvl: Math.min(5, y + (rnd(R) < .3 ? 1 : 0)), name: kk === 'stoat' ? `a stoat captain sworn to ${cap}` : 'a ' + UNITS[kk].n }); if (kk !== 'badger') { const it = addItem(G, pick(R, ['spear', 'maul']), y > 2 ? 'iron' : y ? 'bronze' : 'copper', -1); it.res = it.held = u.id; it.i = -1; u.eq.weapon = it.id; } }
  G.raid = { n, k0: G.stats.deaths }; G.stats.raids = (G.stats.raids || 0) + 1; say(G, `${n} raiders from ${foe ? foe.n : 'the wilds'} are upon us! To arms!`, 2, e); C.chronicle(G, `${foe ? `{c${foe.id}}` : 'Raiders'} attacked ${G.name} with ${n} warriors.`);
}
function dread(G) { const e = edge(G); if (e < 0) return; let b = G.world.beasts.filter(b => b.alive).sort((a, q) => (q.id === G.site.beast) - (a.id === G.site.beast))[0]; if (!b) { b = makeBeast(G.rng); b.id = G.world.beasts.length; G.world.beasts.push(b); } addUnit(G, 'dread', e, { name: b.n, beast: b.id, desc: b.desc }); say(G, `${b.n} has come! ${b.desc}`, 2, e); C.chronicle(G, `{b${b.id}} came to ${G.name}.`); }
export function migrants(G, n) { const e = edge(G); if (e < 0) return; for (let k = 0; k < n; k++) { const u = addMole(G, e); u.sk[pick(G.rng, Object.keys(LABORS))] = ri(G.rng, 100, 900); if (rnd(G.rng) < .3) u.sk.fight = ri(G.rng, 40, 400); u.mood = 60; } G.stats.migrants += n; say(G, `${n} migrant${n > 1 ? 's have' : ' has'} arrived, looking for a home.`, 2, e); }

// ---- slower clocks ----
function slow(G) {
  const R = G.rng, ms = moles(G);
  for (const it of [...G.items.values()]) if (it.t === 'corpse' && it.i >= 0) { const a = G.tick - it.dt; if (it.mole) { if (a > TPD * 2) for (const m of ms) think(G, m, 'unburied', 'is troubled by the unburied dead', -7, 1); } else if (a > TPD * 3) { const i = it.i; delItem(G, it); if (UNITS[it.kind].meat) addItem(G, 'bone', 'bone', i); } else if (a > TPD * 1.5 && !(G.flag[it.i] & F.OUTSIDE)) for (const m of ms) if (dist(m.i, it.i) < 5) think(G, m, 'stench', 'was sickened by a foul stench', -6, .5); }
  if (rnd(R) < .3 && G.units.filter(u => UNITS[u.k].wild && !UNITS[u.k].cave).length < 7) spawnWild(G); if (rnd(R) < .15 && G.units.filter(u => UNITS[u.k].cave).length < 8) spawnWild(G, true);
  for (let k = 0; k < 6; k++) { const x = ri(R, 1, W - 2), y = ri(R, 1, H - 2), i = x + y * W + G.surf[x + y * W] * L; if (G.tile[i] === T.FLOOR && (G.flag[i] & F.GRASS) && !G.bAt[i] && !G.zAt[i] && season(G) < 2 && !G.itemsAt.has(i) && !G.units.some(u => u.i === i) && dist(i, G.start) > 4) { const r = rnd(R), B = BIOMES[G.biome]; if (r < B.shrub * 3) C.setTile(G, i, T.SHRUB); else if (r < B.shrub * 3 + B.tree) C.setTile(G, i, T.TREE); } }
  for (const [a] of G.zones.filter(z => z.type === 'farm').map(z => [z])) for (const i of a.tiles) if (!G.farm.has(i)) G.farm.set(i, { crop: null, g: 0, w: 0, wait: 0 });
  const c = G.caravan; if (c) { if (!c.leaving && (G.tick > c.leave)) { c.leaving = true; say(G, `The caravan from ${refName(G.world, 'c' + c.civ)} is packing up to leave.`, 1); } if (!G.units.some(u => u.k === 'trader')) G.caravan = null; }
  if (G.raid) { const r = G.units.filter(u => UNITS[u.k].raider); if (!r.length) G.raid = null; else if (!G.raid.over && (r.length <= G.raid.n * .4 || G.stats.deaths - G.raid.k0 >= 3 + year(G) * 2)) { G.raid.over = 1; for (const u of r) u.until = G.tick; say(G, r.length <= G.raid.n * .4 ? 'The raiders have lost their nerve and are fleeing!' : 'The raiders have had their fill of blood and are withdrawing.', 1); } }
  if (G.mandate && !G.mandate.done) { const m = G.mandate, have = (G.made[m.t] || 0) - m.base; if (have >= m.n) { m.done = true; say(G, `The Elder's request is met. The burrow is proud.`, 1); for (const u of ms) think(G, u, 'mandate', 'is proud the Elder was obeyed', 6, 6); } else if (G.tick > m.end) { m.done = true; const e = G.unitById.get(G.elder); say(G, `The Elder's request was ignored.`, 1); if (e) think(G, e, 'mandate', 'was ignored by everyone', -20, 8); } }
}
function newDay(G) {
  const R = G.rng, d = day(G) % DPS, s = season(G), y = year(G), ms = moles(G); if (!ms.length) return;
  if (d === 0) { say(G, `${SEASONS[s]} has come.${s === 3 ? ' Nothing grows above ground, and no caravans will come.' : ''}`, 1); G.wantSave = true; for (const f of G.farm.values()) { f.wait = 0; if (f.crop && !f.ripe && !CROPS[f.crop].seasons.includes(s)) f.crop = null; } if (s === 0) { const w = wealth(G); C.chronicle(G, `${G.name} counted ${ms.length} moles and ${w} acorns of wealth.`); } }
  if (d === 2 && s < 3 && !(y === 0 && s === 0)) makeCaravan(G);
  if (d === 4 && s < 3 && ms.length < 60 && !G.units.some(u => UNITS[u.k].raider)) { const mood = ms.reduce((a, u) => a + u.mood, 0) / ms.length, n = Math.round((1 + rnd(R) * 3 + Math.min(5, wealth(G) / 3500)) * (mood > 35 ? 1 : .3)); if (n > 0 && G.stats.deaths < ms.length + 6) migrants(G, Math.min(n, 60 - ms.length)); }
  if (G.world.civs.length && G.site.foe) { if (d === 5 && rnd(R) < (y === 0 ? (s === 2 ? .5 : 0) : .3 + G.site.risk * .12)) raid(G); }
  if ((y > 0 || s > 0) && rnd(R) < .07 && wealth(G) > 800) { const e = edge(G); if (e >= 0) { const n = ri(R, 1, 2); for (let k = 0; k < n; k++) addUnit(G, 'magpie', e, { name: 'a magpie thief' }); } }
  if (y >= 2 && d === 6 && rnd(R) < .16 && wealth(G) > 12000 && !G.units.some(u => UNITS[u.k].boss)) dread(G);
  if (ms.length >= 8 && (y > 0 || s > 0) && rnd(R) < .06 && !ms.some(u => u.hum)) { const a = ms.filter(u => !u.relic && !u.berserk); if (a.length) { const u = pick(R, a); u.relic = 1; startHum(G, u); } }
  const e = G.unitById.get(G.elder); if ((!e || e.gone) && ms.length >= 12) { const n = ms.slice().sort((a, b) => (b.sk.social || 0) + b.fr.length * 20 - (a.sk.social || 0) - a.fr.length * 20)[0]; G.elder = n.id; say(G, `${n.name} has been elected Elder of ${G.name}!`, 1, n.i); C.chronicle(G, `${n.name} was elected Elder of ${G.name}.`); }
  if (G.elder && d === 1 && (!G.mandate || G.mandate.done) && rnd(R) < .5 && G.unitById.get(G.elder)) { const t = pick(R, ['statue', 'trinket', 'table', 'chair', 'door', 'bed', 'barrel', 'lantern']), n = ri(R, 1, 3); G.mandate = { t, n, base: G.made[t] || 0, end: G.tick + TPD * 6 }; say(G, `The Elder requests ${n} new ${ITEMS[t].n}${n > 1 ? 's' : ''} within six days.`, 1); }
  for (const u of ms) if (u.bed && rnd(R) < .1) think(G, u, 'home', 'feels at home here', 5, 5);
}
J.EXT.wear = doWear;

// ---- designations and zones ----
export function designate(G, tool, x0, y0, x1, y1, z, depth = 1) {
  let n = 0; for (let k = 0; k < depth; k++) { const zz = z - k; if (zz < 1) break; for (let y = Math.max(0, Math.min(y0, y1)); y <= Math.min(H - 1, Math.max(y0, y1)); y++) for (let x = Math.max(0, Math.min(x0, x1)); x <= Math.min(W - 1, Math.max(x0, x1)); x++) { const i = x + y * W + zz * L; if (one(G, tool, i, k > 0)) n++; } } return n;
}
function one(G, tool, i, blind) {
  const t = G.tile[i], hid = !G.seen[i], m = MATS[G.mat[i]], dig = hid || (t === T.WALL && m.k !== 'bedrock'), put = k => { const o = G.desig.get(i); if (o && o.t === k) return false; if (o && o.w) { const u = G.unitById.get(o.w); if (u) release(G, u); } G.desig.set(i, { t: k, w: 0, fail: 0 }); return true; };
  if (tool === 'cancel') { const o = G.desig.get(i); if (!o) return false; if (o.w) { const u = G.unitById.get(o.w); if (u) release(G, u); } return G.desig.delete(i); }
  if (tool === 'dig') { const o = G.desig.get(i); return dig && !(o && ['stair', 'ramp', 'pit'].includes(o.t)) && put('dig'); } if (tool === 'ramp') return dig && put('ramp');
  if (tool === 'stair') return (dig || ((t === T.FLOOR || t === T.SHRUB || t === T.RAMP) && !G.bAt[i] && G.water[i] < 4 && !(G.flag[i] & F.SOURCE))) && put('stair');
  if (tool === 'pit') return (dig || ((t === T.FLOOR || t === T.SHRUB) && !G.bAt[i] && i >= 2 * L)) && put('pit');
  if (hid) return false; if (tool === 'chop') return (t === T.TREE || t === T.FUNGUS) && put('chop'); if (tool === 'pick') return t === T.SHRUB && put('pick');
  if (tool === 'smooth') { if (![T.WALL, T.FLOOR].includes(t) || !['stone', 'ore', 'gem'].includes(m.k) || (G.flag[i] & F.GRASS)) return false; if (G.flag[i] & F.ENGRAVED) return false; return put(G.flag[i] & F.SMOOTH ? 'engrave' : 'smooth'); }
  return false;
}
export function addZone(G, type, x0, y0, x1, y1, z, opt = {}) {
  const tiles = []; for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) { if (x < 0 || y < 0 || x >= W || y >= H) continue; const i = x + y * W + z * L; if (!G.seen[i] || G.zAt[i] || G.tile[i] !== T.FLOOR && G.tile[i] !== T.SHRUB) continue; if (type !== 'hall' && G.bAt[i]) continue; if (type === 'farm' && !(MATS[G.mat[i]].k === 'soil' || (G.flag[i] & F.MUD))) continue; tiles.push(i); } if (!tiles.length) return null;
  const zn = { id: G.nid++, type, tiles }; if (type === 'stock') { zn.cats = {}; for (const c in CATS) zn.cats[c] = opt.cats ? !!opt.cats[c] : c !== 'refuse' && c !== 'stone'; } if (type === 'farm') { const under = !(G.flag[tiles[0]] & F.OUTSIDE); zn.crop = under ? 'gloomcap' : 'hedgeberry'; for (const i of tiles) { if (G.tile[i] === T.SHRUB) C.setTile(G, i, T.FLOOR); G.farm.set(i, { crop: null, g: 0, w: 0, wait: 0 }); } }
  G.zones.push(zn); for (const i of tiles) G.zAt[i] = zn.id; J.computeLoose(G); return zn;
}
export function delZone(G, z) { for (const i of z.tiles) { G.zAt[i] = 0; G.farm.delete(i); } G.zones.splice(G.zones.indexOf(z), 1); }
export function addOrder(G, b, r, mode, n, mat) { const o = { id: G.nid++, r, mode, n: n || 1, mat: mat || null, wait: 0 }; b.orders.push(o); return o; }
export { J };
