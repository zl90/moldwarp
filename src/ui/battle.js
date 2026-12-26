// Command of a battle: the strength of each side, the bands, and orders by touch. Also the bar that shows during a siege at home.
import { W, H, L } from '../data.js';
import { esc, cap, btn, on, sheet, toast } from './dom.js';
import { app, V } from './state.js';
import { act, ours } from './act.js';
import { ic } from './glyphs.js';
import { teamOf, standing, menIn, lossLimit, breakPoint, lossesOf } from '../sim/host.js';
import { sink } from '../render/cell.js';
import { lasts } from './war.js';
import { lookerDock } from './guild.js';

const B = { band: 0, look: false, from: 0, hosts: new Map() };
const sideName = (G, id) => (G.sides[id] ? G.sides[id].n : 'Raiders');
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const fresh = () => { B.band = 0; B.look = false; B.from = 0; B.hosts.clear(); };
export const mineIn = G => G.bands.filter(b => b.side === app.link.side && menIn(G, b).length);
export function battleName(G) {
  const r = app.link && app.link.room;
  if (!G.field) return G.assault || G.raid ? `The assault on ${G.name}` : `A visit to ${G.name}`;
  if (r && r.fight && r.fight.look) return `Camp in ${G.name}`;
  return `${G.field.over ? 'After the battle' : 'Battle'} in ${G.name}`;
}
// Everybody on the map who can fight, by team, with the colors of their sides.
function strength(G) {
  const m = new Map();
  for (const u of G.units) {
    const t = teamOf(G, u);
    if (!t || u.gone || !(u.host || u.squad || u.warBeast || u.k === 'ally')) continue;
    const o = m.get(t) || { t, up: 0, down: 0, col: u.side && G.sides[u.side] ? G.sides[u.side].col : '#e8dcc0' };
    if (standing(G, u)) o.up++; else o.down++;
    m.set(t, o);
  }
  return [...m.values()].sort((a, b) => (b.t === V.team) - (a.t === V.team));
}
export function battleStat(G) {
  const r = app.link.room, s = r && r.kind === 'burrow' && !G.assault && !G.raid ? app.link.sideOf(r.side) : null;
  if (s && !strength(G).some(o => o.t !== s.team)) return `<span>${count(s.folk, 'mole')} at home, ${count(s.guard || 0, 'fighter')}.</span>`;
  for (const b of G.bands) B.hosts.set(b.host, b.side);
  if (G.assault) B.from = G.assault.t;
  const l = strength(G).slice(0, 6), most = Math.max(1, ...l.map(o => o.up + o.down)), many = l.length > 3 ? ' many' : '', first = l.find(o => o.t !== V.team);
  const label = o => { if (o.t === V.team) return '<em>Us</em>'; return o === first || !many ? '<em>Them</em>' : ''; }; // four armies need the room of the word
  return l.map(o => `<span class="force${many}">${label(o)}<b>${o.up}</b><i class="str"><i style="width:${o.up / most * 100}%;background:${esc(o.col)}"></i></i></span>`).join('') || '<span>Nobody is here.</span>';
}
const ORDER = { fight: 'fighting', hold: 'holding', move: 'moving', kill: 'attacking', leave: 'falling back' };
export function battleDock(G) {
  const r = app.link.room, l = mineIn(G), quiet = r && r.fight && r.fight.look;
  if (B.band && !l.some(b => b.id === B.band)) B.band = 0;
  if (!l.length) return lookerDock() || `<p class="hint"><b>Watching</b> You have nobody here to command.</p><div class="row gap">${btn(`${ic('left')} War map`, 'wmap')}</div>`;
  if (quiet) return `<p class="hint"><b>In camp</b> Your host rests on this ground. If an enemy comes to this square, the battle is fought here. Tap the ground to walk about.</p><div class="row gap">${btn(`${ic('left')} War map`, 'wmap')}</div>`;
  const k = B.band ? l.find(b => b.id === B.band).order.k : l.every(b => b.order.k === l[0].order.k) && l[0].order.k;
  return `<p class="hint">${B.look ? '<b>Look</b> Tap anybody to see how they are.' : '<b>Command</b> Tap the ground to send them there. Tap an enemy to attack.'}</p>
  <div class="row scroll">${btn(`Everybody<small>${count(l.reduce((n, b) => n + menIn(G, b).filter(u => standing(G, u)).length, 0), 'fighter')}</small>`, 'b_band', { k: 0, cls: B.band ? '' : 'on' })}${l.map(b => btn(`${esc(b.n)}<small>${menIn(G, b).filter(u => standing(G, u)).length} of ${b.size}, ${ORDER[b.order.k]}</small>`, 'b_band', { k: b.id, cls: B.band === b.id ? 'on' : '' })).join('')}</div>
  <div class="row gap orders">${[['fight', 'Fight'], ['hold', 'Hold'], ['leave', 'Fall back']].map(([o, n]) => btn(n, 'b_do', { k: o, cls: k === o ? 'on' : '' })).join('')}<span class="grow"></span>${btn(ic('find'), 'b_look', { cls: B.look ? 'on' : '', aria: 'Look at somebody' })}</div>`;
}
// The bar over the menu while an enemy is at the gates or inside. It says how the defense stands.
export function siegeBar(G) {
  const link = app.link;
  if (!link || !ours()) return '';
  if (G.assault) {
    const n = G.units.filter(u => u.enemy && u.host && standing(G, u)).length, limit = lossLimit(G), going = G.assault.over || G.assault.broken;
    return `<div class="siege"><p><b>${esc(sideName(G, G.assault.side))}</b> ${going ? 'is leaving.' : `${count(n, 'foe')} on their feet. With fewer than ${breakPoint(G)} they run. We lost ${Math.max(0, lossesOf(G))}, and ${limit} would break us.${G.assault.free ? ' <b class="ill">They hold our hall!</b>' : ''}`}</p><div class="row">${btn('Squads', 'fopen', { k: 'squads' })}${going || link.helping ? '' : btn('Give in', 'b_yield', { cls: 'bad' })}</div></div>`;
  }
  const g = link.all('g').find(q => q.side === link.side && q.k === 'camp');
  if (g) return `<div class="siege"><p><b>${esc(sideName(G, g.by))}</b> stands before the gates. The assault begins in ${lasts(g.due - link.now)}.</p><div class="row">${btn('Squads', 'fopen', { k: 'squads' })}</div></div>`;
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
  const u = near.find(q => foe(G, q));
  if (u) { V.mark = { i: u.i, t: performance.now() + 700 }; act('band', { b: B.band, k: 'kill', who: u.id }, () => app.look()); return true; }
  const own = near.find(q => q.side === app.link.side && q.band);
  if (own) { B.band = B.band === own.band ? 0 : own.band; app.look(); return true; }
  const at = footing(G, i);
  if (at < 0) { toast('Nobody can stand there.'); return true; }
  V.mark = { i: at, t: performance.now() + 700 };
  act('band', { b: B.band, k: 'move', at }, () => app.look());
  return true;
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
export function aftermath(G, why) {
  const t0 = G.field ? G.field.t0 : B.from || G.tick, dead = [...G.deeds.filter(d => d.k === 'dead' && d.t >= t0), ...(G.field ? [] : G.dead.filter(d => d.t >= t0))], us = d => { const s = G.sides[B.hosts.get(d.host)]; return !!s && s.team === V.team; }, own = dead.filter(us), foes = dead.filter(d => !us(d)), len = G.tick - t0;
  const row = d => `<div class="ev">${esc(cap(d.n))} ${esc(d.how)}.</div>`;
  sheet('After the battle', () => `<p><b>${esc(why)}</b></p><p class="dim">It lasted ${lasts(len / 10)}. ${own.length ? `We lost ${own.length}` : 'We lost nobody'}, and the enemy lost ${foes.length || 'nobody'}.</p>${own.length ? `<h3>Ours who fell</h3>${own.map(row).join('')}` : ''}${foes.length ? `<h3>The enemy</h3>${foes.map(row).join('')}` : ''}<div class="row wrap gap">${btn('To the war map', 'r_map', { cls: 'pri' })}${btn('Go home', 'r_home')}</div>`, { tall: 1 });
}
on({
  b_band: d => { B.band = +d.k; V.troop = true; app.look(); }, b_look: () => { B.look = !B.look; app.look(); },
  b_do: d => act('band', { b: B.band, k: d.k }, () => app.look()),
  b_yield: () => sheet('Give in?', () => `<p>The attackers take about an eighth of your goods and leave at once. Nobody else is hurt, and a truce follows. The victors also count a tribute from you for 28 days.</p><div class="row gap">${btn('Give in', 'b_yes', { cls: 'bad' })}${btn('Fight on', 'close', { cls: 'pri' })}</div>`),
  b_yes: () => act('yield', {}, () => { sheet('It is over', () => '<p>The attackers gather their spoils and go.</p>'); }),
});
