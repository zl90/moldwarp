// Plays the shared war in a real browser: a realm inside the page, a host, a march, a battle with orders, a raid at home,
// and coming back. The other kinds start a directory and a server by themselves, and play several people on it.
// Without a kind, it needs `npm run pages` in another terminal. It always needs Chrome on the machine.
//   node scripts/war-check.cjs [address] [folder for screenshots]
//   node scripts/war-check.cjs --server [folder for screenshots]   two people fight each other
//   node scripts/war-check.cjs --guild [folder for screenshots]    three people with their own accounts build one burrow
//   node scripts/war-check.cjs --allies [folder for screenshots]   two devices in one burrow, and a friend who fights beside them
// WITH=webkit or WITH=firefox,webkit plays it in other browsers, one for each player (chrome when absent).
const { chromium, firefox, webkit, devices } = require('playwright');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { pathToFileURL } = require('node:url');

const served = process.argv[2] === '--server', allied = process.argv[2] === '--allies', guilded = process.argv[2] === '--guild', address = (!served && !allied && !guilded && process.argv[2]) || 'http://localhost:8080/';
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
  p.on('console', m => { if (m.type() === 'error' && !/status of 40[134]/.test(m.text())) ok(false, `${who}: nothing in the console: ${m.text()}`); });
  const wait = ms => p.waitForTimeout(ms), tap = async (s, o = {}) => { await p.locator(s).first().tap({ timeout: 8000, ...o }); await wait(120); };
  const until = async (fn, arg, what, ms = 60000) => { try { await p.waitForFunction(fn, arg, { timeout: ms, polling: 100 }); ok(true, `${who}: ${what}`); } catch { await shot(`fault-${what}`); ok(false, `${who}: ${what}`); throw new Error(what); } };
  const shot = n => p.screenshot({ path: join(OUT, `${String(++shots).padStart(2, '0')}-${who}-${n.replace(/[^\w]+/g, '-')}.png`) });
  // The place on the screen of a tile of the map under the view, on the level that shows.
  const spot = i => p.evaluate(async q => { const { V } = await import('./src/ui/state.js'), r = Math.min(3, devicePixelRatio), x = q % 96, y = Math.floor(q / 96) % 96; return [(x + .5 - V.x) * V.ts / r, (y + .5 - V.y) * V.ts / r]; }, i);
  const touch = async i => { const [x, y] = await spot(i); await p.touchscreen.tap(x, y); await wait(250); };
  const text = s => p.locator(s).first().innerText();
  return { p, wait, tap, until, shot, touch, spot, text };
}
// The test changes burrows behind the backs of the phones. Every 50 ticks the copies are compared, so it does that well before a comparison, and every phone fetches the change at once.
async function behind(core, all, change) {
  const early = () => [...core.rooms.values()].every(q => q.G.tick % 50 > 1 && q.G.tick % 50 < 34);
  for (let k = 0; k < 4000 && !early(); k++) await new Promise(q => { setTimeout(q, 5); });
  change(); await Promise.all(all.map(h => h.p.evaluate(() => moldwarp.link.wire.send({ k: 'sync' }))));
  await all[0].wait(900);
}
async function found(h, name) { // choose a place, and begin
  await h.tap('[data-a=r_spot]'); await h.shot('a place is found');
  await h.tap('[data-a=r_settle]'); await h.p.fill('#pname, .body input', name).catch(() => {});
  await h.tap('[data-a=embark]');
  await h.until(() => !!document.querySelector('#sheet [data-a=begin]') && moldwarp.G, 0, 'the burrow is founded');
  await h.shot('founded'); await h.tap('#sheet [data-a=begin]');
}
async function send(h, sq, n, goal) { // choose a place on the war map, and who goes
  await h.p.evaluate(i => { document.querySelector('#sheet:not([hidden]) [data-a=close]')?.click(); moldwarp.warMap(i); }, sq); await h.wait(300);
  await h.tap('#below [data-a=r_to]'); await h.until(() => document.querySelector('#sheet [data-a=r_tick]'), 0, 'the squads are offered');
  if (goal !== undefined) await h.tap(`#sheet [data-a=r_goal][data-k="${goal}"]`);
  const l = await h.p.locator('#sheet [data-a=r_tick]').count();
  for (let k = 0; k < Math.min(n, l); k++) await h.p.locator('#sheet [data-a=r_tick]').nth(k).tap();
  await h.shot('who goes'); await h.tap('#sheet [data-a=r_go]');
  await h.until(() => moldwarp.link.all('h').some(q => q.side === moldwarp.link.side && q.k === 'march'), 0, 'the war party marches');
}
async function thereAndBack(h, what, sq) { // the war map lies over a map that is still open, and the way back must work each time
  for (const n of ['again', 'a third time']) {
    await h.p.evaluate(i => moldwarp.warMap(i), sq); await h.wait(300);
    await h.tap('#below [data-a=r_watch], #below [data-a=g_look]'); await h.until(() => !document.querySelector('.warscr') && !document.querySelector('#hud').hidden, 0, `${what} opens ${n}`, 8000);
  }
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

// A directory and one game server, and the way in: an account, the list, and the world. o: the address, an invitation, another port for the line.
async function service(world) {
  const load = f => import(pathToFileURL(join(__dirname, '..', f)).href), { live } = await load('test/live-kit.js'), L = await live([world]);
  return Object.assign(L, { load, port: L.ports[0], async end() { await L.close(); const wrong = L.wrong(); ok(!wrong.length, `the servers have no complaints ${wrong.join(' | ').slice(0, 600)}`); } });
}
async function enter(L, who, phone, name, o = {}) {
  const c = await screen(open_.length, phone), h = hand(await c.newPage(), who);
  await h.p.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: d => { window.shared = d; return Promise.resolve(); }, configurable: true }); });
  if (o.port) await h.p.addInitScript(([a, b]) => { const W = window.WebSocket; window.WebSocket = class extends W { constructor(u) { super(u.replace(`:${a}/`, `:${b}/`)); } }; }, [L.port, o.port]);
  await h.p.goto(o.url || L.url); if (!o.url) await h.tap('[data-a=online]');
  await h.until(() => document.querySelector('#sname'), 0, 'the door is open');
  if (o.wrong) { await h.p.fill('#sname', name); await h.p.fill('#spass', 'a long password'); await h.shot('door'); await h.tap('[data-a=r_in]'); await h.wait(500); ok(/wrong/.test(await h.text('#toasts')), `${who}: a stranger cannot sign in`); }
  await h.p.fill('#sname', name); await h.p.fill('#spass', 'a long password'); await h.tap(o.again ? '[data-a=r_in]' : '[data-a=r_make]');
  if (!o.url) { await h.until(() => document.querySelector('[data-a=r_join]:not([disabled])'), 0, 'the list of servers is there'); await h.wait(300); await h.shot('servers'); await h.tap('[data-a=r_join]'); }
  await h.until(() => document.querySelector('.warscr'), 0, 'the world is fetched');
  return h;
}
async function comeBack(h, L, reload) { // the device remembers the player
  if (reload) await h.p.reload(); else await h.p.goto(L.url);
  await h.tap('[data-a=online]'); await h.until(() => document.querySelector('[data-a=r_join]:not([disabled])'), 0, 'the device remembers the name'); await h.shot('servers again');
  await h.tap('[data-a=r_join]'); await h.until(() => document.querySelector('.warscr'), 0, 'the realm opens again');
}

