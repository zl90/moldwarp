// Persistence: IndexedDB for saves, gzip+JSON for export files.
import { RUNTIME, initRuntime } from './core.js';
import { HOOKS, hook } from './sim.js';
const open = () => new Promise((ok, no) => { const r = indexedDB.open('moldwarp', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function kv(mode, fn) { const db = await open(); return new Promise((ok, no) => { const t = db.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => { db.close(); ok(q.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; }); }
export const get = k => kv('readonly', s => s.get(k)), set = (k, v) => kv('readwrite', s => s.put(v, k)), del = k => kv('readwrite', s => s.delete(k));
const SKIP = new Set([...RUNTIME, ...HOOKS, 'foes', 'wantSave', 'paused']);
export function strip(G) { const o = {}; for (const k in G) if (!SKIP.has(k) && typeof G[k] !== 'function') o[k] = G[k]; return o; }
export function revive(o) { const G = o; hook(G); initRuntime(G); G.foes = []; return G; }
const TA = { Uint8Array, Int32Array, Float32Array, Int16Array };
const b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
export const encode = o => JSON.stringify(o, (k, v) => v instanceof Map ? { $m: [...v] } : v instanceof Set ? { $s: [...v] } : ArrayBuffer.isView(v) ? { $t: v.constructor.name, d: b64(v) } : v);
export const decode = s => JSON.parse(s, (k, v) => { if (v && typeof v === 'object') { if (v.$m) return new Map(v.$m); if (v.$s) return new Set(v.$s); if (v.$t && TA[v.$t]) { const b = Uint8Array.from(atob(v.d), c => c.charCodeAt(0)); return new TA[v.$t](b.buffer); } } return v; });
export async function toFile(G) { const s = new Blob([encode(strip(G))]).stream().pipeThrough(new CompressionStream('gzip')); return new Response(s).blob(); }
export async function fromFile(f) { const o = decode(await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).text()); if (!o || o.v !== 1 || !o.tile || !o.world) throw new Error('Not a Moldwarp save'); return o; }
