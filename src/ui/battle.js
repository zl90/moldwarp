// Command of a battle: the strength of each side, the bands, and orders by touch. Also the bar that shows during a siege at home.
import { W, H, L } from '../data.js';
import { esc, cap, btn, on, fire, sheet, hideSheet, toast } from './dom.js';
import { app, V } from './state.js';
import { act, ours } from './act.js';
import { ic } from './glyphs.js';
import { teamOf, standing, menIn, lossLimit, breakPoint, lossesOf } from '../sim/host.js';
import { isUp, broken } from '../sim/posts.js';
import { sink } from '../render/cell.js';
import { lasts, sendHere, placeNow, nextTo, nameAt, timeTo, survivors } from './war.js';
import { lookerDock } from './guild.js';
import { buildBody, ownerOf, working } from './lands.js';

const B = { band: 0, look: false, from: 0, hosts: new Map() };
const sideName = (G, id) => (G.sides[id] ? G.sides[id].n : 'An enemy');
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const fresh = () => { B.band = 0; B.look = false; B.from = 0; B.hosts.clear(); };
export const mineIn = G => G.bands.filter(b => b.side === app.link.side && b.host > 0 && menIn(G, b).length); // the guards of a fort take no orders in peace
export function battleName(G) {
  const r = app.link && app.link.room;
  if (!G.field) return G.assault || G.raid ? `Battle in ${G.name}` : `Visiting ${G.name}`;
  if (r && r.fight && r.fight.look) return `${isUp(G, 'fort') ? 'Fort' : 'Camp'} in ${G.name}`;
  return `${G.field.over ? 'After the battle' : 'Battle'} in ${G.name}`;
}
// Nobody fights here: a camp, a visit to a friend, or the copy of a burrow that sleeps.
export function calm(G) {
  const r = app.link && app.link.room;
  if (!r) return false;
  return !!(r.fight && r.fight.look) || (r.kind === 'burrow' && !G.raid && !G.assault);
}
const nameIn = (G, u) => { const s = u.side && G.sides[u.side], b = (!s || s.kind === 'wild') && G.bands.find(q => q.host === u.host); if (b) return b.n; return s ? s.n : 'Raiders'; };
// Everybody on the map who can fight, by team, with the colors of their sides.
function strength(G) {
  const m = new Map();
  for (const u of G.units) {
    const t = teamOf(G, u);
    if (!t || u.gone || !(u.host || u.squad || u.warBeast || u.k === 'ally')) continue;
    const o = m.get(t) || { t, up: 0, down: 0, n: nameIn(G, u), col: u.side && G.sides[u.side] ? G.sides[u.side].col : '#e8dcc0' };
    if (standing(G, u)) o.up++; else o.down++;
    m.set(t, o);
  }
  return [...m.values()].sort((a, b) => (b.t === V.team) - (a.t === V.team));
}
export function battleStat(G) {
  const r = app.link.room, host = r && (r.visit || (r.kind === 'burrow' ? r.side : 0)), s = host && calm(G) ? app.link.sideOf(host) : null;
  if (s) return `<span>${count(s.folk, 'mole')}. ${r.visit ? `${esc(s.who)} is offline.` : `${esc(s.who)} plays here.`}</span>`;
  for (const b of G.bands) B.hosts.set(b.host, b.side);
  if (G.assault) B.from = G.assault.t;
  const l = strength(G).slice(0, 6), most = Math.max(1, ...l.map(o => o.up + o.down)), many = l.length > 3 ? ' many' : '', first = l.find(o => o.t !== V.team);
  const label = o => { if (o.t === V.team) return '<em>Us</em>'; if (l.length > 2) return many ? '' : `<em>${esc(o.n.split(' ').pop().slice(0, 9))}</em>`; return o === first ? '<em>Them</em>' : ''; }; // four armies need the room of the word
  return l.map(o => `<span class="force${many}">${label(o)}<b>${o.up}</b><i class="str"><i style="width:${o.up / most * 100}%;background:${esc(o.col)}"></i></i></span>`).join('') || '<span>Nobody is here.</span>';
}
const works = () => { const o = ownerOf(placeNow()), m = app.link.mine; return !!o && !!m && o.kind === 'player' && o.team === m.team && placeNow() !== o.seat && !!buildBody(placeNow()); };
const ORDER = { build: 'building', fight: 'fighting', hold: 'holding position', move: 'moving', kill: 'attacking', leave: 'retreating' };
export function battleDock(G) {
  const l = mineIn(G), quiet = calm(G), r = app.link.room;
  if (B.band && !l.some(b => b.id === B.band)) B.band = 0;
  if (!l.length && G.field && quiet && !r.visit) return `<p class="hint"><b>Your land</b> ${G.bands.length ? 'The guards of the fort live here.' : 'Nobody is here now.'}${works() ? ' Send squads here to build more.' : ''}</p>`;
  if (!l.length) return lookerDock() || '<p class="hint"><b>Watching</b> You have no squads here, so you can only look.</p>';
  const k = B.band ? l.find(b => b.id === B.band).order.k : l.every(b => b.order.k === l[0].order.k) && l[0].order.k, up = b => menIn(G, b).filter(u => standing(G, u)).length;
  const state = b => (quiet && b.order.k !== 'move' ? count(up(b), 'fighter') : `${up(b)} of ${b.size}, ${ORDER[b.order.k]}`);
  const who = l.length > 1 || !quiet ? `<div class="row scroll">${btn(`Everybody<small>${count(l.reduce((n, b) => n + up(b), 0), 'fighter')}</small>`, 'b_band', { k: 0, cls: B.band ? '' : 'on' })}${l.map(b => btn(`${esc(b.n)}<small>${state(b)}</small>`, 'b_band', { k: b.id, cls: B.band === b.id ? 'on' : '' })).join('')}</div>` : '';
  const look = btn(ic('find'), 'b_look', { cls: B.look ? 'on' : '', aria: 'Inspect' }), hint = B.look ? '<b>Inspect</b> Tap anybody or anything to read about it. Tap the magnifier again to stop.' : '';
  if (quiet) return `<p class="hint">${hint || (l.some(b => b.order.k === 'build') && working(placeNow())) || `<b>Move</b> Tap the ground to walk there. Walk to the edge of the map to travel on.${r.visit ? ' This is a copy, because the owner is offline.' : ''}`}</p>${who}<div class="row gap orders">${btn('Bring home', 'b_home', { cls: 'pri' })}${btn('Send elsewhere', 'b_away')}${works() ? btn('Build', 'b_build') : ''}<span class="grow"></span>${look}</div>`;
  const shut = G.field && G.field.gate && G.sides[G.field.owner] && G.sides[G.field.owner].team !== V.team && isUp(G, 'fort') && !broken(G);
  return `<p class="hint">${hint || (shut ? '<b>The gate is shut</b> Tap Fight, and they break the gate. Archers shoot from the wall above it.' : '') || '<b>Give orders</b> Tap the ground to move there. Tap an enemy to attack it.'}</p>${who}
  <div class="row gap orders">${[['fight', 'Fight'], ['hold', 'Hold position'], ['leave', 'Retreat']].map(([o, n]) => btn(n, 'b_do', { k: o, cls: k === o ? 'on' : '' })).join('')}<span class="grow"></span>${look}</div>`;
}
// The bar over the menu while an enemy is at the gates or inside. It says how the defense stands.
export function siegeBar(G) {
  const link = app.link;
  if (!link || !ours()) return '';
  if (G.assault) {
    const n = G.units.filter(u => u.enemy && u.host && standing(G, u)).length, limit = lossLimit(G), going = G.assault.over || G.assault.broken;
    return `<div class="siege"><p><b>${esc(sideName(G, G.assault.side))}</b> ${going ? 'is leaving.' : `is attacking. ${count(n, 'enemy', 'enemies')} left. They run when fewer than ${breakPoint(G)} are left. We lose if ${limit} of us die (${Math.max(0, lossesOf(G))} so far).${G.assault.free ? ' <b class="ill">They are taking your meeting hall!</b>' : ''}`}</p><div class="row">${btn('Squads', 'fopen', { k: 'squads' })}${going || link.helping ? '' : btn('Surrender', 'b_yield', { cls: 'bad' })}</div></div>`;
  }
  const g = link.all('g').find(q => q.side === link.side && q.k === 'camp');
  if (g) return `<div class="siege"><p><b>${esc(sideName(G, g.by))}</b> is outside your gate. The attack starts in ${lasts(g.due - link.now)}.</p><div class="row">${btn('Squads', 'fopen', { k: 'squads' })}</div></div>`;
  return '';
}
// ---------- orders by touch ----------
const foe = (G, u) => { const t = teamOf(G, u); return !!t && t !== V.team; };
function footing(G, i) { // the nearest tile that somebody can stand on
  const [k] = sink(G, i);
  if (G.walk[k] === 1) return k;
  const x = k % W, y = Math.floor(k / W) % H;
  let best = -1, bd = 99;
  for (let dz = 1; dz >= -2; dz--) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const a = x + dx, b = y + dy, q = k + dx + dy * W + dz * L, d = Math.abs(dx) + Math.abs(dy) + Math.abs(dz) * 1.5;
    if (a >= 0 && b >= 0 && a < W && b < H && q >= 0 && q < G.walk.length && G.walk[q] === 1 && d < bd) { bd = d; best = q; }
  }
  return best;
}
export function battleTap(i, near) { // true when the tap was an order
  const G = app.G;
  if (!app.link || ours() || B.look || !app.link.room || !mineIn(G).length) return false;
  const quiet = calm(G), u = near.find(q => foe(G, q));
  if (u) { V.mark = { i: u.i, t: performance.now() + 700 }; act('band', { b: B.band, k: 'kill', who: u.id }, () => app.look()); return true; }
  const own = near.find(q => q.side === app.link.side && q.band);
  if (own) { B.band = B.band === own.band ? 0 : own.band; app.look(); return true; }
  if (quiet && near.some(q => q.side !== app.link.side)) return false; // read about those who live here
  if (quiet && atEdge(i)) { travel(i); return true; }
  const at = footing(G, i);
  if (at < 0) { toast('They cannot walk there. Tap open ground.'); return true; }
  V.mark = { i: at, t: performance.now() + 700 };
  act('band', { b: B.band, k: 'move', at }, () => app.look());
  return true;
}
// The edge of the map is the way to the next square.
const EDGE = 1, side = (v, max) => { if (v <= EDGE) return -1; return v >= max - 1 - EDGE ? 1 : 0; };
const atEdge = i => side(i % W, W) !== 0 || side(Math.floor(i / W) % H, H) !== 0;
const WIND = { '0,-1': 'north', '0,1': 'south', '1,0': 'east', '-1,0': 'west', '1,-1': 'northeast', '-1,-1': 'northwest', '1,1': 'southeast', '-1,1': 'southwest' };
function travel(i) {
  const dx = side(i % W, W), dy = side(Math.floor(i / W) % H, H), from = placeNow(), to = nextTo(from, dx, dy);
  if (to < 0) { toast('This is the edge of the world.'); return; }
  const m = app.link.mine, home = !!m && m.seat === to;
  sheet(home ? 'Bring them home?' : `Travel ${WIND[`${dx},${dy}`]}?`, () => `<p>${home ? 'Your burrow is in this direction.' : `The next place is <b>${esc(nameAt(to))}</b>.`} They need ${timeTo(from, to)} to get there.</p><div class="row wrap gap">${btn(home ? 'Bring home' : 'Travel there', 'b_walk', { k: to, cls: 'pri' })}${btn('Stay here', 'close')}</div>`);
}
// The view goes with the band until the player drags the map. It answers with the middle of those who still stand.
export function troopAt(G) {
  const l = mineIn(G).filter(b => !B.band || b.id === B.band).flatMap(b => menIn(G, b)).filter(u => standing(G, u));
  if (!l.length) return null;
  const xs = l.map(u => u.i % W).sort((a, b) => a - b), ys = l.map(u => Math.floor(u.i / W) % H).sort((a, b) => a - b), k = l.length >> 1, u = l.reduce((a, b) => (gap(b, xs[k], ys[k]) < gap(a, xs[k], ys[k]) ? b : a));
  return { x: xs[k], y: ys[k], z: Math.floor(u.i / L) };
}
const gap = (u, x, y) => Math.abs(u.i % W - x) + Math.abs(Math.floor(u.i / W) % H - y);
// ---------- when it is over ----------
export function aftermath(G, why, sq) {
  const t0 = G.field ? G.field.t0 : B.from || G.tick, dead = [...G.deeds.filter(d => d.k === 'dead' && d.t >= t0), ...(G.field ? [] : G.dead.filter(d => d.t >= t0))], us = d => { const s = G.sides[B.hosts.get(d.host)]; return !!s && s.team === V.team; }, own = dead.filter(us), foes = dead.filter(d => !us(d)), len = G.tick - t0;
  const row = d => `<div class="ev">${esc(cap(d.n))} ${esc(d.how)}.</div>`;
  sheet('After the battle', () => `<p><b>${esc(why)}</b></p><p class="dim">It lasted ${lasts(len / 10)}. ${own.length ? `We lost ${own.length}` : 'We lost nobody'}, and the enemy lost ${foes.length || 'nobody'}.</p><div class="row wrap gap">${survivors(sq).length ? btn('Bring them home', 'b_back', { k: sq, cls: 'pri' }) + btn('Stay with them', 'r_watch', { k: sq }) : ''}${btn('War map', 'r_map')}${btn('My burrow', 'r_home')}</div>${own.length ? `<h3>We lost</h3>${own.map(row).join('')}` : ''}${foes.length ? `<h3>The enemy lost</h3>${foes.map(row).join('')}` : ''}`, { tall: 1, live: 1 });
}
on({
  b_band: d => { B.band = +d.k; V.troop = true; app.look(); }, b_look: () => { B.look = !B.look; app.look(); },
  b_do: d => act('band', { b: B.band, k: d.k }, () => app.look()),
  b_home: () => { const m = app.link.mine; if (m && m.seat !== null) sendHere(m.seat); else toast('You have no burrow to go back to.'); },
  b_away: () => { const h = app.link.all('h').find(q => q.side === app.link.side && q.at === placeNow()); if (h) fire({ dataset: { k: h.id } }, 'r_where'); },
  b_walk: d => { hideSheet(); sendHere(+d.k, true); },
  b_back: async d => { const m = app.link.mine, l = survivors(+d.k); hideSheet(); app.warMap(+d.k); for (const h of l) fire({ dataset: { k: h.id, to: m.seat } }, 'r_send'); },
  b_yield: () => sheet('Surrender?', () => `<p>The attackers take about an eighth of your goods and leave at once. The fight ends, and they cannot attack you again for ${lasts(app.link.realm.rules.truce)}. They also get 15 extra points in their score for the next 28 days of the game.</p><div class="row gap">${btn('Surrender', 'b_yes', { cls: 'bad' })}${btn('Keep fighting', 'close', { cls: 'pri' })}</div>`),
  b_yes: () => act('yield', {}, () => { sheet('You surrendered', () => '<p>The attackers take their share and leave.</p>'); }),
});
