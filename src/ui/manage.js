// Running the burrow: folk, squads, stores, work orders, news, offices, law and trade.
import { ITEMS, CATS, RECIPES, BUILD, LABOR_GROUPS, LABORS, SKILLS, UNITS, TPD, itemName, itemValue, levelOf } from '../data.js';
import { folk, ofType, free, zonesOf, year, dateStr } from '../sim/core.js';
import { countFood, countDrink } from '../sim/match.js';
import { tradeOf, skill, ageOf } from '../sim/units.js';
import { needsCare, describe } from '../sim/body.js';
import { stockOf } from '../sim/craft.js';
import { OFFICES, holder, officesOf } from '../sim/life.js';
import { UNIFORMS, ORDERS, menOf } from '../sim/squads.js';
import { partiesOut, stateOf } from './war.js';
import { priceOf, offerOf, sellable, ASKABLE, broker } from '../sim/visitors.js';
import { $, esc, cap, btn, picCard, chips, kv, sheet, on, redraw, toast } from './dom.js';
import { app, fmtDay, num } from './state.js';
import { act } from './act.js';
import { pic, itemPic } from './icons.js';
import { ic } from './glyphs.js';
import { moodWord } from './hud.js';
import { doing, nameOf, list } from './unit.js';
import { taleCards } from './tales.js';
import { itemSheet, iRow, orderForm, ridOf, bRow } from './look.js';

