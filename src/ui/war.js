// The war map: one world map that everybody on the server looks at. Send war parties over it, go to battles, and take land.
// The code says host, and the player reads war party. The code says realm, and the player reads world.
import { $, esc, cap, btn, on, fire, sheet, hideSheet, redraw, toast, pressing } from './dom.js';
import { app, V, num } from './state.js';
import { ours } from './act.js';
import { ic } from './glyphs.js';
import { pic, paintAll } from './icons.js';
import { WorldMap, LAYERS, keyOf } from './worldmap.js';
import { setup, factsOf, clearScreen } from './setup.js';
import { hooks, legends, setLegendWorld } from './legends.js';
import { siteInfo } from '../world/site.js';
import { useWorld, WW, wx, wy, wdist } from '../world/dims.js';
import { BIOMES } from '../data/biomes.js';
import { PEOPLES } from '../world/peoples.js';
import { route, lengthOf, apart } from '../realm/map.js';
import { guardOf, hostLimit } from '../realm/state.js';
import { helpBox, callBoxes, openTo, guildLine } from './guild.js';
import { ownerOf, isLand, dareHere, landBody, landLine, claimWord, canPay, whyNot, rankName, marks, guess, GEM, buildWord } from './lands.js';

const st = { sel: -1, layer: 'war', map: null, tab: 'news', html: '', at: 0, from: 0, pick: 0, to: -1, goal: '', chosen: new Set(), home: null, walk: null };
const link = () => app.link, W_ = () => link().world;
const here = () => !!$('.warscr');
const count = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
export function lasts(beats) { // a beat is a second at the common speed, and a minute is a day in the burrow
  const s = Math.max(1, Math.ceil(beats));
  if (s < 90) return count(s, 'second');
  return s < 5400 ? count(Math.round(s / 60), 'minute') : count(Math.round(s / 3600), 'hour');
}

// ---------- reading the chart ----------
const hosts = () => link().all('h'), sides = () => link().all('s'), fights = () => link().all('f'), sieges = () => link().all('g');
const side = id => link().sideOf(id), hostOf = id => link().map.get(`h${id}`), mine = h => h.side === link().side, me = () => link().mine;
const friend = h => { const s = side(h.side); return !!s && !!me() && s.team === me().team; };
const nameOf = id => { const s = side(id); return s ? s.n : 'Raiders'; }, whoIs = h => (guards(h) ? h.n : nameOf(h.side));
const landMap = () => { const m = new Map(); for (const s of sides()) for (const sq of s.land || []) m.set(sq, s); return m; };
const townAt = sq => { const w = W_(), id = w.siteAt[sq]; if (id === undefined) return null; const s = w.sites[id], t = link().map.get(`t${id}`); return { s, side: t ? t.side : 0, pop: t ? t.pop : s.pop }; };
const seatAt = sq => sides().find(s => s.kind === 'player' && s.seat === sq);
const regionOf = sq => cap(W_().regions[W_().region[sq]].n);
const guards = h => h.lot >= 0; // those who live on some land and defend it
const placeOf = sq => { const b = seatAt(sq), t = townAt(sq); if (b) return b.n; return t && t.pop > 0 ? t.s.n : regionOf(sq); };
const wayLeft = h => (h.path.length ? h.due - link().now + lengthOf(W_(), h.path[0], h.path.slice(1)) : 0);
const seated = () => { const m = me(); return !!m && m.seat !== null; };
const doing = {
  camp: h => { if (h.claim) return `claiming this land. It is theirs in ${lasts(h.claim - link().now)}`; if (h.work) return buildWord(h.at, h.work); if (h.at === (side(h.side) || {}).seat) return 'at your gate, waiting for you to send them somewhere'; return h.stay ? `standing guard outside ${placeOf(h.at)}` : 'in camp'; },
  march: h => `on the way to ${placeOf(h.path[h.path.length - 1])}, ${lasts(wayLeft(h))} away`,
  siege: h => { const g = sieges().find(q => q.hosts.includes(h.id)); return g ? `outside the enemy gate. The attack starts in ${lasts(g.due - link().now)}` : 'outside the enemy gate'; },
  field: () => 'in a battle', inside: h => { const b = seatAt(h.at); return b && friend(h) && me() && b.team === me().team ? `visiting ${b.n}` : `attacking ${b ? b.n : 'a burrow'}`; }, mustering: () => 'getting ready', guard: () => 'guarding the town', home: () => 'going back inside',
};
export const stateOf = h => (doing[h.k] ? doing[h.k](h) : 'in camp');

