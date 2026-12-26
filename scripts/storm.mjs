// Attacks a real server and a real directory: nonsense messages, floods, strange addresses, and `kill -9` at any moment.
//   node scripts/storm.mjs [seconds of nonsense, 20] [kills, 12]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import WS from 'ws';
import { Wire } from '../src/net/wire.js';
import { Link } from '../src/net/link.js';
import { ORDERS } from '../src/sim/orders.js';
import { kit } from '../src/sim/embark.js';
import { VERSION } from '../src/version.js';
import { begin, oddOrder, makeRng } from '../test/realm-kit.js';
import { check } from '../test/helpers.js';
import { account } from '../test/live-kit.js';
import { newKeys, writeTicket } from '../server/ticket.mjs';
import { rnd, ri, pick } from '../src/rng.js';

globalThis.WebSocket = globalThis.WebSocket || WS;
const [secs = 20, kills = 12] = process.argv.slice(2).map(Number), fileOf = f => fileURLToPath(new URL(`../server/${f}.mjs`, import.meta.url));
const wait = ms => new Promise(r => { setTimeout(r, ms); }), rng = makeRng(77), port = 8931, dirPort = 8930, dirUrl = `http://localhost:${dirPort}/`, url = `ws://localhost:${port}/play`;
const until = async (fn, ms, what) => { for (let k = 0; k < ms; k += 40) { if (await fn()) return; await wait(40); } throw new Error(`${what} never happened`); };
const data = await mkdtemp(join(tmpdir(), 'moldwarp-storm-'));
const folder = { game: join(data, 'game'), dir: join(data, 'dir') };
for (const f of Object.values(folder)) await mkdir(f, { recursive: true });
await writeFile(join(folder.game, 'server.json'), JSON.stringify({ id: 'r', name: 'Rivals', seed: 11, rules: { pvp: true, size: 'pocket', years: 20, shieldDays: 0, shieldFolk: 0 } }));
let child = null, dir = null, out = '';
process.on('exit', () => { for (const c of [child, dir]) if (c) c.kill('SIGKILL'); }); // never leave a server behind
function run(file, env) { const c = spawn(process.execPath, [fileOf(file)], { env: { ...process.env, LAN: '0', ...env } }); for (const s of [c.stdout, c.stderr]) s.on('data', d => { out += d; }); return c; }
const game = () => run('main', { PORT: port, DATA: folder.game, DIRECTORY: `http://localhost:${dirPort}`, SOCKETS: 60 });
const status = (at = `http://localhost:${port}/status`) => new Promise(ok => { const q = http.get(at, r => { let t = ''; r.on('data', d => { t += d; }); r.on('end', () => { try { ok(JSON.parse(t)); } catch { ok(null); } }); }); q.on('error', () => ok(null)); q.setTimeout(3000, () => { q.destroy(); ok(null); }); });
async function answers(c, at, what) { for (let k = 0; k < 300; k++) { if (await status(at)) return; if (c.exitCode !== null) break; await wait(50); } throw new Error(`the ${what} does not start:\n${out.slice(-1500)}`); }
async function up() { child = game(); await answers(child, undefined, 'server'); }
async function dirUp() { dir = run('directory', { PORT: dirPort, DATA: folder.dir, SERVERS: `:${port}` }); await answers(dir, `${dirUrl}dir`, 'directory'); }
const kill = async c => { const dead = new Promise(r => { c.once('exit', r); }); c.kill('SIGKILL'); await dead; }, down = () => kill(child);
const keep = () => { const m = new Map(); return { get: async k => m.get(k), set: async (k, v) => { m.set(k, v); } }; };
async function visit(who) {
  const w = new Wire(url, keep()), r = await w.sign(who);
  if (r.why) { w.close(); throw new Error(r.why); }
  const link = new Link(w), clock = setInterval(() => link.run(33, 20), 33);
  await w.join('r', link);
  await until(() => link.me && link.map.size, 9000, 'the welcome');
  return { link, w, token: r.token, end() { clearInterval(clock); w.close(); } };
}
const seatOf = v => { const s = v.link.side && v.link.map.get(`s${v.link.side}`); return s && s.seat !== null ? s : null; };

