// Plays with a real mouse and a real keyboard, in windows of a desk computer without a touch screen.
// It never presses a button through the code. The script reads the page only to learn where things are.
//   node scripts/desk-check.cjs [folder for screenshots] [part]      parts: reach, mouse, keys, war (all when absent)
// reach: every kind of control in every menu, found by wheel alone and then clicked, in five sizes of window. SIZE=wide does one of them.
const { chromium } = require('playwright');
const { mkdirSync, readFile } = require('node:fs');
const http = require('node:http');
const { join, extname, normalize } = require('node:path');
const { tmpdir } = require('node:os');
const { pathToFileURL } = require('node:url');

const HOME = join(__dirname, '..'), OUT = process.argv[2] || join(tmpdir(), 'moldwarp-desk'), only = process.argv[3];
mkdirSync(OUT, { recursive: true });
let bad = 0, shots = 0, browser = null;
const ok = (good, what) => { if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${what}`); return !!good; };
const load = f => import(pathToFileURL(join(HOME, f)).href);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/json' };
const files = () => new Promise(done => { // the game with its test files, for `reach`
  const s = http.createServer((q, r) => { const f = normalize(decodeURIComponent(q.url.split('?')[0])); readFile(join(HOME, f === '/' ? 'index.html' : f), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[extname(f)] || 'text/html' }); r.end(e ? '' : b); }); });
  s.listen(0, () => done({ url: `http://localhost:${s.address().port}/`, close: () => s.close() }));
});

