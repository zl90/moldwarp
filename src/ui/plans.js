// Building whole castles and abbeys: the list of plans, the tool that sets one down, and the page of each great work.
import { W, H, L, BUILD } from '../data.js';
import { HANDS } from '../sim/jobs.js';
import { PLANS, firstSizes, draft } from '../sim/plans.js';
import { survey, levels, bill, inStore, progress, missing, shortOf, workOf, pending } from '../sim/works.js';
import { act } from './act.js';
import { $, esc, cap, btn, chips, meter, kv, sheet, on, redraw, hideSheet, toast, whenUp } from './dom.js';
import { app, V, num } from './state.js';
import { pic } from './icons.js';
import { ic } from './glyphs.js';

const G_ = () => app.G;
const STUFF = { stone: 'stones or blocks', wood: 'logs', blocks: 'blocks' };
export const stuffWord = mat => { if (!mat) return 'stones, blocks or logs'; return STUFF[mat] || `pieces of ${mat}`; };
const many = (n, w) => `${n} ${n === 1 ? w : `${w}s`}`;
const partName = t => BUILD[t].n.toLowerCase();
const partList = m => Object.entries(m).map(([t, n]) => many(n, partName(t))).join(', ');

// ---------- the list in the Build menu ----------
export function planList() {
  const G = G_(), l = G.works.filter(w => w.kind !== 'run' || !w.done);
  return `${l.length ? `<h3>Your building projects</h3>${l.map(workRow).join('')}<h3>Start a new one</h3>` : ''}<p>Place a whole building at once. Moles with the Building job build it floor by floor.</p>
  ${Object.entries(PLANS).map(([k, p]) => btn(`${pic(`k:${k}`, 'model')}<span class="grow"><b>${esc(p.n)}</b><small>${esc(p.d)}</small><small>Needs ${num(bill(draft(k, firstSizes(k))).any)} stones, blocks or logs</small></span>`, 'plan', { k, cls: 'li' })).join('')}
  <p class="dim">Cut your boulders into blocks first. One boulder builds only one tile. A stonecutter cuts it into four blocks, and they build four tiles.</p>`;
}
function workRow(w) {
  const p = progress(G_(), w);
  return btn(`${pic(`w:${w.id}:${p.n + p.fit}`, 'model')}<span class="grow"><b>${esc(w.name)}</b><small>${esc(stateOf(G_(), w, p))}</small></span>`, 'work', { k: w.id, cls: 'li' });
}
function stateOf(G, w, p) {
  if (w.done) return p.n < p.all ? `Damaged: ${many(p.all - p.n, 'tile')} missing` : 'Finished';
  const pct = `${Math.floor(p.n / Math.max(1, p.all) * 100)}% built`;
  if (w.paused) return `${pct}, paused`;
  if (w.up) return `The walls are done. ${many(p.fit, 'item')} still to add`;
  return w.stuck ? `${pct}, stuck` : pct;
}

