// Set by main.js once the glass layer exists: refractPoke(ms) redraws it for a while (used after widgets are moved).
let refractPoke = () => {};
// Real glass refraction (optional): Settings > Liquid glass > "Refraction strength".
// One page-sized WebGL canvas sits behind the interface (inside the background layer). Each frame it draws the background
// (gradient / your image / glow shapes, blurred) through every glass panel: bent at the rim, colours split, lit edge.
// The panels themselves are see-through, so the glass shows through them. There is nothing to copy per panel, which is what
// makes it keep up with scrolling. If WebGL misbehaves the panels fall back to plain frosted CSS glass.
const REFRACT_SEL = '.card:not(.in-widget), .nav, .glass';          // .glass: big panels that are not cards (task groups, event months, ...)
// (windows and menus keep CSS glass: they float above the page content)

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
// uploaded to WebGL: "The operation is insecure").
async function bitmapFromDataUrl(src) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(src);
  if (!m) throw new Error('unsupported image');
  const bin = atob(m[2]), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return createImageBitmap(new Blob([bytes], { type: m[1] }));
}

function initRefraction(root, scroller) {
  const host = root.host;
  let gl = null, glass = null, canvas = null, wrap = null, raf = 0, orbTimer = 0, liveUntil = 0, verified = false;
  let sceneDirty = true, needSync = true, params = null, img = { src: '', bmp: null };
  let panelsChanged = false;                               // the set of glass panels changed: clear and redraw
  let lastChrome = '';                                     // last transform/clip/mask written to the canvas wrapper
  const prevRects = new Map();                             // where each panel was drawn last frame (canvas pixels)
  const els = new Map();                                       // panel -> { radius, w, h, clip }
  const wanted = () => host.hasAttribute('data-refract');
  // The canvas is a blurred backdrop, so 1x device pixels is plenty — on a retina screen this alone is 2.25x
  // fewer pixels to blur and shade per frame, which is what makes refraction feel laggy at dpr 2.
  const dprNow = () => Math.min(window.devicePixelRatio || 1, 1);

  // Anything going wrong must end with the plain frosted glass, never with transparent panels.
  function fail(reason) {
    if (refractState.failed) return;
    console.warn('[Compass Timetable] real refraction switched off, using frosted glass instead:', reason);
    refractState.failed = true; refractState.error = String(reason).slice(0, 240); refractState.active = false;
    clearInterval(orbTimer); orbTimer = 0;
    host.removeAttribute('data-refract');
    host.removeAttribute('data-refract-live');
    detach();
  }
  function attach() {
    if (canvas?.nodeType !== 1) return;
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'lg-wrap'; }
    if (!canvas.isConnected) wrap.append(canvas);
    if (!wrap.isConnected) root.querySelector('.bg')?.append(wrap);
  }
  function detach() { wrap?.remove?.(); wrap = null; els.clear(); prevRects.clear(); lastChrome = ''; }

  // A panel the canvas cannot draw (larger than the GL texture limit, or below a very long page's canvas)
  // keeps its CSS frosted glass: data-glass-css opts it out of the see-through rule.
  function markCss(el, rec, on) { if (rec.css !== on) { rec.css = on; el.toggleAttribute('data-glass-css', on); } }

  // A sticky panel does not move when the page scrolls, but the canvas does: its glass would slide away
  // from it. Those panels keep their own CSS glass instead (the Learning tasks grades pane is sticky).
  function isSticky(el) {
    for (let n = el; n && n !== root; n = n.parentElement) {
      const pos = getComputedStyle(n).position;
      if (pos === 'sticky' || pos === 'fixed') return true;
    }
    return false;
  }

  // Compositor-only update while the page scrolls: the canvas is drawn in document coordinates and is
  // merely translated, so scrolling never re-runs the shader. The wrapper clips it to the scroll area's
  // visible box and carries the same soft-edge fade .main applies to the content (see fx.js).
  function chrome() {
    if (!wanted() || !wrap || !canvas?.isConnected) return;
    const p = params ??= paramsFor();
    const c = scroller.getBoundingClientRect();
    const sl = scroller.scrollLeft * p.z, st = scroller.scrollTop * p.z;
    const tx = Math.min(sl, Math.max(0, canvas.width / p.dpr - innerWidth));
    const ty = Math.min(st, Math.max(0, canvas.height / p.dpr - innerHeight));
    const soft = host.hasAttribute('data-softedges');
    const ft = soft && scroller.classList.contains('fade-top') ? EDGE_FADE * p.z : 0;
    const fb = soft && scroller.classList.contains('fade-bottom') ? EDGE_FADE * p.z : 0;
    const key = `${Math.round(tx)}|${Math.round(ty)}|${Math.round(c.top)}|${Math.round(c.left)}|${Math.round(c.right)}|${Math.round(c.bottom)}|${ft}|${fb}`;
    if (key === lastChrome) return;
    lastChrome = key;
    canvas.style.transform = `translate3d(${-Math.round(tx)}px, ${-Math.round(ty)}px, 0)`;
    wrap.style.clipPath = `inset(${Math.round(c.top)}px ${Math.round(innerWidth - c.right)}px ${Math.round(innerHeight - c.bottom)}px ${Math.round(c.left)}px)`;
    const mask = (ft || fb) ? `linear-gradient(to bottom, transparent 0, #000 ${ft}px, #000 calc(100% - ${fb}px), transparent 100%)` : 'none';
    wrap.style.webkitMaskImage = mask;
    wrap.style.maskImage = mask;
  }

  function ensureGL() {
    if (glass) return true;
    if (refractState.failed) return false;
    try {
      gl = (globalThis.__cctCreateGL ?? (() => {
        const c = document.createElement('canvas');
        c.width = c.height = 2;
        return c.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false, antialias: false });
      }))();
      if (!gl) throw new Error('WebGL is not available');
      glass = new GlassGL(gl);
      canvas = gl.canvas;
      if (canvas?.nodeType === 1) canvas.className = 'lg-layer';
      canvas?.addEventListener?.('webglcontextlost', e => { e.preventDefault?.(); fail('the WebGL context was lost'); });
      attach();
      verified = false;
    } catch (err) {
      glass = null;
      fail(err.message);
      return false;
    }
    return true;
  }

  function imageFor(src) {
    if (img.src !== src) {
      img = { src, bmp: null };
      bitmapFromDataUrl(src).then(bmp => {
        if (img.src !== src) return;
        const probe = document.createElement('canvas');          // prove it is clean before it goes near the scene
        probe.width = probe.height = 1;
        const px = probe.getContext('2d');
        px.drawImage(bmp, 0, 0, 1, 1);
        px.getImageData(0, 0, 1, 1);
        img.bmp = bmp;
        sceneDirty = true; schedule();
      }).catch(err => console.warn('[Compass Timetable] background image not used for refraction (flat colour instead):', err?.message ?? err));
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
    // total softness behind the glass = your image blur and the glass blur, combined like Gaussians
    return { source: raw, w: W, h: H, sigma: Math.hypot(a.bgBlur, a.liquid.blur) * dpr };
  }

  function sync() {
    const found = new Set();
    for (const el of root.querySelectorAll(REFRACT_SEL)) {
      if (!el.closest('.main')) continue;                    // the nav and app bar are outside the scroll area: they keep CSS glass
      found.add(el); if (!els.has(el)) els.set(el, { radius: 0, w: 0, h: 0, css: false, sticky: isSticky(el) });
    }
    for (const el of els.keys()) if (!found.has(el)) els.delete(el);
    // The set of panels changed (a page was swapped): the canvas still holds the old page's glass, so it
    // has to be cleared and redrawn even if nothing moved. Otherwise the old cards linger as ghosts.
    if (found.size !== els.size) panelsChanged = true;
    else for (const el of found) if (!els.get(el)?.last) panelsChanged = true;
  }

  // computed once and cached: reading computed styles every scroll frame is slow. update() and resize clear the cache.
  function paramsFor() {
    const L = settings.appearance.liquid, z = uiScale(), dpr = dprNow();
    const cs = getComputedStyle(host);
    const tint = (cs.getPropertyValue('--lg-tint') || '255, 255, 255').split(',').map(x => parseFloat(x) / 255);
    return {
      z, dpr, refract: L.refraction / 100, aberration: L.aberration / 100,
      edge: 0.7 * L.shine / 100, specular: 0.5 * L.shine / 100, fresnel: 0.6 * L.shine / 100,     // 20% = the old fixed, subtle values
      bevel: L.depth * z * dpr, distance: L.distance / 100, clarity: L.clarity / 100,
      light: [-0.7071, 0.7071],                                    // light from the top left
      tint: [...tint, Math.min(0.9, parseFloat(cs.getPropertyValue('--lg-a')) || 0.3)],
    };
  }

  function frame() {
    raf = 0;
    try { paint(); } catch (err) { fail(err?.message ?? err); }
  }

  function paint() {
    if (!wanted() || !ensureGL()) return;
    if (gl.isContextLost?.()) { fail('the WebGL context was lost'); return; }
    attach();
    if (needSync) { sync(); needSync = false; }                    // only when panels were added or removed, not on every frame
    const p = params ??= paramsFor();
    const lim = gl.getParameter?.(gl.MAX_VIEWPORT_DIMS), maxDim = lim && Number.isFinite(lim[0]) && lim[0] > 512 ? lim[0] : 8192;
    const c = scroller.getBoundingClientRect();
    const sl = scroller.scrollLeft * p.z, st = scroller.scrollTop * p.z;
    // The canvas covers the whole scrollable document (in screen px), not just the viewport. Panels are drawn
    // at their document position, so scrolling only translates the canvas on the compositor (see chrome())
    // and never re-runs the shader — that per-scroll full redraw is what made the glass laggy.
    // A page taller than the canvas can hold would need an enormous texture, so it is capped: the panels
    // below the cap keep their own CSS glass instead (see markCss).
    const MAX_CANVAS = 8192;                                   // CSS px: a sane ceiling for one canvas
    const docH = Math.max(innerHeight, c.top + scroller.scrollHeight * p.z);
    const Wc = Math.min(maxDim, Math.max(1, Math.ceil(Math.max(innerWidth, c.left + scroller.scrollWidth * p.z) * p.dpr)));
    const Hc = Math.min(maxDim, MAX_CANVAS, Math.max(1, Math.ceil(docH * p.dpr)));
    if (canvas.width !== Wc || canvas.height !== Hc) {
      canvas.width = Wc; canvas.height = Hc;
      canvas.style.width = Wc / p.dpr + 'px'; canvas.style.height = Hc / p.dpr + 'px';
      lastChrome = ''; sceneDirty = true;
    }
    let moved = sceneDirty || panelsChanged;      // a new set of panels means the canvas must be cleared too
    if (sceneDirty) {
      const s = makeScene();
      glass.setScene(s.source, s.w, s.h);
      glass.blur(s.sigma ?? 0);
      sceneDirty = false;
    }
    // Hover pokes and the orb ticker schedule frames even when nothing moved; comparing document-space
    // rectangles and skipping the whole redraw in that case keeps idle/hover glass at zero GPU cost.
    const jobs = [];
    for (const [el, rec] of els) {
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) { markCss(el, rec, false); rec.last = 'skip'; continue; }
      const w = Math.round(r.width * p.dpr), h = Math.round(r.height * p.dpr);
      const x = (r.left + sl) * p.dpr, y = (r.top + st) * p.dpr;     // document position, device px
      // A sticky panel stays where it is while the canvas moves: it cannot be drawn here, so it keeps CSS glass.
      if (rec.sticky) { markCss(el, rec, true); rec.last = 'sticky'; continue; }
      if (w > maxDim || h > maxDim || y + h > Hc) { markCss(el, rec, true); rec.last = 'css'; continue; }  // too big / past the canvas: CSS glass
      const key = `${Math.round(x)}|${Math.round(y)}|${w}|${h}`;    // the card may be 3D-tilted: its box then changes too
      if (rec.last !== key) { rec.last = key; moved = true; }
      jobs.push({ el, rec, w, h, x, y });
    }
    let drawn = 0;
    if (moved) {
      // Only wipe the parts of the canvas that hold glass: where the panels were and where
      // they are going. Clearing the whole page every frame was the slowest thing here.
      const clearRects = [];
      for (const r of prevRects.values()) clearRects.push(r);
      for (const j of jobs) clearRects.push({ x: j.x, y: Hc - (j.y + j.h), w: j.w, h: j.h });
      glass.begin(clearRects);
      const nextRects = new Map();
      for (const j of jobs) {
        const { rec, w, h, x, y } = j;
        markCss(j.el, rec, false);
        if (!rec.radius || rec.w !== w || rec.h !== h) { rec.radius = (parseFloat(getComputedStyle(j.el).borderTopLeftRadius) || 0) * p.z * p.dpr; rec.w = w; rec.h = h; }
        glass.draw({
          x, y, w, h, scale: 1, radius: rec.radius, bevel: p.bevel, distance: p.distance, clarity: p.clarity, fade: [0, 0, 0, 0],
          vx: Math.round(x), vy: Math.round(Hc - (y + h)),                           // GL's origin is the bottom-left
          clip: { x: Math.floor(x), y: Math.floor(Hc - (y + h)), w: Math.ceil(w), h: Math.ceil(h) },
          scroll: [sl * p.dpr, st * p.dpr],                                          // the scene lookup uses the on-screen position
          refract: p.refract, aberration: p.aberration, edge: p.edge, specular: p.specular, fresnel: p.fresnel, light: p.light, tint: p.tint,
        });
        nextRects.set(j.el, { x, y: Hc - (y + h), w, h });
        if (!verified) {                                                             // prove once that the shader really draws
          const px = new Uint8Array(4);
          gl.readPixels(Math.round(x) + (w >> 1), Math.round(Hc - (y + h)) + (h >> 1), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          const err = gl.getError?.();
          if (px[3] < 200) throw new Error(`the glass shader drew nothing (alpha ${px[3]}${err ? ', GL error ' + err : ''})`);
          verified = true;
        }
        drawn++;
      }
      // only now do the panels give up their CSS glass: until the layer has really drawn, the frosted glass stays visible
      if (verified && !host.hasAttribute('data-refract-live')) host.setAttribute('data-refract-live', '');
      prevRects.clear();
      for (const [el, r] of nextRects) prevRects.set(el, r);
    }
    refractState.status = `${drawn} glass panels`;
    panelsChanged = false;                               // the canvas now matches the current panels
    chrome();                                            // keep the scroll transform / clip / fade in step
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
    if (!wanted()) { host.removeAttribute('data-refract-live'); detach(); refractState.active = false; refractState.status = ''; return; }
    refractState.active = true;
    sceneDirty = true; params = null; needSync = true; lastChrome = '';
    attach();
    if (host.hasAttribute('data-orbs')) orbTimer = setInterval(() => { sceneDirty = true; schedule(); }, 250);   // the shapes drift slowly
    schedule();
  }

  const mo = new MutationObserver(() => { needSync = true; if (wanted()) schedule(); });
  mo.observe(root, { childList: true, subtree: true });
  const mo2 = new MutationObserver(() => { chrome(); });                    // the scroll area's fade-top/fade-bottom classes
  mo2.observe(scroller, { attributes: true, attributeFilter: ['class'] });
  // Scrolling only translates the document-sized canvas on the compositor — the panels' document
  // positions do not change, so the shader is not re-run. (A panel that has never been drawn, e.g. it
  // was off-screen, still needs one paint when it appears.)
  const onScroll = () => {
    if (!wanted()) return;
    chrome();
    for (const [, rec] of els) if (!rec.last) { schedule(); break; }
  };
  const onResize = () => { sceneDirty = true; params = null; lastChrome = ''; schedule(); };
  // The things that can move a panel: the cards on the page. A pointer moving
  // over them used to repaint the glass for half a second after every step,
  // which kept the GPU busy while nothing had actually changed.
  const GLASS_MOVES = '.card:not(.in-widget), .feed-item, .staff-row, .class-card';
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
  scroller.addEventListener('scroll', onScroll, { passive: true });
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
      mo.disconnect(); ro?.disconnect(); scroller.removeEventListener('scroll', onScroll); removeEventListener('resize', onResize);
      clearInterval(orbTimer); cancelAnimationFrame(raf); detach();
    },
  };
}

