// The directory: it serves the game, keeps the accounts, and lists the servers that somebody can play on.
//   PORT=8700 DATA=./data/directory node server/directory.mjs
// The official servers stand in servers.json in the data folder, or in SERVERS. Servers on the local network are found by themselves.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { VERSION } from '../src/version.js';
import { Accounts } from './accounts.mjs';
import { beacon, lanAddress } from './beacon.mjs';
import { Folder } from './store.mjs';
import { markOf, newKeys, writeTicket } from './ticket.mjs';
import { answer, Counter, CORS, fetchJson, ipOf, listen, lock } from './web.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const OPEN = /^\/(index\.html|style\.css|sw\.js|manifest\.webmanifest|(src|icons|fonts)\/[\w./-]+)$/;
const LIMIT = { body: 2048, tries: 12, asks: 600, near: 60, homes: 60 };
const AWAY = 9000; // a server of the local network that was silent for so long is gone
const LOOK = 3000; // between two looks at each server

const word = (v, most) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, most) : '');
const count = v => (Number.isFinite(v) && v > 0 ? Math.min(9999, Math.floor(v)) : 0);
// An official address is https://war.example.org, or :8787 for a port of this machine, or /s/war for a path of this very address.
// The second and third kinds may name the place where the directory itself can ask: { "address": "/s/war", "inside": "http://war:8787" }.
function insideOf(e) {
  if (e.inside) return e.inside.replace(/\/+$/, '');
  return e.address[0] === ':' ? `http://127.0.0.1${e.address}` : e.address.replace(/\/+$/, '');
}
const entryOf = e => (typeof e === 'string' ? { address: e } : e);
export function checkList(list) {
  if (!Array.isArray(list)) throw new Error('servers.json must hold a list.');
  return list.map(entryOf).map(e => {
    if (!e || !/^(https?:\/\/[\w.[\]:/-]+|:\d+|\/[\w./-]+)$/.test(e.address || '')) throw new Error(`This is not the address of a server: ${JSON.stringify(e)}`);
    if (e.address[0] === '/' && !e.inside) throw new Error(`The server ${e.address} also needs "inside", the address at which the directory finds it.`);
    return e;
  });
}
// SERVERS holds addresses with commas between them, or the same JSON as servers.json.
export function readList(t) {
  if (!t || !t.trim()) return null;
  return t.trim()[0] === '[' ? JSON.parse(t) : t.split(',').map(s => s.trim()).filter(Boolean);
}
export async function direct(o = {}) {
  const log = o.log || (t => console.log(new Date().toISOString(), t)), data = o.data || process.env.DATA || join(ROOT, 'data', 'directory');
  const home = await new Folder(data).ready(), unlock = await lock(data), accounts = await new Accounts(home).ready();
  let keys = await home.json('key.json', null);
  if (!keys) { keys = newKeys(); await home.saveJson('key.json', keys); }
  const mark = markOf(keys.open), listed = checkList(o.servers || readList(process.env.SERVERS) || await home.json('servers.json', []));
  const official = listed.map(e => ({ official: true, address: e.address, inside: insideOf(e), name: word(e.name, 40), up: false, s: null })), near = new Map(), lan = o.lan ?? process.env.LAN !== '0';
  const tries = new Counter(o.tries || LIMIT.tries), asks = new Counter(LIMIT.asks);

  // ---- the servers ----
  async function look(e) {
    try {
      const s = await fetchJson(`${e.inside}/status`), id = word(s.id, 40);
      if (s.moldwarp !== 1 || !/^[\w-]{1,40}$/.test(id) || (e.id && e.id !== id)) throw new Error('this is another server');
      e.s = { id, name: word(s.name, 40) || 'Server without a name', about: word(s.about, 160), version: word(s.version, 12), pvp: !!s.pvp, online: count(s.online), cap: count(s.cap), taken: count(s.taken), burrows: count(s.burrows), made: word(s.made, 20), renew: count(s.renew), dir: word(s.dir, 12) };
      if (!e.up) log(`${e.s.name} answers at ${e.inside}`);
      e.up = true;
    } catch (x) { if (e.up) log(`${e.s.name} does not answer: ${x.message}`); e.up = false; }
  }
  const everyone = () => { // an official server is never pushed aside by a neighbor who takes its name
    const m = new Map();
    for (const e of [...official, ...near.values()]) if (e.s && !m.has(e.s.id)) m.set(e.s.id, e);
    return m;
  };
  let stopped = false, timer = 0;
  async function rounds() {
    const now = Date.now();
    for (const [id, e] of near) if (now - e.heard > AWAY) { near.delete(id); if (e.s) log(`${e.s.name} left the network`); }
    await Promise.all([...official, ...near.values()].map(look));
    if (!stopped) timer = setTimeout(rounds, LOOK);
  }
  function heard(m, address) {
    if (m.kind !== 'server' || !/^[\w-]{1,40}$/.test(m.id || '')) return;
    const e = near.get(m.id), at = `http://${address}:${m.port}`;
    if (!e) { if (near.size < LIMIT.near) { const n = { address: at, inside: at, id: m.id, name: '', up: false, s: null, heard: Date.now() }; near.set(m.id, n); look(n); } return; }
    e.heard = Date.now();
    if (at !== e.address && (/\/\/127\./.test(e.address) || !e.up)) { e.address = e.inside = at; look(e); } // an address that phones can reach is better than one inside this machine
  }
  // A burrow belongs to one world. When the server gets a new world, the name of the old burrow is not shown any more.
  const homeOf = (a, id, made) => { const h = a.homes[id] || '', o = typeof h === 'string' ? { n: h, w: '' } : h; return o.w === made ? o.n : ''; };
  const row = (e, a) => {
    if (!e.s) return { name: e.name || 'Offline server', up: 0, address: e.address };
    const { dir, taken, made, ...s } = e.s, mine = homeOf(a, s.id, made);
    return { ...s, name: e.name || s.name, address: e.address, up: e.up ? 1 : 0, full: taken >= s.cap && !mine ? 1 : 0, other: dir && dir !== mark ? 1 : 0, mine: mine || '' };
  };
  const list = a => { const seen = new Set(official.map(e => e.s && e.s.id)); return { official: official.map(e => row(e, a)), near: [...near.values()].filter(e => e.s && !seen.has(e.s.id)).map(e => row(e, a)).sort((p, q) => (p.name < q.name ? -1 : 1)) }; };

  // ---- the questions ----
  const about = () => ({ moldwarp: 1, kind: 'directory', version: VERSION, key: keys.open, lan: lan ? 1 : 0, page: lan && lanAddress() ? `http://${lanAddress()}:${port}/` : '' });
  const signed = q => accounts.known(String(q.headers.authorization || '').replace(/^Bearer /, ''));
  const pass = async (r, t) => (t.why ? answer(r, { why: t.why }, 403) : answer(r, { name: t.account.n, token: t.token }));
  const DO = {
    async make(q, r, m) { if (tries.over(ipOf(q))) { answer(r, { why: 'Too many tries. Wait a minute, then try again.' }, 429); return; } await pass(r, await accounts.make(m.name, m.pass)); },
    async enter(q, r, m) { if (tries.over(ipOf(q))) { answer(r, { why: 'Too many tries. Wait a minute, then try again.' }, 429); return; } await pass(r, await accounts.enter(m.name, m.pass)); },
    async out(q, r) { await accounts.forget(String(q.headers.authorization || '').replace(/^Bearer /, '')); answer(r, { ok: 1 }); },
    ticket(q, r, m, a) {
      const e = everyone().get(m.server);
      if (!e) { answer(r, { why: 'That server is not on the list any more. Choose another server.' }, 404); return; }
      if (!e.up) { answer(r, { why: 'That server does not answer. Try again in a moment.' }, 503); return; }
      answer(r, { ticket: writeTicket(keys.secret, { id: a.id, name: a.n, server: m.server }), address: e.address, name: e.name || e.s.name });
    },
    async home(q, r, m, a) { // the page tells which burrow stands where, so that the list on another device can show it
      const n = word(m.n, 32), e = everyone().get(m.server);
      if (!e) { answer(r, { ok: 1 }); return; }
      if (homeOf(a, m.server, e.s.made) !== n) { if (n) a.homes[m.server] = { n, w: e.s.made }; else delete a.homes[m.server]; for (const k of Object.keys(a.homes).slice(0, -LIMIT.homes)) delete a.homes[k]; await accounts.save(); }
      answer(r, { ok: 1 });
    },
  };
  const bodyOf = q => new Promise((ok, no) => {
    const l = [];
    let n = 0;
    q.on('data', b => { n += b.length; if (n > LIMIT.body) { no(new Error('too long')); q.destroy(); } else l.push(b); });
    q.on('end', () => { try { const m = JSON.parse(Buffer.concat(l).toString() || '{}'); if (m && typeof m === 'object' && !Array.isArray(m)) ok(m); else no(new Error('not an object')); } catch (e) { no(e); } });
    q.on('error', no);
  });
  async function talk(q, r, what) {
    if (q.method === 'OPTIONS') { r.writeHead(204, { ...CORS, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' }); r.end(); return; }
    if (asks.over(ipOf(q))) { answer(r, { why: 'Too many requests at once. Wait a minute, then try again.' }, 429); return; }
    if (what === '' && q.method === 'GET') { answer(r, about()); return; }
    const a = signed(q);
    if (what === 'servers' && q.method === 'GET') { answer(r, a.why ? { why: a.why } : { name: a.account.n, version: VERSION, ...list(a.account) }, a.why ? 401 : 200); return; }
    if (q.method !== 'POST' || !Object.hasOwn(DO, what)) { answer(r, { why: 'The server does not know this request. Reload the page and try again.' }, 404); return; }
    let m;
    try { m = await bodyOf(q); } catch { if (r.socket && !r.socket.destroyed) answer(r, { why: 'The server did not understand this. Reload the page and try again.' }, 400); return; }
    if (a.why && !['make', 'enter', 'out'].includes(what)) { answer(r, { why: a.why }, 401); return; }
    await DO[what](q, r, m, a.account);
  }
  const web = http.createServer(async (q, r) => {
    const path = q.url.split('?')[0], ask = /^\/dir(?:\/(\w*))?$/.exec(path);
    try {
      if (ask) { await talk(q, r, ask[1] || ''); return; }
      const p = path === '/' ? '/index.html' : path;
      if ((q.method !== 'GET' && q.method !== 'HEAD') || !OPEN.test(p) || p.includes('..')) { r.writeHead(404); r.end('not found'); return; }
      const b = await readFile(join(ROOT, normalize(p))).catch(() => null);
      if (!b) { r.writeHead(404); r.end('not found'); return; }
      r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }); r.end(b);
    } catch (e) { log(`${path}: ${e.stack}`); if (!r.headersSent) answer(r, { why: 'Something went wrong on the server. Try again in a moment.' }, 500); }
  });
  const port = await listen(web, o.port ?? (Number(process.env.PORT) || 8700), o.host).catch(async e => { await unlock(); throw e; });
  const ear = lan ? beacon({ say: () => ({ kind: 'directory', port }), hear: heard, port: o.beacon, log }) : null;
  rounds();
  log(`The directory listens on http://localhost:${port}${lan && lanAddress() ? `, and on this network at http://${lanAddress()}:${port}` : ''}`);
  return {
    port, accounts, near, official, mark, url: `http://localhost:${port}/`, look: () => Promise.all([...official, ...near.values()].map(look)),
    async close() { stopped = true; clearTimeout(timer); tries.close(); asks.close(); if (ear) ear.close(); web.close(); web.closeAllConnections(); await accounts.save(); await unlock(); },
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.on('unhandledRejection', e => console.error('unhandled', e));
  const s = await direct().catch(e => { console.error(e.message); process.exit(1); });
  let going = false;
  for (const g of ['SIGTERM', 'SIGINT']) process.on(g, async () => { if (going) return; going = true; await s.close(); process.exit(0); });
}
