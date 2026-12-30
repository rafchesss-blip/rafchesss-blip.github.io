// Deutsch oder Englisch: eigene Wahl, sonst die Wahl auf den Projektseiten, sonst die Systemsprache.
// Jeder Text steht als T('deutsch', 'english') dort, wo er gebraucht wird. Umschalten lädt die Seite neu.
const lies = k => { try { return localStorage.getItem(k); } catch { return null; } };
const system = navigator.language || 'de';
export const SPRACHE = (lies('leseregal-sprache') || lies('seite-sprache') || system).startsWith('de') ? 'de' : 'en';
export const T = (de, en) => SPRACHE === 'de' ? de : en;
export const LOKAL = T('de-DE', system.startsWith('en') ? system : 'en-GB');
// Umschalter für Dialoge
export const sprachwahl = () => `<h3>${T('Sprache', 'Language')}</h3><div class="seg">${[['de', 'Deutsch'], ['en', 'English']].map(([k, n]) =>
  `<button type="button" data-lang="${k}" lang="${k}" aria-pressed="${k === SPRACHE}">${n}</button>`).join('')}</div>`;
document.addEventListener('click', e => {
  const s = e.target.closest?.('[data-lang]')?.dataset.lang;
  if (s && s !== SPRACHE) { localStorage.setItem('leseregal-sprache', s); location.reload(); }
});

document.documentElement.lang = SPRACHE;
if (SPRACHE === 'en') {
  document.querySelector('meta[name=description]').content = 'Read PDF books, with reading goals and statistics.';
  document.querySelector('link[rel=manifest]').href = 'manifest.en.webmanifest';
  for (const [id, t] of [['today', 'Change daily goal'], ['shelf', 'Your books'], ['reader', 'Read book'], ['grid', 'All pages'], ['stats', 'Statistics']])
    document.getElementById(id).setAttribute('aria-label', t);
}
