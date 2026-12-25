// A wire to a server. It signs the player in, fetches the world once, and comes back by itself when the connection drops.
import { unpack } from '../realm/pack.js';
import { gunzip } from './link.js';
import { VERSION } from '../version.js';

export function urlOf(address) {
  let a = String(address || '').trim().replace(/\/+$/, '');
  if (!a) return '';
  if (!/^\w+:\/\//.test(a)) a = `${/^(localhost|127\.|\[|10\.|192\.168\.)/.test(a) ? 'ws' : 'wss'}://${a}`;
  a = a.replace(/^http/, 'ws');
  return a.endsWith('/play') ? a : `${a}/play`;
}
function parse(buf) {
  const n = new DataView(buf).getUint32(0, true), head = new TextDecoder().decode(new Uint8Array(buf, 4, n));
  return [JSON.parse(head), new Uint8Array(buf, 4 + n)];
}
// cache: { get(key), set(key, bytes) } keeps worlds between visits.
export class Wire {
  constructor(url, cache) { this.url = url; this.cache = cache; this.ws = null; this.link = null; this.token = ''; this.realm = ''; this.shut = false; this.tries = 0; this.on = {}; this.key = ''; }
  emit(k, ...a) { if (this.on[k]) this.on[k](...a); }
  // who: { token } or { name, pass, make }
  sign(who) {
    return new Promise(done => {
      let ws;
      try { ws = new WebSocket(this.url); } catch { done({ why: 'That is not the address of a server.' }); return; }
      if (this.ws && this.ws !== ws) { this.ws.onclose = null; this.ws.close(); }
      this.ws = ws; ws.binaryType = 'arraybuffer';
      const late = setTimeout(() => { done({ why: 'The server did not answer.' }); ws.close(); }, 12000);
      ws.onopen = () => ws.send(JSON.stringify({ k: 'hi', v: VERSION, ...who }));
      ws.onmessage = e => {
        if (typeof e.data !== 'string') { this.take(...parse(e.data)); return; }
        const m = JSON.parse(e.data);
        if (m.k === 'auth') { clearTimeout(late); if (m.token) this.token = m.token; else if (!m.why && who.token) this.token = who.token; if (!m.why) this.tries = 0; done(m); return; }
        this.take(m);
      };
      ws.onclose = () => { clearTimeout(late); done({ why: 'The server cannot be reached.' }); if (this.ws === ws) this.lost(); };
      ws.onerror = () => {};
    });
  }
  async join(realm, link) {
    this.realm = realm; this.link = link; link.wire = this;
    const have = this.cache ? await this.cache.get(`realm-${realm}`).catch(() => null) : null;
    this.kept = have || null;
    this.send({ k: 'join', realm, have: have ? have.key : '' });
  }
  take(m, bytes) {
    const link = this.link;
    if (!link) return;
    if (m.k !== 'world') { link.hear(m, bytes); return; }
    link.work = link.work.then(async () => {
      if (link.world && this.key === m.key) return;
      const raw = m.have ? this.kept.bytes : await gunzip(bytes);
      link.setWorld(unpack(raw)); this.key = m.key; this.kept = null;
      if (!m.have && this.cache) await this.cache.set(`realm-${m.realm}`, { key: m.key, bytes: raw }).catch(() => {});
    }).catch(e => link.emit('fault', e));
  }
  send(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); else if (m.q && this.link) { const l = this.link, f = l.waits.get(m.q); l.waits.delete(m.q); l.calls.delete(m.q); if (f) f({ why: 'There is no connection to the server.' }); } }
  lost() {
    if (this.shut || !this.link || !this.token) return;
    this.emit('lost');
    setTimeout(() => this.again(), Math.min(15000, 800 * 1.7 ** this.tries++));
  }
  async again() {
    if (this.shut) return;
    const r = await this.sign({ token: this.token });
    if (r.why) { if (/sign in|version/.test(r.why)) { this.shut = true; this.emit('refused', r.why); } return; }
    this.emit('back');
    await this.join(this.realm, this.link);
  }
  close() { this.shut = true; if (this.ws) this.ws.close(); }
}
