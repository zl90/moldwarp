// The heads-up display: status bar, level buttons, main menu, and the panel for the tool in use.
import { BUILD, ZONES, CHANNELS, CATS, BASE, D, ITEMS, MATS, RECIPES } from '../data.js';
import { DEFAULT_CATS } from '../sim/zones.js';
import { canPlace, sizeOfB } from '../sim/build.js';
import { folk, dateStr, hour, season, ofType } from '../sim/core.js';
import { countFood, countDrink } from '../sim/match.js';
import { an } from '../sim/units.js';
import { weatherName } from '../sim/life.js';
import { $, esc, btn, on, sheet, picCard, toast, hideSheet, closeSheet, pressing, rowsAt } from './dom.js';
import { app, V, num } from './state.js';
import { pic, paintAll } from './icons.js';
import { ic } from './glyphs.js';
import { planList, planPanel, planDrag, planDrop, runRow, layRun, RUNS } from './plans.js';
import { act, ours } from './act.js';
import { battleName, battleStat, battleDock, siegeBar } from './battle.js';
import { drawPeers } from './guild.js';
import { partiesOut } from './war.js';
import { drawSky, drawCore, coreTouch, coreSize } from './gauge.js';
import { wearSeason, acorn, face } from './skin.js';
import { drawNotices } from './notices.js';

