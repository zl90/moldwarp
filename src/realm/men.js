// The fighters of the vermin: what a horde brings to the field, and how large it must be.
import { UNITS, ITEMS, M } from '../data.js';
import { rnd, ri, pick } from '../rng.js';
import { TRAITS, PEO } from '../sim/warlord.js';
import { hordeName, fresh } from '../world/peoples.js';

const ARMS = ['sword', 'axe', 'spear', 'maul', 'dagger'];
const CAPTAINS = ['Rusktooth', 'Splitear', 'Vane', 'Mags', 'Dregg', 'Sallow', 'Nettleback', 'Hobb', 'Skewer', 'Marl'];
const LORDS = ['Skarn', 'Vorgle', 'Mirka', 'Drusk', 'Sable', 'Ragna', 'Hexley', 'Grimma', 'Korrow', 'Vashti', 'Snell', 'Ulric', 'Brannoc', 'Tesk', 'Yarrow', 'Gorsk', 'Hagga', 'Lothar', 'Morwen', 'Pike', 'Quillon', 'Rusk', 'Shale', 'Thane', 'Urda', 'Varg', 'Wrenna', 'Zoltan', 'Bracken', 'Cinder', 'Dagna', 'Eskil', 'Fenrick', 'Ivor', 'Jorund'];
const BY = ['Halfgrin', 'of the Nine Knives', 'Candlesnuff', 'the Unbidden', 'Greytooth', 'Coldbroth', 'the Second-Worst', 'Doorbreaker', 'Never-Full', 'Sootmantle', 'the Patient', 'Three-Crows', 'Long-Shadow', 'the Hammer', 'Red-Eye', 'of the Black Ford', 'Ironbelly', 'the Quiet'];
const KIND = { weasel: 'weasel', fox: 'foxguard', rat: 'rat', stoat: 'weasel', wildcat: 'rat' };
function metalOf(y) {
  if (y > 2) return 'iron';
  return y > 0 ? 'bronze' : 'copper';
}
const wearing = (t, m, q = 0) => [ITEMS[t].wear || t, { t, m: M[m], ...(q ? { q } : {}) }];
// y: how hard the times are, from 0. Each fighter is a record like those of the players.
export function hordeMen(R, nid, n, p, y, o = {}) {
  const l = [], metal = metalOf(y), kind = KIND[p] || 'weasel';
  for (let k = 0; k < n; k++) {
    let kk = kind;
    if (k === 0 && y > 0) kk = 'stoat'; else if (y > 1 && k % 7 === 6) kk = 'wildcat'; else if (k % 3 === 2) kk = pick(R, ['weasel', 'rat', 'foxguard']);
    const r = { uid: nid(), k: kk, name: `a ${UNITS[kk].n}`, lvl: Math.min(9, y + ri(R, 0, y ? 2 : 0)), blood: 100, arms: [], sk: {} };
    if (y > 2 && k % 5 === 4) r.sapper = 1;
    if (kk === 'stoat') { r.name = `Captain ${pick(R, CAPTAINS)}`; r.lvl += 3; if (o.sworn) r.title = `sworn to ${o.sworn}`; }
    if (kk !== 'wildcat') {
      if (k % 4 === 3) { r.arms.push(wearing('bow', 'oak')); r.ammo = 14; } else r.arms.push(wearing(pick(R, ARMS), metal));
      if (rnd(R) < .3 + y * .12) r.arms.push(wearing('helm', metal));
      if (rnd(R) < .15 + y * .1) r.arms.push(wearing('mail', y > 2 ? metal : 'hide'));
      if (rnd(R) < .4) r.arms.push(wearing('shield', 'oak'));
    }
    l.push(r);
  }
  return l;
}
export function newLord(R, taken = [], hordes = []) {
  let n = '';
  for (let k = 0; k < 40; k++) { n = `${pick(R, LORDS)} ${pick(R, BY)}`; if (!taken.some(t => t.split(' ')[0] === n.split(' ')[0])) break; }
  return { n, sp: pick(R, Object.keys(PEO)), horde: fresh(() => hordeName(R), t => hordes.includes(t)), trait: pick(R, Object.keys(TRAITS)), scars: [] };
}
export function lordRecord(R, nid, lord, y, power) {
  const metal = y > 1 ? 'iron' : 'bronze';
  return {
    uid: nid(), k: 'warlord', name: lord.n, lvl: Math.min(13, 4 + y + power), blood: 100, sk: {}, lord: 1, boss: 1, sp: lord.sp, desc: `Leader of ${lord.horde}. ${TRAITS[lord.trait][0]}.`, ...(lord.trait === 'brutal' ? { pwx: 1.35 } : {}),
    arms: [wearing(pick(R, ['sword', 'axe', 'spear']), metal, 2), wearing('helm', metal, 1), wearing('mail', y > 0 ? metal : 'hide', 1), wearing('shield', 'oak', 1)],
  };
}
