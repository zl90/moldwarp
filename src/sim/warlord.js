// The warlord: a named enemy with a horde, a temper and a long memory. They send for tribute, march with drums, and come back.
import { ITEMS, TPD, itemValue, itemName } from '../data.js';
import { rnd, ri, pick, hypot } from '../rng.js';
import { say, addItem, delItem, folk, chronicle, year, day, sound, X, Y } from './core.js';
import { addUnit, think, dreamed, train } from './units.js';
import { health } from './body.js';
import { line } from './combat.js';
import { edge, band, arm } from './foes.js';
import { countFood, countDrink } from './match.js';
import { sellable, freed } from './visitors.js';
import { befriend, askBell } from './bell.js';
import { hordeName } from '../world/peoples.js';

export const TRAITS = {
  cunning: ['Cunning', 'Attacks from two sides at once.'], brutal: ['Brutal', 'Hits harder than other warlords, but brings fewer fighters.'], greedy: ['Greedy', 'Wants more tribute, but stays away longer if you pay.'],
  superstitious: ['Superstitious', 'Some of the raiders run away when your great bell rings.'], proud: ['Proud', 'Never runs from a fight, and goes after whoever carries a famous weapon.'],
};
const NAMES = ['Skarn', 'Vorgle', 'Mirka', 'Drusk', 'Sable', 'Ragna', 'Hexley', 'Grimma', 'Korrow', 'Vashti', 'Snell', 'Ulric'], BY = ['Halfgrin', 'of the Nine Knives', 'Candlesnuff', 'the Unbidden', 'Greytooth', 'Coldbroth', 'the Second-Worst', 'Doorbreaker', 'Never-Full', 'Sootmantle'];
const SCARS = ['a notched ear', 'a limp', 'one white eye', 'a broken fang', 'a burned tail', 'a scar from brow to chin'];
export const PEO = { stoat: 'stoat', fox: 'fox', weasel: 'weasel', wildcat: 'wildcat', rat: 'rat' };
const wait = (G, a, b) => G.tick + Math.round(TPD * (a + rnd(G.rng) * (b - a)));

