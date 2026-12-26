// The app: loop, view, touch input, saving, and switching between screens.
import { W, H, D, L } from './data.js';
import * as Sim from './sim/sim.js';
import { strip, revive, dateStr, folk } from './sim/core.js';
import { at } from './sim/path.js';
import { drawMap, forget } from './render/frame.js';
import { useWorld } from './world/dims.js';
import { $, esc, on, fire, btn, sheet, toast, setToastTap, sheetOpen, sheetState, tickSheet, hideSheet, closeSheet, picCard, pullToClose } from './ui/dom.js';
import { wearAll } from './ui/skin.js';
import { V, app } from './ui/state.js';
import { paint, pic } from './ui/icons.js';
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
import { legends, rich, setLegendWorld, hooks } from './ui/legends.js';
import { WorldMap, LAYERS } from './ui/worldmap.js';
import * as Store from './store.js';
import * as Audio from './audio.js';

const cv = $('#map'), ctx = cv.getContext('2d', { alpha: false });
const RATE = { 1: 10, 2: 22, 4: 45, 8: 90 }; // ticks a second
const store = { load(k) { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } }, save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
Object.assign(V, store.load('mw-view'));
Object.assign(Audio.opt, store.load('mw-snd'));
app.savePrefs = () => { store.save('mw-view', { ascii: V.ascii, css: V.css, autoPause: V.autoPause, bark: V.bark }); store.save('mw-snd', Audio.opt); };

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
app.look = () => { drawDock(); tickHud(true); };
app.goto = (i, soft) => {
  V.z = (i / L) | 0; V.x = i % W + .5 - V.w / V.ts / 2; V.y = ((i / W) | 0) % H + .5 - V.h / V.ts * (soft ? .3 : .42);
  V.mark = { i, t: performance.now() + 1600 };
  clamp(); tickHud(true);
};
setToastTap(i => { V.follow = 0; app.goto(i); });
sheetState.painter = paint;
sheetState.onClose = () => { V.sel = 0; if (!V.tool) V.zone = 0; };

// ---------- the loop ----------
let last = 0, bank = 0, hudAt = 0, lost = false;
function frame(now) {
  requestAnimationFrame(frame);
  const G = app.G, dt = Math.min(120, now - last);
  if ((!G && !app.link) || dt < 15) return;
  last = now;
  if (app.link) app.link.run(dt);
  if (app.link && $('.warscr')) { War.frame(now); return; }
  if (!G || $('#hud').hidden) return;
  if (app.link) V.frac = app.link.frac;
  else if (!app.paused && !G.over && !document.hidden) {
    bank += dt / 1000 * RATE[G.speed || 1];
    const end = performance.now() + 34;
    while (bank >= 1 && performance.now() < end) { Sim.tick(G); bank--; if (app.paused || G.over) bank = 0; }
    if (bank > 4) bank = 0;
    V.frac = Math.min(1, bank);
  }
  if (V.follow) follow(G); else if (V.troop && app.link && !ours() && !pts.size) march(G, dt);
  if (drag && drag.rect) edgePan(dt);
  drawMap(ctx, G, V, now);
  if (app.link) tellPlace(now);
  if (now - hudAt > 450) { hudAt = now; tickHud(); if (sheetOpen()) tickSheet(); }
  if (app.link) return;
  if (G.wantSave) { G.wantSave = false; save(true); }
  if (G.over && !lost) { lost = true; fallen(G); }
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

// ---------- touch ----------
const pts = new Map();
let drag = null;
const pos = e => { const r = dpr(); return [e.clientX * r, e.clientY * r]; };
const tileAt = ([px, py]) => ({ x: Math.max(0, Math.min(W - 1, Math.floor(V.x + px / V.ts))), y: Math.max(0, Math.min(H - 1, Math.floor(V.y + py / V.ts))) });
const inside = ([px, py]) => { const x = V.x + px / V.ts, y = V.y + py / V.ts; return x >= 0 && y >= 0 && x < W && y < H; };
function stretch() { V.rect = previewRect(V.tool, V.tool.k === 'aim' ? tileAt(drag.at) : drag.from, tileAt(drag.at)); }
function pinch() { const [a, b] = [...pts.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; }
cv.addEventListener('pointerdown', e => {
  if (!app.G) return;
  Audio.unlock();
  try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
  const p = pos(e);
  pts.set(e.pointerId, p);
  if (pts.size === 1) {
    drag = { start: p, at: p, x: V.x, y: V.y, moved: false, rect: !!V.tool && inside(p) && e.button !== 1, from: tileAt(p), t: performance.now() };
    if (drag.rect) stretch();
  } else if (pts.size === 2) { V.rect = null; drag = { two: true, ...pinch(), css: V.css }; }
});
cv.addEventListener('pointermove', e => {
  if (!pts.has(e.pointerId) || !drag) return;
  const p = pos(e);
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
  if (d.moved || !inside(d.at)) return;
  const t = tileAt(d.at), i = at(t.x, t.y, V.z), near = unitsNear(d.at);
  if (!battleTap(i, near)) inspect(i, near);
}
for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, lift);
for (const t of ['touchstart', 'touchmove', 'touchend']) cv.addEventListener(t, e => e.preventDefault(), { passive: false });
cv.addEventListener('contextmenu', e => { e.preventDefault(); if (V.tool) setTool(null); });
cv.addEventListener('wheel', e => { e.preventDefault(); const r = dpr(); zoomTo(V.css * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX * r, e.clientY * r); app.savePrefs(); }, { passive: false });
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
const KEYS = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -3], ArrowDown: [0, 3] };
addEventListener('keydown', e => {
  if (!app.G || $('.warscr') || e.target.matches('input, select, textarea') || e.metaKey || e.ctrlKey) return;
  const m = KEYS[e.key];
  if (m) { V.follow = 0; V.x += m[0]; V.y += m[1]; clamp(); } else if (e.key === '<') app.level(1); else if (e.key === '>') app.level(-1); else if (e.key === ' ') fire({ dataset: {} }, 'pause'); else if (e.key === 't') { V.ascii = !V.ascii; app.savePrefs(); app.look(); } else if (e.key === 'Escape') { if (V.tool) setTool(null); else closeSheet(); } else return;
  e.preventDefault();
});

