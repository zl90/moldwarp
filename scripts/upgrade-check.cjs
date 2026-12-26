// A returning player: plays an old version from the git history, which could still be played alone, saves, and comes back after
// the live version was published on the same address. The new files must arrive, the old saves must stay where they are, and the
// offline game, which lives beside this one on the same host, must open them.
// Needs Chrome on the machine, and the repository moldwarp-offline beside this one, or its folder in OFFLINE.
//   node scripts/upgrade-check.cjs [commits, b004b7b,a6cfe20]
const { chromium, devices } = require('playwright');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, mkdirSync, rmSync, readFileSync, existsSync } = require('node:fs');
const { join, extname, normalize } = require('node:path');
const { tmpdir } = require('node:os');
const http = require('node:http');

const root = join(__dirname, '..'), commits = (process.argv[2] || 'b004b7b,a6cfe20').split(','), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const now = readFileSync(join(root, 'src/version.js'), 'utf8').match(/'([\d.]+)'/)[1], tmp = mkdtempSync(join(tmpdir(), 'moldwarp-old-'));
const alone = process.env.OFFLINE || join(root, '..', 'moldwarp-offline');
if (!existsSync(join(alone, 'index.html'))) { console.error(`The offline game is not in ${alone}. Clone zl90/moldwarp-offline there, or set OFFLINE.`); process.exit(1); }
let bad = 0;
const ok = (good, what) => { if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${what}`); };
(async () => {
  for (const commit of commits) {
    const old = join(tmp, commit);
    mkdirSync(old);
    execFileSync('tar', ['-x', '-C', old], { input: execFileSync('git', ['archive', commit], { cwd: root, maxBuffer: 1 << 28 }) });
    let from = old, up = true;
    const web = http.createServer((q, r) => { if (!up) { q.socket.destroy(); return; }
      let p = normalize(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const other = p.startsWith('/moldwarp-offline/');
      try { const b = other ? readFileSync(join(alone, p.slice(17))) : readFileSync(join(from, p)); r.writeHead(200, { 'content-type': T[extname(p)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); r.end(b); } catch { r.writeHead(404); r.end(); } });
    await new Promise(r => { web.listen(0, r); });
    const url = `http://localhost:${web.address().port}/`, beside = `${url}moldwarp-offline/`, b = await chromium.launch({ channel: 'chrome' }), c = await b.newContext({ ...devices['Pixel 7'] }), p = await c.newPage(), tap = async s => { await p.locator(s).first().tap({ timeout: 8000 }); await p.waitForTimeout(150); };
    p.on('pageerror', e => ok(false, `${commit}: no error in the page: ${e.stack.split('\n').slice(0, 4).join(' ')}`));
    await p.goto(url);
    const was = await p.evaluate(async () => { // a burrow of forty days, saved by the old version itself
      const { start, Bot } = await import('./test/bot.js'), Store = await import('./src/store.js'), { strip, folk } = await import('./src/sim/core.js'), G = start(8, 'balanced'), bot = new Bot(G);
      bot.run(40);
      await Store.putSave(G.id, { name: G.name, sub: 'an old burrow' }, strip(G)); await Store.set('world', G.world);
      return { tick: G.tick, folk: folk(G).length, items: G.items.size, name: G.name };
    });
    let realm = null;
    { // and a realm of their own
      await p.reload(); await tap('[data-a=online]'); await tap('[data-a=r_new]'); await p.waitForSelector('.warscr', { timeout: 120000 }); await p.waitForTimeout(400);
      await tap('[data-a=r_spot]'); await tap('[data-a=r_settle]'); await tap('[data-a=embark]'); await p.waitForSelector('#sheet [data-a=begin]'); await tap('#sheet [data-a=begin]');
      await p.evaluate(async () => { (await import('./src/ui/state.js')).V.autoPause = false; const { arm } = await import('./test/realm-kit.js'), L = moldwarp.link; arm(L.wire.core, L.side, 15); L.wire.send({ k: 'sync' }); });
      await p.waitForFunction(() => moldwarp.G && moldwarp.G.squads.length === 3); await p.evaluate(() => { const L = moldwarp.link; L.ask('raise', { squads: moldwarp.G.squads.slice(0, 2).map(s => s.id) }); });
      await p.waitForFunction(() => moldwarp.link.all('h').some(h => h.side === moldwarp.link.side)); await p.waitForTimeout(1500);
      realm = await p.evaluate(async () => { await moldwarp.saveRealm(); return { t: moldwarp.link.t, name: moldwarp.G.name, men: moldwarp.link.all('h').find(h => h.side === moldwarp.link.side).c }; });
    }
    const worker = () => p.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; }); // the page does so by itself, but only over HTTPS
    await worker(); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 });
    from = root; // the new version is published
    await p.reload(); await worker(); await p.waitForTimeout(2500); await p.reload(); await p.waitForTimeout(800);
    ok(await p.evaluate(async () => (await import('./src/version.js')).VERSION) === now, `${commit}: version ${now} arrives`);
    const caches_ = await p.evaluate(() => caches.keys());
    ok(caches_.length === 1, `${commit}: the old files are cleared away (${caches_})`);
    ok(await p.locator('[data-a=online]').count() === 1 && await p.locator('a[href*=moldwarp-offline]').count() > 0, `${commit}: the title leads to the servers and to the offline game`);
    up = false; web.closeAllConnections();
    await p.reload(); await p.waitForTimeout(800);
    ok(await p.locator('[data-a=online]').count() === 1, `${commit}: the page opens without a network`);
    await tap('[data-a=online]'); await p.waitForSelector('#daddr', { timeout: 15000 }).catch(() => {});
    ok(await p.locator('#daddr').count() === 1, `${commit}: and says that no servers were found`);
    up = true;
    await p.goto(beside); await p.waitForTimeout(500); await tap('[data-a=cont]'); await p.waitForFunction(() => window.moldwarp.G, null, { timeout: 15000 }).catch(() => {});
    const then = await p.evaluate(async () => { const G = moldwarp.G, { folk } = await import('./src/sim/core.js'); return G && { tick: G.tick, folk: folk(G).length, items: G.items.size, name: G.name }; });
    ok(then && then.name === was.name && then.folk === was.folk && then.tick - was.tick < 40, `${commit}: the old save opens in the offline game (${JSON.stringify(was)} and ${JSON.stringify(then)})`);
    const late = await p.evaluate(async () => { moldwarp.paused = true; const G = moldwarp.G, { tick } = await import('./src/sim/sim.js'), { check } = await import('./test/helpers.js').catch(() => ({})); let k = 0; for (; k < 60 * 600 && !G.over; k++) tick(G); if (check) check(G); return `${k / 600} days more, ${G.units.filter(u => u.k === 'mole').length} folk, riddle ${!!G.riddle}, lord ${!!G.lord}`; }).catch(e => { ok(false, `${commit}: ${e.message.slice(0, 600)}`); return 0; });
    ok(!!late, `${commit}: the old burrow lives on: ${late}`);
    for (const a of ['folk', 'more', 'build']) if (await p.locator(`#nav [data-a=${a}]`).count()) { await tap(`#nav [data-a=${a}]`); await p.keyboard.press('Escape'); await p.evaluate(() => { document.querySelector('#sheet').hidden = true; }); }
    {
      await p.evaluate(() => { moldwarp.G.over = true; }); // so that leaving writes nothing over the save
      await p.reload(); await tap('[data-a=online]'); await tap('[data-a=r_local]'); await p.waitForSelector('.warscr'); await p.waitForTimeout(400);
      const r = await p.evaluate(() => ({ t: moldwarp.link.t, men: (moldwarp.link.all('h').find(h => h.side === moldwarp.link.side) || {}).c }));
      ok(r.men === realm.men && r.t >= realm.t, `${commit}: the old war opens with its host (${JSON.stringify(realm)} and ${JSON.stringify(r)})`);
      await tap('[data-a=r_home]'); await p.waitForFunction(() => moldwarp.G); await p.evaluate(() => moldwarp.pace(8)); await p.waitForTimeout(6000);
      ok(await p.evaluate(() => moldwarp.link.faults) === 0, `${commit}: the old war goes on`);
      await p.evaluate(() => moldwarp.saveRealm());
    }
    await new Promise(r => { setTimeout(r, 500); });
    await worker(); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 });
    const both = await p.evaluate(() => caches.keys());
    ok(both.length === 2, `${commit}: each game keeps its own files (${both})`);
    up = false; web.closeAllConnections();
    await p.reload(); await p.waitForTimeout(800);
    await tap('[data-a=cont]'); ok(await p.waitForFunction(() => window.moldwarp.G, null, { timeout: 9000 }).then(() => true, () => false), `${commit}: a save opens in the offline game without a network`);
    await b.close(); web.close();
  }
  rmSync(tmp, { recursive: true, force: true });
  process.exit(bad ? 1 : 0);
})();
