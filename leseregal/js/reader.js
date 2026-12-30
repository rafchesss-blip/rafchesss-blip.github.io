import { T, sprachwahl } from './sprache.js';
import * as db from './db.js';
import { $, icon, esc, nf, toast, dialog, calm } from './ui.js';
import { app, saveBook, saveSet, saveInk, addTurn } from './state.js';
import { openPdf, pageText, countBook, renderPage, makeCanvas, freeCanvas } from './pdf.js';
import { judge, countWords, dayKey, timeLeft, duration, wpm, bookGoal } from './stats.js';
import { drawInk, drawStroke, drawTail, hits } from './ink.js';
import { drawLeaf } from './flip.js';
import { createFlipper } from './flipgl.js';

const el = { reader: $('#reader'), stage: $('#stage'), sheet: $('#sheet'), L: $('#slotL'), R: $('#slotR'),
  flip: $('#flip'), menu: $('#menubar'), top: $('#topbar'), bottom: $('#bottombar'), draw: $('#drawbar'), jump: $('#jumpback'),
  zoomreset: $('#zoomreset'), grid: $('#grid') };
const PAPER = { light: '#ffffff', sepia: '#f4e8cd', night: '#15191b' };
let book, pdf, ink, session = 0, onClosed = () => {};
let W, H, dpr, box, double, spread, cache = new Map(), texts = [];
let menu = false, drawing = false, overlay = 0, flip = null, zoom = { s: 1, x: 0, y: 0 }, backTo = null;
export const isOpen = () => !!book;
const wait = ms => new Promise(r => setTimeout(r, ms));
let gl;                                                   // Umblättern auf der Grafikkarte; null: flip.js als Ersatz
let paused = [];                                          // Rendern, das während des Umblätterns ruht
function resume() { const p = paused; paused = []; p.forEach(f => f()); }

/* ---------- Lesezeit ---------- */
// Läuft nur, wenn die Seite wirklich offen vor dir liegt: nicht im Menü, beim Malen oder im Hintergrund.
const clock = {
  ms: 0, at: 0,
  get() { return this.ms + (this.at ? performance.now() - this.at : 0); },
  sync() {
    const on = book && !document.hidden && !menu && !drawing && !overlay;
    if (on && !this.at) this.at = performance.now();
    if (!on && this.at) { this.ms = this.get(); this.at = 0; }
  },
  reset(ms = 0) { this.ms = ms; this.at = 0; this.sync(); }
};
async function wordsOf(b, doc, p) {
  if (b.words?.[p - 1] !== undefined) return b.words[p - 1];
  try { return countWords(await pageText(doc, p)); } catch { return 0; }
}
async function recordTurn(sp, ms) {
  const b = book, pages = [sp.l, sp.r].filter(Boolean);
  let words = 0;
  for (const p of pages) words += await wordsOf(b, pdf, p);
  const j = judge(words, ms);
  if (j.read) addTurn({ book: b.id, t: Date.now(), day: dayKey(), pages: pages.length, words, ms: Math.round(j.ms), speed: j.speed });
  if (j.read && book === b && menu) updateBars();
  return j.read;
}

/* ---------- Seiten ---------- */
const spreadFor = p => {
  if (!double) return { l: null, r: p };
  if (p <= 1) return { l: null, r: 1 };
  const l = p - p % 2;
  return { l, r: l + 1 <= book.pages ? l + 1 : null };
};
const first = s => s.l ?? s.r, last = s => s.r ?? s.l;
const neighbor = dir => {
  const p = dir > 0 ? last(spread) + 1 : first(spread) - 1;
  return p < 1 || p > book.pages ? null : spreadFor(p);
};
const night = () => app.set.theme === 'night';

