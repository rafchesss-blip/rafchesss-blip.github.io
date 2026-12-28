import * as lib from '../vendor/pdf.min.mjs';
import { countWords } from './stats.js';
const V = new URL('../vendor/', import.meta.url).href;
lib.GlobalWorkerOptions.workerSrc = V + 'pdf.worker.min.mjs';

// ask(falsch) fragt nach dem Passwort; pdf.pw ist das, was am Ende gepasst hat
export function openPdf(data, { pw, ask } = {}) {
  let used = pw;
  const task = lib.getDocument({
    data, password: pw, cMapUrl: V + 'cmaps/', cMapPacked: true, standardFontDataUrl: V + 'standard_fonts/',
    wasmUrl: V + 'wasm/', iccUrl: V + 'iccs/', enableXfa: false
  });
  if (ask) task.onPassword = async (update, reason) => {
    used = await ask(reason === lib.PasswordResponses.INCORRECT_PASSWORD);
    if (used) update(used); else task.destroy();
  };
  return task.promise.then(pdf => { pdf.pw = used; pdf.shut = () => task.destroy().catch(() => {}); return pdf; });
}
export async function pageText(pdf, p) {
  const page = await pdf.getPage(p);
  const c = await page.getTextContent();
  return c.items.map(i => (i.str ?? '') + (i.hasEOL ? '\n' : '')).join('');
}
// Zählt fehlende Seiten im Hintergrund nach. stop() bricht ab.
// Bewusst langsam und mit Pausen (busy), damit nichts ruckelt.
export async function countBook(book, pdf, stop, save, busy = () => false) {
  book.words ??= [];
  while (book.words.length < book.pages) {
    if (stop()) return;
    if (busy()) { await new Promise(r => setTimeout(r, 250)); continue; }
    let n = 0;
    try { n = countWords(await pageText(pdf, book.words.length + 1)); } catch { /* unlesbare Seite: 0 */ }
    if (stop()) return;
    book.words.push(n);
    if (book.words.length % 40 === 0) await save();
    await new Promise(r => setTimeout(r, 25));
  }
  await save();
}
export function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
// iPadOS gibt Canvas-Speicher erst frei, wenn die Größe 0 ist
export function freeCanvas(c) { if (c) c.width = c.height = 0; }

export async function renderPage(pdf, p, W, H, onTask) {
  const page = await pdf.getPage(p);
  const v = page.getViewport({ scale: 1 }), s = Math.min(W / v.width, H / v.height);
  const canvas = makeCanvas(W, H);
  const task = page.render({
    canvas, background: '#ffffff',
    viewport: page.getViewport({ scale: s, offsetX: (W - v.width * s) / 2, offsetY: (H - v.height * s) / 2 })
  });
  onTask?.(task);
  try { await task.promise; } catch (e) { freeCanvas(canvas); throw e; }
  return canvas;
}
