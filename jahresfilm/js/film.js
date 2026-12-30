// Macht aus den Tagesclips einen Film: Bild für Bild dekodieren, Tageszähler einzeichnen, neu kodieren.
import { mittel } from './tage.js';
import { T } from './sprache.js';
export const SEK = 3, LUECKE = .5, GRENZE = 1e9;   // 3 s pro Clip, 0,5 s pro verpasstem Tag, höchstens 1 GB
export const laenge = tage => tage.reduce((s, t) => s + (t.fehlt ? LUECKE : SEK), 0);
const FPS = 30, TON = 128e3, RATE = 48000;
const bib = () => import('../vendor/mediabunny.min.mjs');

export const masse = (format, hoehe) => {
  const lang = Math.round(hoehe * 8 / 9) * 2;     // Video-Encoder brauchen gerade Zahlen
  return format === 'hoch' ? [hoehe, lang] : [lang, hoehe];
};

/** Bitrate so wählen, dass der ganze Film mit 10 % Reserve unter die Grenze passt. */
export function plan(sekunden, hoehe, grenze = GRENZE, faktor = 1) {
  const platz = (grenze * .9 * 8 / Math.max(sekunden, 1) - TON) * faktor;
  if (hoehe > 720 && platz < 2.5e6) hoehe = 720;   // lieber kleiner und scharf als groß und matschig
  const bitrate = Math.round(Math.max(1e5, Math.min(platz, hoehe > 720 ? 8e6 : 4e6)));
  return { hoehe, bitrate, bytes: (bitrate + TON) / 8 * sekunden };
}

/** Tageszähler, Datum und Fortschrittslinie. Auch die Vorschau in der App benutzt das hier. */
export function beschrifte(c, b, h, o, tag, nr, von) {
  const e = Math.min(b, h) / 100, x = 6 * e, schrift = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  c.save();
  const oben = o.ort === 'oben', hoch = 34 * e;
  const g = c.createLinearGradient(0, oben ? 0 : h, 0, oben ? hoch : h - hoch);
  g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, oben ? 0 : h - hoch, b, hoch);
  c.fillStyle = '#fff'; c.textBaseline = 'alphabetic';
  const y = oben ? 17 * e : h - (o.datum ? 15 : 8) * e;
  c.font = `800 ${12 * e}px ${schrift}`;
  const text = `${T('Tag', 'Day')} ${nr}`;
  c.fillText(text, x, y);
  const w = c.measureText(text).width;
  c.font = `500 ${7 * e}px ${schrift}`;
  c.fillText(`${T('von', 'of')} ${von}`, x + w + 2.6 * e, y);
  if (o.datum) { c.font = `500 ${5 * e}px ${schrift}`; c.fillText(mittel(tag), x, y + 7.6 * e); }
  if (o.linie) {
    const d = 1.2 * e, ly = oben ? 0 : h - d;
    c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(0, ly, b, d);
    c.fillStyle = '#ff6a3d'; c.fillRect(0, ly, b * nr / von, d);
  }
  c.restore();
}

