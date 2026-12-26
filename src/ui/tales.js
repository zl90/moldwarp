// The tales of the burrow: the Great Table, the old riddle, the warlord, the oath-friends and the tapestry.
import { L, W, H, TPD, BUILD } from '../data.js';
import { folk } from '../sim/core.js';
import { builts } from '../sim/match.js';
import { tradeOf, skill, an } from '../sim/units.js';
import { feastWord, feastPlace, menuOf, feastBar } from '../sim/feast.js';
import { hintsOf, goalOf, wisest, heroBlades } from '../sim/riddle.js';
import { TRAITS, PEO, tributeOf, tributeWords } from '../sim/warlord.js';
import { COMPANY, SWORN, pactsOf, hamperBar, companyWord, captainOf } from '../sim/bell.js';
import { ROOM, untold, sceneOf } from '../sim/tapestry.js';
import { plain } from '../world/history.js';
import { esc, cap, btn, meter, kv, sheet, on, redraw, hideSheet, toast } from './dom.js';
import { app, num } from './state.js';
import { act } from './act.js';
import { pic, itemPic } from './icons.js';

const G_ = () => app.G;
const days = t => { const n = Math.max(1, Math.ceil(t / TPD)); return n === 1 ? 'a day' : `${n} days`; };
const back = { back: 'more' };

// ---------- the great table ----------
const COURSE = { main: 'i:meal', soup: 'i:mug:#7c9450', bread: 'i:flour', cheese: 'i:cheese', sweet: 'i:honey', cup: 'i:drink:#a87c48' };
function great() { sheet('Feasts', () => tableBody(G_()), { live: 1, tall: 1, ...back }); }
function tableBody(G) {
  const f = G.feast, on_ = f && f.menu && f.end > G.tick, menu = menuOf(G), why = feastBar(G), n = menu.filter(m => m.ok).length;
  let h = '';
  if (on_) {
    h += `<p class="gold">The ${esc(f.n)} is on now. Everybody who eats there gets happier.${f.guests ? ` ${f.guests} guest${f.guests > 1 ? 's' : ''} came.` : ''}</p><p>The food: ${esc(f.menu.join(', '))}.</p>${[f.toast, f.song, f.champ && `${f.champ} won the pudding contest`].filter(Boolean).map(t => `<p>${esc(t)}.</p>`).join('')}`;
  } else {
    h += `<p>A feast makes everybody happier. Guests can come too, and they make your allies trust you more.</p><p>There is a feast in every season if you have enough hot meals. You can also hold one yourself. It uses up some of your food. More kinds of food and a better cook give a higher score, and a higher score makes everybody happier.</p>
    <h3>Food for the next feast</h3>${menu.map(m => `<div class="li">${pic(COURSE[m.k])}<span class="grow"><b>${esc(m.dish && m.ok ? cap(m.dish) : m.n)}</b><small>${m.ok ? m.n : `Needs ${m.need}`}. You have ${num(m.have)}, and need ${m.want}.</small></span><em class="${m.ok ? 'good' : 'ill'}">${m.ok ? 'ready' : 'not ready'}</em></div>`).join('')}
    <p class="dim">${n} of ${menu.length} courses are ready. Only the main dish is required.${feastPlace(G) ? '' : ' A feast also needs a tavern or a meeting hall.'}</p>${btn('Hold a feast now', 'tcall', { cls: 'pri wide', off: !!why })}${why ? `<p class="dim">${esc(why)}</p>` : ''}`;
  }
  if (G.feasts.length) h += `<h3>Past feasts</h3>${G.feasts.map((q, k) => btn(`<span class="grow"><b>${esc(q.n)}</b><small>Year ${q.y}, ${feastWord(q.score)}</small></span><em>${q.score} of 100</em>`, 'tpast', { k, cls: 'li' })).join('')}`;
  return h;
}
function past(k) {
  const q = G_().feasts[k];
  if (!q) { great(); return; }
  sheet(q.n, () => `${kv([['Year', q.y], ['Result', feastWord(q.score)], ['Score', `${q.score} of 100`], ['Cook', esc(q.cook || 'nobody')], ['Guests', q.guests || 'none']])}<h3>Food</h3><ul>${q.menu.map(m => `<li>${esc(cap(m))}</li>`).join('')}</ul>${[q.toast, q.song, q.champ && `${q.champ} ate ${q.bowls} bowls and won the pudding contest`].filter(Boolean).map(t => `<p>${esc(cap(t))}.</p>`).join('')}${q.tale ? `<p>${esc(q.tale)}</p>` : ''}`, { back: 'tgreat' });
}

