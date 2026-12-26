// What this device keeps between visits, in IndexedDB. The offline game uses the same database for its saves, so never clear it.
const DB = 'moldwarp2';
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function kv(mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction('kv', mode), q = fn(t.objectStore('kv'));
    t.oncomplete = () => { db.close(); ok(q.result); };
    t.onerror = t.onabort = () => { db.close(); no(t.error); };
  });
}
export const get = k => kv('readonly', s => s.get(k));
export const set = (k, v) => kv('readwrite', s => s.put(v, k));
export const del = k => kv('readwrite', s => s.delete(k));

const TYPED = { Uint8Array, Int32Array, Float32Array, Int16Array, Uint32Array, Uint16Array };
const b64 = a => {
  const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s);
};
function pack(k, v) {
  if (v instanceof Map) return { $m: [...v] };
  if (v instanceof Set) return { $s: [...v] };
  if (ArrayBuffer.isView(v)) return { $t: v.constructor.name, d: b64(v) };
  return v;
}
function unpack(k, v) {
  if (!v || typeof v !== 'object') return v;
  if (v.$m) return new Map(v.$m);
  if (v.$s) return new Set(v.$s);
  if (v.$t && TYPED[v.$t]) return new TYPED[v.$t](Uint8Array.from(atob(v.d), c => c.charCodeAt(0)).buffer);
  return v;
}
// A whole game as text. The tests use it to look for things that no save could hold.
export const encode = o => JSON.stringify(o, pack);
export const decode = s => JSON.parse(s, unpack);
