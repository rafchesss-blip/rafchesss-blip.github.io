'use strict';
/* ---------- Werkzeug ---------- */
var $ = function (s, w) { return (w || document).querySelector(s); };
var $$ = function (s, w) { return Array.from((w || document).querySelectorAll(s)); };
var an = function (ziel, art, tu, opt) {
  (typeof ziel === 'string' ? $$(ziel) : [ziel]).forEach(function (e) { e.addEventListener(art, tu, opt); });
};
var warte = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
var zufall = function (a, b) { return a + Math.random() * (b - a); };
var ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
var seite = $('#seite'), buehne = $('#buehne'), dialog = $('#fenster');
var hash = function (s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h; };
var glatt = function (s) { return s.toLowerCase().replace(/ü/g, 'ue').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, ''); };

/* ---------- Spielstand ---------- */
var LAGER = 'eier100';
var stand = { gefunden: [], besuche: 0, klicks: 0, tresor: 0, ton: true };
try { Object.assign(stand, JSON.parse(localStorage.getItem(LAGER)) || {}); } catch (e) { /* ohne Speicher geht es auch */ }
function sichern() { try { localStorage.setItem(LAGER, JSON.stringify(stand)); } catch (e) { /* egal */ } }
function hat(id) { return stand.gefunden.indexOf(id) >= 0; }
function zaehlen() {
  $('#zahl').textContent = stand.gefunden.length;
  if (stand.gefunden.length === 99 && !hat('gold')) goldenesEi();
}
var meldungsUhr;
function find(id) {
  if (hat(id)) return false;
  var nr = EIER.findIndex(function (e) { return e[0] === id; });
  if (nr < 0) throw new Error('Unbekanntes Ei: ' + id);
  stand.gefunden.push(id); sichern(); zaehlen();
  var m = $('#meldung');
  m.innerHTML = '<b></b><span></span>';
  m.firstChild.textContent = EIER[nr][1];
  m.lastChild.textContent = 'Nummer ' + (nr + 1) + '. Du hast jetzt ' + stand.gefunden.length + ' von 100.';
  /* ein offenes Dialogfenster liegt über allem, also muss die Meldung mit hinein */
  (dialog.open ? dialog : document.body).appendChild(m);
  void m.offsetWidth;
  m.classList.add('da');
  clearTimeout(meldungsUhr);
  meldungsUhr = setTimeout(function () { m.classList.remove('da'); }, 3800);
  melodie([660, 880, 1320], 0.09, 'triangle');
  return true;
}

/* ---------- Ton ---------- */
var audio;
function ac() {
  if (!audio) { var A = window.AudioContext || window.webkitAudioContext; if (A) audio = new A(); }
  if (audio && audio.state === 'suspended') audio.resume();
  return audio;
}
function ton(freq, dauer, form, start, laut) {
  if (!stand.ton) return;
  var a = ac(); if (!a) return;
  var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + (start || 0);
  o.type = form || 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(laut || 0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + dauer);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dauer);
}
function melodie(noten, takt, form) { noten.forEach(function (f, i) { if (f) ton(f, takt * 1.6, form, i * takt); }); }
function rauschen(dauer, laut) {
  if (!stand.ton) return;
  var a = ac(); if (!a) return;
  var b = a.createBuffer(1, a.sampleRate * dauer, a.sampleRate), d = b.getChannelData(0);
  for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
  var s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 700; g.gain.value = laut || 0.5;
  s.buffer = b; s.connect(f).connect(g).connect(a.destination); s.start();
}
function tonKnopf() {
  $('#ton').textContent = stand.ton ? 'Ton ist an' : 'Ton ist aus';
  $('#ton').setAttribute('aria-pressed', stand.ton);
}
an('#ton', 'click', function () { stand.ton = !stand.ton; sichern(); tonKnopf(); if (!stand.ton) radioStumm(); });

/* ---------- Anzeigen ---------- */
var rufUhr;
function ruf(text, ms) {
  var r = $('#ruf'); r.textContent = text; r.classList.add('da');
  clearTimeout(rufUhr); rufUhr = setTimeout(function () { r.classList.remove('da'); }, ms || 2200);
}
function klasse(el, name, ms) { el.classList.add(name); setTimeout(function () { el.classList.remove(name); }, ms); }
function requisit(html, stil, ms) {
  var d = document.createElement('div'); d.innerHTML = html; Object.assign(d.style, stil || {});
  buehne.appendChild(d); if (ms) setTimeout(function () { d.remove(); }, ms);
  return d;
}
var fensterZu = null;
function fenster(titel, inhalt, beimSchliessen) {
  if (dialog.open) dialog.close();
  $('#f-titel').textContent = titel;
  var i = $('#f-inhalt'); i.innerHTML = '';
  if (typeof inhalt === 'string') i.innerHTML = inhalt; else i.appendChild(inhalt);
  fensterZu = beimSchliessen || null;
  dialog.showModal();
  return i;
}
an(dialog, 'close', function () {
  document.body.appendChild($('#meldung'));
  var f = fensterZu; fensterZu = null; if (f) f();
});
an(dialog, 'click', function (e) { if (e.target === dialog) dialog.close(); });
function frage(titel, html, loesungen, richtig, falsch) {
  var i = fenster(titel, html + '<form class="antwort"><input type="text" aria-label="Deine Antwort" autocomplete="off" spellcheck="false"><button class="los">Prüfen</button></form><p class="urteil" role="status"></p>');
  var f = $('.antwort', i), feld = $('input', f);
  feld.focus();
  an(f, 'submit', function (e) {
    e.preventDefault();
    if (loesungen.indexOf(hash(glatt(feld.value))) >= 0) richtig(i);
    else { $('.urteil', i).textContent = falsch || 'Das stimmt noch nicht.'; feld.select(); ton(140, 0.3, 'sawtooth'); }
  });
}

/* ---------- Teilchen auf der Leinwand ---------- */
var leinwand = $('#fx'), stift = leinwand.getContext('2d'), teile = [], maler = [], laeuft = false;
function mass() { leinwand.width = innerWidth; leinwand.height = innerHeight; }
mass();
function bild(t) {
  stift.clearRect(0, 0, leinwand.width, leinwand.height);
  maler = maler.filter(function (m) { return m(stift, t) !== false; });
  teile = teile.filter(function (p) {
    p.x += p.vx; p.y += p.vy; p.vy += p.g; p.r += p.vr; p.leben--;
    stift.save(); stift.translate(p.x, p.y); stift.rotate(p.r);
    stift.globalAlpha = Math.min(1, p.leben / 20);
    if (p.z) { stift.font = p.s + 'px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif'; stift.textAlign = 'center'; stift.fillStyle = p.f; stift.fillText(p.z, 0, 0); }
    else { stift.fillStyle = p.f; stift.fillRect(-p.s / 2, -p.s / 3, p.s, p.s / 1.5); }
    stift.restore();
    return p.leben > 0 && p.y < leinwand.height + 80;
  });
  if (teile.length || maler.length) requestAnimationFrame(bild);
  else { laeuft = false; stift.clearRect(0, 0, leinwand.width, leinwand.height); }
}
function los() { if (!laeuft) { laeuft = true; requestAnimationFrame(bild); } }
var FARBEN = ['#FFC02E', '#B3214F', '#3E7D4F', '#3D7BD9', '#FFFFFF', '#23285A'];
function regen(zeichen, anzahl, groesse, tempo) {
  if (ruhig) anzahl = Math.ceil(anzahl / 4);
  for (var i = 0; i < anzahl; i++) teile.push({
    x: zufall(0, innerWidth), y: zufall(-innerHeight, -20), vx: zufall(-0.6, 0.6), vy: tempo || zufall(3, 6), g: 0.01,
    r: zufall(-1, 1), vr: zufall(-0.03, 0.03), leben: 520, s: zufall(0.7, 1.2) * (groesse || 34),
    z: zeichen ? zeichen[i % zeichen.length] : null, f: FARBEN[i % FARBEN.length]
  });
  los();
}
function spritzen(x, y, anzahl, zeichen, kraft) {
  if (ruhig) anzahl = Math.ceil(anzahl / 4);
  for (var i = 0; i < anzahl; i++) {
    var w = zufall(0, 6.283), k = zufall(2, kraft || 9);
    teile.push({ x: x, y: y, vx: Math.cos(w) * k, vy: Math.sin(w) * k - 3, g: 0.25, r: 0, vr: zufall(-0.2, 0.2), leben: 90, s: zeichen ? 28 : zufall(6, 16), z: zeichen ? zeichen[i % zeichen.length] : null, f: FARBEN[i % FARBEN.length] });
  }
  los();
}
function mitte(el) { var r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }

