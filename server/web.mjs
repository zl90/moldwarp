// What the directory and the game servers share: small answers, limits for each visitor, and a lock on the data folder.
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const CORS = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
export function answer(r, o, code = 200) { r.writeHead(code, { 'content-type': 'application/json', ...CORS }); r.end(JSON.stringify(o)); }
export const ipOf = q => (process.env.PROXY && String(q.headers['x-forwarded-for'] || '').split(',').pop().trim()) || q.socket.remoteAddress;
// Counts what each visitor does in a minute.
export class Counter {
  constructor(most) { this.most = most; this.n = new Map(); this.t = setInterval(() => this.n.clear(), 60000); this.t.unref(); }
  over(k) { const n = (this.n.get(k) || 0) + 1; this.n.set(k, n); return n > this.most; }
  close() { clearInterval(this.t); }
}
// Reads JSON of another machine, but never more than a little of it.
export async function fetchJson(url, ms = 3000, most = 8192) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), redirect: 'error' });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  const l = [];
  let n = 0;
  for await (const b of r.body) { n += b.length; if (n > most) throw new Error(`${url} says too much`); l.push(b); }
  return JSON.parse(Buffer.concat(l));
}
// Two processes on one folder would overwrite the files of each other.
export async function lock(path) {
  const f = join(path, 'lock'), old = Number(await readFile(f, 'utf8').catch(() => 0));
  if (old && old !== process.pid) {
    let lives = true;
    try { process.kill(old, 0); } catch (e) { lives = e.code === 'EPERM'; }
    if (lives) throw new Error(`Another Moldwarp process (${old}) uses the folder ${path}. Set DATA to another folder, or stop that process. If it is not Moldwarp, delete ${f}.`);
  }
  await writeFile(f, String(process.pid));
  return () => rm(f, { force: true });
}
// Opens the port that was asked for. Without a wish, it takes the first free one from a number on.
export async function listen(web, port, host, from) {
  const at = p => new Promise((ok, no) => { web.once('error', no); web.listen(p, host, () => { web.off('error', no); ok(); }); });
  if (port !== undefined) { await at(port); return web.address().port; }
  for (let p = from; ; p++) try { await at(p); return p; } catch (e) { if (e.code !== 'EADDRINUSE' || p > from + 50) throw e; }
}