async function alone() {
  const c = await screen(0, 'Pixel 7'), h = hand(await c.newPage(), 'alone'), { p, tap, until, shot, wait } = h;
  await p.goto(address); await p.evaluate(async () => (await import('./test/page.js')).realmHere());
  await until(() => document.querySelector('.warscr'), 0, 'a realm grows in the page', 120000);
  await wait(400); await shot('the map');
  await found(h, 'Testing Hill');
  await until(() => moldwarp.G.tick > 260, 0, 'the clock runs');
  ok(!await p.locator('#top [data-a=pause]').count(), 'alone: nobody can pause a realm');
  await armed(h, 15); await wait(800);
  ok(await p.evaluate(() => moldwarp.G.squads.length) === 3, 'alone: the page fetched the changed burrow');
  await tap('#ways [data-a=wmap]'); await wait(400); await shot('war map');
  // a camp on quiet ground
  const camp = await p.evaluate(async () => { const L = moldwarp.link, { siteInfo } = await import('./src/world/site.js'), at = L.mine.seat, ww = L.world.ww; return [at + 1, at - 1, at + ww, at - ww].find(to => siteInfo(L.world, to % ww, Math.floor(to / ww)).ok); });
  await send(h, camp, 2);
  await p.evaluate(() => window.pace(8)); await until(at => moldwarp.link.all('h').some(q => q.at === at && q.k === 'camp'), camp, 'the host camps on open ground', 120000); await p.evaluate(() => window.pace(1));
  await thereAndBack(h, 'the camp', camp); await p.evaluate(() => moldwarp.warMap()); await wait(300);
  if (await p.locator('.warscr [data-a=r_all]').count()) await tap('.warscr [data-a=r_all]');
  const lord = p.locator('#below [data-a=r_sq]', { hasText: 'rules' }).first();
  await lord.tap(); await wait(400); await shot('the seat of a warlord');
  await tap('#below [data-a=r_to]'); await wait(400); await tap('#sheet [data-a=r_tick][data-k^=h]'); await shot('who attacks'); await tap('#sheet [data-a=r_go]');
  await until(() => moldwarp.link.all('h').some(q => q.side === moldwarp.link.side && q.k === 'march'), 0, 'the host marches');
  await wait(1500); await shot('on the march');
  await p.evaluate(() => window.pace(8));
  await until(() => moldwarp.link.all('f').length, 0, 'the battle begins', 200000);
  await p.evaluate(() => window.pace(1)); await wait(500);
  await p.evaluate(() => { const f = moldwarp.link.all('f')[0]; moldwarp.warMap(); return f.at; });
  await tap('.warscr [data-a=r_all]').catch(() => {});
  await shot('news of the battle');
  await tap('#below [data-a=r_sq]:has-text("Battle")'); await tap('[data-a=r_watch]');
  await until(() => !document.querySelector('.warscr'), 0, 'the battle opens'); await thereAndBack(h, 'the battle', await p.evaluate(() => moldwarp.link.all('f')[0].at));
  await command(h);
  await wait(5000); await shot('in the thick of it');
  await p.evaluate(() => window.pace(4));
  await until(() => !document.querySelector('#sheet[hidden]') && /After the battle/.test(document.querySelector('#sheet').innerText), 0, 'the battle ends with a tale of it', 240000);
  await shot('after the battle');
  await tap('#sheet [data-a=r_map]'); await wait(400); await shot('the map after the battle');
  // a raid at home
  await p.evaluate(() => moldwarp.goTo('home')); await until(() => moldwarp.G && moldwarp.link.room && moldwarp.link.room.kind === 'burrow', 0, 'the way home');
  await p.evaluate(async () => { const W = await import('./src/realm/war.js'), C = moldwarp.link.wire.core; W.sendRaid(C, C.R.sides[moldwarp.link.side], 4, 1); window.pace(8); });
  await until(() => moldwarp.G.raid, 0, 'raiders come over the map to the burrow', 120000);
  await p.evaluate(() => window.pace(1)); await wait(600); await shot('raid at home');
  // leave, and come back
  const was = await p.evaluate(() => [moldwarp.G.name, moldwarp.link.t]);
  await tap('#ways [data-a=wmap]'); await wait(200);
  await tap('.warscr [data-a=r_back]');
  if (await p.locator('.warscr').count()) await tap('.warscr [data-a=r_back]');
  await tap('#nav [data-a=more]'); await wait(200); await shot('more'); await tap('#sheet [data-a=r_leave]'); await tap('#sheet [data-a=title]'); await wait(700); await shot('title');
  ok(await p.evaluate(() => document.querySelector('#sheet').hidden && !moldwarp.link), 'alone: the title is there, and the line is closed');
  await p.evaluate(() => window.comeIn()); await until(() => document.querySelector('.warscr'), 0, 'the realm opens again');
  await wait(300); await tap('[data-a=r_home]'); await until(() => moldwarp.G && !document.querySelector('.warscr'), 0, 'the burrow opens again');
  const now = await p.evaluate(() => [moldwarp.G.name, moldwarp.link.t]);
  ok(now[0] === was[0] && now[1] >= was[1], `alone: nothing was lost by leaving (${was} and ${now})`);
  ok(await p.evaluate(() => moldwarp.link.faults) === 0, 'alone: the picture never went astray');
  await shot('home again');
  await c.close();
}

