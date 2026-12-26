// The Moldwarp server: it serves the game itself, and runs the shared realms.
//   PORT=8787 DATA=./data node server/main.mjs
import http from 'node:http';
import zlib from 'node:zlib';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { Core } from '../src/realm/core.js';
import { pack, unpack } from '../src/realm/pack.js';
import { makeRealm } from '../src/realm/make.js';
import { playersOf, RULES } from '../src/realm/state.js';
import { VERSION } from '../src/version.js';
import { Folder } from './store.mjs';
import { Accounts } from './accounts.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const OPEN = /^\/(index\.html|style\.css|sw\.js|manifest\.webmanifest|(src|icons|fonts)\/[\w./-]+)$/;
export const REALMS = [
  { id: 'free', name: 'The Free Burrows', about: 'All players stand together against the warlords.', seed: 41207, rules: { pvp: false, size: 'small', years: 100 } },
  { id: 'rivals', name: 'The Rival Hills', about: 'Every burrow for itself. Players can fight each other, found guilds and lay sieges.', seed: 90113, rules: { pvp: true, size: 'small', years: 100 } },
];
const LIMIT = { payload: 64 * 1024, perSecond: 60, sockets: 40, tries: 12, behind: 8 * 1024 * 1024 };
const zip = b => zlib.gzipSync(b, { level: 2 });

