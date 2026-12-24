// The heads-up display: status bar, level buttons, main menu, and the panel for the tool in use.
import { BUILD, ZONES, CHANNELS, CATS, BASE, MATS } from '../data.js';
import { designate, addZone, shrink, DEFAULT_CATS } from '../sim/zones.js';
import { canPlace, placeBuilding, sizeOfB } from '../sim/build.js';
import { folk, dateStr, hour, ofType } from '../sim/core.js';
import { countFood, countDrink } from '../sim/match.js';
import { an } from '../sim/units.js';
import { weatherName } from '../sim/life.js';
import { $, esc, btn, on, sheet, card, toast, hideSheet, closeSheet } from './dom.js';
import { app, V, num } from './state.js';
import { pic, paintAll } from './icons.js';

export const SPEEDS = [1, 2, 4, 8];
const NAV = [['dig', 'Dig', 'i:pick:#c0a080'], ['build', 'Build', 'b:mason'], ['areas', 'Areas', 'i:bin:#a87c48'], ['folk', 'Folk', 'f:mole'], ['stores', 'Stores', 'i:drink:#a87c48'], ['news', 'News', 'i:book:#b06040'], ['more', 'More', 'i:gear:#c0b080']];
export function drawHud() {
  const G = app.G;
  $('#hud').innerHTML = `<div id="top"><div class="info"><div class="nm" id="hname"></div><div class="st" id="hstat"></div></div>${btn('', 'pause', { id: 'hpause', aria: 'Pause or resume' })}${btn('', 'speed', { aria: 'Speed' })}</div>
  <div id="side">${btn('▲', 'zup', { aria: 'Up one level' })}<div class="z" id="hz"></div>${btn('▼', 'zdown', { aria: 'Down one level' })}${btn('', 'look', { aria: 'Tiles or ASCII' })}${btn('▦', 'overlay', { aria: 'Show areas' })}${btn('!', 'alarm', { cls: 'al', aria: 'Alarm: everyone inside' })}</div><div id="dock"></div>`;
  drawDock();
  tickHud(true);
  return G;
}
let last = '';
export function tickHud(force) {
  const G = app.G;
  if (!G || !$('#hname')) return;
  const ms = folk(G), food = countFood(G), drink = countDrink(G), low = ms.length * 4, mood = ms.length ? ms.reduce((a, u) => a + u.mood, 0) / ms.length : 0;
  const h = Math.floor(hour(G)), z = V.z - BASE, lev = z > 0 ? `+${z}` : `${z}`;
  const st = (n, v, bad) => `<span class="${bad ? 'low' : ''}">${n} <b>${v}</b></span>`;
  const stat = st('Folk', ms.length) + st('Food', num(food), food < low) + st('Drink', num(drink), drink < low) + `<span class="${mood < 35 ? 'low' : ''}"><b>${moodWord(mood)}</b></span>` + st('Wealth', num(G.wealth));
  const key = [stat, h, G.weather.k, lev, app.paused, G.speed, G.alarm, V.ascii, V.zones, G.over].join();
  if (key === last && !force) return;
  last = key;
  $('#hname').innerHTML = `<b>${esc(G.name)}</b><span>${dateStr(G)} · ${h}:00 · ${weatherName(G)}</span>`;
  $('#hstat').innerHTML = stat;
  $('#hz').textContent = lev;
  $('#top [data-a=pause]').textContent = app.paused ? '▶' : 'II';
  $('#top [data-a=pause]').classList.toggle('on', app.paused);
  $('#top [data-a=speed]').textContent = `×${G.speed}`;
  $('#side [data-a=look]').textContent = V.ascii ? 'A@' : '▤';
  $('#side [data-a=overlay]').classList.toggle('on', V.zones);
  $('#side [data-a=alarm]').classList.toggle('on', G.alarm);
}
export const moodWord = m => { if (m > 72) return 'joyful'; if (m > 58) return 'happy'; if (m > 45) return 'content'; return m > 30 ? 'uneasy' : 'grim'; };

