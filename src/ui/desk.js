// Mouse and keyboard: rows that move sideways, shortcuts, and the place of the keyboard in a page that draws itself again.
// A finger needs nothing from this file.
import { $, sheetOpen } from './dom.js';
import { V, app } from './state.js';
import { ours } from './act.js';
import * as War from './war.js';

const root = document.documentElement, FIELD = 'input:not([type=range]), textarea';
let by = ''; // what the player used last: mouse, touch or key
let own = null; // main.js hands over what it can do with the view
const mouse = () => root.classList.add('mouse');
if (window.matchMedia('(hover:hover) and (pointer:fine)').matches) mouse();
for (const t of ['pointerdown', 'pointermove']) addEventListener(t, e => { if (e.pointerType === 'mouse') { mouse(); if (t === 'pointerdown') by = 'mouse'; } else by = 'touch'; }, true);

// ---------- rows that move sideways ----------
const movesX = e => e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX), movesY = e => e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY);
function rowAt(e) { // the row under the mouse, but only if it lies closer than a page that moves up and down
  for (let q = e; q && q.nodeType === 1 && q !== document.body; q = q.parentElement) { if (movesY(q)) return null; if (movesX(q)) return q; }
  return null;
}
export const notch = e => { const k = [1, 32, 400][e.deltaMode] || 1; return [e.deltaX * k, e.deltaY * k]; }; // in pixels, whatever the wheel counts
document.addEventListener('wheel', e => {
  if (e.ctrlKey || e.target === $('#map')) return;
  if (e.target.closest('#core')) { e.preventDefault(); turn(e); return; }
  const r = rowAt(e.target), [dx, dy] = notch(e);
  if (!r || Math.abs(dx) >= Math.abs(dy)) return; // the browser moves a row by itself when the wheel goes sideways
  const was = r.scrollLeft;
  r.scrollLeft += dy;
  if (r.scrollLeft !== was || !r.closest('.body')) e.preventDefault(); // at its end, a row inside a page lets the page move on
}, { passive: false });
let turned = 0;
export function turn(e) { // the wheel changes the level, one step for each notch
  const [dx, dy] = notch(e), d = dy || dx;
  if (d * turned < 0) turned = 0;
  turned += d;
  if (Math.abs(turned) >= 50) { app.level(turned < 0 ? 1 : -1); turned = 0; }
}
let pull = null;
const onBar = (r, e) => e.target === r && e.clientY > r.getBoundingClientRect().top + r.clientTop + r.clientHeight; // the bar moves by itself
addEventListener('pointerdown', e => {
  const r = e.pointerType === 'mouse' && e.button === 0 && !e.target.closest('input, select') ? rowAt(e.target) : null;
  pull = r && !onBar(r, e) ? { r, x: e.clientX, from: r.scrollLeft, on: false } : null;
}, true);
addEventListener('pointermove', e => {
  if (!pull) return;
  if (!(e.buttons & 1) || !pull.r.isConnected) { pull = null; return; }
  if (!pull.on && Math.abs(e.clientX - pull.x) > 6) { pull.on = true; root.classList.add('pulling'); }
  if (pull.on) pull.r.scrollLeft = pull.from - (e.clientX - pull.x);
}, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => {
  if (pull && pull.on) { // the button under the mouse was only a handle
    const stop = e => { e.stopPropagation(); e.preventDefault(); };
    window.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', stop, true), 0);
  }
  pull = null; root.classList.remove('pulling');
}, true);

// ---------- the place of the keyboard ----------
// Pages replace their buttons all the time. Whoever works with keys must find the same button in focus again.
const markOf = e => (e.id ? `#${e.id}` : `${e.tagName}${JSON.stringify({ ...e.dataset })}`), homeOf = e => e && e.closest && e.closest('#sheet, #screen, #hud');
let last = null, opener = '';
addEventListener('focusin', e => { const h = homeOf(e.target); if (!h) return; last = { e: e.target, mark: markOf(e.target), h, key: by === 'key' }; });
const again = (h, mark) => { const e = [...h.querySelectorAll('button, input, select, [tabindex]')].find(q => markOf(q) === mark && !q.disabled); if (e) e.focus({ preventScroll: true }); return !!e; };
function toSheet() { const s = $('#sheet'); s.tabIndex = -1; s.focus({ preventScroll: true }); }
new window.MutationObserver(l => {
  const sheet = $('#sheet'), screen = $('#screen'), a = document.activeElement, fresh = l.some(m => m.type === 'childList' && m.target === sheet), front = l.some(m => m.type === 'childList' && m.target === screen);
  $('#hud').inert = screen.childElementCount > 0; // what lies under a whole screen cannot be reached
  if (fresh && !sheet.hidden && last && last.h !== sheet) opener = last.mark;
  const name = fresh || front ? $('#sheet:not([hidden]) #nn, #screen #sname') : null;
  if (name && by !== 'touch' && root.classList.contains('mouse')) { name.focus(); name.select(); return; }
  if (by !== 'key' || (a && a !== document.body && a.isConnected && !a.closest('[hidden]') && !(fresh && !sheet.contains(a)))) return;
  if (fresh && !sheet.hidden) { if (!last || last.h !== sheet || !again(sheet, last.mark)) toSheet(); return; }
  if (!sheet.hidden && last && last.h === sheet) { if (!again(sheet, last.mark)) toSheet(); return; }
  if (last && last.h === sheet && opener) { const o = opener; opener = ''; if (again($('#screen'), o) || again($('#hud'), o)) return; }
  if (last && last.key && !last.e.isConnected) again(last.h, last.mark);
}).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });

