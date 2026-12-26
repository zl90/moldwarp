// What lies under and upon the land: drifting plates, kinds of rock, soils, and the landmarks that peoples name.
import { rnd, pick, noise, hash2 } from '../rng.js';
import { WW, WH, WN, D8, inWorld, wx, wy, wdist } from './dims.js';

// ---- plates: pieces of crust that drift. Where they meet, land rises, sinks or splits ----
export function plates(w, rng, P) {
  const n = Math.max(6, Math.round((5 + WN / 900) * (.7 + P.relief * .3))), L = [];
  for (let k = 0; k < n; k++) {
    let best = null, bd = -1;
    for (let t = 0; t < 6; t++) { // spread the centres out
      const q = { x: rnd(rng) * WW, y: rnd(rng) * WH }, d = Math.min(99, ...L.map(o => Math.hypot(o.x - q.x, o.y - q.y)));
      if (d > bd) { bd = d; best = q; }
    }
    const a = rnd(rng) * Math.PI * 2, v = .3 + rnd(rng) * .7;
    L.push({ ...best, vx: Math.cos(a) * v, vy: Math.sin(a) * v, land: rnd(rng) < .6 });
  }
  w.plate = new Uint8Array(WN);
  w.push = new Float32Array(WN); // above 0 where plates collide, below 0 where they part
  const lift = new Float32Array(WN), wide = 2.2 + WW / 70;
  for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
    const i = x + y * WW, X = x + (noise(x * .09, y * .09, w.seed + 71) - .5) * 16, Y = y + (noise(x * .09, y * .09, w.seed + 72) - .5) * 16;
    let a = 0, b = 0, da = 1e9, db = 1e9;
    for (let k = 0; k < n; k++) {
      const d = Math.hypot(L[k].x - X, L[k].y - Y);
      if (d < da) { b = a; db = da; a = k; da = d; } else if (d < db) { b = k; db = d; }
    }
    const A = L[a], B = L[b], edge = db - da, len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
    const meet = ((A.vx - B.vx) * (B.x - A.x) + (A.vy - B.vy) * (B.y - A.y)) / len, near = Math.exp(-((edge / wide) ** 2));
    w.plate[i] = a; w.push[i] = Math.max(-1, Math.min(1, meet)) * near;
    const own = A.land ? .05 : -.1, other = B.land ? .05 : -.1, mix = Math.min(1, edge / 9);
    lift[i] = (own + other) / 2 * (1 - mix) + own * mix;
    if (meet > 0) lift[i] += meet * near * (A.land || B.land ? .24 : .13) * (.6 + noise(x * .25, y * .25, w.seed + 73) * .8); else lift[i] += meet * near * .1;
  }
  return lift;
}

// ---- rock ----
export const ROCKS = {
  chalk: { n: 'Chalk and limestone', c: '#c8c0a0', top: ['chalk', 'limestone'], low: 'slate', flux: 1, ore: { coal: 1.1, 'lead ore': 1.6, 'zinc ore': 1.4 }, rich: -.1, d: 'good soil, and stone that helps to make steel' },
  sandstone: { n: 'Sandstone and coal', c: '#b87850', top: ['sandstone', 'sandstone', 'limestone'], low: 'slate', ore: { coal: 2.1, 'iron ore': 1.2, 'copper ore': .8 }, rich: 0, d: 'a lot of coal' },
  slate: { n: 'Folded slate', c: '#5c6c84', top: ['slate', 'schist'], low: 'schist', ore: { 'tin ore': 1.8, 'copper ore': 1.5, 'silver ore': 1.6 }, rich: .16, d: 'often holds tin, copper and silver' },
  marble: { n: 'Marble', c: '#d8d4e4', top: ['limestone', 'marble'], low: 'marble', flux: 1, ore: { 'iron ore': 1.3, 'silver ore': 1.5, 'gold ore': 1.2 }, rich: .12, d: 'often holds silver, iron and gold' },
  granite: { n: 'Old granite', c: '#98808c', top: ['granite', 'schist'], low: 'granite', ore: { 'tin ore': 1.5, 'gold ore': 1.5, coal: .4 }, rich: .08, d: 'often holds tin and gold, but little coal' },
  basalt: { n: 'Black basalt', c: '#4c4c5c', top: ['basalt', 'slate'], low: 'basalt', ore: { 'iron ore': 1.7, 'copper ore': 1.4, coal: .3 }, rich: .1, d: 'old lava with a lot of iron, but little coal' },
};
export const ROCK = Object.keys(ROCKS);
export function geology(w) {
  w.rock = new Uint8Array(WN); w.soil = new Float32Array(WN);
  for (let i = 0; i < WN; i++) {
    const x = wx(i), y = wy(i), n = noise(x * .11, y * .11, w.seed + 81), m = noise(x * .07, y * .07, w.seed + 82), p = w.push[i];
    let r = 'sandstone';
    if (w.volc[i] || (p < -.22 && n > .4) || (p > .3 && n > .72)) r = 'basalt'; else if (p > .28) r = n > .42 ? 'slate' : 'marble'; else if (p > .13 && m > .62) r = 'marble';
    else if (w.el[i] > .58 && m > .4) r = 'granite'; else if (n > .52 + (w.el[i] - .5) * .5) r = 'chalk'; else if (m > .7) r = 'granite';
    w.rock[i] = ROCK.indexOf(r);
    // rivers lay down silt, ash feeds the ground, and steep or frozen land keeps little
    const kind = { chalk: .12, sandstone: 0, slate: -.05, marble: .02, granite: -.1, basalt: .14 }[r];
    w.soil[i] = Math.max(0, Math.min(1, .3 + kind + Math.min(.3, Math.sqrt(w.flow[i]) * .035) + w.rain[i] * .3 - Math.max(0, w.el[i] - .5) * .9 - (w.temp[i] < .25 ? .3 : 0)));
  }
}

