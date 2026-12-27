// The way in: the directory, the list of servers, the running connection, and what happens when the map under the player changes.
import { $, esc, cap, btn, on, sheet, hideSheet, toast, sweepToasts, redraw, tickSheet, pressing } from './dom.js';
import { app, V, num } from './state.js';
import { ic } from './glyphs.js';
import { pic, paintAll } from './icons.js';
import { Link } from '../net/link.js';
import { Wire, urlOf } from '../net/wire.js';
import { Directory, OFFICIAL, baseOf, placeOf, pingOf } from '../net/directory.js';
import { VERSION } from '../version.js';
import { OFFLINE, title } from './setup.js';
import * as War from './war.js';
import * as Guild from './guild.js';
import * as Store from '../store.js';

const asks = new URLSearchParams(window.location.search), here = new window.URL('./', window.location.href).href;
// goal: the server that the player wants to go to. code: the invitation of a guild there.
const net = { dir: null, goal: asks.get('server') || '', code: (asks.get('join') || '').slice(0, 12), wire: null, server: null, home: null, opened: 0, busy: false, turn: 0 };
const screen = h => { $('#screen').innerHTML = h; paintAll($('#screen')); };
const frame = (title, body, more = '') => screen(`<div class="full"><header>${btn(ic('left'), 'title', { aria: 'Back' })}<h2>${esc(title)}</h2>${more}</header><div class="body">${body}</div></div>`);
const waiting = t => screen(`<div class="full wait">${pic('f:mole')}<h1>${esc(t)}</h1>${btn('Cancel', 'r_stop')}</div>`);

// ---------- what this device remembers ----------
const book = (() => { try { return JSON.parse(localStorage.getItem('mw-live')) || {}; } catch { return {}; } })();
book.known = book.known || {}; // address of a directory → { name, token }. A token is only ever sent to the address that gave it.
const keep = () => { try { localStorage.setItem('mw-live', JSON.stringify(book)); } catch { /* private mode */ } };
const cache = { get: k => Store.get(k), set: (k, v) => Store.set(k, v) };
app.last = () => (book.last && book.known[book.last.base] ? book.last : null);

// ---------- the directory ----------
async function reach() { // the directory that was asked for, the one that served this page, the one from last time, or the official one
  if (net.dir) return net.dir;
  for (const a of [asks.get('dir'), here, book.base, OFFICIAL]) {
    const base = baseOf(a);
    if (!base) continue;
    const d = new Directory(base, (book.known[base] || {}).token || '');
    if (await d.find()) { d.name = (book.known[base] || {}).name || ''; net.dir = d; return d; }
  }
  return null;
}
async function door() {
  stop();
  const n = ++net.turn;
  if (!net.dir) waiting('Looking for servers…');
  const d = await reach();
  if (n !== net.turn) return;
  if (!d) { nowhere(); return; }
  if (d.stale) { frame('Update needed', `<p>Your game is version ${VERSION}, but the servers run version ${esc(d.about.version)}. Both must be the same.</p><p>Reload the page to update. If that does not help, try again in a few minutes.</p>${btn('Reload the page', 'r_reload', { cls: 'pri wide' })}`); return; }
  if (!d.token) { signForm(); return; }
  if (net.goal) { const id = net.goal; net.goal = ''; join(id); return; }
  servers();
}
function nowhere() {
  frame('No servers found', `<p>${OFFICIAL || book.base ? 'The list of servers could not be loaded. Check your internet connection, or try again in a few minutes.' : 'The official servers are not open yet.'}</p>
  <p>You can play alone until then. The offline game opens on its own page. It is a separate game, so its burrows do not appear on the servers.</p><div class="row wrap gap"><a class="go" href="${OFFLINE}">Play offline</a>${btn('Try again', 'online')}</div>
  <h3>Use another server list</h3><p class="dim">Does a friend run their own servers? Type the address that they gave you.</p>
  <div class="row"><input id="daddr" data-enter="r_dir" class="grow" value="${esc(book.base || '')}" placeholder="moldwarp.example.org" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Address of the server list">${btn('Connect', 'r_dir')}</div>`);
}
async function other() { // a directory that the player typed in
  const base = baseOf($('#daddr').value);
  if (!base) { toast('This is not a valid address. Type one like moldwarp.example.org.'); return; }
  if (window.location.protocol === 'https:' && base.startsWith('http:')) { toast('This page cannot connect to an address that starts with http. Open that address in your browser instead.', 2); return; }
  const n = ++net.turn, d = new Directory(base, (book.known[base] || {}).token || '');
  waiting('Looking for servers…');
  const found = await d.find();
  if (n !== net.turn) return;
  if (!found) { nowhere(); toast('No servers were found at that address. Check the address and try again.', 2); return; }
  book.base = base; keep();
  net.dir = d; d.name = (book.known[base] || {}).name || '';
  door();
}
function signForm() {
  const invited = net.code ? '<div class="box"><p><b>A friend invited you to their guild.</b> Sign in or create an account to join them.</p></div>' : '';
  frame('Sign in', `${invited}<p>New here? Choose a name and a password, then tap Create account. One account works on every server.</p>
  <div class="gap"><input id="sname" data-enter="r_in" class="wide0" value="" placeholder="Your name" maxlength="20" autocomplete="username" autocapitalize="words" aria-label="Your name"></div>
  <div class="gap"><input id="spass" data-enter="r_in" class="wide0" type="password" placeholder="Password, at least 8 characters" maxlength="200" autocomplete="current-password" aria-label="Password"></div>
  <div class="row wrap gap">${btn('Sign in', 'r_in', { cls: 'pri' })}${btn('Create account', 'r_make')}</div><p class="dim">Use a password that you use nowhere else, and write it down. A lost password cannot be reset.</p>`);
}
async function signIn(make) {
  const d = net.dir, name = $('#sname').value.trim(), pass = $('#spass').value;
  if (net.busy || !d) return;
  if (!name || !pass) { toast('Type your name and your password first.'); return; }
  net.busy = true;
  const r = await d.sign(name, pass, make);
  net.busy = false;
  if (r.why) { toast(r.why, 2); return; }
  book.known[d.base] = { name: r.name, token: r.token }; keep();
  sweepToasts();
  door();
}
function signOut(quiet) {
  const d = net.dir;
  if (!d) return;
  if (!quiet) d.out();
  d.token = ''; delete book.known[d.base]; delete book.last; keep();
  door();
}