const NAV = [['dig', 'Dig', 'i:pick:#c0a080'], ['build', 'Build', 'b:mason'], ['areas', 'Zones', 'i:bin:#a87c48'], ['folk', 'Folk', 'f:mole'], ['stores', 'Goods', 'i:barrel:#a87c48'], ['more', 'More', 'i:gear:#c0b080']];
const away = () => !ours(); // on a battlefield, or in the burrow of somebody else
export function drawHud() {
  const G = app.G;
  $('#hud').innerHTML = `<div id="top"><canvas id="sky" width="22" height="22"></canvas><div class="info"><div class="nm" id="hname"></div><div class="st" id="hstat"></div></div></div>
  <div id="side"><div class="rail deep">${btn(ic('up'), 'zup', { aria: 'Up one level' })}<div id="core" tabindex="0" role="slider" aria-label="Level" aria-orientation="vertical" aria-valuemin="${-BASE}" aria-valuemax="${D - 1 - BASE}"><canvas width="${coreSize[0]}" height="${coreSize[1]}"></canvas><span id="hz"></span></div>${btn(ic('down'), 'zdown', { aria: 'Down one level' })}</div><div class="rail">${btn('', 'look', { aria: 'Show pictures or letters' })}${away() ? '' : btn(ic('areas'), 'overlay', { aria: 'Show zones' }) + btn(ic('bell'), 'alarm', { cls: 'al', aria: 'Alarm: everyone inside' })}</div></div><div id="peers" hidden></div><div id="notes"></div><div id="ways"></div><div id="dock"></div>`;
  coreTouch($('#core canvas'), z => { if (z !== V.z) app.level(z - V.z); });
  new ResizeObserver(() => { const d = $('#dock'); if (d) document.documentElement.style.setProperty('--dock', `${d.offsetHeight}px`); }).observe($('#dock'));
  new ResizeObserver(([e]) => { e.target.classList.toggle('tight', e.contentRect.height < 290); }).observe($('#side')); // no room for one column
  hadCore = '';
  drawPeers(); drawWays();
  drawDock();
  tickHud(true);
  return G;
}
// The way to the war map is always in the same corner. Away from home, the way back to the burrow is beside it.
function drawWays() {
  const e = $('#ways');
  if (!e || !app.link) return;
  const n = partiesOut().length, m = app.link.mine, h = btn(`${ic('map')}<span>War map</span>${n ? `<b>${n} out</b>` : ''}`, 'wmap', { title: 'War map (M)' }) + (away() && m && m.seat !== null ? btn('My burrow', 'r_home', { title: 'My burrow (H)' }) : '');
  if (e.dataset.was !== h && !pressing()) { e.dataset.was = h; e.innerHTML = h; }
}
let last = '', hadCore = '';
const SIGNS = { folk: 'f:mole', food: 'i:meal:#c89058', drink: 'i:mug:#c0a070' };
// The core is painted again when the level or the game changes, and now and then for whatever moves about on it.
function tickCore(G) {
  drawCore($('#core canvas'), G, V.z, hadCore === G.id ? '' : 'new');
  hadCore = G.id;
  const c = $('#core');
  $('#hz').style.top = `calc(3px + (100% - 6px) * ${(D - .5 - V.z) / D})`;
  c.setAttribute('aria-valuenow', V.z - BASE);
}
export function tickHud(force) {
  const G = app.G;
  if (!G || !$('#hname')) return;
  drawWays();
  drawNotices(!away(), force);
  if (away()) { tickBattle(G, force); return; }
  const ms = folk(G), food = countFood(G), drink = countDrink(G), low = ms.length * 4, mood = ms.length ? ms.reduce((a, u) => a + u.mood, 0) / ms.length : 0;
  const h = Math.floor(hour(G)), z = V.z - BASE, lev = z > 0 ? `+${z}` : `${z}`;
  const st = (n, v, bad) => `<span class="${bad ? 'low' : ''}" title="${n}" aria-label="${n} ${v}"><canvas data-${SIGNS[n] ? 's' : 'own'}="${SIGNS[n] || n}"></canvas><b>${v}</b></span>`;
  const stat = st('folk', ms.length) + st('food', num(food), food < low) + st('drink', num(drink), drink < low) + st('mood', moodWord(mood), mood < 35) + st('wealth', num(G.wealth));
  const siege = siegeBar(G), bar = $('#siege');
  if (bar && bar.dataset.was !== siege && !pressing()) { bar.dataset.was = siege; bar.innerHTML = siege; }
  const key = [stat, h, G.weather.k, lev, G.alarm, V.ascii, V.zones, G.over].join();
  tickCore(G);
  if (key === last && !force) return;
  last = key;
  $('#hname').innerHTML = `<b>${esc(G.name)}</b><span>${dateStr(G)} · ${h}:00 · ${weatherName(G)}</span>`;
  squeeze();
  if (stat !== $('#hstat').dataset.was) {
    const s = $('#hstat');
    s.dataset.was = stat; s.innerHTML = stat;
    paintAll(s);
    s.querySelectorAll('[data-own]').forEach(c => { const p = c.dataset.own === 'mood' ? face(mood) : acorn(); c.width = p.width; c.height = p.height; c.getContext('2d').drawImage(p, 0, 0); });
  }
  drawSky($('#sky'), G);
  wearSeason(season(G));
  signs(lev);
  $('#side [data-a=overlay]').classList.toggle('on', V.zones);
  $('#side [data-a=alarm]').classList.toggle('on', G.alarm);
}
function squeeze() { // a long name gets smaller letters
  const nm = $('#hname b'), wide = nm.scrollWidth / nm.clientWidth;
  if (wide > 1) nm.style.fontSize = `${Math.max(13, Math.floor(20 / wide))}px`;
}
function signs(lev) {
  $('#hz').textContent = lev;
  $('#side [data-a=look]').innerHTML = ic(V.ascii ? 'tiles' : 'letter');
}
let lastDock = '';
function tickBattle(G, force) {
  const h = Math.floor(hour(G)), z = V.z - BASE, lev = z > 0 ? `+${z}` : `${z}`, stat = battleStat(G), dock = battleDock(G);
  tickCore(G);
  if (dock !== lastDock && !pressing()) drawDock();
  const key = ['battle', stat, h, lev, V.ascii, battleName(G)].join();
  if (key === last && !force) return;
  last = key;
  $('#hname').innerHTML = `<b>${esc(battleName(G))}</b><span>${h}:00 · ${weatherName(G)}</span>`;
  squeeze();
  $('#hstat').innerHTML = stat; $('#hstat').dataset.was = '';
  drawSky($('#sky'), G); wearSeason(season(G)); signs(lev);
}
export const moodWord = m => { if (m > 72) return 'joyful'; if (m > 58) return 'happy'; if (m > 45) return 'okay'; return m > 30 ? 'sad' : 'awful'; };

