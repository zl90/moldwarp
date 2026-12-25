// One creature: what they do, think, know, wear, and who they love.
import { UNITS, ITEMS, RECIPES, BUILD, FACETS, NEEDS, DREAMS, LABOR_GROUPS, LABORS, SKILLS, FOLK, rankOf, levelOf, xpFor, itemName } from '../data.js';
import { hostile } from '../sim/core.js';
import { ageOf, speciesOf, tradeOf, first, an } from '../sim/units.js';
import { health, downed, stamina } from '../sim/body.js';
import { wounds } from './anatomy.js';
import { roomValue, roomWord } from '../sim/build.js';
import { officesOf } from '../sim/life.js';
import { squadOf, ORDERS } from '../sim/squads.js';
import { esc, cap, btn, meter, kv, sheet, on, redraw, hideSheet, toast } from './dom.js';
import { app, V, fmtDay } from './state.js';
import { pic, itemPic } from './icons.js';
import { moodWord, needWord } from './hud.js';

const find = id => { const G = app.G; return G.unitById.get(+id) || G.held.find(u => u.id === +id) || G.away.flatMap(m => m.men).find(u => u.id === +id); };
export const nameOf = id => { const G = app.G, u = find(id), d = G.dead.find(q => q.id === id); if (u) return u.name; return d ? `${d.n} (dead)` : 'somebody far away'; };
const target = j => { const u = j.who && find(j.who); return u ? u.name : 'somebody'; };
const thing = j => { const it = j.items && app.G.items.get(j.items[0]); return it ? itemName(it) : 'something'; };
const MARKS = { dig: 'Digging', stair: 'Digging a shaft', ramp: 'Digging a ramp', pit: 'Digging a pit', chop: 'Felling a tree', pick: 'Gathering plants', smooth: 'Smoothing stone', engrave: 'Engraving', unmake: 'Taking down stonework' };
const DOES = {
  desig: j => { const d = app.G.desig.get(j.d); return MARKS[d ? d.t : j.k] || 'Working'; }, make: j => `Making: ${RECIPES[j.r].n.toLowerCase()}`, build: j => { const b = app.G.buildings.get(j.b); return b ? `Building ${an(BUILD[b.type].n.toLowerCase())}` : 'Building'; },
  haul: j => `Carrying ${thing(j)}`, bury: () => 'Burying the dead', undo: () => 'Taking something down', reload: () => 'Resetting a trap', pull: j => ((app.G.buildings.get(j.b) || {}).type === 'bell' ? 'Going to ring the great bell' : 'Going to a lever'), search: () => 'Searching for an old secret', crank: () => 'Pumping', fire: () => 'Working a siege engine', tame: () => 'Taming a beast', sow: j => `Sowing ${j.crop}`, reap: () => 'Harvesting', tend: j => `Tending ${target(j)}`, feed: j => `Bringing food to ${target(j)}`,
  fish: () => 'Fishing', clean: () => 'Cleaning', slaughter: () => 'Slaughtering a beast', milk: () => 'Milking', shear: () => 'Shearing', pasture: () => 'Fetching a beast', lead: j => `Leading ${target(j)}`, drill: () => 'Training a war beast', fill: () => 'Filling a pond', hunt: j => `Hunting ${target(j)}`, show: () => 'Setting up a display',
  eat: () => 'Eating', drink: () => 'Drinking', sleep: () => 'Sleeping', wear: () => 'Getting dressed', quiver: () => 'Fetching bolts', fight: j => `Fighting ${target(j)}`, flee: () => 'Running away', rescue: j => `Carrying ${target(j)} to bed`, relic: () => 'Working on something strange', post: () => 'Practising at a post', butts: () => 'Practising at the butts', spar: j => `Sparring with ${target(j)}`,
};
const ACT = { friends: 'Visiting a friend', family: 'With family', drink: 'At the tavern', pray: 'Praying', learn: 'Reading', art: 'Admiring fine things', music: 'Listening to music', rest: 'Doing nothing at all', roam: 'Taking the air', fight: 'Shadow boxing', help: 'Sitting with the sick', shop: 'Admiring fine things', party: 'At the feast' };
export function doing(G, u) {
  if (u.berserk) return 'In a wild rage';
  if (u.jailed > G.tick) return 'Locked up';
  if (downed(G, u)) return u.out > G.tick ? 'Out cold' : 'Cannot stand';
  const j = u.job;
  if (j) return j.type === 'act' ? ACT[j.k] || ACT[j.kind] || ACT[j.need] || 'At leisure' : (DOES[j.type] || (() => 'Busy'))(j);
  if (u.hum) return u.hum.lack ? `Waits for ${/^an? /.test(u.hum.lack) ? u.hum.lack : needWord([u.hum.lack])}` : 'Hearing the Hum';
  if (u.gloom > G.tick) return 'Sunk in gloom';
  if (u.abed) return 'Resting in bed';
  if (u.child) return 'Playing';
  const s = squadOf(G, u);
  if (s && s.order.k !== 'off' && u.idle === 0) return ORDERS[s.order.k];
  return 'Nothing to do';
}
const TABS = [['now', 'Now'], ['mind', 'Mind'], ['work', 'Labour'], ['skill', 'Skills'], ['body', 'Health'], ['gear', 'Gear'], ['kin', 'Kin'], ['log', 'Fights']];
let tab = 'now';
export function unitSheet(id, t) {
  const G = app.G, u = find(id);
  if (!u) { toast('They are not here any more.'); return; }
  const isFolk = u.k === 'mole';
  if (t) tab = t;
  if (!isFolk && !['now', 'body', 'log', 'gear'].includes(tab)) tab = 'now';
  V.sel = u.id;
  const tabs = TABS.filter(([k]) => isFolk || ['now', 'body', 'log'].includes(k)).map(([k, n]) => btn(n, 'utab', { k, u: u.id, cls: k === tab ? 'on' : '' })).join('');
  sheet(cap(u.name), () => (u.gone ? `<p>${esc(cap(u.name))} is gone.</p>` : BODY[tab](G, u)), { live: 1, tall: isFolk && tab !== 'now', tabs });
}
const bar = (n, v, c) => `<span>${n}</span>${meter(v, c)}`;
const hue = v => { if (v > 60) return '#70c060'; return v > 30 ? '#e0b040' : '#e05040'; };
const BODY = {
  now(G, u) {
    if (u.k !== 'mole') return other(G, u);
    const off = officesOf(G, u), sq = squadOf(G, u), away = !G.unitById.get(u.id), bed = G.buildings.get(u.bed);
    const food = 100 - Math.min(100, u.hu), drink = 100 - Math.min(100, u.th2), rest = 100 - Math.min(100, u.ti);
    return `<div class="who">${pic(`u:${u.id}`, 'big')}<div class="grow"><b>${esc(tradeOf(u))}</b><p>${cap(speciesOf(u))}, ${ageOf(G, u)} years old. ${off.length ? `${esc(off.join(', '))}. ` : ''}${sq ? `Serves in ${esc(sq.n)}.` : ''}</p><p class="gold">${away ? 'Away from home' : esc(doing(G, u))}</p></div></div>
    <div class="meters">${bar('Fed', food, hue(food))}${bar('Watered', drink, hue(drink))}${bar('Rested', rest, hue(rest))}${bar(cap(moodWord(u.mood)), u.mood, hue(u.mood))}${bar('Strain', Math.max(0, u.stress), u.stress > 55 ? '#e05040' : '#8878a8')}${bar('Health', health(u) * 100, hue(health(u) * 100))}</div>
    ${kv([['Bed', bed ? `${roomWord(roomValue(G, bed.tiles[0]))}` : 'none of their own'], u.pet && find(u.pet) && ['Pet', esc(find(u.pet).name)], u.due && ['Expecting', 'a child']])}
    <div class="row wrap gap">${btn(V.follow === u.id ? 'Stop following' : 'Follow', 'ufollow', { k: u.id })}${btn('Rename', 'uname', { k: u.id })}${u.child ? '' : btn(sq ? 'Change squad' : 'Join a squad', 'usquad', { k: u.id })}${btn(u.ward ? 'Change ward' : 'Keep in a ward', 'uward', { k: u.id })}</div>`;
  },
  mind(G, u) {
    const f = Object.entries(FACETS).map(([k, t]) => [Math.abs(u.fa[k] - 50), u.fa[k] < 50 ? t[0] : t[1], u.fa[k]]).filter(q => q[0] > 16).sort((a, b) => b[0] - a[0]).slice(0, 6), g = u.god !== null && G.world.gods[u.god];
    const need = Object.entries(NEEDS).filter(([k]) => u.need[k] < 35).sort((a, b) => u.need[a[0]] - u.need[b[0]]);
    return `<p>${esc(first(u))} ${f.length ? list(f.map(q => q[1])) : 'is an even-tempered soul'}. They like ${esc(u.like)} and hate ${esc(u.hate)}. They ${esc(u.quirk.replace(/^(never )?(\w+s)\b/, (_, no, v) => (no || '') + un(v)))}. ${u.dreamt ? 'They have fulfilled their dream to' : 'They dream to'} ${esc((DREAMS.find(d => d[1] === u.dream) || DREAMS[0])[0])}.${g ? ` They worship ${esc(g.n)}.` : ' They worship no god.'}</p>
    ${need.length ? `<h3>Longs to</h3><p>${esc(cap(list(need.map(q => NEEDS[q[0]][0]))))}.</p>` : ''}<h3>Lately</h3>${u.th.slice().sort((a, b) => b.t - a.t).map(o => `<div class="ev"><b class="${o.v < 0 ? 'ill' : 'good'}">${o.v > 0 ? '+' : ''}${o.v}</b>${esc(cap(o.txt))}</div>`).join('') || '<p class="dim">Nothing much on their mind.</p>'}`;
  },
  work(G, u) {
    if (u.child) return '<p>Too young to work.</p>';
    return `<div class="row gap">${btn('All', 'uall', { k: u.id, v: 1 })}${btn('None', 'uall', { k: u.id, v: 0 })}${btn('Only their best', 'ubest', { k: u.id })}</div>${Object.entries(LABOR_GROUPS).map(([g, l]) => `<h3>${g}</h3><div class="chips">${Object.entries(l).map(([k, n]) => btn(`${n}${levelOf(u.sk[k]) ? ` ${levelOf(u.sk[k])}` : ''}`, 'ulab', { k, u: u.id, cls: u.lab[k] ? 'on' : '' })).join('')}</div>`).join('')}`;
  },
  skill(G, u) {
    const l = Object.entries(u.sk).filter(([k, x]) => SKILLS[k] && x > 20).sort((a, b) => b[1] - a[1]);
    return l.map(([k, x]) => { const n = levelOf(x), a = n ? xpFor(n) : 0, b = xpFor(n + 1); return `<div class="sk"><span>${SKILLS[k]}</span><small>${rankOf(n)}</small>${meter((x - a) / (b - a) * 100, '#80a8e0')}</div>`; }).join('') || '<p class="dim">No skills yet.</p>';
  },
  body(G, u) {
    const a = u.at;
    return `<div class="meters">${bar('Blood', u.blood, '#d04848')}${bar('Pain', u.pain, '#e0a040')}${bar('Breath', stamina(G, u), '#70b0d0')}</div>${u.numb > 10 ? '<p class="ill">Numb with venom.</p>' : ''}${u.curse ? '<p class="ill">Something is not right with them.</p>' : ''}${wounds(G, u)}${a ? `<h3>Build</h3><p>${list([word(a.str, 'weak', 'strong'), word(a.agi, 'slow', 'quick'), word(a.tough, 'frail', 'tough'), word(a.heal, 'slow to heal', 'quick to heal'), word(a.wit, 'slow to learn', 'quick to learn')].filter(Boolean)) || 'Ordinary in every way'}.</p>` : ''}`;
  },
  gear(G, u) {
    const l = Object.entries(u.eq || {}).map(([k, id]) => [k, G.items.get(id)]).filter(q => q[1]), c = (u.carry || []).map(id => G.items.get(id)).filter(Boolean);
    const r = (t, it) => btn(`${itemPic(it)}<span class="grow"><b>${esc(cap(itemName(it)))}</b><small>${t}</small></span>`, 'item', { k: it.id, cls: 'li' });
    return l.map(([k, it]) => r(k === 'quiver' ? 'in the quiver' : SLOT[ITEMS[it.t].cat] || 'worn', it)).join('') + c.map(it => r('carried', it)).join('') || '<p class="dim">Nothing at all.</p>';
  },
  kin(G, u) {
    const p = (h, ids) => (ids.length ? `<h3>${h}</h3>${ids.map(id => (find(id) ? btn(`${pic(`u:${id}`)}<span class="grow">${esc(nameOf(id))}</span>`, 'unit', { k: id, cls: 'li' }) : `<div class="li dim">${esc(nameOf(id))}</div>`)).join('')}` : '');
    const foes = Object.entries(u.rel).filter(q => q[1] < -30).map(q => +q[0]);
    return p('Wed to', u.spouse ? [u.spouse] : []) + p('Parents', u.parents) + p('Children', u.kids) + p('Friends', u.fr.filter(i => i !== u.spouse)) + p('Cannot stand', foes) || '<p class="dim">They know nobody well yet.</p>';
  },
  log(G, u) { return G.combat.filter(c => c.a === u.id || c.b === u.id).slice(-60).reverse().map(c => `<div class="ev"><b>${fmtDay(c.t)}</b>${esc(c.txt)}</div>`).join('') || '<p class="dim">They have not been in a fight lately.</p>'; },
};
const SLOT = { gear: 'arms and armour', dress: 'worn' };
const VERB = { taps: 'tap', hums: 'hum', keeps: 'keep', tells: 'tell', names: 'name', snores: 'snore', finishes: 'finish', polishes: 'polish', walks: 'walk', apologises: 'apologise', counts: 'count', sings: 'sing' };
const un = m => VERB[m] || m;
const word = (v, a, b) => { if (v < .36) return a; return v > .64 ? b : ''; };
export const list = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || '');
function other(G, u) {
  const d = UNITS[u.k], foe = hostile(u), caged = G.held.includes(u), st = [];
  if (foe) st.push('A foe'); else if (u.tamed) st.push(u.owner && find(u.owner) ? `Belongs to ${find(u.owner).name}` : 'Tame'); else if (u.k === 'guest') st.push('A visitor'); else if (u.k === 'ally') st.push('A sworn friend'); else if (u.k === 'trader') st.push('With the caravan'); else st.push('Wild');
  if (caged) st.push('caged'); else if (downed(G, u)) st.push('down');
  if (u.job) st.push(doing(G, u).toLowerCase());
  const own = u.tamed && !caged;
  let h = `<div class="who">${pic(`u:${u.id}`, 'big')}<div class="grow"><b>${esc(cap(FOLK[u.peo] ? speciesOf(u) : d.n))}</b><p>${esc(st.join(', '))}.</p>${u.desc ? `<p>${esc(u.desc)}</p>` : ''}</div></div><div class="meters">${bar('Health', health(u) * 100, hue(health(u) * 100))}</div>`;
  if (foe && !caged && G.squads.length) h += `<h3>Send a squad</h3><div class="row wrap">${G.squads.map(s => btn(esc(s.n), 'ukill', { k: u.id, s: s.id, cls: s.order.who === u.id ? 'on' : '' })).join('')}</div>`;
  if (own) {
    const pens = G.zones.filter(z => z.type === 'pasture');
    h += `<p class="dim">${[d.eggs && 'Lays eggs in a nest box', d.milk && 'gives milk', d.wool && 'gives wool', d.graze && 'needs grass'].filter(Boolean).join(', ')}</p><h3>Pasture</h3><div class="chips">${btn('Roams free', 'upen', { k: u.id, z: 0, cls: u.pen ? '' : 'on' })}${pens.map((z, k) => btn(z.n || `Pasture ${k + 1}`, 'upen', { k: u.id, z: z.id, cls: u.pen === z.id ? 'on' : '' })).join('')}</div>
    <div class="row wrap gap">${btn(u.cull ? 'Spare it' : 'Slaughter it', 'ucull', { k: u.id, cls: 'bad' })}${u.warBeast || !d.war ? '' : btn(u.drill ? 'In training' : 'Train it for war', 'udrill', { k: u.id, cls: u.drill ? 'on' : '' })}</div>`;
  }
  return `${h}<div class="row wrap gap">${caged ? '' : btn(V.follow === u.id ? 'Stop following' : 'Follow', 'ufollow', { k: u.id })}</div>`;
}
const onU = fn => d => { const u = find(d.u || d.k); if (u) fn(u, d, app.G); redraw(); };
const flip = (o, k) => { o[k] = o[k] ? 0 : 1; };
on({
  unit: d => { const u = find(d.k); if (!u) { toast('They are gone.'); return; } if (app.G.unitById.has(u.id)) app.goto(u.i, true); unitSheet(u.id); },
  utab: d => { tab = d.k; unitSheet(+d.u); },
  ufollow: d => { V.follow = V.follow === +d.k ? 0 : +d.k; if (V.follow) hideSheet(); else redraw(); },
  uname: d => { const u = find(d.k); sheet('Rename', () => `<div class="row"><input id="nn" class="grow" maxlength="32" value="${esc(u.name)}" aria-label="New name">${btn('Save', 'unamed', { k: u.id, cls: 'pri' })}</div>`, { back: 'unit', backData: { k: u.id } }); },
  unamed: d => { const u = find(d.k), v = document.querySelector('#nn').value.trim(); if (v) u.name = v; unitSheet(u.id); },
  ulab: onU((u, d) => flip(u.lab, d.k)), uall: onU((u, d) => { for (const k in LABORS) u.lab[k] = +d.v; }),
  ubest: onU(u => { const b = Object.keys(LABORS).sort((a, q) => (u.sk[q] || 0) - (u.sk[a] || 0)).slice(0, 3); for (const k in LABORS) u.lab[k] = b.includes(k) && u.sk[k] ? 1 : 0; }),
  usquad: d => { const G = app.G, u = find(d.k); sheet(`Squad for ${first(u)}`, () => `<div class="grid">${btn('<b>None</b><small>A civilian</small>', 'usq', { k: u.id, s: 0, cls: `card ${u.squad ? '' : 'on'}` })}${G.squads.map(s => btn(`<b>${esc(s.n)}</b><small>${s.men.length} serving</small>`, 'usq', { k: u.id, s: s.id, cls: `card ${u.squad === s.id ? 'on' : ''}` })).join('')}${btn('<b>A new squad</b><small>Led by them</small>', 'usq', { k: u.id, s: 'new', cls: 'card' })}</div>`, { back: 'unit', backData: { k: u.id } }); },
  uward: d => { const G = app.G, u = find(d.k), w = G.zones.filter(z => z.type === 'burrow'); sheet(`Ward for ${first(u)}`, () => `<p class="dim">A ward keeps somebody inside an area. Mark wards in Areas.</p><div class="chips">${btn('Free to roam', 'uwd', { k: u.id, z: 0, cls: u.ward ? '' : 'on' })}${w.map(z => btn(esc(z.n), 'uwd', { k: u.id, z: z.id, cls: u.ward === z.id ? 'on' : '' })).join('')}</div>`, { back: 'unit', backData: { k: u.id } }); },
  uwd: onU((u, d) => { u.ward = +d.z; }),
  ukill: d => { const s = app.G.squads.find(q => q.id === +d.s); s.order = { k: 'kill', who: +d.k }; toast(`${s.n} will hunt it down.`); redraw(); },
  upen: onU((u, d) => { u.pen = +d.z; u.penWait = 0; }), ucull: onU(u => flip(u, 'cull')), udrill: onU(u => flip(u, 'drill')),
});