// ---------- the list of servers ----------
const pings = new Map();
let list = null, listing = 0, later = 0;
const lagWord = ms => { if (ms < 0) return 'cannot connect'; return ms < 1 ? '1 ms' : `${ms} ms`; };
function trouble(s) { // why nobody can go there now
  if (!s.up) return 'Offline at the moment. Try again later.';
  if (s.version !== VERSION) return `Version ${s.version}, but your game is version ${VERSION}. Reload the page to update.`;
  if (s.other) return 'This server belongs to another server list, so you cannot join it from here.';
  return s.full ? `Full. All ${s.cap} places are taken.` : '';
}
function serverRow(s) {
  const why = trouble(s), lag = pings.get(s.id), soon = s.up && s.renew ? `<small class="whole">A new world starts here in ${War.lasts(s.renew)}.</small>` : '', homes = s.burrows === 1 ? '1 burrow' : `${s.burrows} burrows`, facts = s.id ? `${s.online} of ${s.cap} players online, ${homes}` : '', speed = lag === undefined ? '…' : lagWord(lag), kind = s.pvp ? 'PvP' : 'Co-op', slow = lag < 0 ? 'ill' : '';
  const tail = s.id && s.up ? `<em class="srv"><span>${kind}</span><span class="${slow}">${speed}</span></em>` : '';
  return btn(`<span class="grow"><b>${esc(s.name)}</b>${s.about ? `<small class="whole">${esc(s.about)}</small>` : ''}<small class="whole">${why ? `<span class="ill">${esc(why)}</span>` : facts}</small>${soon}${s.mine ? `<small class="mine">Your burrow: ${esc(s.mine)}</small>` : ''}</span>${tail}`, 'r_join', { k: s.id || '', cls: 'li', off: !!why });
}
function drawServers() {
  const e = $('#servers');
  if (!e || !list) return;
  if (pressing() && e.dataset.was) { clearTimeout(later); later = setTimeout(drawServers, 60); return; } // a finger on a row must not lose it
  const near = net.dir.about.lan, h = `<h3>Official servers</h3>${list.official.map(serverRow).join('') || '<p class="dim">There are no official servers yet.</p>'}${near ? `<h3>On your network</h3>${list.near.map(serverRow).join('') || '<p class="dim">No servers found on your Wi-Fi or home network. If somebody starts one, it appears here.</p>'}` : ''}`;
  if (e.dataset.was !== h) { e.dataset.was = h; e.innerHTML = h; }
}
async function servers() {
  const d = net.dir, n = ++listing;
  frame('Choose a server', `<div id="servers"><p class="dim">Loading the servers…</p></div><p class="dim">PvP: players can attack each other. Co-op: all players fight the enemy warlords together.</p><p class="dim">You can have one burrow on each server. While you are offline, your burrow pauses, so your moles do not get hungry. On PvP servers, other players can still attack it.</p><p class="dim">Signed in as ${esc(d.name)}.</p>`, btn('Sign out', 'r_out'));
  drawServers(); // the list from last time, until the new one is here
  while (n === listing && $('#servers')) {
    if (!document.hidden) {
      const r = await d.servers();
      if (n !== listing || !$('#servers')) return;
      if (r.code === 401) { signOut(true); toast('Please sign in again.', 1); return; }
      if (r.why) { if (!list) $('#servers').innerHTML = `<p class="ill">${esc(r.why)}</p>`; else toast(r.why, 1); } else {
        list = r; d.name = r.name; drawServers();
        for (const s of [...r.official, ...r.near]) if (s.id && s.up) pingOf(placeOf(s.address, d.base)).then(ms => { const was = pings.get(s.id); pings.set(s.id, ms < 0 || was === undefined || was < 0 ? ms : Math.round(was * .6 + ms * .4)); if (n === listing) drawServers(); });
      }
    }
    await new Promise(f => { setTimeout(f, 4000); });
  }
}

