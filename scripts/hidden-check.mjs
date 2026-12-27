// Leaves the game for another tab and comes back. Playwright keeps every page in sight, so this script speaks to Chrome itself.
//   node scripts/hidden-check.mjs [folder for screenshots]
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WS from 'ws';
import { live, quick, wait, until, freePort } from '../test/live-kit.js';
import { goodSpot, arm } from '../test/realm-kit.js';

const OUT = process.argv[2] || join(tmpdir(), 'moldwarp-hidden');
mkdirSync(OUT, { recursive: true });
const { chromium } = await import('playwright');
let bad = 0;
const ok = (good, what) => { if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${what}`); };
const home = mkdtempSync(join(tmpdir(), 'moldwarp-chrome-')), port = await freePort(), L = await live([quick('test')]);
const path = process.env.CHROME || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : chromium.executablePath());
const chrome = spawn(path, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${home}`, '--no-first-run', '--window-size=1100,800', 'about:blank'], { stdio: 'ignore' });
const api = async (p, method = 'GET') => (await fetch(`http://127.0.0.1:${port}/json/${p}`, { method })).json();

async function tab(t) {
  const ws = new WS(t.webSocketDebuggerUrl), waits = new Map();
  let n = 0;
  await new Promise(f => { ws.on('open', f); });
  ws.on('message', d => { const m = JSON.parse(d); if (m.id) { waits.get(m.id)(m); waits.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') ok(false, `no error in the page: ${m.params.exceptionDetails.exception?.description}`); });
  const send = (method, params = {}) => new Promise((f, no) => { waits.set(++n, m => (m.error ? no(new Error(m.error.message)) : f(m.result))); ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async (fn, ...a) => { const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  await send('Runtime.enable'); await send('Page.enable');
  return { id: t.id, send, run, async shot(name) { writeFileSync(join(OUT, `${name}.png`), Buffer.from((await send('Page.captureScreenshot')).data, 'base64')); } };
}
try {
  await until(() => api('version').then(() => true, () => false), 20000, 'Chrome');
  const p = await tab((await api('list')).find(t => t.type === 'page'));
  await p.send('Page.navigate', { url: L.url });
  const sees = (fn, what, ms = 30000) => until(() => p.run(fn).catch(() => false), ms, what);
  await sees(() => !!document.querySelector('[data-a=online]'), 'the title');
  // The door is opened by hand here, because the other checks already go through it.
  await p.run(() => document.querySelector('[data-a=online]').click());
  await sees(() => !!document.querySelector('#sname'), 'the door');
  await p.run(() => { document.querySelector('#sname').value = 'Ada'; document.querySelector('#spass').value = 'a long password'; [...document.querySelectorAll('button')].find(b => /Create account/.test(b.innerText)).click(); });
  await sees(() => !!document.querySelector('#servers button:not([disabled])'), 'the servers');
  await p.run(() => document.querySelector('#servers button:not([disabled])').click());
  await sees(() => !!document.querySelector('.warscr'), 'the war map');
  const r = await p.run(async sq => { const { kit } = await import('./src/sim/embark.js'), k = kit('wardens'); return window.moldwarp.link.ask('found', { sq, plan: { ...k, crew: k.crew }, name: 'Ashdown' }); }, goodSpot(L.core.R, L.core.w));
  if (!r.ok) throw new Error(r.why);
  await p.run(() => window.moldwarp.goTo('home'));
  await sees(() => window.moldwarp.G, 'the burrow');
  const side = await p.run(() => window.moldwarp.link.side), G = () => L.core.burrow(side).G;
  arm(L.core, side, 10); await p.run(() => window.moldwarp.link.wire.send({ k: 'sync' })); await wait(1500);
  // Count the frames, and the messages that come up while the player looks.
  await p.run(() => {
    window.seen = []; window.frames = 0; window.jump = 0; let t = window.moldwarp.G.tick;
    new window.MutationObserver(l => { for (const m of l) for (const e of m.addedNodes) window.seen.push([document.hidden, e.innerText]); }).observe(document.querySelector('#toasts'), { childList: true });
    const f = () => { requestAnimationFrame(f); window.frames++; const g = window.moldwarp.G; if (g) { window.jump = Math.max(window.jump, g.tick - t); t = g.tick; } }; f();
  });
  const state = () => p.run(() => ({ hidden: document.hidden, tick: window.moldwarp.G.tick, frames: window.frames, seen: window.seen, faults: window.moldwarp.link.faults, late: document.querySelector('#late')?.hidden === false }));
  const other = await api('new?about:blank', 'PUT');
  await api(`activate/${other.id}`).catch(() => {}); await wait(1000);
  const a = await state();
  ok(a.hidden, 'the page is hidden behind another tab');
  const secs = Number(process.env.SECS || 20);
  let worst = 0;
  for (let k = 0; k < secs; k++) { await wait(1000); worst = Math.max(worst, G().tick - (await state()).tick); }
  await p.run(async () => { const { toast } = await import('./src/ui/dom.js'); for (let k = 0; k < 30; k++) toast(`Small matter ${k}`, 0); toast('Raiders are here', 2); });
  const b = await state();
  ok(b.frames - a.frames < 3, `the browser gives no frames (${b.frames - a.frames})`);
  ok(b.tick - a.tick > secs * 8, `the game goes on while hidden: ${b.tick - a.tick} ticks in ${secs} s`);
  ok(worst < 20, `it stays with the server: at most ${worst} ticks behind`);
  ok(b.seen.length === a.seen.length, 'messages wait until somebody looks');
  await api(`activate/${p.id}`).catch(() => {}); await wait(1200);
  const c = await state(), news = c.seen.slice(b.seen.length).map(q => q[1]);
  ok(!c.hidden && c.frames > b.frames, 'the page is in sight again');
  ok(news.length <= 5 && news.some(t => /Raiders/.test(t)) && news.some(t => /more messages/.test(t)), `a few messages come up: ${news.join(' | ')}`);
  await p.shot('back');
  // A frozen page, as on a phone, hears nothing at all until it wakes.
  await api(`activate/${other.id}`).catch(() => {}); await p.send('Page.setWebLifecycleState', { state: 'frozen' });
  const t0 = G().tick; await wait(9000);
  const gone = G().tick - t0;
  await p.send('Page.setWebLifecycleState', { state: 'active' }); await api(`activate/${p.id}`).catch(() => {}); await wait(1500);
  const d = await state();
  ok(G().tick - d.tick < 20, `after ${gone} ticks asleep the page is up to date`);
  ok(d.seen.length - c.seen.length <= 5, `and quiet: ${d.seen.length - c.seen.length} messages`);
  ok(!d.late, 'the sign is gone'); ok(d.faults === 0, 'the copy never differed from the server');
  await p.shot('awake');
  // A page that slept, with a long way to go.
  await p.run(() => { const l = window.moldwarp.link; window.real = l.take; const kept = []; l.take = async function (m, x) { if (m.k === 'turn') { kept.push(m); return; } await window.real.call(this, m, x); }; window.give = () => { l.take = window.real; for (const m of kept) l.take(m); }; });
  await wait(12000); await p.run(() => { window.jump = 0; window.give(); }); await wait(1500);
  const e = await state(), jump = await p.run(() => window.jump);
  ok(jump > 60 && G().tick - e.tick < 20, `old steps are not played one by one: ${jump} ticks between two frames`);
  ok(e.faults === 0, 'the copy is still the same');
} catch (e) { ok(false, e.stack); }
chrome.kill(); await L.close(); await wait(500); rmSync(home, { recursive: true, force: true, maxRetries: 5 });
console.log(bad ? `${bad} faults, screenshots in ${OUT}` : `all is well, screenshots in ${OUT}`);
process.exit(bad ? 1 : 0);
