// Everything lives on this device, in IndexedDB. If that is blocked, it lives in memory and the app says so.
// A PR preview shares its site, and so its storage, with the real app: give each one its own database.
export const preview = globalThis.location?.pathname.match(/\/pr-preview\/(pr-\d+)\//)?.[1] || null;
const NAME = preview ? 'slimelab-' + preview : 'slimelab';
let db = null; export let persistent = true; const mem = { entries: new Map(), kv: new Map() };
const open = () => new Promise((ok, no) => { const r = indexedDB.open(NAME, 1); r.onupgradeneeded = () => { r.result.createObjectStore('entries', { keyPath: 'id' }); r.result.createObjectStore('kv') }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); setTimeout(() => no('slow'), 4000) });
const tx = (s, m, f) => new Promise((ok, no) => { const t = db.transaction(s, m), q = f(t.objectStore(s)); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || new Error('not saved')) });
export async function init() { try { db = await open() } catch { persistent = false } }
export const kvGet = k => db ? tx('kv', 'readonly', s => s.get(k)) : Promise.resolve(mem.kv.get(k));
export const kvSet = (k, v) => db ? tx('kv', 'readwrite', s => s.put(v, k)) : Promise.resolve(void mem.kv.set(k, v));
export const all = () => db ? tx('entries', 'readonly', s => s.getAll()) : Promise.resolve([...mem.entries.values()]);
export const put = e => db ? tx('entries', 'readwrite', s => s.put(e)) : Promise.resolve(void mem.entries.set(e.id, e));
export const del = id => db ? tx('entries', 'readwrite', s => s.delete(id)) : Promise.resolve(void mem.entries.delete(id));
export async function wipe() { if (db) { await tx('entries', 'readwrite', s => s.clear()); await tx('kv', 'readwrite', s => s.clear()) } mem.entries.clear(); mem.kv.clear() }
