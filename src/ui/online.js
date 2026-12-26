// The shared war: the way in, the running connection, and what happens when the map under the player changes.
// The realm runs on a server, or inside this page. Everything after the door is the same for both.
import { $, esc, btn, on, sheet, hideSheet, toast, redraw, tickSheet } from './dom.js';
import { app, V } from './state.js';
import { ic } from './glyphs.js';
import { pic, paintAll } from './icons.js';
import { Link, localWire } from '../net/link.js';
import { Wire, urlOf } from '../net/wire.js';
import { Core } from '../realm/core.js';
import { growWorld } from '../realm/make.js';
import { newRealm, playersOf } from '../realm/state.js';
import { pack, unpack } from '../realm/pack.js';
import { useWorld } from '../world/dims.js';
import * as War from './war.js';
import * as Guild from './guild.js';
import * as Store from '../store.js';

const asks = new URLSearchParams(window.location.search);
const net = { call: asks.get('join') ? { realm: asks.get('realm') || '', code: asks.get('join').slice(0, 12) } : null, wire: null, core: null, clock: 0, pace: 1, busy: false, offered: null, opened: 0 };
const screen = h => { $('#screen').innerHTML = h; paintAll($('#screen')); };
const frame = (title, body) => screen(`<div class="full"><header>${btn(ic('left'), 'title', { aria: 'Back' })}<h2>${esc(title)}</h2></header><div class="body">${body}</div></div>`);
const waiting = t => screen(`<div class="full wait">${pic('f:mole')}<h1>${esc(t)}</h1><p id="far" class="dim"></p>${btn('Stop', 'online')}</div>`);

// ---------- what this device remembers ----------
const book = (() => { try { return JSON.parse(localStorage.getItem('mw-net')) || {}; } catch { return {}; } })();
book.known = book.known || {}; // address → { name, token }. A token is only ever sent to the address that gave it.
const keep = () => { try { localStorage.setItem('mw-net', JSON.stringify(book)); } catch { /* private mode */ } };
const localRealms = async () => (await Store.get('realms').catch(() => null)) || [];
const cache = { get: k => Store.get(k), set: (k, v) => Store.set(k, v) };

// ---------- the door ----------
async function door() {
  await stop();
  const asked = new URLSearchParams(window.location.search).get('server');
  if (net.call && asked) { net.offered = asked; book.address = asked; }
  if (net.offered === null) net.offered = asked || await hereToo();
  if (net.offered && !book.address) book.address = net.offered;
  const mine = await localRealms(), a = book.address || '', who = book.known[urlOf(a)];
  frame('The shared war', `${net.call ? '<div class="box"><p><b>A friend invites you to their guild.</b> Sign in below, or make a new account. Then you can build together.</p></div>' : ''}<p>One world map, and everybody on it. March your squads over any square, fight each battle blow by blow, and take the land from the warlords.</p>
  <h3>On this device</h3><p class="dim">You alone against the warlords. It needs no server, and you can pause.</p>
  ${mine.map(r => `<div class="li">${btn(`<span class="grow"><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></span>`, 'r_local', { k: r.id, cls: 'grow li' })}${btn(ic('close'), 'r_del', { k: r.id, cls: 'bad', aria: 'Delete this realm' })}</div>`).join('')}
  ${btn(mine.length ? 'Start another realm' : 'Start a realm here', 'r_new', { cls: 'pri wide' })}
  <h3>With other players</h3><p class="dim">You need the address of a Moldwarp server. Anybody can run one.</p>
  <div class="row"><input id="saddr" class="grow" value="${esc(a)}" placeholder="moldwarp.example.org" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Server address"></div>
  ${who ? `<div class="row wrap gap">${btn(`Go on as ${esc(who.name)}`, 'r_again', { cls: 'pri' })}${btn('Sign out', 'r_out')}</div>` : ''}
  <div class="gap"><input id="sname" class="wide0" value="" placeholder="Your name" maxlength="20" autocomplete="username" autocapitalize="words" aria-label="Your name"></div>
  <div class="gap"><input id="spass" class="wide0" type="password" placeholder="Password, 8 characters or more" maxlength="200" autocomplete="current-password" aria-label="Password"></div>
  <div class="row wrap gap">${btn('Sign in', 'r_in', { cls: who ? '' : 'pri' })}${btn('Make a new account', 'r_make')}</div><p class="dim">Choose a password that you use nowhere else.</p>`);
}
// When the game itself came from a Moldwarp server, offer that server first.
async function hereToo() {
  try { const r = await fetch('status', { cache: 'no-store' }), o = r.ok ? await r.json() : null; return o && o.realms && o.version ? window.location.host : ''; } catch { return ''; }
}
async function signIn(make, token) {
  if (net.busy) return;
  const a = $('#saddr').value.trim(), url = urlOf(a), name = $('#sname').value.trim(), pass = $('#spass').value;
  if (!url) { toast('Type the address of a server first.'); return; }
  if (window.location.protocol === 'https:' && url.startsWith('ws:') && !/^ws:\/\/(localhost|127\.)/.test(url)) { toast('A page with a secure address can speak only to a secure server. Use an address that begins with https.', 2); return; }
  if (!token && (!name || !pass)) { toast('Type your name and your password.'); return; }
  net.busy = true;
  const wire = new Wire(url, cache), r = await wire.sign(token ? { token: book.known[url].token } : { name, pass, make: make ? 1 : 0 });
  net.busy = false;
  if (r.why) { wire.close(); if (token && /sign in/.test(r.why)) { delete book.known[url]; keep(); door(); } toast(r.why, 2); return; }
  book.address = a; book.known[url] = { name: r.name, token: wire.token }; keep();
  net.wire = wire;
  $('#toasts').replaceChildren();
  const d = net.call && r.realms.find(q => q.id === net.call.realm);
  if (d) { join(d.id); return; }
  if (net.call) { toast('The realm of your invitation is not on this server.', 2); net.call = null; }
  choose(r);
}
function choose(r) {
  screen(`<div class="full"><header>${btn(ic('left'), 'online', { aria: 'Back' })}<h2>Choose a realm</h2></header><div class="body"><p class="dim">Signed in as ${esc(r.name)}. A realm never stops. While you are away your burrow sleeps, and nothing goes hungry.</p>
  ${r.realms.map(d => btn(`<span class="grow"><b>${esc(d.name)}</b><small class="whole">${esc(d.about)}</small><small>${d.players} of ${d.cap} burrows, ${d.online} online now${d.burrow ? `. Yours is ${esc(d.burrow)}` : ''}</small></span><em>${d.pvp ? 'player against player' : 'together'}</em>`, 'r_join', { k: d.id, cls: 'li' })).join('') || '<p>This server has no realms.</p>'}</div></div>`);
}
async function join(id) {
  if (!net.wire) { door(); return; }
  waiting('Fetching the world…');
  const link = new Link(net.wire), w = net.wire;
  w.on = { lost: n => { const was = net.down; line(false); War.refresh(); if (!was) toast(n ? 'The connection is gone. Your last orders may be lost. Trying again…' : 'The connection is gone. Trying again…', 2); }, back: () => { line(true); toast('Back in the realm.', 1); }, refused: why => { toast(why, 2); stop(); door(); } };
  begin(link);
  await w.join(id, link);
}

