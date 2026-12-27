// Terrain generation: plates, height, erosion, wind and rain, running water, warmth, rivers, biomes, rock, wildness and blight.
import { makeRng, rnd, pick, fbm, noise, hash2 } from '../rng.js';
import { plates, geology, landmarks } from './lands.js';
import { WW, WH, WN, SIZES, setDims, D8, D4, inWorld, wx, wy, Heap } from './dims.js';

export const DEFAULTS = {
  size: 'medium', years: 250, sea: 1, relief: 1, warmth: 1, rain: 1, wild: 1, minerals: 1, civs: 1, beasts: 1, secrets: 1,
};
const clamp01 = v => Math.max(0, Math.min(1, v));
const SEA_LEVEL = [.29, .36, .43];
const PEAK = .74;

export function genTerrain(seed, params = {}) {
  const P = { ...DEFAULTS, ...params };
  const S = SIZES[P.size] || SIZES.medium;
  setDims(S.w, S.h);
  // A world with too little land, or with no peaks, is thrown away and generated again.
  let t = null;
  for (let attempt = 0; attempt < 12; attempt++) {
    t = attemptTerrain((seed + attempt * 7919) >>> 0, P);
    t.rejected = attempt;
    if (acceptable(t)) break;
  }
  t.seed = seed;
  return t;
}

function acceptable(t) {
  let land = 0, peaks = 0;
  const kinds = new Set();
  for (let i = 0; i < WN; i++) {
    if (t.biome[i] === 'sea') continue;
    land++;
    kinds.add(t.biome[i]);
    if (t.biome[i] === 'mountain') peaks++;
  }
  return land > WN * .28 && peaks > WN * .006 && kinds.size >= 8;
}

function attemptTerrain(seed, P) {
  const f = () => new Float32Array(WN);
  const w = {
    seed, ww: WW, wh: WH, params: P, sea: SEA_LEVEL[P.sea],
    el: f(), rain: f(), temp: f(), drain: f(), wild: f(), blight: f(), flow: f(), down: new Int32Array(WN).fill(-1),
  };
  const rng = makeRng(seed ^ 0x51ed);
  raise(w, rng, P, plates(w, rng, P));
  erode(w, 14);
  windAndRain(w, P);
  for (let k = 0; k < 3; k++) { rivers(w); carve(w); } // running water cuts valleys and fills plains
  erode(w, 2);
  windAndRain(w, P);
  climate(w, P);
  const fill = rivers(w);
  biomes(w, fill);
  geology(w);
  return w;
}

// 1. Height: broad continents, the push of the plates, detail, and old worn ridges. The rim falls to the sea.
function raise(w, rng, P, lift) {
  const { el, seed } = w;
  const count = Math.round((1 + (WN / 3000)) * (.6 + P.relief * .4));
  const ridges = Array.from({ length: count }, () => ({
    x: 6 + rnd(rng) * (WW - 12), y: 5 + rnd(rng) * (WH - 10), a: rnd(rng) * Math.PI,
    l: 7 + rnd(rng) * (8 + WW * .07), h: (.2 + rnd(rng) * .2) * (.7 + P.relief * .3),
  }));
  const rim = Math.max(5, WW * .06);
  for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
    const land = fbm(x * .032, y * .032, seed + 3);
    let e = fbm(x * .085, y * .085, seed) * .62 + land * .42 + lift[x + y * WW] * (.7 + P.relief * .3);
    const jx = (noise(x * .2, y * .2, seed + 8) - .5) * 6, jy = (noise(x * .2, y * .2, seed + 9) - .5) * 6;
    for (const r of ridges) {
      const dx = x - r.x + jx, dy = y - r.y + jy;
      const u = Math.abs(dx * Math.cos(r.a) + dy * Math.sin(r.a));
      if (u > r.l) continue;
      const v = Math.abs(-dx * Math.sin(r.a) + dy * Math.cos(r.a));
      e += r.h * Math.exp(-v * v / 5) * (1 - u / r.l * .7);
    }
    const edge = Math.min(x, y * 1.2, WW - 1 - x, (WH - 1 - y) * 1.2) + (noise(x * .15, y * .15, seed + 12) - .5) * 4;
    if (edge < rim) e -= (rim - edge) * .32 / rim;
    el[x + y * WW] = clamp01(e);
  }
}

// 2. Erosion: material creeps downhill, faster on steep slopes.
function erode(w, passes) {
  const { el } = w;
  for (let k = 0; k < passes; k++) for (let y = 1; y < WH - 1; y++) for (let x = 1; x < WW - 1; x++) {
    const i = x + y * WW;
    let lo = i;
    for (const [dx, dy] of D8) { const j = i + dx + dy * WW; if (el[j] < el[lo]) lo = j; }
    const d = el[i] - el[lo];
    if (d <= .05) continue;
    const m = (d - .05) * .22;
    el[i] -= m; el[lo] += m * .7;
  }
}