export function frame(m, bytes) {
  const head = Buffer.from(JSON.stringify(m)), size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  return Buffer.concat([size, head, bytes]);
}
export async function serve(o = {}) {
  const log = o.log || (t => console.log(new Date().toISOString(), t)), data = o.data || process.env.DATA || join(ROOT, 'data');
  const home = await new Folder(data).ready(), accounts = await new Accounts(home).ready(), realms = new Map();
  const list = o.realms || await home.json('realms.json', null) || REALMS;
  for (const d of list) realms.set(d.id, await openRealm(d, join(data, d.id), log));

  // ---- the game itself ----
  const web = http.createServer(async (q, r) => {
    const path = q.url.split('?')[0];
    if (path === '/status') { r.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); r.end(JSON.stringify(status())); return; }
    const p = path === '/' ? '/index.html' : path;
    if ((q.method !== 'GET' && q.method !== 'HEAD') || !OPEN.test(p) || p.includes('..')) { r.writeHead(404); r.end('not found'); return; }
    try { const b = await readFile(join(ROOT, normalize(p))); r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }); r.end(b); } catch { r.writeHead(404); r.end('not found'); }
  });
  const about = d => ({ id: d.id, name: d.name, about: d.about || '', pvp: !!d.core.R.rules.pvp, players: playersOf(d.core.R).length, cap: d.core.R.rules.cap, online: d.core.conns.size, age: d.core.R.age.n });
  const status = () => ({ version: VERSION, realms: [...realms.values()].map(d => ({ ...about(d), rooms: d.core.rooms.size, ms: Math.round(d.ms * 10) / 10 })) });

  // ---- the players ----
  const wss = new WebSocketServer({ server: web, path: '/play', maxPayload: LIMIT.payload, perMessageDeflate: false }), from = new Map(), tries = new Map(), all = new Set();
  const ipOf = q => (process.env.PROXY && String(q.headers['x-forwarded-for'] || '').split(',').pop().trim()) || q.socket.remoteAddress;
  const forgive = setInterval(() => tries.clear(), 60000);
  wss.on('connection', (ws, q) => {
    const ip = ipOf(q), s = { ws, conn: null, realm: null, account: null, count: 0, quiet: 0, busy: false };
    all.add(s);
    from.set(ip, (from.get(ip) || 0) + 1);
    ws.on('close', () => { const n = from.get(ip) - 1; if (n > 0) from.set(ip, n); else from.delete(ip); all.delete(s); part(s); });
    ws.on('error', () => ws.terminate());
    ws.on('pong', () => { s.quiet = 0; });
    if (from.get(ip) > LIMIT.sockets) { ws.close(4001, 'too many connections'); return; }
    let lastText = null, lastOf = null;
    s.send = (m, bytes) => {
      if (ws.readyState !== 1) return;
      if (ws.bufferedAmount > LIMIT.behind) { ws.terminate(); return; }
      if (bytes) { ws.send(frame(m, bytes)); return; }
      if (lastOf !== m) { lastOf = m; lastText = textOf(m); }
      ws.send(lastText);
    };
    ws.on('message', async (raw, binary) => {
      if (binary || ++s.count > LIMIT.perSecond * 2) { ws.close(4002, 'too many messages'); return; }
      let m;
      try { m = JSON.parse(raw); } catch { ws.close(4003, 'not a message'); return; }
      if (!m || typeof m !== 'object') return;
      try { await talk(s, m, ip); } catch (e) { log(`talk: ${e.stack}`); }
    });
  });
  const part = s => { if (s.conn) { s.realm.core.disconnect(s.conn); s.conn = null; } };
  async function talk(s, m, ip) {
    if (m.k === 'hi') {
      if (s.busy) return;
      if (m.v !== VERSION) { s.send({ k: 'auth', why: `This server runs version ${VERSION}, and your game is version ${typeof m.v === 'string' ? m.v.slice(0, 12) : 'unknown'}. Reload the page to get the same version.` }); return; }
      let r;
      if (m.token) r = accounts.known(m.token);
      else {
        const n = (tries.get(ip) || 0) + 1;
        tries.set(ip, n);
        if (n > LIMIT.tries) { s.send({ k: 'auth', why: 'Too many tries. Wait a minute.' }); return; }
        s.busy = true;
        try { r = m.make ? await accounts.make(m.name, m.pass) : await accounts.enter(m.name, m.pass); } finally { s.busy = false; }
      }
      if (r.why) { s.send({ k: 'auth', why: r.why }); return; }
      s.account = r.account;
      s.send({ k: 'auth', name: r.account.n, token: r.token, realms: [...realms.values()].map(d => ({ ...about(d), burrow: (d.core.R.sides[r.account.sides[d.id]] || {}).n || '' })) });
      return;
    }
    if (m.k === 'bye') { if (m.token) accounts.forget(m.token); part(s); return; }
    if (!s.account) return;
    if (m.k === 'join') {
      const d = realms.get(m.realm);
      if (!d) return;
      part(s);
      s.realm = d;
      s.send({ k: 'world', realm: d.id, key: d.key, have: m.have === d.key ? 1 : 0 }, m.have === d.key ? Buffer.alloc(0) : d.zipped);
      const side = s.account.sides[d.id] || 0;
      s.conn = d.core.connect(s.send, d.core.R.sides[side] ? side : 0, { who: s.account.n, account: s.account, as: m.as });
      return;
    }
    if (s.conn) await s.realm.core.receive(s.conn, m);
  }
  for (const d of realms.values()) d.core.onFound = (c, side) => { c.account.sides[d.id] = side; for (const o of d.core.conns) if (o !== c && o.account === c.account && o.self !== side) { o.self = o.side = side; d.core.greet(o); } const r = d.core.burrow(side); Promise.resolve(r && d.core.saveRoom(r)).then(() => d.core.saveRealm()).then(() => accounts.save()); }; // in this order, so that a crash leaves nobody with a burrow that has no file

  // ---- the clock ----
  let stopped = false, next = performance.now();
  const beat = () => {
    if (stopped) return;
    const t = performance.now();
    if (t - next > 1000) next = t; // after a long stop, do not try to catch up
    while (performance.now() >= next && !stopped) {
      next += 100;
      for (const d of realms.values()) { const a = performance.now(); try { d.core.step(); } catch (e) { log(`${d.id}: ${e.stack}`); } d.ms = d.ms * .98 + (performance.now() - a) * .02; }
      if (performance.now() - t > 200) break;
    }
    timer = setTimeout(beat, Math.max(1, next - performance.now()));
  };
  let timer = setTimeout(beat, 10);
  const pulse = setInterval(() => { for (const ws of wss.clients) ws.ping(); }, 15000), calm = setInterval(() => { for (const s of all) { s.count = 0; if (++s.quiet > 40) s.ws.terminate(); } }, 1000);
  await new Promise((ok, no) => { web.once('error', no); web.listen(o.port ?? (Number(process.env.PORT) || 8787), o.host, ok); });
  const port = web.address().port;
  log(`Moldwarp ${VERSION} listens on http://localhost:${port}`);
  return {
    port, realms, accounts,
    async close() {
      stopped = true;
      clearTimeout(timer); clearInterval(pulse); clearInterval(calm); clearInterval(forgive);
      for (const ws of wss.clients) ws.close(1001, 'the server is closing');
      wss.close(); web.close();
      for (const d of realms.values()) await d.core.saveAll();
      await accounts.save();
    },
  };
}
const texts = new WeakMap();
const textOf = m => { let t = texts.get(m); if (!t) texts.set(m, t = JSON.stringify(m)); return t; }; // one text for all who watch the same thing
async function openRealm(d, path, log) {
  const folder = await new Folder(path).ready(), io = { save: (k, b) => folder.save(k, b).catch(e => log(`save ${d.id}/${k}: ${e.message}`)), load: k => folder.load(k), drop: k => folder.drop(k).catch(() => {}), zip, log: t => log(`${d.id}: ${t}`) };
  let world, R;
  const old = await folder.load('world'), was = old && await folder.load('realm'); // the first start can stop between the two
  if (was) { world = unpack(old); R = unpack(was); R.rules = { ...RULES, ...R.rules, ...d.rules }; } else {
    log(`${d.name}: a new world is made`);
    ({ world, R } = makeRealm(d));
    await folder.save('world', pack(world)); await folder.save('realm', pack(R));
  }
  const bytes = pack(world), core = new Core(R, world, io);
  await core.resume();
  return { ...d, core, zipped: zlib.gzipSync(bytes, { level: 9 }), key: `${d.id}-${VERSION}-${zlib.crc32 ? zlib.crc32(bytes) : bytes.length}`, ms: 0 };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.on('unhandledRejection', e => console.error('unhandled', e));
  const s = await serve();
  let going = false;
  for (const g of ['SIGTERM', 'SIGINT']) process.on(g, async () => { if (going) return; going = true; console.log('saving'); await s.close(); process.exit(0); });
}
