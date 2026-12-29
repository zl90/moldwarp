// The app: loop, view, touch input, and switching between screens.
import { W, H, D, L } from './data.js';
import { folk } from './sim/core.js';
import { at } from './sim/path.js';
import { drawMap, forget } from './render/frame.js';
import { useWorld } from './world/dims.js';
import { $, on, fire, toast, holdToasts, freeToasts, sweepToasts, setToastTap, sheetOpen, sheetState, tickSheet, hideSheet, closeSheet, pullToClose, whenUp } from './ui/dom.js';
import { wearAll } from './ui/skin.js';
import { V, app } from './ui/state.js';
import { paint } from './ui/icons.js';
import { drawNotices } from './ui/notices.js';
import { drawHud, tickHud, drawDock, setTool, applyTool, previewRect } from './ui/hud.js';
import { inspect } from './ui/look.js';
import './ui/manage.js';
import './ui/tales.js';
import './ui/prepare.js';
import './ui/help.js';
import './ui/online.js';
import * as War from './ui/war.js';
import { tellPlace, guildPage, play, newMap } from './ui/guild.js';
import { battleTap, aftermath, fresh, mineIn, troopAt } from './ui/battle.js';
import { ours } from './ui/act.js';
import { menIn } from './sim/host.js';
import * as Setup from './ui/setup.js';
import { useDesk, pan, turn, notch } from './ui/desk.js';
import { wheelZoom } from './ui/worldmap.js';
import { legends, rich, setLegendWorld } from './ui/legends.js';
import * as Audio from './audio.js';

const cv = $('#map'), ctx = cv.getContext('2d', { alpha: false });
const store = { load(k) { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } }, save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
Object.assign(V, store.load('mw-view'));
Object.assign(Audio.opt, store.load('mw-snd'));
app.savePrefs = () => { store.save('mw-view', { ascii: V.ascii, css: V.css, bark: V.bark }); store.save('mw-snd', Audio.opt); };

// ---------- the view ----------
const dpr = () => Math.min(3, window.devicePixelRatio || 1);
function size() {
  const r = dpr();
  V.w = cv.width = Math.round(innerWidth * r); V.h = cv.height = Math.round(innerHeight * r);
  V.ts = Math.max(8, Math.round(V.css * r));
  clamp();
}
const hold = (v, view, max, a, b) => (view > max + a + b ? (max - view) / 2 : Math.max(-a, Math.min(max - view + b, v)));
function clamp() { V.x = hold(V.x, V.w / V.ts, W, 4, 6); V.y = hold(V.y, V.h / V.ts, H, 6, 10); }
addEventListener('resize', size);
function zoomTo(css, px, py) { // keep the point under the fingers still
  const wx = V.x + px / V.ts, wy = V.y + py / V.ts;
  V.css = Math.max(9, Math.min(64, css)); V.ts = Math.max(8, Math.round(V.css * dpr()));
  V.x = wx - px / V.ts; V.y = wy - py / V.ts;
  clamp();
}
app.level = d => { V.troop = false; V.z = Math.max(0, Math.min(D - 1, V.z + d)); tickHud(true); };
app.at = at;
app.zoom = css => zoomTo(css, V.w / 2, V.h * .42);
app.look = () => whenUp('dock', () => { if (app.G) { drawDock(); tickHud(true); } });
app.goto = (i, soft) => {
  V.z = (i / L) | 0; V.x = i % W + .5 - V.w / V.ts / 2; V.y = ((i / W) | 0) % H + .5 - V.h / V.ts * (soft ? .3 : .42);
  V.mark = { i, t: performance.now() + 1600 };
  clamp(); tickHud(true);
};
setToastTap(i => { V.follow = 0; app.goto(i); });
sheetState.painter = paint;
sheetState.onClose = () => { V.sel = 0; if (!V.tool) V.zone = 0; };

