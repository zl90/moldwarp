// A full server: a directory, one game server in a process of its own, and a real connection for each player. Everybody founds a
// burrow and gives orders. It looks at the limit of 100 places, the load, the traffic, and how fast everybody is back after a crash.
//   node scripts/crowd.mjs [players, 100] [seconds of play, 60]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { direct } from '../server/directory.mjs';
import { apart } from '../src/realm/map.js';
import { kit } from '../src/sim/embark.js';
import { useWorld } from '../src/world/dims.js';
import { siteInfo } from '../src/world/site.js';
import { account, freePort, until, visit, wait } from '../test/live-kit.js';
import { begin, makeRng, oddOrder } from '../test/realm-kit.js';
import { ri } from '../src/rng.js';

const [many = 100, secs = 60] = process.argv.slice(2).map(Number), rng = makeRng(5), RUN = 6; // so many devices run their map as a phone does, and the others only listen
const data = await mkdtemp(join(tmpdir(), 'moldwarp-crowd-')), port = await freePort(), said = [], log = t => said.push(t);
const dir = await direct({ port: 0, data: join(data, 'directory'), lan: false, servers: [`:${port}`], tries: 1e6, log });
let child = null;
process.on('exit', () => { if (child) child.kill('SIGKILL'); });
const status = async () => { try { return await (await fetch(`http://localhost:${port}/status`)).json(); } catch { return null; } };
async function up() {
  child = spawn(process.execPath, [fileURLToPath(new URL('../server/main.mjs', import.meta.url))], { env: { ...process.env, PORT: port, DATA: join(data, 'game'), WORLD: 'free', DIRECTORY: `http://localhost:${dir.port}`, SOCKETS: 500 } });
  for (const s of [child.stdout, child.stderr]) s.on('data', b => log(String(b)));
  await until(status, 90000, 'the server'); await dir.look();
}
await up();
const cpu = async () => { const c = spawn('ps', ['-o', 'time=,rss=', '-p', child.pid]); let t = ''; c.stdout.on('data', b => { t += b; }); await new Promise(r => { c.on('close', r); }); const [time, rss] = t.trim().split(/\s+/), p = time.split(':').map(Number); return { s: p.reduce((a, b) => a * 60 + b, 0), mb: Math.round(rss / 1024) }; };

const all = [], seats = [], cache = { m: new Map(), get(k) { return Promise.resolve(this.m.get(k)); }, set(k, v) { this.m.set(k, v); return Promise.resolve(); } }, bytes = { n: 0 };
const count = w => { if (w.ws && !w.ws.counted) { w.ws.counted = 1; w.ws.addEventListener('message', e => { bytes.n += typeof e.data === 'string' ? e.data.length : e.data.byteLength; }); } };
async function come(d, still) { for (;;) { const v = await visit(d, 'free', { cache, still }); if (v.why && /Too many tries/.test(v.why)) { await wait(3000); continue; } return v; } }
const spots = w => { useWorld(w); const l = []; for (let i = 0, step = Math.ceil(w.ww * w.wh / 4001); i < w.ww * w.wh; i += step) { const s = siteInfo(w, i % w.ww, Math.floor(i / w.ww)); if (s.ok) l.push(i); } return l.sort((a, b) => (a * 7919) % 1009 - (b * 7919) % 1009); };
let land = null;
const t0 = performance.now();
for (let k = 0; k < many; k++) {
  const d = await account(dir.url, `Player ${k + 1}`), v = await come(d, k >= RUN);
  assert.ok(!v.why, `player ${k + 1}: ${v.why}`);
  if (!land) land = spots(v.link.world);
  let r = null;
  for (const i of land) {
    if (seats.some(q => apart(v.link.world, q, i) < 3)) continue;
    seats.push(i);
    r = await v.link.ask('found', { sq: i, plan: kit('balanced'), name: `Burrow ${k + 1}` });
    if (r.ok) break;
  }
  assert.ok(r && r.ok, `player ${k + 1} found no place: ${r && r.why}`);
  const e = await v.link.ask('enter', { r: 'home' });
  assert.ok(e.ok, e.why);
  if (k < RUN) { await until(() => v.link.G, 20000, 'the map'); begin(v.link); }
  all.push(v);
}
console.log(`ok   ${many} players signed in, took a ticket and founded a burrow in ${((performance.now() - t0) / 1000).toFixed(0)} s`);

const late = await account(dir.url, 'One Too Many'), full = (await status()).cap <= many;
await wait(700); await dir.look(); // the server renews its answer twice a second
const row = (await late.servers()).official[0], no = await come(late, true);
if (full) { assert.equal(row.full, 1); assert.ok(no.full, 'a visitor came in although every place is taken'); console.log(`ok   player ${many + 1} is turned away: "${no.why}" The list shows it as full`); } else { assert.ok(!no.why); no.end(); }

for (const v of all) count(v.w);
const was = await cpu(), from = performance.now();
bytes.n = 0;
let slowest = 0, orders = 0, worst = 0;
while (performance.now() - from < secs * 1000) {
  const a = performance.now(); const s = await status(); assert.ok(s, 'the server stopped answering'); slowest = Math.max(slowest, performance.now() - a); worst = Math.max(worst, s.ms);
  for (const v of all.slice(0, RUN)) if (v.link.G) { v.link.order(...oddOrder(rng, v.link.G)); orders++; }
  for (let k = 0; k < 5; k++) { all[ri(rng, 0, many - 1)].link.ask('chat', { t: `hello ${k}` }); orders++; }
  await wait(500);
}
const now = await cpu(), took = (performance.now() - from) / 1000, s = await status();
assert.equal(s.online, many); assert.equal(s.burrows, many);
for (const v of all.slice(0, RUN)) { assert.equal(v.link.faults, 0, 'a copy went astray'); assert.ok(v.link.G && v.link.to - v.link.G.tick < 60, 'a device is far behind'); }
console.log(`ok   ${secs} s of play with ${orders} orders: ${s.ms} ms for a step of 100 ms (worst mean ${worst}), ${Math.round((now.s - was.s) / took * 100)}% of one processor core, ${now.mb} MB of memory, ${(bytes.n / many / took / 1024).toFixed(1)} KB a second for each player, slowest answer ${slowest.toFixed(0)} ms`);

// somebody with a burrow leaves, and their place stays theirs
const gone = all.pop(); gone.end(); await wait(300);
if (full) assert.ok((await come(late, true)).full, 'the place of somebody with a burrow was given away');
const again = await come(gone.d, true); assert.ok(!again.why, again.why); all.push(again);
console.log('ok   a player with a burrow leaves and comes back to a full server');

// the server dies without a word
const dead = new Promise(r => { child.once('exit', r); }), t1 = performance.now(); child.kill('SIGKILL'); await dead; await up();
const upAt = performance.now();
await until(async () => { const q = await status(); return q && q.online === many; }, 60000, 'the return of everybody');
console.log(`ok   after a crash the server runs again in ${((upAt - t1) / 1000).toFixed(1)} s, and all ${many} players are back after ${((performance.now() - t1) / 1000).toFixed(1)} s`);
for (const v of all) v.end();
child.kill('SIGTERM'); await new Promise(r => { child.once('exit', r); });
const wrong = said.join('\n').split('\n').filter(l => /Error|unhandled|room |save /.test(l));
await dir.close(); await rm(data, { recursive: true, force: true });
console.log(wrong.length ? `FAIL ${wrong.slice(0, 10).join('\n')}` : 'ok   the server has no complaints');
process.exit(wrong.length ? 1 : 0);
