// Motion & effects engine: cursor glow, 3D tilt, click ripple, parallax, page entrance, sliding nav highlight.
// The look is CSS (timetable.css) keyed off attributes that applySettingsToHost() sets; this file does the parts CSS can't.
// Parallax/glow ideas adapted from the Liquid Glass Framework (MIT) - see THIRD_PARTY_NOTICES.md.
// Newer feature cards and panels (docs, health, classes, reports, events, etc.) share the same motion
// selectors as styles/glass-surfaces.json so they follow the hover, press, glow and flair settings.
const FX_PAGE_CARDS = '.feed-item, .staff-row, .class-card, .class-news-item, .chron-entry, .doc-tree-wrap, .doc-preview-wrap, .res-tree > .res-folder, .classes-groups, .subject-body, .health-stat, .health-row, .health-original, .health-original-row, .ev-panel, .planner-col, .planner-card, .room, .lw-card, .wsettings, .toast';
const FX_CARDS = '.card:not(.in-widget, .widget, .board-card), ' + FX_PAGE_CARDS;
const FX_ROWS = '.tg-head, .doc-row, .ev-row, .rep-row, .lesson-row, .notify-row, .notify-item, .react-btn, .chron-top, .set-tab, .pal-mode, .pal-scheme, .look-tile, .pal-seed, .group-row, .tpg-num, .tpg-item, .tpg-day, .tpg-more, .cl-head, .room-head, .res-head, .res-file, .health-sum, .health-original-sum, .subject-row';
const FX_TILT = '.card:not(.in-widget, .board-card), ' + FX_PAGE_CARDS;   // home widgets tilt too (hover lift/scale leaves them be)
const FX_GLOW = FX_TILT + ', .win';
const FX_RIPPLE = '.btn, .nav-item, .app-icon-btn, .nav-quick-btn, .studio-group-btn, .profile-menu-item, .bc-palette-result, .search-result, .customise-btn, .class-news-item, ' + FX_ROWS;
const TILT_FULL_EDGE = 260;           // px: a card this size or smaller tilts by the full amount, bigger ones proportionally less
const noTilt = el => el.closest('.editing, .reordering, .arranging') || el.classList.contains('dragging');
const fx = () => settings.appearance.fx;
const FX_STAGGER = '.widgets, .settings-page, .att-page, .feed, .tasks-list, .staff-list, .classes-grid, .ev-list, .rep-list, .notify-list, .health-list, .doc-list, .cl-list, .news-columns, .planner-cols, .tpg-body';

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
const SQUISH_TARGET = '.card:not(.board-card), ' + FX_CARDS + ', ' + FX_ROWS;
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
      if (n.matches?.(SQUISH_SKIP) && !n.matches?.('.class-news-head')) return;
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
    last = { glow: F.glow ? e.target?.closest?.(FX_GLOW) ?? null : null, tilt: t && !noTilt(t) ? t : null, x: e.clientX, y: e.clientY };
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
    const t = e.target?.closest?.(FX_RIPPLE);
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
const FX_ENTER_PLAIN = '.page-body > :not(.widgets):not(.settings-page):not(.att-page)';
const FX_ENTER_BOXES = ':is(.widgets, .settings-page, .att-page, .feed, .tasks-list, .staff-list, .classes-grid, .ev-list, .rep-list, .notify-list, .health-list, .doc-list, .cl-list, .planner-cols, .tpg-body)';