// ---------- a realm inside this page ----------
const ioFor = id => ({
  save: (k, b) => Store.set(`realm:${id}:${k}`, b).catch(e => toast(`Could not save the realm: ${e.message}`, 2)), load: k => Store.get(`realm:${id}:${k}`).catch(() => null), drop: k => Store.del(`realm:${id}:${k}`).catch(() => {}),
  zip: b => b, log: t => console.warn(t),
});
let growing = 0;
async function newLocal() {
  await stop();
  const n = ++growing, seed = Math.floor(Math.random() * 1e9), g = growWorld(seed, 'pocket', 100);
  waiting('Raising the land…');
  await new Promise(r => { setTimeout(r, 40); });
  let s = g.next();
  while (!s.done) {
    const end = performance.now() + 30;
    while (!s.done && performance.now() < end) s = g.next();
    const e = $('#far');
    if (n !== growing || !e) return;
    if (!s.done) e.textContent = `Year ${Math.round(s.value * 100)} of 100`;
    await new Promise(r => { setTimeout(r, 0); });
  }
  const id = `r${Date.now().toString(36)}`, world = s.value, R = newRealm(world, { id, rules: { pvp: false, solo: true, size: 'pocket', cap: 1, window: 600 } }), io = ioFor(id);
  R.speed = 0;
  await io.save('world', pack(world));
  await io.save('realm', pack(R));
  await Store.set('realms', [{ id, name: world.name[0].toUpperCase() + world.name.slice(1), sub: 'No burrow yet', t: Date.now() }, ...await localRealms()]);
  if (n === growing) runLocal(world, R, io);
}
async function openLocal(id) {
  await stop();
  waiting('Unrolling the map…');
  const io = ioFor(id), [w, r] = await Promise.all([io.load('world'), io.load('realm')]);
  if (!w || !r) { toast('That realm is damaged and cannot be opened.', 2); door(); return; }
  try { const R = unpack(r); R.speed = 0; await runLocal(unpack(w), R, io); } catch (e) { console.error(e); stop(); door(); toast(`Could not open that realm: ${e.message}`, 2); }
}
async function runLocal(world, R, io) {
  useWorld(world);
  const core = new Core(R, world, io), me = playersOf(R)[0];
  await core.resume();
  net.core = core;
  const link = new Link(localWire(core, me ? me.id : 0));
  begin(link);
  link.wire.open(link);
  net.clock = setInterval(() => { if (!document.hidden) try { core.step(); } catch (e) { console.error(e); } }, 100);
}
async function saveLocal() {
  const c = net.core;
  if (!c) return;
  const me = playersOf(c.R)[0], l = await localRealms(), e = l.find(q => q.id === c.R.id);
  if (e) { e.sub = me ? `${me.n}, ${me.folk} folk, day ${Math.floor(c.R.t / 60) + 1}` : 'No burrow yet'; e.t = Date.now(); }
  await Promise.all([c.saveAll(), Store.set('realms', l.sort((a, b) => b.t - a.t))]);
}
async function dropLocal(id) {
  const n = await localRealms(), io = ioFor(id), r = await io.load('realm');
  await Store.set('realms', n.filter(q => q.id !== id));
  if (r) { const R = unpack(r); for (const s in R.sides) await io.drop(`b${s}`); for (const f of R.fights) await io.drop(`f${f.id}`); }
  await io.drop('world'); await io.drop('realm');
  hideSheet(); door();
}

