// World history: read, search, chart and replay the simulated history of the world.
import { getRef, plain, liveSites, ageName, an } from '../world/history.js';
import { FIELD } from '../world/realms.js';
import { MARK } from '../world/lands.js';
import { PEOPLES } from '../world/peoples.js';
import { useWorld } from '../world/dims.js';
import { BIOMES } from '../data/biomes.js';
import { $, esc, cap, btn, chips, sheet, redraw, on } from './dom.js';
import { ic } from './glyphs.js';
import { WorldMap } from './worldmap.js';

export function rich(w, t, low) {
  let s = '', p = 0;
  for (const m of t.matchAll(/\{(\w\d+)\}/g)) {
    const o = getRef(w, m[1]), n = o ? o.n : '???';
    s += esc(t.slice(p, m.index)) + `<a class="ref" data-a="ref" data-k="${m[1]}">${esc((m.index === 0 && !low) || /[.?!] $/.test(t.slice(0, m.index)) ? cap(n) : n)}</a>`;
    p = m.index + m[0].length;
  }
  return s + esc(t.slice(p));
}
const TABS = [['events', 'Timeline'], ['replay', 'Replay'], ['c', 'Peoples'], ['s', 'Places'], ['f', 'Famous folk'], ['a', 'Relics'], ['b', 'Monsters'], ['w', 'Wars'], ['x', 'Battles'], ['h', 'Hordes'], ['g', 'Gods'], ['o', 'Faith groups'], ['d', 'Discoveries'], ['k', 'Books'], ['t', 'Songs'], ['p', 'Plagues'], ['m', 'Outlaws'], ['l', 'Landmarks'], ['r', 'Regions']];
const KINDS = [['', 'All'], ['war', 'Wars'], ['beast', 'Monsters'], ['rule', 'Rulers'], ['found', 'New places'], ['relic', 'Relics'], ['faith', 'Faith'], ['curse', 'Curses'], ['crime', 'Crime'], ['culture', 'Culture'], ['learn', 'Discoveries'], ['travel', 'Journeys'], ['oath', 'Revenge'], ['woe', 'Disasters'], ['family', 'Families'], ['trade', 'Trade'], ['death', 'Deaths'], ['fort', 'Your burrows']];
const PER = 50;
const st = { tab: 'events', page: 0, all: false, kind: '', q: '' };
let W0 = null, BACK = null, trail = [];

export function legends(w, back) { W0 = w; BACK = back; trail = []; useWorld(w); show('events'); }

const ref = (k, id) => (id === null || id === undefined ? 'unknown' : rich(W0, `{${k}${id}}`, true));
const Ref = (k, id) => rich(W0, `{${k}${id}}`);
const refs = (k, ids) => ids.map(i => ref(k, i)).join(', ');
const evs = l => l.map(e => `<div class="ev"><b>${e.y}</b>${rich(W0, e.t)}</div>`).join('') || '<p class="dim">Nothing is recorded here yet.</p>';
const link = (k, o, sub) => btn(`<span class="grow"><b>${esc(cap(o.n))}</b><small>${esc(sub)}</small></span>`, 'ref', { k: k + o.id, cls: 'li' });
const tabs = (open = st.tab) => TABS.map(([k, n]) => btn(n, 'ltab', { k, cls: k === open ? 'on' : '' })).join('');
const years = f => (f.dead === null ? `still alive, aged ${W0.year - f.born}` : `died in year ${f.dead}, aged ${f.dead - f.born}`);
const bornIn = y => (y < 0 ? `Born ${count(-y, 'year')} before year 0` : `Born in year ${y}`);
const roleOf = f => { if (f.role === 'commoner') return 'ordinary citizen'; return f.role === PEOPLES[f.p].title ? `${f.role} (leader)` : f.role; };
const CURSE = { bloodless: 'vampire', moonbitten: 'moon-beast', hollow: 'undead' };
// Plain words for the kinds of places, the buildings in them, and what a people values.
const PLACE = { burrow: 'mole burrow', 'hedge-town': 'hedgehog town', 'river-port': 'water vole port', 'bog-hall': 'toad town', drey: 'squirrel town', hall: 'mouse town', holt: 'otter town', sett: 'badger town', den: 'weasel den', camp: 'fox camp', warrens: 'rat town', spire: 'spire' };
const FEAT = { market: 'great market', walls: 'town walls', house: 'guest house', tavern: 'famous tavern', academy: 'school of healers', tombs: 'deep tomb' };
const placeKind = s => PLACE[s.kind] || s.kind;
const valued = v => (v === 'valour' ? 'courage' : v);

