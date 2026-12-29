// The clockwork: starting a settlement and advancing it one tick at a time.
import { W, H, L, N, T, F, M, UNITS, BIOMES, RECIPES, MATS, TPD, DPS, DPY, SEASONS, CROPS } from '../data.js';
import { makeRng, rnd, ri, pick, hypot } from '../rng.js';
import { xpFor } from '../data/skills.js';
import { genSite } from './site.js';
import { dist, near8 } from './path.js';
import { initRuntime, comps, say, addItem, folk, hostile, chronicle, day, season, year, worldYear, hour, fx, delItem, blank } from './core.js';
import { addFolk, addUnit, think } from './units.js';
import { computeLoose } from './jobs.js';
import { folkTick, startHum, libraryDay } from './folk.js';
import { harm, crush, die } from './combat.js';
import { bodyTick } from './body.js';
import { fluidTick } from './fluid.js';
import { machines, signal } from './build.js';
import { stockOf } from './craft.js';
import { builts, countFood } from './match.js';
import * as Foe from './foes.js';
import * as Vis from './visitors.js';
import * as Life from './life.js';
import { squadDay } from './squads.js';
import { feastDay, feastTick } from './feast.js';
import { helpWatch, allyTick } from './bell.js';
import { cryptDay, cryptWatch, shadeTick } from './crypt.js';
import { riddleDay, riddleTick } from './riddle.js';
import { lordDay, siegeWatch } from './warlord.js';
import { tapestryWatch } from './tapestry.js';
import { worksTick } from './works.js';
import { hostTick, hostWatch, tend } from './host.js';
import { fieldTick } from './field.js';
import { GOODS } from './embark.js';
import { stepYear, refName, plain } from '../world/history.js';
import { useWorld } from '../world/dims.js';

const START_TICK = Math.floor(TPD * .3);
export function newGame(world, site, plan, name, extra) {
  const g = genSite(site), w = world;
  useWorld(w);
  const home = w.sites.length, civ = site.home ? site.home.civ : w.civs.findIndex(c => c.p === 'mole');
  w.sites.push({ id: home, n: name, civ, p: 'mole', at: site.i, pop: 0, peak: 7, founded: w.year, kind: 'burrow', ruin: null, feats: [], wealth: 0, player: true });
  w.siteAt[site.i] = home;
  const G = blank({
    id: `g${Date.now().toString(36)}`, name, world: w, site, biome: site.biome, home, y0: w.year, ...g, tick: START_TICK, rng: makeRng(site.seed ^ 777 ^ (w.year * 31)), ...extra,
  });
  initRuntime(G);
  G.start = landing(G);
  const spots = [G.start, ...near8(G.start)].filter(i => G.walk[i] === 1), at = () => pick(G.rng, spots);
  settlers(G, plan, at);
  goods(G, plan, at);
  for (let k = 0; k < 6; k++) Foe.spawnWild(G);
  for (let k = 0; k < 6; k++) Foe.spawnWild(G, 3);
  G.wealth = Life.wealthOf(G);
  chronicle(G, `Seven settlers set out from ${civ >= 0 ? `{c${civ}}` : 'the old country'} and broke ground at {s${home}}.`);
  say(G, `Welcome to ${name}! Your seven settlers have arrived in ${site.region}. Dig a home for them.`, 1, G.start);
  return G;
}
function landing(G) {
  let best = -1, bd = 1e9;
  for (let y = 12; y < H - 12; y++) for (let x = 12; x < W - 12; x++) {
    const i = x + y * W + G.surf[x + y * W] * L;
    if (G.tile[i] !== T.FLOOR || G.water[i] || near8(i).some(j => G.tile[j] !== T.FLOOR || G.water[j])) continue;
    let hill = 0, wet = 0;
    for (let d = 3; d < 13; d += 2) for (const j of [i - d, i + d, i - d * W, i + d * W]) { if (G.tile[j] === T.WALL) hill = 1; if (G.flag[j - L] & F.SOURCE) wet = 1; }
    let flat = 0;
    for (let dy = -6; dy <= 6; dy += 2) for (let dx = -6; dx <= 6; dx += 2) { const j = i + dx + dy * W; if (G.tile[j] === T.FLOOR && !G.water[j]) flat++; }
    const s = hypot(x - W / 2, y - H / 2) - hill * 14 - wet * 5 - flat * .9;
    if (s < bd) { bd = s; best = i; }
  }
  if (best >= 0) return best;
  for (let i = L; i < N; i++) if (G.walk[i] === 1 && G.flag[i] & F.OUTSIDE) return i;
  return -1;
}
function settlers(G, plan, at) {
  const l = plan.crew.map(c => { const u = addFolk(G, at(), { peo: c.peo || 'mole' }); for (const s in c.sk) u.sk[s] = xpFor(c.sk[s]) + 5; if (c.name) u.name = c.name; u.sk.social = 100 + ri(G.rng, 0, 300); return u; });
  const top = s => l.slice().sort((a, b) => (b.sk[s] || 0) - (a.sk[s] || 0))[0].id;
  Object.assign(G.offices, { elder: top('social'), steward: l[3].id, ledger: l[3].id, broker: top('social'), physician: top('diagnose') });
  for (let k = 0; k < 2; k++) { const a = pick(G.rng, l), b = pick(G.rng, l); if (a !== b) { a.rel[b.id] = b.rel[a.id] = 60; a.fr.push(b.id); b.fr.push(a.id); } }
  for (const u of l) { u.lab.chop = u.sk.chop || u.lab.dig ? 1 : 0; for (const s of ['tunic', 'trousers']) { const it = addItem(G, s, 'linen', -1); it.res = it.held = u.id; u.eq[s] = it.id; } }
}
function goods(G, plan, at) {
  const wood = M[pick(G.rng, BIOMES[G.biome].wood)];
  for (const k in plan.goods) {
    const [t, m, n, , o] = GOODS[k], stack = ['drink', 'meal', 'seed', 'bolt', 'cheese', 'fish'].includes(t);
    for (let q = 0; q < plan.goods[k]; q++) for (let c = 0; c < (stack ? 1 : n); c++) addItem(G, t, m === 'wood' ? wood : m, at(), { n: stack ? n : 1, ...(o || {}), ...(t === 'drink' ? { bm: wood } : {}) });
  }
  for (const k in plan.beasts) for (let q = 0; q < plan.beasts[k]; q++) Vis.addBeast(G, k, at(), { fem: q !== 0 });
}