// ---------- the old riddle ----------
const TITLE = ['Verse 1: find the stone', 'Verse 2: find the silver box', 'Verse 3: find the tomb'];
const KNOWN = ['Go to the start', 'Go to the stone', 'Go to the box spot'];
const lastPlace = (G, r) => [G.start, r.stone, r.spot][r.step];
function riddleSheet() { sheet('The old riddle', () => riddleBody(G_()), { live: 1, tall: 1, ...back }); }
const verse = l => `<p class="verse">${l.map(esc).join('<br>')}</p>`;
function riddleBody(G) {
  const r = G.riddle, blades = heroBlades(G);
  const kept = blades.length ? `<h3>Famous weapons</h3>${blades.map(it => { const u = G.unitById.get(it.bearer); return `<div class="box"><div class="row">${itemPic(it)}<b class="grow">${esc(cap(it.name))}</b></div><p>${esc(it.desc)}</p><p class="dim">${u && !u.gone ? `${esc(u.name)} carries it.` : 'Nobody carries it.'} It hits much harder than a normal weapon.</p>${btn('Choose who carries it', 'tbearer', { k: it.id })}</div>`; }).join('')}` : '';
  if (!r) return `<p>This is a treasure hunt for a famous weapon. Three verses lead you to it, and it hits much harder than a normal weapon.</p><p class="dim">No verse is here yet. Your moles will find the first one some time after the first week. The news will tell you.</p>${kept}`;
  if (r.done) return `<p class="gold">${esc(r.by)} found the hidden weapon: ${esc(r.name)}.</p>${kept}<h3>The three verses</h3>${r.verses.map(verse).join('')}<p class="dim">There are more hidden weapons. Your moles can find a new riddle, but not sooner than 56 days after this one.</p>`;
  const s = r.step, h = hintsOf(G), n = r.hints[s], wise = wisest(G), who = r.think && G.unitById.get(r.think.who);
  let out = `<p>This is a treasure hunt. The hero ${esc(r.hero.n)} hid a famous weapon here, and it hits much harder than a normal one. Each verse leads to the next, and the third leads to the weapon.</p><p>Read the verse, work out which tile it means, and mark that tile. One of your moles will search there.</p><h3>${TITLE[s]}</h3>${verse(r.verses[s])}`;
  if (n) out += `<h3>Hints</h3>${h.slice(0, n).map(t => `<p>${esc(t)}</p>`).join('')}`;
  if (who) out += `<p class="dim">${esc(who.name)} is working on a hint. This takes up to a day.</p>`;
  else if (n < 2 && wise) out += btn(`Ask ${esc(wise.name)} for ${n ? 'the answer' : 'a hint'}`, 'tponder', { cls: 'wide' });
  out += `<h3>Search</h3><p>Tap Mark a tile, choose the level, then tap the tile. A wrong tile costs only time.</p>${r.mark >= 0 ? `<p class="gold">A tile is marked on level ${lev(r.mark)}. ${G.units.some(u => u.job && u.job.type === 'search') ? 'Somebody is going there.' : 'Nobody is going there yet.'}</p>` : ''}<div class="row wrap gap">${btn('Mark a tile', 'taim', { cls: 'pri' })}${btn(KNOWN[s], 'goto', { k: lastPlace(G, r) })}${n > 1 ? btn('Show the answer', 'tgoal') : ''}${r.mark >= 0 ? btn('Remove mark', 'tunmark') : ''}</div>`;
  if (r.tries) out += `<p class="dim">${r.tries} wrong tile${r.tries > 1 ? 's' : ''} searched so far.</p>`;
  if (s) out += `<h3>Verses solved</h3>${r.verses.slice(0, s).map(verse).join('')}`;
  return out + kept;
}
const lev = i => { const n = Math.floor(i / L) - 23; return n > 0 ? `+${n}` : `${n}`; };
// How far a tile is from the last clue, so that nobody has to count squares on a small screen.
export function pacesFrom(G, i) {
  const r = G.riddle, a = lastPlace(G, r), x = i % W - a % W, y = Math.floor(i / W) % H - Math.floor(a / W) % H, z = Math.floor(i / L) - Math.floor(a / L);
  const far = (n, what, way) => `${Math.abs(n)} ${what}${Math.abs(n) > 1 ? 's' : ''} ${way}`;
  const l = [x && far(x, 'tile', x > 0 ? 'east' : 'west'), y && far(y, 'tile', y > 0 ? 'south' : 'north'), z && far(z, 'level', z > 0 ? 'up' : 'down')].filter(Boolean);
  return `${l.length ? `${l.join(', ')} from` : 'Right at'} ${['the start', 'the stone', 'the box spot'][r.step]}`;
}
export function searchHere(i) {
  const far = pacesFrom(G_(), i);
  act('search', { i }, txt => { if (txt) toast(`${txt} (${far}.)`, 1); redraw(); });
}
function aim() {
  const G = G_(), r = G.riddle;
  if (!r || r.done) return;
  app.goto(lastPlace(G, r));
  app.setTool({ k: 'aim', title: 'Search', hint: 'Choose the level, then tap the tile to search. Tap another tile to move the mark. Then tap Done.', fn: (x, y, z) => searchHere(app.at(x, y, z)) });
}
function bearer(id) {
  const G = G_(), it = G.items.get(+id);
  if (!it) { riddleSheet(); return; }
  sheet(`Who carries ${it.name}?`, () => folk(G).filter(u => !u.child).sort((a, b) => skill(b, 'fight') - skill(a, 'fight')).map(u => btn(`${pic(`u:${u.id}`)}<span class="grow"><b>${esc(u.name)}</b><small>${esc(tradeOf(u))}, fighting skill ${skill(u, 'fight')}${u.squad ? ', in a squad' : ''}</small></span>${it.bearer === u.id ? '<em class="good">carries it</em>' : ''}`, 'tbear', { k: u.id, it: it.id, cls: 'li' })).join(''), { tall: 1, back: 'triddle' });
}