function layout() {
  W = el.stage.clientWidth; H = el.stage.clientHeight; dpr = Math.min(devicePixelRatio || 1, 2);
  double = app.set.double && W > H;
  const pad = 14, aw = (double ? (W - 2 * pad) / 2 : W - 2 * pad), ah = H - 2 * pad;
  const w = Math.floor(Math.min(aw, ah * book.aspect)), h = Math.floor(w / book.aspect);
  if (!box || box.w !== w || box.h !== h) dropCache();
  box = { w, h, top: Math.round((H - h) / 2), spine: Math.round(double ? W / 2 : (W - w) / 2) };
  for (const s of [el.L, el.R]) Object.assign(s.style, { width: w + 'px', height: h + 'px', top: box.top + 'px' });
  el.L.style.left = box.spine - w + 'px'; el.R.style.left = box.spine + 'px';
  el.reader.classList.toggle('double', double);
  if (gl === undefined) gl = createFlipper(el.flip);
  sizeFlip();
}
// Schafft das Gerät die Animation nicht flüssig, wird nur sie gröber gezeichnet, nicht die Seite
let coarse = 1;
function sizeFlip() {
  const w = Math.round(W * dpr * coarse), h = Math.round(H * dpr * coarse);
  if (el.flip.width !== w || el.flip.height !== h) { el.flip.width = w; el.flip.height = h; }
}
function dropEntry(e) { e.gen++; e.task?.cancel(); gl?.free(e.tex); e.tex = null; freeCanvas(e.base); freeCanvas(e.ink); e.el.remove(); }
function dropCache() { cache.forEach(dropEntry); cache.clear(); }
function entry(p) {
  let e = cache.get(p);
  if (!e) {
    const d = document.createElement('div');
    d.className = 'page';
    e = { p, el: d, base: makeCanvas(1, 1), ink: makeCanvas(1, 1), px: 0, want: 0, gen: 0 };
    d.append(e.base, e.ink);
    cache.set(p, e);
  }
  e.el.classList.toggle('marked', !!book.marks?.includes(p));
  return e;
}
// Bild der Seite samt Zeichnung als Textur
let scratch;
function texOf(e) {
  if (!e.px) return null;
  if (gl.valid(e.tex)) return e.tex;
  let src = e.base;
  const w = Math.round(box.w * dpr), h = Math.round(box.h * dpr);
  if (e.ink.width > 1 || e.px > w) {
    scratch ??= makeCanvas(1, 1);
    if (scratch.width !== w || scratch.height !== h) { scratch.width = w; scratch.height = h; }
    const c = scratch.getContext('2d');
    c.drawImage(e.base, 0, 0, w, h);
    if (e.ink.width > 1) c.drawImage(e.ink, 0, 0, w, h);
    src = scratch;
  }
  return e.tex = gl.upload(src);
}
function staleTex(e) { gl?.free(e.tex); e.tex = null; }
// Die Zeichenebene belegt nur Speicher, wenn auf der Seite etwas gemalt ist
function paintInk(e, strokes = ink.get(e.p), force) {
  const on = (strokes?.length || force) && e.px, w = on ? e.base.width : 1, h = on ? e.base.height : 1;
  if (e.ink.width !== w || e.ink.height !== h) { e.ink.width = w; e.ink.height = h; }
  if (on) drawInk(e.ink, strokes, night());
  staleTex(e);
}
function themed(canvas) {
  const c = canvas.getContext('2d'), fill = (op, col) => { c.globalCompositeOperation = op; c.fillStyle = col; c.fillRect(0, 0, canvas.width, canvas.height); };
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
  if (app.set.theme === 'sepia') fill('multiply', PAPER.sepia);
  if (night()) { fill('difference', '#ffffff'); fill('multiply', '#d9dcda'); fill('lighten', PAPER.night); }
  c.globalCompositeOperation = 'source-over';
}
function render(e, quality = 1) {
  let q = dpr * quality;
  q = Math.min(q, Math.sqrt(16e6 / (box.w * box.h)));      // Obergrenze für Canvas auf dem iPad
  const px = Math.round(box.w * q), py = Math.round(box.h * q);
  if (e.px === px) return Promise.resolve();
  if (e.want === px) return e.busy;
  e.task?.cancel();
  const gen = ++e.gen, doc = pdf;
  e.want = px;
  return e.busy = (async () => {
    let c;
    try { c = await renderPage(doc, e.p, px, py, t => {
      e.task = t;
      // Während geblättert wird, rechnen nur Seiten weiter, die gerade gebraucht werden
      t.onContinue = go => flip && e.p !== flip.to.l && e.p !== flip.to.r ? paused.push(go) : go();
      if (gen !== e.gen) t.cancel();
    }); }
    catch (err) {
      if (gen === e.gen) { e.want = 0; if (err?.name !== 'RenderingCancelledException') console.error(err); }
      return;
    }
    if (gen !== e.gen) return freeCanvas(c);
    themed(c);
    e.base.replaceWith(c); freeCanvas(e.base);
    e.base = c; e.px = px; e.want = 0; e.task = null;
    paintInk(e);
    if (flip) paintFlip();
  })();
}
function put(slot, p) {
  slot.classList.toggle('empty', !p);
  if (p) { const e = entry(p); if (slot.firstChild !== e.el || slot.childNodes.length > 1) slot.replaceChildren(e.el); }
  else slot.replaceChildren();
}
function show(s) { put(el.L, s.l); put(el.R, s.r); }
async function renderAround() {
  const me = spread, my = session, q = zoom.s > 1.05 ? Math.min(zoom.s, 3) : 1;
  const vis = [me.l, me.r].filter(Boolean), keep = double ? 2 : 1;
  for (const [p, e] of cache) if (p < first(me) - keep || p > last(me) + keep) { dropEntry(e); cache.delete(p); }
  await Promise.all(vis.map(p => render(entry(p), q)));
  const near = [];
  for (const d of double ? [1, 2, -1, -2] : [1, -1]) {
    const p = d > 0 ? last(me) + d : first(me) + d;
    if (p < 1 || p > book.pages) continue;
    near.push(p);
    while (flip) await wait(60);
    if (me !== spread || my !== session) return;
    await render(entry(p));
  }
  // Texturen vorab laden, damit das Umblättern ohne Verzögerung startet
  for (const p of gl ? [...vis, ...near] : []) {
    await wait(30);
    while (flip || g) await wait(60);
    if (me !== spread || my !== session) return;
    if (cache.has(p)) texOf(cache.get(p));
  }
}
function settle(s, { jump = false } = {}) {
  if (jump && first(s) !== first(spread)) { backTo = { page: first(spread), turns: 0 }; }
  spread = s;
  resetZoom();
  show(s);
  book.page = first(s); book.last = Date.now();
  saveBook(book);
  clock.reset();
  renderAround();
  updateBars();
}
export function goTo(p) { endFlip(true); settle(spreadFor(Math.max(1, Math.min(book.pages, p))), { jump: true }); }

