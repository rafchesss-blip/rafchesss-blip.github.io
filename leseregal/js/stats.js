// Auswertung: nur aus "Wörter auf der Seite" und "Zeit bis zum Umblättern".
import { T } from './sprache.js';
export const dayKey = (d = new Date()) =>
  d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

export function countWords(text) {
  return (text.replace(/[-\xad]\s*\n\s*(?=\p{Ll})/gu, '')
    .match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || []).length;
}

// Unter 40 Wörtern (Bilder, Kapitelseiten, Scans) sagt die Zeit nichts über das Lesetempo.
const MIN_WORDS = 40, MAX_WPM = 900, MIN_WPM = 50;
export function judge(words, ms) {
  const enough = words >= MIN_WORDS;
  if (enough ? words / (ms / 60000) > MAX_WPM : ms < 1500) return { read: false };
  const cap = Math.max(120000, words / MIN_WPM * 60000);  // iPad lag nur herum
  return { read: true, ms: Math.min(ms, cap), speed: enough && ms <= cap };
}

export function wpm(turns) {
  let w = 0, ms = 0;
  for (const t of turns) if (t.speed) { w += t.words; ms += t.ms; }
  return ms ? w / (ms / 60000) : 0;
}
export function sum(turns) {
  const s = { pages: 0, words: 0, ms: 0 };
  for (const t of turns) { s.pages += t.pages; s.words += t.words; s.ms += t.ms; }
  return s;
}
export function byDay(turns) {
  const m = new Map();
  for (const t of turns) { if (!m.has(t.day)) m.set(t.day, []); m.get(t.day).push(t); }
  return m;
}
export function streak(turns, now = new Date()) {
  const days = new Set(turns.map(t => t.day));
  let d = days.has(dayKey(now)) ? now : addDays(now, -1), n = 0;
  while (days.has(dayKey(d))) { n++; d = addDays(d, -1); }
  return n;
}
export function percent(b) {
  if (b.finished) return 100;
  return Math.min(99, Math.floor((b.page - 1) / b.pages * 100));
}
// Restzeit in ms aus den noch offenen Wörtern und dem eigenen Tempo
export function timeLeft(b, turns) {
  if (b.finished || !b.words || b.words.length < b.pages) return null;
  const left = b.words.slice(b.page - 1).reduce((a, n) => a + n, 0);
  if (!left) return null;
  const own = turns.filter(t => t.book === b.id && t.speed);
  const v = wpm(own.length >= 5 ? own.slice(-60) : turns.slice(-200)) || 200;
  return left / v * 60000;
}
export function duration(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return ms > 0 ? T('unter 1 Min.', 'under 1 min') : T('0 Min.', '0 min');
  if (m < 60) return m + T(' Min.', ' min');
  return Math.floor(m / 60) + T(' Std.', ' h') + (m % 60 ? ' ' + (m % 60) + T(' Min.', ' min') : '');
}
// Buchziel: Seiten pro Tag, gerechnet ab dem Stand von heute früh.
// Geschafft sind nur wirklich gelesene Seiten, übersprungene zählen nicht.
export function bookGoal(b, turns, now = new Date()) {
  if (!b.due) return null;
  const today = dayKey(now), start = b.dayStart?.day === today ? b.dayStart.page : b.page;
  const [y, m, d] = b.due.split('-').map(Number);
  const days = Math.round((new Date(y, m - 1, d) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5) + 1;
  if (days < 1) return { over: true };
  const perDay = Math.ceil((b.pages - start + 1) / days);
  return { days, perDay, done: sum(turns.filter(t => t.book === b.id && t.day === today)).pages };
}
