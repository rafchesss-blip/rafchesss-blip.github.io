// Macht die App offline nutzbar. Bei jeder Änderung die Nummer in CACHE erhöhen, sonst kommt sie nicht an.
// Die Clips liegen in IndexedDB, nicht hier.
const CACHE = 'jahresfilm-3';
const APP = ['./', 'style.css', 'manifest.webmanifest', 'manifest.en.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'vendor/mediabunny.min.mjs',
  ...['app', 'sprache', 'db', 'tage', 'film', 'schreiber', 'zip'].map(n => `js/${n}.js`)];
self.addEventListener('install', e => e.waitUntil((async () => {
  await (await caches.open(CACHE)).addAll(APP.map(u => new Request(u, { cache: 'reload' })));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  // Nur eigene alte Caches löschen: auf derselben Adresse liegen auch andere Projekte
  for (const k of await caches.keys()) if (k.startsWith('jahresfilm-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
