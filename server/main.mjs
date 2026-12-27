// A Moldwarp game server: one world, and up to 100 players in it. It knows no passwords. Players come with a ticket from the directory.
//   PORT=8787 DATA=./data/server node server/main.mjs
import http from 'node:http';
import zlib from 'node:zlib';
import { randomBytes, randomInt } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { Core } from '../src/realm/core.js';
import { pack, unpack } from '../src/realm/pack.js';
import { makeRealm } from '../src/realm/make.js';
import { playersOf, holdersOf, RULES } from '../src/realm/state.js';
import { VERSION } from '../src/version.js';
import { beacon } from './beacon.mjs';
import { Folder } from './store.mjs';
import { Players } from './players.mjs';
import { markOf, readTicket } from './ticket.mjs';
import { answer, Counter, fetchJson, ipOf, listen, lock } from './web.mjs';
import { carryOut, done, readOrder } from './renew.mjs';
import { ownWorld, PLACES, WORLDS } from './worlds.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LIMIT = { payload: 64 * 1024, perSecond: 60, sockets: 40, tries: 60, devices: 10, still: 17, behind: 8 * 1024 * 1024, silent: 15000 };
const WAIT = 60000; // a visitor whose line broke keeps their place for so long
const zip = b => zlib.gzipSync(b, { level: 2 });

