// Opens every screen it can reach at many screen sizes, and looks for layout faults: controls off the screen,
// covered or too small, text that is cut off or spills out, sideways scrolling, overlaps, and broken words.
// Needs `npm run pages` in another terminal and Chrome on the machine.
//   node scripts/ui-audit.cjs [address] [folder for screenshots] [name of one size, or all] [war, for only the shared war]
const { chromium } = require('playwright');
const { mkdirSync, appendFileSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { pathToFileURL } = require('node:url');

const URL_ = process.argv[2] || 'http://localhost:8080/';
const OUT = process.argv[3] || join(tmpdir(), 'moldwarp-audit');
const ONLY = process.argv[4] === 'all' ? '' : process.argv[4], WAR = process.argv[5] === 'war';
const SIZES = {
  tiny: [320, 568], small: [360, 640], phone: [412, 839], tall: [360, 800], wide: [740, 360], wider: [915, 412], tablet: [768, 1024], desk: [1366, 768], big: [412, 839, 1.3], dark: [412, 839, 0, 'alder'],
};
mkdirSync(OUT, { recursive: true });

// Runs inside the page. Returns a list of [kind of fault, element, detail].
function look() {
  const W = innerWidth, H = innerHeight, bad = [];
  const say = (k, e, d = '') => { const s = e && e.dataset ? `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.dataset.a ? `[${e.dataset.a}${e.dataset.k ? `:${e.dataset.k}` : ''}]` : ''}${e.className && typeof e.className === 'string' ? `.${e.className.trim().replace(/ +/g, '.')}` : ''} "${(e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40)}"` : ''; bad.push([k, s, d]); };
  const shown = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
  const slides = e => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && !p.matches('.body')) return p; return null; };
  const top = document.querySelector('#sheet:not([hidden])') || (document.querySelector('#screen').children.length ? document.querySelector('#screen') : document.querySelector('#hud'));
  if (document.documentElement.scrollWidth > W + 1) say('page wider than the screen', document.body, document.documentElement.scrollWidth);
  for (const b of top.querySelectorAll('.body, header, #below')) if (b.scrollWidth > b.clientWidth + 1 && shown(b)) {
    const wide = [...b.querySelectorAll('*')].filter(e => shown(e) && !slides(e) && e.getBoundingClientRect().right > b.getBoundingClientRect().right + 1).slice(-1)[0];
    say('scrolls sideways', b, `${b.scrollWidth}>${b.clientWidth}${wide ? `, from ${wide.tagName}.${wide.className} "${(wide.textContent || '').slice(0, 40)}"` : ''}`);
  }
  if (top.id === 'sheet') { const r = top.getBoundingClientRect(), b = top.querySelector('.body').getBoundingClientRect(); if (r.top < -1 || r.bottom > H + 1) say('sheet off the screen', top, `${r.top | 0}-${r.bottom | 0}`); if (b.height < 110 && top.querySelector('.body').scrollHeight > b.height + 4) say('little room to read', top, `${b.height | 0}px`); }
  const below = document.querySelector('#below');
  if (below && top.id === 'screen' && below.clientHeight < 130) say('little room to read', below, `${below.clientHeight}px`);
  // text that is cut off, or that spills out of its box
  for (const e of top.querySelectorAll('button, h2, b, small, span, p, em, .nm, .st, td, th')) {
    if (!shown(e)) continue;
    const c = getComputedStyle(e), r = e.getBoundingClientRect();
    if (/hidden|clip/.test(c.overflowX) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth) say('text cut off', e, `${e.scrollWidth}>${e.clientWidth}`);
    if (e.tagName === 'BUTTON') {
      const g = document.createRange(); g.selectNodeContents(e);
      const t = g.getBoundingClientRect();
      if (t.width && (t.left < r.left - 1 || t.right > r.right + 1 || t.top < r.top - 1 || t.bottom > r.bottom + 1)) say('words spill out of the button', e, `${t.width | 0}x${t.height | 0} in ${r.width | 0}x${r.height | 0}`);
    }
    if (!slides(e) && (r.left < -1 || r.right > W + 1)) say('off the side', e, `${r.left | 0}-${r.right | 0}`);
  }
  const info = document.querySelector('#top .info');
  if (info && top.id === 'hud') for (const e of info.querySelectorAll('.st span, .nm span')) if (shown(e) && e.getBoundingClientRect().right > info.getBoundingClientRect().right + 1) say('status runs under the buttons', e);
  // every control must be large enough and must take the tap itself
  const ctl = [...top.querySelectorAll('button, input, select, .tap, [data-a]:not(a)')].filter(e => shown(e) && !e.disabled), boxes = [];
  for (const e of ctl) {
    if (e.type === 'range') continue;
    const s = slides(e), was = s && s.scrollLeft;
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (r.width < 30 || r.height < 30) say('small control', e, `${r.width | 0}x${r.height | 0}`);
    if (x < 0 || y < 0 || x >= W || y >= H) { say('out of reach', e, `${x | 0},${y | 0}`); continue; }
    const hit = document.elementFromPoint(x, y);
    if (hit && hit.closest('.foot') && !e.closest('.foot')) continue; // the last button of a long page stays in view, and the list slides under it
    if (!hit || (!e.contains(hit) && !hit.contains(e))) say('covered', e, hit ? `by ${hit.tagName}#${hit.id}.${hit.className} "${(hit.textContent || '').slice(0, 30)}"` : '');
    if (s) s.scrollLeft = was;
  }
  for (const b of top.querySelectorAll('.body')) b.scrollTop = 0;
  for (const e of ctl) { // only the part that shows inside a scrolling list counts
    const r = e.getBoundingClientRect(), f = e.closest('.body, .tabs, .scroll, #peers'), c = f ? f.getBoundingClientRect() : { left: 0, top: 0, right: W, bottom: H };
    boxes.push([e, { left: Math.max(r.left, c.left), right: Math.min(r.right, c.right), top: Math.max(r.top, c.top), bottom: Math.min(r.bottom, c.bottom) }]);
  }
  for (let i = 0; i < boxes.length && i < 400; i++) for (let k = i + 1; k < boxes.length && k < i + 60; k++) {
    const [a, p] = boxes[i], [b, q] = boxes[k], w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (w > 2 && h > 2 && !a.contains(b) && !b.contains(a) && !a.closest('.foot') && !b.closest('.foot') && !a.closest('.deal') && !b.closest('.deal')) say('overlap', a, `with ${b.dataset.a} "${(b.textContent || '').slice(0, 20)}"`);
  }
  // broken words, and words that are hard to read
  const words = top.innerText || '';
  for (const m of words.matchAll(/.{0,40}(undefined|NaN|\bnull\b|\[object|\{[a-z]\d*\}|Infinity|\b[Aa] [aeio][a-z]{2}|\b[Aa]n [bcdfgjklmnpqrstvwz][a-z]|\b(the the|a a|of of|is is)\b| ,| \.(?!\d)|,,|\.\.(?!\.)|\b1 (days|levels|souls|children|battles|leagues|places|kills|victims|settlements|towns)\b).{0,30}/g)) say('odd words', null, m[0]);
  const rgb = s => (s.match(/[\d.]+/g) || [0, 0, 0, 0]).map(Number), lum = c => { const f = v => { const q = v / 255; return q <= .03928 ? q / 12.92 : ((q + .055) / 1.055) ** 2.4; }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  for (const e of top.querySelectorAll('button, small, span, p, b, em, h3, a')) {
    if (!shown(e) || e.disabled || ![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue;
    let p = e, bg = [28, 22, 19];
    for (; p; p = p.parentElement) { const q = rgb(getComputedStyle(p).backgroundColor); if (q.length < 4 || q[3] > .7) { bg = q; break; } }
    const a = lum(rgb(getComputedStyle(e).color)), b = lum(bg), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    if (k < 3.6) say('faint words', e, k.toFixed(1));
  }
  return bad;
}

// The way in: no directory, the sign-in page, and a list of servers with every kind of trouble in it.
async function wayIn({ p, tap, check }, L) {
  const url = `${URL_}?dir=${encodeURIComponent(L.url)}`, long = 'The Far Hills of Underbramblewickhollow', row = (id, o = {}) => ({ id, name: long, about: 'Every burrow for itself. Players can fight each other, found guilds, lay sieges and speak averyveryverylongwordthatnobodycanbreak.', version: L.version, pvp: true, online: 100, cap: 100, burrows: 98, address: `:${L.ports[0]}`, up: 1, full: 0, other: 0, mine: '', ...o });
  await p.route('**/dir', r => r.abort()); await tap('[data-a=online]'); await p.waitForSelector('#daddr'); await check('no directory'); await p.unroute('**/dir');
  await p.goto(url); await p.waitForSelector('[data-a=online]'); await tap('[data-a=online]'); await p.waitForSelector('#sname'); await check('sign in');
  await p.fill('#sname', `Audit ${++people}`); await p.fill('#spass', 'a long password'); await tap('[data-a=r_make]'); await p.waitForSelector('[data-a=r_join]'); await p.waitForTimeout(300); await check('servers');
  await p.route('**/dir/servers', r => r.fulfill({ json: { name: 'Somebody Longname', version: L.version, official: [row('a', { mine: 'Great Underbramblewickhollow' }), row('b', { full: 1 }), row('c', { up: 0 }), row('d', { version: '9.9.9' }), { name: 'Offline server', up: 0, address: ':1' }], near: [row('e', { other: 1 }), row('f', { pvp: false, online: 0, burrows: 1, address: 'http://localhost:1' }), ...[...'ghijklm'].map(k => row(k))] } }));
  await tap('[data-a=title]'); await tap('[data-a=online]'); await p.waitForFunction(() => document.querySelectorAll('[data-a=r_join]').length > 9); await p.waitForTimeout(400); await check('servers in trouble'); await p.unroute('**/dir/servers');
  await tap('[data-a=title]'); await tap('[data-a=online]'); await p.waitForFunction(() => document.querySelectorAll('[data-a=r_join]').length === 1); await tap('[data-a=r_join]'); await p.waitForSelector('.warscr'); await check('a real server');
  await p.goto(url); await p.waitForSelector('[data-a=r_last]'); await check('title, with a way back');
  await p.route('**/dir', r => r.fulfill({ json: { moldwarp: 1, kind: 'directory', version: '9.9.9', key: 'k', lan: 1, page: '' } })); await tap('[data-a=online]'); await p.waitForSelector('[data-a=r_reload]'); await check('a newer directory'); await p.unroute('**/dir');
  await p.goto(url); await p.waitForSelector('[data-a=online]'); await tap('[data-a=online]'); await p.waitForSelector('[data-a=r_out]'); await tap('[data-a=r_out]'); await p.waitForSelector('#sname');
}
let people = 0;
// The shared war: the door, the war map with every panel, a battle, and a siege, on one realm inside the page.
async function warScreens({ p, tap, check }) {
  const until = (fn, ms = 60000) => p.waitForFunction(fn, null, { timeout: ms, polling: 60 }), run = fn => p.evaluate(fn);
  await p.reload(); await p.waitForSelector('[data-a=online]'); await run(async () => (await import('./test/page.js')).realmHere());
  await until(() => document.querySelector('.warscr'), 120000); await check('war map, no burrow');
  await tap('[data-a=r_spot]'); await check('war place'); await tap('[data-a=r_settle]'); await check('war prepare');
  for (const k of ['crew', 'goods', 'beasts', 'kit']) { await tap(`[data-a=ptab][data-k=${k}]`); await check(`prepare ${k}`); }
  await tap('[data-a=pmole]'); await check('settler'); await tap('#sheet [data-a=close]'); await tap('[data-a=embark]');
  await until(() => document.querySelector('#sheet [data-a=begin]')); await check('war founded'); await tap('#sheet [data-a=begin]'); await check('war home');
  await run(async () => {
    const { arm } = await import('./test/realm-kit.js'), L = moldwarp.link;
    arm(L.wire.core, L.side, 20); L.wire.send({ k: 'sync' });
  });
  await until(() => moldwarp.G.squads.length === 4);
  await tap('#ways [data-a=wmap]'); await tap('[data-a=r_all]').catch(() => {}); await check('war overview');
  for (const k of ['dare', 'biome', 'civ', 'el', 'rock']) { await tap(`[data-a=r_layer][data-k=${k}]`); await check(`war layer ${k}`); }
  await tap('[data-a=r_layer][data-k=war]');
  await tap('[data-a=r_help]'); await check('war guide'); await tap('#sheet [data-a=close]');
  await tap('#below [data-a=lands]'); await p.waitForTimeout(500); await check('war lands'); await run(() => { document.querySelector('#sheet .body').scrollTop = 1e5; }); await check('war lands below'); await tap('#sheet [data-a=close]');
  const plot = await run(() => { const L = moldwarp.link, m = L.mine; return m.land.find(q => q !== m.seat); }), lot = async (v, h) => { await p.evaluate(([q, e, w]) => { const L = moldwarp.link, k = `l${q >> 8}`; L.map.set(k, { ...(L.map.get(k) || {}), [q]: e }); L.map.delete('h95'); if (w !== null) L.map.set('h95', { id: 95, side: L.side, n: 'The Underbramble Company', at: q, from: q, path: [], due: 0, since: 0, k: 'camp', c: 9, m: 150, goal: '', loot: 0, bands: [['The Low Lanterns', 9]], hurt: 1, inside: 0, stay: 0, claim: 0, work: w, lot: -1, pack: -1 }); L.mapAt++; moldwarp.warMap(q); }, [plot, v, h]); };
  for (const [n, v, h] of [['from afar', [1, 0, 0, 0], null], ['with squads', [1, 0, 0, 0], ''], ['at work', [1, 0, 0, 0, { fort: 43 }], 'fort'], ['left alone', [1, 1, 0, 0, { fort: 43 }], null], ['help', [1, 0, 0, 0, { fort: 43, lodge: 7 }], ''], ['finished', [1, 3, 0, 0], null]]) { await lot(v, h); await check(`war build ${n}`); await check(`war build ${n} below`); }
  await lot([1, 0, 0, 0], null); await run(() => { moldwarp.link.mapAt++; });
  for (const [k, sq] of await run(async () => { const { dareHere, whyNot } = await import('./src/ui/lands.js'), w = moldwarp.link.world, m = new Map(); for (let q = 0; q < w.ww * w.wh; q++) if (!whyNot(q)) { const d = dareHere(q); if (!m.has(d.k)) m.set(d.k, q); } return [...m]; })) {
    await p.evaluate(q => moldwarp.warMap(q), sq); await check(`war land ${k}`); await tap('#below [data-a=r_to]'); await until(() => document.querySelector('[data-a=r_tick]')); await run(() => document.querySelector('[data-a=r_tick]:not([disabled])')?.click()); await check(`war claim ${k}`); await tap('#sheet [data-a=close]');
  }
  await run(() => document.querySelector('.warscr [data-a=r_all]')?.click());
  await tap('[data-a=r_raise]'); await check('war pick a place'); await run(async () => { const { siteInfo } = await import('./src/world/site.js'), L = moldwarp.link, at = L.mine.seat, ww = L.world.ww; window.beside = [at + 1, at - 1, at + ww, at - ww].find(to => siteInfo(L.world, to % ww, Math.floor(to / ww)).ok); moldwarp.warMap(window.beside); });
  await tap('#below [data-a=r_to]'); await until(() => document.querySelector('[data-a=r_tick]')); await run(() => [...document.querySelectorAll('[data-a=r_tick]')].slice(0, 2).map(e => e.dataset.k).forEach(k => document.querySelector(`[data-a=r_tick][data-k="${k}"]`).click())); await check('war raise');
  await tap('[data-a=r_go]'); await until(() => moldwarp.link.all('h').some(h => h.side === moldwarp.link.side)); await check('war on the way');
  await run(() => window.pace(8)); await until(() => moldwarp.link.all('h').some(h => h.side === moldwarp.link.side && h.k === 'camp' && h.at === window.beside)); await run(() => window.pace(1)); await run(() => { moldwarp.goTo({ at: window.beside }); }); await until(() => moldwarp.G && moldwarp.G.field && !document.querySelector('.warscr')); await p.waitForTimeout(400); await check('war camp');
  await run(async () => { const { battleTap } = await import('./src/ui/battle.js'); battleTap(0, []); }); await check('war travel'); await tap('#sheet [data-a=close]'); await run(() => moldwarp.warMap(window.beside)); await check('war own square');
  await tap('[data-a=r_name]'); await check('war rename'); await tap('#sheet [data-a=close]');
  await run(() => { // neighbors and a siege that only this page believes in
    const L = moldwarp.link, m = L.mine, w = L.world, at = m.seat - 4, s = { ...m, id: 99, n: 'Underbramblewickhollow', who: 'Somebody Longname', col: '#60c8f0', team: 'p99', seat: at, land: [at, at + 1, at - 1], truce: [m.id], young: 1, lord: undefined };
    L.map.set('s99', s); L.realm.rules = { ...L.realm.rules, pvp: true };
    L.map.set('h98', { ...L.all('h')[0], id: 98, side: 99, n: 'The Long Column of Underbramblewickhollow', at, k: 'march', path: [m.seat], due: L.now + 90, since: L.now, bands: [['Company', 12]], c: 12 }); L.map.set('g97', { id: 97, side: m.id, by: 99, at: m.seat, k: 'camp', due: L.now + 9999, hosts: [98] });
    L.map.set('chat', [{ id: 5, who: s.n, col: s.col, txt: 'A very long sentence, spoken slowly, about the weather in the hills and averyveryverylongwordthatnobodycouldeverbreakinhalfwithoutsomehelp' }]); L.map.set('news', [...(L.map.get('news') || []), { t: 5000, txt: 'Underbramblewickhollow threw back the assault of Great Underbramblewickhollow.', lvl: 3 }]);
    window.at99 = at; return w.ww;
  });
  await run(() => { document.querySelector('[data-a=r_all]')?.click(); }); await check('war overview, under siege');
  await tap('[data-a=r_news]'); await check('war news'); await tap('[data-a=r_tab][data-k=rank]'); await check('war ranks'); await tap('[data-a=r_tab][data-k=chat]'); await check('war chat');
  await tap('[data-a=r_tab][data-k=rank]'); await tap('[data-a=r_see][data-k="' + await run(() => String(window.at99)) + '"]'); await check('war rival');
  const guild = (k, v = 1) => p.evaluate(async ([what, on]) => { // a guild that only this page believes in
    const L = moldwarp.link, me = L.map.get(`s${L.self}`), long = 'Somebody Longname the Seco', P = await import('./src/ui/guild.js');
    for (let q = 100; q < 109; q++) L.map.set(`s${q}`, { ...me, id: q, n: `Underbramblewickhollow ${q}`, who: `${long}${q}`, col: '#60c8f0', guild: on && q < 106 ? 7 : 0, rank: q % 2, help: q === 101 ? [L.self] : [], share: 0, seat: q % 3 ? me.seat : null, roam: q % 3 ? 0 : 1 });
    L.map.set(`s${L.self}`, { ...me, guild: on ? 7 : 0, rank: 1, help: [101], share: 0 }); L.map.set('u7', { id: 7, n: 'The Company of the Longest Na', lead: L.self, open: 0 }); L.map.set('u8', { id: 8, n: 'The Company of Other Long Nam', lead: 107, open: 1 });
    L.club = { g: on ? { code: 'WWMMQQGG', asks: [107, 108], calls: [106], chat: [{ id: 1, who: long, by: 100, col: '#60c8f0', txt: 'A very long sentence about averyveryverylongwordthatnobodycouldeverbreakinhalfwithoutsomehelp' }] } : null, calls: on ? [] : [7, 8], asked: [], wants: on ? [104, 105] : [], asking: [102] };
    if (what === 'who') (await import('./src/ui/dom.js')).fire({ dataset: { k: '101' } }, 'g_who'); else if (what) P.guildPage(what);
  }, [k, v]);
  await guild('mine', 0); await check('guild, none'); await guild('share', 0); await check('guild, none, building');
  for (const k of ['mine', 'share', 'all', 'chat', 'who']) { await guild(k); await check(`guild ${k}`); }
  await guild('mine'); await tap('#sheet [data-a=g_free]'); await check('guild invite'); await guild('mine'); await tap('#sheet [data-a=g_leave]'); await check('guild leave'); await tap('#sheet [data-a=close]');
  await run(() => { const L = moldwarp.link; for (const k of [...L.map.keys()]) if (/^s10\d$|^u[78]$/.test(k)) L.map.delete(k); L.map.set(`s${L.self}`, { ...L.map.get(`s${L.self}`), guild: 0, help: [] }); L.club = null; });
  await run(async () => { const O = await import('./src/ui/dom.js'), B = moldwarp.link; O.fire({ dataset: { k: B.all('s').find(s => s.kind === 'lord').seat } }, 'r_sq'); }); await check('war lord');
  await tap('#below [data-a=r_to]'); await until(() => document.querySelector('[data-a=r_tick]:not([disabled])')); await check('war attack a town'); await run(() => document.querySelector('[data-a=r_tick][data-k^=h]').click()); await tap('#sheet [data-a=r_go]'); await p.waitForTimeout(400); await check('war marching');
  await run(() => { moldwarp.link.map.delete('g97'); window.pace(8); }); await until(() => moldwarp.link.all('f').length, 240000);
  await run(() => { moldwarp.link.map.delete('h98'); moldwarp.link.map.delete('s99'); window.pace(1); }); await check('war battle on the map');
  await run(() => moldwarp.goTo({ at: moldwarp.link.all('f')[0].at })); await until(() => moldwarp.G && !document.querySelector('.warscr')); await p.waitForTimeout(400); await check('war battle');
  await tap('[data-a=b_look]'); await check('war battle, looking'); await tap('[data-a=b_look]');
  await run(() => { [...document.querySelectorAll('[data-a=b_band]')].pop().click(); }); await check('war battle, one band');
  await tap('[data-a=b_do][data-k=fight]'); await run(() => window.pace(8)); await until(() => /After the battle/.test(document.querySelector('#sheet').innerText), 240000); await check('war aftermath');
  await run(async () => { await moldwarp.goTo('home'); window.pace(1); const L = moldwarp.link; L.map.set('g97', { id: 97, side: L.side, by: L.side, at: 0, k: 'camp', due: L.now + 9999, hosts: [] }); (await import('./src/ui/hud.js')).tickHud(true); }); await p.waitForTimeout(700); await check('war siege bar');
  await run(async () => { const O = await import('./src/ui/dom.js'); O.fire({ dataset: {} }, 'b_yield'); }); await check('war give in'); await tap('#sheet [data-a=close]');
  await run(async () => { // friends on the same map
    const L = moldwarp.link, { V } = await import('./src/ui/state.js'), P = await import('./src/ui/guild.js'), { W, H } = await import('./src/data.js'), i = moldwarp.G.start, x = i % W, y = Math.floor(i / W) % H, z = Math.floor(i / W / H); moldwarp.goto(i);
    L.peers = [0, 1, 2, 3, 4, 5, 6].map(k => ({ id: 900 + k, side: 100 + k, n: k % 2 ? 'Bryn' : 'Somebody Longname', col: '#60c8f0', b: 1, at: [x + k, y + k, z] })); V.glow = [{ x0: x - 3, y0: y - 3, x1: x + 1, y1: y + 1, z, col: '#90d860', n: 'Bryn', t: performance.now() + 9000 }]; P.drawPeers();
  }); await check('war home, with friends'); await run(async () => { moldwarp.link.peers = []; (await import('./src/ui/guild.js')).drawPeers(); });
  await tap('#nav [data-a=more]'); await check('war more'); await run(() => { }); await tap('[data-a=r_leave]'); await check('war leave'); await tap('#sheet [data-a=title]'); await p.waitForSelector('[data-a=online]');
}

(async () => {
  const { live } = await import(pathToFileURL(join(__dirname, '..', 'test/live-kit.js')).href), L = await live(undefined, { dir: { lan: true, beacon: 20000 + Math.floor(Math.random() * 20000) } });
  L.version = require('../package.json').version;
  const browser = await chromium.launch({ channel: 'chrome' });
  let faults = 0;
  const seen = new Map();
  for (const [name, [w, h, zoom, bark]] of Object.entries(SIZES)) {
    if (ONLY && ONLY !== name) continue;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: w < 1000, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const p = await ctx.newPage();
    let where = 'title', shots = 0, kept = 0;
    const note = async list => {
      const fresh = [];
      for (const [k, e, d] of list) {
        const key = `${k}|${e.replace(/\d+/g, '#').replace(/".*"/, '')}|${k === 'odd words' ? d.replace(/\d+/g, '#') : ''}`;
        if (!seen.has(key)) { seen.set(key, { k, e, d, where, sizes: new Set([name]), n: 1 }); fresh.push(key); } else { const o = seen.get(key); o.sizes.add(name); o.n++; }
      }
      if (fresh.length && shots < 60) { shots++; await p.screenshot({ path: join(OUT, `${name}-${where.replace(/[^\w]+/g, '-').slice(0, 60)}.png`) }).catch(() => {}); }
      faults += fresh.length;
    };
    p.on('pageerror', e => note([['error', '', e.stack.split('\n').slice(0, 4).join(' ')]]));
    p.on('console', m => { if (m.type() === 'error' && !/status of 40[134]|ERR_FAILED|ERR_UNSAFE_PORT|ERR_CONNECTION_REFUSED/.test(m.text())) note([['console', '', m.text()]]); });
    const check = async at => { where = at; await p.waitForTimeout(30); await note(await p.evaluate(look)); if (!process.env.ALL) return; if (/ below$/.test(at)) await p.evaluate(() => { for (const b of document.querySelectorAll('.body, #below')) b.scrollTop = 1e5; }); await keep(at); };
    // ALL=1 keeps a picture and the words of every screen, for somebody who reviews them.
    const keep = async at => { const f = `${String(++kept).padStart(3, '0')}-${at.replace(/[^\w]+/g, '-').slice(0, 50)}`; await p.screenshot({ path: join(OUT, `all-${name}-${f}.png`) }); appendFileSync(join(OUT, `words-${name}.txt`), `\n===== ${f}\n${await p.evaluate(() => (document.querySelector('#sheet:not([hidden])') || (document.querySelector('#screen').children.length ? document.querySelector('#screen') : document.querySelector('#hud'))).innerText)}\n`); };
    const tap = s => p.evaluate(q => { const e = document.querySelector(q); if (!e) throw new Error(`no ${q}`); e.click(); }, s);
    if (bark) await p.addInitScript(b => localStorage.setItem('mw-view', JSON.stringify({ bark: b })), bark);
    await p.goto(URL_);
    await p.waitForSelector('[data-a=online]');
    if (zoom) await p.addStyleTag({ content: `html{-webkit-text-size-adjust:${zoom * 100}%}body{font-size:${16 * zoom}px!important}` });
    const war = () => warScreens({ p, tap, check }).catch(async e => { await p.screenshot({ path: join(OUT, `${name}-stopped.png`) }); await note([['stopped', where, e.message.split('\n')[0]]]); });
    if (WAR) { await war(); console.log(`${name}: walked through the war`); await ctx.close(); continue; }
    await check('title');
    await tap('[data-a=thelp]'); await check('help'); await tap('#sheet [data-a=close]');
    await wayIn({ p, tap, check }, L).catch(async e => { await p.screenshot({ path: join(OUT, `${name}-stopped-in.png`) }); await note([['stopped', where, e.message.split('\n')[0]]]); });
    // a burrow that has seen some life
    await p.goto(URL_); await p.evaluate(async () => (await import('./test/page.js')).realmHere()); await p.waitForSelector('.warscr', { timeout: 120000 });
    await tap('[data-a=r_spot]'); await tap('[data-a=r_settle]'); await tap('[data-a=embark]'); await p.waitForSelector('#sheet [data-a=begin]'); await tap('#sheet [data-a=begin]');
    await p.evaluate(async () => {
      window.pace(0);
      const { Bot } = await import('./test/bot.js'), Bo = await import('./src/sim/body.js'), V = await import('./src/sim/visitors.js'), S = await import('./src/sim/sim.js'), T = await import('./test/tell.js'), G = window.home(), bot = new Bot(G), was = window.moldwarp.G;
      G.looking = 0;
      bot.run(75);
      const l = G.units.filter(u => u.k === 'mole' && !u.child);
      for (let k = 0; k < 9; k++) Bo.addWound(G, l[0], 3 + k * 5, 1 + k % 3, ['cut', 'bruise', 'pierce'][k % 3]);
      Bo.refresh(l[0]);
      if (!G.site.traders.length) G.site.traders.push({ civ: G.world.civs.find(c => c.alive).id, d: 5 });
      if (!G.caravan) V.makeCaravan(G);
      for (let k = 0; k < 4000 && !(G.caravan && G.caravan.here); k++) S.tick(G);
      T.tell(G); T.works(G);
      const C = await import('/src/sim/core.js'), { addZone } = await import('/src/sim/zones.js'), { canPlace, placeBuilding, complete } = await import('/src/sim/build.js'), x0 = C.X(G.start), y0 = C.Y(G.start), z0 = C.Z(G.start);
      let grave = null; // a crypt with somebody in it, and half of its lanterns
      for (let r = 2; r < 25 && !grave; r++) for (let a = -r; a <= r && !grave; a++) if (canPlace(G, 'coffin', x0 + a, y0 + r, z0).tiles) { grave = placeBuilding(G, 'coffin', x0 + a, y0 + r, z0); complete(G, grave); addZone(G, 'crypt', { x0: x0 + a, y0: y0 + r, x1: x0 + a, y1: y0 + r }, z0).lit = 3; }
      if (!grave) throw new Error('no room for a crypt');
      G.dead.push({ id: 999999, n: 'Bramble Underhedge', how: 'was old', t: G.tick, col: 1, hat: 0, peo: 'mole', rest: 1, knew: ['brew', 9000], arms: ['axe', 5000], fought: 5000 });
      grave.who = 'Bramble Underhedge'; grave.uid = 999999;
      G.looking = 1; window.sync();
      for (let k = 0; k < 200 && window.moldwarp.G === was; k++) await new Promise(r => { setTimeout(r, 50); });
      if (window.moldwarp.G === was) throw new Error('the lived-in burrow never came');
    });
    await check('burrow');
    // walk through the menus: press each kind of control once, and look again after each press
    const LEAVE = ['mretire', 'mquit', 'rejoin', 'delyes', 'mexport', 'import', 'mleave', 'title', 'msave', 'lsave', 'close', 'thelp', 'goto', 'lmap', 'begin', 'wdrop', 'wmap', 'r_leave', 'r_raise', 'g_link'];
    await p.evaluate(leave => {
      window.trod = new Set();
      window.sig = e => { const k = e.dataset.k || ''; return `${e.dataset.a}|${/^\d+$/.test(k) || /^[a-z]\d+$/.test(k) ? k.replace(/\d+/, '#') : k}|${e.dataset.p || e.dataset.v || ''}`; };
      window.next = () => {
        const top = document.querySelector('#sheet:not([hidden])') || document.querySelector('#hud');
        const e = [...top.querySelectorAll('[data-a]')].find(q => !q.disabled && q.offsetParent !== null && !leave.includes(q.dataset.a) && !window.trod.has(window.sig(q)));
        if (!e) return null;
        window.trod.add(window.sig(e));
        const s = window.sig(e);
        e.click();
        return s;
      };
    }, LEAVE);
    const roots = ['dig', 'build', 'areas', 'folk', 'stores', 'news', 'more'];
    const things = await p.evaluate(() => { const G = window.moldwarp.G, o = []; const t = {}; for (const b of G.buildings.values()) if (!t[b.type]) { t[b.type] = 1; o.push(['bld', b.id]); } for (const z of G.zones) if (!t[`z${z.type}`]) { t[`z${z.type}`] = 1; o.push(['zone', z.id]); } const u = {}; for (const q of G.units) if (!q.gone && !u[q.k]) { u[q.k] = 1; o.push(['unit', q.id]); } for (const w of G.works) o.push(['work', w.id]); for (const k of ['Workshops', 'Furniture', 'Structures', 'Castle', 'Defence', 'Machines']) o.push(['bgrp', k]); for (const k of ['house', 'curtain', 'church', 'castle', 'abbey']) o.push(['plan', k]); return o; });
    const open = async (a, k) => { await p.evaluate(async ([b, c]) => { const D = await import('./src/ui/dom.js'); if (window.moldwarp.V.tool) window.moldwarp.setTool(null); D.hideSheet(); D.fire({ dataset: { a: b, k: c }, value: '' }); }, [a, k]); };
    for (const r of [...roots.map(a => [a]), ...things]) {
      await open(...r); await check(r.join(' '));
      let idle = 0;
      for (let k = 0; k < 260 && idle < 2; k++) {
        const s = await p.evaluate(() => window.next());
        if (!s) { idle++; await open(...r); continue; }
        idle = 0;
        await check(`${r.join(' ')} › ${s}`);
        const gone = await p.evaluate(() => !document.querySelector('#hname') || (document.querySelector('#sheet').hidden && !window.moldwarp.V.tool));
        if (gone) await open(...r);
      }
    }
    // people of several kinds of legend, in full
    for (const kind of ['f', 's', 'c', 'w', 'x', 'p', 'd', 'l', 'h', 'g', 'o', 'k', 't', 'm', 'r', 'b', 'a']) for (const id of [0, 1, 2, 7, 19]) {
      const ok = await p.evaluate(async key => { const { getRef } = await import('./src/world/history.js').then(async m => (m.getRef ? m : import('./src/ui/legends.js'))); if (getRef && !getRef(window.moldwarp.G.world, key)) return false; const { fire } = await import('./src/ui/dom.js'); try { fire({ dataset: { a: 'openref', k: key } }); return true; } catch (e) { return e.message; } }, `${kind}${id}`);
      if (typeof ok === 'string') { where = `legend ${kind}${id}`; await note([['error', '', ok]]); } else if (ok) await check(`legend ${kind}${id}`);
    }
    // the largest numbers and longest names the status bar must hold
    await p.evaluate(async () => { const D = await import('./src/ui/dom.js'), H = await import('./src/ui/hud.js'); D.hideSheet(); window.moldwarp.G.wealth = 1234567; window.moldwarp.G.name = 'Great Underbramblewickhollow'; H.tickHud(true); for (let k = 0; k < 4; k++) D.toast('A very long line of news that tells of a siege by three hundred rats, two trolls and a captain of dreadful fame', k % 3); });
    await check('full status bar');
    const walked = await p.evaluate(() => window.trod.size);
    await war();
    console.log(`${name}: walked ${walked} controls, and through the war`);
    await ctx.close();
  }
  await browser.close(); await L.close();
  const l = [...seen.values()].sort((a, b) => (a.k < b.k ? -1 : 1));
  for (const o of l) console.log(`${o.k} | ${o.where} | ${o.e} | ${o.d} | ${[...o.sizes].join(',')} ×${o.n}`);
  console.log(`${l.length} kinds of fault. Pictures are in ${OUT}`);
  process.exitCode = faults ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
