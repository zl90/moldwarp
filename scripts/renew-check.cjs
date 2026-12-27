// Gives a running server a new world while somebody plays on it, and watches the screen of that player.
// It starts the whole service by itself, with vast worlds, in a folder of its own. The player uses real clicks.
//   node scripts/renew-check.cjs [folder for screenshots]
const { chromium, devices } = require('playwright');
const { spawn, execFileSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');

const OUT = process.argv[2] || join(tmpdir(), 'moldwarp-renew'), DATA = mkdtempSync(join(tmpdir(), 'moldwarp-renew-data-')), root = join(__dirname, '..');
mkdirSync(OUT, { recursive: true });
const env = { ...process.env, DATA, PORT: '8931', FIRST: '8941' };
const tool = (...a) => execFileSync(process.execPath, ['server/world.mjs', ...a], { cwd: root, env }).toString().trim();

async function player(browser, who, device) {
  const c = await browser.newContext({ ...device, serviceWorkers: 'block' }), p = await c.newPage();
  p.on('pageerror', e => { throw e; });
  const tap = async t => { const on = await p.locator('#sheet').isVisible() ? '#sheet button' : 'button'; await p.locator(on).filter({ hasText: new RegExp(`^${t}`) }).locator('visible=true').first().click({ timeout: 15000 }); await p.waitForTimeout(250); };
  const shot = n => p.screenshot({ path: join(OUT, `${who}-${n}.png`) });
  await p.goto('http://localhost:8931/'); await tap('Play');
  await p.getByLabel('Your name', { exact: true }).fill(who); await p.getByLabel('Password', { exact: true }).fill('a long password'); await tap('Create account');
  await p.waitForSelector('#servers button:not([disabled])', { timeout: 30000 }); await shot('1-servers');
  await tap('The Free Burrows'); await p.waitForSelector('.warscr', { timeout: 60000 }); await p.waitForTimeout(800); await shot('2-map');
  await tap('Pick a good place for me'); await p.waitForTimeout(600); await shot('3-place');
  await tap('Start my burrow here'); await p.locator('#bname').fill(`${who}holt`); await p.locator('[data-a=embark]').click();
  await p.waitForSelector('#sheet [data-a=begin]', { timeout: 30000 }); await p.locator('#sheet [data-a=begin]').click(); await p.waitForTimeout(700); await shot('4-burrow');
  return { p, tap, shot, who };
}
const step = t => console.log(`ok   ${t}`);
const seen = async (l, sel, ms = 40000) => { for (const q of l) await q.p.waitForSelector(sel, { timeout: ms, state: 'visible' }); };
const each = async (l, f) => { for (const q of l) await f(q); };

(async () => {
  const service = spawn(process.execPath, ['server/live.mjs'], { cwd: root, env, stdio: ['ignore', 'pipe', 'inherit'] });
  let log = ''; service.stdout.on('data', b => { log += b; });
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (let k = 0; k < 120 && !(await fetch('http://localhost:8931/').catch(() => 0)); k++) await new Promise(ok => { setTimeout(ok, 250); });
    await new Promise(ok => { setTimeout(ok, 6000); });
    const l = [await player(browser, 'Ferne', devices['Pixel 7']), await player(browser, 'Tamsin', { viewport: { width: 1440, height: 900 } })];
    step('two players have a burrow in a vast world');
    const name = () => l[0].p.evaluate(() => window.moldwarp.link.world.name), first = await name();

    console.log(tool('reset', 'free', '--in', '100s', '--why', 'The world becomes larger.'));
    await seen(l, '#ending'); await each(l, q => q.shot('5-countdown'));
    await each(l, async q => { // the bar covers nothing
      const over = await q.p.evaluate(() => { const b = document.querySelector('#ending').getBoundingClientRect(); return [...document.querySelectorAll('#hud button, #screen button')].filter(e => { const r = e.getBoundingClientRect(); return e.id !== 'ending' && r.width && r.top < b.bottom - 1 && r.bottom > b.top + 1 && r.left < b.right && r.right > b.left; }).map(e => e.textContent || e.ariaLabel); });
      assert.deepEqual(over, [], `${q.who}: the bar covers buttons`);
    });
    await each(l, q => q.p.locator('#ending').click()); await seen(l, '#sheet:not([hidden])'); await each(l, q => q.shot('6-about')); step('the bar shows how long is left, and opens the explanation');
    tool('cancel', 'free');
    for (const q of l) await q.p.waitForSelector('#ending', { timeout: 15000, state: 'hidden' });
    step('the bar goes away when the plan is taken back');

    tool('reset', 'free', '--in', '15s', '--why', 'The world becomes larger.');
    await seen(l, '#ending');
    for (const q of l) await q.p.waitForFunction(was => window.moldwarp.link && window.moldwarp.link.world && window.moldwarp.link.world.name !== was, first, { timeout: 90000 });
    await each(l, async q => { await q.p.waitForFunction(() => /^Welcome to/.test(document.querySelector('#sheet h2')?.textContent || ''), null, { timeout: 60000 }); await q.shot('7-welcome'); });
    step(`both players are in the new world, ${await name()}, without signing in again`);
    await each(l, async q => { await q.tap('Read its history'); await q.p.waitForSelector('#sheet.book'); await q.shot('8-history'); await q.p.locator('#sheet .gal button').first().click(); await q.p.waitForTimeout(300); await q.shot('9-page'); await q.p.locator('#sheet [data-a=lback]').click(); await q.p.locator('#sheet [data-a=close]').click(); await q.p.waitForTimeout(300); });
    await l[0].tap('Pick a good place for me'); await l[0].tap('Start my burrow here'); await l[0].p.locator('#bname').fill('New Holt'); await l[0].p.locator('[data-a=embark]').click(); await l[0].p.waitForSelector('#sheet [data-a=begin]', { timeout: 30000 });
    step('a player starts a burrow in the new world');

    const old = /\d{4}-\d\d-\d\d-\d{6}/.exec(tool())[0];
    tool('restore', 'free', old, '--in', '5s');
    for (const q of l) await q.p.waitForFunction(was => window.moldwarp.link && window.moldwarp.link.world && window.moldwarp.link.world.name === was, first, { timeout: 90000 });
    await l[0].p.waitForTimeout(3000); await each(l, q => q.shot('10-back'));
    step('the older world is back');
    console.log(`Screenshots are in ${OUT}`);
  } catch (e) { console.log(`FAIL ${e.stack}\n${log.slice(-1500)}`); process.exitCode = 1; } finally {
    await browser.close(); service.kill('SIGTERM'); await new Promise(ok => { service.on('exit', ok); }); rmSync(DATA, { recursive: true, force: true });
  }
})();