export function frame(m, bytes) {
  const head = Buffer.from(JSON.stringify(m)), size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  return Buffer.concat([size, head, bytes]);
}
// What this server runs. It is chosen at the first start, and stays in server.json, where it can be changed by hand.
async function settings(home, o) {
  const e = process.env, was = await home.json('server.json', null);
  if (o.world) { if (was && was.made) return was; await home.saveJson('server.json', o.world); return o.world; } // a world that was renewed stays renewed
  if (was) { const s = { ...was, ...(e.NAME ? { name: e.NAME } : {}), ...(e.ABOUT ? { about: e.ABOUT } : {}) }; if (!s.id || !s.seed || !s.rules) throw new Error('server.json needs an id, a seed and rules.'); return s; }
  const known = WORLDS.find(w => w.id === e.WORLD), base = known || ownWorld(Number(e.SEED) || randomInt(1, 1e9), { pvp: e.PVP === '1' });
  const s = { ...base, id: e.ID || (known ? known.id : `s${randomBytes(6).toString('hex')}`), ...(e.NAME ? { name: e.NAME } : {}), ...(e.ABOUT ? { about: e.ABOUT } : {}), made: Date.now() };
  await home.saveJson('server.json', s);
  return s;
}
// o: { port, data, world, directory, lan, log, sockets, beacon }
export async function serve(o = {}) {
  const log = o.log || (t => console.log(new Date().toISOString(), t)), data = o.data || process.env.DATA || join(ROOT, 'data', 'server');
  const home = await new Folder(data).ready(), unlock = await lock(data), players = await new Players(home).ready();
  let world = await settings(home, o), plan = await planned();
  if (plan) { // the server was stopped, so nobody needs a warning
    try { world = await carryOut(home, world, plan, log); await players.again(); } catch (e) { log(`The new world could not be made: ${e.message}`); }
  }
  const cap = Math.min(PLACES, world.rules.cap || PLACES), open = () => openRealm({ ...world, rules: { ...world.rules, cap } }, home, log);
  let core = await open(), { R } = core, ms = 0, stopped = false, busy = false;
  if (plan) { await done(home); plan = null; }
  async function planned() { const p = await readOrder(home); if (p && p.bad) { log(`order.json makes no sense. ${p.bad}`); return null; } return p; }

  // ---- the directory that this server believes ----
  const at = o.directory ?? process.env.DIRECTORY ?? '', lan = o.lan ?? (!at && process.env.LAN !== '0');
  let trust = await home.json('directory.json', null), asking = null, strangers = false;
  if (trust && at && trust.at !== at) trust = null;
  async function believe(url) {
    const d = await fetchJson(`${url.replace(/\/+$/, '')}/dir`);
    if (d.moldwarp !== 1 || d.kind !== 'directory' || typeof d.key !== 'string' || d.key.length > 200) throw new Error('that is not a directory');
    if (trust && trust.key === d.key) return;
    if (trust && !at) { if (!strangers) log(`Another directory is on this network, but this server belongs to ${trust.at}. To change that, stop the server and delete directory.json.`); strangers = true; return; }
    trust = { at: at || url, key: d.key };
    await home.saveJson('directory.json', trust);
    log(`${world.name} belongs to the directory at ${trust.at}`);
  }
  const ask = url => { if (!asking) asking = believe(url).catch(e => { if (o.loud) log(`directory: ${e.message}`); }).finally(() => { asking = null; }); return asking; };
  let again = 0;
  const keepAsking = () => { again = setTimeout(() => ask(at).then(() => { if (!stopped) keepAsking(); }), trust ? 60000 : 2000); }; // the directory may start later, or get a new key
  if (at) { await ask(at); keepAsking(); }

  // ---- the players ----
  const all = new Set(), left = new Map(); // left: visitors whose line broke, and until when their place is kept
  const online = () => { const l = new Set(); for (const s of all) if (s.conn) l.add(s.player.id); return l; };
  // A place belongs to everybody who has a burrow or a guild here, and to each visitor for as long as they stay.
  function taken() {
    const own = new Set(holdersOf(R).map(s => s.id)), now = Date.now(), guests = new Set();
    for (const s of all) if (s.conn && !own.has(s.conn.self)) guests.add(s.player.id);
    for (const [id, t] of left) if (t < now) left.delete(id); else if (!own.has(sideOf(players.all[id]))) guests.add(id);
    return own.size + guests.size;
  }
  const sideOf = p => (p && R.sides[p.side] ? p.side : 0);
  function noRoom(p) {
    const on = online();
    if (on.has(p.id)) return '';
    if (on.size >= cap) return `All ${cap} places on this server are taken. Choose another server, or try again later.`;
    return left.has(p.id) || holdersOf(R).some(s => s.id === sideOf(p)) || taken() < cap ? '' : `All ${cap} places on this server are taken. Choose another server, or try again later.`;
  }
  const about = () => ({ moldwarp: 1, kind: 'server', id: world.id, name: world.name, about: world.about || '', version: VERSION, pvp: !!R.rules.pvp, cap, online: online().size, taken: taken(), burrows: playersOf(R).length, age: R.age.n, rooms: core.rooms.size, made: String(world.made || ''), renew: plan ? Math.max(1, Math.ceil((plan.at - Date.now()) / 1000)) : 0, ms: Math.round(ms * 10) / 10, dir: trust ? markOf(trust.key) : '' });
  let was = null, wasAt = 0;
  const status = () => { if (!was || Date.now() - wasAt > 500) { was = JSON.stringify(about()); wasAt = Date.now(); } return was; };
  const web = http.createServer((q, r) => {
    const path = q.url.split('?')[0];
    if (path === '/status') { r.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' }); r.end(status()); return; }
    if (path === '/') { r.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); r.end(`This is ${world.name}, a Moldwarp game server. Open the game at the directory${trust ? `, ${trust.at}` : ''}, and choose this server from the list.`); return; }
    answer(r, { why: 'not found' }, 404);
  });
  const wss = new WebSocketServer({ server: web, path: '/play', maxPayload: LIMIT.payload, perMessageDeflate: false }), from = new Map(), tries = new Counter(o.tries || LIMIT.tries), used = new Map(), sockets = o.sockets || Number(process.env.SOCKETS) || LIMIT.sockets;
  wss.on('error', () => {}); // it repeats the errors of the web server, such as a port that is taken, and those are dealt with below
  wss.on('connection', (ws, q) => {
    const ip = ipOf(q), s = { ws, conn: null, player: null, count: 0, quiet: 0 };
    all.add(s);
    from.set(ip, (from.get(ip) || 0) + 1);
    const late = setTimeout(() => { if (!s.player) ws.close(4004, 'no ticket'); }, LIMIT.silent);
    ws.on('close', () => { clearTimeout(late); const n = from.get(ip) - 1; if (n > 0) from.set(ip, n); else from.delete(ip); all.delete(s); if (s.conn && !s.bye) left.set(s.player.id, Date.now() + WAIT); part(s); });
    ws.on('error', () => ws.terminate());
    ws.on('pong', () => { s.quiet = 0; });
    if (from.get(ip) > sockets) { ws.close(4001, 'too many connections'); return; }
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
  const part = s => { if (s.conn) { core.disconnect(s.conn); s.conn = null; } };
  async function talk(s, m, ip) {
    if (m.k === 'hi') {
      const no = why => s.send({ k: 'auth', why });
      if (m.v !== VERSION) { no(`This server runs version ${VERSION}, and your game is version ${typeof m.v === 'string' ? m.v.slice(0, 12) : 'unknown'}. Reload the page to get the same version.`); return; }
      if (busy) { no('This server is making a new world. Try again in a moment.'); return; }
      let r, pass;
      if (m.token) r = players.known(m.token);
      else {
        if (tries.over(ip)) { no('Too many tries. Wait a minute, then try again.'); return; }
        if (!trust) { if (at) await ask(at); if (!trust) { no('This server is still starting. Try again in a moment.'); return; } }
        r = readTicket(m.ticket, trust.key, world.id, used);
        if (!r.why) { const w = players.welcome(r); r = { player: w.player }; pass = w.pass; }
      }
      if (r.why) { no(r.why); return; }
      const same = [...all].filter(q => q !== s && q.player === r.player), dead = same.filter(q => q.quiet > LIMIT.still); // these missed a ping, so their lines are gone
      if (same.length >= LIMIT.devices) for (const q of dead) q.ws.terminate();
      if (same.length - dead.length >= LIMIT.devices) { no(`You are already playing on ${LIMIT.devices} devices. Close the game on one of them first.`); return; }
      const full = noRoom(r.player);
      if (full) { s.send({ k: 'auth', why: full, full: 1 }); return; }
      part(s);
      s.player = r.player;
      s.send({ k: 'auth', name: r.player.n, token: pass, id: world.id });
      return;
    }
    if (m.k === 'bye') { s.bye = true; part(s); if (s.player) left.delete(s.player.id); return; } // the end of an older line may still hold the place
    if (!s.player || busy) return;
    if (m.k === 'join') {
      const full = noRoom(s.player); // somebody else can take the last place between the two messages
      if (full) { s.send({ k: 'auth', why: full, full: 1 }); s.ws.close(4005, 'full'); return; }
      part(s);
      s.bye = false; left.delete(s.player.id);
      s.send({ k: 'world', realm: world.id, key: core.key, have: m.have === core.key ? 1 : 0 }, m.have === core.key ? Buffer.alloc(0) : core.zipped);
      s.conn = core.connect(s.send, sideOf(s.player), { who: s.player.n, account: s.player, as: m.as });
      return;
    }
    if (s.conn) await core.receive(s.conn, m);
  }
  // In this order, so that a crash leaves nobody with a burrow that has no file.
  const found = (c, side) => {
    c.account.side = side;
    for (const q of core.conns) if (q !== c && q.account === c.account && q.self !== side) { q.self = q.side = side; core.greet(q); }
    const r = core.burrow(side);
    Promise.resolve(r && core.saveRoom(r)).then(() => core.saveRealm()).then(() => players.save()).catch(e => log(`save: ${e.message}`));
  };
  core.onFound = found;

  // ---- a new world ----
  // The order can come, change or go at any time. All who play see how long is left.
  async function lookAtPlan() {
    if (busy || stopped) return;
    const p = await planned().catch(e => { log(`order.json: ${e.message}`); return plan; });
    if (busy || stopped) return;
    if (!p !== !plan || (p && p.at !== plan.at)) log(p ? `A new world is planned for ${new Date(p.at).toISOString()}` : 'The plan for a new world was taken back');
    plan = p;
    if (!plan) { core.announce(null); return; }
    core.announce({ left: Math.max(0, (plan.at - Date.now()) / 1000), why: String(plan.why || '').slice(0, 200), back: plan.do === 'restore' ? 1 : 0 });
    if (Date.now() >= plan.at) await renew(plan);
  }
  async function renew(p) {
    busy = true;
    clearTimeout(timer);
    const old = core, was = world;
    try {
      log(`${world.name}: the old world ends`);
      await old.saveAll();
      old.io.shut(); // nothing of the old world may be written after this
      await home.still();
      await players.save();
      world = await carryOut(home, world, p, log);
      await players.again();
    } catch (e) { // the files of the old world are still there, or in the box where a new start of the server finds them
      log(`The new world could not be made: ${e.stack}`);
      world = was;
      await done(home);
    }
    core = await open(); ({ R } = core); core.onFound = found; left.clear();
    await done(home);
    plan = null; busy = false; next = performance.now();
    for (const s of all) if (s.player) { s.conn = null; s.bye = true; s.send({ k: 'anew', why: p.why || '', back: p.do === 'restore' ? 1 : 0 }); s.ws.close(4010, 'a new world'); }
    beat();
    log(`${world.name}: the new world is open`);
  }
  const eye = setInterval(() => { lookAtPlan().catch(e => log(`plan: ${e.stack}`)); }, 1000);

  // ---- the clock ----
  let next = performance.now();
  const beat = () => {
    if (stopped || busy) return;
    const t = performance.now();
    if (t - next > 1000) next = t; // after a long stop, do not try to catch up
    while (performance.now() >= next && !stopped && !busy) {
      next += 100;
      const a = performance.now();
      try { core.step(); } catch (e) { log(e.stack); }
      ms = ms * .98 + (performance.now() - a) * .02;
      if (performance.now() - t > 200) break;
    }
    timer = setTimeout(beat, Math.max(1, next - performance.now()));
  };
  let timer = setTimeout(beat, 10);
  const pulse = setInterval(() => { for (const ws of wss.clients) ws.ping(); }, 15000), calm = setInterval(() => { for (const s of all) { s.count = 0; if (++s.quiet > 40) s.ws.terminate(); } }, 1000);
  const port = await listen(web, o.port ?? (Number(process.env.PORT) || undefined), o.host, 8797).catch(async e => { stopped = true; clearTimeout(timer); clearInterval(eye); clearInterval(pulse); clearInterval(calm); clearTimeout(again); await unlock(); throw e; });
  const call = lan ? beacon({ say: () => ({ kind: 'server', id: world.id, port }), hear: (m, address) => { if (m.kind === 'directory' && !strangers) ask(`http://${address}:${m.port}`); }, port: o.beacon, log }) : null;
  log(`${world.name} (Moldwarp ${VERSION}) listens on port ${port}. ${lan && !trust ? 'It waits for a directory on this network. To start one, run: npm run directory' : ''}`.trim());
  return {
    port, id: world.id, players, about, get core() { return core; }, get world() { return world; }, trust: () => trust,
    async close() {
      stopped = true;
      clearTimeout(timer); clearInterval(eye);
      while (busy) await new Promise(f => { setTimeout(f, 50); }); clearInterval(pulse); clearInterval(calm); clearTimeout(again); tries.close();
      if (call) call.close();
      for (const ws of wss.clients) ws.close(1001, 'the server is closing');
      wss.close(); web.close(); web.closeIdleConnections();
      await core.saveAll();
      await players.save();
      await unlock();
    },
  };
}
const texts = new WeakMap();
const textOf = m => { let t = texts.get(m); if (!t) texts.set(m, t = JSON.stringify(m)); return t; }; // one text for all who watch the same thing
async function openRealm(d, folder, log) {
  let shut = false; // the world of a server can be put away, and then nothing of it is written any more
  const io = { save: (k, b) => (shut ? null : folder.save(k, b).catch(e => log(`save ${k}: ${e.message}`))), load: k => (shut ? null : folder.load(k)), drop: k => (shut ? null : folder.drop(k).catch(() => {})), shut() { shut = true; }, zip, log };
  let world, R;
  const old = await folder.load('world'), was = old && await folder.load('realm'); // the first start can stop between the two
  if (was) { world = unpack(old); R = unpack(was); R.rules = { ...RULES, ...R.rules, ...d.rules }; R.name = d.name; } else {
    log(`${d.name}: a new world is made`);
    ({ world, R } = makeRealm(d));
    await folder.save('world', pack(world)); await folder.save('realm', pack(R));
  }
  const bytes = pack(world), core = new Core(R, world, io);
  await core.resume();
  return Object.assign(core, { zipped: zlib.gzipSync(bytes, { level: 9 }), key: `${d.id}-${VERSION}-${zlib.crc32 ? zlib.crc32(bytes) : bytes.length}` });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.on('unhandledRejection', e => console.error('unhandled', e));
  const s = await serve().catch(e => { console.error(e.message); process.exit(1); });
  let going = false;
  for (const g of ['SIGTERM', 'SIGINT']) process.on(g, async () => { if (going) return; going = true; console.log('saving'); await s.close(); process.exit(0); });
}
