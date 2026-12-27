// One page of the world history for each kind of thing: a figure, a monster, a relic, a war, a town and so on.
import { FIELD } from '../world/realms.js';
import { kv } from './dom.js';
import { T, rich, ref, Ref, refs, count, num, span, of, placeKind, CURSE, squares, isLeader, roleOf, one, deed, fameOf, danger, POWER, whereIs, emptied, battleWinner, siteLine, civPeople, warWinner, facePic, folkPic, beastPic, relicPic, placePic, markPic, regionPic, signPic, picOf, tile, tiles, stamp, pips, popCurve, versus, mapBtn, an, liveSites, esc, cap, btn, MARK, PEOPLES, BIOMES } from './talebits.js';

const FEAT = { market: 'a great market', walls: 'town walls', house: 'a guest house', tavern: 'a famous tavern', academy: 'a school of healers', tombs: 'a deep tomb', library: 'a library', temple: 'a temple', monument: 'a monument' };
const HARM = { bloodless: 'A vampire does not grow old, has no shadow, and drinks blood.', moonbitten: 'A moon-beast turns into a wild animal at every full moon.', hollow: 'The undead do not grow old and have no heartbeat.' };
const MOOD = [[25, 'Very angry, close to a rebellion'], [50, 'Unhappy'], [80, 'Content'], [101, 'Happy']];
const valued = v => (v === 'valour' ? 'courage' : v);
const p = t => (t ? `<p>${t}</p>` : '');
const more = (title, inner) => (inner ? `<h3>${title}</h3>${inner}` : '');
const hero = (picture, inner) => `<div class="hero">${picture}<div>${inner}</div></div>`;
const some = (l, n, draw) => tiles(l.slice(0, n).map(draw)) + (l.length > n ? `<p class="dim">and ${num(l.length - n)} more</p>` : '');
const face = (id, label) => { const f = T.w.figs[id]; return btn(`${facePic(f)}<b>${esc(f.n)}</b><small>${esc(label || lifeSpan(f))}</small>`, 'ref', { k: `f${id}`, cls: 'kin' }); };
const life = f => { if (f.dead !== null) return stamp('Dead', ''); return f.curse === 'hollow' ? stamp('Undead', 'ill') : stamp('Alive', 'good'); };
const lifeSpan = f => (f.dead === null ? `${one(f)}, alive` : `died in year ${f.dead}`);
const figTile = f => tile(`f${f.id}`, f.n, deed(f));
const relicTile = a => tile(`a${a.id}`, a.n, cap(a.type));
const siteTile = s => tile(`s${s.id}`, s.n, siteLine(s));
const bookTile = b => tile(`k${b.id}`, b.n, `${cap(b.kind)} about ${b.topic}`);

function rank(f) {
  const P = PEOPLES[f.p], c = `the ${P.n} of`;
  if (f.role === P.title) return `${f.role} (${isLeader(f) ? 'leads' : 'led'} ${c} ${ref('c', f.civ)})`;
  if (f.role === P.general) return `${f.role} (${f.dead === null ? 'commands' : 'commanded'} the army of ${ref('c', f.civ)})`;
  if (f.role === P.priest) return `${f.role} (${f.dead === null ? 'leads' : 'led'} the faith of ${ref('c', f.civ)})`;
  return `${cap(roleOf(f))} of ${ref('c', f.civ)}`;
}
function family(f) {
  const up = f.parents || [], kids = f.kids || [];
  if (!up.length && !kids.length && f.spouse === null) return '';
  const line = (t, l) => (l.length ? `<div class="gen"><span>${t}</span><div>${l.join('')}</div></div>` : '');
  return more('Family', line('Parents', up.map(i => face(i))) + line('Married to', f.spouse === null || f.spouse === undefined ? [] : [face(f.spouse)]) + line('Children', kids.slice(0, 12).map(i => face(i))));
}
const TIES = [['friend', 'Friends'], ['mentor', 'Taught by'], ['pupil', 'Pupils'], ['rival', 'Rivals'], ['foe', 'Fought against']];