/* ---------- Umblättern ---------- */
function beginFlip(dir) {
  const to = neighbor(dir);
  if (!to) return false;
  resetZoom();
  const from = spread, img = p => !p ? null : gl ? texOf(entry(p)) : [entry(p).base, entry(p).ink];
  flip = { dir, to, from, q: 0, ms: clock.get(),
    front: () => img(dir > 0 ? from.r : to.r), back: () => double ? img(dir > 0 ? to.l : from.l) : null };
  if (double) show(dir > 0 ? { l: from.l, r: to.r } : { l: to.l, r: from.r });
  else show({ l: null, r: dir > 0 ? to.r : from.r });
  [to.l, to.r].filter(Boolean).forEach(p => render(entry(p)));
  el.flip.hidden = false;
  paintFlip();
  return true;
}
function paintFlip() {
  const t = flip.dir > 0 ? flip.q : 1 - flip.q;
  el.flip.style.opacity = !double && t > .72 ? Math.max(0, 1 - (t - .72) / .28) : 1;
  const o = { spine: box.spine, top: box.top, w: box.w, h: box.h, t, double, front: flip.front(), back: flip.back(),
    paper: PAPER[app.set.theme], blank: night() ? '#2a3135' : null, camX: W / 2, camY: H / 2, W, H };
  if (gl) return gl.draw(o);
  const c = el.flip.getContext('2d');
  c.setTransform(dpr * coarse, 0, 0, dpr * coarse, 0, 0); c.clearRect(0, 0, W, H);
  drawLeaf(c, o);
}
function endFlip(commit) {
  if (!flip) return;
  const f = flip; cancelAnimationFrame(f.raf); cancelAnimationFrame(f.drag); flip = null;
  el.flip.hidden = true;
  resume();
  if (!commit) { show(f.from); return; }
  settle(f.to);
  afterTurn(f.dir, f.from, f.ms);
}
function afterTurn(dir, from, ms) {
  if (dir > 0) recordTurn(from, ms);
  if (backTo && ++backTo.turns > 3) { backTo = null; updateBars(); }
}
function runFlip(commit, soft) {
  cancelAnimationFrame(flip.drag);
  const f = flip, q0 = f.q, q1 = commit ? 1 : 0, dur = Math.max(170, (soft ? 640 : 420) * Math.abs(q1 - q0)), t0 = performance.now();
  f.commit = commit;
  let frames = 0;
  const step = () => {
    if (flip !== f) return;
    const k = Math.min(1, Math.max(0, (performance.now() - t0) / dur));
    f.q = q0 + (q1 - q0) * (soft ? (k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2) : 1 - (1 - k) ** 2);
    if (k >= 1) {
      const slow = dur > 300 && frames / dur * 1000 < 27 && coarse > .5;
      endFlip(commit);
      if (slow) { coarse = Math.max(.5, coarse - .25); sizeFlip(); }
      return;
    }
    frames++;
    paintFlip();
    f.raf = requestAnimationFrame(step);
  };
  f.raf = requestAnimationFrame(step);
}
export function turn(dir) {
  if (flip) endFlip(flip.commit ?? false);
  if (!neighbor(dir)) return dir > 0 ? finishBook() : toast(T('Das ist die erste Seite.', 'This is the first page.'));
  if (calm() || !app.set.anim) {
    const from = spread, ms = clock.get();
    settle(neighbor(dir)); afterTurn(dir, from, ms);
  } else { beginFlip(dir); runFlip(true, true); }
}
async function finishBook() {
  if (overlay) return;
  const ms = clock.get(), b = book;
  overlay++; clock.sync();
  if (!b.finished) { await recordTurn(spread, ms); clock.reset(); b.finished = Date.now(); saveBook(b); }
  const mine = app.turns.filter(t => t.book === b.id), total = mine.reduce((a, t) => a + t.ms, 0);
  const v = await dialog(`<h2>${T('Buch beendet', 'Book finished')}</h2>
    <p>${T(`Du hast „${esc(b.title)}“ bis zur letzten Seite gelesen`, `You have read “${esc(b.title)}” to the last page`)}${total ? T(`, in insgesamt ${duration(total)}`, `, in ${duration(total)} altogether`) : ''}.</p>
    <div class="row"><button class="btn" value="">${T('Im Buch bleiben', 'Stay in the book')}</button><button class="btn primary" value="home">${T('Zum Regal', 'To the shelf')}</button></div>`);
  overlay--; clock.sync();
  if (v === 'home') close();
}

/* ---------- Zoom ---------- */
function applyZoom() {
  const { s } = zoom;
  zoom.x = Math.min(0, Math.max(W - W * s, zoom.x)); zoom.y = Math.min(0, Math.max(H - H * s, zoom.y));
  el.sheet.style.transform = s === 1 ? '' : `translate(${zoom.x}px,${zoom.y}px) scale(${s})`;
  el.zoomreset.hidden = s === 1;
  el.zoomreset.textContent = T(`Zoom ${Math.round(s * 100)} % beenden`, `End zoom (${Math.round(s * 100)}%)`);
}
function resetZoom() { zoom = { s: 1, x: 0, y: 0 }; applyZoom(); }