// ---------- going to a server ----------
async function join(id) {
  const n = ++net.turn, d = net.dir;
  listing++;
  waiting('Loading the world…');
  const back = (why, lvl = 2) => { if (n !== net.turn) return; stop(); net.code = ''; servers(); toast(why, lvl); };
  const t = await d.ticket(id);
  if (n !== net.turn) return;
  if (t.code === 401) { net.goal = id; signOut(true); toast('Please sign in again.', 1); return; }
  if (t.why) { back(t.why); return; }
  const w = net.wire = new Wire(urlOf(placeOf(t.address, d.base)), cache), r = await w.sign({ ticket: t.ticket });
  if (n !== net.turn) { w.close(); return; }
  if (r.why) { back(r.why); return; }
  net.server = { id, name: t.name };
  book.last = { base: d.base, id, name: t.name, burrow: '' }; keep();
  const link = new Link(w);
  w.renew = () => d.ticket(id);
  w.on = {
    lost: k => { const was = net.down; line(false); War.refresh(); if (!was) toast(k ? 'Connection lost. Your last orders may not have arrived. Reconnecting…' : 'Connection lost. Reconnecting…', 2); },
    back: () => { line(true); toast('Connected again.', 1); }, refused: why => { stop(); door(); toast(why, 2); },
  };
  begin(link);
  await w.join(id, link);
}
function homeward(link) { // the directory remembers where the burrows of the player are, so that every device can show them
  const p = link.person, n = p && p.seat !== null && p.seat !== undefined ? p.n : '';
  if (!net.server || net.home === n) return;
  net.home = n;
  if (book.last && book.last.id === net.server.id) { book.last.burrow = n; keep(); }
  net.dir.home(net.server.id, n);
}

// ---------- the running realm ----------
const line = up => { net.down = !up; $('#noline').hidden = up; };
let news = 0;
function begin(link) {
  app.link = link; line(true); net.want = null; net.home = null; news = 0;
  Guild.fresh();
  link.on = {
    role: m => { Guild.roleChanged(m); War.refresh(); }, club: () => { Guild.clubNews(); tickSheet(); War.refresh(); }, peers: Guild.peers, other: Guild.flash,
    welcome: () => { V.team = link.mine ? link.mine.team : ''; if (net.want) backTo(net.want, link.room); else if (!$('.warscr')) War.show(); called(); },
    anew,
    map: () => { V.team = link.mine ? link.mine.team : V.team; homeward(link); chatter(); War.refresh(); tickSheet(); },
    open: (G, m, again) => { net.opened++; net.want = m.kind === 'burrow' && m.side === link.side ? 'home' : { at: m.fight ? m.fight.at : (link.sideOf(m.side) || {}).seat }; app.showRoom(G, again); if (again) redraw(); },
    out: (m, was) => { net.want = null; app.closeRoom(m, was); },
    note: n => app.tell(n), turn: () => app.heard(),
    speed: () => app.look(), stray: n => { if (n === 4) toast('The map had to load again several times. If this continues, reload the page.', 1); }, fault: () => toast('Something went wrong with the map. Loading it again…', 2),
  };
}
app.begin = begin;

