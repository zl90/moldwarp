// The body chart: a drawing of the parts, coloured by how badly each is hurt, and a list of every one of them.
import { UNITS } from '../data.js';
import { partsOf, partLevel, lost, works, scarText, describe, stamina, tireless } from '../sim/body.js';
import { btn, cap, esc, on, redraw } from './dom.js';

const TINT = ['#5c7a58', '#8a8a4a', '#b08838', '#c86030', '#d03838', '#2a2430'];
const NAME = ['Whole', 'Bruised', 'Cut', 'Deep', 'Broken', 'Gone'];
// x, y, width, height on a chart 120 wide. Left and right are the creature's own, seen from the front.
const two = (n, x, y, w, h) => [[`right ${n}`, x, y, w, h], [`left ${n}`, 120 - x - w, y, w, h]];
const paw = (l, x, y, w) => l.flatMap((c, k) => two(c, x + k * (w + 1), y, w, 6));
const CHART = {
  folk: [126, [['head', 46, 2, 28, 24], ...two('ear', 41, 2, 8, 8), ...two('eye', 51, 9, 5, 4), ['snout', 56, 13, 8, 6], ['jaw', 53, 20, 14, 5], ['neck', 54, 27, 12, 6], ['throat', 57, 28, 6, 4], ...two('shoulder', 32, 33, 11, 9), ['chest', 44, 34, 32, 22], ['belly', 45, 57, 30, 18], ...two('arm', 27, 43, 9, 16), ...two('elbow', 26, 60, 9, 5), ...two('forepaw', 22, 66, 11, 9), ...paw(['outer claw', 'middle claw', 'fore claw', 'thumb claw'], 19, 76, 3), ...two('hip', 45, 76, 13, 6), ...two('leg', 45, 83, 12, 15), ...two('knee', 45, 99, 11, 5), ...two('hindpaw', 42, 105, 14, 8), ...paw(['outer toe', 'middle toe', 'inner toe'], 42, 114, 4), ['tail', 80, 82, 16, 4],
    ['skull', -32, 4, 7, 6], ['heart', -32, 13, 7, 6], ['lungs', -32, 22, 7, 6], ['stomach', -32, 31, 7, 6], ['liver', -32, 40, 7, 6], ['guts', -32, 49, 7, 6], ['spleen', -32, 58, 7, 6],
    ['right ribs', 111, 4, 7, 6], ['left ribs', 111, 13, 7, 6], ['upper spine', 111, 22, 7, 6], ['lower spine', 111, 31, 7, 6], ['right kidney', 111, 40, 7, 6], ['left kidney', 111, 49, 7, 6], ['tongue', 111, 58, 7, 6]], -34, 188],
  beast: [74, [['head', 4, 10, 20, 16], ['muzzle', 0, 17, 6, 7], ['jaw', 3, 26, 14, 4], ['left ear', 14, 4, 5, 7], ['right ear', 20, 4, 5, 7], ['left eye', 9, 13, 4, 4], ['neck', 25, 14, 10, 14], ['throat', 25, 29, 9, 4], ['left shoulder', 36, 16, 12, 12], ['body', 49, 14, 34, 16], ['belly', 44, 31, 38, 9], ['haunches', 84, 15, 14, 17], ['tail', 99, 14, 20, 5], ['left foreleg', 36, 42, 8, 18], ['right foreleg', 46, 42, 8, 18], ['left hindleg', 82, 42, 8, 18], ['right hindleg', 92, 42, 8, 18], ['left forefoot', 33, 61, 11, 6], ['right forefoot', 45, 61, 11, 6], ['left hindfoot', 79, 61, 11, 6], ['right hindfoot', 91, 61, 11, 6]]],
  bird: [74, [['head', 22, 6, 14, 12], ['beak', 12, 11, 10, 5], ['left eye', 25, 9, 4, 4], ['neck', 32, 19, 8, 10], ['body', 36, 28, 40, 20], ['left wing', 44, 16, 34, 11], ['right wing', 48, 6, 30, 9], ['tail feathers', 77, 30, 22, 9], ['left leg', 48, 49, 5, 14], ['right leg', 58, 49, 5, 14], ['left talons', 44, 64, 9, 5], ['right talons', 57, 64, 9, 5]]],
};
const REGION = { head: 'Head', neck: 'Neck', chest: 'Chest', belly: 'Belly', arm: 'Arms', paw: 'Paws and claws', leg: 'Legs', foot: 'Feet', wing: 'Wings', tail: 'Tail' };
let all = false;
const worst = (u, k) => (lost(u, k) ? 5 : partLevel(u, k));
function chart(u) {
  const c = CHART[UNITS[u.k].body], P = partsOf(u);
  if (!c) return '';
  const box = c[1].map(([n, x, y, w, h]) => { const k = P.findIndex(p => p.n === n); if (k < 0) return ''; const v = worst(u, k); return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(w, h) / 3}" fill="${TINT[v]}" stroke="${v ? '#ffe0b0' : '#17131c'}" stroke-width=".7"${v === 5 ? ' stroke-dasharray="2 1.5"' : ''}></rect>${P[k].f.includes('o') ? `<text x="${x + w + 2}" y="${y + 5}">${esc(cap(n))}</text>` : ''}`; }).join('');
  return `<svg class="chart" viewBox="${c[2] || 0} 0 ${c[3] || 120} ${c[0]}" role="img" aria-label="Body chart">${box}</svg>`;
}
const key = () => `<div class="key">${NAME.map((n, k) => `<span><i style="background:${TINT[k]}"></i>${n}</span>`).join('')}</div>`;
function abilities(G, u) {
  const P = partsOf(u), l = [];
  if (u.paws === 0) l.push('cannot hold anything'); else if (P.some((p, k) => p.f.includes('g') && !works(u, k))) l.push('has the use of only one forepaw');
  if (u.legs === 0) l.push('cannot stand'); else if (u.legs < 1) l.push('walks badly');
  if (u.blind) l.push('is blind'); else if (u.eyes < 1) l.push('sees with one eye');
  if (u.lung < 1) l.push('is short of breath');
  if (!tireless(u) && stamina(G, u) < 25) l.push('is exhausted');
  if (u.prone > G.tick) l.push('is on the ground');
  return l;
}
function every(u) {
  const P = partsOf(u);
  return Object.entries(REGION).map(([r, t]) => {
    const l = P.map((p, k) => [p, k]).filter(([p]) => p.r === r);
    return l.length ? `<h3>${t}</h3><div class="parts">${l.map(([p, k]) => { const v = worst(u, k); return `<span class="${v ? 'hit' : ''}"><i style="background:${TINT[v]}"></i>${esc(cap(p.n))}</span>`; }).join('')}</div>` : '';
  }).join('');
}
export function wounds(G, u) {
  const w = describe(u), can = abilities(G, u), n = new Map();
  for (const q of w) { const o = n.get(q.txt); if (o) o.c++; else n.set(q.txt, { ...q, c: 1 }); }
  return `${chart(u)}${key()}${can.length ? `<p class="ill">${esc(cap(u.name))} ${esc(can.join(', '))}.</p>` : ''}
  <h3>Wounds</h3>${[...n.values()].map(q => `<div class="ev ${q.bad ? 'ill' : ''}">${esc(cap(q.txt))}${q.c > 1 ? `, ${q.c} times over` : ''}</div>`).join('') || '<p class="good">Not a scratch.</p>'}
  ${u.scars && u.scars.length ? `<h3>Scars</h3>${u.scars.map(s => `<div class="ev">${esc(cap(scarText(u, s)))}.</div>`).join('')}` : ''}
  <div class="row wrap gap">${btn(all ? 'Hide the full list' : `Show all ${partsOf(u).length} parts`, 'allparts')}</div>${all ? every(u) : ''}`;
}
on({ allparts: () => { all = !all; redraw(); } });
