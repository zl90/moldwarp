// The page and the directory: who the player is, which servers there are, and a ticket for one of them.
import { VERSION } from '../version.js';

// The address of the official directory, for a page that no directory serves, such as the one on GitHub Pages.
// Leave it empty until the service has a home. The page then says so, and offers the offline game.
export const OFFICIAL = '';

export function baseOf(address) { // http://… or https://…, with a slash at the end
  let a = String(address || '').trim();
  if (!a) return '';
  if (!/^\w+:\/\//.test(a)) a = `${/^(localhost|127\.|\[|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a) ? 'http' : 'https'}://${a}`;
  try { const u = new URL(a); return /^https?:$/.test(u.protocol) ? `${u.origin}${u.pathname.replace(/\/*$/, '/')}` : ''; } catch { return ''; }
}
// A server may be listed as :8787 or /s/war. Both mean the machine of the directory.
export function placeOf(address, base) {
  const u = new URL(base);
  if (address[0] === ':') return `${u.protocol}//${u.hostname}${address}`;
  return address[0] === '/' ? `${u.origin}${address}` : address;
}
export class Directory {
  constructor(base, token = '') { this.base = base; this.token = token; this.name = ''; this.about = null; }
  async ask(what, body) {
    const get = body === undefined, h = {};
    if (this.token) h.authorization = `Bearer ${this.token}`;
    if (!get) h['content-type'] = 'application/json';
    try {
      const r = await fetch(`${this.base}dir${what ? `/${what}` : ''}`, { method: get ? 'GET' : 'POST', headers: h, body: get ? undefined : JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(10000) });
      const o = await r.json();
      return r.ok || o.why ? { ...o, code: r.status } : { why: 'Something went wrong. Reload the page and try again.', code: r.status };
    } catch { return { why: 'Cannot reach the game server. Check your connection and try again.', code: 0 }; }
  }
  // Is there a directory at this address?
  async find() { const r = await this.ask(''); if (r.moldwarp !== 1 || r.kind !== 'directory') return false; this.about = r; return true; }
  get stale() { return !!this.about && this.about.version !== VERSION; }
  async sign(name, pass, make) { const r = await this.ask(make ? 'make' : 'enter', { name, pass }); if (!r.why) { this.token = r.token; this.name = r.name; } return r; }
  servers() { return this.ask('servers'); }
  ticket(server) { return this.ask('ticket', { server }); }
  home(server, n) { return this.ask('home', { server, n }); }
  async out() { const r = await this.ask('out', {}); this.token = ''; return r; }
}
// How long a server takes to answer this very device, in milliseconds. Below zero, it cannot be reached from here.
export async function pingOf(place) {
  const t = performance.now();
  try { const r = await fetch(`${place}/status`, { cache: 'no-store', signal: AbortSignal.timeout(4000) }); await r.text(); return r.ok ? Math.round(performance.now() - t) : -1; } catch { return -1; }
}
