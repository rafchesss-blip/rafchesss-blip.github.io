import { T, SPRACHE, setzeSprache } from './sprache.js';
import * as db from './db.js';
import { plus, abstand, heute, nummer, gesamt, schreibe, lang, mittel, jahresende } from './tage.js';
import { SEK, LUECKE, laenge, plan, beschrifte, zeichneBild, masse, macheFilm, schneide, filmDatei, filmWeg, kannTon } from './film.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const app = $('app'), dlg = $('dlg');
const AUFNEHMEN = T(`${SEK} Sekunden aufnehmen`, `Record ${SEK} seconds`);
const VORGABE = { hoehe: 1080, ort: 'unten', datum: true, linie: true, ton: true };
let p, bilder = new Map(), urls = new Map(), gezeigt = '', beschaeftigt = false;

const mb = b => b < 1e6 ? '< 1 MB' : b < 1e9 ? `${Math.round(b / 1e6)} MB` : `${(b / 1e9).toFixed(1).replace('.', T(',', '.'))} GB`;
const dauer = s => s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} min`;
const mehr = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
const clips = n => mehr(n, T('Clip', 'clip'), T('Clips', 'clips')), verpasst = n => mehr(n, T('verpasster Tag', 'missed day'), T('verpasste Tage', 'missed days'));
let toastUhr;
function melde(t) {
  const x = $('toast'); x.textContent = t;
  if (x.showPopover) { if (x.matches(':popover-open')) x.hidePopover(); x.showPopover(); }   // sonst läge die Meldung hinter dem Dialog
  x.classList.add('da'); clearTimeout(toastUhr); toastUhr = setTimeout(() => $('toast').classList.remove('da'), 4500);
}
function fehler(x) {
  console.error(x);
  melde(x?.name === 'QuotaExceededError' ? T('Der Speicher ist voll. Mach auf dem Gerät Platz frei und versuch es noch einmal.', 'Storage is full. Free up space on the device and try again.') : x?.message || T('Das hat nicht geklappt.', 'That did not work.'));
}
const sicher = f => async (...a) => { try { await f(...a); } catch (x) { fehler(x); } };

const istIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const alsApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
let einladung;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); einladung = e; });

function zeigeDialog(html, zu) {
  dlg.innerHTML = html;
  dlg.onclose = () => { dlg.innerHTML = ''; zu?.(); };
  dlg.oncancel = null;
  dlg.querySelectorAll('[data-zu]').forEach(b => b.onclick = () => dlg.close());
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
const frage = (titel, text, ja) => new Promise(ok => {
  let antwort = false;
  zeigeDialog(`<div><h2>${esc(titel)}</h2><p>${esc(text)}</p><div class="reihe"><button class="btn" data-zu>${T('Abbrechen', 'Cancel')}</button><button class="btn haupt" id="ja">${esc(ja)}</button></div></div>`, () => ok(antwort));
  $('ja').onclick = () => { antwort = true; dlg.close(); };
});

/* ---------- Projekt anlegen und ändern ---------- */
function felder(w) {
  return `<label class="feld">${T('Name', 'Name')}<input name="titel" maxlength="60" required value="${esc(w.titel)}"></label>
    <div class="zwei"><label class="feld">${T('Erster Tag', 'First day')}<input type="date" name="start" required value="${w.start}"></label>
    <label class="feld">${T('Letzter Tag', 'Last day')}<input type="date" name="ende" required value="${w.ende}"></label></div>
    <fieldset><legend>Format</legend><div class="wahl">
      <label><input type="radio" name="format" value="hoch" ${w.format === 'hoch' ? 'checked' : ''}><span>${T('Hochkant (Handy)', 'Portrait (phone)')}</span></label>
      <label><input type="radio" name="format" value="quer" ${w.format === 'quer' ? 'checked' : ''}><span>${T('Quer (Fernseher)', 'Landscape (TV)')}</span></label></div></fieldset>`;
}
function lies(form) {
  const w = Object.fromEntries(new FormData(form)); delete w.spanne; delete w.sprache;
  const n = abstand(w.start, w.ende) + 1;
  if (n < 1) return melde(T('Der letzte Tag liegt vor dem ersten.', 'The last day is before the first one.'));
  if (n > 3660) return melde(T('Höchstens 10 Jahre am Stück.', '10 years at most.'));
  return { ...w, titel: w.titel.trim() || 'Jahresfilm' };
}
const sprachwahl = () => `<fieldset><legend>${T('Sprache', 'Language')}</legend><div class="wahl">${[['de', 'Deutsch'], ['en', 'English']].map(([k, n]) =>
  `<label lang="${k}"><input type="radio" name="sprache" value="${k}" ${k === SPRACHE ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset>`;
const sprachwahlAn = ort => ort.querySelectorAll('[name=sprache]').forEach(r => r.onchange = () => setzeSprache(r.value));
function zeigeStart() {
  const h = heute(), jahr = +h.slice(0, 4) + (h.slice(5) >= '12-15' ? 1 : 0), kal = [`${jahr}-01-01`, `${jahr}-12-31`], ab = [h, jahresende(h)];
  const kalender = h.slice(5) >= '12-15' || h.slice(5) <= '01-15';
  const [start, ende] = kalender ? kal : ab;
  app.innerHTML = `<div><h1>Jahresfilm</h1></div>
    <div class="heute"><div class="zaehler">${SEK} s <small>${T('pro Tag', 'per day')}</small></div>
    <p>${T(`Nimm jeden Tag ${SEK} Sekunden auf. Am Ende wird daraus ein Film mit Tageszähler.`, `Record ${SEK} seconds every day. In the end they become a film with a day counter.`)}</p></div>
    ${istIOS && !alsApp ? `<div class="karte hinweis"><h3>${T('Zuerst auf den Home-Bildschirm', 'Add it to the Home Screen first')}</h3><p>${T('Tippe in Safari auf „Teilen“ und dann auf „Zum Home-Bildschirm“. Starte Jahresfilm danach von dort. Sonst löscht Safari deine Clips, wenn du die Seite länger nicht öffnest.', 'In Safari, tap “Share” and then “Add to Home Screen”. Open Jahresfilm from there afterwards. Otherwise Safari deletes your clips if you do not open the page for a while.')}</p></div>` : ''}
    <form class="karte" id="neu">
      <fieldset><legend>${T('Zeitraum', 'Period')}</legend><div class="wahl">
        <label><input type="radio" name="spanne" value="kal" ${kalender ? 'checked' : ''}><span>${T('Kalenderjahr', 'Calendar year')} ${jahr}</span></label>
        <label><input type="radio" name="spanne" value="ab" ${kalender ? '' : 'checked'}><span>${T('Ab heute, ein Jahr', 'One year from today')}</span></label></div></fieldset>
      ${felder({ titel: T('Mein Jahr', 'My year'), start, ende, format: 'hoch' })}
      <button class="btn haupt">${T('Film anfangen', 'Start the film')}</button></form>
    <p class="leise klein">${T('Alle Clips bleiben auf diesem Gerät, nichts wird hochgeladen.', 'All clips stay on this device, nothing is uploaded.')}</p>
    <button class="btn" id="zurueck">${T('Sicherung wiederherstellen', 'Restore a backup')}</button>${sprachwahl()}`;
  sprachwahlAn(app);
  const f = $('neu');
  f.spanne.forEach(r => r.onchange = () => { [f.start.value, f.ende.value] = r.value === 'kal' ? kal : ab; });
  f.onsubmit = sicher(async e => {
    e.preventDefault();
    const w = lies(f); if (!w) return;
    await db.setzeMeta('projekt', p = { ...VORGABE, ...w });
    navigator.storage?.persist?.();
    zeige();
  });
  $('zurueck').onclick = () => $('zipwahl').click();
}
function zeigeProjekt() {
  zeigeDialog(`<form id="aendern"><h2>${T('Projekt', 'Project')}</h2>${felder(p)}
    <div class="reihe"><button type="button" class="btn" data-zu>${T('Abbrechen', 'Cancel')}</button><button class="btn haupt">${T('Speichern', 'Save')}</button></div>
    <button type="button" class="btn weg" id="allesweg">${T('Alles löschen', 'Delete everything')}</button>${sprachwahl()}</form>`);
  sprachwahlAn(dlg);
  $('aendern').onsubmit = sicher(async e => {
    e.preventDefault();
    const w = lies(e.target); if (!w) return;
    const neu = { ...p, ...w };
    await db.setzeMeta('projekt', neu); p = neu; dlg.close(); zeige();
  });
  $('allesweg').onclick = sicher(async () => {
    if (!await frage(T('Alles löschen?', 'Delete everything?'), `${mehr(bilder.size, T('Clip wird', 'clip'), T('Clips werden', 'clips'))} ${T('für immer gelöscht, auch der fertige Film hier in der App.', 'will be deleted forever, including the finished film in this app.')}`, T('Alles löschen', 'Delete everything'))) return;
    await db.leeren(); await filmWeg();
    p = null; bilder = new Map(); raeumeUrls(); zeige();
  });
}

/* ---------- Übersicht ---------- */
const raeumeUrls = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); };
const bildUrl = t => { if (!urls.has(t)) urls.set(t, URL.createObjectURL(bilder.get(t).bild)); return urls.get(t); };
/** Alle Tage des Films bis heute. Heute zählt erst als verpasst, wenn der Tag vorbei ist. */
function filmTage() {
  const h = heute(), tage = [];
  for (let t = p.start; t <= p.ende && t <= h; t = plus(t, 1)) if (bilder.has(t) || t < h) tage.push({ tag: t, nr: nummer(p, t), fehlt: !bilder.has(t) });
  return tage;
}
const imFilm = () => [...bilder.keys()].filter(t => t >= p.start && t <= p.ende).sort();

