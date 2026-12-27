// The lives of the great and the small: callings, friends and rivals, journeys, vengeance, and the names folk earn.
import { rnd, ri, pick } from '../rng.js';
import { wdist } from './dims.js';
import { PEOPLES } from './peoples.js';
import { MARK } from './lands.js';
import { an, record, kill, liveSites, livingFigs } from './history.js';
import { duel, hurt, years } from './battle.js';

const age = (w, f) => w.year - f.born;
const JOBS = {
  mole: ['digger', 'mason', 'brewer', 'smith', 'mushroom farmer', 'lamp-maker', 'jeweller'], hedgehog: ['cook', 'fruit grower', 'cider-maker', 'cart driver', 'herbalist'], vole: ['ferryman', 'net-maker', 'basket-weaver', 'miller', 'river guide'], toad: ['lawyer', 'glass-blower', 'perfume-maker', 'tax collector', 'potter'],
  squirrel: ['archer', 'forester', 'weaver', 'messenger', 'nut seller'], mouse: ['scribe', 'baker', 'bell-ringer', 'healer', 'weaver', 'gardener'], otter: ['boat-builder', 'fisher', 'swimmer', 'singer', 'salt-trader'], badger: ['smith', 'mason', 'shield-maker', 'shepherd', 'judge'],
  weasel: ['raider', 'tracker', 'knife-grinder', 'kidnapper', 'trapper'], fox: ['spy', 'card cheat', 'travelling trader', 'fortune-teller', 'actor'], rat: ['smuggler', 'pickpocket', 'sailor', 'rag seller', 'rope-maker'],
};
export const fame = (w, f, n) => { f.fame = (f.fame || 0) + n; };
export function tie(w, a, b, k) {
  for (const [p, q, z] of [[a, b, k], [b, a, { mentor: 'pupil' }[k] || k]]) {
    p.ties = p.ties || [];
    const old = p.ties.find(t => t.f === q.id);
    if (old) { old.k = z; old.y = w.year; } else { p.ties.push({ f: q.id, k: z, y: w.year }); if (p.ties.length > 8) p.ties.shift(); }
  }
}
const tied = (f, k) => (f.ties || []).filter(t => t.k === k).map(t => t.f);

