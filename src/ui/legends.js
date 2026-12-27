// World history: a front page with the famous names, a chapter for each age, lists with pictures, and a page for everything.
import { plain } from '../world/history.js';
import { FIELD } from '../world/realms.js';
import { useWorld } from '../world/dims.js';
import { $, chips, sheet, redraw, on } from './dom.js';
import { T, rich, count, num, span, index, of, siteLine, placeKind, CURSE, squares, isLeader, roleOf, one, lived, deed, fameOf, danger, whereIs, battleWinner, warWinner, an, folkPic, signPic, picOf, KIND, evs, tile, tiles, stats, pips, getRef, ageName, liveSites, civPeople, esc, cap, btn, ic, MARK, PEOPLES, BIOMES } from './talebits.js';
import { PAGES } from './talepages.js';
import { replay, playReplay, stopReplay } from './replay.js';

const TITLE = 'World history', PER = 24, ROWS = 40;
const st = { tab: 'story', sub: {}, page: 0, kind: '', all: false, q: '' };
let BACK = null, trail = [], left = 0; // the pages that are open under this one, and how far each was scrolled

// ---------- the lists behind the tabs ----------
const by = f => (a, b) => f(b) - f(a);
const ranked = (l, f) => l.map(o => [f(o), o]).filter(q => q[0] > 0).sort((a, b) => b[0] - a[0]).map(q => q[1]);
const person = f => tile(`f${f.id}`, f.n, deed(f), { more: `${cap(one(f))}. ${lived(f)}` });
const beast = b => tile(`b${b.id}`, b.n, `${cap(b.body)}, ${count(b.kills, 'victim')}`, { cls: 'tall', more: b.alive ? `Alive in ${T.w.regions[T.w.region[b.home]].n}` : `Died in year ${b.died}`, tone: b.alive ? 'ill' : '' });
const relic = a => tile(`a${a.id}`, a.n, `${cap(a.type)}, made in year ${a.made}`, { cls: 'tall', more: whereIs(a) });
function war(v) {
  const w = T.w, win = warWinner(v);
  let end = `Won by ${win === null ? '' : w.civs[win].n}`;
  if (win === null) end = v.end === null ? 'Still being fought' : 'Nobody won';
  return btn(`<span class="duo">${folkPic(w.civs[v.a].p)}${ic('sword')}${folkPic(w.civs[v.b].p)}</span><span class="grow"><b>${esc(cap(v.n))}</b><small>${esc(cap(w.civs[v.a].n))} against ${esc(w.civs[v.b].n)}</small><small>${span(v)}. ${num(v.dead)} died. ${esc(end)}.</small></span>`, 'ref', { k: `w${v.id}`, cls: 'li duel' });
}
function battle(x) {
  const w = T.w;
  return btn(`<span class="duo">${folkPic(w.civs[x.a].p)}${ic('sword')}${folkPic(w.civs[x.b].p)}</span><span class="grow"><b>${esc(cap(x.n))}</b><small>${span({ start: x.y, end: x.end })}. ${num(x.la + x.lb)} died.</small><small>${x.win === null ? 'Not over yet' : `Won by ${esc(battleWinner(x))}`}.</small></span>`, 'ref', { k: `x${x.id}`, cls: 'li duel' });
}
const alive = o => o.alive, noble = w => new Set(w.civs.filter(alive).map(c => c.leader));
const SUBS = {
  heroes: [
    ['famous', 'Most famous', w => ranked(w.figs, f => (fameOf(f) > 5 ? fameOf(f) : 0)), person, 'Everybody who did something that is still talked about. The most famous come first.'],
    ['rulers', 'Leaders today', w => { const n = noble(w); return w.figs.filter(f => n.has(f.id) && f.dead === null).sort(by(f => civPeople(w.civs[f.civ]))); }, person, 'The leaders of all living peoples. The largest people comes first.'],
    ['slayers', 'Monster killers', w => ranked(w.figs, f => of('slew', f.id).reduce((n, b) => n + (b.rank === 'dread' ? 100 : 1), 0)), person, 'Those who killed a monster and lived to tell it.'],
    ['makers', 'Makers', w => ranked(w.figs, f => of('made', f.id).length), person, 'Those who made relics.'],
    ['saints', 'Saints', w => w.figs.filter(f => f.saint).sort(by(f => f.saint)), person, 'Those who are honoured after their death.'],
    ['hordes', 'Horde leaders', w => w.hordes.slice().sort(by(h => h.size)), h => tile(`h${h.id}`, h.n, `Led by ${T.w.figs[h.leader].n}`, { more: `${span(h)}. ${cap(count(h.burned, 'town'))} burned.` }), 'Raiders who gathered an army and attacked whatever they met.'],
    ['gangs', 'Outlaws', w => w.bands.slice().sort(by(b => b.y)), m => tile(`m${m.id}`, m.n, `Led by ${T.w.figs[m.leader].n}`, { more: m.alive ? count(m.size, 'member') : 'Gone', tone: m.alive ? 'ill' : '' }), 'Gangs that robbed travellers and stole relics.'],
  ],
  monsters: [
    ['alive', 'Still alive', w => w.beasts.filter(alive).sort(by(b => danger(b) * 1000 + b.kills)), beast, 'These monsters still walk the world. The most dangerous come first.'],
    ['dead', 'Dead', w => w.beasts.filter(b => !b.alive).sort(by(b => b.kills)), beast, 'Somebody killed each of these. Those with the most victims come first.'],
    ['cursed', 'Cursed', w => w.figs.filter(f => f.curse).sort(by(f => f.kills + (f.dead === null ? 1000 : 0))), f => tile(`f${f.id}`, f.n, `${cap(CURSE[f.curse])}, ${count(f.kills, 'victim')}`, { more: lived(f), tone: f.dead === null ? 'ill' : '' }), 'Vampires, moon-beasts and the undead. The living come first.'],
    ['towers', 'Dark towers', w => w.sites.filter(s => s.kind === 'spire').sort(by(s => (s.ruin === null ? 1000 : 0) + s.husks)), s => tile(`s${s.id}`, s.n, siteLine(s), { more: `Built in year ${s.founded}` }), 'Towers full of the walking dead.'],
    ['plagues', 'Plagues', w => (w.plagues || []).slice().sort(by(q => q.dead)), q => tile(`p${q.id}`, q.n, `${num(q.dead)} died`, { more: span(q) }), 'The worst come first.'],
  ],
  relics: [
    ['lost', 'Hidden or stolen', w => w.relics.filter(a => a.state !== 'held at').sort(by(a => a.state === 'hidden')), relic, 'No town holds these relics. Each page tells you what is known about the place.'],
    ['safe', 'Kept in towns', w => w.relics.filter(a => a.state === 'held at').sort(by(a => (index().ev.get(`a${a.id}`) || []).length)), relic, 'Relics that a town looks after. Those with the longest story come first.'],
  ],
  wars: [
    ['wars', 'Wars', w => w.wars.slice().sort(by(v => (v.end === null ? 1e6 : 0) + v.dead)), war, 'Wars that are still being fought come first, then those with the most dead.'],
    ['battles', 'Battles', w => (w.battles || []).slice().sort(by(x => x.la + x.lb)), battle, 'The battles with the most dead come first.'],
  ],
  peoples: [
    ['now', 'Living peoples', w => w.civs.filter(alive).sort(by(civPeople)), c => tile(`c${c.id}`, c.n, cap(PEOPLES[c.p].n), { more: `${count(civPeople(c), 'inhabitant')}, ${count(liveSites(T.w, c).length, 'town')}` }), 'The largest come first.'],
    ['gone', 'Gone', w => w.civs.filter(c => !c.alive), c => tile(`c${c.id}`, c.n, cap(PEOPLES[c.p].n), { more: `Founded in year ${c.founded}` }), 'Peoples that no longer exist.'],
    ['gods', 'Gods', w => w.gods, g => tile(`g${g.id}`, g.n, `God of ${g.spheres.join(' and ')}`, { more: `First known to the ${PEOPLES[g.p].n}` }), 'Who the peoples of this world pray to.'],
    ['groups', 'Faith groups', w => w.orders.filter(o => !o.gone).concat(w.orders.filter(o => o.gone)), o => tile(`o${o.id}`, o.n, `Serves ${T.w.gods[o.god].n}`, { more: o.gone ? `Ended in year ${o.gone}` : `Since year ${o.y}` }), 'Groups that built a temple and look after it.'],
  ],
  places: [
    ['towns', 'Towns', w => w.sites.filter(s => s.pop > 0).sort(by(s => s.pop)), s => tile(`s${s.id}`, s.n, siteLine(s), { more: T.w.civs[s.civ].n }), 'The largest come first.'],
    ['ruins', 'Ruins', w => w.sites.filter(s => s.ruin !== null && s.kind !== 'spire').sort(by(s => s.peak)), s => tile(`s${s.id}`, s.n, `Once ${an(placeKind(s))}`, { more: `Fell in year ${s.ruin}` }), 'Towns where nobody lives any more. Those that were largest come first.'],
    ['marks', 'Landmarks', w => (w.marks || []).slice().sort(by(m => (index().ev.get(`l${m.id}`) || []).length)), m => tile(`l${m.id}`, m.n, cap(MARK[m.k]), { more: T.w.regions[T.w.region[m.at]].n }), 'Mountains, rivers, caves and other sights. The best known come first.'],
    ['regions', 'Regions', w => w.regions.slice().sort(by(r => r.size)), r => tile(`r${r.id}`, r.n, BIOMES[r.b].n, { more: squares(r.size) }), 'The largest come first.'],
  ],
  culture: [
    ['lore', 'Discoveries', w => (w.lore || []).filter(l => l.y !== null || l.lost).sort((a, b) => a.y - b.y), l => tile(`d${l.id}`, l.n, cap(FIELD[l.f]), { more: l.y === null ? `Lost in year ${l.lost}` : `Known since year ${l.y}` }), 'What somebody in this world worked out for the first time. The oldest come first.'],
    ['books', 'Books', w => w.books.slice().reverse(), b => tile(`k${b.id}`, b.n, `${cap(b.kind)} about ${b.topic}`, { more: `Year ${b.y}` }), 'The newest come first.'],
    ['songs', 'Songs and dances', w => w.arts.slice().reverse(), a => tile(`t${a.id}`, a.n, cap(`${a.mood} ${a.kind}`), { more: `Year ${a.y}` }), 'The newest come first.'],
  ],
};
const TABS = [['story', 'Story'], ['heroes', 'Famous'], ['monsters', 'Monsters'], ['relics', 'Relics'], ['wars', 'Wars'], ['peoples', 'Peoples'], ['places', 'Places'], ['culture', 'Culture'], ['map', 'Replay']];
const HOME = { f: 'heroes', h: 'heroes', m: 'heroes', b: 'monsters', p: 'monsters', a: 'relics', w: 'wars', x: 'wars', c: 'peoples', g: 'peoples', o: 'peoples', s: 'places', l: 'places', r: 'places', k: 'culture', t: 'culture', d: 'culture', A: 'story' };
const tabs = (open = st.tab) => TABS.map(([k, n]) => btn(n, 'ltab', { k, cls: k === open ? 'on' : '' })).join('');
const opts = () => ({ tall: true, cls: 'book', back: BACK, tabs: tabs(), head: btn(ic('save'), 'lsave', { aria: 'Save the world history as a text file' }) });
const pager = (p, n) => (n > 1 ? `<div class="row gap">${btn(`${ic('left')} Previous`, 'lpg', { k: p - 1, off: !p })}<span class="grow" style="text-align:center">${p + 1} / ${n}</span>${btn(`Next ${ic('right')}`, 'lpg', { k: p + 1, off: p >= n - 1 })}</div>` : '');