// ---- landmarks ----
const A = ['Grey', 'Long', 'Old', 'Cold', 'Merry', 'Black', 'Winding', 'Silver', 'Sleepy', 'Broken', 'Red', 'Little', 'White', 'Weeping', 'Honey', 'Crooked', 'Quiet', 'Bitter'];
const RIV = [['Wend', 'Thrim', 'Lathe', 'Oss', 'Murr', 'Tarn', 'Ever', 'Sall', 'Brid', 'Hask', 'Ald', 'Pell', 'Quen', 'Dray', 'Yar', 'Lode', 'Ister', 'Nidd', 'Fenn', 'Corr'], ['le', 'er', 'ow', 'en', 'water', 'burn', 'brook', 'ing', 'ey', 'more']];
const PK = ['Tooth', 'Thumb', 'Hat', 'Crown', 'Elbow', 'Anvil', 'Widow', 'Lantern', 'Shoulder', 'Finger', 'Pudding', 'Saddle', 'Needle', 'Brow', 'Kettle', 'Sentinel'];
const ODD = { stones: ['Stones', 'Dancers', 'Sisters', 'Watchers'], falls: ['Falls', 'Leap', 'Stair'], spring: ['Baths', 'Kettles', 'Springs'], chasm: ['Chasm', 'Cleft', 'Gullet'], oak: ['Oak', 'Elder Tree', 'Crowned Oak'], cave: ['Hollow', 'Caves', 'Mouth'] };
export const MARK = { river: 'river', peak: 'mountain', volcano: 'volcano', lake: 'lake', isle: 'island', stones: 'ring of standing stones', falls: 'waterfall', spring: 'hot spring', chasm: 'deep crack in the ground', oak: 'ancient tree', cave: 'great cave' };
export function landmarks(w, rng) {
  const L = w.marks = [], used = new Set();
  const add = (k, at, make, o = {}) => {
    let n = '';
    for (let t = 0; t < 40; t++) { n = make(); if (!used.has(n)) break; }
    if (used.has(n)) return null;
    used.add(n);
    const m = { id: L.length, n, k, at, ...o };
    L.push(m);
    return m;
  };
  streams(w, rng, add);
  const top = [], R = Math.max(3, Math.round(WW / 26));
  for (let i = 0; i < WN; i++) if (w.el[i] > .66 && w.biome[i] !== 'sea') top.push(i);
  const got = [];
  for (const i of top.sort((a, b) => w.el[b] - w.el[a])) {
    if (got.length > 6 + WN / 700) break;
    if (got.some(q => wdist(q, i) < R)) continue;
    got.push(i);
    add(w.volc[i] ? 'volcano' : 'peak', i, () => pick(rng, [() => `the ${pick(rng, A)} ${pick(rng, PK)}`, () => `Mount ${pick(rng, RIV[0])}${pick(rng, ['en', 'or', 'ard', 'ock'])}`, () => `${pick(rng, ['Old', 'Saint', 'Lord', 'Mother'])} ${pick(rng, ['Barnaby', 'Wick', 'Hob', 'Tansy', 'Grumble', 'Frost', 'Moss'])}’s ${pick(rng, PK)}`])(), { h: Math.round((w.el[i] - w.sea) * 9000) });
  }
  for (let i = 0; i < WN; i++) if (w.volc[i] && !L.some(m => m.at === i)) add('volcano', i, () => `the ${pick(rng, ['Smoking', 'Angry', 'Burning', 'Red', 'Waking'])} ${pick(rng, PK)}`, { h: Math.round((w.el[i] - w.sea) * 9000) });
  bodies(w, rng, add);
  oddities(w, rng, add);
}
// Follow each great river up from its mouth, always by the larger branch.
function streams(w, rng, add) {
  w.riverId = new Int16Array(WN).fill(-1);
  const wet = i => w.biome[i] === 'sea' || w.biome[i] === 'lake', up = Array.from({ length: WN }, () => null), mouths = [];
  for (let i = 0; i < WN; i++) {
    if (!w.river[i] || wet(i)) continue;
    const d = w.down[i];
    if (d < 0 || w.biome[d] === 'sea') mouths.push(i); else (up[d] = up[d] || []).push(i);
  }
  const big = (a, b) => w.flow[b] - w.flow[a], open = mouths.sort(big).map(i => [i, null]);
  while (open.length) {
    const [mouth, into] = open.shift(), run = [];
    for (let i = mouth; i !== undefined;) {
      run.push(i);
      const u = (up[i] || []).sort(big);
      for (const t of u.slice(1)) open.push([t, true]);
      [i] = u;
    }
    if (run.length < (into ? 5 : 4)) continue;
    const m = add('river', mouth, () => `the ${rnd(rng) < .75 ? pick(rng, RIV[0]) + pick(rng, RIV[1]) : `${pick(rng, A)} ${pick(rng, ['Water', 'River', 'Run', 'Race'])}`}`, { len: run.length, from: run[run.length - 1], into: null });
    if (!m) continue;
    for (const i of run) w.riverId[i] = m.id;
    const d = w.down[mouth];
    if (d >= 0) { if (w.riverId[d] >= 0) m.into = w.riverId[d]; else m.sea = w.biome[d] === 'lake' ? 'lake' : 'sea'; }
  }
}
// Lakes and islands, found by flood fill.
function bodies(w, rng, add) {
  const done = new Uint8Array(WN);
  for (let s = 0; s < WN; s++) {
    if (done[s]) continue;
    const kind = i => { if (w.biome[i] === 'lake') return 1; return w.biome[i] === 'sea' ? 2 : 0; }, k = kind(s), st = [s], all = [];
    done[s] = 1;
    while (st.length) {
      const i = st.pop(), x = wx(i), y = wy(i);
      all.push(i);
      for (const [dx, dy] of D8) { if (!inWorld(x + dx, y + dy)) continue; const j = i + dx + dy * WW; if (!done[j] && kind(j) === k) { done[j] = 1; st.push(j); } }
    }
    const at = all[all.length >> 1];
    if (k === 1 && all.length > 1) add('lake', at, () => `${pick(rng, ['Lake', 'Lake', 'Loch'])} ${pick(rng, RIV[0])}${pick(rng, ['a', 'ice', 'mere', 'ow'])}`, { size: all.length });
    if (k === 0 && all.length > 2 && all.length < WN * .05) add('isle', at, () => `${pick(rng, [`the Isle of ${pick(rng, RIV[0])}`, `${pick(rng, A)} Island`, `the ${pick(rng, A)} Skerry`])}`, { size: all.length });
  }
}
function oddities(w, rng, add) {
  const want = Math.round(8 + WN / 500);
  for (let t = 0, n = 0; t < want * 30 && n < want; t++) {
    const i = Math.floor(rnd(rng) * WN), b = w.biome[i];
    if (b === 'sea' || b === 'lake') continue;
    let k = pick(rng, ['stones', 'oak', 'cave', 'chasm']);
    if (w.river[i] && w.down[i] >= 0 && w.el[i] - w.el[w.down[i]] > .014) k = 'falls'; else if (w.push[i] < -.15 || w.volc[i]) k = 'spring';
    if (k === 'oak' && !['forest', 'birch', 'pine', 'fernwood', 'grass'].includes(b)) continue;
    if (k === 'chasm' && Math.abs(w.push[i]) < .1) continue;
    if (k === 'cave' && w.el[i] < .52) continue;
    if (hash2(i, 3, w.seed) < .1) continue;
    if (add(k, i, () => `the ${pick(rng, [...A, 'Ninth', 'Whispering', 'Hungry', 'Patient'])} ${pick(rng, ODD[k])}`)) n++;
  }
}
// The landmark nearest to a place, if one is close.
export function markNear(w, at, d = 4, kinds) {
  let best = null, bd = d;
  if (w.riverId && w.riverId[at] >= 0 && (!kinds || kinds.includes('river'))) return w.marks[w.riverId[at]];
  for (const m of w.marks || []) { if (m.k === 'river' || (kinds && !kinds.includes(m.k))) continue; const q = wdist(m.at, at); if (q < bd) { bd = q; best = m; } }
  return best;
}