// ---------- setting a plan down ----------
const sizes = t => ({ ...t.o, mat: t.mat });
const keep = (v, n, max) => Math.max(3, Math.min(max - 3 - n, v));
const corner = (P, cx, cy) => [keep(Math.round(cx - P.w / 2), P.w, W), keep(Math.round(cy - P.h / 2), P.h, H)];
function lay(t, cx, cy) { // cx, cy: the middle of the plan
  const G = G_(), P = draft(t.kind, sizes(t)), [x0, y0] = corner(P, cx, cy), s = survey(G, P, x0, y0);
  t.s = s; t.cx = x0 + P.w / 2; t.cy = y0 + P.h / 2;
  const floors = [];
  P.each((x, y, k, p) => { (floors[k] = floors[k] || []).push([x + x0, y + y0, P.fit.has(P.key(x, y, k)) ? 'fit' : p]); });
  for (const [i, p] of s.steps) if (p !== 'yard') (floors[((i / L) | 0) - s.z] = floors[((i / L) | 0) - s.z] || []).push([i % W, ((i / W) | 0) % H, 'ramp']);
  V.plan = { x0, y0, w: P.w, h: P.h, bad: s.bad, why: s.why, at: z => floors[z - s.z] || floors[0] };
  return !s.why;
}
function find(t) { // the nearest place with room, from the middle of the view outwards
  const x = V.x + V.w / V.ts / 2, y = V.y + V.h / V.ts * .42;
  if (lay(t, x, y)) return true;
  const G = G_(), P = draft(t.kind, sizes(t)), high = levels(G), tried = new Set();
  for (let r = 2; r < 80; r += 2) for (let a = -r; a <= r; a += 2) for (const [dx, dy] of [[a, -r], [a, r], [-r, a], [r, a]]) if (x + dx > 0 && y + dy > 0 && x + dx < W && y + dy < H) {
    const [a, b] = corner(P, x + dx, y + dy), key = a + b * W;
    if (tried.has(key)) continue;
    tried.add(key);
    if (!survey(G, P, a, b, high).why) return lay(t, x + dx, y + dy);
  }
  lay(t, x, y);
  return false;
}
const show = t => app.goto(Math.floor(t.cx) + Math.floor(t.cy) * W + t.s.z * L);
function start(k) {
  const t = { k: 'plan', kind: k, o: firstSizes(k), mat: k === 'house' ? null : 'stone', css: V.css };
  t.done = () => { V.plan = null; if (!t.built) app.zoom(t.css); };
  app.setTool(t);
  const P = draft(k, t.o);
  app.zoom(Math.min(V.css, Math.max(10, V.w / V.ts * V.css / (P.w + 4))));
  if (!find(t)) toast('There is no room for it here. Try a smaller size, or move the map.');
  show(t);
  app.look();
}
const step = (t, k, r, n) => `<span class="lab">${n}</span>${btn(ic('minus'), 'psize', { k, v: -1, aria: `${n}, less`, off: t.o[k] <= r[0] })}<b class="n">${t.o[k]}</b>${btn(ic('plus'), 'psize', { k, v: 1, aria: `${n}, more`, off: t.o[k] >= r[1] })}`;
export function planPanel(t, matWord) {
  const p = PLANS[t.kind], P = draft(t.kind, sizes(t)), b = bill(P), have = inStore(G_(), t.mat), why = t.s && t.s.why;
  return `<div class="planned">${pic(`k:${t.kind}:${[t.o.a, t.o.b, t.o.f, t.o.turn, t.o.pave].join()}`, 'model')}<p class="hint"><b>${esc(p.n)}</b> Needs ${num(b.any)} ${esc(stuffWord(t.mat))}. You have ${num(have)}. <span class="${why ? 'ill' : 'good'}">${why ? esc(why) : 'It fits here.'}</span></p></div>
  <div class="row scroll steps">${p.a ? step(t, 'a', [p.a[1], p.a[2]], p.a[0]) : ''}${p.b ? step(t, 'b', [p.b[1], p.b[2]], p.b[0]) : ''}${p.f ? step(t, 'f', p.f, p.fn ? `Floors (${p.fn.toLowerCase()})` : 'Floors') : ''}</div>
  <div class="row gap">${btn('Turn', 'pturn')}${btn('Find a spot', 'pfind')}${btn(esc(matWord(t.mat)), 'tmat')}${btn(t.o.pave ? 'Floor: yes' : 'Floor: no', 'ppave', { cls: t.o.pave ? 'on' : '' })}</div>
  <div class="row gap">${btn(`${ic('left')} Back`, 'plans')}<span class="grow"></span>${btn('Cancel', 'tdone')}${btn('Build here', 'pbuild', { cls: 'pri', off: !!why })}</div>`;
}
// One finger moves the plan. A drag that starts on it keeps hold of the same spot, and a tap brings the middle there.
export function planDrag(t, a, b) {
  if (t.from !== a) { const p = V.plan; t.from = a; t.grab = p && a.x >= p.x0 && a.y >= p.y0 && a.x < p.x0 + p.w && a.y < p.y0 + p.h ? [t.cx - a.x, t.cy - a.y] : null; t.moved = false; }
  if (a.x !== b.x || a.y !== b.y) t.moved = true;
  if (t.moved || !t.grab) { const [gx, gy] = t.grab || [.5, .5]; lay(t, b.x + gx, b.y + gy); }
}
export function planDrop(t, a, b) {
  if (!t.moved) lay(t, b.x + .5, b.y + .5);
  t.from = null;
  V.z = t.s.z;
  app.look();
}

