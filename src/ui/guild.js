// Guilds and building together: the pages of the guild, the strip that shows who is here, and what friends just marked.
import { W, H } from '../data.js';
import { $, esc, btn, on, sheet, hideSheet, redraw, toast } from './dom.js';
import { app, V, num } from './state.js';
import { ic } from './glyphs.js';

const st = { tab: 'mine', going: false, met: new Map() };
const link = () => app.link, side = id => link().sideOf(id), self = () => link().self, me = () => link().person;
const sides = () => link().all('s').filter(s => s.kind === 'player'), guilds = () => link().all('u'), guildAt = id => link().map.get(`u${id}`);
const club = () => link().club || { g: null, calls: [], asked: [], wants: [], asking: [] };
const mine = () => (me() && me().guild ? guildAt(me().guild) : null);
const members = id => sides().filter(s => s.guild === id).sort((a, b) => (guildAt(id).lead === b.id) - (guildAt(id).lead === a.id) || b.rank - a.rank || a.who.localeCompare(b.who));
const chief = () => !!mine() && mine().lead === self(), officer = () => chief() || (!!me() && !!me().rank);
const dot = s => `<i class="dot" style="background:${esc(s.col)}"></i>`;
const home = s => { if (s.seat !== null) return s.n; return s.roam ? 'no burrow yet' : 'burrow lost'; };
const rankOf = (g, s) => { if (g.lead === s.id) return 'leader'; return s.rank ? 'captain' : ''; };
const count = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const back = tab => ({ back: 'g_tab', backData: { k: tab } });
async function ask(k, o, good) { const r = await link().ask(k, o); if (r.why) toast(r.why, 1); else if (good) toast(good); redraw(); return r; }