/* ---------- Finger und Stift ---------- */
const pts = new Map();
let g = null;
const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
const mid = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
el.stage.addEventListener('pointerdown', e => {
  if (!book || e.button) return;
  if (e.pointerType === 'pen' && !app.set.pen) { app.set.pen = true; saveSet(); }
  if (g?.type === 'ink' && g.pen) return;                 // Handballen beim Malen ignorieren
  try { el.stage.setPointerCapture(e.pointerId); } catch {}
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pts.size === 2) {
    if (g?.type === 'ink') cancelStroke();
    if (g?.type === 'flip') endFlip(false);
    if (flip) endFlip(flip.commit ?? false);
    g = { type: 'pinch', d: dist(), m: mid(), z: { ...zoom } };
  } else if (pts.size === 1) {
    if (drawing && (e.pointerType === 'pen' || !app.set.pen)) startStroke(e);
    else g = { type: 'tap', x: e.clientX, y: e.clientY, t: performance.now(), z: { ...zoom } };
  }
});
el.stage.addEventListener('pointermove', e => {
  if (!pts.has(e.pointerId) || !g) return;
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (g.type === 'ink') return moveStroke(e);
  if (g.type === 'pinch' && pts.size === 2) {
    const s = Math.max(1, Math.min(5, g.z.s * dist() / g.d)), m = mid();
    zoom = { s, x: m.x - (g.m.x - g.z.x) * s / g.z.s, y: m.y - (g.m.y - g.z.y) * s / g.z.s };
    return applyZoom();
  }
  const dx = e.clientX - g.x, dy = e.clientY - g.y;
  if (g.type === 'tap' && Math.hypot(dx, dy) > 10) {
    if (zoom.s > 1) g.type = 'pan';
    else if (Math.abs(dx) > Math.abs(dy)) {
      if (flip) endFlip(flip.commit ?? false);
      if (calm() || !app.set.anim) g = { type: 'swipe', dir: dx < 0 ? 1 : -1 };
      else if (beginFlip(dx < 0 ? 1 : -1)) Object.assign(g, { type: 'flip', dir: dx < 0 ? 1 : -1, lx: e.clientX, lt: performance.now(), v: 0 });
      else g = { type: 'edge', dir: dx < 0 ? 1 : -1 };
    } else g.type = 'none';
  }
  if (g.type === 'pan') { zoom.x = g.z.x + dx; zoom.y = g.z.y + dy; applyZoom(); }
  if (g.type === 'flip' && flip) {
    const now = performance.now();
    if (now > g.lt) g.v = (e.clientX - g.lx) / (now - g.lt);
    g.lx = e.clientX; g.lt = now;
    const f = flip;
    f.q = Math.max(0, Math.min(.98, -dx * g.dir / (box.w * (double ? 1.7 : .95))));
    f.drag ||= requestAnimationFrame(() => { f.drag = 0; if (flip === f) paintFlip(); });
  }
});
function up(e) {
  if (!pts.delete(e.pointerId) || !g) return;
  const cancelled = e.type === 'pointercancel', k = g;
  if (k.type === 'ink') { g = null; return cancelled ? cancelStroke(k) : endStroke(k); }
  if (k.type === 'pinch') {
    g = pts.size ? { type: 'none' } : null;
    if (zoom.s < 1.08) resetZoom();
    return void renderAround();
  }
  if (pts.size) return;
  g = null;
  if (k.type === 'flip' && flip) runFlip(!cancelled && (flip.q > .4 || -k.v * k.dir > .35) && -k.v * k.dir > -.3, false);
  else if (cancelled) return;
  else if (k.type === 'swipe') turn(k.dir);
  else if (k.type === 'edge') { if (k.dir > 0) finishBook(); }
  else if (k.type === 'tap' && !drawing && performance.now() - k.t < 500) {
    if (menu) return setMenu(false);
    if (k.x < W * .3) turn(-1); else if (k.x > W * .7) turn(1); else setMenu(true);
  }
}
el.stage.addEventListener('pointerup', up);
el.stage.addEventListener('pointercancel', up);
document.addEventListener('gesturestart', e => e.preventDefault());

