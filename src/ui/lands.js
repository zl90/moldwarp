// Land on the war map: what guards a square, what it gives, how to take it, and the page about everything that you own.
import { esc, cap, btn, on, sheet, hideSheet, redraw, toast, meter } from './dom.js';
import { app, num } from './state.js';
import { pic } from './icons.js';
import { M } from '../data.js';
import { words } from '../sim/host.js';
import { BIOMES } from '../data/biomes.js';
import { useWorld, WW, wx, wy } from '../world/dims.js';
import { around, apart } from '../realm/map.js';
import { landLimit } from '../realm/state.js';
import { lotAt, dareOf, harvest, titleOf, guardsWord, needWord, pointsOf, cart, giveOf, marksOf, TIERS, POSTS, CREW, RANKS, RANK_LAND, BOON, RES, SET, VARIETY, NEED } from '../realm/lots.js';
import { show, placeNow } from './war.js';
import { TINT } from './worldmap.js';

const link = () => app.link, W_ = () => link().world, me = () => link().mine;
const count = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
export const GEM = '#58ecdc';
const slain = () => link().map.get('slain') || [];
const recOf = sq => { const q = (link().map.get(`l${sq >> 8}`) || {})[sq]; return q ? { f: q[0], lv: q[1], c: q[2], ...(q[3] ? { g: { n: q[3][0], s: q[3][1], until: q[3][2] } } : {}), w: q[4] || {} } : null; };
let owners = null, ownersAt = -1;
export function ownerOf(sq) { // drawn many times for one message of the server, so the list is kept for a moment
  if (ownersAt !== link().mapAt || !owners) { owners = new Map(); ownersAt = link().mapAt; for (const s of link().all('s')) for (const q of s.land || []) owners.set(q, s); }
  return owners.get(sq);
}
export const lotHere = sq => lotAt(W_(), sq, slain());
export const dareHere = sq => dareOf(lotHere(sq), ownerOf(sq), recOf(sq), link().now);
const list_ = l => words(l.map(([t, m, n, o]) => ({ t, m: M[m] || 0, n, ...(o || {}) })));
const taken = sq => W_().siteAt[sq] !== undefined && (link().map.get(`t${W_().siteAt[sq]}`) || W_().sites[W_().siteAt[sq]]).pop > 0;
const seated = sq => link().all('s').some(s => s.kind === 'player' && s.seat === sq);
export const isLand = sq => !taken(sq) && !seated(sq);
// The same rules as in claim.js, told before anybody sets out.
export function whyNot(sq) {
  const m = me(), o = ownerOf(sq);
  if (!m || m.seat === null || o === m) return ' ';
  if (seated(sq)) return 'You cannot claim the ground under a burrow.';
  if (taken(sq)) return 'You can only own this land if you own the town.';
  if (o && o.team === m.team) return `This land belongs to ${o.n}, your ally.`;
  if (o && o.kind === 'player' && (o.truce.includes(m.id) || m.truce.includes(o.id))) return `You have a truce with ${o.n}, so you cannot take their land now.`;
  if (o && o.young) return `Nobody can take land from ${o.n} yet, because their burrow is new or small.`;
  const most = landLimit(m);
  return m.land.length >= most ? `You own ${count(m.land.length, 'square')} of land, and that is your limit. Each new mole in your burrow raises it by 1, and each new rank by ${RANK_LAND}.` : '';
}
// ---------- words ----------
// How a fight will probably end. The numbers come from thousands of trial battles.
export function odds(guards, ours) {
  if (!guards) return ['', ''];
  const r = guards / Math.max(1, ours);
  if (r < .45) return ['good', 'You will probably win without trouble.'];
  if (r < .75) return ['good', 'You will probably win, but some of your moles will be hurt.'];
  return r < 1.05 ? ['gold', 'This can go either way.'] : ['ill', 'You will probably lose. Send more fighters, or better ones.'];
}
const WHAT = {
  quiet: () => 'Nobody guards this land. Camp there for 15 seconds to claim it.', folk: () => 'Smallholders live here. If you bring them a gift, they join you, and some of their young ones come to live in your burrow.',
  beasts: d => `${cap(guardsWord(d.g))} live here and attack anybody who tries to settle.`, dead: d => `This ground is cursed. ${cap(guardsWord(d.g))} walk here at all hours.`,
  outlaws: d => `${cap(guardsWord(d.g))} ${{ ruin: 'hide in the ruins', pirate: 'land their boats here', camp: 'have a camp here' }[d.what] || 'have a camp here'}.`,
  spire: d => `${cap(guardsWord(d.g))} guard a tower of black stone. Heartsilver lies under it.`, fort: d => `There is a fort here with ${count(d.g[0].n, 'guard')}.`, patrol: d => `${cap(guardsWord(d.g))} of ${esc(ownerOf(d.sq).n)} watch this land.`,
  hard: d => `${{ sea: 'This is open water.', lake: 'This is open water.', glacier: 'This is bare ice.' }[d.biome] || 'These are bare cliffs.'} Your squads must camp here for ${d.stay} seconds.`,
  vigil: d => `Hold this place against ${d.waves} attacks, one after the other. Each time, ${guardsWord(d.g)} come from another side.`,
  lair: d => `${esc(d.beast.desc)} ${d.g.length > 1 ? `${cap(guardsWord(d.g.slice(1)))} ${d.g[1].n === 1 ? 'lives' : 'live'} here too.` : ''}`,
};
export const strengthNow = d => Math.round(d.s * (d.waves > 1 ? WAVES : 1));
const WAVES = 1.6; // three waves are as hard as one of this size
export function sayDare(d) {
  const all = d.g.reduce((n, q) => n + q.n, 0), when = d.left && lasts(d.until - link().now);
  let left = '';
  if (d.left && d.left < all) left = ` They are weak after the last battle: only ${count(d.left, 'of them is', 'of them are')} left. The others come back in ${when}.`; else if (d.left) left = ` They are still hurt after the last battle. They are strong again in ${when}.`;
  return WHAT[d.k](d) + left;
}
const lasts = b => (b < 90 ? count(Math.max(1, Math.ceil(b)), 'second') : count(Math.round(b / 60), 'minute'));
const art = (d, l = d) => { if (l.beast && d.k === 'lair') return pic(`m:${l.beast.body}:-1:${l.beast.n}`); if (l.mark) return pic(`l:${l.mark.k}`); if (l.site) return pic(`l:${l.site.kind === 'spire' && l.site.ruin === null ? 'spire' : 'ruin'}`); return ''; };
const stamp = (d, l) => `<em class="stamp tier" style="background:${TINT[l.t]}">${TIERS[l.t]}</em>`;
const gives = (l, o = {}) => list_(cart(l, giveOf(l, o)));
const setOf = l => { const m = me(); return !!m && harvestOf(m).res.get(l.res) >= SET; };

