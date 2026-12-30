// Kleines ZIP ohne Komprimierung (Videos sind schon komprimiert). Es besteht aus Verweisen auf die Clips,
// deshalb braucht auch eine große Sicherung kaum Arbeitsspeicher.
import { T as text } from './sprache.js';
const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = d => { let c = -1; for (let i = 0; i < d.length; i++) c = T[(c ^ d[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };

export async function packe(eintraege, melde) {
  const teile = [], liste = []; let pos = 0, n = 0;
  for (const { name, lies } of eintraege) {
    const blob = await lies(), nam = new TextEncoder().encode(name), pruef = crc(new Uint8Array(await blob.arrayBuffer()));
    const felder = v => { v.setUint16(0, 20, true); v.setUint16(2, 0x800, true); v.setUint32(6, 0x21 << 16, true); v.setUint32(10, pruef, true); v.setUint32(14, blob.size, true); v.setUint32(18, blob.size, true); v.setUint16(22, nam.length, true); };
    const kopf = new DataView(new ArrayBuffer(30)); kopf.setUint32(0, 0x04034b50, true); felder(new DataView(kopf.buffer, 4));
    const zent = new DataView(new ArrayBuffer(46)); zent.setUint32(0, 0x02014b50, true); zent.setUint16(4, 20, true); felder(new DataView(zent.buffer, 6)); zent.setUint32(42, pos, true);
    teile.push(kopf.buffer, nam, blob); liste.push(zent.buffer, nam);
    pos += 30 + nam.length + blob.size;
    if (pos > 4e9) throw new Error(text('Die Sicherung wäre größer als 4 GB.', 'The backup would be larger than 4 GB.'));
    melde?.(++n);
  }
  const verz = new Blob(liste), ende = new DataView(new ArrayBuffer(22));
  ende.setUint32(0, 0x06054b50, true); ende.setUint16(8, n, true); ende.setUint16(10, n, true); ende.setUint32(12, verz.size, true); ende.setUint32(16, pos, true);
  return new Blob([...teile, verz, ende.buffer], { type: 'application/zip' });
}

export async function oeffne(datei) {
  const falsch = () => new Error('Das ist keine Jahresfilm-Sicherung.');
  const ab = Math.max(0, datei.size - 65557), schluss = new DataView(await datei.slice(ab).arrayBuffer());
  let e = schluss.byteLength - 22;
  while (e >= 0 && schluss.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw falsch();
  const n = schluss.getUint16(e + 10, true), gr = schluss.getUint32(e + 12, true), start = schluss.getUint32(e + 16, true);
  const v = new DataView(await datei.slice(start, start + gr).arrayBuffer()), m = new Map();
  for (let i = 0, p = 0; i < n; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw falsch();
    const art = v.getUint16(p + 10, true), g = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), wo = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(v.buffer, p + 46, nl));
    m.set(name, async typ => {
      if (art) throw new Error(text('Die Sicherung wurde neu gepackt und lässt sich so nicht lesen.', 'This backup was repacked and cannot be read like this.'));
      const k = new DataView(await datei.slice(wo, wo + 30).arrayBuffer()), a = wo + 30 + k.getUint16(26, true) + k.getUint16(28, true);
      return datei.slice(a, a + g, typ);
    });
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return m;
}
