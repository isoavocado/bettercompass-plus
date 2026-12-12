// Motion & effects engine: cursor glow, 3D tilt, click ripple, parallax, page entrance, sliding nav highlight.
// The look is CSS (timetable.css) keyed off attributes that applySettingsToHost() sets; this file does the parts CSS can't.
// Parallax/glow ideas adapted from the Liquid Glass Framework (MIT) - see THIRD_PARTY_NOTICES.md.
const FX_TILT = '.card:not(.in-widget), .feed-item, .staff-row, .class-card';     // everything that can tilt (home widgets too)
const TILT_FULL_EDGE = 260;           // px: a card this size or smaller tilts by the full amount, bigger ones proportionally less
const noTilt = el => el.closest('.editing, .reordering, .arranging') || el.classList.contains('dragging');
const fx = () => settings.appearance.fx;
const FX_STAGGER = '.widgets, .settings-page, .att-page, .feed, .tasks-list, .staff-list, .classes-grid';

// Content fades out where it scrolls off the bottom, instead of being cut by a hard line.
// Only at the ends that actually have more content: at rest nothing is faded.
// There is no fade at the top: the app bar sits over that edge, and a fade there
// only made the first cards look half-transparent under it.
const EDGE_FADE = 26;
function updateEdgeFade(scroller) {
  if (!scroller) return;
  const on = settings.appearance.softEdges;
  scroller.classList.toggle('fade-bottom', !!on && scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 2);
}

// ---------- press physics ----------
// Press a card and it squashes under your finger, leans toward the pointer and springs back with overshoot when you let go.
// A tiny spring simulation drives the independent `scale`, `translate` and `rotate` properties, so it never fights the
// hover transform. Parameters per style: k = stiffness, c = damping, press = how far it squashes, follow = how far it
// leans toward the pointer, rot = degrees of tilt, st = squash-and-stretch toward the pointer.
const SQUISH = {
  subtle:  { k: 520, c: 40, press: .012, follow: 0,    rot: 0,   st: 0 },
  jelly:   { k: 240, c: 11, press: .045, follow: .04,  rot: 0,   st: .6 },
  stretch: { k: 200, c: 13, press: .02,  follow: .11,  rot: 0,   st: 1.5 },
  wobble:  { k: 190, c: 7,  press: .03,  follow: .02,  rot: 3.2, st: .3 },
};
const SQUISH_TARGET = '.card, .feed-item, .staff-row, .class-card';
const SQUISH_SKIP = 'button, a, input, select, textarea, label, summary, [contenteditable], .whandle, .wresize, .wedit, .win-grip, .range-slider';