export function newLord(G) {
  const R = G.rng;
  G.lord = { n: `${pick(R, NAMES)} ${pick(R, BY)}`, sp: pick(R, Object.keys(PEO)), horde: hordeName(R), trait: pick(R, Object.keys(TRAITS)), plan: 'rumor', next: wait(G, 3, 6), t: G.tick, met: 0, paid: 0, refused: 0, power: 0, scars: [], dead: 0, by: '', ask: null };
  const L = G.lord;
  say(G, `A warlord is coming this way: ${L.n}, a ${PEO[L.sp]} who leads ${L.horde}. Prepare your squads, and see More, then The warlord.`, 1, -1, 'world');
}
// ---- the days between ----
export function lordDay(G) {
  const L = G.lord, n = folk(G).length;
  if (G.peace) { if (L && !L.dead) { L.next += TPD; if (L.ask) L.ask.end += TPD; } return; }
  if (!L) { if ((n >= 12 || G.wealth > 8000) && day(G) >= 18 && !G.raid && rnd(G.rng) < .16) newLord(G); return; }
  if (L.dead) { if (G.tick - L.dead > TPD * 56) G.lord = null; return; }
  if (L.plan === 'siege') { if (!G.raid) endSiege(G); return; }
  if (L.plan === 'asked') { if (G.tick > L.ask.end) reply(G, false, true); return; }
  if (L.plan === 'march') {
    if (G.tick >= L.next) siege(G); else if (L.next - G.tick < TPD * 1.6) drums(G);
    return;
  }
  if (G.tick >= L.next && !G.raid) demand(G);
}
function drums(G) {
  const L = G.lord;
  sound(G, 'drum');
  say(G, `${L.n} will attack in a day or two! You can hear the war drums. Get your squads and traps ready.`, 2, -1, 'fight');
  for (const u of folk(G)) think(G, u, 'drums', 'was scared by the war drums', u.fa.nerve > 60 ? -2 : -7, 3);
}
// ---- the letter ----
const SPARE = ['goods', 'gems', 'dress', 'bars', 'cloth', 'drink', 'food', 'furn', 'cont'];
const priceTag = G => Math.round(Math.max(60, Math.min(5000, G.wealth * .035)) * (1 + G.lord.paid * .3) * (G.lord.trait === 'greedy' ? 1.6 : 1));
// What the steward would send: trinkets first, and never the last of the food or drink.
export function tributeOf(G, v = G.lord && G.lord.ask ? G.lord.ask.v : 0) {
  const n = folk(G).length, l = sellable(G).filter(it => SPARE.includes(ITEMS[it.t].cat) && !it.hero && it.t !== 'panel' && it.t !== 'bell').sort((a, b) => SPARE.indexOf(ITEMS[a.t].cat) - SPARE.indexOf(ITEMS[b.t].cat) || itemValue(b) - itemValue(a) || a.id - b.id);
  let food = countFood(G) - n * 3, drink = countDrink(G) - n * 3, sum = 0;
  const out = [];
  for (const it of l) {
    if (sum >= v) break;
    if (ITEMS[it.t].cat === 'food') { if (food < it.n) continue; food -= it.n; }
    if (ITEMS[it.t].cat === 'drink') { if (drink < it.n) continue; drink -= it.n; }
    out.push(it); sum += itemValue(it);
  }
  return { list: out, sum, ok: sum >= v };
}
export function tributeWords(list) {
  const m = new Map();
  for (const it of list) { const k = itemName({ ...it, n: 1, q: 0, name: undefined, deco: undefined }); m.set(k, (m.get(k) || 0) + it.n); }
  const l = [...m].sort((a, b) => b[1] - a[1]), s = l.slice(0, 5).map(([k, n]) => (n > 1 ? `${n} × ${k}` : k));
  return s.join(', ') + (l.length > 5 ? `, and ${l.length - 5} other kinds` : '');
}
function demand(G) {
  const L = G.lord, v = priceTag(G), id = G.nid++;
  L.plan = 'asked'; L.ask = { v, id, end: G.tick + TPD * 3 };
  G.petitions.push({ id, k: 'tribute', side: [], t: G.tick, n: `${L.n} wants tribute (goods as a payment) worth ${v} acorns. Read the letter to see how much time you have.` });
  say(G, `${L.n} ${L.met || L.paid ? 'again ' : ''}wants goods worth ${v} acorns, or there will be an attack. You have three days to answer. See More, then The warlord.`, 2, -1, 'fight');
}
export function reply(G, yes, silent) { // the player’s answer, or none in time
  const L = G.lord;
  if (!L || !L.ask) return false;
  const pay = yes ? tributeOf(G) : null;
  if (yes && !pay.ok) return false;
  G.petitions = G.petitions.filter(p => p.id !== L.ask.id);
  L.ask = null;
  if (yes) {
    for (const it of pay.list) delItem(G, it);
    L.paid++; L.plan = 'away'; L.next = wait(G, 12, 20) + (L.trait === 'greedy' ? TPD * 8 : 0);
    say(G, `You paid the tribute. ${L.n} will stay away for at least 12 days.`, 1);
    for (const u of folk(G)) think(G, u, 'tribute', `is ashamed that we paid ${L.n}`, u.fa.pride > 55 ? -10 : -5, 8);
    return true;
  }
  L.refused++; L.plan = 'march'; L.next = wait(G, 2, 4);
  say(G, silent ? `You did not answer ${L.n} in time. The raiders will attack in 2 to 4 days.` : `You refused, and sent ${L.n} a boiled turnip. The raiders will attack in 2 to 4 days.`, 1, -1, 'fight');
  for (const u of folk(G)) think(G, u, 'defiant', `is proud that we stood up to ${L.n}`, u.fa.nerve > 45 ? 8 : -3, 6);
  return true;
}
// ---- the siege ----
export function siege(G, force) {
  const L = G.lord, R = G.rng, y = year(G), e = edge(G);
  if (G.raid || e < 0) { L.next = G.tick + TPD; return false; }
  const small = L.trait === 'brutal' ? .7 : 1, n = force || Math.min(30, Math.max(2, Math.round((folk(G).length * (.14 + y * .06) + L.power) * small))), until = G.tick + TPD * 4;
  const kind = { stoat: 'weasel', fox: 'foxguard', weasel: 'weasel', wildcat: 'rat', rat: 'rat' }[L.sp];
  let far = e;
  if (L.trait === 'cunning' && n > 3) for (let k = 0; k < 14; k++) { const q = edge(G); if (q >= 0 && hypot(X(q) - X(e), Y(q) - Y(e)) > hypot(X(far) - X(e), Y(far) - Y(e))) far = q; }
  const half = far === e ? n : Math.ceil(n / 2);
  band(G, e, half, kind, until, y);
  if (half < n) band(G, far, n - half, kind, until, y);
  const metal = y > 1 ? 'iron' : 'bronze', u = addUnit(G, 'warlord', e, { name: L.n, until, raid: 1, lord: 1, boss: 1, sp: L.sp, lvl: Math.min(12, 4 + y + L.power), pwx: L.trait === 'brutal' ? 1.35 : 1, desc: lordDesc(L) });
  arm(G, u, pick(R, ['sword', 'axe', 'spear']), metal, 2); arm(G, u, 'helm', metal, 1); arm(G, u, 'mail', y > 0 ? metal : 'hide', 1); arm(G, u, 'shield', 'oak', 1);
  G.raid = { n: n + 1, k0: G.stats.deaths, civ: null, t: G.tick, lord: 1 };
  G.stats.raids = (G.stats.raids || 0) + 1;
  G.lastRaid = G.tick;
  L.plan = 'siege'; L.met++;
  sound(G, 'drum');
  say(G, `${L.n} is attacking with ${n} raiders!${half < n ? ' They come from two sides!' : ''} Sound the alarm, or send your squads to fight.`, 2, e, 'fight');
  askBell(G, 'danger');
  chronicle(G, `${L.n} and ${L.horde} marched on {s${G.home}} with ${n} warriors.`);
  return true;
}
export const lordDesc = L => `Leader of ${L.horde}. ${TRAITS[L.trait][0]}.${L.scars.length ? ` Has ${L.scars.join(' and ')} from earlier attacks.` : ''}`;
export function siegeWatch(G) { // often, while the horde is here
  const L = G.lord, u = G.units.find(q => q.lord && !q.gone);
  if (!L || L.dead || !u || L.trait === 'proud' || u.until <= G.tick || health(u) > .6) return;
  u.until = G.tick;
  scar(G, L);
  line(G, `${u.name} runs from the fight.`, u);
  say(G, `${L.n} is hurt and is running away! Kill them before they reach the edge of the map, or they will come back stronger.`, 1, u.i, 'fight');
}
function scar(G, L) { const l = SCARS.filter(s => !L.scars.includes(s)); if (l.length) L.scars.push(pick(G.rng, l)); }
function endSiege(G) {
  const L = G.lord;
  L.plan = 'away'; L.power = Math.min(6, L.power + 1); L.next = wait(G, 16, 28);
  say(G, `The attack is over, but ${L.n} is alive and will come back stronger.`, 1, -1, 'fight');
}
export function lordFalls(G, u, by) {
  const L = G.lord;
  if (!L || L.dead) return;
  L.dead = G.tick; L.by = by ? by.name : 'a trap'; L.plan = 'dead';
  for (const q of G.units) if (q.raid && !q.gone && q !== u) q.until = G.tick;
  if (G.raid) G.raid.over = 1;
  chronicle(G, `${L.n}, who led ${L.horde}, was slain at {s${G.home}} by ${L.by}.`);
  say(G, `${L.n} is dead! You won, and all the raiders are running away.`, 2, u.i, 'fight');
  addItem(G, 'relic', 'linen', u.i, { name: `the banner of ${L.horde}`, desc: `Torn cloth on a broken pole. It flew over ${L.horde} until ${L.n} fell at ${G.name}.`, val: 900, q: 3 });
  for (const m of folk(G)) think(G, m, 'lordfall', `saw the end of ${L.n}`, 20, 21);
  if (by && by.k === 'mole') { dreamed(G, by, 'hero'); train(G, by, 'leader', 300); think(G, by, 'slayer', `brought down ${L.n}`, 25, 40); }
  befriend(G, 8);
  G.feastNext = 0;
  const n = ri(G.rng, 2, 4);
  G.petitions.push({ id: G.nid++, k: 'captives', c: n, side: [], t: G.tick, n: `${n} captives of ${L.horde} are free now. They ask to live in your burrow.` });
}
export function welcome(G, p, yes) {
  if (!yes) { for (const m of folk(G)) think(G, m, 'refused', 'saw us turn away freed captives', m.fa.kind > 50 ? -9 : -3, 7); return; }
  const n = freed(G, p.c);
  if (n) for (const m of folk(G)) think(G, m, 'freed', 'gave a home to freed captives', 7, 8);
}
