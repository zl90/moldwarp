// Looking at the map: tiles, goods, buildings, workshops and areas.
import { L, T, F, MATS, ITEMS, UNITS, BUILD, ZONES, CATS, CHANNELS, RECIPES, CROPS, SEASONS, QUAL, SKILLS, TPD, itemName, itemValue } from '../data.js';
import { itemsOn, folk, ofType, free, season, refreshWalk, wake, X, Y, Z } from '../sim/core.js';
import { removeBuilding, roomValue, roomWord, addOrder, recipesFor, freeCage, unshow, unrested, honour, mid } from '../sim/build.js';
import { cropsFor, delZone, designate } from '../sim/zones.js';
import { skill, tradeOf } from '../sim/units.js';
import { KINDS, matches } from '../sim/match.js';
import { sink } from '../render/cell.js';
import { esc, cap, btn, chips, kv, sheet, on, redraw, hideSheet, toast } from './dom.js';
import { app, V, num } from './state.js';
import { pic, itemPic } from './icons.js';
import { ic } from './glyphs.js';
import { needWord } from './hud.js';
import { unitSheet } from './unit.js';
import { panelRows, pacesFrom } from './tales.js';
import { pending, leaveOut } from '../sim/works.js';
import { workLink, plannedHere } from './plans.js';
import { ROOM } from '../sim/tapestry.js';

const G_ = () => app.G;
const B_ = id => app.G.buildings.get(+id);
const Z_ = id => app.G.zones.find(z => z.id === +id);