/* ---------- Kopfzeile: Zettel, Draht, Zähler ---------- */
var drahtFest = false, zieht = null, drahtPfad = [$('#draht-dick'), $('#draht-linie')];
function klemme(z) { var r = z.getBoundingClientRect(); return [r.left + r.width / 2 + scrollX, r.top + scrollY + 6]; }
function drahtMalen(a, b) {
  var tief = Math.max(a[1], b[1]) + 60 + Math.abs(a[0] - b[0]) * 0.08;
  var d = a && b ? 'M' + a + 'C' + [a[0], tief, b[0], tief, b[0], b[1]].join(' ') : '';
  drahtPfad.forEach(function (p) { p.setAttribute('d', d); });
}
function drahtWeg() {
  drahtPfad.forEach(function (p) { p.removeAttribute('d'); });
  drahtFest = false; $('#draht').classList.remove('fest'); $('#zaehler').classList.remove('strom');
}
function drahtSetzen() {
  drahtFest = true; drahtMalen(klemme($('#zettel-plus')), klemme($('#zettel-minus')));
  $('#draht').classList.add('fest'); $('#zaehler').classList.add('strom');
  ton(90, 0.5, 'sawtooth'); ton(1800, 0.08, 'square', 0.05);
  spritzen.apply(null, mitte($('#zaehler')).concat([14]));
}
an('.zettel', 'pointerdown', function (e) {
  if (drahtFest || e.button) return;
  zieht = e.currentTarget; e.preventDefault();
});
an(document, 'pointermove', function (e) { if (zieht) drahtMalen(klemme(zieht), [e.pageX, e.pageY]); });
an(document, 'pointerup', function (e) {
  if (!zieht) return;
  var unten = document.elementFromPoint(e.clientX, e.clientY), ziel = unten && unten.closest('.zettel');
  if (ziel && ziel !== zieht) drahtSetzen(); else drahtWeg();
  zieht = null;
});
an(document, 'pointercancel', function () { if (zieht) { zieht = null; drahtWeg(); } });
/* Mit der Tastatur: erst den einen Zettel, dann den anderen bestätigen */
var tastenZettel = null;
an('.zettel', 'click', function (e) {
  if (e.detail || drahtFest) return;
  if (tastenZettel && tastenZettel !== e.currentTarget) { drahtSetzen(); tastenZettel = null; } else tastenZettel = e.currentTarget;
});
an('.klammer', 'dblclick', function (e) {
  drahtWeg(); klasse(e.target.parentNode, 'ab', 2600); melodie([500, 400, 300, 200], 0.1); find('klammer');
});
an('#draht-dick', 'dblclick', function () { drahtWeg(); ton(2400, 0.06, 'square'); ruf('Schnipp!'); find('schnipp'); });
an('#zaehler', 'click', function (e) {
  if (!drahtFest) { ruf('Kein Strom.', 1300); ton(110, 0.15, 'square'); return; }
  spritzen(e.clientX || innerWidth / 2, e.clientY || 300, 50, ['⚡', '✨']); melodie([220, 440, 880, 1760], 0.07, 'square');
  ruf('Der Zähler hat Strom!'); find('strom');
});
var einsKlicks = 0;
an('#eins', 'click', function () {
  if (++einsKlicks < 3) { ton(200 + einsKlicks * 60, 0.1); return; }
  einsKlicks = 0; klasse($('#eins'), 'um', 3200); setTimeout(function () { rauschen(0.3, 0.6); }, 500); find('eins');
});
var geschluepft = [0, 0];
$$('.null').forEach(function (n, i) {
  an(n, 'click', function () {
    if (geschluepft[i] >= 3) return;
    geschluepft[i]++; ton(700 + geschluepft[i] * 200, 0.06, 'square');
    var risse = ['M24 56l12 10 12-12', 'M24 56l12 10 12-12 14 12 12-10', ''];
    if (geschluepft[i] < 3) {
      var p = $('.riss', n) || n.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
      p.setAttribute('class', 'riss'); p.setAttribute('d', risse[geschluepft[i] - 1]);
      p.setAttribute('fill', 'none'); p.setAttribute('stroke', '#23285A'); p.setAttribute('stroke-width', 5);
    } else {
      n.innerHTML = '<circle cx="50" cy="66" r="32" fill="#FFC02E"/><circle cx="40" cy="58" r="4"/><circle cx="60" cy="58" r="4"/><path d="M43 66h14l-7 9z" fill="#F08A24"/><path d="M5 78l15-12 15 12 15-12 15 12 15-12 15 12c0 28-20 48-45 48S5 106 5 78z" fill="#fff" stroke="#23285A" stroke-width="6"/>';
      melodie([1800, 2200, 1900], 0.08); spritzen.apply(null, mitte(n).concat([12]));
      if (geschluepft[0] >= 3 && geschluepft[1] >= 3) { ruf('Piep! Piep!'); find('nullen'); }
    }
  });
});

/* ---------- Sammelalbum ---------- */
var STUFEN = ['', 'leicht', 'mittel', 'schwer', 'ultra'];
an('#album-knopf', 'click', function () {
  var k = document.createElement('div');
  k.innerHTML = '<p id="ei-name" role="status">Klick auf ein buntes Ei, dann siehst du, welches es ist.</p><div class="album"></div>';
  EIER.forEach(function (ei, i) {
    var b = document.createElement('button'), da = hat(ei[0]);
    b.type = 'button'; b.textContent = i + 1;
    b.setAttribute('aria-label', 'Ei ' + (i + 1) + (da ? ', ' + ei[1] : ', noch nicht gefunden'));
    if (da) { b.className = 'hat s' + ei[2]; b.title = ei[1]; }
    b.onclick = function () {
      $$('.album button', k).forEach(function (x) { x.removeAttribute('aria-current'); });
      b.setAttribute('aria-current', 'true');
      $('#ei-name', k).textContent = 'Nummer ' + (i + 1) + ': ' + (da ? ei[1] + ' (' + STUFEN[ei[2]] + ')' : 'noch nicht gefunden');
    };
    $('.album', k).appendChild(b);
  });
  fenster('Sammelalbum: ' + stand.gefunden.length + ' von 100', k);
});

/* ---------- Von vorne anfangen ---------- */
var loeschenSicher = false;
an('#neu', 'click', function (e) {
  if (!loeschenSicher) { loeschenSicher = true; e.target.textContent = 'Wirklich alle Eier löschen? Noch mal klicken.'; return; }
  try { localStorage.removeItem(LAGER); } catch (x) { /* egal */ }
  location.reload();
});

/* ---------- Beispiele und Text ---------- */
an('#beispiel', 'click', function (e) { spritzen(e.clientX || innerWidth / 2, e.clientY || 400, 30); find('knopf'); });
$$('.suppe').forEach(function (p) {
  Array.from(p.childNodes).forEach(function (n) {
    if (n.nodeType !== 3) return;
    var f = document.createDocumentFragment();
    Array.from(n.data).forEach(function (c) {
      if (!/[a-zäöüß]/i.test(c)) { f.appendChild(document.createTextNode(c)); return; }
      var s = document.createElement('span'); s.className = 'b'; s.textContent = c; f.appendChild(s);
    });
    p.replaceChild(f, n);
  });
});
var suppe = '';
an('.suppe', 'click', function (e) {
  if (!e.target.classList.contains('b') || e.target.classList.contains('an')) return;
  var c = e.target.textContent.toLowerCase(), wort = 'eastereggs';
  if (c !== wort[suppe.length]) {
    $$('.suppe .an').forEach(function (x) { x.classList.remove('an'); });
    if (suppe) ton(150, 0.15, 'square');
    suppe = '';
    if (c !== 'e') return;
  }
  suppe += c; e.target.classList.add('an'); ton(400 + suppe.length * 70, 0.12);
  if (suppe === wort) {
    suppe = ''; ruf('E A S T E R E G G S'); regen(['🔤', '🥚'], 40); find('buchstaben');
    setTimeout(function () { $$('.suppe .an').forEach(function (x) { x.classList.remove('an'); }); }, 2500);
  }
});
an('#punkt', 'click', function (e) { spritzen(e.clientX, e.clientY, 40); ruf('Punkt gefunden. Punkt.'); find('punkt'); });
an('#feler', 'click', function (e) { e.target.textContent = 'Fehler'; ruf('Danke fürs Korrigieren!'); find('feler'); });
an(document, 'selectionchange', function () { if (String(getSelection()).toLowerCase().indexOf('unsichtbar markiert') >= 0) find('unsichtbar'); });
an(document, 'copy', function () { ruf('Beim Abschreiben erwischt!', 1600); find('kopiert'); });
an(document, 'paste', function () { spritzen(innerWidth / 2, innerHeight / 2, 16, ['📋']); find('eingefuegt'); });

