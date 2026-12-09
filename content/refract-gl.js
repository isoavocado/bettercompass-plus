// WebGL glass shader: refraction through a bevelled rounded rectangle, chromatic aberration, Fresnel rim and a specular highlight.
// Pure GL (no DOM) so it can be tested on its own. The idea (SDF bevel -> surface normal -> bent lookup into a background
// texture) follows the technique shown by ybouane/liquidglass (MIT); the shader here is written for this extension, which only
// refracts the background layer rather than rasterising the whole page.
const REFRACT_VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const REFRACT_FS = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uScene;   // the background, blurred
uniform sampler2D uSharp;   // the same background, sharp: the bent rim shows this so refraction stays visible under heavy blur
uniform vec2 uSceneSize;   // background texture size (device px)
uniform vec2 uOrigin;      // top-left of the element inside that texture (device px, document coords)
uniform vec2 uScroll;      // how far the canvas is scrolled (device px): the scene lookup uses the on-screen position
uniform vec2 uSize;        // panel size as rendered (device px x uScale)
uniform float uScale;      // rendered pixels per full-size pixel (1 = full resolution)
uniform float uRadius;     // corner radius (device px)
uniform float uBevel;      // bevel depth (device px): how far in from the edge the glass curves
uniform float uDistance;   // multiplier on how far the lookup shifts at the edge
uniform float uClarity;    // 0..1 how much of the sharp background shows in the bent rim
uniform vec4 uFade;        // soft clip: (clip bottom y, clip top y, fade px at the bottom, fade px at the top), canvas pixels
uniform float uRefract;    // 0..1
uniform float uAberr;      // 0..1 chromatic aberration
uniform float uEdge;       // 0..1 rim light
uniform float uSpec;       // 0..1 specular
uniform float uFresnel;    // 0..1
uniform vec2 uLight;       // direction towards the light (x right, y down)
uniform vec4 uTint;        // glass tint rgb + strength

