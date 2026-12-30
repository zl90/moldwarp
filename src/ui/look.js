// Looking at the map: tiles, goods, buildings, workshops and zones.
import { L, T, F, MATS, ITEMS, UNITS, BUILD, ZONES, CATS, CHANNELS, RECIPES, CROPS, SEASONS, QUAL, SKILLS, TPD, itemName, itemValue } from '../data.js';
import { itemsOn, folk, ofType, free, season, X, Y, Z } from '../sim/core.js';
import { roomValue, roomWord, recipesFor, unrested, mid } from '../sim/build.js';
import { cropsFor } from '../sim/zones.js';
import { spots } from '../sim/jobs.js';
import { LANTERNS, restersOf, guardsOf, whyAsleep } from '../sim/crypt.js';
import { levelOf } from '../data/skills.js';
import { RARITY } from '../sim/spoils.js';
import { skill, tradeOf } from '../sim/units.js';
import { KINDS, matches } from '../sim/match.js';
import { sink } from '../render/cell.js';
import { esc, cap, btn, chips, kv, sheet, on, redraw, hideSheet, toast } from './dom.js';
import { app, V, num } from './state.js';
import { pic, itemPic } from './icons.js';
import { ic } from './glyphs.js';
import { needList, needWord } from './hud.js';
import { unitSheet } from './unit.js';
import { panelRows, pacesFrom } from './tales.js';
import { pending } from '../sim/works.js';
import { act } from './act.js';
import { workLink, plannedHere } from './plans.js';
import { ROOM } from '../sim/tapestry.js';