// Runs a tiny end-to-end test of the glass shader and reports what this browser does. Used by the Settings button.
async function refractDiagnose(makeGL) {
  const out = [];
  try {
    const gl = (makeGL ?? (() => { const c = document.createElement('canvas'); c.width = c.height = 128; return c.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true }); }))();
    if (!gl) return 'WebGL is not available in this browser (no context could be created).';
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
    // a panel in the middle of the canvas, drawn the way the page layer does it (viewport + scissor), then read back
    const cw = gl.canvas?.width || 128, ch = gl.canvas?.height || 128;
    g.begin();
    g.draw({ x: 0, y: 0, w: W, h: H, vx: 8, vy: 8, clip: { x: 8, y: 8, w: W, h: H }, scale: 1, radius: 12, bevel: 12, refract: 0.5, aberration: 0.3, edge: 0.14, specular: 0.1, fresnel: 0.12, light: [-0.7, 0.7], tint: [1, 1, 1, 0.3] });
    const c = new Uint8Array(4), o = new Uint8Array(4);
    gl.readPixels(8 + (W >> 1), 8 + (H >> 1), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.readPixels(Math.min(cw - 1, 8 + W + 20), Math.min(ch - 1, 8 + H + 20), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, o);
    out.push(`Glass panel (centre): rgba(${[...c].join(', ')})` + (c[3] > 200 ? ' - drawing works' : ' - NOTHING WAS DRAWN'));
    out.push(`Outside the panel: alpha ${o[3]}` + (o[3] < 10 ? ' - clipping works' : ' - panel leaked outside its area'));
    if (typeof bgState !== 'undefined' && bgState.image) {                       // your actual background image, end to end
      try {
        const bmp = await bitmapFromDataUrl(bgState.image);
        out.push(`Background image: decoded (${bmp.width} x ${bmp.height})`);
        const cv = document.createElement('canvas');
        cv.width = cv.height = 16;
        const cx = cv.getContext('2d');
        cx.drawImage(bmp, 0, 0, 16, 16);
        cx.getImageData(0, 0, 1, 1);
        out.push('Background image drawn on a canvas: clean (not tainted)');
        g.setScene(cv, 16, 16);
        out.push('Background image uploaded to WebGL: ok');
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