function zeige() {
  gezeigt = heute();
  if (!p) return zeigeStart();
  const h = gezeigt, von = gesamt(p), da = imFilm(), laeuft = h >= p.start && h <= p.ende;
  const nr = Math.min(Math.max(nummer(p, h), 0), von);
  const tage = filmTage(), fehlt = tage.filter(t => t.fehlt).length;
  const los = abstand(h, p.start);
  let oben;
  if (los > 0) oben = `<div class="zaehler">${los} <small>${los === 1 ? T('Tag', 'day') : T('Tage', 'days')} ${T('bis zum Start', 'to go')}</small></div><p>${T(`Am ${mittel(p.start)} geht es los. Du willst sofort anfangen? Dann ändere unter „Projekt“ den ersten Tag.`, `It starts on ${mittel(p.start)}. Want to begin right away? Change the first day under “Project”.`)}</p>`;
  else oben = `<div class="zaehler">${laeuft ? `${T('Tag', 'Day')} ${nr}` : T('Fertig', 'Done')} <small>${laeuft ? `${T('von', 'of')} ${von}` : T(`nach ${von} Tagen`, `after ${von} days`)}</small></div>
    <div class="balken"><i style="width:${nr / von * 100}%"></i></div>
    ${laeuft ? bilder.has(h) ? `<p>${T('Der Clip von heute ist im Kasten.', 'Today’s clip is done.')}</p>` : `<button class="btn haupt" id="aufnehmen"><span class="punkt"></span>${AUFNEHMEN}</button>` : ''}`;
  const monate = [];
  for (let t = p.start.slice(0, 7) + '-01'; t <= p.ende; t = plus(t, 32).slice(0, 7) + '-01') monate.push(t);
  const aktuell = h.slice(0, 7);
  // Der laufende Monat zuerst, dann rückwärts, danach die kommenden
  const folge = [...monate.filter(m => m.slice(0, 7) <= aktuell).reverse(), ...monate.filter(m => m.slice(0, 7) > aktuell)];
  app.innerHTML = `<div class="kopf"><h1>${esc(p.titel)}</h1><button class="btn" id="projekt">${T('Projekt', 'Project')}</button></div>
    <section class="heute">${oben}
      <p class="leise">${clips(da.length)}, ${fehlt ? `${verpasst(fehlt)}, ` : ''}${T('Film bisher', 'film so far')} ${dauer(laenge(tage))}.</p></section>
    <div class="reihe"><button class="btn" id="film" ${da.length ? '' : 'disabled'}>${T('Film machen', 'Make film')}</button>
      <button class="btn" id="erinnern">${T('Erinnerung', 'Reminder')}</button><button class="btn" id="sichern">${T('Sicherung', 'Backup')}</button>
      ${einladung ? '<button class="btn" id="install">' + T('Als App installieren', 'Install as app') + '</button>' : ''}</div>
    ${folge.map(m => monat(m, h)).join('')}`;
  $('projekt').onclick = zeigeProjekt;
  $('film').onclick = sicher(zeigeFilm);
  $('erinnern').onclick = zeigeErinnerung;
  $('sichern').onclick = zeigeSicherung;
  if ($('install')) $('install').onclick = async () => { await einladung.prompt(); einladung = null; zeige(); };
  if ($('aufnehmen')) $('aufnehmen').onclick = () => oeffneKamera(h);
  app.querySelectorAll('[data-tag]').forEach(b => b.onclick = sicher(() => zeigeTag(b.dataset.tag)));
}
function monat(m, h) {
  const versatz = (new Date(m + 'T00:00:00Z').getUTCDay() + 6) % 7;
  let html = '';
  for (let t = m; t.slice(0, 7) === m.slice(0, 7); t = plus(t, 1)) {
    if (t < p.start || t > p.ende) { html += '<span></span>'; continue; }
    const voll = bilder.has(t), z = +t.slice(8), art = voll ? 'voll' : t > h ? 'kommt' : t < h ? 'fehlt' : '';
    const wort = voll ? T('aufgenommen', 'recorded') : t > h ? T('kommt noch', 'still to come') : t < h ? T('verpasst', 'missed') : T('heute', 'today');
    html += `<button class="tag ${art} ${t === h ? 'jetzt' : ''}" ${t !== h && !voll ? 'disabled' : `data-tag="${t}"`} aria-label="${mittel(t)}, ${wort}" ${voll ? `style="background-image:url(${bildUrl(t)})"` : ''}>${z}</button>`;
  }
  return `<section class="monat"><h3>${schreibe(m, { month: 'long', year: 'numeric' })}</h3><div class="gitter">${versatz ? `<span style="grid-column:span ${versatz}"></span>` : ''}${html}</div></section>`;
}