/* ---------- Malen ---------- */
const COLORS = { pen: ['#1c2326', '#c8362b', '#1f6fc4', '#2b8a4b', '#8b46b0'], marker: ['#f4c21f', '#7ed957', '#5cc8f2', '#ff8fb8', '#ffa552'] };
let undo = [], redo = [];
function locate(e) {
  for (const [slot, p] of [[el.L, spread.l], [el.R, spread.r]]) {
    if (!p) continue;
    const r = slot.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom) return { p, r };
  }
}
const at = (e, r) => [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.width];
function startStroke(e) {
  if (flip) endFlip(flip.commit ?? false);
  const hit = locate(e);
  if (!hit) { g = { type: 'none' }; return; }
  const s = app.set.ink, en = entry(hit.p), before = ink.get(hit.p) || [];
  g = { type: 'ink', pen: e.pointerType === 'pen', ...hit, en, before, now: before };
  if (s.tool === 'eraser') return erase(e);
  // Der laufende Strich liegt auf einer eigenen Ebene, der Rest der Seite bleibt unberührt
  g.live = makeCanvas(en.base.width, en.base.height); g.done = 0;
  en.el.append(g.live);
  g.stroke = { tool: s.tool, color: s.tool === 'marker' ? s.marker : s.color,
    w: (s.tool === 'marker' ? .028 : .0042) * s.w, pts: [...at(e, hit.r), press(e)] };
  paintStroke();
}
const press = e => e.pointerType === 'pen' && e.pressure ? e.pressure : .5;
function paintStroke() {
  if (g?.type !== 'ink' || !g.stroke) return;
  g.raf = 0;
  const c = g.live.getContext('2d'), w = g.live.width;
  if (g.stroke.tool === 'marker') { c.clearRect(0, 0, w, g.live.height); drawStroke(c, w, g.stroke, night()); }
  else { drawTail(c, w, g.stroke, g.done, night()); g.done = g.stroke.pts.length; }
}
function moveStroke(e) {
  const evs = e.getCoalescedEvents?.() || [];
  for (const v of evs.length ? evs : [e]) {
    if (!g.stroke) { erase(v); continue; }
    const [x, y] = at(v, g.r), p = g.stroke.pts, n = p.length;
    if (Math.hypot(x - p[n - 3], y - p[n - 2]) > .0008) p.push(+x.toFixed(5), +y.toFixed(5), +press(v).toFixed(2));
  }
  if (g.stroke && !g.raf) g.raf = requestAnimationFrame(paintStroke);
}
function erase(e) {
  const [x, y] = at(e, g.r), left = g.now.filter(s => !hits(s, x, y, .012));
  if (left.length !== g.now.length) { g.now = left; paintInk(g.en, left, true); }
}
function dropLive(k) { cancelAnimationFrame(k.raf); if (k.live) { k.live.remove(); freeCanvas(k.live); } }
function cancelStroke(k = g) { dropLive(k); if (cache.get(k.p) === k.en) paintInk(k.en, k.before); g = null; }
function endStroke(k) {
  const after = k.stroke ? [...k.before, k.stroke] : k.now;
  if (after === k.before) return;
  undo.push({ p: k.p, before: k.before, after }); redo = [];
  setInk(k.p, after);
  dropLive(k);
}
function setInk(p, strokes) {
  if (strokes.length) ink.set(p, strokes); else ink.delete(p);
  saveInk(book.id, p, strokes);
  const e = cache.get(p); if (e?.px) paintInk(e, strokes);
  drawBar();
}
function step(from, to, key) {
  const o = from.pop(); if (!o) return;
  to.push(o);
  if (o.p !== spread.l && o.p !== spread.r) settle(spreadFor(o.p));
  setInk(o.p, o[key]);
}
function setDrawing(on) {
  drawing = on; undo = []; redo = [];
  setMenu(false);
  el.draw.classList.toggle('on', on); el.draw.inert = !on;
  if (on) drawBar();
  clock.sync();
}
function drawBar() {
  const s = app.set.ink, cur = s.tool === 'marker' ? s.marker : s.color;
  const tool = (t, name, i) => `<button data-tool="${t}" aria-pressed="${s.tool === t}">${icon(i)}<span>${name}</span></button>`;
  el.draw.innerHTML = `<div class="group">${tool('pen', T('Stift', 'Pen'), 'pen')}${tool('marker', 'Marker', 'marker')}${tool('eraser', T('Radierer', 'Eraser'), 'eraser')}</div>
    ${s.tool === 'eraser' ? '<p class="hint">' + T('Über einen Strich wischen löscht ihn.', 'Swipe over a stroke to delete it.') + '</p>' : `
    <div class="group">${COLORS[s.tool].map((c, i) => `<button class="dot" data-color="${c}" aria-label="${T('Farbe', 'Colour')} ${i + 1}" aria-pressed="${c === cur}"><i style="background:${c}"></i></button>`).join('')}</div>
    <div class="group">${[.5, 1, 2].map((w, i) => `<button class="dot" data-w="${w}" aria-label="${[T('Dünn', 'Thin'), T('Mittel', 'Medium'), T('Dick', 'Thick')][i]}" aria-pressed="${s.w === w}"><i style="width:${8 + i * 7}px;height:${8 + i * 7}px;background:currentColor"></i></button>`).join('')}</div>`}
    <div class="group"><button data-a="undo" ${undo.length ? '' : 'disabled'}>${icon('undo')}<span>${T('Zurück', 'Undo')}</span></button><button data-a="redo" ${redo.length ? '' : 'disabled'}>${icon('redo')}<span>${T('Vor', 'Redo')}</span></button></div>
    <div class="group"><button data-a="prev" aria-label="${T('Seite zurückblättern', 'Previous page')}">${icon('back')}</button><button data-a="next" aria-label="${T('Seite weiterblättern', 'Next page')}">${icon('next')}</button></div>
    <button class="btn primary" data-a="done">${T('Fertig', 'Done')}</button>`;
}
el.draw.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const s = app.set.ink, d = b.dataset;
  if (d.tool) s.tool = d.tool;
  if (d.color) s[s.tool === 'marker' ? 'marker' : 'color'] = d.color;
  if (d.w) s.w = +d.w;
  if (d.a === 'undo') step(undo, redo, 'before');
  if (d.a === 'redo') step(redo, undo, 'after');
  if (d.a === 'prev' && neighbor(-1)) turn(-1);
  if (d.a === 'next' && neighbor(1)) turn(1);
  if (d.a === 'done') return setDrawing(false);
  if (d.tool || d.color || d.w) saveSet();
  drawBar();
});

