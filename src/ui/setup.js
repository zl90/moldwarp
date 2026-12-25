// Title screen, world creation, watching history unfold, and choosing where to settle.
import { genTerrain, DEFAULTS } from '../world/terrain.js';
import { startHistory, stepYear, ageName } from '../world/history.js';
import { siteInfo, findSites } from '../world/site.js';
import { SIZES, useWorld } from '../world/dims.js';
import { BIOMES } from '../data/biomes.js';
import { hashStr } from '../rng.js';
import { $, esc, cap, btn, chips, kv, on, hideSheet, sheet, toast } from './dom.js';
import { ROCKS, MARK } from '../world/lands.js';
import { WorldMap, LAYERS, keyOf } from './worldmap.js';
import { legends, rich, hooks, setLegendWorld } from './legends.js';
import { ic } from './glyphs.js';
import { pic, paintAll } from './icons.js';
import { playScene } from './scene.js';
import * as Store from '../store.js';

export const setup = { world: null, site: null, app: null, map: null };
const view = { layer: 'biome' };
let run = 0;
const screen = h => { $('#screen').innerHTML = h; };
export const clearScreen = () => screen('');

// ---------- title ----------
export async function title() {
  setup.app.leaveGame();
  screen(`<div class="full title"><canvas id="scene"></canvas><div class="name"><h1>Moldwarp</h1><p>Dig a burrow. Mind the damp. Do not wake what sleeps below.</p></div><div class="btns"></div></div>`);
  playScene($('#scene'));
  const [slots, w] = await Promise.all([Store.listSaves(), Store.get('world').catch(() => null)]);
  const b = document.querySelector('.title .btns');
  if (!b) return;
  const last = slots[0];
  b.innerHTML = [
    last ? btn(`Continue ${esc(last.name)}<small>${esc(last.sub)}</small>`, 'cont', { k: last.id, cls: 'pri full-w' }) : '',
    btn('Create a new world', 'new', { cls: last ? 'full-w' : 'pri full-w' }),
    w ? btn(`Return to ${esc(w.name)}`, 'oldworld', { cls: 'full-w' }) : '',
    slots.length > 1 ? btn('Other saves', 'slots', { cls: 'full-w' }) : '',
    btn('The shared war<small>One world map, with other players or on this device</small>', 'online', { cls: 'full-w' }),
    btn('Import a save', 'import'), btn('How to play', 'thelp'),
  ].join('');
}
async function slotsScreen() {
  const s = await Store.listSaves();
  screen(`<div class="full"><header>${btn(ic('left'), 'title', { aria: 'Back' })}<h2>Saves</h2></header><div class="body">${s.map(q => `<div class="li">${btn(`<span class="grow"><b>${esc(q.name)}</b><small>${esc(q.sub)}</small></span>`, 'cont', { k: q.id, cls: 'grow li' })}${btn(ic('close'), 'delslot', { k: q.id, cls: 'bad', aria: 'Delete save' })}</div>`).join('') || '<p class="dim">No saves.</p>'}</div></div>`);
}

// ---------- world creation ----------
const YEARS = [[50, '50'], [125, '125'], [250, '250'], [500, '500'], [1000, '1000']];
const THREE = {
  sea: ['Sea', ['Low', 'Middling', 'High']], relief: ['Mountains', ['Few', 'Some', 'Many']], rain: ['Rainfall', ['Dry', 'Middling', 'Wet']], warmth: ['Climate', ['Cold', 'Mild', 'Warm']],
  wild: ['Wildness', ['Tame', 'Ordinary', 'Savage']], minerals: ['Metals', ['Scarce', 'Fair', 'Plenty']], civs: ['Peoples', ['Few', 'Several', 'Many']], beasts: ['Beasts', ['Few', 'Several', 'Many']], secrets: ['Dark secrets', ['None', 'Some', 'Many']],
};
let P = { ...DEFAULTS };
let seedText = '';
const newSeed = () => Math.random().toString(36).slice(2, 9);
function newWorld() {
  if (!seedText) seedText = newSeed();
  screen(`<div class="full"><header>${btn(ic('left'), 'title', { aria: 'Back' })}<h2>Create a world</h2></header><div class="body">
    <p class="dim">Plates of rock drift and collide. Rain and rivers wear the land down. Then peoples settle it, and quarrel, year by year.</p>
    <h3>Seed</h3><div class="row"><input id="seed" class="grow" value="${esc(seedText)}" autocomplete="off" aria-label="World seed">${btn(ic('dice'), 'reseed', { aria: 'New seed' })}</div>
    <h3>Size</h3>${chips(Object.entries(SIZES).map(([k, s]) => [k, `${s.n}<small>${s.w}×${s.h}</small>`]), 'wp', P.size, { p: 'size' })}
    <h3>Years of history</h3><div class="chips">${YEARS.map(([y, n]) => btn(n, 'wp', { p: 'years', k: y, cls: P.years === y ? 'on' : '' })).join('')}</div>
    ${Object.entries(THREE).map(([p, [n, o]]) => `<div class="opt"><span>${n}</span><div class="seg">${o.map((t, k) => btn(t, 'wp', { p, k, cls: P[p] === k ? 'on' : '' })).join('')}</div></div>`).join('')}
    ${btn('Begin', 'gen', { cls: 'pri wide' })}</div></div>`);
}
const keepSeed = () => { const s = $('#seed'); if (s) seedText = s.value; };

