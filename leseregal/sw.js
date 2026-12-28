// Macht die App offline nutzbar. Bücher liegen in IndexedDB, nicht hier.
const CACHE = 'leseregal-1', VENDOR = 'leseregal-pdfjs-5.7.284';
const APP = ['./', 'style.css', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png',
  ...['app', 'state', 'db', 'ui', 'pdf', 'reader', 'flip', 'ink', 'stats'].map(n => 'js/' + n + '.js')];
const LIB = ['vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs',
  'vendor/iccs/CGATS001Compat-v2-micro.icc',
  'vendor/standard_fonts/FoxitDingbats.pfb',
  'vendor/standard_fonts/FoxitFixedBoldItalic.pfb',
  'vendor/standard_fonts/FoxitFixedBold.pfb',
  'vendor/standard_fonts/FoxitFixedItalic.pfb',
  'vendor/standard_fonts/FoxitFixed.pfb',
  'vendor/standard_fonts/FoxitSerifBoldItalic.pfb',
  'vendor/standard_fonts/FoxitSerifBold.pfb',
  'vendor/standard_fonts/FoxitSerifItalic.pfb',
  'vendor/standard_fonts/FoxitSerif.pfb',
  'vendor/standard_fonts/FoxitSymbol.pfb',
  'vendor/standard_fonts/LiberationSans-BoldItalic.ttf',
  'vendor/standard_fonts/LiberationSans-Bold.ttf',
  'vendor/standard_fonts/LiberationSans-Italic.ttf',
  'vendor/standard_fonts/LiberationSans-Regular.ttf',
  'vendor/wasm/jbig2.wasm',
  'vendor/wasm/openjpeg.wasm',
  'vendor/wasm/qcms_bg.wasm'];

self.addEventListener('install', e => e.waitUntil((async () => {
  const lib = await caches.open(VENDOR);
  for (const u of LIB) if (!await lib.match(u)) await lib.add(u);
  await (await caches.open(CACHE)).addAll(APP.map(u => new Request(u, { cache: 'reload' })));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  // Nur eigene alte Caches löschen: auf derselben Adresse liegen auch andere Projekte
  for (const k of await caches.keys()) if (k.startsWith('leseregal-') && k !== CACHE && k !== VENDOR) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(u.pathname.includes('/vendor/') ? fromVendor(e.request) : fresh(e.request));
});
async function fromVendor(req) {
  const c = await caches.open(VENDOR), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) c.put(req, r.clone());
  return r;
}
// Zuerst das Netz (damit Updates ankommen), nach 3 Sekunden oder offline der Cache
async function fresh(req) {
  const c = await caches.open(CACHE), net = fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(req, r.clone()); return r; });
  net.catch(() => {});
  const old = await c.match(req, { ignoreSearch: true });
  if (!old) return net;
  return Promise.race([net.catch(() => old), new Promise(ok => setTimeout(ok, 3000, old))]);
}
