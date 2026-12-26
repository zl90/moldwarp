// The war map: one world map that everybody in the realm looks at. Send hosts over it, watch battles, and take land.
import { $, esc, cap, btn, on, fire, sheet, hideSheet, redraw, toast, pressing } from './dom.js';
import { app, V, num } from './state.js';
import { ours } from './act.js';
import { ic } from './glyphs.js';
import { pic, paintAll } from './icons.js';
import { WorldMap, LAYERS, keyOf } from './worldmap.js';
import { setup, factsOf, clearScreen } from './setup.js';
import { hooks, setLegendWorld } from './legends.js';
import { siteInfo } from '../world/site.js';
import { useWorld, WW, wx, wy } from '../world/dims.js';
import { BIOMES } from '../data/biomes.js';
import { PEOPLES } from '../world/peoples.js';
import { route, lengthOf, apart } from '../realm/map.js';
import { guardOf } from '../realm/state.js';
import { menOf } from '../sim/squads.js';
import { helpBox, callBoxes, openTo, guildLine } from './guild.js';

const st = { sel: -1, layer: 'war', map: null, tab: 'news', html: '', at: 0, squads: new Set(), from: 0 };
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
const nameOf = id => { const s = side(id); return s ? s.n : 'Raiders'; };
const landMap = () => { const m = new Map(); for (const s of sides()) for (const sq of s.land || []) m.set(sq, s); return m; };
const townAt = sq => { const w = W_(), id = w.siteAt[sq]; if (id === undefined) return null; const s = w.sites[id], t = link().map.get(`t${id}`); return { s, side: t ? t.side : 0, pop: t ? t.pop : s.pop }; };
const seatAt = sq => sides().find(s => s.kind === 'player' && s.seat === sq);
const regionOf = sq => cap(W_().regions[W_().region[sq]].n);
const placeOf = sq => { const b = seatAt(sq), t = townAt(sq); if (b) return b.n; return t && t.pop > 0 ? t.s.n : regionOf(sq); };
const wayLeft = h => (h.path.length ? h.due - link().now + lengthOf(W_(), h.path[0], h.path.slice(1)) : 0);
const seated = () => { const m = me(); return !!m && m.seat !== null; };
const doing = {
  camp: () => 'in camp', march: h => `on the march to ${placeOf(h.path[h.path.length - 1])}, ${lasts(wayLeft(h))} left`, siege: h => { const g = sieges().find(q => q.hosts.includes(h.id)); return g ? `at the gates. The assault begins in ${lasts(g.due - link().now)}` : 'at the gates'; },
  field: () => 'in battle', inside: () => 'inside the walls', mustering: () => 'getting ready', guard: () => 'on guard', home: () => 'coming home',
};
const stateOf = h => (doing[h.k] ? doing[h.k](h) : 'in camp');

