// Great works: whole buildings that rise storey by storey from one plan.
// The plan is a list of tiles. A few are handed to the builders at a time, always from the lowest unfinished stage.
import { W, H, D, L, T, F, MATS, BUILD, RECIPES, TPD } from '../data.js';
import { X, Y, Z } from './path.js';
import { comps, say, folk, chronicle, sound, ofType, free } from './core.js';
import { think } from './units.js';
import { whyNot, placeBuilding, removeBuilding, addOrder } from './build.js';
import { designate, addZone } from './zones.js';
import { typesOf, matches } from './match.js';
import { PLANS, draft } from './plans.js';

export const AT_ONCE = 36, FITTINGS = 9999;
const MAXCELLS = 6000, CUT = 7; // the first stage opens higher ground from above, so that nobody has to tunnel in
const ORDER = { stair: 0, ramp: 0, floor: 2, roof: 2, open: 2, yard: 2, wall: 3, support: 3, slit: 3, battlement: 4 };
const CARRY = new Set(['wall', 'support', 'slit']);
const STONY = new Set(['wall', 'support', 'slit', 'battlement', 'floor', 'roof', 'stair']);
const FLATS = new Set(['floor', 'open', 'yard']);
const spot = (x, y, z) => x + y * W + z * L;

// ---------- the ground ----------
function groundOf(G, c) { // the highest level of a column with anything in it
  let z = D - 1;
  while (z > 0 && G.tile[c + z * L] === T.AIR && !(G.bAt[c + z * L] && G.walk[c + z * L])) z--;
  return z;
}
const BAD = { edge: 'This is too close to the edge of the map.', sky: 'The building is too high for this spot. Choose fewer floors, or build on lower ground.', wet: 'There is water in the way.', built: 'Something is already built here.', farm: 'There is a farm plot here. Erase that zone first.', taken: 'Another plan already uses this ground.', steep: 'The ground is too uneven here. Try a flatter spot.', shaft: 'There are stairs here, and a wall would block them.', front: 'Something blocks the way to the door here.', door: 'The door would open onto a cliff here.' };
function faultAt(G, i, z, base, part) {
  if (G.farm.has(i) && part !== 'yard') return 'farm';
  if (G.water[i] > 2 || G.flag[i] & (F.SOURCE | F.ICE)) return part === 'yard' ? '' : 'wet';
  if (G.bAt[i] || (part !== 'yard' && G.flag[i] & (F.BUILT | F.CAP))) return 'built';
  if (G.tile[i] === T.STAIR && !FLATS.has(part)) return 'shaft';
  return Math.abs(z - base) > (part === 'yard' ? 4 : 1) ? 'steep' : '';
}
// Would plan P fit with its corner at x0, y0? Finds the level it stands on, and every tile that is in the way.
// The tiles just outside every way in, as [x, y]. A door is no use when a hillside stands before it.
function porches(P) {
  const o = new Map();
  P.each((x, y, k, p) => {
    if (k || !WAYS.has(p)) return;
    for (const [a, b] of [[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]]) { const q = P.get(a, b, 0); if (!q || q === 'yard') o.set(P.key(a + 1, b + 1, 0), [a, b]); }
  });
  return [...o.values()];
}
// The parts of a plan that touch the ground, and its doorsteps. A search asks for them at thousands of places.
const feet = new WeakMap();
function footOf(P) {
  let f = feet.get(P);
  if (!f) {
    f = { land: [], steps: porches(P) };
    P.each((x, y, k, p) => { if (!k) f.land.push([x, y, p]); });
    feet.set(P, f);
  }
  return f;
}
export const levels = G => Int8Array.from({ length: W * H }, (_, c) => groundOf(G, c));
const LEVEL = new Set([T.FLOOR, T.RAMP, T.STAIR, T.SHRUB]);
const WAYS = new Set(['floor', 'open', 'stair']);
// The columns that unfinished works still want.
let spoken = ['', null];
function claims(G) {
  const key = `${G.id} ${G.works.map(w => `${w.id}${w.done ? 'd' : ''}${w.skip || ''}`).join()}`;
  if (spoken[0] !== key) {
    spoken = [key, new Set()];
    for (const w of G.works) {
      if (!w.done) for (const c of w.cells) if (live(c) && c[1] !== 'yard') spoken[1].add(c[0] % L);
      for (const c of w.porch || []) spoken[1].add(c); // nobody may build in front of a door
    }
  }
  return spoken[1];
}
// A search passes `high`, the levels of the whole map. It wants only a yes or a no, so it stops at the first fault.
export function survey(G, P, x0, y0, high) {
  const other = claims(G), foot = footOf(P), levelOf = c => (high ? high[c] : groundOf(G, c)), no = { why: 'no' };
  const land = [], n = {}, bad = new Set();
  let why = '';
  for (const [x, y, part] of foot.land) {
    const a = x + x0, b = y + y0;
    if (a < 3 || b < 3 || a > W - 4 || b > H - 4) { why = 'edge'; if (high) return no; continue; }
    const z = levelOf(a + b * W);
    land.push([a, b, z, part]);
    if (part !== 'yard') n[z] = (n[z] || 0) + 1;
  }
  const z = +(Object.entries(n).sort((a, b) => b[1] - a[1])[0] || [0])[0];
  for (const [a, b, g, part] of land) { const f = other.has(a + b * W) && part !== 'yard' ? 'taken' : faultAt(G, spot(a, b, g), g, z, part); if (f) { if (high) return no; bad.add(a + b * W); why = why || f; } }
  const steps = [];
  if (why !== 'edge') for (const [x, y] of foot.steps) {
    const a = x + x0, b = y + y0, g = levelOf(a + b * W), i = spot(a, b, g), up = g - z;
    const wall = up > 0 && G.flag[spot(a, b, z)] & F.BUILT; // the ground here is only the top of a wall
    if (other.has(a + b * W) || wall || G.flag[i] & (F.BUILT | F.CAP) && !LEVEL.has(G.tile[i])) { bad.add(a + b * W); why = why || 'front'; continue; }
    if (Math.abs(up) > 1) { bad.add(a + b * W); why = why || 'door'; continue; }
    if (G.water[i] > 2 || G.flag[i] & F.SOURCE) { bad.add(a + b * W); why = why || 'wet'; continue; }
    if (G.bAt[i] && G.walk[i] !== 1) { bad.add(a + b * W); why = why || 'built'; continue; }
    if (up > 0) steps.push([spot(a, b, z), 'cut']); else if (up < 0 && G.tile[i] !== T.RAMP) steps.push([i, 'ramp']); else if (NATIVE(G.tile[i])) steps.push([i, 'yard']);
  }
  if (!why && z + P.top >= D) why = 'sky';
  return { z, bad, why: why ? BAD[why] : '', x0, y0, steps };
}
// How many stones, blocks or logs the whole plan takes, and which other things it needs.
export function bill(P) {
  let any = 0;
  const parts = {};
  P.each((x, y, k, p) => { if (STONY.has(p)) any++; });
  P.eachFit((x, y, k, t) => { parts[t] = (parts[t] || 0) + 1; });
  return { any, parts };
}
export function inStore(G, mat) {
  const c = comps(G);
  let n = 0;
  for (const t of ['boulder', 'block', 'log']) for (const it of ofType(G, t)) if (!it.res && !it.forbid && c[it.i] > 0 && G.seen[it.i] && fits(it, mat)) n++;
  return n;
}
function fits(it, mat) {
  if (!mat) return true;
  if (mat === 'blocks') return it.t === 'block';
  const wood = MATS[it.m].k === 'wood';
  if (mat === 'wood' || mat === 'stone') return wood === (mat === 'wood');
  return MATS[it.m].n === mat;
}