const G_ = () => app.G;
const st = { folk: 'folk', sort: 'name', lab: 'dig', stores: 'stock', cat: '', q: '', news: 'news', squad: 0 };
const tabBar = (l, a, cur) => l.map(([k, n]) => btn(n, a, { k, cls: k === cur ? 'on' : '' })).join('');
const moodCol = m => { if (m > 58) return 'good'; return m > 32 ? '' : 'ill'; };
const uRow = (u, sub, extra = '') => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(cap(u.name))}</b><small>${sub}</small></span>${extra}`, 'unit', { k: u.id, cls: 'li' });

// ---------- folk ----------
const guestWord = k => (k === 'sellsword' ? 'hired fighter' : esc(k));
const FTABS = [['folk', 'Everyone'], ['labour', 'Jobs'], ['squads', 'Squads'], ['health', 'Hospital'], ['beasts', 'Animals'], ['ask', 'Requests'], ['dead', 'The dead']];
const SORT = { name: (a, b) => (a.name < b.name ? -1 : 1), mood: (a, b) => a.mood - b.mood, trade: (a, b) => (tradeOf(a) < tradeOf(b) ? -1 : 1), idle: (a, b) => (b.idle || 0) - (a.idle || 0), age: (a, b) => a.born - b.born };
function folkSheet() {
  const n = G_().petitions.length;
  sheet('Folk', () => FB[st.folk](G_()), { live: 1, tall: 1, tabs: tabBar(FTABS.map(([k, t]) => [k, k === 'ask' && n ? `${t} (${n})` : t]), 'ftab', st.folk) });
}
const FB = {
  folk(G) {
    const l = folk(G).sort(SORT[st.sort]), away = G.away.flatMap(m => m.men), vis = G.units.filter(u => u.k === 'guest' && !u.gone), kids = l.filter(u => u.child).length;
    return `<p class="dim">Living here: ${l.length}${kids ? ` (children: ${kids})` : ''}. Nothing to do: ${l.filter(u => !u.job && !u.child && !u.squad).length}.</p>${chips([['name', 'Name'], ['mood', 'Mood'], ['trade', 'Job'], ['idle', 'Not working'], ['age', 'Age']], 'fsort', st.sort)}
    ${l.map(u => uRow(u, `${esc(tradeOf(u))} · ${esc(doing(G, u))}`, `<em class="${moodCol(u.mood)}">${moodWord(u.mood)}</em>`)).join('')}${away.length ? `<h3>Away</h3>${away.map(u => uRow(u, 'Out of the burrow')).join('')}` : ''}${vis.length ? `<h3>Visitors</h3>${vis.map(u => uRow(u, `${guestWord(u.kind)}, visiting the ${esc(u.goal)}`)).join('')}` : ''}`;
  },
  labour(G) {
    const l = folk(G).filter(u => !u.child).sort((a, b) => (b.sk[st.lab] || 0) - (a.sk[st.lab] || 0));
    return `<select data-change="flabsel" aria-label="Job">${Object.entries(LABOR_GROUPS).map(([g, q]) => `<optgroup label="${g}">${Object.entries(q).map(([k, n]) => `<option value="${k}" ${k === st.lab ? 'selected' : ''}>${n}</option>`).join('')}</optgroup>`).join('')}</select> <span class="dim">Moles with this job: ${l.filter(u => u.lab[st.lab]).length}</span><div class="row gap">${btn('Give to everyone', 'flall', { v: 1 })}${btn('Take from everyone', 'flall', { v: 0 })}</div>
    ${l.map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(u.name)}</b><small>skill ${levelOf(u.sk[st.lab])} · can do ${Object.keys(LABORS).filter(k => u.lab[k]).length} of ${Object.keys(LABORS).length} jobs</small></span><span class="tick ${u.lab[st.lab] ? 'on' : ''}">${u.lab[st.lab] ? ic('check') : ''}</span>`, 'fllab', { k: u.id, cls: 'li' })).join('')}`;
  },
  squads(G) {
    const out = partiesOut();
    return `${out.length ? `<h3 class="h0">War parties that are out</h3>${out.map(h => `<div class="box"><div class="row"><b class="grow">${esc(h.n)}</b><em>${h.c} fighter${h.c === 1 ? '' : 's'}</em></div><p class="dim">${esc(cap(stateOf(h)))}.</p><div class="row wrap">${btn('Show on the war map', 'r_see', { k: h.at })}</div></div>`).join('')}<h3>Squads</h3>` : ''}${G.squads.map(s => { const m = menOf(G, s); return `<div class="box"><div class="row"><b class="grow">${esc(s.n)}</b>${btn('Manage', 'squad', { k: s.id })}</div><p class="dim">Fighters: ${m.length}. Equipment: ${UNIFORMS[s.uni].n.toLowerCase()}. Orders: ${ORDERS[s.order.k].toLowerCase()}.</p><div class="row wrap">${m.map(u => pic(`u:${u.id}`)).join('')}</div></div>`; }).join('') || '<p>You have no squads yet. A squad is a group of moles who fight for you. Make one before enemies come.</p>'}${btn('New squad', 'sqnew', { cls: 'pri wide' })}
    <h3>How to equip a squad</h3><p class="dim">Your fighters pick up weapons and armour from your goods by themselves. Make some at a smithy, or buy them from traders. To let squads practise, mark a barracks under Zones and build training posts.</p>`;
  },
  health(G) {
    const l = folk(G).filter(u => u.wo.length).sort((a, b) => a.blood - b.blood), doc = holder(G, 'physician'), H = zonesOf(G, 'hospital');
    const have = ['thread', 'cloth', 'splint', 'crutch', 'soap', 'bucket'].map(t => `${ITEMS[t].n} ${[...ofType(G, t)].filter(free).length}`);
    return `<p>${doc ? `${esc(doc.name)} is your chief doctor.` : '<span class="ill">You have no chief doctor. Choose one under More, then Leaders.</span>'} ${H.length ? '' : '<span class="ill">There is no hospital. Mark one under Zones and put beds in it.</span>'}</p><p class="dim">You have: ${have.join(', ')}.</p>${l.map(u => uRow(u, esc(describe(u).slice(0, 3).map(w => w.txt).join(', ')), needsCare(u) ? '<em class="ill">needs a doctor</em>' : '<em class="good">healing</em>')).join('') || '<p class="good">Nobody is hurt.</p>'}`;
  },
  beasts(G) {
    const l = G.units.filter(u => u.tamed && !u.gone), held = G.held;
    return `${l.map(u => { const d = UNITS[u.k], plain = u.name.replace(/^an? /, '') === d.n; return uRow(plain ? { id: u.id, name: d.n } : u, `${plain ? '' : `${esc(d.n)}, `}${u.child ? 'young, ' : ''}${u.fem ? 'female' : 'male'}${u.pen ? ', in a pasture' : ''}${u.cull ? ', to be slaughtered' : ''}`, u.warBeast ? '<em>war animal</em>' : ''); }).join('') || '<p class="dim">You own no animals yet. Traders sell them.</p>'}${held.length ? `<h3>In cages</h3>${held.map(u => uRow(u, esc(UNITS[u.k].n))).join('')}` : ''}`;
  },
  ask(G) {
    const left = p => p.k === 'join' && !G.unitById.has(p.who);
    return `${G.petitions.map(p => (left(p) ? `<div class="box"><p>${esc(p.n)} They left before you answered.</p><div class="row">${btn('Remove', 'pno', { k: p.id })}</div></div>` : `<div class="box"><p>${esc(p.n)}</p><div class="row">${p.k === 'tribute' ? btn('Read the letter', 'tlord') : btn('Agree', 'pyes', { k: p.id, cls: 'pri' })}${p.k === 'tribute' ? '' : btn('Refuse', 'pno', { k: p.id })}</div></div>`)).join('') || '<p class="dim">Nobody wants anything from you now. Requests from visitors and moles appear here.</p>'}${G.promises.length ? `<h3>Your promises</h3>${G.promises.map(p => `<p>${esc(p.n)} <span class="dim">Days left: ${Math.max(0, Math.ceil((p.end - G.tick) / TPD))}.</span></p>`).join('')}` : ''}
    <h3>Newcomers</h3><p class="dim">New moles come to live here until your burrow has this many.</p>${chips([[7, 'None'], [30, 'Up to 30'], [60, 'Up to 60'], [120, 'Up to 120'], [200, 'Up to 200']], 'fcap', G.cap)}<h3>Children</h3>${chips([['1', 'Allow births'], ['0', 'No births']], 'fkids', G.kidsOn === false ? '0' : '1')}`;
  },
  dead(G) { return G.dead.slice().reverse().map(d => `<div class="ev"><b>${fmtDay(d.t)}</b>${esc(d.n)} ${esc(d.how)}.${d.rest ? '' : ' <span class="ill">Not at rest. Build a coffin or a memorial slab.</span>'}</div>`).join('') || '<p class="good">Nobody has died here.</p>'; },
};
function squadSheet(id) {
  const find = () => G_().squads.find(q => q.id === +id);
  if (!find()) { st.folk = 'squads'; folkSheet(); return; }
  sheet(find().n, () => {
    const G = G_(), s = find();
    if (!s) return '<p>This squad does not exist any more.</p>';
    const m = menOf(G, s);
    return `<h3>Orders</h3><div class="chips">${['train', 'off'].map(k => btn(ORDERS[k], 'sqord', { k, s: s.id, cls: s.order.k === k ? 'on' : '' })).join('')}${btn('Guard a spot…', 'sqstation', { s: s.id, cls: s.order.k === 'station' ? 'on' : '' })}${btn('Patrol…', 'sqpatrol', { s: s.id, cls: s.order.k === 'patrol' ? 'on' : '' })}${btn('Attack…', 'sqkill', { s: s.id, cls: s.order.k === 'kill' ? 'on' : '' })}</div>${s.order.k === 'kill' ? `<p>They are after ${esc(nameOf(s.order.who))}.</p>` : ''}
    ${btn(s.full ? 'Trains every day' : 'Trains every other day', 'sqfull', { s: s.id, cls: s.full ? 'on' : '' })}
    <h3>Equipment</h3>${chips(Object.entries(UNIFORMS).map(([k, u]) => [k, u.n]), 'squni', s.uni, { s: s.id })}<p class="dim">${UNIFORMS[s.uni].d}</p>${s.uni === 'archer' ? '' : chips([['', 'Best weapon'], ['sword', 'Swords'], ['axe', 'Axes'], ['spear', 'Spears'], ['maul', 'War hammers']], 'sqwpn', s.wpn || '', { s: s.id })}
    <h3>Fighters (${m.length})</h3>${m.map(u => `<div class="li">${pic(`u:${u.id}`)}<span class="grow" role="button" tabindex="0" data-a="unit" data-k="${u.id}"><b>${esc(u.name)}</b><small>fighting skill ${skill(u, 'fight')}, ${armsOf(G, u)}</small></span>${btn(ic('close'), 'sqout', { k: u.id, s: s.id, aria: 'Remove from squad' })}</div>`).join('') || '<p class="dim">Nobody yet. Tap Add moles.</p>'}
    <div class="row wrap gap">${btn('Add moles', 'sqadd', { s: s.id, cls: 'pri' })}${btn('Rename', 'sqname', { s: s.id })}${btn('Send out squads', 'r_raise')}${btn('Disband', 'sqdis', { s: s.id, cls: 'bad' })}</div>`;
  }, { live: 1, tall: 1, back: 'fopen', backData: { k: 'squads' } });
}
const armsOf = (G, u) => { const w = G.items.get(u.eq.weapon), n = ['helm', 'mail', 'plate', 'gaunt', 'greaves', 'shield'].filter(k => u.eq[k]).length; return `${w ? esc(itemName(w)) : 'no weapon'}, armour pieces: ${n}`; };
const S_ = d => G_().squads.find(q => q.id === +d.s);