const count = (n, a, many = `${a}s`) => `${n.toLocaleString('en')} ${n === 1 ? a : many}`;
const span = o => (o.end === o.start ? `in year ${o.start}` : `from year ${o.start} to ${o.end ?? 'today'}`);
const squares = n => count(n, 'map square');
function siteLine(s) {
  if (s.player && s.ruin === null) return 'your burrow';
  if (s.kind === 'spire') return s.ruin === null ? `tower with ${count(s.husks, 'husk')} (walking dead)` : `ruined tower, ${s.how}`;
  return s.pop > 0 ? `${placeKind(s)}, ${count(s.pop, 'inhabitant')}, part of ${W0.civs[s.civ].n}` : `ruin, ${s.how || 'nobody knows why'}`;
}
function relicLine(a) {
  if (a.state === 'held at') return `Kept at ${ref('s', a.at)}.`;
  if (a.state === 'stolen by') return `Stolen by ${ref('m', a.band)}.`;
  if (a.state === 'hoarded by') return `In the lair of ${ref('b', a.beast)}.`;
  if (a.state === 'hidden') return `Hidden. The only clue is a riddle: “${esc(a.riddle)}.”`;
  return 'Nobody knows where it is.';
}
const mood = n => { if (n < 25) return 'very angry and close to a rebellion'; if (n < 50) return 'unhappy'; return n < 80 ? 'content' : 'happy'; };
const LISTS = {
  c: w => [w.civs, c => link('c', c, `${PEOPLES[c.p].n}, ${c.alive ? count(liveSites(w, c).length, 'place') : 'gone'}`)],
  s: w => [w.sites.slice().sort((a, b) => b.pop - a.pop), s => link('s', s, siteLine(s))],
  f: w => [w.figs.filter(f => f.role !== 'commoner' || f.kills).sort((a, b) => b.kills - a.kills || a.born - b.born), f => link('f', f, `${f.called ? `${f.called}, ` : ''}${f.curse ? `${CURSE[f.curse]} ` : ''}${roleOf(f)}, ${years(f)}${f.kills ? `, ${count(f.kills, 'kill')}` : ''}`)],
  a: w => [w.relics, a => link('a', a, `${a.type}, made in year ${a.made}`)],
  b: w => [w.beasts.slice().sort((a, b) => b.kills - a.kills), b => link('b', b, `${b.body}, ${b.alive ? 'still alive' : `killed in year ${b.died}`}, ${count(b.kills, 'victim')}`)],
  w: w => [w.wars, v => link('w', v, `${span(v)}, ${v.dead} dead`)],
  h: w => [w.hordes, h => link('h', h, `${span(h)}, ${count(h.burned, 'town')} burned`)],
  g: w => [w.gods, g => link('g', g, `god of ${g.spheres.join(' and ')} among the ${PEOPLES[g.p].n}`)],
  o: w => [w.orders, o => link('o', o, `founded in year ${o.y}`)],
  k: w => [w.books, b => link('k', b, `${b.kind} about ${b.topic}, written in year ${b.y}`)],
  t: w => [w.arts, a => link('t', a, `${a.mood} ${a.kind}, from year ${a.y}`)],
  m: w => [w.bands, b => link('m', b, (b.alive ? `${count(b.size, 'outlaw')}, since year ${b.y}` : `formed in year ${b.y}, now gone`))],
  x: w => [(w.battles || []).slice().sort((a, b) => b.la + b.lb - a.la - a.lb), x => link('x', x, `${span({ start: x.y, end: x.end })}, ${x.la + x.lb} dead`)],
  p: w => [w.plagues || [], p => link('p', p, `${span(p)}, ${p.dead} dead`)],
  d: w => [(w.lore || []).filter(l => l.y !== null || l.lost), l => link('d', l, l.y === null ? `lost in year ${l.lost}` : `${FIELD[l.f]}, first known in year ${l.y}`)],
  l: w => [w.marks || [], l => link('l', l, `${MARK[l.k]}${l.k === 'river' ? `, ${squares(l.len)} long` : ''}`)],
  r: w => [w.regions.slice().sort((a, b) => b.size - a.size), r => link('r', r, `${BIOMES[r.b].n}, ${squares(r.size)}`)],
};

