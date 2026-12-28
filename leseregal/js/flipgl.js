// Umblättern auf der Grafikkarte (WebGL). Gleiche Biegung wie in flip.js, aber ruckelfrei:
// Die Seitenbilder liegen schon als Texturen bereit, pro Bild werden nur 130 Punkte berechnet.
const N = 64, LAG = .6;
const clamp = x => x < 0 ? 0 : x > 1 ? 1 : x;
const ease = x => x * x * (3 - 2 * x);
const VS = `attribute vec4 p; attribute vec3 q; varying vec3 v; void main(){ gl_Position = p; v = q; }`;
const FS = `precision mediump float; varying vec3 v; uniform sampler2D a, b; uniform vec4 blank; uniform float mode;
void main(){
  if (mode > .5) { gl_FragColor = vec4(vec3(.03,.08,.09) * v.z, v.z); return; }
  vec3 c; float d;
  if (gl_FrontFacing) { c = texture2D(a, v.xy).rgb; d = .34; }
  else { c = blank.a > .5 ? blank.rgb : texture2D(b, vec2(1. - v.x, v.y)).rgb; d = .24; }
  gl_FragColor = vec4(mix(c, vec3(.03,.08,.09), d * v.z), 1.);
}`;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

export function createFlipper(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  let prog, buf, loc, gen = 0, lost = false;
  const papers = new Map(), data = new Float32Array((N + 1) * 2 * 7);
  function init() {
    prog = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
      const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(prog, o);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    const p = gl.getAttribLocation(prog, 'p'), q = gl.getAttribLocation(prog, 'q');
    gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 4, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(q); gl.vertexAttribPointer(q, 3, gl.FLOAT, false, 28, 16);
    loc = Object.fromEntries(['a', 'b', 'blank', 'mode'].map(n => [n, gl.getUniformLocation(prog, n)]));
    gl.uniform1i(loc.a, 0); gl.uniform1i(loc.b, 1);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL);
    papers.clear(); gen++;
    return true;
  }
  if (!init()) return null;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { lost = !init(); });
  function texture(src, w = 0, h = 0) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    return { t, gen };
  }
  function paper(hex) {
    if (!papers.has(hex)) papers.set(hex, texture(new Uint8Array([...rgb(hex).map(x => Math.round(x * 255)), 255]), 1, 1));
    return papers.get(hex);
  }
  const strip = (n, mode) => { gl.uniform1f(loc.mode, mode); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, n * 7)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, n); };
  return {
    ok: () => !lost,
    upload: c => lost ? null : texture(c),
    valid: x => !!x && x.gen === gen,
    free: x => { if (x && x.gen === gen && !lost) gl.deleteTexture(x.t); },
    // Maße in CSS-Pixeln wie bei drawLeaf; front/back sind Texturen oder null
    draw(o) {
      if (lost) return;
      const { spine, top, w, h, t, W, H } = o, D = w * 4.2, ds = w / N;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      let i = 0;
      const put = (x, y, z, u, v, s) => {
        const k = 1 - z / D, X = W / 2 + (x - W / 2) / k, Y = H / 2 + (y - H / 2) / k;
        data[i++] = (X / W * 2 - 1) * k; data[i++] = (1 - Y / H * 2) * k; data[i++] = -.9 * z / w * k; data[i++] = k;
        data[i++] = u; data[i++] = v; data[i++] = s;
      };
      // Schatten auf den Seiten darunter
      gl.disable(gl.DEPTH_TEST);
      const lift = .34 * Math.sin(Math.PI * t);
      for (const d of o.double ? [1, -1] : [1]) {
        i = 0;
        for (const [x, s] of [[spine, lift], [spine + d * w, 0]]) { put(x, top, 0, 0, 0, s); put(x, top + h, 0, 0, 0, s); }
        strip(4, 1);
      }
      gl.enable(gl.DEPTH_TEST);
      const back = o.back || paper(o.paper), blank = !o.back && o.blank ? [...rgb(o.blank), 1] : [0, 0, 0, 0];
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, (o.front || paper(o.paper)).t);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, back.t);
      gl.uniform4fv(loc.blank, blank);
      const angle = u => Math.PI * ease(clamp(t * (1 + LAG) - LAG * (1 - u)));
      let x = spine, z = 0; i = 0;
      for (let n = 0; n <= N; n++) {
        const s = 1 - Math.abs(Math.cos(angle(n / N)));
        put(x, top, z, n / N, 0, s); put(x, top + h, z, n / N, 1, s);
        const a = angle((n + .5) / N); x += Math.cos(a) * ds; z += Math.sin(a) * ds;
      }
      strip((N + 1) * 2, 0);
    }
  };
}
