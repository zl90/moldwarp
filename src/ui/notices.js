// The notices on the map: a short stack at the left edge, and a page with all of them. What was closed is remembered on this device, for each burrow.
import { $, esc, btn, on, fire, sheet, redraw, hideSheet, pressing } from './dom.js';
import { app, V, num } from './state.js';
import { ic } from './glyphs.js';
import { needWord } from './hud.js';
import { newBox, gather, listOf, drop } from './matters.js';

const NAME = 'mw-notices', boxes = (() => { try { return JSON.parse(localStorage.getItem(NAME)) || {}; } catch { return {}; } })();
const idOf = G => [G.world.seed, G.home, G.y0, G.name].join('.');
let was = '';
function boxOf(G) {
  const id = idOf(G);
  if (!boxes[id]) { boxes[id] = newBox(G); for (const k of Object.keys(boxes).slice(0, -6)) delete boxes[k]; }
  return boxes[id];
}
function save(box) {
  const s = JSON.stringify([box.gone, box.kept]);
  if (s === was) return;
  was = s;
  try { localStorage.setItem(NAME, JSON.stringify(boxes)); } catch { /* private mode */ }
}

// ---------- on the screen ----------
const row = (r, cls = '') => `<div class="note l${r.lvl} ${cls}" data-id="${esc(r.id)}">${btn(`${ic(r.sign)}<span>${esc(r.txt)}</span>`, 'nopen', { k: r.id })}${btn(ic('close'), 'nshut', { k: r.id, aria: `Close: ${r.txt}` })}</div>`;
const rows = () => listOf(boxOf(app.G));
const room = () => (window.innerHeight < 521 ? 2 : 3);
export function drawNotices(show, now = false) { // show: this is our own burrow. now: the player just did something, so no button is held
  const e = $('#notes');
  if (!e) return [];
  const G = app.G, box = show ? boxOf(G) : null, fresh = box ? gather(box, G, app.link, needWord) : [], l = box ? listOf(box) : [], n = room();
  let h = '';
  if (V.tool) h = l.length ? btn(`${ic('bell')} ${num(l.length)}`, 'notices', { aria: `Notices: ${l.length}` }) : ''; // the map must stay free for the tool
  else h = l.slice(0, l.length > n ? n - 1 : n).map(r => row(r)).join('') + (l.length > n ? btn(`${l.length - n + 1} more notices`, 'notices') : '');
  if (e.dataset.was !== h && (now || !pressing())) { e.dataset.was = h; e.innerHTML = h; document.documentElement.style.setProperty('--notes', `${h ? e.offsetHeight + 6 : 0}px`); }
  if (box) save(box);
  return fresh;
}
const find = d => rows().find(r => r.id === d.k);
function close(keys) { drop(boxOf(app.G), keys); drawNotices(true, true); }
on({
  nopen: d => { const r = find(d); if (!r) return; close(r.keys); hideSheet(); fire({ dataset: { ...r.go[1] } }, r.go[0]); },
  nshut: d => { const r = find(d); if (r) close(r.keys); redraw(); },
  nclear: () => { close(rows().flatMap(r => r.keys)); redraw(); },
  notices: () => sheet('Notices', () => { const l = rows(); return l.length ? `<p class="dim">Tap a notice to open it. The X closes it.</p>${l.map(r => row(r, 'inpage')).join('')}${btn('Close all', 'nclear', { cls: 'wide' })}` : '<p class="dim">There are no notices now.</p>'; }, { live: 1 }),
});
document.addEventListener('contextmenu', e => { const n = e.target.closest && e.target.closest('.note'); if (n) { e.preventDefault(); fire({ dataset: { k: n.dataset.id } }, 'nshut'); } });