// ---------- the running realm ----------
const line = up => { net.down = !up; $('#noline').hidden = up; };
let news = 0;
function begin(link) {
  app.link = link; line(true); net.want = null; news = 0;
  Guild.fresh();
  link.on = {
    role: m => { Guild.roleChanged(m); War.refresh(); }, club: () => { Guild.clubNews(); tickSheet(); War.refresh(); }, peers: Guild.peers, other: Guild.flash,
    welcome: () => { V.team = link.mine ? link.mine.team : ''; if (net.want) backTo(net.want, link.room); else if (!$('.warscr')) War.show(); called(); },
    map: () => { V.team = link.mine ? link.mine.team : V.team; chatter(); War.refresh(); tickSheet(); },
    open: (G, m, again) => { net.opened++; net.want = m.kind === 'burrow' && m.side === link.side ? 'home' : { at: m.fight ? m.fight.at : (link.sideOf(m.side) || {}).seat }; app.showRoom(G, again); if (again) redraw(); },
    out: (m, was) => { net.want = null; app.closeRoom(m, was); },
    note: n => app.tell(n),
    speed: () => app.look(), stray: n => { if (n === 4) toast('The picture had to be fetched again more than once. If it goes on, reload the page.', 1); }, fault: () => toast('Something went wrong with the map. It is fetched again.', 2),
  };
}
function called() { // the code from an invitation, used once
  const c = net.call;
  if (!c || net.core) return;
  net.call = null;
  window.history.replaceState(window.history.state, '', window.location.pathname);
  Guild.byCode(c.code);
}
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
  growing++;
  if (net.clock) clearInterval(net.clock);
  net.clock = 0;
  const l = app.link, w = net.wire, saved = net.core ? saveLocal() : null;
  net.core = null; net.wire = null; net.want = null; app.link = null; line(true);
  V.team = '';
  if (l) { l.on = {}; l.close(); } else if (w) w.close();
  return saved; // a promise when the realm is on this device
}
app.shut = stop;
app.saveRealm = saveLocal;
app.goTo = async where => {
  const l = app.link, r = l && l.room;
  if (where === 'home' && app.G && l.G === app.G && r && r.kind === 'burrow' && r.side === l.side) { app.closeMap(); return true; } // it is open already
  return goTo(where);
};
app.found = async (site, plan, name) => {
  const link = app.link, r = await link.ask('found', { sq: site.i, plan, name });
  if (r.why) { toast(r.why, 2); return; }
  hideSheet();
  if (net.core) { net.pace = 1; await saveLocal(); }
  if (!await goTo('home')) return;
  sheet(name, () => `<p>Seven moles, a cart, and a hill nobody has dug yet. The square is yours, and so are the squares around it.</p><p>Dig a shaft, get everyone under a roof, and brew something. When you have a squad with weapons, open <b>Realm</b> below and march over the map.</p><div class="row wrap gap">${btn('Begin', 'begin', { cls: 'pri' })}${btn('How the war works', 'r_help')}</div>`);
};
// Only a realm on this device can be paused.
app.pace = v => { if (!net.core) { toast('Everybody shares one clock here, so nobody can stop it.'); return; } if (v) net.pace = v; app.link.wire.send({ k: 'speed', v }); };
app.halt = () => app.pace(app.link.speed ? 0 : net.pace);
app.solo = () => !!net.core;
app.offline = () => !!net.down;
app.address = () => book.address || '';
app.invited = () => !!net.call;

on({
  online: door, r_in: () => signIn(false), r_make: () => signIn(true), r_again: () => signIn(false, true),
  r_out: () => { const url = urlOf($('#saddr').value), k = book.known[url]; if (k) { const w = new Wire(url); w.sign({ token: k.token }).then(() => { w.send({ k: 'bye', token: k.token }); setTimeout(() => w.close(), 400); }); } delete book.known[url]; keep(); door(); },
  r_join: d => join(d.k), r_new: newLocal, r_local: d => openLocal(d.k),
  r_del: d => sheet('Delete this realm?', () => `<p>The whole realm and your burrow in it will be gone for good.</p><div class="row gap">${btn('Delete it', 'r_dely', { k: d.k, cls: 'bad' })}${btn('No', 'close')}</div>`), r_dely: d => dropLocal(d.k),
  r_leave: () => sheet('Leave the realm?', () => `<p>${net.core ? 'The realm is saved, and waits for you.' : 'The realm goes on without you. Your burrow falls asleep a little after you leave, and nobody in it grows old or hungry. Hosts that you sent out stay where they are.'}</p><div class="row gap">${btn('Leave', 'title', { cls: 'pri' })}${btn('Stay', 'close')}</div>`),
});