/* ---------- Menü ---------- */
function setMenu(on) {
  menu = on;
  el.menu.classList.toggle('on', on); el.menu.inert = !on;
  if (on) updateBars();
  clock.sync();
}
const label = s => s.l && s.r ? T(`Seiten ${s.l} und ${s.r} von ${book.pages}`, `Pages ${s.l} and ${s.r} of ${book.pages}`) : T(`Seite ${first(s)} von ${book.pages}`, `Page ${first(s)} of ${book.pages}`);
const isMarked = () => [spread.l, spread.r].some(p => p && book.marks?.includes(p));
function buildBars() {
  const b = (a, i, t) => `<button data-a="${a}">${icon(i)}<span>${t}</span></button>`;
  el.top.innerHTML = `${b('home', 'back', T('Regal', 'Shelf'))}<h2>${esc(book.title)}</h2>${b('contents', 'list', T('Inhalt', 'Contents'))}${b('search', 'search', T('Suchen', 'Search'))}${b('grid', 'grid', T('Alle Seiten', 'All pages'))}${b('draw', 'pen', T('Malen', 'Draw'))}${b('view', 'view', T('Ansicht', 'View'))}${b('mark', 'mark', T('Lesezeichen', 'Bookmark'))}`;
  el.bottom.innerHTML = `<input type="range" min="1" max="${book.pages}" aria-label="${T('Seite wählen', 'Choose page')}"><div class="info"><strong></strong><div class="more-info"></div></div>`;
  const r = el.bottom.querySelector('input');
  r.oninput = () => { el.bottom.querySelector('strong').textContent = label(spreadFor(+r.value)); };
  r.onchange = () => goTo(+r.value);
}
function updateBars() {
  el.jump.hidden = !backTo || first(spreadFor(backTo.page)) === first(spread);
  if (backTo) el.jump.textContent = T('Zurück zu Seite ', 'Back to page ') + backTo.page;
  if (!menu) return;
  el.top.querySelector('[data-a=mark]').setAttribute('aria-pressed', isMarked());
  el.bottom.querySelector('input').value = first(spread);
  el.bottom.querySelector('strong').textContent = label(spread);
  const left = timeLeft(book, app.turns), goal = bookGoal(book, app.turns);
  const speed = wpm(app.turns.filter(t => t.book === book.id));
  el.bottom.querySelector('.more-info').innerHTML = [
    goal && !goal.over && !book.finished && T(`Heute ${goal.done} von ${goal.perDay} Seiten`, `Today ${goal.done} of ${goal.perDay} pages`),
    left && T(`Noch etwa ${duration(left)}`, `About ${duration(left)} left`), speed && T(`${nf(speed)} Wörter pro Minute`, `${nf(speed)} words per minute`)].filter(Boolean).map(t => `<span>${t}</span>`).join('');
}
el.jump.onclick = () => { const p = backTo.page; backTo = null; endFlip(true); settle(spreadFor(p)); };
el.zoomreset.onclick = () => { resetZoom(); renderAround(); };
el.top.addEventListener('click', e => {
  const a = e.target.closest('button')?.dataset.a;
  if (a === 'home') close();
  if (a === 'contents') contents();
  if (a === 'search') search();
  if (a === 'grid') openGrid();
  if (a === 'draw') setDrawing(true);
  if (a === 'view') viewDialog();
  if (a === 'mark') {
    const here = [spread.l, spread.r].filter(Boolean);
    if (isMarked()) book.marks = book.marks.filter(p => !here.includes(p));
    else (book.marks ??= []).push(here[here.length - 1]);
    here.forEach(entry); saveBook(book); updateBars();
  }
});
async function modal(html, wire) { overlay++; clock.sync(); const v = await dialog(html, wire); overlay--; clock.sync(); return v; }
const closeRow = '<div class="row"><button class="btn" value="">' + T('Schließen', 'Close') + '</button></div>';