async function zeigeTag(t) {
  const voll = bilder.has(t), jetzt = t === heute(), blob = voll && await db.holeClip(t), url = blob && URL.createObjectURL(blob);
  zeigeDialog(`<div><div><h2>${tagVon(t)}</h2><p class="leise">${lang(t)}</p></div>
    ${url ? `<video src="${url}" controls playsinline loop></video>` : ''}
    ${jetzt ? `<div class="reihe"><button class="btn haupt" id="neuauf">${voll ? T('Neu aufnehmen', 'Record again') : AUFNEHMEN}</button><button class="btn" id="ausgal">${T('Video auswählen', 'Choose a video')}</button></div>` : ''}
    <div class="reihe">${voll ? '<button class="btn weg" id="tagweg">' + T('Löschen', 'Delete') + '</button>' : ''}<button class="btn" data-zu>${T('Schließen', 'Close')}</button></div></div>`, () => url && URL.revokeObjectURL(url));
  if (jetzt) {
    $('neuauf').onclick = () => { dlg.close(); oeffneKamera(t); };
    $('ausgal').onclick = () => { $('videowahl').dataset.ziel = t; $('videowahl').click(); };
  }
  if (voll) $('tagweg').onclick = sicher(async () => {
    if (!await frage(T('Clip löschen?', 'Delete clip?'), jetzt ? T('Du kannst heute noch einen neuen aufnehmen.', 'You can still record a new one today.') : T(`Der ${mittel(t)} gilt dann als verpasster Tag. Nachholen geht nicht.`, `${mittel(t)} will then count as a missed day. You cannot make up for it later.`), T('Löschen', 'Delete'))) return;
    await db.loescheClip(t); bilder.delete(t); vergiss(t); zeige();
  });
}
const tagVon = t => T(`Tag ${nummer(p, t)} von ${gesamt(p)}`, `Day ${nummer(p, t)} of ${gesamt(p)}`);
const vergiss = t => { if (urls.has(t)) { URL.revokeObjectURL(urls.get(t)); urls.delete(t); } };
async function speichere(t, blob, bild) {
  await db.setzeClip(t, blob, bild);
  vergiss(t); bilder.set(t, { bild, gross: blob.size, art: blob.type });
  zeige();
}