// Two people on one server: accounts, words, a guild, and a siege that runs inside the halls of the other.
async function rivals() {
  const L = await service({ id: 'rivals', name: 'The Rival Hills', about: 'Every burrow for itself.', seed: 90113, rules: { pvp: true, size: 'pocket', years: 60, window: 300, warn: 25, shieldDays: 0, shieldFolk: 0 } });
  const { arm } = await L.load('test/realm-kit.js'), core = L.core, hurry = async (fn, most) => { for (let k = 0; k < most && !fn(); k++) { core.step(); if (k % 25 === 0) await new Promise(r => { setTimeout(r, 12); }); } }; // the clock runs faster for the test only
  const a = await enter(L, 'ada', 'Pixel 7', 'Ada', { wrong: 1 }), z = await enter(L, 'bryn', 'Galaxy S9+', 'Bryn');
  await found(a, 'Ashdown'); await found(z, 'Birchwick');
  const sideOf = h => h.p.evaluate(() => moldwarp.link.side), as = await sideOf(a), zs = await sideOf(z);
  ok(as !== zs && as > 0 && zs > 0, 'both players have a side');
  ok(!await a.p.locator('#top [data-a=pause]').count(), 'ada: nobody can pause a shared realm');
  await a.tap('#ways [data-a=wmap]'); await a.tap('[data-a=r_news]'); await a.tap('[data-a=r_tab][data-k=chat]'); await a.p.fill('#say', 'Good morning, neighbor <b>'); await a.tap('[data-a=r_say]');
  await z.until(() => /Good morning, neighbor/.test(document.querySelector('#toasts').innerText), 0, 'a word from Ada arrives'); await z.shot('a word');
  await a.shot('chat');
  // a guild, joined and left
  const see = async () => { await a.p.evaluate(() => document.querySelector('.warscr [data-a=r_news]').click()); await a.tap('[data-a=r_tab][data-k=rank]'); await a.tap('#sheet [data-a=r_see]:has-text("Birchwick")'); await a.wait(300); };
  await a.tap('[data-a=r_tab][data-k=rank]'); await a.shot('ranks'); await a.tap('#sheet [data-a=r_see]:has-text("Birchwick")'); await a.wait(300); await a.shot('the burrow of Bryn');
  await a.tap('#below [data-a=g_tab]'); await a.p.fill('#gname', 'The Oak and Acorn'); await a.shot('no guild yet'); await a.tap('[data-a=g_make]');
  await a.until(() => /The Oak and Acorn/.test(document.querySelector('#sheet').innerText), 0, 'the guild is founded'); await a.wait(300); await a.shot('the guild'); await a.tap('#sheet [data-a=close]');
  await see(); await a.tap('#below [data-a=g_call]');
  await z.tap('#ways [data-a=wmap]'); if (await z.p.locator('.warscr [data-a=r_all]').count()) await z.tap('.warscr [data-a=r_all]');
  await z.until(() => document.querySelector('#below [data-a=g_join]'), 0, 'the invitation shows'); await z.shot('the invitation'); await z.tap('#below [data-a=g_join]');
  await a.until(q => moldwarp.link.sideOf(q).team === moldwarp.link.mine.team, zs, 'both are in one guild');
  await see(); ok(!await a.p.locator('#below [data-a=r_to]:has-text("Attack")').count(), 'ada: nobody besieges a member of the guild'); await a.shot('a member of the guild');
  await z.p.evaluate(() => document.querySelector('.warscr [data-a=guild]')?.click()); await z.wait(300); if (!await z.p.locator('#sheet [data-a=g_leave]').count()) await z.tap('#sheet [data-a=g_tab][data-k=mine]');
  await z.tap('#sheet [data-a=g_leave]'); await z.shot('leave the guild'); await z.tap('#sheet [data-a=g_left]');
  await a.until(q => moldwarp.link.sideOf(q).team !== moldwarp.link.mine.team, zs, 'the guild is left'); await z.tap('#sheet [data-a=close]');
  // a siege
  await behind(core, [a, z], () => { arm(core, as, 15); arm(core, zs, 10); core.settle(core.burrow(as), core.R.sides[as]); });
  await send(a, core.R.sides[zs].seat, 3); await a.wait(400); await a.shot('to the siege');
  await z.tap('.warscr [data-a=r_back]').catch(() => {}); if (await z.p.locator('.warscr').count()) await z.tap('.warscr [data-a=r_back]');
  await z.until(() => moldwarp.G && !document.querySelector('.warscr'), 0, 'Bryn is at home');
  await hurry(() => core.R.sieges.length, 6000); ok(core.R.sieges.length === 1, 'the siege began');
  await z.until(() => /outside your gate/.test(document.querySelector('#siege').innerText), 0, 'the bar warns of the siege'); await z.shot('siege bar');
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
  await z.p.goto(L.url); await z.wait(500); await z.shot('title again'); ok(/Birchwick/.test(await z.text('[data-a=r_last]')), 'bryn: the title offers the way back');
  await comeBack(z, L, true); await z.tap('.warscr [data-a=r_back]'); await z.tap('#sheet [data-a=title]'); await z.tap('[data-a=r_last]'); await z.until(() => document.querySelector('.warscr'), 0, 'one tap leads back to the server'); await z.tap('[data-a=r_home]'); await z.until(() => moldwarp.G && moldwarp.G.name === 'Birchwick' && !document.querySelector('.warscr'), 0, 'the burrow is still there');
  for (const h of [a, z]) await h.p.close(); // else the pages try to come back
  await L.end();
}