// The strip of battles of a war, a horde or a figure.
function fights(l, a, b) {
  return l.map(x => {
    const won = x.win === null ? 'Not over yet' : `Won by ${battleWinner(x)}`;
    const side = (x.win === a && 'one') || (x.win === b && 'two') || '';
    return btn(`<span class="yr">${x.y}</span><i class="flagged ${side}"></i><span class="grow"><b>${esc(cap(x.n))}</b><small>${esc(won)}. ${num(x.la + x.lb)} died.</small></span>`, 'ref', { k: `x${x.id}`, cls: 'li fight' });
  }).join('');
}
const tolls = (l, c) => l.reduce((n, x) => n + (x.a === c ? x.la : 0) + (x.b === c ? x.lb : 0), 0);

export const PAGES = {
  f(o) {
    const w = T.w, slew = of('slew', o.id), made = of('made', o.id), wrote = of('wrote', o.id), sang = of('sang', o.id), led = of('led', o.id), gang = of('gang', o.id), fought = of('fought', o.id);
    const said = [[o.brave, 'brave', 'timid'], [o.clever, 'clever', 'slow'], [o.pious, 'religious', 'not religious'], [o.cruel, 'cruel', 'gentle'], [o.greed, 'greedy', 'generous']].map(([v, a, b]) => (v > .75 && a) || (v < .25 && b)).filter(Boolean);
    let h = hero(facePic(o, 'big'), `${life(o)}<p class="lead">${esc(deed(o))}.</p>${o.called ? p(`Known as ${esc(o.called)}.`) : ''}${o.saint ? p(`Honoured as a saint since year ${o.saint}.`) : ''}`);
    h += kv([
      ['Animal', cap(one(o))], ['Position', rank(o)], ['Born', o.born < 0 ? `${count(-o.born, 'year')} before year 0` : `Year ${o.born}`],
      o.dead === null ? ['Age', w.year - o.born] : ['Died', `Year ${o.dead}, aged ${o.dead - o.born}`], o.dead !== null && ['Cause', cap(esc(o.how))],
      o.site !== null && o.site !== undefined && ['Home', ref('s', o.site)], o.job && ['Work', cap(o.job)], o.kills > 0 && ['Killed', num(o.kills)], said.length > 0 && ['Character', cap(said.join(', '))],
    ]);
    if (o.curse) h += `<div class="box gap ill"><b>${cap(CURSE[o.curse])}</b><p>${HARM[o.curse]}</p></div>`;
    if (o.captive && o.dead === null) h += `<p class="ill">A prisoner of ${ref('c', o.captive.by)} since year ${o.captive.y}.</p>`;
    if (o.oath && o.dead === null) h += `<p class="ill">Wants revenge on ${ref('f', o.oath.on)} for the death of ${ref('f', o.oath.for)}.</p>`;
    h += more('Monsters killed', tiles(slew.map(b => tile(`b${b.id}`, b.n, `${cap(b.body)}, killed in year ${b.died}`))));
    h += more('Relics made', some(made, 8, relicTile)) + more('Hordes and gangs led', tiles([...led.map(q => tile(`h${q.id}`, q.n, span(q))), ...gang.map(q => tile(`m${q.id}`, q.n, `Outlaws, formed in year ${q.y}`))]));
    h += family(o);
    const ties = TIES.map(([k, t]) => [t, (o.ties || []).filter(q => q.k === k).map(q => q.f)]).filter(q => q[1].length);
    if (ties.length) h += more('Friends and rivals', kv(ties.map(([t, l]) => [t, refs('f', l)])));
    h += more('Battles', fights(fought.slice(0, 12)));
    if (o.hurts && o.hurts.length) h += more('Old wounds', kv(o.hurts.map(q => [`Year ${q.y}`, `${q.gone ? 'Lost the' : 'Wounded in the'} ${esc(q.p)}${q.by === null ? '' : `, in a fight with ${ref('f', q.by)}`}`])));
    return h + more('Books and songs', some([...wrote.map(b => [`k${b.id}`, b]), ...sang.map(b => [`t${b.id}`, b])], 6, ([k, b]) => tile(k, b.n, cap(b.kind))));
  },
  b(o) {
    const w = T.w, hoard = w.relics.filter(a => a.beast === o.id && a.state === 'hoarded by'), prey = w.figs.filter(f => f.how && f.how.endsWith(` ${o.n}`)).sort((a, b) => fameOf(b) - fameOf(a));
    const killer = o.slayer === undefined ? '' : `, killed by ${ref('f', o.slayer)}`;
    let h = hero(beastPic(o, 'huge'), `${stamp(o.alive ? 'Alive' : 'Dead', o.alive ? 'ill' : '')}<p class="lead">${esc(o.desc)}</p>`);
    h += kv([
      ['Danger', pips(danger(o))], ['Killed', cap(count(o.kills, 'victim'))], POWER[o.power] && ['Power', POWER[o.power]],
      o.alive ? ['Lair', ref('r', w.region[o.home])] : ['Died', `Year ${o.died}${killer}`],
    ]);
    if (o.alive) h += `<div class="row gap">${mapBtn(o.home)}</div>`;
    return h + more('Relics in its lair', tiles(hoard.map(relicTile))) + more('Known victims', some(prey, 6, f => tile(`f${f.id}`, f.n, `${cap(roleOf(f))}, died in year ${f.dead}`)));
  },
  a(o) {
    const w = T.w, box = (key, t, at) => `<h3>Where it is now</h3><div class="box spot">${key ? picOf(key) : ''}<div><p>${t}</p>${at === undefined || at === null ? '' : mapBtn(at)}</div></div>`;
    let h = hero(relicPic(o, 'huge'), `<p class="lead">${cap(an(o.type))}${o.maker === null || o.maker === undefined ? '' : ` made by ${ref('f', o.maker)}`} in year ${o.made}.</p>${o.desc ? p(esc(o.desc)) : ''}`);
    if (o.state === 'held at') h += box(`s${o.at}`, `It is kept in ${ref('s', o.at)}, a town of ${ref('c', w.sites[o.at].civ)}.`, w.sites[o.at].at);
    else if (o.state === 'stolen by') h += box(`m${o.band}`, `The outlaws called ${ref('m', o.band)} stole it, and still have it.`, w.bands[o.band].at);
    else if (o.state === 'hoarded by') h += box(`b${o.beast}`, `It lies in the ${emptied(o)}lair of ${ref('b', o.beast)}, in ${ref('r', w.region[w.beasts[o.beast].home])}.`, w.beasts[o.beast].home);
    else if (o.state === 'hidden') h += `<h3>Where it is now</h3><p>It is hidden, and nobody knows the place. This riddle is the only clue:</p><p class="verse">${esc(o.riddle)}.</p>`;
    else h += '<h3>Where it is now</h3><p>It is lost. Nobody knows where it is.</p>';
    return h;
  },
  w(o) {
    const w = T.w, A = w.civs[o.a], B = w.civs[o.b], win = warWinner(o), l = of('war', o.id), ev = of('ev', `w${o.id}`), start = ev.find(e => e.t.includes('This was the start of')), da = tolls(l, A.id), db = tolls(l, B.id);
    const result = c => { if (o.end === null) return ''; if (win === null) return stamp('No winner', ''); return win === c.id ? stamp('Won', 'good') : stamp('Lost', 'ill'); };
    const side = (c, n, d, t) => `<div>${folkPic(c.p, 'big')}<b>${Ref('c', c.id)}</b>${result(c)}<small>${t}</small><small>${count(n, 'battle')} won</small>${d ? `<small>${num(d)} dead</small>` : ''}</div>`;
    let h = `<div class="vs">${side(A, o.sa, da, 'Attacker')}<i>against</i>${side(B, o.sb, db, 'Defender')}</div>`;
    if (o.sa + o.sb) h += `<div class="lab">Battles won</div>${versus(o.sa, o.sb, 'var(--one)', 'var(--two)')}`;
    if (da + db) h += `<div class="lab">Dead on each side</div>${versus(da, db, 'var(--one)', 'var(--two)')}`;
    h += `<div class="gap"></div>${kv([['When', span(o)], ['Dead', num(o.dead)], o.allies.length > 0 && ['Allies', `${refs('c', o.allies)} fought for ${ref('c', o.b)}`]])}`;
    if (start) h += more('How it began', p(rich(w, start.t.replace(/ This was the start of .*/, ''))));
    return h + more('Battles', fights(l, o.a, o.b));
  },
  x(o) {
    const outcome = c => { if (o.win === null) return ''; return o.win === c ? stamp('Won', 'good') : stamp('Lost', 'ill'); };
    const w = T.w, side = (c, n, g, t, lost, role) => `<div>${g === null ? folkPic(w.civs[c].p, 'big') : facePic(w.figs[g], 'big')}<b>${Ref('c', c)}</b>${outcome(c)}<small>${role}${g === null ? '' : `, led by ${ref('f', g)}`}</small><small>${count(n, 'fighter')}, ${num(lost)} died</small>${t ? `<small>Used ${esc(t)}</small>` : ''}</div>`;
    const kind = { field: 'Battle in the open', storm: 'Attack on a town', siege: 'Siege of a town' }[o.k];
    let h = `<div class="vs">${side(o.a, o.na, o.ga, o.ta, o.la, 'Attacker')}<i>against</i>${side(o.b, o.nb, o.gb, o.tb, o.lb, 'Defender')}</div>`;
    h += `<div class="lab">Dead on each side</div>${versus(o.la, o.lb, 'var(--one)', 'var(--two)')}<div class="gap"></div>`;
    h += kv([['When', span({ start: o.y, end: o.end })], ['Kind', kind], o.site !== null && o.site !== undefined && ['Place', ref('s', o.site)], o.war !== null ? ['Part of', ref('w', o.war)] : ['Attack by', ref('h', o.horde)], o.win === null && ['Result', 'Not over yet']]);
    if (o.notes.length) h += more('How it went', `<ol class="steps">${o.notes.map(n => `<li>${rich(w, n)}</li>`).join('')}</ol>`);
    return `${h}<div class="row gap">${mapBtn(o.at)}</div>`;
  },
  h(o) {
    const l = of('horde', o.id);
    return hero(facePic(T.w.figs[o.leader], 'big'), `${stamp(o.end === null ? 'Still attacking' : 'Over', o.end === null ? 'ill' : '')}<p class="lead">An army of raiders led by ${ref('f', o.leader)}.</p>`)
      + kv([['When', span(o)], ['Raiders', num(o.size)], ['Burned', cap(count(o.burned, 'town'))]]) + more('Battles', fights(l));
  },
  p: o => hero(signPic('woe', 'big'), `${stamp(o.end === null ? 'Still spreading' : 'Over', o.end === null ? 'ill' : '')}<p class="lead">${esc(o.sign)}</p>`)
    + kv([['When', span(o)], ['Dead', num(o.dead)], ['Began in', ref('s', o.from)], o.cure !== undefined && ['Cure', `Found by ${ref('f', o.cure)}`]]) + more('Towns that caught it', some(o.been.map(i => T.w.sites[i]), 8, siteTile)),
  c(o) {
    const w = T.w, S = liveSites(w, o).sort((a, b) => b.pop - a.pop), pals = Object.entries(o.rel).filter(([k, v]) => v >= 2 && w.civs[k].alive).map(([k]) => k), wars = w.wars.filter(v => v.a === o.id || v.b === o.id), now = wars.filter(v => v.end === null);
    let h = hero(folkPic(o.p, 'big'), `${stamp(o.alive ? 'Living people' : 'Gone', o.alive ? 'good' : '')}<p class="lead">${o.alive ? `${count(civPeople(o), 'inhabitant')} in ${count(S.length, 'town')}.` : `A people of ${PEOPLES[o.p].n} that no longer exists.`}</p>`);
    h += kv([
      ['Animals', cap(PEOPLES[o.p].n)], ['Founded', `Year ${o.founded}`], o.alive && ['Leader', ref('f', o.leader)], ['They value', [...new Set(o.values)].map(valued).join(' and ')], ['Gods', refs('g', o.gods) || 'none'],
      o.alive && o.calm !== undefined && ['Mood', MOOD.find(m => o.calm < m[0])[1]], o.alive && pals.length > 0 && ['Friends', refs('c', pals)], now.length > 0 && ['At war with', refs('c', now.map(v => (v.a === o.id ? v.b : v.a)))], o.alive && o.tribute !== null && ['Must pay', `${ref('c', o.tribute)}, every year`],
    ]);
    h += more('Inhabitants through the years', popCurve(q => q[1] === o.id, PEOPLES[o.p].c)) + more('Towns', some(S, 8, siteTile));
    h += more('Famous names', some(w.figs.filter(f => f.civ === o.id).map(f => [fameOf(f), f]).filter(q => q[0] > 3).sort((a, b) => b[0] - a[0]).map(q => q[1]), 6, figTile));
    h += more('Wars', some(wars.slice().reverse(), 6, v => tile(`w${v.id}`, v.n, `${span(v)}, ${num(v.dead)} dead`)));
    if (o.laws && o.laws.length) h += more('Laws', `<ul>${o.laws.map(l => `<li>${esc(cap(l.t))}. <span class="dim">Since year ${l.y}</span></li>`).join('')}</ul>`);
    const lore = (w.lore || []).filter(l => o.knows && o.knows[l.k] !== undefined);
    return h + more('What they know', lore.length ? p(cap(refs('d', lore.map(l => l.id), 40))) : '');
  },
  s(o) {
    const w = T.w, here = w.relics.filter(a => a.at === o.id && a.state === 'held at'), tower = o.kind === 'spire', folk = of('home', o.id).map(f => [fameOf(f), f]).filter(q => q[0] > 3).sort((a, b) => b[0] - a[0]).map(q => q[1]);
    const roads = [...new Set(w.roads.filter(r => r.a === o.id || r.b === o.id).map(r => (r.a === o.id ? r.b : r.a)))].filter(i => w.sites[i].pop > 0);
    let state = tower ? stamp('Dangerous', 'ill') : stamp('Lived in', 'good');
    if (o.ruin !== null) state = stamp('Ruin', '');
    let what = cap(an(placeKind(o)));
    if (o.player && o.ruin === null) what = 'Your burrow'; else if (o.city && o.pop > 0) what = `${cap(an(placeKind(o)))}, and a city since year ${o.city}`;
    let h = hero(placePic(o, 'huge'), `${state}<p class="lead">${what}.</p>`);
    h += kv([
      ['Where', ref('r', w.region[o.at])], [tower ? 'Built' : 'Founded', `Year ${o.founded}`], !tower && o.pop > 0 && ['Inhabitants', num(o.pop)], !tower && !o.player && ['People', ref('c', o.civ)], tower && ['Master', ref('f', o.master)], tower && o.ruin === null && ['Walking dead', num(o.husks)],
      o.ruin !== null && ['Fell', `Year ${o.ruin}, ${esc(o.how || 'nobody knows why')}`], o.ruin !== null && !tower && o.peak > 0 && ['At its largest', count(o.peak, 'inhabitant')],
      o.goods && o.goods.length > 0 && ['Sells', esc(o.goods.join(', '))], o.pop > 0 && o.buys && o.buys.length > 0 && ['Buys', esc(o.buys.slice(-6).join(', '))], o.feats.length > 0 && !tower && ['Buildings', cap(o.feats.map(k => FEAT[k] || k).join(', '))], o.pop > 0 && roads.length > 0 && ['Roads to', refs('s', roads.slice(0, 10))],
    ]);
    h += `<div class="row gap">${mapBtn(o.at)}</div>`;
    if (!tower && !o.player) h += more('Inhabitants through the years', popCurve(q => q[0] === o.id, PEOPLES[o.p].c));
    return h + more('Relics kept here', some(here, 8, relicTile)) + more('Famous names', some(folk, 6, figTile));
  },
  l(o) {
    return hero(markPic(o, 'huge'), `<p class="lead">${cap(an(MARK[o.k]))} in ${ref('r', T.w.region[o.at])}.</p>`)
      + kv([o.h > 0 && ['Height', `${num(o.h)} metres`], o.k === 'river' && ['Length', squares(o.len)], o.k === 'river' && ['Flows to', o.into === null ? `the ${o.sea || 'sea'}` : ref('l', o.into)], o.size > 0 && ['Size', squares(o.size)], o.by !== undefined && ['Explored by', `${ref('f', o.by)}, in year ${o.y}`], o.holy !== undefined && ['Holy place of', ref('g', o.holy)]])
      + `<div class="row gap">${mapBtn(o.at)}</div>`;
  },
  r(o) {
    const w = T.w, in_ = q => w.region[q] === o.id, S = w.sites.filter(s => in_(s.at)).sort((a, b) => b.pop - a.pop), B = w.beasts.filter(b => b.alive && in_(b.home)), M = (w.marks || []).filter(m => in_(m.at));
    return hero(regionPic(o, 'huge'), `<p class="lead">${BIOMES[o.b].n}, ${squares(o.size)}.</p>${mapBtn(o.at)}`)
      + more('Monsters that live here', tiles(B.map(b => tile(`b${b.id}`, b.n, cap(b.body))))) + more('Towns and ruins', some(S, 10, siteTile)) + more('Landmarks', some(M, 8, m => tile(`l${m.id}`, m.n, cap(MARK[m.k]))));
  },
  g: o => hero(signPic('faith', 'big'), `<p class="lead">God of ${o.spheres.join(' and ')}.</p>${p(esc(o.desc))}`)
    + kv([['First known to', `the ${PEOPLES[o.p].n}`], ['Worshipped by', refs('c', T.w.civs.filter(c => c.alive && c.gods.includes(o.id)).map(c => c.id)) || 'nobody now']]) + more('Faith groups', tiles(T.w.orders.filter(q => q.god === o.id).map(q => tile(`o${q.id}`, q.n, `Since year ${q.y}`)))) + more('Holy places', tiles((T.w.marks || []).filter(m => m.holy === o.id).map(m => tile(`l${m.id}`, m.n, cap(MARK[m.k]))))),
  o: o => hero(signPic('faith', 'big'), `${stamp(o.gone ? 'Gone' : 'Active', o.gone ? '' : 'good')}<p class="lead">A group that serves ${ref('g', o.god)}.</p>`)
    + kv([['Temple', ref('s', o.seat)], ['Founded', `Year ${o.y}`], o.gone && ['Ended', `Year ${o.gone}`], o.from !== undefined && ['Broke away from', ref('o', o.from)], o.by !== undefined && ['Founder', ref('f', o.by)]]),
  m: o => hero(facePic(T.w.figs[o.leader], 'big'), `${stamp(o.alive ? 'Still free' : 'Gone', o.alive ? 'ill' : '')}<p class="lead">A gang of outlaws formed by ${ref('f', o.leader)}.</p>`)
    + kv([['Formed', `Year ${o.y}`], o.alive && ['Members', num(o.size)], o.robberies > 0 && ['Robberies', num(o.robberies)], ['Hiding in', ref('r', T.w.region[o.at])]]) + more('Stolen relics', tiles(T.w.relics.filter(a => a.band === o.id && a.state === 'stolen by').map(relicTile))),
  k: o => hero(signPic('culture', 'big'), `<p class="lead">${cap(an(o.kind))} about ${esc(o.topic)}.</p>`) + kv([['Written by', o.author ? esc(o.author) : ref('f', o.by)], ['Year', o.y]]) + more('By the same writer', some(of('wrote', o.by).filter(b => b !== o), 6, bookTile)),
  t: o => hero(signPic('song', 'big'), `<p class="lead">${cap(an(o.mood))} ${o.kind}.</p>`) + kv([[o.mood === 'rousing' ? 'About' : 'Composed by', ref('f', o.by)], ['Year', o.y]]),
  d(o) {
    const w = T.w, who = w.civs.filter(c => c.alive && c.knows && c.knows[o.k] !== undefined).map(c => c.id);
    let first = `First worked out in year ${o.y}${o.by === null ? '' : ` by ${ref('f', o.by)}`}.`;
    if (o.y === null) first = o.lost ? `Lost in year ${o.lost}, when nobody was left who knew it.` : 'Nobody has worked it out yet.';
    return hero(signPic('learn', 'big'), `<p class="lead">${first}</p>`)
      + kv([['Subject', cap(FIELD[o.f])], o.y !== null && ['First people', ref('c', o.civ)], o.need.length > 0 && ['Needs first', refs('d', o.need.map(k => w.lore.find(l => l.k === k).id))], ['Known to', refs('c', who) || 'nobody']]);
  },
};
export { figTile, relicTile, siteTile, whereIs };
