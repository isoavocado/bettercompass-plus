// Tools page: one sidebar page with eight study tools (calculator, converter, formula sheets,
// citations, circuits, whiteboard, graph plotter and focus timer). All state lives in
// storage.local under "tools". Tool panels live in their own files (tools-*.js) and register with
// the page through the small API this file provides.
const TOOLS = (() => {
  const LIST = [
    { id: 'calc', label: 'Calculator', tab: 'Calculator', icon: 'tools', keywords: 'calculator maths scientific trigonometry angles history ans' },
    { id: 'convert', label: 'Unit converter', tab: 'Convert', icon: 'swap', keywords: 'unit converter convert length mass temperature speed area volume time angle energy power pressure data' },
    { id: 'formulas', label: 'Formula sheets', tab: 'Formulas', icon: 'book', keywords: 'formula sheet maths physics chemistry biology electrical business economics health pe study reference' },
    { id: 'cite', label: 'Citation generator', tab: 'Cite', icon: 'notes', keywords: 'citation generator reference bibliography apa harvard in-text citing sources' },
    { id: 'circuits', label: 'Circuits', tab: 'Circuits', icon: 'bolt', keywords: 'circuits ohm law voltage current resistance power resistor series parallel' },
    { id: 'board', label: 'Whiteboard', tab: 'Board', icon: 'board', keywords: 'whiteboard board draw pen highlighter eraser scratch canvas' },
    { id: 'graph', label: 'Graph plotter', tab: 'Graph', icon: 'graph', keywords: 'graph plot plotter function curve equation chart' },
    { id: 'timer', label: 'Focus timer', tab: 'Focus', icon: 'timer', keywords: 'focus timer pomodoro study break countdown' },
  ];
  const TAB_IDS = LIST.map(t => t.id);
  const DEFAULT = {
    v: 1, rev: '', lastTab: 'calc',
    calc: { angle: 'deg', history: [] },
    convert: { category: 'length', from: 'm', to: 'cm' },
    formulas: { notes: {}, sheetNotes: {} },
    cite: { style: 'apa7', history: [] },
    graph: { saved: [] },
    timer: {
      focusMin: 25, shortMin: 5, longMin: 15, autoStart: false,
      mode: 'focus', running: false, endsAt: null, remainingMs: 1500000,
      cycle: 0, sessionsDate: '', sessionsToday: 0, focusTask: null,
    },
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  const RESERVED = new Set(['__proto__', 'constructor', 'prototype']);
  const plain = v => !!v && typeof v === 'object' && !Array.isArray(v);

  function panel(id) {
    return { calc: typeof TOOLS_CALC !== 'undefined' ? TOOLS_CALC : null, convert: typeof TOOLS_CONVERT !== 'undefined' ? TOOLS_CONVERT : null,
      formulas: typeof TOOLS_FORMULAS !== 'undefined' ? TOOLS_FORMULAS : null, cite: typeof TOOLS_CITE !== 'undefined' ? TOOLS_CITE : null,
      circuits: typeof TOOLS_CIRCUITS !== 'undefined' ? TOOLS_CIRCUITS : null, board: typeof TOOLS_BOARD !== 'undefined' ? TOOLS_BOARD : null,
      graph: typeof TOOLS_GRAPH !== 'undefined' ? TOOLS_GRAPH : null, timer: typeof TOOLS_TIMER !== 'undefined' ? TOOLS_TIMER : null }[id] ?? null;
  }

  // One loader/validator for the whole tools state. Unknown ids, wrong types and oversized
  // strings fall back to safe defaults; history lists are capped at 20 items.
  function sanitiseToolsState(raw) {
    const out = clone(DEFAULT);
    if (!plain(raw)) return finish(out);
    if (typeof raw.rev === 'string') out.rev = raw.rev.slice(0, 40);
    out.lastTab = TAB_IDS.includes(raw.lastTab) ? raw.lastTab : out.lastTab;
    for (const id of TAB_IDS) {
      const mod = panel(id);
      if (mod && typeof mod.sanitise === 'function') out[id] = mod.sanitise(raw[id], out[id]);
    }
    return finish(out);
  }
  // Final safety net: keep only plain data, with no prototype-polluting keys.
  function finish(out) {
    const clean = v => {
      if (Array.isArray(v)) return v.map(clean);
      if (!plain(v)) return v;
      const o = {};
      for (const [k, x] of Object.entries(v)) if (!RESERVED.has(k)) o[k] = clean(x);
      return o;
    };
    return clean(out);
  }

  // ---- state + storage ----
  let state = clone(DEFAULT);
  let loaded = false;
  let loading = null;
  let writeTimer = 0;
  let dirty = false;
  let lastRev = '';
  const external = new Set();
  const saveHooks = [];

  const storage = () => (typeof browser !== 'undefined' && browser.storage?.local) ? browser.storage : null;

  function rev() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }

  let suspended = false;
  function suspendTools() {
    clearTimeout(writeTimer); writeTimer = 0; dirty = false; suspended = true;
  }
  function saveTools({ now = false } = {}) {
    if (suspended) return Promise.resolve();
    clearTimeout(writeTimer);
    dirty = true;
    const write = () => {
      dirty = false;
      const st = storage();
      if (!st) return Promise.resolve();
      state.rev = rev();
      lastRev = state.rev;
      return Promise.resolve(st.local.set({ tools: clone(state) })).catch(() => {});
    };
    if (now) return write();
    writeTimer = setTimeout(write, 250);
    return Promise.resolve();
  }
  function flushTools() {
    if (dirty) return saveTools({ now: true });
    return Promise.resolve();
  }
  addEventListener('visibilitychange', () => { if (document.hidden && dirty && !suspended) flushTools(); });
  addEventListener('pagehide', () => { if (dirty && !suspended) flushTools(); });

  const TOOLS = {
    LIST, TAB_IDS, DEFAULT,
    get state() { return state; },
    get loaded() { return loaded; },
    sanitiseToolsState,
    save: saveTools,
    flush: flushTools,
    suspend: suspendTools,
    onExternal(fn) { external.add(fn); return () => external.delete(fn); },
    onSaved(fn) { saveHooks.push(fn); },
    load() {
      if (loading) return loading;
      const st = storage();
      if (!st) { loaded = true; TOOLS_TIMER?.init?.(TOOLS); return Promise.resolve(state); }
      loading = Promise.resolve(st.local.get('tools')).then(saved => {
        state = sanitiseToolsState(saved?.tools);
        if (typeof saved?.tools?.rev === 'string') lastRev = saved.tools.rev;
        loaded = true;
        try { TOOLS_TIMER?.init?.(TOOLS); } catch (err) { console.warn('[Complus] tools timer failed to start', err); }
        if (st.onChanged?.addListener) {
          st.onChanged.addListener((changes, area) => {
            if (area !== 'local' || !changes.tools) return;
            const next = sanitiseToolsState(changes.tools.newValue);
            if (next.rev && next.rev === lastRev) return;          // our own write coming back
            // Another tab or a backup restore replaced the tools data: drop any pending local save
            // so it cannot overwrite the new state a moment later.
            clearTimeout(writeTimer); writeTimer = 0; dirty = false;
            state = next;
            for (const fn of external) { try { fn(); } catch { /* keep other listeners alive */ } }
          });
        }
        return state;
      }).catch(() => { loaded = true; TOOLS_TIMER?.init?.(TOOLS); return state; });
      return loading;
    },
  };

  // ---- small helpers shared by the panels ----
  let toastTimer = 0;
  function iconHtml(name) {
    const span = document.createElement('span');
    span.append(iconNode(name));
    return span.innerHTML;
  }
  function fillIcons(root) {
    for (const n of root.querySelectorAll('.tic[data-ico]')) n.replaceWith(iconNode(n.dataset.ico));
  }
  function copyWithNotify(plainText, html, notify) {
    const text = String(plainText ?? '');
    return (async () => {
      let ok = false;
      try {
        if (html && navigator.clipboard?.write && window.ClipboardItem) {
          await navigator.clipboard.write([new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([text], { type: 'text/plain' }),
          })]);
          ok = true;
        }
      } catch { /* try simpler paths */ }
      if (!ok) {
        try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); ok = true; } } catch { /* fallback below */ }
      }
      if (!ok) {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.cssText = 'position:fixed;opacity:0;left:-9999px';
        (document.getElementById('cct-tt-host')?.shadowRoot ?? document.body).append(ta);
        ta.select();
        try { ok = document.execCommand('copy'); } catch { ok = false; }
        ta.remove();
      }
      notify(ok ? 'Copied' : 'Copy failed. Select the text and copy it.');
      return ok;
    })();
  }
  function copy(plainText, html) { return copyWithNotify(plainText, html, toast); }
  let toastEl = null;
  let toastOwner = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    const owner = toastOwner;
    toastTimer = setTimeout(() => { if (toastOwner === owner) toastEl?.classList.remove('show'); }, 1900);
  }

  // ---- handoffs from Home widgets: opened once when the tool panel mounts, then cleared ----
  const handoff = { calc: null, graph: null };
  function openCalcWith(expr, show) { handoff.calc = String(expr ?? '').slice(0, 120); openTab('calc', show); }
  function openGraphWith(snap, show) { handoff.graph = snap && typeof snap === 'object' ? clone(snap) : null; openTab('graph', show); }
  function takeHandoff(kind) { const v = handoff[kind] ?? null; handoff[kind] = null; return v; }

  // ---- shared school data for the tool pickers (read through the normal cached Compass calls) ----
  const taskDueMs = t => {
    if (!t?.due) return null;
    try {
      const ms = t.due instanceof Date ? t.due.getTime() : new Date(t.due).getTime();
      return Number.isFinite(ms) ? ms : null;
    } catch { return null; }
  };
  async function loadGradedTasks() {
    if (typeof getTasks !== 'function' || typeof normaliseTasks !== 'function') return [];
    const sort = typeof TASK_SORT_DUE !== 'undefined' ? TASK_SORT_DUE : undefined;
    const raw = await getTasks({ limit: 100, ...(sort ? { sort } : {}) });
    const uid = typeof cachedUserId !== 'undefined' ? cachedUserId : null;
    const tasks = normaliseTasks(raw, uid);
    const out = [];
    for (const t of tasks) {
      if (!t || !t.graded || t.pct == null || !Number.isFinite(t.pct)) continue;
      out.push({
        id: t.id != null ? String(t.id) : '',
        name: String(t.name || 'Task').slice(0, 100),
        subject: String(typeof taskSubject === 'function' ? taskSubject(t) : (t.subject || t.group || 'Other')).slice(0, 60),
        pct: Math.max(0, Math.min(100, Math.round(t.pct * 10) / 10)),
        due: taskDueMs(t),
      });
    }
    return out;
  }
  async function loadUpcomingTasks() {
    if (typeof getTasks !== 'function' || typeof normaliseTasks !== 'function') return [];
    const sort = typeof TASK_SORT_DUE_ASC !== 'undefined' ? TASK_SORT_DUE_ASC : undefined;
    const raw = await getTasks({ limit: 60, ...(sort ? { sort } : {}) });
    const uid = typeof cachedUserId !== 'undefined' ? cachedUserId : null;
    const tasks = normaliseTasks(raw, uid);
    const now = Date.now();
    const out = [];
    for (const t of tasks) {
      if (!t || t.submitted || t.dismissed || t.hidden || t.id == null || !t.name) continue;
      const due = taskDueMs(t);
      out.push({ id: String(t.id), name: String(t.name).slice(0, 100), subject: String(t.subject || t.group || '').slice(0, 60), due, overdue: due != null && due < now });
    }
    const rank = t => (t.overdue ? 0 : t.due != null ? 1 : 2);
    out.sort((a, b) => rank(a) - rank(b) || ((a.due ?? Infinity) - (b.due ?? Infinity)) || a.name.localeCompare(b.name));
    return out.slice(0, 40);
  }
  // Open the Learning tasks page and focus one task (the same target the notifications use).
  function openTaskById(id) {
    const want = String(id ?? '');
    const hooks = typeof notifyViewHooks !== 'undefined' ? notifyViewHooks : null;
    const root = hooks?.root || document.getElementById('cct-tt-host')?.shadowRoot || null;
    if (!want || !root || !hooks?.show) return;
    const find = r => r.querySelector(`.task[data-task-id="${want.replace(/["\\]/g, '')}"]`);
    hooks.show('tasks', true);
    if (typeof focusSearchHit === 'function') {
      focusSearchHit(root, find, node => { try { node.click(); } catch { /* ignore */ } });
      return;
    }
    let tries = 0;
    const timer = setInterval(() => {
      const node = find(root);
      if (node) { clearInterval(timer); node.scrollIntoView?.({ block: 'center' }); try { node.click(); } catch { /* ignore */ } }
      else if (++tries > 40) clearInterval(timer);
    }, 100);
  }

  // Popover: a button and its dropdown panel in one positioned wrapper. Closes on outside press and Escape.
  function makePopover(button, panel, wrap) {
    wrap.append(button, panel);
    panel.hidden = true;
    button.setAttribute('aria-haspopup', 'true');
    button.setAttribute('aria-expanded', 'false');
    let open = false;
    const close = () => {
      if (!open) return;
      open = false; panel.hidden = true; panel.classList.remove('open'); button.setAttribute('aria-expanded', 'false');
    };
    const show = () => {
      if (open) return;
      open = true; panel.hidden = false; panel.classList.add('open'); button.setAttribute('aria-expanded', 'true');
    };
    const toggle = () => { if (open) close(); else show(); };
    button.addEventListener('click', e => { e.stopPropagation(); toggle(); });
    const onDown = e => { if (open && !e.composedPath().includes(wrap)) close(); };
    document.addEventListener('pointerdown', onDown, true);
    wrap.addEventListener('keydown', e => { if (e.key === 'Escape' && open) { e.stopPropagation(); close(); button.focus(); } });
    const dispose = () => document.removeEventListener('pointerdown', onDown, true);
    return { show, close, toggle, isOpen: () => open, dispose };
  }

  // Pin button shared by Calculator, Graph plotter and Focus timer (page panels only; api.pin is absent in widgets).
  function pinControl(tool, api, getPin) {
    if (!api?.pin) return null;
    const b = el('button', 'btn small ghost pin-btn');
    b.type = 'button';
    const label = el('span', '', 'Pin to Home');
    b.append(iconNode('pin'), label);
    let pinnedNow = false;
    const refresh = () => {
      b.setAttribute('aria-pressed', String(pinnedNow));
      b.classList.toggle('active', pinnedNow);
      const title = pinnedNow ? 'Pinned to Home (click to unpin)' : 'Pin to Home';
      b.title = title; b.setAttribute('aria-label', title);
      label.textContent = pinnedNow ? 'Pinned' : 'Pin to Home';
      b.disabled = !pinnedNow && !getPin?.();
    };
    b.refresh = refresh;
    refresh();
    api.pin.pinned().then(ids => { pinnedNow = Array.isArray(ids) && ids.includes(tool); refresh(); }).catch(refresh);
    b.onclick = async () => {
      if (b.disabled) return;
      b.disabled = true;
      try {
        if (pinnedNow) {
          const ok = await api.pin.unpin(tool);
          pinnedNow = false;
          api.toast?.(ok ? 'Unpinned from Home' : 'Not pinned to Home');
        } else {
          const item = getPin?.();
          if (!item?.pinned) api.toast?.('Nothing to pin yet');
          else {
            const res = await api.pin.pin(tool, item.pinned, { title: item.title });
            if (res?.id) {
              pinnedNow = true;
              api.toast?.(res.updated ? (tool === 'graph' ? 'Updated pinned graph' : 'Pinned to Home (updated)') : 'Pinned to Home');
            } else api.toast?.('Could not pin to Home');
          }
        }
      } catch { api.toast?.('Could not update Home'); }
      refresh();
    };
    return b;
  }

  function tabHtml() {
    return LIST.map(t => `<button class="tab" role="tab" id="tab-${t.id}" aria-controls="panel-${t.id}" aria-selected="false" tabindex="-1" data-tool="${t.id}" type="button"><span class="tic" data-ico="${t.icon}"></span>${t.tab}</button>`).join('');
  }
  function buildHtml() {
    const panels = LIST.map(t => {
      const mod = panel(t.id);
      return `<section class="tool-panel" id="panel-${t.id}" role="tabpanel" aria-labelledby="tab-${t.id}" tabindex="0" hidden>${mod?.html ?? ''}</section>`;
    }).join('');
    return `<div class="toolbar"><div class="tabs" role="tablist" aria-label="Tools"><span class="tools-pill" aria-hidden="true"></span>${tabHtml()}</div></div>${panels}<div class="tools-toast" role="status" aria-live="polite"></div>`;
  }

  // ---- search + command palette ----
  let pendingTab = null;
  function openTab(id, show) {
    pendingTab = TAB_IDS.includes(id) ? id : 'calc';
    show?.('tools', true);
  }
  function searchEntries(q, show) {
    const want = normKey(q || '');
    if (!want) return [];
    return LIST.filter(t => normKey(`${t.label} ${t.keywords}`).includes(want)).slice(0, 4).map(t => ({
      group: 'Tools', title: t.label, meta: 'Tool', icon: t.icon,
      run: () => openTab(t.id, show),
    }));
  }
  function paletteCommands(show) {
    return LIST.map(t => ({
      id: `tool-${t.id}`, kind: 'command', group: 'Tools', icon: t.icon,
      title: `Open ${t.label.toLowerCase()}`,
      meta: 'Tools', keywords: `${t.id} ${t.keywords} tool open go`,
      run: () => openTab(t.id, show),
    }));
  }

  // ---- page renderer ----
  function renderToolsPage(container) {
    if (!loaded) TOOLS.load();
    const wrap = el('div', 'tools-page');
    wrap.innerHTML = buildHtml();
    fillIcons(wrap);
    container.append(wrap);
    const tabsEl = wrap.querySelector('.tabs');
    const pillEl = wrap.querySelector('.tools-pill');
    const cleanups = [];
    // Themed whiteboard tokens, set from the live theme and palette, and refreshed on re-render.
    const board = panel('board');
    if (board?.applyPalette) board.applyPalette(wrap);

    const tabs = [...wrap.querySelectorAll('.tab')];
    const tabPanels = [...wrap.querySelectorAll('.tool-panel')];
    let activeTool = 'calc';
    let enterTimer = 0;
    let dead = false;

    toastEl = wrap.querySelector('.tools-toast');
    toastOwner = wrap;

    const popovers = [];
    const api = {
      get state() { return state; },
      save: saveTools,
      flush: flushTools,
      toast, copy, iconHtml, fillIcons,
      focusTabLater: () => {},
      popover: (button, panel, wrapEl) => { const p = makePopover(button, panel, wrapEl); popovers.push(p); return p; },
      takeHandoff,
      pinControl: (tool, getPin) => pinControl(tool, api, getPin),
      pin: {
        pinned: () => (typeof toolPinnedIds === 'function' ? toolPinnedIds() : Promise.resolve([])),
        pin: (tool, pinned, opts) => (typeof pinToolToHome === 'function' ? pinToolToHome(tool, pinned, opts) : Promise.resolve(null)),
        unpin: id => (typeof unpinToolFromHome === 'function' ? unpinToolFromHome(id) : Promise.resolve(false)),
      },
    };
    const mounts = {};
    for (const id of TAB_IDS) {
      const mod = panel(id);
      const host = wrap.querySelector('#panel-' + id);
      if (!mod || !host) continue;
      try { mounts[id] = mod.mount(host, api) || null; } catch (err) { console.error('[Complus] tool failed to mount:', id, err); }
    }

    function playEntrance() {
      const main = wrap.closest('.main');
      if (!main) return;
      clearTimeout(enterTimer);
      main.classList.remove('fx-enter');
      for (const n of main.querySelectorAll('.fx-in')) { n.classList.remove('fx-in', 'fx-keep'); n.style.removeProperty('--i'); }
      const F = settings.appearance.fx;
      if (F.pageEnter === 'none' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const active = tabPanels.find(p => !p.hidden);
      if (!active) return;
      const glassOn = !!main.getRootNode?.()?.host?.hasAttribute?.('data-liquid');
      [...active.querySelectorAll('.card, .notice')].slice(0, 15).forEach((n, i) => {
        n.classList.add('fx-in');
        if (glassOn) n.classList.add('fx-keep');
        n.style.setProperty('--i', String(i));
      });
      void main.offsetWidth;
      main.classList.add('fx-enter');
      const tk = 100 / F.speed;
      enterTimer = setTimeout(() => {
        if (dead) return;
        main.classList.remove('fx-enter');
        for (const n of main.querySelectorAll('.fx-in')) { n.classList.remove('fx-in', 'fx-keep'); n.style.removeProperty('--i'); }
      }, Math.max(1800, 1200 + 14 * F.stagger * tk + 900 * tk));
    }

    function wobblePill() {
      if (!pillEl || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      pillEl.classList.remove('wobble');
      void pillEl.offsetWidth;
      pillEl.classList.add('wobble');
    }
    function placePill(skipWobble = true) {
      if (!pillEl) return;
      const item = tabs.find(t => t.getAttribute('aria-selected') === 'true');
      if (!item || !tabsEl || !tabsEl.getClientRects().length) { pillEl.style.opacity = '0'; pillEl._placed = false; return; }
      const grow = 3;
      const x = item.offsetLeft - grow, y = item.offsetTop - grow;
      const w = item.offsetWidth + grow * 2, h = item.offsetHeight + grow * 2;
      const moved = pillEl._placed && (pillEl._x !== x || pillEl._y !== y);
      Object.assign(pillEl.style, { width: w + 'px', height: h + 'px', translate: `${x}px ${y}px`, opacity: '1' });
      pillEl._x = x; pillEl._y = y; pillEl._placed = true;
      if (moved && !skipWobble) wobblePill();
    }
    pillEl?.addEventListener('animationend', e => { if (e.animationName === 'tools-pill-wobble') pillEl.classList.remove('wobble'); });
    let pillRo = null;
    if (typeof ResizeObserver === 'function') {
      pillRo = new ResizeObserver(() => placePill(true));
      pillRo.observe(tabsEl);
      for (const t of tabs) pillRo.observe(t);
    }
    const onPillResize = () => placePill(true);
    window.addEventListener('resize', onPillResize);

    function activateTool(id, { entrance = true } = {}) {
      const valid = TAB_IDS.includes(id) ? id : 'calc';
      activeTool = valid;
      for (const t of tabs) {
        const on = t.dataset.tool === valid;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
      }
      for (const p of tabPanels) p.hidden = p.id !== 'panel-' + valid;
      // tell the active panel it is showing before the entrance starts (canvases need a size once visible)
      const mod = panel(valid);
      if (mod?.shown) { try { mod.shown(wrap, valid); } catch { /* ignore */ } }
      if (entrance) playEntrance();
      state.lastTab = valid;
      saveTools();
      placePill(!entrance || !pillEl?._placed);
    }
    api.activateTool = activateTool;
    api.activeTool = () => activeTool;

    tabs.forEach((t, i) => {
      t.addEventListener('click', () => activateTool(t.dataset.tool));
      t.addEventListener('keydown', e => {
        if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        let n = i;
        if (e.key === 'ArrowRight') n = (i + 1) % tabs.length;
        if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
        if (e.key === 'Home') n = 0;
        if (e.key === 'End') n = tabs.length - 1;
        tabs[n].focus();
        activateTool(tabs[n].dataset.tool);
      });
    });

    const start = pendingTab || state.lastTab;
    pendingTab = null;
    activateTool(start, { entrance: false });

    requestAnimationFrame(() => placePill(true));

    return () => {
      dead = true;
      clearTimeout(enterTimer);
      clearTimeout(toastTimer);
      for (const p of popovers) { try { p.dispose(); } catch { /* ignore */ } }
      pillRo?.disconnect();
      window.removeEventListener('resize', onPillResize);
      for (const c of cleanups) { try { c(); } catch { /* ignore */ } }
      for (const id of Object.keys(mounts)) { try { mounts[id]?.(); } catch { /* ignore */ } }
      if (toastOwner === wrap) { toastEl = null; toastOwner = null; }
      const main = wrap.closest('.main');
      if (main) {
        main.classList.remove('fx-enter');
        for (const n of main.querySelectorAll('.fx-in')) { n.classList.remove('fx-in', 'fx-keep'); n.style.removeProperty('--i'); }
      }
    };
  }

  // ---- home widget: put any one Tool on the Home page ----
  function makeWidgetApi(wrap, id) {
    const toastEl = el('div', 'tools-toast');
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    wrap.append(toastEl);
    let toastTimer = 0;
    const popovers = [];
    const localToast = msg => {
      toastEl.textContent = msg;
      toastEl.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1900);
    };
    const sr = wrap.getRootNode();
    const api = {
      get state() { return state; },
      save: saveTools,
      flush: flushTools,
      toast: localToast,
      copy: (plainText, html) => copyWithNotify(plainText, html, localToast),
      iconHtml, fillIcons,
      activeTool: () => {
        const ae = sr?.activeElement || document.activeElement;
        return wrap.contains(ae) || wrap.matches(':hover') ? id : null;
      },
      focusTabLater: () => {},
      activateTool: () => {},
      popover: (button, panel, wrapEl) => { const p = makePopover(button, panel, wrapEl); popovers.push(p); return p; },
      takeHandoff: () => null,
      pinControl: (tool, getPin) => pinControl(tool, api, getPin),
    };
    const dispose = () => { clearTimeout(toastTimer); for (const p of popovers) { try { p.dispose(); } catch { /* ignore */ } } };
    return { api, dispose };
  }
  function mountWidgetTool(wrap, id) {
    const mod = panel(id);
    if (!mod) return () => {};
    const { api, dispose } = makeWidgetApi(wrap, id);
    let cleanup = null;
    try { cleanup = mod.mount(wrap, api) || null; } catch (err) { console.error('[Complus] tool widget failed to mount:', id, err); }
    if (mod.shown) { try { mod.shown(wrap, id); } catch { /* ignore */ } }
    return () => { dispose(); try { cleanup?.(); } catch { /* ignore */ } };
  }

  function prettyOrRaw(expr) { try { return TOOLS_CALC.prettyExpr(expr); } catch { return String(expr ?? ''); } }
  function renderPinnedCalc(wrap, snap, ctx) {
    const box = el('div', 'pinned-calc');
    box.append(el('div', 'pinned-calc-expr', prettyOrRaw(snap.expr)));
    box.append(el('div', 'pinned-calc-result', '= ' + (snap.result || '—')));
    let when = '';
    try { when = snap.at ? new Date(snap.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''; } catch { when = ''; }
    box.append(el('div', 'pinned-calc-meta', when ? `Pinned ${when}` : 'Pinned calculation'));
    const open = el('button', 'btn small');
    open.type = 'button'; open.textContent = 'Open in Calculator';
    open.onclick = () => openCalcWith(snap.expr, ctx?.show);
    box.append(open);
    wrap.append(box);
  }
  function renderPinnedTimer(wrap, cfg) {
    let dead = false, cleanup = null, dispose = () => {};
    const start = () => {
      if (dead) return;
      const made = makeWidgetApi(wrap, 'timer');
      dispose = made.dispose;
      try { cleanup = TOOLS_TIMER.mountCompact(wrap, made.api, { showToday: cfg.showToday !== false }) || null; }
      catch (err) { console.error('[Complus] timer widget failed to mount:', err); }
    };
    if (TOOLS.loaded) start();
    else TOOLS.load().then(start).catch(start);
    return () => { dead = true; dispose(); try { cleanup?.(); } catch { /* ignore */ } };
  }
  function renderPinnedGraph(wrap, snap, ctx) {
    const holder = el('div', 'pinned-graph-wrap');
    const canvas = el('canvas');
    canvas.setAttribute('aria-label', `Graph of ${snap.label || snap.expr}`);
    holder.append(canvas);
    const open = el('button', 'btn small');
    open.type = 'button'; open.textContent = 'Open in Graph';
    open.onclick = () => openGraphWith(snap, ctx?.show);
    wrap.append(holder, open);
    let disposeDraw = null;
    try { disposeDraw = TOOLS_GRAPH.renderSnapshot(canvas, snap, wrap) || null; } catch (err) { console.error('[Complus] graph snapshot failed:', err); }
    return () => { try { disposeDraw?.(); } catch { /* ignore */ } };
  }

  function renderToolWidget(body, cfg, ctx) {
    const wrap = el('div', 'tools-page tool-widget');
    body.append(wrap);
    if (ctx?.actions) {
      const open = el('button', 'btn small');
      open.type = 'button'; open.title = 'Open in Tools'; open.setAttribute('aria-label', 'Open in Tools');
      open.append(iconNode('external'));
      open.onclick = () => openTab(TAB_IDS.includes(cfg.tool) ? cfg.tool : 'calc', ctx.show);
      ctx.actions.append(open);
    }
    if (cfg.pinned?.kind === 'graph') return renderPinnedGraph(wrap, cfg.pinned, ctx);
    if (cfg.pinned?.kind === 'calc') { renderPinnedCalc(wrap, cfg.pinned, ctx); return () => {}; }
    if (cfg.pinned?.kind === 'timer') return renderPinnedTimer(wrap, cfg, ctx);
    let dead = false, cleanup = null;
    const draw = () => {
      if (dead) return;
      cleanup?.(); cleanup = null;
      const id = TAB_IDS.includes(cfg.tool) ? cfg.tool : 'calc';
      const mod = panel(id);
      wrap.replaceChildren();
      if (!mod) { wrap.append(el('p', 'muted', 'This tool is not available.')); return; }
      wrap.innerHTML = mod.html;
      fillIcons(wrap);
      if (id === 'board' && mod.applyPalette) mod.applyPalette(wrap);
      cleanup = mountWidgetTool(wrap, id);
    };
    if (TOOLS.loaded) draw();
    else TOOLS.load().then(draw).catch(draw);
    return () => { dead = true; cleanup?.(); cleanup = null; };
  }

  if (typeof WIDGETS !== 'undefined') {
    WIDGETS.tool = {
      label: 'Tools', w: 5, minW: 3, h: 16, minH: 5,
      defaults: { tool: 'calc', showToday: true },
      fields: [
        { key: 'tool', label: 'Tool', type: 'select', options: LIST.map(t => [t.id, t.label]), showIf: c => !c.pinned },
        { key: 'showToday', label: 'Show today’s sessions', type: 'checkbox', showIf: c => (c.pinned?.kind === 'timer') || (!c.pinned && c.tool === 'timer') },
      ],
      render(body, cfg, ctx) { return renderToolWidget(body, cfg, ctx); },
    };
  }

  TOOLS.renderToolsPage = renderToolsPage;
  TOOLS.searchEntries = searchEntries;
  TOOLS.paletteCommands = paletteCommands;
  TOOLS.openTab = openTab;
  TOOLS.openCalcWith = openCalcWith;
  TOOLS.openGraphWith = openGraphWith;
  TOOLS.openTaskById = openTaskById;
  TOOLS.loadGradedTasks = loadGradedTasks;
  TOOLS.loadUpcomingTasks = loadUpcomingTasks;
  return TOOLS;
})();