// ---------- the loop ----------
let last = 0, hudAt = 0, late = 0;
// A browser gives no frames to a page that nobody sees. Then every word from the server moves the map instead, because timers become slow there.
app.heard = () => {
  const now = performance.now();
  if (now - last < 500 || !app.link) return;
  if (!document.hidden || app.link.late) late = late || now; // the page slept, so this is old news
  if (late) holdToasts();
  app.link.rush(100);
  if (document.hidden && !app.link.lag) late = 0;
};
function catchUp(now) { // true while the map is too old to show
  const l = app.link;
  if (l && (l.late || (late && l.lag > 0))) { late = late || now; holdToasts(); l.rush(60); }
  const busy = !!late && !!l && l.lag > 0;
  $('#late').hidden = !busy || now - late < 400;
  if (!busy) { late = 0; freeToasts(); }
  return busy;
}
const sound = n => { if (!late && (!document.hidden || n === 'warn')) Audio.play(n); }; // a hidden page only warns
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(120, now - last);
  if (dt < 15) return;
  last = now;
  const old = catchUp(now), G = app.G;
  if (!app.link) return;
  if (!old) app.link.run(dt);
  pan(dt);
  if ($('.warscr')) { War.frame(now); return; }
  if (old || !G || $('#hud').hidden) return;
  V.frac = app.link.frac;
  if (V.follow) follow(G); else if (V.troop && !ours() && !pts.size) march(G, dt);
  if (drag && drag.rect) edgePan(dt); else hover(now);
  drawMap(ctx, G, V, now);
  tellPlace(now);
  if (now - hudAt > 450) { hudAt = now; tickHud(); if (sheetOpen()) tickSheet(); }
}
function follow(G) {
  const u = G.unitById.get(V.follow);
  if (!u || u.gone) { V.follow = 0; return; }
  const x = u.i % W + .5 - V.w / V.ts / 2, y = ((u.i / W) | 0) % H + .5 - V.h / V.ts * .42;
  V.x += (x - V.x) * .15; V.y += (y - V.y) * .15; V.z = (u.i / L) | 0;
  clamp();
}
function march(G, dt) { // in a battle the view stays with our own fighters
  const o = troopAt(G);
  if (!o) return;
  const f = Math.min(1, dt / 500);
  V.x += (o.x + .5 - V.w / V.ts / 2 - V.x) * f; V.y += (o.y + .5 - V.h / V.ts * .42 - V.y) * f;
  if (V.z !== o.z) { V.z = o.z; tickHud(true); }
  clamp();
}
function edgePan(dt) { // dragging a mark near the edge scrolls the map
  const m = 46 * dpr(), [px, py] = drag.at, s = dt / 1000 * 9, top = 70 * dpr(), low = V.h - 130 * dpr();
  let dx = 0, dy = 0;
  if (px < m) dx = -s; else if (px > V.w - m) dx = s;
  if (py < top) dy = -s; else if (py > low && py < V.h) dy = s;
  if (!dx && !dy) return;
  V.x += dx; V.y += dy; clamp();
  stretch();
}

