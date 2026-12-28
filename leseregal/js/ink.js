// Striche: {tool, color, w, pts:[x,y,druck,...]}, alles relativ zur Seitenbreite
export function drawStroke(c, W, s, night) {
  const p = s.pts, w = s.w * W;
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = c.fillStyle = night && s.color === '#1c2326' ? '#e9ecea' : s.color;
  c.globalAlpha = s.tool === 'marker' ? .48 : 1;
  if (p.length < 6) {
    c.beginPath(); c.arc(p[0] * W, p[1] * W, w / 2, 0, 7); c.fill();
  } else if (s.tool === 'marker') {
    c.lineWidth = w; c.beginPath(); c.moveTo(p[0] * W, p[1] * W);
    for (let i = 3; i < p.length - 3; i += 3)
      c.quadraticCurveTo(p[i] * W, p[i + 1] * W, (p[i] + p[i + 3]) / 2 * W, (p[i + 1] + p[i + 4]) / 2 * W);
    c.lineTo(p[p.length - 3] * W, p[p.length - 2] * W); c.stroke();
  } else {
    let x = p[0] * W, y = p[1] * W;
    for (let i = 3; i < p.length; i += 3) {
      const last = i + 3 >= p.length;
      const mx = (last ? p[i] : (p[i] + p[i + 3]) / 2) * W, my = (last ? p[i + 1] : (p[i + 1] + p[i + 4]) / 2) * W;
      c.lineWidth = w * (.4 + 1.2 * p[i + 2]);
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(p[i] * W, p[i + 1] * W, mx, my); c.stroke();
      x = mx; y = my;
    }
  }
  c.globalAlpha = 1;
}
// Nur der neue Teil eines Stiftstrichs, ab Punkt i (für flüssiges Zeichnen)
export function drawTail(c, W, s, i, night) {
  const from = Math.max(0, i - 6);
  drawStroke(c, W, { ...s, pts: s.pts.slice(from) }, night);
}
export function drawInk(canvas, strokes, night) {
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, canvas.width, canvas.height);
  for (const s of strokes || []) drawStroke(c, canvas.width, s, night);
}
export function hits(s, x, y, r) {
  const p = s.pts, R = (r + s.w / 2) ** 2;
  for (let i = 0; i < p.length; i += 3) {
    const j = Math.min(i + 3, p.length - 3), dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((x - p[i]) * dx + (y - p[i + 1]) * dy) / l)) : 0;
    if ((p[i] + t * dx - x) ** 2 + (p[i + 1] + t * dy - y) ** 2 <= R) return true;
  }
  return false;
}
