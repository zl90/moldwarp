// Running the burrow: folk, squads, stores, work orders, news, offices, law, trade and the wide world.
import { ITEMS, CATS, RECIPES, BUILD, LABOR_GROUPS, LABORS, UNITS, TPD, itemName, itemValue, levelOf } from '../data.js';
import { folk, ofType, free, zonesOf, year, dateStr } from '../sim/core.js';
import { countFood, countDrink } from '../sim/match.js';
import { tradeOf, skill, ageOf } from '../sim/units.js';
import { needsCare, describe } from '../sim/body.js';
import { stockOf } from '../sim/craft.js';
import { OFFICES, holder, appoint, convict, officesOf } from '../sim/life.js';
import { UNIFORMS, ORDERS, newSquad, enlist, disband, menOf } from '../sim/squads.js';
import { trade, priceOf, offerOf, sellable, ASKABLE, broker, answer, MISSIONS, targets, sendOut } from '../sim/visitors.js';
import { PEOPLES } from '../world/peoples.js';
import { $, esc, cap, btn, picCard, chips, kv, sheet, on, redraw, hideSheet, toast } from './dom.js';
import { app, fmtDay, num } from './state.js';
import { pic, itemPic } from './icons.js';
import { ic } from './glyphs.js';
import { moodWord } from './hud.js';
import { doing, nameOf, list } from './unit.js';
import { taleCards } from './tales.js';
import { itemSheet, iRow, orderForm, ridOf, stepN, bRow } from './look.js';