// ---------- stores and work orders ----------
const STABS = [['stock', 'Goods'], ['orders', 'Work orders'], ['add', 'New order'], ['shops', 'Workshops']];
const rough = (G, n) => { if (holder(G, 'ledger') || n < 10) return num(n); const p = 10 ** Math.floor(Math.log10(n)); return `about ${num(Math.round(n / p) * p)}`; };
function stores() { sheet('Goods', () => SB[st.stores](G_()), { live: 1, tall: 1, tabs: tabBar(STABS, 'stab', st.stores) }); }
function groups(G, cat) {
  const m = new Map();
  for (const it of G.items.values()) {
    if (ITEMS[it.t].cat !== cat || (it.i < 0 && it.held && G.unitById.get(it.held) && G.unitById.get(it.held).k !== 'mole') || (it.i >= 0 && !G.seen[it.i])) continue;
    const k = itemName({ ...it, n: 1 }), g = m.get(k) || { it, n: 0, ids: [] };
    g.n += it.n; g.ids.push(it.id); m.set(k, g);
  }
  return [...m].sort((a, b) => b[1].n - a[1].n);
}
const daysOf = n => { const d = Math.floor(n); if (!d) return 'less than a day'; return d === 1 ? '1 day' : `${d} days`; };
const HEAP = { stone: 'i:boulder:#a0a0ac', wood: 'i:log:#a87c48', ore: 'i:ore:#c0703a', bars: 'i:bar:#c8a060', gems: 'i:cutgem:#50b8d0', food: 'i:meal:#c89058', seeds: 'i:seed:#c0a050', drink: 'i:drink:#a87c48', cont: 'i:barrel:#a87c48', furn: 'i:chair:#a87c48', cloth: 'i:cloth:#b86878', goods: 'i:trinket:#e0b040', dress: 'i:tunic:#5078a8', gear: 'i:sword:#c8d0dc', animal: 'i:cage:#a0a0ac', corpse: 'b:coffin', refuse: 'i:bone' };
const SB = {
  stock(G) {
    if (st.cat) {
      const l = groups(G, st.cat);
      return `<div class="row">${btn(`${ic('left')} All goods`, 'scat', { k: '' })}<b>${CATS[st.cat]}</b></div>${l.slice(0, 90).map(([n, g]) => btn(`${itemPic(g.it)}<span class="grow"><b>${esc(cap(n))}</b></span><em>${rough(G, g.n)}</em>`, 'sgroup', { k: g.it.id, cls: 'li' })).join('') || '<p class="dim">You have none of these.</p>'}`;
    }
    const c = {};
    let worth = 0;
    for (const it of G.items.values()) if (it.i < 0 || G.seen[it.i]) { const k = ITEMS[it.t].cat; c[k] = (c[k] || 0) + it.n; worth += itemValue(it); }
    const ms = folk(G).length;
    return `${holder(G, 'ledger') ? '' : '<p class="ill">You have no bookkeeper, so these numbers are guesses. Choose one under More, then Leaders.</p>'}${kv([['Food', `${rough(G, countFood(G))}, enough for ${daysOf(countFood(G) / Math.max(1, ms) / .3)}`], ['Drink', `${rough(G, countDrink(G))}, enough for ${daysOf(countDrink(G) / Math.max(1, ms) / .4)}`], ['Total value', `${num(worth)} acorns`]])}<div class="grid gap">${Object.entries(CATS).map(([k, n]) => picCard('scat', pic(HEAP[k]), n, rough(G, c[k] || 0), { k })).join('')}</div>`;
  },
  orders(G) {
    const s = holder(G, 'steward');
    return `<p>${s ? `${esc(s.name)} gives these orders to your workshops.` : '<span class="ill">Work orders need a manager. Choose one under More, then Leaders.</span>'}</p>${G.work.map((o, k) => { const r = RECIPES[o.r]; return `<div class="li"><span class="grow"><b>${esc(r.n)}</b><small>${o.mode === 'keep' ? `keep ${o.n}, have ${stockOf(G, r, o)}` : `${o.done || 0} of ${o.n} done`}${o.mat ? `, from ${esc(o.mat)}` : ''}</small>${o.lack ? `<small class="ill">You need this workshop first: ${esc(o.lack.toLowerCase())}</small>` : ''}</span>${btn(ic('dots'), 'wedit', { k: o.id, aria: 'Change order' })}${btn(ic('rise'), 'wup', { k: o.id, off: !k, aria: 'Move up' })}${btn(ic('close'), 'wdel', { k: o.id, aria: 'Remove order' })}</div>`; }).join('') || '<p class="dim">No work orders yet. Add one, and your manager finds a workshop that makes it.</p>'}${btn('Add a work order', 'stab', { k: 'add', cls: 'pri wide' })}`;
  },
  add(G) {
    const q = st.q.toLowerCase(), by = {};
    for (const r of Object.values(RECIPES)) if (!q || r.n.toLowerCase().includes(q) || BUILD[r.shop].n.toLowerCase().includes(q)) (by[r.shop] = by[r.shop] || []).push(r);
    const have = new Set([...G.buildings.values()].filter(b => b.built).map(b => b.type));
    return `<input id="wq" value="${esc(st.q)}" placeholder="What do you want to make?" data-input="wq" aria-label="Search recipes">${Object.entries(by).map(([s, l]) => `<h3>${esc(BUILD[s].n)}${have.has(s) ? '' : ' (not built)'}</h3><div class="chips">${l.map(r => btn(esc(r.n), 'wadd', { r: ridOf(r) })).join('')}</div>`).join('')}`;
  },
  shops(G) { return [...G.buildings.values()].filter(b => BUILD[b.type].shop).map(bRow).join('') || '<p class="dim">No workshops yet. Tap Build, then Workshops.</p>'; },
};
// ---------- news ----------
const NTABS = [['news', 'News'], ['fights', 'Fights'], ['world', 'World'], ['tale', 'History']];
function news() { sheet('News', () => NB[st.news](G_()), { live: 1, tall: 1, tabs: tabBar(NTABS, 'ntab', st.news) }); }
const logRow = e => (e.i >= 0 ? `<div class="ev tap l${e.lvl}" role="button" tabindex="0" data-a="goto" data-k="${e.i}"><b>${fmtDay(e.t)}</b>${esc(e.txt)}${e.x ? ` (×${e.x})` : ''}</div>` : `<div class="ev l${e.lvl}"><b>${fmtDay(e.t)}</b>${esc(e.txt)}${e.x ? ` (×${e.x})` : ''}</div>`);
const NB = {
  news: G => G.log.filter(e => e.k !== 'world').slice(-140).reverse().map(logRow).join(''),
  fights: G => G.combat.slice(-160).reverse().map(c => `<div class="ev"><b>${fmtDay(c.t)}</b>${esc(c.txt)}</div>`).join('') || '<p class="dim">Nobody has fought yet.</p>',
  world: G => G.log.filter(e => e.k === 'world').reverse().map(logRow).join('') || '<p class="dim">No news from the world yet. News about your war parties and other players appears here.</p>',
  tale: G => app.rich(G.world.events.filter(e => e.k === 'fort').slice(-80).reverse()),
};
// ---------- more ----------
const MORE = [['trade', 'Trade', 'Buy and sell with traders.', 'i:cart:#a87c48'], ['offices', 'Leaders', 'Choose who helps you run things.', 'i:idol:#e0b040'], ['law', 'Law', 'Crimes, jail and demands.', 'i:cage:#a0a0ac'], ['wmap', 'War map', 'Land, enemies and war parties.', 'i:paper:#e8dcc0'], ['legend', 'World history', 'Old wars, heroes and places.', 'i:book:#b04848'], ['sum', 'Burrow stats', 'Your wealth and records.', 'i:chest:#a87c48'], ['opts', 'Settings', 'Graphics, colours and sound.', 'i:gear:#c0b080'], ['help', 'How to play', 'A guide for new players.', 'i:lantern:#c0a060']];
const NEWS = ['news', 'News', 'What happened in the burrow.', 'i:book:#b06040'], LEAVE = ['r_leave', 'Quit to title', 'Your burrow pauses until you come back.', 'i:bed'];
const left = t => { const n = Math.max(0, Math.ceil(t / TPD)); return n === 1 ? '1 day' : `${n} days`; };
const GUILD = ['guild', 'Guild', 'Play together with friends.', 'b:banner'];
const moreCards = () => [NEWS, GUILD, ...MORE, LEAVE];
function more() { sheet('More', () => `<div class="grid">${moreCards().map(([a, n, d, s]) => picCard(a, pic(s), n, a === 'trade' && G_().caravan ? 'Traders are here now.' : d)).join('')}</div><h3>Tales of the burrow</h3><div class="grid">${taleCards(G_()).map(([a, n, d, s, cls]) => picCard(a, pic(s), n, esc(d), { cls })).join('')}</div>`, { tall: 1 }); }
const back = { back: 'more' };
function offices() {
  sheet('Leaders', () => { const G = G_(); return Object.entries(OFFICES).map(([k, o]) => { const u = holder(G, k); return btn(`${u ? pic(`u:${u.id}`) : ''}<span class="grow"><b>${o.n}: ${u ? esc(u.name) : 'nobody'}</b><small>${o.d}${o.at > 1 ? ` Needs ${o.at} moles in the burrow.` : ''}</small></span>`, 'offpick', { k, cls: 'li' }); }).join(''); }, { ...back, live: 1, tall: 1 });
}
function pickOffice(k) {
  const o = OFFICES[k], l = folk(G_()).filter(u => !u.child).sort((a, b) => (b.sk[o.sk] || 0) - (a.sk[o.sk] || 0));
  if (o.elect) { toast('Your moles choose the elder themselves.'); return; }
  if (folk(G_()).length < o.at) { toast(`You can choose this leader when ${o.at} moles live here.`); return; }
  sheet(o.n, () => `${btn('Nobody', 'offset', { k, u: 0, cls: 'li' })}${l.map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(u.name)}</b><small>${SKILLS[o.sk]}: skill ${levelOf(u.sk[o.sk])}${officesOf(G_(), u).length ? ` · is already ${esc(officesOf(G_(), u).join(', '))}` : ''}</small></span>`, 'offset', { k, u: u.id, cls: 'li' })).join('')}`, { back: 'offices', tall: 1 });
}
const CS = { open: 'not punished yet', punished: 'punished', closed: 'left or died', forgotten: 'forgotten' };
function law() {
  sheet('Law', () => {
    const G = G_(), sh = holder(G, 'sheriff');
    return `<p>${sh ? `${esc(sh.name)} is your sheriff.` : 'You have no sheriff, so nobody punishes crimes. Choose one under More, then Leaders.'} ${zonesOf(G, 'jail').length ? '' : 'There is no jail, so whoever is guilty is only told off. Mark a jail under Zones.'}</p>${btn((G.law ?? 1) ? 'Crimes are punished' : 'Crimes are ignored', 'lawflip', { cls: (G.law ?? 1) ? 'on' : '' })}
    <h3>Demands</h3>${G.mandates.map(m => `<p>The ${OFFICES[m.by].n} wants ${m.n} new ${esc(ITEMS[m.t].n)}${m.n > 1 ? 's' : ''}. Made so far: ${Math.min(m.n, (G.made[m.t] || 0) - m.base)}. Time left: ${left(m.end - G.tick)}.</p>`).join('') || '<p class="dim">No demands now. Leaders sometimes want new things made.</p>'}
    <h3>Crimes</h3>${G.crimes.slice().reverse().map(c => `<div class="li"><span class="grow"><b>${c.hid && c.state === 'open' ? 'Nobody knows who did it' : esc(nameOf(c.who))}</b><small>${esc(c.n)}, ${fmtDay(c.t)}, ${CS[c.state]}</small></span>${c.state === 'open' && !c.hid ? btn('Punish', 'convict', { k: G.crimes.indexOf(c) }) : ''}</div>`).join('') || '<p class="dim">No crimes on record.</p>'}`;
  }, { ...back, live: 1, tall: 1 });
}
// ---------- trade ----------
const T = { sell: new Map(), buy: new Set(), cat: '' };
function tradeSheet() {
  const G = G_(), c = G.caravan;
  T.sell.clear(); T.buy.clear(); T.cat = '';
  if (!c || !c.here || c.leaving) {
    sheet('Trade', () => `<p>${c && !c.leaving ? 'The traders are walking to your trading post. Come back when they arrive.' : 'There are no traders here now. They come in spring, summer and autumn if you have a trading post.'}</p>${[...G.buildings.values()].some(b => b.type === 'post' && b.built) ? '' : '<p class="ill">You have no trading post. Tap Build, then Workshops. Put it where traders can walk to it from the edge of the map.</p>'}`, back);
    return;
  }
  sheet(`Trade with ${c.name}`, () => tradeBody(G_()), { ...back, tall: 1 });
}
function sellGroups(G) {
  const m = new Map();
  for (const it of sellable(G)) { const k = itemName({ ...it, n: 1 }), g = m.get(k) || { it, ids: [], n: 0, v: 0 }; g.ids.push(it.id); g.n += it.n; g.v += offerOf(G, it); m.set(k, g); }
  return [...m].sort((a, b) => b[1].v - a[1].v);
}
const SHOWCATS = ['goods', 'dress', 'gems', 'gear', 'food', 'drink', 'furn', 'cloth', 'bars', 'wood', 'cont', 'seeds', 'ore', 'animal'];
let sellCache = [];
function tradeBody(G) {
  const c = G.caravan;
  if (!c || c.leaving) return '<p>The traders are leaving. You cannot trade with them any more.</p>';
  sellCache = sellGroups(G);
  const mine = sellCache.filter(([, g]) => (T.cat ? ITEMS[g.it.t].cat === T.cat : ['goods', 'dress', 'gems', 'food', 'drink'].includes(ITEMS[g.it.t].cat))), [vs, vb] = totals(G, c), b = broker(G);
  const asks = G.asks[c.civ] || [];
  return `<p class="dim">The traders are ${['furious', 'annoyed', 'patient', 'pleased', 'happy', 'delighted'][Math.max(0, Math.min(5, c.mood))]}. They pay extra for this: ${CATS[c.want].toLowerCase()}. All prices are in acorns. ${b ? `${esc(b.name)} trades for you.` : ''}</p>
  <div class="deal"><span>You give <b>${num(vs)}</b></span><span>You get <b>${num(vb)}</b></span>${btn('Trade', 'tdeal', { cls: vs >= vb && (vs || vb) ? 'pri' : '', off: vb > vs || (!vs && !vb) })}</div>
  ${vb > vs ? `<p class="ill">Offer ${num(vb - vs)} acorns more of your goods, or they say no.</p>` : ''}<h3>Their goods</h3>${c.goods.map(g => btn(`${g.beast ? pic('b:cage') : itemPic(g)}<span class="grow"><b>${esc(cap(g.beast ? g.whoN : itemName(g)))}</b></span><em>${num(priceOf(G, g))}</em><span class="tick ${T.buy.has(g.id) ? 'on' : ''}">${T.buy.has(g.id) ? ic('check') : ''}</span>`, 'tbuy', { k: g.id, cls: 'li' })).join('')}
  <h3>Your goods</h3><div class="row scroll">${[['', 'Common'], ...SHOWCATS.map(k => [k, CATS[k]])].map(([k, n]) => btn(n, 'tcat', { k, cls: T.cat === k ? 'on' : '' })).join('')}</div>${mine.slice(0, 70).map(([n, g]) => { const s = T.sell.get(n) || 0; return `<div class="li">${itemPic(g.it)}<span class="grow"><b>${esc(cap(n))}</b><small>${num(g.v / g.ids.length)} each, ${s} of ${g.ids.length} offered</small></span>${btn(ic('minus'), 'tsell', { k: n, n: -1, off: !s, aria: 'One less' })}${btn(ic('plus'), 'tsell', { k: n, n: 1, off: s >= g.ids.length, aria: 'One more' })}${btn('All', 'tsell', { k: n, n: 1e6 })}</div>`; }).join('') || '<p class="dim">You have nothing of this kind to sell. You can make trinkets from stone at a crafter’s table.</p>'}
  <h3>Order for next time</h3><p class="dim">Choose up to three kinds of goods. Next time these traders bring more of them, at a higher price.</p><div class="chips">${ASKABLE.map(t => btn(t === 'gem' ? 'Rough gems' : cap(ITEMS[t].n), 'task', { k: t, cls: asks.includes(t) ? 'on' : '' })).join('')}</div>`;
}
const picked = () => sellCache.flatMap(([n, g]) => g.ids.slice(0, T.sell.get(n) || 0));
const totals = (G, c) => [picked().reduce((a, id) => a + offerOf(G, G.items.get(id)), 0), c.goods.filter(g => T.buy.has(g.id)).reduce((a, g) => a + priceOf(G, g), 0)];
// ---------- the burrow in numbers ----------
function summary() {
  const G = G_(), s = G.stats, r = G.world.relics.filter(a => a.at === G.home);
  sheet(G.name, () => `${kv([['Founded', `year ${G.y0}`], ['Today', dateStr(G)], ['Age', `${year(G)} year${year(G) === 1 ? '' : 's'}`], ['Folk', folk(G).length], ['Wealth', `${num(G.wealth)} acorns`], ['Tiles dug', num(s.dug)], ['Things made', num(s.made)], ['Crops harvested', num(s.crops)], ['Goods sold', `${num(s.trades)} acorns`], ['Newcomers', num(s.migrants)], ['Enemies killed', num(s.slain)], ['Deaths', num(s.deaths)]])}${r.length ? `<h3>Relics here</h3>${r.map(a => `<p><b>${esc(cap(a.n))}.</b> ${esc(a.desc || '')}</p>`).join('')}` : ''}${Object.keys(G.found).length ? `<h3>Found underground</h3><p>${esc(cap(list(Object.keys(G.found))))}.</p>` : ''}`, { ...back, tall: 1 });
}
const W_ = d => G_().work.find(o => o.id === +d.k);
on({
  folk: folkSheet, stores, news, more, offices, law, trade: tradeSheet, sum: summary,
  ftab: d => { st.folk = d.k; folkSheet(); }, fopen: d => { st.folk = d.k || 'folk'; folkSheet(); }, fsort: d => { st.sort = d.k; redraw(); }, fllab: d => act('ulab', { u: +d.k, l: st.lab }), flall: d => act('flall', { l: st.lab, v: +d.v }), flabsel: (d, el) => { st.lab = el.value; redraw(); },
  fcap: d => act('cap', { n: +d.k }), fkids: d => act('kids', { on: +d.k }), pyes: d => act('answer', { id: +d.k, yes: 1 }, folkSheet), pno: d => act('answer', { id: +d.k, yes: 0 }, folkSheet),
  squad: d => squadSheet(+d.k), sqnew: () => act('sqnew', {}, id => { if (id) squadSheet(id); else toast('You cannot have more squads.'); }),
  usq: d => act('enlist', { u: +d.k, s: d.s === 'new' ? -1 : +d.s }, id => { if (id) squadSheet(id); else { st.folk = 'folk'; folkSheet(); } }),
  sqord: d => act('sqorder', { s: +d.s, o: { k: d.k } }), sqfull: d => act('sqfull', { s: +d.s }), squni: d => act('squni', { s: +d.s, k: d.k }), sqwpn: d => act('sqwpn', { s: +d.s, w: d.k || null }),
  sqout: d => act('enlist', { u: +d.k, s: 0 }), sqdis: d => act('sqdis', { s: +d.s }, () => { st.folk = 'squads'; folkSheet(); }),
  sqadd: d => { const s = S_(d); sheet(`Add to ${s.n}`, () => folk(G_()).filter(u => !u.child && !u.squad).sort((a, b) => fightOf(b) - fightOf(a)).map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(u.name)}</b><small>${esc(tradeOf(u))}, fighting skill ${skill(u, 'fight')}, age ${ageOf(G_(), u)}</small></span>`, 'sqjoin', { k: u.id, s: s.id, cls: 'li' })).join('') || '<p>Every adult is already in a squad.</p>', { tall: 1, back: 'squad', backData: { k: s.id } }); },
  sqjoin: d => act('enlist', { u: +d.k, s: +d.s }),
  sqname: d => { const s = S_(d); sheet('Name the squad', () => `<div class="row"><input id="nn" data-enter="sqnamed" class="grow" maxlength="32" value="${esc(s.n)}" aria-label="Squad name">${btn('Save', 'sqnamed', { s: s.id, cls: 'pri' })}</div>`, { back: 'squad', backData: { k: s.id } }); },
  sqnamed: d => { const n = $('#nn').value.trim(); if (n) act('sqname', { s: +d.s, n }, () => squadSheet(+d.s)); else squadSheet(+d.s); },
  sqstation: d => { const s = S_(d); app.setTool({ k: 'aim', title: `Guard a spot: ${s.n}.`, hint: 'Tap the tile where they must stand.', fn: (x, y, z) => { const i = app.at(x, y, z); if (G_().walk[i] !== 1) { toast('Nobody can stand there. Tap open floor.'); return; } act('sqorder', { s: s.id, o: { k: 'station', at: i } }, () => { app.setTool(null); toast(`${s.n} will guard that spot.`); }); } }); },
  sqpatrol: d => { const s = S_(d), pts = []; app.setTool({ k: 'aim', title: `Patrol: ${s.n}.`, hint: 'Tap each stop on the route, then tap Done.', fn: (x, y, z) => { const i = app.at(x, y, z); if (G_().walk[i] !== 1) { toast('Nobody can stand there. Tap open floor.'); return; } pts.push(i); act('sqorder', { s: s.id, o: { k: 'patrol', pts: [...pts] } }); } }); },
  sqkill: d => { const G = G_(), s = S_(d); sheet('Choose an enemy', () => G.units.filter(u => !u.gone && u.k !== 'mole' && !u.tamed && u.k !== 'trader' && u.k !== 'guest' && u.k !== 'ally' && u.k !== 'ghost' && G.seen[u.i]).sort((a, b) => (b.raid || 0) - (a.raid || 0)).map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(cap(u.name))}</b></span>`, 'ukill', { k: u.id, s: s.id, cls: 'li' })).join('') || '<p>There is no enemy in sight.</p>', { tall: 1, back: 'squad', backData: { k: s.id } }); },
  stab: d => { st.stores = d.k; stores(); }, scat: d => { st.cat = d.k; redraw(); $('#sheet .body').scrollTop = 0; },
  sgroup: d => { const G = G_(), a = G.items.get(+d.k); if (!a) { redraw(); return; } const n = itemName({ ...a, n: 1 }), ids = groups(G, ITEMS[a.t].cat).find(g => g[0] === n)[1].ids; if (ids.length === 1) { itemSheet(ids[0]); return; } sheet(cap(n), () => `<div class="row wrap">${btn('Forbid all', 'sall', { k: n, c: ITEMS[a.t].cat, w: 'forbid' })}${btn('Allow all', 'sall', { k: n, c: ITEMS[a.t].cat, w: 'claim' })}${btn('Dump all', 'sall', { k: n, c: ITEMS[a.t].cat, w: 'dump' })}</div>${ids.slice(0, 60).map(i => G.items.get(i)).filter(Boolean).map(iRow).join('')}`, { back: 'stores', tall: 1 }); },
  sall: d => { const g = groups(G_(), d.c).find(q => q[0] === d.k); if (g) act('sall', { ids: g[1].ids.slice(0, 4000), w: d.w }); },
  wq: (d, el) => { st.q = el.value; const p = el.selectionStart; redraw(); const e = $('#wq'); e.focus(); e.setSelectionRange(p, p); },
  wadd: d => act('wadd', { r: d.r }, id => { if (id) wedit(id); }),
  wedit: d => { if (W_(d)) wedit(+d.k); }, wdel: d => act('wdel', { k: +d.k }), wup: d => act('wup', { k: +d.k }),
  wmode: d => act('wmode', { k: +d.w, m: d.k }), wnum: d => act('wnum', { k: +d.w, n: +d.n }), wmat: d => act('wmat', { k: +d.w, m: d.k || null }),
  ntab: d => { st.news = d.k; news(); }, offpick: d => pickOffice(d.k), offset: d => act('office', { k: d.k, u: +d.u }, offices),
  lawflip: () => act('law'), convict: d => act('convict', { k: +d.k }),
  tbuy: d => { if (T.buy.has(d.k)) T.buy.delete(d.k); else T.buy.add(d.k); redraw(); }, tcat: d => { T.cat = d.k; redraw(); },
  tsell: d => { const g = sellCache.find(q => q[0] === d.k); if (!g) return; T.sell.set(d.k, Math.max(0, Math.min(g[1].ids.length, (T.sell.get(d.k) || 0) + +d.n))); redraw(); },
  tdeal: () => act('trade', { sell: picked(), buy: [...T.buy] }, r => {
    if (r.ok) { toast('Deal done. Your new goods are at the trading post.', 1); T.sell.clear(); T.buy.clear(); } else if (!r.gone) toast('They want more for these goods. They leave if you offer too little too often.', 1);
    redraw();
  }),
  task: d => act('ask', { t: d.k }, ok => { if (!ok) toast('You can choose three kinds at most. Tap one to remove it.'); redraw(); }),
});
const fightOf = u => (u.sk.fight || 0) + Math.max(0, ...['sword', 'axe', 'spear', 'maul', 'shot', 'wrestle'].map(k => u.sk[k] || 0));
function wedit(id) {
  const find = () => W_({ k: id }), r = RECIPES[find().r];
  sheet(r.n, () => { const o = find(); return o ? orderForm(G_(), o, r, 'w', { w: id }) : '<p>This order is finished.</p>'; }, { back: 'wback' });
}
on({ wback: () => { st.stores = 'orders'; stores(); } });