/* ---------- Bilder ---------- */
var bildKlick = function (name, tu) { an('[data-k="' + name + '"]', 'click', tu); };
an('.osterei', 'click', function (e) {
  var x = mitte(e.currentTarget); spritzen(x[0], x[1], 40, ['🐣', '🌷', '✨']); melodie([523, 659, 784, 1046], 0.1);
  find(e.currentTarget.id);
});
bildKlick('mond', function () {
  var h = $('#mond-hinten'), zu = h.getAttribute('visibility') === 'hidden';
  h.setAttribute('visibility', zu ? 'visible' : 'hidden'); ton(260, 0.5); find('mond');
});
var sterne = [];
an('.stern', 'click', function (e) {
  var s = e.currentTarget; if (sterne.indexOf(s) >= 0) return;
  sterne.push(s); ton(600 + sterne.length * 110, 0.3);
  $('#sternlinie').setAttribute('points', sterne.map(function (x) { return x.dataset.x + ',' + x.dataset.y; }).join(' '));
  if (sterne.length === 7) {
    ruf('Das Große Huhn'); find('sterne');
    setTimeout(function () { sterne = []; $('#sternlinie').setAttribute('points', ''); }, 6000);
  }
});
bildKlick('ufo', function () {
  var u = $('#ufo'); if (u.classList.contains('gross')) return;
  u.classList.add('gross'); $('#ufo-gross').setAttribute('visibility', 'visible'); $('#ufo-punkt').setAttribute('visibility', 'hidden');
  $('#strahl').setAttribute('opacity', '.6'); $('#kuh').classList.add('weg-ist-sie');
  melodie([300, 340, 380, 430, 480, 540, 600, 670, 750, 840], 0.22, 'sine'); ruf('Muh?!', 2600); find('ufo');
  setTimeout(function () {
    u.classList.remove('gross'); $('#ufo-gross').setAttribute('visibility', 'hidden'); $('#ufo-punkt').setAttribute('visibility', 'visible');
    $('#strahl').setAttribute('opacity', '0'); $('#kuh').classList.remove('weg-ist-sie');
  }, 5000);
});
var gackern = 0;
bildKlick('henne', function () {
  ton(500, 0.07, 'sawtooth'); ton(780, 0.12, 'sawtooth', 0.09);
  if (++gackern % 5) return;
  var n = gackern / 5 - 1;
  $('#nest').insertAdjacentHTML('beforeend', '<ellipse cx="' + (186 - (n % 5) * 17) + '" cy="286" rx="8" ry="10" fill="#fff" stroke="#23285A" stroke-width="2"/>');
  if (n >= 4) { gackern = 0; $('#nest').innerHTML = ''; }
  ruf('Ein Ei!', 1400); find('legehenne');
});
bildKlick('sonne', function () { $('#brille').setAttribute('visibility', 'visible'); melodie([392, 494, 587], 0.12); find('sonne'); });
bildKlick('tor', function () {
  ton(180, 0.12, 'square'); ton(180, 0.12, 'square', 0.2);
  frage('Wer klopft da?', '<p>Eine Stimme hinter der Stalltür gackert:</p><p>„Hier kommt nur rein, wer zählen kann. Wie viele Hühnerbeine berühren auf diesem Bild gerade den Boden?“</p>', [177564], function () {
    dialog.close(); regen(['🐔', '🐓', '🐤'], 40); ruf('Komm rein!'); find('beine');
  }, 'Leises Kichern. Schau dir jedes Huhn noch mal an.');
});
bildKlick('stoepsel', function () { klasse($('#p-aqua'), 'leer', 6500); melodie([400, 350, 300, 260, 220, 180, 150], 0.3); ruf('Blubb.'); find('stoepsel'); });
bildKlick('truhe', function () {
  frage('Die Schatztruhe', '<p>Ein Schloss mit drei Rädchen. Vor den Rädchen kleben Punkte: erst ein dunkelblauer, dann ein roter, dann ein gelber.</p>', [193353715], function () {
    dialog.close(); regen(['🪙', '💎', '👑'], 60); ruf('Gold!'); find('truhe');
  }, 'Es klickt, aber der Deckel klemmt. Was gibt es im Aquarium in genau diesen Farben?');
});
bildKlick('dino', dinoSpiel);
bildKlick('notiz', function (e) { e.stopPropagation(); $('#notiz').classList.add('ab'); rauschen(0.25, 0.3); });
bildKlick('kuehl', function () { $('#p-kueche').classList.toggle('offen'); ton(300, 0.1); find('pinguin'); });
var grad = 180;
bildKlick('ofen', function () {
  grad += 80; if (grad > 500) grad = 180;
  $('#grad').textContent = grad + '°';
  $('#ofenfenster').setAttribute('fill', { 180: '#3A3F55', 260: '#8A4A2B', 340: '#C8622A', 420: '#F08A24', 500: '#FF3B1F' }[grad]);
  ton(100 + grad, 0.15);
  if (grad === 500) { var m = mitte($('#ofenfenster')); spritzen(m[0], m[1], 30, ['💨', '🔥']); ruf('Angebrannt.'); find('ofen'); }
});
bildKlick('pfanne', function () { $('#ei-pfanne').setAttribute('visibility', 'visible'); rauschen(1.2, 0.25); find('spiegelei'); });
bildKlick('karton', memory);
bildKlick('lampe', function () {
  $('#lampe').setAttribute('fill', '#FFC02E');
  $('#kegel').animate([{ opacity: 0 }, { opacity: 0.8 }, { opacity: 0.2 }, { opacity: 0.8 }, { opacity: 0 }], { duration: 5000 });
  setTimeout(function () { $('#lampe').setAttribute('fill', '#59618F'); }, 5000);
  ton(80, 1.4, 'sawtooth'); find('licht');
});
bildKlick('flasche', function () {
  if (hat('flasche')) { wasserPost(); return; }
  frage('Flaschenpost', '<p>Auf dem Zettel steht:</p><p>„Ein Haus ohne Tür und ohne Fenster. Wer hinein will, muss die Wand zerschlagen. Drinnen wohnt eine gelbe Kugel. Was bin ich?“</p>', [5860777, 165311563, 163996319], function () { find('flasche'); wasserPost(); });
});
function wasserPost() {
  fenster('Flaschenpost', '<p>Richtig, ein Ei. Auf der Rückseite steht noch mehr:</p><p>„An alle, die sein Fenster beobachten: Der Leuchtturmwärter morst rückwärts. Und vorher schiebt er jeden Buchstaben im Alphabet weiter, einmal für jeden roten Streifen an seinem Turm. Wer sein Wort kennt, soll es einfach auf der Seite tippen.“</p>');
}
an('#p-turm', 'click', function (e) {
  if (e.target.closest('svg') || $('#p-turm').classList.contains('gerade')) return;
  $('#p-turm').classList.add('gerade'); ton(300, 0.1, 'square'); ruf('Ah. Viel besser.'); find('schief');
});
bildKlick('nase', function () { klasse($('#nase'), 'ab', 3500); ruf('Hatschi!', 1400); rauschen(0.4, 0.4); find('schneemann'); });
var lichter = [0, 0, 0, 0, 0, 0, 0, 0, 0];
an('.fenster', 'click', function (e) {
  var f = +e.target.dataset.f, z = Math.floor(f / 3), s = f % 3;
  lichter = lichter.map(function (v, i) {
    return Math.abs(Math.floor(i / 3) - z) + Math.abs(i % 3 - s) <= 1 ? 1 - v : v;
  });
  $$('.fenster').forEach(function (x, i) { x.setAttribute('fill', lichter[i] ? '#FFC02E' : '#3A4170'); });
  ton(350 + f * 40, 0.08);
  if (lichter.every(Boolean)) { ruf('Alle sind zu Hause.'); find('fenster'); }
});
var ampel = [];
an('.lampe', 'click', function (e) {
  ampel.push(e.target.dataset.a); ampel = ampel.slice(-3); ton(440 + ampel.length * 60, 0.1);
  if (ampel.join() === 'rot,gelb,gruen') { ruf('Gute Fahrt!'); requisit('🚗', { left: '-120px', bottom: '8%', fontSize: '90px' }, 3200).animate([{ transform: 'translateX(0) scaleX(-1)' }, { transform: 'translateX(' + (innerWidth + 240) + 'px) scaleX(-1)' }], 3000); find('ampel'); }
});
an('.bild', 'contextmenu', function (e) {
  e.preventDefault(); $$('.menue').forEach(function (m) { m.remove(); });
  var b = e.currentTarget, m = document.createElement('div'); m.className = 'menue';
  m.innerHTML = '<button type="button">Bild klauen</button><button type="button">Doch nicht</button>';
  m.style.left = Math.min(e.pageX, innerWidth - 170) + 'px'; m.style.top = e.pageY + 'px';
  document.body.appendChild(m);
  m.firstChild.onclick = function () { klasse(b, 'geklaut', 5000); melodie([900, 600, 900, 600, 900, 600], 0.25, 'sawtooth'); ruf('Haltet den Dieb!'); find('dieb'); };
});
an(document, 'click', function () { $$('.menue').forEach(function (m) { m.remove(); }); });