// ---------- the warlord ----------
function lordSheet() { sheet('The warlord', () => lordBody(G_()), { live: 1, tall: 1, ...back }); }
const PLAN = {
  rumor: () => 'Coming this way. No message yet.', asked: () => 'Waiting for your answer.', march: (G, L0) => `Will attack in about ${days(L0.next - G.tick)}.`,
  siege: () => 'Attacking your burrow now!', away: () => 'Gone for now, but will come back.', dead: (G, L0) => `Dead. Killed by ${L0.by}.`,
};
function lordBody(G) {
  const q = G.lord;
  if (!q) return `<p>A warlord is a strong enemy who leads many raiders. No warlord knows about your burrow yet. One will come when it is large or rich.</p><p class="dim">A warlord asks for tribute (goods as a payment). You can pay to be left alone for a while, or refuse and fight. A warlord comes back again and again until you kill them.</p>${G.peace ? '<p class="dim">Peaceful mode is on, so none will come.</p>' : ''}`;
  const t = TRAITS[q.trait];
  let h = `<div class="who">${pic(`v:${q.sp}`, 'big')}<div class="grow"><b>${esc(q.n)}</b><p>${esc(cap(an(PEO[q.sp])))} who leads ${esc(q.horde)}.</p><p class="${q.dead ? 'good' : 'gold'}">${esc(PLAN[q.plan](G, q))}</p></div></div>`;
  if (q.ask) {
    const r = tributeOf(G);
    h += `<div class="box"><p class="verse">“Your doors are small and my friends are many. Send tribute worth ${num(q.ask.v)} acorns. I will wait ${days(q.ask.end - G.tick)}.”</p></div><p>${r.ok ? `You would pay with: ${esc(tributeWords(r.list))}.` : `<span class="ill">You cannot pay. You can spare goods worth only ${num(r.sum)} acorns.</span>`}</p><div class="row wrap gap">${btn('Pay tribute', 'tpay', { off: !r.ok })}${btn('Refuse and fight', 'tturnip', { cls: 'pri' })}</div><p class="dim">If you pay, there is no attack for at least 12 days. But your moles will be less happy, and the next price will be higher. If you refuse or do not answer, the raiders attack in 2 to 4 days.</p>`;
  }
  h += `<h3>About this warlord</h3><p><b>${t[0]}.</b> ${t[1]}</p>${kv([['Attacks here', q.met || 'none'], ['You paid', q.paid ? `${q.paid} time${q.paid > 1 ? 's' : ''}` : 'never'], ['You refused', q.refused ? `${q.refused} time${q.refused > 1 ? 's' : ''}` : 'never'], q.scars.length && ['Scars', esc(q.scars.join(', '))]])}`;
  if (q.dead) h += '<p>You won, and these raiders will not come back. Hold a feast to celebrate: see More, then Feasts.</p>';
  else h += '<h3>How to win</h3><p>Kill the warlord during an attack. A warlord who is hurt usually runs away and comes back stronger, so stop them before they reach the edge of the map. Squads, cage traps, allies and a famous weapon all help.</p><p>If you win, everybody is much happier, your allies trust you more, and freed captives ask to live in your burrow.</p>';
  return h;
}