const G_ = () => app.G;
const st = { folk: 'folk', sort: 'name', lab: 'dig', stores: 'stock', cat: '', q: '', news: 'news', squad: 0 };
const tabBar = (l, a, cur) => l.map(([k, n]) => btn(n, a, { k, cls: k === cur ? 'on' : '' })).join('');
const moodCol = m => { if (m > 58) return 'good'; return m > 32 ? '' : 'ill'; };
const uRow = (u, sub, extra = '') => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(cap(u.name))}</b><small>${sub}</small></span>${extra}`, 'unit', { k: u.id, cls: 'li' });

// ---------- folk ----------
const FTABS = [['folk', 'Everyone'], ['labour', 'Labours'], ['squads', 'Squads'], ['health', 'Infirmary'], ['beasts', 'Beasts'], ['ask', 'Petitions'], ['dead', 'The dead']];
const SORT = { name: (a, b) => (a.name < b.name ? -1 : 1), mood: (a, b) => a.mood - b.mood, trade: (a, b) => (tradeOf(a) < tradeOf(b) ? -1 : 1), idle: (a, b) => (b.idle || 0) - (a.idle || 0), age: (a, b) => a.born - b.born };
function folkSheet() {
  const G = G_(), n = G.petitions.length;
  sheet('Folk', () => FB[st.folk](G_()), { live: 1, tall: 1, tabs: tabBar(FTABS.map(([k, t]) => [k, k === 'ask' && n ? `${t} (${n})` : t]), 'ftab', st.folk) });
}
const FB = {
  folk(G) {
    const l = folk(G).sort(SORT[st.sort]), away = G.away.flatMap(m => m.men), vis = G.units.filter(u => u.k === 'guest' && !u.gone), kids = l.filter(u => u.child).length;
    return `<p class="dim">${l.length} live here${kids ? `, ${kids} of them children` : ''}. ${l.filter(u => !u.job && !u.child && !u.squad).length} have nothing to do.</p>${chips([['name', 'Name'], ['mood', 'Mood'], ['trade', 'Trade'], ['idle', 'Idle'], ['age', 'Age']], 'fsort', st.sort)}
    ${l.map(u => uRow(u, `${esc(tradeOf(u))} · ${esc(doing(G, u))}`, `<em class="${moodCol(u.mood)}">${moodWord(u.mood)}</em>`)).join('')}${away.length ? `<h3>Away</h3>${away.map(u => uRow(u, 'On a journey')).join('')}` : ''}${vis.length ? `<h3>Visitors</h3>${vis.map(u => uRow(u, `${esc(u.kind)}, visiting the ${esc(u.goal)}`)).join('')}` : ''}`;
  },
  labour(G) {
    const l = folk(G).filter(u => !u.child).sort((a, b) => (b.sk[st.lab] || 0) - (a.sk[st.lab] || 0));
    return `<select data-change="flabsel" aria-label="Labour">${Object.entries(LABOR_GROUPS).map(([g, q]) => `<optgroup label="${g}">${Object.entries(q).map(([k, n]) => `<option value="${k}" ${k === st.lab ? 'selected' : ''}>${n}</option>`).join('')}</optgroup>`).join('')}</select> <span class="dim">${l.filter(u => u.lab[st.lab]).length} do this work</span><div class="row gap">${btn('All', 'flall', { v: 1 })}${btn('None', 'flall', { v: 0 })}</div>
    ${l.map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(u.name)}</b><small>skill ${levelOf(u.sk[st.lab])} · ${Object.keys(LABORS).filter(k => u.lab[k]).length} labours in all</small></span><span class="tick ${u.lab[st.lab] ? 'on' : ''}">${u.lab[st.lab] ? ic('check') : ''}</span>`, 'fllab', { k: u.id, cls: 'li' })).join('')}`;
  },
  squads(G) {
    return `${G.squads.map(s => { const m = menOf(G, s); return `<div class="box"><div class="row"><b class="grow">${esc(s.n)}</b>${btn('Manage', 'squad', { k: s.id })}</div><p class="dim">${m.length} serving, ${UNIFORMS[s.uni].n.toLowerCase()} kit. Orders: ${ORDERS[s.order.k].toLowerCase()}.</p><div class="row">${m.map(u => pic(`u:${u.id}`)).join('')}</div></div>`; }).join('') || '<p>You have no squads. Raiders come sooner or later.</p>'}${btn('Raise a new squad', 'sqnew', { cls: 'pri wide' })}
    <h3>To arm a squad</h3><p class="dim">Folk take arms from any stockpile. Make them at a smithy, or buy them. Mark a barracks so that squads can spar, and set up training posts.</p>`;
  },
  health(G) {
    const l = folk(G).filter(u => u.wo.length).sort((a, b) => a.blood - b.blood), doc = holder(G, 'physician'), H = zonesOf(G, 'hospital');
    const have = ['thread', 'cloth', 'splint', 'crutch', 'soap', 'bucket'].map(t => `${ITEMS[t].n} ${[...ofType(G, t)].filter(free).length}`);
    return `<p>${doc ? `${esc(doc.name)} is chief physician.` : '<span class="ill">You have no chief physician.</span>'} ${H.length ? '' : '<span class="ill">There is no infirmary. Mark one in Areas and put beds in it.</span>'}</p><p class="dim">In store: ${have.join(', ')}.</p>${l.map(u => uRow(u, esc(describe(u).slice(0, 3).map(w => w.txt).join(', ')), needsCare(u) ? '<em class="ill">needs care</em>' : '<em class="good">mending</em>')).join('') || '<p class="good">Nobody is hurt.</p>'}`;
  },
  beasts(G) {
    const l = G.units.filter(u => u.tamed && !u.gone), held = G.held;
    return `${l.map(u => { const d = UNITS[u.k], plain = u.name.replace(/^an? /, '') === d.n; return uRow(plain ? { id: u.id, name: d.n } : u, `${plain ? '' : `${esc(d.n)}, `}${u.child ? 'young, ' : ''}${u.fem ? 'female' : 'male'}${u.pen ? ', penned' : ''}${u.cull ? ', for slaughter' : ''}`, u.warBeast ? '<em>war beast</em>' : ''); }).join('') || '<p class="dim">You own no beasts. Traders sell them.</p>'}${held.length ? `<h3>Caged</h3>${held.map(u => uRow(u, esc(UNITS[u.k].n))).join('')}` : ''}`;
  },
  ask(G) {
    return `${G.petitions.map(p => `<div class="box"><p>${esc(p.n)}</p><div class="row">${p.k === 'tribute' ? btn('Read the letter', 'tlord') : btn('Agree', 'pyes', { k: p.id, cls: 'pri' })}${p.k === 'tribute' ? '' : btn('Refuse', 'pno', { k: p.id })}</div></div>`).join('') || '<p class="dim">Nobody is asking for anything.</p>'}${G.promises.length ? `<h3>Promises made</h3>${G.promises.map(p => `<p>${esc(p.n)} <span class="dim">${Math.max(0, Math.ceil((p.end - G.tick) / TPD))} days left.</span></p>`).join('')}` : ''}
    <h3>Newcomers</h3>${chips([[7, 'None'], [30, 'Up to 30'], [60, 'Up to 60'], [120, 'Up to 120'], [200, 'Up to 200']], 'fcap', G.cap)}<h3>Children</h3>${chips([['1', 'Families may grow'], ['0', 'No births']], 'fkids', G.kidsOn === false ? '0' : '1')}`;
  },
  dead(G) { return G.dead.slice().reverse().map(d => `<div class="ev"><b>${fmtDay(d.t)}</b>${esc(d.n)} ${esc(d.how)}.${d.rest ? '' : ' <span class="ill">Not at rest.</span>'}</div>`).join('') || '<p class="good">Nobody has died here.</p>'; },
};
function squadSheet(id) {
  const G = G_(), s = G.squads.find(q => q.id === +id);
  if (!s) { st.folk = 'squads'; folkSheet(); return; }
  sheet(s.n, () => {
    const m = menOf(G, s);
    return `<h3>Orders</h3><div class="chips">${['train', 'off'].map(k => btn(ORDERS[k], 'sqord', { k, s: s.id, cls: s.order.k === k ? 'on' : '' })).join('')}${btn('Station…', 'sqstation', { s: s.id, cls: s.order.k === 'station' ? 'on' : '' })}${btn('Patrol…', 'sqpatrol', { s: s.id, cls: s.order.k === 'patrol' ? 'on' : '' })}${btn('Attack…', 'sqkill', { s: s.id, cls: s.order.k === 'kill' ? 'on' : '' })}</div>${s.order.k === 'kill' ? `<p>Hunting ${esc(nameOf(s.order.who))}.</p>` : ''}
    ${btn(s.full ? 'On duty every day' : 'On duty every other day', 'sqfull', { s: s.id, cls: s.full ? 'on' : '' })}
    <h3>Kit</h3>${chips(Object.entries(UNIFORMS).map(([k, u]) => [k, u.n]), 'squni', s.uni, { s: s.id })}<p class="dim">${UNIFORMS[s.uni].d}</p>${s.uni === 'archer' ? '' : chips([['', 'Best weapon'], ['sword', 'Swords'], ['axe', 'Axes'], ['spear', 'Spears'], ['maul', 'Mauls']], 'sqwpn', s.wpn || '', { s: s.id })}
    <h3>Serving (${m.length})</h3>${m.map(u => `<div class="li">${pic(`u:${u.id}`)}<span class="grow" data-a="unit" data-k="${u.id}"><b>${esc(u.name)}</b><small>fighting ${skill(u, 'fight')}, ${armsOf(G, u)}</small></span>${btn(ic('close'), 'sqout', { k: u.id, s: s.id, aria: 'Discharge' })}</div>`).join('') || '<p class="dim">Nobody yet.</p>'}
    <div class="row wrap gap">${btn('Add folk', 'sqadd', { s: s.id, cls: 'pri' })}${btn('Rename', 'sqname', { s: s.id })}${btn('Send on a journey', 'world')}${btn('Disband', 'sqdis', { s: s.id, cls: 'bad' })}</div>`;
  }, { live: 1, tall: 1, back: 'fopen', backData: { k: 'squads' } });
}
const armsOf = (G, u) => { const w = G.items.get(u.eq.weapon), n = ['helm', 'mail', 'plate', 'gaunt', 'greaves', 'shield'].filter(k => u.eq[k]).length; return `${w ? esc(itemName(w)) : 'no weapon'}, ${n} armour`; };
const S_ = d => G_().squads.find(q => q.id === +d.s);
const onS = fn => d => { const s = S_(d); if (s) fn(s, d, G_()); redraw(); };