function initSquish(root) {
  const live = new Set();                                  // cards that are moving
  let raf = 0, last = 0, held = null;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const apply = (st) => {
    const s = st.el.style;
    s.scale = `${st.x.sx.toFixed(4)} ${st.x.sy.toFixed(4)}`;
    s.translate = `${st.x.tx.toFixed(2)}px ${st.x.ty.toFixed(2)}px`;
    s.rotate = `${st.x.rot.toFixed(3)}deg`;
  };
  const rest = { sx: 1, sy: 1, tx: 0, ty: 0, rot: 0 };
  const step = now => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    for (const st of [...live]) {
      const { k, c } = st.p;
      for (let t = 0; t < dt; t += 1 / 120) {                // small fixed steps keep the spring stable
        const h = Math.min(1 / 120, dt - t);
        for (const key of ['sx', 'sy', 'tx', 'ty', 'rot']) {
          st.v[key] += (-k * (st.x[key] - st.to[key]) - c * st.v[key]) * h;
          st.x[key] += st.v[key] * h;
        }
      }
      apply(st);
      const settled = !st.down && ['sx', 'sy', 'tx', 'ty', 'rot'].every(key => Math.abs(st.x[key] - rest[key]) < 0.0008 && Math.abs(st.v[key]) < 0.02);
      if (settled) {
        live.delete(st);
        Object.assign(st.el.style, { scale: '', translate: '', rotate: '', transformOrigin: '' });
        st.el.classList.remove('squishing');
        st.el._squish = null;
        refractPoke(200);
      }
    }
    if (live.size) raf = requestAnimationFrame(step);
  };
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };

  // where the pointer is on the card, -1..1 from the centre
  const aim = (st, e) => {
    const r = st.rect;
    const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
    const A = fx().squishAmount / 100, p = st.p, z = uiScale();
    const size = Math.max(r.width, r.height) / z;
    const shrink = Math.min(p.press * A, (7 * A) / size);     // a big card gives up a few pixels, not a few percent
    const ps = 1 - shrink, cap = 9 * A;                       // lean never moves more than ~9px
    const wave = p.st * A * 0.05 * (Math.abs(nx) - Math.abs(ny));
    st.to = {
      sx: ps * (1 + wave), sy: ps * (1 - wave),
      tx: Math.max(-cap, Math.min(cap, nx * (r.width / z / 2) * p.follow * A)),
      ty: Math.max(-cap, Math.min(cap, ny * (r.height / z / 2) * p.follow * A)),
      rot: nx * p.rot * A,
    };
  };

  const ring = (card, e, r) => {
    const z = uiScale();
    const clip = document.createElement('span');
    clip.className = 'shock-clip';
    const dot = document.createElement('span');
    dot.className = 'shock';
    const size = Math.max(r.width, r.height) * 1.8 / z;
    Object.assign(dot.style, { width: size + 'px', height: size + 'px', left: (e.clientX - r.left) / z - size / 2 + 'px', top: (e.clientY - r.top) / z - size / 2 + 'px' });
    clip.append(dot);
    if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
    card.append(clip);
    const dur = 700 * (100 / fx().speed);
    const anim = dot.animate?.([{ transform: 'scale(.05)', opacity: .9 }, { transform: 'scale(1)', opacity: 0 }], { duration: dur, easing: 'cubic-bezier(.2,.7,.2,1)' });
    if (anim) anim.onfinish = () => clip.remove(); else clip.remove();
    setTimeout(() => clip.remove(), dur + 100);
  };

  const onDown = e => {
    const F = fx();
    if (e.button > 0 || reduced() || (F.squish === 'off' && !F.shockwave)) return;
    const path = e.composedPath?.() ?? [];
    const card = e.target?.closest?.(SQUISH_TARGET);
    if (!card || card.closest('.editing, .reordering, .arranging') || card.classList.contains('dragging')) return;
    for (const n of path) {                                    // pressing a real control: no squish
      if (n === card) break;
      if (n.matches?.(SQUISH_SKIP)) return;
    }
    const r = card.getBoundingClientRect();
    if (F.shockwave) ring(card, e, r);
    if (F.squish === 'off' || F.squishAmount === 0) return;
    let st = card._squish;
    if (!st) {
      st = card._squish = { el: card, x: { ...rest }, v: { sx: 0, sy: 0, tx: 0, ty: 0, rot: 0 }, to: { ...rest }, down: true, p: SQUISH[F.squish], rect: r };
      live.add(st);
      card.classList.add('squishing');
    }
    st.down = true; st.p = SQUISH[F.squish]; st.rect = r;
    card.style.transformOrigin = `${((e.clientX - r.left) / r.width * 100).toFixed(1)}% ${((e.clientY - r.top) / r.height * 100).toFixed(1)}%`;
    aim(st, e);
    held = st;
    kick();
  };
  const onMove = e => { if (held?.down) aim(held, e); };
  const release = () => {
    if (!held) return;
    held.down = false;
    held.to = { ...rest };                                      // let go: spring back (and overshoot)
    held = null;
    kick();
  };

  root.addEventListener('pointerdown', onDown);
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  return () => {
    root.removeEventListener('pointerdown', onDown);
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerup', release);
    removeEventListener('pointercancel', release);
    cancelAnimationFrame(raf);
    for (const st of live) Object.assign(st.el.style, { scale: '', translate: '', rotate: '', transformOrigin: '' });
    live.clear();
  };
}

