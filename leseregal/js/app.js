import * as db from './db.js';
import { $, icon, esc, nf, toast, dialog, calm } from './ui.js';
import { app, load, saveBook, saveSet, today } from './state.js';
import { openPdf, countBook, renderPage, freeCanvas, makeCanvas } from './pdf.js';
import { percent, timeLeft, duration, bookGoal, wpm, sum, byDay, streak, dayKey, addDays } from './stats.js';
import * as reader from './reader.js';

/* ---------- Regal ---------- */
function bookHtml(b) {
  const h = 214, w = Math.round(Math.max(112, Math.min(176, h * b.coverAspect)));
  const thick = Math.round(Math.max(12, Math.min(58, 8 + b.pages / 9))), pc = percent(b);
  return `<span class="book" style="--w:${w}px;--h:${h}px;--t:${thick}px;--c:${b.color};--ct:${b.light ? '#1c2326' : '#fff'}">
    <i class="topedge"></i>
    <i class="spine">${thick >= 20 ? `<b>${esc(b.title)}</b>` : ''}</i>
    <i class="front" style="background-image:url(${b.cover})"><em style="--p:${pc}">${pc} %</em></i></span>`;
}
function renderHome() {
  const list = [...app.books.values()].sort((a, b) => (b.last || b.added) - (a.last || a.added));
  const t = today(), st = streak(app.turns);
  $('#today').innerHTML = `<span>${t.goal ? `Heute <strong>${t.have} von ${t.goal} ${t.unit}</strong>` : `Heute <strong>${t.pages} ${t.pages === 1 ? 'Seite' : 'Seiten'}</strong> gelesen`}</span>
    ${t.goal ? `<span class="track"><i style="width:${Math.min(100, t.have / t.goal * 100)}%"></i></span>` : ''}
    <span>${t.goal && t.have >= t.goal ? 'Geschafft!' : st > 1 ? st + ' Tage in Folge' : 'Ziel ändern'}</span>`;
  $('#shelf').innerHTML = list.map(b => {
    const left = timeLeft(b, app.turns), g = bookGoal(b, app.turns);
    const info = b.finished ? 'Ausgelesen' : g && !g.over ? `Heute ${g.done} von ${g.perDay} Seiten` : left ? 'Noch ' + duration(left) : `${nf(b.pages)} Seiten`;
    return `<div class="place" data-id="${b.id}"><button class="stand" aria-label="${esc(b.title)} öffnen, ${percent(b)} Prozent gelesen">${bookHtml(b)}</button>
      <div class="tag"><div><strong>${esc(b.title)}</strong><span>${info}</span></div><button class="more" aria-label="Mehr zu ${esc(b.title)}">${icon('more')}</button></div></div>`;
  }).join('') || `<div class="emptyshelf"><button class="ghost" id="ghost">${icon('plus')}<span>PDF hinzufügen</span></button>
    <p>Dein Regal ist noch leer. Hol dir ein PDF aus der Dateien-App. Es bleibt auf deinem Gerät und wird nirgends hochgeladen.</p></div>`;
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const ipad = 'standalone' in navigator;
  if (ipad && !installed && !app.set.hintSeen) $('#shelf').insertAdjacentHTML('afterbegin', `<div class="hint"><p><strong>Leg die App zuerst auf den Home-Bildschirm.</strong> Tippe in Safari auf Teilen, dann auf „Zum Home-Bildschirm“, und öffne sie von dort. Die App dort hat ihr eigenes Regal, und Safari löscht deine Bücher dann nicht nach ein paar Wochen Pause.</p><button class="btn" id="hintOk">Verstanden</button></div>`);
}
$('#shelf').addEventListener('click', e => {
  if (e.target.closest('#ghost')) return $('#file').click();
  if (e.target.closest('#hintOk')) { app.set.hintSeen = true; saveSet(); return renderHome(); }
  const place = e.target.closest('.place'); if (!place) return;
  const b = app.books.get(place.dataset.id);
  if (e.target.closest('.more')) bookSheet(b);
  else if (e.target.closest('.stand')) openBook(b, place.querySelector('.stand'));
});

