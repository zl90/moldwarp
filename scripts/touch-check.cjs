// Plays the game through real touches on an emulated phone: set-up, digging, saving, trade, export, import,
// retiring, resettling and playing offline. Needs `npm start` in another terminal and Chrome on the machine.
//   node scripts/touch-check.cjs [address] [folder for screenshots]
const { chromium, devices } = require('playwright');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');

const URL_ = process.argv[2] || 'http://localhost:8080/';
const OUT = process.argv[3] || join(tmpdir(), 'moldwarp-shots');
mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const ctx = await browser.newContext({ ...devices['Pixel 7'], acceptDownloads: true });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.stack));
  const tap = s => p.locator(s).first().tap({ timeout: 8000 });
  const shot = n => p.screenshot({ path: join(OUT, `${n}.png`) });
  const wait = ms => p.waitForTimeout(ms);
  const step = n => console.log(`ok  ${n}`);
  const state = () => p.evaluate(() => { const G = window.moldwarp.G; return G && { tick: G.tick, name: G.name, folk: G.units.filter(u => u.k === 'mole').length, items: G.items.size, dug: G.stats.dug, marks: G.desig.size, shops: G.buildings.size }; });

  await p.goto(URL_);
  await tap('[data-a=new]');
  await p.fill('#seed', 'burrow');
  await tap('[data-a=wp][data-k=small]'); await tap('[data-a=wp][data-k="125"]'); await tap('[data-a=gen]');
  await p.waitForSelector('[data-a=wleg]', { timeout: 90000 });
  await shot('1-world');
  step('a world and its history');

  await tap('[data-a=wleg]'); await wait(200); await shot('2-legends'); await tap('#sheet [data-a=close]');
  await tap('[data-a=finder]'); await tap('[data-a=want][data-k=water]'); await tap('[data-a=want][data-k=metal]'); await tap('[data-a=search]');
  const spot = await p.evaluate(() => { const c = document.querySelector('#wmap').getBoundingClientRect(); return { x: c.x, y: c.y, w: c.width, h: c.height }; });
  let ok = false;
  for (let k = 0; k < 400 && !ok; k++) { // tap about until the land can be settled
    await p.touchscreen.tap(spot.x + spot.w * (.1 + (k * .137) % .8), spot.y + spot.h * (.15 + (k * .211) % .7));
    ok = await p.locator('[data-a=pick]').count() > 0;
  }
  assert.ok(ok, 'found no land to settle');
  await tap('[data-a=pick]'); await tap('[data-a=embark]'); await wait(400); await tap('[data-a=begin]');
  await p.waitForFunction(() => window.moldwarp.G.tick > 5);
  assert.equal((await state()).folk, 7);
  step('seven moles set out');

  await tap('#nav [data-a=dig]'); await tap('[data-a=tpick][data-k=stair]');
  for (let k = 0; k < 4; k++) await tap('[data-a=tdepth][data-k="1"]');
  await p.touchscreen.tap(206, 400); await wait(100);
  assert.ok((await state()).marks >= 4, 'the shaft was not marked');
  await tap('[data-a=zdown]'); await tap('[data-a=zdown]'); await wait(500); await shot('3-marks-in-the-dark');
  const glow = await p.evaluate(() => { // count the pixels of the shaft colour on a level that nobody has seen
    const { V, G } = window.moldwarp, c = document.querySelector('#map'), i = [...G.desig.keys()].find(k => ((k / 9216) | 0) === V.z), x = i % 96, y = ((i / 96) | 0) % 96;
    const d = c.getContext('2d').getImageData(Math.round((x - V.x) * V.ts), Math.round((y - V.y) * V.ts), V.ts, V.ts).data;
    let n = 0;
    for (let k = 0; k < d.length; k += 4) if (d[k + 1] > 150 && d[k + 2] > 150) n++;
    return [G.seen[i], n];
  });
  assert.equal(glow[0], 0); assert.ok(glow[1] > 20, 'a mark on unseen ground does not show');
  await tap('[data-a=zup]'); await tap('[data-a=zup]');
  step('marks show on unseen ground');
  await tap('[data-a=tdone]');
  await tap('[data-a=speed]'); await tap('[data-a=speed]'); await tap('[data-a=speed]');
  await p.evaluate(() => { window.moldwarp.paused = false; });
  await p.waitForFunction(() => window.moldwarp.G.stats.dug > 2, null, { timeout: 60000 });
  await shot('3-shaft');
  step('a shaft is dug');

  await p.evaluate(() => { window.moldwarp.paused = true; }); await wait(100);
  await tap('#nav [data-a=more]'); await tap('[data-a=menu]'); await tap('[data-a=msave]'); await wait(600);
  const before = await state();
  await p.reload(); await wait(500); await tap('[data-a=cont]'); await p.waitForFunction(() => window.moldwarp.G);
  assert.deepEqual(await state(), before);
  step('save, reload and continue');

  await tap('#nav [data-a=more]'); await tap('[data-a=menu]');
  const [file] = await Promise.all([p.waitForEvent('download'), tap('[data-a=mexport]')]);
  const path = join(OUT, file.suggestedFilename());
  await file.saveAs(path);
  await tap('[data-a=mleave]'); await p.waitForSelector('[data-a=import]');
  const [pick] = await Promise.all([p.waitForEvent('filechooser'), tap('[data-a=import]')]);
  await pick.setFiles(path);
  await p.waitForFunction(() => window.moldwarp.G);
  assert.deepEqual(await state(), before);
  step(`export and import (${file.suggestedFilename()})`);

  // the core sample, pulling a sheet away, the back button of the phone, and the kind of bark
  const core = await p.locator('#core canvas').boundingBox(), level = () => p.evaluate(() => window.moldwarp.V.z);
  await p.touchscreen.tap(core.x + 15, core.y + core.height - 2); assert.equal(await level(), 0);
  await p.touchscreen.tap(core.x + 15, core.y + 2); assert.equal(await level(), 31);
  const open = () => p.evaluate(() => !document.querySelector('#sheet').hidden);
  await tap('#nav [data-a=folk]'); assert.ok(await open()); await wait(300);
  const cdp = await ctx.newCDPSession(p), head = await p.locator('#sheet h2').boundingBox(), finger = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: head.x + 30, y }] });
  await finger('touchStart', head.y + 10); for (let k = 1; k < 9; k++) await finger('touchMove', head.y + 10 + k * 20); await finger('touchEnd');
  assert.ok(!await open(), 'the sheet was not pulled away');
  await tap('#nav [data-a=more]'); await tap('[data-a=opts]'); await tap('[data-a=sbark][data-k=alder]');
  await p.goBack(); assert.equal(await p.locator('#sheet h2').innerText(), 'More'); await p.goBack(); assert.ok(!await open());
  await tap('#nav [data-a=dig]'); await p.goBack(); assert.equal(await p.locator('#tool').count(), 0);
  await p.goBack(); assert.equal(await p.locator('#sheet h2').innerText(), 'Save and leave'); await tap('#sheet [data-a=close]');
  assert.deepEqual(await state(), before);
  assert.equal(await p.evaluate(() => document.documentElement.dataset.bark), 'alder');
  await p.evaluate(() => { const V = window.moldwarp.V; V.z = Math.floor(window.moldwarp.G.start / 9216); });
  step('core sample, pull to close, back button, dark pages');

  // a post, goods and a caravan, placed by script so that the check is quick, then a deal through the menus
  await p.evaluate(async () => {
    const G = window.moldwarp.G, C = await import('./src/sim/core.js'), S = await import('./src/sim/sim.js'), { canPlace, placeBuilding, complete } = await import('./src/sim/build.js'), { makeCaravan } = await import('./src/sim/visitors.js'), { M } = await import('./src/data.js');
    let b = null;
    for (let r = 2; r < 25 && !b; r++) for (let a = -r; a <= r && !b; a++) for (const [dx, dy] of [[a, r], [a, -r], [r, a], [-r, a]]) { const x = C.X(G.start) + dx, y = C.Y(G.start) + dy, z = C.Z(G.start); if (!b && canPlace(G, 'post', x, y, z).tiles) b = placeBuilding(G, 'post', x, y, z); }
    complete(G, b);
    for (let k = 0; k < 6; k++) C.addItem(G, 'trinket', M.gold, G.start, { q: 3 });
    if (!G.site.traders.length) G.site.traders.push({ civ: G.world.civs.find(c => c.alive).id, d: 5 });
    makeCaravan(G);
    for (let k = 0; k < 4000 && !(G.caravan && G.caravan.here); k++) S.tick(G);
  });
  await tap('#nav [data-a=more]'); await tap('[data-a=trade]'); await wait(200); await shot('4-trade');
  const items = (await state()).items;
  await tap('[data-a=tbuy]'); await tap('[data-a=tcat][data-k=goods]'); await tap('[data-a=tsell][data-n="1000000"]'); await wait(100); await tap('[data-a=tdeal]'); await wait(200);
  assert.ok(await p.evaluate(() => window.moldwarp.G.stats.trades > 0), 'the deal was not struck');
  assert.notEqual((await state()).items, items);
  step('a trade');

  await p.evaluate(async () => { const G = window.moldwarp.G; window.told = (await import('./test/tell.js')).tell(G); window.moldwarp.paused = true; document.querySelector('#sheet').hidden = true; });
  const tale = async a => { await tap('#nav [data-a=more]'); await tap(`#sheet [data-a=${a}]`); }, G_ = fn => p.evaluate(`(G => ${fn})(window.moldwarp.G)`);
  await tale('triddle'); await shot('7-riddle');
  await tap('#sheet [data-a=taim]'); await wait(300);
  const port = p.viewportSize();
  await p.touchscreen.tap(port.width / 2, port.height / 2); await wait(200);
  assert.ok(await G_('G.riddle.mark >= 0'), 'no search mark'); await shot('8-search');
  await tap('[data-a=tdone]');
  await tale('tlord'); await shot('9-warlord'); await tap('#sheet [data-a=tturnip]');
  assert.equal(await G_('G.lord.plan'), 'march'); await tap('#sheet [data-a=close]');
  await tale('toath'); await tap('#sheet [data-a=bld]'); await tap('#sheet [data-a=bring]');
  assert.ok(await G_('[...G.buildings.values()].some(b => b.type === "bell" && b.pull)')); await tap('#sheet [data-a=close]');
  await tale('ttap'); await shot('10-tapestry'); await tap('#sheet [data-a=close]');
  await tale('tgreat'); await shot('11-table'); await tap('#sheet [data-a=close]');
  await tap('#nav [data-a=more]'); await tap('[data-a=menu]'); await tap('[data-a=msave]'); await wait(500);
  const told = await p.evaluate(async () => { const { listSaves, get } = await import('./src/store.js'); const l = await listSaves(), o = await get(l[0].id) || await get(`save:${l[0].id}`); return o ? { step: o.riddle.step, plan: o.lord.plan } : Object.keys(l[0]); });
  assert.deepEqual(told, { step: 0, plan: 'march' }, 'the tales are not in the save');
  step('riddle, warlord, bell, tapestry and table by touch');

  await p.evaluate(() => { document.querySelector('#sheet').hidden = true; });
  await tap('#side [data-a=look]'); await wait(200); await shot('5-ascii'); await tap('#side [data-a=look]');
  await tap('#nav [data-a=more]'); await tap('[data-a=menu]'); await tap('[data-a=mretire]'); await tap('[data-a=rejoin]');
  await p.waitForSelector('[data-a=wleg]');
  assert.equal(await state(), null);
  assert.ok(await p.evaluate(async n => { const { get } = await import('./src/store.js'); const w = await get('world'); return w.sites.some(s => s.n === n && !s.player && s.pop > 0); }, before.name), 'the retired burrow is not on the map');
  ok = false;
  for (let k = 7; k < 400 && !ok; k++) { await p.touchscreen.tap(spot.x + spot.w * (.1 + (k * .137) % .8), spot.y + spot.h * (.15 + (k * .211) % .7)); ok = await p.locator('[data-a=pick]').count() > 0; }
  await tap('[data-a=pick]'); await tap('[data-a=embark]'); await wait(400); await tap('[data-a=begin]');
  await p.waitForFunction(() => window.moldwarp.G && window.moldwarp.G.tick > 5);
  step('retire, then settle in the same world again');

  await tap('#nav [data-a=more]'); await tap('[data-a=menu]'); await tap('[data-a=mquit]'); await tap('[data-a=rejoin]');
  await p.waitForSelector('[data-a=wleg]');
  step('abandon');

  await p.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; });
  await p.reload(); await wait(800);
  await ctx.setOffline(true);
  await p.reload(); await p.waitForSelector('[data-a=oldworld]');
  await tap('[data-a=oldworld]'); await p.waitForSelector('[data-a=wleg]');
  await shot('6-offline');
  step('offline');

  assert.deepEqual(errs, []);
  await browser.close();
  console.log(`No page errors. Screenshots are in ${OUT}`);
})().catch(e => { console.error(e); process.exit(1); });