function found() {
  const w = W0, q = st.q.trim().toLowerCase();
  if (st.tab !== 'events') {
    const [L, line] = LISTS[st.tab](w);
    return [q ? L.filter(o => o.n.toLowerCase().includes(q)) : L, l => l.map(line).join('')];
  }
  let L = w.events;
  if (st.kind) L = L.filter(e => e.k === st.kind); else if (!st.all && !q) L = L.filter(e => e.big);
  if (q) L = L.filter(e => plain(w, e.t).toLowerCase().includes(q));
  return [L, evs];
}
function show(tab, page = 0) {
  st.tab = tab; st.page = page;
  if (tab === 'replay') return replay();
  return sheet('World history', () => {
    const [L, draw] = found(), n = Math.max(1, Math.ceil(L.length / PER)), p = Math.min(st.page, n - 1);
    const head = `<div class="row" style="margin-bottom:8px"><input id="lq" class="grow" placeholder="Search ${tab === 'events' ? 'all events' : 'names'}" value="${esc(st.q)}" aria-label="Search the world history">${btn('Search', 'lfind')}</div>`;
    const filter = tab === 'events' ? `<div class="row scroll" style="margin-bottom:6px">${KINDS.map(([k, t]) => btn(t, 'lkind', { k, cls: st.kind === k ? 'on' : '' })).join('')}</div><div class="row"><span class="grow dim">${esc(W0.name)}, year ${W0.year}, ${ageName(W0)}. ${count(L.length, 'event')}</span>${st.kind ? '' : btn(st.all ? 'Show fewer' : 'Show all', 'lall', { cls: st.all ? 'on' : '' })}</div>` : `<p class="dim">${L.length ? `${L.length} in this list` : ''}</p>`;
    const pager = n > 1 ? `<div class="row" style="margin-top:10px">${btn(`${ic('left')} Previous`, 'lpg', { k: p - 1, off: !p })}<span class="grow" style="text-align:center">${p + 1} / ${n}</span>${btn(`Next ${ic('right')}`, 'lpg', { k: p + 1, off: p >= n - 1 })}</div>` : '';
    const none = `<p class="dim">${st.q ? 'Nothing found. Try another word.' : 'Nothing here yet. This list grows as the years go by.'}</p>`;
    return head + filter + (L.length ? draw(L.slice(p * PER, p * PER + PER)) : none) + pager;
  }, { tall: true, back: BACK, tabs: tabs(), head: btn(ic('save'), 'lsave', { aria: 'Save the world history as a text file' }) });
}