// ---------- starting ----------
function stageOf(P, x, y, k, p) {
  const over = p === 'roof' && (CARRY.has(P.get(x, y, k - 1)) || P.fit.has(P.key(x, y, k - 1))); // eaves first, while there is room for a ladder
  return (k + 1) * 8 + (over ? 1 : ORDER[p]);
}
function open(G, w, cells) {
  w.cells = cells.sort((a, b) => a[2] - b[2]);
  w.id = G.nid++; w.stage = w.cells[0][2]; w.begun = G.tick; w.done = 0; w.left = w.cells.length; w.hands = 1;
  G.works.push(w);
  advance(G, w);
  return w;
}
export function startWork(G, kind, o, x0, y0) {
  const P = draft(kind, o), s = survey(G, P, x0, y0), cells = [], fit = [];
  if (s.why) return { why: s.why };
  P.each((x, y, k, p) => {
    const c = x + x0 + (y + y0) * W, i = c + (s.z + k) * L;
    cells.push([i, p, stageOf(P, x, y, k, p)]);
    if (!k && p !== 'yard' && !CARRY.has(p) && G.tile[i] === T.WALL) cells.push([i, 'cut', CUT]);
    if (!k && CARRY.has(p) && G.tile[i] === T.AIR) cells.push([i - L, 'wall', 0]); // a footing on lower ground
  });
  for (const [i, p] of s.steps) cells.push([i, p, p === 'cut' ? CUT : 10]); // a slope before the door, where the ground is not level
  P.eachFit((x, y, k, t) => { const i = x + x0 + (y + y0) * W + (s.z + k) * L; if (G.tile[i] !== T.STAIR) fit.push([i, t, FITTINGS]); }); // a shaft down stays free
  const porch = porches(P).map(([x, y]) => x + x0 + (y + y0) * W);
  const like = G.works.filter(w => w.kind === kind).length, base = `${G.name} ${PLANS[kind].n}`;
  const rooms = P.rooms.map(r => ({ type: r.type, x0: r.x0 + x0, y0: r.y0 + y0, x1: r.x1 + x0, y1: r.y1 + y0, z: s.z + r.k }));
  const w = open(G, { kind, name: like ? `${base} ${like + 1}` : base, mat: o.mat || null, at: spot(x0 + (P.w >> 1), y0 + (P.h >> 1), s.z), size: [x0, y0, s.z, P.w, P.h, P.top + 1], rooms, porch }, cells.concat(fit));
  say(G, `Your moles start to build ${w.name}.`, 0, w.at);
  return { work: w };
}
// The same part on several levels at once, or only round the edge of an area.
export function startRun(G, type, r, z, high, ring, mat) {
  const x0 = Math.min(r.x0, r.x1), x1 = Math.max(r.x0, r.x1), y0 = Math.min(r.y0, r.y1), y1 = Math.max(r.y0, r.y1), cells = [];
  let why = '';
  for (let k = 0; k < high && z + k < D; k++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (ring && x > x0 && x < x1 && y > y0 && y < y1) continue;
    const i = spot(x, y, z + k), no = x < 1 || y < 1 || x > W - 2 || y > H - 2 ? 'This is too close to the edge of the map.' : whyNot(G, type, i);
    if (no && !k) { why = no; continue; }
    if (no || (k && !cells.some(c => c[0] === i - L))) continue;
    cells.push([i, type, (k + 1) * 8 + ORDER[type]]);
    if (cells.length > MAXCELLS) return { why: 'That is too big. Mark a smaller part.' };
  }
  if (!cells.length) return { why };
  return { work: open(G, { kind: 'run', part: type, name: `${BUILD[type].n}, ${high} ${high === 1 ? 'level' : 'levels'} high`, mat, at: cells[0][0], size: [x0, y0, z, x1 - x0 + 1, y1 - y0 + 1, high], rooms: [] }, cells) };
}