// ---------- the pages ----------
const TABS = [['mine', 'Guild'], ['share', 'Share burrow'], ['all', 'All guilds'], ['chat', 'Chat']];
export function guildPage(tab = st.tab) {
  if (!link()) return;
  st.tab = tab;
  sheet('Guild', () => PAGE[st.tab](), { live: 1, tall: 1, tabs: TABS.map(([k, n]) => btn(n, 'g_tab', { k, cls: k === st.tab ? 'on' : '' })).join('') });
}
const callBox = id => { const g = guildAt(id); return g ? `<div class="box"><p><b>${esc(g.n)}</b> invites you to join their guild. Members cannot attack each other, and they can build together.</p><div class="row">${btn('Join guild', 'g_join', { k: id, cls: 'pri' })}${btn('Decline', 'g_no', { k: id })}</div></div>` : ''; };
function outside() {
  return `${club().calls.map(callBox).join('')}
  <p>A guild is a team of players. Members cannot attack each other. They can chat in private, help each other in battle, and build in the same burrow.</p>
  <h3>Join with a code</h3><div class="row"><input id="gcode" data-enter="g_code" class="grow" maxlength="12" placeholder="Guild code" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Guild code">${btn('Join', 'g_code', { cls: 'pri' })}</div>
  <h3>Create a guild</h3><div class="row"><input id="gname" data-enter="g_make" class="grow" maxlength="28" placeholder="Guild name" autocomplete="off" aria-label="Guild name">${btn('Create', 'g_make')}</div>
  <h3>Find a guild</h3><div class="row">${btn('Show all guilds', 'g_tab', { k: 'all' })}</div>`;
}
function memberRow(g, s) {
  const r = rankOf(g, s), here = link().peers.some(p => p.side === s.id);
  return btn(`${dot(s)}<span class="grow"><b>${esc(s.who)}${s.id === self() ? ' (you)' : ''}</b><small class="whole">${esc(home(s))}${here ? '. On this map with you now' : ''}</small></span>${r ? `<em>${r}</em>` : ''}`, 'g_who', { k: s.id, cls: 'li' });
}
function inside() {
  const g = mine(), c = club().g, l = members(g.id), asks = c ? c.asks.map(side).filter(Boolean) : [];
  return `<h3 class="h0">${esc(g.n)}</h3><p class="dim">${count(l.length, 'member')}, score ${num(l.reduce((n, s) => n + (s.score || 0), 0))}.</p>
  ${asks.map(s => `<div class="box"><p><b>${esc(s.who)}</b> asks to join your guild (${esc(home(s))}).</p><div class="row">${btn('Accept', 'g_let', { k: s.id, cls: 'pri' })}${btn('Decline', 'g_deny', { k: s.id })}</div></div>`).join('')}
  ${l.map(s => memberRow(g, s)).join('')}
  ${officer() && c ? `<h3>Invite a friend</h3><p>Send your friend this link or this code. Anybody who has it can join at once.</p><div class="box code"><b>${esc(c.code.slice(0, 4))} ${esc(c.code.slice(4))}</b></div><div class="row wrap gap">${btn('Send the link', 'g_link', { cls: 'pri' })}${btn('Invite a player', 'g_free')}</div>` : '<p class="dim">Only the leader and the captains can invite players.</p>'}
  ${chief() ? `<h3>Who can join</h3><div class="chips">${btn('Anybody', 'g_open', { k: 1, cls: g.open ? 'on' : '' })}${btn('Ask first', 'g_open', { k: 0, cls: g.open ? '' : 'on' })}</div><p class="dim">Ask first: players send a request, and you accept or decline it. Anybody with the code can always join at once.</p><div class="row wrap gap">${btn('Rename guild', 'g_name')}${btn('New code', 'g_fresh')}</div>` : ''}
  <div class="row wrap gap">${btn('Leave guild', 'g_leave', { cls: 'bad' })}</div>`;
}
// Whether somebody may build in the burrow of `s`, and what can be done about it.
export function wayIn(s) {
  const L = link(), asked = club().asking.includes(s.id);
  if (s.id === self()) return btn('My burrow', 'g_play', { k: s.id, cls: 'pri' });
  if (L.mayBuild(s.id)) return btn('Build there', 'g_play', { k: s.id, cls: 'pri' });
  return `${btn('Look inside', 'g_look', { k: s.id })}${btn(asked ? 'Request sent' : 'Ask to build there', 'g_ask', { k: s.id, off: asked })}`;
}
function share() {
  const p = me(), g = mine();
  if (!g) return `<p>You and your friends can build in one burrow at the same time, each with your own account.</p><p>You must be in the same guild first. Create a guild and send your friend the code, or join their guild.</p><div class="row">${btn('Create or join', 'g_tab', { k: 'mine', cls: 'pri' })}</div>`;
  const l = members(g.id).filter(s => s.id !== self()), wants = club().wants.map(side).filter(Boolean);
  let h = wants.map(s => `<div class="box"><p><b>${esc(s.who)}</b> asks to build in your burrow, ${esc(p.n)}.</p><div class="row">${btn('Allow', 'g_may', { k: s.id, v: 1, cls: 'pri' })}${btn('Decline', 'g_may', { k: s.id, v: 0 })}</div></div>`).join('');
  if (p.seat !== null) {
    h += `<h3 class="h0">Who can build in ${esc(p.n)}</h3><p>Players who can build in your burrow can do almost everything that you can do there, even while you are offline. They can use your goods and command your squads. Only you can surrender to an enemy.</p>
    <div class="chips">${btn('Chosen members', 'g_all', { k: 0, cls: p.share ? '' : 'on' })}${btn('The whole guild', 'g_all', { k: 1, cls: p.share ? 'on' : '' })}</div>`;
    if (!p.share) h += l.map(s => { const may = p.help.includes(s.id); return btn(`${dot(s)}<span class="grow"><b>${esc(s.who)}</b><small>${may ? 'can build' : 'can only look'}</small></span><span class="tick ${may ? 'on' : ''}">${may ? ic('check') : ''}</span>`, 'g_may', { k: s.id, v: may ? 0 : 1, cls: 'li' }); }).join('') || '<p class="dim">Nobody else is in your guild yet. Tap Guild above to invite friends.</p>';
  }
  const others = l.filter(s => s.seat !== null);
  return `${h}<h3>Burrows of your guild</h3>${others.map(s => `<div class="box"><div class="row">${dot(s)}<b class="grow">${esc(s.n)}</b><em>${s.awake ? 'active now' : 'paused'}</em></div><p class="dim">Burrow of ${esc(s.who)}. ${count(s.folk, 'mole')}.</p><div class="row wrap gap">${link().side === s.id ? '<b class="gold">You are building here now.</b>' : wayIn(s)}</div></div>`).join('') || '<p class="dim">No other member has a burrow yet.</p>'}
  ${link().helping && p.seat !== null ? `<div class="row wrap gap">${btn(`Go back to ${esc(p.n)}`, 'g_play', { k: self() })}</div>` : ''}`;
}
function all() {
  const l = guilds().map(g => ({ g, m: members(g.id) })).map(o => ({ ...o, score: o.m.reduce((n, s) => n + (s.score || 0), 0) })).sort((a, b) => b.score - a.score || b.m.length - a.m.length), free = !mine();
  return l.map(({ g, m, score }) => {
    let act = '';
    if (mine() === g) act = '<em>yours</em>';
    else if (free) act = club().asked.includes(g.id) ? btn('Request sent', 'g_no', { k: g.id, off: 1 }) : btn(g.open || club().calls.includes(g.id) ? 'Join' : 'Ask to join', 'g_join', { k: g.id });
    const lead = side(g.lead);
    return `<div class="li"><span class="grow"><b>${esc(g.n)}</b><small class="whole">${lead ? `Led by ${esc(lead.who)}. ` : ''}${count(m.length, 'member')}, score ${num(score)}</small></span>${act}</div>`;
  }).join('') || `<p>There are no guilds on this server yet.</p><div class="row">${btn('Create a guild', 'g_tab', { k: 'mine', cls: 'pri' })}</div>`;
}
const rows = () => (club().g ? club().g.chat : []).slice().reverse().map(c => `<div class="ev"><b>${dot(c)} ${esc(c.who)}</b>${esc(c.txt)}</div>`).join('') || '<p class="dim">No messages yet. Write the first one.</p>';
const chat = () => (mine() ? `<div class="row"><input id="gsay" data-enter="g_say" class="grow" maxlength="200" placeholder="Message to your guild" autocomplete="off" aria-label="Message to the guild">${btn('Send', 'g_say', { cls: 'pri' })}</div><div id="gchat" class="gap">${rows()}</div>` : '<p>You are not in a guild. Join or create one to chat here in private.</p>');
const PAGE = { mine: () => (mine() ? inside() : outside()), share, all, chat };

