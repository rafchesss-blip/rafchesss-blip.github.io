import { LOKAL } from './sprache.js';
// Tage sind Texte wie '2027-01-31'. Gerechnet wird in UTC, damit die Zeitumstellung nichts verschiebt.
const MS = 864e5;
const zahl = t => Date.parse(t + 'T00:00:00Z') / MS;
export const plus = (t, n) => new Date((zahl(t) + n) * MS).toISOString().slice(0, 10);
export const abstand = (a, b) => zahl(b) - zahl(a);
export const heute = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
export const nummer = (p, t) => abstand(p.start, t) + 1;
export const gesamt = p => abstand(p.start, p.ende) + 1;
export const schreibe = (t, o) => new Intl.DateTimeFormat(LOKAL, { ...o, timeZone: 'UTC' }).format(new Date(t + 'T00:00:00Z'));
export const lang = t => schreibe(t, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const mittel = t => schreibe(t, { day: 'numeric', month: 'long', year: 'numeric' });
// Gleicher Tag ein Jahr später, minus 1: ergibt immer ein volles Jahr (auch mit Schaltjahr)
export const jahresende = t => { const [j, m, d] = t.split('-'); return plus(new Date(Date.UTC(+j + 1, m - 1, +d)).toISOString().slice(0, 10), -1); };
