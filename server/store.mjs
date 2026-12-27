// Files on disk. Every write goes to a new file first and then takes the place of the old one, so a crash never leaves half a burrow.
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { join } from 'node:path';
import zlib from 'node:zlib';

const gzip = promisify(zlib.gzip), gunzip = promisify(zlib.gunzip);
const safe = k => { if (!/^[a-z0-9_-]{1,60}$/i.test(k)) throw new Error(`bad file name ${k}`); return k; };
export class Folder {
  constructor(path) { this.path = path; this.n = 0; this.queue = new Map(); }
  async ready() { await mkdir(this.path, { recursive: true }); return this; }
  async write(name, data) {
    const to = join(this.path, name), tmp = `${to}.${process.pid}.${++this.n}.tmp`;
    await writeFile(tmp, data, { mode: 0o600 });
    await rename(tmp, to);
  }
  async still() { while (this.queue.size) await Promise.allSettled([...this.queue.values()]); } // until every write is done
  // Writes of one file follow each other, so an old state can never replace a newer one.
  inTurn(key, fn) { const p = (this.queue.get(key) || Promise.resolve()).then(fn, fn); this.queue.set(key, p); p.finally(() => { if (this.queue.get(key) === p) this.queue.delete(key); }).catch(() => {}); return p; }
  save(key, bytes) { const k = safe(key); return this.inTurn(k, async () => this.write(`${k}.gz`, await gzip(bytes, { level: 3 }))); }
  load(key) { const k = safe(key); return this.inTurn(k, async () => { try { return new Uint8Array(await gunzip(await readFile(join(this.path, `${k}.gz`)))); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }); }
  drop(key) { const k = safe(key); return this.inTurn(k, () => rm(join(this.path, `${k}.gz`), { force: true })); }
  read(name) { return readFile(join(this.path, name)); }
  async json(name, or) { try { return JSON.parse(await readFile(join(this.path, name), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return or; throw e; } }
  saveJson(name, o) { const text = JSON.stringify(o); return this.inTurn(name, () => this.write(name, text)); }
}