function mapFrame(head, below) {
  screen(`<div class="full mapscr"><header>${head}</header><canvas id="wmap" class="wmap"></canvas><div class="row scroll layers">${LAYERS.map(([k, n]) => btn(n, 'layer', { k, cls: view.layer === k ? 'on' : '' })).join('')}${btn('ASCII', 'wascii', { cls: setup.app.V.ascii ? 'on' : '' })}</div><div id="lkey" class="legend"></div><div class="body" id="below">${below}</div></div>`);
  const m = setup.map = new WorldMap($('#wmap'), setup.world);
  m.layer = view.layer; m.ascii = setup.app.V.ascii;
  m.resize();
  paintKey();
  return m;
}
const paintKey = () => { const k = keyOf(setup.world, view.layer), e = $('#lkey'); e.innerHTML = k.map(([c, n]) => `<span><i style="background:${c}"></i>${esc(cap(n))}</span>`).join(''); e.hidden = !k.length; };
function generate() {
  keepSeed();
  const seed = hashStr(seedText || 'mole') % 1e9, years = +P.years, id = ++run;
  screen(`<div class="full wait">${pic('f:mole')}<h1>Raising the land…</h1></div>`);
  paintAll($('#screen'));
  setTimeout(() => {
    const w = setup.world = genTerrain(seed, P);
    startHistory(w, years);
    setup.site = null;
    mapFrame(`<h2>${esc(cap(w.name))}</h2><b id="gy" class="gold"></b>${btn('Stop here', 'stopgen')}`, '<div id="gev"></div>');
    let shown = 0;
    const go = () => {
      if (id !== run) return;
      const t0 = performance.now();
      while (w.year < years && performance.now() - t0 < 26) stepYear(w);
      const y = $('#gy');
      if (!y) return;
      y.textContent = `Year ${w.year}`;
      const news = w.events.slice(shown).filter(e => e.big).slice(-2);
      shown = w.events.length;
      const log = $('#gev');
      if (news.length) log.innerHTML = news.reverse().map(e => `<div class="ev"><b>${e.y}</b>${rich(w, e.t)}</div>`).join('') + log.innerHTML.slice(0, 5000);
      setup.map.draw();
      if (w.year < years) setTimeout(go, 34); else finish();
    };
    setTimeout(go, 300);
  }, 30);
}
function finish() {
  Store.set('world', setup.world).catch(e => toast(`Could not save the world: ${e.message}`, 2));
  mapScreen();
}

