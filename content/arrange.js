// Drag-to-reorder for any set of panels/cards: the dragged one follows the pointer, the others glide out of the way (FLIP).
// Used by the home widgets and by the "Arrange" button on other pages. Saved order is kept per page in storage "arrange".
const arrangeSaved = {};                          // page -> [ids]
async function loadArrange() {
  const { arrange } = await browser.storage.local.get('arrange');
  for (const k of Object.keys(arrangeSaved)) delete arrangeSaved[k];
  if (arrange && typeof arrange === 'object') {
    for (const [page, ids] of Object.entries(arrange)) if (Array.isArray(ids)) arrangeSaved[page] = ids.filter(x => typeof x === 'string');
  }
}
let arrangeTimer = 0;
function saveArrange() {
  clearTimeout(arrangeTimer);
  arrangeTimer = setTimeout(() => Promise.resolve(browser.storage.local.set({ arrange: { ...arrangeSaved } })).catch(() => {}), 300);
}

// Pointer-driven reorder of `frame` among items(). onSwap() runs after each DOM move, onDone() on release.
function startReorder(e, frame, { container, items, scroller, onSwap = () => {}, onDone = () => {} }) {
  if (e.button !== 0) return;
  e.preventDefault();
  const handle = e.currentTarget;
  try { handle.setPointerCapture(e.pointerId); } catch { /* not fatal */ }
  const z = uiScale();
  const start = { x: e.clientX, y: e.clientY };
  const startRect = frame.getBoundingClientRect();
  let px = e.clientX, py = e.clientY, lastSwap = 0, raf = 0, done = false;

  frame.style.transition = 'none';
  frame.classList.add('dragging');
  container.classList.add('reordering');

  // keep the item under the grab point: translate = (where it should be) - (the slot it occupies now)
  const follow = () => {
    frame.style.transform = '';
    const slot = frame.getBoundingClientRect();
    const dx = (px - start.x) + (startRect.left - slot.left);
    const dy = (py - start.y) + (startRect.top - slot.top);
    frame.style.transform = `translate(${dx / z}px, ${dy / z}px)`;
  };

  const swapWith = target => {
    const nodes = items();
    const others = nodes.filter(f => f !== frame);
    const before = new Map(others.map(f => [f, f.getBoundingClientRect()]));        // FLIP: first
    if (nodes.indexOf(frame) < nodes.indexOf(target)) target.after(frame); else target.before(frame);
    onSwap();
    for (const f of others) { f.style.transition = 'none'; f.style.transform = ''; }
    const after = new Map(others.map(f => [f, f.getBoundingClientRect()]));        // last
    for (const f of others) {                                                      // invert
      const b = before.get(f), a = after.get(f);
      const dx = (b.left - a.left) / z, dy = (b.top - a.top) / z;
      if (dx || dy) f.style.transform = `translate(${dx}px, ${dy}px)`;
    }
    void container.offsetWidth;                                                    // commit, then play
    for (const f of others) {
      if (!f.style.transform) { f.style.transition = ''; continue; }
      f.style.transition = `transform ${Math.round(220 * (100 / settings.appearance.fx.speed))}ms var(--ease, ease)`;
      f.style.transform = '';
      const clear = () => { f.style.transition = ''; };
      f.addEventListener('transitionend', clear, { once: true });
      setTimeout(clear, 400);
    }
    lastSwap = performance.now();
  };

  const maybeSwap = () => {
    if (performance.now() - lastSwap < 200) return;                                 // let the last move settle
    const target = items().find(f => {
      if (f === frame) return false;
      const r = f.getBoundingClientRect();
      const mx = r.width * .15, my = r.height * .15;                                // must be well inside, avoids flicker
      return px > r.left + mx && px < r.right - mx && py > r.top + my && py < r.bottom - my;
    });
    if (target) swapWith(target);
  };

  const autoScroll = () => {
    if (!scroller?.getBoundingClientRect) return;
    const r = scroller.getBoundingClientRect(), edge = 70;
    if (py < r.top + edge) scroller.scrollTop -= Math.ceil((r.top + edge - py) / 6);
    else if (py > r.bottom - edge) scroller.scrollTop += Math.ceil((py - (r.bottom - edge)) / 6);
  };

  const tick = () => {
    if (done) return;
    if (!frame.isConnected) { finish(); return; }
    autoScroll(); follow(); maybeSwap(); follow();
    raf = requestAnimationFrame(tick);
  };
  const move = ev => { px = ev.clientX; py = ev.clientY; };
  function finish() {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    handle.removeEventListener('pointermove', move);
    handle.removeEventListener('pointerup', finish);
    handle.removeEventListener('pointercancel', finish);
    const settle = () => { frame.style.transition = ''; frame.classList.remove('dragging'); container.classList.remove('reordering'); };
    if (frame.isConnected) {
      frame.style.transition = `transform ${Math.round(200 * (100 / settings.appearance.fx.speed))}ms var(--ease, ease)`;   // glide into the slot
      frame.style.transform = '';
      frame.addEventListener('transitionend', settle, { once: true });
      setTimeout(settle, 400);
    } else settle();
    onDone();
  }
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', finish);
  handle.addEventListener('pointercancel', finish);
  raf = requestAnimationFrame(tick);
}

