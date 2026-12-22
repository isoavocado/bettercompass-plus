// Home page: widgets sit in explicit cells of a 12-column grid (x/y = column/row, w/h = columns/rows),
// so nothing re-wraps when you resize or move one. Types are registered in widgets.js / widgets-live.js / widgets-school.js / brief.js.
// Layout is stored in browser.storage.local under "layout".
const homeUi = { editing: false };       // survives re-renders (e.g. after a nickname change)
let layoutCache = null, layoutDirty = false, layoutTimer = 0;

const GRID_COLS = 12, GRID_MAX_ROWS = 120, GRID_STACK_BELOW = 720;   // below this width (px) widgets stack in one column

const uid = () => Math.random().toString(36).slice(2, 9);
const cloneJson = v => JSON.parse(JSON.stringify(v));
// B11: per-widget style (font size, density, header, background, variant), sanitised against a whitelist
const WIDGET_STYLE_DEFAULT = { fs: 0, density: 'inherit', header: true, bg: 'inherit', variant: 'default' };
function widgetStyleOf(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    fs: Number.isFinite(+s.fs) ? Math.min(22, Math.max(11, Math.round(+s.fs))) : 0,   // 0 = inherit the app font
    density: ['inherit', 'compact', 'normal', 'relaxed'].includes(s.density) ? s.density : 'inherit',
    header: s.header !== false,
    bg: ['inherit', 'glass', 'tint', 'accent', 'plain'].includes(s.bg) ? s.bg : 'inherit',
    variant: ['default', 'compact', 'wide'].includes(s.variant) ? s.variant : 'default',
  };
}

const widgetConfig = (def, saved) => ({ ...cloneJson(def.defaults ?? {}), ...(saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}) });

// Stored layouts and imported backups are untrusted local data. Keep each widget's
// configuration to the shape its renderer expects, especially nested lists.
function sanitiseWidgetConfig(type, saved) {
  const def = WIDGETS[type];
  const cfg = widgetConfig(def, saved);
  const str = (v, max) => typeof v === 'string' ? v.slice(0, max) : '';
  switch (type) {
    case 'todo':
      cfg.items = Array.isArray(cfg.items) ? cfg.items
        .filter(i => i && typeof i === 'object')
        .slice(0, 200)
        .map(i => ({ id: str(i.id, 40), t: str(i.t, 140), done: !!i.done })) : [];
      cfg.hideDone = !!cfg.hideDone;
      break;
    case 'links':
      cfg.links = Array.isArray(cfg.links) ? cfg.links
        .filter(l => l && typeof l === 'object')
        .slice(0, 40)
        .map(l => ({ id: str(l.id, 40), label: str(l.label, 40) || 'Link', url: normaliseUrl(l.url) || '' }))
        .filter(l => !!l.url) : [];
      break;
    case 'custom':
      cfg.html = str(cfg.html, 40000);
      cfg.css = str(cfg.css, 20000);
      break;
    case 'weather':
      cfg.place = str(cfg.place, 120);
      cfg.units = cfg.units === 'f' ? 'f' : 'c';
      cfg.days = clamp(Math.round(Number(cfg.days)) || 0, 0, 7);
      break;
    case 'clock':
      cfg.zone = str(cfg.zone, 80);
      cfg.seconds = !!cfg.seconds;
      cfg.weekNumber = ['off', 'term', 'year', 'custom'].includes(cfg.weekNumber) ? cfg.weekNumber : 'term';
      cfg.weekOne = str(cfg.weekOne, 10);
      break;
    case 'countdown':
      cfg.name = str(cfg.name, 120);
      cfg.date = str(cfg.date, 10);
      cfg.time = str(cfg.time, 5);
      cfg.weekdaysOnly = !!cfg.weekdaysOnly;
      cfg.showTime = !!cfg.showTime;
      break;
    case 'brief':
      cfg.place = str(cfg.place, 120);
      cfg.units = cfg.units === 'f' ? 'f' : 'c';
      for (const k of ['showDay', 'showWeather', 'showTasks', 'showHolidays', 'showAbsence']) cfg[k] = typeof cfg[k] === 'boolean' ? cfg[k] : true;
      cfg.holidayDays = clamp(Math.round(Number(cfg.holidayDays)) || 14, 1, 60);
      cfg.absenceDays = clamp(Math.round(Number(cfg.absenceDays)) || 7, 1, 30);
      break;
    default:
      break;
  }
  return cfg;
}

