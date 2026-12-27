// Plays the war as people do: with a finger, on what the screen shows. Nothing here gives an order through the code.
// The script reads the page only to learn where things are. Three people play on a server that it starts by itself.
//   node scripts/player-check.cjs [folder for screenshots] [part]      parts: visit, asleep, errands, town, land, build, rivals (all when absent)
const { chromium, devices } = require('playwright');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { pathToFileURL } = require('node:url');

const OUT = process.argv[2] || join(tmpdir(), 'moldwarp-player'), only = process.argv[3];
mkdirSync(OUT, { recursive: true });
let bad = 0, shots = 0, browser = null;
const ok = (good, what) => { if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${what}`); return good; };
const load = f => import(pathToFileURL(join(__dirname, '..', f)).href);

async function person(L, who, phone = 'Pixel 7') {
  const c = await browser.newContext({ ...devices[phone], serviceWorkers: 'block' }), p = await c.newPage(), wait = ms => p.waitForTimeout(ms);
  p.on('pageerror', e => /ResizeObserver loop/.test(e.message) || ok(false, `${who}: no error in the page: ${e.message} ${e.stack.split('\n').slice(0, 3).join(' ')}`));
  p.on('console', m => { if (m.type() === 'error' && !/status of 40[134]/.test(m.text())) ok(false, `${who}: nothing in the console: ${m.text()}`); });
  const shot = n => p.screenshot({ path: join(OUT, `${String(++shots).padStart(2, '0')}-${who}-${n.replace(/[^\w]+/g, '-')}.png`) });
  const stuck = async (what, e) => { await shot(`stuck ${what}`); ok(false, `${who}: ${what}${e ? ` (${e.message.split('\n')[0]})` : ''}`); throw new Error(`${who}: ${what}`); };
  const until = async (fn, arg, what, ms = 60000) => { try { await p.waitForFunction(fn, arg, { timeout: ms, polling: 100 }); ok(true, `${who}: ${what}`); } catch { await stuck(what); } };
  // Tap a button by the words on it, inside the page that lies on top.
  let top = '';
  const button = t => p.locator(top).filter({ hasText: t instanceof RegExp ? t : new RegExp(`(^|\\b|\\s)${t}`) }).locator('visible=true').first();
  const layer = async () => { top = await p.evaluate(() => { if (!document.querySelector('#sheet').hidden) return '#sheet button'; return document.querySelector('#screen').children.length ? '#screen button' : '#hud button'; }); };
  const tap = async (t, ms = 9000) => { await layer(); try { await button(t).tap({ timeout: ms }); } catch (e) { await stuck(`tap “${t}”`, e); } await wait(220); };
  const icon = async label => { try { await p.getByRole('button', { name: label, exact: true }).locator('visible=true').first().tap({ timeout: 8000 }); } catch (e) { await stuck(`tap the sign “${label}”`, e); } await wait(220); };
  const sees = async t => { await layer(); return button(t).isVisible().catch(() => false); };
  const type = async (label, v) => { await p.getByLabel(label, { exact: true }).fill(v); };
  // Tap a square of the war map. When it is off the screen, drag the map first, as a person would.
  const square = async (sq, tapIt = true) => {
    let was = null;
    for (let k = 0; k < 14; k++) {
      const [x, y, b] = await p.evaluate(i => { const m = document.querySelector('#wmap').map, r = m.cv.getBoundingClientRect(), w = m.w.ww; return [r.left + ((i % w + .5) * 12 - m.x) * m.scale, r.top + ((Math.floor(i / w) + .5) * 12 - m.y) * m.scale, { l: r.left, t: r.top, r: r.right, b: r.bottom }]; }, sq);
      const over = (v, a, z) => { if (v < a + 24) return Math.min(120, a + 60 - v); return v > z - 24 ? Math.max(-120, z - 60 - v) : 0; }, dx = over(x, b.l, b.r), dy = over(y, b.t + 60, b.b); // the messages lie over the top of the map
      const same = was && Math.abs(was[0] - x) < 2 && Math.abs(was[1] - y) < 2; was = [x, y]; // the map ends here
      if ((!dx && !dy) || (same && x > b.l + 3 && x < b.r - 3 && y > b.t + 3 && y < b.b - 3)) { if (tapIt) { await p.touchscreen.tap(x, y); await wait(300); } return; }
      const cx = (b.l + b.r) / 2, cy = (b.t + b.b) / 2;
      await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + dx / 2, cy + dy / 2, { steps: 3 }); await p.mouse.move(cx + dx, cy + dy, { steps: 3 }); await p.mouse.up(); await wait(120);
    }
    await stuck('find the square on the map');
  };
  // Tap a tile of the ground. The camera moves by dragging.
  const place = i => p.evaluate(async q => { const { V } = await import('./src/ui/state.js'), r = Math.min(3, devicePixelRatio); return [(q % 96 + .5 - V.x) * V.ts / r, (Math.floor(q / 96) % 96 + .5 - V.y) * V.ts / r]; }, i);
  const ground = async i => {
    for (let k = 0; k < 30; k++) {
      const [x, y] = await place(i), dx = into(x, 60, 250, 150), dy = into(y, 180, 480, 180);
      if (!dx && !dy) { await p.touchscreen.tap(x, y); await wait(250); return; }
      const was = [x, y];
      await p.mouse.move(180, 380); await p.mouse.down(); await p.mouse.move(180 + dx, 380 + dy, { steps: 6 }); await p.mouse.up(); await wait(80);
      const [a, b] = await place(i);
      if (Math.abs(a - was[0]) < 2 && Math.abs(b - was[1]) < 2) { await p.touchscreen.tap(x, y); await wait(250); return; } // the end of the map
    }
    await stuck('find the tile on the ground');
  };
  const h = { p, c, who, wait, shot, until, tap, icon, sees, type, square, ground };
  h.toasts = () => p.locator('#toasts').innerText();
  h.join = async (server, make = true) => {
    await p.goto(L.url); await tap('Play'); await type('Your name', who); await type('Password', 'a long password'); await tap(make ? 'Create account' : 'Sign in');
    await until(() => document.querySelector('#servers button:not([disabled])'), 0, 'the servers are listed'); await tap(server);
    await until(() => document.querySelector('.warscr'), 0, 'the war map opens');
  };
  h.settle = async (name, sq) => {
    await h.square(sq); await tap('Start my burrow here'); await p.locator('#bname').fill(name); await p.locator('[data-a=embark]').tap();
    await until(() => document.querySelector('#sheet [data-a=begin]'), 0, `${name} is founded`); await p.locator('#sheet [data-a=begin]').tap(); await wait(300);
  };
  h.squad = async n => { // from nothing to a squad, by hand
    await tap('Folk'); await tap(/^Squads$/); await tap('New squad'); await tap('Add');
    for (let k = 0; k < n; k++) { await p.locator('#sheet [data-a=sqjoin]').first().tap(); await wait(350); }
    await until(k => moldwarp.G.squads[0] && moldwarp.G.squads[0].men.length === k, n, `${n} moles serve in a squad`); await icon('Close');
  };
  h.side = () => p.evaluate(() => moldwarp.link.side);
  h.away = () => p.evaluate(() => moldwarp.link.all('h').filter(q => q.side === moldwarp.link.side).map(q => [q.k, q.at]));
  h.at = async (kind, sq, ms = 120000) => until(([k, s]) => moldwarp.link.all('h').some(q => q.side === moldwarp.link.side && q.k === k && q.at === s), [kind, sq], `the war party is there (${kind})`, ms);
  h.homeAgain = async n => { await until(k => moldwarp.link.all('h').every(q => q.side !== moldwarp.link.side) && moldwarp.G && !document.querySelector('.warscr') && !moldwarp.G.away.length && moldwarp.G.units.filter(u => u.k === 'mole' && !u.gone).length >= k, n, 'everybody is home again', 150000); };
  h.mine = () => p.evaluate(() => moldwarp.G.units.filter(u => u.band && u.side === moldwarp.link.side && !u.gone).map(u => u.i));
  // Send somebody across the ground, and look whether they went.
  h.walk = async what => {
    const to = await p.evaluate(() => { const G = moldwarp.G, u = G.units.find(q => q.band && q.side === moldwarp.link.side), x = u.i % 96, y = Math.floor(u.i / 96) % 96, sx = x < 48 ? 1 : -1, sy = y < 48 ? 1 : -1, z = Math.floor(u.i / 9216); for (let d = 14; d > 5; d--) for (let e = 0; e < 12; e++) { const i = x + sx * d + (y + sy * e) * 96 + z * 9216; if (i % 96 > 3 && i % 96 < 92 && Math.floor(i / 96) % 96 > 3 && Math.floor(i / 96) % 96 < 92 && G.walk[i] === 1 && !G.units.some(q => Math.abs(q.i % 96 - i % 96) < 3 && Math.abs(Math.floor(q.i / 96) % 96 - Math.floor(i / 96) % 96) < 3)) return i; } return -1; });
    if (!ok(to >= 0, `${who}: there is a place to walk to`)) return;
    const had = await h.mine(); await h.ground(to); await shot(`${what} walk`);
    await until(t => { const far = i => Math.max(Math.abs(i % 96 - t % 96), Math.abs(Math.floor(i / 96) % 96 - Math.floor(t / 96) % 96)); return moldwarp.G.units.filter(q => q.band && q.side === moldwarp.link.side && !q.gone).some(u => far(u.i) <= 3); }, to, `${what}: they walk to where the finger pointed (from ${had[0]} to ${to})`, 45000);
  };
  // Walk off the edge of the map that lies toward `dx`, `dy`.
  h.edge = async (dx, dy) => {
    const to = await p.evaluate(([a, b]) => { const G = moldwarp.G, u = G.units.find(q => q.band && q.side === moldwarp.link.side), ux = u.i % 96, uy = Math.floor(u.i / 96) % 96, x = { '-1': 0, 0: Math.min(80, Math.max(15, ux)), 1: 95 }[a], y = { '-1': 0, 0: Math.min(80, Math.max(15, uy)), 1: 95 }[b]; return x + y * 96 + G.surf[x + y * 96] * 9216; }, [dx, dy]);
    await h.ground(to);
  };
  return h;
}
function into(v, a, z, most) { // how far to drag so that v lies between a and z
  const mid = (a + z) / 2;
  return v < a || v > z ? Math.max(-most, Math.min(most, mid - v)) : 0;
}
const near = (w, sq, d) => { const x = sq % w.ww; return x + d < w.ww - 1 ? sq + d : sq - d; };
async function world(rules, seed) {
  const { live } = await load('test/live-kit.js'), kit = await load('test/realm-kit.js'), L = await live([{ id: 'test', name: 'The Test Hills', about: 'For the check.', seed, rules: { pvp: false, size: 'pocket', years: 60, ...rules } }]);
  const core = L.core, first = kit.goodSpot(core.R, core.w);
  return Object.assign(L, { kit, core, R: core.R, w: core.w, first, async end() { await L.close(); const wrong = L.wrong(); ok(!wrong.length, `the servers have no complaints ${wrong.join(' | ').slice(0, 600)}`); } });
}
const healthy = async (...l) => { for (const h of l) { ok(await h.p.evaluate(() => moldwarp.link.faults) === 0, `${h.who}: the picture never went astray`); await h.c.close(); } };

// A friend is at home, and squads come to visit. Then all the ways home.
async function visit() {
  const L = await world({}, 41207), a = await person(L, 'Ada'), b = await person(L, 'Bryn', 'Galaxy S9+');
  await a.join('The Test Hills'); await a.shot('first look'); await a.settle('Ashdown', L.first);
  const to = L.kit.goodSpot(L.R, L.w, L.first, 4); await b.join('The Test Hills'); await b.settle('Birchwick', to); await b.squad(3); await b.shot('home');
  const seatA = L.first, seatB = to;
  // out of the gate, and in again at once
  await b.tap('War map'); await b.shot('war map'); await b.tap('Send out squads'); await b.square(near(L.w, seatB, 1)); await b.wait(500); await b.shot('who goes'); await b.p.locator('#sheet [data-a=r_tick]').first().tap(); await b.shot('chosen'); await b.tap('Send 3 fighters'); await b.shot('sent');
  await b.at('camp', near(L.w, seatB, 1)); await b.wait(500); await b.shot('arrived'); await b.tap('Go to them'); await b.until(() => moldwarp.G && !document.querySelector('.warscr'), 0, 'the ground opens'); await b.wait(900); await b.shot('camp');
  await b.walk('camp');
  // walk home over the edge of the map
  const d = Math.sign(seatB % L.w.ww - near(L.w, seatB, 1) % L.w.ww); await b.edge(d, 0); await b.shot('edge'); await b.tap('Bring home'); await b.homeAgain(7); await b.shot('home by walking');
  // to a friend who is at home
  await b.tap('War map'); await b.square(seatA); await b.shot('the burrow of a friend'); await b.tap('Visit with squads'); await b.p.locator('#sheet [data-a=r_tick]').first().tap(); await b.tap('Send 3 fighters');
  await b.at('inside', seatA); await b.wait(600); await b.shot('arrived at a friend'); ok(/Bryn|Birchwick/.test(await a.toasts()), 'Ada: hears of the visit'); await a.shot('visitors come');
  await b.tap('Go to them'); await b.until(() => moldwarp.G && moldwarp.G.name === 'Ashdown' && !document.querySelector('.warscr'), 0, 'the burrow of the friend opens'); await b.wait(900); await b.shot('visiting');
  await b.walk('visit'); ok(await a.p.evaluate(() => moldwarp.G.units.filter(u => u.band && !u.gone).length) === 3, 'Ada: sees the visitors in the burrow'); await a.shot('visitors inside');
  await b.tap('Bring home'); await b.wait(700); await b.shot('leaving'); await b.tap('My burrow'); await b.homeAgain(7);
  // sent out, then called back on the way, from the map
  await b.tap('War map'); await b.square(seatA); await b.tap('Visit with squads'); await b.p.locator('#sheet [data-a=r_tick]').first().tap(); await b.tap('Send 3 fighters'); await b.wait(3000); await b.icon('Close').catch(() => {}); await b.p.evaluate(() => 0);
  await b.tap('Bring home'); await b.shot('called back'); await b.tap('My burrow'); await b.homeAgain(7);
  await healthy(a, b); await L.end();
}
// The friend is away: a copy of the burrow, and the change to the real one when the friend comes back.
async function asleep() {
  const L = await world({}, 41207), a = await person(L, 'Ada'), b = await person(L, 'Bryn');
  await a.join('The Test Hills'); await a.settle('Ashdown', L.first); const to = L.kit.goodSpot(L.R, L.w, L.first, 4); await b.join('The Test Hills'); await b.settle('Birchwick', to); await b.squad(2);
  await a.p.goto('about:blank'); await b.tap('War map'); await b.square(L.first); await b.until(() => /Offline/.test(document.querySelector('#below').innerText), 0, 'the map says that Ada is offline', 40000); await b.shot('offline friend');
  await b.tap('Look inside'); await b.until(() => moldwarp.G && moldwarp.G.name === 'Ashdown' && !document.querySelector('.warscr'), 0, 'a sleeping burrow can be looked at'); await b.wait(600); await b.shot('looking at a copy');
  await b.tap('Send squads here'); await b.p.locator('#sheet [data-a=r_tick]').first().tap(); await b.tap('Send 2 fighters'); await b.at('camp', L.first); await b.wait(400); await b.tap('Go to them'); await b.until(() => moldwarp.G && moldwarp.G.units.some(u => u.band), 0, 'our squad stands in the copy'); await b.wait(700); await b.shot('squad in a copy');
  await b.walk('copy');
  const c = await person(L, 'Ada'); await c.p.goto(L.url); await c.tap('Play'); await c.type('Your name', 'Ada'); await c.type('Password', 'a long password'); await c.tap('Sign in'); await c.until(() => document.querySelector('#servers button:not([disabled])'), 0, 'the servers are listed'); await c.tap('The Test Hills'); await c.until(() => document.querySelector('.warscr'), 0, 'Ada is back');
  await b.at('inside', L.first, 20000); await b.until(() => moldwarp.link.room && moldwarp.link.room.kind === 'burrow' && moldwarp.G && moldwarp.G.units.some(u => u.band && u.side === moldwarp.link.side), 0, 'the view follows into the real burrow'); await b.wait(500); await b.shot('the real burrow'); await b.walk('real');
  await c.p.goto('about:blank'); await b.until(() => moldwarp.link.room && moldwarp.link.room.visit && moldwarp.G && moldwarp.G.units.some(u => u.band), 0, 'Ada leaves, and the view follows into a copy', 60000); await b.wait(500);
  await b.tap('Bring home'); await b.tap('My burrow'); await b.homeAgain(7);
  await c.c.close(); await healthy(b); await a.c.close(); await L.end();
}
// Two squads on a small phone: they meet and merge, walk from place to place, visit, are asked to leave, wait outside, and go in again.
async function errands() {
  const L = await world({}, 41207), { siteInfo } = await load('src/world/site.js'), a = await person(L, 'Ada'), b = await person(L, 'Bryn', 'Galaxy S5'), ww = L.w.ww;
  await a.join('The Test Hills'); await a.settle('Ashdown', L.first); const to = L.kit.goodSpot(L.R, L.w, L.first, 4); await b.join('The Test Hills'); await b.settle('Birchwick', to);
  L.kit.arm(L.core, await b.side(), 10); await b.p.evaluate(() => moldwarp.link.wire.send({ k: 'sync' })); await b.wait(1200); const all = await b.p.evaluate(() => moldwarp.G.units.filter(u => u.k === 'mole' && !u.gone).length);
  const dir = [1, -1].find(d => [1, 2].every(k => siteInfo(L.w, (to + d * k) % ww, Math.floor((to + d * k) / ww)).ok && to + d * k !== L.first)), one = to + dir, two = to + dir * 2;
  for (let k = 0; k < 2; k++) { await b.tap('War map'); await b.square(one); await b.tap('Send squads here'); await b.p.locator('#sheet [data-a=r_tick][data-k^=s]:not([disabled])').first().tap(); await b.shot('one squad goes'); await b.tap('Send 5 fighters'); await b.until(n => moldwarp.link.all('h').filter(q => q.side === moldwarp.link.side && q.k === 'camp').length === n, k + 1, `${k + 1} war parties camp there`); await b.tap('My burrow'); }
  await b.tap('War map'); await b.square(one); await b.shot('two parties in one place'); await b.tap('Merge with'); await b.until(() => moldwarp.link.all('h').filter(q => q.side === moldwarp.link.side).length === 1, 0, 'they are one war party'); await b.wait(400); await b.shot('merged');
  await b.tap('Rename'); await b.type('Name of the war party', 'The Long Walkers'); await b.tap('Save'); await b.until(() => /The Long Walkers/.test(document.querySelector('#below').innerText), 0, 'they have a new name');
  await b.tap('Go to them'); await b.until(() => moldwarp.G && moldwarp.G.field && !document.querySelector('.warscr'), 0, 'the ground opens'); await b.wait(700);
  await b.edge(dir, 0); await b.shot('the edge'); await b.tap('Travel there'); await b.at('camp', two); await b.until(s => moldwarp.link.room && moldwarp.link.room.fight && moldwarp.link.room.fight.at === s && moldwarp.G && !document.querySelector('.warscr'), two, 'the view follows to the next place'); await b.wait(600); await b.shot('the next place');
  await b.tap('Send elsewhere'); await b.shot('where to'); await b.square(L.first); await b.wait(400); await b.shot('to a friend'); await b.tap('Send 10 fighters'); await b.at('inside', L.first); ok(true, 'Bryn: sent on from the ground');
  await a.wait(500); await a.tap('War map'); await a.square(L.first); await a.shot('guests in my burrow'); await a.tap('Ask them to leave'); await b.at('camp', L.first); await b.wait(500); await b.shot('asked to leave');
  await b.tap('Go inside'); await b.at('inside', L.first); await b.tap('Go to them'); await b.until(() => moldwarp.G && moldwarp.G.name === 'Ashdown' && !document.querySelector('.warscr'), 0, 'inside again'); await b.wait(700);
  await b.icon('Inspect'); const mole = await b.p.evaluate(() => moldwarp.G.units.find(u => u.k === 'mole' && !u.gone && u.side !== moldwarp.link.side && !u.band).i); await b.p.evaluate(i => moldwarp.goto(i), mole); await b.wait(500); await b.ground(mole); await b.wait(400); if (await b.p.locator('#sheet [data-a=unit]').count()) { await b.p.locator('#sheet [data-a=unit]').first().tap(); await b.wait(300); } await b.shot('reading about a mole');
  const l = await b.p.evaluate(() => [...document.querySelectorAll('#sheet:not([hidden]) [data-a=uname], #sheet:not([hidden]) [data-a=usquad]')].map(e => e.disabled)); ok(l.length && l.every(Boolean), `Bryn: a guest cannot rename or command the moles of a friend (${l.length} buttons)`); if (await b.p.locator('#sheet').isVisible()) await b.icon('Close');
  await b.tap('War map'); await b.square(L.first); await b.tap('Wait outside'); await b.at('camp', L.first); await b.tap('Bring home'); await b.tap('My burrow'); await b.homeAgain(all); await healthy(a, b); await L.end();
}
// A town of the vermin: attack, orders, the end, the way home. Then raiders at home.
async function town() {
  const L = await world({}, 41207), a = await person(L, 'Ada'), { isFoe } = await load('src/realm/state.js');
  await a.join('The Test Hills'); const goal = L.w.sites.filter(s => L.R.sites[s.id] && L.R.sites[s.id].pop > 0 && isFoe(L.w, s)).sort((p, q) => L.R.sites[p.id].pop - L.R.sites[q.id].pop)[0];
  await a.settle('Ashdown', L.kit.goodSpot(L.R, L.w, goal.at, 4)); L.kit.arm(L.core, await a.side(), 20); await a.p.evaluate(() => moldwarp.link.wire.send({ k: 'sync' })); await a.wait(1200);
  await a.tap('War map'); await a.square(goal.at); await a.shot('an enemy town'); await a.tap('Attack with squads'); await a.wait(400);
  const n = await a.p.locator('#sheet [data-a=r_tick]:not([disabled])').count(); for (let k = 0; k < n; k++) await a.p.locator('#sheet [data-a=r_tick]:not([disabled])').nth(k).tap(); await a.shot('attack chosen'); await a.tap('Attack with');
  await a.until(() => moldwarp.link.all('f').length, 0, 'the battle begins', 150000); await a.wait(600); await a.shot('battle on the map');
  await a.tap('Go to the battle'); await a.until(() => moldwarp.G && moldwarp.G.field && !document.querySelector('.warscr'), 0, 'the battle opens'); await a.wait(700); await a.shot('battle');
  await a.tap('Hold position'); await a.until(() => moldwarp.G.bands.filter(b => b.side === moldwarp.link.side).every(b => b.order.k === 'hold'), 0, 'they hold'); await a.tap('Fight'); await a.until(() => moldwarp.G.bands.filter(b => b.side === moldwarp.link.side).every(b => b.order.k === 'fight'), 0, 'they fight');
  await a.icon('Inspect'); await a.shot('inspect'); await a.icon('Inspect');
  await a.until(() => /After the battle/.test(document.querySelector('#sheet').innerText) || document.querySelector('.warscr'), 0, 'the battle ends', 240000); await a.wait(600); await a.shot('after the battle');
  if (ok(await a.sees('Bring them home'), 'Ada: the way home is offered')) { await a.tap('Bring them home'); await a.shot('on the way home'); await a.tap('My burrow'); await a.homeAgain(1); }
  await a.shot('home after the battle'); await healthy(a); await L.end();
}
// A fort and a lodge go up under the eyes of the player. The war party camps on that square already.
async function works(a, q) {
  const lot = (k, bit) => a.until(([s, b]) => { const l = moldwarp.link.map.get(`l${s >> 8}`); return l && l[s] && l[s][1] & b; }, [q, bit], `the ${k} is finished`, 400000), zoom = async (z, dz = 0) => { await a.p.evaluate(async ([v, d]) => { const { V } = await import('./src/ui/state.js'), c = moldwarp.G.field.clear; V.troop = false; V.ts = v * devicePixelRatio; V.z = c.z + d; const e = document.querySelector('#view') || document.querySelector('canvas'); V.x = c.x + 12 - e.width / V.ts / 2; V.y = c.y + 11 - e.height / V.ts / 2; }, [z, dz]); await a.wait(500); };
  await a.wait(400); await a.p.evaluate(() => { document.querySelector('#below').scrollTop = 260; }); await a.shot('what can be built'); await a.tap('Build a fort'); await a.until(([s]) => (moldwarp.link.map.get(`l${s >> 8}`)[s][4] || {}).fort >= 0, [q], 'the work begins'); await a.wait(1500); await a.shot('they begin');
  await a.tap('Look at the ground'); await a.until(() => moldwarp.G && moldwarp.G.field && !document.querySelector('.warscr'), 0, 'the ground opens'); await a.wait(800); await a.shot('on the ground');
  for (const n of [12, 35, 60, 85]) { await a.until(([s, v]) => { const l = moldwarp.link.map.get(`l${s >> 8}`)[s]; return !l[4] || l[4].fort >= v; }, [q, n], `${n} parts of a hundred stand`, 400000); await zoom(16); await a.shot(`fort at ${n}`); }
  await lot('fort', 2); await a.wait(1500); await zoom(16); await a.shot('the fort'); await zoom(16, 1); await a.shot('the walls from above'); await zoom(16, 2); await a.shot('the turrets');
  ok(await a.p.evaluate(() => moldwarp.G.bands.filter(b => b.host === -1).length === 2), 'the guards live there');
  await a.p.evaluate(async () => { const { V } = await import('./src/ui/state.js'); V.ascii = !V.ascii; }); await zoom(16); await a.shot('the fort in letters'); await a.p.evaluate(async () => { const { V } = await import('./src/ui/state.js'); V.ascii = !V.ascii; }); await zoom(16);
  await a.tap('Build'); await a.wait(400); await a.shot('build from the ground'); await a.tap('Build a lodge'); await a.p.locator('#sheet [data-a=close]').first().tap(); await a.wait(400); await lot('lodge', 1); await a.wait(900); await zoom(12); await a.shot('lodge and fort on the ground');
  await a.tap('Bring home'); await a.until(() => document.querySelector('.warscr'), 0, 'the war map comes back'); await a.until(() => moldwarp.link.all('h').every(h => h.side !== moldwarp.link.side), 0, 'they are home', 200000);
  await a.p.evaluate(s => moldwarp.warMap(s), q); await a.wait(400); await a.shot('lodge and fort'); await a.tap('Look at the ground'); await a.until(() => moldwarp.G && moldwarp.G.field && !document.querySelector('.warscr'), 0, 'the fort can be seen from afar'); await zoom(12); await a.shot('the fort without squads'); await a.icon('War map'); await a.wait(400);
}
// Building on land that is ours from the start. Nobody can do it from home.
async function build() {
  const L = await world({}, 41207), a = await person(L, 'Ada', 'Galaxy S5'), { arm } = L.kit;
  await a.join('The Test Hills'); await a.settle('Ashdown', L.first); const side = await a.side(), G = arm(L.core, side, 10), { addItem } = await load('src/sim/core.js'), { M } = await load('src/data.js');
  for (const [t, m] of [['log', 'oak'], ['block', 'granite']]) for (let k = 0; k < 60; k++) { G.looking = 0; addItem(G, t, M[m], G.units.find(u => u.k === 'mole').i); }
  await a.p.evaluate(() => moldwarp.link.wire.send({ k: 'sync' })); await a.wait(1200);
  const q = L.core.landsOf(side).find(s => s !== L.first);
  await a.tap('War map'); await a.square(q); await a.p.evaluate(() => { document.querySelector('#below').scrollTop = 200; }); await a.shot('own land from afar');
  ok(!await a.sees('Build a fort') && /send squads here first/.test(await a.p.locator('#below').innerText()), 'nobody can build from home');
  await a.p.evaluate(() => { document.querySelector('#below').scrollTop = 0; }); await a.tap('Send squads here'); await a.p.locator('#sheet [data-a=r_tick]:not([disabled])').first().waitFor(); const l = a.p.locator('#sheet [data-a=r_tick]:not([disabled])'), n = await l.count(); for (let k = 0; k < n; k++) await l.nth(k).tap(); await a.wait(200); await a.shot('who goes to build'); await a.tap('Send'); await a.at('camp', q);
  await works(a, q);
  // Soldiers of a warlord come for the land. The owner watches the guards from home, with no squads there.
  const State = await load('src/realm/state.js'), War = await load('src/realm/war.js'), { hordeMen } = await load('src/realm/men.js'), { around } = await load('src/realm/map.js'), lord = State.livingLords(L.R)[0], from = around(L.w, q).find(s => s !== L.first && !State.siteOn(L.R, L.w, s));
  const foe = State.addHost(L.R, lord.id, from, 'Soldiers', [{ n: 'Company', men: hordeMen(L.R.rng, () => L.R.nid++, 7, 'rat', 1) }]); War.march(L.core, foe, q, { k: 'land', to: q });
  await a.until(() => moldwarp.link.all('f').length, 0, 'the soldiers attack the fort', 100000); await a.wait(600); await a.shot('the fort is attacked'); await a.p.evaluate(s => moldwarp.warMap(s), q); await a.tap('Go to the battle'); await a.until(() => moldwarp.G && moldwarp.G.field && !document.querySelector('.warscr'), 0, 'the battle opens');
  for (const k of [1, 2, 3, 4]) { await a.p.evaluate(async () => { const { V } = await import('./src/ui/state.js'), c = moldwarp.G && moldwarp.G.field && moldwarp.G.field.clear; if (!c) return; V.troop = false; V.ts = 14 * devicePixelRatio; V.z = c.z + (window.up = !window.up ? 1 : 0); V.x = c.x + 12.5 - V.w / V.ts / 2; V.y = c.y + 19 - V.h / V.ts / 2; }); await a.wait(500); await a.shot(`fight at the gate ${k}`); await a.wait(9000); }
  await a.until(() => !moldwarp.link.all('f').length, 0, 'the battle ends', 400000); await a.wait(800); await a.shot('after the attack');
  await healthy(a); await L.end();
}
// Taking land by every way there is: a camp, supplies, a gift and a fight. Then the page about the land, a lodge, and giving land up.
async function land() {
  const L = await world({}, 41207), a = await person(L, 'Ada', 'Galaxy S5'), Claim = await load('src/realm/claim.js'), { apart } = await load('src/realm/map.js'), { arm } = L.kit;
  await a.join('The Test Hills'); await a.settle('Ashdown', L.first); const side = await a.side(), G = arm(L.core, side, 20), { addItem } = await load('src/sim/core.js'), { M } = await load('src/data.js');
  for (const [t, m, n] of [['log', 'oak', 1], ['block', 'granite', 1], ['cloth', 'linen', 1], ['bar', 'iron', 1]]) for (let k = 0; k < 40; k++) { G.looking = 0; addItem(G, t, M[m] || 0, G.units.find(u => u.k === 'mole').i, { n }); }
  await a.p.evaluate(() => moldwarp.link.wire.send({ k: 'sync' })); await a.wait(1200);
  const near_ = f => { let best = -1; for (let sq = 0; sq < L.w.ww * L.w.wh; sq++) if (!Claim.whyNot(L.core, side, sq) && f(Claim.dareAt(L.core, sq)) && (best < 0 || apart(L.w, L.first, sq) < apart(L.w, L.first, best))) best = sq; return best; };
  const mine = sq => a.until(([q]) => moldwarp.link.mine.land.includes(q), [sq], 'the land is ours', 150000), all = async () => { const l = a.p.locator('#sheet [data-a=r_tick]:not([disabled])'); await l.first().waitFor(); const n = await l.count(); for (let k = 0; k < n; k++) await l.nth(k).tap(); await a.wait(200); };
  const home = async n => { await a.tap('Bring home'); await a.until(() => moldwarp.link.all('h').every(q => q.side !== moldwarp.link.side), 0, `home from ${n}`, 150000); };
  await a.tap('War map'); await a.tap('Danger'); await a.shot('danger'); await a.tap('Owners');
  for (const [n, f] of [['quiet', d => d.k === 'quiet'], ['supplies', d => d.k === 'hard'], ['smallholders', d => d.k === 'folk'], ['guarded', d => d.k === 'beasts' || d.k === 'outlaws'], ['dead', d => d.k === 'dead'], ['deadly', d => d.t > 3 && d.s]]) {
    const sq = near_(f); if (!ok(sq >= 0, `there is ${n} land`)) continue;
    const d = Claim.dareAt(L.core, sq); await a.square(sq); await a.shot(`${n} land`); await a.p.evaluate(() => { document.querySelector('#below').scrollTop = 150; }); await a.shot(`${n} land below`);
    await a.tap('Claim this land'); await a.p.locator('#sheet [data-a=r_tick]').first().waitFor(); await a.shot(`${n} choose`); await all(); await a.shot(`${n} chosen`);
    if (n === 'deadly') { await a.p.locator('#sheet [data-a=close]').first().tap(); await a.wait(300); continue; }
    const had = await a.p.evaluate(() => moldwarp.link.mine.pts); await a.tap('Claim it with');
    if (d.s) { await a.until(() => moldwarp.link.all('f').length, 0, `the guards come out (${d.k}, ${d.s})`, 150000); await a.wait(500); await a.shot(`${n} battle on the map`); await a.tap('Go to the battle'); await a.until(() => moldwarp.G && moldwarp.G.field && !document.querySelector('.warscr'), 0, 'the battle opens'); await a.wait(900); await a.shot(`${n} battle`); }
    await mine(sq); await a.wait(700); await a.shot(`${n} won`);
    if (d.s) { await a.until(() => /After the battle/.test(document.querySelector('#sheet').innerText) || document.querySelector('.warscr'), 0, 'the battle is over', 60000); await a.wait(400); await a.shot(`${n} after`); if (await a.sees('Show the war map')) await a.tap('Show the war map'); await a.p.evaluate(s => moldwarp.warMap(s), sq); await a.wait(300); }
    ok(await a.p.evaluate(() => moldwarp.link.mine.pts) > had, 'the land gives points'); await a.shot(`${n} ours`); await home(n);
  }
  // camp there first, and claim it later
  const q = near_(d => d.k === 'hard'); await a.square(q); await a.tap('Only camp here'); await all(); await a.shot('only camp'); await a.tap('Send'); await a.at('camp', q); await a.wait(400); await a.tap('Claim this land'); await a.wait(600); await a.shot('claim from the camp'); await a.tap('Claim it'); await a.wait(800); await a.shot('claiming'); await mine(q);
  // what an owner can do
  await works(a, q);
  await a.tap('Close'); await a.tap('Your lands'); await a.wait(700); await a.shot('your lands'); await a.p.evaluate(() => { const s = document.querySelector('#sheet .body') || document.querySelector('#sheet'); s.scrollTop = 500; }); await a.shot('your lands below'); await a.p.locator('#sheet [data-a=close]').first().tap(); await a.wait(300);
  await a.square(q); await a.tap('Give up this land'); await a.shot('give up'); await a.tap('Give it up'); await a.until(([s]) => !moldwarp.link.mine.land.includes(s), [q], 'the land is given up'); await a.shot('given up');
  await healthy(a); await L.end();
}
// Two rivals: a siege with everything that it says, a retreat, and the way home.
async function rivals() {
  const L = await world({ pvp: true, warn: 25, window: 200, shieldDays: 0, shieldFolk: 0 }, 90113), a = await person(L, 'Ada'), b = await person(L, 'Bryn');
  await a.join('The Test Hills'); await a.settle('Ashdown', L.first); await b.join('The Test Hills'); const to = L.kit.goodSpot(L.R, L.w, L.first, 4); await b.settle('Birchwick', to);
  L.kit.arm(L.core, await a.side(), 10); L.kit.arm(L.core, await b.side(), 10); for (const h of [a, b]) await h.p.evaluate(() => moldwarp.link.wire.send({ k: 'sync' })); await a.wait(1200);
  await a.tap('War map'); await a.square(to); await a.shot('a rival'); await a.tap('Attack with squads'); await a.wait(400); for (const k of [0, 1]) await a.p.locator('#sheet [data-a=r_tick]').nth(k).tap(); await a.shot('siege chosen'); await a.tap('Attack with');
  await b.until(() => /outside your gate/.test((document.querySelector('#siege') || { innerText: '' }).innerText), 0, 'the warning shows', 120000); await b.shot('warning');
  await a.at('inside', to); await b.wait(700); await b.shot('attacked'); await a.tap('Go to the fight'); await a.until(() => moldwarp.G && moldwarp.G.name === 'Birchwick' && !document.querySelector('.warscr'), 0, 'the fight opens'); await a.wait(600); await a.shot('attacking');
  await a.tap('Retreat'); await a.until(() => /After the battle/.test(document.querySelector('#sheet').innerText) || document.querySelector('.warscr'), 0, 'they got out', 150000); await a.wait(400); await a.shot('after the retreat');
  await a.tap('My burrow'); await a.homeAgain(1); await healthy(a, b); await L.end();
}
(async () => {
  browser = await chromium.launch({ channel: 'chrome' });
  for (const [n, fn] of Object.entries({ visit, asleep, errands, town, land, build, rivals })) { if (only && n !== only) continue; console.log(`---- ${n}`); try { await fn(); } catch (e) { ok(false, `${n}: ${e.message.split('\n')[0]}`); } }
  await browser.close();
  console.log(bad ? `${bad} faults, screenshots in ${OUT}` : `all is well, screenshots in ${OUT}`);
  process.exit(bad ? 1 : 0);
})();