export function life(w, c, f) {
  const r = w.rng, a = age(w, f);
  if (f.captive) return;
  if (!f.job && a >= 15) f.job = pick(r, JOBS[c.p]);
  if (f.oath) { avenge(w, c, f); if (f.dead !== null) return; }
  if (f.stolen && f.home === undefined && a > 16 && rnd(r) < .03) homecoming(w, c, f);
  if (rnd(r) < .012) company(w, c, f);
  if (rnd(r) < .003 + f.brave * .006 + f.clever * .003) journey(w, c, f);
  if (rnd(r) < .0015 && f.role !== 'commoner') mishap(w, f);
  name(w, f);
}
function company(w, c, f) {
  const r = w.rng, o = pick(r, livingFigs(w, c).filter(q => q !== f && age(w, q) > 14 && !q.captive && q.id !== f.spouse && !(f.ties || []).some(t => t.f === q.id)));
  if (!o) return;
  const older = age(w, f) - age(w, o), loud = f.role !== 'commoner' || o.role !== 'commoner';
  if (older > 14 && age(w, o) < 30) {
    tie(w, o, f, 'mentor'); o.job = f.job;
    if (loud) record(w, 'family', `{f${f.id}}, ${an(f.job || 'wanderer')}, took {f${o.id}} as a pupil.`);
  } else if (Math.abs(f.pious - o.pious) + Math.abs(f.cruel - o.cruel) < .5) {
    tie(w, f, o, 'friend');
    if (loud) record(w, 'family', `{f${f.id}} and {f${o.id}} became close friends ${pick(r, ['over a burnt pie', 'at an inn in a snowstorm', 'while hiding from the same aunt', 'during a very long funeral', 'during a board game'])}.`);
  } else {
    tie(w, f, o, 'rival');
    if (loud) record(w, 'family', `{f${f.id}} and {f${o.id}} fell out over ${pick(r, ['a hedge', 'a recipe', 'a poem', 'who had spoken first', 'an unreturned kettle', 'a question of honour'])}, and never made peace.`);
    if (f.brave > .7 && rnd(r) < .3) { const d = duel(w, f, o); record(w, 'crime', `{f${f.id}} challenged {f${o.id}} to a duel at dawn. ${d.t}`); }
  }
}
// ---- journeys: to landmarks nobody has climbed or crossed, and to far peoples ----
const FEAT = { peak: 'was the first to stand on the top of', volcano: 'looked down into the crater of', river: 'followed every bend of', lake: 'paddled a borrowed bathtub across', isle: 'was the first to land on', stones: 'spent a night at', falls: 'climbed the wet rocks behind', spring: 'took the first bath in', chasm: 'was lowered on a rope into', oak: 'climbed to the top of', cave: 'walked for three days inside' };
function journey(w, c, f) {
  const r = w.rng, home = w.sites[f.site ?? c.sites[0]];
  if (!home || age(w, f) > 65) return;
  const l = (w.marks || []).filter(m => wdist(m.at, home.at) < 26), m = l.length ? pick(r, l) : null;
  if (rnd(r) < .1 && f.id !== c.leader) { kill(w, f, 'lost on a journey'); record(w, 'death', `{f${f.id}} set out from {s${home.id}} ${m ? `for {l${m.id}}` : 'one morning'}, and was never seen again.`); return; }
  if (m && rnd(r) < .6) {
    if (m.by === undefined) { m.by = f.id; m.y = w.year; fame(w, f, 1); if (f.role === 'commoner') f.role = 'explorer'; record(w, 'travel', `{f${f.id}}, from {s${home.id}}, ${FEAT[m.k]} {l${m.id}}.`, ['peak', 'isle'].includes(m.k) && rnd(r) < .25 ? 1 : 0); } else if (f.role !== 'commoner') record(w, 'travel', `{f${f.id}} went to see {l${m.id}}${/^(Mount|Lake|Loch|the Isle)/.test(m.n) ? '' : `, ${an(MARK[m.k])},`} and ${pick(r, ['was not impressed', 'carved a name on it', 'came home with a cough', 'would not speak of it', 'painted it badly'])}.`);
    return;
  }
  const far = pick(r, w.live.filter(s => s.pop > 0 && s.civ !== c.id && s.kind !== 'spire'));
  if (!far) return;
  const o = w.civs[far.civ];
  if (PEOPLES[o.p].foe && !PEOPLES[c.p].foe) { if (rnd(r) < .5) { f.captive = { by: o.id, y: w.year }; w.captives.push(f.id); record(w, 'travel', `{f${f.id}} walked into {s${far.id}} with a white flag, and was put in a cage.`); } return; }
  if (rnd(r) < .12 && f.id !== c.leader && f.id !== c.general && c.live.length > 6) {
    c.live.splice(c.live.indexOf(f.id), 1); o.live.push(f.id);
    f.civ = o.id; f.site = far.id;
    record(w, 'travel', `{f${f.id}} travelled to {s${far.id}} for a week, and stayed for life.`);
  } else if (f.role !== 'commoner' || rnd(r) < .2) record(w, 'travel', `{f${f.id}} spent a year in {s${far.id}} and came home with ${pick(r, ['a new way to pickle onions', 'a shocking hat', 'three songs and a debt', 'a chest of seeds', 'strong opinions', 'half of a map'])}.`);
}
function mishap(w, f) {
  const r = w.rng, h = hurt(w, f, null, 'mishap');
  if (h && h.gone && h.p !== 'jaw') record(w, 'family', `{f${f.id}} lost their ${h.p} ${pick(r, ['under a cart wheel', 'to a big fish in a pond', 'to frostbite', 'in a slamming door', 'in a kitchen accident'])}${h.nick ? `, and was called ${f.called} after that` : ''}.`);
}
function homecoming(w, c, f) {
  const r = w.rng, p = f.parents.map(i => w.figs[i]).find(q => q && q.civ !== c.id), home = p && w.civs[p.civ];
  f.home = 0;
  if (!home || !home.alive || rnd(r) < .4) return;
  const k = c.live.indexOf(f.id);
  if (k < 0) return;
  c.live.splice(k, 1); home.live.push(f.id);
  f.civ = home.id; f.home = w.year; f.site = (liveSites(w, home)[0] || {}).id ?? null; f.role = 'hero'; fame(w, f, 2);
  record(w, 'family', `{f${f.id}}, who was stolen as a child, heard ${pick(r, ['an old lullaby', 'their real name', 'the name of their old home', 'a story about their mother'])} from a prisoner, and led ${ri(r, 3, 30)} prisoners out of {c${c.id}} and home to {c${home.id}}.`, 1);
}
// ---- vengeance ----
export function oathAgainst(w, dead, by) {
  if (!by || by.dead !== null) return;
  const r = w.rng, l = [dead.spouse, ...dead.kids, ...dead.parents, ...tied(dead, 'friend')].filter(i => i !== null && i !== undefined && i !== by.id).map(i => w.figs[i]).filter(q => q.dead === null && !q.oath && !q.captive && age(w, q) > 11);
  const f = l.sort((a, b) => b.brave - a.brave)[0];
  if (!f || f.brave < .4 || rnd(r) > .55) return;
  f.oath = { on: by.id, for: dead.id, y: w.year };
  record(w, 'oath', `{f${f.id}} swore at the grave of {f${dead.id}} to take revenge on {f${by.id}}.`);
}
function avenge(w, c, f) {
  const r = w.rng, t = w.figs[f.oath.on], n = w.year - f.oath.y;
  if (t.dead !== null) { record(w, 'oath', `{f${f.id}} heard that {f${t.id}} was already dead, and ${pick(r, ['did not know what to do with the news', 'put away the knife', 'cried without knowing why', 'went back to work'])}.`); f.oath = null; return; }
  if (age(w, f) < 17 || rnd(r) > .1) return;
  if (f.pious > .7 && f.cruel < .4 && rnd(r) < .5) { record(w, 'oath', `After ${years(n)}, {f${f.id}} found {f${t.id}}, and forgave them.`, rnd(r) < .3 ? 1 : 0); tie(w, f, t, 'friend'); f.oath = null; return; }
  const last = f.oath.for;
  f.oath = null;
  const d = duel(w, f, t), how = d.win === f ? `found {f${t.id}} and took revenge for {f${last}}` : `tried to take revenge on {f${t.id}} for {f${last}}, but lost the fight`;
  record(w, 'oath', `After ${years(n)}, {f${f.id}} ${how}. ${d.t}`, d.dead && t.role !== 'commoner' ? 1 : 0);
}
// ---- names that are earned ----
function name(w, f) {
  if (f.called || (f.fame || 0) + f.kills * .5 < 4) return;
  const r = w.rng;
  let l = ['the Much-Travelled', 'the Well-Remembered', 'the Tireless'];
  if (f.role === 'monster-slayer') l = ['Monster-Bane', 'the Unafraid']; else if (f.kills > 5) l = ['the Red-Pawed', 'the Reaper', 'Widow-Maker']; else if (f.kills > 1) l = ['the Shield of the Weak', 'Steady-Paw', 'the Grim'];
  if (/inventor|scholar|healer/.test(f.role)) l = ['the Wise', 'the Lamp', 'Ink-Paw'];
  f.called = pick(r, l);
  record(w, 'culture', `People began to call {f${f.id}} “${f.called}”.`);
}