// ---------- choosing a site ----------
const WANTS = [['river', 'River'], ['water', 'Water'], ['metal', 'Rich metals'], ['safe', 'Low danger'], ['danger', 'High danger'], ['warm', 'Warm'], ['volcano', 'Fire-mountain'], ['sand', 'Sand'], ['clay', 'Clay']];
const want = {};
export function mapScreen() {
  const w = setup.world;
  setup.app.leaveGame();
  useWorld(w); hideSheet(); setLegendWorld(w);
  hooks.showOnMap = i => { hideSheet(); if (setup.map && $('#wmap')) { pickSite(i % w.ww, (i / w.ww) | 0); setup.map.zoom = Math.max(3, setup.map.zoom); setup.map.centre(i); } };
  const m = mapFrame(`${btn(ic('left'), 'title', { aria: 'Back' })}<h2>${esc(cap(w.name))}</h2>${btn('Find', 'finder')}${btn('Legends', 'wleg')}`, intro());
  m.onPick = pickSite;
  if (setup.site) pickSite(setup.site.x, setup.site.y);
}
const intro = () => {
  const w = setup.world, S = w.sites.filter(s => s.pop > 0);
  return `<p>Year ${w.year}, ${ageName(w)}. ${S.length} settlements, ${S.reduce((a, s) => a + s.pop, 0).toLocaleString('en')} souls.</p><p><b>Tap the map to choose where seven moles will dig.</b> Pinch to zoom.</p>`;
};
const an = n => `${/^[aeiou]/.test(n) ? 'an' : 'a'} ${n}`;
const far = d => { if (d < 5) return 'very near'; if (d < 12) return 'near'; return d < 25 ? 'some way off' : 'far away'; };
const warmWord = t => { if (t < .25) return 'freezing'; if (t < .4) return 'cold'; return t < .65 ? 'mild' : 'hot'; };
const soilWord = s => { if (s > 3) return 'deep'; return s > 2 ? 'good' : 'thin'; };
const waterWord = s => { if (s.river === 2) return 'a great river'; if (s.river) return 'a river'; return s.brook ? 'a brook' : 'a small spring'; };
const DANGER = { High: 'ill', Low: 'good', Moderate: '' };
const says = l => l.filter(Boolean).map(([k, v, c]) => [k, cap(v), c]);
function pickSite(x, y) {
  const w = setup.world, s = setup.site = siteInfo(w, x, y);
  setup.map.sel = s.i; setup.map.draw();
  const go = s.ok ? btn('Settle here', 'pick', { cls: 'pri wide' }) : '<p class="dim">Moles cannot settle here. Try open land.</p>';
  $('#below').innerHTML = `${go}<h3>${esc(cap(s.region))}</h3>${factsOf(w, s)}`;
  $('#below').scrollTop = 0;
}
export function factsOf(w, s) { // what a settler would like to know about a square
  const B = BIOMES[s.biome], near = o => (o ? `${rich(w, `{c${o.civ}}`)}, ${far(o.d)}` : 'none left'), extra = [s.volcano && 'fire-mountain', s.clay && 'clay', s.sand && 'sand', s.aquifer && 'wet stone', s.marble && 'marble', s.hills && 'hills'].filter(Boolean);
  const trade = s.traders.filter(t => t.d < 40).sort((a, b) => a.d - b.d).slice(0, 3).map(near).join('; ');
  return kv(says([
    ['Land', `${B.n}, ${warmWord(s.temp)}`], ['Mood', `${s.mood}`, s.align === 'blight' ? 'ill' : ''],
    s.taken !== undefined && ['Here stands', rich(w, `{s${s.taken}}`)],
    s.ok && ['Water', waterWord(s)], s.ok && ['Soil', soilWord(s.soil)], s.ok && s.rock && ['Rock', `${ROCKS[s.rock].n.toLowerCase()}, ${ROCKS[s.rock].d}`], s.mark !== null && ['Landmark', `${rich(w, `{l${s.mark}}`)}, ${an(MARK[w.marks[s.mark].k])}`], s.ok && ['Metals', s.metal.toLowerCase()], s.ok && ['Also', extra.join(', ') || 'nothing unusual'],
    s.ok && ['Danger', s.danger.toLowerCase(), DANGER[s.danger]], s.ok && ['Raiders', near(s.foe)], s.ok && ['Kin', near(s.home)], s.ok && ['Traders', trade || 'none in reach'],
    s.beast !== null && s.beastD < 15 && ['Beast', `${rich(w, `{b${s.beast}}`)}, ${far(s.beastD)}`, 'ill'], s.spire && ['Spire', `${rich(w, `{s${s.spire.id}}`)}, ${far(s.spire.d)}`, 'ill'],
  ]));
}
function finder() {
  sheet('Find a site', () => `<p class="dim">Choose what the land must have. Matches glow on the map.</p><div class="chips">${WANTS.map(([k, n]) => btn(n, 'want', { k, cls: want[k] ? 'on' : '' })).join('')}</div><p>${setup.map.hits ? `${setup.map.hits.length} places match.` : ''}</p>${btn('Search', 'search', { cls: 'pri' })} ${btn('Clear', 'clearfind')}`, {});
}
on({
  title, new: newWorld, slots: slotsScreen, reseed: () => { seedText = newSeed(); newWorld(); },
  wp: d => { keepSeed(); P = { ...P, [d.p]: d.p === 'size' ? d.k : +d.k }; const y = $('.full .body').scrollTop; newWorld(); $('.full .body').scrollTop = y; },
  gen: generate, stopgen: () => { run++; finish(); },
  oldworld: () => Store.get('world').then(w => { setup.world = w; setup.site = null; mapScreen(); }),
  layer: d => { view.layer = d.k; setup.map.layer = d.k; setup.map.draw(); paintKey(); document.querySelectorAll('[data-a=layer]').forEach(b => b.classList.toggle('on', b.dataset.k === d.k)); },
  wascii: (d, el) => { const V = setup.app.V; V.ascii = !V.ascii; setup.map.ascii = V.ascii; el.classList.toggle('on', V.ascii); setup.map.draw(); setup.app.savePrefs(); },
  wleg: () => legends(setup.world), finder,
  want: d => { want[d.k] = !want[d.k]; finder(); },
  search: () => { setup.map.hits = findSites(setup.world, want); setup.map.draw(); finder(); if (setup.map.hits.length) hideSheet(); toast(`${setup.map.hits.length} places match.`); },
  clearfind: () => { for (const k in want) want[k] = false; setup.map.hits = null; setup.map.draw(); finder(); },
  mapback: () => { if (setup.app.link) setup.app.warMap(); else mapScreen(); },
});