let opening = false;
async function openBook(b, stand) {
  if (opening) return;
  opening = true;
  const z = $('#zoomer');
  let anim = Promise.resolve();
  if (stand && !calm()) {
    const src = stand.querySelector('.book'), r = stand.getBoundingClientRect();
    const w = src.offsetWidth, h = src.offsetHeight, x = r.left + src.offsetLeft, y = r.top + src.offsetTop;
    // Ziel: genau dort, wo gleich die Buchseite liegt
    const st = Math.max(0, parseFloat(getComputedStyle($('#home .top')).paddingTop) - 18), H = innerHeight - st;
    const double = app.set.double && innerWidth > H, bh0 = Math.min(H - 28, ((double ? innerWidth / 2 : innerWidth) - (double ? 14 : 28)) / b.aspect);
    const bw = bh0 * b.aspect, cx = double ? innerWidth / 2 + bw / 2 : innerWidth / 2, cy = st + H / 2;
    z.innerHTML = ''; z.hidden = false; z.className = '';
    const c = src.cloneNode(true), dim = document.createElement('div');
    dim.className = 'dim'; z.append(dim, c);
    // Rückseite und Seitenblock sieht man nur beim Aufklappen
    c.insertAdjacentHTML('afterbegin', '<i class="back"></i><i class="leaves"></i>');
    // Klon gleich in Endgröße bauen und verkleinert starten, sonst wird das Cover beim Vergrößern unscharf
    const kx = bw / w, ky = bh0 / h, em = c.querySelector('em'), tb = c.querySelector('.spine b');
    Object.assign(em.style, { height: src.querySelector('em').offsetHeight + 'px', right: 12 * kx + 'px', top: -5 * ky + 'px', transform: `scale(${kx},${ky})`, transformOrigin: '100% 0' });
    if (tb) Object.assign(tb.style, { fontSize: 12 * ky + 'px', top: 12 * ky + 'px' });
    Object.assign(c.style, { position: 'absolute', left: cx - bw / 2 + 'px', top: cy - bh0 / 2 + 'px' });
    c.style.setProperty('--w', bw + 'px'); c.style.setProperty('--h', bh0 + 'px');
    c.style.setProperty('--t', parseFloat(src.style.getPropertyValue('--t')) * kx + 'px');
    src.style.visibility = 'hidden';
    dim.animate({ opacity: [0, 1] }, { duration: 420, fill: 'forwards' });
    const mv = c.animate({ transform: [`translate(${x + w / 2 - cx}px,${y + h / 2 - cy}px) scale3d(${1 / kx},${1 / ky},${1 / kx}) rotateX(-5deg) rotateY(30deg)`, 'translate(0px,0px) scale3d(1,1,1) rotateX(0deg) rotateY(0deg)'] },
      { duration: 520, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' });
    anim = mv.finished.then(() => b.page > 1 && c.querySelector('.front').animate(
      { transform: ['translateZ(calc(var(--t)/2)) rotateY(0deg)', 'translateZ(calc(var(--t)/2)) rotateY(-150deg)'] },
      { duration: 420, easing: 'ease-in', fill: 'forwards' }).finished).then(() => { src.style.visibility = ''; });
  }
  try {
    const [ok] = await Promise.all([reader.open(b, askPassword(b.title), onClosed), anim]);
    if (ok) {
      $('#home').hidden = true;
      if (!app.set.tipSeen) { app.set.tipSeen = true; saveSet(); toast('Rechts tippen blättert weiter, links zurück. In die Mitte tippen öffnet das Menü.', 6500); }
    }
  } catch (e) {
    console.error(e);
    await anim;
    toast(`„${b.title}“ lässt sich nicht öffnen. Lösche das Buch und füge das PDF neu hinzu.`, 6000);
  }
  if (!z.hidden) { await z.animate({ opacity: [1, 0] }, { duration: 220 }).finished; z.hidden = true; z.innerHTML = ''; z.getAnimations().forEach(a => a.cancel()); }
  opening = false;
}
function onClosed() { $('#home').hidden = false; renderHome(); countRest(); }

const askPassword = title => async wrong => {
  const v = await dialog(`<h2>Passwort nötig</h2><p>${wrong ? 'Das Passwort war falsch. ' : ''}„${esc(title)}“ ist geschützt.</p>
    <input type="password" id="pw" aria-label="Passwort" autocomplete="off">
    <div class="row"><button class="btn" type="button" id="no">Abbrechen</button><button class="btn primary" value="ok">Öffnen</button></div>`,
    d => { d.querySelector('#no').onclick = () => d.close(''); d.querySelector('#pw').focus(); });
  return v === 'ok' ? $('#pw').value : '';
};

/* ---------- Bücher hinzufügen ---------- */
const hex = buf => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
async function bookId(buf) {
  const n = 262144, part = new Uint8Array(Math.min(n, buf.byteLength) + 8);
  part.set(new Uint8Array(buf, 0, Math.min(n, buf.byteLength)));
  new DataView(part.buffer).setFloat64(part.length - 8, buf.byteLength);
  return hex(await crypto.subtle.digest('SHA-256', part)).slice(0, 24);
}
function coverColor(canvas) {
  const s = makeCanvas(1, 8), c = s.getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high';
  c.drawImage(canvas, 0, 0, Math.max(1, canvas.width * .1), canvas.height, 0, 0, 1, 8);
  const d = c.getImageData(0, 0, 1, 8).data, m = [0, 0, 0];
  for (let i = 0; i < 32; i++) if (i % 4 < 3) m[i % 4] += d[i] / 8;
  const rgb = m.map(v => Math.round(v * .88)), lum = (rgb[0] * .3 + rgb[1] * .59 + rgb[2] * .11);
  return { color: `rgb(${rgb})`, light: lum > 140 };
}
async function addFile(file) {
  const title = file.name.replace(/\.pdf$/i, '').replace(/_+/g, ' ').trim() || 'Ohne Titel';
  const buf = await file.arrayBuffer(), id = await bookId(buf);
  if (app.books.has(id)) return toast(`„${app.books.get(id).title}“ steht schon im Regal.`);
  let asked = false;
  const ask = askPassword(title);
  let pdf;
  try { pdf = await openPdf(buf.slice(0), { ask: w => { asked = true; return ask(w); } }); }
  catch (e) { console.error(e); return asked ? undefined : toast(`„${title}“ ist kein lesbares PDF.`, 5000); }
  try {
    const mid = (await pdf.getPage(Math.min(3, pdf.numPages))).getViewport({ scale: 1 });
    const one = (await pdf.getPage(1)).getViewport({ scale: 1 }), ca = one.width / one.height;
    const cv = await renderPage(pdf, 1, 440, Math.round(440 / ca));
    const b = { id, title, pages: pdf.numPages, page: 1, added: Date.now(), aspect: mid.width / mid.height, coverAspect: ca,
      cover: cv.toDataURL('image/jpeg', .84), ...coverColor(cv), marks: [], words: [] };
    freeCanvas(cv);
    if (pdf.pw) b.pw = pdf.pw;
    await db.put('files', buf, id);
    await db.put('books', b);
    app.books.set(id, b);
    renderHome();
    return true;
  } catch (e) {
    console.error(e); await db.del('files', id).catch(() => {});
    toast(e?.name === 'QuotaExceededError' ? `Für „${title}“ ist kein Platz mehr frei. Lösche ein Buch und versuch es noch einmal.` : `„${title}“ konnte nicht gespeichert werden.`, 6000);
  } finally { pdf.shut(); }
}
let adding = Promise.resolve();
function addFiles(files) {
  files = [...files];
  if (!files.length) return;
  adding = adding.then(async () => {
    $('#btnAdd').disabled = true;
    navigator.storage?.persist?.().catch(() => {});
    let n = 0;
    for (const [i, f] of files.entries()) {
      toast(files.length > 1 ? `Buch ${i + 1} von ${files.length} kommt ins Regal …` : 'Buch kommt ins Regal …', 60000);
      try { const r = await addFile(f); if (r) { n++; toast(n > 1 ? `${n} Bücher hinzugefügt.` : 'Buch hinzugefügt.'); } else if (r === undefined && $('#toast').textContent.endsWith('…')) toast('Nicht hinzugefügt.'); }
      catch (e) { console.error(e); toast(`„${f.name}“ konnte nicht gelesen werden.`, 5000); }
    }
    $('#btnAdd').disabled = false;
    countRest();
  });
}
// Wörter der neuen Bücher zählen, solange nichts gelesen wird
let counting = false;
async function countRest() {
  if (counting) return; counting = true;
  for (const b of [...app.books.values()]) {
    if (b.words.length >= b.pages || reader.isOpen()) continue;
    const stop = () => reader.isOpen() || opening || !app.books.has(b.id);
    try {
      const data = await db.get('files', b.id);
      if (stop()) break;
      const pdf = await openPdf(data, { pw: b.pw });
      await countBook(b, pdf, stop, () => saveBook(b), () => $('#dlg').open);
      pdf.shut();
      if (!stop()) renderHome();
    } catch (e) { console.error(e); }
  }
  counting = false;
}
$('#btnAdd').innerHTML = icon('plus') + '<span>PDF hinzufügen</span>';
$('#btnStats').innerHTML = icon('chart') + '<span>Statistik</span>';
$('#btnAdd').onclick = () => $('#file').click();
$('#file').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); if (!reader.isOpen()) addFiles(e.dataTransfer.files); });

