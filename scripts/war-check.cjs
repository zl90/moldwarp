// Plays the shared war in a real browser: a realm on the device, a host, a march, a battle with orders, a raid at home,
// and saving. With the address of a server it also plays two people against each other.
// Needs `npm start` in another terminal and Chrome on the machine.
//   node scripts/war-check.cjs [address] [folder for screenshots]
//   node scripts/war-check.cjs --server [folder for screenshots]
//   node scripts/war-check.cjs --allies [folder for screenshots]   two devices in one burrow, and a friend who fights beside them
// WITH=webkit or WITH=firefox,webkit plays it in other browsers, one for each player (chrome when absent).
const { chromium, firefox, webkit, devices } = require('playwright');
const { mkdirSync, mkdtempSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { pathToFileURL } = require('node:url');

const served = process.argv[2] === '--server', allied = process.argv[2] === '--allies', address = (!served && !allied && process.argv[2]) || 'http://localhost:8080/';
const OUT = process.argv[3] || join(tmpdir(), 'moldwarp-war');
mkdirSync(OUT, { recursive: true });
let bad = 0, shots = 0;
const names = (process.env.WITH || 'chrome').split(','), open_ = [];
async function screen(k, phone) { // a phone in the k-th browser
  const n = names[k % names.length], b = await { chrome: chromium, firefox, webkit }[n].launch(n === 'chrome' ? { channel: 'chrome' } : {}), d = { ...devices[n === 'webkit' ? 'iPhone 13' : phone] };
  if (n === 'firefox') delete d.isMobile; // Firefox cannot pretend to be a phone, but it knows touch
  open_.push(b);
  return b.newContext({ ...d, serviceWorkers: 'block' });
}
const ok = (good, what) => { if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${what}`); };

function hand(p, who) { // what a finger can do. The notice about a ResizeObserver loop only says that a size changed twice in one frame
  p.on('pageerror', e => /ResizeObserver loop/.test(e.message) || ok(false, `${who}: no error in the page: ${e.message} ${e.stack.split('\n').slice(0, 4).join(' ')}`));
  p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) ok(false, `${who}: nothing in the console: ${m.text()}`); });
  const wait = ms => p.waitForTimeout(ms), tap = async (s, o = {}) => { await p.locator(s).first().tap({ timeout: 8000, ...o }); await wait(120); };
  const until = async (fn, arg, what, ms = 60000) => { try { await p.waitForFunction(fn, arg, { timeout: ms, polling: 100 }); ok(true, `${who}: ${what}`); } catch { await shot(`fault-${what}`); ok(false, `${who}: ${what}`); throw new Error(what); } };
  const shot = n => p.screenshot({ path: join(OUT, `${String(++shots).padStart(2, '0')}-${who}-${n.replace(/[^\w]+/g, '-')}.png`) });
  // The place on the screen of a tile of the map under the view, on the level that shows.
  const spot = i => p.evaluate(async q => { const { V } = await import('./src/ui/state.js'), r = Math.min(3, devicePixelRatio), x = q % 96, y = Math.floor(q / 96) % 96; return [(x + .5 - V.x) * V.ts / r, (y + .5 - V.y) * V.ts / r]; }, i);
  const touch = async i => { const [x, y] = await spot(i); await p.touchscreen.tap(x, y); await wait(250); };
  const text = s => p.locator(s).first().innerText();
  return { p, wait, tap, until, shot, touch, spot, text };
}
async function found(h, name) { // choose a place, and begin
  await h.tap('[data-a=r_spot]'); await h.shot('a place is found');
  await h.tap('[data-a=r_settle]'); await h.p.fill('#pname, .body input', name).catch(() => {});
  await h.tap('[data-a=embark]');
  await h.until(() => !!document.querySelector('#sheet [data-a=begin]') && moldwarp.G, 0, 'the burrow is founded');
  await h.shot('founded'); await h.tap('#sheet [data-a=begin]');
}
async function raise(h, n) { // every squad marches
  await h.tap('[data-a=r_raise]'); await h.until(() => document.querySelector('#sheet [data-a=r_tick]'), 0, 'the squads are offered');
  const l = await h.p.locator('#sheet [data-a=r_tick]').count();
  for (let k = 0; k < Math.min(n, l); k++) await h.p.locator('#sheet [data-a=r_tick]').nth(k).tap();
  await h.p.fill('#hostn', 'The Long March'); await h.shot('raising a host');
  await h.tap('[data-a=r_go]');
  await h.until(() => moldwarp.link.all('h').some(q => q.side === moldwarp.link.side), 0, 'the host stands outside');
}
async function command(h) { // orders by touch, while the battle runs
  await h.until(() => moldwarp.G && moldwarp.G.bands.length && !document.querySelector('.warscr'), 0, 'the battle is on the screen');
  await h.wait(600); await h.shot('battle');
  await h.tap('[data-a=b_do][data-k=hold]');
  await h.until(() => moldwarp.G.bands.filter(b => b.side === moldwarp.link.side).every(b => b.order.k === 'hold'), 0, 'every band holds');
  const bands = await h.p.locator('[data-a=b_band]').count();
  if (bands > 1) await h.tap('[data-a=b_band] >> nth=1');
  await h.wait(500);
  const at = await h.p.evaluate(async () => { const G = moldwarp.G, { V } = await import('./src/ui/state.js'), u = G.units.find(q => q.side === moldwarp.link.side); let i = -1; for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, 2]]) { const k = u.i + dx + dy * 96; if (G.walk[k] === 1 && !G.units.some(q => Math.abs(q.i - k) < 2)) i = k; } V.troop = false; moldwarp.goto(u.i); return V.z >= 0 ? i : -1; });
  if (at >= 0) { await h.touch(at); await h.until(() => moldwarp.G.bands.some(b => b.side === moldwarp.link.side && ['move', 'kill'].includes(b.order.k)), 0, 'a band goes where the finger points'); }
  await h.shot('a band moves');
  await h.tap('[data-a=b_look]'); await h.shot('looking'); await h.tap('[data-a=b_look]');
  await h.tap('[data-a=b_band] >> nth=0'); await h.tap('[data-a=b_do][data-k=fight]');
}
const armed = (h, n) => h.p.evaluate(async k => { const { arm } = await import('./test/realm-kit.js'), L = moldwarp.link, G = arm(L.wire.core, L.side, k); L.wire.send({ k: 'sync' }); return G.squads.length; }, n);

async function alone() {
  const c = await screen(0, 'Pixel 7'), h = hand(await c.newPage(), 'alone'), { p, tap, until, shot, wait } = h;
  await p.goto(address); await tap('[data-a=online]'); await shot('door');
  await tap('[data-a=r_new]'); await until(() => document.querySelector('.warscr'), 0, 'a realm grows on the device', 120000);
  await wait(400); await shot('the map');
  await found(h, 'Testing Hill');
  await p.evaluate(async () => { (await import('./src/ui/state.js')).V.autoPause = false; });
  await until(() => moldwarp.G.tick > 260, 0, 'the clock runs');
  await tap('#top [data-a=pause]'); await wait(300);
  const t = await p.evaluate(() => moldwarp.link.to); await wait(700);
  ok(t === await p.evaluate(() => moldwarp.link.to), 'alone: the realm can be paused');
  await tap('#top [data-a=pause]');
  await armed(h, 15); await wait(800);
  ok(await p.evaluate(() => moldwarp.G.squads.length) === 3, 'alone: the page fetched the changed burrow');
  await tap('#nav [data-a=wmap]'); await wait(400); await shot('war map');
  await raise(h, 2); await shot('host outside');
  if (await p.locator('.warscr [data-a=r_all]').count()) await tap('.warscr [data-a=r_all]');
  const lord = p.locator('#below [data-a=r_sq]', { hasText: 'holds' }).first();
  await lord.tap(); await wait(400); await shot('the seat of a warlord');
  await tap('#below [data-a=r_send][data-g=storm]');
  await until(() => moldwarp.link.all('h').some(q => q.side === moldwarp.link.side && q.k === 'march'), 0, 'the host marches');
  await wait(1500); await shot('on the march');
  await p.evaluate(() => moldwarp.pace(8));
  await until(() => moldwarp.link.all('f').length, 0, 'the battle begins', 200000);
  await p.evaluate(() => moldwarp.pace(1)); await wait(500);
  await p.evaluate(() => { const f = moldwarp.link.all('f')[0]; moldwarp.warMap(); return f.at; });
  await tap('.warscr [data-a=r_all]').catch(() => {});
  await shot('news of the battle');
  await tap('#below [data-a=r_sq]:has-text("Battle")'); await tap('[data-a=r_watch]');
  await command(h);
  await wait(5000); await shot('in the thick of it');
  await p.evaluate(() => moldwarp.pace(4));
  await until(() => !document.querySelector('#sheet[hidden]') && /After the battle/.test(document.querySelector('#sheet').innerText), 0, 'the battle ends with a tale of it', 240000);
  await shot('after the battle');
  await tap('#sheet [data-a=r_map]'); await wait(400); await shot('the map after the battle');
  // a raid at home
  await p.evaluate(() => moldwarp.goTo('home')); await until(() => moldwarp.G && moldwarp.link.room && moldwarp.link.room.kind === 'burrow', 0, 'the way home');
  await p.evaluate(async () => { const W = await import('./src/realm/war.js'), C = moldwarp.link.wire.core; W.sendRaid(C, C.R.sides[moldwarp.link.side], 4, 1); moldwarp.pace(8); });
  await until(() => moldwarp.G.raid, 0, 'raiders come over the map to the burrow', 120000);
  await p.evaluate(() => moldwarp.pace(1)); await wait(600); await shot('raid at home');
  // leave, and come back
  const was = await p.evaluate(() => [moldwarp.G.name, moldwarp.link.t]);
  await tap('#nav [data-a=wmap]'); await wait(200);
  await tap('.warscr [data-a=r_back]');
  if (await p.locator('.warscr').count()) await tap('.warscr [data-a=r_back]');
  await tap('#nav [data-a=more]'); await wait(200); await shot('more'); await tap('#sheet [data-a=r_leave]'); await tap('#sheet [data-a=title]'); await wait(700);
  await p.reload(); await tap('[data-a=online]'); await shot('door again');
  await tap('[data-a=r_local]'); await until(() => document.querySelector('.warscr'), 0, 'the realm opens again');
  await wait(300); await tap('[data-a=r_home]'); await until(() => moldwarp.G && !document.querySelector('.warscr'), 0, 'the burrow opens again');
  const now = await p.evaluate(() => [moldwarp.G.name, moldwarp.link.t]);
  ok(now[0] === was[0] && now[1] >= was[1] - 3, `alone: nothing was lost by leaving (${was} and ${now})`);
  ok(await p.evaluate(() => moldwarp.link.faults) === 0, 'alone: the picture never went astray');
  await shot('home again');
  await c.close();
}

// Two people on one server: accounts, words, a pact, and a siege that runs inside the halls of the other.
async function rivals() {
  const root = join(__dirname, '..'), load = f => import(pathToFileURL(join(root, f)).href), data = mkdtempSync(join(tmpdir(), 'moldwarp-war-'));
  const { serve } = await load('server/main.mjs'), { arm } = await load('test/realm-kit.js'), logs = [];
  const s = await serve({ port: 0, data, log: t => logs.push(t), realms: [{ id: 'rivals', name: 'The Rival Hills', about: 'Every burrow for itself.', seed: 90113, rules: { pvp: true, size: 'pocket', years: 60, window: 300, warn: 25, shieldDays: 0, shieldFolk: 0 } }] });
  const core = s.realms.get('rivals').core, url = `http://localhost:${s.port}/`, hurry = async (fn, most) => { for (let k = 0; k < most && !fn(); k++) { core.step(); if (k % 25 === 0) await new Promise(r => { setTimeout(r, 12); }); } }; // the clock runs faster for the test only
  const come = async (who, phone, name) => {
    const c = await screen(open_.length, phone), h = hand(await c.newPage(), who);
    await h.p.goto(url); await h.tap('[data-a=online]');
    ok((await h.p.inputValue('#saddr')) === `localhost:${s.port}`, `${who}: the game offers the server that it came from`);
    await h.p.fill('#sname', name); await h.p.fill('#spass', 'a long password'); await h.shot('door');
    await h.tap('[data-a=r_in]'); await h.wait(500);
    ok(/wrong/.test(await h.text('#toasts')), `${who}: a stranger cannot sign in`);
    await h.p.fill('#sname', name); await h.p.fill('#spass', 'a long password');
    await h.tap('[data-a=r_make]'); await h.until(() => document.querySelector('[data-a=r_join]'), 0, 'an account is made'); await h.shot('realms');
    await h.tap('[data-a=r_join]'); await h.until(() => document.querySelector('.warscr'), 0, 'the world is fetched');
    return h;
  };
  const a = await come('ada', 'Pixel 7', 'Ada'), z = await come('bryn', 'Galaxy S9+', 'Bryn');
  await found(a, 'Ashdown'); await found(z, 'Birchwick');
  const sideOf = h => h.p.evaluate(() => moldwarp.link.side), as = await sideOf(a), zs = await sideOf(z);
  ok(as !== zs && as > 0 && zs > 0, 'both players have a side');
  ok(!await a.p.locator('#top [data-a=pause]').count(), 'ada: nobody can pause a shared realm');
  await a.tap('#nav [data-a=wmap]'); await a.tap('[data-a=r_news]'); await a.tap('[data-a=r_tab][data-k=chat]'); await a.p.fill('#say', 'Good morning, neighbor <b>'); await a.tap('[data-a=r_say]');
  await z.until(() => /Good morning, neighbor/.test(document.querySelector('#toasts').innerText), 0, 'a word from Ada arrives'); await z.shot('a word');
  await a.shot('chat');
  // a pact, sworn and broken
  await a.tap('[data-a=r_tab][data-k=rank]'); await a.shot('ranks'); await a.tap('#sheet [data-a=r_see]:has-text("Birchwick")'); await a.wait(300); await a.shot('the burrow of Bryn');
  await a.tap('#below [data-a=r_pact][data-w=offer]');
  await z.tap('#nav [data-a=wmap]'); if (await z.p.locator('.warscr [data-a=r_all]').count()) await z.tap('.warscr [data-a=r_all]');
  await z.until(() => document.querySelector('#below [data-w=accept]'), 0, 'the offer shows'); await z.shot('the offer'); await z.tap('#below [data-w=accept]');
  await a.until(q => moldwarp.link.sideOf(q).team === moldwarp.link.mine.team, zs, 'the pact is sworn');
  await a.until(() => document.querySelector('#below [data-w=break]'), 0, 'the pact can be left'); await a.tap('#below [data-w=break]');
  await a.until(q => moldwarp.link.sideOf(q).team !== moldwarp.link.mine.team, zs, 'the pact is broken');
  // a siege
  arm(core, as, 15); arm(core, zs, 10); core.settle(core.burrow(as), core.R.sides[as]);
  for (const h of [a, z]) { await h.p.evaluate(() => moldwarp.link.wire.send({ k: 'sync' })); await h.wait(700); }
  await raise(a, 3);
  await a.p.evaluate(q => { document.querySelector('.warscr [data-a=r_news]').click(); return q; }, zs); await a.tap('[data-a=r_tab][data-k=rank]'); await a.tap('#sheet [data-a=r_see]:has-text("Birchwick")'); await a.wait(300);
  await a.tap('#below [data-a=r_send][data-g=siege]'); await a.wait(400); await a.shot('to the siege');
  await z.tap('.warscr [data-a=r_back]').catch(() => {}); if (await z.p.locator('.warscr').count()) await z.tap('.warscr [data-a=r_back]');
  await z.until(() => moldwarp.G && !document.querySelector('.warscr'), 0, 'Bryn is at home');
  await hurry(() => core.R.sieges.length, 6000); ok(core.R.sieges.length === 1, 'the siege began');
  await z.until(() => /before the gates/.test(document.querySelector('#siege').innerText), 0, 'the bar warns of the siege'); await z.shot('siege bar');
  await z.until(() => moldwarp.G.assault, 0, 'the assault begins'); await z.wait(500); await z.shot('assault at home');
  await a.until(() => document.querySelector('#below [data-a=r_watch]'), 0, 'the way to the assault is open'); await a.tap('#below [data-a=r_watch]');
  await command(a);
  await z.tap('#siege [data-a=fopen]'); await z.shot('squads in the siege'); await z.tap('#sheet [data-a=close]');
  await z.wait(3000); await z.shot('the fight inside');
  if (await z.p.evaluate(() => !!moldwarp.G.assault && !moldwarp.G.assault.over)) { await z.tap('[data-a=b_yield]'); await z.shot('give in'); await z.tap('[data-a=b_yes]'); }
  await z.until(() => !moldwarp.G.assault || moldwarp.G.assault.over, 0, 'the assault is decided'); await z.wait(300); await z.shot('it is decided');
  if (await z.p.locator('#sheet [data-a=close]').isVisible().catch(() => false)) await z.tap('#sheet [data-a=close]');
  await hurry(() => !core.R.sieges.length, 6000); ok(!core.R.sieges.length, 'the siege is over');
  await a.until(() => /After the battle/.test(document.querySelector('#sheet').innerText), 0, 'the attacker reads how it ended'); await a.shot('after the siege');
  ok(!a.p.isClosed() && await a.p.evaluate(() => !moldwarp.link.room), 'ada: the gates are shut to the attacker');
  // the line drops
  const old = await z.p.evaluate(() => { window.before = moldwarp.G; moldwarp.link.wire.ws.close(); return moldwarp.G.tick; });
  await z.until(t => moldwarp.G !== window.before && moldwarp.link.G === moldwarp.G && moldwarp.G.tick >= t, old, 'the line dropped, and the burrow came back');
  await z.shot('back again');
  for (const h of [a, z]) ok(await h.p.evaluate(() => moldwarp.link.faults) === 0, 'the picture never went astray');
  // sign in again with the remembered name
  await z.p.goto(url); await z.tap('[data-a=online]'); await z.tap('[data-a=r_again]'); await z.until(() => document.querySelector('[data-a=r_join]'), 0, 'the device remembers the name'); await z.shot('realms again');
  await z.tap('[data-a=r_join]'); await z.until(() => document.querySelector('.warscr'), 0, 'the realm opens again'); await z.tap('[data-a=r_home]'); await z.until(() => moldwarp.G && moldwarp.G.name === 'Birchwick' && !document.querySelector('.warscr'), 0, 'the burrow is still there');
  for (const h of [a, z]) await h.p.close(); // else the pages try to come back
  await s.close(); rmSync(data, { recursive: true, force: true });
  const wrong = logs.filter(t => !/listens|a new world/.test(t)); ok(!wrong.length, `the server has no complaints ${wrong.join(' | ').slice(0, 600)}`);
}

// Two devices build one burrow together. A friend with a burrow of their own storms a town with them, loses the line without a
// word in the middle of the battle, and later comes to help when raiders are in the halls.
async function allies() {
  const net = require('node:net'), root = join(__dirname, '..'), load = f => import(pathToFileURL(join(root, f)).href), data = mkdtempSync(join(tmpdir(), 'moldwarp-allies-'));
  const { serve } = await load('server/main.mjs'), { arm } = await load('test/realm-kit.js'), War = await load('src/realm/war.js'), { livingLords } = await load('src/realm/state.js'), { hashOf } = await load('src/realm/pack.js'), { teamOf } = await load('src/sim/host.js'), logs = [];
  const s = await serve({ port: 0, data, log: t => logs.push(t), realms: [{ id: 'free', name: 'The Free Burrows', about: 'All together.', seed: 41207, rules: { pvp: false, size: 'pocket', years: 60 } }] });
  const core = s.realms.get('free').core, R = core.R, pairs = [];
  const line = net.createServer(a => { const b = net.connect(s.port, 'localhost'), p = { a, b, dead: false }; pairs.push(p); for (const [q, r] of [[a, b], [b, a]]) { q.on('data', d => { if (!p.dead) r.write(d); }); q.on('error', () => {}); q.on('close', () => { if (!p.dead) r.destroy(); }); } });
  await new Promise(r => { line.listen(0, 'localhost', r); });
  const hurry = async (fn, most) => { for (let k = 0; k < most && !fn(); k++) { for (const h of R.hosts) if (h.k === 'march') h.due = Math.min(h.due, R.t + 2); core.step(); if (k % 25 === 0) await new Promise(r => { setTimeout(r, 25); }); } };
  const come = async (who, phone, name, port, again) => {
    const c = await screen(open_.length, phone), h = hand(await c.newPage(), who);
    await h.p.goto(`http://localhost:${port}/`); await h.tap('[data-a=online]'); await h.p.fill('#sname', name); await h.p.fill('#spass', 'a long password');
    await h.tap(again ? '[data-a=r_in]' : '[data-a=r_make]'); await h.until(() => document.querySelector('[data-a=r_join]'), 0, 'signed in');
    await h.tap('[data-a=r_join]'); await h.until(() => document.querySelector('.warscr'), 0, 'the world is fetched');
    h.square = async sq => { await h.p.evaluate(i => { const b = document.createElement('button'); b.dataset.a = 'r_sq'; b.dataset.k = i; document.querySelector('.warscr').append(b); b.click(); b.remove(); }, sq); await h.wait(300); };
    return h;
  };
  const a = await come('ada', 'Pixel 7', 'Ada', s.port);
  await found(a, 'Ashdown');
  const a2 = await come('ada on a second phone', 'Galaxy S9+', 'Ada', s.port, true), b = await come('bryn', 'Pixel 7', 'Bryn', line.address().port);
  await a2.tap('[data-a=r_home]'); await a2.until(() => moldwarp.G && !document.querySelector('.warscr'), 0, 'the same burrow opens');
  await found(b, 'Birchwick');
  const side = await a.p.evaluate(() => moldwarp.link.side), bs = await b.p.evaluate(() => moldwarp.link.side), G = () => core.burrow(side).G, L = 9216;
  ok(side === await a2.p.evaluate(() => moldwarp.link.side), 'both phones of Ada hold the same side');
  // both dig at once, with their fingers, on the same level
  const marks = async (h, dx) => {
    await h.p.evaluate(() => moldwarp.goto(moldwarp.G.start)); await h.wait(600);
    await h.tap('#nav [data-a=dig]'); await h.tap('[data-a=tpick][data-k=dig]'); await h.tap('[data-a=zdown]'); await h.tap('[data-a=zdown]'); await h.wait(400);
    const list = await h.p.evaluate(async x => { const { V } = await import('./src/ui/state.js'), k = moldwarp.G.start % 9216; return [0, 2, 4].map(y => k + x + y * 96 + V.z * 9216); }, dx);
    for (const i of list) await h.touch(i);
    return list;
  };
  const [m1, m2] = await Promise.all([marks(a, -3), marks(a2, 3)]);
  await a.wait(1200); await a2.shot('its own marks');
  for (const h of [a, a2]) await h.until(l => l.every(i => moldwarp.G.desig.has(i)), [...m1, ...m2], 'the marks of both phones show');
  await a.shot('two phones dig'); await a2.shot('two phones dig');
  await a2.tap('[data-a=tpick][data-k=cancel]'); await a2.touch(m1[0]);
  await a.until(i => !moldwarp.G.desig.has(i), m1[0], 'one phone rubs out what the other marked');
  for (const h of [a, a2]) await h.tap('#tool [data-a=tdone]').catch(() => {});
  // everybody arms, and the hall is dug
  arm(core, side, 15); arm(core, bs, 10);
  for (const h of [a, a2, b]) { await h.p.evaluate(() => moldwarp.link.wire.send({ k: 'sync' })); await h.wait(500); }
  await a.p.evaluate(() => { const q = moldwarp.G, x = q.start % 96, y = Math.floor(q.start / 96) % 96, z = Math.floor(q.start / 9216), o = (t, r, l, depth) => moldwarp.link.order('mark', { t, r, z: l, depth, prio: 0 }); o('stair', { x0: x + 2, y0: y, x1: x + 3, y1: y }, z, 6); o('dig', { x0: x - 6, y0: y - 5, x1: x + 9, y1: y + 6 }, z - 5, 1); });
  await a.wait(800); await hurry(() => G().stats.dug > 170, 9000);
  ok(G().stats.dug > 60, `the hall is dug (${G().stats.dug} tiles)`);
  for (const h of [a, a2]) await h.until(t => moldwarp.G.tick >= t, G().tick, 'the copy caught up with the work');
  // the two burrows storm a town of the vermin together
  const lord = livingLords(R).filter(q => q.seat !== null).sort((p, q) => R.sites[p.site].pop - R.sites[q.site].pop)[0];
  for (const h of [a, b]) { await h.p.evaluate(() => document.querySelector('#sheet:not([hidden]) [data-a=close]')?.click()); await h.tap('#nav [data-a=wmap]'); await raise(h, 2); await h.square(lord.seat); await h.tap('#below [data-a=r_send][data-g=storm]'); }
  await a.shot('two hosts on one road');
  await hurry(() => R.fights.some(f => f.hosts.length > 2) || (R.fights.length && core.steps % 400 === 399), 20000);
  await a2.tap('#nav [data-a=wmap]'); await a2.square(lord.seat);
  for (const h of [a, a2, b]) { await h.until(() => document.querySelector('#below [data-a=r_watch]'), 0, 'the way to the battle is open'); await h.tap('#below [data-a=r_watch]'); await h.until(() => moldwarp.G && moldwarp.G.bands.length && !document.querySelector('.warscr'), 0, 'the battle is on the screen'); }
  const room = [...core.rooms.values()].find(r => r.kind === 'field' && r.fight.fight), friendly = [];
  for (let k = 0; k < 40 && room && !room.gone; k++) { for (const e of room.G.combat) { const p = room.G.unitById.get(e.a), q = room.G.unitById.get(e.b); if (p && q && teamOf(room.G, p) === teamOf(room.G, q) && !p.berserk) friendly.push(e.txt); } if (k === 10) { await a.shot('allies against vermin'); await b.shot('allies against vermin'); await a2.shot('allies against vermin'); } await a.wait(100); }
  ok(!friendly.length, `no friendly fire ${friendly.slice(0, 2).join(' | ')}`);
  // the line of Bryn dies, and nobody tells the phone
  for (const p of pairs) p.dead = true;
  await b.until(() => moldwarp.offline(), 0, 'the phone notices the silence by itself', 20000); await b.shot('the line is dead');
  await b.until(() => !moldwarp.offline(), 0, 'the phone comes back by itself', 20000);
  await b.wait(3000); await b.shot('back in the battle');
  ok(await b.p.evaluate(() => (moldwarp.link.room && moldwarp.link.G === moldwarp.G && moldwarp.link.to - moldwarp.G.tick < 40) || /After the battle/.test(document.querySelector('#sheet').innerText) || !!document.querySelector('.warscr')), 'bryn: the battle goes on, or its end is told');
  await hurry(() => !R.fights.length, 9000);
  for (const h of [a, b]) await h.until(() => /After the battle/.test(document.querySelector('#sheet').innerText) || document.querySelector('.warscr'), 0, 'the end of the battle is told');
  await a.shot('after the battle'); await b.shot('after the battle');
  // raiders in the halls, and a friend who comes in
  arm(core, bs, 10); arm(core, side, 10);
  await a.p.evaluate(() => moldwarp.goTo('home')); await a2.p.evaluate(() => moldwarp.goTo('home')); await b.p.evaluate(() => moldwarp.goTo('home'));
  for (const h of [a, a2]) await h.until(() => moldwarp.G && moldwarp.link.room && moldwarp.link.room.kind === 'burrow' && !document.querySelector('.warscr'), 0, 'home');
  const hall = [...Array(L).keys()].map(k => k + (Math.floor(G().start / L) - 5) * L).filter(i => G().walk[i] === 1);
  await a.p.evaluate(l => { moldwarp.G.squads.forEach((q, k) => moldwarp.link.order('sqorder', { s: q.id, o: { k: 'station', at: l[(k * 13) % l.length] } })); }, hall);
  const seat = R.sides[side].seat, asked = b.p.evaluate(() => moldwarp.link.ask('raise', { squads: moldwarp.G.squads.map(q => q.id) })), host = (await asked).host;
  ok(host, 'bryn raises another host');
  await b.p.evaluate(([h, to]) => moldwarp.link.ask('march', { h, to }), [host, seat + 1]); const hb = R.hosts.find(q => q.id === host); await hurry(() => hb.k === 'camp' && hb.at === seat + 1, 9000);
  War.sendRaid(core, R.sides[side], 14, 1);
  await hurry(() => G().raid, 9000); ok(G().raid, 'the raiders are inside');
  await b.p.evaluate(([h, to]) => moldwarp.link.ask('march', { h, to }), [host, seat]); await hurry(() => hb.k === 'inside' || !G().raid, 600);
  ok(hb.k === 'inside', 'the friend went in to help');
  await b.p.evaluate(at => moldwarp.goTo({ at }), seat); await b.until(() => moldwarp.G && moldwarp.G.name === 'Ashdown', 0, 'the friend sees the burrow that they defend');
  for (const h of [a, b]) await h.p.evaluate(i => moldwarp.goto(i), hall[Math.floor(hall.length / 2)]);
  await a.wait(1500); await a.shot('in the halls'); await a2.shot('at home'); await b.shot('in the halls of a friend');
  await b.tap('[data-a=b_do][data-k=fight]');
  for (let k = 0; k < 200 && G().raid; k++) { await a.wait(200); if (k === 25) { await a.shot('the fight inside'); await b.shot('the fight inside'); } }
  await hurry(() => !G().raid && hb.k !== 'inside', 9000); ok(!G().raid, 'the raid is over'); ok(hb.k !== 'inside', 'the friend left the burrow again');
  await a.wait(2500); await a.shot('peace'); await b.shot('peace');
  const h1 = () => a.p.evaluate(async () => { const m = await import('./src/realm/pack.js'); return [moldwarp.link.G.tick, m.hashOf(moldwarp.link.G)]; });
  core.step = () => {}; for (const r of core.rooms.values()) r.flush(); await a.wait(3000);
  const [t, h] = await h1(); ok(t === G().tick && h === hashOf(G()), 'ada: the phone and the server have the same burrow');
  for (const q of [a, a2, b]) ok(await q.p.evaluate(() => moldwarp.link.faults) === 0, 'the picture never went astray');
  for (const q of [a, a2, b]) await q.p.close();
  line.close(); for (const p of pairs) { p.a.destroy(); p.b.destroy(); }
  await s.close(); rmSync(data, { recursive: true, force: true });
  const wrong = logs.filter(q => !/listens|a new world/.test(q)); ok(!wrong.length, `the server has no complaints ${wrong.join(' | ').slice(0, 600)}`);
}

(async () => {
  try { if (served) await rivals(); else if (allied) await allies(); else await alone(); } catch (e) { ok(false, e.message.split('\n')[0]); } finally { for (const b of open_) await b.close(); }
  console.log(bad ? `${bad} faults, screenshots in ${OUT}` : `all is well, screenshots in ${OUT}`);
  process.exit(bad ? 1 : 0);
})();