/** Vorschaubild aus einem laufenden Video */
function bildAus(v) {
  const f = 320 / Math.max(v.videoWidth, v.videoHeight), c = document.createElement('canvas');
  c.width = Math.round(v.videoWidth * f); c.height = Math.round(v.videoHeight * f);
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  return new Promise((ok, nein) => c.toBlob(b => b ? ok(b) : nein(new Error(T('Kein Vorschaubild', 'No preview image'))), 'image/jpeg', .8));
}
async function bildAusBlob(blob, wann = .5) {
  const v = document.createElement('video'), u = URL.createObjectURL(blob);
  v.muted = v.playsInline = true; v.preload = 'auto';
  try {
    await new Promise((ok, nein) => {
      const uhr = setTimeout(() => nein(new Error(T('Das Video lässt sich nicht abspielen.', 'The video cannot be played.'))), 15000);
      v.onloadeddata = () => { v.currentTime = wann; };
      v.onseeked = () => { clearTimeout(uhr); ok(); };
      v.onerror = () => { clearTimeout(uhr); nein(new Error(T('Das Video lässt sich in diesem Browser nicht lesen.', 'This browser cannot read the video.'))); };
      v.src = u; v.load();
    });
    return await bildAus(v);
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); }
}

/* ---------- Kamera ---------- */
let strom, seite = localStorage.getItem('jahresfilm-kamera') || 'environment', kamTag, kamLauf = 0, recorder;
const ARTEN = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

function oeffneKamera(t) {
  kamTag = t;
  $('kamera').hidden = false; document.body.style.overflow = 'hidden';
  $('kamtitel').textContent = tagVon(t);
  startKamera();
}
function stoppKamera() { kamLauf++; if (recorder?.state === 'recording') recorder.stop(); recorder = null; strom?.getTracks().forEach(s => s.stop()); strom = null; $('sucher').srcObject = null; }
function schliesseKamera() {
  stoppKamera(); raeumeProbe();
  $('kamera').hidden = true; document.body.style.overflow = '';
}
function raeumeProbe() { const v = $('probe'); v.pause(); if (v.src) URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.hidden = true; $('sucher').hidden = false; }

async function startKamera() {
  stoppKamera(); raeumeProbe();
  const lauf = kamLauf, info = t => { $('kaminfo').textContent = t; };
  info(T('Kamera startet …', 'Starting camera …'));
  $('kamfuss').innerHTML = `<button class="btn" id="kamzu">${T('Abbrechen', 'Cancel')}</button>
    <button id="ausloeser" disabled aria-label="${AUFNEHMEN}"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="none" stroke="#fff" stroke-width="3"/><circle class="ring" cx="20" cy="20" r="17" fill="none" stroke="#ff6a3d" stroke-width="3" pathLength="100"/><circle class="kern" cx="20" cy="20" r="13" fill="#ff6a3d"/></svg></button>
    <button class="btn" id="drehen">${T('Drehen', 'Flip')}</button>`;
  $('kamzu').onclick = schliesseKamera;
  $('drehen').onclick = () => { seite = seite === 'user' ? 'environment' : 'user'; localStorage.setItem('jahresfilm-kamera', seite); startKamera(); };
  try {
    if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error('kein Zugriff');
    const video = { facingMode: seite, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
    const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: true };
    let s, stumm = false;
    try { s = await navigator.mediaDevices.getUserMedia({ video, audio }); }
    catch { s = await navigator.mediaDevices.getUserMedia({ video }); stumm = true; }   // ohne Mikrofon geht es auch
    if (lauf !== kamLauf) return s.getTracks().forEach(x => x.stop());
    strom = s;
    const v = $('sucher'); v.srcObject = s;
    v.classList.toggle('spiegel', (s.getVideoTracks()[0].getSettings().facingMode || seite) === 'user');
    await v.play().catch(() => {});
    if (!v.videoWidth) await new Promise(ok => { v.onloadedmetadata = ok; setTimeout(ok, 4000); });
    if (lauf !== kamLauf) return;
    const tipp = () => info([(p.format === 'hoch') !== (v.videoHeight > v.videoWidth) && matchMedia('(pointer: coarse)').matches ? T(`Halte das Gerät ${p.format === 'hoch' ? 'hochkant' : 'quer'}`, `Hold the device ${p.format === 'hoch' ? 'upright' : 'sideways'}`) : '', stumm ? T('Ohne Ton, das Mikrofon ist nicht erlaubt', 'No sound, the microphone is not allowed') : ''].filter(Boolean).join('. '));
    v.onresize = tipp; tipp();
    $('ausloeser').disabled = false;
    $('ausloeser').onclick = () => nimmAuf(lauf);
  } catch (x) {
    if (lauf !== kamLauf) return;
    info(x.name === 'NotAllowedError' ? T('Die Kamera ist nicht erlaubt. Erlaube sie in den Einstellungen des Browsers für diese Seite.', 'The camera is not allowed. Allow it for this page in the browser settings.') : x.name === 'NotReadableError' ? T('Die Kamera wird gerade von einer anderen App benutzt.', 'Another app is using the camera right now.') : T('Es wurde keine Kamera gefunden.', 'No camera was found.'));
  }
}
function nimmAuf(lauf) {
  const teile = [], mimeType = ARTEN.find(a => MediaRecorder.isTypeSupported(a));
  let bild;
  const r = recorder = new MediaRecorder(strom, { mimeType, videoBitsPerSecond: 6e6, audioBitsPerSecond: 128e3 });
  r.ondataavailable = e => { if (e.data.size) teile.push(e.data); };
  r.onerror = e => { fehler(e.error || new Error(T('Die Aufnahme wurde unterbrochen.', 'The recording was interrupted.'))); startKamera(); };
  r.onstart = () => {
    $('ausloeser').classList.add('an'); navigator.vibrate?.(30);
    setTimeout(() => { bild = bildAus($('sucher')).catch(() => null); }, 1200);
    // etwas länger aufnehmen, der Film schneidet genau auf 3 Sekunden
    setTimeout(() => { if (r.state === 'recording') r.stop(); }, SEK * 1000 + 250);
  };
  r.onstop = async () => {
    if (lauf !== kamLauf) return;                 // Kamera wurde zwischendurch geschlossen
    try {
      const blob = new Blob(teile, { type: (r.mimeType || mimeType).split(';')[0] });
      if (!blob.size) throw new Error(T('Die Aufnahme ist leer. Versuch es noch einmal.', 'The recording is empty. Please try again.'));
      navigator.vibrate?.([30, 60, 30]);
      pruefe(blob, await bild || await bildAusBlob(blob));
    } catch (x) { fehler(x); startKamera(); }
  };
  for (const i of ['kamzu', 'drehen']) $(i).style.visibility = 'hidden';
  $('ausloeser').disabled = true;
  r.start();
}
function pruefe(blob, bild) {
  stoppKamera();
  const v = $('probe'); v.src = URL.createObjectURL(blob); v.hidden = false; $('sucher').hidden = true;
  v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
  $('kaminfo').textContent = T('Gefällt dir der Clip?', 'Do you like the clip?');
  $('kamfuss').innerHTML = `<button class="btn" id="nochmal">${T('Noch einmal', 'Try again')}</button><span></span><button class="btn haupt" id="behalten">${T('Behalten', 'Keep')}</button>`;
  $('nochmal').onclick = startKamera;
  $('behalten').onclick = sicher(async () => {
    $('behalten').disabled = true;
    try { await speichere(kamTag, blob, bild); } catch (x) { $('behalten').disabled = false; throw x; }
    schliesseKamera(); melde(T('Clip gespeichert.', 'Clip saved.'));
  });
}