// ---- one entry ----
const kin = (label, ids) => (ids.length ? `<p>${label}: ${refs('f', ids)}.</p>` : '');
function whoIs(o) {
  if (o.role === 'commoner') return 'One';
  return `${esc(cap(o.role))}${o.dead === null && W0.civs[o.civ].leader === o.id ? ' (the leader)' : ''}, one`;
}
function learnedBy(o) {
  if (o.y === null) return unknown(o);
  return `First worked out by ${o.by === null ? '' : `${ref('f', o.by)} of `}${ref('c', o.civ)} in year ${o.y}.`;
}
function whenWas(o) {
  if (o.end === null) return `Since year ${o.y}`;
  return o.end === o.y ? `In year ${o.y}` : `From year ${o.y} to ${o.end}`;
}
const unknown = o => (o.lost ? `Lost in year ${o.lost}, when nobody was left who knew it.` : 'Nobody has worked it out yet.');
const PAGES = {
  f(o) {
    const w = W0;
    let h = `<p>${whoIs(o)} of the ${PEOPLES[o.p].n} of ${ref('c', o.civ)}. ${bornIn(o.born)}. ${o.dead === null ? 'Still alive' : `${esc(cap(o.how))} in year ${o.dead}, at the age of ${o.dead - o.born}`}.`;
    if (o.kills) h += ` Killed ${o.kills}.`;
    h += '</p>';
    if (o.curse) h += `<p class="ill">${cap(CURSE[o.curse])}: ${{ bloodless: 'does not grow old, has no shadow, and drinks blood.', moonbitten: 'turns into a wild beast at every full moon.', hollow: 'does not grow old and has no heartbeat.' }[o.curse]}</p>`;
    if (o.stolen) h += `<p>Stolen as a child in year ${o.stolen}.</p>`;
    if (o.site !== null && o.site !== undefined) h += `<p>Lived in ${ref('s', o.site)}.</p>`;
    const words = [[o.brave, 'brave', 'timid'], [o.clever, 'clever', 'slow'], [o.pious, 'religious', 'not religious'], [o.cruel, 'cruel', 'gentle'], [o.greed, 'greedy', 'generous']];
    const said = words.map(([v, a, b]) => (v > .75 && a) || (v < .25 && b)).filter(Boolean);
    if (o.called) h += `<p>Known as ${esc(o.called)}.</p>`;
    if (o.saint) h += `<p class="good">Honoured as a saint since year ${o.saint}.</p>`;
    if (o.job) h += `<p>${o.dead === null ? 'Works' : 'Worked'} as ${an(o.job)}.</p>`;
    if (said.length) h += `<p>Character: ${said.join(', ')}.</p>`;
    if (o.captive && o.dead === null) h += `<p class="ill">A prisoner of ${ref('c', o.captive.by)} since year ${o.captive.y}.</p>`;
    if (o.oath && o.dead === null) h += `<p class="ill">Wants revenge on ${ref('f', o.oath.on)} for the death of ${ref('f', o.oath.for)}.</p>`;
    h += kin('Child of', o.parents) + (o.spouse === null ? '' : `<p>Married to ${ref('f', o.spouse)}.</p>`) + kin('Children', o.kids);
    for (const [k, t] of [['friend', 'Friends'], ['mentor', 'Taught by'], ['pupil', 'Pupils'], ['rival', 'Rivals'], ['foe', 'Has fought']]) h += kin(t, (o.ties || []).filter(q => q.k === k).map(q => q.f));
    if (o.hurts && o.hurts.length) h += `<h3>Old wounds</h3>${o.hurts.map(q => `<div class="ev"><b>${q.y}</b>${q.gone ? 'Lost the' : 'Wounded in the'} ${esc(q.p)}${q.by === null ? '' : ` in a fight with ${ref('f', q.by)}`}.</div>`).join('')}`;
    const fought = (w.battles || []).filter(x => x.ga === o.id || x.gb === o.id || (x.who || []).includes(o.id));
    if (fought.length) h += `<p>Battles: ${refs('x', fought.slice(0, 20).map(x => x.id))}.</p>`;
    const made = w.relics.filter(a => a.maker === o.id), wrote = w.books.filter(b => b.by === o.id);
    if (made.length) h += `<p>Made ${refs('a', made.map(a => a.id))}.</p>`;
    if (wrote.length) h += `<p>Wrote ${refs('k', wrote.map(a => a.id))}.</p>`;
    return h;
  },
  s(o) {
    const w = W0, here = w.relics.filter(a => a.at === o.id && a.state === 'held at');
    let h = `<p>${o.kind === 'spire' ? 'A tower of the walking dead' : cap(an(placeKind(o)))} in ${ref('r', w.region[o.at])}, ${o.kind === 'spire' ? 'built' : 'founded'} in year ${o.founded}. `;
    if (o.kind === 'spire') h += o.ruin === null ? `Home of ${ref('f', o.master)} and ${count(o.husks, 'husk')} (walking dead).` : `Destroyed in year ${o.ruin}: ${esc(o.how)}.`;
    else if (o.player && o.ruin === null) h += 'This is your burrow.';
    else h += o.pop > 0 ? `${count(o.pop, 'inhabitant')}. It belongs to ${ref('c', o.civ)}.` : `In ruins since year ${o.ruin}: ${esc(o.how || 'nobody knows why')}. At most, ${o.peak.toLocaleString('en')} lived here.`;
    h += '</p>';
    if (o.city) h += `<p>A city since year ${o.city}.</p>`;
    if (o.goods && o.goods.length) h += `<p>Sells ${esc(o.goods.join(', '))}.${o.buys && o.buys.length ? ` Buys ${esc(o.buys.slice(-6).join(', '))}.` : ''}</p>`;
    const links = w.roads.filter(r => r.a === o.id || r.b === o.id).map(r => (r.a === o.id ? r.b : r.a)).filter(i => w.sites[i].pop > 0);
    if (links.length && o.pop > 0) h += `<p>Roads lead to ${refs('s', [...new Set(links)])}.</p>`;
    if (o.feats.length) h += `<p>Known for: ${o.feats.map(k => FEAT[k] || k).join(', ')}.</p>`;
    if (here.length) h += `<p>Relics kept here: ${refs('a', here.map(a => a.id))}.</p>`;
    return `${h}${btn('Show on map', 'lmap', { k: o.at })}`;
  },
  c(o) {
    const S = liveSites(W0, o), friends = Object.entries(o.rel).filter(([, v]) => v >= 2).map(([k]) => k), foes = W0.wars.filter(v => v.end === null && (v.a === o.id || v.b === o.id));
    let h = `<p>A people of ${PEOPLES[o.p].n}, founded in year ${o.founded}. ${o.alive ? `Led by ${ref('f', o.leader)}. ${count(S.reduce((a, s) => a + s.pop, 0), 'inhabitant')} in ${count(S.length, 'place')}.` : 'This people is gone.'}</p><p>They value ${[...new Set(o.values)].map(valued).join(' and ')}. They worship ${refs('g', o.gods)}.</p>`;
    if (friends.length) h += `<p>Friends: ${refs('c', friends)}.</p>`;
    if (foes.length) h += `<p class="ill">At war: ${refs('w', foes.map(v => v.id))}.</p>`;
    if (o.tribute !== null) h += `<p>${o.alive ? 'They must pay' : 'They had to pay'} ${ref('c', o.tribute)} every year.</p>`;
    const lore = (W0.lore || []).filter(l => o.knows && o.knows[l.k] !== undefined);
    if (o.alive && o.calm !== undefined) h += `<p>The inhabitants are ${mood(o.calm)}.</p>`;
    if (o.laws && o.laws.length) h += `<h3>Laws</h3>${o.laws.map(l => `<div class="ev"><b>${l.y}</b>${esc(cap(l.t))}.</div>`).join('')}`;
    if (lore.length) h += `<p>They know: ${refs('d', lore.map(l => l.id))}.</p>`;
    if (S.length) h += `<p>Places: ${refs('s', S.map(s => s.id))}.</p>`;
    return h;
  },
  a: o => `<p>${cap(an(o.type))} made ${o.maker === null || o.maker === undefined ? '' : `by ${ref('f', o.maker)} `}in year ${o.made}. ${relicLine(o)}</p>${o.desc ? `<p>${esc(o.desc)}</p>` : ''}`,
  b(o) {
    const hoard = W0.relics.filter(a => a.beast === o.id && a.state === 'hoarded by');
    const power = { fire: 'It breathes fire.', dust: 'Its dust harms the lungs.', web: 'It traps you in webs.', frost: 'Its breath is freezing cold.' }[o.power] || '';
    let h = `<p>${esc(o.desc)} ${power}</p><p>${count(o.kills, 'victim')}. ${o.alive ? `It lives in ${ref('r', W0.region[o.home])}.` : `Killed in year ${o.died}${o.slayer === undefined ? '' : ` by ${ref('f', o.slayer)}`}.`}</p>`;
    if (hoard.length) h += `<p>Relics in its lair: ${refs('a', hoard.map(a => a.id))}.</p>`;
    return h;
  },
  w: o => `<p>${Ref('c', o.a)} against ${ref('c', o.b)}, ${span(o)}. ${count(o.battles, 'battle')}, ${o.dead.toLocaleString('en')} dead.</p>${(W0.battles || []).some(x => x.war === o.id) ? `<p>Battles: ${refs('x', W0.battles.filter(x => x.war === o.id).map(x => x.id))}.</p>` : ''}${o.allies.length ? `<p>On the side of ${ref('c', o.b)}: ${refs('c', o.allies)}.</p>` : ''}`,
  x(o) {
    const war = o.war !== null ? `Part of ${ref('w', o.war)}.` : `An attack by ${ref('h', o.horde)}.`, side = (c, n, g, t, l) => `<div class="li"><span class="grow"><b>${Ref('c', c)}</b><small>${count(n, 'fighter')}${g === null ? '' : `, led by ${ref('f', g)}`}. ${t ? `Relied on ${esc(t)}. ` : ''}${l} died.</small></span></div>`;
    const when = whenWas(o), won = o.win === null ? 'The battle is not over yet.' : `${Ref('c', o.win)} won.`;
    return `<p>${when}. ${war} ${won}</p>${side(o.a, o.na, o.ga, o.ta, o.la)}${side(o.b, o.nb, o.gb, o.tb, o.lb)}${o.notes.length ? `<h3>How it went</h3>${o.notes.map(n => `<div class="ev">${rich(W0, n)}</div>`).join('')}` : ''}${btn('Show on map', 'lmap', { k: o.at })}`;
  },
  p: o => `<p>${esc(o.sign)} It began in ${ref('s', o.from)} in year ${o.start}${o.end === null ? ' and is still spreading' : (o.end !== o.start && ` and ended in year ${o.end}`) || ' and was over in the same year'}. ${o.dead} died of it.</p>${o.cure !== undefined ? `<p class="good">${Ref('f', o.cure)} found the cure.</p>` : ''}<p>Places that it reached: ${refs('s', o.been)}.</p>`,
  d: o => `<p>Subject: ${FIELD[o.f]}. ${learnedBy(o)}</p><p>Peoples who know it: ${refs('c', W0.civs.filter(c => c.alive && c.knows && c.knows[o.k] !== undefined).map(c => c.id)) || 'nobody'}.</p>${o.need.length ? `<p>A people must first know: ${refs('d', o.need.map(k => W0.lore.find(l => l.k === k).id))}.</p>` : ''}`,
  l(o) {
    let h = `<p>${cap(an(MARK[o.k]))} in ${ref('r', W0.region[o.at])}.`;
    if (o.h) h += ` It is ${o.h.toLocaleString('en')} metres high.`;
    if (o.k === 'river') h += ` It flows for ${squares(o.len)}${o.into === null ? ` to the ${o.sea || 'sea'}` : ` into ${ref('l', o.into)}`}.`;
    if (o.size) h += ` It covers ${squares(o.size)}.`;
    h += '</p>';
    if (o.by !== undefined) h += `<p>First explored by ${ref('f', o.by)} in year ${o.y}.</p>`;
    if (o.holy !== undefined) h += `<p>A holy place of ${ref('g', o.holy)}.</p>`;
    return `${h}${btn('Show on map', 'lmap', { k: o.at })}`;
  },
  h: o => `<p>An army of raiders led by ${ref('f', o.leader)}, ${span(o)}. ${count(o.burned, 'town')} burned.${o.end === null ? ` <span class="ill">${count(o.size, 'raider')}, still on the attack.</span>` : ''}</p>`,
  g: o => `<p>God of ${o.spheres.join(' and ')} among the ${PEOPLES[o.p].n}. ${esc(o.desc)}</p><p>Worshipped by ${refs('c', W0.civs.filter(c => c.gods.includes(o.id)).map(c => c.id)) || 'nobody'}.</p>`,
  o: o => `<p>A group that serves ${ref('g', o.god)}. It opened its temple in ${ref('s', o.seat)} in year ${o.y}.${o.gone ? ` The group came to an end in year ${o.gone}.` : ''}</p>${o.from === undefined ? '' : `<p>It broke away from ${ref('o', o.from)}, led by ${ref('f', o.by)}.</p>`}`,
  k: o => `<p>${cap(an(o.kind))} about ${esc(o.topic)}, written by ${o.author ? esc(o.author) : ref('f', o.by)} in year ${o.y}.</p>`,
  t: o => `<p>${cap(an(o.mood))} ${o.kind} composed by ${ref('f', o.by)} in year ${o.y}.</p>`,
  m: o => `<p>A gang of outlaws, formed by ${ref('f', o.leader)} in year ${o.y}. ${o.alive ? `It has ${count(o.size, 'member')} and is still free.` : 'The gang is gone.'}</p>`,
  r(o) {
    const S = W0.sites.filter(s => W0.region[s.at] === o.id);
    return `<p>${BIOMES[o.b].n}, ${squares(o.size)}.</p>${S.length ? `<p>Places here: ${refs('s', S.map(s => s.id))}.</p>` : ''}${btn('Show on map', 'lmap', { k: o.at })}`;
  },
};
function entry(key) {
  const o = getRef(W0, key);
  if (!o) return;
  const L = W0.events.filter(e => e.t.includes(`{${key}}`));
  sheet(cap(o.n), () => `${PAGES[key[0]](o)}<h3>History</h3>${evs(L.slice(0, 200))}`, { tall: true, back: 'lback', tabs: tabs(key[0]) });
}