function initFx(root, scroller) {
  let glowEl = null, tiltEl = null, tiltRect = null, raf = 0, last = null, praf = 0;
  const clearGlow = () => { glowEl?.classList.remove('glow'); glowEl = null; };
  const untilt = el => { if (!el) return; el.classList.add('untilt'); el.style.transform = ''; el.style.willChange = ''; };
  const dropTilt = () => { untilt(tiltEl); tiltEl = null; tiltRect = null; };

  // events are read immediately: once an event has finished dispatching, e.target inside a shadow root is cleared
  const onMove = e => {
    const F = fx();
    const t = F.cardHover === 'tilt' ? e.target?.closest?.(FX_TILT) ?? null : null;
    last = { glow: F.glow ? e.target?.closest?.('.card, .win') ?? null : null, tilt: t && !noTilt(t) ? t : null, x: e.clientX, y: e.clientY };
    if (!F.glow && glowEl) clearGlow();
    if (F.cardHover !== 'tilt' && tiltEl) dropTilt();
    if (raf || (!last.glow && !last.tilt && !glowEl && !tiltEl)) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const { glow, tilt, x, y } = last, z = uiScale();            // rects are screen px, CSS lengths are scaled
      if (glow !== glowEl) { clearGlow(); glowEl = glow; glow?.classList.add('glow'); }
      if (glow) {
        const r = glow.getBoundingClientRect();
        glow.style.setProperty('--gx', (x - r.left) / z + 'px');
        glow.style.setProperty('--gy', (y - r.top) / z + 'px');
      }
      if (tilt !== tiltEl) { dropTilt(); tiltEl = tilt; }
      if (!tilt || noTilt(tilt)) { if (tiltEl) dropTilt(); return; }
      // measure the card once, flat. Re-measuring while it is tilted would feed back into the angle and make it jitter.
      if (!tiltRect) {
        const keep = [tilt.style.transform, tilt.style.transition];
        tilt.style.transition = 'none'; tilt.style.transform = '';
        tiltRect = tilt.getBoundingClientRect();
        [tilt.style.transform, tilt.style.transition] = keep;
      }
      const r = tiltRect;
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) { dropTilt(); return; }   // pointer left the flat card
      const size = Math.max(r.width, r.height), amount = fx().tilt * Math.min(1, TILT_FULL_EDGE / size);
      const px = (x - r.left) / r.width - 0.5, py = (y - r.top) / r.height - 0.5;
      tilt.classList.remove('untilt');
      // no scale(): fractional scaling is what made text soft; the perspective grows with the card so big cards stay calm
      // The WebGL glass layer draws each panel at its CURRENT (transformed) bounding box and we poke a repaint on
      // every tilt frame, so the glass follows the card — tilt stays on under refraction, at half strength so the
      // rim never separates from the card at big angles.
      const refracting = root.host.hasAttribute('data-refract-live');
      const amt = refracting ? amount * 0.5 : amount;
      const rot = ` rotateX(${(-py * 2 * amt).toFixed(2)}deg) rotateY(${(px * 2 * amt).toFixed(2)}deg)`;
      // promoted just for as long as the card is tilted, then released again
      if (!tilt.style.willChange) tilt.style.willChange = 'transform';
      tilt.style.transform = `perspective(${Math.round(Math.max(900, size * 1.6))}px)${rot}`;
      if (refracting) refractPoke?.(90);
    });
  };
  const onOut = e => { if (!e.relatedTarget) { clearGlow(); dropTilt(); } };

  // Hover "grow" and "lift" should move every card by about the same number of pixels: a fixed 2% is 6px on a small card
  // but 24px on the timetable. Work out this card's growth and lift once, from its size.
  const onOver = e => {
    const mode = fx().cardHover;
    if (mode !== 'lift' && mode !== 'scale') return;
    const t = e.target?.closest?.(FX_TILT);
    if (!t) return;
    const size = Math.max(t.offsetWidth, t.offsetHeight), key = `${t.offsetWidth}x${t.offsetHeight}`;
    if (!size || t._hoverKey === key) return;
    t._hoverKey = key;
    t.style.setProperty('--hs', (1 + Math.min(0.025, 7 / size)).toFixed(4));        // grows by at most ~7px in any direction
    t.style.setProperty('--hl', Math.max(1.5, Math.min(4, 900 / size)).toFixed(1));  // lifts 4px (small) down to 1.5px (huge)
  };

  // ripple from the click point on buttons and sidebar items
  const onDown = e => {
    if (!fx().ripple) return;
    const t = e.target?.closest?.('.btn, .nav-item');
    if (!t || t.disabled) return;
    const r = t.getBoundingClientRect(), z = uiScale();
    const size = Math.max(r.width, r.height) * 2 / z;
    const dot = document.createElement('span');
    dot.className = 'ripple';
    Object.assign(dot.style, { width: size + 'px', height: size + 'px', left: (e.clientX - r.left) / z - size / 2 + 'px', top: (e.clientY - r.top) / z - size / 2 + 'px' });
    t.append(dot);
    setTimeout(() => dot.remove(), 900);
  };

  // the background drifts slower than the page
  const onScroll = () => {
    if (!fx().parallax || praf) return;
    praf = requestAnimationFrame(() => {
      praf = 0;
      root.host.style.setProperty('--parallax', Math.min(scroller.scrollTop * 0.12, 64) + 'px');
    });
  };

  // pages build their cards asynchronously: the first batch to arrive in a list takes part in the
  // entrance, the ones after it do not (that is what made the entrance look like it played again).
  const watcher = new MutationObserver(() => {
    if (!scroller.classList.contains('fx-enter')) return;
    markEntrance(scroller);
  });
  watcher.observe(scroller, { childList: true, subtree: true });

  const stopSquish = initSquish(root);
  root.addEventListener('pointermove', onMove);
  let edgeRaf = 0;
  const edge = () => { if (!edgeRaf) edgeRaf = requestAnimationFrame(() => { edgeRaf = 0; updateEdgeFade(scroller); }); };
  scroller.addEventListener('scroll', edge, { passive: true });
  addEventListener('resize', edge);
  const edgeWatcher = new MutationObserver(edge);
  edgeWatcher.observe(scroller, { childList: true, subtree: true });
  const edgeResize = typeof ResizeObserver === 'function' ? new ResizeObserver(edge) : null;
  edgeResize?.observe(scroller);
  edge();

  root.addEventListener('pointerout', onOut);
  root.addEventListener('pointerover', onOver);
  root.addEventListener('pointerdown', onDown);
  scroller.addEventListener('scroll', onScroll, { passive: true });
  return () => {
    root.removeEventListener('pointermove', onMove);
    root.removeEventListener('pointerout', onOut);
    root.removeEventListener('pointerover', onOver);
    root.removeEventListener('pointerdown', onDown);
    scroller.removeEventListener('scroll', onScroll);
    watcher.disconnect();
    stopSquish();
    cancelAnimationFrame(raf); cancelAnimationFrame(praf);
    // the edge fade listens on the window and watches the scroller: those must go too
    scroller.removeEventListener('scroll', edge);
    removeEventListener('resize', edge);
    edgeWatcher.disconnect();
    edgeResize?.disconnect();
    cancelAnimationFrame(edgeRaf);
  };
}