float sd(vec2 p, vec2 hs, float r) {
  vec2 q = abs(p) - (hs - r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

// Smooth maximum: like max(a, b) but rounded off where a and b are close.
float smax(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return max(a, b) + h * h * k * 0.25;
}
// The same shape with the crease rounded off, used for the bevel profile only (the mask keeps the exact shape).
float sdSoft(vec2 p, vec2 hs, float r, float k) {
  vec2 q = abs(p) - (hs - r);
  return length(max(q, 0.0)) + min(smax(q.x, q.y, k), 0.0) - r;
}
// Which way is "out of the glass". The exact gradient flips from the x direction to the y direction across the
// 45-degree line running in from each corner, which showed up as a hard seam once the bevel was deeper than the
// corner radius. Deep inside, blend the two directions smoothly across that line instead (near the edges the
// exact direction is kept, so straight sides and the corner arcs are unchanged).
vec2 outward(vec2 p, vec2 hs, float r, float tau) {
  vec2 e = vec2(1.0, 0.0);
  vec2 g = vec2(sd(p + e.xy, hs, r) - sd(p - e.xy, hs, r), sd(p + e.yx, hs, r) - sd(p - e.yx, hs, r));
  vec2 n = g / max(length(g), 1e-4);
  vec2 q = abs(p) - (hs - r);
  float depth = min(-q.x, -q.y);                       // > 0 only past both straight-edge bands
  if (depth <= 0.0) return n;
  vec2 sgn = vec2(p.x >= 0.0 ? 1.0 : -1.0, p.y >= 0.0 ? 1.0 : -1.0);
  float dx = -q.x, dy = -q.y, m = min(dx, dy);         // how far each straight edge is; the nearer one leads
  vec2 soft = normalize(vec2(sgn.x * exp(-(dx - m) / tau), sgn.y * exp(-(dy - m) / tau)));
  return normalize(mix(n, soft, smoothstep(0.0, 2.0 * tau, depth)));
}

void main() {
  vec2 local = vec2(vUv.x, 1.0 - vUv.y) * uSize;       // pixels of the panel as rendered (uScale < 1 renders large panels smaller)
  vec2 hs = 0.5 * uSize;
  vec2 p = local - hs;
  float r = clamp(uRadius, 0.0, min(hs.x, hs.y));
  float d = sd(p, hs, r);
  float mask = clamp(0.5 - d, 0.0, 1.0);
  float fy = gl_FragCoord.y;                           // panels that scroll under a header fade out instead of being cut off
  if (uFade.z > 0.0) mask *= smoothstep(uFade.x, uFade.x + uFade.z, fy);
  if (uFade.w > 0.0) mask *= 1.0 - smoothstep(uFade.y - uFade.w, uFade.y, fy);
  if (mask <= 0.0) { gl_FragColor = vec4(0.0); return; }

  float bevel = max(min(uBevel, min(hs.x, hs.y)), 1.0);
  float tau = max(bevel * 0.2, 3.0);                    // width of the rounded-off crease
  float t = clamp(-sdSoft(p, hs, r, 2.0 * tau) / bevel, 0.0, 1.0);              // 0 at the edge, 1 once past the bevel
  vec2 base = uOrigin + local / uScale - uScroll;    // the same point in the background texture (on-screen device px)

  if (t >= 1.0) {                                      // the flat middle: one lookup, nothing to bend (most of a big panel)
    vec3 mid = mix(texture2D(uScene, base / uSceneSize).rgb, uTint.rgb, uTint.a);
    gl_FragColor = vec4(mid * mask, mask);
    return;
  }

  vec2 n2 = outward(p, hs, r, tau);                    // points out of the glass at the edge

  float u = 1.0 - t;                                   // circular bevel profile: slope grows towards the edge
  float slope = min(u / sqrt(max(1.0 - u * u, 0.02)), 4.0);

  vec2 off = n2 * slope * bevel * uRefract * 0.35 * uDistance / uScale;   // bent lookup, in full-size texture pixels
  vec2 ab = off * uAberr * 0.6;                        // each colour channel bends a little differently
  vec2 uvR = (base + off + ab) / uSceneSize, uvG = (base + off) / uSceneSize, uvB = (base + off - ab) / uSceneSize;
  vec3 soft = vec3(texture2D(uScene, uvR).r, texture2D(uScene, uvG).g, texture2D(uScene, uvB).b);
  vec3 crisp = vec3(texture2D(uSharp, uvR).r, texture2D(uSharp, uvG).g, texture2D(uSharp, uvB).b);
  float lens = pow(u, 2.2) * min(1.0, uRefract * 1.3) * uClarity;     // the curved rim is clear glass, the middle is frosted
  vec3 col = mix(soft, crisp, lens);
  col = mix(col, uTint.rgb, uTint.a);

  vec3 N = normalize(vec3(n2 * slope, 1.0));
  float fres = pow(1.0 - N.z, 2.0);
  vec3 H = normalize(normalize(vec3(uLight, 0.7)) + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(N, H), 0.0), 24.0);
  float rim = pow(u, 4.0);                             // brighter very close to the edge
  float zone = smoothstep(1.0, 0.0, t);                // highlights live in the bevel, not the flat middle
  col += vec3(1.0) * (rim * uEdge * 0.6 + fres * uFresnel * 0.35 + spec * uSpec * 0.6) * zone;

  col = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(col * mask, mask);               // premultiplied alpha
}`;

// Blur is done here (not with canvas filters, which some browsers ignore): shrink the scene, then a separable Gaussian.
const BLUR_VS = REFRACT_VS;
const DOWN_FS = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;       // 1 / source size
uniform float uR;          // source texels per output texel
void main() {
  vec3 acc = vec3(0.0);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec2 o = (vec2(float(x), float(y)) - 1.5) / 4.0 * uR;
    acc += texture2D(uTex, vUv + o * uTexel).rgb;
  }
  gl_FragColor = vec4(acc / 16.0, 1.0);
}`;
const GAUSS_FS = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uStep;        // one tap in uv units, along the blur direction
uniform float uW[13];
void main() {
  vec3 acc = texture2D(uTex, vUv).rgb * uW[0];
  for (int i = 1; i < 13; i++) {
    vec2 o = uStep * float(i);
    acc += (texture2D(uTex, vUv + o).rgb + texture2D(uTex, vUv - o).rgb) * uW[i];
  }
  gl_FragColor = vec4(acc, 1.0);
}`;
function gaussWeights(sigma) {                 // 13 one-sided taps, normalised so centre + 2 * rest = 1
  const w = Array.from({ length: 13 }, (_, i) => Math.exp(-(i * i) / (2 * sigma * sigma)));
  const sum = w[0] + 2 * w.slice(1).reduce((x, y) => x + y, 0);
  return new Float32Array(w.map(v => v / sum));
}

class GlassGL {
  constructor(gl) {
    this.gl = gl;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s));
      return s;
    };
    const program = (vs, fs) => {
      const p = gl.createProgram();
      gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, 'aPos');                 // the one quad buffer is bound to location 0 for every program
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
      return p;
    };
    const prog = program(REFRACT_VS, REFRACT_FS);
    this.prog = prog;
    this.down = program(BLUR_VS, DOWN_FS);
    this.gauss = program(BLUR_VS, GAUSS_FS);
    this.u = {};
    for (const n of ['uScene', 'uSharp', 'uScale', 'uDistance', 'uClarity', 'uFade', 'uSceneSize', 'uOrigin', 'uScroll', 'uSize', 'uRadius', 'uBevel', 'uRefract', 'uAberr', 'uEdge', 'uSpec', 'uFresnel', 'uLight', 'uTint']) {
      this.u[n] = gl.getUniformLocation(prog, n);
    }
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.sceneSize = [1, 1];
    this.blurTex = this.tex;                       // what draw() samples; replaced by blur()
    this.targets = null;
  }

  _target(w, h) {                                  // a colour texture we can render into
    const gl = this.gl, tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  }

  // Gaussian-blur the current scene (sigma in scene pixels, like CSS blur()). 0 = leave it sharp.
  blur(sigma) {
    const gl = this.gl;
    gl.disable(gl.SCISSOR_TEST);                   // a previous frame leaves its clip on; the blur passes must cover whole textures
    if (this.targets) { for (const t of this.targets) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); } this.targets = null; }
    if (!(sigma > 0.5)) { this.blurTex = this.tex; return; }
    const [W, H] = this.sceneSize;
    const r = Math.max(1, Math.ceil(sigma / 4)), sr = sigma / r;          // shrink so the Gaussian stays within 12 taps
    const cw = Math.max(2, Math.ceil(W / r)), ch = Math.max(2, Math.ceil(H / r));
    const A = this._target(cw, ch), B = this._target(cw, ch);
    this.targets = [A, B];
    const pass = (prog, target, src, setup) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
      gl.viewport(0, 0, target.w, target.h);
      gl.useProgram(prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, src);
      gl.uniform1i(gl.getUniformLocation(prog, 'uTex'), 0);
      setup();
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const loc = (p, n) => gl.getUniformLocation(p, n);
    pass(this.down, A, this.tex, () => { gl.uniform2f(loc(this.down, 'uTexel'), 1 / W, 1 / H); gl.uniform1f(loc(this.down, 'uR'), r); });
    const w = gaussWeights(sr);
    pass(this.gauss, B, A.tex, () => { gl.uniform2f(loc(this.gauss, 'uStep'), 1 / cw, 0); gl.uniform1fv(loc(this.gauss, 'uW[0]'), w); });
    pass(this.gauss, A, B.tex, () => { gl.uniform2f(loc(this.gauss, 'uStep'), 0, 1 / ch); gl.uniform1fv(loc(this.gauss, 'uW[0]'), w); });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.blurTex = A.tex;
  }

  // source: a canvas/image, or an RGBA Uint8Array with width/height
  setScene(source, width, height) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (ArrayBuffer.isView(source)) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    this.sceneSize = [width ?? source.width, height ?? source.height];
    this.blurTex = this.tex;
  }

  // Start a frame on the page-sized canvas: clear it, and let draw() clip each panel with a scissor.
  // `clearRects` are the areas that hold glass (where the panels were and where they are going).
  // Clearing only those is much cheaper than wiping the whole page every frame, which was the
  // single most expensive thing in the loop.
  begin(clearRects = null) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    if (!clearRects || !clearRects.length) {
      gl.clear(gl.COLOR_BUFFER_BIT);
    } else {
      gl.enable(gl.SCISSOR_TEST);
      for (const r of clearRects) {
        const x = Math.max(0, Math.floor(r.x));
        const y = Math.max(0, Math.floor(r.y));
        const w = Math.max(0, Math.ceil(r.w));
        const h = Math.max(0, Math.ceil(r.h));
        if (!w || !h) continue;
        gl.scissor(x, y, w, h);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
    }
    gl.enable(gl.SCISSOR_TEST);
    this.paged = true;
  }

  // Draws one panel. Page mode (after begin()): o.vx/o.vy is the panel's lower-left corner on the canvas (GL coordinates),
  // o.clip = {x, y, w, h} the part of it that may show. Otherwise it fills a canvas of exactly o.w x o.h (used by the checks).
  draw(o) {
    const gl = this.gl, u = this.u;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (o.vx !== undefined) {
      gl.viewport(o.vx, o.vy, o.w, o.h);
      if (o.clip) gl.scissor(o.clip.x, o.clip.y, o.clip.w, o.clip.h);
    } else {
      gl.disable(gl.SCISSOR_TEST);
      gl.viewport(0, 0, o.w, o.h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.useProgram(this.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.blurTex);
    gl.uniform1i(u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(u.uSharp, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(u.uSceneSize, this.sceneSize[0], this.sceneSize[1]);
    gl.uniform2f(u.uOrigin, o.x, o.y);
    gl.uniform2f(u.uScroll, o.scroll?.[0] ?? 0, o.scroll?.[1] ?? 0);
    gl.uniform2f(u.uSize, o.w, o.h);
    gl.uniform1f(u.uScale, o.scale ?? 1);
    gl.uniform1f(u.uDistance, o.distance ?? 1);
    gl.uniform1f(u.uClarity, o.clarity ?? 0.9);
    const f = o.fade ?? [0, 0, 0, 0];
    gl.uniform4f(u.uFade, f[0], f[1], f[2], f[3]);
    gl.uniform1f(u.uRadius, o.radius);
    gl.uniform1f(u.uBevel, o.bevel);
    gl.uniform1f(u.uRefract, o.refract);
    gl.uniform1f(u.uAberr, o.aberration);
    gl.uniform1f(u.uEdge, o.edge);
    gl.uniform1f(u.uSpec, o.specular);
    gl.uniform1f(u.uFresnel, o.fresnel);
    gl.uniform2f(u.uLight, o.light[0], o.light[1]);
    gl.uniform4f(u.uTint, o.tint[0], o.tint[1], o.tint[2], o.tint[3]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