function newWidget(type, x = 0, y = 0, w, h) {
  const def = WIDGETS[type];
  return { id: uid(), type, x, y, w: w ?? def.w, h: h ?? def.h ?? 8, title: '', config: widgetConfig(def) };
}

// ---------- grid maths (pure, no DOM) ----------
const gridCollides = (a, b) => a !== b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// Gravity: pull every widget up as far as it can go, and push overlapping ones down. `first` (the widget being
// dragged or resized) wins ties, so whatever it lands on is the thing that moves out of the way.
function gridCompact(layout, first) {
  const order = [...layout].sort((a, b) => (a.y - b.y) || (a === first ? -1 : b === first ? 1 : 0) || (a.x - b.x));
  const placed = [];
  for (const it of order) {
    while (it.y > 0 && !placed.some(p => gridCollides({ ...it, y: it.y - 1 }, p))) it.y--;
    while (placed.some(p => gridCollides(it, p))) it.y++;
    placed.push(it);
  }
  return layout;
}

// First free spot for a w x h widget (scans left to right, top to bottom).
function gridFindSpot(layout, w, h) {
  for (let y = 0; y < GRID_MAX_ROWS * 4; y++) {
    for (let x = 0; x <= GRID_COLS - w; x++) {
      const probe = { x, y, w, h };
      if (!layout.some(o => gridCollides(probe, o))) return { x, y };
    }
  }
  return { x: 0, y: 0 };
}

const gridByPosition = (a, b) => (a.y - b.y) || (a.x - b.x);

// header row (greeting + clock), timetable + attendance side by side (both tall), then three smaller widgets
const defaultLayout = () => gridCompact([
  ['hello', 0, 0, 8, 6], ['clock', 8, 0, 4, 6],
  ['timetable', 0, 6, 8, 20], ['attendance', 8, 6, 4, 20],
  ['upnext', 0, 26, 4, 8], ['news', 4, 26, 4, 8], ['tasks', 8, 26, 4, 8],
].map(([type, x, y, w, h]) => newWidget(type, x, y, w, h)));

// Accepts the current format and the old one (width + optional pixel height, laid out by wrapping in order).
function sanitiseLayout(raw) {
  if (!Array.isArray(raw)) return null;
  const items = raw.filter(w => w && WIDGETS[w.type]);
  const cells = items.every(w => Number.isInteger(w.x) && Number.isInteger(w.y));
  let flowX = 0, flowY = 0, flowH = 0;
  const out = items.map(w => {
    const def = WIDGETS[w.type];
    const ww = clamp(Math.round(Number(w.w)) || def.w, def.minW, GRID_COLS);
    const rows = cells ? Number(w.h) : (Number(w.h) > 0 ? Number(w.h) / 40 : def.h);      // old heights were pixels
    const hh = clamp(Math.round(rows) || def.h || 8, def.minH ?? 3, GRID_MAX_ROWS);
    let x, y;
    if (cells) { x = clamp(w.x, 0, GRID_COLS - ww); y = clamp(w.y, 0, GRID_MAX_ROWS * 2); }
    else {
      if (flowX + ww > GRID_COLS) { flowY += flowH; flowX = 0; flowH = 0; }
      x = flowX; y = flowY; flowX += ww; flowH = Math.max(flowH, hh);
    }
    return {
      id: String(w.id || uid()), type: w.type, x, y, w: ww, h: hh,
      title: typeof w.title === 'string' ? w.title : '',
      config: sanitiseWidgetConfig(w.type, w.config),
      style: widgetStyleOf(w.style),                    // B11: per-widget font/density/header/background/variant
    };
  });
  return gridCompact(out).sort(gridByPosition);
}

async function loadLayout() {
  if (layoutCache) return layoutCache;
  const { layout, migrations } = await browser.storage.local.get(['layout', 'migrations']);
  layoutCache = sanitiseLayout(layout) ?? defaultLayout();
  // 0.31.0: week numbers now follow the real school terms. Switch widgets that were still on the old default, once.
  if (!migrations?.termWeeks) {
    for (const w of layoutCache) if ((w.type === 'timetable' || w.type === 'clock') && w.config.weekNumber === 'year') w.config.weekNumber = 'term';
    browser.storage.local.set({ layout: layoutCache });
    markMigration('termWeeks').catch(() => {});
  }
  return layoutCache;
}