// ---------- touch and mouse ----------
const pts = new Map();
let drag = null;
const pos = e => { const r = dpr(); return [e.clientX * r, e.clientY * r]; };
const tileAt = ([px, py]) => ({ x: Math.max(0, Math.min(W - 1, Math.floor(V.x + px / V.ts))), y: Math.max(0, Math.min(H - 1, Math.floor(V.y + py / V.ts))) });
const inside = ([px, py]) => { const x = V.x + px / V.ts, y = V.y + py / V.ts; return x >= 0 && y >= 0 && x < W && y < H; };
function stretch() { V.rect = previewRect(V.tool, V.tool.k === 'aim' ? tileAt(drag.at) : drag.from, tileAt(drag.at)); }
function pinch() { const [a, b] = [...pts.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; }
cv.addEventListener('pointerdown', e => {
  if (!app.G) return;
  if (e.button === 1) e.preventDefault();
  Audio.unlock();
  try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
  const p = pos(e);
  pts.set(e.pointerId, p);
  if (pts.size === 1) {
    const other = e.button !== 0 || e.ctrlKey; // the other buttons of a mouse only move the map
    drag = { start: p, at: p, x: V.x, y: V.y, moved: false, other, right: e.button === 2 || e.ctrlKey, rect: !!V.tool && inside(p) && !other, from: tileAt(p), t: performance.now() };
    if (drag.rect) stretch();
  } else if (pts.size === 2) { V.rect = null; drag = { two: true, ...pinch(), css: V.css }; }
});
cv.addEventListener('pointermove', e => {
  const p = pos(e);
  over = e.pointerType === 'mouse' ? p : null;
  if (!pts.has(e.pointerId) || !drag) return;
  if (drag.rect && e.pointerType === 'mouse' && e.buttons & 2) { drop(); return; } // the right button takes back what the left one began
  pts.set(e.pointerId, p);
  if (drag.two) {
    if (pts.size < 2) return;
    const q = pinch();
    V.follow = 0; V.troop = false;
    V.x -= (q.x - drag.x) / V.ts; V.y -= (q.y - drag.y) / V.ts;
    drag.x = q.x; drag.y = q.y;
    zoomTo(drag.css * q.d / Math.max(20, drag.d), q.x, q.y);
    return;
  }
  drag.at = p;
  if (Math.hypot(p[0] - drag.start[0], p[1] - drag.start[1]) > 9 * dpr()) drag.moved = true;
  if (drag.rect) { stretch(); return; }
  if (!drag.moved) return;
  cv.style.cursor = 'grabbing';
  V.follow = 0; V.troop = false;
  V.x = drag.x - (p[0] - drag.start[0]) / V.ts; V.y = drag.y - (p[1] - drag.start[1]) / V.ts;
  clamp();
});
function lift(e) {
  if (!pts.has(e.pointerId)) return;
  pts.delete(e.pointerId);
  const d = drag;
  if (pts.size) { if (d && !d.two) drag = null; return; }
  drag = null;
  V.rect = null;
  if (!d || d.two || e.type === 'pointercancel') return;
  if (d.rect && V.tool) { applyTool(V.tool, d.from, tileAt(d.at)); Audio.play('ui'); return; }
  if (d.moved) { cursor = ''; return; }
  if (d.right && V.tool) setTool(null);
  if (d.other || !inside(d.at)) return;
  const t = tileAt(d.at), i = at(t.x, t.y, V.z), near = unitsNear(d.at);
  if (!battleTap(i, near)) inspect(i, near);
}
for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, lift);
for (const t of ['touchstart', 'touchmove', 'touchend']) cv.addEventListener(t, e => e.preventDefault(), { passive: false });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerleave', () => { over = null; });
cv.addEventListener('wheel', e => {
  e.preventDefault();
  if (!app.G) return;
  if (e.shiftKey) { turn(e); return; }
  const r = dpr(), f = Math.abs(notch(e)[1]) ? wheelZoom(e) : 1;
  if (f === 1) return;
  V.troop = false;
  zoomTo(V.css * f, e.clientX * r, e.clientY * r); app.savePrefs(); anchor();
}, { passive: false });
// The view moved under a mouse that holds the map, so the hold starts again from here.
function anchor() { if (!drag || drag.two) return; if (drag.rect) stretch(); else { drag.start = drag.at; drag.x = V.x; drag.y = V.y; } }
function drop() { // give up what the pointer is dragging
  if (!drag) return false;
  drag = null; pts.clear(); V.rect = null;
  if (V.tool && V.tool.k === 'plan') V.tool.from = null;
  return true;
}
// A mouse shows where a tool would work before it is used.
let over = null, overKey = '', cursor = '';
function hover(now) {
  const want = V.tool ? 'crosshair' : 'default';
  if (!drag && cursor !== want) { cursor = want; cv.style.cursor = want; }
  if (drag || !V.tool || V.tool.k === 'plan') return;
  if (!over || !inside(over)) { if (overKey) { overKey = ''; V.rect = null; } return; }
  const t = tileAt(over), k = [t.x, t.y, V.z, JSON.stringify(V.tool), Math.floor(now / 500)].join();
  if (k !== overKey || !V.rect) { overKey = k; V.rect = previewRect(V.tool, t, t); }
}
function unitsNear([px, py]) { // creatures drawn under the finger, nearest first
  const G = app.G, x = V.x + px / V.ts, y = V.y + py / V.ts, l = [];
  for (const u of G.units) {
    const z = (u.i / L) | 0;
    if (u.gone || !G.seen[u.i] || z > V.z || z < V.z - 5) continue;
    let clear = true;
    for (let k = z + 1; k <= V.z; k++) if (G.tile[u.i % L + k * L] !== 0) clear = false;
    const d = Math.hypot(u.i % W + .5 - x, ((u.i / W) | 0) % H + .35 - y);
    if (clear && d < .8) l.push([d, u]);
  }
  return l.sort((a, b) => a[0] - b[0]).slice(0, l.length > 1 && l[1][0] - l[0][0] > .35 ? 1 : 8).map(q => q[1]);
}
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (!el || el.disabled) return; Audio.unlock(); if (fire(el)) Audio.play('ui'); });
document.addEventListener('change', e => { if (e.target.dataset.change) fire(e.target, e.target.dataset.change); });
document.addEventListener('input', e => { if (e.target.dataset.input) fire(e.target, e.target.dataset.input); });

