// WebGPU glass renderer: the same drawing interface as GlassGL, but the panels, blur and
// compositing all run on WebGPU. WebGL remains the fallback when WebGPU is missing or fails.
// WGSL shader follows the same signed-distance bevel + bent scene lookup as the WebGL shader.

const GPU_VS = `
struct VOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vsMain(@builtin(vertex_index) vid: u32) -> VOut {
  var corners = array<vec2<f32>, 4>(
    vec2<f32>(-1.0, 1.0),
    vec2<f32>(1.0, 1.0),
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(1.0, -1.0)
  );
  let c = corners[vid];
  var res: VOut;
  res.pos = vec4<f32>(c, 0.0, 1.0);
  res.uv = vec2<f32>(c.x * 0.5 + 0.5, 0.5 - c.y * 0.5);
  return res;
}`;

const GPU_FS = `
struct PanelU {
  rect: vec4<f32>,         // x, y, w, h (top-left device px)
  originScroll: vec4<f32>, // origin x, y, scroll x, y
  params: vec4<f32>,       // scale, radius, bevel, distance
  params2: vec4<f32>,      // clarity, refract, aberration, edge
  params3: vec4<f32>,      // specular, fresnel, scene W, scene H
  light: vec4<f32>,        // light dir x, y
  tint: vec4<f32>,
  fade: vec4<f32>,
};

@group(0) @binding(0) var sceneTex: texture_2d<f32>;
@group(0) @binding(1) var sharpTex: texture_2d<f32>;
@group(0) @binding(2) var linSamp: sampler;
@group(1) @binding(0) var<uniform> U: PanelU;

fn sd(p: vec2<f32>, hs: vec2<f32>, r: f32) -> f32 {
  let q = abs(p) - (hs - vec2<f32>(r, r));
  return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn smax(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / k;
  return max(a, b) + h * h * k * 0.25;
}

fn sdSoft(p: vec2<f32>, hs: vec2<f32>, r: f32, k: f32) -> f32 {
  let q = abs(p) - (hs - vec2<f32>(r, r));
  return length(max(q, vec2<f32>(0.0))) + min(smax(q.x, q.y, k), 0.0) - r;
}

fn outward(p: vec2<f32>, hs: vec2<f32>, r: f32, tau: f32) -> vec2<f32> {
  let e = vec2<f32>(1.0, 0.0);
  let g = vec2<f32>(
    sd(p + e.xy, hs, r) - sd(p - e.xy, hs, r),
    sd(p + e.yx, hs, r) - sd(p - e.yx, hs, r)
  );
  let n = g / max(length(g), 1e-4);
  let q = abs(p) - (hs - vec2<f32>(r, r));
  let depth = min(-q.x, -q.y);
  if (depth <= 0.0) { return n; }
  let sgn = vec2<f32>(select(-1.0, 1.0, p.x >= 0.0), select(-1.0, 1.0, p.y >= 0.0));
  let dx = -q.x;
  let dy = -q.y;
  let m = min(dx, dy);
  let soft = normalize(vec2<f32>(sgn.x * exp(-(dx - m) / tau), sgn.y * exp(-(dy - m) / tau)));
  return normalize(mix(n, soft, smoothstep(0.0, 2.0 * tau, depth)));
}

@fragment
fn fsMain(input: VOut) -> @location(0) vec4<f32> {
  let size = U.rect.zw;
  let local = input.pos.xy - U.rect.xy;
  let hs = 0.5 * size;
  let p = local - hs;
  let r = clamp(U.params.y, 0.0, min(hs.x, hs.y));
  let d = sd(p, hs, r);
  let mask = clamp(0.5 - d, 0.0, 1.0);
  if (mask <= 0.0) { return vec4<f32>(0.0); }

  let bevel = max(min(U.params.z, min(hs.x, hs.y)), 1.0);
  let tau = max(bevel * 0.2, 3.0);
  let t = clamp(-sdSoft(p, hs, r, 2.0 * tau) / bevel, 0.0, 1.0);
  let base = U.originScroll.xy + local / U.params.x - U.originScroll.zw;
  let sceneSize = vec2<f32>(U.params3.z, U.params3.w);
  let uvBase = base / sceneSize;

  if (t >= 1.0) {
    let mid = mix(textureSampleLevel(sceneTex, linSamp, uvBase, 0.0).rgb, U.tint.rgb, U.tint.a);
    return vec4<f32>(mid * mask, mask);
  }

  let n2 = outward(p, hs, r, tau);
  let u = 1.0 - t;
  let slope = min(u / sqrt(max(1.0 - u * u, 0.02)), 4.0);
  let off = n2 * slope * bevel * U.params2.y * 0.35 * U.params.w / U.params.x;
  let ab = off * U.params2.z * 0.6;
  let uvR = (base + off + ab) / sceneSize;
  let uvG = uvBase;
  let uvB = (base + off - ab) / sceneSize;
  let soft = vec3<f32>(
    textureSampleLevel(sceneTex, linSamp, uvR, 0.0).r,
    textureSampleLevel(sceneTex, linSamp, uvG, 0.0).g,
    textureSampleLevel(sceneTex, linSamp, uvB, 0.0).b
  );
  let crisp = vec3<f32>(
    textureSampleLevel(sharpTex, linSamp, uvR, 0.0).r,
    textureSampleLevel(sharpTex, linSamp, uvG, 0.0).g,
    textureSampleLevel(sharpTex, linSamp, uvB, 0.0).b
  );
  let lens = pow(u, 2.2) * min(1.0, U.params2.y * 1.3) * U.params2.x;
  var col = mix(soft, crisp, lens);
  col = mix(col, U.tint.rgb, U.tint.a);

  let N = normalize(vec3<f32>(n2 * slope, 1.0));
  let fres = pow(1.0 - N.z, 2.0);
  let H = normalize(normalize(vec3<f32>(U.light.xy, 0.7)) + vec3<f32>(0.0, 0.0, 1.0));
  let spec = pow(max(dot(N, H), 0.0), 24.0);
  let rim = pow(u, 4.0);
  let zone = 1.0 - smoothstep(0.0, 1.0, t);
  col += vec3<f32>(1.0) * (rim * U.params2.w * 0.6 + fres * U.params3.y * 0.35 + spec * U.params3.x * 0.6) * zone;
  col = clamp(col, vec3<f32>(0.0), vec3<f32>(1.0));
  return vec4<f32>(col * mask, mask);
}`;

