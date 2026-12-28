// Speicher auf dem Gerät (IndexedDB). Nichts wird hochgeladen.
let dbp;
function db() {
  return dbp ??= new Promise((ok, no) => {
    const r = indexedDB.open('leseregal', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('books', { keyPath: 'id' });
      d.createObjectStore('files');
      d.createObjectStore('ink');
      d.createObjectStore('turns', { keyPath: 'id', autoIncrement: true });
      d.createObjectStore('kv');
    };
    r.onsuccess = () => {
      // Safari trennt die Verbindung manchmal im Hintergrund: dann neu öffnen.
      r.result.onclose = () => { dbp = null; };
      ok(r.result);
    };
    r.onerror = () => { dbp = null; no(r.error); };
  });
}
async function run(store, mode, fn) {
  let d = await db(), t;
  try { t = d.transaction(store, mode); }
  catch { dbp = null; d = await db(); t = d.transaction(store, mode); }
  return new Promise((ok, no) => {
    const q = fn(t.objectStore(store));
    t.oncomplete = () => ok(q?.result);
    t.onerror = t.onabort = () => no(t.error || q?.error);
  });
}
export const get = (s, k) => run(s, 'readonly', o => o.get(k));
export const all = s => run(s, 'readonly', o => o.getAll());
export const put = (s, v, k) => run(s, 'readwrite', o => k === undefined ? o.put(v) : o.put(v, k));
export const del = (s, k) => run(s, 'readwrite', o => o.delete(k));
const inkRange = id => IDBKeyRange.bound(id + ':', id + ';', false, true);
export async function inkOf(id) {
  const [keys, vals] = await Promise.all([
    run('ink', 'readonly', o => o.getAllKeys(inkRange(id))),
    run('ink', 'readonly', o => o.getAll(inkRange(id)))]);
  return new Map(keys.map((k, i) => [+k.slice(id.length + 1), vals[i]]));
}
export async function removeBook(id) {
  await del('books', id); await del('files', id);
  await run('ink', 'readwrite', o => o.delete(inkRange(id)));
}
