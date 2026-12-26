// What a prospective settlement site looks like, who lives nearby, and packing a world for export.
import { WN, WW, useWorld, wdist } from './dims.js';
import { hash2 } from '../rng.js';
import { PEOPLES } from './peoples.js';
import { liveSites, isBare } from './history.js';
import { ROCKS, ROCK, markNear } from './lands.js';
import { BIOMES } from '../data/biomes.js';

export const mood = (w, i) => {
  const wild = w.wild[i] > .6, calm = w.wild[i] < .38, b = w.blight[i];
  if (b > .64) return wild ? ['Cursed and wild', 'blight', 2] : ['Cursed', 'blight', 1];
  if (b < .34) return calm ? ['Healthy and calm', 'glad', 0] : ['Healthy but wild', 'glad', 1];
  if (wild) return ['Wild', '', 1];
  return calm ? ['Calm', '', 0] : ['Ordinary', '', .4];
};
function dangerWord(risk) {
  if (risk < .9) return 'Low';
  return risk < 1.9 ? 'Moderate' : 'High';
}
export function siteInfo(w, x, y) {
  useWorld(w);
  const i = x + y * WW, b = w.biome[i], B = BIOMES[b];
  const near = ok => {
    let best = null, bd = 1e9;
    for (const c of w.civs) {
      if (!c.alive || !ok(c)) continue;
      for (const s of liveSites(w, c)) { const d = wdist(s.at, i); if (d < bd) { bd = d; best = { civ: c.id, site: s.id, d: Math.round(d) }; } }
    }
    return best;
  };
  const foe = near(c => PEOPLES[c.p].foe);
  const beast = w.beasts.filter(q => q.alive).map(q => ({ id: q.id, d: wdist(q.at, i) })).sort((p, q) => p.d - q.d)[0];
  const spire = w.sites.filter(s => s.kind === 'spire' && s.ruin === null).map(s => ({ id: s.id, d: Math.round(wdist(s.at, i)) })).sort((p, q) => p.d - q.d)[0];
  const [moodN, align, mr] = mood(w, i);
  let risk = w.wild[i] * 1.1 + mr * .5;
  if (foe) risk += Math.max(0, 14 - foe.d) / 7;
  if (beast && beast.d < 8) risk += .6;
  if (spire && spire.d < 12) risk += .7;
  if (align === 'blight') risk += 1.3;
  const rock = w.rock ? ROCK[w.rock[i]] : null, geo = rock && ROCKS[rock];
  const rich = hash2(x, y, w.seed + 4) + w.el[i] + (w.params.minerals - 1) * .4 + (geo ? geo.rich : 0);
  let metal = 'Poor';
  if (rich > 1.2) metal = 'Rich'; else if (rich > .7) metal = 'Fair';
  return {
    x, y, i, biome: b, ok: !B.no && w.siteAt[i] === undefined, taken: w.siteAt[i], region: w.regions[w.region[i]].n,
    seed: (w.seed ^ Math.imul(i + 1, 73856093)) >>> 0, brook: !!w.river[i] || w.rain[i] > .5 || !!B.wet, river: w.river[i], metal,
    marble: geo ? !!geo.flux || hash2(x, y, w.seed + 5) > .7 : hash2(x, y, w.seed + 5) > .45, rock, mark: w.marks ? (markNear(w, i) || {}).id ?? null : null, clay: hash2(x, y, w.seed + 6) > .35, sand: b === 'desert' || b === 'dunes' || hash2(x, y, w.seed + 8) > .5,
    aquifer: hash2(x, y, w.seed + 9) > .72 && w.rain[i] > .3, volcano: !!w.volc[i], hills: w.el[i] > .56, soil: B.soil, wild: w.wild[i], blight: w.blight[i], align, mood: moodN,
    temp: w.temp[i], rain: w.rain[i], risk, danger: dangerWord(risk), foe, home: near(c => c.p === 'mole'),
    traders: Object.keys(PEOPLES).filter(p => PEOPLES[p].trade || p === 'mole').map(p => near(c => c.p === p)).filter(Boolean),
    beast: beast ? beast.id : null, beastD: beast ? Math.round(beast.d) : null, spire: spire && spire.d < 20 ? spire : null,
  };
}

// Search for the best site matching a wish list.
export function findSites(w, want) {
  useWorld(w);
  const out = [];
  for (let i = 0; i < WN; i++) {
    if (isBare(w.biome[i]) || w.siteAt[i] !== undefined) continue;
    if (want.volcano && !w.volc[i]) continue;
    if (want.river && !w.river[i]) continue;
    const s = siteInfo(w, i % WW, (i / WW) | 0);
    if (!s.ok || (want.water && !s.brook) || (want.metal && s.metal !== 'Rich') || (want.safe && s.danger !== 'Low') || (want.warm && s.temp < .4) || (want.sand && !s.sand) || (want.clay && !s.clay) || (want.danger && s.danger !== 'High')) continue;
    out.push(i);
  }
  return out;
}
