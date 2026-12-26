// Builds a burrow through real touches on an emulated phone: the way in, digging, the map, a trade, the tales, a tower and a wall.
// The realm runs inside the page (test/page.js), so that the check can hurry it. Needs `npm run pages` in another terminal and Chrome on the machine.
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
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.stack));
  const tap = s => p.locator(s).first().tap({ timeout: 8000 });
  const shot = n => p.screenshot({ path: join(OUT, `${n}.png`) });
  const wait = ms => p.waitForTimeout(ms);
  const step = n => console.log(`ok  ${n}`);
  const state = () => p.evaluate(() => { const G = window.moldwarp.G; return G && { tick: G.tick, name: G.name, folk: G.units.filter(u => u.k === 'mole').length, items: G.items.size, dug: G.stats.dug, marks: G.desig.size, shops: G.buildings.size }; });

  // Every order goes to the realm and comes back, so a check waits for what it hopes for.
  const until = async (fn, what, ms = 20000) => { try { await p.waitForFunction(fn, null, { timeout: ms, polling: 50 }); } catch { await shot('fault'); assert.fail(what); } };
  const G_ = (fn, what, ms) => until(`(G => ${fn})(window.moldwarp.G)`, what, ms);
  // Changes the burrow behind the back of the page, and waits until the page has fetched it again.
  const behind = async fn => {
    await p.evaluate(`(async () => { window.pace(0); const G = window.home(); G.looking = 0; window.got = await (${fn})(G); G.looking = 1; window.was = window.moldwarp.G; window.sync(); })()`);
    await until(() => window.moldwarp.G !== window.was, 'the changed burrow never came');
    await p.evaluate(() => { window.pace(1); });
    return p.evaluate(() => window.got);
  };

  await p.goto(URL_); await p.waitForSelector('[data-a=online]'); await shot('1-title');
  await p.evaluate(async () => (await import('./test/page.js')).realmHere());
  await p.waitForSelector('.warscr', { timeout: 120000 }); await wait(300); await shot('2-world');
  await tap('[data-a=r_spot]'); await tap('[data-a=r_settle]'); await tap('[data-a=embark]'); await p.waitForSelector('#sheet [data-a=begin]'); await tap('#sheet [data-a=begin]');
  await G_('G.tick > 5', 'the clock stands still');
  assert.equal((await state()).folk, 7);
  step('seven moles set out');

  await tap('#nav [data-a=dig]'); await tap('[data-a=tpick][data-k=stair]');
  for (let k = 0; k < 4; k++) await tap('[data-a=tdepth][data-k="1"]');
  await p.touchscreen.tap(206, 400);
  await G_('G.desig.size >= 4', 'the shaft was not marked');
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
  await p.evaluate(() => window.pace(8)); await G_('G.stats.dug > 2', 'nobody dug', 90000); await p.evaluate(() => window.pace(1));
  await shot('3-shaft');
  step('a shaft is dug');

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
  await p.goBack(); await p.waitForSelector('.warscr'); await wait(200); await tap('[data-a=r_home]'); await until(() => !document.querySelector('.warscr') && window.moldwarp.G, 'the burrow did not open again');
  assert.equal(await p.evaluate(() => document.documentElement.dataset.bark), 'alder');
  await p.evaluate(() => { const V = window.moldwarp.V; V.z = Math.floor(window.moldwarp.G.start / 9216); });
  step('core sample, pull to close, back button, dark pages');

  // a post, goods and a caravan, placed by script so that the check is quick, then a deal through the menus
  await behind(async G => {
    const C = await import('./src/sim/core.js'), S = await import('./src/sim/sim.js'), { canPlace, placeBuilding, complete } = await import('./src/sim/build.js'), { makeCaravan } = await import('./src/sim/visitors.js'), { M } = await import('./src/data.js');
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
  await tap('[data-a=tbuy]'); await tap('[data-a=tcat][data-k=goods]'); await tap('[data-a=tsell][data-n="1000000"]'); await wait(100); await tap('[data-a=tdeal]');
  await G_('G.stats.trades > 0', 'the deal was not struck');
  assert.notEqual((await state()).items, items);
  step('a trade');

  await p.evaluate(() => { document.querySelector('#sheet').hidden = true; });
  await behind(async G => { (await import('./test/tell.js')).tell(G); });
  const tale = async a => { await tap('#nav [data-a=more]'); await tap(`#sheet [data-a=${a}]`); };
  await tale('triddle'); await shot('7-riddle');
  await tap('#sheet [data-a=taim]'); await wait(300);
  const port = p.viewportSize();
  await p.touchscreen.tap(port.width / 2, port.height / 2); await wait(200);
  await G_('G.riddle.mark >= 0', 'no search mark'); await shot('8-search');
  await tap('[data-a=tdone]');
  await tale('tlord'); await shot('9-warlord'); await tap('#sheet [data-a=tturnip]');
  await G_('G.lord.plan === "march"', 'the warlord did not march'); await tap('#sheet [data-a=close]');
  await tale('toath'); await tap('#sheet [data-a=bld]'); await tap('#sheet [data-a=bring]');
  await G_('[...G.buildings.values()].some(b => b.type === "bell" && b.pull)', 'nobody will pull the bell'); await tap('#sheet [data-a=close]');
  await tale('ttap'); await shot('10-tapestry'); await tap('#sheet [data-a=close]');
  await tale('tgreat'); await shot('11-table'); await tap('#sheet [data-a=close]');
  step('riddle, warlord, bell, tapestry and table by touch');

  // a whole building: choose the plan, drag it, change its size, turn it, set it down, and watch it rise
  await tap('#nav [data-a=build]'); await tap('[data-a=bgrp][data-k=Plans]'); await wait(200); await shot('12-plans');
  await tap('[data-a=plan][data-k=tower]'); await wait(300);
  const plan = () => p.evaluate(() => { const { V } = window.moldwarp, q = V.plan; return q && { x: q.x0, y: q.y0, w: q.w, why: q.why, px: [(q.x0 + q.w / 2 - V.x) * V.ts, (q.y0 + q.h / 2 - V.y) * V.ts].map(v => v * V.css / V.ts) }; });
  let q = await plan();
  assert.ok(q && !q.why, 'no room was found for a tower');
  const [mx, my] = q.px, box = await p.locator('#map').boundingBox(), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', box.x + mx, box.y + my); for (let k = 1; k < 7; k++) await touch('touchMove', box.x + mx - k * 12, box.y + my - k * 6); await touch('touchEnd'); await wait(150);
  const moved = await plan();
  assert.ok(moved.x < q.x, `the plan did not follow the finger: ${JSON.stringify([q, moved])}`);
  await tap('[data-a=psize][data-k=a][data-v="1"]'); await wait(100); assert.equal((await plan()).w, q.w + 2);
  await tap('[data-a=psize][data-k=a][data-v="-1"]'); await tap('[data-a=pturn]'); await tap('[data-a=pfind]'); await wait(200);
  assert.equal((await plan()).why, ''); await shot('13-tower-plan');
  await tap('[data-a=pbuild]');
  await G_('G.works.filter(w => w.kind === "tower").length === 1', 'the tower was not planned');
  await tap('#nav [data-a=build]'); await tap('[data-a=bgrp][data-k=Plans]'); await tap('[data-a=work]'); await wait(200); await shot('14-work');
  await tap('#sheet [data-a=whold]'); await G_('G.works[0].paused', 'the work did not pause');
  await tap('#sheet [data-a=whold]'); await G_('!G.works[0].paused', 'the work did not go on');
  await tap('#sheet [data-a=whands][data-k="2"]'); await G_('G.works[0].hands === 2', 'the number of hands did not change');
  await p.fill('#wname', 'The Heron Tower'); await p.locator('#wname').blur(); 
  await G_('G.works[0].name === "The Heron Tower"', 'the name did not change'); await tap('#sheet [data-a=close]');
  // the folk raise it with their own paws, and the clock runs fast so that the check stays short
  const raised = await behind(async G => {
    const C = await import('./src/sim/core.js'), S = await import('./src/sim/sim.js'), K = await import('./src/sim/works.js'), at = C.meeting(G);
    G.peace = true;
    for (let k = 0; k < 260; k++) C.addItem(G, 'block', 'granite', at);
    for (const [t, m] of [['door', 'oak'], ['cloth', 'linen'], ['lantern', 'iron'], ['chest', 'oak'], ['bed', 'oak']]) for (let k = 0; k < 4; k++) C.addItem(G, t, m, at);
    for (const u of C.folk(G)) { u.sk.build = 9000; u.lab.build = 1; }
    const w = G.works[0];
    for (let k = 0; k < 30000 && !w.done; k++) { if (k % 40 === 0) for (const u of C.folk(G)) { u.hu = u.th2 = u.ti = u.stress = 0; u.asleep = false; } S.tick(G); }
    return { done: !!w.done, block: w.block, stage: w.stage, ...K.progress(G, w) };
  });
  assert.ok(raised.done, `the folk did not finish the tower: ${JSON.stringify(raised)}`);
  await p.evaluate(() => { window.moldwarp.goto(window.moldwarp.G.works[0].at); }); await wait(400); await shot('15-tower');
  await tap('#side [data-a=zup]'); await wait(200); await shot('16-tower-top');
  // a run of wall, three levels high and round the edge only
  await tap('#nav [data-a=build]'); await tap('[data-a=bgrp][data-k=Castle]'); await wait(150); await shot('17-castle-tab');
  await tap('[data-a=place][data-k=wall]'); await tap('[data-a=thigh][data-k="1"]'); await tap('[data-a=thigh][data-k="1"]'); await tap('[data-a=tring]'); await wait(150); await shot('18-wall-run');
  assert.deepEqual(await p.evaluate(() => { const t = window.moldwarp.V.tool; return [t.type, t.high, !!t.ring]; }), ['wall', 3, true]);
  await tap('[data-a=tdone]');
  step('a tower planned, moved, turned, built and named by touch');

  await p.evaluate(() => { document.querySelector('#sheet').hidden = true; });
  await tap('#side [data-a=look]'); await wait(200); await shot('5-ascii'); await tap('#side [data-a=look]');
  assert.equal(await p.evaluate(() => window.moldwarp.link.faults), 0, 'the copy went astray');
  await tap('#nav [data-a=more]'); await tap('[data-a=r_leave]');await wait(400); await shot('19-leave'); await tap('#sheet [data-a=title]'); await p.waitForSelector('[data-a=online]');
  step('both kinds of picture, and the way out');

  assert.deepEqual(errs, []);
  await browser.close();
  console.log(`No page errors. Screenshots are in ${OUT}`);
})().catch(e => { console.error(e); process.exit(1); });
