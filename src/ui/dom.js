// Small DOM toolkit: escaping, buttons, delegated actions and the bottom sheet.
export const $ = s => document.querySelector(s);
const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = s => String(s).replace(/[&<>"]/g, c => ENT[c]);
export const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);

const actions = new Map();
export const on = table => { for (const [k, fn] of Object.entries(table)) actions.set(k, fn); };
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
export const meter = (v, c) => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, v))}%;background:${c}"></i></div>`;
export const card = (a, k, n, d, o = {}) => btn(`<b>${n}</b><small>${d}</small>${o.warn ? `<small class="ill">${o.warn}</small>` : ''}`, a, { k, cls: `card ${o.cls || ''}` });
export const row = (inner, o = {}) => (o.a ? btn(inner, o.a, { ...o.data, cls: 'li' }) : `<div class="li">${inner}</div>`);
export const kv = pairs => `<div class="kv">${pairs.filter(Boolean).map(([k, v, c]) => `<span>${k}</span><span class="${c || ''}">${v}</span>`).join('')}</div>`;

// ---- sheet ----
let cur = null;
export const sheetState = { onClose: null, painter: null };
export function sheet(title, draw, o = {}) {
  const el = $('#sheet');
  cur = { title, live: o.live, html: '' };
  cur.draw = () => {
    const body = el.querySelector('.body'), y = body.scrollTop, h = draw();
    if (h === cur.html) return;
    cur.html = h;
    body.innerHTML = h;
    body.scrollTop = y;
    if (sheetState.painter) body.querySelectorAll('canvas[data-s]').forEach(sheetState.painter);
    if (o.after) o.after(body);
  };
  el.className = o.tall ? 'tall' : '';
  el.innerHTML = `<header>${o.back ? btn('‹', o.back, { ...o.backData, aria: 'Back' }) : ''}<h2>${esc(title)}</h2>${o.head || ''}${btn('✕', 'close', { aria: 'Close' })}</header>${o.tabs ? `<div class="tabs">${o.tabs}</div>` : ''}<div class="body"></div>`;
  el.hidden = false;
  const tab = el.querySelector('.tabs .on');
  if (tab) tab.parentNode.scrollLeft = tab.offsetLeft - (tab.parentNode.clientWidth - tab.offsetWidth) / 2;
  cur.draw();
}
export const redraw = () => { if (cur) cur.draw(); };
export function tickSheet() {
  if (!cur || !cur.live) return;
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

let toastTap = null;
export const setToastTap = fn => { toastTap = fn; };
export function toast(t, lvl = 0, i = -1) {
  const e = document.createElement('div');
  e.className = `toast l${lvl}`;
  e.textContent = t;
  if (i >= 0) e.classList.add('go');
  if (i >= 0) e.onclick = () => { if (toastTap) toastTap(i); e.remove(); };
  const b = $('#toasts');
  b.append(e);
  while (b.children.length > 4) b.firstChild.remove();
  setTimeout(() => e.remove(), lvl > 1 ? 8000 : 3800);
}
