import * as db from './db.js';
import { dayKey, sum } from './stats.js';
import { toast } from './ui.js';
import { T } from './sprache.js';

export const app = {
  books: new Map(), turns: [],
  set: { goal: { type: 'pages', n: 20 }, theme: 'light', double: true, anim: true, pen: false,
    ink: { tool: 'pen', color: '#1c2326', marker: '#f4c21f', w: 1 } }
};
export async function load() {
  const [books, turns, set] = await Promise.all([db.all('books'), db.all('turns'), db.get('kv', 'set')]);
  for (const b of books) app.books.set(b.id, b);
  app.turns = turns;
  Object.assign(app.set, set);
}
let warned = false;
const guard = p => p.catch(e => {
  console.error(e);
  if (!warned) { warned = true; toast(T('Speichern hat nicht geklappt. Prüfe, ob auf dem Gerät noch Platz frei ist.', 'Saving did not work. Check that there is free space on the device.'), 6000); }
});
export const saveBook = b => app.books.has(b.id) ? guard(db.put('books', b)) : Promise.resolve();
export const saveSet = () => guard(db.put('kv', app.set, 'set'));
export const saveInk = (id, p, strokes) => guard(strokes.length ? db.put('ink', strokes, id + ':' + p) : db.del('ink', id + ':' + p));

// Fortschritt des Tagesziels
export function today() {
  const s = sum(app.turns.filter(t => t.day === dayKey())), g = app.set.goal;
  const have = g.type === 'minutes' ? Math.floor(s.ms / 60000) : s.pages;
  return { ...s, have, goal: g.type === 'none' ? 0 : g.n, unit: (g.type === 'minutes' ? T('Minute', 'minute') : T('Seite', 'page')) + (g.n === 1 ? '' : T('n', 's')) };
}
export function addTurn(t) {
  const before = today();
  app.turns.push(t);
  guard(db.put('turns', t));
  const now = today();
  if (now.goal && before.have < now.goal && now.have >= now.goal)
    toast(T(`Tagesziel geschafft: ${now.goal} ${now.unit}!`, `Daily goal reached: ${now.goal} ${now.unit}!`), 5000);
}