// ---------- starting, saving, leaving ----------
function enter(G) {
  app.G = G; app.paused = true; lost = false; bank = 0;
  V.tool = null; V.sel = V.follow = V.zone = 0; V.zones = V.keepZones = false; V.rect = V.mark = V.plan = null;
  useWorld(G.world); setLegendWorld(G.world);
  G.onAlert = alert_; G.onSound = Audio.play;
  Setup.clearScreen(); hideSheet(); forget();
  $('#hud').hidden = false;
  drawHud(); size();
  const u = folk(G)[0];
  app.goto(u ? u.i : G.start);
  hooks.showOnMap = null;
}
// A map of a shared realm. When it is opened again, only the game under the view is replaced.
app.showRoom = (G, again) => {
  G.onAlert = alert_; G.onSound = Audio.play;
  const same = again && app.G && app.G.id === G.id && !$('#hud').hidden;
  app.G = G; useWorld(app.link.world);
  newMap();
  if (same) { tickHud(true); return; }
  lost = false; fresh();
  V.tool = null; V.sel = V.follow = V.zone = 0; V.zones = V.keepZones = false; V.rect = V.mark = V.plan = null;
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
app.closeRoom = (m, was) => {
  const G = app.G;
  V.tool = null; V.rect = V.plan = null;
  const guest = was.kind === 'burrow' && was.side !== app.link.side && m.why === 'gates';
  if ((guest || (was.kind === 'field' && !was.fight.look)) && G && !$('.warscr')) { drawDock(); aftermath(G, app.lastNote || WHY[m.why] || m.why); app.lastNote = ''; return; }
  app.G = null; $('#hud').hidden = true;
  if (m.why === 'fallen') { War.show(); toast('Nobody is left in the burrow. The lamps burn down one by one.', 2); return; }
  War.show(was.fight ? was.fight.at : undefined);
  toast(WHY[m.why] || m.why, 1);
};
const WHY = { gates: 'The assault is over, and the gates are shut behind us.', asleep: 'The burrow has gone to sleep.', fault: 'Something went wrong on that map, and the realm closed it.' };
app.tell = n => {
  if (n.end) { app.lastNote = n.txt; if (!ours() && !$('.warscr')) return; }
  if (n.fight && V.autoPause && app.solo() && app.link.speed) app.pace(0);
  let tap = n.at === undefined ? null : () => War.show(n.at);
  if (n.page) tap = () => guildPage(n.page === 'guild' ? 'mine' : n.page);
  if (n.play) tap = () => play(n.play);
  toast(n.txt, n.lvl, -1, n.home ? () => app.goTo('home') : tap);
  Audio.play(n.lvl > 1 ? 'warn' : 'note');
};
function alert_(lvl, txt, i) {
  if (lvl) { toast(txt, lvl, i); Audio.play(lvl > 1 ? 'warn' : 'note'); }
  if (lvl > 1 && V.autoPause && app.link) { if (app.solo() && app.link.speed && ours()) app.pace(0); } else if (lvl > 1 && V.autoPause) { app.paused = true; tickHud(true); }
}
app.enter = enter;
app.mapSheet = () => mapSheet();
app.start = (world, site, plan, name) => {
  if (app.link) { app.found(site, plan, name); return; }
  const G = Sim.newGame(world, site, plan, name);
  enter(G);
  save(true);
  sheet(name, () => `<p>Seven moles, a cart, and a hill nobody has dug yet. The sun is up, the ground is soft, and winter is three seasons away.</p><p>Dig a shaft. Get everyone under a roof. Brew something.</p><div class="row wrap gap">${btn('Begin', 'begin', { cls: 'pri' })}${btn('How to play', 'help')}</div>`);
};
app.leaveGame = () => {
  if (app.link) app.shut();
  if (app.G) { app.G.onAlert = app.G.onSound = null; }
  app.G = null; V.tool = null;
  $('#hud').hidden = true; $('#hud').innerHTML = '';
  ctx.fillStyle = '#1c1613'; ctx.fillRect(0, 0, cv.width, cv.height);
};
let saving = null;
function save(quiet) {
  const G = app.G;
  if (app.link) return app.saveRealm();
  if (!G || G.over) return Promise.resolve();
  if (saving) return saving;
  const n = folk(G).length;
  saving = Store.putSave(G.id, { name: G.name, sub: `${n} folk, ${dateStr(G)}, ${G.world.name}` }, strip(G))
    .then(() => { if (!quiet) toast('Saved.'); return true; })
    .catch(e => { toast(`Could not save: ${e.message}`, 2); return false; })
    .finally(() => { saving = null; });
  return saving;
}
app.save = save;
document.addEventListener('visibilitychange', () => { if (document.hidden) save(true); });
addEventListener('pagehide', () => save(true));
async function load(id) {
  try {
    const o = await Store.get(`save:${id}`);
    if (!o) throw new Error('it is missing');
    enter(revive(o));
  } catch (e) { toast(`Could not open that save: ${e.message}`, 2); }
}
async function bringIn() {
  const f = document.createElement('input');
  f.type = 'file';
  f.onchange = async () => {
    try { const o = await Store.fromFile(f.files[0]); enter(revive(o)); await save(true); toast('Save opened.'); } catch (e) { toast(`Could not read that file. ${e.message}`, 2); }
  };
  f.click();
}
async function sendOut() {
  const G = app.G, a = document.createElement('a');
  toast('Packing your save…');
  a.href = URL.createObjectURL(await Store.toFile(strip(G)));
  a.download = `${G.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'burrow'}.moldwarp`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000);
}
function fallen(G) {
  sheet(`${G.name} has fallen`, () => `<p>Nobody is left. The lamps burn down one by one, and the hill is quiet again.</p><p>It lasted from year ${G.y0} to ${dateStr(G)}. ${G.stats.dug} tiles were dug, ${G.stats.made} things were made, and ${G.stats.slain} foes were slain.</p><p>The world remembers. You can settle in it again, and find the ruins on the map.</p>${btn('Return to the world', 'rejoin', { k: 1, cls: 'pri wide' })}`);
}
async function rejoin(fell) { // the burrow joins the history of its world
  const G = app.G, w = Sim.retire(G, fell), id = G.id;
  app.leaveGame(); hideSheet();
  Setup.setup.world = w; Setup.setup.site = null;
  try { await Store.set('world', w); await Store.dropSave(id); } catch (e) { toast(`Could not save the world: ${e.message}`, 2); }
  Setup.mapScreen();
}
function menu() {
  sheet('Save and leave', () => `<div class="grid">${[['msave', 'Save now', 'It also saves each season and when you leave.', 'i:chest:#a87c48'], ['mleave', 'Save and quit', 'Back to the title.', 'b:door'], ['mexport', 'Export a file', 'Keep a copy, or move it to another device.', 'i:paper:#e8dcc0'], ['mretire', 'Retire', 'Leave the burrow to run itself. It joins the world’s history.', 'i:chair:#a87c48'], ['mquit', 'Abandon', 'Everyone leaves. It becomes a ruin.', 'i:bone']].map(([a, n, d, s]) => picCard(a, pic(s), n, d, { cls: a === 'mquit' ? 'bad' : '' })).join('')}</div>`, { back: 'more' });
}
const ask = (t, txt, a, k) => sheet(t, () => `<p>${esc(txt)}</p><div class="row gap">${btn('Yes', a, { k, cls: 'pri' })}${btn('No', 'close')}</div>`);
app.rich = l => l.map(e => `<div class="ev"><b>${e.y}</b>${rich(app.G.world, e.t)}</div>`).join('') || '<p class="dim">Your story has yet to begin.</p>';
function mapSheet() {
  const G = app.G, w = G.world;
  let layer = 'biome';
  sheet(w.name[0].toUpperCase() + w.name.slice(1), () => `<canvas id="gmap" class="wmap"></canvas><div class="row scroll layers">${LAYERS.map(([k, n]) => btn(n, 'glayer', { k, cls: k === layer ? 'on' : '' })).join('')}</div><p class="dim">Your burrow is marked with a box. Pinch to zoom.</p>`, { back: 'more', tall: 1, after: () => { const m = mapSheet.m = new WorldMap($('#gmap'), w); m.ascii = V.ascii; m.layer = layer; m.sel = G.site.i; m.resize(); m.zoom = 3; m.centre(G.site.i); } });
  on({ glayer: d => { layer = d.k; mapSheet.m.layer = d.k; mapSheet.m.draw(); document.querySelectorAll('[data-a=glayer]').forEach(b => b.classList.toggle('on', b.dataset.k === d.k)); } });
}
on({
  cont: d => load(d.k), import: bringIn, begin: () => { hideSheet(); if (app.solo()) app.pace(1); else app.paused = false; tickHud(true); },
  delslot: d => ask('Delete this save?', 'The burrow will be gone for good.', 'delyes', d.k), delyes: async d => { await Store.dropSave(d.k); hideSheet(); Setup.title(); },
  menu, msave: () => save(), mexport: sendOut, mleave: async () => { await save(true); hideSheet(); Setup.title(); },
  mretire: () => ask('Retire this burrow?', 'You will not be able to play it again. It will live on in the history of the world.', 'rejoin', 0), mquit: () => ask('Abandon this burrow?', 'Everyone leaves and it falls to ruin. You cannot undo this.', 'rejoin', 1),
  rejoin: d => rejoin(d.k === '1'), legend: () => { legends(app.G.world, 'more'); }, openref: d => { legends(app.G.world, 'more'); fire({ dataset: { a: 'ref', k: d.k } }); },
});

// ---------- the back button of the phone ----------
// Back closes what is open. It leaves the page only from the title, so a stray swipe never ends a game.
function goBack() {
  if (sheetOpen()) { const b = document.querySelector('#sheet header [aria-label=Back]'); if (b) fire(b); else closeSheet(); return true; }
  if (V.tool) { setTool(null); return true; }
  if (app.G && !$('.warscr')) { fire({ dataset: {} }, app.link ? 'wmap' : 'menu'); return true; }
  const b = document.querySelector('#screen header [aria-label=Back]');
  if (b) fire(b);
  return !!b;
}
let guarded = false;
document.addEventListener('click', () => { if (!guarded) { guarded = true; window.history.pushState({ guard: 1 }, ''); } }, true);
addEventListener('popstate', () => { guarded = false; if (goBack()) { guarded = true; window.history.pushState({ guard: 1 }, ''); } else window.history.back(); });

Object.assign(Setup.setup, { app });
wearAll();
pullToClose($('#sheet'));
window.moldwarp = app;
size();
requestAnimationFrame(frame);
Setup.title();
if (app.invited()) fire({ dataset: {} }, 'online');
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