// ---------- building ----------
const NATIVE = t => t === T.WALL || t === T.TREE || t === T.FUNGUS;
export function doneAt(G, [i, part, stage]) {
  const t = G.tile[i], f = G.flag[i];
  if (stage === FITTINGS) { const b = G.bAt[i] && G.buildings.get(G.bAt[i]); return !!(b && b.built && b.type === part); }
  if (part === 'yard') return t !== T.TREE && t !== T.FUNGUS;
  if (part === 'open') return t === T.FLOOR || t === T.SHRUB || t === T.STAIR;
  if (part === 'floor') return t === T.STAIR || t === T.FLOOR && !!(f & (F.BUILT | F.CAP));
  if (part === 'roof') return t === T.FLOOR && !!(f & F.ROOF);
  if (part === 'stair') return t === T.STAIR;
  if (part === 'ramp') return t === T.RAMP;
  if (part === 'cut') return t !== T.WALL;
  if (part === 'slit') return t === T.WALL || (t === T.FORT && !!(f & F.SLIT));
  if (part === 'battlement') return t === T.FORT && !(f & F.SLIT);
  return t === T.WALL;
}
// Hand one tile to the builders. Trees and rock in the way are marked first. Returns what stands in the way.
function release(G, w, c) {
  const [i, part] = c, t = G.tile[i], x = X(i), y = Y(i), z = Z(i), own = G.bAt[i] && G.buildings.get(G.bAt[i]);
  if (own) return own.wk === w.id ? '' : `${BUILD[own.type].n} is in the way`;
  if (part === 'cut' && !NATIVE(G.tile[i + L])) {
    if (!G.desig.has(i + L)) designate(G, 'pit', { x0: x, y0: y, x1: x, y1: y }, z + 1);
    return G.desig.has(i + L) ? '' : 'There is rock here that nobody can dig';
  }
  if (part === 'cut') return release(G, w, [i + L, 'yard']);
  if (NATIVE(t)) {
    const d = G.desig.get(i), tool = t === T.WALL ? 'dig' : 'chop';
    if (!d) designate(G, tool, { x0: x, y0: y, x1: x, y1: y }, z);
    return G.desig.has(i) ? '' : 'There is rock here that nobody can dig';
  }
  const type = part === 'open' ? 'floor' : part, why = whyNot(G, type, i);
  if (why) return why;
  const b = placeBuilding(G, type, x, y, z, { mat: w.mat });
  if (!b) return 'This is too close to the edge of the map';
  b.wk = w.id;
  return '';
}
const live = c => !c[3];
// Fittings are handed out only when their parts lie in store, so that nobody runs about for a bed that does not exist.
function partsFor(G) {
  const spare = {};
  for (const b of G.buildings.values()) if (!b.built && !b.w) for (const [k] of BUILD[b.type].need) spare[k] = (spare[k] || 0) - 1;
  const have = k => { let n = 0; for (const t of typesOf(k)) for (const it of ofType(G, t)) if (free(it) && matches([k], it)) n++; return n; };
  const known = new Set();
  return type => {
    const need = BUILD[type].need.map(n => n[0]);
    for (const k of need) if (!known.has(k)) { known.add(k); spare[k] = (spare[k] || 0) + have(k); }
    if (need.some(k => spare[k] < 1)) return false;
    for (const k of need) spare[k]--;
    return true;
  };
}
// Material lies ready, but no tile of this stage changed for two days: say which one holds the work up.
function idle(G, w) {
  const l = w.cells.filter(c => c[2] === w.stage && live(c) && !doneAt(G, c)), key = `${w.stage}:${l.length}`;
  if (key !== w.key) { w.key = key; w.since = G.tick; return; }
  if (G.tick - w.since < TPD * 2 || !(inStore(G, w.mat) || l.some(c => G.desig.has(c[0]) || c[1] === 'cut')) || l.some(c => busyAt(G, c[0]) || busyAt(G, c[0] + L))) return;
  w.stuck = 1;
  w.block = { why: 'Nobody can reach this tile, or all builders are busy', i: l[0][0] };
}
const busyAt = (G, i) => { const d = G.desig.get(i), b = G.buildings.get(G.bAt[i]); return !!((d && d.w) || (b && b.w)); };
function advance(G, w) {
  let busy = 0, wait = 0, ready = null;
  const room = Math.min(AT_ONCE, inStore(G, w.mat) + 4);
  w.block = null;
  for (;;) {
    let todo = 0;
    for (const c of w.cells) {
      if (c[2] !== w.stage || !live(c) || doneAt(G, c)) continue;
      todo++;
      if (w.stage === FITTINGS) {
        if (G.bAt[c[0]]) continue;
        ready = ready || partsFor(G);
        if (!ready(c[1])) continue;
      } else if (busy >= room) continue;
      const why = release(G, w, c);
      if (why) { wait++; w.block = { why, i: c[0] }; } else busy++;
    }
    if (todo) break;
    const next = w.cells.find(c => c[2] > w.stage);
    if (!next) { finish(G, w); return; }
    w.stage = next[2];
    if (w.stage === FITTINGS) { raised(G, w); if (!w.cells.some(c => c[2] === FITTINGS && live(c))) { finish(G, w); return; } }
  }
  w.stuck = wait && !busy ? 1 : 0;
  if (w.stage !== FITTINGS && !w.stuck) idle(G, w);
  if (w.stuck && !w.told) { w.told = 1; say(G, `The builders of ${w.name} cannot go on: ${w.block.why.toLowerCase().replace(/\.$/, '')}.`, 1, w.block.i); }
  if (!w.stuck) w.told = 0;
}
export const progress = (G, w) => { let n = 0, all = 0, fit = 0; for (const c of w.cells) { if (!live(c) || c[1] === 'yard') continue; const d = doneAt(G, c); if (c[2] === FITTINGS) { if (!d) fit++; continue; } all++; if (d) n++; } return { n, all, fit }; };
// Which fittings are still missing, as { door: 3 }.
export function missing(G, w) {
  const m = {};
  for (const c of w.cells) if (c[2] === FITTINGS && live(c) && !doneAt(G, c)) m[c[1]] = (m[c[1]] || 0) + 1;
  return m;
}
export function worksTick(G) {
  const live_ = G.works.filter(w => !w.done && !w.paused);
  for (const w of live_) advance(G, w);
  if (live_.length) climbDown(G);
}
// Nobody stays behind on a wall, or shut in by the last stone. They climb back over by ladder.
function climbDown(G) {
  const c = comps(G), n = new Map(), l = folk(G);
  for (const u of l) n.set(c[u.i], (n.get(c[u.i]) || 0) + 1);
  if (n.size < 2) return;
  const main = [...n].sort((a, b) => b[1] - a[1])[0][0];
  for (const u of l) {
    if (c[u.i] === main || u.job || u.asleep || !nearWork(G, u.i)) continue;
    const to = overWall(G, c, main, u.i);
    if (to >= 0) { u.i = u.from = to; u.path = null; }
  }
}
const nearWork = (G, i) => G.works.some(w => { const [a, b, z, p, q, n] = w.size; return X(i) >= a - 2 && Y(i) >= b - 2 && X(i) < a + p + 2 && Y(i) < b + q + 2 && Z(i) >= z - 1 && Z(i) <= z + n; });
function overWall(G, c, main, i) {
  for (let r = 1; r < 4; r++) for (let k = 0; k < 4; k++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const j = i + dx + dy * W - k * L;
    if (j >= 0 && Math.max(Math.abs(dx), Math.abs(dy)) === r && Math.abs(X(j) - X(i)) <= r && c[j] === main && G.walk[j] === 1) return j;
  }
  return -1;
}
const PLACES = { temple: 'a temple', hall: 'a meeting hall' };
// The walls stand. The furniture may still take a while.
function raised(G, w) {
  if (w.up || w.kind === 'run') return;
  w.up = G.tick;
  const made = [];
  for (const r of w.rooms) {
    if (!addZone(G, r.type, r, r.z)) continue;
    made.push(PLACES[r.type] || 'a new zone');
  }
  sound(G, 'bell');
  say(G, `${w.name} is finished!${made.length ? ` Your moles already use it as ${[...new Set(made)].join(' and ')}.` : ''}`, 1, w.at);
  chronicle(G, `{s${G.home}} built ${w.name}, ${w.size[5] - 1 || 1} floors high.`.replace(', 1 floors high', ''));
  for (const u of folk(G)) think(G, u, 'works', `saw ${w.name} finished`, 12, 6);
}
function finish(G, w) {
  if (w.kind === 'run') { climbDown(G); G.works.splice(G.works.indexOf(w), 1); return; }
  raised(G, w);
  w.done = G.tick;
  w.cells = w.cells.filter(live).map(c => c.slice(0, 3));
}

