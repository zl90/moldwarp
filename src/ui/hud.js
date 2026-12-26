// The heads-up display: status bar, level buttons, main menu, and the panel for the tool in use.
import { BUILD, ZONES, CHANNELS, CATS, BASE, D, MATS } from '../data.js';
import { DEFAULT_CATS } from '../sim/zones.js';
import { canPlace, sizeOfB } from '../sim/build.js';
import { folk, dateStr, hour, season, ofType } from '../sim/core.js';
import { countFood, countDrink } from '../sim/match.js';
import { an } from '../sim/units.js';
import { weatherName } from '../sim/life.js';
import { $, esc, btn, on, sheet, picCard, toast, hideSheet, closeSheet, pressing } from './dom.js';
import { app, V, num } from './state.js';
import { pic, paintAll } from './icons.js';
import { ic } from './glyphs.js';
import { planList, planPanel, planDrag, planDrop, runRow, layRun, RUNS } from './plans.js';
import { act, ours } from './act.js';
import { battleName, battleStat, battleDock, siegeBar } from './battle.js';
import { drawPeers } from './guild.js';
import { drawSky, drawCore, coreTouch, coreSize } from './gauge.js';
import { wearSeason, acorn, face } from './skin.js';

export const SPEEDS = [1, 2, 4, 8];
const NAV = [['dig', 'Dig', 'i:pick:#c0a080'], ['build', 'Build', 'b:mason'], ['areas', 'Areas', 'i:bin:#a87c48'], ['folk', 'Folk', 'f:mole'], ['stores', 'Stores', 'i:barrel:#a87c48'], ['news', 'News', 'i:book:#b06040'], ['more', 'More', 'i:gear:#c0b080']];
// In a shared realm the war map takes the place of the news, which move to the page behind More.
const nav = () => (app.link ? NAV.map(n => (n[0] === 'news' ? ['wmap', 'Realm', 'i:paper:#e8dcc0'] : n)) : NAV);
const away = () => !!app.link && !ours(); // on a battlefield, or in the burrow of somebody else
const clocked = () => !app.link || app.solo(); // nobody can stop the clock of a server
const halted = () => (app.link ? !app.link.speed : app.paused);
export function drawHud() {
  const G = app.G;
  $('#hud').innerHTML = `<div id="top"><canvas id="sky" width="22" height="22"></canvas><div class="info"><div class="nm" id="hname"></div><div class="st" id="hstat"></div></div>${clocked() ? btn('', 'pause', { id: 'hpause', aria: 'Pause or resume' }) + btn('', 'speed', { aria: 'Speed' }) : ''}</div>
  <div id="side"><div class="rail deep">${btn(ic('up'), 'zup', { aria: 'Up one level' })}<div id="core" role="slider" aria-label="Level" aria-orientation="vertical" aria-valuemin="${-BASE}" aria-valuemax="${D - 1 - BASE}"><canvas width="${coreSize[0]}" height="${coreSize[1]}"></canvas><span id="hz"></span></div>${btn(ic('down'), 'zdown', { aria: 'Down one level' })}</div><div class="rail">${btn('', 'look', { aria: 'Tiles or ASCII' })}${away() ? btn(ic('map'), 'wmap', { aria: 'War map' }) : btn(ic('areas'), 'overlay', { aria: 'Show areas' }) + btn(ic('bell'), 'alarm', { cls: 'al', aria: 'Alarm: everyone inside' })}</div></div><div id="peers" hidden></div><div id="dock"></div>`;
  coreTouch($('#core canvas'), z => { if (z !== V.z) app.level(z - V.z); });
  new ResizeObserver(() => { const d = $('#dock'); if (d) document.documentElement.style.setProperty('--dock', `${d.offsetHeight}px`); }).observe($('#dock'));
  new ResizeObserver(([e]) => { e.target.classList.toggle('tight', e.contentRect.height < 290); }).observe($('#side')); // no room for one column
  hadCore = '';
  drawPeers();
  drawDock();
  tickHud(true);
  return G;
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
  if (away()) { tickBattle(G, force); return; }
  const ms = folk(G), food = countFood(G), drink = countDrink(G), low = ms.length * 4, mood = ms.length ? ms.reduce((a, u) => a + u.mood, 0) / ms.length : 0;
  const h = Math.floor(hour(G)), z = V.z - BASE, lev = z > 0 ? `+${z}` : `${z}`;
  const st = (n, v, bad) => `<span class="${bad ? 'low' : ''}" title="${n}" aria-label="${n} ${v}"><canvas data-${SIGNS[n] ? 's' : 'own'}="${SIGNS[n] || n}"></canvas><b>${v}</b></span>`;
  const stat = st('folk', ms.length) + st('food', num(food), food < low) + st('drink', num(drink), drink < low) + st('mood', moodWord(mood), mood < 35) + st('wealth', num(G.wealth));
  const siege = siegeBar(G), bar = $('#siege');
  if (bar && bar.dataset.was !== siege && !pressing()) { bar.dataset.was = siege; bar.innerHTML = siege; }
  const key = [stat, h, G.weather.k, lev, halted(), paceNow(), G.alarm, V.ascii, V.zones, G.over].join();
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
const paceNow = () => (app.link ? app.link.speed || app.link.lastPace || 1 : app.G.speed);
function squeeze() { // a long name gets smaller letters
  const nm = $('#hname b'), wide = nm.scrollWidth / nm.clientWidth;
  if (wide > 1) nm.style.fontSize = `${Math.max(13, Math.floor(20 / wide))}px`;
}
function signs(lev) {
  $('#hz').textContent = lev;
  $('#side [data-a=look]').innerHTML = ic(V.ascii ? 'tiles' : 'letter');
  const p = $('#top [data-a=pause]');
  if (!p) return;
  p.innerHTML = ic(halted() ? 'play' : 'pause');
  p.classList.toggle('on', halted());
  $('#top [data-a=speed]').textContent = `×${paceNow()}`;
}
let lastDock = '';
function tickBattle(G, force) {
  const h = Math.floor(hour(G)), z = V.z - BASE, lev = z > 0 ? `+${z}` : `${z}`, stat = battleStat(G), dock = battleDock(G);
  tickCore(G);
  if (dock !== lastDock && !pressing()) drawDock();
  const key = ['battle', stat, h, lev, halted(), paceNow(), V.ascii, battleName(G)].join();
  if (key === last && !force) return;
  last = key;
  $('#hname').innerHTML = `<b>${esc(battleName(G))}</b><span>${h}:00 · ${weatherName(G)}</span>`;
  squeeze();
  $('#hstat').innerHTML = stat; $('#hstat').dataset.was = '';
  drawSky($('#sky'), G); wearSeason(season(G)); signs(lev);
}
export const moodWord = m => { if (m > 72) return 'joyful'; if (m > 58) return 'happy'; if (m > 45) return 'content'; return m > 30 ? 'uneasy' : 'grim'; };

// ---------- the dock: menu or tool ----------
const TOOLS = [['dig', 'Dig', 'i:pick:#c8d0dc'], ['stair', 'Shaft', 'b:stair'], ['ramp', 'Ramp', 'b:ramp'], ['pit', 'Pit', 'b:trap'], ['chop', 'Fell', 'i:axe:#c8d0dc'], ['pick', 'Gather', 'p:bush'], ['smooth', 'Smooth', 'i:block:#b0acb8'], ['unmake', 'Unbuild', 'i:maul:#a0a0ac'], ['cancel', 'Unmark', 'rub'], ['dump', 'Dump', 'i:barrow:#a87c48'], ['forbid', 'Forbid', 'bar'], ['claim', 'Claim', 'hand'], ['melt', 'Melt', 'melt']];
const signOf = s => (s.includes(':') ? pic(s) : ic(s));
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
  if (t.k === 'plan') return planPanel(t, matWord);
  const done = btn('Done', 'tdone', { cls: 'pri' });
  if (t.k === 'desig') {
    return `<p class="hint"><b>${TOOLS.find(q => q[0] === t.t)[1]}</b> ${HINT[t.t]}</p><div class="row scroll kit">${TOOLS.map(([k, n, s]) => btn(signOf(s) + n, 'tpick', { k, cls: k === t.t ? 'on' : '' })).join('')}</div>
    <div class="row gap">${t.t === 'stair' || t.t === 'dig' || t.t === 'pit' ? `<span class="lab">Depth</span>${btn(ic('minus'), 'tdepth', { k: -1, aria: 'Less depth' })}<b class="n">${t.depth}</b>${btn(ic('plus'), 'tdepth', { k: 1, aria: 'More depth' })}` : ''}<span class="grow"></span>${btn(PRIO.find(p => p[0] === t.prio)[1], 'tprio', { aria: 'Priority' })}${done}</div>`;
  }
  if (t.k === 'build') {
    const B = BUILD[t.type], need = B.need.map(n => needWord(n)).join(', ');
    const ch = CH.has(t.type) ? `<div class="row scroll">${CHANNELS.map((c, k) => btn('', 'tchan', { k, cls: `sw ${t.ch === k ? 'on' : ''}`, aria: `Channel ${k + 1}`, c })).join('')}</div>` : '';
    const mat = B.need.some(n => n[0] === 'any' || n[0] === 'rock') ? btn(matWord(t.mat), 'tmat') : '';
    return `<p class="hint"><b>${esc(B.n)}</b> ${esc(B.d)} Needs ${need}.</p>${ch}<div class="row gap">${btn(`${ic('left')} Others`, 'build')}${mat}${B.turn ? btn('Turn', 'tturn') : ''}${runRow(t)}<span class="grow"></span>${done}</div>`;
  }
  if (t.k === 'zone') {
    const Z = ZONES[t.type], pre = t.type === 'stock' && !t.fixed ? `<div class="row scroll">${Object.entries(PRESET).map(([k, p]) => btn(p[0], 'tpre', { k, cls: t.pre === k ? 'on' : '' })).join('')}</div>` : '';
    return `<p class="hint"><b>${Z.n}</b> ${Z.d} Drag to paint it.${t.into ? ' Drag again to make it larger.' : ''}</p>${pre}<div class="row gap">${btn(`${ic('left')} Others`, 'areas')}${t.into ? btn('Start another', 'tnew') : ''}<span class="grow"></span>${done}</div>`;
  }
  if (t.k === 'erase') return `<p class="hint"><b>Rub out</b> Drag over areas to remove them. Goods stay where they lie.</p><div class="row gap">${btn(`${ic('left')} Others`, 'areas')}<span class="grow"></span>${done}</div>`;
  return `<p class="hint"><b>${esc(t.title)}</b> ${esc(t.hint)}</p><div class="row gap"><span class="grow"></span>${done}</div>`;
}
const WORDS = { any: 'any stone, block or log', rock: 'stone or blocks', metal: 'a metal bar', boltthrower: 'ballista parts', stonethrower: 'catapult parts', gear: 'a cogset', log: 'a log', cage: 'a cage', quern: 'a quern', weapon: 'a weapon', boulder: 'a boulder' };
export const needWord = n => WORDS[n[0]] || an(n[0]);
const matWord = m => { if (m === 'blocks') return 'Blocks only'; if (m === 'stone') return 'Any stone'; if (!m) return 'Any material'; return m[0].toUpperCase() + m.slice(1); };
const CH = new Set(['gate', 'portcullis', 'banner', 'lever', 'plate', 'drawbridge', 'spikes', 'stop', 'cog']);
export function drawDock() {
  const d = $('#dock');
  if (!d) return;
  if (away()) { const s = d.querySelector('.scroll'), x = s ? s.scrollLeft : 0; lastDock = battleDock(app.G); d.innerHTML = `<div id="tool" class="war">${lastDock}</div>`; if (x && d.querySelector('.scroll')) d.querySelector('.scroll').scrollLeft = x; return; }
  d.innerHTML = V.tool ? `<div id="tool">${toolPanel(V.tool)}</div>` : `<div id="siege"></div><div id="nav">${nav().map(([a, n, s]) => btn(`${pic(s)}${n}`, a)).join('')}</div>`;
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
  if (t.k === 'desig') act('mark', { t: t.t, r, z, depth: t.depth, prio: t.prio }, n => { if (!n) toast(NONE[t.t] || 'Nothing here to mark.'); });
  else if (t.k === 'erase') act('shrink', { r, z }, n => { if (!n) toast('No area here.'); });
  else if (t.k === 'zone') paintZone(t, r);
  else raise(t, r);
}
const NONE = { dig: 'There is no rock here to dig.', chop: 'No trees here.', pick: 'No wild plants here.', smooth: 'Only bare stone can be smoothed.', unmake: 'Nothing built here.', cancel: 'No marks here.', dump: 'No goods here.', forbid: 'No goods here.', claim: 'No goods here.', melt: 'No metal goods here.' };
const NOZONE = { farm: 'Farms need soil or mud, clear of other areas.', pond: 'A pond needs a dug pit. Look at the level above the hole.' };
function paintZone(t, r) {
  act('zone', { type: t.type, r, z: V.z, cats: t.type === 'stock' && !t.into ? catsOf(t.pre) : undefined, into: t.into }, id => {
    if (!id) { toast(NOZONE[t.type] || 'Needs open floor that you have seen.'); return; }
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
  if (m) toast(`Placed. It waits for ${needWord(m)}, and there is none in store.`, 1);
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
const AREA = { stock: 'i:bin:#a87c48', farm: 'p:crop2:#e0c060', hall: 'b:table', hospital: 'i:splint:#d8c8a0', tavern: 'i:mug:#c0a070', temple: 'b:altar', library: 'b:bookcase', barracks: 'b:dummy', range: 'b:target', pasture: 'p:bush', pond: 'i:bucket:#a87c48', dump: 'i:bone', jail: 'i:cage:#a0a0ac', fishing: 'i:fish:#80a8c0', tomb: 'b:coffin', museum: 'b:pedestal', guild: 'i:idol:#d8a840', burrow: 'b:door' };
function areaMenu() {
  sheet('Areas', () => `<div class="grid">${Object.entries(ZONES).map(([k, z]) => picCard('area', `<i class="tint" style="background:rgb(${z.c})">${pic(AREA[k])}</i>`, z.n, z.d, { k })).join('')}</div><div class="row gap">${btn('Rub out areas', 'erase')}${btn('List areas', 'zonelist')}</div>`, { tall: 1 });
}
function matMenu() {
  const G = app.G, seen = {};
  for (const t of ['boulder', 'block', 'log']) for (const it of ofType(G, t)) if (!it.res) { const n = MATS[it.m].n; seen[n] = (seen[n] || 0) + 1; }
  const opts = [['', 'Any'], ['wood', 'Any wood'], ['stone', 'Any stone'], ['blocks', 'Blocks only'], ...Object.entries(seen).sort((a, b) => b[1] - a[1]).map(([n, c]) => [n, `${n} (${c})`])];
  sheet('Build it from', () => `<div class="chips">${opts.map(([k, n]) => btn(esc(n), 'setmat', { k, cls: (V.tool && V.tool.mat || '') === k ? 'on' : '' })).join('')}</div>`);
}
const place = k => setTool({ k: 'build', type: k, turn: 0, mat: null, ch: 0 });
const desig = t => setTool({ k: 'desig', t, depth: 1, prio: 0 });
const edit = fn => () => { if (V.tool) { fn(V.tool); drawDock(); } };
on({
  dig: () => desig('dig'), build: () => { if (V.tool) setTool(null); buildMenu(); }, areas: () => { if (V.tool) setTool(null); areaMenu(); },
  plans: () => { if (V.tool) setTool(null); grp = 'Plans'; buildMenu(); }, bgrp: d => { grp = d.k; buildMenu(); }, place: d => place(d.k),
  area: d => setTool({ k: 'zone', type: d.k, pre: 'mixed', into: 0 }), erase: () => setTool({ k: 'erase' }),
  tpick: d => { V.tool.t = d.k; if (!['stair', 'dig', 'pit'].includes(d.k)) V.tool.depth = 1; const s = $('#tool .scroll').scrollLeft; drawDock(); $('#tool .scroll').scrollLeft = s; },
  tdepth: d => { V.tool.depth = Math.max(1, Math.min(20, V.tool.depth + +d.k)); drawDock(); },
  tprio: edit(t => { t.prio = t.prio === 1 ? -1 : t.prio + 1; }), tturn: edit(t => { t.turn = t.turn ? 0 : 1; }), tchan: d => { V.tool.ch = +d.k; drawDock(); },
  tpre: d => { V.tool.pre = d.k; V.tool.into = 0; drawDock(); }, tnew: edit(t => { t.into = 0; V.zone = 0; }), tmat: matMenu, setmat: d => { if (V.tool) V.tool.mat = d.k || null; hideSheet(); drawDock(); },
  tdone: () => setTool(null),
  pause: () => { if (app.link) { app.halt(); return; } app.paused = !app.paused; tickHud(true); }, speed: () => { if (app.link) { app.pace(SPEEDS[(SPEEDS.indexOf(paceNow()) + 1) % SPEEDS.length]); return; } const G = app.G; G.speed = SPEEDS[(SPEEDS.indexOf(G.speed) + 1) % SPEEDS.length]; app.paused = false; tickHud(true); },
  zup: () => app.level(1), zdown: () => app.level(-1), look: () => { V.ascii = !V.ascii; app.savePrefs(); drawDock(); tickHud(true); }, overlay: () => { V.zones = V.keepZones = !V.zones; tickHud(true); },
  alarm: () => act('alarm', {}, up => { toast(up ? 'Alarm! Everyone goes inside, and all squads stand to.' : 'All clear.', up ? 2 : 0); tickHud(true); }),
  close: closeSheet,
});