// ---------- keys ----------
const PAN = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] };
const held = new Set();
const onMap = () => !!app.G && !$('#hud').hidden && !$('#screen').childElementCount;
export function pan(dt) { // called for each frame: keys that are down move the view
  if (!held.size) return;
  let x = 0, y = 0;
  for (const k of held) { x += PAN[k][0]; y += PAN[k][1]; }
  if (!x && !y) return;
  if ($('.warscr')) War.pan(x * dt * .6, y * dt * .6); else if (onMap()) own.pan(x * dt * .022, y * dt * .022);
}
addEventListener('keyup', e => { held.delete(e.code); if (e.key === 'Meta') held.clear(); });
addEventListener('blur', () => held.clear());
const press = q => { const b = $(q); if (b && !b.disabled) b.click(); return !!b; };
const page = () => $('#sheet:not([hidden]) .body') || $('#screen .body') || $('#screen .btns');
function scroll(k) {
  const p = page(), h = p ? p.clientHeight * .85 : 0, by_ = { ArrowUp: -64, ArrowDown: 64, PageUp: -h, PageDown: h, Home: -1e6, End: 1e6 }[k];
  if (!p || by_ === undefined) return false;
  p.scrollTop += by_;
  return true;
}
function tab(d) { // the page beside this one
  const l = [...document.querySelectorAll($('#sheet').hidden ? '#screen .tabs button' : '#sheet .tabs button')], n = l.findIndex(b => b.classList.contains('on')) + d;
  if (!l[n]) return l.length > 0;
  l[n].click();
  return true;
}
function along(e, d) { // from button to button in one row
  const l = [...e.closest('.scroll').querySelectorAll('button:not(:disabled)')], to = l[l.indexOf(e) + d];
  if (to) to.focus();
  return true;
}
function escape(t) {
  if (t.matches(`${FIELD}, select, input`)) { t.blur(); if (sheetOpen() && by === 'key') toSheet(); return true; }
  if (own.drop()) return true;
  if (sheetOpen()) return own.back();
  if ($('.warscr') && press('[data-a=r_nopick]')) return true;
  if ($('#screen').childElementCount) return own.back();
  if (V.tool) return own.back();
  return onMap() && press('#tool [data-a=b_look].on');
}
const LETTERS = { m: () => press('.warscr [data-a=r_back]') || (onMap() && press('#ways [data-a=wmap]')), h: () => press('.warscr [data-a=r_home], #ways [data-a=r_home]'), t: () => press('.warscr [data-a=r_ascii]') || (onMap() && press('#side [data-a=look]')), z: () => onMap() && press('#side [data-a=overlay]') };
function menu(n) { // the six buttons at the bottom
  if (!onMap() || !ours()) return false;
  if (V.tool) app.setTool(null);
  const b = document.querySelectorAll('#nav button')[n - 1];
  if (b) b.click();
  return !!b;
}
function zoom(f) { if ($('.warscr')) War.zoom(f); else if (onMap()) own.zoom(f); else return false; return true; }
function key(e) { // true when the key did something
  const t = e.target, k = e.key, d = PAN[k], row = t.closest('.scroll');
  if (k === 'Escape') return !e.repeat && escape(t);
  if (t.matches(FIELD)) { if (k !== 'Enter' || e.repeat) return false; const b = t.dataset.enter && [...document.querySelectorAll(`[data-a=${t.dataset.enter}]`)].find(q => q.offsetParent); if (b) b.click(); else t.blur(); return true; }
  if (t.matches('select, input')) return false;
  if ((k === 'Enter' || k === ' ') && !t.matches('button, a[href]') && t.matches('[data-a], .toast')) { if (!e.repeat) t.click(); return true; }
  if (t.id === 'core' && d && d[1]) { app.level(-d[1]); return true; }
  if (d && d[0] && row && last && last.key) return along(t, d[0]);
  if (sheetOpen() || !$('.warscr')) {
    if ((sheetOpen() || $('#screen').childElementCount) && (scroll(k) || (d && d[0] && !e.repeat && tab(d[0])))) return true;
  } else {
    if (d) { War.step(d[0], d[1]); return true; }
    if (k === 'Enter' && t.tagName !== 'BUTTON') return War.choose();
    if (scroll(k)) return true;
  }
  if (PAN[e.code] && !(d && $('.warscr'))) { if (!$('.warscr') && !onMap()) return false; if (!held.has(e.code)) { held.add(e.code); pan(45); } return true; }
  if (k === '+' || k === '=') return zoom(1.2);
  if (k === '-' || k === '_') return zoom(1 / 1.2);
  if (onMap() && (k === '<' || k === ',' || k === 'PageUp')) { app.level(1); return true; }
  if (onMap() && (k === '>' || k === '.' || k === 'PageDown')) { app.level(-1); return true; }
  if (e.repeat) return false;
  if (k >= '1' && k <= '6') return menu(+k);
  const f = LETTERS[k.toLowerCase()];
  return !!f && f() !== false;
}
export function useDesk(o) {
  own = o;
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || !e.target.matches) return;
    if (e.key !== 'Shift') by = 'key';
    if (key(e)) e.preventDefault();
  });
}