const GPU_DOWN_FS = `
struct DownU { texel: vec2<f32>, r: f32, pad: f32 };
@group(0) @binding(0) var srcTex: texture_2d<f32>;
@group(0) @binding(1) var srcSamp: sampler;
@group(0) @binding(2) var<uniform> D: DownU;
@fragment
fn fsDown(input: VOut) -> @location(0) vec4<f32> {
  var acc = vec3<f32>(0.0);
  for (var y: i32 = 0; y < 4; y = y + 1) {
    for (var x: i32 = 0; x < 4; x = x + 1) {
      let o = (vec2<f32>(f32(x), f32(y)) - 1.5) / 4.0 * D.r;
      acc += textureSampleLevel(srcTex, srcSamp, input.uv + o * D.texel, 0.0).rgb;
    }
  }
  return vec4<f32>(acc / 16.0, 1.0);
}`;

const GPU_GAUSS_FS = `
struct GaussU {
  step: vec2<f32>, pad: vec2<f32>,
  w0: vec4<f32>, w1: vec4<f32>, w2: vec4<f32>, w3: vec4<f32>,
};
@group(0) @binding(0) var srcTex: texture_2d<f32>;
@group(0) @binding(1) var srcSamp: sampler;
@group(0) @binding(2) var<uniform> G: GaussU;
@fragment
fn fsGauss(input: VOut) -> @location(0) vec4<f32> {
  var w = array<f32, 13>(
    G.w0.x, G.w0.y, G.w0.z, G.w0.w,
    G.w1.x, G.w1.y, G.w1.z, G.w1.w,
    G.w2.x, G.w2.y, G.w2.z, G.w2.w,
    G.w3.x
  );
  var acc = textureSampleLevel(srcTex, srcSamp, input.uv, 0.0).rgb * w[0];
  for (var i: i32 = 1; i < 13; i = i + 1) {
    let o = G.step * f32(i);
    acc += (textureSampleLevel(srcTex, srcSamp, input.uv + o, 0.0).rgb + textureSampleLevel(srcTex, srcSamp, input.uv - o, 0.0).rgb) * w[i];
  }
  return vec4<f32>(acc, 1.0);
}`;

