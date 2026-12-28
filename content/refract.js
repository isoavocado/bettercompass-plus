// Set by main.js once the glass layer exists: refractPoke(ms) redraws it for a while (used after widgets are moved).
let refractPoke = () => {};
// Real glass refraction (optional): Settings > Blur > "Refraction strength".
// One viewport-sized canvas behind the interface draws the background (gradient / your image / glow shapes, blurred)
// through every glass panel: bent at the rim, colours split, lit edge. WebGPU is used when the browser offers it;
// WebGL is the automatic fallback. The panels themselves are see-through, so the glass shows through them.
// The canvas is drawn in screen pixels and refreshed as the page scrolls, so the glass always samples the background
// that is actually behind each panel. If both renderers misbehave the panels fall back to plain frosted CSS glass.
const REFRACT_SEL = '.main :is(.card:not(.in-widget), .glass, .task, .res-file, .res-head, .res-folder, .classes-groups, .subject-body, .doc-tree-wrap, .doc-preview-wrap, .doc-preview, .health-stat, .planner-col, .wsettings, .set-preview-box, .toast, .widget.w-bg-glass), .nav, .appbar';

function paintGradient(ctx, W, H, css) {                       // paints a CSS "linear-gradient(135deg, #a, #b, ...)" onto a canvas
  const angle = parseFloat(/(-?\d+(?:\.\d+)?)deg/.exec(css)?.[1] ?? '180');
  const stops = css.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi) ?? ['#888888'];
  const a = angle * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a);
  const len = Math.abs(W * dx) + Math.abs(H * dy), cx = W / 2, cy = H / 2;
  const g = ctx.createLinearGradient(cx - dx * len / 2, cy - dy * len / 2, cx + dx * len / 2, cy + dy * len / 2);
  stops.forEach((c, i) => g.addColorStop(stops.length === 1 ? 0 : i / (stops.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// Decodes our stored data: URL straight from its bytes. An ImageBitmap made from a Blob we built ourselves is always
// "origin-clean", so drawing it never taints a canvas (an <Image> loaded from a URL can, and a tainted canvas cannot be
// uploaded to WebGL/WebGPU: "The operation is insecure").
async function bitmapFromDataUrl(src) {
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(src);
  if (!m) throw new Error('unsupported image');
  const bin = atob(m[2]), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return createImageBitmap(new Blob([bytes], { type: m[1] }));
}

function initRefraction(root, scroller) {
  const host = root.host;
  let glass = null, canvas = null, wrap = null, raf = 0, orbTimer = 0, gifTimer = 0, liveUntil = 0, verified = false;
  let sceneDirty = true, needSync = true, params = null, img = { src: '', bmp: null };
  let panelsChanged = false;                               // the set of glass panels changed
  let backend = '';                                        // 'webgpu' | 'webgl'
  let initPromise = null, skipGPU = false;
  let painting = false, again = false;
  let radiusGen = 0, lastKey = '', maxDim = 8192;
  const els = new Map();                                   // panel -> { radius, w, h, css, last }
  const wanted = () => host.hasAttribute('data-refract');
  // The canvas is a blurred backdrop, so 1x device pixels is plenty — on a retina screen this alone is 2.25x
  // fewer pixels to blur and shade per frame.
  const dprNow = () => Math.min(window.devicePixelRatio || 1, 1);

  // Anything going wrong must end with the plain frosted glass, never with transparent panels.
  function fail(reason) {
    if (refractState.failed) return;
    console.warn('[Complus] real refraction switched off, using frosted glass instead:', reason);
    refractState.failed = true; refractState.error = String(reason).slice(0, 240); refractState.active = false; refractState.backend = '';
    clearInterval(orbTimer); orbTimer = 0;
    cancelAnimationFrame(raf); raf = 0;
    host.removeAttribute('data-refract');
    host.removeAttribute('data-refract-live');
    try { glass?.dispose?.(); } catch {}
    glass = null; canvas = null; backend = '';
    detach();
  }
  function detach() {
    wrap?.remove?.(); wrap = null;
    for (const el of els.keys()) el.removeAttribute('data-glass-live');
    els.clear(); lastKey = '';
    root.querySelectorAll('[data-glass-live]').forEach(el => el.removeAttribute('data-glass-live'));
  }
  function dropRenderer() {
    clearInterval(orbTimer); orbTimer = 0;
    try { glass?.dispose?.(); } catch {}
    glass = null; canvas = null; backend = ''; verified = false;
    detach();
  }

  function attach() {
    if (canvas?.nodeType !== 1) return;
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'lg-wrap'; }
    if (!canvas.isConnected) wrap.append(canvas);
    if (!wrap.isConnected) root.querySelector('.bg')?.append(wrap);
  }

  // WebGPU lost or failed: fall back to WebGL once, keeping CSS glass visible until WebGL is ready.
  function onBackendLost(which, reason) {
    if (which === 'webgpu' && !skipGPU && backend === 'webgpu') {
      console.warn('[Complus] WebGPU glass stopped, falling back to WebGL:', reason);
      skipGPU = true; refractState.gpuNote = String(reason).slice(0, 240);
      dropRenderer(); needSync = true; refractState.backend = '';
      host.removeAttribute('data-refract-live');
      if (wanted()) schedule();
      return;
    }
    fail(reason);
  }

  // A panel the canvas cannot draw (larger than the texture limit) keeps its CSS frosted glass:
  // data-glass-css opts it out of the see-through rule.
  function markCss(el, rec, on) { if (rec.css !== on) { rec.css = on; el.toggleAttribute('data-glass-css', on); } }

  // Only panels that sit on the background layer itself are drawn here: the page area, the sidebar and the app bar.
  // Popups and windows float over page content and keep their own CSS glass.
  function eligible(el) {
    if (el.closest('.win, .menu, .bc-overlay')) return false;
    return el.matches('.nav, .appbar') || !!el.closest('.main');
  }

  function createWebGLRenderer(gpuErr) {
    if (refractState.failed) return false;
    try {
      const gl = (globalThis.__cctCreateGL ?? (() => {
        const c = document.createElement('canvas');
        c.width = c.height = 2;
        return c.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false, antialias: false });
      }))();
      if (!gl) throw new Error('WebGL is not available');
      const g = new GlassGL(gl);
      const c = g.gl.canvas;
      if (c?.nodeType === 1) { c.className = 'lg-layer'; c.dataset.backend = 'webgl'; }
      c?.addEventListener?.('webglcontextlost', e => {
        e.preventDefault?.();
        if (backend === 'webgl') fail('the WebGL context was lost');
      });
      glass = g; canvas = c; backend = 'webgl'; maxDim = g.maxTextureSize();
      verified = false; lastKey = ''; refractState.backend = 'webgl'; needSync = true; sceneDirty = true;
      if (wanted()) attach();
      return true;
    } catch (err) {
      glass = null; canvas = null; backend = '';
      fail(gpuErr ? `${err.message} (WebGPU: ${gpuErr})` : err.message);
      return false;
    }
  }

  async function ensureGlass() {
    if (glass) return true;
    if (refractState.failed) return false;
    if (initPromise) return initPromise;
    initPromise = (async () => {
      let gpuErr = '';
      if (!skipGPU && navigator.gpu) {
        try {
          const c = document.createElement('canvas');
          c.width = c.height = 2;
          const g = await GlassGPU.create(c, { onLost: reason => onBackendLost('webgpu', reason) });
          c.className = 'lg-layer'; c.dataset.backend = 'webgpu';
          glass = g; canvas = c; backend = 'webgpu'; maxDim = g.maxTextureSize();
          verified = false; lastKey = ''; refractState.backend = 'webgpu'; refractState.gpuNote = ''; needSync = true; sceneDirty = true;
          if (wanted()) attach();
          return true;
        } catch (err) {
          gpuErr = String(err?.message ?? err);
          console.warn('[Complus] WebGPU glass unavailable, using WebGL:', gpuErr);
          refractState.gpuNote = gpuErr.slice(0, 240);
          skipGPU = true;
          glass = null; canvas = null; backend = '';
        }
      }
      return createWebGLRenderer(gpuErr);
    })().finally(() => { initPromise = null; });
    return initPromise;
  }

  function imageFor(src) {
    if (img.src !== src) {
      img = { src, bmp: null };
      if (/^data:image\/gif/i.test(src)) {
        // Keep the live <img> so each redraw reads the current animation frame instead of a frozen bitmap.
        const frame = new Image();
        frame.onload = () => {
          if (img.src !== src) return;
          const probe = document.createElement('canvas');
          probe.width = probe.height = 1;
          const px = probe.getContext('2d');
          px.drawImage(frame, 0, 0, 1, 1);
          px.getImageData(0, 0, 1, 1);
          img.bmp = frame;
          sceneDirty = true; schedule();
        };
        frame.onerror = () => console.warn('[Complus] background GIF not used for refraction (flat colour instead)');
        frame.src = src;
      } else {
        bitmapFromDataUrl(src).then(bmp => {
          if (img.src !== src) return;
          const probe = document.createElement('canvas');          // prove it is clean before it goes near the scene
          probe.width = probe.height = 1;
          const px = probe.getContext('2d');
          px.drawImage(bmp, 0, 0, 1, 1);
          px.getImageData(0, 0, 1, 1);
          img.bmp = bmp;
          sceneDirty = true; schedule();
        }).catch(err => console.warn('[Complus] background image not used for refraction (flat colour instead):', err?.message ?? err));
      }
    }
    return img.bmp;
  }

  // everything that sits behind the glass: base colour/gradient, your image (+ darkening, parallax), glow shapes
  function makeScene() {
    if (globalThis.__cctMakeScene) return globalThis.__cctMakeScene();
    const dpr = dprNow(), W = Math.max(1, Math.round(innerWidth * dpr)), H = Math.max(1, Math.round(innerHeight * dpr));
    const cs = getComputedStyle(host), a = settings.appearance;
    const raw = document.createElement('canvas');
    raw.width = W; raw.height = H;
    const ctx = raw.getContext('2d');
    const image = bgState.image ? imageFor(bgState.image) : null;
    if (!bgState.image) paintGradient(ctx, W, H, cs.getPropertyValue('--lg-gradient'));
    else { ctx.fillStyle = cs.getPropertyValue('--bg') || '#111'; ctx.fillRect(0, 0, W, H); }
    if (image) {
      // the CSS layer is the viewport grown by (blur * 2) on each side (taller with parallax), image "cover"-fitted to that box
      const par = (parseFloat(cs.getPropertyValue('--parallax')) || 0) * dpr, bl = a.bgBlur * dpr;
      const vInset = host.hasAttribute('data-parallax') ? Math.max(64 * dpr, bl * 2) : bl * 2, hInset = bl * 2;
      const boxW = W + 2 * hInset, boxH = H + 2 * vInset;
      const k = Math.max(boxW / image.width, boxH / image.height);
      const w = image.width * k, h = image.height * k;
      ctx.drawImage(image, (W - w) / 2, (H - h) / 2 - par, w, h);
    }
    if (bgState.image && a.bgDim) { ctx.fillStyle = `rgba(0,0,0,${a.bgDim / 100})`; ctx.fillRect(0, 0, W, H); }
    if (host.hasAttribute('data-orbs')) {                          // soft glow shapes: stacked translucent discs, blurred below
      for (const orb of root.querySelectorAll('.bg-orbs i')) {
        const r = orb.getBoundingClientRect(), o = getComputedStyle(orb);
        ctx.save();
        ctx.globalAlpha = Math.min(1, (parseFloat(o.opacity) || 0.3) * 0.25);
        ctx.fillStyle = o.backgroundColor;
        for (let k = 0; k < 10; k++) {
          ctx.beginPath();
          ctx.arc((r.left + r.width / 2) * dpr, (r.top + r.height / 2) * dpr, r.width * dpr * 0.45 * (1 - k / 10), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
    // theme scrim over the wallpaper: page text and glass panels stay readable over any image
    const scrim = image && cs.getPropertyValue('--lg-scrim').trim();
    if (scrim) { ctx.fillStyle = scrim; ctx.fillRect(0, 0, W, H); }
    // total softness behind the glass = your image blur and the glass blur, combined like Gaussians
    return { source: raw, w: W, h: H, sigma: Math.hypot(a.bgBlur, a.liquid.blur) * dpr };
  }

  function sync() {
    const matches = [...root.querySelectorAll(REFRACT_SEL)].filter(eligible);
    const selected = new Set(matches);
    const found = new Set();
    let changed = false;
    for (const el of matches) {
      let nested = false;
      for (let n = el.parentElement; n && n !== root; n = n.parentElement) if (selected.has(n)) { nested = true; break; }
      if (nested) continue;
      found.add(el);
      if (!els.has(el)) { els.set(el, { radius: 0, radiusGen: -1, w: 0, h: 0, css: false, last: '' }); changed = true; }
      // Only the panels this layer really draws may become transparent; everything
      // else (windows, menus, overlays, skipped nested panels) keeps its CSS glass.
      if (!el.hasAttribute('data-glass-live')) el.setAttribute('data-glass-live', '');
    }
    for (const el of [...els.keys()]) if (!found.has(el)) { els.delete(el); el.removeAttribute('data-glass-live'); changed = true; }
    if (changed || found.size !== els.size) panelsChanged = true;
  }

  // computed once and cached: reading computed styles every scroll frame is slow. update() and resize clear the cache.
  function paramsFor() {
    const L = settings.appearance.liquid, z = uiScale(), dpr = dprNow();
    const cs = getComputedStyle(host);
    const baseCss = cs.getPropertyValue('--lg-base').trim() || '255, 255, 255';
    const tint = baseCss.split(',').map(x => parseFloat(x) / 255);
    return {
      z, dpr, refract: L.refraction / 100, aberration: L.aberration / 100,
      edge: 0.7 * L.shine / 100, specular: 0.5 * L.shine / 100, fresnel: 0.6 * L.shine / 100,     // 20% = the old fixed, subtle values
      bevel: L.depth * z * dpr, distance: L.distance / 100, clarity: L.clarity / 100,
      light: [-0.7071, 0.7071],                                    // light from the top left
      tint: [...tint, parseFloat(cs.getPropertyValue('--lg-a-base')) || 0.88],
    };
  }

  async function frame() {
    raf = 0;
    if (painting) { again = true; return; }
    painting = true;
    try { await paint(); }
    catch (err) {
      if (backend === 'webgpu') onBackendLost('webgpu', err?.message ?? err);
      else fail(err?.message ?? err);
    } finally {
      painting = false;
      if (again && wanted()) { again = false; schedule(); }
    }
  }

  async function paint() {
    if (!wanted()) return;
    if (!(await ensureGlass())) return;
    if (!wanted() || !glass) return;
    if (glass.isContextLost?.()) {
      if (backend === 'webgpu') onBackendLost('webgpu', 'the WebGPU device was lost');
      else fail('the WebGL context was lost');
      return;
    }
    attach();
    if (needSync) { sync(); needSync = false; }
    const p = params ??= paramsFor();
    const dpr = p.dpr;
    const Wc = Math.min(maxDim, Math.max(1, Math.ceil(innerWidth * dpr)));
    const Hc = Math.min(maxDim, Math.max(1, Math.ceil(innerHeight * dpr)));
    let resized = false;
    if (canvas.width !== Wc || canvas.height !== Hc) {
      canvas.width = Wc; canvas.height = Hc;
      canvas.style.width = (Wc / dpr) + 'px'; canvas.style.height = (Hc / dpr) + 'px';
      resized = true; lastKey = '';
    }
    const sceneWasDirty = sceneDirty || resized;
    if (sceneDirty || resized) {
      const s = makeScene();
      glass.setScene(s.source, s.w, s.h);
      glass.blur(s.sigma ?? 0);
      sceneDirty = false;
    }

    const scRect = scroller.getBoundingClientRect();
    const scLeft = Math.floor(scRect.left * dpr), scTop = Math.floor(scRect.top * dpr);
    const scRight = Math.ceil(scRect.right * dpr), scBottom = Math.ceil(scRect.bottom * dpr);
    const jobs = [];
    let panelMoved = panelsChanged || sceneWasDirty;
    for (const [el, rec] of els) {
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) { rec.last = 'skip'; continue; }
      const x = Math.round(r.left * dpr), y = Math.round(r.top * dpr);
      const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
      if (w <= 0 || h <= 0) { rec.last = 'skip'; continue; }
      if (w > maxDim || h > maxDim) { markCss(el, rec, true); rec.last = 'css'; continue; }
      if (x >= Wc || y >= Hc || x + w <= 0 || y + h <= 0) { rec.last = 'off'; continue; }
      let clip;
      if (el.closest('.main')) {
        const cx0 = Math.max(0, scLeft, x), cy0 = Math.max(0, scTop, y);
        const cx1 = Math.min(Wc, scRight, x + w), cy1 = Math.min(Hc, scBottom, y + h);
        if (cx1 <= cx0 || cy1 <= cy0) { rec.last = 'clipped'; continue; }
        clip = { x: cx0, y: cy0, w: cx1 - cx0, h: cy1 - cy0 };
      } else {
        const cx0 = Math.max(0, x), cy0 = Math.max(0, y);
        const cx1 = Math.min(Wc, x + w), cy1 = Math.min(Hc, y + h);
        if (cx1 <= cx0 || cy1 <= cy0) { rec.last = 'clipped'; continue; }
        clip = { x: cx0, y: cy0, w: cx1 - cx0, h: cy1 - cy0 };
      }
      markCss(el, rec, false);
      if (!rec.radius || rec.radiusGen !== radiusGen || rec.w !== w || rec.h !== h) {
        rec.radius = (parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0) * p.z * dpr;
        rec.radiusGen = radiusGen; rec.w = w; rec.h = h;
      }
      const key = `${x}|${y}|${w}|${h}|${Math.round(rec.radius)}|${clip.x}|${clip.y}|${clip.w}|${clip.h}`;
      if (rec.last !== key) { rec.last = key; panelMoved = true; }
      jobs.push({ el, x, y, w, h, clip, radius: rec.radius });
    }
    const stateKey = `${backend}|${Wc}|${Hc}|${p.z}|${p.refract}|${p.aberration}|${p.bevel}|${p.distance}|${p.clarity}|${p.edge}|${p.specular}|${p.fresnel}|${p.tint.join(',')}|${jobs.map(j => `${j.x},${j.y},${j.w},${j.h},${Math.round(j.radius)},${j.clip.x},${j.clip.y},${j.clip.w},${j.clip.h}`).join(';')}`;
    if (stateKey !== lastKey) panelMoved = true;
    if (panelMoved) {
      glass.begin(jobs.length);
      for (const j of jobs) {
        glass.draw({
          x: j.x, y: j.y, w: j.w, h: j.h, scale: 1, radius: j.radius,
          bevel: p.bevel, distance: p.distance, clarity: p.clarity, fade: [0, 0, 0, 0],
          clip: j.clip, scroll: [0, 0],
          refract: p.refract, aberration: p.aberration, edge: p.edge, specular: p.specular, fresnel: p.fresnel,
          light: p.light, tint: p.tint,
        });
      }
      glass.end?.();
      if (!verified) {
        if (backend === 'webgl' && glass.gl && jobs.length) {
          const j = jobs[0];
          const px = new Uint8Array(4);
          const cx = Math.max(0, Math.min(canvas.width - 1, Math.round(j.clip.x + j.clip.w / 2)));
          const cyTop = Math.max(0, Math.min(canvas.height - 1, Math.round(j.clip.y + j.clip.h / 2)));
          glass.gl.readPixels(cx, canvas.height - 1 - cyTop, 1, 1, glass.gl.RGBA, glass.gl.UNSIGNED_BYTE, px);
          const err = glass.gl.getError?.();
          if (px[3] < 200) throw new Error(`the glass shader drew nothing (alpha ${px[3]}${err ? ', GL error ' + err : ''})`);
        }
        verified = true;
      }
      if (verified && !host.hasAttribute('data-refract-live')) host.setAttribute('data-refract-live', '');
      lastKey = stateKey;
    }
    panelsChanged = false;
    refractState.status = `${jobs.length} glass panels · ${backend === 'webgpu' ? 'WebGPU' : 'WebGL'}`;
    // panels move while pages animate in or items are dragged or hovered; otherwise stay idle until something changes
    if (root.querySelector('.dragging, .resizing, .squishing') || scroller.classList.contains('fx-enter') || performance.now() < liveUntil) schedule();
  }

  function schedule() {                                              // straight to the next frame: no throttle
    if (raf || !wanted()) return;
    raf = requestAnimationFrame(frame);
  }
  const live = ms => { liveUntil = performance.now() + ms; schedule(); };      // hover lifts and other transitions move panels

  // called whenever settings change
  function update() {
    clearInterval(orbTimer); orbTimer = 0;
    clearInterval(gifTimer); gifTimer = 0;
    if (!wanted()) { host.removeAttribute('data-refract-live'); detach(); refractState.active = false; refractState.status = ''; return; }
    if (/^data:image\/gif/i.test(bgState.image)) gifTimer = setInterval(() => { sceneDirty = true; schedule(); }, 60);   // animated background
    refractState.active = true;
    sceneDirty = true; params = null; needSync = true; radiusGen++; lastKey = '';
    attach();
    if (host.hasAttribute('data-orbs')) orbTimer = setInterval(() => { sceneDirty = true; schedule(); }, 250);   // the shapes drift slowly
    schedule();
  }

  const mo = new MutationObserver(() => { needSync = true; if (wanted()) schedule(); });
  mo.observe(root, { childList: true, subtree: true });
  // Scrolling redraws the visible glass in screen space, so sticky panels and the sidebar stay correct too.
  const onScroll = () => {
    if (!wanted()) return;
    if (host.hasAttribute('data-parallax')) sceneDirty = true;
    schedule();
  };
  const onResize = () => { sceneDirty = true; params = null; radiusGen++; lastKey = ''; schedule(); };
  // The things that can move a panel: the cards on the page. A pointer moving
  // over them used to repaint the glass for half a second after every step,
  // which kept the GPU busy while nothing had actually changed.
  const GLASS_MOVES = '.card:not(.in-widget), .feed-item, .staff-row, .class-card, .class-news-item, .chron-entry, .doc-tree-wrap, .doc-preview-wrap, .res-tree > .res-folder, .classes-groups, .subject-body, .health-stat, .health-row, .health-original, .health-original-row, .ev-panel, .planner-col, .planner-card, .room, .lw-card, .wsettings, .toast';
  let lastHovered = null;
  const hoverModeMoves = () => {
    const mode = settings.appearance?.fx?.cardHover;
    return mode === 'lift' || mode === 'scale' || mode === 'tilt';
  };
  // Only when the pointer moves to a different card: entering one starts a
  // hover transition, so the glass has to follow it for a moment.
  const onPointer = e => {
    if (!wanted() || !hoverModeMoves()) return;
    const card = e.target?.closest?.(GLASS_MOVES) || null;
    if (card === lastHovered) return;
    lastHovered = card;
    if (card) live(420);
  };
  // A finished transition means the panel has found its final size.
  const onTransition = e => {
    if (!wanted()) return;
    if (e.target?.closest?.(GLASS_MOVES)) live(160);
  };
  root.addEventListener('scroll', onScroll, { passive: true, capture: true });
  for (const t of ['pointerover', 'pointerout']) root.addEventListener(t, onPointer);
  root.addEventListener('transitionend', onTransition);
  addEventListener('resize', onResize);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => schedule()) : null;
  ro?.observe(scroller);

  update();
  return {
    update, invalidate: () => { sceneDirty = true; schedule(); }, live,
    // The page was swapped: the canvas still shows the old page's glass panels, so clear and redraw them.
    reset: () => { panelsChanged = true; needSync = true; schedule(); },
    count: () => els.size,
    dispose() {
      for (const t of ['pointerover', 'pointerout']) root.removeEventListener(t, onPointer);
      root.removeEventListener('transitionend', onTransition);
      mo.disconnect(); ro?.disconnect(); root.removeEventListener('scroll', onScroll, true); removeEventListener('resize', onResize);
      clearInterval(orbTimer); clearInterval(gifTimer); cancelAnimationFrame(raf);
      dropRenderer();
    },
  };
}

// Runs a tiny end-to-end test of the glass shader and reports what this browser does. Used by the Settings button.
async function refractDiagnose(makeGL) {
  const out = [];
  try {
    out.push('Active glass renderer: ' + (refractState.backend === 'webgpu' ? 'WebGPU' : refractState.backend === 'webgl' ? 'WebGL' : 'not running yet'));
    if (refractState.gpuNote) out.push('WebGPU fallback reason: ' + refractState.gpuNote);
    if (!makeGL) {
      if (navigator.gpu) {
        try {
          const adapter = await navigator.gpu.requestAdapter();
          out.push(adapter ? 'WebGPU: available' : 'WebGPU: no adapter available');
        } catch (err) { out.push('WebGPU: ' + (err?.message ?? err)); }
      } else out.push('WebGPU: not available in this browser (using the WebGL fallback)');
    }
    const gl = (makeGL ?? (() => { const c = document.createElement('canvas'); c.width = c.height = 128; return c.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true }); }))();
    if (!gl) return out.concat('WebGL is not available in this browser (no context could be created).').join('\n');
    const dbg = gl.getExtension?.('WEBGL_debug_renderer_info');
    out.push('WebGL: ' + gl.getParameter(gl.VERSION) + (dbg ? ' · ' + gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : ''));
    out.push('Largest texture: ' + gl.getParameter(gl.MAX_TEXTURE_SIZE) + 'px');
    const g = new GlassGL(gl);
    out.push('Shaders: compiled and linked');
    const W = 64, H = 64, px = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px.set(x < W / 2 ? [220, 40, 40, 255] : [40, 60, 220, 255], (y * W + x) * 4);
    g.setScene(px, W, H);
    g.blur(6);
    out.push('Blur passes: done' + (gl.getError() ? ' (GL error ' + gl.getError() + ')' : ''));
    // a panel drawn the way the page layer does it, then read back
    const cw = gl.canvas?.width || 128, ch = gl.canvas?.height || 128;
    g.begin();
    g.draw({ x: 8, y: 8, w: W, h: H, clip: { x: 8, y: 8, w: W, h: H }, scale: 1, radius: 12, bevel: 12, refract: 0.5, aberration: 0.3, edge: 0.14, specular: 0.1, fresnel: 0.12, light: [-0.7, 0.7], tint: [1, 1, 1, 0.3] });
    const c = new Uint8Array(4), o = new Uint8Array(4);
    const cx = 8 + (W >> 1), cyTop = 8 + (H >> 1);
    gl.readPixels(Math.min(cw - 1, cx), Math.max(0, ch - 1 - cyTop), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, c);
    const ox = Math.min(cw - 1, 8 + W + 20), oyTop = Math.min(ch - 1, 8 + H + 20);
    gl.readPixels(ox, Math.max(0, ch - 1 - oyTop), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, o);
    out.push(`Glass panel (centre): rgba(${[...c].join(', ')})` + (c[3] > 200 ? ' - drawing works' : ' - NOTHING WAS DRAWN'));
    out.push(`Outside the panel: alpha ${o[3]}` + (o[3] < 10 ? ' - clipping works' : ' - panel leaked outside its area'));
    if (typeof bgState !== 'undefined' && bgState.image) {                       // your actual background image, end to end
      try {
        const bmp = await bitmapFromDataUrl(bgState.image);
        out.push(`Background image: decoded (${bmp.width} x ${bmp.height})`);
        const cv = document.createElement('canvas');
        cv.width = cv.height = 16;
        const cx2 = cv.getContext('2d');
        cx2.drawImage(bmp, 0, 0, 16, 16);
        cx2.getImageData(0, 0, 1, 1);
        out.push('Background image drawn on a canvas: clean (not tainted)');
        g.setScene(cv, 16, 16);
        out.push('Background image uploaded to the glass renderer: ok');
      } catch (err) {
        out.push('Background image problem: ' + (err?.message ?? err));
      }
    }
  } catch (err) {
    out.push('Failed: ' + (err?.message ?? err));
  }
  if (refractState.error) out.push('Earlier problem seen on this page: ' + refractState.error);
  return out.join('\n');
}