// ---- one tick ----
export function tick(G) {
  if (G.field) { fieldTick(G, unitTick); return; }
  if (G.over) return;
  const t = ++G.tick;
  fluidTick(G);
  machines(G);
  if (t % 20 === 0) { computeLoose(G); if (G.shoreDirty) shores(G); if (G.works.length) worksTick(G); }
  if (t % 10 === 0) { Life.farmTick(G); if (G.deepAt) { const i = G.deepAt; G.deepAt = 0; Foe.heart(G, i); } }
  if (G.fx.length && t % 4 === 0) G.fx = G.fx.filter(f => t - f.t < f.life);
  if (G.shots.length && t % 4 === 0) G.shots = G.shots.filter(s => t - s.t < s.n);
  if (G.units.some(u => u.gone)) { for (const u of G.units) if (u.gone) G.unitById.delete(u.id); G.units = G.units.filter(u => !u.gone); }
  G.foes = G.units.filter(u => hostile(u) && (G.seen[u.i] || u.raid) && !UNITS[u.k].ghost);
  for (const u of G.units.slice()) if (!u.gone) unitTick(G, u, t);
  if (G.feast && t % 20 === 0) feastTick(G);
  if (G.raid && G.raid.lord && t % 10 === 0) siegeWatch(G);
  if ((G.bands.length || G.assault) && t % 10 === 0) hostWatch(G);
  if (t % 100 === 0) slow(G);
  if (t % TPD === Math.floor(TPD * .27)) Foe.moonTurn(G, false);
  if (t % TPD === 0) newDay(G);
  if (!folk(G).some(u => !u.child) && !G.away.length) fall(G);
}
function unitTick(G, u, t) {
  if (u.cd > 0) u.cd--;
  physics(G, u, t);
  if (u.gone) return;
  if (G.field && G.field.mercy) tend(G, u);
  if ((u.wo.length || u.blood < 100) && t % 10 === u.id % 10) { const why = bodyTick(G, u); if (why) { const f = u.foe && G.unitById.get(u.foe); const by = f && G.tick - (u.hitAt || 0) < TPD ? f : null; die(G, u, by ? `${why.replace('an infected wound', 'infection')} after a fight with ${by.name}` : why, by); return; } }
  if (u.numb > 0 && t % 20 === 0) u.numb--;
  if (u.band) hostTick(G, u); else if (u.k === 'mole' && !u.berserk) { folkTick(G, u); if (u.path && u.i !== u.lastI && G.bAt[u.i]) plateStep(G, u); u.lastI = u.i; } else if (hostile(u) || UNITS[u.k].ghost) Foe.foeTick(G, u);
  else if (u.k === 'trader') Vis.traderTick(G, u);
  else if (u.k === 'guest') Vis.guestTick(G, u);
  else if (u.shade) shadeTick(G, u);
  else if (u.k === 'ally') allyTick(G, u);
  else if (u.tamed) Life.beastTick(G, u);
  else Foe.wildTick(G, u);
}
function plateStep(G, u) { const b = G.buildings.get(G.bAt[u.i]); if (b && b.type === 'plate' && b.all && !(b.next > G.tick)) { b.next = G.tick + 60; signal(G, b.ch, b, false); } }
function physics(G, u, t) {
  const i = u.i, tl = G.tile[i], d = UNITS[u.k];
  if (d.ghost) return;
  if (tl === T.AIR && !G.walk[i]) {
    if (d.fly) return;
    let n = 0, k = i;
    while (k >= L && G.tile[k] === T.AIR && !G.walk[k]) { k -= L; n++; }
    u.i = u.from = k; u.path = null;
    if (G.water[k] < 3 && n > 0) harm(G, u, n * 8 - 2, 'fell to their death');
    return;
  }
  if (tl === T.EMBER || G.mag[i] > 0) { if (d.fireproof) return; harm(G, u, 60, 'burned to death in lava', 'heat'); if (!u.gone) die(G, u, 'burned to death in lava'); return; }
  if (tl === T.WALL) { const o = near8(i).find(j => G.walk[j] === 1); if (o !== undefined) u.i = u.from = o; else if (t % 50 === 0) crush(G, u, 20); return; }
  if (G.water[i] >= 6 && t % 10 === 0 && !d.boss && !(u.peo === 'otter')) {
    u.blood -= 7;
    if (u.blood <= 0) { die(G, u, 'drowned'); return; }
    const o = near8(i).find(j => G.walk[j] === 1);
    if (o !== undefined) { u.i = u.from = o; u.path = null; }
  }
  if (u.webbed && u.webbed < t) u.webbed = 0;
}
function shores(G) {
  G.shoreDirty = false;
  const s = [];
  G.wells.clear();
  const w = G.water, wet = j => w[j] >= 3 || (G.tile[j] === T.AIR && w[j - L] >= 3);
  for (let i = G.walk.indexOf(1, L); i >= 0; i = G.walk.indexOf(1, i + 1)) {
    if (!G.seen[i] || w[i] >= 2) continue;
    const x = i % W, y = ((i / W) | 0) % H;
    if ((x + 1 < W && wet(i + 1)) || (x && wet(i - 1)) || (y + 1 < H && wet(i + W)) || (y && wet(i - W))) s.push(i);
  }
  for (const b of builts(G, 'well')) {
    let k = b.tiles[0];
    while (k >= L && G.tile[k] === T.AIR) k -= L;
    if (G.water[k] < 2) { b.dry = 1; continue; }
    b.dry = 0;
    for (const j of near8(b.tiles[0])) if (G.walk[j] === 1) { s.push(j); G.wells.add(j); }
  }
  G.shore = s;
}
// ---- slower clocks ----
function slow(G) {
  const R = G.rng, wild = G.units.filter(u => UNITS[u.k].wild && !u.tamed);
  G.shoreDirty = true;
  Life.decay(G);
  if (rnd(R) < .3 && wild.filter(u => !UNITS[u.k].cave).length < 8) Foe.spawnWild(G);
  if (rnd(R) < .15 && G.units.filter(u => UNITS[u.k].cave).length < 10) Foe.spawnWild(G, 3);
  if (G.caves && rnd(R) < .012) Foe.deepVisitor(G);
  const c = G.caravan;
  if (c) {
    if (!c.leaving && G.tick > c.leave) { c.leaving = true; say(G, `The traders from ${refName(G.world, `c${c.civ}`)} will leave soon. Finish your trades now.`, 1, -1, 'trade'); }
    if (!G.units.some(u => u.k === 'trader')) G.caravan = null;
  }
  if (G.raid) Foe.raidWatch(G);
  cryptWatch(G); helpWatch(G); riddleTick(G); tapestryWatch(G);
  Life.stewardTick(G, RECIPES, stockOf);
  Life.carts(G);
  Vis.missions(G);
  forage(G);
  mill(G);
  dirt(G);
  if (G.weather.k === 'rain' || G.weather.k === 'storm') rain(G);
  if (G.weather.k === 'ash') for (const u of folk(G)) if (G.flag[u.i] & F.OUTSIDE) think(G, u, 'ash', 'got caught in a poisonous mist', -12, 4);
  if (hour(G) < 4 && rnd(R) < .3) Life.bloodNight(G);
}
// When the larder is nearly bare, folk mark the nearest wild plants by themselves.
function forage(G) {
  const ms = folk(G);
  if (!ms.length || G.alarm || G.foes.length || countFood(G) >= ms.length * 1.5) return;
  let left = 6;
  for (const d of G.desig.values()) if (d.t === 'pick') left--;
  if (left <= 0) return;
  const c = comps(G), from = ms[0].i, l = [];
  for (let i = 0; i < N; i++) if (G.tile[i] === T.SHRUB && G.seen[i] && !G.desig.has(i) && near8(i).some(j => c[j] === c[from] && c[j] > 0)) l.push(i);
  if (!l.length) return;
  l.sort((a, b) => dist(a, from) - dist(b, from));
  for (const i of l.slice(0, left)) G.desig.set(i, { t: 'pick', w: 0, fail: 0, p: 0 });
  if (G.tick - (G.foraged || -1e9) > TPD * 7) { G.foraged = G.tick; say(G, 'Food is almost gone. Your moles will gather wild plants, but you need more farm plots or hot meals soon.', 2, l[0]); }
}
function dirt(G) {
  G.dirty = [];
  for (let i = 0; i < N && G.dirty.length < 30; i++) if (G.flag[i] & F.BLOOD) { if (G.flag[i] & F.OUTSIDE) { if (G.weather.wet || rnd(G.rng) < .02) G.flag[i] &= ~F.BLOOD; } else if (G.walk[i] === 1 && G.seen[i]) G.dirty.push(i); }
}
function rain(G) { // rain fills hollows open to the sky
  for (let k = 0; k < 40; k++) { const x = ri(G.rng, 1, W - 2), y = ri(G.rng, 1, H - 2); let i = x + y * W + G.surf[x + y * W] * L; if (G.tile[i] !== T.AIR) continue; while (i >= L && G.tile[i] === T.AIR) i -= L; if (G.water[i] < 5 && G.tile[i] !== T.EMBER) { G.water[i]++; G.active.add(i); } }
}
function mill(G) {
  for (const b of builts(G, 'millstone')) {
    if (!b.on || b.next > G.tick) continue;
    const i = b.tiles[0], it = [...G.items.values()].find(q => q.t === 'crop' && q.i >= 0 && !q.res && dist(q.i, i) < 6 && CROPS[plantName(q)] && CROPS[plantName(q)].mill === 'flour');
    if (!it) continue;
    b.next = G.tick + 200;
    if (it.n > 1) it.n--; else delItem(G, it);
    addItem(G, 'flour', 'flour', near8(i).find(j => G.walk[j] === 1) ?? i, { n: 5 });
    fx(G, i, '∙', '#f0e8d0', 14);
  }
}
function newDay(G) {
  const R = G.rng, d = day(G) % DPS, s = season(G), y = year(G);
  if (day(G) % DPY === 0) turnYear(G);
  const ms = folk(G);
  if (!ms.length) return;
  if (d === 0) newSeason(G, s, ms);
  Life.newWeather(G);
  G.wealth = Life.wealthOf(G);
  Life.healDay(G); Life.officeDay(G); Life.mandateDay(G); Life.lawDay(G); Life.familyDay(G); Life.herdDay(G); Life.landDay(G); Life.guildDay(G); Life.ghostDay(G); cryptDay(G); feastDay(G);
  libraryDay(G); squadDay(G); Vis.askFor(G); Vis.promises(G); Vis.guests(G); riddleDay(G); if (!G.realm) lordDay(G);
  if (d === 2 && s < 3 && !(y === 0 && s === 0)) Vis.makeCaravan(G);
  if (d === 4 && s < 3) newcomers(G, ms, R);
  threats(G, R, d, s, y);
  if (G.alarm && !G.raid && !G.assault && !G.foes.length && !(G.lord && ['march', 'siege'].includes(G.lord.plan))) say(G, 'The alarm is still on, but no enemy is near. Turn it off, so that your moles can work outside again.', 1);
  if (ms.length >= 8 && (y > 0 || s > 0) && rnd(R) < .055 && !ms.some(u => u.hum)) { const a = ms.filter(u => !u.relic && !u.berserk && !u.child && !u.squad); if (a.length) { const u = pick(R, a); u.relic = 1; startHum(G, u); } }
}
function newSeason(G, s, ms) {
  say(G, `${SEASONS[s]} has begun.${s === 3 ? ' Nothing grows above ground, and no traders will visit.' : ''}`, 1);
  G.wantSave = true;
  for (const f of G.farm.values()) { f.wait = 0; if (f.crop && !f.ripe && !CROPS[f.crop].seasons.includes(s)) f.crop = null; }
  if (s === 0) chronicle(G, `{s${G.home}} counted ${ms.length} folk and ${G.wealth} acorns of wealth.`);
  G.redraw = true;
}
function turnYear(G) {
  const w = G.world, n = w.events.length;
  useWorld(w);
  if (G.realm) { w.year = worldYear(G); return; } // in a shared realm the wide world has its own clock
  while (w.year < worldYear(G)) stepYear(w);
  const s = w.sites[G.home], pop = folk(G).length;
  s.wealth = G.wealth; s.peak = Math.max(s.peak, pop); s.folk = pop;
  const news = w.events.slice(n).filter(e => e.big && e.k !== 'fort');
  for (const e of news.slice(-2)) say(G, `World news: ${plain(w, e.t)}`, 0, -1, 'world');
  G.site.traders = G.site.traders.filter(t => w.civs[t.civ].alive);
}
function newcomers(G, ms, R) {
  if (ms.length >= G.cap || G.raid) return;
  if (countFood(G) < ms.length * 2) { say(G, 'No new settlers came, because you have too little food. Store at least 2 portions of food for each mole.', 1); return; }
  const mood = ms.reduce((a, u) => a + u.mood, 0) / ms.length, n = Math.round((1.5 + rnd(R) * 3 + Math.min(7, G.wealth / 3500)) * (mood > 35 ? 1 : .3));
  if (n > 0 && G.stats.deaths < ms.length + 8) Vis.migrants(G, Math.min(n, G.cap - ms.length));
}
function threats(G, R, d, s, y) {
  const calm = G.peace, blight = G.site.align === 'blight', none = !G.raid && !G.units.some(u => UNITS[u.k].boss);
  if (blight) Foe.restless(G);
  if (day(G) % 14 === 0) Foe.moonTurn(G, true);
  if (calm) return;
  const n = folk(G).length, worth = n >= 12 || G.wealth > 7000; // poor little burrows are left alone
  if (!G.realm && d === 5 && worth && !G.raid && !(G.lord && ['march', 'siege'].includes(G.lord.plan)) && G.tick - (G.lastRaid || 0) > TPD * 13 && rnd(R) < (y === 0 ? [0, 0, .4, 0][s] : .22 + G.site.risk * .11)) Foe.raid(G);
  if ((y > 0 || s > 1) && rnd(R) < .07 && G.wealth > 3000) { const e = Foe.edge(G); if (e >= 0) for (let k = 0, n = ri(R, 1, 2 + Math.min(2, y)); k < n; k++) spawnSneak(G, 'thief', e); }
  if (y > 0 && rnd(R) < .035 && folk(G).some(u => u.child)) { const e = Foe.edge(G); if (e >= 0) spawnSneak(G, 'snatcher', e); }
  if (y > 0 && n >= 15 && day(G) % 14 === 0 && rnd(R) < .25 && none) Foe.moonbeast(G);
  if (y > 1 && rnd(R) < .02 && none && G.wealth > 9000) Foe.lesser(G);
  if (y >= 2 && d === 6 && rnd(R) < .16 && G.wealth > 16000 && none) Foe.dread(G);
}
const plantName = it => MATS[it.m].n;
const spawnSneak = (G, k, e) => addUnit(G, k, e, { lvl: 1 + year(G) });
function fall(G) {
  G.over = true;
  chronicle(G, `{s${G.home}} fell silent. ${G.stats.dug} tiles had been dug.`);
  say(G, `Everyone in ${G.name} is dead or gone. This burrow is over.`, 2);
}
// The settlement passes into the world’s history.
export function retire(G, fell) {
  const w = G.world, s = w.sites[G.home];
  s.player = false;
  if (fell) { s.pop = 0; s.ruin = w.year; s.how = 'fell silent'; } else {
    s.pop = folk(G).length;
    chronicle(G, `The settlers of {s${G.home}} carried on by themselves.`);
    if (s.pop && !w.civs[s.civ].sites.includes(s.id)) w.civs[s.civ].sites.push(s.id);
  }
  return w;
}