/* Der Leuchtturmwärter */
var MORSE = { E: '.', G: '--.', I: '..', L: '.-..', P: '.--.', W: '.--', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....' };
function takte(text, wortEnde) {
  var r = [];
  text.split('').forEach(function (c) {
    if (c === ' ') { r.push([0, 6]); return; }
    MORSE[c].split('').forEach(function (z) { r.push([1, z === '.' ? 1 : 3], [0, 1]); });
    r.push([0, 2]);
  });
  r.push([0, wortEnde]); return r;
}
(async function () {
  var plan = takte('IPELGW', 14), f = $('#morsefenster');
  for (;;) for (var i = 0; i < plan.length; i++) { f.setAttribute('fill', plan[i][0] ? '#FFE07A' : '#3A3F55'); await warte(plan[i][1] * 320); }
})();

/* ---------- Opas Fernseher: Kassetten mit Hinweisen ---------- */
var glotze = $('#film').getContext('2d'), filmName = null, filmStart = 0, legtEin = false;
function schrift(c, text, y, groesse, farbe) { c.font = '700 ' + groesse + 'px "Trebuchet MS",Ubuntu,sans-serif'; c.textAlign = 'center'; c.fillStyle = farbe || '#fff'; c.fillText(text, 160, y); }
function flaeche(c, farbe, x, y, w, h) { c.fillStyle = farbe; c.fillRect(x, y, w, h); }
function kreis(c, farbe, x, y, r) { c.fillStyle = farbe; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
function mensch(c, x, y, hemd, arme) {
  flaeche(c, hemd, x - 11, y - 44, 22, 28); flaeche(c, '#23285A', x - 10, y - 16, 8, 16); flaeche(c, '#23285A', x + 2, y - 16, 8, 16);
  kreis(c, '#F2C9A0', x, y - 56, 12); c.strokeStyle = hemd; c.lineWidth = 6; c.beginPath();
  c.moveTo(x - 11, y - 40); c.lineTo(x - 22, y - (arme ? 60 : 24)); c.moveTo(x + 11, y - 40); c.lineTo(x + 22, y - (arme ? 60 : 24)); c.stroke();
}
/* Jeder Film bekommt die Zeit in Sekunden und dauert 12 Sekunden, dann beginnt er von vorn */
var FILME = {
  matrix: function (c, t) {
    flaeche(c, '#000c04', 0, 0, 320, 240); c.font = '14px monospace'; c.textAlign = 'left';
    for (var i = 0; i < 23; i++) for (var j = 0; j < 9; j++) { var y = Math.floor(t * (5 + i % 4) + i * 7) % 26 - j; c.fillStyle = j ? 'rgba(90,255,130,' + (0.8 - j / 11) + ')' : '#fff'; c.fillText('01ZX7K3'[(i * 5 + y + 70) % 7], i * 14, y * 14); }
    if (t > 3) { flaeche(c, 'rgba(0,12,4,.8)', 40, 62, 240, 100); c.lineCap = 'round'; c.lineWidth = 24; [['#E2263C', 100], ['#3D7BD9', 200]].forEach(function (p) { c.strokeStyle = p[0]; c.beginPath(); c.moveTo(p[1] - 14, 104); c.lineTo(p[1] + 14, 104); c.stroke(); }); c.lineCap = 'butt'; }
  },
  apfel: function (c, t) {
    flaeche(c, '#A9DBEE', 0, 0, 320, 240); flaeche(c, '#6DAA52', 0, 170, 320, 70); flaeche(c, '#7A4D2A', 196, 70, 24, 104);
    [[170, 60], [208, 40], [246, 62], [208, 74]].forEach(function (p) { kreis(c, '#3E7D4F', p[0], p[1], 38); });
    mensch(c, 150, 184, '#B3214F'); kreis(c, '#fff', 141, 124, 6); kreis(c, '#fff', 159, 124, 6); kreis(c, '#fff', 150, 118, 7);
    var u = t % 6, y = u < 2 ? 84 : Math.min(114, 84 + (u - 2) * (u - 2) * 120), x = 150;
    if (u > 2.5) { x = 150 - Math.min(1, (u - 2.5) * 2) * 40; y = Math.min(178, 114 + (u - 2.5) * (u - 2.5) * 160); }
    kreis(c, '#D8263C', x, y, 8); if (u > 2.5 && u < 3.6) schrift(c, 'Bonk!', 90, 22, '#23285A');
    
  },
  raeuber: function (c, t) {
    flaeche(c, '#2B2F63', 0, 0, 320, 240); kreis(c, '#F6F0D2', 48, 40, 18); flaeche(c, '#C99A55', 0, 180, 320, 60);
    c.fillStyle = '#7A6A5C'; c.beginPath(); c.moveTo(140, 182); c.lineTo(170, 50); c.lineTo(240, 24); c.lineTo(320, 60); c.lineTo(320, 182); c.fill();
    var auf = Math.max(0, Math.min(1, (t - 6) / 2)); flaeche(c, '#FFC02E', 198, 92, 72, 90);
    [[212, 172], [232, 166], [252, 174]].forEach(function (p) { kreis(c, '#FFF0A8', p[0], p[1], 9); });
    flaeche(c, '#5E5046', 198, 92, 36 * (1 - auf), 90); flaeche(c, '#54473E', 270 - 36 * (1 - auf), 92, 36 * (1 - auf), 90);
    mensch(c, 84, 200, '#3E7D4F', t > 3); flaeche(c, '#fff', 71, 126, 26, 12);
    if (t > 3) { flaeche(c, '#fff', 14, 66, 150, 36); schriftLinks(c, '… öffne dich!', 30, 90); }
  },
  rechner: function (c, t) {
    flaeche(c, '#0B1D3A', 0, 0, 320, 240); flaeche(c, '#B9C2D8', 60, 14, 200, 120); flaeche(c, '#06210F', 74, 26, 172, 92); flaeche(c, '#8E97B5', 40, 140, 240, 22);
    for (var i = 0; i < 12; i++) kreis(c, Math.sin(t * 5 + i * 2) > 0 ? '#FFC02E' : '#59618F', 58 + i * 18.5, 151, 5);
    if (t < 7) { schrift(c, 'Rechne' + '....'.slice(0, Math.floor(t * 2) % 5), 66, 20, '#7DF09A'); schrift(c, Math.floor(t * 1071429) + ' Jahre', 96, 16, '#7DF09A'); }
    else { schrift(c, 'Fertig!', 56, 18, '#7DF09A'); schrift(c, '? ?', 98, 34, '#7DF09A'); }
    schrift(c, 'Was ist die Antwort auf das', 188, 17); schrift(c, 'Leben, das Universum', 208, 17); schrift(c, 'und den ganzen Rest?', 228, 17);
  },
  handy: function (c, t) {
    flaeche(c, '#FFC9D6', 0, 0, 320, 240); flaeche(c, '#23285A', 90, 6, 140, 190); flaeche(c, '#9DBB6A', 104, 22, 112, 84);
    for (var i = 0; i < 9; i++) flaeche(c, '#D9DEE6', 108 + i % 3 * 38, 118 + Math.floor(i / 3) * 24, 28, 16);
    var weg = []; for (i = 0; i < 12; i++) weg.push([i, 1]); for (i = 1; i < 8; i++) weg.push([11, 1 + i]); for (i = 1; i < 12; i++) weg.push([11 - i, 8]); for (i = 1; i < 7; i++) weg.push([0, 8 - i]);
    var kopf = Math.floor(t * 6), lang = 4 + Math.floor(t / 2);
    for (i = 0; i < lang; i++) { var p = weg[(kopf - i + weg.length * 3) % weg.length]; flaeche(c, '#1E2B12', 108 + p[0] * 9, 24 + p[1] * 8.5, 8, 7.5); }
    var f = weg[(Math.floor(t / 2 + 1) * 12 + 3) % weg.length]; kreis(c, '#1E2B12', 112 + f[0] * 9, 28 + f[1] * 8.5, 3.5);
  }
};
/* Echtes Video: kontrollierte Sprengung, Cape Hatteras National Seashore, 2020, gemeinfrei (Wikimedia Commons).
   Der Filter macht daraus eine alte, ausgeleierte Videokassette. */
var knallVideo = null, klein = document.createElement('canvas');
klein.width = 160; klein.height = 120;
function videoStart() {
  if (!knallVideo) {
    knallVideo = document.createElement('video'); knallVideo.src = 'boom.webm'; knallVideo.playsInline = true;
    /* Ton nur beim ersten Durchlauf, danach stumm weiter */
    an(knallVideo, 'ended', function () { if (filmName !== 'boom') return; knallVideo.muted = true; knallVideo.currentTime = 0; knallVideo.play().catch(function () {}); });
  }
  knallVideo.currentTime = 0; knallVideo.volume = 0.6; knallVideo.muted = !stand.ton;
  knallVideo.play().catch(function () { knallVideo.muted = true; knallVideo.play().catch(function () {}); });
}
function videoStop() { if (knallVideo) knallVideo.pause(); }
FILME.boom = function (c) {
  var v = knallVideo, k = klein.getContext('2d'), t = performance.now() / 1000;
  flaeche(c, '#111', 0, 0, 320, 240);
  if (!v || v.readyState < 2) { schrift(c, 'Band wird gespult …', 126, 18); return; }
  if (v.paused && !v.ended) v.play().catch(function () {});
  k.drawImage(v, 80, 0, 480, 360, 0, 0, 160, 120);
  /* zittern, Zeilen verschieben, Farben laufen auseinander */
  var ruck = ruhig ? 0 : Math.sin(t * 9) * 1.2;
  c.drawImage(klein, ruck, 0, 320, 240);
  c.globalAlpha = 0.35; c.globalCompositeOperation = 'lighten'; c.drawImage(klein, ruck + 5, 0, 320, 240);
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  var band = (t * 46) % 300 - 40;
  for (var i = 0; i < 24; i += 4) if (band + i >= 0 && band + i < 236) c.drawImage(klein, 0, (band + i) / 2, 160, 2, Math.sin(i + t * 20) * 14, band + i, 320, 4);
  /* vergilbte Farben */
  c.globalCompositeOperation = 'color'; c.globalAlpha = 0.6; flaeche(c, '#B07A3C', 0, 0, 320, 240);
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  /* Bandrauschen und Flecken */
  for (i = 0; i < 90; i++) { c.fillStyle = 'rgba(255,240,210,' + Math.random() * 0.35 + ')'; c.fillRect(Math.random() * 320, Math.random() * 240, 1 + Math.random() * 5, 1); }
  for (i = 0; i < 14; i++) { c.fillStyle = 'rgba(255,255,255,' + Math.random() * 0.6 + ')'; c.fillRect(Math.random() * 320, 226 + Math.random() * 12, 10 + Math.random() * 60, 1.5); }
  var rand = c.createRadialGradient(160, 120, 80, 160, 120, 205); rand.addColorStop(0, 'rgba(20,8,0,0)'); rand.addColorStop(1, 'rgba(20,8,0,.75)'); flaeche(c, rand, 0, 0, 320, 240);
  c.font = '700 17px monospace'; c.textAlign = 'left'; c.fillStyle = '#fff'; c.fillText('PLAY', 18, 30); c.beginPath(); c.moveTo(66, 17); c.lineTo(79, 24); c.lineTo(66, 31); c.fill();
};
function schriftLinks(c, text, x, y) { c.font = '700 16px "Trebuchet MS",Ubuntu,sans-serif'; c.textAlign = 'left'; c.fillStyle = '#23285A'; c.fillText(text, x, y); }
function filmBild() {
  var c = glotze, t = (performance.now() - filmStart) / 1000;
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (!filmName || t < 0.7) {
    for (var y = 0; y < 240; y += 6) for (var x = 0; x < 320; x += 8) { var g = 40 + Math.floor(Math.random() * 90); c.fillStyle = 'rgb(' + g + ',' + g + ',' + (g + 12) + ')'; c.fillRect(x, y, 8, 6); }
    if (!filmName) { flaeche(c, '#23285A', 40, 96, 240, 48); schrift(c, 'Kassette einlegen', 127, 22); }
  } else {
    FILME[filmName](c, t % 12);
    $('#rekorder').textContent = '00:' + ('0' + Math.floor(t % 12)).slice(-2);
  }
  c.fillStyle = 'rgba(0,0,0,.13)'; for (var z = 0; z < 240; z += 4) c.fillRect(0, z, 320, 1);
}
/* nur rechnen, wenn man den Fernseher auch sieht */
var filmUhr = null;
filmBild();
if (window.IntersectionObserver) new IntersectionObserver(function (e) {
  clearInterval(filmUhr); filmUhr = e[e.length - 1].isIntersecting ? setInterval(filmBild, ruhig ? 500 : 66) : null;
  if (!filmUhr) videoStop();
}).observe($('#film')); else setInterval(filmBild, 66);
function auswerfen() {
  $$('.kassette.drin').forEach(function (k) { k.classList.remove('drin'); });
  videoStop(); filmName = null; $('#rekorder').textContent = '--:--'; $('#film').setAttribute('aria-label', 'Fernseher, keine Kassette');
}
function einlegen(k) {
  if (legtEin) return; legtEin = true; auswerfen(); ton(220, 0.08, 'square');
  var weg = 'translate(' + (400 - k.dataset.x) + 'px,' + (254 - k.dataset.y) + 'px)';
  k.animate([{ transform: 'none' }, { transform: weg, offset: 0.75 }, { transform: weg + ' scale(1,.1)' }], { duration: ruhig ? 1 : 800, easing: 'ease-in-out' }).onfinish = function () {
    legtEin = false; k.classList.add('drin'); filmName = k.dataset.film; filmStart = performance.now(); if (filmName === 'boom') videoStart();
    $('#film').setAttribute('aria-label', 'Fernseher zeigt: ' + $('.etikett', k).textContent);
    ton(120, 0.2, 'square'); rauschen(0.6, 0.15); filmBild();
  };
}
function taster(ziel, tu) {
  an(ziel, 'click', function (e) { tu(e.currentTarget); });
  an(ziel, 'keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tu(e.currentTarget); } });
}
taster('.kassette', einlegen); taster('#auswurf', function () { ton(180, 0.1, 'square'); auswerfen(); });

/* ---------- Schaltpult ---------- */
an('#schalter', 'click', function () {
  var aus = document.body.classList.toggle('dunkel');
  $('#schalter').setAttribute('aria-checked', !aus); ton(aus ? 200 : 400, 0.05, 'square');
  if (aus) find('schalter');
});
an(document, 'pointermove', function (e) {
  $('#dunkel').style.setProperty('--x', e.clientX + 'px'); $('#dunkel').style.setProperty('--y', e.clientY + 'px');
});
var klingelUhr;
function klingelLos() {
  if (klingelUhr) return;
  melodie([880, 700], 0.2);
  klingelUhr = setTimeout(function () { melodie([880, 700, 880, 700, 880, 700, 880, 700], 0.12, 'square'); ruf('Ja doch, ich komme ja!'); find('klingel'); }, 3000);
}
function klingelStop() { clearTimeout(klingelUhr); klingelUhr = null; }
an('#klingel', 'pointerdown', klingelLos);
an('#klingel', 'keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') klingelLos(); });
['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur'].forEach(function (a) { an('#klingel', a, klingelStop); });
an('#haerte', 'input', function (e) {
  var m = +e.target.value;
  $('#haerte-text').textContent = (m < 3 ? 'roh' : m < 7 ? 'weich' : m < 10 ? 'wachsweich' : m < 15 ? 'hart' : m < 20 ? 'Gummi' : 'Diamant') + ', ' + m + (m === 1 ? ' Minute' : ' Minuten');
  if (m === 20) { ruf('Steinhart.'); melodie([2000, 2400], 0.1); find('haerte'); }
});
var stunde = 7;
an('#uhr', 'click', function () {
  stunde++; $('#zeiger').style.transform = 'rotate(' + stunde * 30 + 'deg)'; ton(900, 0.04, 'square');
  if (stunde % 12) return;
  melodie([784, 622, 0, 784, 622, 0, 784, 622], 0.22); ruf('Kuckuck! Kuckuck!');
  var m = mitte($('#uhr')); spritzen(m[0], m[1], 8, ['🐦']); find('kuckuck');
});
an('#wuerfel', 'click', function () {
  var z = Math.floor(Math.random() * 6) + 1; $('#wuerfel').textContent = '⚀⚁⚂⚃⚄⚅'[z - 1];
  $('#wuerfel').setAttribute('aria-label', 'Würfel zeigt ' + z + '. Noch mal würfeln');
  if (!ruhig) $('#wuerfel').animate([{ transform: 'rotate(-180deg) scale(.6)' }, { transform: 'none' }], 260);
  ton(200 + z * 60, 0.07, 'square');
  if (z === 6) { ruf('Sechs!', 1200); find('wuerfel'); }
});
an('#kein-huhn', 'change', function (e) {
  if (!e.target.checked) return;
  var sorten = ['🐔', '🦆', '🐧', '🐓', '🦉', '🐔', '🍗', '🥚', '🐔', '🦃', '🦜', '🐸'], ok = [0, 3, 5, 8], geschafft = false;
  var i = fenster('Sicherheitsprüfung', '<p>Wähle alle Felder mit lebenden Hühnern aus.</p><div class="raster"></div><p style="margin-top:14px"><button type="button" class="los">Prüfen</button> <span class="urteil" role="status"></span></p>', function () { if (!geschafft) e.target.checked = false; });
  sorten.forEach(function (s) {
    var b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.setAttribute('aria-pressed', 'false');
    b.onclick = function () { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); };
    $('.raster', i).appendChild(b);
  });
  $('.los', i).onclick = function () {
    var w = $$('.raster button', i).map(function (b, n) { return b.getAttribute('aria-pressed') === 'true' ? n : -1; }).filter(function (n) { return n >= 0; });
    if (w.join() === ok.join()) { geschafft = true; dialog.close(); ruf('Verdächtig gute Hühnerkenntnisse.', 3000); find('captcha'); }
    else $('.urteil', i).textContent = w.indexOf(6) >= 0 ? 'Lebenden. Hühnern.' : 'Nicht ganz.';
  };
});
var TONLEITER = [0, 261.6, 293.7, 329.6, 349.2, 392, 440, 493.9], gespielt = '';
an('#klavier button', 'pointerdown', function (e) { taste(e.currentTarget); });
an('#klavier button', 'click', function (e) { if (!e.detail) taste(e.currentTarget); });
function taste(b) {
  var n = +b.dataset.n; ton(TONLEITER[n], 0.7, 'triangle', 0, 0.2); klasse(b, 'an', 180);
  gespielt = (gespielt + n).slice(-12);
  if (/123455$/.test(gespielt)) { requisit('🦆🐥🐥🐥', { left: '-420px', bottom: '6%', fontSize: '80px', whiteSpace: 'nowrap' }, 6200).animate([{ transform: 'translateX(' + (innerWidth + 500) + 'px)' }, { transform: 'translateX(0)' }], 6000); find('entchen'); }
  if (stand.tresor === 2 && hash(gespielt.slice(-5)) === 109985616) { stand.tresor = 3; sichern(); tresorOffen(); }
}
an('#pw-form', 'submit', function (e) {
  e.preventDefault(); var w = glatt($('#pw').value);
  if (w === 'falsch') { $('#pw-text').textContent = 'Richtig.'; ruf('Zugang gewährt'); find('passwort'); }
  else { $('#pw-text').textContent = w ? 'Das Passwort ist falsch.' : 'Gib erst ein Passwort ein.'; ton(140, 0.2, 'sawtooth'); }
});
an('#wahl', 'change', function (e) { if (e.target.value === 'x') { ruf('Wir hatten doch gebeten …'); find('auswahl'); } });
var schub = 0;
an('#balken', 'click', function () {
  if (++schub < 5) { $('#balken i').style.width = 94 + schub + '%'; ton(300 + schub * 80, 0.08); return; }
  $('#balken i').style.width = '100%'; $('#balken span').textContent = '100 %';
  regen(null, 80, 14); ruf('Ei.exe geladen'); find('balken');
  setTimeout(function () { schub = 0; $('#balken i').style.width = '94%'; $('#balken span').textContent = '99 %'; }, 5000);
});
var sprung = 0;
an('#fang', 'pointerenter', function () {
  if (sprung >= 8) return;
  sprung++; var r = $('#fang').parentNode.getBoundingClientRect();
  var x = zufall(-Math.min(r.left - 30, 500), Math.max(0, innerWidth - r.left - 170)), y = zufall(-180, 60);
  if (Math.abs(x) < 130) x = r.left > innerWidth / 2 ? -190 : 190;
  $('#fang').style.translate = x + 'px ' + y + 'px';
  if (sprung === 8) $('#fang').textContent = 'Puh, Pause';
});
an('#fang', 'click', function (e) {
  if (sprung < 8 && e.detail) return;
  $('#fang').textContent = 'Erwischt'; ruf('Na gut, du hast mich.'); find('fangen');
  setTimeout(function () { sprung = 0; $('#fang').style.translate = ''; $('#fang').textContent = 'Fang mich'; }, 3000);
});