// ---------- the dock: menu or tool ----------
const TOOLS = [['dig', 'Dig', 'i:pick:#c8d0dc'], ['stair', 'Stairs', 'b:stair'], ['ramp', 'Ramp', 'b:ramp'], ['pit', 'Pit', 'b:trap'], ['chop', 'Chop', 'i:axe:#c8d0dc'], ['pick', 'Gather', 'p:bush'], ['smooth', 'Smooth', 'i:block:#b0acb8'], ['unmake', 'Demolish', 'i:maul:#a0a0ac'], ['cancel', 'Erase', 'rub'], ['dump', 'Dump', 'i:barrow:#a87c48'], ['forbid', 'Forbid', 'bar'], ['claim', 'Allow', 'hand'], ['melt', 'Melt', 'melt']];
const signOf = s => (s.includes(':') ? pic(s) : ic(s));
const HINT = {
  dig: 'Drag over rock to dig tunnels and rooms.', stair: 'Joins this level to the levels below. Depth counts this level too, so 2 goes one level down.', ramp: 'Digs a slope up to the next level.', pit: 'Digs a hole through the floor to the level below.', chop: 'Cuts down trees and giant mushrooms for logs.', pick: 'Collects wild plants to eat or brew.',
  smooth: 'Makes rough stone smooth, which also stops leaks. Mark it again to carve pictures into it.', unmake: 'Takes down walls and floors that you built.', cancel: 'Removes your marks, so nobody works there.', dump: 'Drag over goods. Moles carry them to a dump zone. Choose Urgent to make it their first job.', forbid: 'Drag over goods that your moles must not touch.', claim: 'Drag over forbidden or dumped goods, so that moles use them again.', melt: 'Drag over metal goods. Moles melt them into bars at a smelter.',
};
const PRIO = [[-1, 'Urgent'], [0, 'Normal'], [1, 'Later']];
const PRESET = {
  mixed: ['Most goods', DEFAULT_CATS], food: ['Food', c => ['food', 'drink', 'seeds'].includes(c)], stuff: ['Materials', c => ['wood', 'ore', 'bars', 'gems', 'cloth'].includes(c)], stone: ['Stone', c => c === 'stone'], made: ['Crafted goods', c => ['furn', 'goods', 'dress', 'cont', 'animal'].includes(c)], gear: ['Weapons and armour', c => c === 'gear'], rot: ['Rubbish', c => c === 'refuse' || c === 'corpse'], all: ['All', () => true],
};
const catsOf = p => Object.fromEntries(Object.keys(CATS).map(c => [c, PRESET[p][1](c) ? 1 : 0]));
export const isDesig = t => t && t.k === 'desig';
function toolPanel(t) {
  if (t.k === 'plan') return planPanel(t, matWord);
  const done = btn('Done', 'tdone', { cls: 'pri' });
  if (t.k === 'desig') {
    return `<p class="hint"><b>${TOOLS.find(q => q[0] === t.t)[1]}</b> ${HINT[t.t]}</p><div class="row scroll kit">${TOOLS.map(([k, n, s]) => btn(signOf(s) + n, 'tpick', { k, cls: k === t.t ? 'on' : '' })).join('')}</div>
    <div class="row gap">${t.t === 'stair' || t.t === 'dig' || t.t === 'pit' ? `<span class="lab">Depth</span>${btn(ic('minus'), 'tdepth', { k: -1, aria: 'Fewer levels' })}<b class="n">${t.depth}</b>${btn(ic('plus'), 'tdepth', { k: 1, aria: 'More levels' })}` : ''}<span class="grow"></span>${btn(`Priority: ${PRIO.find(p => p[0] === t.prio)[1]}`, 'tprio', { aria: `Priority: ${PRIO.find(p => p[0] === t.prio)[1]}` })}${done}</div>`;
  }
  if (t.k === 'build') {
    const B = BUILD[t.type], need = needList(B.need);
    const ch = CH.has(t.type) ? `<div class="row scroll"><span class="lab">${t.type === 'banner' ? 'Colour' : 'Channel colour'}</span>${CHANNELS.map((c, k) => btn('', 'tchan', { k, cls: `sw ${t.ch === k ? 'on' : ''}`, aria: `Channel ${k + 1}`, c })).join('')}</div>` : '';
    const mat = B.need.some(n => n[0] === 'any' || n[0] === 'rock') ? btn(matWord(t.mat), 'tmat') : '';
    return `<p class="hint"><b>${esc(B.n)}</b> ${esc(B.d)} Needs ${need}.${madeAt(B)}</p>${ch}<div class="row gap">${btn(`${ic('left')} Back`, 'build')}${mat}${B.turn ? btn('Turn', 'tturn') : ''}${runRow(t)}<span class="grow"></span>${done}</div>`;
  }
  if (t.k === 'zone') {
    const Z = ZONES[t.type], pre = t.type === 'stock' && !t.fixed ? `<div class="row scroll">${Object.entries(PRESET).map(([k, p]) => btn(p[0], 'tpre', { k, cls: t.pre === k ? 'on' : '' })).join('')}</div>` : '';
    return `<p class="hint"><b>${Z.n}</b> ${Z.d} ${t.into ? 'Drag again to make it larger.' : 'Drag over the ground to mark it.'}</p>${pre}<div class="row gap">${btn(`${ic('left')} Back`, 'areas')}${t.into ? btn('New zone', 'tnew') : ''}<span class="grow"></span>${done}</div>`;
  }
  if (t.k === 'erase') return `<p class="hint"><b>Erase zones</b> Drag over zones to remove them. The goods in them stay there.</p><div class="row gap">${btn(`${ic('left')} Back`, 'areas')}<span class="grow"></span>${done}</div>`;
  return `<p class="hint"><b>${esc(t.title)}</b> ${esc(t.hint)}</p><div class="row gap"><span class="grow"></span>${done}</div>`;
}
const WORDS = { any: 'any stone, block or log', rock: 'stone or blocks', metal: 'a metal bar', boltthrower: 'ballista parts', stonethrower: 'catapult parts', gear: 'a cog', log: 'a log', cage: 'a cage', quern: 'a hand mill', cloth: 'cloth', glass: 'glass', weapon: 'a weapon', boulder: 'a boulder',
  threshable: 'silkroot or flax', millable: 'barrowcorn or marsh rice', brewable: 'a crop to brew', cookable: 'food to cook', carcass: 'a dead animal', meltable: 'a metal item marked with Melt', decorable: 'an item to decorate',
  fuel: 'coal or charcoal', ore: 'metal ore', flux: 'marble, limestone or chalk', fat: 'tallow or oil', gem: 'a rough gem', cutgem: 'a cut gem', bone: 'bones', hide: 'leather', skin: 'a raw skin', wool: 'wool', milk: 'milk', meat: 'meat', thread: 'thread', dye: 'blue dye', ash: 'ash', potash: 'potash', sand: 'sand', clay: 'clay', paper: 'paper', web: 'spider webs',
  copper: 'a copper bar', tin: 'a tin bar', zinc: 'a zinc bar', iron: 'an iron bar', gloomcap: 'gloomcaps', oilnut: 'oilnuts', dimblewort: 'dimblewort',
};
export const needWord = n => WORDS[n[0]] || an(ITEMS[n[0]] ? ITEMS[n[0]].n : n[0]);
// Everything on the list in words. What is needed more than once is named once, with a number.
export function needList(needs) {
  const c = new Map();
  for (const [k, m] of needs) { const w = needWord([m || k]); c.set(w, (c.get(w) || 0) + 1); }
  return [...c].map(([w, n]) => (n > 1 ? `${w} (×${n})` : w)).join(', ');
}
// Where the player gets the piece that a building needs.
const pieceOf = B => B.need.find(([k]) => !['any', 'rock', 'metal', 'weapon', 'log', 'boulder'].includes(k));
const shopFor = B => { const m = pieceOf(B), r = m && Object.values(RECIPES).find(q => q.out === m[0]); return r ? BUILD[r.shop].n.toLowerCase() : ''; };
const madeAt = B => { const s = shopFor(B); return s ? ` Make ${needWord(pieceOf(B)).replace(/^an? /, 'the ')} at ${an(s)}.` : ''; };
const matWord = m => { if (m === 'blocks') return 'Blocks only'; if (m === 'stone') return 'Any stone'; if (!m) return 'Any material'; return m[0].toUpperCase() + m.slice(1); };
const CH = new Set(['gate', 'portcullis', 'banner', 'lever', 'plate', 'drawbridge', 'spikes', 'stop', 'cog']);
export function drawDock() {
  const d = $('#dock');
  if (!d) return;
  const xs = rowsAt(d);
  if (away()) { lastDock = battleDock(app.G); d.innerHTML = `<div id="tool" class="war">${lastDock}</div>`; xs(d); return; }
  d.innerHTML = V.tool ? `<div id="tool">${toolPanel(V.tool)}</div>` : `<div id="siege"></div><div id="nav">${NAV.map(([a, n, s], k) => btn(`${pic(s)}${n}`, a, { title: `${n} (${k + 1})` })).join('')}</div>`;
  d.querySelectorAll('.sw').forEach(b => { b.style.background = b.dataset.c; });
  paintAll(d); xs(d);
}
export function setTool(t) {
  if (V.tool && V.tool.done) V.tool.done();
  V.tool = t; V.rect = null;
  V.zones = !!V.keepZones || !!(t && (t.k === 'zone' || t.k === 'erase'));
  if (!t) V.zone = 0;
  if (t) hideSheet();
  drawDock();
  tickHud(true);
}
app.setTool = setTool;

