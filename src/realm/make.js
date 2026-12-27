// Making the world of a new realm.
import { genTerrain, DEFAULTS } from '../world/terrain.js';
import { startHistory, stepYear } from '../world/history.js';
import { newRealm } from './state.js';

export function* growWorld(seed, size, years) {
  const w = genTerrain(seed, { ...DEFAULTS, size });
  startHistory(w, years);
  while (w.year < years) { stepYear(w); yield w.year / years; }
  return w;
}
export function makeRealm(o) {
  const g = growWorld(o.seed, o.rules.size || 'small', o.rules.years || 100);
  let s = g.next();
  while (!s.done) s = g.next();
  slim(s.value);
  return { world: s.value, R: newRealm(s.value, o) };
}
// Every player downloads the world once. The tables of a vast one are rounded to steps that nobody can see, which halves the download.
const LAYERS = { el: 512, rain: 256, temp: 256, wild: 256, blight: 256, soil: 128, flow: 8 };
function slim(w) {
  if (w.ww * w.wh < 30000) return;
  for (const [k, n] of Object.entries(LAYERS)) for (let i = 0; i < w[k].length; i++) w[k][i] = Math.round(w[k][i] * n) / n;
  for (const k of ['drain', 'push', 'plate']) delete w[k]; // only the making of the land needs these
}