// ---------- tap ----------
export function inspect(i, near) {
  const G = G_();
  if (!G.seen[i]) { if (G.desig.has(i) || seeking(G) && G.riddle.mark === i) tileSheet(i); else hideSheet(); return; }
  const [k] = sink(G, i), us = near.length ? near : G.units.filter(u => !u.gone && u.i === k);
  if (us.length === 1) { unitSheet(us[0].id); return; }
  if (us.length) { tileSheet(k); return; }
  if (!G.bAt[i] && pending(G, i)) { tileSheet(i); return; }
  if (G.bAt[k]) { buildingSheet(G.bAt[k]); return; }
  if (G.zAt[k] && !(G.itemsAt.get(k) || []).length) { zoneSheet(G.zAt[k]); return; }
  tileSheet(k);
}
const GROUND = { [T.AIR]: 'Open air', [T.WALL]: 'Solid', [T.FLOOR]: 'Floor', [T.RAMP]: 'Ramp', [T.STAIR]: 'Climbing shaft', [T.TREE]: 'Tree', [T.SHRUB]: 'Wild plant', [T.EMBER]: 'Emberflow', [T.FUNGUS]: 'Giant fungus', [T.FORT]: 'Battlement' };
function groundName(G, i) {
  if (G.flag[i] & F.SLIT) return 'Arrow slit';
  if (G.flag[i] & F.ROOF) return 'Roof';
  return G.flag[i] & F.CAP ? 'Top of a wall' : GROUND[G.tile[i]] || 'Ground';
}
function groundText(G, i) {
  const t = G.tile[i], f = G.flag[i], m = MATS[G.mat[i]], bits = [];
  if (t === T.TREE) bits.push(cap(MATS[G.wood[i % L]].n));
  if (t !== T.AIR && t !== T.EMBER) bits.push(cap(m.n));
  if (f & F.ENGRAVED) bits.push('engraved'); else if (f & F.SMOOTH) bits.push('smooth');
  if (f & F.BUILT) bits.push('built');
  if (f & F.TRACK) bits.push('cart track');
  if (f & F.MUD) bits.push('muddy');
  if (f & F.BLOOD) bits.push('bloodstained');
  if (f & F.WEB) bits.push('webbed');
  if (f & F.AQUIFER) bits.push('seeps water');
  if (f & F.ICE) bits.push('frozen over');
  return bits.join(', ');
}
export function tileSheet(i) {
  const G = G_();
  V.mark = { i, t: performance.now() + 900 };
  sheet(`Tile ${X(i)}, ${Y(i)}`, () => {
    if (!G.seen[i]) return `<p>Nobody has seen what lies here.</p>${marked(G, i)}${plannedHere(G, i)}${searching(G, i)}`;
    const us = G.units.filter(u => !u.gone && u.i === i), its = itemsOn(G, i), b = B_(G.bAt[i]), zs = G.zones.filter(z => G.zset.get(z.id).has(i)), d = G.desig.get(i), en = G.engr.get(i);
    let h = kv([[groundName(G, i), esc(groundText(G, i)) || 'nothing'], G.water[i] && ['Water', `${G.water[i]} of 7 deep`], G.mag[i] && ['Emberflow', `${G.mag[i]} of 7 deep`, 'ill'], ['Sky', G.flag[i] & F.OUTSIDE ? 'open to the sky' : 'under cover']]) + (d ? marked(G, i) : '') + plannedHere(G, i);
    if (en) h += `<p>${esc(en)}</p>`;
    if (us.length) h += `<h3>Here</h3>${us.map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(cap(u.name))}</b><small>${esc(u.k === 'mole' ? tradeOf(u) : UNITS[u.k].n)}</small></span>`, 'unit', { k: u.id, cls: 'li' })).join('')}`;
    if (b) h += `<h3>Building</h3>${bRow(b)}`;
    if (zs.length) h += `<h3>Areas</h3>${zs.map(zRow).join('')}`;
    if (its.length) h += `<h3>Goods</h3>${its.slice(0, 40).map(iRow).join('')}`;
    return h + searching(G, i);
  }, { live: 1 });
}
const seeking = G => !!G.riddle && !G.riddle.done;
function searching(G, i) { // an open riddle lets the player search any tile
  if (!seeking(G) || (G.tile[i] === T.AIR && !G.bAt[i])) return '';
  const here = G.riddle.mark === i;
  return `<h3>The old riddle</h3><p class="dim">${esc(pacesFrom(G, i))}.</p><div class="row">${here ? btn('Rub out the search mark', 'tunmark') : btn('Search here', 'tsearch', { k: i })}</div>`;
}
function marked(G, i) {
  const d = G.desig.get(i);
  if (!d) return '';
  const who = d.w && G.unitById.get(d.w);
  return `<h3>Marked</h3><p>This tile is ${DES[d.t]}. ${who ? `${esc(who.name)} is on the way.` : 'Nobody has taken the work yet.'}</p><div class="row">${btn('Rub out this mark', 'unmark', { k: i })}</div>`;
}
const DES = { dig: 'to be dug out', stair: 'for a climbing shaft', ramp: 'for a ramp', pit: 'for a pit', chop: 'to be felled', pick: 'to be gathered', smooth: 'to be smoothed', engrave: 'to be engraved', unmake: 'to be taken down' };
export const bRow = b => btn(`${pic(`b:${b.type}`)}<span class="grow"><b>${esc(BUILD[b.type].n)}</b><small>${esc(bState(b))}</small></span>`, 'bld', { k: b.id, cls: 'li' });
export const zName = z => z.n || ZONES[z.type].n;
export const zRow = z => btn(`<i class="dot" style="background:rgb(${ZONES[z.type].c})"></i><span class="grow"><b>${esc(zName(z))}</b><small>${z.tiles.length} tiles, level ${lev(z.tiles[0])}</small></span>`, 'zone', { k: z.id, cls: 'li' });
export const lev = i => { const n = Z(i) - 23; return n > 0 ? `+${n}` : `${n}`; };
const flagsOf = it => [it.forbid && 'forbidden', it.mark && 'to be dumped', it.melt && 'to be melted', it.res && it.i >= 0 && 'in use soon'].filter(Boolean).join(', ');
export const iRow = it => btn(`${itemPic(it)}<span class="grow"><b>${esc(cap(itemName(it)))}</b><small>${esc(flagsOf(it)) || `worth ${num(itemValue(it))}`}</small></span>`, 'item', { k: it.id, cls: 'li' });

// ---------- one thing ----------
export function itemSheet(id) {
  const G = G_(), it = G.items.get(+id);
  if (!it) { toast('That is gone.'); return; }
  sheet(cap(itemName(it)), () => {
    if (!G.items.has(it.id)) return '<p>It is gone.</p>';
    const d = ITEMS[it.t], m = MATS[it.m], own = it.held && (G.unitById.get(it.held) || G.buildings.get(it.held)), book = it.t === 'book' && G.world.books.find(k => k.n === it.title);
    const rel = it.rid !== undefined && G.world.relics[it.rid], text = it.desc || (book && `A ${book.kind} on ${book.topic}.`) || (it.dish && `A helping of ${it.dish}.`);
    const act = it.i >= 0 && !own;
    return `<div class="who">${itemPic(it)}<div class="grow">${it.panel ? pic(`t:item:${it.id}`, 'pan') : ''}${text ? `<p>${esc(text)}</p>` : ''}${kv([['Kind', CATS[d.cat]], !d.nomat && m && m.id && ['Made of', esc(m.n)], it.q && ['Quality', QUAL[it.q]], ['Value', num(itemValue(it))], it.by && ['Made by', esc(it.by)], it.worn && ['Wear', it.worn > 2 ? 'in tatters' : 'a little worn'], own && ['Held by', esc(own.name || BUILD[own.type].n)], flagsOf(it) && ['Marked', flagsOf(it)]])}</div></div>
    <div class="row wrap gap">${act ? btn('Show on map', 'goto', { k: it.i }) : ''}${act ? btn(it.forbid ? 'Allow use' : 'Forbid', 'iforbid', { k: it.id }) : ''}${act ? btn(it.mark ? 'Do not dump' : 'Dump', 'idump', { k: it.id }) : ''}${act && m && m.k === 'metal' && it.t !== 'bar' ? btn(it.melt ? 'Do not melt' : 'Melt down', 'imelt', { k: it.id }) : ''}${rel ? btn('In legends', 'openref', { k: `a${it.rid}` }) : ''}</div>`;
  }, { live: 1 });
}

// ---------- buildings ----------
function bState(b) {
  if (b.undo) return 'to be taken down';
  if (!b.built) return b.lack ? `waits for ${needWord([b.lack])}` : 'waits for a builder';
  if (b.type === 'door' || b.type === 'hatch') return b.locked ? 'locked' : 'unlocked';
  if (b.type === 'gate' || b.type === 'portcullis') return b.open ? 'open' : 'closed';
  if (b.type === 'drawbridge') return b.up ? 'raised' : 'lowered';
  if (b.sprung) return 'sprung, needs resetting';
  if (b.type === 'bed') { const u = folk(app.G).find(q => q.bed === b.id); return u ? `${u.name}’s bed` : 'free'; }
  if (b.who) return b.type === 'slab' ? `in memory of ${b.who}` : `${b.who} rests here`;
  if (BUILD[b.type].shop) return b.orders.length ? `${b.orders.length} order${b.orders.length > 1 ? 's' : ''}` : 'no orders';
  return 'ready';
}
export function buildingSheet(id) {
  const b = B_(id), G = G_();
  if (!b) { toast('That building is gone.'); return; }
  const Bd = BUILD[b.type];
  V.mark = { i: mid(b), t: performance.now() + 900 };
  sheet(Bd.n, () => {
    if (!G.buildings.has(b.id)) return '<p>It is gone.</p>';
    let h = `<div class="who">${pic(`b:${b.type}`, 'big')}<div class="grow"><p>${esc(Bd.d)}</p><p class="dim">${esc(cap(bState(b)))}${b.hot ? ', heated by the emberflow' : ''}</p></div></div>`;
    if (b.built && !b.undo) h += Bd.shop ? shopBody(G, b) : partBody(G, b);
    h += `<div class="row wrap gap">${btn('What lies here', 'tile', { k: b.tiles[0] })}${workLink(b)}${!b.built ? btn('Cancel building', 'bcancel', { k: b.id, cls: 'bad' }) : undoBtn(b)}</div>`;
    return h;
  }, { live: 1, tall: Bd.shop && b.built });
}
const undoBtn = b => (BUILD[b.type].old ? '' : btn(b.undo ? 'Keep it after all' : 'Take it down', 'bundo', { k: b.id, cls: 'bad' }));
const MODE = { n: o => `make ${o.n}`, keep: o => `keep ${o.n} in store`, inf: () => 'for ever' };
export const lackWord = l => needWord([l]).replace(/^an? /, '');
function shopBody(G, b) {
  const who = b.w && G.unitById.get(b.w), j = who && who.job, hum = b.hum && G.unitById.get(b.hum), master = b.master && G.unitById.get(b.master);
  let h = '';
  if (hum) h += `<p class="gold">${esc(hum.name)} has claimed this workshop and hears the Hum.${hum.hum && hum.hum.needs ? ` They want: ${esc(hum.hum.needs.map(n => needWord(Array.isArray(n) ? n : [n])).join(', '))}.` : ''}</p>`;
  if (who && j && j.r) h += `<p>${esc(who.name)} is making: ${esc(RECIPES[j.r].n.toLowerCase())}.</p>`;
  h += '<h3>Orders</h3>';
  h += b.orders.map((o, k) => {
    const r = RECIPES[o.r], bad = o.lack ? `<small class="ill">Needs ${esc(lackWord(o.lack))}</small>` : '';
    return `<div class="li"><span class="grow"><b>${esc(r.n)}</b><small>${o.from ? 'from the steward' : MODE[o.mode](o)}${o.mat ? `, from ${esc(o.mat)}` : ''}${o.pause ? ', paused' : ''}</small>${bad}</span>${btn(ic('dots'), 'oedit', { k: b.id, o: o.id, aria: 'Change order' })}${btn(ic('rise'), 'oup', { k: b.id, o: o.id, off: !k, aria: 'Move up' })}${btn(ic('close'), 'odel', { k: b.id, o: o.id, aria: 'Remove order' })}</div>`;
  }).join('') || '<p class="dim">Nothing ordered. Add something below.</p>';
  h += `<h3>Add an order</h3><div class="grid">${recipesFor(b.type).map(r => { const id = ridOf(r), [ok, txt] = haveFor(G, b, r); return btn(`<b>${esc(r.n)}</b><small class="${ok ? '' : 'ill'}">${esc(txt)}</small>`, 'oadd', { k: b.id, r: id, cls: 'card' }); }).join('')}</div>`;
  h += `<div class="row wrap gap">${btn(master ? `Only ${esc(master.name)} works here` : 'Anyone may work here', 'omaster', { k: b.id })}</div>`;
  return h;
}
const RID = new Map(Object.entries(RECIPES).map(([k, r]) => [r, k]));
export const ridOf = r => RID.get(r);
function haveFor(G, b, r) { // can this be made right now?
  const need = b.hot ? r.need.filter(n => n[0] !== 'fuel') : r.need;
  if (!need.length) return [true, SKILLS[r.lab]];
  const miss = need.find(n => { for (const t of KINDS[n[0]] ? KINDS[n[0]][0] : [n[0]]) for (const it of ofType(G, t)) if (free(it) && matches(n, it)) return false; return true; });
  return miss ? [false, `No ${lackWord(miss[1] || miss[0])}`] : [true, SKILLS[r.lab]];
}
// Which materials may the player pin an order to?
const PIN = ['metal', 'boulder', 'log', 'gem', 'cloth', 'brewable', 'ore'];
export function matsFor(G, r) {
  const n = r.need.find(q => PIN.includes(q[0]) && !q[1]), c = {};
  if (!n) return [];
  for (const t of KINDS[n[0]] ? KINDS[n[0]][0] : [n[0]]) for (const it of ofType(G, t)) if (matches(n, it)) { const m = MATS[it.m], k = n[0] === 'ore' ? m.bar : m.n; c[k] = (c[k] || 0) + it.n; }
  return Object.entries(c).sort((a, b) => b[1] - a[1]);
}
function orderSheet(bid, oid) {
  const G = G_(), b = B_(bid), o = b && b.orders.find(q => q.id === +oid);
  if (!o) { buildingSheet(bid); return; }
  const r = RECIPES[o.r];
  sheet(r.n, () => orderForm(G, o, r, 'o', { k: bid, b: bid, o: oid }), { back: 'bld', backData: { k: bid } });
}
export function orderForm(G, o, r, p, d) {
  const mats = matsFor(G, r);
  return `<h3>How many</h3>${chips([['n', 'A set number'], ['keep', 'Keep in store'], ['inf', 'For ever']].filter(m => p === 'o' || m[0] !== 'inf'), `${p}mode`, o.mode, d)}
  ${o.mode === 'inf' ? '' : `<div class="row gap">${[-10, -1].map(n => btn(`${n}`, `${p}num`, { ...d, n })).join('')}<b class="n">${o.n}</b>${[1, 10].map(n => btn(`+${n}`, `${p}num`, { ...d, n })).join('')}</div>`}
  ${mats.length ? `<h3>Made from</h3>${chips([['', 'Anything'], ...mats.map(([n, c]) => [n, `${esc(n)} (${num(c)})`])], `${p}mat`, o.mat || '', d)}` : ''}
  <h3>Needs</h3><p>${esc(r.need.map(n => (n[1] ? n[1] : needWord(n))).join(', ') || 'nothing')}. Work for: ${SKILLS[r.lab].toLowerCase()}.</p>${p === 'o' ? btn(o.pause ? 'Start again' : 'Pause this order', 'opause', d) : ''}`;
}
const partBody = (G, b) => (PART[b.type] ? PART[b.type](G, b) : common(G, b));
function common(G, b) {
  const v = roomValue(G, b.tiles[0]), used = b.used && b.used[0];
  return kv([used && ['Made from', esc(itemName({ ...used, n: 1, i: -1 }))], b.v && ['Value', num(b.v)], !(G.flag[b.tiles[0]] & F.OUTSIDE) && BUILD[b.type].grp === 'Furniture' && ['Room', `${roomWord(v)} (${num(v)})`]]);
}
const chan = b => `<h3>Channel</h3><div class="row wrap">${CHANNELS.map((c, k) => `<button data-a="bchan" data-k="${b.id}" data-c="${k}" class="sw ${b.ch === k ? 'on' : ''}" style="background:${c}" aria-label="Channel ${k + 1}"></button>`).join('')}</div>`;
const linked = (G, b) => [...G.buildings.values()].filter(o => o !== b && o.ch === b.ch && o.built && ['gate', 'portcullis', 'drawbridge', 'spikes', 'cog'].includes(o.type));
const links = (G, b) => { const l = linked(G, b); return `<p class="dim">${l.length ? `Works: ${l.map(o => BUILD[o.type].n.toLowerCase()).join(', ')}.` : 'Nothing else is on this channel yet.'}</p>`; };
const power = (G, b) => kv([['Power', b.net ? `${b.net[0]} made, ${b.net[1]} needed` : 'not joined'], ['Turning', b.on ? 'yes' : 'no', b.on ? 'good' : 'ill']]);
const lock = (G, b) => common(G, b) + btn(b.locked ? 'Unlock' : 'Lock', 'block', { k: b.id });
const crypt = (G, b) => (b.who ? `<p>${esc(b.who)} lies here.</p>` : '<p>Empty. Haulers will bring the next who falls.</p>') + common(G, b);
const PART = {
  door: lock, hatch: lock, coffin: crypt,
  bell: (G, b) => `<div class="row wrap gap">${btn(b.pull ? 'Somebody is on the way' : 'Ring the bell', 'bring', { k: b.id, cls: 'pri', off: b.pull })}${btn(b.still ? 'Kept still' : 'Rings by itself', 'bstill', { k: b.id, cls: b.still ? '' : 'on' })}${btn('Oath-friends', 'toath')}</div><p class="dim">${b.still ? 'It rings only when you ask.' : 'It rings for raids, for feasts and for the dead.'} If foes are here, it calls your sworn friends.</p>${common(G, b)}`,
  tapestry: (G, b) => `<p>${(b.panels || []).length} of ${ROOM} panels hang here.</p>${panelRows(b)}<div class="row wrap gap">${btn('Order a panel', 'ttap', { cls: 'pri' })}</div>${common(G, b)}`,
  waystone: (G, b) => oldStone(G, b, 'stone', 0, 'Scrape off the moss', 'The moss is gone. The verse is under More, then The old riddle.'),
  cairn: (G, b) => oldStone(G, b, 'tomb', 2, 'Open the tomb', 'The tomb is open and empty.'),
  gate: (G, b) => chan(b), portcullis: (G, b) => `<p class="dim">Set a lever to the same channel to drop it or raise it.</p>${chan(b)}`, banner: (G, b) => chan(b).replace('Channel', 'Colour') + common(G, b), drawbridge: (G, b) => chan(b), spikes: (G, b) => chan(b),
  lever: (G, b) => btn(b.pull ? 'Waiting for somebody to pull it' : 'Pull the lever', 'bpull', { k: b.id, cls: 'pri', off: b.pull }) + chan(b) + links(G, b),
  plate: (G, b) => btn(b.all ? 'Set off by anyone' : 'Set off by foes only', 'bplate', { k: b.id }) + chan(b) + links(G, b),
  cog: (G, b) => power(G, b) + chan(b), axle: power, waterwheel: power, windmill: power, millstone: power,
  pump: (G, b) => power(G, b) + btn(b.crank ? 'Stop pumping by paw' : 'Pump by paw', 'bcrank', { k: b.id, cls: b.crank ? 'on' : '' }) + (b.crank ? '<p class="dim">Somebody needs the Pumping labour.</p>' : ''),
  stop: (G, b) => `<h3>This stop</h3>${chips([['load', 'Loads the cart'], ['drop', 'Unloads the cart']], 'bstop', b.role || 'drop', { b: b.id })}${b.role === 'load' ? `<p class="${b.ok ? 'good' : 'ill'}">${b.ok ? 'The track is complete.' : 'It needs a cart, and a track to an unloading stop on the same channel.'}</p>` : ''}${chan(b)}`,
  bed: (G, b) => { const u = folk(G).find(q => q.bed === b.id); return common(G, b) + btn(u ? `Belongs to ${esc(u.name)}` : 'Give it to somebody', 'bowner', { k: b.id }); },
  well: (G, b) => `<p class="${b.dry ? 'ill' : 'good'}">${b.dry ? 'Dry. It needs a pit below that reaches water.' : 'There is water below.'}</p>`,
  slab: (G, b) => (b.who ? `<p>In memory of ${esc(b.who)}.</p>` : `<p>Blank.</p>${unrested(G).slice(0, 20).map(d => btn(`Carve the name of ${esc(d.n)}`, 'bslab', { k: b.id, d: d.id, cls: 'li' })).join('') || '<p class="dim">Nobody needs a memorial.</p>'}`),
  pedestal: (G, b) => { const it = b.show && G.items.get(b.show), w = b.want && G.items.get(b.want); return (it ? iRow(it) + btn('Take it off show', 'bunshow', { k: b.id }) : '') + (w ? `<p class="dim">${esc(cap(itemName(w)))} is on its way.</p>` : btn('Choose something to show', 'bshow', { k: b.id })) + common(G, b); },
  bookcase: (G, b) => ((b.books || []).map(id => G.items.get(id)).filter(Boolean).map(iRow).join('') || '<p class="dim">No books yet. Scholars fill blank books in a library.</p>') + common(G, b),
  cage: (G, b) => {
    const u = b.holds && G.held.find(q => q.id === b.holds);
    if (!u) return '<p>Empty. A cage trap can fill it.</p>';
    const d = UNITS[u.k], can = (d.tame || d.wild) && !u.tamed;
    return `<div class="who">${pic(`u:${u.id}`)}<p class="grow">It holds ${esc(u.name)}.</p></div><div class="row wrap gap">${can ? btn(b.tame ? 'A trainer will come' : 'Tame it', 'btame', { k: b.id, cls: b.tame ? 'on' : '' }) : ''}${btn('Let it go', 'bfree', { k: b.id, cls: 'bad' })}</div>`;
  },
};
function oldStone(G, b, place, step, act, after) {
  const r = G.riddle;
  if (!r || r[place] !== b.tiles[0]) return '<p class="dim">Its secret was found long ago.</p>';
  if (r.done || r.step > step) return `<p>${after}</p>`;
  return `<p>${place === 'stone' ? 'Thick moss hides most of it. There are letters under the moss.' : 'A sealed lid, with a sword cut into the stone.'}</p>${r.mark === b.tiles[0] ? '<p class="gold">Somebody will come soon.</p>' : btn(act, 'tsearch', { k: b.tiles[0], cls: 'pri' })}`;
}
const engine = (G, b) => `<p class="dim">Somebody needs the Siege engines labour. It fires when foes are in line.</p>${common(G, b)}`;
PART.ballista = engine; PART.catapult = engine;

// ---------- areas ----------
export function zoneSheet(id) {
  const z = Z_(id), G = G_();
  if (!z) { toast('That area is gone.'); return; }
  V.zone = z.id;
  sheet(zName(z), () => {
    if (!Z_(z.id)) return '<p>It is gone.</p>';
    const room = roomValue(G, z.tiles[0]);
    return `<p>${ZONES[z.type].d}</p>${ZB[z.type] ? ZB[z.type](G, z) : ''}${['hall', 'tavern', 'temple', 'library', 'museum', 'guild', 'hospital', 'barracks'].includes(z.type) ? kv([['Room', `${roomWord(room)} (${num(room)})`]]) : ''}
    <div class="row wrap gap">${btn('Show on map', 'goto', { k: z.tiles[0] })}${btn('Make it larger', 'zgrow', { k: z.id })}${btn('Remove', 'zdel', { k: z.id, cls: 'bad' })}</div>`;
  }, { live: 1 });
}
const ZB = {
  stock: (G, z) => { let n = 0; for (const i of z.tiles) n += (G.itemsAt.get(i) || []).length; return `<p class="dim">${n} things on ${z.tiles.length} tiles.</p><h3>Takes</h3><div class="chips">${Object.entries(CATS).map(([c, t]) => btn(t, 'zcat', { k: z.id, c, cls: z.cats[c] ? 'on' : '' })).join('')}</div><div class="row gap">${btn('Everything', 'zcats', { k: z.id, v: 1 })}${btn('Nothing', 'zcats', { k: z.id, v: 0 })}</div><h3>Only goods that are at least</h3>${chips([[0, 'Any'], ...QUAL.slice(1).map((q, k) => [k + 1, cap(q)])], 'zqual', z.minQ || 0, { z: z.id })}<div class="row gap">${btn(z.prio ? 'Filled first' : 'Filled in turn', 'zprio', { k: z.id, cls: z.prio ? 'on' : '' })}</div>`; },
  farm: (G, z) => {
    const c = cropsFor(G, z), under = !(G.flag[z.tiles[0]] & F.OUTSIDE), plan = z.plan || [0, 1, 2, 3].map(() => z.crop), f = z.tiles.map(i => G.farm.get(i)).filter(Boolean);
    const seeds = k => { let n = 0; for (const it of ofType(G, 'seed')) if (MATS[it.m].n === k) n += it.n; return n; };
    return `<p class="dim">${under ? 'Dark soil, for cave crops.' : 'Open soil, for sun crops.'} ${f.filter(q => q.crop && !q.ripe).length} growing, ${f.filter(q => q.ripe).length} ripe.${z.lack && G.tick - z.lack < TPD ? ' <span class="ill">There are no seeds for this crop.</span>' : ''}</p>${SEASONS.map((s, k) => `<h3>${s}${k === season(G) ? ' (now)' : ''}</h3>${chips([['', 'Rest'], ...c.filter(q => CROPS[q].seasons.includes(k)).map(q => [q, `${q} (${seeds(q)})`])], 'zcrop', plan[k] || '', { z: z.id, s: k })}`).join('')}`;
  },
  temple: (G, z) => `<h3>Sacred to</h3>${chips([['', 'Every god'], ...G.world.gods.filter(g => !g.dead && folk(G).some(u => u.god === g.id)).map(g => [g.id, esc(g.n)])], 'zgod', z.god ?? '', { z: z.id })}`,
  pasture: (G, z) => { const l = G.units.filter(u => u.tamed && !u.gone); return `<h3>Beasts</h3>${l.map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(cap(u.name))}</b><small>${penWord(G, u, z)}</small></span>${u.pen === z.id ? ic('check') : ''}`, 'zpen', { k: u.id, z: z.id, cls: 'li' })).join('') || '<p class="dim">You own no beasts.</p>'}<div class="row gap">${btn('Send every grazer here', 'zherd', { k: z.id })}</div>`; },
  burrow: (G, z) => `<h3>Who must stay inside</h3>${folk(G).map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(u.name)}</b><small>${esc(tradeOf(u))}</small></span>${u.ward === z.id ? ic('check') : ''}`, 'zward', { k: u.id, z: z.id, cls: 'li' })).join('')}`,
};
const penWord = (G, u, z) => { if (u.pen === z.id) return 'lives here'; return u.pen ? 'in another pasture' : 'roams free'; };

// ---------- actions ----------
const onB = fn => d => { const b = B_(d.k); if (b) fn(b, d, G_()); redraw(); };
const onO = fn => d => { const b = B_(d.k), o = b && b.orders.find(q => q.id === +d.o); if (o) fn(o, d, b); redraw(); };
const onZ = fn => d => { const z = Z_(d.z || d.k); if (z) fn(z, d, G_()); redraw(); };
const flip = (o, k) => { o[k] = o[k] ? 0 : 1; };
const onI = fn => d => { const it = G_().items.get(+d.k); if (it) fn(it); redraw(); };
export const stepN = (n, by) => (n === 1 && by === 10 ? 10 : Math.max(1, Math.min(500, n + by)));
function chooser(title, list, act, extra, back) { sheet(title, () => list.map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(u.name)}</b><small>${esc(tradeOf(u))}</small></span>`, act, { ...extra, u: u.id, cls: 'li' })).join(''), { tall: 1, back: back[0], backData: back[1] }); }
on({
  tile: d => tileSheet(+d.k), unmark: d => { const i = +d.k, G = G_(); designate(G, 'cancel', { x0: X(i), y0: Y(i), x1: X(i), y1: Y(i) }, Z(i)); leaveOut(G, i); if (G.seen[i]) redraw(); else hideSheet(); }, bld: d => buildingSheet(+d.k), zone: d => zoneSheet(+d.k), item: d => itemSheet(+d.k), goto: d => { hideSheet(); app.goto(+d.k); },
  iforbid: onI(it => flip(it, 'forbid')), idump: onI(it => { it.mark = it.mark ? 0 : 'dump'; it.forbid = 0; }), imelt: onI(it => flip(it, 'melt')),
  bcancel: d => { const b = B_(d.k); hideSheet(); if (b && !b.built) { leaveOut(G_(), b.tiles[0]); if (G_().buildings.has(b.id)) removeBuilding(G_(), b, false); } },
  bundo: onB(b => { b.undo = !b.undo; b.w = 0; if (b.undo) leaveOut(G_(), b.tiles[0], true); }),
  block: onB((b, d, G) => { b.locked = !b.locked; for (const i of b.tiles) { refreshWalk(G, i); wake(G, i); } G.compDirty = true; }),
  bpull: onB(b => { b.pull = true; }), bring: onB((b, d, G) => { b.pull = true; b.why = G.raid ? 'danger' : 'joy'; }), bstill: onB(b => flip(b, 'still')), bchan: d => { const b = B_(d.k); if (b) b.ch = +d.c; redraw(); }, bplate: onB(b => flip(b, 'all')), bcrank: onB(b => flip(b, 'crank')),
  bstop: d => { const b = B_(d.b); b.role = d.k; redraw(); },
  btame: onB(b => flip(b, 'tame')), bfree: onB((b, d, G) => { freeCage(G, b); hideSheet(); }),
  bslab: d => { honour(G_(), B_(d.k), G_().dead.find(q => q.id === +d.d)); redraw(); }, bunshow: onB((b, d, G) => unshow(G, b)),
  bshow: d => { const G = G_(), l = [...G.items.values()].filter(it => free(it) && ['goods', 'gems', 'gear', 'dress', 'furn'].includes(ITEMS[it.t].cat)).sort((a, b) => itemValue(b) - itemValue(a)).slice(0, 40); sheet('Show off', () => l.map(it => btn(`${itemPic(it)}<span class="grow"><b>${esc(cap(itemName(it)))}</b><small>worth ${num(itemValue(it))}</small></span>`, 'bwant', { k: d.k, it: it.id, cls: 'li' })).join('') || '<p>There is nothing worth showing yet.</p>', { tall: 1, back: 'bld', backData: { k: d.k } }); },
  bwant: d => { B_(d.k).want = +d.it; buildingSheet(+d.k); },
  bowner: d => chooser('Whose bed is this?', folk(G_()), 'bgive', { k: d.k }, ['bld', { k: d.k }]),
  bgive: d => { const G = G_(); for (const u of folk(G)) if (u.bed === +d.k) u.bed = 0; const u = G.unitById.get(+d.u); if (u) u.bed = +d.k; buildingSheet(+d.k); },
  oadd: d => { const b = B_(d.k), r = d.r; const o = b.orders.find(q => q.r === r && q.mode === 'n' && !q.mat && !q.from); if (o) o.n++; else addOrder(G_(), b, r, 'n', 1); redraw(); },
  odel: onO((o, d, b) => { b.orders.splice(b.orders.indexOf(o), 1); }), oup: onO((o, d, b) => { const k = b.orders.indexOf(o); if (k > 0) { b.orders.splice(k, 1); b.orders.splice(k - 1, 0, o); } }), oedit: d => orderSheet(+d.k, +d.o),
  omode: d => { const b = B_(d.b), o = b.orders.find(q => q.id === +d.o); if (o) o.mode = d.k; redraw(); }, onum: onO((o, d) => { o.n = stepN(o.n, +d.n); o.wait = 0; }), omat: d => { const b = B_(d.b), o = b.orders.find(q => q.id === +d.o); if (o) { o.mat = d.k || null; o.wait = 0; } redraw(); }, opause: onO(o => { o.pause = !o.pause; }),
  omaster: d => { const b = B_(d.k), lab = recipesFor(b.type)[0].lab; if (b.master) { b.master = 0; redraw(); return; } chooser('Who may work here?', folk(G_()).filter(u => !u.child).sort((a, q) => skill(q, lab) - skill(a, lab)), 'omast', { k: d.k }, ['bld', { k: d.k }]); },
  omast: d => { B_(d.k).master = +d.u; buildingSheet(+d.k); },
  zcat: onZ((z, d) => { flip(z.cats, d.c); }), zcats: onZ((z, d) => { for (const c in CATS) z.cats[c] = +d.v; }), zqual: onZ((z, d) => { z.minQ = +d.k; }), zprio: onZ(z => flip(z, 'prio')),
  zcrop: onZ((z, d, G) => { z.plan = z.plan || [0, 1, 2, 3].map(() => z.crop); z.plan[+d.s] = d.k || null; for (const i of z.tiles) { const f = G.farm.get(i); if (f) f.wait = 0; } }),
  zgod: onZ((z, d) => { if (d.k === '') delete z.god; else z.god = +d.k; }),
  zpen: d => { const u = G_().unitById.get(+d.k); if (u) { u.pen = u.pen === +d.z ? 0 : +d.z; u.penWait = 0; } redraw(); }, zherd: d => { for (const u of G_().units) if (u.tamed && UNITS[u.k].graze) { u.pen = +d.k; u.penWait = 0; } redraw(); },
  zward: d => { const u = G_().unitById.get(+d.k); if (u) u.ward = u.ward === +d.z ? 0 : +d.z; redraw(); },
  zgrow: d => { const z = Z_(d.k); if (!z) return; app.goto(z.tiles[0]); app.setTool({ k: 'zone', type: z.type, into: z.id, fixed: 1, pre: 'mixed' }); V.zone = z.id; },
  zdel: d => { const z = Z_(d.k); hideSheet(); if (z) delZone(G_(), z); },
  zonelist: () => sheet('Your areas', () => G_().zones.map(zRow).join('') || '<p class="dim">You have marked no areas.</p>', { tall: 1, live: 1 }),
});