async function person(url, who, w = 1280, h = 800) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }), p = await c.newPage(), m = p.mouse, k = p.keyboard, wait = ms => p.waitForTimeout(ms);
  p.on('pageerror', e => ok(/ResizeObserver loop/.test(e.message), `${who}: no error in the page: ${e.message} ${e.stack.split('\n').slice(0, 3).join(' ')}`));
  p.on('console', e => { if (e.type() === 'error' && !/status of 40[134]/.test(e.text())) ok(false, `${who}: nothing in the console: ${e.text()}`); });
  const shot = n => p.screenshot({ path: join(OUT, `${String(++shots).padStart(3, '0')}-${who}-${n.replace(/[^\w]+/g, '-')}.png`) });
  const stuck = async what => { await shot(`stuck ${what}`.slice(0, 80)); ok(false, `${who}: ${what}`); throw new Error(`${who}: ${what}`); };
  const until = async (fn, arg, what, ms = 30000) => { try { await p.waitForFunction(fn, arg, { timeout: ms, polling: 60 }); ok(true, `${who}: ${what}`); } catch { await stuck(what); } };
  // Where is it, and what must move so that the mouse can reach it? The page answers, the wheel does the work.
  const spot = e => e.evaluate(el => {
    if (!el.isConnected) return { gone: 1 };
    const r = el.getClientRects()[0] || el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y);
    if (hit && (el === hit || el.contains(hit))) return { x, y, hit: 1 };
    for (let q = el.parentElement; q && q !== document.body; q = q.parentElement) {
      const s = getComputedStyle(q), b = q.getBoundingClientRect(), mx = Math.max(b.left + 8, Math.min(b.right - 20, innerWidth / 2)), across = /auto|scroll/.test(s.overflowX) && q.scrollWidth > q.clientWidth + 1, up = /auto|scroll/.test(s.overflowY) && q.scrollHeight > q.clientHeight + 1;
      if (across && !up && (x > b.right - 14 || x < b.left + 14)) return { wheel: x > b.right - 14 ? Math.min(300, x - b.right + 60) : Math.max(-300, x - b.left - 60), x: mx, y: Math.min(innerHeight - 3, b.top + Math.min(20, b.height / 2)), at: q.scrollLeft };
      if (up && (y > b.bottom - 14 || y < b.top + 70)) return { wheel: y > b.bottom - 14 ? Math.min(400, y - b.bottom + 90) : Math.max(-400, y - b.top - 90), x: b.left + 5, y: (b.top + b.bottom) / 2, at: q.scrollTop };
    }
    return { x, y, by: hit ? `${hit.tagName}.${hit.className} ${hit.id}` : 'nothing' };
  });
  const reach = async e => { // answers with '' when the mouse is over it
    let was = '', idle = 0, moving = 0;
    for (let n = 0; n < 90; n++) {
      const s = await spot(e);
      if (s.gone) return 'gone';
      if (s.hit) { await m.move(s.x, s.y); return ''; }
      if (s.wheel === undefined && ++moving < 5) { await wait(120); continue; } // a page may still be on its way up
      if (s.wheel === undefined) return `covered by ${s.by} at ${Math.round(s.x)}, ${Math.round(s.y)}`;
      const now = `${s.at}|${Math.sign(s.wheel)}|${Math.round(s.y)}`;
      if (now === was) { if (++idle > 3) return 'the wheel does not move it into view'; await wait(250); } else idle = 0;
      was = now;
      await m.move(s.x, s.y); await m.wheel(0, s.wheel); await wait(40);
    }
    return 'it never came into view';
  };
  const click = async (q, o = {}) => { const l = (typeof q === 'string' ? p.locator(q) : q).locator('visible=true').first(); const e = await l.elementHandle({ timeout: 9000 }).catch(() => null); if (!e) await stuck(`find ${q}`); const why = await reach(e); if (why && why !== 'gone') await stuck(`reach ${q}: ${why}`); await m.down(o); await m.up(o); await wait(160); };
  const words = t => p.locator('#sheet:not([hidden]) button, #screen button, #hud button').filter({ hasText: t instanceof RegExp ? t : new RegExp(`(^|\\s)${t}`) });
  const press = async (...l) => { for (const q of l) { await k.press(q); await wait(110); } };
  const focus = () => p.evaluate(() => { const a = document.activeElement; return a && a !== document.body ? `${a.id ? `#${a.id}` : ''}${a.dataset.a ? `[${a.dataset.a}${a.dataset.k ? `=${a.dataset.k}` : ''}]` : ''} ${a.innerText || a.getAttribute('aria-label') || ''}`.trim().replace(/\s+/g, ' ').slice(0, 60) : ''; });
  // Go to something with Tab, as a person without a mouse does.
  const tabTo = async (t, most = 120, back = false) => { const re = t instanceof RegExp ? t : new RegExp(t); for (let n = 0; n < most; n++) { if (re.test(await focus())) { const look = () => p.evaluate(() => { const a = document.activeElement, r = a.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { hit: !!h && (a.contains(h) || h === a), ring: getComputedStyle(a).outlineStyle !== 'none' }; }); let seen = await look(); for (let q = 0; q < 8 && !seen.hit; q++) { await wait(100); seen = await look(); } if (!seen.hit) ok(false, `${who}: ${t} has the focus but cannot be seen`); if (!seen.ring) ok(false, `${who}: ${t} has the focus without a ring`); return; } await k.press(back ? 'Shift+Tab' : 'Tab'); } await stuck(`go to ${t} with Tab, the focus is on “${await focus()}”`); };
  const enter = async (t, ...o) => { await tabTo(t, ...o); await k.press('Enter'); await wait(160); };
  const view = () => p.evaluate(async () => { const { V } = await import('./src/ui/state.js'); return { x: V.x, y: V.y, z: V.z, css: V.css, w: V.w / V.ts, tool: V.tool ? { ...V.tool, done: 0, fn: 0 } : null, rect: V.rect, ascii: V.ascii, zones: V.zones }; });
  const tile = (x, y) => p.evaluate(async ([a, b]) => { const { V } = await import('./src/ui/state.js'), r = Math.min(3, devicePixelRatio); return [(a + .5 - V.x) * V.ts / r, (b + .5 - V.y) * V.ts / r]; }, [x, y]);
  const title = () => p.evaluate(() => { const s = document.querySelector('#sheet'); return s.hidden ? '' : s.querySelector('h2').innerText; });
  await p.addInitScript(() => { // pictures that the browser threw away stay black unless the game draws them again
    document.addEventListener('contextlost', () => { console.log(`a picture was lost after ${Math.round(performance.now() / 1000)} s`); }, true);
  });
  p.on('console', e => { if (/a picture was lost/.test(e.text())) ok(false, `${who}: ${e.text()}`); });
  await p.goto(url);
  return { p, c, m, k, who, wait, shot, stuck, until, reach, click, words, press, focus, tabTo, enter, view, tile, title };
}

// ---------- every control in every menu ----------
const SIZES = { wide: [1440, 900], laptop: [1024, 640], low: [860, 480], narrow: [500, 760], big: [2200, 1200] };
const LEAVE = ['close', 'title', 'r_leave', 'lsave', 'begin', 'wdrop', 'g_link', 'goto', 'lmap', 'wmap', 'r_reload'];
async function reachAll() {
  const F = await files();
  for (const [name, [w, h]] of Object.entries(SIZES)) {
    if (process.env.SIZE && process.env.SIZE !== name) continue;
    const a = await person(F.url, name, w, h), { p } = a;
    await a.click(a.words('How to play')); await a.click('#sheet [aria-label=Close]');
    await p.evaluate(async () => (await import('./test/page.js')).realmHere()); await p.waitForSelector('.warscr', { timeout: 120000 });
    const faults = new Map(), done = new Set(), rows = new Set(), lost = new Set();
    const sideways = async () => { for (const r of await p.evaluate(() => [...document.querySelectorAll('.tabs, .scroll')].filter(e => e.scrollWidth > e.clientWidth + 1 && e.offsetParent).map(e => e.className + ([...e.querySelectorAll('[data-a]')][0] || { dataset: {} }).dataset.a))) rows.add(r); };
    // Press each kind of control once, wherever it leads. What was seen and not pressed is remembered with the way that led to it.
    const walk = async (root, open, most = 1500) => {
      const todo = new Map();
      // The kinds of control on the page in front, each with its first button.
      let hs = null;
      const here = async () => {
        if (hs) await hs.dispose(); // a page that this script holds on to keeps its pictures, and the browser runs out of room for them
        hs = await p.evaluateHandle(r => {
          const top = document.querySelector('#sheet').hidden ? '#hud' : '#sheet', l = new Map();
          for (const q of document.querySelectorAll(`${r === '#screen' && top === '#hud' ? '#screen' : top} [data-a]:not([disabled])`)) { if (q.offsetParent === null) continue; const k = q.dataset.k || '', s = `${q.dataset.a}|${/^[a-z]?\d+$/.test(k) ? k.replace(/\d+/, '#') : k}|${q.dataset.p || q.dataset.v || ''}`; if (!l.has(s)) l.set(s, q); }
          return [...l];
        }, root);
        const names = await hs.evaluate(l => l.map(q => q[0]));
        const now = hs;
        return names.map((s, n) => [s, () => now.evaluateHandle((l, k) => l[k][1], n)]);
      };
      const away = () => p.evaluate(r => (r === '#screen' ? !document.querySelector('.warscr, .full') : !!document.querySelector('#screen').childElementCount || document.querySelector('#hud').hidden), root);
      const hit = async (e, s) => { const el = await e(), why = await a.reach(el); await el.dispose(); if (why) { if (why !== 'gone') { faults.set(s, `${why} (page “${await a.title()}”)`); await a.shot(`cannot reach ${s}`); } return false; } await a.m.down(); await a.m.up(); await a.wait(70); return true; };
      let way = [];
      const back = async () => { await open(); way = []; };
      for (let n = 0; n < most; n++) {
        await sideways();
        const l = await here();
        for (const [s] of l) if (!done.has(s) && !todo.has(s) && !LEAVE.includes(s.split('|')[0])) todo.set(s, [...way]);
        const next = l.find(([s]) => !done.has(s) && !LEAVE.includes(s.split('|')[0]));
        if (next) { done.add(next[0]); todo.delete(next[0]); if (await hit(next[1], next[0])) way = /^(build|areas|folk|stores|more)\|\|$/.test(next[0]) ? ['tdone||', next[0]] : [...way, next[0]]; if (await away()) await back(); continue; }
        const goal = [...todo].find(([s]) => !done.has(s));
        if (!goal) return;
        if (process.env.LIST) console.log(`     ${n}: back for ${goal[0]} by way of ${goal[1].length}, ${todo.size} to go`);
        todo.delete(goal[0]); await back();
        for (const s of goal[1]) { const e = (await here()).find(q => q[0] === s); if (!e) continue; await hit(e[1], s); way.push(s); if (await away()) await back(); }
        const seen = async () => (await here()).some(([s]) => s === goal[0]); // a menu opens at the page where it was left, so look behind the other tabs too
        for (let t = 0; !await seen(); t++) { const tabs = p.locator(await p.locator('#sheet').isVisible() ? '#sheet .tabs button' : '#screen .tabs button'); if (t >= await tabs.count()) { lost.add(goal[0]); break; } await a.click(tabs.nth(t)); }
      }
    };
    await a.click(a.words('Pick a good place for me')); await a.click(a.words('Start my burrow here'));
    const prepare = async () => { if (await p.locator('#sheet').isVisible()) await a.click('#sheet [aria-label=Close]'); if (!await p.locator('.foot [data-a=embark]').count()) await a.click(a.words('Start my burrow here')); };
    done.add('embark||'); done.add('mapback||'); await walk('#screen', prepare); await prepare(); if (await p.locator('.foot [data-a=embark][disabled]').count()) { await a.click('.tabs [data-k=kit]'); await a.click('#screen [data-a=pkit]'); }
    await a.click('[data-a=embark]'); await a.click('#sheet [data-a=begin]');
    await p.evaluate(async () => { // a burrow that has seen some life
      window.pace(0);
      const { Bot } = await import('./test/bot.js'), S = await import('./src/sim/sim.js'), T = await import('./test/tell.js'), Vi = await import('./src/sim/visitors.js'), G = window.home(), was = window.moldwarp.G; G.looking = 0; new Bot(G).run(60);
      if (!G.site.traders.length) G.site.traders.push({ civ: G.world.civs.find(c => c.alive).id, d: 5 }); if (!G.caravan) Vi.makeCaravan(G); for (let k = 0; k < 4000 && !(G.caravan && G.caravan.here); k++) S.tick(G);
      T.tell(G); T.works(G); G.looking = 1; window.sync(); for (let k = 0; k < 200 && window.moldwarp.G === was; k++) await new Promise(r => { setTimeout(r, 50); });
    });
    const home = async () => { for (let n = 0; n < 5; n++) { if (await p.locator('#sheet').isVisible()) { await a.click('#sheet [aria-label=Close]'); continue; } if (await p.locator('.warscr').count()) { await a.click('.warscr [data-a=r_home]'); continue; } if (await p.locator('#tool [data-a=tdone]').count()) { await a.click('#tool [data-a=tdone]'); continue; } return; } };
    for (const n of ['dig', 'build', 'areas', 'folk', 'stores', 'more']) { const open = async () => { await home(); await a.click(`#nav [data-a=${n}]`); }; await open(); await a.shot(n); await walk('#hud', open); }
    // the two pages with the longest lists: one mole, and one kind of goods
    const mole = async () => { await home(); await a.click('#nav [data-a=folk]'); await a.click('#sheet .tabs button'); await a.click(p.locator('#sheet .body button.li').filter({ hasNotText: 'Child' })); }; for (const s of [...done]) if (/^(utab|stab)/.test(s)) done.delete(s); // these tabs lead to the lists, so open them again
    await mole(); await a.shot('mole'); await walk('#hud', mole);
    const goods = async () => { await home(); await a.click('#nav [data-a=stores]'); await a.click('#sheet .tabs button'); if (await p.locator('#sheet [data-a=scat][data-k=""]').count()) await a.click('#sheet [data-a=scat][data-k=""]'); }; await goods(); await walk('#hud', goods);
    await home(); await a.click('#ways [data-a=wmap]'); const map = async () => { if (await p.locator('#sheet').isVisible()) await a.click('#sheet [aria-label=Close]'); else if (!await p.locator('.warscr').count()) await a.click('#ways [data-a=wmap]'); }; done.add('r_home||'); done.add('r_back||'); await a.shot('war map'); await walk('#screen', map);
    for (const [s, why] of faults) ok(false, `${name}: ${s}: ${why}`);
    const never = [...lost].filter(s => !done.has(s));
    ok(done.size > 180, `${name}: ${done.size} kinds of control were found by wheel and clicked, ${rows.size} rows were too long for their page`);
    if (never.length) console.log(`     seen once and not found again: ${never.join(', ')}`);
    if (process.env.LIST) console.log([...new Set([...done].map(s => s.split('|')[0]))].sort().join(' '));
    await a.c.close();
  }
  F.close();
}

// ---------- the mouse on the map ----------
const game = async (rules = {}) => { const { live } = await load('test/live-kit.js'), kit = await load('test/realm-kit.js'), L = await live([{ id: 'test', name: 'The Test Hills', about: 'For the check.', seed: 41207, rules: { pvp: false, size: 'pocket', years: 60, ...rules } }]); return Object.assign(L, { kit, first: kit.goodSpot(L.core.R, L.core.w), async end() { await L.close(); ok(!L.wrong().length, `the servers have no complaints ${L.wrong().join(' | ').slice(0, 400)}`); } }); };
const square = (a, sq) => a.p.evaluate(i => { const m = document.querySelector('#wmap').map, r = m.cv.getBoundingClientRect(), w = m.w.ww; return [r.left + ((i % w + .5) * 12 - m.x) * m.scale, r.top + ((Math.floor(i / w) + .5) * 12 - m.y) * m.scale]; }, sq);
async function settle(a, sq, name) { // by mouse, with the keyboard only for words
  await a.click(a.words('Play')); await a.click('#sname'); await a.k.type(a.who); await a.click('#spass'); await a.k.type('a long password'); await a.click(a.words('Create account'));
  await a.click('#servers button:not([disabled])'); await a.until(() => document.querySelector('.warscr'), 0, 'the war map opens'); await a.wait(400);
  await a.m.move(...await square(a, sq)); await a.m.wheel(0, -240); await a.wait(80); const [x, y] = await square(a, sq); await a.m.click(x, y); await a.wait(250);
  await a.click(a.words('Start my burrow here')); await a.p.locator('#bname').click({ clickCount: 3 }); await a.k.type(name); await a.press('Enter'); await a.click('[data-a=embark]');
  await a.until(() => document.querySelector('#sheet [data-a=begin]'), 0, `${name} is founded`); ok(await a.p.evaluate(() => moldwarp.G.name) === name, `${a.who}: the burrow has the name that was typed`); await a.click('#sheet [data-a=begin]'); await a.wait(300);
}
async function mouse() {
  const L = await game(), a = await person(L.url, 'Ada'), { m, p } = a;
  await settle(a, L.first, 'Ashdown'); await a.shot('home');
  const from = await a.view();
  await m.move(500, 400); await m.wheel(0, -120); await a.wait(80); let v = await a.view(); ok(v.css > from.css * 1.1 && v.css < from.css * 1.35, `one notch of the wheel zooms in a little (${from.css.toFixed(1)} to ${v.css.toFixed(1)})`);
  await m.wheel(0, 120); await a.wait(80); v = await a.view(); ok(Math.abs(v.css - from.css) < .1, 'the next notch zooms back');
  await m.wheel(150, 0); await a.wait(80); ok((await a.view()).css === v.css, 'a wheel that goes sideways does not zoom');
  for (let n = 0; n < 30; n++) await m.wheel(0, -4); await a.wait(80); ok((await a.view()).css < v.css * 1.35, 'thirty small turns of a trackpad zoom only a little'); for (let n = 0; n < 30; n++) await m.wheel(0, 4);
  await a.k.down('Shift'); await m.wheel(0, 120); await a.k.up('Shift'); await a.wait(120); ok((await a.view()).z === from.z - 1, 'Shift and the wheel go down one level');
  const core = await p.locator('#core').boundingBox(); await m.move(core.x + 20, core.y + 40); await m.wheel(0, -120); await a.wait(100); ok((await a.view()).z === from.z, 'the wheel over the strip of levels goes up again');
  const drag = async (x, y, X, Y, o) => { await m.move(x, y); await m.down(o); await m.move((x + X) / 2, (y + Y) / 2, { steps: 4 }); await m.move(X, Y, { steps: 4 }); await m.up(o); await a.wait(120); };
  for (const b of ['left', 'middle', 'right']) { const s = await a.view(); await drag(500, 400, 420, 340, { button: b }); const e = await a.view(); ok(Math.abs((e.x - s.x) * s.css - 80) < 3 && Math.abs((e.y - s.y) * s.css - 60) < 3, `the ${b} button drags the map`); ok(!await a.title(), `the ${b} button opens nothing after a drag`); await drag(420, 340, 500, 400, { button: b }); }
  for (const b of ['middle', 'right']) { await m.click(520, 420, { button: b }); await a.wait(120); ok(!await a.title(), `a ${b} click on the map opens nothing`); }
  const mole = await p.evaluate(() => { const u = moldwarp.G.units.find(q => q.k === 'mole'); return [u.i % 96, Math.floor(u.i / 96) % 96]; }); await m.click(...await a.tile(...mole)); await a.wait(250); ok(await a.title(), `a click on somebody opens a page (“${await a.title()}”)`); await a.click('#sheet [aria-label=Close]');
  // tools
  await a.click('#nav [data-a=dig]'); await a.shot('tools'); await a.click('[data-a=tpick][data-k=melt]'); ok((await a.view()).tool.t === 'melt', 'the last tool of the row can be chosen'); await a.click('[data-a=tpick][data-k=dig]');
  await m.move(500, 330); await a.wait(120); v = await a.view(); ok(v.rect && v.rect.x0 === v.rect.x1, 'the tile under the mouse is shown before a click');
  await m.move(505, 335); await m.down({ button: 'right' }); await m.move(455, 335, { steps: 4 }); await m.up({ button: 'right' }); await a.wait(120); let e = await a.view(); ok(e.tool && Math.abs((e.x - v.x) * v.css - 50) < 3, 'the right button moves the map while a tool is open'); ok(await p.evaluate(() => moldwarp.G.desig.size) === 0, 'and it marks nothing');
  const marks = () => p.evaluate(() => moldwarp.G.desig.size), ground = await p.evaluate(async () => { const { V } = await import('./src/ui/state.js'), G = moldwarp.G; for (let z = V.z; z > V.z - 3; z--) for (let y = 40; y < 60; y++) for (let x = 40; x < 60; x++) { let all = true; for (let k = 0; k < 16; k++) if (!(G.tile[x + k % 4 + (y + (k >> 2)) * 96 + z * 9216] !== 0 && !G.walk[x + k % 4 + (y + (k >> 2)) * 96 + z * 9216])) all = false; if (all) return [x, y, z]; } return null; });
  while ((await a.view()).z > ground[2]) await a.click('[data-a=zdown]');
  const bring = async (x, y) => { for (let n = 0; n < 20; n++) { const [X, Y] = await a.tile(x, y); if (X > 300 && X < 800 && Y > 200 && Y < 500) return [X, Y]; await drag(600, 350, 600 + Math.max(-250, Math.min(250, 550 - X)), 350 + Math.max(-140, Math.min(140, 350 - Y)), { button: 'right' }); } return a.stuck('bring the tile into view'); };
  const [x0, y0] = await bring(ground[0], ground[1]), [x1, y1] = await a.tile(ground[0] + 3, ground[1] + 3);
  await m.move(x0, y0); await m.down(); await m.move(x1, y1, { steps: 5 }); await a.shot('marking'); await a.k.press('Escape'); await m.up(); await a.wait(400); ok(await marks() === 0 && (await a.view()).tool, 'Esc takes back a mark that is not finished, and the tool stays open');
  await m.move(x0, y0); await m.down(); await m.move(x1, y1, { steps: 5 }); await m.down({ button: 'right' }); await a.wait(60); await m.up({ button: 'right' }); await m.up(); await a.wait(400); ok(await marks() === 0, 'the right button takes back a mark that is not finished');
  await a.wait(100); if (!(await a.view()).tool) await a.click('#nav [data-a=dig]');
  await drag(x0, y0, x1, y1); await a.until(() => moldwarp.G.desig.size === 16, 0, 'a drag with the left button marks 16 tiles');
  await m.click(x0, y0, { button: 'right' }); await a.wait(150); ok(!(await a.view()).tool, 'a right click closes the tool'); ok(await marks() >= 12, 'and leaves the marks alone');
  // quick clicks while the server answers
  await a.click('#nav [data-a=folk]'); await a.click(a.words(/^Squads$/)); await a.click(a.words('New squad')); await a.click(a.words('Add'));
  await a.shot('squad'); await p.keyboard.press('Escape'); await a.click('#sheet [aria-label=Close]').catch(() => {});
  // a button that is held down while the server answers: the page may not draw itself under the mouse
  await a.click('#nav [data-a=folk]'); await a.click('#sheet .tabs button'); await a.click('#sheet [data-a]:not(.tabs *)'); // the focus is on another button first
  if (await a.title()) await a.click('#sheet [aria-label=Close]');
  await a.click('#nav [data-a=dig]'); const more = p.locator('#tool [data-a=tdepth]').last(), had = await p.locator('#tool').innerText(); await a.click(more); await a.click(more); ok(await p.locator('#tool').innerText() !== had, 'the depth changes with each click'); await a.click('#tool [data-a=tdone]');
  await a.click('#ways [data-a=wmap]'); await a.click('.warscr [data-a=r_news]'); const held = p.locator('#sheet .tabs button').nth(1), hb = await held.boundingBox(); await m.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await m.down();
  await a.wait(400); await p.evaluate(async () => { const { whenUp } = await import('./src/ui/dom.js'); window.drew = 0; whenUp('check', () => { window.drew++; }); }); ok(await p.evaluate(() => window.drew) === 0, 'nothing is drawn again while a button is held, also when the focus was elsewhere'); await m.up(); await a.wait(200); ok(await p.evaluate(() => window.drew) === 1, 'and it is drawn when the button is up'); ok(await held.evaluate(e => e.classList.contains('on')), 'the click counts'); await a.click('#sheet [aria-label=Close]'); await a.click('.warscr [data-a=r_home]');
  // rows, by hand and by the bar
  await p.setViewportSize({ width: 400, height: 780 }); await a.wait(400); // so narrow that the tabs do not fit
  await a.click('#nav [data-a=more]'); await a.click('#sheet [data-a=legend]'); await a.wait(300); await a.shot('history');
  const row = () => p.evaluate(() => { const e = document.querySelector('#sheet .tabs'), r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, c: e.clientHeight, at: e.scrollLeft, most: e.scrollWidth - e.clientWidth, on: e.querySelector('.on').innerText }; });
  let r = await row(); const on = r.on; await drag(r.x + 300, r.y + 22, r.x + 180, r.y + 22); let q = await row(); ok(q.at - r.at > 80 && q.on === on, `the row of tabs follows the mouse, and no tab opens by accident (${r.at} to ${q.at})`);
  ok(r.h - r.c >= 10, 'a bar below the row shows that it goes on'); await m.click(q.x + q.w - 8, q.y + q.h - 6); await a.wait(400); r = await row(); ok(r.at > q.at, 'a click in the bar moves the row');
  for (const t of await p.locator('#sheet .tabs button').allInnerTexts()) { await a.click(p.locator('#sheet .tabs button').filter({ hasText: new RegExp(`^${t}$`) })); ok((await row()).on === t, `history: the tab ${t} opens`); }
  await a.click('#sheet [aria-label=Close]'); await a.shot('end'); ok(await p.evaluate(() => moldwarp.link.faults) === 0, 'the picture never went astray');
  await a.c.close(); await L.end();
}