/* ---------- Vorhandenes Video ---------- */
$('videowahl').onchange = sicher(async e => {
  const datei = e.target.files[0], t = e.target.dataset.ziel; e.target.value = '';
  if (!datei) return;
  const url = URL.createObjectURL(datei);
  zeigeDialog(`<div><div><h2>${T(`Welche ${SEK} Sekunden?`, `Which ${SEK} seconds?`)}</h2><p class="leise">${lang(t)}</p></div>
    <video id="wv" src="${url}" muted playsinline preload="auto"></video>
    <label class="feld">${T('Anfang', 'Start')} <input type="range" id="wo" min="0" max="0" step="0.1" value="0" disabled></label>
    <div class="reihe"><button class="btn" data-zu>${T('Abbrechen', 'Cancel')}</button><button class="btn haupt" id="nimm" disabled>${T('Übernehmen', 'Use this')}</button></div></div>`, () => URL.revokeObjectURL(url));
  const v = $('wv'), wo = $('wo'), nimm = $('nimm');
  v.onloadedmetadata = () => { wo.max = Math.max(0, (isFinite(v.duration) ? v.duration : SEK) - SEK); wo.disabled = !(+wo.max > 0); nimm.disabled = false; v.play().catch(() => {}); };
  v.onerror = () => { if (dlg.contains(v)) melde(T('Dieses Video kann der Browser nicht lesen.', 'The browser cannot read this video.')); };
  v.ontimeupdate = () => { if (v.currentTime > +wo.value + SEK) v.currentTime = +wo.value; };
  wo.oninput = () => { v.currentTime = +wo.value; };
  nimm.onclick = async () => {
    nimm.disabled = wo.disabled = true; nimm.textContent = T('Wird geschnitten …', 'Trimming …'); v.pause();
    try {
      const blob = await schneide(datei, +wo.value);
      await speichere(t, blob, await bildAusBlob(blob));
      dlg.close(); melde(T('Clip gespeichert.', 'Clip saved.'));
    } catch (x) {
      fehler(x.message === 'nicht lesbar' ? new Error(T('Dieses Video kann der Browser nicht lesen.', 'The browser cannot read this video.')) : x);
      nimm.disabled = false; nimm.textContent = T('Übernehmen', 'Use this');
    }
  };
});

/* ---------- Film ---------- */
const ja = (n, text) => `<label class="schalter">${text}<input type="checkbox" name="${n}" ${p[n] ? 'checked' : ''}></label>`;
const radio = (n, w, text) => `<label><input type="radio" name="${n}" value="${w}" ${String(p[n]) === String(w) ? 'checked' : ''}><span>${text}</span></label>`;

