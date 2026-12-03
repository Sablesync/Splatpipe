// SplatPipe: the spinning 3D logo on Home. Plain WebGL2, no libraries, nothing from a CDN.
// The tile with the S raised on it is a mesh pushed out by img/logo3d/height.png (a front and a back), lit per pixel
// from normal.png and coloured by albedo.png. It turns by itself; drag it to turn it yourself.
// If WebGL2 is missing, or the textures fail, the flat picture already in the page simply stays.
//   ?logoangle=1.2 in the address freezes it at that angle (handy for checking a view).

const GRID = 448;                 // mesh cells per side (about 1.7 px of the 768 px texture)
const HEIGHT_SCALE = 64 / 768;    // height.png: white = 64 px of a 768 px tile
const BLEED = 1.36;               // the canvas is this much bigger than the logo box (CSS: 136%, inset -18%), so the turning edges never clip
const FOV = 28 * Math.PI / 180;
const DIST = BLEED / (2 * Math.tan(FOV / 2));   // puts the face-on tile exactly in the box
const AUTO = 0.72;                // radians a second (one turn in about nine seconds)
const RIM = [0.36, 0.88, 0.90];   // the rim light picks up the gradient's cyan

const VS = `#version 300 es
in vec2 aUV;
uniform sampler2D uHeight;
uniform mat4 uMV, uP;
uniform float uSide, uHS;
out vec2 vTex; out vec3 vPos; out float vSide;
void main() {
  vec2 t = uSide > 0.0 ? aUV : vec2(1.0 - aUV.x, aUV.y);     // the back is the same picture, mirrored so it reads right from behind
  float h = textureLod(uHeight, t, 0.0).r * uHS;
  vec4 pv = uMV * vec4(aUV.x - 0.5, 0.5 - aUV.y, uSide * h, 1.0);
  vTex = t; vPos = pv.xyz; vSide = uSide;
  gl_Position = uP * pv;
}`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D uAlbedo, uNormal;
uniform mat3 uRot;
uniform vec3 uRim;
in vec2 vTex; in vec3 vPos; in float vSide;
out vec4 outColor;
void main() {
  vec4 a = texture(uAlbedo, vTex);
  float cover = smoothstep(0.30, 0.70, a.a);
  if (cover < 0.01) discard;
  vec3 nt = texture(uNormal, vTex).xyz * 2.0 - 1.0;
  vec3 n = normalize(uRot * (vSide > 0.0 ? nt : vec3(-nt.x, nt.y, -nt.z)));
  vec3 V = normalize(-vPos);
  vec3 L1 = normalize(vec3(-0.5, 0.7, 0.55)), L2 = normalize(vec3(0.75, -0.35, 0.45)), L3 = normalize(vec3(0.1, -0.9, 0.35));
  float d1 = max(dot(n, L1), 0.0), d2 = max(dot(n, L2), 0.0), d3 = max(dot(n, L3), 0.0);
  float sp = max(dot(n, normalize(L1 + V)), 0.0);
  float shade = 0.40 + 0.78 * d1 + 0.20 * d2 + 0.10 * d3;
  float rim = pow(1.0 - max(dot(n, V), 0.0), 2.2);
  float sky = pow(n.y * 0.5 + 0.5, 1.6) * 0.10;
  vec3 col = a.rgb * shade + vec3(pow(sp, 38.0) * 0.95 + pow(sp, 7.0) * 0.12) + uRim * rim * 0.30 + sky;
  col = clamp(col, 0.0, 1.0);
  outColor = vec4(col * cover, cover);
}`;

// ---- tiny matrix helpers (column-major, like GL wants) ----
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
const move = (z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, z, 1]);
const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };

async function start(root) {
  const fallback = root.querySelector('img');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const q = new URLSearchParams(location.search);
  const base = root.dataset.src || 'img/logo3d/';

  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'SplatPipe logo, turning. Drag to turn it.');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) throw new Error('no WebGL2');

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const U = (n) => gl.getUniformLocation(prog, n);

  // the flat grid of cells; the vertex shader lifts it
  const G = GRID, uv = new Float32Array((G + 1) * (G + 1) * 2);
  for (let j = 0, k = 0; j <= G; j++) for (let i = 0; i <= G; i++) { uv[k++] = i / G; uv[k++] = j / G; }
  const idx = new Uint32Array(G * G * 6);
  for (let j = 0, k = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const a = j * (G + 1) + i, b = a + 1, c = a + G + 1, d = c + 1;
    idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
  }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aUV'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

  const image = (u) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('texture ' + u)); i.src = u; });
  const texture = (unit, img, mip) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const [alb, nor, hei] = await Promise.all(['albedo.png', 'normal.png', 'height.png'].map((f) => image(base + f)));
  texture(0, alb, true); texture(1, nor, true); texture(2, hei, false);
  gl.uniform1i(U('uAlbedo'), 0); gl.uniform1i(U('uNormal'), 1); gl.uniform1i(U('uHeight'), 2);
  gl.uniform1f(U('uHS'), HEIGHT_SCALE); gl.uniform3fv(U('uRim'), RIM);

  gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  // ---- state: spin about the vertical axis, a gentle nod, drag with a little inertia ----
  let spin = Number(q.get('logoangle')) || 0, tilt = -0.1, vel = 0, dragging = false, lastX = 0, lastY = 0, lastT = 0;
  const auto = !reduced && !q.has('logoangle');
  let visible = true, running = false, prev = 0, w = 0, h = 0;

  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2), s = Math.max(1, Math.round((canvas.clientWidth || root.clientWidth * BLEED) * dpr));
    if (s !== w) { w = h = s; canvas.width = canvas.height = s; gl.viewport(0, 0, s, s); gl.uniformMatrix4fv(U('uP'), false, persp(FOV, 1, 0.5, 10)); }
  }
  function draw() {
    size();
    const R = mul(rotX(tilt), rotY(spin)), MV = mul(move(-DIST), R);
    gl.uniformMatrix4fv(U('uMV'), false, MV);
    gl.uniformMatrix3fv(U('uRot'), false, new Float32Array([R[0], R[1], R[2], R[4], R[5], R[6], R[8], R[9], R[10]]));
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const side of [1, -1]) { gl.uniform1f(U('uSide'), side); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0); }
  }
  function frame(now) {
    if (!visible) { running = false; return; }
    const dt = Math.min(0.05, (now - prev) / 1000 || 0); prev = now;
    if (!dragging) {
      spin += (vel + (auto ? AUTO : 0)) * dt;
      vel *= Math.pow(0.03, dt);                                               // the flick from a drag fades out
      const target = auto ? -0.10 + 0.09 * Math.sin(now / 1700) : tilt;
      tilt += (target - tilt) * Math.min(1, dt * 3);
    }
    draw();
    requestAnimationFrame(frame);
  }
  const run = () => { if (!running && visible) { running = true; prev = performance.now(); requestAnimationFrame(frame); } };

  root.addEventListener('pointerdown', (e) => { if (e.button) return; dragging = true; vel = 0; lastX = e.clientX; lastY = e.clientY; lastT = e.timeStamp; root.setPointerCapture(e.pointerId); root.classList.add('is-drag'); });
  root.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY, dt = Math.max(1, e.timeStamp - lastT) / 1000;
    spin += dx * 0.012; tilt = Math.max(-0.5, Math.min(0.5, tilt + dy * 0.008));
    vel = Math.max(-9, Math.min(9, 0.6 * vel + 0.4 * (dx * 0.012) / dt));
    lastX = e.clientX; lastY = e.clientY; lastT = e.timeStamp;
    if (!running) draw();                                                      // a still logo still follows the finger
  });
  const release = () => { dragging = false; root.classList.remove('is-drag'); };
  root.addEventListener('pointerup', release); root.addEventListener('pointercancel', release);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); visible = false; root.classList.remove('is-3d'); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) run(); }).observe(root);
  new ResizeObserver(() => { if (!running) draw(); }).observe(root);

  root.append(canvas);
  draw();                                                                       // first frame, then swap out the flat picture
  root.classList.add('is-3d');
  if (auto) run();
}

const root = document.querySelector('[data-logo3d]');
if (root) start(root).catch((e) => console.warn('3D logo off:', e));
