// Shared by the tests and the scripts: a directory with game servers, all in this process, and people who sign in and play.
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WS from 'ws';
import { direct } from '../server/directory.mjs';
import { serve } from '../server/main.mjs';
import { Directory, placeOf } from '../src/net/directory.js';
import { Link } from '../src/net/link.js';
import { Wire, urlOf } from '../src/net/wire.js';

globalThis.WebSocket = globalThis.WebSocket || WS;
export const wait = ms => new Promise(r => { setTimeout(r, ms); });
export const until = async (fn, ms = 9000, what = 'it') => { const end = Date.now() + ms; for (;;) { if (await fn()) return; if (Date.now() > end) throw new Error(`${what} never happened`); await wait(30); } };
// A port below the ones that the system gives out by itself, and never the same one twice. Else somebody else can take it before it is used.
const given = new Set(), opens = p => new Promise(ok => { const s = createServer(); s.once('error', () => ok(false)); s.listen(p, () => s.close(() => ok(true))); });
export async function freePort() { for (;;) { const p = 12000 + Math.floor(Math.random() * 18000); if (!given.has(p) && await opens(p)) { given.add(p); return p; } } }
export const store = () => { const m = new Map(); return { get: async k => m.get(k), set: async (k, v) => { m.set(k, v); } }; };
export const quick = (id = 'free', rules = {}, o = {}) => ({ id, name: `The ${id} land`, about: 'A small land for a test.', seed: 11, ...o, rules: { size: 'pocket', years: 20, ...rules } });
export const PASS = 'a long password';
// worlds: what each server runs. o: more for the directory (dir) and for the servers (game).
export async function live(worlds = [quick()], o = {}) {
  const data = o.data || await mkdtemp(join(tmpdir(), 'moldwarp-')), logs = [], log = t => logs.push(t), ports = [];
  for (const w of worlds) { void w; ports.push(await freePort()); }
  const L = { data, logs, ports, dir: null, servers: [] };
  L.startDir = async () => { L.dir = await direct({ port: L.dirPort || 0, data: join(data, 'directory'), lan: false, servers: ports.map(p => `:${p}`), log, tries: 1000, ...o.dir }); L.dirPort = L.dir.port; L.url = L.dir.url; return L.dir; };
  L.start = async k => { const s = L.servers[k] = await serve({ port: ports[k], data: join(data, worlds[k].id), world: worlds[k], directory: `http://localhost:${L.dir.port}`, lan: false, log, sockets: 500, tries: 1000, ...o.game }); await L.dir.look(); return s; };
  L.close = async () => { for (const s of L.servers) if (s) await s.close(); if (L.dir) await L.dir.close(); await rm(data, { recursive: true, force: true }); };
  try { await L.startDir(); for (let k = 0; k < worlds.length; k++) await L.start(k); } catch (e) { await L.close(); throw e; } // whatever runs already would keep the tests alive
  L.core = L.servers[0] && L.servers[0].core;
  L.wrong = () => logs.filter(l => !/listens|a new world|belongs to|answers at|does not answer|left the network/.test(l));
  return L;
}
export async function account(url, name, make = true) {
  const d = new Directory(url);
  if (!await d.find()) throw new Error('no directory');
  const r = await d.sign(name, PASS, make);
  if (r.why) throw new Error(r.why);
  return d;
}
// Somebody on a server, with a map that runs. o: { cache, through } where through changes the address, for a bad line.
export async function visit(d, server, o = {}) {
  const t = await d.ticket(server);
  if (t.why) return { why: t.why };
  const place = placeOf(t.address, d.base), cache = o.cache || store(), w = new Wire(urlOf(o.through ? o.through(place) : place), cache), r = await w.sign({ ticket: t.ticket });
  if (r.why) { w.close(); return { why: r.why, full: r.full }; }
  w.renew = () => d.ticket(server);
  const link = new Link(w), clock = o.still ? 0 : setInterval(() => link.run(33, 20), 33);
  await w.join(server, link);
  await until(() => link.me, 20000, 'the welcome');
  return { link, w, r, d, cache, end() { clearInterval(clock); w.close(); } };
}
