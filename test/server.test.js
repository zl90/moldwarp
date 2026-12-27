import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import dgram from 'node:dgram';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WS from 'ws';
import { serve } from '../server/main.mjs';
import { checkList, readList, direct } from '../server/directory.mjs';
import { markOf, newKeys, readTicket, writeTicket } from '../server/ticket.mjs';
import { command } from '../server/world.mjs';
import { carryOut } from '../server/renew.mjs';
import { Folder } from '../server/store.mjs';
import { faces } from '../server/beacon.mjs';
import { urlOf } from '../src/net/wire.js';
import { baseOf, Directory, placeOf } from '../src/net/directory.js';
import { hashOf } from '../src/realm/pack.js';
import { kit } from '../src/sim/embark.js';
import { VERSION } from '../src/version.js';
import { goodSpot, begin } from './realm-kit.js';
import { account, freePort, live, PASS, quick, until, visit, wait } from './live-kit.js';

const settle = (v, core, name) => v.link.ask('found', { sq: goodSpot(core.R, core.w), plan: kit('balanced'), name });
const post = (L, what, body, token = '') => fetch(`${L.url}dir/${what}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const raw = (port, first) => { const ws = new WS(`ws://localhost:${port}/play`), got = []; ws.on('message', (b, bin) => { if (!bin) got.push(JSON.parse(b)); }); const shut = new Promise(r => { ws.on('close', r); }); ws.on('error', () => {}); ws.on('open', () => { if (first) ws.send(typeof first === 'string' ? first : JSON.stringify(first)); }); return { ws, got, shut }; };

test('one account is good for every server, and a burrow is there again after a restart of everything', async () => {
  const L = await live([quick('free'), quick('hills', { pvp: true })]);
  try {
    const stranger = new Directory(L.url);
    assert.ok(await stranger.find());
    assert.match((await stranger.sign('Ada', 'short', true)).why, /8 characters/);
    const ada = await account(L.url, 'Ada'), bryn = await account(L.url, 'Bryn');
    assert.match((await stranger.sign('ada', 'another one', true)).why, /taken/);
    assert.match((await stranger.sign('Ada', 'wrong password')).why, /wrong/);
    assert.equal((await stranger.servers()).code, 401);
    assert.equal((await stranger.ticket('free')).code, 401);
    const l = await ada.servers();
    assert.deepEqual(l.official.map(s => [s.id, s.up, s.pvp, s.cap, s.online]), [['free', 1, false, 100, 0], ['hills', 1, true, 100, 0]]);
    const a = await visit(ada, 'free'), core = L.core, f = await settle(a, core, 'Ashdown <b>');
    assert.ok(f.ok, f.why);
    assert.equal(core.R.sides[f.side].n, 'Ashdown b'); assert.equal(core.R.sides[f.side].who, 'Ada');
    assert.ok((await a.link.ask('enter', { r: 'home' })).ok);
    await until(() => a.link.G, 9000, 'the map');
    begin(a.link);
    await until(() => a.link.G.desig.size > 60, 5000, 'the marks');
    const b = await visit(bryn, 'free');
    a.link.wire.send({ k: 'chat', t: 'Hello <there>' });
    await until(() => (b.link.map.get('chat') || []).length, 4000, 'the greeting');
    assert.match((await b.link.ask('watch', { at: core.R.sides[f.side].seat })).why, /no burrow/);
    const other = await visit(ada, 'hills'); // the same person in another world, with nothing there yet
    assert.equal(other.link.self, 0); other.end();
    await ada.home('free', 'Ashdown b');
    await wait(1000);
    assert.equal(a.link.faults, 0);
    // The line drops, and comes back by itself, even while the directory is away.
    await L.dir.close(); L.dir = null;
    const before = a.link.G;
    a.w.ws.close();
    // The line is open again, but the server does not know yet who is there. A tap in this moment gets its answer at once.
    const sign = a.w.sign.bind(a.w), early = [];
    a.w.sign = who => { const p = sign(who), ws = a.w.ws, open = ws.onopen; ws.onopen = e => { open(e); early.push([Date.now(), a.link.ask('enter', { r: 'home' }).then(r => [Date.now(), r])]); }; return p; };
    await until(() => early.length, 9000, 'the open line');
    const [at, answer] = early[0], [then, r] = await answer;
    assert.ok(then - at < 1000); assert.match(r.why, /offline/);
    await until(() => a.w.ws && a.w.ws.readyState === 1 && a.w.ready, 9000, 'the return');
    assert.ok((await a.link.ask('enter', { r: 'home' })).ok);
    await until(() => a.link.G && a.link.G !== before, 9000, 'the map again');
    const t = core.rooms.get(`b${f.side}`).G.tick;
    a.end(); b.end();
    for (const s of L.servers) await s.close();
    assert.ok((await readdir(join(L.data, 'free'))).includes(`b${f.side}.gz`));
    await L.startDir(); await L.start(0); await L.start(1);
    const again = await account(L.url, 'Ada', false), row = (await again.servers()).official[0]; // another device
    assert.equal(row.mine, 'Ashdown b'); assert.equal(row.burrows, 1);
    const c = await visit(ada, 'free', { cache: a.cache });
    assert.ok(c.link.world, 'the world comes from the store of the player');
    assert.equal(c.link.self, f.side);
    assert.ok((await c.link.ask('enter', { r: 'home' })).ok);
    await until(() => c.link.G, 9000, 'the map after the restart');
    assert.ok(c.link.G.tick >= t && c.link.G.name === 'Ashdown b' && c.link.G.desig.size > 40);
    await wait(700);
    assert.equal(c.link.faults, 0);
    assert.ok(hashOf(c.link.G));
    c.end();
    assert.deepEqual(L.wrong(), []);
    const kept = await readFile(join(L.data, 'free', 'players.json'), 'utf8');
    assert.ok(!/pass"|salt|hash/.test(kept), 'a game server knows nothing of a password');
    for (const s of L.servers) await s.close();
    L.servers = [];
  } finally { await L.close(); }
});
test('a ticket is good once, for one server, for a short time, and only from the right directory', async () => {
  const k = newKeys(), t = (o = {}, now) => writeTicket((o.k || k).secret, { id: 'a1', name: 'Ada', server: 'free' }, now), used = new Map(), read = (x, s = 'free', now) => readTicket(x, k.open, s, used, now);
  const one = t();
  assert.deepEqual(read(one), { id: 'a1', name: 'Ada' });
  assert.match(read(one).why, /not valid/, 'the second time');
  assert.match(read(t(), 'hills').why, /not valid/, 'another server');
  assert.match(read(t({ k: newKeys() })).why, /not valid/, 'another directory');
  assert.match(read(t({}, Date.now() - 300000)).why, /too old/); assert.match(read(t({}, Date.now() + 300000)).why, /too old/);
  const [body, mark] = t().split('.'), forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url')), i: 'b2' })).toString('base64url');
  for (const x of [`${forged}.${mark}`, `${body}.`, body, '', '.', 'a.b.c', null, 7, {}, 'x'.repeat(5000), `${body}.${mark}.x`]) assert.ok(read(x).why, String(x).slice(0, 20));
  assert.notEqual(markOf(k.open), markOf(newKeys().open));
  const L = await live();
  try { // the same at a real door
    const ada = await account(L.url, 'Ada'), { ticket } = await ada.ticket('free'), hi = o => raw(L.ports[0], { k: 'hi', v: VERSION, ...o }), said = async r => { await until(() => r.got.length); r.ws.close(); return r.got[0]; };
    assert.equal((await said(hi({ ticket }))).name, 'Ada');
    assert.match((await said(hi({ ticket }))).why, /not valid/);
    assert.match((await said(hi({ name: 'Ada', pass: PASS }))).why, /not valid/, 'a password opens nothing here');
    assert.match((await said(hi({ token: ada.token }))).why, /sign in/, 'the token of the directory opens nothing here');
    assert.match((await said(raw(L.ports[0], { k: 'hi', v: '3.2.0', ticket }))).why, /runs version/);
    assert.match((await ada.ticket('nowhere')).why, /not on the list/);
    const silent = raw(L.ports[0], { k: 'join', realm: 'free' }); await wait(300); assert.deepEqual(silent.got, [], 'nobody gets in without a ticket'); silent.ws.close();
  } finally { await L.close(); }
});
test('a server has a fixed number of places: burrows keep theirs, visitors give theirs back', async () => {
  const L = await live([quick('free', { cap: 3 })]), s = L.servers[0], people = await Promise.all(['Ada', 'Bryn', 'Cole', 'Dara', 'Esk'].map(n => account(L.url, n)));
  try {
    const [a, b, c] = [await visit(people[0], 'free'), await visit(people[1], 'free'), await visit(people[2], 'free')];
    assert.ok((await settle(a, L.core, 'Ashdown')).ok);
    const no = await visit(people[3], 'free');
    assert.match(no.why, /All 3 places/); assert.equal(no.full, 1);
    await L.dir.look(); await wait(600); await L.dir.look();
    assert.equal((await people[3].servers()).official[0].full, 1);
    const twin = await visit(people[1], 'free'); // a second device of somebody who is in already
    assert.ok(twin.link); assert.equal(s.about().online, 3); twin.end();
    c.end(); // a visitor who leaves gives the place back at once
    await until(() => s.about().taken === 2);
    const d = await visit(people[3], 'free'); assert.ok(d.link, d.why);
    a.end(); await until(() => s.about().online === 2);
    assert.equal(s.about().taken, 3, 'the burrow of Ada keeps its place');
    assert.match((await visit(people[4], 'free')).why, /All 3 places/);
    const back = await visit(people[0], 'free'); assert.ok(back.link, 'the owner of a burrow always comes in'); assert.equal(back.link.self, a.link.self);
    // a visitor whose line breaks does not lose the place to somebody who waits at the door
    b.w.ws.close(); await wait(100);
    assert.match((await visit(people[4], 'free')).why, /All 3 places/);
    await until(() => b.w.ws && b.w.ws.readyState === 1 && b.w.ready, 9000, 'the return of Bryn');
    b.end(); d.end(); back.end();
    // a burrow that was left for too long holds no place, and gives way to a new one
    await until(() => s.about().online === 0);
    L.core.R.sides[a.link.self].seen = -1e9; L.core.R.rules.stale = 50;
    assert.equal(s.about().taken, 0);
  } finally { await L.close(); }
});
test('no more than 100 places, whatever the settings say', async () => {
  const L = await live([quick('free', { cap: 5000 })]);
  try { assert.equal(L.servers[0].about().cap, 100); assert.equal(L.core.R.rules.cap, 100); } finally { await L.close(); }
});
test('a server that stops is shown as away, and comes back to the list', async () => {
  const L = await live([quick('free'), quick('hills')]);
  try {
    const ada = await account(L.url, 'Ada');
    await L.servers[1].close(); await L.dir.look();
    let l = (await ada.servers()).official;
    assert.deepEqual(l.map(s => [s.id, s.up]), [['free', 1], ['hills', 0]]);
    assert.match((await ada.ticket('hills')).why, /does not answer/);
    await L.start(1);
    l = (await ada.servers()).official;
    assert.equal(l[1].up, 1); assert.ok((await ada.ticket('hills')).ticket);
  } finally { await L.close(); }
});
test('servers on the same network find the directory, and are found', async t => {
  if (!faces().length) { t.skip('this machine has no network'); return; }
  const port = 20000 + Math.floor(Math.random() * 20000), logs = [], log = x => logs.push(x), data = await mkdtemp(join(tmpdir(), 'moldwarp-')), all = [];
  try {
    const own = await serve({ port: 0, data: join(data, 'a'), world: quick('samename'), directory: '', lan: true, beacon: port, log }); all.push(own); // it starts before there is a directory
    assert.equal(own.trust(), null);
    const officialPort = await freePort(), D = await direct({ port: 0, data: join(data, 'd'), lan: true, beacon: port, servers: [`:${officialPort}`], log, tries: 100 }); all.push(D);
    const ada = await account(D.url, 'Ada'), near = async () => (await ada.servers()).near;
    await until(async () => (await near()).some(s => s.id === 'samename' && s.up && !s.other), 15000, 'the server on the list');
    const row = (await near())[0];
    assert.match(row.address, /^http:\/\/\d+\.\d+\.\d+\.\d+:\d+$/);
    await until(async () => !/127\.0/.test((await near())[0].address), 8000, 'an address that a phone can reach');
    const v = await visit(ada, 'samename'); assert.ok(v.link, v.why); assert.ok((await settle(v, own.core, 'Ashdown')).ok); v.end();
    // An official server is not pushed aside by a neighbor who calls itself the same.
    all.push(await serve({ port: officialPort, data: join(data, 'o'), world: quick('samename', {}, { name: 'The true one' }), directory: D.url, lan: false, log }));
    await D.look(); const l = await ada.servers();
    assert.equal(l.official[0].name, 'The true one'); assert.deepEqual(l.near, []);
    assert.match((await ada.ticket('samename')).address, /^:\d+$/);
    // Nonsense and strange claims on the network do no harm.
    const noise = dgram.createSocket('udp4'), call = o => new Promise(r => { noise.send(typeof o === 'string' ? o : JSON.stringify({ moldwarp: 1, kind: 'server', ...o }), port, '127.0.0.1', r); });
    for (const o of ['', '{', 'null', '7', '[]', { id: 'x', port: 0 }, { id: 'x', port: 99999 }, { id: '../x', port: 80 }, { id: 5, port: 80 }, { id: 'ghost', port: 1 }, { kind: 'directory', port: 1 }, 'x'.repeat(900)]) await call(o);
    for (let k = 0; k < 200; k++) await call({ id: `flood${k}`, port: 1 });
    await wait(400); noise.close();
    assert.ok(D.near.size <= 60); assert.deepEqual((await ada.servers()).near, [], 'only a server that answers is shown');
    // The neighbor belongs to the first directory that it met.
    const E = await direct({ port: 0, data: join(data, 'e'), lan: true, beacon: port, servers: [], log, tries: 100 }); all.push(E);
    const bryn = await account(E.url, 'Bryn');
    await until(async () => (await bryn.servers()).near.some(s => s.id === 'samename'), 15000, 'the sight of it');
    assert.equal((await bryn.servers()).near[0].other, 1); assert.match((await visit(bryn, 'samename')).why, /not valid/);
    await own.close(); all.shift();
    await until(async () => !(await bryn.servers()).near.some(s => s.id === 'samename'), 20000, 'the farewell');
  } finally { for (const s of all.reverse()) await s.close(); await rm(data, { recursive: true, force: true }); }
});
test('the directory serves the game and nothing else, and stands nonsense', async () => {
  const L = await live(), get = p => fetch(`${L.url.slice(0, -1)}${p}`);
  try {
    assert.equal((await get('/')).status, 200); assert.equal((await get('/src/main.js')).status, 200);
    for (const p of ['/package.json', '/server/main.mjs', '/data/directory/key.json', '/src/../package.json', '/src/%2e%2e/package.json', '/.git/config', '/dir/nothing', '/dir/__proto__', '/dir/constructor']) assert.ok([404, 401].includes((await get(p)).status), p);
    const about = await (await get('/dir')).json();
    assert.equal(about.version, VERSION); assert.ok(!JSON.stringify(about).includes(JSON.parse(await readFile(join(L.data, 'directory', 'key.json'))).secret), 'the secret key stays inside');
    const { token } = await account(L.url, 'Ada');
    for (const b of ['', '{', 'null', '[]', '7', '{"server":{"a":1}}', '{"server":["free"]}', '{"server":"__proto__"}', '{"server":null,"n":{}}', '{"name":{},"pass":[]}']) for (const w of ['make', 'enter', 'ticket', 'home', 'toString']) { const r = await post(L, w, b, token); assert.ok(r.status >= 200 && r.status < 500, `${w} ${b}`); await r.text(); }
    await post(L, 'make', 'x'.repeat(100000)).then(r => r.text(), () => {}); // it may hang up
    assert.equal((await post(L, 'home', { server: 'free', n: '<i>Ash\u0000down</i>'.padEnd(400, 'x') }, token)).status, 200);
    const l = await (await fetch(`${L.url}dir/servers`, { headers: { authorization: `Bearer ${token}` } })).json(); assert.ok(l.official[0].mine.length <= 32);
    const pre = await fetch(`${L.url}dir/ticket`, { method: 'OPTIONS' }); assert.equal(pre.status, 204); assert.equal(pre.headers.get('access-control-allow-origin'), '*');
    await post(L, 'out', {}, token); assert.equal((await post(L, 'ticket', { server: 'free' }, token)).status, 401, 'signed out');
    const s = `http://localhost:${L.ports[0]}`; assert.equal((await (await fetch(`${s}/status`)).json()).id, 'free'); assert.equal((await fetch(`${s}/src/main.js`)).status, 404); assert.equal((await fetch(`${s}/players.json`)).status, 404);
    assert.equal(await raw(L.ports[0], 'nonsense').shut, 4003);
    assert.deepEqual(L.wrong(), []);
  } finally { await L.close(); }
});
test('too many tries with a password are stopped', async () => {
  const L = await live([], { dir: { tries: 3 } });
  try { const d = new Directory(L.url); await d.sign('Ada', PASS, true); for (let k = 0; k < 2; k++) assert.match((await d.sign('Ada', 'wrong password')).why, /wrong/); assert.match((await d.sign('Ada', PASS)).why, /Too many/); } finally { await L.close(); }
});
test('two processes never share a folder, and a list of servers must make sense', async () => {
  const data = await mkdtemp(join(tmpdir(), 'moldwarp-'));
  try {
    await writeFile(join(data, 'lock'), String(process.ppid));
    await assert.rejects(serve({ port: 0, data, world: quick(), lan: false, log() {} }), /Another Moldwarp process/);
    await writeFile(join(data, 'lock'), '99999999'); // a process that died without a word
    const s = await serve({ port: 0, data, world: quick(), lan: false, log() {} }); await s.close();
  } finally { await rm(data, { recursive: true, force: true }); }
  assert.equal(readList(''), null); assert.deepEqual(readList(' :8787, https://a.org ,'), [':8787', 'https://a.org']); assert.equal(checkList(readList('[{"address":"/s/war","inside":"http://war:8787"}]'))[0].inside, 'http://war:8787');
  assert.equal(checkList([':8787', 'https://war.example.org', { address: '/s/war', inside: 'http://war:8787' }]).length, 3);
  for (const l of [{}, ['ftp://x'], [''], [null], [{ address: '/s/war' }], ['javascript:alert(1)']]) assert.throws(() => checkList(l));
});
test('a line that dies without a word is given up, and the player comes back by themselves', async () => {
  const L = await live(), pairs = [];
  const proxy = net.createServer(a => { const b = net.connect(L.ports[0], 'localhost'), p = { a, b, dead: false }; pairs.push(p); for (const [q, r] of [[a, b], [b, a]]) { q.on('data', d => { if (!p.dead) r.write(d); }); q.on('error', () => {}); q.on('close', () => { if (!p.dead) r.destroy(); }); } });
  await new Promise(r => { proxy.listen(0, r); });
  let a = null;
  try {
    a = await visit(await account(L.url, 'Ada'), 'free', { through: () => `http://localhost:${proxy.address().port}` });
    const f = await settle(a, L.core, 'Ashdown');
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
  } finally { if (a) a.end(); proxy.close(); for (const p of pairs) { p.a.destroy(); p.b.destroy(); } await L.close(); }
});
test('the address of a server may be written in many ways', () => {
  assert.equal(urlOf('example.org'), 'wss://example.org/play'); assert.equal(urlOf('localhost:8787'), 'ws://localhost:8787/play'); assert.equal(urlOf('https://example.org/'), 'wss://example.org/play'); assert.equal(urlOf('  '), ''); assert.equal(urlOf('http://10.0.0.2:8787'), 'ws://10.0.0.2:8787/play');
  assert.equal(baseOf('example.org'), 'https://example.org/'); assert.equal(baseOf('localhost:8700/'), 'http://localhost:8700/'); assert.equal(baseOf('https://a.org/x//'), 'https://a.org/x/'); for (const a of ['', '  ', 'javascript:alert(1)', 'ftp://a.org', 'http://']) assert.equal(baseOf(a), '', a);
  assert.equal(placeOf(':8787', 'http://10.0.0.2:8700/'), 'http://10.0.0.2:8787'); assert.equal(placeOf('/s/war', 'https://a.org/'), 'https://a.org/s/war'); assert.equal(placeOf('https://b.org', 'https://a.org/'), 'https://b.org'); assert.equal(urlOf('https://a.org/s/war'), 'wss://a.org/s/war/play');
});
test('a server that was stopped in its very first start begins again', async () => {
  const data = await mkdtemp(join(tmpdir(), 'moldwarp-')), o = { port: 0, data, world: quick(), lan: false, log() {} };
  let s = await serve(o);
  await s.close();
  await rm(join(data, 'realm.gz'));
  s = await serve(o);
  try { assert.ok(s.core.R); } finally { await s.close(); await rm(data, { recursive: true, force: true }); }
});

// ---- a new world ----
const planned = (L, args) => { const was = console.log; console.log = () => {}; return command([...args], L.data).finally(() => { console.log = was; }); };
const move = async (v, name) => { const r = await v.link.ask('found', { sq: goodSpot(v.core.R, v.core.w), plan: kit('balanced'), name }); assert.ok(r.ok, r.why); await v.d.home('free', name); return r; };
test('a running server gets a new world after a countdown, keeps the old one, and can bring it back', async () => {
  const L = await live(), d = await account(L.url, 'Ada'), v = { ...await visit(d, 'free'), core: L.core };
  try {
    await move(v, 'Oldhome'); await L.dir.look();
    const first = L.servers[0].core.key, side = v.link.self, row = async () => { await wait(550); await L.dir.look(); return (await d.servers()).official[0]; };
    assert.equal((await row()).mine, 'Oldhome');
    // a plan is announced to all, and can be taken back
    await planned(L, ['reset', 'free', '--in', '10m', '--why', 'A larger world for all of us.']);
    await until(() => v.link.map.get('end'), 5000, 'the countdown');
    const end = v.link.map.get('end'), left = end.due - v.link.now;
    assert.ok(left > 590 && left < 603, `${left}`); assert.equal(end.why, 'A larger world for all of us.');
    assert.ok((await row()).renew > 500);
    await planned(L, ['cancel', 'free']);
    await until(() => !v.link.map.has('end'), 5000, 'the end of the countdown');
    assert.equal(L.servers[0].core.key, first);
    // the real one
    let told = null; v.link.on.anew = m => { told = m; };
    await planned(L, ['reset', 'free', '--in', '1s', '--size', 'pocket', '--years', '15', '--why', 'Now.']);
    await until(() => told, 15000, 'the new world'); v.end();
    assert.equal(told.why, 'Now.');
    await until(() => L.servers[0].core.key !== first, 9000, 'another world');
    const now = L.servers[0].core;
    assert.equal(now.w.year, 15); assert.equal(Object.values(now.R.sides).filter(s => s.kind === 'player').length, 0);
    assert.equal((await row()).mine, '', 'a burrow of the old world stands in the list'); assert.equal((await row()).burrows, 0);
    const [box] = await readdir(join(L.data, 'free', 'old')), kept = await readdir(join(L.data, 'free', 'old', box));
    for (const n of ['world.gz', 'realm.gz', `b${side}.gz`, 'players.json', 'server.json']) assert.ok(kept.includes(n), `${n} is not kept`);
    assert.ok(!(await readdir(join(L.data, 'free'))).includes('order.json'));
    // the same person comes back without a password and can settle again
    const u = { ...await visit(d, 'free', { cache: v.cache }), core: now };
    assert.equal(u.link.self, 0); assert.equal(u.link.world.year, 15);
    await move(u, 'Newhome'); assert.equal((await row()).mine, 'Newhome');
    // and the old world comes back with its burrow
    let back = null; u.link.on.anew = m => { back = m; };
    await planned(L, ['restore', 'free', box, '--now']);
    await until(() => back, 15000, 'the old world'); u.end();
    assert.equal(back.back, 1);
    const w = await visit(d, 'free');
    assert.equal(w.link.world.year, 20); await until(() => w.link.mine, 5000, 'the burrow'); assert.equal(w.link.mine.n, 'Oldhome');
    assert.ok((await w.link.ask('enter', { r: 'home' })).ok); await until(() => w.link.G, 9000, 'the map');
    w.end();
    assert.equal((await readdir(join(L.data, 'free', 'old'))).length, 2);
    // after a restart it is still the same world
    const key = L.servers[0].core.key; await L.servers[0].close(); await L.start(0); assert.equal(L.servers[0].core.key, key);
    assert.deepEqual(L.wrong().filter(l => !/new world|old world/.test(l)), []);
  } finally { v.end(); await L.close(); }
});
test('a stopped server gets its new world at the next start, also after a crash in the middle', async () => {
  const L = await live(), d = await account(L.url, 'Bryn'), v = { ...await visit(d, 'free'), core: L.core };
  try {
    await move(v, 'Lowfield'); v.end();
    const key = L.servers[0].core.key; await L.servers[0].close();
    await planned(L, ['reset', 'free', '--size', 'pocket', '--years', '12', '--seed', '77']);
    const home = await new Folder(join(L.data, 'free')).ready(), was = await home.json('server.json'), o = await home.json('order.json');
    await carryOut(home, was, o); // the process dies here, before the order is crossed out
    await L.start(0);
    assert.notEqual(L.servers[0].core.key, key); assert.equal(L.servers[0].core.w.seed, 77); assert.equal(L.servers[0].core.w.year, 12);
    const kept = await readdir(join(L.data, 'free', 'old', o.to)); assert.ok(kept.some(n => /^b\d+\.gz$/.test(n)) && kept.includes('world.gz'));
    await L.servers[0].close();
    // an old world that is not there changes nothing
    const next = await home.json('server.json');
    await home.saveJson('order.json', { do: 'restore', at: 1, to: 'x', from: 'nothing' });
    await assert.rejects(carryOut(home, next, await home.json('order.json')), /no old world/);
    await L.start(0); assert.equal(L.servers[0].core.w.seed, 77);
    await assert.rejects(planned(L, ['reset', 'nobody']), /no server nobody/); await assert.rejects(planned(L, ['reset', 'free', '--size', 'enormous']), /size must be/); await assert.rejects(planned(L, ['reset', 'free', '--in', 'soon']), /needs a time/);
  } finally { v.end(); await L.close(); }
});