// ---------- the same part on many tiles ----------
export const RUNS = new Set(['wall', 'support', 'slit', 'stair', 'battlement']);
export const runRow = t => (RUNS.has(t.type) ? `${t.type === 'battlement' ? '' : `<span class="lab">Height</span>${btn(ic('minus'), 'thigh', { k: -1, aria: 'Lower', off: (t.high || 1) < 2 })}<b class="n">${t.high || 1}</b>${btn(ic('plus'), 'thigh', { k: 1, aria: 'Higher', off: t.high > 7 })}`}${t.type === 'stair' ? '' : btn(t.ring ? 'Shape: outline' : 'Shape: filled', 'tring', { cls: t.ring ? 'on' : '' })}` : '');
export function layRun(t, r) {
  const high = t.high || 1;
  act('run', { type: t.type, r, z: V.z, high, ring: t.ring ? 1 : 0, mat: t.mat }, o => {
    if (o.why) toast(o.why); else if (high > 1) toast(`${BUILD[t.type].n} planned, ${high} levels high. The builders start at the bottom.`);
  });
}

// ---------- one great work ----------
function workSheet(id) {
  const w = workOf(G_(), id);
  if (!w) { toast('This building is finished.'); return; }
  sheet(cap(w.name), () => { const q = workOf(G_(), id); return q ? workBody(G_(), q) : '<p>This building is finished.</p>'; }, { live: 1, tall: 1, back: 'plans' });
}
function workBody(G, w) {
  const p = progress(G, w), broken = w.done && p.n < p.all, run = w.kind === 'run', need = missing(G, w), lack = w.done ? [] : shortOf(G, w), left = p.all - p.n, have = inStore(G, w.mat);
  const level = Math.max(1, Math.min(w.size[5], Math.floor(w.stage / 8)));
  let h = `${pic(`w:${w.id}:${p.n + p.fit}`, 'big model')}${meter(p.n / Math.max(1, p.all) * 100, 'var(--gold)')}<p><b>${esc(stateOf(G, w, p))}.</b> ${num(p.n)} of ${num(p.all)} tiles are built.</p>`;
  if (!w.done && !w.up) h += kv([['Now building', w.stage < 8 ? 'the ground' : `level ${level} of ${w.size[5]}`], ['Material', esc(stuffWord(w.mat))], ['You have', num(have), have < Math.min(20, left) ? 'ill' : '']]);
  if (w.block && !w.done && !w.paused) h += `<h3>What is wrong</h3><p>${esc(cap(w.block.why.replace(/\.$/, '')))}.</p><div class="row wrap">${btn('Show on map', 'goto', { k: w.block.i })}${btn('Skip this tile', 'wskip', { k: w.id, i: w.block.i })}</div>`;
  if (!w.done && !w.paused && !w.up && left > have) h += `<h3>Materials</h3><p>It still needs ${num(left)}, and you have ${num(have)}. ${w.mat === 'wood' ? 'Chop more trees.' : 'Dig more stone, and cut it into blocks. One boulder makes four.'}</p>${w.mat === 'wood' ? '' : btn('Order blocks', 'worder', { k: w.id, t: 'block', n: Math.min(200, left - have) })}`;
  if (Object.keys(need).length && !w.done) h += `<h3>Still to add</h3><p>${esc(cap(partList(need)))}.</p>${lack.length ? `<p class="dim">You still need these goods: ${esc(lack.map(([k, n]) => `${KIND[k] || k} (${n})`).join(', '))}.</p><div class="row wrap">${lack.map(([k, n]) => btn(`Order ${esc(KIND[k] || k)}`, 'worder', { k: w.id, t: k, n })).join('')}</div>` : ''}`;
  if (broken) h += `<p class="ill">${many(left, 'tile')} ${left === 1 ? 'is' : 'are'} missing.</p>${btn('Repair', 'wmend', { k: w.id, cls: 'pri' })}`;
  if (!w.done) h += `<h3>How many moles build</h3>${chips(HANDS.map(([n], k) => [k, n]), 'whands', w.hands ?? 1, { w: w.id })}<p class="dim">Fewer moles build when food or drink runs short.</p>`;
  if (!run) h += `<h3>Name</h3><div class="row"><input class="grow" id="wname" maxlength="40" value="${esc(w.name)}" data-change="wname" data-k="${w.id}" aria-label="Name"></div>`;
  h += `<div class="row wrap gap">${btn('Show on map', 'goto', { k: w.at })}${w.done ? '' : btn(w.paused ? 'Continue' : 'Pause', 'whold', { k: w.id, cls: w.paused ? 'pri' : '' })}${w.done ? '' : btn('Stop for good', 'wstop', { k: w.id, cls: 'bad' })}</div>`;
  return h;
}
const KIND = { glass: 'glass', cloth: 'cloth', gear: 'cogs', door: 'doors', bed: 'beds', chest: 'chests', cabinet: 'cabinets', table: 'tables', chair: 'stools', altar: 'altars', statue: 'statues', bell: 'a great bell', lantern: 'lanterns', metal: 'metal bars', log: 'logs' };
export const workLink = b => { const w = b.wk && workOf(G_(), b.wk); return w ? btn(`Part of ${esc(w.name)}`, 'work', { k: w.id }) : ''; };
export function plannedHere(G, i) { // the page of a tile tells which plan wants it
  const l = pending(G, i);
  if (!l) return '';
  const [w, c] = l;
  return `<h3>Planned</h3><p>${esc(cap(BUILD[c[1]] ? partName(c[1]) : 'clear ground'))}, part of ${esc(w.name)}.</p><div class="row wrap">${btn('Show the whole plan', 'work', { k: w.id })}${btn('Skip this tile', 'wskip', { k: w.id, i })}</div>`;
}
const T_ = fn => d => { const t = V.tool; if (t && t.k === 'plan') { fn(t, d); lay(t, t.cx, t.cy); app.look(); } };
on({
  plan: d => start(d.k),
  psize: T_((t, d) => { const p = PLANS[t.kind], r = d.k === 'f' ? [...p.f.slice(0, 2), 1] : p[d.k].slice(1, 4); t.o[d.k] = Math.max(r[0], Math.min(r[1], t.o[d.k] + d.v * r[2])); }),
  pturn: T_(t => { t.o.turn = (t.o.turn + 1) % 4; }), ppave: T_(t => { t.o.pave = t.o.pave ? 0 : 1; }),
  pfind: () => { const t = V.tool; if (!find(t)) toast('There is no room for it on this map. Choose a smaller size.'); show(t); app.look(); },
  pbuild: () => {
    const t = V.tool;
    act('work', { plan: t.kind, o: sizes(t), x0: t.s.x0, y0: t.s.y0 }, r => {
      if (V.tool === t && r.why) { lay(t, t.cx, t.cy); app.look(); }
      if (r.why) { toast(r.why); return; }
      t.built = 1;
      if (V.tool === t) app.setTool(null);
      toast('Your moles will build it now. Tap Build, then Plans, to see how far they are.');
    });
  },
  thigh: d => { V.tool.high = Math.max(1, Math.min(8, (V.tool.high || 1) + +d.k)); app.look(); }, tring: () => { V.tool.ring = V.tool.ring ? 0 : 1; app.look(); },
  work: d => workSheet(d.k), whold: d => act('whold', { k: +d.k }), wskip: d => act('wskip', { i: +d.i }), wmend: d => act('wmend', { k: +d.k }),
  whands: d => act('whands', { k: +d.w, n: +d.k }),
  worder: d => act('worder', { t: d.t, n: +d.n }, r => { toast(r.shop ? `Ordered at the ${BUILD[r.shop].n.toLowerCase()}.` : r.why); redraw(); }),
  wname: (d, el) => { if (el.value && el.value.trim()) act('wname', { k: +d.k, n: el.value.trim() }, () => whenUp('work', () => { if ($('#sheet #wname')) workSheet(+d.k); })); },
  wstop: d => { const w = workOf(G_(), d.k); if (w) sheet('Stop building it?', () => `<p>${esc(w.name)} will stay as it is now. Nobody will finish it, and you cannot start it again.</p><div class="row gap">${btn('Yes, stop', 'wdrop', { k: w.id, cls: 'bad' })}${btn('Keep building', 'work', { k: w.id })}</div>`, { back: 'work', backData: { k: w.id } }); },
  wdrop: d => { hideSheet(); act('wdrop', { k: +d.k }); },
});