// ---------- the bell and the oath-friends ----------
function oathSheet() { sheet('Allies', () => oathBody(G_()), { live: 1, tall: 1, ...back }); }
function oathBody(G) {
  const bells = builts(G, 'bell');
  return `<p>Allies come and fight for you when raiders attack. You need two things: a group whose trust in you is ${SWORN} or more, and a great bell. The bell rings by itself when a raid starts.</p>${bells.length ? btn('Open the great bell', 'bld', { k: bells[0].id }) : '<p class="ill">You have no great bell. Make a bell at a smithy, then tap Build, then Structures, and place it.</p>'}
  ${pactsOf(G).map(p => { const C = COMPANY[p.k], why = hamperBar(G, p.k); return `<div class="box gap"><div class="who">${pic(`f:${p.k}:${p.trust % 6}`)}<div class="grow"><b>${esc(cap(p.n))}</b><p class="dim">${esc(cap(companyWord(p)))}. Led by ${esc(captainOf(p))}. From ${C.seat}.</p></div></div>${C.way ? `<p>${C.way}</p>` : ''}<div class="meters"><span>Trust ${p.trust} of 100</span>${meter(p.trust, p.sworn ? '#70c060' : '#e0b040')}</div><p class="dim">${oathWord(G, p)}</p>${btn('Send food', 'thamper', { k: p.k, off: !!why })}${why ? `<p class="dim">${esc(why)}</p>` : '<p class="dim">Costs 6 hot meals and 6 drinks. Adds 12 trust.</p>'}</div>`; }).join('')}
  <h3>How to get more trust</h3><p>Send food, hold good feasts with guests, trade fairly, make treaties (peace deals), or kill a warlord. Trust drops by 8 each time they fight for you, and by 5 more for each of them who dies.</p>`;
}
function oathWord(G, p) {
  const past_ = p.helped ? ` They came to help ${p.helped} time${p.helped > 1 ? 's' : ''}${p.lost ? `, and ${p.lost} of them died here` : ''}.` : '';
  if (p.here) return `They are here now, and fight for you.${past_}`;
  if (p.rest > G.tick) return `They are resting at home, and can come again in ${days(p.rest - G.tick)}.${past_}`;
  return `${p.sworn ? 'They will come when the great bell rings in a raid.' : `Not an ally yet. They need ${SWORN - p.trust} more trust.`}${past_}`;
}

// ---------- the tapestry ----------
function tapestrySheet() { sheet('The tapestry', () => sewnBody(G_()), { live: 1, tall: 1, ...back }); }
const panelRow = (code, p) => `<div class="panel">${pic(code, 'pan')}<div class="grow"><b>Year ${p.y}</b><p>${esc(cap(p.txt))}</p>${p.by ? `<small>Sewn by ${esc(p.by)}</small>` : ''}</div></div>`;
export const panelRows = b => (b.panels || []).map((p, k) => panelRow(`t:${b.id}:${k}`, p)).join('');
function sewnBody(G) {
  const l = builts(G, 'tapestry'), next = untold(G)[0], loom = builts(G, 'loom')[0], loose = [...G.items.values()].filter(it => it.t === 'panel' && it.panel), waiting = loom ? loom.orders.filter(o => o.r === 'l_panel').length : 0;
  let h = `<p>A tapestry is a big wall cloth that shows the story of your burrow. Weavers sew one picture (a panel) at a time, and it is hung up by itself. Moles who look at it get happier, and it makes your burrow worth more.${l.length ? '' : ' To start, tap Build, then Structures, and place a tapestry.'}</p><h3>Next panel</h3>`;
  h += next ? `<div class="panel">${pic(`s:${sceneOf(next.t)}`, 'pan')}<div class="grow"><b>Year ${next.y}</b><p>${esc(cap(plain(G.world, next.t)))}</p></div></div>` : '<p class="dim">All your stories are on a panel. The next panel will show only leaves.</p>';
  h += `<div class="row wrap gap">${btn('Order this panel', 'tsew', { cls: 'pri', off: !loom })}${btn('Choose a story', 'tstories', { off: !next })}</div>${loom ? `<p class="dim">Each panel needs 1 cloth and 2 threads.${waiting ? ' A panel is on order.' : ''}</p>` : `<p class="ill">You need a ${esc(BUILD.loom.n.toLowerCase())} to sew. Tap Build, then Workshops.</p>`}`;
  for (const b of l) h += `<h3>${(b.panels || []).length} of ${ROOM} panels</h3>${panelRows(b) || '<p class="dim">This tapestry is empty. Order a panel to fill it.</p>'}<div class="row gap">${btn('Show on map', 'goto', { k: b.tiles[1] })}</div>`;
  if (loose.length) h += `<h3>Not hung yet</h3>${loose.map(it => panelRow(`t:item:${it.id}`, it.panel)).join('')}`;
  return h;
}
function stories() {
  sheet('Choose a story', () => untold(G_()).slice(0, 60).map((e, k) => btn(`${pic(`s:${sceneOf(e.t)}`, 'pan')}<span class="grow"><b>Year ${e.y}</b><small class="whole">${esc(cap(plain(G_().world, e.t)))}</small></span>`, 'twant', { k, cls: 'li' })).join('') || '<p>All your stories are on a panel. New ones come when something important happens.</p>', { tall: 1, back: 'ttap' });
}