/* ---------- Ziele und Buchdetails ---------- */
$('#today').onclick = async () => {
  const g = { ...app.set.goal };
  const html = () => `<h2>Dein Tagesziel</h2><div class="seg">${[['pages', 'Seiten'], ['minutes', 'Minuten'], ['none', 'Kein Ziel']].map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${g.type === k}">${t}</button>`).join('')}</div>
    ${g.type === 'none' ? '' : `<div class="stepper"><button type="button" data-d="-1" aria-label="1 weniger">−</button><input inputmode="numeric" maxlength="3" autocomplete="off" aria-label="Tagesziel" value="${g.n}"><button type="button" data-d="1" aria-label="1 mehr">+</button><span>${g.type === 'pages' ? 'Seiten' : 'Minuten'} am Tag</span></div>`}
    <div class="row"><button class="btn" value="">Abbrechen</button><button class="btn primary" value="ok">Ziel speichern</button></div>`;
  const v = await dialog(html(), d => {
    const f = d.querySelector('form');
    f.addEventListener('click', e => {
      const b = e.target.closest('[data-k],[data-d]'); if (!b) return;
      if (b.dataset.k) { g.type = b.dataset.k; f.innerHTML = html(); return; }
      g.n = Math.max(1, Math.min(999, g.n + +b.dataset.d));
      f.querySelector('.stepper input').value = g.n;
    });
    f.addEventListener('focusin', e => { if (e.target.matches('.stepper input')) e.target.select(); });
    f.addEventListener('input', e => {
      if (!e.target.matches('.stepper input')) return;
      e.target.value = e.target.value.replace(/[^0-9]/g, '');
      g.n = +e.target.value || g.n;  // leer oder 0: letzte gültige Zahl behalten
    });
  });
  if (v === 'ok') { app.set.goal = g; saveSet(); renderHome(); }
};
async function bookSheet(b) {
  const mine = app.turns.filter(t => t.book === b.id), s = sum(mine), v = wpm(mine), left = timeLeft(b, app.turns), g = bookGoal(b, app.turns);
  const row = (k, val) => `<div><dt>${k}</dt><dd>${val}</dd></div>`;
  const r = await dialog(`<h2>${esc(b.title)}</h2><dl>
      ${row('Gelesen', `${percent(b)} %, Seite ${b.page} von ${b.pages}`)}${row('Lesezeit', duration(s.ms))}
      ${row('Tempo', v ? nf(v) + ' Wörter pro Minute' : 'Noch nicht gemessen')}${left ? row('Noch etwa', duration(left)) : ''}
      ${b.words.length === b.pages ? row('Länge', nf(b.words.reduce((a, n) => a + n, 0)) + ' Wörter') : ''}</dl>
    <label>Titel<input id="ti" value="${esc(b.title)}" autocomplete="off"></label>
    <label>Fertig lesen bis<input id="due" type="date" min="${dayKey()}" value="${b.due || ''}"></label>
    <p id="per">${g ? g.over ? 'Das Datum ist vorbei. Wähl ein neues.' : `Dafür brauchst du ${g.perDay} Seiten am Tag.` : 'Mit einem Datum rechnet die App aus, wie viele Seiten du am Tag brauchst.'}</p>
    <div class="row"><button class="btn danger" value="del">Löschen</button><button class="btn" value="again">Von vorn beginnen</button><button class="btn primary" value="ok">Speichern</button></div>`, d => {
    d.querySelector('#due').onchange = e => {
      const n = e.target.value && bookGoal({ ...b, due: e.target.value }, app.turns);
      d.querySelector('#per').textContent = !n ? 'Kein Zieldatum.' : n.over ? 'Das Datum ist vorbei. Wähl ein neues.' : `Dafür brauchst du ${n.perDay} Seiten am Tag.`;
    };
  });
  if (r === 'ok') { b.title = $('#ti').value.trim() || b.title; b.due = $('#due').value || null; await saveBook(b); }
  if (r === 'again') { b.page = 1; b.finished = null; b.carry = null; b.dayStart = null; await saveBook(b); toast('Das Buch beginnt wieder auf Seite 1.'); }
  if (r === 'del') {
    const y = await dialog(`<h2>Buch löschen?</h2><p>„${esc(b.title)}“ verschwindet mit allen Lesezeichen und Zeichnungen aus dem Regal. Deine Lesestatistik bleibt.</p>
      <div class="row"><button class="btn" value="">Behalten</button><button class="btn danger" value="yes">Löschen</button></div>`);
    if (y === 'yes') { app.books.delete(b.id); await db.removeBook(b.id); }
  }
  renderHome();
}

/* ---------- Statistik ---------- */
let measure = 'pages';
const MEASURES = { pages: ['Seiten', s => s.pages], minutes: ['Minuten', s => Math.round(s.ms / 60000)], words: ['Wörter', s => s.words] };
function niceMax(v) { if (v <= 4) return 4; const p = 10 ** Math.floor(Math.log10(v)); return [1, 1.500, 2, 3, 4, 5, 8, 10].map(k => k * p).find(k => k >= v); }
function chart(box, data, kind, unit) {
  const W = Math.max(280, box.clientWidth), H = 210, L = 46, R = 10, T = 14, B = 28, iw = W - L - R, ih = H - T - B;
  const vals = data.map(d => d.v).filter(v => v != null), max = niceMax(Math.max(1, ...vals));
  const x = i => L + iw * (i + .5) / data.length, y = v => T + ih * (1 - v / max), bw = Math.min(26, iw / data.length - 4);
  const grid = [0, .5, 1].map(k => `<line x1="${L}" x2="${W - R}" y1="${y(max * k)}" y2="${y(max * k)}"/><text x="${L - 8}" y="${y(max * k) + 4}" text-anchor="end">${nf(max * k)}</text>`).join('');
  const lab = data.map((d, i) => i % Math.ceil(data.length / (W < 460 ? 5 : 7)) === (data.length - 1) % Math.ceil(data.length / (W < 460 ? 5 : 7)) ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${d.short}</text>` : '').join('');
  let marks = '';
  if (kind === 'bar') marks = data.map((d, i) => {
    if (!d.v) return '';
    const h = Math.max(2, ih * d.v / max), r = Math.min(4, h), l = x(i) - bw / 2, t = T + ih - h;
    return `<path class="mk" data-i="${i}" d="M${l} ${T + ih}V${t + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${T + ih}z"/>`;
  }).join('');
  else {
    const p = data.map((d, i) => d.v == null ? null : [x(i), y(d.v), i]).filter(Boolean);
    marks = `<polyline class="ln" points="${p.map(q => q[0] + ',' + q[1]).join(' ')}"/>` + p.map(q => `<circle class="mk" data-i="${q[2]}" cx="${q[0]}" cy="${q[1]}" r="4.500"/>`).join('');
  }
  box.innerHTML = `<output></output><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${unit} pro Tag, Werte stehen in der Tabelle unten"><g class="gr">${grid}${lab}</g>${marks}</svg>`;
  const out = box.querySelector('output');
  const pick = i => {
    const d = data[i]; out.textContent = `${d.long}: ${d.v == null ? 'nicht gemessen' : nf(d.v) + ' ' + unit}`;
    box.querySelectorAll('.mk').forEach(m => m.classList.toggle('on', +m.dataset.i === i));
  };
  const near = e => { const r = box.querySelector('svg').getBoundingClientRect(); pick(Math.max(0, Math.min(data.length - 1, Math.floor((e.clientX - r.left - L) / iw * data.length)))); };
  box.onpointermove = near; box.onpointerdown = near;
  let li = data.length - 1; while (li > 0 && !data[li].v) li--;
  pick(li);
}
function renderStats() {
  const el = $('#stats'), days = byDay(app.turns), all = sum(app.turns), now = new Date();
  const range = Array.from({ length: 14 }, (_, i) => addDays(now, i - 13)).map(d => ({ d, t: days.get(dayKey(d)) || [] }))
    .map(o => ({ ...o, s: sum(o.t), w: wpm(o.t), short: o.d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' }), long: o.d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) }));
  const speed = wpm(app.turns.slice(-200)), st = streak(app.turns);
  const fact = (v, t) => `<div><strong>${v}</strong><span>${t}</span></div>`;
  const books = [...app.books.values()].map(b => ({ b, t: app.turns.filter(t => t.book === b.id) })).filter(o => o.t.length).sort((a, b) => b.b.last - a.b.last);
  el.innerHTML = `<header class="top"><h2>Statistik</h2><button class="btn" data-a="x">Schließen</button></header>
    ${app.turns.length ? `<div class="statbody"><div class="facts">
      ${fact(speed ? nf(speed) : '–', 'Wörter pro Minute')}${fact(nf(all.pages), 'Seiten gelesen')}${fact(duration(all.ms), 'Lesezeit')}${fact(st, st === 1 ? 'Tag in Folge' : 'Tage in Folge')}</div>
    <section><div class="head"><h3>${MEASURES[measure][0]} in den letzten 14 Tagen</h3><div class="seg">${Object.entries(MEASURES).map(([k, m]) => `<button data-m="${k}" aria-pressed="${k === measure}">${m[0]}</button>`).join('')}</div></div><div class="chart" id="c1"></div></section>
    <section><h3>Lesetempo in Wörtern pro Minute</h3><div class="chart" id="c2"></div></section>
    <section><h3>Deine Bücher</h3><div class="wide"><table><thead><tr><th>Buch</th><th>Gelesen</th><th>Lesezeit</th><th>Tempo</th></tr></thead><tbody>${books.map(({ b, t }) => `<tr><td>${esc(b.title)}</td><td>${percent(b)} %</td><td>${duration(sum(t).ms)}</td><td>${wpm(t) ? nf(wpm(t)) : '–'}</td></tr>`).join('')}</tbody></table></div></section>
    <details><summary>Alle Tage als Tabelle</summary><div class="wide"><table><thead><tr><th>Tag</th><th>Seiten</th><th>Wörter</th><th>Lesezeit</th><th>Tempo</th></tr></thead><tbody>${[...days].sort((a, b) => a[0] < b[0] ? 1 : -1).map(([k, t]) => { const s = sum(t), v = wpm(t); return `<tr><td>${k.split('-').reverse().join('.')}</td><td>${s.pages}</td><td>${nf(s.words)}</td><td>${duration(s.ms)}</td><td>${v ? nf(v) : '–'}</td></tr>`; }).join('')}</tbody></table></div></details>
    <p class="note">So wird gemessen: Die App zählt die Wörter auf jeder Seite und die Zeit bis zum Umblättern. Schnell durchgeblätterte Seiten zählen nicht, und wenn das iPad liegen bleibt, stoppt die Zeit irgendwann. Seiten mit weniger als 40 Wörtern und eingescannte Seiten zählen als Seite, aber nicht fürs Tempo.</p></div>`
    : '<div class="statbody"><p class="note">Noch keine Daten. Lies ein paar Seiten, dann erscheinen hier dein Tempo und deine Lesetage.</p></div>'}`;
  if (!app.turns.length) return;
  chart($('#c1'), range.map(o => ({ ...o, v: MEASURES[measure][1](o.s) })), 'bar', MEASURES[measure][0]);
  chart($('#c2'), range.map(o => ({ ...o, v: o.w || null })), 'line', 'Wörter pro Minute');
}
$('#btnStats').onclick = () => { $('#stats').hidden = false; $('#home').inert = true; renderStats(); $('#stats').scrollTop = 0; };
$('#stats').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.m) { measure = b.dataset.m; const y = $('#stats').scrollTop; renderStats(); $('#stats').scrollTop = y; }
  if (b.dataset.a === 'x') { $('#stats').hidden = true; $('#home').inert = false; }
});
addEventListener('resize', () => { if (!$('#stats').hidden) renderStats(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !reader.isOpen() && !opening) renderHome(); });

/* ---------- Start ---------- */
try { await load(); } catch (e) { console.error(e); toast('Der Speicher ist gesperrt. Im privaten Modus von Safari kann die App keine Bücher behalten.', 9000); }
renderHome();
countRest();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