async function zeigeFilm() {
  const tage = filmTage(), da = imFilm(), letzter = da.at(-1), sek = laenge(tage), fehlt = tage.length - da.length, von = gesamt(p);
  const [alt, altInfo, tonGeht, foto] = await Promise.all([filmDatei(), db.holeMeta('film'), kannTon().catch(() => null), createImageBitmap(bilder.get(letzter).bild)]);
  const geht = 'VideoEncoder' in window && navigator.storage?.getDirectory;
  zeigeDialog(`<form id="ff"><h2>${T('Film machen', 'Make film')}</h2><canvas id="vor"></canvas>
    <div class="zwei"><fieldset><legend>${T('Tageszähler', 'Day counter')}</legend><div class="wahl">${radio('ort', 'unten', T('Unten', 'Bottom'))}${radio('ort', 'oben', T('Oben', 'Top'))}</div></fieldset>
    <fieldset><legend>${T('Qualität', 'Quality')}</legend><div class="wahl">${radio('hoehe', 1080, '1080p')}${radio('hoehe', 720, '720p')}</div></fieldset></div>
    <div>${ja('datum', T('Datum zeigen', 'Show date'))}${ja('linie', T('Fortschrittslinie zeigen', 'Show progress line'))}${ja('ton', T('Ton der Clips behalten', 'Keep the sound of the clips'))}</div>
    <p class="leise" id="schaetz"></p>
    ${!geht ? T('<p><strong>Dieser Browser kann keine Filme erzeugen.</strong> Nimm Chrome, Edge oder ein aktuelles Safari.</p>', '<p><strong>This browser cannot create films.</strong> Use Chrome, Edge or a recent Safari.</p>') : !tonGeht ? T('<p><strong>Der Film wird ohne Ton.</strong> Dieser Browser kann keinen Ton erzeugen. Auf iPhone und iPad geht das ab iOS 26.</p>', '<p><strong>The film will have no sound.</strong> This browser cannot create audio. On iPhone and iPad this works from iOS 26.</p>') : ''}
    <div class="reihe"><button type="button" class="btn" data-zu>${T('Schließen', 'Close')}</button><button class="btn haupt" ${geht ? '' : 'disabled'}>${T('Film erstellen', 'Create film')}</button></div>
    ${alt?.size && altInfo ? '<button type="button" class="btn" id="alt">' + T('Letzten Film ansehen', 'Watch the last film') + '</button>' : ''}</form>`, () => foto.close());
  const f = $('ff');
  const neu = () => {
    p = { ...p, ort: f.ort.value, hoehe: +f.hoehe.value, datum: f.datum.checked, linie: f.linie.checked, ton: f.ton.checked };
    const [b, h] = masse(p.format, 480), c = $('vor'); c.width = b; c.height = h; c.style.maxHeight = '34dvh';
    const x = c.getContext('2d');
    zeichneBild(x, b, h, foto.width, foto.height, (z, ...wo) => z.drawImage(foto, ...wo));
    beschrifte(x, b, h, p, letzter, nummer(p, letzter), von);
    const jetzt = plan(sek, p.hoehe), voll = plan(von * SEK, p.hoehe);
    $('schaetz').textContent = `${clips(da.length)}${fehlt ? ` ${T('und', 'and')} ${verpasst(fehlt)} (${T(`je ${String(LUECKE).replace('.', ',')} s`, `${LUECKE} s each`)})` : ''}, ${dauer(sek)}, ${T('etwa', 'about')} ${mb(jetzt.bytes)}. ${T(`Mit allen ${von} Tagen etwa ${mb(voll.bytes)}, nie mehr als 1 GB.`, `About ${mb(voll.bytes)} with all ${von} days, never more than 1 GB.`)}`;
  };
  neu(); f.onchange = () => { neu(); db.setzeMeta('projekt', p).catch(fehler); };
  f.onsubmit = sicher(async e => { e.preventDefault(); await erstelle(tage, von); });
  if ($('alt')) $('alt').onclick = () => zeigeFertig(alt, altInfo);
}

async function erstelle(tage, von) {
  const stopp = new AbortController(), start = performance.now();
  let wach; const wachBleiben = async () => { try { wach = await navigator.wakeLock?.request('screen'); } catch { /* nicht erlaubt */ } };
  const sichtbar = () => { if (!document.hidden) wachBleiben(); };
  zeigeDialog(`<div><h2>${T('Dein Film entsteht', 'Making your film')}</h2><canvas id="live"></canvas><progress id="fort" max="${tage.length}" value="0"></progress>
    <p id="stand" role="status">${T('Los geht’s …', 'Here we go …')}</p><p class="leise klein">${T('Lass Jahresfilm so lange offen und den Bildschirm an.', 'Keep Jahresfilm open and the screen on until it is done.')}</p>
    <button class="btn" id="halt">${T('Abbrechen', 'Cancel')}</button></div>`, () => stopp.abort());
  dlg.oncancel = e => e.preventDefault();         // Escape soll keine lange Arbeit wegwerfen
  $('halt').onclick = () => dlg.close();
  let runde = start; beschaeftigt = true;
  document.addEventListener('visibilitychange', sichtbar); wachBleiben();
  try {
    await db.setzeMeta('film', null);
    const r = await macheFilm(tage.map(t => ({ ...t, lies: () => db.holeClip(t.tag) })), von, p, $('live'), ({ i, n, neustart }) => {
      if (stopp.signal.aborted) return;
      if (neustart) { runde = performance.now(); $('stand').textContent = T('Der Film würde zu groß. Ich fange mit kleinerer Dateigröße neu an.', 'The film would be too large. Starting again with a smaller file size.'); return; }
      $('fort').value = i;
      const rest = i > 2 ? (performance.now() - runde) / i * (n - i) / 1000 : 0;
      $('stand').textContent = `${T(`Tag ${i + 1} von ${n}`, `Day ${i + 1} of ${n}`)}${rest > 5 ? T(`, noch etwa ${dauer(rest)}`, `, about ${dauer(rest)} left`) : ''}`;
    }, stopp.signal);
    const info = { tage: tage.filter(t => !t.fehlt).length, sekunden: r.sekunden, hoehe: r.hoehe, ohneTon: r.ohneTon, kaputt: r.kaputt };
    await db.setzeMeta('film', info);
    if (!stopp.signal.aborted) zeigeFertig(r.datei, info);
  } catch (x) {
    if (stopp.signal.aborted) return melde(T('Film abgebrochen.', 'Film cancelled.'));
    dlg.close(); throw x;
  } finally { beschaeftigt = false; document.removeEventListener('visibilitychange', sichtbar); wach?.release().catch(() => {}); }
}