async function contents() {
  const flat = [], doc = pdf;
  const walk = async (items, depth) => {
    for (const i of items || []) {
      let p = null;
      try {
        const d = typeof i.dest === 'string' ? await doc.getDestination(i.dest) : i.dest;
        if (d) p = typeof d[0] === 'object' ? await doc.getPageIndex(d[0]) + 1 : d[0] + 1;
      } catch { /* Ziel fehlt im PDF */ }
      if (p) flat.push({ p, t: i.title, depth });
      if (depth < 3) await walk(i.items, depth + 1);
    }
  };
  try { await walk(await doc.getOutline(), 0); } catch {}
  if (doc !== pdf) return;
  const item = (p, t, d = 0) => `<button class="line" value="${p}" style="padding-left:${12 + d * 20}px"><span>${t}</span><b>${p}</b></button>`;
  const marks = [...book.marks || []].sort((a, b) => a - b);
  const v = await modal(`<h2>${T('Inhalt', 'Contents')}</h2><div class="scroll">
    <h3>${T('Lesezeichen', 'Bookmarks')}</h3>${marks.map(p => item(p, T('Seite ', 'Page ') + p)).join('') || '<p>' + T('Noch keine. Tippe im Menü auf „Lesezeichen“, um eine Seite zu merken.', 'None yet. Tap “Bookmark” in the menu to remember a page.') + '</p>'}
    <h3>${T('Kapitel', 'Chapters')}</h3>${flat.map(f => item(f.p, esc(f.t), f.depth)).join('') || '<p>' + T('Dieses PDF hat kein Inhaltsverzeichnis.', 'This PDF has no table of contents.') + '</p>'}</div>${closeRow}`);
  if (v) goTo(+v);
}
async function search() {
  let run = 0; const doc = pdf;
  const v = await modal(`<h2>${T('Im Buch suchen', 'Search in the book')}</h2><input type="search" id="q" placeholder="${T('Wort oder Satz', 'Word or phrase')}" aria-label="${T('Suchbegriff', 'Search term')}" autocomplete="off">
    <p id="qs" role="status"></p><div class="scroll" id="ql"></div>${closeRow}`, d => {
    const q = d.querySelector('#q'), list = d.querySelector('#ql'), info = d.querySelector('#qs');
    q.focus();
    q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); q.blur(); } };
    q.oninput = async () => {
      const my = ++run, s = q.value.trim().toLowerCase(); let n = 0;
      list.innerHTML = ''; info.textContent = '';
      if (s.length < 2) return;
      await new Promise(r => setTimeout(r, 250));
      for (let p = 1; p <= book.pages; p++) {
        if (my !== run) return;
        if (texts[p] === undefined) {
          let t = ''; try { t = await pageText(doc, p); } catch {}
          if (my !== run) return;
          texts[p] = t.replace(/[-\xad]\n(?=\p{Ll})/gu, '').replace(/\s+/g, ' ');
        }
        const t = texts[p], i = t.toLowerCase().indexOf(s);
        if (i >= 0 && ++n <= 200) list.insertAdjacentHTML('beforeend', `<button class="line" value="${p}"><span>${i > 40 ? '…' : ''}${esc(t.slice(Math.max(0, i - 40), i))}<mark>${esc(t.slice(i, i + s.length))}</mark>${esc(t.slice(i + s.length, i + s.length + 60))}</span><b>${p}</b></button>`);
        if (p % 10 === 0) info.textContent = T(`Seite ${p} von ${book.pages} durchsucht`, `Searched page ${p} of ${book.pages}`);
      }
      const empty = texts.every(t => !t);
      info.textContent = n ? T(`Auf ${n} ${n === 1 ? 'Seite' : 'Seiten'} gefunden`, `Found on ${n} ${n === 1 ? 'page' : 'pages'}`) : empty ? T('Dieses PDF besteht nur aus Bildern, darin kann man nicht suchen.', 'This PDF consists only of images and cannot be searched.') : T('Nichts gefunden.', 'Nothing found.');
    };
  });
  run = -1;
  if (v) goTo(+v);
}
function viewDialog() {
  const s = app.set, seg = (k, v, t) => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${String(s[k]) === v}">${t}</button>`;
  const html = () => `<h2>${T('Ansicht', 'View')}</h2><h3>${T('Papier', 'Paper')}</h3><div class="seg">${seg('theme', 'light', T('Hell', 'Light'))}${seg('theme', 'sepia', 'Sepia')}${seg('theme', 'night', T('Nacht', 'Night'))}</div>
    <h3>${T('Im Querformat', 'In landscape')}</h3><div class="seg">${seg('double', 'true', T('Doppelseite', 'Two pages'))}${seg('double', 'false', T('Eine Seite', 'One page'))}</div>
    <h3>${T('Umblättern', 'Page turning')}</h3><div class="seg">${seg('anim', 'true', T('Wie im Buch', 'Like a book'))}${seg('anim', 'false', T('Ohne Animation', 'No animation'))}</div>${sprachwahl()}${closeRow}`;
  modal(html(), d => {
    const f = d.querySelector('form');
    f.addEventListener('click', e => {
      const b = e.target.closest('[data-k]'); if (!b) return;
      s[b.dataset.k] = b.dataset.k === 'theme' ? b.dataset.v : b.dataset.v === 'true';
      saveSet(); f.innerHTML = html(); relayout(true);
    });
  });
}