class GlassGPU {
  constructor(device, context, format, canvas, { onLost = null, ownsDevice = true } = {}) {
    this.backend = 'webgpu';
    this.device = device;
    this.context = context;
    this.format = format;
    this.canvas = canvas;
    this.onLost = onLost;
    this.ownsDevice = ownsDevice;
    this.disposed = false;
    this.lost = false;
    this.pass = null;
    this.encoder = null;
    this.drawCount = 0;
    this.sceneW = 1; this.sceneH = 1;
    this.sharpTex = null; this.sharpView = null;
    this.blurA = null; this.blurB = null;
    this.blurView = null; this.blurSigma = 0;
    this.targets = null;
    this.sampler = null;
    this.texBindGroup = null;
    this.uniformBuf = null; this.panelBindGroup = null; this.uniformSlots = 0;
    this.downBuf = null; this.gxBuf = null; this.gyBuf = null;
    this._warned = false;
    device.lost.then(info => {
      if (this.disposed) return;
      this.lost = true;
      this.onLost?.(info?.message || info?.reason || 'the WebGPU device was lost');
    }).catch(() => {});
    device.addEventListener?.('uncapturederror', e => {
      if (this.disposed || this._warned) return;
      this._warned = true;
      this.lost = true;
      this.onLost?.(e?.error?.message || 'WebGPU reported an error');
    });
  }

  static async create(canvas, { onLost = null } = {}) {
    if (!navigator.gpu) throw new Error('WebGPU is not available in this browser');
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error('WebGPU adapter is not available');
    const device = await adapter.requestDevice();
    const ctx = canvas.getContext('webgpu');
    if (!ctx) { try { device.destroy(); } catch {} throw new Error('WebGPU canvas context is not available'); }
    const format = navigator.gpu.getPreferredCanvasFormat();
    ctx.configure({ device, format, alphaMode: 'premultiplied' });
    const gpu = new GlassGPU(device, ctx, format, canvas, { onLost, ownsDevice: true });
    try {
      await gpu._init();
      return gpu;
    } catch (err) {
      gpu.dispose();
      throw err;
    }
  }

  async _module(code) {
    const mod = this.device.createShaderModule({ code });
    if (mod.getCompilationInfo) {
      const info = await mod.getCompilationInfo();
      const bad = (info.messages || []).find(m => m.type === 'error');
      if (bad) throw new Error('WebGPU shader: ' + (bad.message || 'compile failed'));
    }
    return mod;
  }