// ---------- changing your mind ----------
export const workOf = (G, id) => G.works.find(w => w.id === +id);
export function hold(G, w, on) {
  w.paused = on ? 1 : 0;
  if (on) for (const b of [...G.buildings.values()]) if (b.wk === w.id && !b.built) removeBuilding(G, b, false);
  if (!on) advance(G, w);
}
export function leaveOut(G, i, standing) { // never build this tile of any plan. standing: also when it is built already
  let n = 0;
  for (const w of G.works) {
    const l = w.cells.filter(c => c[0] === i && live(c) && (standing || (!w.done && !doneAt(G, c))));
    for (const c of l) c[3] = 1;
    if (l.length) w.skip = (w.skip || 0) + l.length;
    n += l.length;
    const b = l.length && G.bAt[i] && G.buildings.get(G.bAt[i]);
    if (b && !b.built && b.wk === w.id) removeBuilding(G, b, false);
  }
  return n;
}
export function pending(G, i) { // [work, cell] when a plan still wants something on this tile
  for (const w of G.works) { const c = !w.done && w.cells.find(q => q[0] === i && live(q) && q[1] !== 'yard' && q[1] !== 'cut' && !doneAt(G, q)); if (c) return [w, c]; }
  return null;
}
export function mend(G, w) { // build again whatever a siege or a fall took away
  w.done = 0; w.stage = w.cells[0][2]; w.told = 0; w.paused = 0;
  advance(G, w);
}