// ---------- stores and work orders ----------
const STABS = [['stock', 'Stores'], ['orders', 'Work orders'], ['add', 'New order'], ['shops', 'Workshops']];
const rough = (G, n) => { if (holder(G, 'ledger') || n < 10) return num(n); const p = 10 ** Math.floor(Math.log10(n)); return `about ${num(Math.round(n / p) * p)}`; };
function stores() { sheet('Stores', () => SB[st.stores](G_()), { live: 1, tall: 1, tabs: tabBar(STABS, 'stab', st.stores) }); }
function groups(G, cat) {
  const m = new Map();
  for (const it of G.items.values()) {
    if (ITEMS[it.t].cat !== cat || (it.i < 0 && it.held && G.unitById.get(it.held) && G.unitById.get(it.held).k !== 'mole') || (it.i >= 0 && !G.seen[it.i])) continue;
    const k = itemName({ ...it, n: 1 }), g = m.get(k) || { it, n: 0, ids: [] };
    g.n += it.n; g.ids.push(it.id); m.set(k, g);
  }
  return [...m].sort((a, b) => b[1].n - a[1].n);
}
const daysOf = n => `${Math.floor(n)} day${Math.floor(n) === 1 ? '' : 's'}`;
const HEAP = { stone: 'i:boulder:#a0a0ac', wood: 'i:log:#a87c48', ore: 'i:ore:#c0703a', bars: 'i:bar:#c8a060', gems: 'i:cutgem:#50b8d0', food: 'i:meal:#c89058', seeds: 'i:seed:#c0a050', drink: 'i:drink:#a87c48', cont: 'i:barrel:#a87c48', furn: 'i:chair:#a87c48', cloth: 'i:cloth:#b86878', goods: 'i:trinket:#e0b040', dress: 'i:tunic:#5078a8', gear: 'i:sword:#c8d0dc', animal: 'i:cage:#a0a0ac', corpse: 'b:coffin', refuse: 'i:bone' };
const SB = {
  stock(G) {
    if (st.cat) {
      const l = groups(G, st.cat);
      return `<div class="row">${btn(`${ic('left')} All stores`, 'scat', { k: '' })}<b>${CATS[st.cat]}</b></div>${l.slice(0, 90).map(([n, g]) => btn(`${itemPic(g.it)}<span class="grow"><b>${esc(cap(n))}</b></span><em>${rough(G, g.n)}</em>`, 'sgroup', { k: g.it.id, cls: 'li' })).join('') || '<p class="dim">None.</p>'}`;
    }
    const c = {};
    let worth = 0;
    for (const it of G.items.values()) if (it.i < 0 || G.seen[it.i]) { const k = ITEMS[it.t].cat; c[k] = (c[k] || 0) + it.n; worth += itemValue(it); }
    const ms = folk(G).length;
    return `${holder(G, 'ledger') ? '' : '<p class="ill">You have no ledger-keeper, so these counts are guesses.</p>'}${kv([['Food', `${rough(G, countFood(G))}, enough for ${daysOf(countFood(G) / Math.max(1, ms) / .3)}`], ['Drink', `${rough(G, countDrink(G))}, enough for ${daysOf(countDrink(G) / Math.max(1, ms) / .4)}`], ['Goods worth', num(worth)]])}<div class="grid gap">${Object.entries(CATS).map(([k, n]) => picCard('scat', pic(HEAP[k]), n, rough(G, c[k] || 0), { k })).join('')}</div>`;
  },
  orders(G) {
    const s = holder(G, 'steward');
    return `<p>${s ? `${esc(s.name)} shares these among the workshops.` : '<span class="ill">Appoint a steward under More, then Offices. Until then nobody shares these out.</span>'}</p>${G.work.map((o, k) => { const r = RECIPES[o.r]; return `<div class="li"><span class="grow"><b>${esc(r.n)}</b><small>${o.mode === 'keep' ? `keep ${o.n}, have ${stockOf(G, r, o)}` : `${o.done || 0} of ${o.n} done`}${o.mat ? `, from ${esc(o.mat)}` : ''}</small>${o.lack ? `<small class="ill">Needs a ${esc(o.lack.toLowerCase())}</small>` : ''}</span>${btn(ic('dots'), 'wedit', { k: o.id, aria: 'Change order' })}${btn(ic('rise'), 'wup', { k: o.id, off: !k, aria: 'Move up' })}${btn(ic('close'), 'wdel', { k: o.id, aria: 'Remove order' })}</div>`; }).join('') || '<p class="dim">No work orders. They save you from visiting every workshop.</p>'}${btn('Add a work order', 'stab', { k: 'add', cls: 'pri wide' })}`;
  },
  add(G) {
    const q = st.q.toLowerCase(), by = {};
    for (const r of Object.values(RECIPES)) if (!q || r.n.toLowerCase().includes(q) || BUILD[r.shop].n.toLowerCase().includes(q)) (by[r.shop] = by[r.shop] || []).push(r);
    const have = new Set([...G.buildings.values()].filter(b => b.built).map(b => b.type));
    return `<input id="wq" value="${esc(st.q)}" placeholder="Search recipes" data-input="wq" aria-label="Search recipes">${Object.entries(by).map(([s, l]) => `<h3>${esc(BUILD[s].n)}${have.has(s) ? '' : ' (not built)'}</h3><div class="chips">${l.map(r => btn(esc(r.n), 'wadd', { r: ridOf(r) })).join('')}</div>`).join('')}`;
  },
  shops(G) { return [...G.buildings.values()].filter(b => BUILD[b.type].shop).map(bRow).join('') || '<p class="dim">No workshops yet. Build one.</p>'; },
};
// ---------- news ----------
const NTABS = [['news', 'News'], ['fights', 'Fights'], ['world', 'From afar'], ['tale', 'Chronicle']];
function news() { sheet('News', () => NB[st.news](G_()), { live: 1, tall: 1, tabs: tabBar(NTABS, 'ntab', st.news) }); }
const logRow = e => (e.i >= 0 ? `<div class="ev tap l${e.lvl}" data-a="goto" data-k="${e.i}"><b>${fmtDay(e.t)}</b>${esc(e.txt)}${e.x ? ` (×${e.x})` : ''}</div>` : `<div class="ev l${e.lvl}"><b>${fmtDay(e.t)}</b>${esc(e.txt)}${e.x ? ` (×${e.x})` : ''}</div>`);
const NB = {
  news: G => G.log.filter(e => e.k !== 'world').slice(-140).reverse().map(logRow).join(''),
  fights: G => G.combat.slice(-160).reverse().map(c => `<div class="ev"><b>${fmtDay(c.t)}</b>${esc(c.txt)}</div>`).join('') || '<p class="dim">All has been peaceful.</p>',
  world: G => G.log.filter(e => e.k === 'world').reverse().map(logRow).join('') || '<p class="dim">No news has reached you. It comes with each new year.</p>',
  tale: G => app.rich(G.world.events.filter(e => e.k === 'fort').slice(-80).reverse()),
};
// ---------- more ----------
const MORE = [['trade', 'Trade', 'Deal with the caravan.', 'i:cart:#a87c48'], ['offices', 'Offices', 'Who leads, counts and heals.', 'i:idol:#e0b040'], ['law', 'Law', 'Crimes, lock-ups and demands.', 'i:cage:#a0a0ac'], ['world', 'Wide world', 'Send squads beyond the hills.', 'i:boots:#8a5c38'], ['wmap', 'World map', 'Where you are in the land.', 'i:paper:#e8dcc0'], ['legend', 'Legends', 'The history of this world.', 'i:book:#b04848'], ['sum', 'The burrow', 'Wealth, records and fame.', 'i:chest:#a87c48'], ['opts', 'Settings', 'Looks, sound and alerts.', 'i:gear:#c0b080'], ['help', 'How to play', 'A guide for new diggers.', 'i:lantern:#c0a060'], ['menu', 'Save and leave', 'Save, export, retire.', 'i:bed']];
function more() { sheet('More', () => `<div class="grid">${MORE.map(([a, n, d, s]) => picCard(a, pic(s), n, a === 'trade' && G_().caravan ? 'A caravan is on the map.' : d)).join('')}</div><h3>Tales of the burrow</h3><div class="grid">${taleCards(G_()).map(([a, n, d, s, cls]) => picCard(a, pic(s), n, esc(d), { cls })).join('')}</div>`, { tall: 1 }); }
const back = { back: 'more' };
function offices() {
  sheet('Offices', () => { const G = G_(); return Object.entries(OFFICES).map(([k, o]) => { const u = holder(G, k); return btn(`${u ? pic(`u:${u.id}`) : ''}<span class="grow"><b>${o.n}: ${u ? esc(u.name) : 'nobody'}</b><small>${o.d}${o.at > 1 ? ` Comes once ${o.at} live here.` : ''}</small></span>`, 'offpick', { k, cls: 'li' }); }).join(''); }, { ...back, live: 1, tall: 1 });
}
function pickOffice(k) {
  const o = OFFICES[k], l = folk(G_()).filter(u => !u.child).sort((a, b) => (b.sk[o.sk] || 0) - (a.sk[o.sk] || 0));
  if (o.elect) { toast('The folk choose their own elder.'); return; }
  if (folk(G_()).length < o.at) { toast(`This office comes once ${o.at} live here.`); return; }
  sheet(o.n, () => `${btn('Leave it empty', 'offset', { k, u: 0, cls: 'li' })}${l.map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(u.name)}</b><small>skill ${levelOf(u.sk[o.sk])}${officesOf(G_(), u).length ? ` · already ${esc(officesOf(G_(), u).join(', '))}` : ''}</small></span>`, 'offset', { k, u: u.id, cls: 'li' })).join('')}`, { back: 'offices', tall: 1 });
}
const CS = { open: 'under inquiry', punished: 'punished', closed: 'closed', forgotten: 'forgotten' };
function law() {
  sheet('Law', () => {
    const G = G_(), sh = holder(G, 'sheriff');
    return `<p>${sh ? `${esc(sh.name)} is sheriff.` : 'There is no sheriff, so crimes go unpunished.'} ${zonesOf(G, 'jail').length ? '' : 'There is no lock-up. The guilty get a stern talking-to.'}</p>${btn((G.law ?? 1) ? 'The law is enforced' : 'The law looks away', 'lawflip', { cls: (G.law ?? 1) ? 'on' : '' })}
    <h3>Demands</h3>${G.mandates.map(m => `<p>The ${OFFICES[m.by].n} wants ${m.n} new ${esc(ITEMS[m.t].n)}${m.n > 1 ? 's' : ''}. Made so far: ${Math.min(m.n, (G.made[m.t] || 0) - m.base)}. ${Math.max(0, Math.ceil((m.end - G.tick) / TPD))} days left.</p>`).join('') || '<p class="dim">None.</p>'}
    <h3>Crimes</h3>${G.crimes.slice().reverse().map(c => `<div class="li"><span class="grow"><b>${c.hid && c.state === 'open' ? 'A crime by an unknown paw' : esc(nameOf(c.who))}</b><small>${esc(c.n)}, ${fmtDay(c.t)}, ${CS[c.state]}</small></span>${c.state === 'open' && !c.hid ? btn('Punish', 'convict', { k: G.crimes.indexOf(c) }) : ''}</div>`).join('') || '<p class="dim">No crimes on record.</p>'}`;
  }, { ...back, live: 1, tall: 1 });
}
// ---------- trade ----------
const T = { sell: new Map(), buy: new Set(), cat: '' };
function tradeSheet() {
  const G = G_(), c = G.caravan;
  T.sell.clear(); T.buy.clear(); T.cat = '';
  if (!c || !c.here || c.leaving) {
    sheet('Trade', () => `<p>${c && !c.leaving ? 'The traders are on their way to the trading post.' : 'No caravan is here. One comes in spring, summer and autumn if you have a trading post.'}</p>${[...G.buildings.values()].some(b => b.type === 'post' && b.built) ? '' : '<p class="ill">You have no trading post. Build one near the surface, where porters can reach it.</p>'}`, back);
    return;
  }
  sheet(`Trade with ${c.name}`, () => tradeBody(G, c), { ...back, tall: 1 });
}
function sellGroups(G) {
  const m = new Map();
  for (const it of sellable(G)) { const k = itemName({ ...it, n: 1 }), g = m.get(k) || { it, ids: [], n: 0, v: 0 }; g.ids.push(it.id); g.n += it.n; g.v += offerOf(G, it); m.set(k, g); }
  return [...m].sort((a, b) => b[1].v - a[1].v);
}
const SHOWCATS = ['goods', 'dress', 'gems', 'gear', 'food', 'drink', 'furn', 'cloth', 'bars', 'wood', 'cont', 'seeds', 'ore', 'animal'];
let sellCache = [];
function tradeBody(G, c) {
  if (!G.caravan || G.caravan.leaving) return '<p>The traders are packing up. There is nothing more to be done here.</p>';
  sellCache = sellGroups(G);
  const mine = sellCache.filter(([, g]) => (T.cat ? ITEMS[g.it.t].cat === T.cat : ['goods', 'dress', 'gems', 'food', 'drink'].includes(ITEMS[g.it.t].cat))), [vs, vb] = totals(G, c), b = broker(G);
  const asks = G.asks[c.civ] || [];
  return `<p class="dim">They are ${['furious', 'cross', 'patient', 'pleased', 'delighted', 'charmed'][Math.max(0, Math.min(5, c.mood))]}, and pay well for ${CATS[c.want].toLowerCase()}. ${b ? `${esc(b.name)} speaks for you.` : ''}</p>
  <div class="deal"><span>You give <b>${num(vs)}</b></span><span>You get <b>${num(vb)}</b></span>${btn('Offer', 'tdeal', { cls: vs >= vb && (vs || vb) ? 'pri' : '', off: !vs && !vb })}</div>
  <h3>Their goods</h3>${c.goods.map(g => btn(`${g.beast ? pic('b:cage') : itemPic(g)}<span class="grow"><b>${esc(cap(g.beast ? g.whoN : itemName(g)))}</b></span><em>${num(priceOf(G, g))}</em><span class="tick ${T.buy.has(g.id) ? 'on' : ''}">${T.buy.has(g.id) ? ic('check') : ''}</span>`, 'tbuy', { k: g.id, cls: 'li' })).join('')}
  <h3>Your goods</h3><div class="row scroll">${[['', 'Usual'], ...SHOWCATS.map(k => [k, CATS[k]])].map(([k, n]) => btn(n, 'tcat', { k, cls: T.cat === k ? 'on' : '' })).join('')}</div>${mine.slice(0, 70).map(([n, g]) => { const s = T.sell.get(n) || 0; return `<div class="li">${itemPic(g.it)}<span class="grow"><b>${esc(cap(n))}</b><small>${num(g.v / g.ids.length)} each, ${s} of ${g.ids.length} offered</small></span>${btn(ic('minus'), 'tsell', { k: n, n: -1, off: !s, aria: 'One less' })}${btn(ic('plus'), 'tsell', { k: n, n: 1, off: s >= g.ids.length, aria: 'One more' })}${btn('All', 'tsell', { k: n, n: 1e6 })}</div>`; }).join('') || '<p class="dim">Nothing of this kind to sell. Crafters make trinkets from stone.</p>'}
  <h3>Ask for next time</h3><p class="dim">Choose up to three. They will bring more, at a higher price.</p><div class="chips">${ASKABLE.map(t => btn(cap(ITEMS[t].n), 'task', { k: t, cls: asks.includes(t) ? 'on' : '' })).join('')}</div>`;
}
const picked = () => sellCache.flatMap(([n, g]) => g.ids.slice(0, T.sell.get(n) || 0));
const totals = (G, c) => [picked().reduce((a, id) => a + offerOf(G, G.items.get(id)), 0), c.goods.filter(g => T.buy.has(g.id)).reduce((a, g) => a + priceOf(G, g), 0)];
// ---------- the wide world ----------
function world() {
  sheet('Wide world', () => {
    const G = G_(), w = G.world, L = targets(G);
    return `${G.away.length ? `<h3>Away now</h3>${G.away.map(m => `<p>${m.men.length} went to ${esc(w.sites[m.site].n)}. Back in ${daysOf(Math.max(0, Math.ceil((m.back - G.tick) / TPD)))}.</p>`).join('')}` : ''}${G.taken.length ? `<p class="ill">Stolen away: ${esc(G.taken.map(t => t.u.name).join(', '))}. Free them from a raider camp.</p>` : ''}<h3>Within reach</h3>${L.map(t => { const c = w.civs[t.s.civ]; return btn(`<i class="dot" style="background:${PEOPLES[c.p].c}"></i><span class="grow"><b>${esc(cap(t.s.n))}</b><small class="${t.foe ? 'ill' : ''}">${t.s.pop > 0 ? `${esc(PEOPLES[c.p].n)}, ${esc(t.s.kind)}` : 'a ruin'}, ${Math.ceil(1.5 + t.d * .22)} days there and back${t.relics.length ? `. They say ${esc(t.relics[0].n)} lies here` : ''}</small></span>`, 'wsite', { k: t.s.id, cls: 'li' }); }).join('') || '<p class="dim">Nobody lives near enough.</p>'}`;
  }, { ...back, live: 1, tall: 1 });
}
function siteTarget(id) {
  const G = G_(), t = targets(G).find(q => q.s.id === id);
  if (!t) { world(); return; }
  sheet(cap(t.s.n), () => `<p>${t.s.known ? `About ${t.s.pop} live there.` : 'You do not know how strong it is. Scouts can find out.'}</p>${G.squads.length ? G.squads.map(s => { const m = menOf(G, s).length; return `<h3>${esc(s.n)}, ${m} strong</h3><div class="row wrap">${t.kinds.map(k => btn(MISSIONS[k], 'wsend', { k, s: s.id, t: id, off: !m })).join('')}</div>`; }).join('') : '<p class="ill">You need a squad first.</p>'}`, { back: 'world' });
}
function summary() {
  const G = G_(), s = G.stats, r = G.world.relics.filter(a => a.at === G.home);
  sheet(G.name, () => `${kv([['Founded', `year ${G.y0}`], ['Today', dateStr(G)], ['Age', `${year(G)} year${year(G) === 1 ? '' : 's'}`], ['Folk', folk(G).length], ['Wealth', `${num(G.wealth)} acorns`], ['Tiles dug', num(s.dug)], ['Things made', num(s.made)], ['Crops reaped', num(s.crops)], ['Traded', num(s.trades)], ['Newcomers', num(s.migrants)], ['Foes slain', num(s.slain)], ['Deaths', num(s.deaths)]])}${r.length ? `<h3>Relics here</h3>${r.map(a => `<p><b>${esc(cap(a.n))}.</b> ${esc(a.desc || '')}</p>`).join('')}` : ''}${Object.keys(G.found).length ? `<h3>Found below</h3><p>${esc(cap(list(Object.keys(G.found))))}.</p>` : ''}`, { ...back, tall: 1 });
}
const W_ = d => G_().work.find(o => o.id === +d.k);
const onW = fn => d => { const o = W_(d); if (o) fn(o, d, G_()); redraw(); };
on({
  folk: folkSheet, stores, news, more, offices, law, trade: tradeSheet, world, sum: summary,
  ftab: d => { st.folk = d.k; folkSheet(); }, fopen: d => { st.folk = d.k || 'folk'; folkSheet(); }, fsort: d => { st.sort = d.k; redraw(); }, fllab: d => { const u = G_().unitById.get(+d.k); if (u) u.lab[st.lab] = u.lab[st.lab] ? 0 : 1; redraw(); }, flall: d => { for (const u of folk(G_())) if (!u.child) u.lab[st.lab] = +d.v; redraw(); }, flabsel: (d, el) => { st.lab = el.value; redraw(); },
  fcap: d => { G_().cap = +d.k; redraw(); }, fkids: d => { G_().kidsOn = d.k === '1'; redraw(); }, pyes: d => { answer(G_(), +d.k, true); folkSheet(); }, pno: d => { answer(G_(), +d.k, false); folkSheet(); },
  squad: d => squadSheet(+d.k), sqnew: () => squadSheet(newSquad(G_()).id),
  usq: d => { const G = G_(), u = G.unitById.get(+d.k), s = d.s === 'new' ? newSquad(G) : G.squads.find(q => q.id === +d.s); if (u) enlist(G, u, s); if (s) squadSheet(s.id); else { st.folk = 'folk'; folkSheet(); } },
  sqord: onS((s, d) => { s.order = { k: d.k }; }), sqfull: onS(s => { s.full = !s.full; }), squni: onS((s, d) => { s.uni = d.k; }), sqwpn: onS((s, d) => { s.wpn = d.k || null; }),
  sqout: onS((s, d, G) => { const u = G.unitById.get(+d.k); if (u) enlist(G, u, null); }), sqdis: d => { const s = S_(d); if (s) disband(G_(), s); st.folk = 'squads'; folkSheet(); },
  sqadd: d => { const s = S_(d), G = G_(); sheet(`Join ${s.n}`, () => folk(G).filter(u => !u.child && !u.squad).sort((a, b) => fightOf(b) - fightOf(a)).map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(u.name)}</b><small>${esc(tradeOf(u))}, fighting ${skill(u, 'fight')}, age ${ageOf(G, u)}</small></span>`, 'sqjoin', { k: u.id, s: s.id, cls: 'li' })).join('') || '<p>Everyone serves already.</p>', { tall: 1, back: 'squad', backData: { k: s.id } }); },
  sqjoin: onS((s, d, G) => { const u = G.unitById.get(+d.k); if (u) enlist(G, u, s); }),
  sqname: d => { const s = S_(d); sheet('Name the squad', () => `<div class="row"><input id="nn" class="grow" maxlength="32" value="${esc(s.n)}" aria-label="Squad name">${btn('Save', 'sqnamed', { s: s.id, cls: 'pri' })}</div>`, { back: 'squad', backData: { k: s.id } }); },
  sqnamed: d => { const s = S_(d), v = $('#nn').value.trim(); if (v) s.n = v; squadSheet(s.id); },
  sqstation: d => { const s = S_(d); app.setTool({ k: 'aim', title: `Station ${s.n}`, hint: 'Tap where they must stand.', fn: (x, y, z) => { const i = app.at(x, y, z); if (G_().walk[i] !== 1) { toast('Nobody can stand there.'); return; } s.order = { k: 'station', at: i }; app.setTool(null); toast(`${s.n} will hold there.`); } }); },
  sqpatrol: d => { const s = S_(d), pts = []; app.setTool({ k: 'aim', title: `Patrol for ${s.n}`, hint: 'Tap each stop on the route, then tap Done.', fn: (x, y, z) => { const i = app.at(x, y, z); if (G_().walk[i] !== 1) { toast('Nobody can stand there.'); return; } pts.push(i); s.order = { k: 'patrol', pts: [...pts] }; } }); },
  sqkill: d => { const G = G_(), s = S_(d); sheet('Attack whom?', () => G.units.filter(u => !u.gone && u.k !== 'mole' && !u.tamed && u.k !== 'trader' && u.k !== 'guest' && u.k !== 'ally' && u.k !== 'ghost' && G.seen[u.i]).sort((a, b) => (b.raid || 0) - (a.raid || 0)).map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(cap(u.name))}</b></span>`, 'ukill', { k: u.id, s: s.id, cls: 'li' })).join('') || '<p>There is nobody to attack.</p>', { tall: 1, back: 'squad', backData: { k: s.id } }); },
  stab: d => { st.stores = d.k; stores(); }, scat: d => { st.cat = d.k; redraw(); $('#sheet .body').scrollTop = 0; },
  sgroup: d => { const G = G_(), a = G.items.get(+d.k); if (!a) { redraw(); return; } const n = itemName({ ...a, n: 1 }), ids = groups(G, ITEMS[a.t].cat).find(g => g[0] === n)[1].ids; if (ids.length === 1) { itemSheet(ids[0]); return; } sheet(cap(n), () => `<div class="row wrap">${btn('Forbid all', 'sall', { k: n, c: ITEMS[a.t].cat, w: 'forbid' })}${btn('Allow all', 'sall', { k: n, c: ITEMS[a.t].cat, w: 'claim' })}${btn('Dump all', 'sall', { k: n, c: ITEMS[a.t].cat, w: 'dump' })}</div>${ids.slice(0, 60).map(i => G.items.get(i)).filter(Boolean).map(iRow).join('')}`, { back: 'stores', tall: 1 }); },
  sall: d => { const G = G_(), g = groups(G, d.c).find(q => q[0] === d.k); if (g) for (const id of g[1].ids) { const it = G.items.get(id); if (it.i < 0) continue; if (d.w === 'dump') it.mark = 'dump'; else { it.forbid = d.w === 'forbid' ? 1 : 0; it.mark = 0; } } redraw(); },
  wq: (d, el) => { st.q = el.value; const p = el.selectionStart; redraw(); const e = $('#wq'); e.focus(); e.setSelectionRange(p, p); },
  wadd: d => { const G = G_(), o = { id: G.nid++, r: d.r, mode: 'n', n: 5, mat: null, done: 0 }; G.work.push(o); wedit(o); },
  wedit: d => { const o = W_(d); if (o) wedit(o); }, wdel: onW((o, d, G) => { G.work.splice(G.work.indexOf(o), 1); for (const b of G.buildings.values()) b.orders = b.orders.filter(q => q.from !== o.id); }), wup: onW((o, d, G) => { const k = G.work.indexOf(o); if (k > 0) { G.work.splice(k, 1); G.work.splice(k - 1, 0, o); } }),
  wmode: d => { const o = G_().work.find(q => q.id === +d.w); if (o) o.mode = d.k; redraw(); }, wnum: d => { const o = G_().work.find(q => q.id === +d.w); if (o) o.n = stepN(o.n, +d.n); redraw(); }, wmat: d => { const o = G_().work.find(q => q.id === +d.w); if (o) o.mat = d.k || null; redraw(); },
  ntab: d => { st.news = d.k; news(); }, offpick: d => pickOffice(d.k), offset: d => { appoint(G_(), d.k, G_().unitById.get(+d.u)); offices(); },
  lawflip: () => { G_().law = (G_().law ?? 1) ? 0 : 1; redraw(); }, convict: d => { convict(G_(), G_().crimes[+d.k]); redraw(); },
  tbuy: d => { if (T.buy.has(d.k)) T.buy.delete(d.k); else T.buy.add(d.k); redraw(); }, tcat: d => { T.cat = d.k; const s = $('#sheet .scroll').scrollLeft; redraw(); $('#sheet .scroll').scrollLeft = s; },
  tsell: d => { const g = sellCache.find(q => q[0] === d.k); if (!g) return; T.sell.set(d.k, Math.max(0, Math.min(g[1].ids.length, (T.sell.get(d.k) || 0) + +d.n))); redraw(); },
  tdeal: () => {
    const G = G_(), r = trade(G, picked(), [...T.buy]);
    if (r.ok) { toast('A deal is struck. The goods are at the trading post.', 1); T.sell.clear(); T.buy.clear(); } else if (G.caravan && !G.caravan.leaving) toast('They want more than that, and they are getting cross.', 1);
    redraw();
  },
  task: d => { const G = G_(), c = G.caravan, a = G.asks[c.civ] = G.asks[c.civ] || []; if (a.includes(d.k)) a.splice(a.indexOf(d.k), 1); else if (a.length < 3) a.push(d.k); else toast('Three is enough. They have only so many carts.'); redraw(); },
  wsite: d => siteTarget(+d.k), wsend: d => { const G = G_(), s = G.squads.find(q => q.id === +d.s); if (sendOut(G, s, +d.t, d.k)) { hideSheet(); toast(`${s.n} set out.`); } else toast('Nobody in that squad is fit to travel.'); },
});
const fightOf = u => (u.sk.fight || 0) + Math.max(0, ...['sword', 'axe', 'spear', 'maul', 'shot', 'wrestle'].map(k => u.sk[k] || 0));
function wedit(o) { const G = G_(); sheet(RECIPES[o.r].n, () => orderForm(G, o, RECIPES[o.r], 'w', { w: o.id }), { back: 'wback' }); }
on({ wback: () => { st.stores = 'orders'; stores(); } });

