// Speicher im Browser (IndexedDB). Clips verlassen das Gerät nie.
let offen;
const db = () => offen ??= new Promise((ok, nein) => {
  const r = indexedDB.open('jahresfilm', 1);
  r.onupgradeneeded = () => { for (const s of ['clips', 'bilder', 'meta']) r.result.createObjectStore(s); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { offen = null; nein(r.error); };
});
async function tx(laeden, art, tu) {
  const d = await db();
  return new Promise((ok, nein) => {
    const t = d.transaction(laeden, art), r = tu(t);
    t.oncomplete = () => ok(r?.result);
    t.onerror = t.onabort = () => nein(t.error || new Error('Speichern abgebrochen'));
  });
}
export const holeMeta = k => tx(['meta'], 'readonly', t => t.objectStore('meta').get(k));
export const setzeMeta = (k, w) => tx(['meta'], 'readwrite', t => t.objectStore('meta').put(w, k));
export const holeClip = tag => tx(['clips'], 'readonly', t => t.objectStore('clips').get(tag));
// Clip und Vorschaubild zusammen, damit nie nur eins von beiden da ist
export const setzeClip = (tag, blob, bild) => tx(['clips', 'bilder'], 'readwrite', t => {
  t.objectStore('clips').put(blob, tag);
  t.objectStore('bilder').put({ bild, gross: blob.size, art: blob.type }, tag);
});
export const loescheClip = tag => tx(['clips', 'bilder'], 'readwrite', t => {
  t.objectStore('clips').delete(tag); t.objectStore('bilder').delete(tag);
});
export async function alleBilder() {
  const m = new Map();
  await tx(['bilder'], 'readonly', t => {
    t.objectStore('bilder').openCursor().onsuccess = e => {
      const c = e.target.result; if (c) { m.set(c.key, c.value); c.continue(); }
    };
  });
  return m;
}
export const leeren = () => tx(['clips', 'bilder', 'meta'], 'readwrite', t => { for (const s of ['clips', 'bilder', 'meta']) t.objectStore(s).clear(); });