/** Tafel für einen Tag ohne Clip */
function zeichneLuecke(c, b, h) {
  c.fillStyle = '#14171c'; c.fillRect(0, 0, b, h);
  c.save();
  c.fillStyle = '#ff6a3d'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `800 ${Math.min(b, h) * .1}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  c.fillText(T('Verpasster Tag', 'Missed day'), b / 2, h / 2);
  c.restore();
}

/** Bild einpassen: ähnliches Format füllt aus, sonst ganz zeigen vor unscharfem Hintergrund. */
const klein = document.createElement('canvas'); klein.width = klein.height = 24;
export function zeichneBild(c, b, h, bb, bh, male) {
  const v = (bb / bh) / (b / h);
  const mitte = f => male(c, (b - bb * f) / 2, (h - bh * f) / 2, bb * f, bh * f);
  if (v < 1.35 && v > 1 / 1.35) return mitte(Math.max(b / bb, h / bh));
  male(klein.getContext('2d'), 0, 0, 24, 24);
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  // Randpixel wiederholen sich beim Hochziehen nicht sauber, deshalb etwas größer zeichnen
  c.drawImage(klein, -b * .1, -h * .1, b * 1.2, h * 1.2);
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, 0, b, h);
  mitte(Math.min(b / bb, h / bh));
}

function schreiber(name) {
  const w = new Worker(new URL('schreiber.js', import.meta.url));
  const frag = (m, weg = []) => new Promise((ok, nein) => {
    w.onmessage = e => e.data.fehler ? nein(new DOMException(e.data.text, e.data.fehler)) : ok();
    w.onerror = () => nein(new Error(T('Der Film konnte nicht gespeichert werden.', 'The film could not be saved.')));
    w.postMessage(m, weg);
  });
  return {
    auf: () => frag({ name }),
    strom: () => new WritableStream({ write: s => { const data = s.data.slice(); return frag({ data, position: s.position }, [data.buffer]); } }),
    async zu() { try { await frag({}); } finally { w.terminate(); } },
  };
}
export const FILMDATEI = 'film.mp4';
export const filmDatei = async () => { try { return await (await (await navigator.storage.getDirectory()).getFileHandle(FILMDATEI)).getFile(); } catch { return null; } };
export const filmWeg = async () => { try { await (await navigator.storage.getDirectory()).removeEntry(FILMDATEI); } catch { /* gab keinen */ } };

export async function kannTon() {
  if (!('AudioEncoder' in window)) return null;
  const M = await bib();
  return M.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: RATE, quality: new M.Quality({ bitrate: TON }) });
}

async function tonVon(blob, spur, t0, dauer) {
  const n = Math.round(dauer * RATE), k = new OfflineAudioContext(2, n, RATE);
  if (spur) try {
    const puffer = await k.decodeAudioData(await blob.arrayBuffer());
    const q = k.createBufferSource(), g = k.createGain();
    q.buffer = puffer;
    // kurzes Ein- und Ausblenden, sonst knackt es an jedem Schnitt
    g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(1, .04);
    g.gain.setValueAtTime(1, dauer - .04); g.gain.linearRampToValueAtTime(0, dauer);
    q.connect(g).connect(k.destination);
    const los = await spur.getFirstTimestamp() - t0;
    q.start(Math.max(0, los), Math.max(0, -los));
  } catch { /* Clip ohne lesbaren Ton: Stille */ }
  return k.startRendering();
}

/**
 * clips: [{ tag, nr, lies: () => Promise<Blob> }] oder [{ tag, nr, fehlt: true }], o: { format, hoehe, ort, datum, linie, ton }
 * melde({ i, n, neustart }), leinwand: Canvas, in das gezeichnet wird (zugleich Live-Bild)
 */
export async function macheFilm(clips, von, o, leinwand, melde, signal, grenze = GRENZE) {
  const M = await bib();
  const ton = o.ton ? await kannTon() : null;
  for (let faktor = 1, versuch = 0; versuch < 6; versuch++) {
    // Reicht weniger Bitrate nicht, wird ab dem dritten Versuch auch das Bild kleiner
    const p = plan(laenge(clips), Math.min(o.hoehe, [1080, 1080, 720, 480, 360, 240][versuch]), grenze, faktor);
    const r = await durchlauf(M, clips, von, o, p, ton, leinwand, melde, signal, grenze);
    if (r.datei) return { ...r, ohneTon: o.ton && !ton };
    faktor *= Math.min(.85, r.passt);          // wäre zu groß geworden: mit weniger Bitrate noch einmal
    melde({ i: 0, n: clips.length, neustart: true });
  }
  throw new Error(T('Der Film passt nicht unter 1 GB. Wähle im Projekt einen kürzeren Zeitraum.', 'The film does not fit under 1 GB. Choose a shorter period in the project.'));
}

async function durchlauf(M, clips, von, o, p, ton, leinwand, melde, signal, grenze) {
  const [b, h] = masse(o.format, p.hoehe), quality = new M.Quality({ bitrate: p.bitrate });
  const codec = await M.getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1', 'vp8'], { width: b, height: h, quality, frameRate: FPS });
  if (!codec) throw new Error(T('Dieser Browser kann keine Videos erzeugen. Nimm Chrome, Edge oder ein aktuelles Safari.', 'This browser cannot create videos. Use Chrome, Edge or a recent Safari.'));
  leinwand.width = b; leinwand.height = h;
  const c = leinwand.getContext('2d', { alpha: false });
  let bytes = 0; const zaehle = x => { bytes += x.byteLength; };
  const datei = schreiber(FILMDATEI);
  await datei.auf();
  const aus = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: false }), target: new M.StreamTarget(datei.strom(), { chunked: true, chunkSize: 4 << 20 }) });
  const bild = new M.CanvasSource(leinwand, { codec, quality, keyFrameInterval: SEK, onEncodedPacket: zaehle });
  aus.addVideoTrack(bild, { frameRate: FPS });
  const klang = ton && new M.AudioBufferSource({ codec: ton, quality: new M.Quality({ bitrate: TON }), onEncodedPacket: zaehle });
  if (klang) aus.addAudioTrack(klang);
  const kaputt = [], sekunden = laenge(clips);
  let nr = 0, fertig = false;
  try {
    await aus.start();
    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i];
      melde({ i, n: clips.length });
      let ein, folge;
      if (clip.fehlt) {
        signal.throwIfAborted();
        zeichneLuecke(c, b, h); beschrifte(c, b, h, o, clip.tag, clip.nr, von);
        for (let k = 0; k < LUECKE * FPS; k++) await bild.add(nr++ / FPS, 1 / FPS);
        if (klang) await klang.add(await tonVon(null, null, 0, LUECKE));
      } else try {
        const blob = await clip.lies();
        ein = new M.Input({ source: new M.BlobSource(blob), formats: M.ALL_FORMATS });
        const v = await ein.getPrimaryVideoTrack(), a = klang && await ein.getPrimaryAudioTrack();
        if (!v || !await v.canDecode()) throw new Error('nicht lesbar');
        const t0 = await v.getFirstTimestamp(), da = await v.computeDuration() - t0;
        const bilder = da > SEK - .4 ? SEK * FPS : Math.max(1, Math.floor(da * FPS));
        folge = new M.VideoSampleSink(v).samplesAtTimestamps(Array.from({ length: bilder }, (_, k) => t0 + k / FPS + .001));
        let geht = true;
        for (let k = 0; k < bilder; k++) {
          signal.throwIfAborted();
          let s = null;
          if (geht) try { s = (await folge.next()).value; } catch { geht = false; }
          if (!s && k === 0) throw new Error('nicht lesbar');
          if (s) {
            zeichneBild(c, b, h, s.displayWidth, s.displayHeight, (z, ...wo) => s.draw(z, ...wo));
            s.close();
            beschrifte(c, b, h, o, clip.tag, clip.nr, von);
          }                                     // sonst bleibt das letzte Bild stehen
          try { await bild.add(nr++ / FPS, 1 / FPS); } catch (x) { x.schlimm = true; throw x; }
        }
        if (klang) {
          const t = await tonVon(blob, a, t0, bilder / FPS);
          try { await klang.add(t); } catch (x) { x.schlimm = true; throw x; }
        }
      } catch (x) {
        if (signal.aborted || x.schlimm) throw x;
        kaputt.push(clip.tag);                  // ein defekter Clip soll nicht den ganzen Film verhindern
      } finally { await folge?.return?.().catch(() => {}); ein?.dispose(); }
      // Wird der Film zu groß? Dann früh abbrechen statt erst am Ende.
      const fertigSek = nr / FPS, hoch = bytes / Math.max(fertigSek, .1) * sekunden;
      if (bytes > grenze * .98 || (fertigSek >= sekunden * .1 && fertigSek > 2 * SEK && hoch > grenze * .98)) return { passt: grenze * .9 / hoch };
      await new Promise(r => setTimeout(r));
    }
    if (!nr) throw new Error(T('Keiner der Clips ließ sich lesen.', 'None of the clips could be read.'));
    await aus.finalize();
    fertig = true;
  } finally {
    if (!fertig) await aus.cancel().catch(() => {});
    await datei.zu();
    if (!fertig) await filmWeg();
  }
  const f = await filmDatei();
  return f.size > grenze ? { passt: grenze * .9 / f.size } : { datei: f, sekunden: nr / FPS, hoehe: p.hoehe, codec, kaputt };
}

/** Schneidet aus einem vorhandenen Video 3 Sekunden heraus und verkleinert es auf höchstens 1080p. */
export async function schneide(datei, von) {
  const M = await bib();
  const input = new M.Input({ source: new M.BlobSource(datei), formats: M.ALL_FORMATS });
  try {
    const v = await input.getPrimaryVideoTrack();
    if (!v || !await v.canDecode()) throw new Error('nicht lesbar');
    const b = await v.getDisplayWidth(), h = await v.getDisplayHeight(), f = Math.min(1, 1080 / Math.min(b, h));
    const gerade = x => Math.round(x * f / 2) * 2;
    const target = new M.BufferTarget(), output = new M.Output({ format: new M.Mp4OutputFormat(), target });
    const k = await M.Conversion.init({
      input, output, tracks: 'primary', trim: { start: von, end: von + SEK + .1 }, showWarnings: false,
      video: { width: gerade(b), height: gerade(h), fit: 'fill', forceTranscode: true, quality: new M.Quality({ bitrate: 6e6 }), allowTransformationMetadata: false },
    });
    if (!k.isValid) throw new Error('nicht lesbar');
    await k.execute();
    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally { input.dispose(); }
}