// ---------- the picture ----------
function under(x, C) { // whose land is whose
  if (st.layer !== 'war' && st.layer !== 'dare') return;
  const land = landMap();
  for (const [sq, s] of land) {
    const X = wx(sq) * C, Y = wy(sq) * C;
    if (st.layer === 'war') { x.fillStyle = `${s.col}58`; x.fillRect(X, Y, C, C); }
    x.fillStyle = s.col;
    for (const [dx, dy, a, b, c, d] of [[-1, 0, 0, 0, 1.5, C], [1, 0, C - 1.5, 0, 1.5, C], [0, -1, 0, 0, C, 1.5], [0, 1, 0, C - 1.5, C, 1.5]]) {
      const nx = wx(sq) + dx, o = nx < 0 || nx >= WW ? null : land.get(sq + dx + dy * WW);
      if (o !== s) x.fillRect(X + a, Y + b, c, d);
    }
  }
}
const whereIs = (h, C) => { // a host that marches glides from one square to the next
  let X = (wx(h.at) + .5) * C, Y = (wy(h.at) + .5) * C;
  if (h.k === 'march' && h.path.length) { const p = Math.max(0, Math.min(1, (link().now - h.since) / Math.max(1, h.due - h.since))) * .8; X += (wx(h.path[0]) + .5 - (wx(h.at) + .5)) * C * p; Y += (wy(h.path[0]) - wy(h.at)) * C * p; }
  return [X, Y];
};
function banner(x, X, Y, col, n, own) {
  x.fillStyle = '#120c0a'; x.fillRect(X - 5, Y - 9, 2, 13); x.fillRect(X - 4, Y - 10, 11, 9);
  x.fillStyle = col; x.fillRect(X - 3, Y - 9, 9, 7);
  if (own) { x.fillStyle = '#fff4c0'; x.fillRect(X - 3, Y - 9, 9, 1); x.fillRect(X - 3, Y - 3, 9, 1); }
  x.font = 'bold 6px ui-monospace, Menlo, monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#120c0a'; x.fillText(n > 99 ? '99' : `${n}`, X + 1.5, Y - 5.2);
}
function over(x, C) {
  const beat = Math.floor(performance.now() / 420) % 2, l = hosts();
  marks(x, C, st.map);
  for (const s of sides()) if (s.seat !== null && s.seat !== undefined && (s.kind === 'player' || !s.dead)) seat(x, s, C);
  for (const h of l) if (h.path.length && (friend(h) || h.id === st.from)) {
    x.strokeStyle = side(h.side) ? side(h.side).col : '#ccc'; x.lineWidth = 1.6; x.setLineDash([3, 2]);
    x.beginPath(); x.moveTo(...whereIs(h, C));
    for (const sq of h.path) x.lineTo((wx(sq) + .5) * C, (wy(sq) + .5) * C);
    x.stroke(); x.setLineDash([]);
  }
  const at = new Map();
  for (const h of l) if (h.k !== 'home' && h.k !== 'mustering') { const [X, Y] = whereIs(h, C), n = at.get(h.at) || 0; at.set(h.at, n + 1); banner(x, X + n * 4, Y - n * 2, side(h.side) ? side(h.side).col : '#a86848', h.c, mine(h)); }
  for (const g of sieges()) ring(x, g.at, C, '#ff7040', beat);
  for (const f of fights()) { ring(x, f.at, C, '#ffe060', !beat); swords(x, f.at, C); }
}
function seat(x, s, C) {
  const X = wx(s.seat) * C, Y = wy(s.seat) * C;
  if (s.kind === 'lord') { x.fillStyle = '#120c0a'; x.fillRect(X + 1, Y, 10, 5); x.fillStyle = s.col; for (const k of [0, 4, 8]) x.fillRect(X + 1 + k, Y, 2, 4); x.fillRect(X + 1, Y + 3, 10, 2); return; }
  x.fillStyle = '#120c0a'; x.fillRect(X, Y + 1, 12, 11);
  x.fillStyle = s.col; x.fillRect(X + 2, Y + 4, 8, 7); x.fillRect(X + 3, Y + 2, 6, 2);
  x.fillStyle = '#120c0a'; x.fillRect(X + 4, Y + 6, 4, 5);
  if (s.id === link().side) { x.strokeStyle = '#fff4c0'; x.lineWidth = 1; x.strokeRect(X - .5, Y + .5, 13, 12); }
}
function ring(x, sq, C, c, big) { x.strokeStyle = c; x.lineWidth = 1.5; x.beginPath(); x.arc((wx(sq) + .5) * C, (wy(sq) + .5) * C, C * (big ? .95 : .75), 0, 7); x.stroke(); }
function swords(x, sq, C) {
  const X = (wx(sq) + .5) * C, Y = (wy(sq) + .5) * C;
  for (const [c, w] of [['#120c0a', 3], ['#f4f4ff', 1.4]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(X - 4, Y - 4); x.lineTo(X + 4, Y + 4); x.moveTo(X + 4, Y - 4); x.lineTo(X - 4, Y + 4); x.stroke(); }
}
const labels = () => sides().filter(s => s.seat !== null && s.seat !== undefined && !(s.kind === 'lord' && s.dead)).map(s => [s.seat, s.n, s.kind === 'lord' ? 30 : 60, s.kind === 'lord' ? '#ff9a88' : s.col]);

// ---------- the screen ----------
const SHOWN = [['war', 'Owners'], ['dare', 'Danger'], ...LAYERS.filter(l => ['biome', 'civ', 'el', 'wild', 'rock'].includes(l[0]))];
export function show(sq) {
  const L = link();
  if (!L || !L.world) return;
  useWorld(L.world); setLegendWorld(L.world); hideSheet();
  if (V.tool) app.setTool(null);
  hooks.showOnMap = i => { hideSheet(); if (!here()) show(i); else { pickSquare(i); st.map.closer(3); st.map.centre(i); } };
  if (sq !== undefined) { st.sel = sq; st.pick = 0; }
  $('#screen').innerHTML = `<div class="full mapscr warscr"><header>${btn(ic('left'), 'r_back', { aria: 'Back' })}<h2>War map</h2>${btn('News', 'r_news')}${seated() ? btn('My burrow', 'r_home', { cls: 'pri' }) : ''}</header><canvas id="wmap" class="wmap"></canvas><div class="row scroll layers">${SHOWN.map(([k, n]) => btn(n, 'r_layer', { k, cls: st.layer === k ? 'on' : '' })).join('')}${btn('Letters', 'r_ascii', { cls: V.ascii ? 'on' : '' })}</div><div id="lkey" class="legend"></div><div class="body" id="below"></div></div>`;
  const first = !st.map || st.map.w !== L.world, old = st.map, m = st.map = new WorldMap($('#wmap'), L.world);
  $('#wmap').map = m; m.under = under; m.over = over; m.more = labels; m.onPick = (x, y) => pickSquare(x + y * WW); m.ascii = V.ascii;
  if (first) st.sel = sq ?? -1; else { m.zoom = old.zoom; m.x = old.x; m.y = old.y; }
  m.layer = st.layer === 'war' ? 'biome' : st.layer; m.sel = st.sel;
  m.resize();
  if (first || sq !== undefined) { const c = sq ?? (seated() ? me().seat : (W_().ww >> 1) + (W_().wh >> 1) * W_().ww); if (seated() || sq !== undefined) m.closer(3); m.centre(c); }
  key(); panel(true);
}
function overall() { // from the ground: the whole situation, with the place that we come from in the middle
  const sq = placeNow();
  st.sel = -1; st.pick = 0; show();
  if (sq < 0 && !seated()) return;
  st.map.closer(3); st.map.centre(sq >= 0 ? sq : me().seat);
}
export const close = () => { if (here()) clearScreen(); };
app.warMap = sq => show(sq);
function key() {
  const lord = sides().find(s => s.kind === 'lord' && !s.dead), l = st.layer === 'war' ? [...(seated() ? [[me().col, 'your land']] : []), ...(lord ? [[lord.col, 'enemy warlord land']] : []), ['#ffe060', 'battle'], [GEM, 'landmark']] : keyOf(W_(), st.layer), e = $('#lkey');
  e.innerHTML = l.map(([c, n]) => `<span><i style="background:${c}"></i>${esc(cap(n))}</span>`).join(''); e.hidden = !l.length;
}
function pickSquare(sq) { if (st.pick) { const k = st.pick; st.pick = 0; st.sel = sq; st.map.sel = sq; st.map.draw(); panel(true); sendTo(sq, k); return; } st.sel = sq; st.map.sel = sq; st.map.draw(); panel(true); }
// The same with keys: the arrows move the yellow square, and Enter chooses it when a place is asked for.
export function step(dx, dy) {
  const m = st.map, w = W_(), mid = seated() ? me().seat : (w.ww >> 1) + (w.wh >> 1) * w.ww, from = m.sel >= 0 ? m.sel : mid, x = Math.max(0, Math.min(w.ww - 1, from % w.ww + dx)), y = Math.max(0, Math.min(w.wh - 1, Math.floor(from / w.ww) + dy));
  if (st.pick) { m.sel = x + y * w.ww; m.draw(); } else pickSquare(x + y * w.ww);
  m.reveal(m.sel);
}
export function choose() { if (!st.pick || st.map.sel < 0) return false; pickSquare(st.map.sel); return true; }
export function pan(dx, dy) { st.map.x += dx / st.map.scale; st.map.y += dy / st.map.scale; st.map.clamp(); st.map.draw(); }
export function zoom(f) { const c = st.map.cv; st.map.zoomAt(c.clientWidth / 2, c.clientHeight / 2, f); }
export function refresh() { followWalk(); if (here()) panel(); if ($('#chatlog')) $('#chatlog').innerHTML = chatRows(); }
let drawn = 0;
export function frame(now) { // called for each frame while the war map is open
  if (!here() || now - drawn < 160 || st.map.g) return;
  drawn = now;
  st.map.draw();
  if (now - st.at > 900) panel();
}
function panel(fresh) {
  const e = $('#below');
  if (!e || (!fresh && pressing())) return;
  st.at = performance.now();
  const h = st.sel >= 0 ? squareBody(st.sel) : overview();
  if (!fresh && h === st.html) return;
  const y = e.scrollTop;
  st.html = h; e.innerHTML = h; e.scrollTop = fresh ? 0 : y;
  paintAll(e);
}

// ---------- the panel below: everything of ours ----------
const dot = c => `<i class="dot" style="background:${esc(c)}"></i>`;
const fightRow = f => { const l = f.hosts.map(hostOf).filter(Boolean), s = [...new Set(l.map(whoIs))]; return btn(`${pic('i:sword:#c8d0dc')}<span class="grow"><b>Battle ${esc(near(f.at))}</b><small class="whole">${esc(s.join(' against '))}</small></span>${l.some(friend) ? '<em class="gold">your side</em>' : ''}`, 'r_sq', { k: f.at, cls: 'li' }); };
const near = sq => { const t = townAt(sq), b = seatAt(sq); return b || (t && t.pop > 0) ? `at ${placeOf(sq)}` : `in ${W_().regions[W_().region[sq]].n}`; };
const mineOut = () => hosts().filter(h => mine(h) && !guards(h) && h.k !== 'home'), mostOut = () => hostLimit(link().realm, me());
const picking = () => `<div class="box"><p><b class="gold">Tap a place on the map.</b> ${st.pick === 'new' ? 'After that, you choose which squads go there.' : `${esc((hostOf(st.pick) || { n: 'The war party' }).n)} will go there.`}</p>${btn('Cancel', 'r_nopick')}</div>`;
// The living warlords first, the nearest at the top.
const closest = (l, at) => l.map(s => [s.dead || s.seat === null ? 1e6 : wdist(s.seat, at), s]).sort((a, b) => a[0] - b[0]).map(q => q[1]);
function overview() {
  const m = me(), lords = sides().filter(s => s.kind === 'lord'), alive = lords.filter(s => !s.dead), down = app.offline() ? '<p class="ill">No connection to the server. Trying again…</p>' : '';
  if (!seated()) {
    const help = openTo().length || link().person?.guild ? together() : '';
    return `${down}${help}${help ? '<h3>Start your own burrow</h3>' : ''}<p><b>Choose where to start your burrow.</b> Tap a place on the map, or let the game pick a good one.</p><div class="row wrap gap">${btn('Pick a good place for me', 'r_spot', { cls: 'pri' })}${btn('World history', 'r_tale')}</div><p class="dim">${alive.length === 1 ? 'One enemy warlord rules' : `${alive.length} enemy warlords rule`} parts of this map. Their land is dark red or purple. Start far away from it.</p>${m && m.seat === null && !m.roam ? `<p class="ill">${esc(m.n)} is lost, because nobody there survived. You can start a new burrow.</p>` : ''}
    ${help ? '' : together()}`;
  }
  const own = mineOut(), foes = hosts().filter(h => !friend(h) && h.path.length && h.path[h.path.length - 1] === m.seat), siege = sieges().find(g => g.side === m.id);
  return `${down}${helpBox()}${st.pick ? picking() : ''}${siege ? `<div class="box"><p class="ill"><b>${esc(nameOf(siege.by))} is outside your gate.</b> ${siege.k === 'camp' ? `The attack starts in ${lasts(siege.due - link().now)}.` : 'They are inside your burrow now!'}</p></div>` : ''}${foes.map(h => `<p class="ill">${esc(h.n)} (${count(h.c, 'enemy', 'enemies')}) will attack your burrow in ${lasts(wayLeft(h))}.</p>`).join('')}
  ${callBoxes()}
  ${st.pick ? '' : `<div class="row wrap">${btn('Send out squads', 'r_raise', { cls: 'pri', off: !!siege })}${btn('Guild', 'guild')}</div>${siege ? '<p class="dim">Nobody can leave while enemies are at your gate.</p>' : ''}`}
  <h3>Your war parties</h3>${own.map(h => hostCard(h, hosts().filter(q => q.at === h.at), 1)).join('') || '<p class="dim">None are out. A war party is one or more of your squads, sent out to fight, claim land or visit a friend.</p>'}
  ${fights().length ? `<h3>Battles now</h3>${fights().map(fightRow).join('')}` : ''}
  <h3>Your burrow</h3><p class="dim">${esc(m.n)}: ${count(m.folk, 'mole')}, ${count(m.land.length, 'square')} of land, score ${num(m.score)}. Tap News, then Players, to compare scores.</p>${landLine()}
  <h3>Enemy warlords</h3>${closest(lords, m.seat).slice(0, 6).map(s => btn(`${pic(`v:${s.lord.sp}`)}<span class="grow"><b>${esc(s.n)}</b><small>${s.dead ? 'defeated' : `rules ${esc(s.seat === null ? 'no town' : placeOf(s.seat))} and ${count(s.land.length, 'square')} of land`}</small></span>`, 'r_sq', { k: s.seat ?? m.seat, cls: 'li' })).join('')}${lords.length > 6 ? `<p class="dim">These are the nearest. ${count(alive.length, 'warlord')} in the whole world.</p>` : ''}
  <div class="row wrap gap">${btn('World history', 'r_tale')}${btn('How war works', 'r_help')}${btn('Quit to title', 'r_leave')}</div>`;
}

function together() { // for those who have no burrow: help somebody, or join a guild
  return `${callBoxes()}<h3>Or build with a friend</h3>${openTo().map(s => btn(`${dot(s.col)}<span class="grow"><b>${esc(s.n)}</b><small>${esc(s.who)} lets you build here</small></span>${ic('right')}`, 'g_play', { k: s.id, cls: 'li' })).join('')}<p class="dim">You do not need your own burrow to play. You can also build in the burrow of a friend. Join their guild first, then ask them to let you build.</p><div class="row wrap gap">${btn('Guild', 'guild')}</div>`;
}

// ---------- the panel below: one square ----------
const known = new Map();
function infoOf(sq) { const w = W_(), k = `${w.seed}:${sq}`; if (!known.has(k)) { if (known.size > 400) known.clear(); known.set(k, siteInfo(w, sq % w.ww, Math.floor(sq / w.ww))); } return known.get(k); }
const ways = new Map();
function wayTo(h, sq) { // how long this host needs to that square
  const k = `${W_().seed}:${h.at}:${sq}`;
  if (!ways.has(k)) { if (ways.size > 300) ways.clear(); ways.set(k, lengthOf(W_(), h.at, route(W_(), h.at, sq))); }
  return ways.get(k);
}
const visiting = h => h.k === 'inside' && !!seatAt(h.at) && friend(h) && !sieges().some(g => g.hosts.includes(h.id)) && seatAt(h.at).team === (side(h.side) || {}).team;
const free = h => visiting(h) || !['mustering', 'home', 'field', 'inside'].includes(h.k);
function squareBody(sq) {
  const w = W_(), s = infoOf(sq), m = me(), town = townAt(sq), b = seatAt(sq), owner = landMap().get(sq), f = fights().find(q => q.at === sq), l = hosts().filter(h => h.at === sq && h.k !== 'mustering' && h.k !== 'home'), g = sieges().find(q => q.at === sq);
  const mark = town && town.pop > 0 ? `${cap(town.s.n)}` : regionOf(sq);
  let h = `<div class="row"><h3 class="grow h0">${esc(b ? b.n : mark)}</h3>${btn('Close', 'r_all')}</div><p class="dim">${esc(BIOMES[w.biome[sq]].n)}. ${owner ? `${dot(owner.col)} This land belongs to ${esc(owner.n)}.` : 'Nobody owns this land.'}</p>`;
  const land = seated() && isLand(sq) ? landBody(sq) : '';
  if (f) h += `<div class="box"><p><b class="gold">There is a battle here now.</b> ${esc([...new Set(f.hosts.map(hostOf).filter(Boolean).map(whoIs))].join(' against '))}.</p>${l.some(friend) ? btn('Go to the battle', 'r_watch', { k: sq, cls: 'pri' }) : '<p class="dim">To watch or fight, send squads here.</p>'}</div>`;
  if (b) h += burrowBody(b, m, g, l);
  if (town && town.pop > 0) h += townBody(town, m);
  const cards = l.length ? `<h3>War parties here</h3>${l.map(q => hostCard(q, l)).join('')}` : '';
  const tail = b && !(m && b.id === m.id && !link().helping) ? guildLine(b) : '';
  if (seated()) h += l.some(q => mine(q) && !guards(q)) ? cards + sendBody(sq, town, b, m, f) + land : sendBody(sq, town, b, m, f) + land + cards; else h += (!b && !(town && town.pop > 0) ? settleBody(sq, s, owner) : '') + (b && m && b.team === m.team && b.id !== m.id && peek(b) ? `<div class="row wrap gap">${peek(b)}</div>` : '') + cards;
  return h + tail + `<h3>About this place</h3>${factsOf(w, s)}`;
}
function settleBody(sq, s, owner) {
  const why = spotBar(sq, s, owner);
  return why ? `<p class="ill">${why}</p>` : btn('Start my burrow here', 'r_settle', { k: sq, cls: 'pri wide' });
}
function spotBar(sq, s, owner) { // the same rules as in the core, told before the player packs the cart
  const w = W_();
  if (!s.ok) return 'You cannot start a burrow here. Choose open land.';
  if (owner && owner.kind === 'player') return 'This land belongs to another player. Choose another place.';
  if (sides().some(q => q.kind === 'player' && q.seat !== null && apart(w, q.seat, sq) < 3)) return 'Another burrow is too close. Choose a place at least 3 squares away from it.';
  if (sides().some(q => q.kind === 'lord' && !q.dead && q.seat !== null && apart(w, q.seat, sq) < 4)) return 'This is too close to an enemy warlord. Choose a place at least 4 squares away.';
  return hosts().some(h => h.at === sq) ? 'A war party is camping here. Choose another place.' : '';
}
function burrowBody(b, m, g, l) {
  if (m && b.id === m.id && !link().helping) return `<p>This is your burrow.</p><div class="row wrap gap">${btn('Send out squads', 'r_raise', { cls: 'pri' })}</div>${guildLine(b)}`;
  const ally = !!m && b.team === m.team;
  let h = `<p>${esc(b.who)} plays here. ${count(b.folk, 'mole')}, ${count(b.guard, 'fighter')}, score ${num(b.score)}. ${b.awake ? 'Online now.' : 'Offline, so the burrow is paused.'}</p>`;
  if (g) h += `<p class="ill">${esc(nameOf(g.by))} is attacking it. ${g.k === 'camp' ? `The fight starts in ${lasts(g.due - link().now)}.` : 'They are inside.'}</p>`;
  if (!ally && l.some(q => mine(q) && q.k === 'inside')) h += btn('Go to the fight', 'r_watch', { k: b.seat, cls: 'pri' });
  return h;
}
const townLord = t => { const s = t.side && side(t.side); return s && s.kind === 'lord' ? s : null; };
const foul = t => (t.side ? !!side(t.side) && !!me() && side(t.side).team !== me().team : !!PEOPLES[W_().civs[t.s.civ].p].foe);
const kind = k => (k === 'warrens' ? 'the warrens' : `a ${k}`);
function townBody(t) {
  const P = PEOPLES[W_().civs[t.s.civ].p], o = t.side ? side(t.side) : null, lord = townLord(t), pop = count(t.pop, 'inhabitant');
  if (o && o.id === link().side) return `<p>${pop}. This town is yours. It sends you goods every 7 days.</p>`;
  if (!foul(t)) return `<p>${pop}. ${o ? `It belongs to ${esc(o.n)}, your ally.` : `It is ${kind(t.s.kind)} of ${P.n}. They are peaceful, and you cannot attack them.`}</p>`;
  const who = o ? `It belongs to ${esc(o.n)}.` : `It is ${kind(t.s.kind)} of hostile ${P.n}.`;
  return `<p>${pop}. ${who}${o && o.kind === 'player' ? '' : ` About ${guardOf(t.pop, lord && !lord.dead)} fighters defend it${lord && !lord.dead ? `, led by ${esc(lord.n)}` : ''}. Win the battle, and the town is yours.`}</p>`;
}
// One war party, with everything that its player can do with it now. short: the list of all parties, where a tap on the name finds it on the map.
function hostCard(h, l, short) {
  const o = side(h.side), own = mine(h) && !guards(h), can = own && free(h), away = seated() && h.at !== me().seat, inn = visiting(h), host = seatAt(h.at), pal = own && host && host.id !== h.side && host.team === me().team;
  const mate = own && h.k === 'camp' && l.find(q => q !== h && mine(q) && q.k === 'camp'), b = [];
  if (own && h.k === 'field') b.push(btn('Go to the battle', 'r_watch', { k: h.at, cls: 'pri' }));
  if (own && h.k === 'inside' && !inn) b.push(btn('Go to the fight', 'r_watch', { k: h.at, cls: 'pri' }));
  if (own && (inn || (h.k === 'camp' && away && !h.stay))) b.push(btn('Go to them', 'r_watch', { k: h.at, cls: 'pri' }));
  if (can && !away && h.k === 'camp') b.push(btn('Back into the burrow', 'r_send', { k: h.id, to: h.at, cls: 'pri' }));
  if (own && h.k === 'camp' && !h.claim && claimable(h.at)) b.push(btn('Claim this land', 'r_claim', { k: h.id, cls: 'pri' }));
  if (pal && h.k === 'camp' && h.stay) b.push(btn('Go inside', 'r_visit', { k: h.id, cls: 'pri' }));
  if (can && away && h.path[h.path.length - 1] !== me().seat) b.push(btn('Bring home', 'r_send', { k: h.id, to: me().seat }));
  if (can) b.push(btn('Send elsewhere', 'r_where', { k: h.id }));
  if (own && h.k === 'march') b.push(btn('Stop and camp', 'r_halt', { k: h.id }));
  if (pal && h.loot && (inn || h.k === 'camp')) b.push(btn(`Give the loot to ${esc(host.who)}`, 'r_gift', { k: h.id }));
  if (own && inn) b.push(btn('Wait outside', 'r_visit', { k: h.id, out: 1 }));
  if (mate) b.push(btn(`Merge with ${esc(mate.n)}`, 'r_merge', { k: mate.id, w: h.id }));
  if (can) b.push(btn('Rename', 'r_name', { k: h.id }));
  if (!own && host && host.id === link().side && inn) b.push(btn('Ask them to leave', 'r_shoo', { k: h.id }));
  const theirs = { wild: 'Enemy raiders. ' }[o && o.kind] || `They fight for ${esc(o ? o.n : 'nobody')}. `, whose = guards(h) ? 'They guard this land. ' : theirs;
  const head = `${dot(o ? o.col : '#a86848')}<b class="grow">${esc(h.n)}</b><em>${count(h.c, 'fighter')}</em>`;
  return `<div class="box">${short ? btn(`${head}${ic('find')}`, 'r_sq', { k: h.at, cls: 'li slim', aria: `Show ${h.n} on the map` }) : `<div class="row">${head}</div>`}<p class="dim">${o && !own ? whose : ''}${esc(cap(stateOf(h)))}. Strength ${num(h.m)}${h.hurt ? `, ${h.hurt} wounded` : ''}${h.loot ? `, carrying ${count(h.loot, 'item')} of loot` : ''}.</p>${h.pack >= 0 && own ? '<p class="dim">They carry supplies for a claim.</p>' : ''}${own && !short ? `<p class="dim">Squads: ${esc(h.bands.map(([n, c]) => `${n} (${c})`).join(', '))}</p>` : ''}${b.length ? `<div class="row wrap gap">${b.join('')}</div>` : ''}</div>`;
}
const canStorm = town => !!town && town.pop > 0 && foul(town), canSiege = (b, m) => !!b && b.id !== m.id && b.team !== m.team && link().realm.rules.pvp;
// Why this burrow cannot be attacked now. The server has the same rules, and the player reads them before choosing anybody.
function barred(b, m) {
  if (b.young) return 'You cannot attack this burrow yet, because it is new or small.';
  if (m.young) { const r = link().realm.rules; return `You cannot attack players yet. Your own burrow must be ${r.shieldDays} days old (a day is a minute) and have ${r.shieldFolk} moles.`; }
  return b.truce.includes(m.id) || m.truce.includes(b.id) ? 'You cannot attack this burrow now, because you have a truce.' : '';
}
const claimable = sq => seated() && isLand(sq) && ownerOf(sq) !== me() && !whyNot(sq);
const mayHit = (town, b, m) => canStorm(town) || (canSiege(b, m) && !barred(b, m));
const peek = b => (link().person?.guild && link().person.guild === b.guild ? '' : btn('Look inside', 'r_watch', { k: b.seat })); // in a guild, the line about the guild has this button
function sendBody(sq, town, b, m, f) {
  if (sq === m.seat) return '';
  const fight = mayHit(town, b, m), pal = b && b.team === m.team, bar = !fight && canSiege(b, m) ? barred(b, m) : '';
  if (!f && claimable(sq)) return `<div class="row wrap gap">${btn('Claim this land', 'r_to', { k: sq, cls: 'pri' })}${btn('Only camp here', 'r_to', { k: sq, g: 'camp' })}</div>`;
  let word = 'Send squads here';
  if (pal) word = 'Visit with squads';
  else if (fight) word = 'Attack with squads';
  else if (f) word = 'Send squads to the battle';
  if (bar) return `<p class="dim">${bar}</p><div class="row wrap gap">${btn('Camp nearby', 'r_to', { k: sq })}</div>`;
  return `<div class="row wrap gap">${btn(word, 'r_to', { k: sq, cls: 'pri' })}${pal ? peek(b) : ''}</div>`;
}

// ---------- sending squads and war parties ----------
// One page for all of it: where, what for, and who. Whoever is chosen goes at once.
function sendTo(sq, first, only) {
  if (!seated()) return;
  if (sq === me().seat) { toast(first && first !== 'new' ? 'They are coming home.' : 'This is your own burrow. Choose another place.'); if (first && first !== 'new') send({ k: first, to: sq }); return; }
  const town = townAt(sq), b = seatAt(sq), fight = mayHit(town, b, me());
  st.to = sq; st.home = null; st.chosen.clear();
  if (first && first !== 'new') st.chosen.add(`h${first}`);
  st.goal = ''; st.stock = null;
  if (fight) st.goal = canStorm(town) ? 'storm' : 'siege'; else if (!only && claimable(sq) && !(first && dareHere(sq).g.length)) st.goal = 'claim'; // nobody starts a battle without asking for it
  sheet(`${fight ? 'Attack' : 'Send squads to'} ${placeOf(sq)}`, sendPage, { tall: 1, live: 1 });
  link().ask('squads').then(r => { st.home = r.why ? { why: r.why } : r.l; st.stock = r.stock || null; redraw(); });
}
function campWord(sq, town, m) { // what comes of a camp on that square
  if (ownerOf(sq) === m) return 'They camp there and guard your land. You can also tell them to build a lodge or a fort.';
  if (town && town.pop > 0) return 'They camp outside the town. You cannot take a peaceful town.';
  const why = whyNot(sq).trim();
  if (why) return `They camp there. ${esc(why)}`;
  return dareHere(sq).k === 'quiet' ? 'They camp there. Nobody guards this land, so it becomes yours after 15 seconds.' : 'They only camp there, and the land does not become yours.';
}
function aim() { // what will happen there
  const sq = st.to, town = townAt(sq), b = seatAt(sq), m = me();
  if (mayHit(town, b, m)) {
    const g = canStorm(town) ? 'storm' : 'siege', lord = town && townLord(town);
    const say = { storm: town && town.side && !lord ? 'This town has no guards. If no war party camps there, it is yours as soon as you arrive.' : `About ${town ? guardOf(town.pop, lord && !lord.dead) : 0} fighters defend it. If you win, the town is yours.`, siege: `The other player gets a warning. The fight starts ${lasts(b && !b.awake ? link().realm.rules.window : link().realm.rules.warn)} after your squads arrive${b && !b.awake ? ', or sooner if the player comes online' : ''}. If you win, you take some of their goods.` }[g];
    return `<div class="chips">${btn('Attack', 'r_goal', { k: g, cls: st.goal ? 'on' : '' })}${btn('Only camp nearby', 'r_goal', { k: '', cls: st.goal ? '' : 'on' })}</div><p class="dim">${st.goal ? say : 'They camp outside the town or burrow and do not attack.'}</p>`;
  }
  if (b && b.team !== m.team) return '<p class="dim">They camp outside the burrow and do not attack.</p>';
  if (b) return `<p class="dim">They walk into the burrow of ${esc(b.who)}. You can move them around inside, and they help if enemies attack it.</p>`;
  if (claimable(sq)) return `<div class="chips">${btn('Claim the land', 'r_goal', { k: 'claim', cls: st.goal ? 'on' : '' })}${btn('Only camp there', 'r_goal', { k: '', cls: st.goal ? '' : 'on' })}</div>${st.goal ? claimWord(sq, force(), total(), st.stock) : `<p class="dim">${campWord(sq, town, m)}</p>`}`;
  return `<p class="dim">${campWord(sq, town, m)} You can go to them and move them around.</p>`;
}
const tickRow = (key, name, small, off) => btn(`<span class="grow"><b>${esc(name)}</b><small class="whole">${small}</small></span><span class="tick ${st.chosen.has(key) ? 'on' : ''}">${st.chosen.has(key) ? ic('check') : ''}</span>`, 'r_tick', { k: key, cls: 'li', off });
const sum = (a, b) => [...st.chosen].reduce((n, k) => { const h = k[0] === 'h' ? hostOf(+k.slice(1)) : null, s = k[0] === 's' && Array.isArray(st.home) ? st.home.find(q => q.id === +k.slice(1)) : null; return n + (h ? h[a] : 0) + (s ? s[b] : 0); }, 0);
const total = () => sum('c', 'men'), force = () => Math.round(sum('m', 'm'));
function sendPage() {
  const out = mineOut().filter(h => free(h) && (h.at !== st.to || st.goal)), most = mostOut(), full = mineOut().length >= most, home = wayTo({ at: me().seat }, st.to), n = total(), bar = !n || (st.goal === 'claim' && !canPay(st.to, n, st.stock));
  const verb = { claim: 'Claim it with', storm: 'Attack with', siege: 'Attack with' }[st.goal] || 'Send';
  const time = t => (t ? `Gets there in ${lasts(t)}` : 'Already there');
  let squads = '<p class="dim">Loading your squads…</p>';
  if (st.home && st.home.why) squads = `<p class="ill">${esc(st.home.why)}</p>`;
  else if (st.home && !st.home.length) squads = `<p>You have no squads yet. Make one in your burrow: tap Folk, then Squads.</p><div class="row">${btn('Make a squad', 'r_squads', { cls: 'pri' })}</div>`;
  else if (st.home) squads = `${full ? `<p class="ill">You already have ${most} war parties out, and that is the limit. Bring one home first, or choose one from the list below.</p>` : ''}${st.home.map(s => tickRow(`s${s.id}`, s.n, s.men ? `${count(s.men, 'fighter')}, ${s.armed} with a weapon, strength ${num(Math.round(s.m))}. ${time(home)}${s.all > s.men ? `. ${count(s.all - s.men, 'other is', 'others are')} hurt and ${s.all - s.men === 1 ? 'stays' : 'stay'} at home` : ''}` : 'Nobody in this squad can go now', !s.men || full)).join('')}`;
  return `${aim()}<h3>Squads at home</h3>${squads}${out.length ? `<h3>War parties already out</h3>${out.map(h => tickRow(`h${h.id}`, h.n, `${count(h.c, 'fighter')}, strength ${num(h.m)}, ${esc(stateOf(h))}. ${time(wayTo(h, st.to))}`)).join('')}` : ''}
  <div class="row gap foot">${btn(n ? `<b>${verb} ${count(n, 'fighter')}</b>${st.goal === 'claim' && !bar ? guess(st.to, force()) : ''}` : 'Choose who goes', 'r_go', { cls: 'pri wide', off: bar })}</div><p class="dim">Keep some fighters at home to defend your burrow.</p>`;
}
async function goOut() {
  const sq = st.to, goal = st.goal, l = [...st.chosen], squads = l.filter(k => k[0] === 's').map(k => +k.slice(1)), ids = l.filter(k => k[0] === 'h').map(k => +k.slice(1));
  if (!l.length || st.busy) return;
  st.busy = true;
  try {
    if (squads.length) {
      const r = await link().ask('raise', { squads });
      if (r.why) toast(r.why, 1); else ids.push(r.host);
    }
    let n = 0;
    if (goal === 'claim') { const last = h => wayTo(hostOf(h) || { at: me().seat }, sq); ids.sort((a, b) => last(a) - last(b)); } // the others wait there, and help the last one
    for (const [k, h] of ids.entries()) if (await send({ k: h, to: sq, g: goal === 'claim' && k < ids.length - 1 ? '' : goal }, true)) n++;
    if (!n) return;
    hideSheet(); show(sq);
    toast('They are on the way.', 1);
  } finally { st.busy = false; }
}
async function send(d, quiet) {
  const was = hostOf(+d.k), need = was ? wayTo(was, +d.to) : 0, r = await link().ask('march', { h: +d.k, to: +d.to, goal: d.g || undefined }), home = seated() && +d.to === me().seat;
  if (r.why) { toast(r.why, 1); return false; }
  st.from = +d.k;
  if (quiet) return true;
  if (home) toast(need > 0 ? `They are coming home. They arrive in ${lasts(need)}.` : 'They are back in the burrow.', 1);
  else toast('They are on the way.');
  return true;
}
// Everybody of ours on the map under the view goes home, or walks on to the next square. A walk is followed: the view opens again where they arrive.
export async function sendHere(to, follow) {
  const at = placeNow(), l = hosts().filter(h => mine(h) && h.at === at && free(h));
  if (!l.length) { toast('Your squads here cannot leave now. If they are in a battle, tap Retreat first.'); return; }
  const need = Math.max(...l.map(h => wayTo(h, to)));
  let n = 0;
  for (const h of l) if (await send({ k: h.id, to }, true)) n++;
  if (!n) return;
  if (!here()) show(to);
  st.walk = follow ? { h: l[0].id, to } : null;
  toast(need > 0 ? `${to === me().seat ? 'They are coming home' : 'They walk on'}. They arrive in ${lasts(need)}.` : 'They are back in the burrow.', 1);
}
export function placeNow() { const r = link() && link().room; if (!r) return -1; if (r.fight) return r.fight.at; return (side(r.side) || { seat: -1 }).seat; }
export const nextTo = (sq, dx, dy) => { const w = W_(), x = sq % w.ww + dx, y = Math.floor(sq / w.ww) + dy; return x < 0 || y < 0 || x >= w.ww || y >= w.wh ? -1 : x + y * w.ww; };
export const nameAt = sq => (seatAt(sq) || (townAt(sq) && townAt(sq).pop > 0) ? placeOf(sq) : regionOf(sq));
export const timeTo = (from, to) => lasts(wayTo({ at: from }, to));
export const survivors = at => (link() ? hosts().filter(h => mine(h) && h.at === at && h.k === 'camp') : []);
export const partiesOut = () => (link() && me() ? mineOut() : []);
function followWalk() {
  const w = st.walk, h = w && hostOf(w.h);
  if (!w) return;
  if (!here()) { st.walk = null; return; } // the player went elsewhere
  if (!h) { st.walk = null; if (seated() && w.to === me().seat) app.goTo('home'); return; }
  if (h.at !== w.to || !['camp', 'inside'].includes(h.k)) { if (h.k === 'field') { st.walk = null; app.goTo({ at: h.at }); } return; }
  st.walk = null;
  app.goTo({ at: w.to });
}
// A war party that already camps on the land. Whatever needs a fight or supplies is said first.
async function claimNow(id) {
  const h = hostOf(id);
  if (!h) return;
  const d = dareHere(h.at), go = () => ask('claim', { h: id });
  if (d.k === 'quiet') { go(); return; }
  let stock = null;
  if (d.need.length) stock = (await link().ask('squads')).stock || null;
  sheet('Claim this land', () => { const q = hostOf(id); return q ? `${claimWord(q.at, q.m, q.c, q.pack === q.at ? null : stock)}<div class="row gap foot">${btn('Claim it', 'r_claimed', { k: id, cls: 'pri wide', off: !canPay(q.at, q.c, q.pack === q.at ? null : stock) })}</div>` : '<p>They are not there any more.</p>'; }, { live: 1 });
}
async function ask(k, o, good) { const r = await link().ask(k, o); if (r.why) toast(r.why, 1); else if (good) toast(good); return !r.why; }
// A good place has water and metal, is mild, lies at some distance from a warlord, and has other players within a short march.
// The world can have a hundred thousand squares, so the quick questions come first, and only the best places are looked at closely.
function findSpot() {
  const w = W_(), land = landMap(), lords = sides().filter(q => q.kind === 'lord' && !q.dead && q.seat !== null).map(q => q.seat), folk = sides().filter(q => q.kind === 'player' && q.seat !== null).map(q => q.seat);
  const reach = Math.min(16, w.ww / 6), least = (l, sq) => l.reduce((m, q) => Math.min(m, apart(w, q, sq)), 99), off = d => Math.abs(d - reach) * .12, l = [];
  for (let sq = 0; sq < w.ww * w.wh; sq++) {
    if (w.siteAt[sq] !== undefined || BIOMES[w.biome[sq]].no || land.has(sq)) continue;
    const t = w.temp[sq];
    l.push([Math.random() * 1.5 + (t > .35 && t < .7 ? .8 : 0) - (lords.length ? off(least(lords, sq)) : 0) - (folk.length ? off(least(folk, sq)) : 0), sq]);
  }
  let best = null;
  for (const [v, sq] of l.sort((a, b) => b[0] - a[0]).slice(0, 400)) {
    const s = infoOf(sq);
    if (spotBar(sq, s, land.get(sq)) || s.aquifer) continue;
    const n = v + (s.brook ? 1 : 0) + ({ Rich: 1.2, Fair: .7 }[s.metal] || 0) - s.risk * 1.4;
    if (!best || n > best[0]) best = [n, sq];
  }
  if (!best) { toast('There is no free place left on this map. Try another server.', 1); return; }
  pickSquare(best[1]);
  st.map.closer(4); st.map.centre(st.sel);
}

// ---------- news, burrows, chat ----------
const TABS = [['news', 'News'], ['rank', 'Players'], ['chat', 'Chat']];
function news() { sheet('World news', () => BODY[st.tab](), { live: 1, tall: 1, tabs: TABS.map(([k, n]) => btn(n, 'r_tab', { k, cls: k === st.tab ? 'on' : '' })).join('') }); }
const dayOf = t => Math.floor(t / 60) + 1;
const chatRows = () => (link().map.get('chat') || []).slice().reverse().map(c => `<div class="ev"><b>${dot(c.col)} ${esc(c.who)}</b>${esc(c.txt)}</div>`).join('') || '<p class="dim">No messages yet. Write the first one.</p>';
const BODY = {
  news: () => (link().map.get('news') || []).slice().reverse().map(n => `<div class="ev l${n.lvl > 2 ? 2 : n.lvl}"><b>Day ${dayOf(n.t)}</b>${esc(n.txt)}</div>`).join('') || '<p class="dim">Nothing has happened yet.</p>',
  rank: () => `<p class="dim">The score counts 1 to 8 points for each square of land, 10 for a town, 15 for each old monster that you killed, 15 for each player who surrendered to you in the last 28 days of the game, and 25 for each warlord that you defeated.</p>${sides().filter(s => s.kind === 'player' && !s.roam).sort((a, b) => b.score - a.score || b.folk - a.folk).map((s, k) => btn(`<b class="n">${k + 1}</b>${dot(s.col)}<span class="grow"><b>${esc(s.n)}</b><small>${rankName(s)}. ${esc(s.who)}${link().map.get(`u${s.guild}`) ? ` of ${esc(link().map.get(`u${s.guild}`).n)}` : ''}. ${s.seat === null ? 'Burrow lost' : `${count(s.folk, 'mole')}, ${count(s.land.length, 'square')} of land, ${count(s.slain, 'enemy', 'enemies')} defeated`}</small></span><em>${num(s.score)}</em>`, 'r_see', { k: s.seat ?? -1, cls: 'li', off: s.seat === null })).join('') || '<p class="dim">Nobody has a burrow on this server yet.</p>'}`,
  chat: () => `<div class="row"><input id="say" data-enter="r_say" class="grow" maxlength="200" placeholder="Message to all players" autocomplete="off" aria-label="Message">${btn('Send', 'r_say', { cls: 'pri' })}</div><div id="chatlog" class="gap">${chatRows()}</div>`,
};
async function say() { const e = $('#say'), t = e ? e.value.trim() : ''; if (!t) return; const r = await link().ask('chat', { t }); if (r.why) toast(r.why); else { const q = $('#say'); if (q) q.value = ''; } }

// ---------- the guide ----------
const HOW = [
  ['The basics', ['Send your squads out on the war map to fight, take land, or visit a friend. Squads that are out together are called a war party.', 'Tap a place on the map, tap the blue button, choose who goes, and send them. You can have 3 war parties out at the same time.', 'Your fighters are the same moles who live in your burrow. While they are out, they cannot work or defend it. If they die, they do not come back.']],
  ['Moving a war party', ['Tap Go to them to see your war party on the ground. Tap the ground to walk there. Walk to the edge of the map to travel on to the next place.', 'Tap Bring home at any time, on the war map or beside your squads. When they reach your burrow, they go in by themselves.', 'Roads are fast. Mountains, marshes and water are slow. Wounded fighters heal slowly while they camp.', 'Strength shows how dangerous a war party is. It counts the fighters, their skills, their weapons and their wounds.']],
  ['Land', ['Coloured squares belong to a player or a warlord. Tap any square to see what it gives you, who guards it, and how strong they are. The Danger button above the map shows how hard each place is.', 'Quiet land is yours after 15 seconds of camping. In other places you must beat wild animals, outlaws or the dead, hold out against several attacks, or bring supplies. Smallholders join you for a gift.', 'The first player who claims a square finds treasure there. More dangerous land hides better treasure and gives more every week.', 'While you are online, your land sends you goods every 7 days in the game. One day in the game is one minute. Three squares with the same goods give half as much again.', 'Land that does not touch the rest of your land gives only half. Landmarks, shown as a blue-green diamond, have special rewards.', 'Build a lodge on your land to get twice the goods, or a fort to protect it. Send squads to the land first, because they do the building. Then tap the land, and choose what to build. The more fighters you send, the faster it goes. If they leave, the work waits for them.', 'A fort has walls, a gate and six guards. Enemies must break the gate to get in. If your own squads camp beside a fort when enemies come, they fight from inside it. Tap Look at the ground to see it.', 'Land gives points, and points give your burrow a higher rank. With each rank, settlers come to you and you can own more land. You start with 10 squares, and 1 more for each mole.']],
  ['Battles', ['When enemies meet on a square, they fight there in real time. Tap Go to the battle to give orders.', 'Tap a squad to choose it, or choose Everybody. Tap the ground to move them, or tap an enemy to attack it.', 'Fight: they attack whoever is nearest. Hold position: they stay together and wait. Retreat: they leave the battle.', 'If you do not go there, they fight by themselves.']],
  ['Towns and warlords', ['You can attack towns of hostile animals. Beat the defenders and the town is yours.', 'Warlords live in the largest hostile towns. They attack your land and your burrow. You can see them coming on the map, and you can stop them on the way. They leave your burrow alone while you are offline.', 'When you defeat a warlord, their army breaks up. When all of them are defeated, all players win this round. After 10 days in the game, new warlords appear.']],
  ['Visiting friends', ['Send squads to the burrow of a friend and they walk right in. Move them around, look at everything, and give your loot as a present.', 'If enemies attack while your squads are inside, they fight for your friend.', 'If your friend is offline, you walk through a copy of their burrow. You cannot change anything there.']],
  ['Guilds', ['A guild is a team of players. Members cannot attack each other, and they can chat in private.', 'Tap Guild to create one. Then send your friends the link or the code.', 'Members can also build in the same burrow at the same time. Tap Guild, then Share burrow, to choose who can build in yours.']],
  ['Attacking other players', ['This is only possible on PvP servers. The other player gets a warning, and the fight starts one minute later. It happens inside their real burrow, with their real traps and doors.', 'You can also be attacked while you are offline. Then the fight starts after 8 hours, or 2 minutes after you come back.', 'The attackers lose if half of them fall. The defenders lose if too many of them fall, if the attackers hold the meeting hall, or if they surrender.', 'If the attackers win, they take some goods. After the fight, the two players cannot attack each other for 12 hours.', 'A burrow is protected from other players until it is 28 days old in the game and has 12 moles. Until then, it cannot attack other players.']],
];
const guide = () => sheet('How war works', () => HOW.map(([t, l]) => `<h3>${t}</h3><ul>${l.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`).join(''), { tall: 1 });

on({
  r_back: () => { st.pick = 0; if (app.G && app.link.room) app.closeMap(); else if (st.sel >= 0) { st.sel = -1; st.map.sel = -1; st.map.draw(); panel(true); } else fire({ dataset: {} }, 'r_leave'); },
  r_all: () => { st.sel = -1; st.map.sel = -1; st.map.draw(); panel(true); }, r_sq: d => { pickSquare(+d.k); st.map.closer(3); st.map.centre(+d.k); }, r_see: d => { hideSheet(); if (+d.k >= 0) show(+d.k); },
  r_layer: d => { st.layer = d.k; st.map.layer = d.k === 'war' ? 'biome' : d.k; st.map.draw(); key(); document.querySelectorAll('[data-a=r_layer]').forEach(e => e.classList.toggle('on', e.dataset.k === d.k)); }, r_ascii: (d, el) => { V.ascii = !V.ascii; st.map.ascii = V.ascii; el.classList.toggle('on', V.ascii); st.map.draw(); app.savePrefs(); paintAll($('#below')); },
  r_home: async () => { st.walk = null; hideSheet(); if (ours() && app.G && app.link.room) app.closeMap(); else await app.goTo('home'); }, r_watch: d => { hideSheet(); app.goTo({ at: +d.k }); },
  r_raise: () => { hideSheet(); if (!here()) show(); st.sel = -1; st.map.sel = -1; st.pick = 'new'; st.map.draw(); panel(true); }, r_where: d => { hideSheet(); if (!here()) show(); st.sel = -1; st.map.sel = -1; st.pick = +d.k; st.map.draw(); panel(true); }, r_nopick: () => { st.pick = 0; panel(true); }, r_to: d => sendTo(+d.k, 0, d.g === 'camp'), r_claim: d => claimNow(+d.k), r_claimed: async d => { hideSheet(); await ask('claim', { h: +d.k }); },
  r_goal: d => { st.goal = d.k; redraw(); }, r_tick: d => { if (st.chosen.has(d.k)) st.chosen.delete(d.k); else st.chosen.add(d.k); redraw(); }, r_go: goOut,
  r_squads: async () => { hideSheet(); if (ours() && app.G && app.link.room) app.closeMap(); else if (!await app.goTo('home')) return; fire({ dataset: { k: 'squads' } }, 'fopen'); },
  r_visit: d => ask('visit', { h: +d.k, out: d.out ? 1 : 0 }), r_gift: d => ask('gift', { h: +d.k }, 'You gave them the loot.'), r_shoo: d => ask('sendout', { h: +d.k }, 'They wait outside now.'),
  r_send: d => { send(d); }, r_halt: d => ask('halt', { h: +d.k }, 'They stopped and made a camp.'), r_merge: d => ask('merge', { a: +d.k, b: +d.w }, 'They are one war party now.'),
  r_name: d => { const h = hostOf(+d.k); if (h) sheet('Rename the war party', () => `<div class="row"><input id="nn" data-enter="r_named" class="grow" maxlength="28" value="${esc(h.n)}" aria-label="Name of the war party">${btn('Save', 'r_named', { k: h.id, cls: 'pri' })}</div>`); }, r_named: async d => { const v = $('#nn').value.trim(); hideSheet(); if (v) await ask('rename', { h: +d.k, name: v }); },
  r_spot: findSpot, r_settle: d => { setup.world = W_(); setup.site = infoOf(+d.k); st.sel = +d.k; fire({ dataset: {} }, 'pick'); },
  r_tale: () => { hideSheet(); legends(W_(), here() ? '' : 'more'); }, r_news: news, r_tab: d => { st.tab = d.k; news(); }, r_say: say, r_help: guide, wmap: overall, r_map: () => { hideSheet(); overall(); },
});