function flushLayout() {
  clearTimeout(layoutTimer);
  if (!layoutDirty || !layoutCache) return;
  layoutDirty = false;
  browser.storage.local.set({ layout: layoutCache });
}
addEventListener('visibilitychange', () => { if (document.hidden) flushLayout(); });
addEventListener('pagehide', flushLayout);
function saveLayout() {
  layoutDirty = true;
  clearTimeout(layoutTimer);
  layoutTimer = setTimeout(flushLayout, 250);
}

// Plain inline grid placement. (Not custom properties: the cursor glow in fx.js writes --gx/--gy onto every card, and
// calc()/var() in grid lines is not worth the risk.) --wrows is only read by the stacked (one column) layout.
function placeNode(node, w) {
  const s = node.style;
  s.gridColumn = `${w.x + 1} / span ${w.w}`;
  s.gridRow = `${w.y + 1} / span ${w.h}`;
  s.setProperty('--wrows', String(w.h));
}

function renderHome(container, ctx) {
  const ac = new AbortController();
  const disposers = new Map();            // widget id -> dispose fn
  const frames = new Map();               // widget id -> frame element
  let layout = [];
  let resetArmed = 0;

  const bar = el('div', 'home-bar');
  const grid = el('div', 'widgets');
  container.append(bar, grid);

  // narrow window: everything stacks in one column (dragging is switched off there)
  const ro = typeof ResizeObserver === 'function'
    ? new ResizeObserver(() => grid.classList.toggle('stacked', grid.getBoundingClientRect().width < GRID_STACK_BELOW * uiScale()))
    : null;
  ro?.observe(grid);

  // ---------- toolbar ----------
  const hint = el('span', 'status hint',
    'Use the grip to move · drag the corner to resize (double-click it for the default size) · use the gear to customise');
  const addBtn = el('button', 'btn');
  addBtn.append(iconNode('plus'), el('span', '', 'Add widget'));
  const addMenu = el('div', 'add-menu');
  addMenu.hidden = true;
  const addWrap = el('div', 'add-wrap');
  addWrap.append(addBtn, addMenu);
  const resetBtn = el('button', 'btn', 'Reset layout');
  const editBtn = el('button', 'btn');
  bar.append(hint, addWrap, resetBtn, editBtn);

  for (const [type, def] of Object.entries(WIDGETS)) {
    const b = el('button', 'btn', def.label);
    b.onclick = () => {
      const w = newWidget(type);
      Object.assign(w, gridFindSpot(layout, w.w, w.h));
      layout.push(w);
      gridCompact(layout, w);
      layout.sort(gridByPosition);
      saveLayout();
      addMenu.hidden = true;
      rebuild();
      frames.get(w.id)?.scrollIntoView?.({ block: 'nearest' });
    };
    addMenu.append(b);
  }
  addBtn.onclick = () => { addMenu.hidden = !addMenu.hidden; };

  resetBtn.onclick = () => {
    if (!resetArmed) {                                       // two-step confirm
      resetBtn.textContent = 'Click again to confirm';
      resetArmed = setTimeout(() => { resetArmed = 0; resetBtn.textContent = 'Reset layout'; }, 3000);
      return;
    }
    clearTimeout(resetArmed); resetArmed = 0;
    resetBtn.textContent = 'Reset layout';
    layoutCache = defaultLayout();
    layout = layoutCache;
    widgetRuntime.clear();
    saveLayout();
    rebuild();
  };

  const syncBar = () => {
    const on = homeUi.editing;
    editBtn.textContent = on ? 'Done' : 'Customise';
    editBtn.classList.toggle('primary', on);
    hint.hidden = addWrap.hidden = resetBtn.hidden = !on;
    if (!on) addMenu.hidden = true;
    grid.classList.toggle('editing', on);
  };
  editBtn.onclick = () => { homeUi.editing = !homeUi.editing; syncBar(); };

  // ---------- placing frames ----------
  // Writes every widget's cell to its frame; the others glide to their new spot (FLIP) while `skip` is being dragged.
  function applyLayout(skip) {
    const z = uiScale();
    const moving = [...frames.values()].filter(f => f !== skip && f.isConnected);
    const before = new Map(moving.map(f => [f, f.getBoundingClientRect()]));
    for (const w of layout) { const f = frames.get(w.id); if (f) placeNode(f, w); }
    for (const f of moving) { f.style.transition = 'none'; f.style.transform = ''; }
    let any = false;
    for (const f of moving) {
      const b = before.get(f), a = f.getBoundingClientRect();
      const dx = (b.left - a.left) / z, dy = (b.top - a.top) / z;
      if (dx || dy) { f.style.transform = `translate(${dx}px, ${dy}px)`; any = true; }
    }
    if (!any) { for (const f of moving) f.style.transition = ''; return; }
    void grid.offsetWidth;                                  // commit the inverted positions, then play
    const dur = Math.round(220 * (100 / settings.appearance.fx.speed));
    for (const f of moving) {
      if (!f.style.transform) { f.style.transition = ''; continue; }
      f.style.transition = `transform ${dur}ms var(--ease, ease)`;
      f.style.transform = '';
      f.addEventListener('transitionend', () => { f.style.transition = ''; }, { once: true });
    }
    refractPoke(dur + 100);
  }

  // keep the DOM (and so tab order / the stacked mobile order) in reading order
  function syncOrder() {
    layout.sort(gridByPosition);
    const want = layout.map(w => frames.get(w.id)).filter(Boolean);
    if (want.some((f, i) => grid.children[i] !== f)) for (const f of want) grid.append(f);
  }

  function pitches() {                                      // screen px: rects/pointer are screen px, CSS lengths are scaled
    const z = uiScale(), cs = getComputedStyle(grid), rect = grid.getBoundingClientRect();
    const gapX = (parseFloat(cs.columnGap) || 16) * z, gapY = (parseFloat(cs.rowGap) || 16) * z;
    const rowH = (parseFloat(cs.gridAutoRows) || 24) * z;
    return { rect, gapX, gapY, colPitch: (rect.width + gapX) / GRID_COLS, rowPitch: rowH + gapY };
  }

  // ---------- moving ----------
  function startMove(e, frame, w) {
    if (e.button !== 0 || grid.classList.contains('stacked')) return;
    e.preventDefault();
    const handle = e.currentTarget;
    try { handle.setPointerCapture(e.pointerId); } catch { /* not fatal */ }
    const z = uiScale();
    const scroller = grid.closest('.main') ?? grid.parentElement;
    const startRect = frame.getBoundingClientRect();
    const grab = { x: e.clientX - startRect.left, y: e.clientY - startRect.top };
    let px = e.clientX, py = e.clientY, raf = 0, done = false, lastCell = '';

    const ghost = el('div', 'wghost');                      // shows where it will land
    placeNode(ghost, w);
    grid.append(ghost);
    frame.style.transition = 'none';
    frame.classList.add('dragging');
    grid.classList.add('reordering');

    const follow = () => {                                  // keep the widget under the grab point
      frame.style.transform = '';
      const slot = frame.getBoundingClientRect();
      frame.style.transform = `translate(${(px - grab.x - slot.left) / z}px, ${(py - grab.y - slot.top) / z}px)`;
    };
    const step = () => {
      raf = 0;
      if (done) return;
      const sr = scroller.getBoundingClientRect(), edge = 70;
      let dy = 0;                                           // scroll the page when dragging near its top/bottom edge
      if (py < sr.top + edge) dy = -Math.ceil((sr.top + edge - py) / 6);
      else if (py > sr.bottom - edge) dy = Math.ceil((py - (sr.bottom - edge)) / 6);
      if (dy) scroller.scrollTop += dy;

      const p = pitches();
      const cx = clamp(Math.round((px - grab.x - p.rect.left) / p.colPitch), 0, GRID_COLS - w.w);
      const cy = clamp(Math.round((py - grab.y - p.rect.top) / p.rowPitch), 0, GRID_MAX_ROWS * 2);
      if (`${cx},${cy}` !== lastCell) {
        lastCell = `${cx},${cy}`;
        w.x = cx; w.y = cy;
        gridCompact(layout, w);
        applyLayout(frame);
        placeNode(ghost, w);
      }
      follow();
      if (dy) raf = requestAnimationFrame(step);
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(step); };

    const onMove = ev => { px = ev.clientX; py = ev.clientY; queue(); };
    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      for (const [t, fn] of [['pointermove', onMove], ['pointerup', finish], ['pointercancel', finish], ['lostpointercapture', finish]]) handle.removeEventListener(t, fn);
      ghost.remove();
      frame.style.transition = 'transform 160ms var(--ease, ease)';
      frame.style.transform = '';                           // glides into its cell
      setTimeout(() => {
        frame.style.transition = '';
        frame.classList.remove('dragging');
        grid.classList.remove('reordering');
        refractPoke(300);
      }, 200);
      syncOrder();
      saveLayout();
    };
    for (const [t, fn] of [['pointermove', onMove], ['pointerup', finish], ['pointercancel', finish], ['lostpointercapture', finish]]) handle.addEventListener(t, fn);
    follow();
  }

  // ---------- resizing (bottom-right corner; width and height snap to cells) ----------
  function startResize(e, frame, w, def) {
    if (e.button !== 0 || grid.classList.contains('stacked')) return;
    e.preventDefault();
    const handle = e.currentTarget;
    try { handle.setPointerCapture(e.pointerId); } catch { /* not fatal */ }
    frame.classList.add('resizing');
    grid.classList.add('reordering');
    const onMove = ev => {
      const p = pitches(), box = frame.getBoundingClientRect();
      const nw = clamp(Math.round((ev.clientX - box.left + p.gapX) / p.colPitch), def.minW, GRID_COLS - w.x);
      const nh = clamp(Math.round((ev.clientY - box.top + p.gapY) / p.rowPitch), def.minH ?? 3, GRID_MAX_ROWS);
      if (nw === w.w && nh === w.h) return;
      w.w = nw; w.h = nh;
      gridCompact(layout, w);
      applyLayout(frame);
      placeNode(frame, w);
    };
    const finish = () => {
      for (const [t, fn] of [['pointermove', onMove], ['pointerup', finish], ['pointercancel', finish], ['lostpointercapture', finish]]) handle.removeEventListener(t, fn);
      frame.classList.remove('resizing');
      grid.classList.remove('reordering');
      syncOrder();
      saveLayout();
      refractPoke(500);
    };
    for (const [t, fn] of [['pointermove', onMove], ['pointerup', finish], ['pointercancel', finish], ['lostpointercapture', finish]]) handle.addEventListener(t, fn);
  }

  // ---------- widget frame ----------
  function applyWidgetStyle(frame, w) {
    const s = w.style ?? WIDGET_STYLE_DEFAULT;
    frame.classList.toggle('w-nohead', s.header === false);
    frame.classList.toggle('w-bg-glass', s.bg === 'glass');
    frame.classList.toggle('w-bg-tint', s.bg === 'tint');
    frame.classList.toggle('w-bg-accent', s.bg === 'accent');
    frame.classList.toggle('w-bg-plain', s.bg === 'plain');
    frame.classList.toggle('w-variant-compact', s.variant === 'compact');
    frame.classList.toggle('w-variant-wide', s.variant === 'wide');
    frame.style.setProperty('--w-fs', s.fs > 0 ? s.fs + 'px' : '');
    frame.dataset.wdensity = s.density;
  }

  function buildStyleForm(w, onChange) {
    const s = w.style ?? WIDGET_STYLE_DEFAULT;
    const box = el('div', 'wstyle-form');
    const row = (label, input) => { const l = el('label', 'row'); l.append(el('span', '', label), input); return l; };

    const fs = el('input');
    fs.type = 'range'; fs.min = '11'; fs.max = '22'; fs.step = '1'; fs.value = String(s.fs || 14);
    const fsVal = el('b', '', s.fs ? String(s.fs) : 'app');
    fs.oninput = () => { s.fs = +fs.value; fsVal.textContent = String(s.fs); onChange(); };
    box.append(row('Font size', el('span', 'range-wrap', fs, fsVal)));

    const dens = el('select');
    for (const [v, label] of [['inherit', 'Match the app'], ['compact', 'Compact'], ['normal', 'Normal'], ['relaxed', 'Relaxed']]) {
      const o = el('option', '', label); o.value = v; if (s.density === v) o.selected = true; dens.append(o);
    }
    dens.onchange = () => { s.density = dens.value; onChange(); };
    box.append(row('Density', dens));

    const head = el('input');
    head.type = 'checkbox'; head.checked = s.header !== false;
    head.onchange = () => { s.header = head.checked; onChange(); };
    const hl = el('label', 'row check'); hl.append(head, el('span', '', 'Show header')); box.append(hl);

    const bg = el('select');
    for (const [v, label] of [['inherit', 'Match the app'], ['glass', 'Glass'], ['tint', 'Tinted'], ['accent', 'Accent fill'], ['plain', 'Plain']]) {
      const o = el('option', '', label); o.value = v; if (s.bg === v) o.selected = true; bg.append(o);
    }
    bg.onchange = () => { s.bg = bg.value; onChange(); };
    box.append(row('Background', bg));

    const variant = el('select');
    for (const [v, label] of [['default', 'Default'], ['compact', 'Compact'], ['wide', 'Wide (fills the card)']]) {
      const o = el('option', '', label); o.value = v; if (s.variant === v) o.selected = true; variant.append(o);
    }
    variant.onchange = () => { s.variant = variant.value; onChange(); };
    box.append(row('Layout', variant));
    return box;
  }

  function buildFrame(w) {
    const def = WIDGETS[w.type];
    w.style = widgetStyleOf(w.style);
    const frame = el('section', 'card widget');
    frame.dataset.id = w.id;
    applyWidgetStyle(frame, w);
    placeNode(frame, w);

    const handle = el('span', 'whandle');
    handle.append(iconNode('grip'));
    handle.title = 'Drag to move';
    const title = el('h2', 'wtitle', w.title || def.label);
    title.id = `widget-title-${w.id}`;
    const actions = el('div', 'wactions');                 // widget-specific buttons go here
    const gear = el('button', 'btn small');
    gear.type = 'button';
    gear.append(iconNode('settings'));
    gear.title = 'Customise this widget';
    gear.setAttribute('aria-label', `Customise ${title.textContent}`);
    const del = el('button', 'btn small');
    del.type = 'button';
    del.append(iconNode('close'));
    del.title = 'Remove this widget';
    del.setAttribute('aria-label', `Remove ${title.textContent}`);
    const edit = el('div', 'wedit');
    edit.append(gear, del);
    const head = el('header', 'whead');
    head.append(handle, title, actions, edit);

    const settingsBox = el('div', 'wsettings');
    settingsBox.hidden = true;
    const body = el('div', 'wbody');
    body.tabIndex = 0;
    body.setAttribute('role', 'region');
    body.setAttribute('aria-labelledby', title.id);
    const resize = el('div', 'wresize');
    resize.title = 'Drag to resize · double-click for the default size';
    frame.append(head, settingsBox, body, resize);

    const mountBody = () => {
      disposers.get(w.id)?.();
      actions.replaceChildren();
      body.replaceChildren();
      try {
        disposers.set(w.id, def.render(body, w.config, {
          id: w.id, actions, show: ctx?.show ?? (() => {}), save: saveLayout, editing: () => homeUi.editing,
        }));
      } catch (err) {
        console.error('[Compass Timetable]', err);
        body.append(el('p', 'status', `This widget failed to render (${err.message}).`));
      }
    };
    mountBody();

    // settings
    let formBuilt = false;
    gear.onclick = () => {
      settingsBox.hidden = !settingsBox.hidden;
      if (!settingsBox.hidden && !formBuilt) {
        settingsBox.append(buildSettingsForm(def, w, {
          onTitle: () => { title.textContent = w.title || def.label; saveLayout(); },
          onConfig: () => { saveLayout(); mountBody(); },
        }));
        // B11: generic per-widget style controls under the widget's own settings
        settingsBox.append(el('div', 'wstyle-sep', 'Widget style'));
        settingsBox.append(buildStyleForm(w, () => { applyWidgetStyle(frame, w); saveLayout(); mountBody(); }));
        formBuilt = true;
      }
    };

    // remove: the rest close up around the gap
    del.onclick = () => {
      disposers.get(w.id)?.();
      disposers.delete(w.id);
      widgetRuntime.delete(w.id);
      layout.splice(layout.findIndex(x => x.id === w.id), 1);
      frames.delete(w.id);
      frame.remove();
      saveLayout();
      if (!layout.length) { rebuild(); return; }
      gridCompact(layout);
      applyLayout(null);
      syncOrder();
    };

    handle.addEventListener('pointerdown', e => startMove(e, frame, w));
    resize.addEventListener('pointerdown', e => startResize(e, frame, w, def));
    resize.addEventListener('dblclick', () => {
      w.w = clamp(def.w, def.minW, GRID_COLS - w.x); w.h = def.h ?? 8;
      gridCompact(layout, w);
      applyLayout(null);
      saveLayout();
    });

    return frame;
  }

  function rebuild() {
    for (const d of disposers.values()) d?.();
    disposers.clear();
    frames.clear();
    grid.replaceChildren();
    if (!layout.length) grid.append(el('p', 'status', 'No widgets yet. Choose Customise, then Add widget.'));
    layout.sort(gridByPosition);
    for (const w of layout) {
      const f = buildFrame(w);
      frames.set(w.id, f);
      grid.append(f);
    }
  }

  syncBar();
  loadLayout().then(l => {
    if (ac.signal.aborted) return;
    layout = l;
    rebuild();
  });

  return () => {                                           // dispose
    ac.abort();
    ro?.disconnect();
    clearTimeout(resetArmed);
    for (const d of disposers.values()) d?.();
    disposers.clear();
    flushLayout();
  };
}