// ---------- the dock: menu or tool ----------
const TOOLS = [['dig', 'Dig'], ['stair', 'Shaft'], ['ramp', 'Ramp'], ['pit', 'Pit'], ['chop', 'Fell trees'], ['pick', 'Gather plants'], ['smooth', 'Smooth'], ['unmake', 'Unbuild'], ['cancel', 'Unmark'], ['dump', 'Dump'], ['forbid', 'Forbid'], ['claim', 'Claim'], ['melt', 'Melt']];
const HINT = {
  dig: 'Digs level tunnels and rooms.', stair: 'A climbing shaft. Set a depth to go down several levels.', ramp: 'Digs a slope up to the next level.', pit: 'Digs out the floor, open to the level below.', chop: 'Fells trees and giant fungus for logs.', pick: 'Gathers wild plants.',
  smooth: 'Smooths rough stone. Mark smooth stone again to engrave it. Smooth walls hold back seeping water.', unmake: 'Takes down built walls and floors.', cancel: 'Rubs out marks.', dump: 'Sends goods to a rubbish heap.', forbid: 'Nobody may touch these goods.', claim: 'Makes forbidden or marked goods free to use.', melt: 'Metal goods go back to the smelter.',
};
const PRIO = [[-1, 'Urgent'], [0, 'Normal'], [1, 'Later']];
const PRESET = {
  mixed: ['Most goods', DEFAULT_CATS], food: ['Food', c => ['food', 'drink', 'seeds'].includes(c)], stuff: ['Raw stuff', c => ['wood', 'ore', 'bars', 'gems', 'cloth'].includes(c)], stone: ['Stone', c => c === 'stone'], made: ['Made goods', c => ['furn', 'goods', 'dress', 'cont', 'animal'].includes(c)], gear: ['Arms', c => c === 'gear'], rot: ['Refuse', c => c === 'refuse' || c === 'corpse'], all: ['All', () => true],
};
const catsOf = p => Object.fromEntries(Object.keys(CATS).map(c => [c, PRESET[p][1](c) ? 1 : 0]));
export const isDesig = t => t && t.k === 'desig';
function toolPanel(t) {
  const done = btn('Done', 'tdone', { cls: 'pri' });
  if (t.k === 'desig') {
    return `<p class="hint"><b>${TOOLS.find(q => q[0] === t.t)[1]}</b> ${HINT[t.t]}</p><div class="row scroll">${TOOLS.map(([k, n]) => btn(n, 'tpick', { k, cls: k === t.t ? 'on' : '' })).join('')}</div>
    <div class="row gap">${t.t === 'stair' || t.t === 'dig' || t.t === 'pit' ? `<span class="lab">Depth</span>${btn('−', 'tdepth', { k: -1, aria: 'Less depth' })}<b class="n">${t.depth}</b>${btn('+', 'tdepth', { k: 1, aria: 'More depth' })}` : ''}<span class="grow"></span>${btn(PRIO.find(p => p[0] === t.prio)[1], 'tprio', { aria: 'Priority' })}${done}</div>`;
  }
  if (t.k === 'build') {
    const B = BUILD[t.type], need = B.need.map(n => needWord(n)).join(', ');
    const ch = CH.has(t.type) ? `<div class="row scroll">${CHANNELS.map((c, k) => btn('', 'tchan', { k, cls: `sw ${t.ch === k ? 'on' : ''}`, aria: `Channel ${k + 1}`, c })).join('')}</div>` : '';
    const mat = B.need.some(n => n[0] === 'any' || n[0] === 'rock') ? btn(matWord(t.mat), 'tmat') : '';
    return `<p class="hint"><b>${esc(B.n)}</b> ${esc(B.d)} Needs ${need}.</p>${ch}<div class="row gap">${btn('‹ Others', 'build')}${mat}${B.turn ? btn('Turn', 'tturn') : ''}<span class="grow"></span>${done}</div>`;
  }
  if (t.k === 'zone') {
    const Z = ZONES[t.type], pre = t.type === 'stock' && !t.fixed ? `<div class="row scroll">${Object.entries(PRESET).map(([k, p]) => btn(p[0], 'tpre', { k, cls: t.pre === k ? 'on' : '' })).join('')}</div>` : '';
    return `<p class="hint"><b>${Z.n}</b> ${Z.d} Drag to paint it.${t.into ? ' Drag again to make it larger.' : ''}</p>${pre}<div class="row gap">${btn('‹ Others', 'areas')}${t.into ? btn('Start another', 'tnew') : ''}<span class="grow"></span>${done}</div>`;
  }
  if (t.k === 'erase') return `<p class="hint"><b>Rub out</b> Drag over areas to remove them. Goods stay where they lie.</p><div class="row gap">${btn('‹ Others', 'areas')}<span class="grow"></span>${done}</div>`;
  return `<p class="hint"><b>${esc(t.title)}</b> ${esc(t.hint)}</p><div class="row gap"><span class="grow"></span>${done}</div>`;
}
const WORDS = { any: 'any stone, block or log', rock: 'stone or blocks', metal: 'a metal bar', boltthrower: 'ballista parts', stonethrower: 'catapult parts', gear: 'a cogset', log: 'a log', cage: 'a cage', quern: 'a quern', weapon: 'a weapon', boulder: 'a boulder' };
export const needWord = n => WORDS[n[0]] || an(n[0]);
const matWord = m => { if (!m) return 'Any material'; return m[0].toUpperCase() + m.slice(1); };
const CH = new Set(['gate', 'lever', 'plate', 'drawbridge', 'spikes', 'stop', 'cog']);
export function drawDock() {
  const d = $('#dock');
  if (!d) return;
  d.innerHTML = V.tool ? `<div id="tool">${toolPanel(V.tool)}</div>` : `<div id="nav">${NAV.map(([a, n, s]) => btn(`${pic(s)}${n}`, a)).join('')}</div>`;
  d.querySelectorAll('.sw').forEach(b => { b.style.background = b.dataset.c; });
  paintAll(d);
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
  if (t.k !== 'build') return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
  const [w, h] = sizeOfB(t.type, t.turn);
  if (w * h > 1) { const x = b.x - (w >> 1), y = b.y - (h >> 1); return { x0: x, y0: y, x1: x + w - 1, y1: y + h - 1, bad: !canPlace(app.G, t.type, x, y, V.z, t.turn).tiles }; }
  const one = a.x === b.x && a.y === b.y;
  return { x0: a.x, y0: a.y, x1: b.x, y1: b.y, bad: one && !canPlace(app.G, t.type, b.x, b.y, V.z, t.turn).tiles };
}
export function applyTool(t, a, b) {
  const G = app.G, r = previewRect(t, a, b);
  if (t.k === 'aim') { t.fn(b.x, b.y, V.z); return; }
  if (t.k === 'desig') {
    const n = designate(G, t.t, r, V.z, t.depth, t.prio);
    if (!n) toast(NONE[t.t] || 'Nothing here to mark.');
    return;
  }
  if (t.k === 'erase') { if (!shrink(G, r, V.z)) toast('No area here.'); return; }
  if (t.k === 'zone') { paintZone(G, t, r); return; }
  raise(G, t, r);
}
const NONE = { dig: 'There is no rock here to dig.', chop: 'No trees here.', pick: 'No wild plants here.', smooth: 'Only bare stone can be smoothed.', unmake: 'Nothing built here.', cancel: 'No marks here.', dump: 'No goods here.', forbid: 'No goods here.', claim: 'No goods here.', melt: 'No metal goods here.' };
const NOZONE = { farm: 'Farms need soil or mud, clear of other areas.', pond: 'A pond needs a dug pit. Look at the level above the hole.' };
function paintZone(G, t, r) {
  const z = addZone(G, t.type, r, V.z, { cats: t.type === 'stock' && !t.into ? catsOf(t.pre) : undefined, into: t.into });
  if (!z) { toast(NOZONE[t.type] || 'Needs open floor that you have seen.'); return; }
  t.into = z.id; V.zone = z.id;
  drawDock();
}
function raise(G, t, r) {
  const B = BUILD[t.type], [w, h] = sizeOfB(t.type, t.turn), o = { turn: t.turn, mat: t.mat, ch: t.ch };
  if (w * h > 1) {
    const c = canPlace(G, t.type, r.x0, r.y0, V.z, t.turn);
    if (!c.tiles) { toast(c.why); return; }
    placeBuilding(G, t.type, r.x0, r.y0, V.z, o);
    lackOf(G, B);
    return;
  }
  let n = 0, why = '';
  const x0 = Math.min(r.x0, r.x1), y0 = Math.min(r.y0, r.y1), x1 = Math.max(r.x0, r.x1), y1 = Math.max(r.y0, r.y1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (n >= 200) break;
    const c = canPlace(G, t.type, x, y, V.z);
    if (c.tiles) { placeBuilding(G, t.type, x, y, V.z, o); n++; } else why = c.why;
  }
  if (!n) toast(why); else lackOf(G, B);
}
function lackOf(G, B) { // warn when a needed part is not in store
  const m = B.need.find(([k]) => !['any', 'rock', 'metal', 'weapon', 'log'].includes(k) && ![...ofType(G, k)].some(i => !i.res));
  if (m) toast(`Placed. It waits for ${needWord(m)}, and there is none in store.`, 1);
}
// ---------- menus ----------
const GROUPS = ['Workshops', 'Furniture', 'Structures', 'Defence', 'Machines', 'Farm'];
let grp = 'Workshops';
function buildMenu() {
  const list = () => Object.entries(BUILD).filter(([, b]) => b.grp === grp).map(([k, b]) => btn(`${pic(`b:${k}`)}<span class="grow"><b>${esc(b.n)}</b><small>${esc(b.d)}</small></span>`, 'place', { k, cls: 'li' })).join('');
  sheet('Build', list, { tall: 1, tabs: GROUPS.map(g => btn(g, 'bgrp', { k: g, cls: g === grp ? 'on' : '' })).join('') });
}
function areaMenu() {
  sheet('Areas', () => `<div class="grid">${Object.entries(ZONES).map(([k, z]) => card('area', k, `<i class="dot sm" style="background:rgb(${z.c})"></i> ${z.n}`, z.d)).join('')}</div><div class="row gap">${btn('Rub out areas', 'erase')}${btn('List areas', 'zonelist')}</div>`, { tall: 1 });
}
function matMenu() {
  const G = app.G, seen = {};
  for (const t of ['boulder', 'block', 'log']) for (const it of ofType(G, t)) if (!it.res) { const n = MATS[it.m].n; seen[n] = (seen[n] || 0) + 1; }
  const opts = [['', 'Any'], ['wood', 'Any wood'], ['stone', 'Any stone'], ...Object.entries(seen).sort((a, b) => b[1] - a[1]).map(([n, c]) => [n, `${n} (${c})`])];
  sheet('Build it from', () => `<div class="chips">${opts.map(([k, n]) => btn(esc(n), 'setmat', { k, cls: (V.tool && V.tool.mat || '') === k ? 'on' : '' })).join('')}</div>`);
}
const place = k => setTool({ k: 'build', type: k, turn: 0, mat: null, ch: 0 });
const desig = t => setTool({ k: 'desig', t, depth: 1, prio: 0 });
const edit = fn => () => { if (V.tool) { fn(V.tool); drawDock(); } };
on({
  dig: () => desig('dig'), build: () => { if (V.tool) setTool(null); buildMenu(); }, areas: () => { if (V.tool) setTool(null); areaMenu(); },
  bgrp: d => { grp = d.k; buildMenu(); }, place: d => place(d.k),
  area: d => setTool({ k: 'zone', type: d.k, pre: 'mixed', into: 0 }), erase: () => setTool({ k: 'erase' }),
  tpick: d => { V.tool.t = d.k; if (!['stair', 'dig', 'pit'].includes(d.k)) V.tool.depth = 1; const s = $('#tool .scroll').scrollLeft; drawDock(); $('#tool .scroll').scrollLeft = s; },
  tdepth: d => { V.tool.depth = Math.max(1, Math.min(20, V.tool.depth + +d.k)); drawDock(); },
  tprio: edit(t => { t.prio = t.prio === 1 ? -1 : t.prio + 1; }), tturn: edit(t => { t.turn = t.turn ? 0 : 1; }), tchan: d => { V.tool.ch = +d.k; drawDock(); },
  tpre: d => { V.tool.pre = d.k; V.tool.into = 0; drawDock(); }, tnew: edit(t => { t.into = 0; V.zone = 0; }), tmat: matMenu, setmat: d => { if (V.tool) V.tool.mat = d.k || null; hideSheet(); drawDock(); },
  tdone: () => setTool(null),
  pause: () => { app.paused = !app.paused; tickHud(true); }, speed: () => { const G = app.G; G.speed = SPEEDS[(SPEEDS.indexOf(G.speed) + 1) % SPEEDS.length]; app.paused = false; tickHud(true); },
  zup: () => app.level(1), zdown: () => app.level(-1), look: () => { V.ascii = !V.ascii; app.savePrefs(); drawDock(); tickHud(true); }, overlay: () => { V.zones = V.keepZones = !V.zones; tickHud(true); },
  alarm: () => { const G = app.G; G.alarm = !G.alarm; toast(G.alarm ? 'Alarm! Everyone goes inside, and all squads stand to.' : 'All clear.', G.alarm ? 2 : 0); tickHud(true); },
  close: closeSheet,
});
