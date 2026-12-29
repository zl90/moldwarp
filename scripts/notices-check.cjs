// Checks the notices at the left edge in a real browser: they stay, they open their page, the X closes them, and they survive a new page.
// The realm runs inside the page. Needs `npm run pages` in another terminal and Chrome on the machine.
//   node scripts/notices-check.cjs [address] [folder for screenshots]
const { chromium } = require('playwright');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');

const URL_ = process.argv[2] || 'http://localhost:8080/', OUT = process.argv[3] || join(tmpdir(), 'moldwarp-notices');
mkdirSync(OUT, { recursive: true });
const SIZES = { phone: [412, 839, 1], tiny: [320, 568, 1], wide: [740, 360, 1], desk: [1366, 768, 0] };

async function one(browser, name, [width, height, touch]) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.stack));
  const tap = s => (touch ? p.locator(s).first().tap({ timeout: 8000 }) : p.locator(s).first().click({ timeout: 8000 }));
  const until = (fn, what) => p.waitForFunction(fn, null, { timeout: 20000, polling: 50 }).catch(() => assert.fail(`${name}: ${what}`));
  const shot = n => p.screenshot({ path: join(OUT, `${name}-${n}.png`) }), rows = () => p.locator('#notes .note').allInnerTexts();
  const behind = async fn => {
    await p.evaluate(`(async () => { window.pace(0); const G = window.home(); G.looking = 0; await (${fn})(G); G.looking = 1; window.was = window.moldwarp.G; window.sync(); })()`);
    await until(() => window.moldwarp.G !== window.was, 'the changed burrow never came');
  };
  await p.goto(URL_); await p.waitForSelector('[data-a=online]');
  await p.evaluate(async () => (await import('./test/page.js')).realmHere()); await p.waitForSelector('.warscr', { timeout: 120000 });
  for (const s of ['[data-a=r_spot]', '[data-a=r_settle]', '[data-a=embark]', '#sheet [data-a=begin]']) await tap(s);
  await until(() => window.moldwarp.G && window.moldwarp.G.tick > 5, 'the clock stands still');
  assert.deepEqual(await rows(), []);

  await behind(async G => {
    const u = G.units.filter(q => q.k === 'mole');
    G.petitions.push({ id: 9001, k: 'join', who: u[0].id, side: [], t: G.tick, n: `${u[0].name}, a mouse bard, wants to live here for good.` });
  });
  await until(() => document.querySelectorAll('#notes .note').length === 1, 'no notice of the request'); await shot('1-request');
  await p.evaluate(() => window.pace(4)); await p.waitForTimeout(13000); // longer than any toast
  assert.equal((await rows()).length, 1); assert.equal(await p.locator('#toasts .toast').count(), 0, 'a toast stayed');
  await tap('#notes [data-a=nopen]'); await p.waitForSelector('#sheet [data-a=pyes]'); await shot('2-opened');
  await tap('#sheet [data-a=close]'); await p.waitForTimeout(1500);
  assert.deepEqual(await rows(), [], 'an opened notice came back');

  await behind(async G => {
    const u = G.units.filter(q => q.k === 'mole');
    G.caravan = { civ: 0, name: 'The Hill Folk', here: true, leaving: false, leave: G.tick + 5000, goods: [], mood: 3, want: 'food' }; // no trader walks here, so it stays only while the clock stands
    G.petitions.push({ id: 9002, k: 'temple', god: 0, side: [], t: G.tick, n: '6 followers of the Lantern-Keeper ask for a temple of their own.' });
    G.log.push({ t: G.tick, txt: 'Food is almost gone. Your moles will gather wild plants, but you need more farm plots or hot meals soon.', lvl: 2, i: G.start, k: 'news' });
    for (const k of [1, 2, 3]) G.dead.push({ id: 5000 + k, n: `Moss ${k}`, how: 'bled to death', t: G.tick, rest: 0 });
    u[1].hum = { shop: 'loom', lab: 'weave', needs: [['cloth']], end: G.tick + 9000, kind: 'bright', lack: 'a weaver’s nook' };
  });
  const room = height < 521 ? 2 : 3;
  await until(`document.querySelectorAll('#notes .note').length === ${room - 1} && !!document.querySelector('#notes > button')`, 'the stack is not right'); await shot('3-stack');
  const faults = await p.evaluate(() => {
    const out = [], hud = [...document.querySelectorAll('#notes button')], other = [...document.querySelectorAll('#side button, #core, #ways button, #nav button, #top')];
    const box = e => e.getBoundingClientRect(), meet = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    for (const e of hud) {
      const r = box(e), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!e.contains(hit)) out.push(`covered: ${e.innerText}`);
      if (r.width < 34 || r.height < 34) out.push(`small: ${e.innerText} ${r.width}x${r.height}`);
      if (r.right > window.innerWidth || e.scrollWidth > e.clientWidth + 1) out.push(`too wide: ${e.innerText}`);
      for (const o of other) if (box(o).width && meet(r, box(o))) out.push(`${e.innerText} lies on ${o.id || o.dataset.a}`);
    }
    return out;
  });
  assert.deepEqual(faults, [], name);
  await tap('#nav [data-a=dig]'); await until(() => !document.querySelector('#notes .note') && !!document.querySelector('#notes [data-a=notices]'), 'the stack covers the map while a tool is open'); await shot('4-tool'); await tap('[data-a=tdone]'); await p.waitForSelector('#notes .note');
  const first = (await rows())[0];
  if (touch) await tap('#notes [data-a=nshut]'); else await p.locator('#notes .note').first().click({ button: 'right' });
  await p.waitForTimeout(300); assert.ok(!(await rows()).includes(first), 'the notice did not close');
  await tap('#notes > [data-a=notices]'); await p.waitForSelector('#sheet .note'); await p.waitForTimeout(250); await shot('5-page');
  const n = await p.locator('#sheet .note').count(); await tap('#sheet [data-a=nshut]'); await p.waitForTimeout(200); assert.equal(await p.locator('#sheet .note').count(), n - 1);
  const kept = await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('mw-notices')))[0]); assert.ok(Object.keys(kept.kept).length >= 1 && kept.gone.length >= 2, 'nothing was remembered');
  await tap('#sheet [data-a=nclear]'); await tap('#sheet [data-a=close]'); await p.waitForTimeout(500); assert.equal(await p.locator('#notes button').count(), 0);
  await tap('#ways [data-a=wmap]'); await p.waitForSelector('.warscr'); await p.waitForTimeout(300); assert.ok(!await p.locator('#notes').isVisible());
  assert.deepEqual(errs, []);
  console.log(`ok  ${name}`);
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  for (const [n, s] of Object.entries(SIZES)) await one(browser, n, s);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
