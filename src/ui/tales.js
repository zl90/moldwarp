// The tales of the burrow: the Great Table, the old riddle, the warlord, the oath-friends and the tapestry.
import { L, W, H, TPD } from '../data.js';
import { folk } from '../sim/core.js';
import { addOrder } from '../sim/build.js';
import { builts } from '../sim/match.js';
import { tradeOf, skill, an } from '../sim/units.js';
import { feastWord, feastPlace, menuOf, feastBar, nextName, callFeast } from '../sim/feast.js';
import { hintsOf, goalOf, wisest, ponder, markSearch, heroBlades, giveBlade } from '../sim/riddle.js';
import { TRAITS, PEO, tributeOf, tributeWords, reply } from '../sim/warlord.js';
import { COMPANY, SWORN, pactsOf, hamperBar, sendHamper, companyWord, captainOf } from '../sim/bell.js';
import { ROOM, untold, sceneOf, wantNext } from '../sim/tapestry.js';
import { plain } from '../world/history.js';
import { esc, cap, btn, meter, kv, sheet, on, redraw, hideSheet, toast } from './dom.js';
import { app, num } from './state.js';
import { pic, itemPic } from './icons.js';

const G_ = () => app.G;
const days = t => { const n = Math.max(1, Math.ceil(t / TPD)); return n === 1 ? 'a day' : `${n} days`; };
const back = { back: 'more' };

// ---------- the great table ----------
const COURSE = { main: 'i:meal', soup: 'i:mug:#7c9450', bread: 'i:flour', cheese: 'i:cheese', sweet: 'i:honey', cup: 'i:drink:#a87c48' };
function great() { sheet('The Great Table', () => tableBody(G_()), { live: 1, tall: 1, ...back }); }
function tableBody(G) {
  const f = G.feast, on_ = f && f.menu && f.end > G.tick, menu = menuOf(G), why = feastBar(G), n = menu.filter(m => m.ok).length;
  let h = '';
  if (on_) {
    h += `<p class="gold">The ${esc(f.n)} is on now. ${f.guests ? `${f.guests} neighbor${f.guests > 1 ? 's' : ''} came.` : ''}</p><p>On the table: ${esc(f.menu.join(', '))}.</p>${[f.toast, f.song, f.champ && `${f.champ} won the pudding contest`].filter(Boolean).map(t => `<p>${esc(t)}.</p>`).join('')}`;
  } else {
    h += `<p>Four great feasts come by themselves each year. You can also call one at any time. It uses food from the stores, and a fuller table makes a better feast.</p>
    <h3>If we ate today</h3>${menu.map(m => `<div class="li">${pic(COURSE[m.k])}<span class="grow"><b>${esc(m.dish && m.ok ? cap(m.dish) : m.n)}</b><small>${m.ok ? m.n : `${m.n}: needs ${m.need}`}</small></span><em class="${m.ok ? 'good' : 'ill'}">${num(m.have)} of ${m.want}</em></div>`).join('')}
    <p class="dim">${n} of ${menu.length} courses are ready.${feastPlace(G) ? '' : ' A feast needs a tavern or a gathering hall.'}</p>${btn(`Call the ${esc(nextName(G))}`, 'tcall', { cls: 'pri wide', off: !!why })}${why ? `<p class="dim">${esc(why)}</p>` : ''}`;
  }
  if (G.feasts.length) h += `<h3>Feasts gone by</h3>${G.feasts.map((q, k) => btn(`<span class="grow"><b>${esc(q.n)}</b><small>Year ${q.y}, ${feastWord(q.score)}</small></span><em>${q.score}</em>`, 'tpast', { k, cls: 'li' })).join('')}`;
  return h;
}
function past(k) {
  const q = G_().feasts[k];
  if (!q) { great(); return; }
  sheet(q.n, () => `${kv([['Year', q.y], ['Folk called it', feastWord(q.score)], ['Score', `${q.score} of 100`], ['Cook', esc(q.cook || 'nobody in particular')], ['Neighbors', q.guests || 'none']])}<h3>On the table</h3><ul>${q.menu.map(m => `<li>${esc(cap(m))}</li>`).join('')}</ul>${[q.toast, q.song, q.champ && `${q.champ} ate ${q.bowls} bowls and won the pudding contest`].filter(Boolean).map(t => `<p>${esc(cap(t))}.</p>`).join('')}${q.tale ? `<p>${esc(q.tale)}</p>` : ''}`, { back: 'tgreat' });
}