/* ---------- Alle Seiten ---------- */
let gridStop = null;
function openGrid(filter = 'all') {
  gridStop?.();
  const doc = pdf, id = book, has = { all: () => true, marks: p => book.marks?.includes(p), ink: p => ink.has(p) };
  const pages = Array.from({ length: book.pages }, (_, i) => i + 1).filter(has[filter]);
  const seg = (k, t) => `<button data-f="${k}" aria-pressed="${k === filter}">${t}</button>`;
  el.grid.innerHTML = `<header class="top"><h2>${T('Alle Seiten', 'All pages')}</h2><div class="seg">${seg('all', T('Alle', 'All'))}${seg('marks', T('Lesezeichen', 'Bookmarks'))}${seg('ink', T('Bemalt', 'Drawn on'))}</div><button class="btn" data-a="x">${T('Schließen', 'Close')}</button></header>
    <div class="thumbs" style="--ar:${book.aspect}">${pages.map(p => `<button data-p="${p}" class="${has.marks(p) ? 'marked' : ''}" ${p === spread.l || p === spread.r ? 'aria-current="page"' : ''}><i></i><span>${p}</span></button>`).join('')
    || `<p>${filter === 'marks' ? T('Noch keine Lesezeichen. Tippe im Menü auf „Lesezeichen“, um eine Seite zu merken.', 'No bookmarks yet. Tap “Bookmark” in the menu to remember a page.') : T('Noch keine bemalten Seiten. Tippe im Menü auf „Malen“.', 'No pages with drawings yet. Tap “Draw” in the menu.')}</p>`}</div>`;
  if (el.grid.hidden) { el.grid.hidden = false; overlay++; clock.sync(); }
  const want = new Set(); let busy = false, dead = false;
  const pump = async () => {
    if (busy) return; busy = true;
    while (want.size && !dead) {
      const b = want.values().next().value; want.delete(b);
      const p = +b.dataset.p, w = Math.round(150 * Math.min(dpr, 1.5)), h = Math.round(w / id.aspect);
      try {
        const c = await renderPage(doc, p, w, h);
        if (dead || !b.seen) { freeCanvas(c); continue; }
        themed(c);
        for (const s of ink.get(p) || []) drawStroke(c.getContext('2d'), w, s, night());
        b.querySelector('i').replaceChildren(c);
      } catch { /* Seite nicht darstellbar: leeres Blatt */ }
    }
    busy = false;
  };
  const io = new IntersectionObserver(es => {
    for (const { target: b, isIntersecting } of es) {
      b.seen = isIntersecting;
      if (isIntersecting) want.add(b);
      else { want.delete(b); const c = b.querySelector('canvas'); if (c) { freeCanvas(c); c.remove(); } }
    }
    pump();
  }, { root: el.grid, rootMargin: '300px' });
  el.grid.querySelectorAll('[data-p]').forEach(b => io.observe(b));
  el.grid.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
  gridStop = () => { dead = true; io.disconnect(); el.grid.querySelectorAll('canvas').forEach(freeCanvas); gridStop = null; };
}
function closeGrid() {
  if (el.grid.hidden) return;
  gridStop?.(); el.grid.hidden = true; el.grid.innerHTML = ''; overlay--; clock.sync();
}
el.grid.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.f) return openGrid(b.dataset.f);
  closeGrid();
  if (b.dataset.p) { setMenu(false); goTo(+b.dataset.p); }
});

/* ---------- Öffnen und Schließen ---------- */
function relayout(force) {
  if (!book) return;
  endFlip(false);
  if (force) dropCache();
  const p = first(spread); el.reader.dataset.theme = app.set.theme;
  layout(); resetZoom();
  // Beim Drehen bleibt die Zeit auf der Seite erhalten
  const ms = clock.get();
  spread = spreadFor(p); show(spread); clock.reset(ms); renderAround(); updateBars();
}
let lock = null;
async function keepAwake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { lock = null; } }
function park() {                                         // angefangene Seite merken
  if (!book) return;
  book.carry = { page: first(spread), ms: Math.round(clock.get()) };
  saveBook(book);
}
export async function open(b, ask, closed) {
  const my = ++session;
  const data = await db.get('files', b.id);
  if (!data) throw new Error('Datei fehlt');
  const doc = await openPdf(data, { pw: b.pw, ask });
  if (my !== session) { doc.shut(); return false; }
  const drawn = await db.inkOf(b.id);
  pdf = doc; ink = drawn; book = b; onClosed = closed; texts = []; backTo = null; box = null;
  if (doc.pw && doc.pw !== b.pw) b.pw = doc.pw;
  if (b.dayStart?.day !== dayKey()) b.dayStart = { day: dayKey(), page: b.page };
  el.reader.hidden = false; el.reader.dataset.theme = app.set.theme;
  layout(); buildBars();
  spread = spreadFor(b.page);
  resetZoom(); show(spread);
  b.last = Date.now(); saveBook(b);
  clock.reset(b.carry?.page === first(spread) ? b.carry.ms : 0);
  updateBars();
  await Promise.race([Promise.all([spread.l, spread.r].filter(Boolean).map(p => render(entry(p)))), new Promise(r => setTimeout(r, 4000))]);
  renderAround().then(() => wait(2500)).then(() => countBook(b, doc, () => my !== session, () => saveBook(b), () => !!(flip || g || menu || overlay))).catch(console.error);
  keepAwake();
  return true;
}
export async function close() {
  if (!book) return;
  endFlip(flip?.commit ?? false);
  const b = book, doc = pdf, sp = spread, ms = clock.get();
  park();
  // Auf der letzten Seite gibt es kein Umblättern mehr: beim Schließen zählen
  if (last(sp) === b.pages && !b.finished && await recordTurn(sp, ms)) { b.finished = Date.now(); b.carry = null; saveBook(b); }
  session++; closeGrid(); setDrawing(false); setMenu(false);
  book = null; clock.sync();
  dropCache(); el.L.replaceChildren(); el.R.replaceChildren(); el.reader.hidden = true;
  lock?.release().catch(() => {}); lock = null;
  doc.shut();
  onClosed(b);
}
let rs;
new ResizeObserver(() => { clearTimeout(rs); rs = setTimeout(() => { if (book && (el.stage.clientWidth !== W || el.stage.clientHeight !== H)) relayout(); }, 80); }).observe(el.stage);
document.addEventListener('visibilitychange', () => { clock.sync(); if (document.hidden) park(); else if (book) keepAwake(); });
addEventListener('pagehide', park);
document.addEventListener('keydown', e => {
  if (!book || overlay && e.key !== 'Escape' || e.target.matches('input')) return;
  if (['ArrowRight', 'PageDown', ' '].includes(e.key) && !e.target.closest('button')) { e.preventDefault(); turn(1); }
  if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); turn(-1); }
  if (e.key === 'Escape' && !$('#dlg').open) { if (!el.grid.hidden) closeGrid(); else if (drawing) setDrawing(false); else setMenu(!menu); }
});
