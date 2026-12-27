// A wire to a server. It shows the ticket of the player, fetches the world once, and comes back by itself when the connection drops.
import { unpack } from '../realm/pack.js';
import { gunzip } from './link.js';
import { VERSION } from '../version.js';

export function urlOf(address) {
  let a = String(address || '').trim().replace(/\/+$/, '');
  if (!a) return '';
  if (!/^\w+:\/\//.test(a)) a = `${/^(localhost|127\.|\[|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a) ? 'ws' : 'wss'}://${a}`;
  a = a.replace(/^http/, 'ws');
  return a.endsWith('/play') ? a : `${a}/play`;
}
function parse(buf) {
  const n = new DataView(buf).getUint32(0, true), head = new TextDecoder().decode(new Uint8Array(buf, 4, n));
  return [JSON.parse(head), new Uint8Array(buf, 4 + n)];
}
// The realm speaks at least once a second. A phone that changes from one network to another often gets no word that the old
// line is dead, so silence must be enough. A whole map takes longer on a slow line, and nothing is heard until all of it is here.
const LOOK = 1000, QUIET = 10, LARGE = 30, FETCH = new Set(['join', 'enter', 'watch', 'sync']);
// cache: { get(key), set(key, bytes) } keeps worlds between visits.
export class Wire {
  constructor(url, cache) { this.url = url; this.cache = cache; this.ws = null; this.link = null; this.token = ''; this.realm = ''; this.shut = false; this.tries = 0; this.on = {}; this.key = ''; this.quiet = 0; this.large = false; this.slow = 1; this.clock = 0; this.soon = 0; this.ready = false; }
  emit(k, ...a) { if (this.on[k]) this.on[k](...a); }
  // who: { ticket } from the directory, or { token }, the pass that this server gave for a ticket
  sign(who) {
    this.signing = true; this.ready = false;
    return new Promise(ok => {
      const done = r => { if (this.ws === ws || !this.ws) this.signing = false; ok(r); };
      let ws;
      try { ws = new WebSocket(this.url); } catch { this.signing = false; ok({ why: 'This is not a server address. Check it and try again.' }); return; }
      if (this.ws && this.ws !== ws) this.hang(this.ws);
      this.ws = ws; this.quiet = 0; ws.binaryType = 'arraybuffer';
      const late = setTimeout(() => { done({ why: 'The server did not answer. Try again.' }); if (this.ws !== ws) return; this.hang(ws); this.lost(); }, 12000);
      ws.onopen = () => ws.send(JSON.stringify({ k: 'hi', v: VERSION, ...who }));
      ws.onmessage = e => {
        this.quiet = 0;
        if (typeof e.data !== 'string') { this.large = false; this.slow = 1; this.take(...parse(e.data)); return; }
        const m = JSON.parse(e.data);
        if (m.k === 'auth') { clearTimeout(late); if (m.token) this.token = m.token; else if (!m.why && who.token) this.token = who.token; if (!m.why) this.tries = 0; done(m); return; }
        if (m.k === 're' && m.why) this.large = false;
        this.take(m);
      };
      ws.onclose = () => { clearTimeout(late); done({ why: 'Cannot reach the server. Check your connection and try again.' }); if (this.ws === ws) this.lost(); };
      ws.onerror = () => {};
    });
  }
  hang(ws) { // a dead line can take a minute to close, so nobody listens to it any more
    ws.onopen = ws.onmessage = ws.onclose = null;
    if (this.ws === ws) this.ws = null;
    ws.close();
  }
  watch() { // counted in looks and not in time, because a page that slept hears nothing until it wakes
    if (!this.ws || this.ws.readyState !== 1 || this.signing) { this.quiet = 0; return; }
    if (++this.quiet > (this.large ? LARGE * this.slow : QUIET)) { if (this.large && this.slow < 8) this.slow *= 2; this.hang(this.ws); this.lost(); }
  }
  nudge() { // the page came back into sight, or the phone found a network
    if (this.shut || !this.soon) return;
    clearTimeout(this.soon); this.tries = 0; this.again();
  }
  async join(realm, link) {
    this.realm = realm; this.link = link; link.wire = this; this.quiet = 0;
    if (!this.clock) this.clock = setInterval(() => this.watch(), LOOK);
    const have = this.cache ? await this.cache.get(`realm-${realm}`).catch(() => null) : null;
    this.kept = have || null;
    this.ready = true;
    this.send({ k: 'join', realm, have: have ? have.key : '', as: link.helping ? link.side : 0 });
  }
  take(m, bytes) {
    const link = this.link;
    if (!link) return;
    if (m.k !== 'world') { link.hear(m, bytes); return; }
    link.work = link.work.then(async () => {
      if (link.world && this.key === m.key) return;
      if (link.world) { link.emit('anew', { why: '', back: 0 }); return; } // the server got a new world while the line was down
      const raw = m.have ? this.kept.bytes : await gunzip(bytes);
      link.setWorld(unpack(raw)); this.key = m.key; this.kept = null;
      if (!m.have && this.cache) await this.cache.set(`realm-${m.realm}`, { key: m.key, bytes: raw }).catch(() => {});
    }).catch(e => link.emit('fault', e));
  }
  send(m) { // before the join, the server hears nothing else and gives no answer
    if (this.ws && this.ws.readyState === 1 && this.ready) { if (FETCH.has(m.k)) this.large = true; this.ws.send(JSON.stringify(m)); return; }
    const l = this.link, f = m.q && l ? l.waits.get(m.q) : null;
    if (!m.q || !l) return;
    l.waits.delete(m.q); l.calls.delete(m.q); l.given.delete(m.q);
    if (f) f({ why: 'You are offline. Wait until you are connected again.' });
  }
  lost() {
    if (this.shut || !this.link || !this.token) return;
    this.large = false;
    this.emit('lost', this.link.cut());
    clearTimeout(this.soon);
    this.soon = setTimeout(() => this.again(), Math.min(15000, 800 * 1.7 ** this.tries++));
  }
  async again() {
    this.soon = 0;
    if (this.shut) return;
    let r = await this.sign({ token: this.token });
    if (r.why && /sign in/.test(r.why) && this.renew) { // the pass is too old, so the directory must write a new ticket
      const t = await this.renew();
      if (this.shut) return;
      if (t.why && t.code !== 401) { if (this.ws) this.hang(this.ws); this.lost(); return; }
      r = t.why ? t : await this.sign({ ticket: t.ticket });
    }
    if (r.why) { if (r.full || /sign in|version/.test(r.why)) { this.shut = true; this.emit('refused', r.why); } return; }
    this.emit('back');
    await this.join(this.realm, this.link);
  }
  close() { this.shut = true; clearInterval(this.clock); clearTimeout(this.soon); if (this.ws) { if (this.ws.readyState === 1) this.ws.send('{"k":"bye"}'); this.ws.close(); } }
}