/* Radio */
var radioAn = false, rauschKnoten = null, SENDER = 96.4;
function abstand() { return Math.abs(+$('#frequenz').value - SENDER); }
function radioStumm() { if (rauschKnoten) rauschKnoten.g.gain.value = 0; }
function radioPegel() { if (rauschKnoten) rauschKnoten.g.gain.value = radioAn && stand.ton ? Math.min(0.06, abstand() * 0.012) : 0; }
an('#radio-an', 'click', function () {
  radioAn = !radioAn; $('#radio-an').textContent = radioAn ? 'Ausschalten' : 'Einschalten'; $('#radio-an').setAttribute('aria-pressed', radioAn);
  if (radioAn && !rauschKnoten && ac()) {
    var b = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    var s = audio.createBufferSource(), g = audio.createGain(); s.buffer = b; s.loop = true; s.connect(g).connect(audio.destination); s.start();
    rauschKnoten = { g: g };
  }
  radioPegel();
});
an('#frequenz', 'input', function (e) { $('#mhz').textContent = (+e.target.value).toFixed(1).replace('.', ',') + ' MHz'; radioPegel(); });
(async function () {
  var plan = takte('12 31 51 12 51 34', 16), i = 0;
  for (;;) {
    if (!radioAn || abstand() > 0.15) { i = 0; $('#pegel i').style.height = radioAn ? zufall(3, 18) + '%' : 0; await warte(180); continue; }
    $('#pegel i').style.height = plan[i][0] ? '92%' : '4%';
    if (plan[i][0] && stand.ton && ac()) {
      var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime, l = plan[i][1] * 0.18;
      o.frequency.value = 640; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.01); g.gain.setValueAtTime(0.12, t + l - 0.01); g.gain.linearRampToValueAtTime(0, t + l);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + l);
    }
    await warte(plan[i][1] * 180); i = (i + 1) % plan.length;
  }
})();

/* ---------- Fragen und Fuß ---------- */
an('.fragen details', 'toggle', function () { if ($$('.fragen details').every(function (d) { return d.open; })) { ruf('Alles gelesen!'); find('faq'); } });
an('#jahr', 'click', function () {
  var b = $('#jahr'), j = 2026; if (b.dataset.l) return; b.dataset.l = 1; seite.classList.add('alt');
  find('jahr');
  var u = setInterval(function () {
    j -= 1; b.textContent = j; ton(j - 1500, 0.04, 'square');
    if (j === 1985) { clearInterval(u); ruf('1985. Internet gibt es noch nicht.', 3500); setTimeout(function () { b.textContent = 2026; delete b.dataset.l; seite.classList.remove('alt'); }, 4500); }
  }, 45);
});
an('#impressum', 'click', function () {
  fenster('Impressum', '<svg viewBox="0 0 64 64" width="130"><use href="#huhn" width="64" height="64"/><path d="M38 28l8 3-8 3zM54 28l-8 3 8 3z" fill="#B3214F"/></svg><p>Angaben gemäß Paragraf 5 Eiergesetz:</p><p>Rechtsanwältin Dr. Henrietta Huhn<br>Nest 3, Süderhuhn</p><p>Für verlorene Zeit beim Suchen übernimmt die Kanzlei keine Haftung.</p>');
  find('impressum');
});
var STUFE = [
  ['Der Tresor, Schloss 1 von 3', '<p>Hinter dem Schlüsselloch leuchtet eine Anzeige. Dieser Tresor versteht nur Ja und Nein.</p><p class="code">01000100 01001111 01010100 01010100 01000101 01010010</p>', 1128578425],
  ['Der Tresor, Schloss 2 von 3', '<p>Klick. Auf der zweiten Tür ist ein Messingschild:</p><p class="code">KIXARVUGMTPC</p><p>Darunter eingraviert: „Blaise de Vigenère, Paris. Der alte Schlüssel passt auch hier.“</p>', 3251582442]
];
an('#schloss', 'click', tresor);
function tresor() {
  if (stand.tresor >= 3) { tresorOffen(); return; }
  if (stand.tresor === 2) {
    fenster('Der Tresor, Schloss 3 von 3', '<p>Die letzte Tür hat kein Schloss, nur ein kleines Ohr.</p><p>„Geh an den Ort, den du gerade gelesen hast. Jemand hat dort etwas in die Wand geritzt. Lies es von oben nach unten und spiel es mir auf dem Klavier vor. Das C ist die Eins.“</p>'); return;
  }
  var s = STUFE[stand.tresor];
  frage(s[0], s[1], [s[2]], function () { stand.tresor++; sichern(); melodie([300, 500], 0.12, 'square'); tresor(); }, 'Der Tresor rührt sich nicht.');
}
function tresorOffen() {
  fenster('Der Tresor ist offen', '<p>Drinnen liegt ein einzelnes, perfekt weich gekochtes Ei. Und ein Zettel: „Respekt. Das schaffen nur ganz wenige.“</p>');
  regen(['💰', '🥚', '💎'], 90); melodie([523, 659, 784, 1046, 784, 1046, 1318], 0.13, 'triangle'); find('tresor');
}