// An entrance item that fades from opacity 0 is a backdrop root: every glass panel
// inside it (even one that loads later) loses its blur until the fade ends. With
// liquid glass on, entrance items therefore get .fx-keep and only move or scale.
function markEntrance(main) {
  const glassOn = !!main.getRootNode?.()?.host?.hasAttribute?.('data-liquid');
  const keep = (node, cls) => {
    node.classList.add(cls);
    if (glassOn) node.classList.add('fx-keep');
  };
  for (const node of main.querySelectorAll(FX_ENTER_PLAIN)) {
    // Tool tabs run their own staggered card entrance; a panel DOM update during it must not re-mark the whole page.
    if (node.classList.contains('tools-page') && node.querySelector('.fx-in')) continue;
    if (!node.classList.contains('fx-in')) keep(node, 'fx-in');
  }
  main._fxSeen ??= new Set();
  for (const box of main.querySelectorAll(FX_ENTER_BOXES)) {
    if (main._fxSeen.has(box) || !box.children.length) continue;
    main._fxSeen.add(box);
    [...box.children].forEach((c, i) => {
      keep(c, 'fx-in-s');
      if (!c.style.getPropertyValue('--i')) c.style.setProperty('--i', String(Math.min(i, 14)));
    });
  }
}

function fxEnter(main) {
  const F = fx();
  if (F.pageEnter === 'none' || matchMedia('(prefers-reduced-motion: reduce)').matches) { main.classList.remove('fx-enter'); return; }
  main.classList.remove('fx-enter');
  // clear the marks from the last entrance
  for (const node of main.querySelectorAll('.fx-in, .fx-in-s, .fx-keep')) node.classList.remove('fx-in', 'fx-in-s', 'fx-keep');
  main._fxSeen = new Set();
  markEntrance(main);
  void main.offsetWidth;
  main.classList.add('fx-enter');
  clearTimeout(main._fxTimer);
  // Keep the entrance class until the longest staggered child has finished; cutting it
  // short at a fixed time snapped the last cards of big lists in at once.
  const enterMs = 1200 + 14 * F.stagger * (100 / F.speed) + 900 * (100 / F.speed);
  main._fxTimer = setTimeout(() => {
    main.classList.remove('fx-enter');
    for (const node of main.querySelectorAll('.fx-in, .fx-in-s, .fx-keep')) node.classList.remove('fx-in', 'fx-in-s', 'fx-keep');
  }, Math.max(1800, enterMs));
}