// ---------- without a mouse ----------
async function keys() {
  const L = await game(), a = await person(L.url, 'Bryn'), { p } = a, w = L.core.w;
  await a.enter(/^\[online\]/); await a.until(() => document.querySelector('#sname'), 0, 'the way in opens'); await a.tabTo('#sname'); await a.k.type('Bryn'); await a.press('Tab'); await a.k.type('a long password'); await a.enter(/r_make/);
  await a.until(() => document.querySelector('#servers button:not([disabled])'), 0, 'the servers are listed'); await a.enter(/The Test Hills/); await a.until(() => document.querySelector('.warscr'), 0, 'the war map opens'); await a.wait(400);
  // the yellow square goes to the chosen place
  const sel = () => p.evaluate(() => document.querySelector('#wmap').map.sel), go = async to => { if (await sel() < 0) await a.press('ArrowRight'); for (let n = 0; n < 200; n++) { const at = await sel(), dx = to % w.ww - at % w.ww, dy = Math.floor(to / w.ww) - Math.floor(at / w.ww); if (!dx && !dy) return; const s = dx || dy, key = dx ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']; await a.k.press(key[s > 0 ? 1 : 0]); } await a.stuck('move the square'); };
  await go(L.first); await a.wait(200); const [x, y] = await square(a, L.first), c = await p.locator('#wmap').boundingBox(); ok(x > c.x && x < c.x + c.width && y > c.y && y < c.y + c.height, 'the yellow square stays in view'); await a.shot('chosen by keys');
  const scale = () => p.evaluate(() => document.querySelector('#wmap').map.zoom), z0 = await scale(); await a.press('+'); ok(await scale() > z0, '+ zooms the war map'); await a.press('-');
  await a.enter(/r_settle/); await a.tabTo('#bname'); await a.press('ControlOrMeta+a'); await a.k.type('Birchwick'); await a.press('Enter'); await a.press('ArrowRight'); ok(await p.locator('#screen .tabs .on').innerText() === 'Moles', 'the right arrow opens the next tab'); await a.press('ArrowLeft'); await a.enter(/^\[embark\]/); await a.until(() => document.querySelector('#sheet [data-a=begin]'), 0, 'Birchwick is founded'); await a.enter(/^\[begin\]/); ok(await p.evaluate(() => moldwarp.G.name) === 'Birchwick', 'the burrow has the name that was typed');
  // the map
  let v = await a.view(); const hold = async (k, ms = 350) => { await a.k.down(k); await a.wait(ms); await a.k.up(k); await a.wait(60); };
  for (const [k, dx, dy] of [['ArrowRight', 1, 0], ['ArrowDown', 0, 1], ['ArrowLeft', -1, 0], ['ArrowUp', 0, -1], ['d', 1, 0], ['s', 0, 1], ['a', -1, 0], ['w', 0, -1]]) { await hold(k); const e = await a.view(); ok(Math.sign(Math.round(e.x - v.x)) === dx && Math.sign(Math.round(e.y - v.y)) === dy, `${k} moves the map (${(e.x - v.x).toFixed(1)}, ${(e.y - v.y).toFixed(1)})`); v = e; }
  await a.wait(300); const still = await a.view(); ok(still.x === v.x && still.y === v.y, 'the map stands still when the key is up');
  for (const [k, d] of [['PageDown', -1], ['PageUp', 1], ['>', -1], ['<', 1]]) { const z = (await a.view()).z; await a.press(k); ok((await a.view()).z === z + d, `${k} changes the level`); }
  await a.press('+'); ok((await a.view()).css > v.css, '+ zooms in'); await a.press('-'); await a.press('t'); ok((await a.view()).ascii !== v.ascii, 'T changes the graphics'); await a.press('t'); await a.press('z'); ok((await a.view()).zones, 'Z shows the zones'); await a.press('z');
  await a.tabTo('#core'); await a.press('ArrowDown'); ok((await a.view()).z === v.z - 1, 'the strip of levels listens to the arrows'); await a.press('ArrowUp');
  // menus
  for (const [k, t] of [['2', 'Build'], ['3', 'Zones'], ['4', 'Folk'], ['5', 'Goods'], ['6', 'More']]) { await a.press(k); const now = await a.title(); ok(now && (t === 'More' || now === t), `${k} opens ${t} (“${now}”)`); await a.shot(`key ${k}`); await a.press('Escape'); ok(!await a.title(), `Esc closes ${t}`); }
  await a.press('2'); const tab = () => p.locator('#sheet .tabs .on').innerText(); for (const t of ['Furniture', 'Structures', 'Castle', 'Defence', 'Machines', 'Farm']) { await a.press('ArrowRight'); ok(await tab() === t, `the right arrow opens ${t}`); }
  const top = () => p.evaluate(() => document.querySelector('#sheet .body').scrollTop); for (let n = 0; n < 5; n++) await a.press('ArrowLeft'); const t0 = await top(); await a.press('ArrowDown'); ok(await top() > t0, 'the down arrow scrolls the page'); await a.press('End'); const t1 = await top(); ok(t1 > t0 + 100, 'End goes to the end'); await a.press('Home'); ok(await top() === 0, 'Home goes back');
  await a.enter(/^\[place=bed\]/); ok((await a.view()).tool.type === 'bed', 'Enter chooses what to build'); await a.press('Escape'); ok(!(await a.view()).tool, 'Esc closes the tool');
  await a.press('1'); await a.tabTo(/tpick=dig/); for (let n = 0; n < 12; n++) await a.press('ArrowRight'); ok(/melt/.test(await a.focus()), 'the arrows go along the row of tools'); await a.press('Enter'); ok((await a.view()).tool.t === 'melt' && /tpick=melt/.test(await a.focus()), `the focus stays on the button that was pressed (“${await a.focus()}”)`); await a.press('Escape');
  // a squad, with a name; the focus must survive each answer of the server
  await a.press('4'); await a.enter(/^\[.*\] Squads/); await a.enter(/^\[.*New squad/); await a.wait(400); await a.enter(/\[sqadd/); for (let n = 0; n < 3; n++) { await a.enter(/sqjoin/); await a.wait(450); ok(await a.focus() !== '', `the focus is not lost after a mole joins (“${await a.focus()}”)`); } await a.until(() => moldwarp.G.squads[0].men.length === 3, 0, 'three moles serve in a squad'); await a.shot('squad by keys');
  await a.press('Escape'); await a.enter(/sqname/); await a.wait(200); ok(/#nn/.test(await a.focus()), 'the field for the name has the focus'); await a.press('ControlOrMeta+a'); await a.k.type('Night Watch'); await a.press('Enter'); await a.until(() => moldwarp.G.squads[0].n === 'Night Watch', 0, 'Enter saves the name'); for (let n = 0; n < 4 && await a.title(); n++) await a.press('Escape'); ok(!await a.title(), 'Esc leads out of every page');
  // letters in a field are words, not commands
  await a.press('m'); await a.until(() => document.querySelector('.warscr'), 0, 'M opens the war map'); ok(await p.evaluate(() => document.querySelector('#hud').inert), 'what lies under the war map cannot take the focus'); await a.enter(/^\[r_news\]/); await a.press('ArrowRight', 'ArrowRight'); await a.tabTo('#say'); await a.k.type('hm, 1 2 3 test'); await a.press('Enter'); await a.until(() => /hm, 1 2 3 test/.test(document.querySelector('#chatlog').innerText) && document.querySelector('#say').value === '', 0, 'Enter sends a chat message'); ok(await p.evaluate(() => document.querySelector('.warscr') && !document.querySelector('#sheet').hidden), 'letters in the message open nothing'); await a.shot('chat');
  await a.press('Escape', 'Escape'); ok(!await a.title(), 'Esc leaves the field, then the page');
  // send the squad out and bring it home
  await a.enter(/^\[r_raise\]/); const near = L.first + (L.first % w.ww < w.ww - 3 ? 1 : -1); await a.press('ArrowRight'); await go(near); await a.press('Enter'); await a.wait(400); await a.enter(/r_tick/); await a.enter(/^\[r_go\]/); await a.until(s => moldwarp.link.all('h').some(h => h.at === s && h.k === 'camp'), near, 'the squad went where Enter pointed', 60000); await a.wait(400); await a.shot('war party by keys');
  await a.enter(/r_send.*Bring home/); await a.press('h'); await a.until(() => moldwarp.G && !document.querySelector('.warscr') && !moldwarp.link.all('h').some(h => h.side === moldwarp.link.side), 0, 'H goes back to the burrow, and the squad comes home', 90000);
  ok(await p.evaluate(() => moldwarp.link.faults) === 0, 'the picture never went astray'); await a.c.close(); await L.end();
}

// ---------- a war with the mouse ----------
async function war() {
  const L = await game({ size: 'pocket' }), a = await person(L.url, 'Ada', 1100, 700), { p, m } = a, w = L.core.w, { isFoe } = await load('src/realm/state.js'), R = L.core.R;
  const goal = w.sites.filter(s => R.sites[s.id] && R.sites[s.id].pop > 0 && isFoe(w, s)).sort((x, y) => R.sites[x.id].pop - R.sites[y.id].pop)[0]; await settle(a, L.kit.goodSpot(R, w, goal.at, 4), 'Ashdown');
  L.kit.arm(L.core, await p.evaluate(() => moldwarp.link.side), 20); await p.evaluate(() => moldwarp.link.wire.send({ k: 'sync' })); await a.wait(1000);
  await a.click('#ways [data-a=wmap]'); const s = await p.evaluate(() => document.querySelector('#wmap').map.zoom), c = await p.locator('#wmap').boundingBox(); await m.move(c.x + c.width / 2, c.y + c.height / 2); await m.wheel(0, 120); await a.wait(100); ok(await p.evaluate(() => document.querySelector('#wmap').map.zoom) < s, 'the wheel zooms the war map');
  for (const b of ['left', 'right']) { const was = await p.evaluate(() => document.querySelector('#wmap').map.x); await m.move(c.x + 300, c.y + 200); await m.down({ button: b }); await m.move(c.x + 240, c.y + 200, { steps: 5 }); await m.up({ button: b }); await a.wait(80); ok(await p.evaluate(() => document.querySelector('#wmap').map.x) > was, `the ${b} button drags the war map`); ok(await p.evaluate(() => document.querySelector('#wmap').map.sel) < 0, 'and chooses nothing'); }
  const to = async sq => { for (let n = 0; n < 12; n++) { const [x, y] = await square(a, sq), b = await p.locator('#wmap').boundingBox(); if (x > b.x + 20 && x < b.x + b.width - 20 && y > b.y + 70 && y < b.y + b.height - 20) { await m.click(x, y); await a.wait(250); return; } const dx = Math.max(-200, Math.min(200, b.x + b.width / 2 - x)), dy = Math.max(-150, Math.min(150, b.y + b.height / 2 - y)), X = b.x + b.width / 2, Y = b.y + b.height / 2; await m.move(X, Y); await m.down(); await m.move(X + dx, Y + dy, { steps: 6 }); await m.up(); await a.wait(80); } await a.stuck('bring the square into view'); };
  await to(goal.at); await a.click(a.words('Attack with squads')); await a.wait(300); const n = await p.locator('#sheet [data-a=r_tick]:not([disabled])').count(); for (let k = 0; k < n; k++) await a.click(p.locator('#sheet [data-a=r_tick]:not([disabled])').nth(k)); await a.click('#sheet [data-a=r_go]');
  await a.until(() => moldwarp.link.all('f').length, 0, 'the battle begins', 150000); await a.wait(500); await a.click(a.words('Go to the battle')); await a.until(() => moldwarp.G && moldwarp.G.field && !document.querySelector('.warscr'), 0, 'the battle opens'); await a.wait(600); await a.shot('battle');
  const bands = p.locator('#tool [data-a=b_band]'), count = await bands.count(); await a.click(bands.nth(count - 1)); ok(await bands.nth(count - 1).evaluate(e => e.classList.contains('on')), 'the last squad of the row can be chosen'); await a.click(bands.first());
  await a.click(a.words('Hold position')); await a.until(() => moldwarp.G.bands.filter(b => b.side === moldwarp.link.side).every(b => b.order.k === 'hold'), 0, 'they hold');
  await a.click('[data-a=b_look]'); await a.press('Escape'); ok(!await p.locator('[data-a=b_look].on').count(), 'Esc ends the inspection'); await a.click('#tool [data-a=b_do][data-k=fight]');
  await a.until(() => /After the battle/.test(document.querySelector('#sheet').innerText) || document.querySelector('.warscr'), 0, 'the battle ends', 240000); await a.wait(500); await a.shot('after the battle');
  if (await a.words('Bring them home').count()) { await a.click(a.words('Bring them home')); await a.click(a.words('My burrow')); await a.until(() => moldwarp.G && !document.querySelector('.warscr') && !moldwarp.link.all('h').some(h => h.side === moldwarp.link.side), 0, 'they are home again', 150000); }
  ok(await p.evaluate(() => moldwarp.link.faults) === 0, 'the picture never went astray'); await a.c.close(); await L.end();
}

(async () => {
  browser = await chromium.launch({ channel: 'chrome', ignoreDefaultArgs: ['--hide-scrollbars'] });
  for (const [n, fn] of Object.entries({ reach: reachAll, mouse, keys, war })) { if (only && n !== only) continue; console.log(`---- ${n}`); try { await fn(); } catch (e) { ok(false, `${n}: ${e.message.split('\n')[0]}`); } }
  await browser.close();
  console.log(bad ? `${bad} faults, screenshots in ${OUT}` : `all is well, screenshots in ${OUT}`);
  process.exit(bad ? 1 : 0);
})();