// ---- kill it at any moment, the first start included ----
for (const ms of [120, 250, 400, 600, 900, 1300]) { child = game(); await wait(ms); await down(); }
for (const ms of [80, 160, 240, 320]) { dir = run('directory', { PORT: dirPort, DATA: folder.dir, SERVERS: `:${port}` }); await wait(ms); await kill(dir); }
await dirUp(); await up();
console.log('ok   the server and the directory start after ten kills during their first start');
const tokens = {}, people = {};
for (const n of ['Ada', 'Bryn']) { people[n] = await account(dirUrl, n); await until(async () => !(await people[n].ticket('r')).why, 9000, 'a ticket'); const v = await visit({ ticket: (await people[n].ticket('r')).ticket }); tokens[n] = v.token; v.end(); }
await wait(300);
let founded = 0, days = 0;
for (let k = 0; k < kills; k++) {
  const vs = [];
  for (const n of ['Ada', 'Bryn']) {
    const v = await visit({ token: tokens[n] });
    vs.push(v);
    if (!seatOf(v)) { const w = v.link.world; let ok = null; for (let q = 0; q < 60 && !(ok && ok.ok); q++) { ok = await v.link.ask('found', { sq: ri(rng, 0, w.ww * w.wh - 1), plan: kit('balanced'), name: `Hold ${n} ${k}` }); } if (ok && ok.ok) founded++; if (k % 3 === 0) continue; }
    const e = await v.link.ask('enter', { r: 'home' });
    if (e.ok) { await until(() => v.link.G, 9000, 'the map'); begin(v.link); for (let q = 0; q < 15; q++) { const [name, o] = oddOrder(rng, v.link.G); v.link.order(name, o); } if (v.link.G.squads[0]) v.link.ask('raise', { squads: v.link.G.squads.map(s => s.id) }); } else if (seatOf(v)) { await wait(400); assert.ok(!seatOf(v), `a burrow is there, but nobody can enter it: ${e.why}`); }
  }
  await wait(ri(rng, 30, 2500));
  for (const v of vs) { assert.equal(v.link.faults, 0, 'a copy went astray'); if (v.link.G) days = Math.max(days, v.link.G.tick); v.end(); }
  if (k % 3 === 1) { // the directory dies too, and the pass is enough while it is away. An account that was promised is still there
    await account(dirUrl, `Late ${k}`); await kill(dir); await down(); await up();
    const v = await visit({ token: tokens.Ada }); v.end();
    await dirUp(); await account(dirUrl, `Late ${k}`, false);
    assert.equal((await people.Ada.servers()).why, undefined, 'the directory forgot who is signed in');
    continue;
  }
  await down(); await up();
}
console.log(`ok   ${kills} kills during play, ${founded} burrows founded, the oldest reached tick ${days}`);