// Two devices build one burrow together. A friend with a burrow of their own storms a town with them, loses the line without a
// word in the middle of the battle, and later comes to help when raiders are in the halls.
async function allies() {
  const net = require('node:net'), S = await service({ id: 'free', name: 'The Free Burrows', about: 'All together.', seed: 41207, rules: { pvp: false, size: 'pocket', years: 60 } }), { load, core } = S, { R } = core, pairs = [];
  const { arm } = await load('test/realm-kit.js'), War = await load('src/realm/war.js'), { livingLords } = await load('src/realm/state.js'), { hashOf } = await load('src/realm/pack.js'), { teamOf } = await load('src/sim/host.js');
  const line = net.createServer(a => { const b = net.connect(S.port, 'localhost'), p = { a, b, dead: false }; pairs.push(p); for (const [q, r] of [[a, b], [b, a]]) { q.on('data', d => { if (!p.dead) r.write(d); }); q.on('error', () => {}); q.on('close', () => { if (!p.dead) r.destroy(); }); } });
  await new Promise(r => { line.listen(0, 'localhost', r); });
  const hurry = async (fn, most) => { for (let k = 0; k < most && !fn(); k++) { for (const h of R.hosts) if (h.k === 'march') h.due = Math.min(h.due, R.t + 2); core.step(); if (k % 25 === 0) await new Promise(r => { setTimeout(r, 25); }); } };
  const come = async (...x) => {
    const h = await enter(S, ...x);
    h.square = async sq => { await h.p.evaluate(i => { const b = document.createElement('button'); b.dataset.a = 'r_sq'; b.dataset.k = i; document.querySelector('.warscr').append(b); b.click(); b.remove(); }, sq); await h.wait(300); };
    return h;
  };
  const a = await come('ada', 'Pixel 7', 'Ada');
  await found(a, 'Ashdown');
  const a2 = await come('ada on a second phone', 'Galaxy S9+', 'Ada', { again: 1 }), b = await come('bryn', 'Pixel 7', 'Bryn', { port: line.address().port });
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
  await behind(core, [a, a2, b], () => { arm(core, side, 15); arm(core, bs, 10); });
  await a.p.evaluate(() => { const q = moldwarp.G, x = q.start % 96, y = Math.floor(q.start / 96) % 96, z = Math.floor(q.start / 9216), o = (t, r, l, depth) => moldwarp.link.order('mark', { t, r, z: l, depth, prio: 0 }); o('stair', { x0: x + 2, y0: y, x1: x + 3, y1: y }, z, 6); o('dig', { x0: x - 6, y0: y - 5, x1: x + 9, y1: y + 6 }, z - 5, 1); });
  await a.wait(800); await hurry(() => G().stats.dug > 170, 9000);
  ok(G().stats.dug > 60, `the hall is dug (${G().stats.dug} tiles)`);
  for (const h of [a, a2]) await h.until(t => moldwarp.G.tick >= t, G().tick, 'the copy caught up with the work');
  // the two burrows storm a town of the vermin together
  const lord = livingLords(R).filter(q => q.seat !== null).sort((p, q) => R.sites[p.site].pop - R.sites[q.site].pop)[0];
  for (const h of [a, b]) { await h.p.evaluate(() => document.querySelector('#sheet:not([hidden]) [data-a=close]')?.click()); await h.tap('#ways [data-a=wmap]'); await send(h, lord.seat, 2); }
  await a.shot('two hosts on one road');
  await hurry(() => R.fights.some(f => f.hosts.length > 2) || (R.fights.length && core.steps % 400 === 399), 20000);
  await a2.tap('#ways [data-a=wmap]'); await a2.square(lord.seat);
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
  const raid = War.sendRaid(core, R.sides[side], 14, 1), ww = core.w.ww;
  if (raid.path.includes(hb.at)) hb.at = [seat - 1, seat - ww, seat + ww].find(q => !raid.path.includes(q)); // or the friend would stop them on the road
  await hurry(() => G().raid, 9000); ok(G().raid, 'the raiders are inside');
  await b.p.evaluate(([h, to]) => moldwarp.link.ask('march', { h, to }), [host, seat]); await hurry(() => hb.k === 'inside' || !G().raid, 600);
  ok(hb.k === 'inside', 'the friend went in to help');
  await b.p.evaluate(at => moldwarp.goTo({ at }), seat); await b.until(() => moldwarp.G && moldwarp.G.name === 'Ashdown', 0, 'the friend sees the burrow that they defend');
  for (const h of [a, b]) await h.p.evaluate(i => moldwarp.goto(i), hall[Math.floor(hall.length / 2)]);
  await a.wait(1500); await a.shot('in the halls'); await a2.shot('at home'); await b.shot('in the halls of a friend');
  await b.tap('[data-a=b_do][data-k=fight]');
  for (let k = 0; k < 200 && G().raid; k++) { await a.wait(200); if (k === 25) { await a.shot('the fight inside'); await b.shot('the fight inside'); } }
  await hurry(() => !G().raid, 9000); ok(!G().raid, 'the raid is over'); ok(hb.k === 'inside', 'the friend stays as a guest'); await b.wait(600); await b.tap('[data-a=b_home]'); await hurry(() => !R.hosts.includes(hb), 9000); ok(!R.hosts.includes(hb), 'the friend went home when called');
  await a.wait(2500); await a.shot('peace'); await b.shot('peace');
  const h1 = () => a.p.evaluate(async () => { const m = await import('./src/realm/pack.js'); return [moldwarp.link.G.tick, m.hashOf(moldwarp.link.G)]; });
  core.step = () => {}; for (const r of core.rooms.values()) r.flush(); await a.wait(3000);
  const [t, h] = await h1(); ok(t === G().tick && h === hashOf(G()), 'ada: the phone and the server have the same burrow');
  for (const q of [a, a2, b]) ok(await q.p.evaluate(() => moldwarp.link.faults) === 0, 'the picture never went astray');
  for (const q of [a, a2, b]) await q.p.close();
  line.close(); for (const p of pairs) { p.a.destroy(); p.b.destroy(); }
  await S.end();
}