// ---------- opening and closing maps ----------
// A map of a shared realm. When it is opened again, only the game under the view is replaced.
app.showRoom = (G, again) => {
  G.onAlert = alert_; G.onSound = sound;
  const same = again && app.G && app.G.id === G.id && !$('#hud').hidden;
  app.G = G; useWorld(app.link.world);
  newMap();
  if (same) { tickHud(true); return; }
  fresh();
  V.tool = null; V.sel = V.follow = V.zone = 0; V.zones = V.keepZones = false; V.rect = V.mark = V.plan = null;
  sweepToasts(true);
  setLegendWorld(G.world); Setup.clearScreen(); hideSheet(); forget();
  $('#hud').hidden = false;
  drawHud(); size();
  const b = ours() ? null : mineIn(G)[0], u = b ? menIn(G, b)[0] : folk(G)[0] || G.units[0];
  app.goto(u ? u.i : G.start);
  V.troop = !!b;
};
// The same map, but now it is ours to run, or no longer.
app.dressMap = () => { if (V.tool && V.tool.done) V.tool.done(); V.tool = V.rect = V.plan = null; V.zones = !!V.keepZones; V.zone = 0; hideSheet(); drawHud(); };
app.closeMap = () => { War.close(); $('#hud').hidden = false; app.dressMap(); size(); };
// The realm shut the map that we were looking at.
const AGAIN = new Set(['awake', 'asleep', 'more']); // the same place opens as another map, so the view follows our squads there
app.closeRoom = (m, was) => {
  const G = app.G, seat = was.kind === 'burrow' ? (app.link.sideOf(was.side) || {}).seat : null, sq = was.fight ? was.fight.at : seat;
  V.tool = null; V.rect = V.plan = null;
  const guest = was.kind === 'burrow' && was.side !== app.link.side && m.why === 'gates';
  if ((guest || (was.kind === 'field' && !was.fight.look)) && G && !$('.warscr')) { drawDock(); aftermath(G, app.lastNote || WHY[m.why] || m.why, sq); app.lastNote = ''; return; }
  app.G = null; $('#hud').hidden = true;
  if (AGAIN.has(m.why) && !$('.warscr')) { app.goTo({ at: sq }).then(ok => { if (!ok && app.link && !app.G) War.show(sq); }); return; }
  if (m.why === 'fallen') { War.show(); toast('Nobody in the burrow survived. You can start a new one.', 2); return; }
  if (!$('.warscr')) { War.show(was.fight ? sq : undefined); if (!AGAIN.has(m.why) && m.why) toast(WHY[m.why] || m.why, 1); }
};
const WHY = { gates: 'The attack is over. Your squads left the burrow.', asleep: 'This player went offline, so their burrow is paused now.', fault: 'Something went wrong here, and the server closed this map. Try to open it again.' };
app.tell = n => {
  if (n.end) { app.lastNote = n.txt; if (!ours() && !$('.warscr')) return; }
  let tap = n.at === undefined ? null : () => War.show(n.at);
  if (n.go) tap = () => { hideSheet(); app.goTo({ at: n.at }); };
  if (n.page === 'lands') tap = () => fire({ dataset: {} }, 'lands'); else if (n.page) tap = () => guildPage(n.page === 'guild' ? 'mine' : n.page);
  if (n.play) tap = () => play(n.play);
  toast(n.txt, n.lvl, -1, n.home ? () => app.goTo('home') : tap);
  sound(n.lvl > 1 ? 'warn' : 'note');
};
function alert_(lvl, txt, i) {
  const asked = ours() && drawNotices(true).some(k => k[0] === 'p'); // the notice says it already
  if (lvl) { if (!asked || lvl > 1) toast(txt, lvl, i); sound(lvl > 1 ? 'warn' : 'note'); }
}
app.start = (world, site, plan, name) => app.found(site, plan, name);
app.leaveGame = () => {
  if (app.link) app.shut();
  if (app.G) { app.G.onAlert = app.G.onSound = null; }
  app.G = null; V.tool = null;
  $('#hud').hidden = true; $('#hud').innerHTML = '';
  ctx.fillStyle = '#1c1613'; ctx.fillRect(0, 0, cv.width, cv.height);
};
app.rich = l => l.map(e => `<div class="ev"><b>${e.y}</b>${rich(app.G.world, e.t)}</div>`).join('') || '<p class="dim">Nothing has happened yet.</p>';
on({
  begin: () => { hideSheet(); tickHud(true); },
  legend: () => { legends(app.G.world, 'more'); }, openref: d => { legends(app.G.world, 'more'); fire({ dataset: { a: 'ref', k: d.k } }); },
});