/** Teilen-Menü (Handy) oder Herunterladen */
function ausgabe(datei, name) {
  const f = new File([datei], name, { type: datei.type || 'video/mp4' }), url = URL.createObjectURL(f);
  const teilbar = matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] });
  return { url, html: `${teilbar ? '<button class="btn haupt" id="teilen">' + T('Teilen oder sichern', 'Share or save') + '</button>' : ''}<a class="btn ${teilbar ? '' : 'haupt'}" href="${url}" download="${esc(name)}">${T('Herunterladen', 'Download')}</a>`,
    an() { if (teilbar) $('teilen').onclick = () => navigator.share({ files: [f] }).catch(x => { if (x.name !== 'AbortError') melde(T('Teilen klappt hier nicht. Nimm „Herunterladen“.', 'Sharing does not work here. Use “Download”.')); }); } };
}
const dateiname = (art, endung) => `${p.titel.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Jahresfilm'} ${art}${heute()}.${endung}`;
function zeigeFertig(datei, i) {
  const a = ausgabe(new Blob([datei], { type: 'video/mp4' }), dateiname('', 'mp4'));
  zeigeDialog(`<div><h2>${T('Dein Film ist fertig', 'Your film is ready')}</h2><video src="${a.url}" controls playsinline></video>
    <p class="leise">${clips(i.tage - i.kaputt.length)}, ${dauer(i.sekunden)}, ${mb(datei.size)}, ${i.hoehe}p${i.ohneTon ? T(', ohne Ton', ', no sound') : ''}</p>
    ${i.kaputt.length ? `<p>${T('Nicht lesbar und deshalb ausgelassen:', 'Unreadable and therefore left out:')} ${i.kaputt.map(mittel).join(', ')}.</p>` : ''}
    <div class="reihe">${a.html}<button class="btn" data-zu>${T('Schließen', 'Close')}</button></div></div>`, () => setTimeout(() => URL.revokeObjectURL(a.url), 60000));
  a.an();
}

