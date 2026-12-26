// Small DOM toolkit: escaping, buttons, delegated actions and the bottom sheet.
import { ic } from './glyphs.js';

export const $ = s => document.querySelector(s);
const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = s => String(s).replace(/[&<>"]/g, c => ENT[c]);
export const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);

// A page that draws itself again must wait while a finger is down, or the tap is lost.
let pressed = false;
if (typeof addEventListener === 'function') {
  addEventListener('pointerdown', () => { pressed = true; }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { setTimeout(() => { pressed = false; }, 40); }, true);
}
export const pressing = () => pressed;

const actions = new Map();
export const on = table => { for (const [k, fn] of Object.entries(table)) { if (actions.has(k)) throw new Error(`two actions are called ${k}`); actions.set(k, fn); } };
export function fire(el, name = el.dataset.a) {
  const fn = actions.get(name);
  if (!fn) return false;
  fn(el.dataset, el);
  return true;
}
// btn('Label', 'action', { k: 'x', cls: 'pri', off: true })
export function btn(label, a, o = {}) {
  const { cls = '', off = false, aria, title, ...data } = o;
  const attrs = Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
  return `<button data-a="${a}"${attrs} class="${cls}"${off ? ' disabled' : ''}${aria ? ` aria-label="${esc(aria)}"` : ''}${title ? ` title="${esc(title)}"` : ''}>${label}</button>`;
}
export const chips = (list, a, cur, extra = {}) => `<div class="chips">${list.map(([k, n]) => btn(n, a, { ...extra, k, cls: k === cur ? 'on' : '' })).join('')}</div>`;
// A card may show a small picture beside its words.
export const picCard = (a, pic, n, d, o = {}) => btn(`${pic}<span><b>${n}</b><small>${d}</small></span>`, a, { ...o, cls: `card pic ${o.cls || ''}` });
export const meter = (v, c) => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, v))}%;background:${c}"></i></div>`;
export const card = (a, k, n, d, o = {}) => btn(`<b>${n}</b><small>${d}</small>${o.warn ? `<small class="ill">${o.warn}</small>` : ''}`, a, { k, cls: `card ${o.cls || ''}` });
export const row = (inner, o = {}) => (o.a ? btn(inner, o.a, { ...o.data, cls: 'li' }) : `<div class="li">${inner}</div>`);
export const kv = pairs => `<div class="kv">${pairs.filter(Boolean).map(([k, v, c]) => `<span>${k}</span><span class="${c || ''}">${v}</span>`).join('')}</div>`;

// ---- sheet ----
let cur = null;
export const sheetState = { onClose: null, painter: null, guard: null };
export function sheet(title, draw, o = {}) {
  const el = $('#sheet');
  cur = { title, live: o.live, html: '' };
  cur.draw = () => {
    const body = el.querySelector('.body'), y = body.scrollTop, h = draw();
    if (h === cur.html) return;
    cur.html = h;
    body.innerHTML = h;
    body.scrollTop = y;
    if (sheetState.guard) sheetState.guard(body);
    if (sheetState.painter) body.querySelectorAll('canvas[data-s]').forEach(sheetState.painter);
    if (o.after) o.after(body);
  };
  el.className = `bark ${o.tall ? 'tall' : ''} ${el.hidden ? 'rise' : ''}`;
  el.style.transform = '';
  el.innerHTML = `<header>${o.back ? btn(ic('left'), o.back, { ...o.backData, aria: 'Back' }) : ''}<h2>${esc(title)}</h2>${o.head || ''}${btn(ic('close'), 'close', { aria: 'Close' })}</header>${o.tabs ? `<div class="tabs">${o.tabs}</div>` : ''}<div class="body"></div>`;
  el.hidden = false;
  const tab = el.querySelector('.tabs .on');
  if (tab) tab.parentNode.scrollLeft = tab.offsetLeft - (tab.parentNode.clientWidth - tab.offsetWidth) / 2;
  cur.draw();
}
export const redraw = () => { if (cur) cur.draw(); };
export function tickSheet() {
  if (!cur || !cur.live || pressed) return;
  const f = document.activeElement;
  if (f && f.closest && f.closest('#sheet input, #sheet select')) return;
  cur.draw();
}
export function closeSheet() {
  $('#sheet').hidden = true;
  cur = null;
  if (sheetState.onClose) sheetState.onClose();
}
export const sheetOpen = () => !!cur;
export function hideSheet() { $('#sheet').hidden = true; cur = null; }

// Pull the head of a sheet down to put it away.
export function pullToClose(el) {
  let from = null, by = 0;
  el.addEventListener('pointerdown', e => { if (e.target.closest('header') && !e.target.closest('button')) { from = e.clientY; by = 0; el.setPointerCapture(e.pointerId); } });
  el.addEventListener('pointermove', e => { if (from !== null) { by = Math.max(0, e.clientY - from); el.style.transform = by ? `translateY(${by}px)` : ''; } });
  const end = e => { if (from === null) return; from = null; el.style.transform = ''; if (by > 90 && e.type === 'pointerup') closeSheet(); };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

const SIGN = ['leaf', 'star', 'bell'];
let toastTap = null;
export const setToastTap = fn => { toastTap = fn; };
export function toast(t, lvl = 0, i = -1, tap = null) {
  const e = document.createElement('div');
  e.className = `toast l${lvl}`;
  e.innerHTML = `${ic(SIGN[lvl] || 'leaf')}<span>${esc(t)}</span>`;
  if (i >= 0 || tap) {
    e.classList.add('go');
    e.onclick = () => { if (tap) tap(); else if (toastTap) toastTap(i); e.remove(); };
  }
  const b = $('#toasts');
  b.append(e);
  while (b.children.length > 4) b.firstChild.remove();
  setTimeout(() => e.remove(), lvl > 1 ? 8000 : 3800);
}