// ---------- the back button of the phone ----------
// Back closes what is open. It leaves the page only from the title, so a stray swipe never ends a game.
function goBack() {
  if (sheetOpen()) { const b = document.querySelector('#sheet header [aria-label=Back]'); if (b) fire(b); else closeSheet(); return true; }
  if (V.tool) { setTool(null); return true; }
  if (app.G && !$('.warscr')) { fire({ dataset: {} }, 'wmap'); return true; }
  const b = document.querySelector('#screen header [aria-label=Back]');
  if (b) fire(b);
  return !!b;
}
let guarded = false;
document.addEventListener('click', () => { if (!guarded) { guarded = true; window.history.pushState({ guard: 1 }, ''); } }, true);
addEventListener('popstate', () => { guarded = false; if (goBack()) { guarded = true; window.history.pushState({ guard: 1 }, ''); } else window.history.back(); });

useDesk({
  pan(dx, dy) { V.follow = 0; V.troop = false; V.x += dx * 26 / V.css; V.y += dy * 26 / V.css; clamp(); anchor(); },
  zoom(f) { app.zoom(V.css * f); app.savePrefs(); anchor(); },
  drop, back: goBack,
});
Object.assign(Setup.setup, { app });
wearAll();
pullToClose($('#sheet'));
window.moldwarp = app;
size();
requestAnimationFrame(frame);
Setup.title();
if (app.invited()) fire({ dataset: {} }, 'online');
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