// Three people, each with their own account, build in one burrow: one comes by the link and has no burrow, one has a burrow already.
async function friends() {
  const S = await service({ id: 'hills', name: 'The Rival Hills', about: 'Every guild for itself.', seed: 90113, rules: { pvp: true, size: 'pocket', years: 60 } }), { core } = S, { R } = core, { hashOf } = await S.load('src/realm/pack.js');
  const shut = h => h.p.evaluate(() => document.querySelector('#sheet:not([hidden]) [data-a=close]')?.click());
  const page = async (h, k) => { await shut(h); await h.wait(200); if (await h.p.locator('.warscr').count()) await h.p.evaluate(() => { const b = document.createElement('button'); b.dataset.a = 'guild'; document.querySelector('.warscr').append(b); b.click(); b.remove(); }); else if (await h.p.locator('#nav [data-a=more]').count()) { await h.tap('#nav [data-a=more]'); await h.shot('more'); await h.tap('#sheet [data-a=guild]'); } else { await h.tap('#ways [data-a=wmap]'); await h.wait(200); if (await h.p.locator('.warscr [data-a=r_all]').count()) await h.tap('.warscr [data-a=r_all]'); await h.tap('.warscr [data-a=guild]'); } await h.wait(200); await h.tap(`#sheet .tabs [data-a=g_tab][data-k=${k}], #sheet [data-a=g_tab][data-k=${k}]`); await h.wait(200); };
  const inHome = (h, n) => h.until(q => moldwarp.G && moldwarp.G.name === q && !document.querySelector('.warscr') && moldwarp.link.room, n, `${n} is on the screen`);
  // Ada founds a burrow and a guild, and sends the link
  const a = await enter(S, 'ada', 'Pixel 7', 'Ada'); await found(a, 'Ashdown');
  await page(a, 'share'); await a.shot('no guild, no building together'); await page(a, 'mine');
  await a.p.fill('#gname', 'The Oak and Acorn'); await a.tap('[data-a=g_make]'); await a.until(() => document.querySelector('#sheet .code'), 0, 'the code shows'); await a.shot('the guild');
  await a.tap('[data-a=g_link]'); const url = await a.p.evaluate(() => window.shared && window.shared.url); ok(/join=\w{8}/.test(url || ''), `ada: the link carries the code (${url})`);
  // Cyn opens it, has no account and no burrow
  const c = await enter(S, 'cyn', 'Galaxy S9+', 'Cyn', { url });
  await c.until(() => moldwarp.link.person && moldwarp.link.person.guild, 0, 'the link leads into the guild'); await c.wait(400); await c.shot('in by the link');
  ok(!/join=/.test(c.p.url()), 'cyn: the code left the address'); ok(await c.p.evaluate(() => moldwarp.link.person.seat === null), 'cyn: no burrow is needed');
  const as = await a.p.evaluate(() => moldwarp.link.self), cs = await c.p.evaluate(() => moldwarp.link.self), G = () => core.burrow(as).G; ok(as !== cs, 'two accounts are two people');
  await page(c, 'share'); await c.shot('burrows of friends'); await c.tap(`#sheet [data-a=g_look][data-k="${as}"]`); await inHome(c, 'Ashdown'); await c.wait(500); await c.shot('a guest');
  await thereAndBack(c, 'the burrow of a friend', await c.p.evaluate(q => moldwarp.link.sideOf(q).seat, as));
  const before = G().desig.size; ok((await c.p.evaluate(async () => (await moldwarp.link.ask('mark', { t: 'dig', r: { x0: 10, y0: 10, x1: 12, y1: 12 }, z: 15, depth: 1, prio: 0 })).why)) !== undefined || G().desig.size === before, 'cyn: a guest cannot mark'); ok(G().desig.size === before, 'nothing was marked by the guest');
  await c.tap('#dock [data-a=g_ask]'); await a.wait(700); await a.shot('somebody asks');
  await page(a, 'share'); await a.until(() => document.querySelector('#sheet [data-a=g_may][data-v="1"].pri'), 0, 'the request shows'); await a.shot('who may build'); await a.tap('#sheet [data-a=g_may][data-v="1"].pri'); await a.wait(300); await a.shot('the right is given'); await shut(a);
  await c.until(() => document.querySelector('#dock [data-a=g_play]'), 0, 'the way to build is open'); await c.shot('may build'); await c.tap('#dock [data-a=g_play]');
  await c.until(() => moldwarp.link.helping && document.querySelector('#nav [data-a=dig]') && !document.querySelector('#nav').hidden, 0, 'the tools are there');
  for (const h of [a, c]) await h.until(() => document.querySelectorAll('#peers button').length === 1, 0, 'the name of the friend shows');
  // both dig at once, with their fingers
  const marks = async (h, dx) => {
    await h.p.evaluate(() => moldwarp.goto(moldwarp.G.start)); await h.wait(600);
    await h.tap('#nav [data-a=dig]'); await h.tap('[data-a=tpick][data-k=dig]'); await h.tap('[data-a=zdown]'); await h.tap('[data-a=zdown]'); await h.wait(400);
    const list = await h.p.evaluate(async x => { const { V } = await import('./src/ui/state.js'), k = moldwarp.G.start % 9216; return [0, 2, 4].map(y => k + x + y * 96 + V.z * 9216); }, dx);
    for (const i of list) await h.touch(i);
    return list;
  };
  const [m1, m2] = await Promise.all([marks(a, -3), marks(c, 3)]); await a.wait(400); await a.shot('two people dig'); await c.shot('two people dig');
  for (const h of [a, c]) await h.until(l => l.every(i => moldwarp.G.desig.has(i)), [...m1, ...m2], 'the marks of both show');
  ok(await a.p.evaluate(async () => (await import('./src/ui/state.js')).V.glow.length > 0), 'ada: the marks of the friend glow');
  await c.tap('[data-a=tpick][data-k=cancel]'); await c.touch(m1[0]); await a.until(i => !moldwarp.G.desig.has(i), m1[0], 'one rubs out what the other marked');
  for (const h of [a, c]) await h.tap('#tool [data-a=tdone]').catch(() => {});
  await a.p.evaluate(() => moldwarp.goto(0)); await c.wait(900); await a.tap('#peers button'); await a.wait(700); await a.shot('where the friend looks');
  // Bryn has a burrow, types the code, and is trusted with the whole guild
  const b = await enter(S, 'bryn', 'Pixel 7', 'Bryn'); await found(b, 'Birchwick');
  const code = core.R.guilds[Object.keys(core.R.guilds)[0]].code; await page(b, 'mine'); await b.p.fill('#gcode', `${code.slice(0, 4)} ${code.slice(4)}`.toLowerCase()); await b.tap('[data-a=g_code]'); await b.until(() => moldwarp.link.person.guild, 0, 'the code is good');
  await page(a, 'share'); await a.tap('#sheet [data-a=g_all][data-k="1"]'); await a.wait(400); await a.shot('the whole guild may build'); await shut(a);
  await page(b, 'share'); await b.wait(300); await b.shot('friends and their burrows'); await b.tap(`#sheet [data-a=g_play][data-k="${as}"]`); await inHome(b, 'Ashdown'); await b.until(() => moldwarp.link.helping, 0, 'Bryn builds in Ashdown');
  for (const h of [a, b, c]) await h.until(() => document.querySelectorAll('#peers button').length === 2, 0, 'three people are here');
  await Promise.all([a, b, c].map((h, k) => h.p.evaluate(q => { const x = moldwarp.G.start % 96, y = Math.floor(moldwarp.G.start / 96) % 96, z = Math.floor(moldwarp.G.start / 9216) - 3; return moldwarp.link.order('mark', { t: 'dig', r: { x0: x - 8 + q * 5, y0: y, x1: x - 5 + q * 5, y1: y + 3 }, z, depth: 1, prio: 0 }); }, k)));
  await a.wait(900); const third = Math.floor(G().start / 9216) - 3; ok([...G().desig.keys()].filter(i => Math.floor(i / 9216) === third).length >= 40, 'the marks of all three are in the burrow');
  await b.p.evaluate(() => { const G0 = moldwarp.G; moldwarp.goto(G0.start - 3 * 9216); }); await b.wait(500); await b.shot('three people dig');
  // words for the guild
  await page(c, 'chat'); await c.p.fill('#gsay', 'I dig the east hall <b>'); await c.tap('[data-a=g_say]'); await a.until(() => /east hall <b>/.test(document.querySelector('#toasts').innerText), 0, 'a word to the guild arrives'); await a.shot('a word to the guild'); await c.shot('words'); await shut(c);
  // the war map of a helper
  await c.tap('#ways [data-a=wmap]'); await c.wait(400); await c.shot('the war map of a helper'); ok(/Ada/.test(await c.text('#below')), 'cyn: the map says whose burrow it is'); await c.p.evaluate(() => moldwarp.goTo('home')); await inHome(c, 'Ashdown');
  // the owner goes away, and the others build on
  await a.p.goto('about:blank'); await c.until(() => document.querySelectorAll('#peers button').length === 1, 0, 'the owner went away');
  const t0 = G().tick; await c.wait(2500); ok(G().tick > t0, 'the burrow stays awake for the helpers');
  await comeBack(c, S, true); await c.wait(500); await c.shot('back on the map');
  if (await c.p.evaluate(() => !moldwarp.link.helping)) await c.tap(`#below [data-a=g_play][data-k="${as}"]`); else await c.tap('[data-a=r_home]');
  await inHome(c, 'Ashdown'); await c.until(() => moldwarp.link.helping, 0, 'the friend builds again');
  // the owner comes back and takes the right away
  await comeBack(a, S); await a.tap('[data-a=r_home]'); await inHome(a, 'Ashdown');
  await page(a, 'share'); await a.tap('#sheet [data-a=g_all][data-k="0"]'); await a.wait(300); await a.tap(`#sheet [data-a=g_may][data-k="${cs}"]`); await a.wait(300); await a.shot('the right is taken away');
  await c.until(() => !moldwarp.link.helping, 0, 'the right is gone at once'); await c.wait(400); await c.shot('a guest again');
  const n = G().desig.size; await c.p.evaluate(() => moldwarp.link.order('mark', { t: 'dig', r: { x0: 20, y0: 20, x1: 22, y1: 22 }, z: 15, depth: 1, prio: 0 })).catch(() => {}); await c.wait(600); ok(G().desig.size <= n, 'cyn: no mark counts any more');
  await b.until(() => !moldwarp.link.helping, 0, 'Bryn may not build either'); await page(b, 'share'); await b.shot('the way home'); await b.p.evaluate(() => moldwarp.goTo('home')); await inHome(b, 'Birchwick');
  // sent away from the guild
  await page(a, 'mine'); await a.tap(`#sheet [data-a=g_who][data-k="${cs}"]`); await a.shot('a member'); await a.tap('#sheet [data-a=g_kick]'); await a.tap('#sheet [data-a=g_kicked]'); await c.until(() => !moldwarp.link.person.guild, 0, 'sent away from the guild'); await c.wait(500); await c.shot('sent away');
  await page(a, 'all'); await a.shot('all guilds'); await shut(a);
  core.step = () => {}; for (const r of core.rooms.values()) r.flush(); await a.wait(2500);
  const [t, hash] = await a.p.evaluate(async () => { const m = await import('./src/realm/pack.js'); return [moldwarp.link.G.tick, m.hashOf(moldwarp.link.G)]; }); ok(t === G().tick && hash === hashOf(G()), 'the phone and the server have the same burrow');
  for (const h of [a, b, c]) { ok(await h.p.evaluate(() => moldwarp.link.faults) === 0, 'the picture never went astray'); await h.p.close(); }
  await S.end(); ok(Object.values(R.sides).filter(q => q.kind === 'player').length === 3, 'three people, two burrows');
}

(async () => {
  try { if (served) await rivals(); else if (allied) await allies(); else if (guilded) await friends(); else await alone(); } catch (e) { ok(false, e.message.split('\n')[0]); } finally { for (const b of open_) await b.close(); }
  console.log(bad ? `${bad} faults, screenshots in ${OUT}` : `all is well, screenshots in ${OUT}`);
  process.exit(bad ? 1 : 0);
})();
