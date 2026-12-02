// Floating window: drag by the title bar, resize from any edge or corner, position/size remembered.
// Double-click the title bar to reset. Used for the class/lesson details.
const WIN_MIN = { w: 360, h: 260 };
const winGeo = {};                                          // name -> { x, y, w, h }, mirrored in storage
browser.storage.local.get('windowGeo')
  .then(r => Object.assign(winGeo, r?.windowGeo ?? {}))
  .catch(() => {});

function makeWindow(root, { name = 'win', onClose, width = 560 } = {}) {
  const win = el('section', 'win');
  win.setAttribute('role', 'dialog');
  const bar = el('div', 'win-bar');
  const titles = el('div', 'win-titles');
  const heading = el('h2');
  const sub = el('div', 'sub');
  titles.append(heading, sub);
  const tools = el('div', 'win-tools');
  const closeBtn = el('button', 'btn small', '✕');
  closeBtn.title = 'Close (Esc)';
  closeBtn.dataset.snd = 'none';                              // close() plays the close sound itself (also for Esc)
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
  const esc = e => { if (e.key === 'Escape') close(); };
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    playSound('close');
    removeEventListener('resize', onResize);
    document.removeEventListener('keydown', esc, true);
    onClose?.();
    if (settings.appearance.fx.windowAnim === 'none') win.remove();
    else { win.classList.add('closing'); setTimeout(() => win.remove(), 220 * (100 / settings.appearance.fx.speed)); }
  }
  closeBtn.onclick = close;
  addEventListener('resize', onResize);
  document.addEventListener('keydown', esc, true);

  apply();
  root.append(win);
  playSound('open');
  return {
    win, body, tools, close,
    setTitle(title, subtitle = '') { heading.textContent = title; sub.textContent = subtitle; },
    get geo() { return { ...geo }; },
  };
}
