// Schreibt den Film Stück für Stück in eine Datei im Browser-Speicher, damit er nie ganz im Arbeitsspeicher liegt.
let h;
onmessage = async ({ data: m }) => {
  try {
    if (m.name) {
      const ordner = await navigator.storage.getDirectory();
      h = await (await ordner.getFileHandle(m.name, { create: true })).createSyncAccessHandle();
      h.truncate(0);
    } else if (m.data) {
      if (h.write(m.data, { at: m.position }) !== m.data.byteLength) throw new DOMException('voll', 'QuotaExceededError');
    } else if (h) { h.flush(); h.close(); h = null; }
    postMessage({});
  } catch (x) { postMessage({ fehler: x.name, text: x.message }); }
};