// Makes the direct children of `container` arrangeable (each needs a data-id). Adds an "Arrange" bar above the container.
function makeArrangeable(container, { page }) {
  const list = () => [...container.children].filter(n => n.dataset?.id && !n.classList.contains('arrange-bar'));
  const idOf = n => n.dataset.id;
  const defaults = [];
  let editing = false;

  const bar = el('div', 'arrange-bar');
  const toggle = el('button', 'btn small');
  toggle.append(iconNode('grip'), el('span', '', 'Arrange'));
  const reset = el('button', 'btn small', 'Reset order');
  const hint = el('span', 'muted', 'Drag the grip handle on any panel to move it.');
  reset.hidden = hint.hidden = true;
  bar.append(toggle, hint, reset);
  container.before(bar);

  const persist = () => { arrangeSaved[page] = list().map(idOf); saveArrange(); };
  const order = ids => {                                      // unknown ids keep their relative order, after the known ones
    const nodes = list(), rank = n => { const i = ids.indexOf(idOf(n)); return i < 0 ? 1e6 : i; };
    container.append(...nodes.map((n, i) => ({ n, i })).sort((a, b) => rank(a.n) - rank(b.n) || a.i - b.i).map(x => x.n));
  };
  const grips = () => {
    for (const n of list()) {
      if (n.querySelector(':scope > .arrange-grip')) continue;
      const g = el('button', 'arrange-grip');
      g.append(iconNode('grip'));
      g.title = 'Drag to move';
      g.addEventListener('pointerdown', e => startReorder(e, n, {
        container, items: list, scroller: container.closest('.main'), onSwap: () => {}, onDone: persist,
      }));
      n.append(g);
    }
  };
  const refresh = () => {                                     // call after the page (re)builds its items
    for (const n of list()) if (!defaults.includes(idOf(n))) defaults.push(idOf(n));
    if (arrangeSaved[page]) order(arrangeSaved[page]);
    if (editing) grips();
  };
  const setEditing = on => {
    editing = on;
    container.classList.toggle('arranging', on);
    toggle.replaceChildren(...(on ? [] : [iconNode('grip')]), el('span', '', on ? 'Done' : 'Arrange'));
    reset.hidden = hint.hidden = !on;
    if (on) grips();
  };
  toggle.onclick = () => setEditing(!editing);
  reset.onclick = () => { delete arrangeSaved[page]; order(defaults); saveArrange(); };
  refresh();
  return { bar, refresh, setEditing, isEditing: () => editing };
}