function who(id) { // one member
  const s = side(id), g = mine();
  if (!s || !g || s.guild !== g.id) { guildPage('mine'); return; }
  const other = s.id !== self(), p = me(), may = p.help.includes(s.id);
  sheet(s.who, () => `<p>${rankOf(g, s) ? `${rankOf(g, s) === 'leader' ? 'Leader' : 'Captain'} of ${esc(g.n)}. ` : ''}${s.seat === null ? 'This player has no burrow.' : `Their burrow is ${esc(s.n)}, with ${count(s.folk, 'mole')}.`}</p>
  ${s.seat === null ? '' : `<div class="row wrap gap">${wayIn(s)}${btn('Show on map', 'g_map', { k: s.seat })}</div>`}
  ${other && p.seat !== null && !p.share ? `<div class="row wrap gap">${btn(may ? 'Stop them from building in your burrow' : 'Let them build in your burrow', 'g_may', { k: s.id, v: may ? 0 : 1, cls: may ? 'on' : '', page: 'share' })}</div>` : ''}
  ${other && chief() ? `<h3>Rank</h3><div class="chips">${btn('Member', 'g_rank', { k: s.id, v: 0, cls: s.rank ? '' : 'on' })}${btn('Captain', 'g_rank', { k: s.id, v: 1, cls: s.rank ? 'on' : '' })}${btn('Leader', 'g_rank', { k: s.id, v: 2 })}</div><p class="dim">Captains can invite, accept and remove players. A guild has only one leader.</p>` : ''}
  ${other && officer() && g.lead !== s.id && (chief() || !s.rank) ? `<div class="row gap">${btn('Remove from guild', 'g_kick', { k: s.id, cls: 'bad' })}</div>` : ''}`, back('mine'));
}
const sure = (title, txt, yes, a, d = {}) => sheet(title, () => `<p>${txt}</p><div class="row gap">${btn(yes, a, { ...d, cls: 'bad' })}${btn('Cancel', 'g_tab', { k: 'mine' })}</div>`, back('mine'));
const free = () => sheet('Invite a player', () => sides().filter(s => !s.guild).sort((a, b) => a.who.localeCompare(b.who)).map(s => { const sent = club().g && club().g.calls.includes(s.id); return btn(`${dot(s)}<span class="grow"><b>${esc(s.who)}</b><small>${esc(home(s))}</small></span>${sent ? '<em>invited</em>' : ''}`, 'g_call', { k: s.id, cls: 'li', off: sent }); }).join('') || '<p>There is nobody to invite. All other players on this server are already in a guild.</p>', { tall: 1, live: 1, ...back('mine') });