// ---- nonsense ----
const good = await visit({ token: tokens.Ada });
if (!seatOf(good)) for (let q = 0; q < 200 && !seatOf(good); q++) await good.link.ask('found', { sq: ri(rng, 0, good.link.world.ww * good.link.world.wh - 1), plan: kit('balanced'), name: 'Steady' });
assert.ok((await good.link.ask('enter', { r: 'home' })).ok);
await until(() => good.link.G, 9000, 'the map');
const odd = [null, undefined, 0, -1, 1e308, -0, 2 ** 53, .5, '', 'x'.repeat(5000), '__proto__', 'constructor', 'toString', '<img src=x onerror=alert(1)>', [], {}, [[]], [null], { __proto__: null, x0: 1e9 }, true, { length: 1e9 }, '\u0000', '🦡'.repeat(100), { k: 1 }, { x0: -1e9, y0: 0, x1: 1e9, y1: 1e9 }, { toString: 1 }, Array(3000).fill(7)];
const kinds = ['hi', 'bye', 'join', 'enter', 'watch', 'leave', 'found', 'raise', 'march', 'halt', 'merge', 'guild', 'help', 'play', 'at', 'pact', 'chat', 'speed', 'rename', 'o', 'do', 'order', 'ask', 'stray', 'constructor', '__proto__', 'hasOwnProperty', 'toString', 5, null], keys = ['q', 'n', 'a', 'r', 't', 'h', 'to', 'at', 'goal', 'sq', 'plan', 'name', 'pass', 'token', 'v', 'realm', 'have', 'act', 'squads', 'as', 'side', 'open', 'fresh', 'code', 'g', 'x', 'y', 'z', 'b', 'make'];
const names = [...Object.keys(ORDERS), '_home', '_goods', '_purge', '_assault', 'constructor', '__proto__'];
let sent = 0, closed = 0;
async function pest(n) {
  while (performance.now() < end) {
    const ws = new WS(url), inside = rnd(rng) < .7;
    ws.on('error', () => {});
    await new Promise(r => { ws.on('open', r); ws.on('close', r); });
    if (inside) { ws.send(JSON.stringify({ k: 'hi', v: VERSION, token: tokens.Bryn })); await wait(20); if (ws.readyState === 1) ws.send(JSON.stringify({ k: 'join', realm: 'r' })); await wait(50); if (ws.readyState === 1) ws.send(JSON.stringify({ k: 'enter', r: 'home', q: 1 })); }
    for (let k = 0; k < 110 && ws.readyState === 1; k++) {
      const m = { k: pick(rng, kinds) };
      if (m.k === 'bye') delete m.k;
      for (let q = 0; q < 4; q++) m[pick(rng, keys)] = pick(rng, odd);
      if (rnd(rng) < .4) { const o = pick(rng, names), a = {}; for (const key of Object.keys((Object.hasOwn(ORDERS, o) && ORDERS[o][0]) || { host: 1, men: 1 })) a[key] = pick(rng, odd); Object.assign(m, { k: 'o', n: o, a }); }
      ws.send(JSON.stringify(m)); sent++;
      if (k % 25 === 0) await wait(ri(rng, 1, 250));
    }
    if (rnd(rng) < .3 && ws.readyState === 1) ws.send(pick(rng, ['{', 'null', '5', '"a"', '[]', 'x'.repeat(100000), Buffer.from([1, 2, 3])]));
    await wait(30);
    if (ws.readyState !== 1) closed++;
    if (n % 2) ws.terminate(); else ws.close();
  }
}
const end = performance.now() + secs * 1000;
const paths = ['/', '/../package.json', '/src/../server/main.mjs', '/src/%2e%2e/package.json', '/data/accounts.json', '//', '/src//main.js', '/%', '/src/%00.js', '/src', '/src/', `/${'a'.repeat(7000)}`, '/server/main.mjs', '/index.html?x=1', '/src/./../data/accounts.json', '/data/dir/key.json', '/key.json', '/lock', '/server/ticket.mjs', '/src/../../dir/key.json', '/src/..%2f..%2fserver/ticket.mjs', '/test/page.js'];
const leaks = [];
async function crawl() { while (performance.now() < end) { for (const p of paths) await new Promise(r => { const s = net.connect(pick(rng, [port, dirPort, dirPort]), 'localhost', () => { s.write(`${pick(rng, ['GET', 'GET', 'POST', 'HEAD'])} ${p} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`); }); let t = ''; s.on('data', d => { t += d.toString('latin1').slice(0, 3000); }); s.on('close', () => { if (/"scripts"|WebSocketServer|"salt"|"secret"|createPrivateKey|realmHere/.test(t.split('\r\n\r\n')[1] || '')) leaks.push(p); r(); }); s.on('error', () => r()); }); await wait(200); } }
async function halfway() { while (performance.now() < end) { const s = net.connect(port, 'localhost', () => { s.write('GET /play HTTP/1.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: bad\r\n\r\n\x81\xff\xff\xff'); }); s.on('error', () => {}); await wait(150); s.destroy(); } }
// The directory gets nonsense as well, and the server gets tickets that nobody wrote.
let asked = 0;
async function prying() {
  const heads = [{}, { authorization: 'Bearer x' }, { authorization: 'Bearer __proto__' }, { authorization: 'x'.repeat(4000) }];
  while (performance.now() < end) {
    const what = pick(rng, ['', 'servers', 'make', 'enter', 'out', 'ticket', 'home', 'constructor', '__proto__', 'x']), o = {};
    for (const k of ['name', 'pass', 'server', 'n', '__proto__']) if (rnd(rng) < .6) Object.defineProperty(o, k, { value: pick(rng, odd), enumerable: true });
    const body = pick(rng, [JSON.stringify(o), JSON.stringify(o), '{', 'null', '[]', 'x'.repeat(9000)]), post = rnd(rng) < .8;
    const r = await fetch(`${dirUrl}dir/${what}`, { method: post ? 'POST' : 'GET', body: post ? body : undefined, headers: pick(rng, heads) }).catch(() => null);
    if (r) { assert.ok(r.status < 500, `the directory answered ${r.status} to ${what} ${body.slice(0, 200)}`); await r.text(); }
    asked++;
    await wait(ri(rng, 5, 60));
  }
}
let forged = 0;
async function forger() {
  const false_ = newKeys(), real = (await people.Bryn.ticket('r')).ticket;
  while (performance.now() < end) {
    const t = pick(rng, [writeTicket(false_.secret, { id: 'x', name: 'Eve', server: 'r' }), writeTicket(false_.secret, { id: 'x', name: 'Eve', server: 'other' }), `${real.split('.')[0]}.${'A'.repeat(86)}`, `${Buffer.from('{}').toString('base64url')}.${real.split('.')[1]}`, `${real}.x`, '.', real.slice(0, -4), ...odd]);
    const w = new Wire(url, keep()), r = await w.sign({ ticket: t });
    w.close();
    assert.ok(r.why, `a false ticket was good enough: ${JSON.stringify(t)}`); forged++;
    await wait(700);
  }
}
let slow = 0;
const pulse = (async () => { while (performance.now() < end) { const a = performance.now(), s = await status(); assert.ok(s, 'the server stopped answering'); slow = Math.max(slow, performance.now() - a); await wait(200); } })();
await Promise.all([pulse, crawl(), halfway(), prying(), prying(), forger(), ...[0, 1, 2, 3, 4, 5].map(pest)]);
assert.deepEqual(leaks, [], 'files that nobody may read were sent');
assert.equal(child.exitCode, null, 'the server died'); assert.equal(dir.exitCode, null, 'the directory died');
assert.equal(good.link.faults, 0, 'the steady player went astray');
const t = good.link.G.tick; await wait(1500); assert.ok(good.link.G.tick > t, 'the burrow of the steady player stands still');
check(good.link.G);
const faults = [...new Set(out.split('\n').filter(l => /Error|unhandled|room /.test(l)))];
console.log(`${faults.length ? 'FAIL' : 'ok  '} ${sent} nonsense messages, ${closed} connections closed, ${asked} odd questions to the directory, ${forged} false tickets, slowest answer ${slow.toFixed(0)} ms${faults.length ? `\n${out.split('\n').filter(l => /Error|unhandled|room |    at/.test(l)).slice(0, 40).join('\n')}` : ''}`);
good.end();
await down(); await kill(dir);
await rm(data, { recursive: true, force: true });
process.exit(faults.length ? 1 : 0);