/* ---------- Erinnerung: Termin für den eigenen Kalender ---------- */
function zeigeErinnerung() {
  zeigeDialog(`<form id="er"><h2>${T('Tägliche Erinnerung', 'Daily reminder')}</h2><p>${T('Eine Website darf dich nicht selbst wecken. Deshalb bekommst du einen täglichen Termin für deinen Kalender.', 'A website is not allowed to alert you by itself. That is why you get a daily event for your calendar.')}</p>
    <label class="feld">${T('Uhrzeit', 'Time')}<input type="time" name="zeit" value="${localStorage.getItem('jahresfilm-zeit') || '18:00'}" required></label>
    <div class="reihe"><button type="button" class="btn" data-zu>${T('Abbrechen', 'Cancel')}</button><button class="btn haupt">${T('Kalendertermin holen', 'Get calendar event')}</button></div></form>`);
  $('er').onsubmit = e => {
    e.preventDefault();
    const zeit = e.target.zeit.value, h = heute(), ab = h > p.start ? h : p.start, k = s => s.replace(/[-:]/g, '');
    localStorage.setItem('jahresfilm-zeit', zeit);
    if (ab > p.ende) return melde(T('Der Zeitraum ist schon vorbei.', 'The period is already over.'));
    const text = s => s.replace(/[\\;,]/g, '\\$&');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Jahresfilm//' + T('DE', 'EN'), 'BEGIN:VEVENT', `UID:jahresfilm-${k(p.start)}-${Date.now()}`, `DTSTAMP:${k(new Date().toISOString().slice(0, 19))}Z`,
      `DTSTART:${k(ab)}T${k(zeit)}00`, 'DURATION:PT5M', `RRULE:FREQ=DAILY;COUNT=${abstand(ab, p.ende) + 1}`, `SUMMARY:${text(T(`${SEK} Sekunden für „${p.titel}“`, `${SEK} seconds for “${p.titel}”`))}`, `URL:${location.href.split('#')[0]}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Jahresfilm', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'jahresfilm.ics'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    dlg.close(); melde(T('Öffne die Datei, dann fragt dein Kalender nach.', 'Open the file, then your calendar will ask you.'));
  };
}

/* ---------- Sicherung ---------- */
function zeigeSicherung() {
  const summe = [...bilder.values()].reduce((s, b) => s + b.gross, 0);
  zeigeDialog(`<div><h2>${T('Sicherung', 'Backup')}</h2><p>${T('Deine Clips liegen nur in diesem Browser. Löschst du die Browserdaten oder geht das Gerät kaputt, sind sie weg. Sichere sie am besten einmal im Monat an einem anderen Ort.', 'Your clips exist only in this browser. If you clear the browser data or the device breaks, they are gone. It is best to back them up somewhere else once a month.')}</p>
    <p class="leise">${clips(bilder.size)}, ${mb(summe)}</p>
    <div class="reihe" id="sbtn"><button class="btn haupt" id="mach" ${bilder.size ? '' : 'disabled'}>${T('Sicherung erstellen', 'Create backup')}</button><button class="btn" id="hol">${T('Wiederherstellen', 'Restore')}</button><button class="btn" data-zu>${T('Schließen', 'Close')}</button></div></div>`);
  $('hol').onclick = () => $('zipwahl').click();
  $('mach').onclick = async () => {
    const b = $('mach'), tage = [...bilder.keys()].sort(); b.disabled = true;
    try {
      const { packe } = await import('./zip.js');
      const blob = await packe([{ name: 'projekt.json', lies: () => new Blob([JSON.stringify(p)]) },
        ...tage.flatMap(t => [
          { name: `bilder/${t}.jpg`, lies: () => bilder.get(t).bild },
          { name: `clips/${t}.${bilder.get(t).art === 'video/webm' ? 'webm' : 'mp4'}`, lies: () => db.holeClip(t) }])], n => { b.textContent = `${Math.floor(n / 2)} ${T('von', 'of')} ${tage.length}`; });
      if (!b.isConnected) return;
      const a = ausgabe(blob, dateiname(T('Sicherung ', 'backup '), 'zip'));
      $('sbtn').innerHTML = `${a.html}<button class="btn" data-zu>${T('Schließen', 'Close')}</button>`;
      $('sbtn').querySelector('[data-zu]').onclick = () => dlg.close();
      a.an();
    } catch (x) { fehler(x); b.disabled = false; b.textContent = T('Sicherung erstellen', 'Create backup'); }
  };
}
$('zipwahl').onchange = sicher(async e => {
  const datei = e.target.files[0]; e.target.value = '';
  if (!datei) return;
  const { oeffne } = await import('./zip.js'), m = await oeffne(datei);
  if (!m.has('projekt.json')) throw new Error(T('Das ist keine Jahresfilm-Sicherung.', 'This is not a Jahresfilm backup.'));
  const alt = JSON.parse(await (await m.get('projekt.json')()).text());
  if (!/^\d{4}-\d\d-\d\d$/.test(alt.start) || !/^\d{4}-\d\d-\d\d$/.test(alt.ende)) throw new Error(T('Die Sicherung ist beschädigt.', 'The backup is damaged.'));
  zeigeDialog('<div><h2>' + T('Clips werden geholt', 'Restoring clips') + '</h2><progress id="zf"></progress></div>');
  let neu = 0, da = 0;
  try {
    const clips = [...m.keys()].map(n => n.match(/^clips\/(\d{4}-\d\d-\d\d)\.(mp4|webm)$/)).filter(Boolean);
    if (!p) await db.setzeMeta('projekt', p = { ...VORGABE, titel: String(alt.titel), start: alt.start, ende: alt.ende, format: alt.format === 'quer' ? 'quer' : 'hoch', ort: alt.ort === 'oben' ? 'oben' : 'unten', hoehe: alt.hoehe === 720 ? 720 : 1080, datum: !!alt.datum, linie: !!alt.linie, ton: !!alt.ton });
    if ($('zf')) $('zf').max = clips.length;
    for (const [name, t, art] of clips) {
      if (bilder.has(t)) { da++; continue; }     // vorhandene Clips nie überschreiben
      // echte Kopie anlegen, sonst hinge der Clip an der ZIP-Datei
      const blob = new Blob([await (await m.get(name)()).arrayBuffer()], { type: `video/${art}` });
      const jpg = m.get(`bilder/${t}.jpg`), bild = jpg ? new Blob([await (await jpg()).arrayBuffer()], { type: 'image/jpeg' }) : await bildAusBlob(blob);
      await db.setzeClip(t, blob, bild); bilder.set(t, { bild, gross: blob.size, art: blob.type }); neu++;
      if ($('zf')) $('zf').value = neu + da;
    }
    navigator.storage?.persist?.();
  } finally { dlg.close(); zeige(); }
  melde(`${clips(neu)} ${T('wiederhergestellt', 'restored')}${da ? `, ${da} ${T('waren schon da', 'already there')}` : ''}.`);
});

/* ---------- Start ---------- */
document.addEventListener('visibilitychange', () => {
  if (!$('kamera').hidden) {
    if (document.hidden && strom) stoppKamera();
    else if (!document.hidden && !strom && $('probe').hidden) startKamera();
  } else if (!document.hidden && !dlg.open && gezeigt !== heute()) zeige();
});
setInterval(() => { if (!document.hidden && $('kamera').hidden && !dlg.open && gezeigt !== heute()) zeige(); }, 30000);
addEventListener('beforeunload', e => { if (beschaeftigt) e.preventDefault(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('kamera').hidden && recorder?.state !== 'recording') schliesseKamera(); });
try {
  p = await db.holeMeta('projekt') || null; bilder = await db.alleBilder();
  zeige();
} catch (x) { app.innerHTML = `<h1>Jahresfilm</h1><p>${T('Der Speicher dieses Browsers ist gesperrt. Im privaten Modus kann Jahresfilm keine Clips behalten.', 'The storage of this browser is blocked. Jahresfilm cannot keep clips in private mode.')}</p>`; console.error(x); }
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(console.error);
