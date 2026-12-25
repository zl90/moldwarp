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
  return { world: s.value, R: newRealm(s.value, o) };
}