// ---- replay: the map through the years, with a population chart ----
let play = null;
function replay() {
  clearInterval(play); play = null;
  const w = W0;
  let k = w.snaps.length - 1, map = null;
  sheet('World history', () => `<canvas id="rmap" class="wmap"></canvas><div class="row" style="margin:8px 0">${btn(ic('play'), 'lplay', { cls: 'pri', aria: 'Play or pause' })}<input id="rs" type="range" class="grow" min="0" max="${w.snaps.length - 1}" value="${k}" aria-label="Year"><b id="ry" class="gold"></b></div><h3>Inhabitants of each people</h3><canvas id="rch" style="width:100%;height:130px"></canvas><div id="rl" class="legend"></div><div id="re"></div>`, {
    tall: true, back: BACK, tabs: tabs(),
    after() {
      map = new WorldMap($('#rmap'), w);
      map.layer = 'civ'; map.resize();
      $('#rs').oninput = e => { k = +e.target.value; upd(); };
      upd();
    },
  });
  function upd() {
    const s = w.snaps[k], prev = k ? w.snaps[k - 1].y : -1;
    if (!$('#ry')) { clearInterval(play); return; }
    map.snap = s; map.draw();
    $('#ry').textContent = `Year ${s.y}`; $('#rs').value = k;
    $('#re').innerHTML = evs(w.events.filter(e => e.big && e.y > prev && e.y <= s.y).slice(0, 12));
    chart(w, k);
  }
  st.play = () => {
    if (play) { clearInterval(play); play = null; return; }
    if (k >= w.snaps.length - 1) k = -1;
    play = setInterval(() => { k++; upd(); if (k >= w.snaps.length - 1) { clearInterval(play); play = null; } }, 420);
  };
}
function chart(w, mark) {
  const c = $('#rch'), r = Math.min(3, window.devicePixelRatio || 1), W = c.width = c.clientWidth * r, H = c.height = c.clientHeight * r, x = c.getContext('2d'), P = Object.keys(PEOPLES);
  const rows = w.snaps.map(s => { const o = {}; for (const [, cv, n] of s.s) o[w.civs[cv].p] = (o[w.civs[cv].p] || 0) + n; return o; });
  const tot = rows.map(o => P.reduce((a, p) => a + (o[p] || 0), 0)), max = Math.max(1, ...tot), X = i => (rows.length > 1 ? i / (rows.length - 1) * W : 0), Y = v => H - v / max * (H - 16 * r);
  const base = rows.map(() => 0);
  for (const p of P) {
    x.fillStyle = PEOPLES[p].c;
    x.beginPath();
    rows.forEach((o, i) => x.lineTo(X(i), Y(base[i] + (o[p] || 0))));
    for (let i = rows.length - 1; i >= 0; i--) x.lineTo(X(i), Y(base[i]));
    x.fill();
    rows.forEach((o, i) => { base[i] += o[p] || 0; });
  }
  x.fillStyle = window.getComputedStyle(c).color; x.fillRect(X(mark) - r / 2, 0, r * 1.5, H);
  x.font = `800 ${13 * r}px "Alegreya Sans", sans-serif`; x.fillText(`${tot[mark]} in all`, Math.min(W - 84 * r, X(mark) + 5 * r), 12 * r);
  $('#rl').innerHTML = P.map(p => `<span><i style="background:${PEOPLES[p].c}"></i>${PEOPLES[p].n} ${rows[mark][p] || 0}</span>`).join('');
}