/* ---------- Minispiele ---------- */
function memory() {
  var paare = ['🐣', '🌷', '🐇', '🥕', '🦋', '🍫'], k = document.createElement('div'), offen = [], fertig = 0;
  k.innerHTML = '<p>Finde alle sechs Paare.</p><div class="raster"></div>';
  paare.concat(paare).map(function (p) { return [Math.random(), p]; }).sort(function (a, b) { return a[0] - b[0]; }).forEach(function (p) {
    var b = document.createElement('button'); b.type = 'button'; b.dataset.p = p[1]; b.textContent = '🥚'; b.setAttribute('aria-label', 'Verdecktes Ei');
    b.onclick = function () {
      if (offen.length === 2 || b.dataset.auf) return;
      b.dataset.auf = 1; b.textContent = p[1]; b.setAttribute('aria-label', p[1]); offen.push(b); ton(600, 0.06);
      if (offen.length < 2) return;
      if (offen[0].dataset.p === offen[1].dataset.p) {
        offen.forEach(function (o) { o.setAttribute('aria-pressed', 'true'); }); offen = [];
        if (++fertig === 6) { dialog.close(); regen(paare, 50); find('karton'); }
      } else setTimeout(function () { offen.forEach(function (o) { delete o.dataset.auf; o.textContent = '🥚'; o.setAttribute('aria-label', 'Verdecktes Ei'); }); offen = []; }, 750);
    };
    $('.raster', k).appendChild(b);
  });
  fenster('Eierkarton-Memory', k);
}
function spielfeld(titel, text, w, h) {
  var i = fenster(titel, '<p>' + text + '</p><canvas width="' + w + '" height="' + h + '"></canvas>');
  var c = $('canvas', i); c.tabIndex = 0; c.focus(); /* sonst schließt die Leertaste das Fenster */
  return c.getContext('2d');
}
function dinoSpiel() {
  var c = spielfeld('Dinolauf', 'Leertaste oder Klick: springen. Spring über fünf Kakteen.', 640, 220);
  var y = 0, v = 0, x = 700, punkte = 0, tot = 0, uhr;
  function spring(e) { if (e.type === 'keydown') { if (e.key !== ' ' && e.key !== 'ArrowUp') return; e.preventDefault(); } if (y === 0) { v = 12; ton(500, 0.1); } }
  an(document, 'keydown', spring); an(c.canvas, 'pointerdown', spring);
  fensterZu = function () { clearInterval(uhr); document.removeEventListener('keydown', spring); };
  uhr = setInterval(function () {
    if (tot) { if (--tot === 0) { x = 700; punkte = 0; } return; }
    y += v; v -= 0.65; if (y <= 0) { y = 0; v = 0; }
    x -= 6; if (x < -30) { x = zufall(660, 860); punkte++; ton(900, 0.08); }
    c.clearRect(0, 0, 640, 220); c.fillStyle = '#3E7D4F'; c.fillRect(0, 190, 640, 30);
    c.font = '48px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif'; c.fillStyle = '#23285A';
    c.save(); c.translate(108, 184 - y); c.scale(-1, 1); c.fillText('🦖', 0, 0); c.restore();
    c.font = '38px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif'; c.fillText('🌵', x, 188);
    c.font = '600 22px sans-serif'; c.fillText(punkte + ' von 5', 540, 34);
    if (x > 40 && x < 92 && y < 34) { tot = 45; c.fillText('Autsch. Gleich noch mal.', 200, 90); ton(120, 0.4, 'sawtooth'); }
    if (punkte >= 5) { dialog.close(); regen(['🦖', '🦕', '🌵'], 40); find('dino'); }
  }, 1000 / 60);
}
function schlangenSpiel() {
  var c = spielfeld('Schlangenfutter', 'Pfeiltasten: lenken. Friss fünf Eier.', 480, 320), F = 20;
  var s, r, naechste, ei, punkte, uhr;
  function neu() { s = [[6, 8], [5, 8], [4, 8]]; r = [1, 0]; naechste = r; punkte = 0; legen(); }
  function legen() { do { ei = [Math.floor(zufall(1, 23)), Math.floor(zufall(1, 15))]; } while (s.some(function (t) { return t[0] === ei[0] && t[1] === ei[1]; })); }
  function lenken(e) {
    var n = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (!n) return; e.preventDefault(); if (n[0] !== -r[0] || n[1] !== -r[1]) naechste = n;
  }
  neu(); an(document, 'keydown', lenken);
  fensterZu = function () { clearInterval(uhr); document.removeEventListener('keydown', lenken); };
  uhr = setInterval(function () {
    r = naechste; var k = [(s[0][0] + r[0] + 24) % 24, (s[0][1] + r[1] + 16) % 16];
    if (s.some(function (t) { return t[0] === k[0] && t[1] === k[1]; })) { ton(120, 0.4, 'sawtooth'); neu(); return; }
    s.unshift(k);
    if (k[0] === ei[0] && k[1] === ei[1]) { punkte++; ton(800, 0.08); legen(); } else s.pop();
    c.clearRect(0, 0, 480, 320); c.fillStyle = '#3E7D4F'; s.forEach(function (t) { c.fillRect(t[0] * F + 1, t[1] * F + 1, F - 2, F - 2); });
    c.fillStyle = '#FFC02E'; c.strokeStyle = '#23285A'; c.lineWidth = 2; c.beginPath(); c.ellipse(ei[0] * F + 10, ei[1] * F + 10, 7, 9, 0, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#23285A'; c.font = '600 18px sans-serif'; c.fillText(punkte + ' von 5', 404, 26);
    if (punkte >= 5) { dialog.close(); regen(['🐍', '🥚'], 40); find('snake'); }
  }, 130);
}

/* ---------- Große Effekte ---------- */
var kaputt = false;
function explosion() {
  if (kaputt) return; kaputt = true; rauschen(2.2, 1); ton(55, 1.8, 'sine', 0, 0.5);
  for (var i = 0; i < 6; i++) (function (n) { setTimeout(function () { spritzen(zufall(0.1, 0.9) * innerWidth, zufall(0.1, 0.8) * innerHeight, 50, n % 2 ? ['💥', '🔥', '🪨'] : null, 20); }, n * 130); })(i);
  if (!ruhig) seite.classList.add('beben');
  var flug = $$('.lose').map(function (e) {
    return e.animate([{ transform: 'none' }, { transform: 'translate(' + zufall(-1100, 1100) + 'px,' + zufall(-900, 900) + 'px) rotate(' + zufall(-720, 720) + 'deg) scale(' + zufall(0.2, 1.5) + ')' }], { duration: ruhig ? 1 : 1500, fill: 'forwards', easing: 'cubic-bezier(.1,.7,.3,1)' });
  });
  find('boom');
  setTimeout(function () {
    var k = requisit('<p>Das war die Website.</p><button type="button">Website wieder aufbauen</button>'); k.className = 'knall';
    /* Bühne ist für Vorleseprogramme unsichtbar, dieser Knopf darf es nicht sein */
    buehne.removeAttribute('aria-hidden');
    var b = $('button', k); b.focus({ preventScroll: true });
    b.onclick = function () {
      k.remove(); buehne.setAttribute('aria-hidden', 'true'); seite.classList.remove('beben');
      flug.forEach(function (a) { a.reverse(); a.onfinish = function () { a.cancel(); }; });
      melodie([262, 330, 392, 523], 0.15); setTimeout(function () { kaputt = false; }, 1600);
    };
  }, 1900);
}
var maus = [innerWidth / 2, innerHeight / 2], stuermt = false;
function tornado() {
  if (stuermt || kaputt) return; stuermt = true; find('tornado'); rauschen(5, 0.8);
  var ende = performance.now() + 5500, pos = maus.slice();
  maler.push(function (c, t) {
    pos[0] += (maus[0] - pos[0]) * 0.08; pos[1] += (maus[1] - pos[1]) * 0.08;
    for (var i = 0; i < 34; i++) {
      var h = i / 34, x = pos[0] + Math.sin(t / 260 + h * 5) * 34 * h, y = pos[1] + 130 - h * 400, b = 14 + h * h * 210, w = t / 90 + i;
      c.beginPath(); c.ellipse(x, y, b, 6 + h * 26, 0, w, w + 4.4);
      c.strokeStyle = i % 3 ? 'rgba(94,104,140,.62)' : 'rgba(255,255,255,.8)'; c.lineWidth = 9 + h * 8; c.stroke();
    }
    for (i = 0; i < 9; i++) { var a = t / 200 + i * 0.7, q = 60 + i * 20; c.font = '34px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif'; c.fillStyle = '#23285A'; c.fillText(['🐔', '🥚', '🐄', '🪵', '📄'][i % 5], pos[0] + Math.cos(a) * q, pos[1] + 80 - i * 38 + Math.sin(a) * 14); }
    return t < ende;
  });
  los();
  if (!ruhig) $$('.lose').forEach(function (e, n) {
    var m = mitte(e); if (m[1] < -200 || m[1] > innerHeight + 200) return;
    var dx = maus[0] - m[0], dy = maus[1] - m[1], bilder = [];
    for (var i = 0; i <= 16; i++) {
      var s = Math.sin(i / 16 * Math.PI), w = i / 16 * 18 + n, rad = 240 * s;
      bilder.push({ transform: 'translate(' + (dx * s + Math.cos(w) * rad) + 'px,' + (dy * s + Math.sin(w) * rad * 0.5) + 'px) rotate(' + i * 67.5 + 'deg) scale(' + (1 - 0.65 * s) + ')' });
    }
    e.animate(bilder, { duration: 5200, delay: n * 14, easing: 'ease-in-out' });
  });
  setTimeout(function () { stuermt = false; }, 6200);
}
function fallen() {
  $$('.lose').forEach(function (e) {
    var r = e.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
    var w = 'translateY(' + (innerHeight - r.bottom + zufall(0, 40)) + 'px) rotate(' + zufall(-25, 25) + 'deg)';
    e.animate([{ transform: 'none', easing: 'cubic-bezier(.5,0,1,.6)' }, { transform: w, offset: 0.2 }, { transform: w, offset: 0.8 }, { transform: 'none' }], 5000);
  });
  setTimeout(function () { rauschen(0.6, 0.9); }, 950);
}
function rennen(anzahl) {
  for (var i = 0; i < anzahl; i++) {
    var g = zufall(60, 130), d = requisit('<svg viewBox="0 0 64 64" width="' + g + '" style="overflow:visible"><path d="M26 48l-5 14M36 48l6 14" stroke="#D97A00" stroke-width="3"/><use href="#huhn" width="64" height="64"/></svg>', { left: '-160px', top: zufall(10, 82) + 'vh' }, 7000);
    d.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(' + (innerWidth + 340) + 'px)' }], { duration: zufall(2500, 5000), delay: i * 130, fill: 'both' });
    if (!ruhig) d.firstChild.animate([{ transform: 'translateY(0) rotate(-6deg)' }, { transform: 'translateY(-16px) rotate(6deg)' }], { duration: 160, iterations: Infinity, direction: 'alternate' });
  }
  melodie([600, 800, 600, 900, 600, 800, 700, 1000], 0.14, 'sawtooth');
}
function folgen(zeichen, ms, traege) {
  var d = requisit(zeichen, { fontSize: '72px', left: 0, top: 0 }, ms), x = -80, y = innerHeight / 2, bis = performance.now() + ms;
  (function lauf(t) { x += (maus[0] - x) * traege; y += (maus[1] - y) * traege; d.style.transform = 'translate(' + (x - 30) + 'px,' + (y - 50) + 'px)'; if (t < bis) requestAnimationFrame(lauf); })(performance.now());
}
function matrix() {
  var sp = Math.ceil(innerWidth / 20), y = Array.from({ length: sp }, function () { return zufall(-40, 0); }), bis = performance.now() + 6500;
  maler.push(function (c, t) {
    c.fillStyle = 'rgba(0,12,4,.86)'; c.fillRect(0, 0, innerWidth, innerHeight); c.font = '18px monospace';
    for (var i = 0; i < sp; i++) {
      y[i] += 0.35; if (y[i] * 20 > innerHeight + 300) y[i] = -5;
      for (var j = 0; j < 16; j++) { c.fillStyle = j ? 'rgba(90,255,130,' + (1 - j / 16) + ')' : '#fff'; c.fillText('EASTRG01'[(Math.floor(y[i]) - j + i * 3 + 800) % 8], i * 20, (Math.floor(y[i]) - j) * 20); }
    }
    return t < bis;
  }); los();
}
function regenbogen() {
  var start = performance.now();
  maler.push(function (c, t) {
    var a = (t - start) / 1500, f = ['#E23B3B', '#F08A24', '#FFC02E', '#4FAE5B', '#3D7BD9', '#6A4BBC'];
    c.globalAlpha = Math.min(1, (5500 - (t - start)) / 800); if (c.globalAlpha <= 0) return false;
    f.forEach(function (x, i) { c.beginPath(); c.arc(innerWidth / 2, innerHeight, innerWidth * 0.45 - i * 24, Math.PI, Math.PI * (1 + Math.min(1, a))); c.lineWidth = 25; c.strokeStyle = x; c.stroke(); });
    c.globalAlpha = 1; return t - start < 5500;
  }); los();
}
function torte() {
  $$('.torte').forEach(function (t) { t.remove(); });
  var d = requisit('<svg viewBox="0 0 300 230" width="420"><path d="M40 130h220v80H40z" fill="#B3214F"/><path d="M40 130h220v22q-18 20-36 0-18 24-37 0-18 20-37 0-18 24-37 0-18 20-37 0-18 22-36 0z" fill="#fff"/><path d="M20 210h260" stroke="#23285A" stroke-width="8" stroke-linecap="round"/>' + [70, 110, 150, 190, 230].map(function (x) { return '<path d="M' + x + ' 130v-46" stroke="#3D7BD9" stroke-width="10"/><g class="klick flamme" style="cursor:pointer"><circle cx="' + x + '" cy="66" r="19" fill="transparent"/><path d="M' + x + ' 46q14 20 0 34-14-14 0-34z" fill="#FFC02E" stroke="#F08A24" stroke-width="3"/></g>'; }).join('') + '</svg>', { left: '50%', top: '50%', transform: 'translate(-50%,-50%)' }, 20000);
  d.className = 'torte'; ruf('Kerzen auspusten!', 1500);
  melodie([392, 392, 440, 392, 523, 494], 0.3, 'triangle');
  $$('.flamme', d).forEach(function (f) {
    an(f, 'click', function () { f.remove(); rauschen(0.2, 0.3); if (!$('.flamme', d)) { regen(null, 120, 14); ruf('Wünsch dir was!'); find('geburtstag'); setTimeout(function () { d.remove(); }, 2500); } });
  });
}
function tore() {
  ['left', 'right'].forEach(function (s, i) {
    var stil = { top: 0, bottom: 0, width: '50vw', background: i ? '#7A4D2A' : '#8A5A2B' }; stil[s] = 0; stil['border' + (i ? 'Left' : 'Right')] = '6px solid #4a2d15';
    var r = i ? 100 : -100;
    requisit('', stil, 4500).animate([{ transform: 'translateX(' + r + '%)' }, { transform: 'none', offset: 0.2 }, { transform: 'none', offset: 0.5 }, { transform: 'translateX(' + r + '%)' }], { duration: 4400, fill: 'forwards' });
  });
  setTimeout(function () { rauschen(1.8, 0.7); spritzen(innerWidth / 2, innerHeight / 2, 60, ['✨', '🪙', '💎'], 16); }, 2100);
}
function goldenesEi() {
  if ($('#gold')) return;
  var b = document.createElement('button'); b.id = 'gold'; b.type = 'button'; b.setAttribute('aria-label', 'Das goldene Ei');
  b.innerHTML = '<svg viewBox="0 0 100 130"><use href="#nullei"/><path d="M30 40q6-18 18-24" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/></svg>';
  setTimeout(function () { if (dialog.open) dialog.close(); document.body.appendChild(b); }, 2500);
  b.onclick = function () { b.remove(); find('gold'); finale(); };
}
function finale() {
  regen(['🥚', '🐣', '🏆', '🎉'], 200); rennen(16); melodie([523, 523, 523, 698, 880, 784, 698, 880, 1046], 0.18, 'triangle');
  fenster('Urkunde', '<p>Hiermit wird bestätigt, dass du am ' + new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) + ' alle <b>100 von 100 Eastereggs</b> gefunden hast.</p><p>Es gibt jetzt nichts mehr zu finden. Wirklich. Such dir einen Job. Oder wenigstens ein Hobby.</p><p>Gezeichnet: das Huhn</p>');
}