// ---------- the cards under More ----------
export function taleCards(G) {
  const r = G.riddle, q = G.lord, feasting = G.feast && G.feast.menu && G.feast.end > G.tick, sworn = G.pacts ? G.pacts.filter(p => p.sworn).length : 0, sewn = builts(G, 'tapestry').reduce((a, b) => a + (b.panels || []).length, 0);
  let clue = 'A treasure hunt. Not started yet.', lord = 'No warlord knows you yet.', table = 'Food that makes everybody happier.';
  if (r) clue = r.done ? `You found ${r.name}.` : `Treasure hunt: solve verse ${r.step + 1} of 3.`;
  if (q) lord = q.ask ? 'Wants an answer from you!' : PLAN[q.plan](G, q);
  if (feasting) table = 'A feast is on now.'; else if (!feastBar(G)) table = 'You have enough food for a feast.';
  return [['tgreat', 'Feasts', table, 'i:meal'], ['triddle', 'The old riddle', clue, 'i:sword:#c4ccd8'], ['tlord', 'The warlord', lord, q ? `v:${q.sp}` : 'i:helm:#8c94a4', q && q.ask ? 'pri' : ''], ['toath', 'Allies', sworn ? `${sworn} all${sworn > 1 ? 'ies' : 'y'} will help you in a raid.` : 'Find friends who fight for you.', 'b:bell'], ['ttap', 'The tapestry', sewn ? `${sewn} panel${sewn > 1 ? 's' : ''} of your story.` : 'A picture story of your burrow.', 'i:panel:#a87c48']].filter(c => c[0] !== 'tlord' || q || !G.realm); // on a server the warlords live on the war map
}
on({
  tgreat: great, triddle: riddleSheet, tlord: lordSheet, toath: oathSheet, ttap: tapestrySheet,
  tcall: () => act('feast', {}, ok => { if (ok) toast('The feast begins!', 1); redraw(); }), tpast: d => past(+d.k),
  tponder: () => act('ponder'), taim: aim, tunmark: () => act('clearmark'), tgoal: () => { const G = G_(); hideSheet(); app.goto(goalOf(G.riddle)); }, tsearch: d => searchHere(+d.k),
  tbearer: d => bearer(d.k), tbear: d => act('bear', { it: +d.it, u: +d.k }, ok => { const G = G_(), it = G.items.get(+d.it), u = G.unitById.get(+d.k); if (ok && it && u) toast(`${u.name} will carry ${it.name}.`, 1); riddleSheet(); }),
  tpay: () => act('tribute', { yes: 1 }, ok => { if (!ok) toast('You do not have enough goods to pay.', 1); redraw(); }), tturnip: () => act('tribute', { yes: 0 }),
  thamper: d => act('hamper', { k: d.k }),
  tsew: () => act('sew', {}, ok => { if (ok) toast('Panel ordered.'); redraw(); }),
  tstories: stories, twant: d => act('story', { k: +d.k }, tapestrySheet),
});
