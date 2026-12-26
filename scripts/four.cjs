// Four players in four browsers on one real server. Each raises a host, and all four fight over the same square.
//   npm run four               one window with the four screens in it, live
//   npm run four -- [folder]   no window: the screens go to the folder as pictures, with the time of each
// It needs Chrome, and Firefox and WebKit from `npx playwright install firefox webkit`.
// The burrows get trained soldiers at the start, because the training alone takes hours.
const { chromium, firefox, webkit } = require('playwright');
const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const http = require('node:http');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { pathToFileURL } = require('node:url');

const OUT = process.argv[2] || '', SEEN = !OUT, BLANK = 9000, SIZE = { width: 412, height: 840 };
const PLAYERS = [
  { name: 'Ada', burrow: 'Ashdown', host: 'The Long March', on: 'Chrome', col: '#f0a838', dir: [0, -1] },
  { name: 'Bryn', burrow: 'Birchwick', host: 'The Wet Boots', on: 'Firefox', col: '#58c0f0', dir: [1, 0] },
  { name: 'Cole', burrow: 'Copperhill', host: 'The Third Shift', on: 'WebKit (Safari)', col: '#8fd860', dir: [0, 1] },
  { name: 'Dara', burrow: 'Dunmoss', host: 'The Night Bakers', on: 'Chrome', col: '#e080d0', dir: [-1, 0] },
];
const wait = ms => new Promise(r => { setTimeout(r, ms); });
const log = { shots: [], marks: [], state: [], hashes: {} }, t0 = Date.now();
const mark = txt => { log.marks.push({ t: Date.now() - t0, txt }); console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)} s  ${txt}`); };
let bad = 0;
const fault = t => { bad++; console.log(`FAULT ${t}`); };

function engine(p) {
  if (p.on === 'Chrome') return [chromium, { channel: 'chrome' }];
  return p.on === 'Firefox' ? [firefox, {}] : [webkit, {}];
}
async function open(p, k, url) {
  const [kind, o] = engine(p), look = { hasTouch: true, serviceWorkers: 'block', viewport: SIZE, deviceScaleFactor: 2, ...(kind === firefox ? {} : { isMobile: true }) };
  p.browser = await kind.launch(o); p.ctx = await p.browser.newContext(look); p.page = await p.ctx.newPage();
  p.page.on('pageerror', e => /ResizeObserver loop/.test(e.message) || fault(`${p.name}: ${e.message}`));
  await p.ctx.addInitScript(() => window.addEventListener('pointerdown', e => { // show where the finger is
    const d = document.createElement('i');
    d.style.cssText = `position:fixed;left:${e.clientX - 17}px;top:${e.clientY - 17}px;width:34px;height:34px;border-radius:50%;background:#ffffff70;border:2px solid #fff;z-index:99999;pointer-events:none`;
    document.documentElement.append(d); setTimeout(() => d.remove(), 450);
  }, true));
  await p.page.goto(url);
  if (OUT) mkdirSync(join(OUT, String(k)), { recursive: true });
  let n = 0;
  await p.page.screencast.start({ size: { width: SIZE.width * 2, height: SIZE.height * 2 }, quality: 88, onFrame: f => {
    if (f.data.length < BLANK) return; // Firefox without a window sometimes hands over an empty picture
    if (SEEN) { wall.show(k, f.data); return; }
    const file = `${k}/${String(++n).padStart(6, '0')}.jpg`;
    log.shots.push({ k, t: Date.now() - t0, file }); writeFileSync(join(OUT, file), f.data);
  } });
  p.tap = async (s, slow = 250) => { await p.page.locator(s).first().tap({ timeout: 15000 }); await wait(slow); };
  p.until = (fn, arg, ms = 60000) => p.page.waitForFunction(fn, arg, { timeout: ms, polling: 100 });
  p.square = async sq => { await p.page.evaluate(i => { const b = document.createElement('button'); b.dataset.a = 'r_sq'; b.dataset.k = i; document.querySelector('.warscr').append(b); b.click(); b.remove(); }, sq); await wait(300); };
}
// One window that shows what the four hidden browsers show, as it happens.
const wall = {
  now: [],
  show(k, jpg) { wall.now[k] = jpg; },
  async open() {
    const cell = (p, k) => `<div style="border-color:${p.col}"><p style="background:${p.col}"><b>${p.name} of ${p.burrow}</b><span>${p.on}</span></p><canvas id="c${k}" width="${SIZE.width * 2}" height="${SIZE.height * 2}"></canvas></div>`;
    // Each screen asks for the newest picture again and again.
    const draw = "for (const c of document.querySelectorAll('canvas')) (async () => { for (;;) { try { const r = await fetch('/' + c.id[1]); if (r.status === 200) c.getContext('2d').drawImage(await createImageBitmap(await r.blob()), 0, 0, c.width, c.height); } catch { /* the show is over */ } await new Promise(f => setTimeout(f, 30)); } })();";
    const page = `<!doctype html><meta charset="utf-8"><title>Moldwarp, four players</title><style>body{margin:0;background:#15100d;font:15px system-ui;display:flex;justify-content:center;gap:8px;height:100vh;padding:6px;box-sizing:border-box}div{border:2px solid;display:flex;flex-direction:column;min-width:0}p{margin:0;padding:4px 8px;display:flex;justify-content:space-between;gap:8px;white-space:nowrap;overflow:hidden}canvas{flex:1;min-height:0;object-fit:contain}</style>${PLAYERS.map(cell).join('')}<script>${draw}</script>`;
    wall.web = http.createServer((q, r) => {
      const k = Number(q.url.slice(1));
      if (q.url === '/') { r.setHeader('content-type', 'text/html'); r.end(page); return; }
      if (!wall.now[k]) { r.statusCode = 204; r.end(); return; }
      r.setHeader('cache-control', 'no-store'); r.end(wall.now[k]);
    });
    await new Promise(f => { wall.web.listen(0, 'localhost', f); });
    wall.browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--window-position=0,30', '--window-size=1500,900'] });
    await (await wall.browser.newPage({ viewport: null })).goto(`http://localhost:${wall.web.address().port}/`);
  },
  async close() { await wall.browser.close(); wall.web.closeAllConnections(); wall.web.close(); },
};
async function signIn(p) {
  await p.tap('[data-a=online]');
  await p.page.fill('#sname', p.name); await p.page.fill('#spass', 'a long password');
  await wait(500); await p.tap('[data-a=r_make]');
  await p.until(() => document.querySelector('[data-a=r_join]')); await wait(900);
  await p.tap('[data-a=r_join]'); await p.until(() => document.querySelector('.warscr'));
}
async function found(p) {
  await p.square(p.seat); await p.tap('[data-a=r_settle]');
  await p.page.fill('#pname, .body input', p.burrow); await p.tap('[data-a=embark]');
  await p.until(() => !!document.querySelector('#sheet [data-a=begin]') && moldwarp.G);
  await p.tap('#sheet [data-a=begin]');
  p.side = await p.page.evaluate(() => moldwarp.link.side);
}
async function raise(p) {
  await p.tap('[data-a=r_raise]', 500);
  await p.until(() => document.querySelector('#sheet [data-a=r_tick]'));
  for (let k = 0, n = await p.page.locator('#sheet [data-a=r_tick]').count(); k < n; k++) await p.page.locator('#sheet [data-a=r_tick]').nth(k).tap();
  await p.page.fill('#hostn', p.host); await wait(600); await p.tap('[data-a=r_go]');
  await p.until(() => moldwarp.link.all('h').some(q => q.side === moldwarp.link.side && q.k === 'camp'));
}
// A square with room for four burrows around it, each about as far away as the others.
async function ground(core, load) {
  const { siteInfo } = await load('src/world/site.js'), { apart, route, lengthOf } = await load('src/realm/map.js'), { livingLords, siteOn } = await load('src/realm/state.js'), { useWorld } = await load('src/world/dims.js'), { newField } = await load('src/sim/field.js');
  const { R, w } = core, lords = livingLords(R).filter(s => s.seat !== null);
  useWorld(w);
  const fit = i => { const s = siteInfo(w, i % w.ww, Math.floor(i / w.ww)); return s.ok && !siteOn(R, w, i) && lords.every(l => apart(w, l.seat, i) >= 5); };
  const list = [];
  for (let y = 6; y < w.wh - 6; y++) for (let x = 6; x < w.ww - 6; x++) {
    const m = x + y * w.ww;
    if (siteOn(R, w, m) || !['grass', 'savanna', 'moor'].includes(w.biome[m])) continue;
    const seats = PLAYERS.map(({ dir: [dx, dy] }) => { let s = null; for (let far = 3; far < 6 && !s; far++) for (const off of [0, 1, -1]) { const i = x + dx * far + dy * off + (y + dy * far + dx * off) * w.ww; if (!s && fit(i)) s = { i, len: lengthOf(w, m, route(w, i, m)) }; } return s; });
    if (!seats.every(Boolean)) continue;
    const l = seats.map(s => s.len), cost = Math.max(...l) + (Math.max(...l) - Math.min(...l)) * 2;
    list.push({ m, seats, cost });
  }
  // The flattest of the near ones, so that all can see the fight.
  const rough = q => { const G = newField(w, q.m), c = G.start % 9216, h = Math.floor(G.start / 9216); let n = 0; for (let dy = -16; dy <= 16; dy++) for (let dx = -10; dx <= 10; dx++) if (G.surf[c + dx + dy * 96] !== h) n++; return n; };
  return list.sort((p, q) => p.cost - q.cost).slice(0, 16).map(q => ({ ...q, rough: rough(q) })).sort((p, q) => p.rough - q.rough)[0];
}
async function main() {
  const root = join(__dirname, '..'), load = f => import(pathToFileURL(join(root, f)).href), data = mkdtempSync(join(tmpdir(), 'moldwarp-four-'));
  const { serve } = await load('server/main.mjs'), { arm } = await load('test/realm-kit.js'), { hashOf } = await load('src/realm/pack.js');
  const server = await serve({ port: 0, data, log: t => /listens|a new world/.test(t) || fault(`server: ${t}`), realms: [{ id: 'rivals', name: 'The Rival Hills', about: 'Every burrow for itself.', seed: 90113, rules: { pvp: true, size: 'pocket', years: 60, shieldDays: 0, shieldFolk: 0 } }] });
  const core = server.realms.get('rivals').core, { m, seats } = await ground(core, load), url = `http://localhost:${server.port}/`, all = f => Promise.all(PLAYERS.map(f));
  PLAYERS.forEach((p, k) => { p.seat = seats[k].i; });
  if (SEEN) await wall.open();
  await all((p, k) => open(p, k, url)); await wait(1500);
  mark('sign in'); await all(signIn); await wait(1500);
  mark('found'); for (const p of PLAYERS) await found(p); // one after the other, so that each sees the burrows of the others
  await wait(2500);
  mark('arm'); for (const p of PLAYERS) { arm(core, p.side, 10); await p.page.evaluate(() => moldwarp.link.wire.send({ k: 'sync' })); }
  await wait(1500); await all(p => p.tap('#nav [data-a=wmap]')); await wait(1200);
  mark('talk');
  const [a, b, c, d] = PLAYERS;
  await a.tap('[data-a=r_news]'); await a.tap('[data-a=r_tab][data-k=chat]'); await a.page.fill('#say', 'That meadow is mine. Stay off it.'); await wait(700); await a.tap('[data-a=r_say]'); await wait(3500);
  await a.tap('#sheet [data-a=close]');
  mark('raise'); await all(raise); await wait(1200);
  mark('march'); await all(async p => { await p.square(m); await wait(900); await p.tap('#below [data-a=r_send]'); });
  await all(p => p.until(() => moldwarp.link.all('f').some(f => f.hosts.length === 4) && /battle/.test(document.querySelector('#below [data-a=r_watch]')?.innerText), 0, 240000).then(() => p.tap('#below [data-a=r_watch]')).then(() => p.until(() => moldwarp.G && moldwarp.G.bands.length && !document.querySelector('.warscr'))));
  mark('battle');
  // The proof: what each device makes of the battle, against what the server makes of it.
  await all(p => p.page.evaluate(async () => { const { hashOf: h } = await import('./src/realm/pack.js'), l = moldwarp.link, once = l.once.bind(l); window.hashes = {}; l.once = () => { once(); if (l.G && l.G.tick % 10 === 0) window.hashes[l.G.tick] = h(l.G); }; }));
  const room = [...core.rooms.values()].find(r => r.kind === 'field' && r.fight.fight), step = room.step.bind(room);
  room.step = (...x) => { const r = step(...x); if (room.G.tick % 10 === 0) log.hashes[room.G.tick] = hashOf(room.G); return r; };
  let on = true;
  const watch = (async () => { while (on) { const s = await all(p => p.page.evaluate(() => { const l = moldwarp.link, f = {}; if (l.G) for (const u of l.G.units) if (u.host && !u.gone) f[u.side] = (f[u.side] || 0) + 1; return { tick: l.G ? l.G.tick : 0, room: l.room ? l.room.r : '', faults: l.faults, hashes: window.hashes, left: f }; }).catch(() => null)); log.state.push({ t: Date.now() - t0, s }); await wait(400); } })();
  await wait(1500);
  // Everybody goes for the middle of the meadow. Each player looks there and taps the ground, a little to their own side.
  const spot = (p, dx, dy) => p.page.evaluate(async ([x, y]) => { const { V } = await import('./src/ui/state.js'), G = moldwarp.G, q = G.start + x + y * 96, r = Math.min(3, devicePixelRatio); V.troop = false; moldwarp.goto(G.start); await new Promise(f => { setTimeout(f, 700); }); return [(q % 96 + .5 - V.x) * V.ts / r, (Math.floor(q / 96) % 96 + .5 - V.y) * V.ts / r]; }, [dx, dy]);
  mark('middle');
  await all(async (p, k) => { await wait(k * 500); const [x, y] = await spot(p, p.dir[0] * 3, p.dir[1] * 3); await wait(500); await p.page.touchscreen.tap(x, y); await wait(900); await p.tap('[data-a=b_band][data-k="0"]').catch(() => {}); });
  const near = () => PLAYERS.filter(p => room.G.units.some(u => u.side === p.side && !u.gone && Math.max(Math.abs(u.i % 96 - room.G.start % 96), Math.abs(Math.floor(u.i / 96) % 96 - Math.floor(room.G.start / 96) % 96)) < 9)).length;
  for (let k = 0; k < 120 && near() < 2; k++) await wait(500);
  mark('clash'); await all(p => spot(p, 0, 0));
  const order = (p, k) => p.page.locator(`[data-a=b_do][data-k=${k}]`).first().tap({ timeout: 1500 }).catch(() => {});
  for (let k = 0; k < 40 && near() < 4; k++) await wait(500);
  await wait(1500); for (const p of [a, c, b, d]) { await order(p, 'fight'); await wait(500); }
  mark('melee');
  for (let k = 0; k < 600 && !room.gone; k++) await wait(500);
  mark('over'); await wait(7000);
  mark('map'); await all(p => p.tap('#sheet [data-a=r_map]').catch(() => {})); await wait(500);
  await all(async p => { await p.tap('[data-a=r_news]').catch(() => {}); await p.tap('[data-a=r_tab][data-k=news]').catch(() => {}); }); await wait(5000);
  mark('end'); on = false; await watch;
  let same = 0;
  for (const [k, p] of PLAYERS.entries()) { const h = (log.state.filter(q => q.s[k] && q.s[k].hashes).pop() || { s: [] }).s[k]; for (const t in (h || {}).hashes || {}) if (log.hashes[t] !== undefined) { if (h.hashes[t] === log.hashes[t]) same++; else bad++; } if (await p.page.evaluate(() => moldwarp.link.faults)) fault(`${p.name} lost step`); }
  console.log(`${same} comparisons of a device with the server, all the same: ${!bad}`);
  if (SEEN) await wait(8000);
  await all(p => p.page.screencast.stop());
  if (OUT) writeFileSync(join(OUT, 'log.json'), JSON.stringify(log));
  if (SEEN) await wall.close();
  await all(p => p.browser.close());
  await server.close(); rmSync(data, { recursive: true, force: true });
}
main().then(() => { console.log(bad ? `${bad} faults` : 'all is well'); process.exit(bad ? 1 : 0); }, e => { console.error(e); process.exit(1); });