function list() {
  const w = T.w, S = SUBS[st.tab], s = S.find(q => q[0] === st.sub[st.tab]) || S.find(q => q[2](w).length) || S[0], L = s[2](w), n = Math.max(1, Math.ceil(L.length / PER)), p = Math.min(st.page, n - 1), part = L.slice(p * PER, p * PER + PER).map(s[3]);
  const about = `<p class="dim">${s[4]} </p>`;
  const body = st.tab === 'wars' ? part.join('') : tiles(part);
  return `${chips(S.map(q => [q[0], q[1]]), 'lsub', s[0])}${L.length ? about + body : '<p class="dim">There are none in this world.</p>'}${pager(p, n)}`;
}

// ---------- the front page ----------
function highlights() {
  const w = T.w, top = (l, f) => l.reduce((a, b) => (a === null || f(b) > f(a) ? b : a), null), out = [];
  const put = (o, k, label, line, more, tone) => { if (o) out.push(tile(`${k}${o.id}`, o.n, line, { label, more, tone })); };
  const threat = top(w.beasts.filter(alive), b => danger(b) * 1000 + b.kills), worst = top(w.beasts.filter(b => !b.alive), b => b.kills), best = top(w.figs, fameOf), fighter = top(w.figs.filter(f => f !== best && !f.curse), f => f.kills), cursed = top(w.figs.filter(f => f.curse), f => f.kills);
  const bloody = top(w.wars, v => v.dead), fight = top(w.battles || [], x => x.la + x.lb), city = top(w.sites.filter(s => s.pop > 0 && !s.player), s => s.pop), sick = top(w.plagues || [], q => q.dead);
  const hidden = w.relics.find(a => a.state === 'hidden'), hoard = w.relics.find(a => a.state === 'hoarded by' && w.beasts[a.beast].alive);
  if (threat) put(threat, 'b', 'The monster to fear most', `${cap(threat.body)}, ${count(threat.kills, 'victim')}`, `Alive in ${w.regions[w.region[threat.home]].n}`, 'ill');
  if (best) put(best, 'f', 'The most famous name', deed(best), `${cap(one(best))}. ${lived(best)}`);
  if (worst) put(worst, 'b', 'The worst monster of the past', `${cap(worst.body)}, ${count(worst.kills, 'victim')}`, `Died in year ${worst.died}`);
  if (bloody) put(bloody, 'w', 'The worst war', `${num(bloody.dead)} died`, span(bloody));
  if (fight) put(fight, 'x', 'The worst battle', `${num(fight.la + fight.lb)} died`, span({ start: fight.y, end: fight.end }));
  if (hidden) put(hidden, 'a', 'A hidden relic', `${cap(hidden.type)}, made in year ${hidden.made}`, `Riddle: “${hidden.riddle}.”`);
  if (hoard) put(hoard, 'a', 'A relic in a lair', `${cap(hoard.type)}, made in year ${hoard.made}`, `Taken by ${w.beasts[hoard.beast].n}`);
  if (fighter && fighter.kills) put(fighter, 'f', 'The deadliest fighter', `Killed ${num(fighter.kills)}`, `${cap(roleOf(fighter))}. ${lived(fighter)}`);
  if (cursed && cursed.kills) put(cursed, 'f', 'The worst curse', `${cap(CURSE[cursed.curse])}, ${count(cursed.kills, 'victim')}`, lived(cursed), cursed.dead === null ? 'ill' : '');
  if (city) put(city, 's', 'The largest town', siteLine(city), w.civs[city.civ].n);
  if (sick) put(sick, 'p', 'The worst plague', `${num(sick.dead)} died`, span(sick));
  return `<div class="grid gal">${out.join('')}</div>`;
}
const AGE = { 'the Hollow Age': 'Towers of the walking dead stood all over the world.', 'the Age of Dreads': 'Most of the great monsters were still alive, and travel was dangerous.', 'the Age of Quarrels': 'There was war almost everywhere.', 'the Age of Lanterns': 'Many great monsters were dead, and travel became safer.', 'the Age of Hedges': 'Fewer than half of the great monsters were left. Wars and towns mattered more now.', 'the Quiet Age': 'Almost all of the great monsters were dead.' };
const ages = () => { const w = T.w, L = w.ages.length ? w.ages : [{ n: ageName(w), y: 0 }]; return L.map((a, k) => ({ n: a.n, from: a.y, to: k + 1 < L.length ? L[k + 1].y - 1 : w.year, now: k + 1 === L.length })); };
const within = (y, a) => y >= a.from && y <= a.to;
function counts(a) {
  const w = T.w, l = (w.battles || []).filter(x => within(x.y, a));
  return { wars: w.wars.filter(v => within(v.start, a)).length, battles: l.length, dead: l.reduce((n, x) => n + x.la + x.lb, 0), built: w.sites.filter(s => !s.player && within(s.founded, a)).length, lost: w.sites.filter(s => s.ruin !== null && within(s.ruin, a)).length, slain: w.beasts.filter(b => !b.alive && within(b.died, a)).length, relics: w.relics.filter(q => within(q.made, a)).length };
}
const years = a => (a.now ? `Year ${a.from} until today` : `Years ${a.from} to ${a.to}`);
function story() {
  const w = T.w, towns = w.sites.filter(s => s.pop > 0), foes = w.beasts.filter(alive).length, now = w.wars.filter(v => v.end === null).length;
  const head = `<div class="crest"><h1>${esc(cap(w.name))}</h1><p>Year ${w.year}, ${esc(ageName(w))}</p></div>${stats([[towns.reduce((n, s) => n + s.pop, 0), 'inhabitants'], [towns.length, 'towns'], [w.civs.filter(alive).length, 'peoples'], [now, now === 1 ? 'war today' : 'wars today'], [foes, foes === 1 ? 'living monster' : 'living monsters'], [w.relics.length, 'relics']])}`;
  const chapters = ages().map((a, k) => { const n = counts(a); return btn(`<span class="no">${k + 1}</span><span class="grow"><b>${esc(cap(a.n))}</b><em>${years(a)}</em><small>${AGE[a.n] || ''}</small><small>${cap(count(n.wars, 'war'))}, ${count(n.built, 'new town')}, ${count(n.slain, 'monster')} killed</small></span>${ic('right')}`, 'ref', { k: `A${k}`, cls: 'chapter' }); }).join('');
  return `${head}${search()}<h3>Best known</h3>${highlights()}<h3>The story by age</h3>${chapters}${btn('Read every year from the start', 'ref', { k: 'Aall', cls: 'wide' })}`;
}