// ---------- one square ----------
export function landBody(sq) {
  if (!isLand(sq)) return '';
  const l = lotHere(sq), d = dareHere(sq), m = me(), o = ownerOf(sq), mine = !!m && o === m, r = recOf(sq) || {}, name = cap(titleOf(l) || ''), s = strengthNow(d), why = m && m.seat !== null && !mine ? whyNot(sq) : '';
  const posts = Object.entries(POSTS).filter(([, P]) => r.lv & P.bit), far = mine && harvestOf(m).far.includes(sq);
  const rows = [
    !mine && d.g.length && ['Strength', `about ${num(s)}`], !mine && d.need.length && ['Bring', `${needWord(d.need)}${d.men > 1 ? `, and at least ${d.men} fighters` : ''}`],
    ['Gives you', `${gives(l, { lodge: r.lv & POSTS.lodge.bit, far, set: mine && setOf(l) })} every 7 days`], l.mark && ['Special', BOON[l.mark.k]], ['Score', count(pointsOf(l), 'point')],
    !mine && !r.f && ['Treasure', l.t > 2 ? 'The first player who claims this land finds a great treasure.' : 'The first player who claims this land finds something useful.'],
    mine && posts.length && ['Built here', posts.map(([, P]) => P.n).join(' and ')],
  ];
  const pal = o && !mine && m && o.team === m.team, head = `<div class="row landhead">${art(d, l)}<b class="grow">${name ? esc(name) : esc(kind(d, l))}</b>${stamp(d, l)}</div>`;
  const text = mine ? `<p>${far ? 'This land is yours, but it does not touch the rest of your land. The way is long, so it gives only half as much.' : 'This land is yours.'}</p>` : `<p>${pal ? '' : sayDare(d)}</p>`;
  return `<div class="box land">${head}${text}<div class="kv">${rows.filter(Boolean).map(([a, b]) => `<span>${a}</span><span>${esc(b)}</span>`).join('')}</div>${why.trim() ? `<p class="dim">${esc(why)}</p>` : ''}${mine || pal ? buildBody(sq) : ''}${r.lv || Object.keys(r.w || {}).length ? `<div class="row wrap gap">${mine || pal ? btn('Look at the ground', 'r_watch', { k: sq }) : ''}</div>` : ''}${mine && !link().helping ? `<div class="row wrap gap">${btn('Give up this land', 'n_drop', { k: sq })}</div>` : ''}</div>`;
}
const kind = (d, l) => ({ quiet: 'Quiet land', beasts: 'Wild land', dead: 'Cursed ground', outlaws: 'Outlaw land', hard: 'Harsh land', folk: 'Smallholders', fort: 'A fort', patrol: 'Warlord land', vigil: 'Haunted land' }[d.k] || cap(RES[l.res].n));
// ---------- building ----------
const crewAt = (sq, k) => link().all('h').filter(h => h.at === sq && h.k === 'camp' && h.work === k);
const handsOf = h => Math.max(1, Math.min(CREW, h.c - h.hurt));
const campers = sq => link().all('h').filter(h => h.at === sq && h.side === link().side && h.k === 'camp');
// How the work goes, or an empty text when nobody has begun it.
export function progress(sq, k) {
  const r = recOf(sq), P = POSTS[k], pct = r && r.w ? r.w[k] : undefined, crew = crewAt(sq, k), n = crew.reduce((a, h) => a + handsOf(h), 0);
  if (pct === undefined) return null;
  const left = n ? P.work * (1 - pct / 100) / n : 0;
  let say = 'Nobody is building it now.';
  if (n) say = `${count(n, 'fighter is', 'fighters are')} building it. It is ready in about ${lasts(left)}.`; else if (!campers(sq).length) say += ' A war party must camp here to go on.';
  return { pct, n, left, say };
}
export const buildWord = (sq, k) => { const p = progress(sq, k); return `building a ${POSTS[k].n.toLowerCase()} (${p ? p.pct : 0}% done). ${p && p.n ? `It is ready in about ${lasts(p.left)}` : 'They have just started'}`; };
export function working(sq) { // for those who watch the work on the ground
  const k = Object.keys(POSTS).find(q => { const p = progress(sq, q); return p && p.n; });
  return k ? `<b>${POSTS[k].n}</b> ${progress(sq, k).pct}% done. ${progress(sq, k).say}` : '';
}
export function buildBody(sq) { // everything that can still be built on this square
  const r = recOf(sq) || {}, open = Object.entries(POSTS).filter(([, P]) => !(r.lv & P.bit)), h = campers(sq)[0], names = open.map(([, P]) => `a ${P.n.toLowerCase()}`).join(' or ');
  if (!open.length) return '';
  const fresh = open.filter(([k]) => !progress(sq, k));
  let out = open.filter(([k]) => progress(sq, k)).map(([k, P]) => {
    const p = progress(sq, k), idle = campers(sq).find(q => q.work !== k);
    return `<div class="build"><p><b>${P.n}: ${p.pct}% done</b></p>${meter(p.pct, 'var(--gold)')}<p class="dim">${p.say}</p>${idle ? btn(p.n ? 'Help to build it' : `Go on building the ${P.n.toLowerCase()}`, 'n_post', { k: idle.id, w: k, cls: p.n ? '' : 'pri' }) : ''}</div>`;
  }).join('');
  if (h) out += fresh.map(([k, P]) => btn(`<b>Build a ${P.n.toLowerCase()}</b><small>${P.say} Costs ${needWord(P.need)} from your burrow. ${esc(h.n)} would need about ${lasts(P.work / handsOf(h))}.</small>`, 'n_post', { k: h.id, w: k, cls: 'card wide' })).join('');
  else if (fresh.length) out += `<p class="dim">${fresh.length === open.length ? `You can build ${names} here.` : `You can also build a ${fresh[0][1].n.toLowerCase()} here.`} Your fighters do the work, so send squads here first.</p>`;
  return out;
}
// What the page that sends squads says about a claim. ours: the strength of those who were chosen.
export function claimWord(sq, ours, n, stock) {
  const d = dareHere(sq), s = strengthNow(d), [c, w] = odds(s, ours), miss = stock && d.need.filter(([k, v]) => (stock[k] || 0) < v);
  const need = d.need.length ? `<p class="${miss && miss.length ? 'ill' : ''}">They take ${needWord(d.need)} from your burrow.${miss && miss.length ? ` You only have ${miss.map(([k]) => `${num(stock[k] || 0)} ${NEED[k][(stock[k] || 0) === 1 ? 0 : 1]}`).join(' and ')}.` : ''}</p>` : '';
  const few = n && n < d.men ? `<p class="ill">This needs at least ${d.men} fighters.</p>` : '';
  const fight = s ? `<div class="kv"><span>Guards</span><span>strength about ${num(s)}</span><span>Your choice</span><span>${n ? `strength ${num(ours)}` : 'nobody yet'}</span></div>${n ? `<p class="${c}">${w}</p>` : ''}` : '';
  return `<p>${sayDare(d)}</p>${need}${few}${fight}${s ? '<p class="dim">Fighters who fall in this battle are left alone, and most of them live. They need time to heal.</p>' : ''}`;
}
export const guess = (sq, ours) => { const w = odds(strengthNow(dareHere(sq)), ours)[1]; return w ? `<small>${w}</small>` : ''; }; // stays in view on the button
export const canPay = (sq, n, stock) => { const d = dareHere(sq); return n >= d.men && (!stock || d.need.every(([k, v]) => (stock[k] || 0) >= v)); };

