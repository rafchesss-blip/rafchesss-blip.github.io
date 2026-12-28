// Zeichnet ein Blatt, das sich beim Umblättern wirklich biegt:
// Das Blatt wird in schmale Streifen zerlegt, jeder Streifen hat seinen eigenen Winkel.
const N = 64, LAG = .6;
const clamp = x => x < 0 ? 0 : x > 1 ? 1 : x;
const ease = x => x * x * (3 - 2 * x);

// o: {spine, top, w, h, t, double, front:[canvas], back:[canvas], paper, blank, camX, camY}; t=0 liegt rechts, t=1 links
export function drawLeaf(c, o) {
  const { spine, top, w, h, t } = o, D = w * 4.2, ds = w / N;
  const lift = Math.sin(Math.PI * t);
  // Schatten auf den Seiten darunter
  for (const dir of [1, -1]) {
    if (dir < 0 && !o.double) continue;
    const g = c.createLinearGradient(spine, 0, spine + dir * w, 0);
    g.addColorStop(0, `rgba(8,20,24,${.34 * lift})`); g.addColorStop(1, 'rgba(8,20,24,0)');
    c.fillStyle = g; c.fillRect(dir > 0 ? spine : spine - w, top, w, h);
  }
  const strips = [];
  let x = 0, z = 0;
  for (let i = 0; i < N; i++) {
    const a = Math.PI * ease(clamp(t * (1 + LAG) - LAG * (1 - (i + .5) / N)));
    const nx = x + Math.cos(a) * ds, nz = z + Math.sin(a) * ds;
    const s0 = D / (D - z), s1 = D / (D - nz);
    strips.push({ i, a, z: (z + nz) / 2, s: (s0 + s1) / 2,
      x0: o.camX + (spine + x - o.camX) * s0, x1: o.camX + (spine + nx - o.camX) * s1 });
    x = nx; z = nz;
  }
  strips.sort((p, q) => p.z - q.z);
  for (const s of strips) {
    const isFront = s.x1 >= s.x0, left = Math.min(s.x0, s.x1) - .4, wide = Math.abs(s.x1 - s.x0) + .8;
    const y = o.camY + (top - o.camY) * s.s, hh = h * s.s;
    const u = isFront ? s.i / N : 1 - (s.i + 1) / N;
    c.fillStyle = !isFront && !o.back && o.blank || o.paper; c.fillRect(left, y, wide, hh);
    for (const img of (isFront ? o.front : o.back) || [])
      if (img?.width) c.drawImage(img, u * img.width, 0, img.width / N, img.height, left, y, wide, hh);
    const dark = (1 - Math.abs(Math.cos(s.a))) * (isFront ? .34 : .24);
    if (dark > .004) { c.fillStyle = `rgba(8,20,24,${dark})`; c.fillRect(left, y, wide, hh); }
  }
}