// ---------- applying a tool to the map ----------
export function previewRect(t, a, b) { // a and b are {x, y}
  if (t.k === 'plan') { planDrag(t, a, b); return null; }
  if (t.k !== 'build') return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
  const [w, h] = sizeOfB(t.type, t.turn);
  if (w * h > 1) { const x = b.x - (w >> 1), y = b.y - (h >> 1); return { x0: x, y0: y, x1: x + w - 1, y1: y + h - 1, bad: !canPlace(app.G, t.type, x, y, V.z, t.turn).tiles }; }
  const one = a.x === b.x && a.y === b.y;
  return { x0: a.x, y0: a.y, x1: b.x, y1: b.y, bad: one && !canPlace(app.G, t.type, b.x, b.y, V.z, t.turn).tiles };
}
export function applyTool(t, a, b) {
  if (t.k === 'plan') { planDrop(t, a, b); return; }
  if (t.k === 'aim') { t.fn(b.x, b.y, V.z); return; }
  const { x0, y0, x1, y1 } = previewRect(t, a, b), r = { x0, y0, x1, y1 }, z = V.z;
  if (t.k === 'desig') act('mark', { t: t.t, r, z, depth: t.depth, prio: t.prio }, n => { if (!n) toast(NONE[t.t] || 'You cannot do that here. Try another spot.'); });
  else if (t.k === 'erase') act('shrink', { r, z }, n => { if (!n) toast('There is no zone here.'); });
  else if (t.k === 'zone') paintZone(t, r);
  else raise(t, r);
}
const NONE = { dig: 'There is no rock here to dig.', chop: 'There are no trees here.', pick: 'There are no wild plants here.', smooth: 'You can only smooth bare stone.', unmake: 'You built nothing here.', cancel: 'There are no marks here.', dump: 'There are no goods here.', forbid: 'There are no goods here.', claim: 'There are no goods here.', melt: 'There are no metal goods here.' };
const NOZONE = { farm: 'A farm plot needs soil or mud, with no other zone on it.', pond: 'A pond needs a pit. Dig one first, then mark the pond on the level above the hole.' };
function paintZone(t, r) {
  act('zone', { type: t.type, r, z: V.z, cats: t.type === 'stock' && !t.into ? catsOf(t.pre) : undefined, into: t.into }, id => {
    if (!id) { toast(NOZONE[t.type] || 'A zone needs open floor. Dig out a room first.'); return; }
    if (V.tool !== t) return;
    t.into = id; V.zone = id;
    drawDock();
  });
}
function raise(t, r) {
  if (RUNS.has(t.type) && (t.high > 1 || t.ring)) { layRun(t, r); return; }
  act('build', { type: t.type, r, z: V.z, turn: t.turn, mat: t.mat, ch: t.ch }, o => { if (!o.n) toast(o.why); else lackOf(app.G, BUILD[t.type]); });
}
function lackOf(G, B) { // warn when a needed part is not in store
  const m = B.need.find(([k]) => !['any', 'rock', 'metal', 'weapon', 'log'].includes(k) && ![...ofType(G, k)].some(i => !i.res));
  if (m) toast(`Placed. It still needs ${needWord(m)}, and you have none.${madeAt(B)}`, 1);
}
// ---------- menus ----------
const GROUPS = ['Plans', 'Workshops', 'Furniture', 'Structures', 'Castle', 'Defence', 'Machines', 'Farm'];
let grp = 'Workshops';
function buildMenu() {
  const list = () => (grp === 'Plans' ? planList() : partsOf(grp));
  sheet('Build', list, { tall: 1, live: grp === 'Plans', tabs: GROUPS.map(g => btn(g, 'bgrp', { k: g, cls: g === grp ? 'on' : '' })).join('') });
}
const ALSO = { Castle: ['wall', 'floor', 'stair', 'support'] }; // a few parts are listed twice
function partsOf(g) {
  return Object.entries(BUILD).filter(([k, b]) => b.grp === g || (ALSO[g] || []).includes(k)).map(([k, b]) => btn(`${pic(`b:${k}`)}<span class="grow"><b>${esc(b.n)}</b><small>${esc(b.d)}</small></span>`, 'place', { k, cls: 'li' })).join('');
}
const AREA = { stock: 'i:bin:#a87c48', farm: 'p:crop2:#e0c060', hall: 'b:table', hospital: 'i:splint:#d8c8a0', tavern: 'i:mug:#c0a070', temple: 'b:altar', library: 'b:bookcase', barracks: 'b:dummy', range: 'b:target', pasture: 'p:bush', pond: 'i:bucket:#a87c48', dump: 'i:bone', jail: 'i:cage:#a0a0ac', fishing: 'i:fish:#80a8c0', tomb: 'b:coffin', crypt: 'b:coffin', museum: 'b:pedestal', guild: 'i:idol:#d8a840', burrow: 'b:door' };
function areaMenu() {
  sheet('Zones', () => `<div class="grid">${Object.entries(ZONES).filter(([k]) => !['range', 'tomb'].includes(k)).map(([k, z]) => picCard('area', `<i class="tint" style="background:rgb(${z.c})">${pic(AREA[k])}</i>`, z.n, z.d, { k })).join('')}</div><div class="row gap">${btn('Erase zones', 'erase')}${btn('Show all zones', 'zonelist')}</div>`, { tall: 1 });
}
function matMenu() {
  const G = app.G, seen = {};
  for (const t of ['boulder', 'block', 'log']) for (const it of ofType(G, t)) if (!it.res) { const n = MATS[it.m].n; seen[n] = (seen[n] || 0) + 1; }
  const opts = [['', 'Any material'], ['wood', 'Any wood'], ['stone', 'Any stone'], ['blocks', 'Blocks only'], ...Object.entries(seen).sort((a, b) => b[1] - a[1]).map(([n, c]) => [n, `${n} (${c})`])];
  sheet('Choose a material', () => `<div class="chips">${opts.map(([k, n]) => btn(esc(n), 'setmat', { k, cls: (V.tool && V.tool.mat || '') === k ? 'on' : '' })).join('')}</div>`);
}
const place = k => setTool({ k: 'build', type: k, turn: 0, mat: null, ch: 0 });
const depthOf = t => (t === 'stair' ? 2 : 1); // stairs on one level lead nowhere
const desig = t => setTool({ k: 'desig', t, depth: depthOf(t), prio: 0 });
const edit = fn => () => { if (V.tool) { fn(V.tool); drawDock(); } };
on({
  dig: () => desig('dig'), build: () => { if (V.tool) setTool(null); buildMenu(); }, areas: () => { if (V.tool) setTool(null); areaMenu(); },
  plans: () => { if (V.tool) setTool(null); grp = 'Plans'; buildMenu(); }, bgrp: d => { grp = d.k; buildMenu(); }, place: d => place(d.k),
  area: d => setTool({ k: 'zone', type: d.k, pre: 'mixed', into: 0 }), erase: () => setTool({ k: 'erase' }),
  tpick: d => { if (V.tool.t !== d.k) V.tool.depth = depthOf(d.k); V.tool.t = d.k; drawDock(); },
  tdepth: d => { V.tool.depth = Math.max(1, Math.min(20, V.tool.depth + +d.k)); drawDock(); },
  tprio: edit(t => { t.prio = t.prio === 1 ? -1 : t.prio + 1; }), tturn: edit(t => { t.turn = t.turn ? 0 : 1; }), tchan: d => { V.tool.ch = +d.k; drawDock(); },
  tpre: d => { V.tool.pre = d.k; V.tool.into = 0; drawDock(); }, tnew: edit(t => { t.into = 0; V.zone = 0; }), tmat: matMenu, setmat: d => { if (V.tool) V.tool.mat = d.k || null; hideSheet(); drawDock(); },
  tdone: () => setTool(null),
  zup: () => app.level(1), zdown: () => app.level(-1), look: () => { V.ascii = !V.ascii; app.savePrefs(); drawDock(); tickHud(true); }, overlay: () => { V.zones = V.keepZones = !V.zones; tickHud(true); },
  alarm: () => act('alarm', {}, up => { toast(up ? 'Alarm! Everyone runs inside, and all squads get ready to fight.' : 'The alarm is off. Everyone goes back to work.', up ? 2 : 0); tickHud(true); }),
  close: closeSheet,
});