/* ---------- Getippte Wörter ---------- */
var WORT = {
  hallo: function () { ruf('Hallo zurück!'); melodie([523, 659], 0.15); },
  easteregg: function () { regen(['🥚', '🐣', '🐇'], 70); ruf('Du hast mich gerufen?'); },
  boom: explosion,
  matrix: matrix,
  disco: function () { klasse(seite, 'disco', 8000); requisit('🪩', { left: '50%', top: 0, fontSize: '130px', transform: 'translateX(-50%)' }, 8000); for (var i = 0; i < 32; i++) { ton(60, 0.14, 'sine', i * 0.24, 0.35); if (i % 2) ton([330, 392, 440, 523][(i >> 1) % 4], 0.12, 'square', i * 0.24, 0.05); } },
  schnee: function () { regen(['❄', '❅', '❆'], 140, 26, 2); teile.forEach(function (p) { if (/[❄❅❆]/.test(p.z)) p.f = '#fff'; }); },
  party: function () { regen(null, 220, 16); ruf('Party!'); melodie([523, 0, 523, 523, 698], 0.12, 'square'); },
  huhn: function () { rennen(14); },
  kopfstand: function () { klasse(seite, 'kopf', 5000); },
  pizza: function () { regen(['🍕'], 70, 44); },
  geist: function () { folgen('👻', 12000, 0.03); ruf('Buh!', 1200); melodie([400, 380, 420, 370], 0.25); },
  geburtstag: function () { torte(); return false; },
  regenbogen: regenbogen,
  retro: function () { klasse(document.body, 'retro', 12000); requisit('<span>+++ Willkommen auf meiner Homepage +++ Du bist Besucher Nr. 000042 +++ Optimiert für 800 x 600 +++ Bitte ins Gästebuch schreiben +++</span>', {}, 12000).className = 'laufband'; },
  schwerkraft: fallen,
  42: function () { ruf('Das ist die Antwort. Aber wie war die Frage?', 3500); },
  snake: function () { schlangenSpiel(); return false; },
  sesam: tore,
  ggeretsae: function () { klasse(seite, 'verkehrt', 6000); },
  miau: function () { folgen('🐈', 12000, 0.06); ton(700, 0.5, 'sawtooth', 0, 0.06); ton(500, 0.5, 'sawtooth', 0.25, 0.06); },
  abcdefghijklmnopqrstuvwxyz: function () { regen('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), 104, 40); ruf('Fehlerfrei!'); }
};
var WORT_EI = { 42: 'zweiundvierzig', ggeretsae: 'spiegel', abcdefghijklmnopqrstuvwxyz: 'abc' };
/* Diese Wörter stehen hier nur als Prüfsumme. */
var GEHEIM = [
  [6, 2166190453, 'schale', function () { $('#kegel').animate([{ opacity: 0 }, { opacity: 0.9 }, { opacity: 0.9 }, { opacity: 0 }], 8000); regen(['⚓', '🌊', '🐚'], 70); ruf('Der Leuchtturmwärter winkt dir zu.', 4000); }],
  [6, 1864717118, 'radio', function () { regen(['🐥', '📻', '🎵'], 80); ruf('Hier spricht Radio Küken: Botschaft empfangen!', 4000); }],
  [6, 1841212946, 'nachtschrift', function () { rennen(8); regen(['🌟', '🐓'], 60); ruf('Das Huhn kräht, die Nacht ist vorbei.', 4000); document.body.classList.remove('dunkel'); $('#schalter').setAttribute('aria-checked', 'true'); }],
  [8, 1150874690, 'quelltext', function () { regen(['🐇', '🕳️', '🥕'], 70); ruf('Du liest also Quelltexte.', 3000); }]
];
function wortPruefen() {
  Object.keys(WORT).forEach(function (w) {
    if (!getippt.endsWith(w)) return;
    if (WORT[w]() !== false) find(WORT_EI[w] || w);
  });
  GEHEIM.forEach(function (g) {
    if (getippt.length < g[0] || hash(getippt.slice(-g[0])) !== g[1]) return;
    if (g[2] === 'nachtschrift' && !document.body.classList.contains('dunkel')) { ruf('Das geht nur im Dunkeln.'); return; }
    g[3](); find(g[2]);
  });
}

/* ---------- Tastatur ---------- */
var getippt = '', folge = [], escs = 0, letzter = '', gleich = 0, pfeile = 0, letzterPfeil = '', leer = null;
var KONAMI = 'arrowup,arrowup,arrowdown,arrowdown,arrowleft,arrowright,arrowleft,arrowright,b,a';
an(document, 'keydown', function (e) {
  wach();
  if (e.key === 'F11') find('vollbild');
  if ((e.ctrlKey || e.metaKey) && ['+', '-', '='].indexOf(e.key) >= 0) lupe();
  if (dialog.open || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName || '') && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
  if (e.key === ' ' && e.repeat && !/^(BUTTON|SUMMARY|INPUT)$/.test(e.target.tagName || '')) e.preventDefault();
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || !e.key) return;
  var k = e.key.toLowerCase();
  folge.push(k); folge = folge.slice(-10);
  if (folge.join() === KONAMI) { regen(['🎮', '🕹️', '👾'], 80); ruf('+30 Leben'); melodie([330, 392, 659, 523, 587, 784], 0.11, 'square'); find('konami'); }
  escs = k === 'escape' ? escs + 1 : 0;
  if (escs === 3) { escs = 0; ruf('Es gibt kein Entkommen.'); find('escape'); }
  if (k === 'arrowleft' || k === 'arrowright') {
    pfeile = k === letzterPfeil ? 1 : pfeile + 1; letzterPfeil = k;
    if (!ruhig) seite.animate([{ transform: 'none' }, { transform: 'translateX(' + (k === 'arrowleft' ? -14 : 14) + 'px) rotate(' + (k === 'arrowleft' ? -0.4 : 0.4) + 'deg)' }, { transform: 'none' }], 180);
    if (pfeile >= 10) { pfeile = 0; ruf('Mir wird schlecht.'); find('wackel'); }
  } else pfeile = 0;
  if (k === ' ' && !leer) leer = setTimeout(rakete, 2800);
  if (k.length !== 1 || k === ' ') return;
  if (e.getModifierState && e.getModifierState('CapsLock') && /[a-zäöü]/.test(k)) { if (!hat('caps')) ruf('NICHT SO LAUT!'); find('caps'); }
  gleich = k === letzter ? gleich + 1 : 1; letzter = k;
  if (gleich === 10 && /[a-zäöüß]/.test(k)) { regen([k.toUpperCase()], 80, 40); ruf('Deine Taste ' + k.toUpperCase() + ' klemmt.'); find('klemmt'); }
  getippt = (getippt + k).slice(-30); wortPruefen();
});
an(document, 'keyup', function (e) { if (e.key === ' ') { clearTimeout(leer); leer = null; } });
an(window, 'blur', function () { clearTimeout(leer); leer = null; });
function rakete() {
  rauschen(3, 0.8); ruf('3 … 2 … 1 … Start!', 1600);
  requisit('🚀', { left: '46%', bottom: '-140px', fontSize: '120px' }, 4200).animate([{ transform: 'translateY(0) rotate(-45deg)' }, { transform: 'translateY(' + -(innerHeight + 320) + 'px) rotate(-45deg)' }], { duration: 3600, delay: 500, easing: 'ease-in' });
  find('rakete');
}

/* ---------- Maus ---------- */
var spur = [], wenden = [], ecken = {}, klickZeiten = [], raus = 0;
an(document, 'pointermove', function (e) {
  wach(); maus = [e.clientX, e.clientY];
  if (zieht || e.pointerType === 'touch') return;
  var t = performance.now(), l = spur[spur.length - 1];
  if (l && Math.hypot(maus[0] - l.x, maus[1] - l.y) < 8) return;
  var p = { x: maus[0], y: maus[1], t: t, w: 0, d: 0 };
  if (l) {
    p.w = Math.atan2(p.y - l.y, p.x - l.x); var d = p.w - l.w;
    if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    p.d = Math.abs(d) < 1.9 && spur.length > 1 ? d : 0;
  }
  spur.push(p); spur = spur.filter(function (q) { return t - q.t < 4000; });
  var summe = spur.reduce(function (s, q) { return s + q.d; }, 0);
  if (Math.abs(summe) > Math.PI * 4.8) { spur = []; tornado(); return; }
  if (l) {
    var dx = p.x - l.x, r = dx > 0 ? 1 : -1, lw = wenden[wenden.length - 1];
    if (Math.abs(dx) > 2 * Math.abs(p.y - l.y) && (!lw || lw.r !== r)) wenden.push({ r: r, t: t, x: p.x });
    wenden = wenden.filter(function (w) { return t - w.t < 1300; });
    if (wenden.length >= 9) {
      var xs = wenden.map(function (w) { return w.x; });
      if (Math.max.apply(0, xs) - Math.min.apply(0, xs) > 80) { wenden = []; klasse(seite, 'beben', 1500); rauschen(1.4, 0.8); ruf('Stärke 8,2!', 1500); find('erdbeben'); }
    }
  }
});
an(document, 'click', function (e) {
  if (!e.detail && e.isTrusted) return; /* Enter auf Knöpfen ist kein Mausklick */
  stand.klicks++; sichern();
  if (stand.klicks >= 100 && !hat('hundert')) { ruf('Hundert Klicks!'); spritzen(e.clientX, e.clientY, 100, ['👆', '💯']); find('hundert'); }
  var t = performance.now();
  klickZeiten.push(t); klickZeiten = klickZeiten.filter(function (k) { return t - k < 2000; });
  if (klickZeiten.length >= 10) { klickZeiten = []; rauschen(2, 1); for (var i = 0; i < 5; i++) spritzen(zufall(0, innerWidth), 60, 8, ['⚡']); regen(['💧'], 60, 22, 11); ruf('Klickgewitter!'); find('gewitter'); }
  var h = document.documentElement, x = e.clientX, y = e.clientY, b = h.clientWidth, o = innerHeight;
  if ((x < 70 || x > b - 70) && (y < 70 || y > o - 70)) {
    ecken[(x < 70 ? 'l' : 'r') + (y < 70 ? 'o' : 'u')] = t; ton(500, 0.05);
    if (['lo', 'ro', 'lu', 'ru'].every(function (k) { return ecken[k] && t - ecken[k] < 12000; })) {
      ecken = {}; [[0, 0], [b, 0], [0, o], [b, o]].forEach(function (q) { spritzen(q[0], q[1], 25, null, 14); }); ruf('Einmal rundherum.'); find('ecken');
    }
  }
}, true);
an(document.documentElement, 'mouseleave', function () { if (++raus === 3) { raus = 0; ruf('Bleib hier!'); find('bleib'); } });

/* ---------- Fenster und Browser ---------- */
var startBreite = innerWidth, warUnten = 0, lupeUhr = 0;
an(window, 'resize', function () {
  mass(); if (drahtFest) drahtMalen(klemme($('#zettel-plus')), klemme($('#zettel-minus')));
  if (innerWidth < 520 && startBreite >= 520) { klasse(seite, 'schmal', 1800); ruf('Uff, eng hier!'); find('quetsch'); }
  if (screen.height > 500 && innerHeight >= screen.height - 1 && innerWidth >= screen.width - 1) { ruf('Großes Kino!'); find('vollbild'); }
});
an(document, 'fullscreenchange', function () { if (document.fullscreenElement) find('vollbild'); });
an(document, 'visibilitychange', function () {
  document.title = document.hidden ? 'Komm zurück! 🥺' : '100 Eastereggs';
  if (!document.hidden) { wach(); ruf('Da bist du ja wieder!'); find('fremdgehen'); }
});
an(window, 'scroll', function () {
  wach(); var t = performance.now();
  if (scrollY > 300 && scrollY + innerHeight >= document.documentElement.scrollHeight - 6) { warUnten = t; find('boden'); }
  if (scrollY < 10 && warUnten && t - warUnten < 1200) { warUnten = 0; ruf('Pling! Oberstes Stockwerk.'); ton(1400, 0.8); find('fahrstuhl'); }
  else if (warUnten && scrollY + innerHeight >= document.documentElement.scrollHeight - 400) warUnten = t;
}, { passive: true });
function adresse() { if (location.hash.toLowerCase() === '#geheim') { ruf('Psst!'); regen(['🤫'], 40); find('adresse'); } }
an(window, 'hashchange', adresse);
window.osterhase = function () { ruf('Der Osterhase hoppelt vorbei.'); regen(['🐇', '🥕'], 60); find('konsole'); return '🐇 hopp hopp'; };
console.log('%cNanu, hier unten ist ja jemand!', 'font-size:22px;color:#B3214F');
console.log('Ruf den Osterhasen. Er hört auf: osterhase()');
an(window, 'beforeprint', function () { find('drucken'); });
an(window, 'offline', function () { ruf('Stecker gezogen! Hier läuft alles weiter.', 3500); find('offline'); });
function lupe() {
  if (hat('lupe') && Date.now() - lupeUhr < 4000) return; lupeUhr = Date.now();
  seite.style.transformOrigin = '50% ' + (scrollY + innerHeight / 2) + 'px'; klasse(seite, 'lupe', 1400);
  setTimeout(function () { seite.style.transformOrigin = ''; }, 2500); ruf('Ich sehe dich!', 1500); find('lupe');
}
an(window, 'wheel', function (e) { wach(); if (e.ctrlKey) lupe(); }, { passive: true });

/* Einschlafen */
var schlafUhr, traum = null;
function wach() {
  clearTimeout(schlafUhr); schlafUhr = setTimeout(einschlafen, 30000);
  if (traum) { traum.remove(); traum = null; ruf('Huch! Bin wach!', 1400); }
}
function einschlafen() {
  if (document.hidden || dialog.open || kaputt) { schlafUhr = setTimeout(einschlafen, 30000); return; }
  traum = requisit('Zzz …', { inset: 0, display: 'grid', placeContent: 'center', background: '#070921d9', color: '#fff', font: '600 90px var(--titel)' });
  melodie([130, 110], 0.8); find('schlaf');
}
an(document, 'pointerdown', wach);

/* Die Fliege */
setTimeout(function () {
  if (hat('fliege')) return;
  var f = requisit('🪰', { fontSize: '34px', left: '80vw', top: '-60px', transition: ruhig ? 'none' : 'left 1.3s, top 1.3s', cursor: 'pointer' });
  f.className = 'klick'; f.id = 'fliege';
  var u = setInterval(function () { f.style.left = zufall(4, 92) + 'vw'; f.style.top = zufall(6, 88) + 'vh'; }, 2600);
  f.onclick = function (e) { clearInterval(u); f.remove(); spritzen(e.clientX, e.clientY, 14, ['💫']); ruf('Klatsch!', 1200); find('fliege'); };
}, 20000);

/* ---------- Start ---------- */
/* einmalig: das zuletzt gefundene Ei zurücknehmen, damit man es noch mal machen kann */
if (!stand.nochmal) { stand.nochmal = 1; stand.gefunden.pop(); }
stand.besuche++; sichern(); tonKnopf(); zaehlen(); wach(); adresse();
if (stand.besuche >= 2 && !hat('wiederkommen')) setTimeout(function () { ruf('Schön, dass du wieder da bist!'); find('wiederkommen'); }, 1200);