// ---------- parts for the furniture ----------
// Which goods the fittings still need and the stores do not have, as [kind, how many].
export function shortOf(G, w) {
  const want = {}, o = [];
  for (const [t, n] of Object.entries(missing(G, w))) for (const [k] of BUILD[t].need) want[k] = (want[k] || 0) + n;
  for (const k in want) {
    let n = want[k];
    for (const t of typesOf(k)) for (const it of ofType(G, t)) if (!it.forbid && it.i >= 0 && matches([k], it)) n--;
    if (n > 0) o.push([k, n]);
  }
  return o;
}
// Put an order in at a workshop that can make it. Says which workshop is needed when there is none.
export function orderFor(G, kind, n) {
  if (kind === 'log') return { why: 'You need more logs. Chop some trees.' };
  if (kind === 'metal') return { why: 'You need more metal bars. Smelt some ore at a smelter.' };
  const rs = Object.entries(RECIPES).filter(([, r]) => r.out === kind && !['dye'].includes(r.special));
  for (const [id, r] of rs) {
    const b = [...G.buildings.values()].find(q => q.type === r.shop && q.built && !q.undo);
    if (!b) continue;
    const c = Math.max(1, Math.ceil(n / (r.qty || 1))), old = b.orders.find(o => o.r === id && o.mode === 'n' && !o.mat && !o.from);
    if (old) old.n = Math.max(old.n, c); else addOrder(G, b, id, 'n', c);
    return { shop: r.shop };
  }
  return { why: rs.length ? `You need a ${BUILD[rs[0][1].shop].n.toLowerCase()} to make that. Build one first.` : 'No workshop can make that.' };
}
export function dropWork(G, w) { // what stands stays
  hold(G, w, true);
  G.works.splice(G.works.indexOf(w), 1);
}
