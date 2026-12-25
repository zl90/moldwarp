// Opens every screen it can reach at many screen sizes, and looks for layout faults: controls off the screen,
// covered or too small, text that is cut off or spills out, sideways scrolling, overlaps, and broken words.
// Needs `npm start` in another terminal and Chrome on the machine.
//   node scripts/ui-audit.cjs [address] [folder for screenshots] [name of one size]
const { chromium } = require('playwright');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');

const URL_ = process.argv[2] || 'http://localhost:8080/';
const OUT = process.argv[3] || join(tmpdir(), 'moldwarp-audit');
const ONLY = process.argv[4];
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
    if (!hit || (!e.contains(hit) && !hit.contains(e))) say('covered', e, hit ? `by ${hit.tagName}#${hit.id}.${hit.className} "${(hit.textContent || '').slice(0, 30)}"` : '');
    if (s) s.scrollLeft = was;
  }
  for (const b of top.querySelectorAll('.body')) b.scrollTop = 0;
  for (const e of ctl) { // only the part that shows inside a scrolling list counts
    const r = e.getBoundingClientRect(), f = e.closest('.body, .tabs, .scroll'), c = f ? f.getBoundingClientRect() : { left: 0, top: 0, right: W, bottom: H };
    boxes.push([e, { left: Math.max(r.left, c.left), right: Math.min(r.right, c.right), top: Math.max(r.top, c.top), bottom: Math.min(r.bottom, c.bottom) }]);
  }
  for (let i = 0; i < boxes.length && i < 400; i++) for (let k = i + 1; k < boxes.length && k < i + 60; k++) {
    const [a, p] = boxes[i], [b, q] = boxes[k], w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (w > 2 && h > 2 && !a.contains(b) && !b.contains(a) && !a.closest('.deal') && !b.closest('.deal')) say('overlap', a, `with ${b.dataset.a} "${(b.textContent || '').slice(0, 20)}"`);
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

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  let faults = 0;
  const seen = new Map();
  for (const [name, [w, h, zoom, bark]] of Object.entries(SIZES)) {
    if (ONLY && ONLY !== name) continue;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: w < 1000, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const p = await ctx.newPage();
    let where = 'title', shots = 0;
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
    p.on('console', m => { if (m.type() === 'error') note([['console', '', m.text()]]); });
    const check = async at => { where = at; await p.waitForTimeout(30); await note(await p.evaluate(look)); };
    const tap = s => p.evaluate(q => { const e = document.querySelector(q); if (!e) throw new Error(`no ${q}`); e.click(); }, s);
    if (bark) await p.addInitScript(b => localStorage.setItem('mw-view', JSON.stringify({ bark: b })), bark);
    await p.goto(URL_);
    await p.waitForSelector('[data-a=new]');
    if (zoom) await p.addStyleTag({ content: `html{-webkit-text-size-adjust:${zoom * 100}%}body{font-size:${16 * zoom}px!important}` });
    await check('title');
    await tap('[data-a=thelp]'); await check('help'); await tap('#sheet [data-a=close]');
    await tap('[data-a=new]'); await check('new world');
    await tap('[data-a=wp][data-k=small]'); await tap('[data-a=wp][data-k="125"]'); await tap('[data-a=gen]');
    await p.waitForSelector('[data-a=stopgen]'); await p.waitForTimeout(700); await check('history unfolds');
    await p.waitForSelector('[data-a=wleg]', { timeout: 90000 });
    await check('world map');
    for (const k of await p.evaluate(() => [...document.querySelectorAll('[data-a=layer]')].map(e => e.dataset.k))) { await tap(`[data-a=layer][data-k=${k}]`); await check(`world map ${k}`); }
    await tap('[data-a=finder]'); await check('finder');
    await tap('[data-a=want][data-k=water]'); await tap('[data-a=search]');
    for (let k = 0; k < 400 && !await p.locator('[data-a=pick]').count(); k++) await p.evaluate(j => { const c = document.querySelector('#wmap'), r = c.getBoundingClientRect(), o = { pointerId: 1, bubbles: true, clientX: r.x + r.width * (.1 + (j * .137) % .8), clientY: r.y + r.height * (.15 + (j * .211) % .7) }; c.dispatchEvent(new PointerEvent('pointerdown', o)); c.dispatchEvent(new PointerEvent('pointerup', o)); }, k);
    await check('site');
    await tap('[data-a=pick]'); await check('prepare');
    for (const k of await p.evaluate(() => [...document.querySelectorAll('[data-a=ptab]')].map(e => e.dataset.k))) { await tap(`[data-a=ptab][data-k=${k}]`); await check(`prepare ${k}`); }
    if (await p.locator('[data-a=pmole]').count()) { await tap('[data-a=pmole]'); await check('settler'); }
    // a burrow that has seen some life
    await p.evaluate(async () => {
      const { Bot, start } = await import('./test/bot.js'), U = await import('./src/sim/units.js').catch(() => ({})), Bo = await import('./src/sim/body.js'), V = await import('./src/sim/visitors.js'), S = await import('./src/sim/sim.js');
      const G = start(21), bot = new Bot(G);
      bot.run(75);
      const l = G.units.filter(u => u.k === 'mole' && !u.child);
      for (let k = 0; k < 9; k++) Bo.addWound(G, l[0], 3 + k * 5, 1 + k % 3, ['cut', 'bruise', 'pierce'][k % 3]);
      Bo.refresh(l[0]);
      if (!G.site.traders.length) G.site.traders.push({ civ: G.world.civs.find(c => c.alive).id, d: 5 });
      if (!G.caravan) V.makeCaravan(G);
      for (let k = 0; k < 4000 && !(G.caravan && G.caravan.here); k++) S.tick(G);
      const T = await import('./test/tell.js');
      T.tell(G); T.works(G);
      window.moldwarp.enter(G); window.bot = bot;
      return Object.keys(U).length;
    });
    await check('burrow');
    // walk through the menus: press each kind of control once, and look again after each press
    const LEAVE = ['mretire', 'mquit', 'rejoin', 'delyes', 'mexport', 'import', 'mleave', 'title', 'msave', 'lsave', 'close', 'thelp', 'goto', 'lmap', 'begin', 'wdrop'];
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
    const open = async (a, k) => { await p.evaluate(async ([b, c]) => { const D = await import('./src/ui/dom.js'); if (window.moldwarp.V.tool) window.moldwarp.setTool(null); D.hideSheet(); window.moldwarp.paused = true; D.fire({ dataset: { a: b, k: c }, value: '' }); }, [a, k]); };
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
    console.log(`${name}: walked ${await p.evaluate(() => window.trod.size)} controls`);
    await ctx.close();
  }
  await browser.close();
  const l = [...seen.values()].sort((a, b) => (a.k < b.k ? -1 : 1));
  for (const o of l) console.log(`${o.k} | ${o.where} | ${o.e} | ${o.d} | ${[...o.sizes].join(',')} ×${o.n}`);
  console.log(`${l.length} kinds of fault. Pictures are in ${OUT}`);
  process.exitCode = faults ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
