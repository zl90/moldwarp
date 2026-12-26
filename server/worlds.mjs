// The worlds that a server can run. A server runs one of them, and 100 players have room in it.
import { makeRng, pick, ri } from '../src/rng.js';

export const PLACES = 100;
export const WORLDS = [
  { id: 'free', name: 'The Free Burrows', about: 'All players fight together against the enemy warlords.', seed: 41207, rules: { pvp: false, size: 'small', years: 100, cap: PLACES } },
  { id: 'rivals', name: 'The Rival Hills', about: 'Players can attack each other. Join a guild to have allies.', seed: 90113, rules: { pvp: true, size: 'small', years: 100, cap: PLACES } },
];
const FIRST = ['Quiet', 'Windy', 'Amber', 'Hollow', 'Mossy', 'Distant', 'Copper', 'Misty', 'Thorny', 'Drowsy', 'Golden', 'Crooked'], LAST = ['Hills', 'Downs', 'Fells', 'Marches', 'Woods', 'Meadows', 'Dales', 'Banks', 'Moors', 'Heights'];
// A world of its own for a server that somebody starts at home.
export function ownWorld(seed, o = {}) {
  const r = makeRng(seed);
  return { name: `The ${pick(r, FIRST)} ${pick(r, LAST)}`, about: o.pvp ? 'A server on your network. Players can attack each other.' : 'A server on your network. All players fight together against the enemy warlords.', seed: ri(r, 1, 1e9), rules: { pvp: !!o.pvp, size: 'small', years: 100, cap: PLACES } };
}