  async _init() {
    const device = this.device, format = this.format;
    device.pushErrorScope?.('validation');
    try {
      const panelMod = await this._module(GPU_VS + '\n' + GPU_FS);
      const downMod = await this._module(GPU_VS + '\n' + GPU_DOWN_FS);
      const gaussMod = await this._module(GPU_VS + '\n' + GPU_GAUSS_FS);

      this.sampler = device.createSampler({
        magFilter: 'linear', minFilter: 'linear',
        addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge',
      });

      this.bglPanel0 = device.createBindGroupLayout({ entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ] });
      this.bglPanel1 = device.createBindGroupLayout({ entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 128 } },
      ] });
      this.panelLayout = device.createPipelineLayout({ bindGroupLayouts: [this.bglPanel0, this.bglPanel1] });
      this.panelPipeline = device.createRenderPipeline({
        layout: this.panelLayout,
        vertex: { module: panelMod, entryPoint: 'vsMain' },
        fragment: {
          module: panelMod, entryPoint: 'fsMain',
          targets: [{
            format,
            blend: {
              color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
              alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
            },
          }],
        },
        primitive: { topology: 'triangle-strip', cullMode: 'none' },
      });

      const texSamp = [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      ];
      this.bglDown = device.createBindGroupLayout({ entries: [...texSamp, { binding: 2, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform', minBindingSize: 16 } }] });
      this.bglGauss = device.createBindGroupLayout({ entries: [...texSamp, { binding: 2, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform', minBindingSize: 80 } }] });
      this.downLayout = device.createPipelineLayout({ bindGroupLayouts: [this.bglDown] });
      this.gaussLayout = device.createPipelineLayout({ bindGroupLayouts: [this.bglGauss] });
      const blurTarget = [{ format: 'rgba8unorm' }];
      const blurPrimitive = { topology: 'triangle-strip', cullMode: 'none' };
      this.downPipeline = device.createRenderPipeline({
        layout: this.downLayout,
        vertex: { module: downMod, entryPoint: 'vsMain' },
        fragment: { module: downMod, entryPoint: 'fsDown', targets: blurTarget },
        primitive: blurPrimitive,
      });
      this.gaussPipeline = device.createRenderPipeline({
        layout: this.gaussLayout,
        vertex: { module: gaussMod, entryPoint: 'vsMain' },
        fragment: { module: gaussMod, entryPoint: 'fsGauss', targets: blurTarget },
        primitive: blurPrimitive,
      });
      const validation = await device.popErrorScope?.();
      if (validation) throw new Error(validation.message || 'WebGPU pipeline validation failed');
    } catch (err) {
      try { device.popErrorScope?.(); } catch {}
      throw err;
    }
  }

  maxTextureSize() {
    return this.device.limits?.maxTextureDimension2D || 8192;
  }

  isContextLost() {
    return this.lost || this.disposed;
  }

  _createSceneTexture(w, h) {
    if (this.sharpTex) { try { this.sharpTex.destroy(); } catch {} }
    this.sharpTex = this.device.createTexture({
      size: [w, h, 1], format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    this.sharpView = this.sharpTex.createView();
    this.sceneW = w; this.sceneH = h;
    this.blurView = this.sharpView;
    if (this.blurA) { try { this.blurA.tex.destroy(); } catch {} }
    if (this.blurB) { try { this.blurB.tex.destroy(); } catch {} }
    this.blurA = null; this.blurB = null; this.targets = null;
  }

  _refreshTextureBindGroup() {
    if (!this.sharpView || !this.blurView) return;
    this.texBindGroup = this.device.createBindGroup({
      layout: this.bglPanel0,
      entries: [
        { binding: 0, resource: this.blurView },
        { binding: 1, resource: this.sharpView },
        { binding: 2, resource: this.sampler },
      ],
    });
  }

  // source: canvas/image, or RGBA Uint8Array with width/height
  setScene(source, width, height) {
    const w = Math.max(1, Math.round(width ?? source.width));
    const h = Math.max(1, Math.round(height ?? source.height));
    if (!this.sharpTex || this.sceneW !== w || this.sceneH !== h) this._createSceneTexture(w, h);
    if (ArrayBuffer.isView(source)) {
      const row = w * 4, stride = Math.ceil(row / 256) * 256;
      let data = source;
      if (stride !== row) {
        data = new Uint8Array(stride * h);
        const src = new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
        for (let y = 0; y < h; y++) data.set(src.subarray(y * row, (y + 1) * row), y * stride);
      }
      this.device.queue.writeTexture(
        { texture: this.sharpTex },
        data,
        { offset: 0, bytesPerRow: stride, rowsPerImage: h },
        [w, h]
      );
    } else {
      this.device.queue.copyExternalImageToTexture(
        { source },
        { texture: this.sharpTex, premultipliedAlpha: false },
        [w, h]
      );
    }
    this.sceneW = w; this.sceneH = h;
    this.blurView = this.sharpView;
    this._refreshTextureBindGroup();
  }

  _target(w, h) {
    const tex = this.device.createTexture({
      size: [w, h, 1], format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    return { tex, view: tex.createView(), w, h };
  }

  // Gaussian blur of the current scene. sigma is in scene pixels, like CSS blur().
  blur(sigma) {
    if (!(sigma > 0.5)) {
      this.blurView = this.sharpView;
      this._refreshTextureBindGroup();
      return;
    }
    const [W, H] = [this.sceneW, this.sceneH];
    const r = Math.max(1, Math.ceil(sigma / 4)), sr = sigma / r;
    const cw = Math.max(2, Math.ceil(W / r)), ch = Math.max(2, Math.ceil(H / r));
    if (!this.blurA || this.blurA.w !== cw || this.blurA.h !== ch) {
      if (this.blurA) { try { this.blurA.tex.destroy(); } catch {} }
      if (this.blurB) { try { this.blurB.tex.destroy(); } catch {} }
      this.blurA = this._target(cw, ch);
      this.blurB = this._target(cw, ch);
    }
    const device = this.device, queue = device.queue;
    if (!this.downBuf) {
      this.downBuf = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      this.gxBuf = device.createBuffer({ size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      this.gyBuf = device.createBuffer({ size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    }
    queue.writeBuffer(this.downBuf, 0, new Float32Array([1 / W, 1 / H, r, 0]));
    const wts = gaussWeights(sr);
    const pack = (stepX, stepY) => {
      const a = new Float32Array(20);
      a[0] = stepX; a[1] = stepY;
      for (let i = 0; i < 13; i++) a[4 + i] = wts[i];
      return a;
    };
    queue.writeBuffer(this.gxBuf, 0, pack(1 / cw, 0));
    queue.writeBuffer(this.gyBuf, 0, pack(0, 1 / ch));
    const bgDown = device.createBindGroup({
      layout: this.bglDown,
      entries: [
        { binding: 0, resource: this.sharpView },
        { binding: 1, resource: this.sampler },
        { binding: 2, resource: { buffer: this.downBuf } },
      ],
    });
    const bgX = device.createBindGroup({
      layout: this.bglGauss,
      entries: [
        { binding: 0, resource: this.blurA.view },
        { binding: 1, resource: this.sampler },
        { binding: 2, resource: { buffer: this.gxBuf } },
      ],
    });
    const bgY = device.createBindGroup({
      layout: this.bglGauss,
      entries: [
        { binding: 0, resource: this.blurB.view },
        { binding: 1, resource: this.sampler },
        { binding: 2, resource: { buffer: this.gyBuf } },
      ],
    });
    const enc = device.createCommandEncoder();
    const pass = (view, pipeline, bg) => {
      const p = enc.beginRenderPass({
        colorAttachments: [{ view, clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }],
      });
      p.setPipeline(pipeline);
      p.setBindGroup(0, bg);
      p.draw(4);
      p.end();
    };
    pass(this.blurA.view, this.downPipeline, bgDown);
    pass(this.blurB.view, this.gaussPipeline, bgX);
    pass(this.blurA.view, this.gaussPipeline, bgY);
    queue.submit([enc.finish()]);
    this.blurView = this.blurA.view;
    this._refreshTextureBindGroup();
  }

  _ensureUniforms(count) {
    const need = Math.max(8, count);
    if (this.uniformBuf && this.uniformSlots >= need) return;
    const slots = Math.max(64, Math.ceil(need * 1.5));
    if (this.uniformBuf) { try { this.uniformBuf.destroy(); } catch {} }
    this.uniformBuf = this.device.createBuffer({ size: slots * 256, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.uniformSlots = slots;
    this.panelBindGroup = this.device.createBindGroup({
      layout: this.bglPanel1,
      entries: [{ binding: 0, resource: { buffer: this.uniformBuf, size: 128 } }],
    });
  }

  // Start a frame on the viewport-sized canvas: clear it and prepare one render pass.
  begin(count = 0) {
    if (!this.texBindGroup) throw new Error('WebGPU glass scene is not ready');
    this._ensureUniforms(count);
    this.drawCount = 0;
    this.encoder = this.device.createCommandEncoder();
    const view = this.context.getCurrentTexture().createView();
    this.pass = this.encoder.beginRenderPass({
      colorAttachments: [{ view, clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }],
    });
    this.pass.setPipeline(this.panelPipeline);
    this.pass.setBindGroup(0, this.texBindGroup);
    this.pass.setViewport(0, 0, this.canvas.width, this.canvas.height, 0, 1);
  }

  draw(o) {
    const pass = this.pass;
    if (!pass) return;
    const slot = this.drawCount++;
    if (slot >= this.uniformSlots) return;
    const clip = o.clip || { x: o.x, y: o.y, w: o.w, h: o.h };
    const x0 = Math.max(0, Math.floor(clip.x));
    const y0 = Math.max(0, Math.floor(clip.y));
    const x1 = Math.min(this.canvas.width, Math.ceil(clip.x + clip.w));
    const y1 = Math.min(this.canvas.height, Math.ceil(clip.y + clip.h));
    if (x1 <= x0 || y1 <= y0) return;
    pass.setScissorRect(x0, y0, x1 - x0, y1 - y0);
    const light = o.light || [-0.7071, 0.7071];
    const tint = o.tint || [1, 1, 1, 0.3];
    const f = new Float32Array(32);
    f.set([o.x, o.y, o.w, o.h], 0);
    f.set([o.x, o.y, o.scroll?.[0] ?? 0, o.scroll?.[1] ?? 0], 4);
    f.set([o.scale ?? 1, o.radius ?? 0, o.bevel ?? 0, o.distance ?? 1], 8);
    f.set([o.clarity ?? 0.9, o.refract ?? 0, o.aberration ?? 0, o.edge ?? 0], 12);
    f.set([o.specular ?? 0, o.fresnel ?? 0, this.sceneW, this.sceneH], 16);
    f.set([light[0], light[1], 0, 0], 20);
    f.set([tint[0], tint[1], tint[2], tint[3]], 24);
    this.device.queue.writeBuffer(this.uniformBuf, slot * 256, f);
    pass.setBindGroup(1, this.panelBindGroup, [slot * 256]);
    pass.draw(4);
  }

  end() {
    if (!this.pass) return;
    this.pass.end();
    this.device.queue.submit([this.encoder.finish()]);
    this.pass = null;
    this.encoder = null;
    this.drawCount = 0;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    try { this.pass?.end(); } catch {}
    this.pass = null;
    if (this.sharpTex) { try { this.sharpTex.destroy(); } catch {} }
    if (this.blurA) { try { this.blurA.tex.destroy(); } catch {} }
    if (this.blurB) { try { this.blurB.tex.destroy(); } catch {} }
    if (this.uniformBuf) { try { this.uniformBuf.destroy(); } catch {} }
    for (const b of [this.downBuf, this.gxBuf, this.gyBuf]) if (b) { try { b.destroy(); } catch {} }
    if (this.ownsDevice) { try { this.device.destroy(); } catch {} }
  }
}
