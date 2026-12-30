// Deutsch oder Englisch: eigene Wahl, sonst die Wahl auf den Projektseiten, sonst die Systemsprache.
// Jeder Text steht als T('deutsch', 'english') dort, wo er gebraucht wird. Umschalten lädt die Seite neu.
const lies = k => { try { return localStorage.getItem(k); } catch { return null; } };
const system = navigator.language || 'de';
export const SPRACHE = (lies('jahresfilm-sprache') || lies('seite-sprache') || system).startsWith('de') ? 'de' : 'en';
export const T = (de, en) => SPRACHE === 'de' ? de : en;
export const LOKAL = T('de-DE', system.startsWith('en') ? system : 'en-GB');
export function setzeSprache(s) { localStorage.setItem('jahresfilm-sprache', s); location.reload(); }

document.documentElement.lang = SPRACHE;
if (SPRACHE === 'en') {
  document.querySelector('meta[name=description]').content = 'Record 3 seconds every day and turn them into a film.';
  document.querySelector('link[rel=manifest]').href = 'manifest.en.webmanifest';
  document.getElementById('kamera').setAttribute('aria-label', 'Camera');
}