// ---------- the end of a world ----------
// The owner of a server can plan a new world for it. All who play see how long is left, wherever they are in the game.
const left = () => { const e = app.link && app.link.map.get('end'); return e ? Math.max(0, e.due - app.link.now) : -1; };
let told = 0;
function countdown() {
  const s = left(), e = $('#ending'), end = s < 0 ? null : app.link.map.get('end');
  e.hidden = s < 0; document.documentElement.classList.toggle('ends', s >= 0);
  if (s < 0) { told = 0; return; }
  const t = `${end.back ? 'An older world returns' : 'A new world starts'} in ${War.lasts(s)}`;
  if (e.dataset.t !== t) { e.dataset.t = t; e.textContent = t; }
  e.classList.toggle('soon', s < 60);
  if (!told) { told = 1; toast(`${t}. Tap the bar at the top to read more.`, 2); } else if (s < 60 && told < 2) { told = 2; toast('Less than a minute is left in this world.', 2); }
}
setInterval(countdown, 500);
function aboutEnd() {
  const e = app.link && app.link.map.get('end');
  if (!e) return;
  sheet(e.back ? 'An older world returns' : 'A new world is coming', () => `${e.why ? `<p><b>${esc(e.why)}</b></p>` : ''}<p>In ${War.lasts(left())}, this server ${e.back ? 'goes back to an older world' : 'starts again with a new world'}. All burrows, war parties and guilds in the present world end then.</p><p>${e.back ? 'If you had a burrow in the older world, you get it back.' : 'After that, you choose a place on the new map and start a new burrow.'} Your account stays, and so do your burrows on other servers.</p><div class="row wrap gap">${btn('Keep playing', 'close', { cls: 'pri' })}</div>`, { live: 1 });
}
async function anew(m) { // this world is gone, and the next one is open
  const s = net.server;
  if (!s) return;
  hideSheet(); app.leaveGame(); stop(); countdown();
  const n = net.turn;
  waiting(m.back ? 'Loading the older world…' : 'Loading the new world…');
  await new Promise(f => { setTimeout(f, 300 + Math.random() * 1500); }); // a full server, and not everybody at once
  if (n !== net.turn) return;
  await join(s.id);
  const l = app.link;
  if (!l || net.server?.id !== s.id) return;
  await new Promise(f => { l.on.welcome = (was => (...a) => { was(...a); l.on.welcome = was; f(); })(l.on.welcome); });
  if (l.mine && l.mine.seat !== null) { toast('The older world is back, and so is your burrow.', 1); return; }
  sheet(`Welcome to ${cap(l.world.name)}`, () => `${m.why ? `<p><b>${esc(m.why)}</b></p>` : ''}<p>${esc(s.name)} has ${m.back ? 'its older world back' : 'a new world'}. The land, its towns and its ${num(l.world.year)} years of history are ${m.back ? 'as they were' : 'all new'}.</p><p>Choose a place on the map to start your burrow, or let the game pick one for you.</p><div class="row wrap gap">${btn('Look at the map', 'close', { cls: 'pri' })}${btn('Read its history', 'r_tale')}</div>`);
}
function called() { // the code from an invitation, used once
  if (!net.code) return;
  const code = net.code;
  net.code = '';
  window.history.replaceState(window.history.state, '', window.location.pathname);
  Guild.byCode(code);
}
app.invited = () => !!net.code || !!net.goal;
app.inviteUrl = code => { // localhost would mean the device of the friend, so the address on the network takes its place
  const d = net.dir, local = d && d.base === here, u = new window.URL(local && /^(localhost|127\.)/.test(window.location.hostname) && d.about.page ? d.about.page : here);
  u.searchParams.set('server', net.server ? net.server.id : ''); u.searchParams.set('join', code);
  if (d && !local && d.base !== baseOf(OFFICIAL)) u.searchParams.set('dir', d.base);
  return u.href;
};
function chatter() { // show a new word from somebody else, once
  const l = app.link.map.get('chat') || [], e = l[l.length - 1], first = news === 0;
  if (!e || e.id <= news) { if (first) news = 1; return; }
  news = e.id;
  if (!first && !$('#chatlog') && e.by !== app.link.self) toast(`${e.who}: ${e.txt.slice(0, 90)}`);
}
// Open a map: 'home', or { at: square } for a battle, an assault or a camp.
export async function goTo(where) {
  const link = app.link;
  if (!link) return false;
  const n = net.opened, r = where === 'home' ? await link.ask('enter', { r: 'home' }) : await link.ask('watch', where);
  if (r.why) { toast(r.why, 1); return false; }
  for (let k = 0; k < 1800 && net.opened === n && app.link === link && !net.down; k++) { // the answer can come before the map
    if (k === 30) toast('Loading the map…');
    await new Promise(f => { setTimeout(f, 50); });
  }
  return net.opened !== n;
}
// The line was down. Open the same map again, or close it when it is not there any more.
async function backTo(where, was) {
  const link = app.link, over = was && was.fight && !was.fight.look && !link.all('f').some(f => f.id === was.fight.id);
  if ((!over && await goTo(where)) || app.link !== link || net.down || link.room !== was) return;
  net.want = null;
  if (!was) { War.show(); return; }
  link.leave();
  app.closeRoom({ why: over ? 'The battle ended while you were disconnected. Tap News to see who won.' : 'This place closed while you were disconnected.' }, was);
}
for (const [t, k] of [[document, 'visibilitychange'], [window, 'online']]) t.addEventListener(k, () => { if (!document.hidden && net.wire) net.wire.nudge(); });
function stop() {
  net.turn++; listing++;
  const l = app.link, w = net.wire;
  net.wire = null; net.want = null; net.server = null; app.link = null; line(true);
  V.team = ''; countdown();
  if (l) { l.on = {}; l.close(); } else if (w) w.close();
}
app.shut = stop;
// Is this place open already, under the war map? A battle that began there since is another map.
function isOpen(l, where) {
  const r = l && l.room;
  if (!r || !app.G || l.G !== app.G) return false;
  if (where === 'home') return r.kind === 'burrow' && r.side === l.side;
  const f = l.all('f').find(q => q.at === where.at);
  if (f) return r.r === `f${f.id}`;
  return r.kind === 'burrow' ? (l.sideOf(r.side) || {}).seat === where.at : !!r.fight && !!r.fight.look && r.fight.at === where.at;
}
app.goTo = async where => {
  if (isOpen(app.link, where)) { app.closeMap(); return true; }
  const l = app.link, ok = await goTo(where);
  if (ok && app.link === l && l.room && app.G && $('.warscr')) app.closeMap(); // the same map came again, and that alone does not leave the war map
  return ok;
};
app.found = async (site, plan, name) => {
  const link = app.link, r = await link.ask('found', { sq: site.i, plan, name });
  if (r.why) { toast(r.why, 2); return; }
  hideSheet();
  if (!await goTo('home')) return;
  sheet(name, () => `<p>Your seven moles have arrived with a cart of supplies. This land and the land around it are yours.</p><p>First, dig stairs down into the hill. Then dig rooms, build beds, and make food and drink. When you have a squad with weapons, tap <b>War map</b> to explore and fight.</p><div class="row wrap gap">${btn('Start playing', 'begin', { cls: 'pri' })}${btn('How to play', 'thelp')}${btn('How war works', 'r_help')}</div>`);
};
app.offline = () => !!net.down;

on({
  r_end: aboutEnd,
  online: door, r_stop: () => { stop(); net.goal = ''; if (net.dir && net.dir.token) servers(); else title(); },
  r_in: () => signIn(false), r_make: () => signIn(true), r_out: () => signOut(), r_dir: other, r_reload: () => window.location.reload(),
  r_last: () => { const l = app.last(); if (l) { if (net.dir && net.dir.base !== l.base) net.dir = null; book.base = l.base; net.goal = l.id; } door(); },
  r_join: d => { if (d.k) join(d.k); },
  r_leave: () => sheet('Quit to title?', () => `<p>Your burrow is saved. Soon after you leave, it pauses, so your moles do not get hungry or old. War parties that are out stay on the map, and enemies can still find them.${app.link?.realm?.rules.pvp ? ' Other players can still attack your burrow. The fight starts 8 hours after they arrive, or soon after you come back.' : ''}</p><div class="row wrap gap">${btn('Quit to title', 'title', { cls: 'pri' })}${btn('Change server', 'r_other')}${btn('Keep playing', 'close')}</div>`),
  r_other: () => { hideSheet(); app.leaveGame(); door(); },
});