const G_ = () => app.G;
const coins = v => `${num(v)} acorn${v === 1 ? '' : 's'}`;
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
const GROUND = { [T.AIR]: 'Open air', [T.WALL]: 'Solid ground', [T.FLOOR]: 'Floor', [T.RAMP]: 'Ramp', [T.STAIR]: 'Stairs', [T.TREE]: 'Tree', [T.SHRUB]: 'Wild plant', [T.EMBER]: 'Lava', [T.FUNGUS]: 'Giant fungus', [T.FORT]: 'Battlement' };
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
  if (f & F.WEB) bits.push('covered in webs');
  if (f & F.AQUIFER) bits.push('water seeps out');
  if (f & F.ICE) bits.push('frozen over');
  return bits.join(', ');
}
export function tileSheet(i) {
  V.mark = { i, t: performance.now() + 900 };
  sheet(`Tile ${X(i)}, ${Y(i)}`, () => {
    const G = G_();
    if (!G.seen[i]) return `<p>Nobody has seen this place yet. Dig closer to find out what is here.</p>${marked(G, i)}${plannedHere(G, i)}${searching(G, i)}`;
    const us = G.units.filter(u => !u.gone && u.i === i), its = itemsOn(G, i), b = B_(G.bAt[i]), zs = G.zones.filter(z => G.zset.get(z.id).has(i)), d = G.desig.get(i), en = G.engr.get(i);
    let h = kv([[groundName(G, i), esc(groundText(G, i)) || 'empty'], G.water[i] && ['Water', `${G.water[i]} of 7 (7 is full)`], G.mag[i] && ['Lava', `${G.mag[i]} of 7 (7 is full)`, 'ill'], ['Above', G.flag[i] & F.OUTSIDE ? 'open sky' : 'rock or a roof']]) + (d ? marked(G, i) : '') + plannedHere(G, i);
    if (en) h += `<p>${esc(en)}</p>`;
    if (us.length) h += `<h3>Who is here</h3>${us.map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(cap(u.name))}</b><small>${esc(u.k === 'mole' ? tradeOf(u) : UNITS[u.k].n)}</small></span>`, 'unit', { k: u.id, cls: 'li' })).join('')}`;
    if (b) h += `<h3>Building</h3>${bRow(b)}`;
    if (zs.length) h += `<h3>Zones</h3>${zs.map(zRow).join('')}`;
    if (its.length) h += `<h3>Goods</h3>${its.slice(0, 40).map(iRow).join('')}`;
    return h + searching(G, i);
  }, { live: 1 });
}
const seeking = G => !!G.riddle && !G.riddle.done;
function searching(G, i) { // an open riddle lets the player search any tile
  if (!seeking(G) || (G.tile[i] === T.AIR && !G.bAt[i])) return '';
  const here = G.riddle.mark === i;
  return `<h3>The old riddle</h3><p class="dim">${esc(pacesFrom(G, i))}.</p><div class="row">${here ? btn('Stop the search here', 'tunmark') : btn('Search here', 'tsearch', { k: i })}</div>`;
}
const inReach = (G, i, d) => { const at = new Set(folk(G).map(u => G.comp[u.i])); return spots(G, i, d.t).some(j => at.has(G.comp[j])); };
function marked(G, i) {
  const d = G.desig.get(i);
  if (!d) return '';
  const who = d.w && G.unitById.get(d.w);
  let now = 'Nobody has started yet.';
  if (who) now = `${esc(who.name)} is on the way.`; else if (!inReach(G, i, d)) now = 'Nobody can reach it yet. Dig a way to it, or dig stairs to this level.';
  return `<h3>Marked for work</h3><p>This tile is marked ${DES[d.t]}. ${now}</p><div class="row">${btn('Erase this mark', 'unmark', { k: i })}</div>`;
}
const DES = { dig: 'for digging', stair: 'for stairs', ramp: 'for a ramp', pit: 'for a pit', chop: 'for chopping', pick: 'for gathering', smooth: 'for smoothing', engrave: 'for engraving, which carves a picture in the stone', unmake: 'to be demolished' };
export const bRow = b => btn(`${pic(`b:${b.type}`)}<span class="grow"><b>${esc(BUILD[b.type].n)}</b><small>${esc(bState(b))}</small></span>`, 'bld', { k: b.id, cls: 'li' });
export const zName = z => z.n || ZONES[z.type].n;
export const zRow = z => btn(`<i class="dot" style="background:rgb(${ZONES[z.type].c})"></i><span class="grow"><b>${esc(zName(z))}</b><small>${z.tiles.length} tiles, level ${lev(z.tiles[0])}</small></span>`, 'zone', { k: z.id, cls: 'li' });
export const lev = i => { const n = Z(i) - 23; return n > 0 ? `+${n}` : `${n}`; };
const DUMPED = { '-1': 'to be dumped first', 0: 'to be dumped', 1: 'to be dumped later' };
const flagsOf = it => [it.forbid && 'forbidden', it.mark && DUMPED[it.dp || 0], it.melt && 'to be melted', it.res && it.i >= 0 && 'about to be used'].filter(Boolean).join(', ');
const rarity = it => (it.rare > 1 ? `<b class="rare${it.rare}">${RARITY[it.rare]}</b>, ` : '');
export const iRow = it => btn(`${itemPic(it)}<span class="grow"><b>${esc(cap(itemName(it)))}</b><small>${rarity(it)}${esc(flagsOf(it)) || `worth ${coins(itemValue(it))}`}</small></span>`, 'item', { k: it.id, cls: 'li' });

// ---------- one thing ----------
export function itemSheet(id) {
  const now = G_().items.get(+id);
  if (!now) { toast('This item is gone.'); return; }
  sheet(cap(itemName(now)), () => {
    const G = G_(), it = G.items.get(+id);
    if (!it) return '<p>This item is gone.</p>';
    const d = ITEMS[it.t], m = MATS[it.m], own = it.held && (G.unitById.get(it.held) || G.buildings.get(it.held)), book = it.t === 'book' && G.world.books.find(k => k.n === it.title);
    const rel = it.rid !== undefined && G.world.relics[it.rid], text = it.desc || (book && `A ${book.kind} on ${book.topic}.`) || (it.dish && `A helping of ${it.dish}.`);
    const act = it.i >= 0 && !own;
    return `<div class="who">${itemPic(it)}<div class="grow">${it.panel ? pic(`t:item:${it.id}`, 'pan') : ''}${text ? `<p>${esc(text)}</p>` : ''}${kv([['Kind', CATS[d.cat]], !d.nomat && m && m.id && ['Made of', esc(m.n)], it.rare && ['Rarity', RARITY[it.rare], `rare${it.rare}`], it.q && ['Quality', QUAL[it.q]], ['Value', coins(itemValue(it))], it.by && ['Made by', esc(it.by)], it.worn && ['Wear', it.worn > 2 ? 'falling apart' : 'a little worn'], own && ['Held by', esc(own.name || BUILD[own.type].n)], flagsOf(it) && ['Status', flagsOf(it)]])}</div></div>
    <div class="row wrap gap">${act ? btn('Show on map', 'goto', { k: it.i }) : ''}${act ? btn(it.forbid ? 'Allow' : 'Forbid', 'iforbid', { k: it.id }) : ''}${act ? btn(it.mark ? 'Do not dump' : 'Dump', 'idump', { k: it.id }) : ''}${act && m && m.k === 'metal' && it.t !== 'bar' ? btn(it.melt ? 'Do not melt' : 'Melt', 'imelt', { k: it.id }) : ''}${rel ? btn('Read its history', 'openref', { k: `a${it.rid}` }) : ''}</div>`;
  }, { live: 1 });
}

// ---------- buildings ----------
function bState(b) {
  if (b.undo) return 'marked to be demolished';
  if (!b.built) return b.lack ? `waits for ${needWord([b.lack])}` : 'waits for a builder';
  if (b.type === 'door' || b.type === 'hatch') return b.locked ? 'locked' : 'unlocked';
  if (b.type === 'gate' || b.type === 'portcullis') return b.open ? 'open' : 'closed';
  if (b.type === 'drawbridge') return b.up ? 'up, nobody can cross' : 'down, anyone can cross';
  if (b.sprung) return 'does not work until a mole resets it';
  if (b.type === 'bed') { const u = folk(app.G).find(q => q.bed === b.id); return u ? `${u.name}’s bed` : 'nobody sleeps here yet'; }
  if (b.who) return b.type === 'slab' ? `in memory of ${b.who}` : `${b.who} rests here`;
  if (BUILD[b.type].shop) return b.orders.length ? `${b.orders.length} order${b.orders.length > 1 ? 's' : ''}` : 'no orders';
  return 'ready';
}
export function buildingSheet(id) {
  const now = B_(id);
  if (!now) { toast('This building is gone.'); return; }
  const Bd = BUILD[now.type];
  V.mark = { i: mid(now), t: performance.now() + 900 };
  sheet(Bd.n, () => {
    const G = G_(), b = B_(id);
    if (!b) return '<p>This building is gone.</p>';
    let h = `<div class="who">${pic(`b:${b.type}`, 'big')}<div class="grow"><p>${esc(Bd.d)}</p><p class="dim">${esc(cap(bState(b)))}${b.hot ? ', heated by lava, so it needs no fuel' : ''}</p></div></div>`;
    if (b.built && !b.undo) h += Bd.shop ? shopBody(G, b) : partBody(G, b);
    h += `<div class="row wrap gap">${btn('See this tile', 'tile', { k: b.tiles[0] })}${workLink(b)}${!b.built ? btn('Cancel building', 'bcancel', { k: b.id, cls: 'bad' }) : undoBtn(b)}</div>`;
    return h;
  }, { live: 1, tall: Bd.shop && now.built });
}
const undoBtn = b => (BUILD[b.type].old ? '' : btn(b.undo ? 'Do not demolish' : 'Demolish', 'bundo', { k: b.id, cls: 'bad' }));
const MODE = { n: o => `make ${o.n}`, keep: o => `always keep ${o.n} in store`, inf: () => 'never stop' };
export const lackWord = l => needWord([l]).replace(/^an? /, '');
function shopBody(G, b) {
  const who = b.w && G.unitById.get(b.w), j = who && who.job, hum = b.hum && G.unitById.get(b.hum), master = b.master && G.unitById.get(b.master);
  let h = '';
  if (hum) h += `<p class="gold">${esc(hum.name)} had a great idea and wants to make a treasure in this workshop.${hum.hum && hum.hum.needs ? ` They need: ${esc(hum.hum.needs.map(n => needWord(Array.isArray(n) ? n : [n])).join(', '))}.` : ''}</p>`;
  if (who && j && j.r) h += `<p>${esc(who.name)} is working on: ${esc(RECIPES[j.r].n.toLowerCase().replace(/ \(.*/, ''))}.</p>`;
  h += '<h3>Orders</h3>';
  h += b.orders.map((o, k) => {
    const r = RECIPES[o.r], bad = o.lack ? `<small class="ill">Needs ${esc(needWord([o.lack]))}</small>` : '';
    return `<div class="li"><span class="grow"><b>${esc(r.n)}</b><small>${o.from ? 'from the Manager' : MODE[o.mode](o)}${o.mat ? `, using ${esc(o.mat)}` : ''}${o.pause ? ', paused' : ''}</small>${bad}</span>${btn(ic('dots'), 'oedit', { k: b.id, o: o.id, aria: 'Change order' })}${btn(ic('rise'), 'oup', { k: b.id, o: o.id, off: !k, aria: 'Move up' })}${btn(ic('close'), 'odel', { k: b.id, o: o.id, aria: 'Remove order' })}</div>`;
  }).join('') || '<p class="dim">No orders yet. Tap something below to have it made.</p>';
  h += `<h3>Add an order</h3><div class="grid">${recipesFor(b.type).map(r => { const id = ridOf(r), [ok, txt] = haveFor(G, b, r); return btn(`<b>${esc(r.n)}</b><small class="${ok ? '' : 'ill'}">${esc(txt)}</small>`, 'oadd', { k: b.id, r: id, cls: 'card' }); }).join('')}</div>`;
  h += `<div class="row wrap gap">${btn(master ? `Worker: only ${esc(master.name)}` : 'Worker: anyone', 'omaster', { k: b.id })}</div>`;
  return h;
}
const RID = new Map(Object.entries(RECIPES).map(([k, r]) => [r, k]));
export const ridOf = r => RID.get(r);
function haveFor(G, b, r) { // can this be made right now?
  const need = b.hot ? r.need.filter(n => n[0] !== 'fuel') : r.need;
  if (!need.length) return [true, `Job: ${SKILLS[r.lab].toLowerCase()}`];
  const miss = need.find(n => { for (const t of KINDS[n[0]] ? KINDS[n[0]][0] : [n[0]]) for (const it of ofType(G, t)) if (free(it) && matches(n, it)) return false; return true; });
  return miss ? [false, `No ${lackWord(miss[1] || miss[0])}`] : [true, `Job: ${SKILLS[r.lab].toLowerCase()}`];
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
  const find = () => { const b = B_(bid); return b && b.orders.find(q => q.id === +oid); };
  if (!find()) { buildingSheet(bid); return; }
  sheet(RECIPES[find().r].n, () => { const o = find(); return o ? orderForm(G_(), o, RECIPES[o.r], 'o', { k: bid, b: bid, o: oid }) : '<p>This order is finished.</p>'; }, { back: 'bld', backData: { k: bid } });
}
export function orderForm(G, o, r, p, d) {
  const mats = matsFor(G, r);
  return `<h3>How many</h3>${chips([['n', 'Make this many'], ['keep', 'Always keep this many'], ['inf', 'Never stop']].filter(m => p === 'o' || m[0] !== 'inf'), `${p}mode`, o.mode, d)}
  ${o.mode === 'inf' ? '' : `<div class="row gap">${[-10, -1].map(n => btn(`${n}`, `${p}num`, { ...d, n })).join('')}<b class="n">${o.n}</b>${[1, 10].map(n => btn(`+${n}`, `${p}num`, { ...d, n })).join('')}</div>`}
  ${mats.length ? `<h3>Made from</h3>${chips([['', 'Any material'], ...mats.map(([n, c]) => [n, `${esc(n)} (${num(c)})`])], `${p}mat`, o.mat || '', d)}` : ''}
  <h3>Needs</h3><p>${esc(cap(needList(r.need) || 'nothing'))}. A mole with this job makes it: ${SKILLS[r.lab].toLowerCase()}.</p>${p === 'o' ? btn(o.pause ? 'Resume this order' : 'Pause this order', 'opause', d) : ''}`;
}
const partBody = (G, b) => (PART[b.type] ? PART[b.type](G, b) : common(G, b));
function common(G, b) {
  const v = roomValue(G, b.tiles[0]), used = b.used && b.used[0];
  return kv([used && ['Made from', esc(itemName({ ...used, n: 1, i: -1 }))], b.v && ['Value', coins(b.v)], !(G.flag[b.tiles[0]] & F.OUTSIDE) && BUILD[b.type].grp === 'Furniture' && ['Room', `${roomWord(v)} (worth ${num(v)})`]]);
}
const chan = b => `<h3>Channel colour</h3><div class="row wrap">${CHANNELS.map((c, k) => `<button data-a="bchan" data-k="${b.id}" data-c="${k}" class="sw ${b.ch === k ? 'on' : ''}" style="background:${c}" aria-label="Channel ${k + 1}"></button>`).join('')}</div>`;
const linked = (G, b) => [...G.buildings.values()].filter(o => o !== b && o.ch === b.ch && o.built && ['gate', 'portcullis', 'drawbridge', 'spikes', 'cog'].includes(o.type));
const links = (G, b) => { const l = linked(G, b); return `<p class="dim">${l.length ? `Linked to: ${l.map(o => BUILD[o.type].n.toLowerCase()).join(', ')}.` : 'Nothing is linked yet. Give a gate, a bridge or spikes the same channel colour.'}</p>`; };
const power = (G, b) => kv([['Power', b.net ? `${b.net[0]} made, ${b.net[1]} needed` : 'not connected'], ['Working', b.on ? 'yes' : 'no', b.on ? 'good' : 'ill']]);
const lock = (G, b) => common(G, b) + btn(b.locked ? 'Unlock' : 'Lock', 'block', { k: b.id });
const crypt = (G, b) => (b.who ? `<p>${esc(b.who)} lies here.</p>` : '<p>Empty. The next mole who dies will be buried here.</p>') + common(G, b);
const byLever = b => `<p class="dim">A lever works this. Build a lever and give both the same channel colour.</p>${chan(b)}`;
const PART = {
  door: lock, hatch: lock, coffin: crypt,
  bell: (G, b) => `<div class="row wrap gap">${btn(b.pull ? 'Somebody is on the way' : 'Ring the bell', 'bring', { k: b.id, cls: 'pri', off: b.pull })}${btn(b.still ? 'Rings only by hand' : 'Rings by itself', 'bstill', { k: b.id, cls: b.still ? '' : 'on' })}${btn('Allies', 'toath')}</div><p class="dim">${b.still ? 'It rings only when you tap Ring the bell.' : 'It rings for raids, for feasts and for the dead.'} If enemies are here, it calls your allies to help.</p>${common(G, b)}`,
  tapestry: (G, b) => `<p>${(b.panels || []).length} of ${ROOM} panels hang here.</p>${panelRows(b)}<div class="row wrap gap">${btn('Order a panel', 'ttap', { cls: 'pri' })}</div>${common(G, b)}`,
  waystone: (G, b) => oldStone(G, b, 'stone', 0, 'Read the stone', 'You can read the stone now. To see the words, open More, then The old riddle.'),
  cairn: (G, b) => oldStone(G, b, 'tomb', 2, 'Open the tomb', 'The tomb is open and empty.'),
  gate: (G, b) => byLever(b), portcullis: (G, b) => byLever(b), banner: (G, b) => chan(b).replace('Channel colour', 'Colour') + common(G, b), drawbridge: (G, b) => byLever(b), spikes: (G, b) => byLever(b),
  lever: (G, b) => btn(b.pull ? 'A mole is on the way' : 'Pull the lever', 'bpull', { k: b.id, cls: 'pri', off: b.pull }) + chan(b) + links(G, b),
  plate: (G, b) => btn(b.all ? 'Works for: anyone' : 'Works for: enemies only', 'bplate', { k: b.id }) + chan(b) + links(G, b),
  cog: (G, b) => power(G, b) + chan(b), axle: power, waterwheel: power, windmill: power, millstone: power,
  pump: (G, b) => power(G, b) + btn(b.crank ? 'Stop pumping' : 'Pump without power', 'bcrank', { k: b.id, cls: b.crank ? 'on' : '' }) + (b.crank ? '<p class="dim">A mole needs the Pumping job for this. Switch it on under Folk, then Jobs.</p>' : ''),
  stop: (G, b) => `<h3>This stop</h3>${chips([['load', 'Loads the cart'], ['drop', 'Unloads the cart']], 'bstop', b.role || 'drop', { b: b.id })}${b.role === 'load' ? `<p class="${b.ok ? 'good' : 'ill'}">${b.ok ? 'The track is complete.' : 'It needs a minecart, and a track to an unloading stop with the same channel colour.'}</p>` : ''}${chan(b)}`,
  bed: (G, b) => { const u = folk(G).find(q => q.bed === b.id); return common(G, b) + btn(u ? 'Give it to another mole' : 'Give it to a mole', 'bowner', { k: b.id }); },
  well: (G, b) => `<p class="${b.dry ? 'ill' : 'good'}">${b.dry ? 'This well is dry. Dig the pit below it deeper, until it reaches water.' : 'It has water.'}</p>`,
  slab: (G, b) => (b.who ? `<p>In memory of ${esc(b.who)}.</p>` : `<p>There is no name on it yet.</p>${unrested(G).slice(0, 20).map(d => btn(`Carve the name of ${esc(d.n)}`, 'bslab', { k: b.id, d: d.id, cls: 'li' })).join('') || '<p class="dim">All your dead are at rest, so nobody needs a memorial.</p>'}`),
  pedestal: (G, b) => { const it = b.show && G.items.get(b.show), w = b.want && G.items.get(b.want); return (it ? iRow(it) + btn('Take it down', 'bunshow', { k: b.id }) : '') + (w ? `<p class="dim">${esc(cap(itemName(w)))} is on its way.</p>` : btn('Choose an item', 'bshow', { k: b.id })) + common(G, b); },
  bookcase: (G, b) => ((b.books || []).map(id => G.items.get(id)).filter(Boolean).map(iRow).join('') || '<p class="dim">No books yet. Make blank books at a bookbinder’s bench. Moles write in them in a library.</p>') + common(G, b),
  cage: (G, b) => {
    const u = b.holds && G.held.find(q => q.id === b.holds);
    if (!u) return '<p>Empty. To catch an animal or an enemy, build a cage trap.</p>';
    const d = UNITS[u.k], can = (d.tame || d.wild) && !u.tamed;
    return `<div class="who">${pic(`u:${u.id}`)}<p class="grow">It holds ${esc(u.name)}.</p></div><div class="row wrap gap">${can ? btn(b.tame ? 'A trainer will come' : 'Tame it', 'btame', { k: b.id, cls: b.tame ? 'on' : '' }) : ''}${btn('Let it go', 'bfree', { k: b.id, cls: 'bad' })}</div>`;
  },
};
function oldStone(G, b, place, step, act, after) {
  const r = G.riddle;
  if (!r || r[place] !== b.tiles[0]) return '<p class="dim">There is nothing left to find here.</p>';
  if (r.done || r.step > step) return `<p>${after}</p>`;
  return `<p>${place === 'stone' ? 'Thick moss hides most of it. There are letters under the moss.' : 'A sealed lid, with a sword cut into the stone.'}</p>${r.mark === b.tiles[0] ? '<p class="gold">A mole will come soon.</p>' : btn(act, 'tsearch', { k: b.tiles[0], cls: 'pri' })}`;
}
const engine = (G, b) => `<p class="dim">A mole needs the Siege engines job to fire it. Switch it on under Folk, then Jobs.</p>${common(G, b)}`;
PART.ballista = engine; PART.catapult = engine;

// ---------- zones ----------
export function zoneSheet(id) {
  const now = Z_(id);
  if (!now) { toast('This zone is gone.'); return; }
  V.zone = now.id;
  sheet(zName(now), () => {
    const G = G_(), z = Z_(id);
    if (!z) return '<p>This zone is gone.</p>';
    const room = roomValue(G, z.tiles[0]);
    return `<p>${ZONES[z.type].d}</p>${ZB[z.type] ? ZB[z.type](G, z) : ''}${['hall', 'tavern', 'temple', 'library', 'museum', 'guild', 'hospital', 'barracks', 'crypt'].includes(z.type) ? kv([['Room', `${roomWord(room)} (worth ${num(room)})`]]) : ''}
    <div class="row wrap gap">${btn('Show on map', 'goto', { k: z.tiles[0] })}${btn('Make it bigger', 'zgrow', { k: z.id })}${btn('Remove zone', 'zdel', { k: z.id, cls: 'bad' })}</div>`;
  }, { live: 1 });
}
const ZB = {
  stock: (G, z) => { let n = 0; for (const i of z.tiles) n += (G.itemsAt.get(i) || []).length; return `<p class="dim">${n} items on ${z.tiles.length} tiles.</p><h3>What to store here</h3><div class="chips">${Object.entries(CATS).map(([c, t]) => btn(t, 'zcat', { k: z.id, c, cls: z.cats[c] ? 'on' : '' })).join('')}</div><div class="row gap">${btn('Everything', 'zcats', { k: z.id, v: 1 })}${btn('Nothing', 'zcats', { k: z.id, v: 0 })}</div><h3>Lowest quality to store here</h3>${chips([[0, 'Any'], ...QUAL.slice(1).map((q, k) => [k + 1, cap(q)])], 'zqual', z.minQ || 0, { z: z.id })}<div class="row gap">${btn(z.prio ? 'Fill this zone first: yes' : 'Fill this zone first: no', 'zprio', { k: z.id, cls: z.prio ? 'on' : '' })}</div>`; },
  farm: (G, z) => {
    const c = cropsFor(G, z), under = !(G.flag[z.tiles[0]] & F.OUTSIDE), plan = z.plan || [0, 1, 2, 3].map(() => z.crop), f = z.tiles.map(i => G.farm.get(i)).filter(Boolean);
    const seeds = k => { let n = 0; for (const it of ofType(G, 'seed')) if (MATS[it.m].n === k) n += it.n; return n; };
    return `<p class="dim">${under ? 'This plot is underground, so it grows cave crops.' : 'This plot is in the open, so it grows sun crops.'} ${f.filter(q => q.crop && !q.ripe).length} growing, ${f.filter(q => q.ripe).length} ripe.${z.lack && G.tick - z.lack < TPD ? ' <span class="ill">You have no seeds for this crop.</span>' : ''}</p>${SEASONS.map((s, k) => `<h3>${s}${k === season(G) ? ' (now)' : ''}</h3>${chips([['', 'Nothing'], ...c.filter(q => CROPS[q].seasons.includes(k)).map(q => [q, `${q} (${seeds(q)} ${seeds(q) === 1 ? 'seed' : 'seeds'})`])], 'zcrop', plan[k] || '', { z: z.id, s: k })}`).join('')}`;
  },
  temple: (G, z) => `<h3>Which god is it for?</h3>${chips([['', 'All gods'], ...G.world.gods.filter(g => !g.dead && folk(G).some(u => u.god === g.id)).map(g => [g.id, esc(g.n)])], 'zgod', z.god ?? '', { z: z.id })}`,
  crypt: (G, z) => {
    const l = restersOf(G, z), n = z.lit || 0, bar = whyAsleep(G, z), sea = [...G.buildings.values()].filter(b => b.type === 'coffin' && b.built && !b.who && z.tiles.includes(b.tiles[0])).length;
    return `<p>Put coffins and memorial slabs in this zone. Each day a free mole keeps a vigil here. A vigil eases grief, teaches what the dead mole knew, and lights a lantern.</p>
    <h3>Lanterns</h3><p class="lamps" aria-label="${n} of ${LANTERNS} lanterns burn">${Array.from({ length: LANTERNS }, (_, k) => ic('candle', k < n ? 'lit' : '')).join('')}</p>
    <p>${n < LANTERNS ? `${n} of ${LANTERNS} burn.` : 'All lanterns burn.'} ${l.length ? `When all burn and raiders attack, up to ${guardsOf(G, z, l)} of the dead rise and fight for you. Then the lanterns go out.` : 'Bury somebody here first.'}</p>
    <div class="row wrap gap">${btn('Wake the dead now', 'zwake', { k: z.id, cls: bar ? '' : 'pri', off: !!bar })}${btn(z.still ? 'They wait for your call' : 'They rise by themselves', 'zstill', { k: z.id, cls: z.still ? '' : 'on' })}</div>${bar ? `<p class="dim">${bar}</p>` : ''}
    <h3>Who rests here (${l.length})</h3>${l.map(({ b, d }) => btn(`${pic(`b:${b.type}`)}<span class="grow"><b>${esc(d.n)}</b><small>${d.knew && levelOf(d.knew[1]) ? `Teaches: ${SKILLS[d.knew[0]].toLowerCase()} (up to level ${levelOf(d.knew[1])})` : 'Gives comfort to visitors'}</small></span>`, 'bld', { k: b.id, cls: 'li' })).join('') || '<p class="dim">Nobody yet.</p>'}
    <p class="dim">Empty coffins: ${sea}. Moles bury the dead here first. A finer room wakes more of the dead, and they fight better.</p>`;
  },
  pasture: (G, z) => { const l = G.units.filter(u => u.tamed && !u.gone); return `<h3>Which animals live here?</h3>${l.map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(cap(u.name))}</b><small>${penWord(G, u, z)}</small></span>${u.pen === z.id ? ic('check') : ''}`, 'zpen', { k: u.id, z: z.id, cls: 'li' })).join('') || '<p class="dim">You have no animals. Buy some from traders, or catch and tame one.</p>'}<div class="row gap">${btn('Put all grass-eaters here', 'zherd', { k: z.id })}</div>`; },
  burrow: (G, z) => `<h3>Who must stay inside</h3>${folk(G).map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(u.name)}</b><small>${esc(tradeOf(u))}</small></span>${u.ward === z.id ? ic('check') : ''}`, 'zward', { k: u.id, z: z.id, cls: 'li' })).join('')}`,
};
const penWord = (G, u, z) => { if (u.pen === z.id) return 'lives here'; return u.pen ? 'in another pasture' : 'walks around freely'; };

// ---------- actions ----------
const with_ = (name, ...keys) => d => act(name, Object.fromEntries(keys.map(k => [k, +d[k]])));
function chooser(title, list, act, extra, back) { sheet(title, () => list.map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(u.name)}</b><small>${esc(tradeOf(u))}</small></span>`, act, { ...extra, u: u.id, cls: 'li' })).join(''), { tall: 1, back: back[0], backData: back[1] }); }
on({
  tile: d => tileSheet(+d.k), bld: d => buildingSheet(+d.k), zone: d => zoneSheet(+d.k), item: d => itemSheet(+d.k), goto: d => { hideSheet(); app.goto(+d.k); },
  unmark: d => act('unmark', { i: +d.k }, () => { if (G_().seen[+d.k]) redraw(); else hideSheet(); }),
  iforbid: with_('iforbid', 'k'), idump: with_('idump', 'k'), imelt: with_('imelt', 'k'),
  bcancel: d => { hideSheet(); act('bcancel', { k: +d.k }); }, bundo: with_('bundo', 'k'), block: with_('block', 'k'), bpull: with_('bpull', 'k'), bring: with_('bring', 'k'), bstill: with_('bstill', 'k'),
  bchan: with_('bchan', 'k', 'c'), bplate: with_('bplate', 'k'), bcrank: with_('bcrank', 'k'), bstop: d => act('bstop', { k: +d.b, r: d.k }), btame: with_('btame', 'k'), bfree: d => { hideSheet(); act('bfree', { k: +d.k }); },
  bslab: with_('bslab', 'k', 'd'), bunshow: with_('bunshow', 'k'),
  bshow: d => { const G = G_(), l = [...G.items.values()].filter(it => free(it) && ['goods', 'gems', 'gear', 'dress', 'furn'].includes(ITEMS[it.t].cat)).sort((a, b) => itemValue(b) - itemValue(a)).slice(0, 40); sheet('Choose an item to show', () => l.map(it => btn(`${itemPic(it)}<span class="grow"><b>${esc(cap(itemName(it)))}</b><small>worth ${coins(itemValue(it))}</small></span>`, 'bwant', { k: d.k, it: it.id, cls: 'li' })).join('') || '<p>You have nothing to show yet. Make some fine goods first.</p>', { tall: 1, back: 'bld', backData: { k: d.k } }); },
  bwant: d => act('bwant', { k: +d.k, it: +d.it }, () => buildingSheet(+d.k)),
  bowner: d => chooser('Who gets this bed?', folk(G_()), 'bgive', { k: d.k }, ['bld', { k: d.k }]), bgive: d => act('bgive', { k: +d.k, u: +d.u }, () => buildingSheet(+d.k)),
  oadd: d => act('oadd', { k: +d.k, r: d.r }), odel: with_('odel', 'k', 'o'), oup: with_('oup', 'k', 'o'), oedit: d => orderSheet(+d.k, +d.o),
  omode: d => act('omode', { k: +d.b, o: +d.o, m: d.k }), onum: with_('onum', 'k', 'o', 'n'), omat: d => act('omat', { k: +d.b, o: +d.o, m: d.k || null }), opause: with_('opause', 'k', 'o'),
  omaster: d => { const b = B_(d.k); if (!b) return; if (b.master) { act('omast', { k: b.id, u: 0 }); return; } const lab = recipesFor(b.type)[0].lab; chooser('Who works here?', folk(G_()).filter(u => !u.child).sort((a, q) => skill(q, lab) - skill(a, lab)), 'omast', { k: d.k }, ['bld', { k: d.k }]); },
  omast: d => act('omast', { k: +d.k, u: +d.u }, () => buildingSheet(+d.k)),
  zcat: d => act('zcat', { z: +d.k, c: d.c }), zcats: d => act('zcats', { z: +d.k, v: +d.v }), zqual: d => act('zqual', { z: +d.z, q: +d.k }), zprio: d => act('zprio', { z: +d.k }),
  zcrop: d => act('zcrop', { z: +d.z, s: +d.s, c: d.k || null }), zgod: d => act('zgod', d.k === '' ? { z: +d.z } : { z: +d.z, g: +d.k }),
  zpen: d => act('zpen', { u: +d.k, z: +d.z }), zherd: d => act('zherd', { z: +d.k }), zward: d => act('zward', { u: +d.k, z: +d.z }), zwake: d => act('zwake', { z: +d.k }, ok => { if (!ok) toast('The dead cannot rise now.'); redraw(); }), zstill: d => act('zstill', { z: +d.k }), zdel: d => { hideSheet(); act('zdel', { z: +d.k }); },
  zgrow: d => { const z = Z_(d.k); if (!z) return; app.goto(z.tiles[0]); app.setTool({ k: 'zone', type: z.type, into: z.id, fixed: 1, pre: 'mixed' }); V.zone = z.id; },
  zonelist: () => sheet('Your zones', () => G_().zones.map(zRow).join('') || '<p class="dim">You have no zones yet. Open Zones and choose one.</p>', { tall: 1, live: 1 }),
});