// 3. Wind carries rain from the sea and drops it on rising ground, so dry land lies behind mountains.
// The far north and south have westerlies. The middle of the world has an east wind.
export const windAt = y => (y > WH * .36 && y < WH * .64 ? -1 : 1);
function windAndRain(w, P) {
  const { el, rain, seed, sea } = w, wetness = .7 + P.rain * .3;
  for (let y = 0; y < WH; y++) {
    const dir = windAt(y);
    let wet = 1;
    for (let k = 0; k < WW; k++) {
      const x = dir > 0 ? k : WW - 1 - k, i = x + y * WW, e = el[i];
      if (e < sea) { wet = Math.min(1, wet + .16); rain[i] = wet; continue; }
      const lift = k ? Math.max(0, e - el[i - dir]) : 0;
      const drop = Math.min(wet, wet * (.03 + lift * 3));
      wet = Math.min(1, wet - drop + .011);
      rain[i] = clamp01((drop * 5.5 + fbm(x * .1, y * .1, seed + 21) * .66) * wetness);
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    const src = rain.slice();
    for (let y = 1; y < WH - 1; y++) for (let x = 0; x < WW; x++) {
      const i = x + y * WW;
      rain[i] = (src[i] * 3 + src[i - WW] + src[i + WW]) / 5;
    }
  }
}
// Running water wears down its bed where the fall is steep, and drops silt where the land is flat.
function carve(w) {
  const { el, flow, down, sea } = w;
  for (let i = 0; i < WN; i++) {
    const d = down[i];
    if (d < 0 || el[i] < sea || flow[i] < 3) continue;
    const fall = el[i] - el[d];
    if (fall > .004) el[i] -= Math.min(fall * .5, .006 * Math.sqrt(flow[i]) * Math.min(1, fall * 12)); else if (el[i] > sea + .01 && fall < 0) el[i] = Math.max(el[i], el[d] + .001);
  }
}

// 4. Warmth from latitude and height, then drainage, wildness and blight.
function climate(w, P) {
  const { el, seed } = w, shift = (P.warmth - 1) * .16;
  for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
    const i = x + y * WW;
    w.temp[i] = clamp01(.13 + shift + y / WH * .87 - Math.max(0, el[i] - .5) * .7 + (noise(x * .1, y * .1, seed + 31) - .5) * .2);
    w.drain[i] = fbm(x * .14, y * .14, seed + 41);
    w.wild[i] = clamp01(fbm(x * .07, y * .07, seed + 51) * (.65 + P.wild * .35));
    w.blight[i] = fbm(x * .06, y * .06, seed + 61); // low is gladdened, high is blighted
  }
}

// 5. Rivers: fill pits from the coast inward, then run the rainfall downhill.
function rivers(w) {
  const { el, rain, flow, down, sea } = w;
  flow.fill(0); down.fill(-1);
  const fill = Float32Array.from(el), order = [], done = new Uint8Array(WN), open = new Heap();
  for (let i = 0; i < WN; i++) {
    const x = wx(i), y = wy(i);
    if (el[i] < sea || !x || !y || x === WW - 1 || y === WH - 1) { done[i] = 1; open.push(i, fill[i]); }
  }
  while (open.size) {
    const i = open.pop(), x = wx(i), y = wy(i);
    order.push(i);
    for (const [dx, dy] of D8) {
      if (!inWorld(x + dx, y + dy)) continue;
      const j = i + dx + dy * WW;
      if (done[j]) continue;
      done[j] = 1; down[j] = i; fill[j] = Math.max(fill[j], fill[i] + 1e-5);
      open.push(j, fill[j]);
    }
  }
  for (let k = order.length - 1; k >= 0; k--) {
    const i = order[k];
    if (el[i] < sea) continue;
    flow[i] += .25 + rain[i];
    if (down[i] >= 0) flow[down[i]] += flow[i];
  }
  return fill;
}

// 6. Biomes, from height, rain, warmth and drainage.
function landBiome(e, r, t, d) {
  if (t < .13) return 'glacier';
  if (t < .24) return 'tundra';
  if (r > .55 && d < .42) return t > .7 ? 'mangrove' : 'marsh';
  if (e > .61 || t < .36) return r > .3 ? 'pine' : 'moor';
  if (t > .72) {
    if (r > .5) return 'fernwood';
    if (r > .33) return 'savanna';
    return 'desert';
  }
  if (r > .52) return 'forest';
  if (r > .42) return 'birch';
  if (r > .31) return 'grass';
  return t > .5 ? 'dunes' : 'moor';
}
function biomes(w, fill) {
  const { el, rain, temp, drain, flow, seed, sea } = w;
  const biome = w.biome = new Array(WN), river = w.river = new Uint8Array(WN), volc = w.volc = new Uint8Array(WN);
  for (let i = 0; i < WN; i++) {
    const e = el[i];
    if (e < sea) { biome[i] = 'sea'; continue; }
    if (fill[i] - e > .032) { biome[i] = 'lake'; continue; }
    biome[i] = e > PEAK ? 'mountain' : landBiome(e, rain[i], temp[i], drain[i]);
    if (flow[i] > 9 && biome[i] !== 'glacier') river[i] = flow[i] > 34 ? 2 : 1;
    if (e > .58 && hash2(i, 7, seed) > .9945 - Math.max(0, w.push[i]) * .045) volc[i] = 1;
  }
}

