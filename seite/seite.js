// Deutsch/Englisch: ?lang=en, sonst die letzte Wahl, sonst die Browsersprache
(() => {
  const lies = () => { try { return localStorage.getItem('seite-sprache'); } catch { return null; } };
  const setze = s => {
    document.documentElement.lang = s;
    const t = document.querySelector('meta[name="title-' + s + '"]');
    if (t) document.title = t.content;
    document.querySelectorAll('header button[data-l]').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === s));
  };
  const wunsch = new URLSearchParams(location.search).get('lang') || lies() || navigator.language || 'de';
  setze(wunsch.startsWith('de') ? 'de' : 'en');
  document.querySelectorAll('header button[data-l]').forEach(b => b.addEventListener('click', () => {
    setze(b.dataset.l);
    try { localStorage.setItem('seite-sprache', b.dataset.l); } catch {}
  }));
})();