// Restarts the springy squash-and-stretch wobble on the active highlight.
function wobbleNavPill(pill) {
  const host = pill?.getRootNode?.()?.host;
  if (!host?.hasAttribute('data-navpill')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  pill.classList.remove('wobble');
  void pill.offsetWidth;                                  // restart the animation
  pill.classList.add('wobble');
}

// Slides the accent highlight to the active sidebar item.
// The pill's size is written straight away (it follows the item), but only its position
// is animated: width and height are layout, so transitioning them re-laid-out the sidebar
// on every nav change. The pill slides with translate, which is compositor-only.
function placeNavPill(nav) {
  const pill = nav?.querySelector('.nav-pill'), item = nav?.querySelector('.nav-item.active');
  if (!pill) return;
  if (pill.classList.contains('dragging')) return;       // the pointer owns the pill mid-drag
  // the studio layout hides the sidebar, so there is nothing to slide the pill to
  if (!item || item.hidden || !nav.getClientRects().length) { pill.style.opacity = '0'; pill._placed = false; return; }
  pill.style.opacity = '1';
  // The bar is 4px bigger than the button on every side, so it reads as a pill sitting on
  // the buttons rather than a fill inside one.
  const grow = 4;
  const x = item.offsetLeft - grow, y = item.offsetTop - grow;
  const w = item.offsetWidth + grow * 2, h = item.offsetHeight + grow * 2;
  const moved = pill._placed && (pill._x !== x || pill._y !== y);
  Object.assign(pill.style, { width: w + 'px', height: h + 'px', translate: `${x}px ${y}px` });
  pill._x = x; pill._y = y; pill._placed = true;
  const skip = pill._skipWobble; pill._skipWobble = false;
  if (moved && !skip) wobbleNavPill(pill);            // only wobble when it lands on another button
}

// Lets you drag the active highlight bar up and down the sidebar. It stretches and tilts like
// jelly while dragged; when you let go it keeps its momentum and smoothly springs back to where
// you released it, then opens the closest sidebar button. Only active while data-navpill is on.
function setupNavPillDrag(nav) {
  const pill = nav?.querySelector('.nav-pill');
  if (!pill || pill._dragReady) return;
  pill._dragReady = true;
  let drag = null, coast = null, raf = 0, coastRaf = 0;
  const enabled = () => !!nav.getRootNode()?.host?.hasAttribute('data-navpill');
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const items = () => [...nav.querySelectorAll('.nav-item[data-id]')].filter(b => !b.hidden && b.getClientRects().length);
  const hostY = clientY => clientY - nav.getBoundingClientRect().top + nav.scrollTop;
  // Slider values around their 50% defaults: b scales stretch and bounce, sf scales speed.
  const feel = () => { const F = fx(); return { F, b: F.navBounce / 50, sf: 0.25 + (F.navSpring / 50) * 0.75 }; };
  // Stretch and tilt the pill like jelly. vel is px/ms; st.s is the smoothed stretch.
  const shape = (now, vel, st, b, sf) => {
    const target = Math.max(-0.28, Math.min(0.28, vel * 0.12 * b));
    st.s += (target - st.s) * Math.min(.85, 0.32 * sf);
    const shiver = Math.sin(now / 42) * Math.abs(st.s) * 0.35;
    const m = Math.abs(st.s) + Math.abs(shiver);
    pill.style.scale = `${(1 - m * 0.65).toFixed(3)} ${(1 + m * 1.3).toFixed(3)}`;
    pill.style.rotate = `${Math.max(-6, Math.min(6, vel * 2.4 * b + shiver * 20)).toFixed(2)}deg`;
  };
  // Let go of the pill: it is no longer dragged and its shape springs back via CSS.
  const release = () => {
    pill.classList.remove('dragging');
    pill.style.scale = ''; pill.style.rotate = '';
  };

  const tick = () => {
    raf = 0;
    if (!drag) return;
    const now = performance.now();
    const dt = Math.max(1, now - drag.t);
    drag.vel += ((drag.y - drag.lastY) / dt - drag.vel) * 0.35;      // px per ms
    drag.lastY = drag.y; drag.t = now;
    if (!calm()) { const { b, sf } = feel(); shape(now, drag.vel, drag, b, sf); }
    raf = requestAnimationFrame(tick);
  };

  const onMove = e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 3) drag.moved = true;
    const y = Math.max(drag.minY, Math.min(drag.maxY, hostY(e.clientY) - drag.offY));
    drag.y = y;
    pill.style.translate = `${drag.x}px ${y}px`;
  };
  // The sidebar button closest to a pill top at y.
  const nearest = y => {
    const centre = y + pill.offsetHeight / 2;
    let best = null, bestD = Infinity;
    for (const b of items()) {
      const dist = Math.abs(b.offsetTop + b.offsetHeight / 2 - centre);
      if (dist < bestD) { bestD = dist; best = b; }
    }
    return best;
  };
  // Open the page of that button. The page switches at once, even if the pill is still flying.
  const open = best => {
    const cur = nav.querySelector('.nav-item.active[data-id]');
    if (best && best !== cur) {
      pill._skipWobble = true;
      best.click();
      // If the click did not re-place the pill (e.g. Settings opens the drawer), put it back.
      if (pill._skipWobble) { pill._skipWobble = false; placeNavPill(nav); }
    } else {
      placeNavPill(nav);
    }
  };
  // Put the pill back on the button closest to y and open its page.
  const settle = y => { release(); open(nearest(y)); };

  // After release the pill rides one damped spring back to where the pointer let go: the throw
  // speed carries it past the release point, then it glides back without stopping in between.
  // It bounces off the ends of the list and settles on the button closest to the release point.
  // Springiness sets the pace (natural frequency), bounciness the damping ratio (overshoot).
  const coastStep = now => {
    coastRaf = 0;
    if (!coast) return;
    const dt = Math.min(32, Math.max(1, now - coast.t));
    coast.t = now;
    const { F, b, sf } = feel();
    const w = 2 * Math.PI * (0.8 + (F.navSpring / 100) * 1.2);   // natural frequency, Hz: fast return
    const zeta = 1 - (F.navBounce / 100) * 0.7;                  // damping ratio: one overshoot, not a long wobble
    const k = w * w, c = 2 * zeta * w;
    const rest = 0.15 + 0.25 * b;                                // how much speed comes back off an end
    let y = coast.y, v = coast.v * 1000, D = dt / 1000;          // y in px, v in px per second
    for (let t = 0; t < D; t += 1 / 240) {
      const h = Math.min(1 / 240, D - t);
      v += (-k * (y - coast.originY) - c * v) * h;
      y += v * h;
      if (y < coast.minY) { y = coast.minY + (coast.minY - y) * rest; v = Math.abs(v) * rest; }
      else if (y > coast.maxY) { y = coast.maxY - (y - coast.maxY) * rest; v = -Math.abs(v) * rest; }
    }
    coast.y = y;
    coast.v = v / 1000;
    pill.style.translate = `${coast.x}px ${y}px`;
    if (!calm()) shape(now, coast.v, coast, b, sf);
    if ((Math.abs(y - coast.originY) < 0.4 && Math.abs(coast.v) < 0.015) || now - coast.start > 5000) {
      const endY = coast.originY;
      coast = null; settle(endY); return;
    }
    coastRaf = requestAnimationFrame(coastStep);
  };

  const finish = e => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag; drag = null;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', finish);
    window.removeEventListener('pointercancel', finish);
    if (e && e.type !== 'pointerup') { release(); placeNavPill(nav); return; }
    const cur = nav.querySelector('.nav-item.active[data-id]');
    if (!d.moved) {
      release();
      if (cur) cur.click(); else placeNavPill(nav);
      return;
    }
    if (!calm() && Math.abs(d.vel) > 0.08) {                   // a real throw: spring from release
      const t0 = performance.now();
      coast = { x: d.x, y: d.y, v: d.vel, originY: d.y, minY: d.minY, maxY: d.maxY,
                s: d.s, t: t0, start: t0 };
      coastRaf = requestAnimationFrame(coastStep);
      open(nearest(d.y));                                     // switch the page now, do not wait for the spring
      return;
    }
    settle(d.y);
  };

  pill.addEventListener('pointerdown', e => {
    if (!enabled() || drag || (e.button !== undefined && e.button !== 0)) return;
    const cur = nav.querySelector('.nav-item.active[data-id]');
    const targets = items();
    if (!cur || !pill._placed || !targets.length) return;
    e.preventDefault();
    pill.classList.remove('wobble');
    pill.style.scale = ''; pill.style.rotate = '';
    pill.classList.add('dragging');
    const y = coast ? coast.y : pill._y;                      // catch the pill mid-flight
    if (coast) { if (coastRaf) cancelAnimationFrame(coastRaf); coast = null; coastRaf = 0; }
    const h = pill.offsetHeight;
    const first = targets[0], last = targets[targets.length - 1];
    drag = {
      id: e.pointerId, x: pill._x, y, offY: hostY(e.clientY) - y,
      minY: first.offsetTop - 4, maxY: Math.max(first.offsetTop - 4, last.offsetTop + last.offsetHeight + 4 - h),
      startX: e.clientX, startY: e.clientY, moved: false,
      vel: 0, s: 0, lastY: y, t: performance.now(),
    };
    try { pill.setPointerCapture(e.pointerId); } catch (err) {}
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    raf = requestAnimationFrame(tick);
  });
  pill.addEventListener('lostpointercapture', () => { if (drag) finish({ pointerId: drag.id, type: 'pointercancel' }); });
  // Drop the wobble class when the animation ends, so the hover grow can play again afterwards.
  pill.addEventListener('animationend', e => { if (e.animationName === 'nav-pill-wobble') pill.classList.remove('wobble'); });
}
