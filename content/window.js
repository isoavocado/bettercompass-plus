// Floating window: drag by the title bar, resize from any edge or corner, position/size remembered.
// Double-click the title bar to reset. Used for the class/lesson details.
const WIN_MIN = { w: 360, h: 260 };
const winGeo = {};                                          // name -> { x, y, w, h }, mirrored in storage
browser.storage.local.get('windowGeo')
  .then(r => Object.assign(winGeo, r?.windowGeo ?? {}))
  .catch(() => {});

let winSeq = 0;
// All open floating windows share one modal stack per shadow root. Only the top
// window and its scrim stay interactive; the page stays inert until the last one closes.
const winModals = new WeakMap();
function modalFor(root) {
  let state = winModals.get(root);
  if (!state) { state = { stack: [], baseInert: new Map(), returnFocus: null }; winModals.set(root, state); }
  return state;
}
function syncWindowInert(root) {
  if (!root) return null;
  const state = modalFor(root);
  if (!state.stack.length) {
    for (const [node, inert] of state.baseInert) if (node.isConnected) node.inert = inert;
    state.baseInert.clear();
    return null;
  }
  const top = state.stack[state.stack.length - 1];
  const keep = new Set([top.win, top.scrim]);
  const stackNodes = new Set(state.stack.flatMap(r => [r.win, r.scrim]));
  for (const node of root.children) {
    if (keep.has(node)) { node.inert = false; continue; }
    if (!stackNodes.has(node) && !state.baseInert.has(node)) state.baseInert.set(node, node.inert);
    node.inert = true;
  }
  return top;
}
function makeWindow(root, { name = 'win', onClose, width = 560, from = null } = {}) {
  const state = root ? modalFor(root) : null;
  const canGrow = !!(from && typeof from.getBoundingClientRect === 'function');
  if (state && !state.stack.length) state.returnFocus = root.activeElement instanceof HTMLElement ? root.activeElement : null;
  const win = el('section', 'win');
  const scrim = el('div', 'win-scrim');
  scrim.setAttribute('aria-hidden', 'true');
  win.setAttribute('role', 'dialog');
  win.setAttribute('aria-modal', 'true');
  win.tabIndex = -1;
  const bar = el('div', 'win-bar');
  const titles = el('div', 'win-titles');
  const heading = el('h2');
  heading.id = `bc-win-title-${++winSeq}`;
  win.setAttribute('aria-labelledby', heading.id);
  const sub = el('div', 'sub');
  titles.append(heading, sub);
  const tools = el('div', 'win-tools');
  const closeBtn = el('button', 'btn small');
  closeBtn.type = 'button';
  closeBtn.append(iconNode('close'));
  closeBtn.title = 'Close (Esc)';
  closeBtn.setAttribute('aria-label', 'Close window');
  bar.append(titles, tools, closeBtn);
  const body = el('div', 'win-body');
  win.append(bar, body);
  const grips = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map(dir => {
    const g = el('div', `win-grip ${dir}`);
    g.dataset.dir = dir;
    return g;
  });
  win.append(...grips);

  const vw = () => window.innerWidth, vh = () => window.innerHeight;
  const clampGeo = g => {
    const w = Math.min(Math.max(g.w, WIN_MIN.w), vw());
    const h = Math.min(Math.max(g.h, WIN_MIN.h), vh());
    return { w, h, x: Math.min(Math.max(g.x, 80 - w), vw() - 80), y: Math.min(Math.max(g.y, 0), vh() - 48) };
  };
  const defaults = () => {
    const w = Math.min(width, vw() - 32), h = Math.max(WIN_MIN.h, vh() - 110);
    return clampGeo({ w, h, x: vw() - w - 20, y: 64 });
  };
  let geo = clampGeo(winGeo[name] ?? defaults());
  // geometry is in screen pixels; with a UI scale the window's contents are scaled from its top-left corner
  const apply = () => {
    const z = settings.appearance.scale / 100;
    Object.assign(win.style, {
      left: geo.x + 'px', top: geo.y + 'px', width: geo.w / z + 'px', height: geo.h / z + 'px',
      transformOrigin: '0 0', transform: z === 1 ? '' : `scale(${z})`,
    });
  };
  const save = () => {
    winGeo[name] = { ...geo };
    Promise.resolve(browser.storage.local.set({ windowGeo: { ...winGeo } })).catch(() => {});
  };

  // Recompute the grow/shrink start offsets from where the window actually is,
  // not where it opened — dragging must not make the close animation snap back.
  const syncFromVars = () => {
    if (!canGrow) return;
    const r = from.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const w = geo.w, h = geo.h;
    const s = Math.max(0.08, Math.min(0.4, Math.min(r.width / w, r.height / h)));
    win.style.setProperty('--wx-from', `${cx - geo.x - (w * s) / 2}px`);
    win.style.setProperty('--wy-from', `${cy - geo.y - (h * s) / 2}px`);
    win.style.setProperty('--ws-from', String(s));
  };

  // pointer-capture drag helper
  const track = (target, onMove) => {
    let s = null;
    target.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      if (e.target !== target && e.target.closest?.('button, input, select, label, a')) return;
      s = { px: e.clientX, py: e.clientY, g: { ...geo } };
      try { target.setPointerCapture(e.pointerId); } catch { /* fine */ }
      e.preventDefault();
    });
    target.addEventListener('pointermove', e => { if (s) onMove(s.g, e.clientX - s.px, e.clientY - s.py, target); });
    const end = () => { if (s) { s = null; save(); } };
    target.addEventListener('pointerup', end);
    target.addEventListener('pointercancel', end);
  };

  track(bar, (g, dx, dy) => { geo = clampGeo({ ...g, x: g.x + dx, y: g.y + dy }); apply(); });
  for (const grip of grips) {
    track(grip, (g, dx, dy, t) => {
      const dir = t.dataset.dir;
      let { x, y, w, h } = g;
      if (dir.includes('e')) w = Math.min(g.w + dx, vw() - g.x);
      if (dir.includes('s')) h = Math.min(g.h + dy, vh() - g.y);
      if (dir.includes('w')) { const right = g.x + g.w; x = Math.max(Math.min(0, g.x), Math.min(g.x + dx, right - WIN_MIN.w)); w = right - x; }
      if (dir.includes('n')) { const bottom = g.y + g.h; y = Math.max(0, Math.min(g.y + dy, bottom - WIN_MIN.h)); h = bottom - y; }
      geo = { x, y, w: Math.max(w, WIN_MIN.w), h: Math.max(h, WIN_MIN.h) };
      apply();
    });
  }
  bar.addEventListener('dblclick', e => {
    if (e.target.closest('button, input, select, label, a')) return;
    geo = defaults(); apply(); save();
  });

  const onResize = () => { geo = clampGeo(geo); apply(); };
  const focusables = () => [...win.querySelectorAll('button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter(n => !n.hidden && n.getAttribute('aria-hidden') !== 'true');
  const onKey = e => {
    // A dialog above the window (palette, photo viewer) makes it inert: keys belong to that dialog.
    if (win.inert) return;
    // Only the top-most floating window handles keys when more than one is open.
    const top = state?.stack[state.stack.length - 1];
    if (top && top.win !== win) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    const items = focusables();
    if (!items.length) { e.preventDefault(); win.focus(); return; }
    const active = root?.activeElement;
    const first = items[0], last = items[items.length - 1];
    if (!win.contains(active)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && (active === first || active === win)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  };
  // Clicking outside the top-most window closes it, like a menu. Only pointerdown is
  // checked so dragging the title bar or a resize grip and releasing outside does not close it.
  const onOutside = e => {
    if (closed || e.button > 0) return;
    const top = state?.stack[state.stack.length - 1];
    if (top && top.win !== win) return;
    const path = e.composedPath?.() ?? [];
    if (path.includes(win)) return;
    // A dialog above the window (command palette, photo viewer) is not the page:
    // clicking inside it must not close the window underneath.
    if (path.some(n => n?.classList?.contains('bc-overlay') || n?.classList?.contains('pv'))) return;
    close();
  };
  let closed = false, removed = false;
  const finishRemove = () => {
    if (removed) return;
    removed = true;
    win.remove();
    scrim.remove();
    if (state) {
      const i = state.stack.indexOf(record);
      if (i >= 0) state.stack.splice(i, 1);
    }
    const top = syncWindowInert(root);
    if (top) {
      if (root && top.win !== win && !top.win.contains(root.activeElement)) top.win.focus({ preventScroll: true });
    } else if (state?.returnFocus?.isConnected) {
      state.returnFocus.focus();
      state.returnFocus = null;
    }
  };
  function close() {
    if (closed) return;
    closed = true;
    removeEventListener('resize', onResize);
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('pointerdown', onOutside, true);
    scrim.removeEventListener('pointerdown', onOutside);
    onClose?.();
    sfx('window');
    if (settings.appearance.fx.windowAnim === 'none') finishRemove();
    else {
      // refresh the shrink target so it leaves from the CURRENT position, not the
      // position it opened at — dragging the window must not break the animation
      if (canGrow) syncFromVars();
      win.classList.add('closing');
      // the window shrinks back into the thing it came from (or fades out) and is taken away
      // only when that movement has finished
      const ms = win.classList.contains('win-grow') ? 260 : win.classList.contains('win-fade') ? 180 : 200;
      setTimeout(finishRemove, ms * (100 / settings.appearance.fx.speed));
    }
  }
  const record = { win, scrim };
  sfx('window');
  closeBtn.onclick = () => { sfx('click'); close(); };
  addEventListener('resize', onResize);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerdown', onOutside, true);
  scrim.addEventListener('pointerdown', onOutside);

  apply();
  state?.stack.push(record);
  root.append(scrim, win);
  syncWindowInert(root);
  win.focus({ preventScroll: true });
  // The window grows out of the thing that was clicked, like an app opening on a phone: it starts small,
  // positioned over the source, and expands into place. With no usable source (for example a search
  // result whose row is not on screen) it fades in instead of zooming from the whole page.
  let grew = false;
  if (canGrow) {
    const r = from.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      syncFromVars();
      win.classList.add('win-grow');
      grew = true;
    }
  }
  if (!grew) win.classList.add('win-fade');
  return {
    win, body, tools, close,
    setTitle(title, subtitle = '') { heading.textContent = title; sub.textContent = subtitle; },
    get geo() { return { ...geo }; },
  };
}

// B3: a draggable divider between two panes (e.g. lesson list | detail). The left pane's width is remembered per window name.
const splitGeo = {};
browser.storage.local.get('splitGeo').then(r => Object.assign(splitGeo, r?.splitGeo ?? {})).catch(() => {});

function makeSplit(container, leftEl, rightEl, name, { min = 180, max = 480, def = 240 } = {}) {
  container.classList.add('win-split-wrap');
  const handle = el('div', 'win-split');
  handle.title = 'Drag to resize · double-click to reset';
  handle.setAttribute('role', 'separator');
  handle.setAttribute('aria-orientation', 'vertical');
  handle.setAttribute('aria-label', 'Resize panes');
  handle.tabIndex = 0;
  container.insertBefore(handle, rightEl);
  leftEl.classList.add('win-pane');
  rightEl.classList.add('win-pane');

  const z = () => settings.appearance.scale / 100;
  const vertical = () => container.clientWidth < 560;          // narrow window: panes stack, divider goes horizontal
  const apply = w => {
    const px = (w / z()) + 'px';
    const stacked = vertical();
    if (stacked) { leftEl.style.height = px; leftEl.style.width = ''; }
    else { leftEl.style.width = px; leftEl.style.height = ''; }
    leftEl.style.flex = 'none';
    handle.setAttribute('aria-orientation', stacked ? 'horizontal' : 'vertical');
    handle.setAttribute('aria-valuenow', String(Math.round(w)));
  };
  apply(Math.min(max, Math.max(min, splitGeo[name] ?? def)));

  const save = w => {
    splitGeo[name] = w;
    Promise.resolve(browser.storage.local.set({ splitGeo: { ...splitGeo } })).catch(() => {});
  };
  let drag = null;
  handle.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    drag = { v: vertical(), px: e.clientX, py: e.clientY, w: leftEl.getBoundingClientRect()[vertical() ? 'height' : 'width'] * z() };
    try { handle.setPointerCapture(e.pointerId); } catch { /* fine */ }
    e.preventDefault();
  });
  handle.addEventListener('pointermove', e => {
    if (!drag) return;
    const d = drag.v ? (e.clientY - drag.py) : (e.clientX - drag.px);
    apply(Math.min(max, Math.max(min, drag.w + d * z())));
  });
  const end = () => { if (drag) { drag = null; save(leftEl.getBoundingClientRect()[vertical() ? 'height' : 'width'] * z()); sfx('toggle'); } };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
  handle.addEventListener('dblclick', () => { apply(def); save(def); });
  handle.addEventListener('keydown', e => {
    const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -16
      : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 16 : 0;
    if (!step) return;
    e.preventDefault();
    // offsetWidth/offsetHeight are untransformed CSS pixels, so this stays correct
    // during the open animation and at any interface scale.
    const current = (vertical() ? leftEl.offsetHeight : leftEl.offsetWidth) * z();
    const next = Math.min(max, Math.max(min, current + step));
    apply(next); save(next);
  });
  return handle;
}