// ---------- one chapter ----------
const WEIGHT = { age: 50, fall: 30, war: 10, beast: 14, curse: 16, oath: 14, woe: 14, relic: 12, rule: 8, crime: 6, learn: 6, faith: 5, travel: 4, found: 4, family: 3, trade: 2 };
function weigh(e) { // how much an event matters, from what it speaks of
  const w = T.w;
  let n = WEIGHT[e.k] || 1;
  for (const [, k, id] of e.t.matchAll(/\{(\w)(\d+)\}/g)) {
    const o = getRef(w, k + id);
    if (k === 'x') n += (o.la + o.lb) / 12; else if (k === 'w') n += o.dead / 60;
    else if (k === 'b') n += o.rank === 'dread' ? 12 : 0; else if (k === 'f') n += Math.min(20, fameOf(o) / 6);
    else if (k === 'p') n += o.dead / 20; else if (k === 'a') n += 5;
  }
  const died = /(\d+) died|killed (\d+)/.exec(e.t);
  return n + (died ? Math.min(40, +(died[1] || died[2]) / 6) : 0);
}
function moments(L, most = 12) {
  const per = {}, seen = new Set(), out = [];
  for (const [, e] of L.filter(e => e.big && e.k !== 'age').map(e => [weigh(e), e]).sort((a, b) => b[0] - a[0])) {
    const lead = (/\{([bfwpa]\d+)\}/.exec(e.t) || [])[1];
    if ((per[e.k] || 0) >= 3 || (lead && seen.has(lead))) continue;
    per[e.k] = (per[e.k] || 0) + 1; seen.add(lead); out.push(e);
    if (out.length >= most) break;
  }
  return out.sort((a, b) => a.y - b.y);
}
function moment(e) {
  const keys = [...e.t.matchAll(/\{(\w\d+)\}/g)].map(m => m[1]), show = ['b', 'a', 'f', 's', 'c'].map(k => keys.find(q => q[0] === k)).find(Boolean);
  return `<div class="moment">${show ? picOf(show) : signPic(e.k)}<div><em class="k-${e.k}">${ic(KIND[e.k][1])} Year ${e.y}, ${KIND[e.k][0].toLowerCase()}</em><p>${rich(T.w, e.t)}</p></div></div>`;
}
// The buttons over the years: each stands for some kinds of events.
const SORTS = [['wars', 'Wars', 'sword', ['war']], ['beasts', 'Monsters and curses', 'claw', ['beast', 'curse']], ['rulers', 'Rulers', 'crown', ['rule']], ['places', 'Towns', 'house', ['found', 'fall']], ['relics', 'Relics', 'gem', ['relic']], ['woes', 'Disasters', 'storm', ['woe']], ['crimes', 'Crime and revenge', 'mask', ['crime', 'oath']], ['minds', 'Faith and learning', 'bulb', ['faith', 'learn', 'culture']], ['lives', 'Everyday life', 'heart', ['family', 'trade', 'death', 'travel']], ['yours', 'Your burrow', 'flag', ['fort']]];
function chapter(k) {
  const w = T.w, whole = k === 'all', a = whole ? { n: 'Every year', from: 0, to: w.year, now: true } : ages()[+k], n = counts(a), all = w.events.filter(e => within(e.y, a));
  let L = all;
  const sort = SORTS.find(q => q[0] === st.kind);
  if (sort) L = L.filter(e => sort[3].includes(e.k));
  if (!st.all) { const big = L.filter(e => e.big); if (big.length) L = big; }
  const pages = Math.max(1, Math.ceil(L.length / ROWS)), p = Math.min(st.page, pages - 1), part = L.slice(p * ROWS, p * ROWS + ROWS), there = new Set(all.map(e => e.k));
  const intro = p === 0 && !whole ? `<p class="lead">${AGE[a.n] || ''}</p>${stats([['wars', 'wars started'], ['battles', 'battles fought'], ['dead', 'died in battle'], ['built', 'towns founded'], ['lost', 'towns lost'], ['slain', 'monsters killed']].map(([q, t]) => [n[q], t]))}<h3>The biggest moments</h3>${moments(all).map(moment).join('')}` : '';
  const kinds = [['', 'Everything'], ...SORTS.filter(q => q[3].some(e => there.has(e))).map(([q, n, sign]) => [q, `${ic(sign)} ${n}`])];
  return `<p class="dim">${years(a)}</p>${intro}<h3 id="yearly">Year by year</h3>${chips(kinds, 'lkind', st.kind)}<div class="row gap"><span class="grow dim">${part.length ? `${count(L.length, 'event')}. This page: ${spell(part)}.` : ''}</span>${btn(st.all ? 'Hide small events' : 'Show small events', 'lall')}</div>${evs(part)}${pager(p, pages)}`;
}
const spell = l => { const a = l[0].y, b = l[l.length - 1].y; return a === b ? `year ${a}` : `years ${a} to ${b}`; };

