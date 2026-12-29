// One creature: what they do, think, know, wear, and who they love.
import { UNITS, ITEMS, RECIPES, BUILD, FACETS, NEEDS, DREAMS, LABOR_GROUPS, SKILLS, FOLK, rankOf, levelOf, xpFor, itemName } from '../data.js';
import { foeOf } from '../render/frame.js';
import { ageOf, speciesOf, tradeOf, first } from '../sim/units.js';
import { health, downed, stamina } from '../sim/body.js';
import { wounds } from './anatomy.js';
import { roomValue, roomWord } from '../sim/build.js';
import { officesOf } from '../sim/life.js';
import { squadOf } from '../sim/squads.js';
import { esc, cap, btn, meter, kv, sheet, on, redraw, hideSheet, toast } from './dom.js';
import { app, V, fmtDay } from './state.js';
import { act, ours } from './act.js';
import { pic, itemPic } from './icons.js';
import { moodWord, needWord } from './hud.js';

const find = id => { const G = app.G; return G.unitById.get(+id) || G.held.find(u => u.id === +id) || G.away.flatMap(m => m.men).find(u => u.id === +id); };
export const nameOf = id => { const G = app.G, u = find(id), d = G.dead.find(q => q.id === id); if (u) return u.name; return d ? `${d.n} (dead)` : 'somebody far away'; };
const target = j => { const u = j.who && find(j.who); return u ? u.name : 'somebody'; };
const thing = j => { const it = j.items && app.G.items.get(j.items[0]); return it ? itemName(it) : 'something'; };
const MARKS = { dig: 'Digging', stair: 'Digging stairs', ramp: 'Digging a ramp', pit: 'Digging a pit', chop: 'Chopping a tree', pick: 'Gathering plants', smooth: 'Smoothing stone', engrave: 'Engraving', unmake: 'Demolishing' };
const DOES = {
  desig: j => { const d = app.G.desig.get(j.d); return MARKS[d ? d.t : j.k] || 'Working'; }, make: j => `Working on: ${RECIPES[j.r].n.toLowerCase().replace(/ \(.*/, '')}`, build: j => { const b = app.G.buildings.get(j.b); return b ? `Building: ${BUILD[b.type].n.toLowerCase()}` : 'Building'; },
  haul: j => `Carrying ${thing(j)}`, bury: () => 'Burying the dead', undo: () => 'Demolishing', reload: () => 'Resetting a trap', pull: j => ((app.G.buildings.get(j.b) || {}).type === 'bell' ? 'Going to ring the great bell' : 'Going to pull a lever'), search: () => 'Searching for an old secret', crank: () => 'Pumping', fire: () => 'Firing a siege engine', tame: () => 'Taming an animal', sow: j => `Sowing ${j.crop}`, reap: () => 'Harvesting', tend: j => `Treating ${target(j)}`, feed: j => `Bringing food to ${target(j)}`,
  fish: () => 'Fishing', clean: () => 'Cleaning', slaughter: () => 'Slaughtering an animal', milk: () => 'Milking', shear: () => 'Shearing', pasture: () => 'Fetching an animal', lead: j => `Leading ${target(j)}`, drill: () => 'Training a war animal', fill: () => 'Filling a pond', hunt: j => `Hunting ${target(j)}`, show: () => 'Setting up a display',
  eat: () => 'Eating', drink: () => 'Drinking', sleep: () => 'Sleeping', wear: () => 'Getting dressed', quiver: () => 'Fetching bolts', fight: j => `Fighting ${target(j)}`, flee: () => 'Running away', rescue: j => `Carrying ${target(j)} to bed`, relic: () => 'Making a legendary treasure', post: () => 'Practising fighting', butts: () => 'Practising with a crossbow', spar: j => `Sparring with ${target(j)}`,
};
const ACT = { friends: 'Visiting a friend', family: 'With family', drink: 'At the tavern', pray: 'Praying', learn: 'Reading', art: 'Admiring fine things', music: 'Listening to music', rest: 'Resting', roam: 'Taking a walk', fight: 'Practising fighting', help: 'Sitting with the sick', shop: 'Admiring fine things', party: 'At the feast', vigil: 'Keeping a vigil in the crypt' };
const ON_DUTY = { train: 'Training', station: 'Guarding a spot', patrol: 'On patrol', kill: 'Going to attack an enemy' };
export function doing(G, u) {
  if (u.berserk) return 'In a wild rage';
  if (u.jailed > G.tick) return 'In jail';
  if (downed(G, u)) return u.out > G.tick ? 'Unconscious' : 'Cannot stand';
  const j = u.job;
  if (j) return j.type === 'act' ? ACT[j.k] || ACT[j.kind] || ACT[j.need] || 'Enjoying free time' : (DOES[j.type] || (() => 'Busy'))(j);
  if (u.hum) return u.hum.lack ? `Waits for ${/^an? /.test(u.hum.lack) ? u.hum.lack : needWord([u.hum.lack])}` : 'Has a great idea';
  if (u.gloom > G.tick) return 'Too sad to work';
  if (u.abed) return 'Resting in bed';
  if (u.child) return 'Playing';
  const s = squadOf(G, u);
  if (s && s.order.k !== 'off' && u.idle === 0) return ON_DUTY[s.order.k];
  return 'Nothing to do';
}
const TABS = [['now', 'Now'], ['mind', 'Mind'], ['work', 'Jobs'], ['skill', 'Skills'], ['body', 'Health'], ['gear', 'Equipment'], ['kin', 'Family'], ['log', 'Fights']];
let tab = 'now';
export function unitSheet(id, t) {
  const u = find(id);
  if (!u) { toast('They are not here any more.'); return; }
  const isFolk = u.k === 'mole';
  if (t) tab = t;
  if (!isFolk && !['now', 'body', 'log', 'gear'].includes(tab)) tab = 'now';
  V.sel = u.id;
  const tabs = TABS.filter(([k]) => isFolk || ['now', 'body', 'log'].includes(k)).map(([k, n]) => btn(n, 'utab', { k, u: u.id, cls: k === tab ? 'on' : '' })).join('');
  sheet(cap(u.name), () => { const q = find(id); return !q || q.gone ? `<p>${esc(cap(u.name))} is gone.</p>` : BODY[tab](app.G, q); }, { live: 1, tall: isFolk && tab !== 'now', tabs });
}
const bar = (n, v, c) => `<span>${n}</span>${meter(v, c)}`;
const hue = v => { if (v > 60) return '#70c060'; return v > 30 ? '#e0b040' : '#e05040'; };
const BODY = {
  now(G, u) {
    if (u.k !== 'mole') return other(G, u);
    const off = officesOf(G, u), sq = squadOf(G, u), away = !G.unitById.get(u.id), bed = G.buildings.get(u.bed);
    const food = 100 - Math.min(100, u.hu), drink = 100 - Math.min(100, u.th2), rest = 100 - Math.min(100, u.ti);
    return `<div class="who">${pic(`u:${u.id}`, 'big')}<div class="grow"><b>${esc(tradeOf(u))}</b><p>${cap(speciesOf(u))}, ${ageOf(G, u)} years old. ${off.length ? `${esc(off.join(', '))}. ` : ''}${sq ? `Fights in ${esc(sq.n)}.` : ''}</p><p class="gold">${away ? 'Away from home' : esc(doing(G, u))}</p></div></div>
    <div class="meters">${bar('Food', food, hue(food))}${bar('Drink', drink, hue(drink))}${bar('Rest', rest, hue(rest))}${bar(`Mood: ${moodWord(u.mood)}`, u.mood, hue(u.mood))}${bar('Stress', Math.max(0, u.stress), u.stress > 55 ? '#e05040' : '#8878a8')}${bar('Health', health(u) * 100, hue(health(u) * 100))}</div>
    ${kv([['Bed', bed ? `${roomWord(roomValue(G, bed.tiles[0]))}` : 'none yet'], u.pet && find(u.pet) && ['Pet', esc(find(u.pet).name)], u.due && ['Expecting', 'a child']])}
    <div class="row wrap gap">${btn(V.follow === u.id ? 'Stop following' : 'Follow', 'ufollow', { k: u.id })}${btn('Rename', 'uname', { k: u.id })}${u.child ? '' : btn(sq ? 'Change squad' : 'Join a squad', 'usquad', { k: u.id })}${btn(u.ward ? 'Change zone' : 'Keep in a zone', 'uward', { k: u.id })}</div>`;
  },
  mind(G, u) {
    const f = Object.entries(FACETS).map(([k, t]) => [Math.abs(u.fa[k] - 50), u.fa[k] < 50 ? t[0] : t[1], u.fa[k]]).filter(q => q[0] > 16).sort((a, b) => b[0] - a[0]).slice(0, 6), g = u.god !== null && G.world.gods[u.god];
    const need = Object.entries(NEEDS).filter(([k]) => u.need[k] < 35).sort((a, b) => u.need[a[0]] - u.need[b[0]]);
    return `<p>${esc(first(u))} ${f.length ? list(f.map(q => q[1])) : 'is calm and ordinary'}. They like ${esc(u.like)} and hate ${esc(u.hate)}. They ${esc(u.quirk.replace(/^(never )?(\w+s)\b/, (_, no, v) => (no || '') + un(v)))}. ${u.dreamt ? 'They made a dream come true: to' : 'They dream to'} ${esc((DREAMS.find(d => d[1] === u.dream) || DREAMS[0])[0])}.${g ? ` They pray to ${esc(g.n)}.` : ' They pray to no god.'}</p>
    ${need.length ? `<h3>Wants to</h3><p>${esc(cap(list(need.map(q => NEEDS[q[0]][0]))))}.</p>` : ''}<h3>What changed their mood</h3>${u.th.slice().sort((a, b) => b.t - a.t).map(o => `<div class="ev"><b class="${o.v < 0 ? 'ill' : 'good'}">${o.v > 0 ? '+' : ''}${o.v}</b>${esc(cap(o.txt))}</div>`).join('') || '<p class="dim">Nothing special happened lately.</p>'}`;
  },
  work(G, u) {
    if (u.child) return '<p>Too young to work.</p>';
    return `<div class="row gap">${btn('All jobs', 'uall', { k: u.id, v: 1 })}${btn('No jobs', 'uall', { k: u.id, v: 0 })}${btn('Best 3 only', 'ubest', { k: u.id })}</div><p class="dim">Tap a job to switch it on or off. The number is their skill level.</p>${Object.entries(LABOR_GROUPS).map(([g, l]) => `<h3>${g}</h3><div class="chips">${Object.entries(l).map(([k, n]) => btn(`${n}${levelOf(u.sk[k]) ? ` ${levelOf(u.sk[k])}` : ''}`, 'ulab', { k, u: u.id, cls: u.lab[k] ? 'on' : '' })).join('')}</div>`).join('')}`;
  },
  skill(G, u) {
    const l = Object.entries(u.sk).filter(([k, x]) => SKILLS[k] && x > 20).sort((a, b) => b[1] - a[1]);
    return l.map(([k, x]) => { const n = levelOf(x), a = n ? xpFor(n) : 0, b = xpFor(n + 1); return `<div class="sk"><span>${SKILLS[k]}</span><small>${rankOf(n)}</small>${meter((x - a) / (b - a) * 100, '#80a8e0')}</div>`; }).join('') || '<p class="dim">No skills yet. They learn by working.</p>';
  },
  body(G, u) {
    const a = u.at;
    return `<div class="meters">${bar('Blood', u.blood, '#d04848')}${bar('Pain', u.pain, '#e0a040')}${bar('Stamina', stamina(G, u), '#70b0d0')}</div>${u.numb > 10 ? '<p class="ill">Poisoned, so they move slowly.</p>' : ''}${u.curse ? '<p class="ill">Something is not right with them.</p>' : ''}${wounds(G, u)}${a ? `<h3>Body</h3><p>${list([word(a.str, 'weak', 'strong'), word(a.agi, 'slow', 'quick'), word(a.tough, 'easily hurt', 'tough'), word(a.heal, 'slow to heal', 'quick to heal'), word(a.wit, 'slow to learn', 'quick to learn')].filter(Boolean)) || 'Average in every way'}.</p>` : ''}`;
  },
  gear(G, u) {
    const l = Object.entries(u.eq || {}).map(([k, id]) => [k, G.items.get(id)]).filter(q => q[1]), c = (u.carry || []).map(id => G.items.get(id)).filter(Boolean);
    const r = (t, it) => btn(`${itemPic(it)}<span class="grow"><b>${esc(cap(itemName(it)))}</b><small>${t}</small></span>`, 'item', { k: it.id, cls: 'li' });
    return l.map(([k, it]) => r(k === 'quiver' ? 'in the quiver' : SLOT[ITEMS[it.t].cat] || 'worn', it)).join('') + c.map(it => r('carried', it)).join('') || '<p class="dim">They wear and carry nothing.</p>';
  },
  kin(G, u) {
    const p = (h, ids) => (ids.length ? `<h3>${h}</h3>${ids.map(id => (find(id) ? btn(`${pic(`u:${id}`)}<span class="grow">${esc(nameOf(id))}</span>`, 'unit', { k: id, cls: 'li' }) : `<div class="li dim">${esc(nameOf(id))}</div>`)).join('')}` : '');
    const foes = Object.entries(u.rel).filter(q => q[1] < -30).map(q => +q[0]);
    return p('Married to', u.spouse ? [u.spouse] : []) + p('Parents', u.parents) + p('Children', u.kids) + p('Friends', u.fr.filter(i => i !== u.spouse)) + p('Dislikes', foes) || '<p class="dim">They know nobody well yet.</p>';
  },
  log(G, u) { return G.combat.filter(c => c.a === u.id || c.b === u.id).slice(-60).reverse().map(c => `<div class="ev"><b>${fmtDay(c.t)}</b>${esc(c.txt)}</div>`).join('') || '<p class="dim">They have not been in a fight lately.</p>'; },
};
const SLOT = { gear: 'weapon or armour', dress: 'worn' };
const VERB = { taps: 'tap', hums: 'hum', keeps: 'keep', tells: 'tell', names: 'name', snores: 'snore', finishes: 'finish', polishes: 'polish', walks: 'walk', apologises: 'apologise', counts: 'count', sings: 'sing' };
const un = m => VERB[m] || m;
const word = (v, a, b) => { if (v < .36) return a; return v > .64 ? b : ''; };
export const list = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || '');
function other(G, u) {
  const d = UNITS[u.k], foe = foeOf(G, V, u), caged = G.held.includes(u), st = [];
  const under = u.side && G.sides[u.side];
  if (under) st.push(`${foe ? 'An enemy' : 'A friend'} from ${under.n}`); else if (foe) st.push('An enemy'); else if (u.tamed) st.push(u.owner && find(u.owner) ? `Belongs to ${find(u.owner).name}` : 'Tame'); else if (u.k === 'guest') st.push('A visitor'); else if (u.shade) st.push('A guardian from the crypt'); else if (u.k === 'ally') st.push('An ally'); else if (u.k === 'trader') st.push('A visiting trader'); else st.push('Wild');
  if (caged) st.push('caged'); else if (downed(G, u)) st.push('cannot stand');
  if (u.job) st.push(doing(G, u).toLowerCase());
  const own = u.tamed && !caged;
  let h = `<div class="who">${pic(`u:${u.id}`, 'big')}<div class="grow"><b>${esc(cap(FOLK[u.peo] ? speciesOf(u) : d.n))}</b><p>${esc(st.join(', '))}.</p>${u.desc ? `<p>${esc(u.desc)}</p>` : ''}</div></div><div class="meters">${bar('Health', health(u) * 100, hue(health(u) * 100))}</div>`;
  if (foe && !caged && G.squads.length && ours()) h += `<h3>Attack with a squad</h3><div class="row wrap">${G.squads.map(s => btn(esc(s.n), 'ukill', { k: u.id, s: s.id, cls: s.order.who === u.id ? 'on' : '' })).join('')}</div>`;
  if (own) {
    const pens = G.zones.filter(z => z.type === 'pasture');
    h += `<p class="dim">${[d.eggs && 'Lays eggs in a nest box', d.milk && 'gives milk', d.wool && 'gives wool', d.graze && 'needs grass'].filter(Boolean).join(', ')}</p><h3>Pasture</h3><div class="chips">${btn('Walks around freely', 'upen', { k: u.id, z: 0, cls: u.pen ? '' : 'on' })}${pens.map((z, k) => btn(z.n || `Pasture ${k + 1}`, 'upen', { k: u.id, z: z.id, cls: u.pen === z.id ? 'on' : '' })).join('')}</div>
    <div class="row wrap gap">${btn(u.cull ? 'Do not slaughter' : 'Slaughter', 'ucull', { k: u.id, cls: 'bad' })}${u.warBeast || !d.war ? '' : btn(u.drill ? 'In training' : 'Train to fight', 'udrill', { k: u.id, cls: u.drill ? 'on' : '' })}</div>`;
  }
  return `${h}<div class="row wrap gap">${caged ? '' : btn(V.follow === u.id ? 'Stop following' : 'Follow', 'ufollow', { k: u.id })}</div>`;
}
on({
  unit: d => { const u = find(d.k); if (!u) { toast('They are gone.'); return; } if (app.G.unitById.has(u.id)) app.goto(u.i, true); unitSheet(u.id); },
  utab: d => { tab = d.k; unitSheet(+d.u); },
  ufollow: d => { V.follow = V.follow === +d.k ? 0 : +d.k; if (V.follow) hideSheet(); else redraw(); },
  uname: d => { const u = find(d.k); sheet('Rename', () => `<div class="row"><input id="nn" data-enter="unamed" class="grow" maxlength="32" value="${esc(u.name)}" aria-label="New name">${btn('Save', 'unamed', { k: u.id, cls: 'pri' })}</div>`, { back: 'unit', backData: { k: u.id } }); },
  unamed: d => { const n = document.querySelector('#nn').value.trim(); if (n) act('uname', { u: +d.k, n }, () => unitSheet(+d.k)); else unitSheet(+d.k); },
  ulab: d => act('ulab', { u: +d.u, l: d.k }), uall: d => act('uall', { u: +(d.u || d.k), v: +d.v }), ubest: d => act('ubest', { u: +(d.u || d.k) }),
  usquad: d => { const G = app.G, u = find(d.k); sheet(`Squad for ${first(u)}`, () => `<div class="grid">${btn('<b>None</b><small>Does not fight</small>', 'usq', { k: u.id, s: 0, cls: `card ${u.squad ? '' : 'on'}` })}${G.squads.map(s => btn(`<b>${esc(s.n)}</b><small>${s.men.length} fighter${s.men.length === 1 ? '' : 's'}</small>`, 'usq', { k: u.id, s: s.id, cls: `card ${u.squad === s.id ? 'on' : ''}` })).join('')}${btn('<b>A new squad</b><small>They lead it</small>', 'usq', { k: u.id, s: 'new', cls: 'card' })}</div>`, { back: 'unit', backData: { k: u.id } }); },
  uward: d => { const G = app.G, u = find(d.k), w = G.zones.filter(z => z.type === 'burrow'); sheet(`Keep-in zone for ${first(u)}`, () => `<p class="dim">They must stay inside the zone that you choose. To make one, open Zones and choose Keep-in zone.</p><div class="chips">${btn('Can go anywhere', 'uwd', { k: u.id, z: 0, cls: u.ward ? '' : 'on' })}${w.map(z => btn(esc(z.n), 'uwd', { k: u.id, z: z.id, cls: u.ward === z.id ? 'on' : '' })).join('')}</div>`, { back: 'unit', backData: { k: u.id } }); },
  uwd: d => act('uwd', { u: +d.k, z: +d.z }),
  ukill: d => act('sqorder', { s: +d.s, o: { k: 'kill', who: +d.k } }, ok => { const s = app.G.squads.find(q => q.id === +d.s); if (ok && s) toast(`${s.n} will attack this enemy.`); redraw(); }),
  upen: d => act('upen', { u: +d.k, z: +d.z }), ucull: d => act('ucull', { u: +d.k }), udrill: d => act('udrill', { u: +d.k }),
});