function saveText() {
  const w = W0, out = [`The history of ${w.name}`, `Year ${w.year}, ${ageName(w)}`, '', ...w.events.map(e => `${e.y}. ${plain(w, e.t)}`)].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([out], { type: 'text/plain' }));
  a.download = `history-of-${w.name}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const readQ = () => { const q = $('#lq'); if (q) st.q = q.value; };
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'lq') { readQ(); st.page = 0; e.target.blur(); redraw(); } });
export const hooks = { showOnMap: null };
on({
  ltab: d => { trail = []; st.q = ''; clearInterval(play); show(d.k); },
  lall: () => { st.all = !st.all; st.page = 0; redraw(); },
  lkind: d => { st.kind = d.k; st.page = 0; redraw(); },
  lfind: () => { readQ(); st.page = 0; redraw(); },
  lpg: d => { st.page = +d.k; redraw(); $('#sheet .body').scrollTop = 0; },
  ref: d => { trail.push(d.k); entry(d.k); },
  lback: () => { trail.pop(); if (trail.length) entry(trail[trail.length - 1]); else show(st.tab, st.page); },
  lplay: () => st.play(),
  lsave: saveText,
  lmap: d => { if (hooks.showOnMap) hooks.showOnMap(+d.k); },
});
export { chips };
export const setLegendWorld = w => { W0 = w; trail = []; };