// ---------- the search ----------
const search = () => `<div class="row gap"><input id="lq" data-enter="lfind" class="grow" placeholder="Search names and events" value="${esc(st.q)}" aria-label="Search the world history">${btn(`${ic('find')} Search`, 'lfind')}</div>`;
const POOL = [['f', 'figs', 'Famous and other folk', f => person(f)], ['b', 'beasts', 'Monsters', beast], ['a', 'relics', 'Relics', relic], ['s', 'sites', 'Towns and ruins', s => tile(`s${s.id}`, s.n, siteLine(s))], ['c', 'civs', 'Peoples', c => tile(`c${c.id}`, c.n, cap(PEOPLES[c.p].n))], ['w', 'wars', 'Wars', v => tile(`w${v.id}`, v.n, span(v))], ['x', 'battles', 'Battles', x => tile(`x${x.id}`, x.n, `Year ${x.y}`)], ['h', 'hordes', 'Hordes', h => tile(`h${h.id}`, h.n, span(h))], ['m', 'bands', 'Outlaws', m => tile(`m${m.id}`, m.n, `Formed in year ${m.y}`)], ['g', 'gods', 'Gods', g => tile(`g${g.id}`, g.n, `God of ${g.spheres.join(' and ')}`)], ['o', 'orders', 'Faith groups', o => tile(`o${o.id}`, o.n, `Since year ${o.y}`)], ['p', 'plagues', 'Plagues', q => tile(`p${q.id}`, q.n, span(q))], ['l', 'marks', 'Landmarks', m => tile(`l${m.id}`, m.n, cap(MARK[m.k]))], ['r', 'regions', 'Regions', r => tile(`r${r.id}`, r.n, BIOMES[r.b].n)], ['d', 'lore', 'Discoveries', l => tile(`d${l.id}`, l.n, cap(FIELD[l.f]))], ['k', 'books', 'Books', b => tile(`k${b.id}`, b.n, `${cap(b.kind)} about ${b.topic}`)], ['t', 'arts', 'Songs and dances', a => tile(`t${a.id}`, a.n, cap(`${a.mood} ${a.kind}`))]];
function results() {
  const w = T.w, q = st.q.trim().toLowerCase();
  let s = '';
  for (const [k, pool, title, draw] of POOL) {
    let l = (w[pool] || []).filter(o => o.n.toLowerCase().includes(q));
    if (k === 'f') l = l.sort(by(fameOf));
    if (l.length) s += `<h3>${title}</h3>${tiles(l.slice(0, 6).map(draw))}${l.length > 6 ? `<p class="dim">and ${num(l.length - 6)} more. Write more of the name to find them.</p>` : ''}`;
  }
  const L = w.events.filter(e => plain(w, e.t).toLowerCase().includes(q));
  if (L.length) s += `<h3>Events</h3>${L.length > 60 ? `<p class="dim">The first 60 of ${num(L.length)}.</p>` : ''}${evs(L.slice(0, 60))}`;
  return `${search()}<div class="row gap"><span class="grow dim">Results for “${esc(st.q.trim())}”</span>${btn('Clear search', 'lclear')}</div>${s || '<p class="dim">Nothing found. Try another word.</p>'}`;
}