// ---------- the picture ----------
function under(x, C) { // whose land is whose
  if (st.layer !== 'war') return;
  const land = landMap();
  for (const [sq, s] of land) {
    const X = wx(sq) * C, Y = wy(sq) * C;
    x.fillStyle = `${s.col}58`; x.fillRect(X, Y, C, C);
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
const SHOWN = [['war', 'War'], ...LAYERS.filter(l => ['biome', 'civ', 'el', 'wild', 'rock'].includes(l[0]))];
export function show(sq) {
  const L = link();
  if (!L || !L.world) return;
  useWorld(L.world); setLegendWorld(L.world); hideSheet();
  if (V.tool) app.setTool(null);
  hooks.showOnMap = i => { hideSheet(); if (!here()) show(i); else { pickSquare(i); st.map.zoom = Math.max(3, st.map.zoom); st.map.centre(i); } };
  if (sq !== undefined) st.sel = sq;
  $('#screen').innerHTML = `<div class="full mapscr warscr"><header>${btn(ic('left'), 'r_back', { aria: 'Back' })}<h2>${esc(L.realm.name[0].toUpperCase() + L.realm.name.slice(1))}</h2>${app.solo() ? btn(ic(L.speed ? 'pause' : 'play'), 'pause', { aria: 'Pause or resume', id: 'rpause', now: L.speed ? 'pause' : 'play', cls: L.speed ? '' : 'on' }) : ''}${btn('News', 'r_news')}</header><canvas id="wmap" class="wmap"></canvas><div class="row scroll layers">${SHOWN.map(([k, n]) => btn(n, 'r_layer', { k, cls: st.layer === k ? 'on' : '' })).join('')}${btn('ASCII', 'r_ascii', { cls: V.ascii ? 'on' : '' })}</div><div id="lkey" class="legend"></div><div class="body" id="below"></div></div>`;
  const first = !st.map || st.map.w !== L.world, old = st.map, m = st.map = new WorldMap($('#wmap'), L.world);
  m.under = under; m.over = over; m.more = labels; m.onPick = (x, y) => pickSquare(x + y * WW); m.ascii = V.ascii;
  if (first) st.sel = sq ?? -1; else { m.zoom = old.zoom; m.x = old.x; m.y = old.y; }
  m.layer = st.layer === 'war' ? 'biome' : st.layer; m.sel = st.sel;
  m.resize();
  if (first || sq !== undefined) { const c = sq ?? (seated() ? me().seat : (W_().ww >> 1) + (W_().wh >> 1) * W_().ww); m.zoom = Math.max(m.zoom, seated() || sq !== undefined ? 3 : 1); m.centre(c); }
  key(); panel(true);
}
export const close = () => { if (here()) clearScreen(); };
app.warMap = sq => show(sq);
function key() {
  const l = st.layer === 'war' ? [] : keyOf(W_(), st.layer), e = $('#lkey');
  e.innerHTML = l.map(([c, n]) => `<span><i style="background:${c}"></i>${esc(cap(n))}</span>`).join(''); e.hidden = !l.length;
}
function pickSquare(sq) { st.sel = sq; st.map.sel = sq; st.map.draw(); panel(true); }
export function refresh() { if (here()) panel(); if ($('#chatlog')) $('#chatlog').innerHTML = chatRows(); }
let drawn = 0;
export function frame(now) { // called for each frame while the war map is open
  if (!here() || now - drawn < 160 || st.map.g) return;
  drawn = now;
  st.map.draw();
  const p = $('[data-id=rpause]'), want = link().speed ? 'pause' : 'play';
  if (p && p.dataset.now !== want) { p.dataset.now = want; p.innerHTML = ic(want); p.classList.toggle('on', want === 'play'); }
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
const hostRow = h => btn(`${dot((side(h.side) || { col: '#a86848' }).col)}<span class="grow"><b>${esc(h.n)}</b><small class="whole">${count(h.c, 'fighter')}, ${esc(stateOf(h))}</small></span>`, 'r_sq', { k: h.at, cls: 'li' });
const fightRow = f => { const l = f.hosts.map(hostOf).filter(Boolean), s = [...new Set(l.map(h => nameOf(h.side)))]; return btn(`${pic('i:sword:#c8d0dc')}<span class="grow"><b>Battle ${esc(near(f.at))}</b><small class="whole">${esc(s.join(' against '))}</small></span>${l.some(friend) ? '<em class="gold">yours</em>' : ''}`, 'r_sq', { k: f.at, cls: 'li' }); };
const near = sq => { const t = townAt(sq), b = seatAt(sq); return b || (t && t.pop > 0) ? `at ${placeOf(sq)}` : `in ${W_().regions[W_().region[sq]].n}`; };
function overview() {
  const m = me(), lords = sides().filter(s => s.kind === 'lord'), alive = lords.filter(s => !s.dead), down = app.offline() ? '<p class="ill">There is no connection to the server. Trying again…</p>' : '';
  if (!seated()) {
    const help = openTo().length || link().person?.guild ? together() : '';
    return `${down}${help}${help ? '<h3>Your own burrow</h3>' : ''}<p><b>Choose where seven moles will dig.</b> Tap a square of the map, or let the wind choose a good one.</p><div class="row wrap gap">${btn('Find me a good place', 'r_spot', { cls: 'pri' })}</div><p class="dim">${alive.length === 1 ? 'One warlord holds' : `${alive.length} warlords hold`} parts of this country. The spots of dark red show their land. Stay a few squares away from them at first.</p>${m && m.seat === null && !m.roam ? `<p class="ill">${esc(m.n)} has fallen. You can begin again.</p>` : ''}
    ${help ? '' : together()}`;
  }
  const own = hosts().filter(mine), foes = hosts().filter(h => !friend(h) && h.path.length && h.path[h.path.length - 1] === m.seat), siege = sieges().find(g => g.side === m.id);
  return `${down}${helpBox()}${siege ? `<div class="box"><p class="ill"><b>${esc(nameOf(siege.by))} stands before our gates.</b> ${siege.k === 'camp' ? `The assault begins in ${lasts(siege.due - link().now)}.` : 'They are inside!'}</p></div>` : ''}${foes.map(h => `<p class="ill">${esc(h.n)} marches on us, ${h.c} strong. They will be here in ${lasts(wayLeft(h))}.</p>`).join('')}
  ${callBoxes()}
  <div class="row wrap">${btn('Go into the burrow', 'r_home', { cls: 'pri' })}${btn('Raise a host', 'r_raise')}${app.solo() ? '' : btn('Guild', 'guild')}</div>
  <p class="dim">${esc(m.n)}: ${count(m.folk, 'mole')}, ${count(m.land.length, 'square')} of land, score ${num(m.score)}.</p>
  <h3>Your hosts</h3>${own.map(hostRow).join('') || '<p class="dim">None are out. A host is one or more of your squads, on the march. Tap any square to send one there.</p>'}
  ${fights().length ? `<h3>Battles now</h3>${fights().map(fightRow).join('')}` : ''}
  <h3>Warlords</h3>${lords.map(s => btn(`${pic(`v:${s.lord.sp}`)}<span class="grow"><b>${esc(s.n)}</b><small>${s.dead ? 'dead' : `holds ${esc(s.seat === null ? 'nothing' : placeOf(s.seat))} and ${count(s.land.length, 'square')}`}</small></span>`, 'r_sq', { k: s.seat ?? m.seat, cls: 'li' })).join('')}
  <div class="row wrap gap">${btn('How the war works', 'r_help')}${btn('Leave the realm', 'r_leave')}</div>`;
}

function together() { // for those who have no burrow: help somebody, or join a guild
  if (app.solo()) return '';
  return `${callBoxes()}<h3>Build with a friend</h3>${openTo().map(s => btn(`${dot(s.col)}<span class="grow"><b>${esc(s.n)}</b><small>${esc(s.who)} lets you build here</small></span>${ic('right')}`, 'g_play', { k: s.id, cls: 'li' })).join('')}<p class="dim">You need no burrow of your own for that. Join the guild of your friend, and they can let you build in theirs.</p><div class="row wrap gap">${btn('Guild', 'guild')}</div>`;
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
const free = h => !['mustering', 'home', 'field', 'inside'].includes(h.k);
function squareBody(sq) {
  const w = W_(), s = infoOf(sq), m = me(), town = townAt(sq), b = seatAt(sq), owner = landMap().get(sq), f = fights().find(q => q.at === sq), l = hosts().filter(h => h.at === sq && h.k !== 'mustering' && h.k !== 'home'), g = sieges().find(q => q.at === sq);
  const mark = town && town.pop > 0 ? `${cap(town.s.n)}` : regionOf(sq);
  let h = `<div class="row"><h3 class="grow h0">${esc(b ? b.n : mark)}</h3>${btn('Overview', 'r_all')}</div><p class="dim">${esc(BIOMES[w.biome[sq]].n)}. ${owner ? `${dot(owner.col)} Land of ${esc(owner.n)}.` : 'Nobody holds this land.'}</p>`;
  if (f) h += `<div class="box"><p><b class="gold">A battle is going on here.</b> ${esc([...new Set(f.hosts.map(hostOf).filter(Boolean).map(q => nameOf(q.side)))].join(' against '))}.</p>${l.some(friend) ? btn('Go to the battle', 'r_watch', { k: sq, cls: 'pri' }) : '<p class="dim">You have nobody there to see it.</p>'}</div>`;
  if (b) h += burrowBody(b, m, g, l);
  if (town && town.pop > 0) h += townBody(town, m);
  if (l.length) h += `<h3>Hosts here</h3>${l.map(q => hostCard(q, sq, l)).join('')}`;
  if (seated()) h += sendBody(sq, town, b, m); else if (!b && !(town && town.pop > 0)) h += settleBody(sq, s, owner);
  return h + `<h3>The land</h3>${factsOf(w, s)}`;
}
function settleBody(sq, s, owner) {
  const why = spotBar(sq, s, owner);
  return why ? `<p class="ill">${why}</p>` : btn('Settle here', 'r_settle', { k: sq, cls: 'pri wide' });
}
function spotBar(sq, s, owner) { // the same rules as in the core, told before the player packs the cart
  const w = W_();
  if (!s.ok) return 'Moles cannot settle here. Try open land.';
  if (owner && owner.kind === 'player') return 'Somebody else holds this land.';
  if (sides().some(q => q.kind === 'player' && q.seat !== null && apart(w, q.seat, sq) < 3)) return 'Another burrow is too near.';
  if (sides().some(q => q.kind === 'lord' && !q.dead && q.seat !== null && apart(w, q.seat, sq) < 4)) return 'That is on the doorstep of a warlord.';
  return hosts().some(h => h.at === sq) ? 'A host is camped here.' : '';
}
function burrowBody(b, m, g, l) {
  if (m && b.id === m.id && !link().helping) return `<p>This is your burrow.</p>${btn('Go inside', 'r_home', { cls: 'pri' })}${guildLine(b)}`;
  let h = `<p>Home of ${esc(b.who)}. ${count(b.folk, 'mole')}, ${count(b.guard, 'guard')}, score ${num(b.score)}.${b.awake ? ' Awake.' : ' Asleep.'}${b.young ? ' Young, so nobody may attack it yet.' : ''}${m && (b.truce.includes(m.id) || m.truce.includes(b.id)) ? ' There is a truce between you.' : ''}</p>`;
  if (g) h += `<p class="ill">${esc(nameOf(g.by))} lays siege to it. ${g.k === 'camp' ? `The assault begins in ${lasts(g.due - link().now)}.` : 'They are inside.'}</p>`;
  if (l.some(q => mine(q) && q.k === 'inside')) h += btn(g ? 'Go to the assault' : 'Go to the fight', 'r_watch', { k: b.seat, cls: 'pri' });
  return h + guildLine(b);
}
const townLord = t => { const s = t.side && side(t.side); return s && s.kind === 'lord' ? s : null; };
const foul = t => (t.side ? !!side(t.side) && !!me() && side(t.side).team !== me().team : !!PEOPLES[W_().civs[t.s.civ].p].foe);
const kind = k => (k === 'warrens' ? 'the warrens' : `a ${k}`);
function townBody(t) {
  const P = PEOPLES[W_().civs[t.s.civ].p], o = t.side ? side(t.side) : null, lord = townLord(t);
  let who = foul(t) ? `${kind(t.s.kind)} of ${P.n}` : `a peaceful ${t.s.kind} of ${P.n}`;
  if (o && o.id === link().side) who = 'yours. It sends goods every week';
  else if (o) who = `held by ${o.n}`;
  return `<p>${count(t.pop, 'soul')}, ${esc(who)}.${foul(t) && !(o && o.kind === 'player') ? ` About ${guardOf(t.pop, lord && !lord.dead)} fighters guard it${lord && !lord.dead ? `, and ${esc(lord.n)} leads them when at home` : ''}.` : ''}</p>`;
}
function hostCard(h, sq, l) {
  const o = side(h.side), can = mine(h) && free(h), mate = can && l.find(q => q !== h && mine(q) && free(q) && q.k === 'camp' && h.k === 'camp');
  return `<div class="box"><div class="row">${dot(o ? o.col : '#a86848')}<b class="grow">${esc(h.n)}</b><em>${count(h.c, 'fighter')}</em></div><p class="dim">${o && !mine(h) ? `${esc(o.n)}. ` : ''}${esc(cap(stateOf(h)))}. Strength ${num(h.m)}${h.hurt ? `, ${h.hurt} hurt` : ''}${h.loot ? `, carries ${count(h.loot, 'piece', 'pieces')} of loot` : ''}.</p>${mine(h) ? `<p class="dim">${esc(h.bands.map(([n, c]) => `${n} (${c})`).join(', '))}</p>` : ''}
  ${can ? `<div class="row wrap gap">${h.k === 'march' ? btn('Halt', 'r_halt', { k: h.id }) : ''}${h.k === 'camp' ? btn('Look at the ground', 'r_watch', { k: sq }) : ''}${seated() && h.at !== me().seat ? btn('Go home', 'r_send', { k: h.id, to: me().seat }) : ''}${mate ? btn(`Join ${esc(mate.n)}`, 'r_merge', { k: mate.id, w: h.id }) : ''}${btn('Rename', 'r_name', { k: h.id })}</div>` : ''}</div>`;
}
function sendBody(sq, town, b, m) {
  const l = hosts().filter(h => mine(h) && free(h) && h.at !== sq), at = hosts().filter(h => mine(h) && free(h) && h.at === sq && h.k !== 'siege'), pvp = link().realm.rules.pvp;
  const storm = town && town.pop > 0 && foul(town), siege = b && b.id !== m.id && pvp && b.team !== m.team;
  let act = 'Send', goal = '';
  if (storm) { act = 'Storm it with'; goal = 'storm'; } else if (siege) { act = 'Lay siege with'; goal = 'siege'; }
  const rows = [...(goal ? at : []), ...l].map(h => { const t = wayTo(h, sq); return btn(`<span class="grow"><b>${act} ${esc(h.n)}</b><small>${count(h.c, 'fighter')}, strength ${num(h.m)}. ${t ? `There in ${lasts(t)}` : 'Already here'}</small></span>${ic('right')}`, 'r_send', { k: h.id, to: sq, g: goal, cls: 'li' }); });
  if (goal === 'siege' && l.length) rows.push(...l.map(h => btn(`<span class="grow">Send ${esc(h.n)} here without a siege</span>`, 'r_send', { k: h.id, to: sq, g: '', cls: 'li' })));
  if (goal === 'storm' && l.length) rows.push(...l.map(h => btn(`<span class="grow">Send ${esc(h.n)} to camp beside it</span>`, 'r_send', { k: h.id, to: sq, g: '', cls: 'li' })));
  return `<h3>Orders</h3>${rows.join('')}${rows.length ? '' : '<p class="dim">None of your hosts can be sent here now.</p>'}<div class="row wrap gap">${btn('Raise a host', 'r_raise')}</div>`;
}

// ---------- raising a host ----------
async function raise() {
  if (!seated()) return;
  if (!ours() || !app.G) { if (!await app.goTo('home')) return; show(); }
  if (!app.G || !ours()) return;
  st.squads.clear();
  sheet('Raise a host', () => {
    const G = app.G, l = G.squads.map(s => [s, menOf(G, s)]);
    return `<p>Choose the squads that march. They take their weapons, armor and wounds with them, and they are away until the host comes home.</p>${l.map(([s, m]) => btn(`<span class="grow"><b>${esc(s.n)}</b><small>${m.length ? `${count(m.length, 'fighter')}, ${m.filter(u => u.eq.weapon).length} armed` : 'nobody is here'}</small></span><span class="tick ${st.squads.has(s.id) ? 'on' : ''}">${st.squads.has(s.id) ? ic('check') : ''}</span>`, 'r_tick', { k: s.id, cls: 'li', off: !m.length })).join('') || '<p class="ill">You have no squads. Go into the burrow, and raise one under Folk, then Squads.</p>'}
    ${l.length ? `<div class="row gap"><input id="hostn" class="grow" maxlength="28" value="" placeholder="Name of the host" aria-label="Name of the host">${btn('March out', 'r_go', { cls: 'pri' })}</div>` : ''}<p class="dim">Keep somebody at home to guard the doors.</p>`;
  }, { tall: 1 });
}
async function goOut() {
  const e = $('#hostn'), name = e ? e.value.trim() : '';
  if (!st.squads.size) { toast('Choose at least one squad.'); return; }
  const r = await link().ask('raise', { squads: [...st.squads], name });
  if (r.why) { toast(r.why, 1); return; }
  st.from = r.host;
  hideSheet(); show(st.sel >= 0 && st.sel !== me().seat ? undefined : me().seat);
  toast('The host stands outside the gates. Tap a square of the map to send it there.', 1);
}
async function send(d) {
  const r = await link().ask('march', { h: +d.k, to: +d.to, goal: d.g || undefined });
  if (r.why) { toast(r.why, 1); return; }
  const h = hostOf(+d.k);
  st.from = +d.k;
  toast(h ? `${h.n} is on the way. It takes ${lasts(wayTo(h, +d.to))}.` : 'They are on the way.');
}
async function ask(k, o, good) { const r = await link().ask(k, o); if (r.why) toast(r.why, 1); else if (good) toast(good); return !r.why; }
function findSpot() { // a safe place with water, not too far from the middle of things
  const w = W_(), land = landMap(), l = [];
  for (let sq = 0; sq < w.ww * w.wh; sq++) {
    const s = infoOf(sq);
    if (spotBar(sq, s, land.get(sq)) || s.aquifer) continue;
    const lord = Math.min(...sides().filter(q => q.kind === 'lord' && !q.dead && q.seat !== null).map(q => apart(w, q.seat, sq)), 99);
    l.push([(s.brook ? 1 : 0) + (s.metal === 'Rich' ? 1.2 : 0) + (s.metal === 'Fair' ? .7 : 0) - s.risk * 1.4 - Math.abs(lord - 11) * .12 + Math.random() * 1.5 + (s.temp > .35 && s.temp < .7 ? .8 : 0), sq]);
  }
  if (!l.length) { toast('There is no room left in this realm.', 1); return; }
  pickSquare(l.sort((a, b) => b[0] - a[0])[0][1]);
  st.map.zoom = Math.max(4, st.map.zoom); st.map.centre(st.sel);
}

// ---------- news, burrows, chat ----------
const TABS = [['news', 'News'], ['rank', 'Burrows'], ['chat', 'Chat']];
function news() { sheet('The realm', () => BODY[st.tab](), { live: 1, tall: 1, tabs: TABS.filter(t => t[0] !== 'chat' || !app.solo()).map(([k, n]) => btn(n, 'r_tab', { k, cls: k === st.tab ? 'on' : '' })).join('') }); }
const dayOf = t => Math.floor(t / 60) + 1;
const chatRows = () => (link().map.get('chat') || []).slice().reverse().map(c => `<div class="ev"><b>${dot(c.col)} ${esc(c.who)}</b>${esc(c.txt)}</div>`).join('') || '<p class="dim">Nobody has said anything yet.</p>';
const BODY = {
  news: () => (link().map.get('news') || []).slice().reverse().map(n => `<div class="ev l${n.lvl > 2 ? 2 : n.lvl}"><b>Day ${dayOf(n.t)}</b>${esc(n.txt)}</div>`).join('') || '<p class="dim">Nothing has happened yet.</p>',
  rank: () => `<p class="dim">A square of land counts 1, a town 10, a burrow that pays you tribute 15, and a dead warlord 25.</p>${sides().filter(s => s.kind === 'player' && !s.roam).sort((a, b) => b.score - a.score || b.folk - a.folk).map((s, k) => btn(`<b class="n">${k + 1}</b>${dot(s.col)}<span class="grow"><b>${esc(s.n)}</b><small>${esc(s.who)}${link().map.get(`u${s.guild}`) ? ` of ${esc(link().map.get(`u${s.guild}`).n)}` : ''}. ${s.seat === null ? 'Fallen' : `${count(s.folk, 'mole')}, ${count(s.land.length, 'square')}, ${count(s.slain, 'foe')} slain`}</small></span><em>${num(s.score)}</em>`, 'r_see', { k: s.seat ?? -1, cls: 'li', off: s.seat === null })).join('') || '<p class="dim">No burrows yet.</p>'}`,
  chat: () => `<div class="row"><input id="say" class="grow" maxlength="200" placeholder="Say something to everybody" autocomplete="off" aria-label="Message">${btn('Send', 'r_say', { cls: 'pri' })}</div><div id="chatlog" class="gap">${chatRows()}</div>`,
};
async function say() { const e = $('#say'), t = e ? e.value.trim() : ''; if (!t) return; const r = await link().ask('chat', { t }); if (r.why) toast(r.why); else { const q = $('#say'); if (q) q.value = ''; } }

// ---------- the guide ----------
const HOW = [
  ['The map', ['Every square of the map can be crossed and fought over, even hills, marshes, lakes and the sea. Roads are quick, and mountains are slow.', 'Colored land belongs to a burrow or a warlord. Your burrow holds its own square and the squares around it.', 'A larger burrow can hold more land. The land and the towns that you hold send goods every week.']],
  ['Hosts', ['A host is one or more of your squads on the march. Raise it here, then tap a square and send it there.', 'A host that rests on a square for a quarter of a minute claims it. Resting in camp also heals wounds slowly.', 'The fighters are the same folk who live in your burrow. If they die in the field, your burrow buries an empty coffin.']],
  ['Battles', ['When two enemies meet on a square they fight there, at once and in real time, on the ground of that very square. Go to the battle and give orders while it lasts.', 'Choose a band or all of them. Tap the ground to send them there, and tap an enemy to attack it. Hold keeps them in a line. Fall back takes them off the field.', 'If you are not there, they fight as well as they can. Archers shoot from a distance, and high ground and walls help them.']],
  ['Towns and warlords', ['Send a host to storm a town of the vermin. Beat its guard and the town is yours.', 'Each warlord sits in a large town. They send companies against your land and hordes against your doors. They march over the map, so you can see them coming and meet them on the way.', 'Kill a warlord and the horde breaks. When all of them are dead the age ends, and some time later a new one begins.']],
  ['Guilds', ['A guild is a group of players who stand together. Its members never fight each other. They see it at once when an enemy comes to one of them.', 'Open Guild on this map to found one. Send your friend the link or the code, and they are in. The leader can name captains, who also let players in.', 'Members may look into each other’s burrows at any time.']],
  ['Building together', ['Several players can build in one burrow at the same time, each with their own account. Open Guild, then Build together, and choose who may build in yours. Whoever may only look can also ask you.', 'A friend who builds with you can do all that you can do, also when you are away. They can use your goods and lead your squads. Only you can give in to an enemy. You can take the right back at any time.', 'Your friend needs no burrow of their own. If they have one, it sleeps safely while they are with you.', 'The names over the map show who is here. Tap a name to go where that player looks. What they mark glows in their color.', 'A burrow stays awake while anybody builds in it, so raiders can come then.']],
  ['Other players', ['In a realm of rivals you can lay siege to another burrow. They get a warning first. Then the assault runs inside their real halls, against their real doors and traps.', 'The defenders win if half of your fighters fall, because the rest then run. They lose if too many of them fall, if you hold their hall, or if they give in. The victors take a share of the goods and a truce follows, so nobody can lose a whole burrow in one night.', 'Young and small burrows cannot be attacked, and the members of a guild never attack each other.', 'A host that camps at the burrow of a friend guards it. It meets every enemy at the gates, and goes in to help when the enemy is already inside.']],
];
const guide = () => sheet('How the war works', () => HOW.map(([t, l]) => `<h3>${t}</h3><ul>${l.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`).join(''), { tall: 1 });

on({
  r_back: () => { if (st.sel >= 0) { st.sel = -1; st.map.sel = -1; st.map.draw(); panel(true); } else if (app.G && app.link.room) close(); else fire({ dataset: {} }, 'r_leave'); },
  r_all: () => { st.sel = -1; st.map.sel = -1; st.map.draw(); panel(true); }, r_sq: d => { pickSquare(+d.k); st.map.zoom = Math.max(3, st.map.zoom); st.map.centre(+d.k); }, r_see: d => { hideSheet(); if (+d.k >= 0) show(+d.k); },
  r_layer: d => { st.layer = d.k; st.map.layer = d.k === 'war' ? 'biome' : d.k; st.map.draw(); key(); document.querySelectorAll('[data-a=r_layer]').forEach(e => e.classList.toggle('on', e.dataset.k === d.k)); }, r_ascii: (d, el) => { V.ascii = !V.ascii; st.map.ascii = V.ascii; el.classList.toggle('on', V.ascii); st.map.draw(); app.savePrefs(); paintAll($('#below')); },
  r_home: async () => { if (ours() && app.G && app.link.room) close(); else await app.goTo('home'); }, r_watch: d => app.goTo({ at: +d.k }),
  r_raise: raise, r_tick: d => { if (st.squads.has(+d.k)) st.squads.delete(+d.k); else st.squads.add(+d.k); const e = $('#hostn'), n = e ? e.value : ''; redraw(); if (e) $('#hostn').value = n; }, r_go: goOut, r_send: send, r_halt: d => ask('halt', { h: +d.k }), r_merge: d => ask('merge', { a: +d.k, b: +d.w }, 'The two hosts are one now.'),
  r_name: d => { const h = hostOf(+d.k); if (h) sheet('Name the host', () => `<div class="row"><input id="nn" class="grow" maxlength="28" value="${esc(h.n)}" aria-label="Name of the host">${btn('Save', 'r_named', { k: h.id, cls: 'pri' })}</div>`); }, r_named: async d => { const v = $('#nn').value.trim(); hideSheet(); if (v) await ask('rename', { h: +d.k, name: v }); },
  r_spot: findSpot, r_settle: d => { setup.world = W_(); setup.site = infoOf(+d.k); st.sel = +d.k; fire({ dataset: {} }, 'pick'); },
  r_news: news, r_tab: d => { st.tab = d.k; news(); }, r_say: say, r_help: guide, wmap: () => { if (app.link) show(); else app.mapSheet(); }, r_map: () => show(),
});