// Replays the page entrance each time a page is shown. The class is removed again so later DOM moves (dragging) don't retrigger it.
// The elements that take part in the page entrance. They are marked one by one
// when the entrance starts, so anything that appears later (a widget filling in,
// a list re-rendering) does not start the whole animation again.
const FX_ENTER_PLAIN = '.page-body > :not(.widgets):not(.settings-page):not(.att-page):not(.feed-page):not(.staff-page)';
const FX_ENTER_BOXES = ':is(.widgets, .settings-page, .att-page, .feed, .tasks-list, .staff-list, .classes-grid)';

// Marks the cards that take part in the entrance. A list is only marked once:
// the first batch of cards to arrive in it animates in, and a later re-render of
// the same list does not (that is what made the entrance look like it played
// again and again).
function markEntrance(main) {
  for (const node of main.querySelectorAll(FX_ENTER_PLAIN)) {
    if (!node.classList.contains('fx-in')) node.classList.add('fx-in');
  }
  main._fxSeen ??= new Set();
  for (const box of main.querySelectorAll(FX_ENTER_BOXES)) {
    if (main._fxSeen.has(box) || !box.children.length) continue;
    main._fxSeen.add(box);
    [...box.children].forEach((c, i) => {
      c.classList.add('fx-in-s');
      if (!c.style.getPropertyValue('--i')) c.style.setProperty('--i', String(Math.min(i, 14)));
    });
  }
}

function fxEnter(main) {
  const F = fx();
  if (F.pageEnter === 'none') { main.classList.remove('fx-enter'); return; }
  main.classList.remove('fx-enter');
  // clear the marks from the last entrance
  for (const node of main.querySelectorAll('.fx-in, .fx-in-s')) node.classList.remove('fx-in', 'fx-in-s');
  main._fxSeen = new Set();
  markEntrance(main);
  void main.offsetWidth;
  main.classList.add('fx-enter');
  clearTimeout(main._fxTimer);
  main._fxTimer = setTimeout(() => {
    main.classList.remove('fx-enter');
    for (const node of main.querySelectorAll('.fx-in, .fx-in-s')) node.classList.remove('fx-in', 'fx-in-s');
  }, 1800 * (100 / F.speed));
}

// Slides the accent highlight to the active sidebar item.
// The pill's size is written straight away (it follows the item), but only its position
// is animated: width and height are layout, so transitioning them re-laid-out the sidebar
// on every nav change. The pill slides with transform, which is compositor-only.
function placeNavPill(nav) {
  const pill = nav?.querySelector('.nav-pill'), item = nav?.querySelector('.nav-item.active');
  if (!pill) return;
  // the studio layout hides the sidebar, so there is nothing to slide the pill to
  if (!item || item.hidden || !nav.getClientRects().length) { pill.style.opacity = '0'; return; }
  pill.style.opacity = '1';
  Object.assign(pill.style, { width: item.offsetWidth + 'px', height: item.offsetHeight + 'px', transform: `translate(${item.offsetLeft}px, ${item.offsetTop}px)` });
}