// ---------- moving between the pages ----------
export function legends(w, back) { T.w = w; BACK = back; trail = []; st.q = ''; useWorld(w); show('story'); }
function show(tab, page = 0) {
  st.tab = tab; st.page = page;
  if (tab === 'map') { replay(TITLE, opts()); return; }
  sheet(TITLE, () => { if (tab !== 'story') return list(); return st.q.trim() ? results() : story(); }, opts());
}
const scroller = () => $('#sheet .body');
const scrollTo = y => { const b = scroller(); if (b) b.scrollTop = y; };
function entry(at) {
  const { k: key } = at, o = { tall: true, cls: 'book', back: 'lback', tabs: tabs(HOME[key[0]]) };
  stopReplay();
  if (key[0] === 'A') { st.page = at.page || 0; sheet(key === 'Aall' ? 'Every year' : cap(ages()[+key.slice(1)].n), () => chapter(key.slice(1)), o); return true; }
  const q = getRef(T.w, key);
  if (!q) return false;
  const L = index().ev.get(key) || [], life = key[0] === 'f' ? [q.born, q.dead] : [];
  sheet(cap(q.n), () => `${PAGES[key[0]](q)}<h3>${key[0] === 'f' ? 'Life story' : 'What happened'}</h3>${evs(L.slice(0, 200), ...life)}`, o);
  return true;
}
function open(key) {
  const y = scroller() ? scroller().scrollTop : 0, last = trail[trail.length - 1];
  if (last) { last.y = y; last.page = st.page; } else left = { y, page: st.page };
  if (key[0] === 'A') { st.kind = ''; st.all = false; }
  const at = { k: key, y: 0, page: 0 };
  if (entry(at)) trail.push(at);
}
function goBack() {
  trail.pop();
  const at = trail[trail.length - 1] || left || { y: 0, page: 0 };
  if (trail.length) entry(at); else show(st.tab, at.page);
  scrollTo(at.y);
}
function saveText() {
  const w = T.w, out = [`The history of ${w.name}`, `Year ${w.year}, ${ageName(w)}`, '', ...w.events.map(e => `${e.y}. ${plain(w, e.t)}`)].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([out], { type: 'text/plain' }));
  a.download = `history-of-${w.name}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const toYears = () => { redraw(); const h = $('#yearly'); if (h) h.scrollIntoView(); };
export const hooks = { showOnMap: null };
on({
  ltab: d => { trail = []; st.q = ''; stopReplay(); show(d.k); },
  lsub: d => { st.sub[st.tab] = d.k; st.page = 0; redraw(); },
  lall: () => { st.all = !st.all; st.page = 0; toYears(); },
  lkind: d => { st.kind = d.k; st.page = 0; toYears(); },
  lfind: () => { const q = $('#lq'); if (q) st.q = q.value; redraw(); scrollTo(0); },
  lclear: () => { st.q = ''; redraw(); scrollTo(0); },
  lpg: d => { st.page = +d.k; redraw(); if (trail.length && $('#yearly') && st.page === 0) $('#yearly').scrollIntoView(); else scrollTo(0); },
  ref: d => open(d.k),
  lback: goBack,
  lplay: playReplay,
  lsave: saveText,
  lmap: d => { if (hooks.showOnMap) hooks.showOnMap(+d.k); },
});
export { chips, rich, isLeader, pips };
export const setLegendWorld = w => { T.w = w; trail = []; };