// ---------- invitations by link ----------
async function send() {
  const url = app.inviteUrl(club().g.code), text = `Join ${mine().n} in Moldwarp`;
  if (navigator.share) { try { await navigator.share({ title: 'Moldwarp', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('The link is copied. Send it to your friend.', 1); } catch { sheet('Invitation link', () => `<p>Copy this link and send it to your friend.</p><p class="box link">${esc(url)}</p>`, back('mine')); }
}

// ---------- in the burrow of a friend ----------
export async function play(id) { // run another burrow, or your own again
  const L = link(), here = L.room && L.room.kind === 'burrow' && L.room.side === id && app.G;
  st.going = true;
  const r = await L.ask('play', { side: id });
  if (r.why) { st.going = false; toast(r.why, 1); return; }
  hideSheet();
  const s = L.sideOf(id);
  if (here) app.closeMap(); else if (s && s.seat !== null) await app.goTo('home'); else if (app.link === L) { if (L.room) { L.leave(); app.closeRoom({ why: 'You no longer build in that burrow.' }, { kind: 'none' }); } else app.warMap(); }
  st.going = false;
  if (app.G && L.room) app.dressMap();
}
export function lookerDock() { // what a guest sees who has nobody to command
  const r = link().room, s = r ? side(r.visit || (r.kind === 'burrow' ? r.side : 0)) : null;
  if (!s || !me() || me().team !== s.team) return '';
  const mate = !!me().guild && me().guild === s.guild, may = link().mayBuild(s.id), asked = club().asking.includes(s.id);
  let act = '';
  if (may) act = btn('Build here', 'g_play', { k: s.id, cls: 'pri' });
  else if (mate) act = btn(asked ? 'Request sent' : 'Ask to build here', 'g_ask', { k: s.id, cls: 'pri', off: asked });
  return `<p class="hint"><b>Just looking</b> This is the burrow of ${esc(s.who)}${r.visit ? ', who is offline' : ''}. ${may ? 'You can build here.' : 'To walk around here, send some of your squads.'}</p><div class="row gap">${act}${btn('Send squads here', 'r_to', { k: s.seat })}</div>`;
}
const short = n => (n.length > 13 ? `${n.slice(0, 12).trim()}…` : n);
let shown = '';
export function drawPeers() { // the names of those who are on the same map, over the map
  const e = $('#peers'), l = link() ? link().peers : [], h = l.slice(0, 5).map(p => btn(`${dot(p)}${esc(short(p.n))}`, 'g_go', { k: p.id, aria: `Go to where ${p.n} is looking` })).join('') + (l.length > 5 ? `<span>+${l.length - 5}</span>` : '');
  V.peers = l;
  if (!e || (h === shown && e.dataset.has === (h ? '1' : ''))) return;
  shown = h; e.dataset.has = h ? '1' : ''; e.innerHTML = h; e.hidden = !h;
}
let came = 0;
export function peers(now, was) {
  const t = performance.now(), here = link().room, first = !was.length && t - came < 4000; // whoever was here before us did not come
  for (const p of now) if (!was.some(q => q.id === p.id) && t - (st.met.get(p.side) ?? -1e9) > 60000) { st.met.set(p.side, t); toast(p.b && !first && here.side === link().side ? `${p.n} is building with you now.` : `${p.n} is looking at this map too.`); }
  drawPeers();
}
export function roleChanged(m) { // another burrow is ours to run now, or no longer
  if (m.why) toast(m.why, 2);
  if (link().mine) V.team = link().mine.team;
  if (!st.going && app.G && link().room && !$('#hud').hidden) app.dressMap();
}
// What a friend just marked glows for a moment, with their name.
export function flash(name, a, conn) {
  const p = link().peers.find(q => q.id === conn);
  if (!p || !a) return;
  let r = null, z = a.z;
  if (a.r && z !== undefined) r = a.r;
  else if (Number.isInteger(a.i) && name !== 'story') { const x = a.i % W, y = Math.floor(a.i / W) % H; z = Math.floor(a.i / (W * H)); r = { x0: x, y0: y, x1: x, y1: y }; } else if (name === 'work' && link().G) { const w = link().G.works.at(-1); if (w) { r = { x0: w.size[0], y0: w.size[1], x1: w.size[0] + w.size[3] - 1, y1: w.size[1] + w.size[4] - 1 }; z = w.size[2]; } }
  if (!r) return;
  V.glow = [...(V.glow || []).filter(g => g.t > performance.now()), { ...r, z, col: p.col, n: p.n, t: performance.now() + 2600 }].slice(-12);
}
let sent = '', at = 0;
export function tellPlace(now) { // where we look, twice a second at most and only while a friend is here
  const L = link();
  if (now - at < 500 || !L || !L.room || !L.peers.length || app.offline() || !V.ts) return;
  const x = Math.max(0, Math.min(W - 1, Math.floor(V.x + V.w / V.ts / 2))), y = Math.max(0, Math.min(H - 1, Math.floor(V.y + V.h / V.ts * .42))), key = `${L.room.r},${x},${y},${V.z},${L.peers.length}`;
  if (key === sent) return;
  sent = key; at = now; L.look(x, y, V.z);
}
// ---------- on the war map ----------
export const callBoxes = () => club().calls.map(callBox).join('');
export function helpBox() { // at the top of the overview
  const L = link(), s = L.mine, p = me();
  if (L.helping && s) return `<div class="box"><p>You are building in <b>${esc(s.n)}</b>, the burrow of ${esc(s.who)}. You can command its squads and war parties too.</p><div class="row wrap gap">${p.seat === null ? btn('Leave this burrow', 'g_play', { k: L.self }) : btn(`Go back to ${esc(p.n)}`, 'g_play', { k: L.self })}</div></div>`;
  return '';
}
export const openTo = () => (!me() ? [] : sides().filter(s => s.id !== self() && s.seat !== null && link().mayBuild(s.id)));
export function guildLine(b) { // under the name of a burrow on the map
  if (!link().self) return '';
  const g = guildAt(b.guild), g0 = mine();
  let h = g ? `<p>${b.id === self() ? 'You are' : `${esc(b.who)} is`} in the guild <b>${esc(g.n)}</b>.</p>` : '';
  if (b.id === self()) return h;
  if (g && g === g0) return `${h}<div class="row wrap gap">${link().side === b.id ? btn('Go inside', 'r_home', { cls: 'pri' }) : wayIn(b)}</div>`;
  if (g && !g0) h += `<div class="row wrap gap">${club().asked.includes(g.id) ? btn('Request sent', 'g_no', { k: g.id, off: 1 }) : btn(`${g.open ? 'Join' : 'Ask to join'} ${esc(g.n)}`, 'g_join', { k: g.id })}</div>`;
  if (!g && g0 && officer()) { const been = club().g && club().g.calls.includes(b.id); h += `<div class="row wrap gap">${btn(been ? 'Invitation sent' : 'Invite to your guild', 'g_call', { k: b.id, off: been })}</div>`; }
  if (!g && !g0) h += `<div class="row wrap gap">${btn('Create a guild', 'g_tab', { k: 'mine' })}</div>`;
  return h;
}
const act = (o, good) => ask('guild', o, good);
const val = s => { const e = $(s); return e ? e.value.trim() : ''; };
async function enterBy(p, good) { const r = await p; if (r.ok && !r.asked) { toast(good || 'You joined the guild.', 1); guildPage(link().person && !link().person.roam ? 'mine' : 'share'); } else if (r.asked) toast('Request sent. The leader or a captain must accept it.'); }
export const byCode = code => enterBy(act({ act: 'code', code }), 'You joined the guild.');
on({
  guild: () => guildPage(), g_tab: d => guildPage(d.k || 'mine'), g_who: d => who(+d.k),
  g_make: () => { const name = val('#gname'); if (name.length < 3) { toast('A guild name needs at least 3 letters.'); return; } enterBy(act({ act: 'make', name }), `You created ${name}. Now invite your friends.`); },
  g_code: () => { const code = val('#gcode'); if (code) byCode(code); else toast('Type the guild code first.'); }, g_join: d => enterBy(act({ act: 'join', g: +d.k }), 'You joined the guild.'), g_no: d => act({ act: 'refuse', g: +d.k }),
  g_let: d => act({ act: 'let', to: +d.k }), g_deny: d => act({ act: 'deny', to: +d.k }), g_open: d => act({ act: 'set', open: +d.k }), g_free: free, g_call: d => act({ act: 'invite', to: +d.k }, 'Invitation sent.'), g_link: send,
  g_fresh: () => act({ act: 'set', fresh: 1 }, 'There is a new code now. The old code and link no longer work.'),
  g_name: () => sheet('Rename guild', () => `<div class="row"><input id="nn" data-enter="g_named" class="grow" maxlength="28" value="${esc(mine() ? mine().n : '')}" aria-label="Guild name">${btn('Save', 'g_named', { cls: 'pri' })}</div>`, back('mine')), g_named: async () => { const name = val('#nn'); const r = await act({ act: 'set', name }); if (!r.why) guildPage('mine'); },
  g_rank: async d => { if (+d.v === 2) { const s = side(+d.k); sure('Change the leader?', `${esc(s.who)} becomes the leader of the guild, and you become a captain.`, 'Change leader', 'g_crown', { k: d.k }); return; } await act({ act: 'rank', to: +d.k, v: +d.v }); who(+d.k); }, g_crown: async d => { await act({ act: 'rank', to: +d.k, v: 2 }); guildPage('mine'); },
  g_kick: d => { const s = side(+d.k); sure(`Remove ${s.who}?`, `${esc(s.who)} must leave the guild and can no longer build in the burrows of its members.`, 'Remove', 'g_kicked', { k: d.k }); }, g_kicked: async d => { await act({ act: 'kick', to: +d.k }); guildPage('mine'); },
  g_leave: () => sure('Leave the guild?', `You and the other members can no longer build in each other’s burrows.${link().realm.rules.pvp ? ' They can also attack you.' : ''}`, 'Leave guild', 'g_left'), g_left: async () => { await act({ act: 'leave' }); guildPage('mine'); },
  g_ask: async d => { const r = await ask('help', { act: 'ask', to: +d.k }); if (r.ok && !r.may) toast('Request sent. They see it when they are online.'); app.look(); },
  g_may: async d => { await ask('help', { act: +d.v ? 'let' : 'stop', to: +d.k }); if (d.page) guildPage(d.page); }, g_all: d => ask('help', { act: 'all', v: +d.k }),
  g_play: d => play(+d.k), g_look: async d => { hideSheet(); await app.goTo({ at: side(+d.k).seat }); }, g_map: d => { hideSheet(); app.warMap(+d.k); },
  g_go: d => { const p = link().peers.find(q => q.id === +d.k); if (!p || !p.at) { toast('It is not known yet where they are looking. Try again in a moment.'); return; } V.troop = false; V.follow = 0; app.goto(p.at[0] + p.at[1] * W + p.at[2] * W * H); },
  g_say: async () => { const t = val('#gsay'); if (!t) return; const r = await link().ask('chat', { t, g: 1 }); if (r.why) toast(r.why); else { const e = $('#gsay'); if (e) e.value = ''; } },
});
let heard = -1; // the last word that was shown, or -1 before the first look
export function clubNews() { // something changed that only we may know
  const l = club().g ? club().g.chat : [], e = l[l.length - 1], log = $('#gchat');
  if (log) log.innerHTML = rows();
  const first = heard < 0;
  if (first) heard = 0;
  if (!e || e.id <= heard) return;
  heard = e.id;
  if (!first && !log && e.by !== self()) toast(`${e.who} (guild): ${e.txt.slice(0, 90)}`, 0, -1, () => guildPage('chat'));
}
export const fresh = () => { heard = -1; sent = ''; st.met.clear(); V.glow = []; V.peers = []; };
export const newMap = () => { came = performance.now(); sent = ''; V.glow = []; drawPeers(); };
