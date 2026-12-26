// The way in: the directory, the list of servers, the running connection, and what happens when the map under the player changes.
import { $, esc, btn, on, sheet, hideSheet, toast, redraw, tickSheet, pressing } from './dom.js';
import { app, V } from './state.js';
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
const waiting = t => screen(`<div class="full wait">${pic('f:mole')}<h1>${esc(t)}</h1>${btn('Stop', 'r_stop')}</div>`);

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
  if (!net.dir) waiting('Looking for the servers…');
  const d = await reach();
  if (n !== net.turn) return;
  if (!d) { nowhere(); return; }
  if (d.stale) { frame('A new version', `<p>The servers run version ${esc(d.about.version)}, and this page is version ${VERSION}. Both must be the same.</p><p>Load the page again. If that does not help, the page and the servers were not updated together.</p>${btn('Load the page again', 'r_reload', { cls: 'pri wide' })}`); return; }
  if (!d.token) { signForm(); return; }
  if (net.goal) { const id = net.goal; net.goal = ''; join(id); return; }
  servers();
}
function nowhere() {
  frame('No servers found', `<p>${OFFICIAL || book.base ? 'The directory of servers does not answer. Look at your connection, or try again in a few minutes.' : 'The official servers are not open yet.'}</p>
  <p>You can play alone in the meantime. The offline game is a page of its own, and it keeps the burrows that you saved on this device.</p><div class="row wrap gap"><a class="go" href="${OFFLINE}">Play offline</a>${btn('Try again', 'online')}</div>
  <h3>Another directory</h3><p class="dim">If somebody runs the servers for you, type the address of their directory.</p>
  <div class="row"><input id="daddr" class="grow" value="${esc(book.base || '')}" placeholder="moldwarp.example.org" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Address of the directory">${btn('Go', 'r_dir')}</div>`);
}
async function other() { // a directory that the player typed in
  const base = baseOf($('#daddr').value);
  if (!base) { toast('That is not an address.'); return; }
  if (window.location.protocol === 'https:' && base.startsWith('http:')) { toast('A page with a secure address can speak only to a secure directory. Open that address in the browser instead.', 2); return; }
  const n = ++net.turn, d = new Directory(base, (book.known[base] || {}).token || '');
  waiting('Looking for the servers…');
  const found = await d.find();
  if (n !== net.turn) return;
  if (!found) { nowhere(); toast('There is no directory at that address.', 2); return; }
  book.base = base; keep();
  net.dir = d; d.name = (book.known[base] || {}).name || '';
  door();
}
function signForm() {
  const invited = net.code ? '<div class="box"><p><b>A friend invites you to their guild.</b> Sign in below, or make a new account. Then you can build together.</p></div>' : '';
  frame('Sign in', `${invited}<p>One account is good for every server on the list. You need only a name and a password.</p>
  <div class="gap"><input id="sname" class="wide0" value="" placeholder="Your name" maxlength="20" autocomplete="username" autocapitalize="words" aria-label="Your name"></div>
  <div class="gap"><input id="spass" class="wide0" type="password" placeholder="Password, 8 characters or more" maxlength="200" autocomplete="current-password" aria-label="Password"></div>
  <div class="row wrap gap">${btn('Sign in', 'r_in', { cls: 'pri' })}${btn('Make a new account', 'r_make')}</div><p class="dim">Choose a password that you use nowhere else. Nobody can send you a new one, so write it down.</p>`);
}
async function signIn(make) {
  const d = net.dir, name = $('#sname').value.trim(), pass = $('#spass').value;
  if (net.busy || !d) return;
  if (!name || !pass) { toast('Type your name and your password.'); return; }
  net.busy = true;
  const r = await d.sign(name, pass, make);
  net.busy = false;
  if (r.why) { toast(r.why, 2); return; }
  book.known[d.base] = { name: r.name, token: r.token }; keep();
  $('#toasts').replaceChildren();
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
const lagWord = ms => { if (ms < 0) return 'no way there from here'; return ms < 1 ? '1 ms' : `${ms} ms`; };
function trouble(s) { // why nobody can go there now
  if (!s.up) return 'It does not answer at the moment.';
  if (s.version !== VERSION) return `It runs version ${s.version}, and your game is version ${VERSION}.`;
  if (s.other) return 'It belongs to another directory.';
  return s.full ? `All ${s.cap} places are taken.` : '';
}
function serverRow(s) {
  const why = trouble(s), lag = pings.get(s.id), facts = s.id ? `${s.online} of ${s.cap} players online, ${s.burrows === 1 ? '1 burrow' : `${s.burrows} burrows`}` : '';
  const tail = s.id && s.up ? `<em class="srv"><span>${s.pvp ? 'Rivals' : 'Together'}</span><span class="${lag < 0 ? 'ill' : ''}">${lag === undefined ? '…' : lagWord(lag)}</span></em>` : '';
  return btn(`<span class="grow"><b>${esc(s.name)}</b>${s.about ? `<small class="whole">${esc(s.about)}</small>` : ''}<small class="whole">${why ? `<span class="ill">${esc(why)}</span>` : facts}</small>${s.mine ? `<small class="mine">Your burrow: ${esc(s.mine)}</small>` : ''}</span>${tail}`, 'r_join', { k: s.id || '', cls: 'li', off: !!why });
}
function drawServers() {
  const e = $('#servers');
  if (!e || !list) return;
  if (pressing() && e.dataset.was) { clearTimeout(later); later = setTimeout(drawServers, 60); return; } // a finger on a row must not lose it
  const near = net.dir.about.lan, h = `<h3>Official servers</h3>${list.official.map(serverRow).join('') || '<p class="dim">There are none yet.</p>'}${near ? `<h3>On your network</h3>${list.near.map(serverRow).join('') || '<p class="dim">No other server was found on this network. When somebody starts one, it appears here by itself.</p>'}` : ''}`;
  if (e.dataset.was !== h) { e.dataset.was = h; e.innerHTML = h; }
}
async function servers() {
  const d = net.dir, n = ++listing;
  frame('Choose a server', `<div id="servers"><p class="dim">Asking for the list…</p></div><p class="dim">Signed in as ${esc(d.name)}. A server never stops. While you are away your burrow sleeps, and nothing goes hungry. You can have a burrow on every server.</p>`, btn('Sign out', 'r_out'));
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
  waiting('Fetching the world…');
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
    lost: k => { const was = net.down; line(false); War.refresh(); if (!was) toast(k ? 'The connection is gone. Your last orders may be lost. Trying again…' : 'The connection is gone. Trying again…', 2); },
    back: () => { line(true); toast('Back in the realm.', 1); }, refused: why => { stop(); door(); toast(why, 2); },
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
    map: () => { V.team = link.mine ? link.mine.team : V.team; homeward(link); chatter(); War.refresh(); tickSheet(); },
    open: (G, m, again) => { net.opened++; net.want = m.kind === 'burrow' && m.side === link.side ? 'home' : { at: m.fight ? m.fight.at : (link.sideOf(m.side) || {}).seat }; app.showRoom(G, again); if (again) redraw(); },
    out: (m, was) => { net.want = null; app.closeRoom(m, was); },
    note: n => app.tell(n),
    speed: () => app.look(), stray: n => { if (n === 4) toast('The picture had to be fetched again more than once. If it goes on, reload the page.', 1); }, fault: () => toast('Something went wrong with the map. It is fetched again.', 2),
  };
}
app.begin = begin;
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
    if (k === 30) toast('Fetching the map…');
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
  app.closeRoom({ why: over ? 'The battle ended while the line was down. The news tells who won.' : 'This came to an end while the line was down.' }, was);
}
for (const [t, k] of [[document, 'visibilitychange'], [window, 'online']]) t.addEventListener(k, () => { if (!document.hidden && net.wire) net.wire.nudge(); });
function stop() {
  net.turn++; listing++;
  const l = app.link, w = net.wire;
  net.wire = null; net.want = null; net.server = null; app.link = null; line(true);
  V.team = '';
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
  sheet(name, () => `<p>Seven moles, a cart, and a hill nobody has dug yet. The square is yours, and so are the squares around it.</p><p>Dig a shaft, get everyone under a roof, and brew something. When you have a squad with weapons, open <b>Realm</b> below and march over the map.</p><div class="row wrap gap">${btn('Begin', 'begin', { cls: 'pri' })}${btn('How to play', 'thelp')}${btn('How the war works', 'r_help')}</div>`);
};
app.offline = () => !!net.down;

on({
  online: door, r_stop: () => { stop(); net.goal = ''; if (net.dir && net.dir.token) servers(); else title(); },
  r_in: () => signIn(false), r_make: () => signIn(true), r_out: () => signOut(), r_dir: other, r_reload: () => window.location.reload(),
  r_last: () => { const l = app.last(); if (l) { if (net.dir && net.dir.base !== l.base) net.dir = null; book.base = l.base; net.goal = l.id; } door(); },
  r_join: d => { if (d.k) join(d.k); },
  r_leave: () => sheet('Leave the realm?', () => `<p>The realm goes on without you. Your burrow falls asleep a little after you leave, and nobody in it grows old or hungry. Hosts that you sent out stay where they are.</p><div class="row wrap gap">${btn('Leave', 'title', { cls: 'pri' })}${btn('Another server', 'r_other')}${btn('Stay', 'close')}</div>`),
  r_other: () => { hideSheet(); app.leaveGame(); door(); },
});