// ---------- the old riddle ----------
const TITLE = ['The verse on the parchment', 'The verse on the stone', 'The verse in the casket'];
const KNOWN = ['To the first camp', 'To the waystone', 'To the casket’s hole'];
const lastPlace = (G, r) => [G.start, r.stone, r.spot][r.step];
function riddleSheet() { sheet('The old riddle', () => riddleBody(G_()), { live: 1, tall: 1, ...back }); }
const verse = l => `<p class="verse">${l.map(esc).join('<br>')}</p>`;
function riddleBody(G) {
  const r = G.riddle, blades = heroBlades(G);
  const kept = blades.length ? `<h3>Famous blades</h3>${blades.map(it => { const u = G.unitById.get(it.bearer); return `<div class="box"><div class="row">${itemPic(it)}<b class="grow">${esc(cap(it.name))}</b></div><p>${esc(it.desc)}</p><p class="dim">${u && !u.gone ? `${esc(u.name)} bears it.` : 'Nobody bears it.'} It strikes harder and truer than any other blade.</p>${btn('Choose who bears it', 'tbearer', { k: it.id })}</div>`; }).join('')}` : '';
  if (!r) return `<p>Nobody has found a verse yet. Children look into every hollow root, so one may turn up after the first week.</p>${kept}`;
  if (r.done) return `<p class="gold">${esc(r.by)} solved the riddle and found ${esc(r.name)}.</p>${kept}<h3>The three verses</h3>${r.verses.map(verse).join('')}<p class="dim">Other heroes slept under these hills. Another verse may turn up some day.</p>`;
  const s = r.step, h = hintsOf(G), n = r.hints[s], wise = wisest(G), who = r.think && G.unitById.get(r.think.who);
  let out = `<p>The hero ${esc(r.hero.n)} hid a weapon somewhere under this hill. Three verses lead to it.</p><h3>${TITLE[s]}</h3>${verse(r.verses[s])}`;
  if (n) out += `<h3>What we worked out</h3>${h.slice(0, n).map(t => `<p>${esc(t)}</p>`).join('')}`;
  if (who) out += `<p class="dim">${esc(who.name)} is thinking about the verse.</p>`;
  else if (n < 2 && wise) out += btn(`Ask ${esc(wise.name)} for ${n ? 'the answer' : 'a hint'}`, 'tponder', { cls: 'wide' });
  out += `<h3>Search</h3><p>Choose the level first, then mark the tile. Somebody will go and search there. A wrong place costs only time.</p>${r.mark >= 0 ? `<p class="gold">A place is marked on level ${lev(r.mark)}. ${G.units.some(u => u.job && u.job.type === 'search') ? 'Somebody is on the way.' : 'Nobody is there yet.'}</p>` : ''}<div class="row wrap gap">${btn('Mark a place', 'taim', { cls: 'pri' })}${btn(KNOWN[s], 'goto', { k: lastPlace(G, r) })}${n > 1 ? btn('Show the answer', 'tgoal') : ''}${r.mark >= 0 ? btn('Rub out the mark', 'tunmark') : ''}</div>`;
  if (r.tries) out += `<p class="dim">${r.tries} wrong place${r.tries > 1 ? 's' : ''} so far.</p>`;
  if (s) out += `<h3>Verses solved</h3>${r.verses.slice(0, s).map(verse).join('')}`;
  return out + kept;
}
const lev = i => { const n = Math.floor(i / L) - 23; return n > 0 ? `+${n}` : `${n}`; };
// How far a tile is from the last clue, so that nobody has to count squares on a small screen.
export function pacesFrom(G, i) {
  const r = G.riddle, a = lastPlace(G, r), x = i % W - a % W, y = Math.floor(i / W) % H - Math.floor(a / W) % H, z = Math.floor(i / L) - Math.floor(a / L);
  const l = [x && `${Math.abs(x)} ${x > 0 ? 'east' : 'west'}`, y && `${Math.abs(y)} ${y > 0 ? 'south' : 'north'}`, z && `${Math.abs(z)} ${z > 0 ? 'up' : 'down'}`].filter(Boolean);
  return `${l.length ? l.join(', ') : 'The very place'} ${l.length ? 'from' : 'of'} ${['the first camp', 'the waystone', 'the casket’s hole'][r.step]}`;
}
export function searchHere(i) {
  const G = G_(), far = pacesFrom(G, i);
  toast(`${markSearch(G, i)} (${far}.)`, 1);
}
function aim() {
  const G = G_(), r = G.riddle;
  if (!r || r.done) return;
  app.goto(lastPlace(G, r));
  app.setTool({ k: 'aim', title: 'Search', hint: 'Choose the level, then tap the tile to search. Tap again to move the mark. Tap Done when you are happy.', fn: (x, y, z) => searchHere(app.at(x, y, z)) });
}
function bearer(id) {
  const G = G_(), it = G.items.get(+id);
  if (!it) { riddleSheet(); return; }
  sheet(`Who bears ${it.name}?`, () => folk(G).filter(u => !u.child).sort((a, b) => skill(b, 'fight') - skill(a, 'fight')).map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(u.name)}</b><small>${esc(tradeOf(u))}, fighting ${skill(u, 'fight')}${u.squad ? ', in a squad' : ''}</small></span>${it.bearer === u.id ? '<em class="good">bears it</em>' : ''}`, 'tbear', { k: u.id, it: it.id, cls: 'li' })).join(''), { tall: 1, back: 'triddle' });
}

// ---------- the warlord ----------
function lordSheet() { sheet('The warlord', () => lordBody(G_()), { live: 1, tall: 1, ...back }); }
const PLAN = {
  rumor: () => 'Moving this way. No message has come yet.', asked: () => 'Waits for our answer.', march: (G, L0) => `On the march. The horde will be here in about ${days(L0.next - G.tick)}.`,
  siege: () => 'Here, at our doors!', away: () => 'Away beyond the hills, but not for ever.', dead: (G, L0) => `Dead, by the paw of ${L0.by}.`,
};
function lordBody(G) {
  const q = G.lord;
  if (!q) return `<p>No warlord knows of this burrow yet. When it grows large or rich, one will.</p><p class="dim">A warlord sends letters and asks for tribute. You can pay, or refuse and fight. They have a name, a temper and a long memory.</p>${G.peace ? '<p class="dim">Peaceful play is on, so none will come.</p>' : ''}`;
  const t = TRAITS[q.trait];
  let h = `<div class="who">${pic(`v:${q.sp}`, 'big')}<div class="grow"><b>${esc(q.n)}</b><p>${esc(cap(an(PEO[q.sp])))} who leads ${esc(q.horde)}.</p><p class="${q.dead ? 'good' : 'gold'}">${esc(PLAN[q.plan](G, q))}</p></div></div>`;
  if (q.ask) {
    const r = tributeOf(G);
    h += `<div class="box"><p class="verse">“Your doors are small and my friends are many. Send tribute worth ${num(q.ask.v)} acorns. I will wait ${days(q.ask.end - G.tick)}.”</p></div><p>${r.ok ? `The stores can pay with: ${esc(tributeWords(r.list))}.` : `<span class="ill">The stores can spare goods worth only ${num(r.sum)} acorns.</span>`}</p><div class="row wrap gap">${btn('Pay the tribute', 'tpay', { off: !r.ok })}${btn('Refuse, and send a turnip', 'tturnip', { cls: 'pri' })}</div><p class="dim">Payment buys time, and folk are ashamed of it. The next demand will be higher. If you refuse, the horde marches within a few days.</p>`;
  }
  h += `<h3>What we know</h3><p><b>${t[0]}.</b> ${t[1]}</p>${kv([['Sieges here', q.met], ['Tribute paid', q.paid ? `${q.paid} time${q.paid > 1 ? 's' : ''}` : 'never'], ['Refused', q.refused ? `${q.refused} time${q.refused > 1 ? 's' : ''}` : 'never'], q.scars.length && ['Scars', esc(q.scars.join(', '))]])}`;
  if (q.dead) h += '<p>The horde is broken. A feast in honor of the day would please everybody.</p>';
  else h += '<h3>How to end it</h3><p>A warlord who is hurt will run, and comes back stronger. Bring them down before they reach the edge of the map, and the horde breaks for good. Cage traps, a squad, sworn friends and a famous blade all help.</p>';
  return h;
}

// ---------- the bell and the oath-friends ----------
function oathSheet() { sheet('Oath-friends', () => oathBody(G_()), { live: 1, tall: 1, ...back }); }
function oathBody(G) {
  const bells = builts(G, 'bell');
  return `<p>Four companies live beyond the hills. When their trust reaches ${SWORN}, they swear an oath, and then they come to fight when the great bell rings.</p>${bells.length ? btn('Look at the great bell', 'bld', { k: bells[0].id }) : '<p class="ill">There is no great bell. Cast one at a smithy, then hang it from Build, under Structures.</p>'}
  ${pactsOf(G).map(p => { const C = COMPANY[p.k], why = hamperBar(G, p.k); return `<div class="box gap"><div class="who">${pic(`f:${p.k}:${p.trust % 6}`)}<div class="grow"><b>${esc(cap(p.n))}</b><p class="dim">${esc(cap(companyWord(p)))}. Led by ${esc(captainOf(p))}. From ${C.seat}.</p></div></div>${C.way ? `<p>${C.way}</p>` : ''}<div class="meters"><span>Trust ${p.trust}</span>${meter(p.trust, p.sworn ? '#70c060' : '#e0b040')}</div><p class="dim">${oathWord(G, p)}</p>${btn('Send a hamper', 'thamper', { k: p.k, off: !!why })}${why ? `<p class="dim">${esc(why)}</p>` : '<p class="dim">6 meals and 6 drinks. It wins 12 trust.</p>'}</div>`; }).join('')}
  <h3>What wins trust</h3><p>Guests at a good feast, fair trade, treaties, a hamper, and the end of a warlord. Trust falls each time they march for you, and more when one of them dies here.</p>`;
}
function oathWord(G, p) {
  const past_ = p.helped ? ` They have come ${p.helped} time${p.helped > 1 ? 's' : ''}${p.lost ? `, and lost ${p.lost}` : ''}.` : '';
  if (p.here) return `Here now, and fighting beside us.${past_}`;
  if (p.rest > G.tick) return `Resting at home. Ready again in ${days(p.rest - G.tick)}.${past_}`;
  return `${p.sworn ? 'They swore to come when the bell calls.' : 'No oath yet.'}${past_}`;
}

// ---------- the tapestry ----------
function tapestrySheet() { sheet('The tapestry', () => sewnBody(G_()), { live: 1, tall: 1, ...back }); }
const panelRow = (code, p) => `<div class="panel">${pic(code, 'pan')}<div class="grow"><b>Year ${p.y}</b><p>${esc(cap(p.txt))}</p>${p.by ? `<small>Sewn by ${esc(p.by)}</small>` : ''}</div></div>`;
export const panelRows = b => (b.panels || []).map((p, k) => panelRow(`t:${b.id}:${k}`, p)).join('');
function sewnBody(G) {
  const l = builts(G, 'tapestry'), next = untold(G)[0], loom = builts(G, 'loom')[0], loose = [...G.items.values()].filter(it => it.t === 'panel' && it.panel), waiting = loom ? loom.orders.filter(o => o.r === 'l_panel').length : 0;
  let h = `<p>Weavers sew what happens here into a tapestry, one panel at a time. ${l.length ? '' : 'Hang a tapestry frame first, from Build, under Structures.'}</p><h3>Next to be sewn</h3>`;
  h += next ? `<div class="panel">${pic(`s:${sceneOf(next.t)}`, 'pan')}<div class="grow"><b>Year ${next.y}</b><p>${esc(cap(plain(G.world, next.t)))}</p></div></div>` : '<p class="dim">Every story is sewn. The next panel will be a border of leaves.</p>';
  h += `<div class="row wrap gap">${btn('Order this panel', 'tsew', { cls: 'pri', off: !loom })}${btn('Choose another story', 'tstories', { off: !next })}</div>${loom ? `<p class="dim">Each panel takes a cloth and two threads.${waiting ? ' A panel is on order.' : ''}</p>` : '<p class="ill">There is no loom.</p>'}`;
  for (const b of l) h += `<h3>${(b.panels || []).length} of ${ROOM} panels</h3>${panelRows(b) || '<p class="dim">This tapestry is empty.</p>'}<div class="row gap">${btn('Show on map', 'goto', { k: b.tiles[1] })}</div>`;
  if (loose.length) h += `<h3>Not hung yet</h3>${loose.map(it => panelRow(`t:item:${it.id}`, it.panel)).join('')}`;
  return h;
}
function stories() {
  sheet('Which story?', () => untold(G_()).slice(0, 60).map((e, k) => btn(`${pic(`s:${sceneOf(e.t)}`, 'pan')}<span class="grow"><b>Year ${e.y}</b><small class="whole">${esc(cap(plain(G_().world, e.t)))}</small></span>`, 'twant', { k, cls: 'li' })).join('') || '<p>Every story is sewn.</p>', { tall: 1, back: 'ttap' });
}

// ---------- the cards under More ----------
export function taleCards(G) {
  const r = G.riddle, q = G.lord, feasting = G.feast && G.feast.menu && G.feast.end > G.tick, sworn = G.pacts ? G.pacts.filter(p => p.sworn).length : 0, sewn = builts(G, 'tapestry').reduce((a, b) => a + (b.panels || []).length, 0);
  let clue = 'No verse has turned up yet.', lord = 'Nobody troubles us yet.', table = 'Call a feast, and see the menu.';
  if (r) clue = r.done ? `${cap(r.name)} is found.` : `Verse ${r.step + 1} of 3 waits.`;
  if (q) lord = q.ask ? 'A letter waits for an answer!' : PLAN[q.plan](G, q);
  if (feasting) table = 'A feast is on now.'; else if (!feastBar(G)) table = 'The stores can hold a feast.';
  return [['tgreat', 'The Great Table', table, 'i:meal'], ['triddle', 'The old riddle', clue, 'i:sword:#c4ccd8'], ['tlord', 'The warlord', lord, q ? `v:${q.sp}` : 'i:helm:#8c94a4', q && q.ask ? 'pri' : ''], ['toath', 'Oath-friends', sworn ? `${sworn} compan${sworn > 1 ? 'ies have' : 'y has'} sworn.` : 'Friends beyond the hills.', 'b:bell'], ['ttap', 'The tapestry', sewn ? `${sewn} panel${sewn > 1 ? 's' : ''} of our story.` : 'Our story, in thread.', 'i:panel:#a87c48']];
}
on({
  tgreat: great, triddle: riddleSheet, tlord: lordSheet, toath: oathSheet, ttap: tapestrySheet,
  tcall: () => { if (callFeast(G_())) toast('Lay the table!', 1); redraw(); }, tpast: d => past(+d.k),
  tponder: () => { ponder(G_()); redraw(); }, taim: aim, tunmark: () => { const r = G_().riddle; if (r) r.mark = -1; redraw(); }, tgoal: () => { const G = G_(); hideSheet(); app.goto(goalOf(G.riddle)); }, tsearch: d => { searchHere(+d.k); redraw(); },
  tbearer: d => bearer(d.k), tbear: d => { const G = G_(), it = G.items.get(+d.it), u = G.unitById.get(+d.k); if (it && u) { giveBlade(G, it, u); toast(`${u.name} will bear ${it.name}.`, 1); } riddleSheet(); },
  tpay: () => { if (!reply(G_(), true)) toast('The stores cannot spare enough.', 1); redraw(); }, tturnip: () => { reply(G_(), false); redraw(); },
  thamper: d => { sendHamper(G_(), d.k); redraw(); },
  tsew: () => { const G = G_(), loom = builts(G, 'loom')[0]; if (!loom) return; const o = loom.orders.find(q => q.r === 'l_panel' && q.mode === 'n' && !q.from); if (o) o.n++; else addOrder(G, loom, 'l_panel', 'n', 1); toast('The weavers have the order.'); redraw(); },
  tstories: stories, twant: d => { const G = G_(), e = untold(G)[+d.k]; if (e) wantNext(G, e); tapestrySheet(); },
});
