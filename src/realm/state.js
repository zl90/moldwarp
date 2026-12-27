// What a shared realm knows: the sides, their hosts, who holds which square, and the tale so far.
import { makeRng, ri, pick, rnd } from '../rng.js';
import { PEOPLES } from '../world/peoples.js';
import { mightOf, recordOf } from '../sim/men.js';
import { newLord, lordRecord, hordeMen } from './men.js';
import { apart, around } from './map.js';
import { RANK_LAND } from './lots.js';

export const DAY = 60; // beats in a day of the game
export const WILD_SIDE = 1;
export const COLORS = ['#f0b040', '#60c8f0', '#90d860', '#e080d0', '#f07850', '#a090f8', '#50d8b0', '#f0e070', '#d8a078', '#80b0ff', '#c8e8a0', '#f8a0a0'];
export function freshColor(R) { // the color that the fewest players have
  const n = new Map(COLORS.map(c => [c, 0]));
  for (const s of Object.values(R.sides)) if (n.has(s.col)) n.set(s.col, n.get(s.col) + 1);
  return COLORS.reduce((a, c) => (n.get(c) < n.get(a) ? c : a));
}
const LORD_COLORS = ['#c02838', '#8a2a8c', '#b04a14', '#5a2ab0', '#8c1c50', '#a03030', '#702a9c', '#a83a1c', '#9c2468'];
export const VISITORS = 60; // fighters of others that one burrow has room for
export const RULES = {
  pvp: false, size: 'small', years: 100, cap: 100,
  window: 8 * 3600, // beats that a sleeping burrow has before an assault
  grace: 120, warn: 60, truce: 12 * 3600, shieldDays: 28, shieldFolk: 12, hosts: 3, stale: 30 * 24 * 3600, guild: 12,
};
export function newRealm(world, o = {}) {
  const R = {
    v: 1, id: o.id || 'realm', name: o.name || world.name, seed: world.seed, rules: { ...RULES, ...(o.rules || {}) }, t: 0, nid: 10, rng: makeRng(world.seed ^ 0x51de), speed: 1,
    sides: {}, hosts: [], land: {}, sites: {}, lots: {}, slain: [], fights: [], sieges: [], guilds: {}, news: [], chat: [], age: { n: 1, t0: 0, over: 0 },
  };
  R.sides[WILD_SIDE] = { id: WILD_SIDE, kind: 'wild', n: 'Raiders', team: 'wild', col: '#a86848' };
  for (const s of world.sites) if (s.pop > 0) R.sites[s.id] = { pop: s.pop, side: 0 };
  riseLords(R, world);
  return R;
}
export const nid = R => R.nid++;
export const isFoe = (w, s) => PEOPLES[w.civs[s.civ].p].foe;
export const lordsOf = R => Object.values(R.sides).filter(s => s.kind === 'lord');
export const livingLords = R => lordsOf(R).filter(s => !s.dead);
export const playersOf = R => Object.values(R.sides).filter(s => s.kind === 'player' && s.seat !== null);
// Who has a place on this server for good: everybody with a burrow or a guild, unless they stayed away for too long.
export const holdersOf = R => Object.values(R.sides).filter(s => s.kind === 'player' && (s.seat !== null || s.guild) && R.t - (s.seen || s.born || 0) <= R.rules.stale);
export const siteOn = (R, w, sq) => { const id = w.siteAt[sq]; return id === undefined || !R.sites[id] ? null : w.sites[id]; };
export const seatOf = (R, sq) => playersOf(R).find(s => s.seat === sq);
// Six warlords at most in a small world, and about thirty in a vast one, so that nobody lives far from all of them.
export const lordsWanted = (squares, players) => Math.max(1, Math.min(Math.max(6, Math.round(squares / 3600)), Math.round(squares / 1100) + 1 + Math.floor(players / 12)));
// Warlords rise in the largest towns of the vermin, well apart from each other.
export function riseLords(R, w) {
  const foes = w.sites.filter(s => R.sites[s.id] && R.sites[s.id].pop > 0 && !R.sites[s.id].side && isFoe(w, s)).sort((a, b) => R.sites[b.id].pop - R.sites[a.id].pop || a.id - b.id);
  const l = [], want = lordsWanted(w.ww * w.wh, playersOf(R).length), wide = Math.min(w.ww / 5, Math.sqrt(w.ww * w.wh / want) * .75);
  for (const gap of [wide, 6, 0]) for (const s of foes) if (l.length < want && !l.includes(s) && l.every(q => apart(w, q.at, s.at) >= gap)) l.push(s);
  for (const s of l) {
    const id = nid(R), lord = newLord(R.rng, lordsOf(R).map(q => q.n), lordsOf(R).map(q => q.lord.horde));
    R.sides[id] = { id, kind: 'lord', n: lord.n, lord, team: 'wild', col: LORD_COLORS[(id + R.age.n) % LORD_COLORS.length], seat: s.at, site: s.id, power: R.age.n - 1, next: R.t + DAY * ri(R.rng, 9, 14), slain: 0, dead: 0, man: 0 };
    R.sites[s.id].side = id;
    R.land[s.at] = id;
    for (const sq of around(w, s.at)) if (R.land[sq] === undefined && !seatOf(R, sq)) R.land[sq] = id;
    for (const sq of around(w, s.at)) for (const q of around(w, sq)) if (R.land[q] === undefined && !seatOf(R, q) && rnd(R.rng) < .6) R.land[q] = id;
  }
}
export const landOf = (R, side) => { let n = 0; for (const k in R.land) if (R.land[k] === side) n++; return n; };
export const landLimit = s => 10 + (s.folk || 0) + (s.hold || 0) * RANK_LAND + ((s.boons || []).includes('peak') ? 5 : 0);
export const hostLimit = (R, s) => R.rules.hosts + ((s.boons || []).includes('stones') ? 1 : 0);
export const partiesOf = (R, side) => R.hosts.filter(h => h.side === side && h.lot === undefined); // the guards of a fort are no war party
export const townsOf = (R, side) => Object.keys(R.sites).filter(k => R.sites[k].side === side);
export const scoreOf = (R, s) => (s.pts ?? landOf(R, s.id)) + townsOf(R, s.id).length * 10 + (s.lords || 0) * 25 + (s.beasts || 0) * 15 + Object.values(R.sides).filter(q => q.tribute && q.tribute.to === s.id && q.tribute.until > R.t).length * 15;
export const hostile = (R, a, b) => { const p = R.sides[a], q = R.sides[b]; return !!p && !!q && p.team !== q.team; };
export const hostsAt = (R, sq) => R.hosts.filter(h => h.at === sq);
export const countOf = h => h.bands.reduce((n, b) => n + b.men.length, 0);
export const menOfHost = h => h.bands.flatMap(b => b.men);
export const mightOfHost = h => menOfHost(h).reduce((n, m) => n + mightOf(m), 0);
export function addHost(R, side, at, n, bands, o = {}) {
  const h = { id: nid(R), side, n, at, from: at, path: [], due: 0, k: 'camp', since: R.t, goal: null, bands, ...o };
  R.hosts.push(h);
  return h;
}
export const dropHost = (R, h) => { const k = R.hosts.indexOf(h); if (k >= 0) R.hosts.splice(k, 1); };
export function tell(R, txt, lvl = 0, side = 0) {
  R.news.push({ id: nid(R), t: R.t, txt: txt[0].toUpperCase() + txt.slice(1), lvl, side });
  if (R.news.length > 120) R.news.shift();
}
export const guardOf = (pop, lord) => Math.max(4, Math.min(26, Math.round(4 + pop / 14))) + (lord ? 4 : 0);
// The fighters who hold a town. A warlord who is at home leads them.
export function garrison(R, w, s) {
  const o = R.sites[s.id], own = o.side ? R.sides[o.side] : null, lord = own && own.kind === 'lord' ? own : null, y = Math.min(5, R.age.n - 1 + Math.floor((R.t - R.age.t0) / (DAY * 56)));
  const n = guardOf(o.pop, lord), men = hordeMen(R.rng, () => nid(R), n, w.civs[s.civ].p, y, { sworn: lord && !lord.dead ? lord.n : '' });
  if (lord && !lord.dead && !R.hosts.some(h => h.side === lord.id && menOfHost(h).some(m => m.lord))) men.unshift(chief(R, lord, y));
  return addHost(R, lord ? lord.id : WILD_SIDE, s.at, `The guards of ${s.n}`, [{ n: 'Guard', men }], { k: 'guard', site: s.id });
}
export function chief(R, side, y) {
  const r = lordRecord(R.rng, () => nid(R), side.lord, y, side.power);
  side.man = r.uid;
  if (side.wounds) r.blood = 70;
  return r;
}
// Time heals those who rest in camp.
export function rest(R) {
  for (const h of R.hosts) {
    if (h.k !== 'camp' && h.k !== 'guard') continue;
    const good = (R.sides[h.side].boons || []).includes('spring') ? 2 : 1;
    for (let k = 0; k < good; k++) for (const m of menOfHost(h)) {
      m.blood = Math.min(100, (m.blood ?? 100) + 6);
      if (m.numb) m.numb = 0;
      if (!m.wo || !m.wo.length) continue;
      for (const o of m.wo) { o.bl = 0; o.t -= 600; if (o.lv < 4 && rnd(R.rng) < .25) o.lv--; }
      m.wo = m.wo.filter(o => o.lv > 0);
    }
  }
}
export const chance = (R, p) => rnd(R.rng) < p;
export { pick, ri, recordOf };
