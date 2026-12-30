import { LOKAL } from './sprache.js';
export const $ = s => document.querySelector(s);
export const nf = n => Math.round(n).toLocaleString(LOKAL);
export const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const P = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  chart: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  grid: '<path d="M4 4h6v7H4zM14 4h6v7h-6zM4 14h6v7H4zM14 14h6v7h-6z"/>',
  pen: '<path d="M4 20l1-4.5L16.5 4 20 7.500 8.500 19z"/>',
  marker: '<path d="M8 13l7-9 5 4-7 9zM8 13l-4 7h5l4-3"/>',
  eraser: '<path d="M8 20l-4.500-4.500L14 5l6 6-9 9zM9 10l6 6M8 20h12"/>',
  view: '<path d="M3 19l5-13 5 13M5 15h6M15 19l3-8 3 8M16 16.500h4"/>',
  mark: '<path d="M7 4h10v16l-5-4-5 4z"/>',
  undo: '<path d="M8 5L4 9l4 4M4 9h10a5.500 5.500 0 010 11h-4"/>',
  redo: '<path d="M16 5l4 4-4 4M20 9H10a5.500 5.500 0 000 11h4"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>'
};
export const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

let tt;
export function toast(msg, ms = 3500) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), ms);
}
// Dialog öffnen; löst mit dem value des Knopfs auf ('' = abgebrochen)
let settle;
const dlg = $('#dlg');
dlg.addEventListener('close', () => { const s = settle; settle = null; s?.(dlg.returnValue); });
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(''); });
// Enter im Textfeld meint den Hauptknopf, nicht den ersten Knopf (Abbrechen oder Löschen)
dlg.addEventListener('keydown', e => {
  const main = e.key === 'Enter' && e.target.matches('input') && dlg.querySelector('.btn.primary');
  if (main) { e.preventDefault(); main.click(); }
});
export function dialog(html, wire) {
  settle?.(''); settle = null;
  if (dlg.open) dlg.close();
  dlg.innerHTML = `<form method="dialog">${html}</form>`;
  dlg.returnValue = '';
  dlg.showModal();
  wire?.(dlg);
  // Das close-Ereignis eines vorher offenen Dialogs kommt verzögert: erst danach zuhören
  return new Promise(ok => setTimeout(() => { settle = ok; if (!dlg.open) { settle = null; ok(dlg.returnValue); } }, 30));
}
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
