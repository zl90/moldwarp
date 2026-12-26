import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WS from 'ws';
import { serve } from '../server/main.mjs';
import { Wire, urlOf } from '../src/net/wire.js';
import { Link } from '../src/net/link.js';
import { hashOf } from '../src/realm/pack.js';
import { kit } from '../src/sim/embark.js';
import { VERSION } from '../src/version.js';
import { goodSpot, begin } from './realm-kit.js';

globalThis.WebSocket = globalThis.WebSocket || WS;
const wait = ms => new Promise(r => { setTimeout(r, ms); });
const until = async (fn, ms = 9000, what = 'it') => { for (let k = 0; k < ms; k += 30) { if (fn()) return; await wait(30); } throw new Error(`${what} never happened`); };
const store = () => { const m = new Map(); return { get: async k => m.get(k), set: async (k, v) => { m.set(k, v); } }; };
const quick = [{ id: 'free', name: 'Free', seed: 11, rules: { size: 'pocket', years: 20 } }];
async function visit(s, who, cache = store()) {
  const w = new Wire(`ws://localhost:${s.port}/play`, cache), r = await w.sign(who);
  if (r.why) { w.close(); return { why: r.why }; }
  const link = new Link(w), clock = setInterval(() => link.run(33, 20), 33);
  await w.join('free', link);
  await until(() => link.me, 9000, 'the welcome');
  return { link, w, r, cache, end() { clearInterval(clock); w.close(); } };
}
test('a server keeps accounts, runs a burrow for its player, and remembers it after a restart', async () => {
  const data = await mkdtemp(join(tmpdir(), 'moldwarp-')), logs = [];
  let s = await serve({ port: 0, data, realms: quick, log: t => logs.push(t) });
  try {
    assert.match((await visit(s, { name: 'Ada', pass: 'short', make: 1 })).why, /8 characters/);
    const a = await visit(s, { name: 'Ada', pass: 'a long password', make: 1 });
    assert.ok(a.r.token);
    assert.match((await visit(s, { name: 'ada', pass: 'another one', make: 1 })).why, /taken/);
    assert.match((await visit(s, { name: 'Ada', pass: 'wrong password' })).why, /wrong/);
    const core = s.realms.get('free').core, f = await a.link.ask('found', { sq: goodSpot(core.R, core.w), plan: kit('balanced'), name: 'Ashdown <b>' });
    assert.ok(f.ok, f.why);
    assert.equal(core.R.sides[f.side].n, 'Ashdown b');
    assert.ok((await a.link.ask('enter', { r: 'home' })).ok);
    await until(() => a.link.G, 9000, 'the map');
    begin(a.link);
    await until(() => a.link.G.desig.size > 60, 5000, 'the marks');
    const b = await visit(s, { name: 'Bryn', pass: 'a long password', make: 1 });
    a.link.wire.send({ k: 'chat', t: 'Hello <there>' });
    await until(() => (b.link.map.get('chat') || []).length, 4000, 'the greeting');
    assert.match((await b.link.ask('watch', { at: core.R.sides[f.side].seat })).why, /no burrow/);
    await wait(1500);
    assert.equal(a.link.faults, 0);
    // The line drops, and comes back by itself.
    const before = a.link.G;
    a.w.ws.close();
    await until(() => a.w.ws.readyState === 1 && a.link.me && a.link.map.size, 9000, 'the return');
    assert.ok((await a.link.ask('enter', { r: 'home' })).ok);
    await until(() => a.link.G && a.link.G !== before, 9000, 'the map again');
    const room = core.rooms.get(`b${f.side}`), t = room.G.tick;
    a.end(); b.end();
    await s.close();
    assert.ok((await readdir(join(data, 'free'))).includes(`b${f.side}.gz`));
    s = await serve({ port: 0, data, realms: quick, log: q => logs.push(q) });
    const c = await visit(s, { token: a.r.token }, a.cache);
    assert.ok(c.link.world, 'the world comes from the store of the player');
    assert.ok((await c.link.ask('enter', { r: 'home' })).ok);
    await until(() => c.link.G, 9000, 'the map after the restart');
    assert.ok(c.link.G.tick >= t && c.link.G.name === 'Ashdown b' && c.link.G.desig.size > 40);
    await wait(700);
    assert.equal(c.link.faults, 0);
    assert.ok(hashOf(c.link.G));
    c.end();
    assert.deepEqual(logs.filter(l => !/listens|new world/.test(l)), []);
  } finally { await s.close(); await rm(data, { recursive: true, force: true }); }
});
test('a line that dies without a word is given up, and the player comes back by themselves', async () => {
  const data = await mkdtemp(join(tmpdir(), 'moldwarp-')), s = await serve({ port: 0, data, realms: quick, log() {} }), pairs = [];
  const proxy = net.createServer(a => { const b = net.connect(s.port, 'localhost'), p = { a, b, dead: false }; pairs.push(p); for (const [q, r] of [[a, b], [b, a]]) { q.on('data', d => { if (!p.dead) r.write(d); }); q.on('error', () => {}); q.on('close', () => { if (!p.dead) r.destroy(); }); } });
  await new Promise(r => { proxy.listen(0, r); });
  let a = null;
  try {
    a = await visit({ port: proxy.address().port }, { name: 'Ada', pass: 'a long password', make: 1 });
    const core = s.realms.get('free').core, f = await a.link.ask('found', { sq: goodSpot(core.R, core.w), plan: kit('balanced'), name: 'Ashdown' });
    assert.ok(f.ok, f.why);
    let lost = 0, doubt = 0, back = 0;
    a.w.on = { lost: n => { lost++; doubt += n; }, back: () => { back++; } };
    await a.link.ask('enter', { r: 'home' }); await until(() => a.link.G, 9000, 'the map');
    pairs[0].dead = true;
    a.link.order('sqnew', {});
    const late = a.link.ask('raise', { squads: [1] });
    await until(() => back, 20000, 'the return');
    assert.deepEqual([lost, doubt, back], [1, 1, 1]);
    assert.match((await late).why, /connection broke/);
    await wait(1500); // the first line that was given up must not shake the new one
    assert.equal(lost, 1);
    assert.ok((await a.link.ask('enter', { r: 'home' })).ok);
  } finally { if (a) a.end(); proxy.close(); for (const p of pairs) { p.a.destroy(); p.b.destroy(); } await s.close(); await rm(data, { recursive: true, force: true }); }
});
test('the server serves the game and nothing else', async () => {
  const data = await mkdtemp(join(tmpdir(), 'moldwarp-')), s = await serve({ port: 0, data, realms: quick, log() {} }), get = p => fetch(`http://localhost:${s.port}${p}`);
  try {
    assert.equal((await get('/')).status, 200);
    assert.equal((await get('/src/main.js')).status, 200);
    for (const p of ['/package.json', '/server/main.mjs', '/data/accounts.json', '/src/../package.json', '/src/%2e%2e/package.json', '/.git/config']) assert.equal((await get(p)).status, 404, p);
    assert.equal((await (await get('/status')).json()).version, VERSION);
    const ws = new WS(`ws://localhost:${s.port}/play`), shut = new Promise(r => { ws.on('close', r); });
    ws.on('open', () => ws.send('nonsense'));
    assert.equal(await shut, 4003);
  } finally { await s.close(); await rm(data, { recursive: true, force: true }); }
});
test('the address of a server may be written in many ways', () => {
  assert.equal(urlOf('example.org'), 'wss://example.org/play'); assert.equal(urlOf('localhost:8787'), 'ws://localhost:8787/play'); assert.equal(urlOf('https://example.org/'), 'wss://example.org/play'); assert.equal(urlOf('  '), '');
});
test('a server that was stopped in its very first start begins again', async () => {
  const data = await mkdtemp(join(tmpdir(), 'moldwarp-'));
  let s = await serve({ port: 0, data, realms: quick, log() {} });
  await s.close();
  await rm(join(data, 'free', 'realm.gz'));
  s = await serve({ port: 0, data, realms: quick, log() {} });
  try { assert.ok(s.realms.get('free').core.R); } finally { await s.close(); await rm(data, { recursive: true, force: true }); }
});