// ---- named regions, found by flood fill over equal biomes ----
const R1 = ['Whispering', 'Hollow', 'Sallow', 'Grey', 'Merry', 'Broken', 'Long', 'Drowsing', 'Kindly', 'Crooked', 'Forgotten', 'Bitter', 'Honeyed', 'Nettled', 'Moonlit', 'Hungry', 'Threadbare', 'Patient', 'Singing', 'Sunken', 'Tangled', 'Copper', 'Ashen', 'Far', 'Lonely', 'Velvet'];
const R2 = {
  sea: ['Deep', 'Reach', 'Water', 'Sound'], lake: ['Mere', 'Tarn', 'Pool'], mountain: ['Teeth', 'Spines', 'Peaks', 'Shoulders'],
  forest: ['Oaks', 'Wood', 'Boughs'], birch: ['Downs', 'Birches'], pine: ['Pines', 'Heights'], marsh: ['Marsh', 'Fen', 'Mire'],
  moor: ['Moor', 'Heath'], dunes: ['Barrens', 'Clays'], grass: ['Meadows', 'Plains'], tundra: ['Frost', 'Snows'],
  glacier: ['Ice', 'Silence'], mangrove: ['Roots', 'Tangle'], fernwood: ['Ferns', 'Canopy'], savanna: ['Grasses', 'Range'], desert: ['Sands', 'Waste'],
};
const PART = ['Upper', 'Lower', 'Northern', 'Southern', 'Eastern', 'Western', 'Inner', 'Outer', 'Great', 'Little'];
export function nameRegions(w, rng) {
  w.region = new Int16Array(WN).fill(-1);
  const L = [];
  for (let s = 0; s < WN; s++) {
    if (w.region[s] >= 0) continue;
    const id = L.length, b = w.biome[s], st = [s];
    let n = 0;
    w.region[s] = id;
    while (st.length) {
      const i = st.pop(), x = wx(i), y = wy(i);
      n++;
      for (const [dx, dy] of D4) {
        if (!inWorld(x + dx, y + dy)) continue;
        const j = i + dx + dy * WW;
        if (w.region[j] < 0 && w.biome[j] === b) { w.region[j] = id; st.push(j); }
      }
    }
    L.push({ id, b, size: n, at: s });
  }
  w.regions = WN > 30000 ? gather(w, L, 12) : L;
  const used = new Set();
  for (const q of w.regions) {
    let name = '';
    for (let k = 0; k < 12; k++) { name = `the ${pick(rng, R1)} ${pick(rng, R2[q.b])}`; if (!used.has(name)) break; }
    if (WN > 30000) for (let k = 0; k < 24 && used.has(name); k++) name = `the ${pick(rng, PART)} ${pick(rng, R1)} ${pick(rng, R2[q.b])}`;
    used.add(name);
    q.n = name;
  }
  if (w.push) landmarks(w, rng);
}
// A vast world has thousands of patches of a few squares. Each becomes part of the largest region beside it, so that names mean something.
function gather(w, L, least) {
  const to = L.map(q => q.id);
  for (let i = 0; i < WN; i++) {
    const own = L[w.region[i]];
    if (own.size >= least) continue;
    for (const [dx, dy] of D4) {
      if (!inWorld(wx(i) + dx, wy(i) + dy)) continue;
      const o = L[w.region[i + dx + dy * WW]], best = L[to[own.id]];
      if (o.size >= least && (o.b === 'sea') === (own.b === 'sea') && (best === own || o.size > best.size)) to[own.id] = o.id;
    }
  }
  const kept = L.filter(q => to[q.id] === q.id), id = new Map(kept.map((q, k) => [q.id, k]));
  for (const q of L) if (to[q.id] !== q.id) L[to[q.id]].size += q.size;
  for (let i = 0; i < WN; i++) w.region[i] = id.get(to[w.region[i]]);
  return kept.map((q, k) => ({ ...q, id: k }));
}

// Cheapest land path between two cells, for roads. Returns cell indices, or null.
export function landPath(w, a, b) {
  const g = new Float32Array(WN).fill(1e9), from = new Int32Array(WN).fill(-1), open = new Heap();
  g[a] = 0; open.push(a, 0);
  let guard = 9000;
  while (open.size && guard--) {
    const i = open.pop();
    if (i === b) {
      const p = [];
      for (let c = b; c !== -1; c = from[c]) p.push(c);
      return p.reverse();
    }
    const x = wx(i), y = wy(i);
    for (const [dx, dy] of D8) {
      if (!inWorld(x + dx, y + dy)) continue;
      const j = i + dx + dy * WW, bi = w.biome[j];
      if (bi === 'sea' || bi === 'lake') continue;
      let c = dx && dy ? 1.4 : 1;
      if (bi === 'mountain') c *= 4;
      if (w.roadAt && w.roadAt[j]) c *= .4;
      if (g[i] + c < g[j]) { g[j] = g[i] + c; from[j] = i; open.push(j, g[j] + Math.hypot(x + dx - wx(b), y + dy - wy(b)) * .9); }
    }
  }
  return null;
}
