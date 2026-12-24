// Persistence: IndexedDB for worlds and saves, gzip+JSON for export files.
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
export const listSaves = async () => ((await get('index').catch(() => null)) || []).sort((a, b) => b.t - a.t);
export async function putSave(id, meta, state) {
  await set(`save:${id}`, state);
  const L = (await listSaves()).filter(q => q.id !== id);
  await set('index', [{ id, t: Date.now(), ...meta }, ...L]);
}
export async function dropSave(id) {
  await del(`save:${id}`);
  await set('index', (await listSaves()).filter(q => q.id !== id));
}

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
export const encode = o => JSON.stringify(o, pack);
export const decode = s => JSON.parse(s, unpack);
export async function toFile(state) {
  const s = new Blob([encode(state)]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(s).blob();
}
export async function fromFile(f) {
  const o = decode(await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).text());
  if (!o || !o.tile || !o.world) throw new Error('This is not a Moldwarp save.');
  if (o.v !== 2) throw new Error('This save is from an older version of the game.');
  return o;
}