// ---------- everything that you own ----------
let kept = { t: -1, m: null, v: null };
function harvestOf(m) { // the same sum as on the server
  if (kept.t === link().mapAt && kept.m === m.id && kept.v) return kept.v;
  const lots = {};
  for (const sq of m.land) { const r = recOf(sq); if (r) lots[sq] = r; }
  kept = { t: link().mapAt, m: m.id, v: harvest(W_(), m.land, [m.seat, ...link().all('t').filter(t => t.side === m.id).map(t => W_().sites[t.id].at)], lots, slain()) };
  return kept.v;
}
const L = { force: null };
export const rankName = m => RANKS[m.hold || 0].n;
export function landLine() { // one line for the list of everything of ours
  const m = me();
  return btn(`<span class="grow"><b>Your lands</b><small class="whole">${rankName(m)}. ${m.land.length} of ${count(landLimit(m), 'square')}, ${count(m.pts, 'point')}. Tap to see what they give you, and where to go next.</small></span>`, 'lands', { cls: 'li' });
}
function rankBox(m) {
  const next = RANKS[(m.hold || 0) + 1], now = RANKS[m.hold || 0];
  if (!next) return `<div class="box"><p><b class="gold">${now.n}</b>, the highest rank. You have ${count(m.pts, 'point')} from land.</p></div>`;
  return `<div class="box"><p><b class="gold">${now.n}</b>, with ${count(m.pts, 'point')} from land.</p>${meter((m.pts - now.at) / (next.at - now.at) * 100, 'var(--gold)')}<p class="dim">${count(Math.max(0, next.at - m.pts), 'more point makes', 'more points make')} ${esc(m.n)} a ${next.n}. Then ${next.folk} settlers come to live with you, and you can own ${RANK_LAND} more squares.</p></div>`;
}
function goodPlaces(m) { // land in reach that is worth the trouble and not too dangerous
  const seen = new Set(m.land), l = [], force = L.force || 0;
  for (const a of m.land) for (const b of around(W_(), a)) for (const sq of around(W_(), b)) {
    if (seen.has(sq)) continue;
    seen.add(sq);
    if (whyNot(sq)) continue;
    const d = dareHere(sq), s = strengthNow(d), lot = lotHere(sq);
    if (force && s > force * 1.05) continue;
    l.push([(pointsOf(lot) + (recOf(sq)?.f ? 0 : 1)) / (4 + apart(W_(), m.seat, sq) + (force ? s / force * 4 : lot.t * 2)), sq, d, lot, s]);
  }
  return l.sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, 6);
}
const placeRow = ([, sq, d, l, s]) => btn(`${art(d, l) || `<i class="dot" style="background:${TINT[l.t]}"></i>`}<span class="grow"><b>${esc(cap(titleOf(l) || '') || `${kind(d, l)}, ${BIOMES[W_().biome[sq]].n.toLowerCase()}`)}</b><small class="whole">${s ? `${cap(guardsWord(d.g))}, strength ${num(s)}` : { folk: 'Bring a gift', hard: 'Bring supplies' }[d.k] || 'No guards'}. Gives ${RES[l.res].n}, ${count(pointsOf(l), 'point')}.</small></span>${stamp(d, l)}`, 'n_go', { k: sq, cls: 'li' });
function page() {
  const m = me();
  if (!m || m.seat === null) return '<p class="dim">You have no burrow on this server.</p>';
  const c = harvestOf(m), good = goodPlaces(m), rest = m.land.filter(sq => sq !== m.seat && isLand(sq)).map(sq => [sq, lotHere(sq), recOf(sq) || {}]).sort((a, b) => b[1].t - a[1].t || a[0] - b[0]), kinds = [...c.res].sort((a, b) => b[1] - a[1]);
  const full = m.land.length >= landLimit(m);
  return `${rankBox(m)}<h3>Good places to claim next</h3>${full ? `<p class="dim">${esc(whyNotFull(m))}</p>` : good.map(placeRow).join('') || '<p class="dim">Everything near you is too dangerous for your squads now. Train them, and give them better weapons and armour.</p>'}
  <h3>What your land gives you</h3><p>${c.list.length ? `Every 7 days: ${esc(list_(c.list))}.` : 'Nothing yet.'} The goods come while you are online.</p>
  ${kinds.length ? `<p class="dim">${kinds.map(([k, n]) => `${cap(RES[k].n)}: ${n}${n >= SET ? ' (gives half as much again)' : ''}`).join('. ')}.</p>` : ''}<p class="dim">${SET} squares with the same goods give half as much again. ${VARIETY} different kinds of goods make your moles happier. You have ${kinds.length}.</p>
  ${c.boons.length ? `<h3>Landmarks</h3>${c.boons.map(k => `<div class="li">${pic(`l:${k}`)}<span class="grow"><b>${BOON[k]}</b></span></div>`).join('')}` : ''}
  <h3>All your land</h3><p class="dim">${m.land.length} of ${count(landLimit(m), 'square')}.${c.far.length ? ` ${count(c.far.length, 'square does', 'squares do')} not touch the rest of your land and ${c.far.length === 1 ? 'gives' : 'give'} only half.` : ''}</p>
  ${rest.slice(0, 60).map(([sq, l, r]) => btn(`${art(l) || `<i class="dot" style="background:${TINT[l.t]}"></i>`}<span class="grow"><b>${esc(cap(titleOf(l) || '') || `${cap(RES[l.res].n)}, ${BIOMES[l.biome].n.toLowerCase()}`)}</b><small class="whole">${count(pointsOf(l), 'point')}${c.far.includes(sq) ? ', cut off' : ''}${Object.values(POSTS).filter(P => r.lv & P.bit).map(P => `, ${P.n.toLowerCase()}`).join('')}</small></span>`, 'n_go', { k: sq, cls: 'li' })).join('')}`;
}
const whyNotFull = m => `You own ${count(m.land.length, 'square')}, and that is your limit. Each new mole in your burrow raises it by 1, and each new rank by ${RANK_LAND}.`;
export function lands() {
  sheet('Your lands', page, { tall: 1, live: 1 });
  link().ask('squads').then(r => { if (r.l) { L.force = Math.round(r.l.reduce((n, s) => n + s.m, 0)); redraw(); } });
}
// ---------- on the map ----------
export function marks(x, C, map) { // landmarks that give something, and what the owners built
  const w = W_();
  useWorld(w);
  if (map.near < 1.4) return;
  for (const [sq] of marksOf(w)) if (map.seen(sq)) gem(x, (wx(sq) + .5) * C, (wy(sq) + .5) * C);
  for (const [k, part] of link().map) if (k[0] === 'l' && k[1] <= '9') for (const s in part) if ((part[s][1] || part[s][4]) && map.seen(+s)) posts(x, +s % WW * C, Math.floor(+s / WW) * C, part[s][1], part[s][4] || {});
}
function gem(x, X, Y) { x.fillStyle = '#120c0a'; x.beginPath(); x.moveTo(X, Y - 5); x.lineTo(X + 5, Y); x.lineTo(X, Y + 5); x.lineTo(X - 5, Y); x.fill(); x.fillStyle = GEM; x.beginPath(); x.moveTo(X, Y - 3.2); x.lineTo(X + 3.2, Y); x.lineTo(X, Y + 3.2); x.lineTo(X - 3.2, Y); x.fill(); }
function posts(x, X, Y, lv, w) {
  const r = (c, a, b, w, h) => { x.fillStyle = c; x.fillRect(X + a, Y + b, w, h); };
  if (lv & POSTS.fort.bit) { r('#120c0a', 6, 1, 6, 9); r('#c8c8d4', 7, 3, 4, 6); r('#c8c8d4', 7, 2, 1, 1); r('#c8c8d4', 10, 2, 1, 1); r('#120c0a', 8, 6, 2, 3); }
  if (lv & POSTS.lodge.bit) { r('#120c0a', 0, 5, 6, 6); r('#d88848', 1, 6, 4, 2); r('#f0d8a0', 1, 8, 4, 2); r('#120c0a', 2, 8, 1, 2); }
  if (w.fort !== undefined) { r('#120c0a', 6, 5, 6, 5); r('#8c7a5c', 7, 6, 1, 3); r('#8c7a5c', 10, 6, 1, 3); r('#c8c8d4', 7, 8, 4, 1); } // not finished yet
  if (w.lodge !== undefined) { r('#120c0a', 0, 6, 6, 5); r('#8c7a5c', 1, 7, 1, 3); r('#8c7a5c', 4, 7, 1, 3); r('#d88848', 1, 9, 4, 1); }
}
async function ask(k, o, good) { const r = await link().ask(k, o); if (r.why) toast(r.why, 1); else if (good) toast(good, 1); return !r.why; }
on({
  lands, n_go: d => { hideSheet(); show(+d.k); }, n_post: d => ask('post', { h: +d.k, what: d.w }, `They started to build the ${POSTS[d.w].n.toLowerCase()}. Tap Look at the ground to watch them.`),
  b_build: () => { const sq = placeNow(); sheet('Build here', () => buildBody(sq) || '<p>Everything is built here already.</p>', { live: 1 }); },
  n_drop: d => sheet('Give up this land?', () => `<p>It will not be yours any more, and everything that you built there is lost. Nobody guards it for 14 days in the game.</p><div class="row wrap gap">${btn('Give it up', 'n_drop2', { k: d.k, cls: 'pri' })}${btn('Keep it', 'close')}</div>`),
  n_drop2: d => { hideSheet(); ask('release', { sq: +d.k }, 'This land is not yours any more.'); },
});
