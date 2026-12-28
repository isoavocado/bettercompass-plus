// App shell: full-page overlay that replaces the Compass UI, plus nav and view routing.
(() => {
  // compass.education's own public pages (marketing, help, status) are not a school's Compass: leave them alone
  if (/^(?:www|support|help|docs|status|blog|community)\.compass\.education$/i.test(location.hostname) || location.hostname === 'compass.education') return;
  const HOST_ID = 'cct-tt-host';
  const state = { enabled: false, view: 'home' };
  // Inline logo supplied by the user; kept as inline SVG so currentColor follows
  // the accent colour, while avoiding an extra packaged asset.
  const LOGO_SVG = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="700" zoomAndPan="magnify" viewBox="0 0 525 525.000007" height="700" preserveAspectRatio="xMidYMid meet" version="1.0"><defs><clipPath id="6c34950b0b"><path d="M 54.46875 107.941406 L 470.523438 107.941406 L 470.523438 523.996094 L 54.46875 523.996094 Z M 54.46875 107.941406 " clip-rule="nonzero"/></clipPath><clipPath id="57023b8533"><path d="M 262.496094 107.941406 C 147.605469 107.941406 54.46875 201.078125 54.46875 315.96875 C 54.46875 430.859375 147.605469 523.996094 262.496094 523.996094 C 377.386719 523.996094 470.523438 430.859375 470.523438 315.96875 C 470.523438 201.078125 377.386719 107.941406 262.496094 107.941406 Z M 262.496094 107.941406 " clip-rule="nonzero"/></clipPath><clipPath id="ad2b6cc90f"><path d="M 180 233 L 345 233 L 345 398 L 180 398 Z M 180 233 " clip-rule="nonzero"/></clipPath><clipPath id="eb75a50b0c"><path d="M 294.46875 188.402344 L 390.066406 284 L 230.605469 443.464844 L 135.003906 347.863281 Z M 294.46875 188.402344 " clip-rule="nonzero"/></clipPath><clipPath id="17ac96ccd7"><path d="M 344.269531 244.15625 L 316.152344 352.660156 C 314.003906 360.957031 307.523438 367.433594 299.226562 369.585938 L 190.726562 397.703125 C 187.921875 398.429688 184.945312 397.617188 182.898438 395.570312 C 180.851562 393.523438 180.039062 390.546875 180.765625 387.742188 L 208.882812 279.242188 C 211.035156 270.945312 217.511719 264.464844 225.808594 262.316406 L 334.3125 234.199219 C 337.113281 233.472656 340.089844 234.285156 342.136719 236.332031 C 344.183594 238.378906 344.996094 241.355469 344.269531 244.15625 Z M 344.269531 244.15625 " clip-rule="nonzero"/></clipPath><clipPath id="6322474b37"><path d="M 0 0.316406 L 165 0.316406 L 165 165 L 0 165 Z M 0 0.316406 " clip-rule="nonzero"/></clipPath><clipPath id="3e89943261"><path d="M 114.46875 -44.597656 L 210.066406 51 L 50.605469 210.464844 L -44.996094 114.863281 Z M 114.46875 -44.597656 " clip-rule="nonzero"/></clipPath><clipPath id="6c79d9d2ca"><path d="M 164.269531 11.15625 L 136.152344 119.660156 C 134.003906 127.957031 127.523438 134.433594 119.226562 136.585938 L 10.726562 164.703125 C 7.921875 165.429688 4.945312 164.617188 2.898438 162.570312 C 0.851562 160.523438 0.0390625 157.546875 0.765625 154.742188 L 28.882812 46.242188 C 31.035156 37.945312 37.511719 31.464844 45.808594 29.316406 L 154.3125 1.199219 C 157.113281 0.472656 160.089844 1.285156 162.136719 3.332031 C 164.183594 5.378906 164.996094 8.355469 164.269531 11.15625 Z M 164.269531 11.15625 " clip-rule="nonzero"/></clipPath><clipPath id="bbe369b4c7"><rect x="0" width="165" y="0" height="165"/></clipPath></defs><g clip-path="url(#6c34950b0b)"><g clip-path="url(#57023b8533)"><path stroke-linecap="butt" transform="matrix(0.748574, 0, 0, 0.748574, 54.469022, 107.939972)" fill="none" stroke-linejoin="miter" d="M 277.89776 0.00191572 C 124.418469 0.00191572 -0.000363424 124.420749 -0.000363424 277.900039 C -0.000363424 431.379329 124.418469 555.798162 277.89776 555.798162 C 431.37705 555.798162 555.795882 431.379329 555.795882 277.900039 C 555.795882 124.420749 431.37705 0.00191572 277.89776 0.00191572 Z M 277.89776 0.00191572 " stroke="currentColor" stroke-width="200" stroke-opacity="1" stroke-miterlimit="4"/></g></g><g clip-path="url(#ad2b6cc90f)"><g clip-path="url(#eb75a50b0c)"><g clip-path="url(#17ac96ccd7)"><g transform="matrix(1, 0, 0, 1, 180, 233)"><g clip-path="url(#bbe369b4c7)"><g clip-path="url(#6322474b37)"><g clip-path="url(#3e89943261)"><g clip-path="url(#6c79d9d2ca)"><path fill="currentColor" d="M 117.601562 -52.433594 L 217.902344 47.867188 L 47.46875 218.300781 L -52.832031 118 Z M 117.601562 -52.433594 " fill-opacity="1" fill-rule="nonzero"/></g></g></g></g></g></g></g></g><path stroke-linecap="round" transform="matrix(0.748574, 0, 0, 0.748574, 167.120387, 14.407962)" fill="none" stroke-linejoin="miter" d="M 50.002255 49.999024 L 204.827854 49.999024 " stroke="currentColor" stroke-width="100" stroke-opacity="1" stroke-miterlimit="4"/></svg>';
  let host, ui, fab, refractCtl = null;
  let moreMenuClose = () => {};
  let closePalette = null, closeProfile = null, closeCustomise = null;
  let openCustomise = null;          // set in mount(): opens the Customise drawer (which holds the settings)
  let runNavQuick = () => {};        // set in mount(): runs a sidebar quick action
  let closeStudioMenus = () => {};    // set in mount(): closes the Studio app-bar dropdowns
  let refreshNextClass = null;       // set in mount(): redraws the app-bar next-class pill
  let dispose = null, mounting = false, applied = false, prevOverflow = '';
  let shellCleanup = () => {};
  let fxCleanup = null;          // the disposer initFx() hands back (see shellCleanup)

  // A plain banner on the page (outside the shadow root, so it survives a broken shell).
  function showMountError(err) {
    try {
      document.getElementById('cct-tt-error')?.remove();
      const box = document.createElement('div');
      box.id = 'cct-tt-error';
      box.setAttribute('role', 'alert');
      box.style.cssText = 'position:fixed;z-index:2147483647;left:50%;transform:translateX(-50%);bottom:16px;'
        + 'max-width:min(560px,92vw);padding:12px 16px;border-radius:12px;background:#3a0d10;color:#ffe4e6;'
        + 'font:13px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.35);';
      box.textContent = `Complus could not start: ${err?.message || err}`;
      const close = document.createElement('button');
      close.type = 'button';
      close.textContent = '×';
      close.setAttribute('aria-label', 'Dismiss');
      close.style.cssText = 'margin-left:12px;background:none;border:0;color:inherit;font-size:16px;cursor:pointer;';
      close.onclick = () => box.remove();
      box.append(close);
      document.body.append(box);
      setTimeout(() => box.remove(), 20000);
    } catch {}
  }

  const comingSoon = name => container => {
    const card = el('section', 'card');
    const open = el('button', 'btn', 'Open in original Compass');
    open.onclick = () => setActive(false);
    card.append(
      el('h3', 'card-title', name),
      el('p', 'status', "This page isn't built yet. Once its network request is captured it will appear here."),
      open
    );
    container.append(card);
  };

  // Add new pages here.
  // icon is an ICON_EMOJI key (icons.js), so iconNode() can render it as SVG or emoji per the icon-style setting.
  const VIEWS = [
    { id: 'home',    icon: 'home',      label: 'Home',           render: renderHome },
    { id: 'timetable', icon: 'calendar', label: 'Calendar',     render: renderTimetablePage },
    { id: 'news',    icon: 'news',      label: 'News feed',      render: renderNews },
    { id: 'tasks',   icon: 'tasks',     label: 'Learning tasks', render: renderTasks },
    { id: 'tools',   icon: 'tools',     label: 'Tools',          render: container => TOOLS.renderToolsPage(container) },
    { id: 'events',  icon: 'events',    label: 'Events',         render: renderEvents },
    { id: 'reports', icon: 'reports',   label: 'Reports',        render: renderReports },
    { id: 'notifications', icon: 'bell', label: 'Notifications', render: renderNotifications },
    { id: 'staff',   icon: 'staff',     label: 'Staff',          render: renderStaff },
    { id: 'rooms',   icon: 'rooms',     label: 'Locations',      render: renderRooms },
    { id: 'classes', icon: 'classes',   label: 'Classes',        render: renderClasses },
    { id: 'attendance', icon: 'attendance', label: 'Attendance', render: renderAttendance },
    { id: 'docs', icon: 'book', label: 'School docs', render: renderSchoolDocs },
    { id: 'health', icon: 'medical', label: 'Health check', render: renderHealth },
    { id: 'changelog', icon: 'whatsnew', label: "What's new",    render: renderChangelog },
    { id: 'settings', icon: 'settings', label: 'Settings',       render: renderSettings },
  ];

  const orderedViews = () => [...VIEWS].sort((a, b) => {
    const ai = settings.nav.order.indexOf(a.id), bi = settings.nav.order.indexOf(b.id);
    return (ai < 0 ? VIEWS.length : ai) - (bi < 0 ? VIEWS.length : bi);
  });

  // ---- persisted UI state ----
  async function loadState() {
    const { prefs } = await browser.storage.local.get('prefs');
    Object.assign(state, prefs ?? {});
  }
  const saveState = () =>
    browser.storage.local.set({ prefs: { enabled: state.enabled, view: state.view } });

  // ---- routing ----
  // The studio dropdowns hold their own copy of the page buttons, so the "you are here"
  // highlight has to be set on them as well, every time the page changes.
  function syncNavHighlight(viewId) {
    for (const m of ui?.studioMenus ?? []) {
      m.btn.classList.toggle('active', m.ids.includes(viewId));
      for (const b of m.inner.querySelectorAll('.nav-item')) {
        b.classList.toggle('active', b.dataset.id === viewId);
      }
    }
  }

  let showSeq = 0;                      // guards against two page changes overlapping
  let exitAnims = [];                   // the running exit animation(s), so a new one replaces them
  let fxEntered = false;                // the page entrance has played at least once

  function show(id, allowHidden = false) {
    let view = VIEWS.find(v => v.id === id) ?? VIEWS[0];
    // Settings lives in the Customise drawer (the button in the app bar), not in a page of its own.
    if (view.id === 'settings') { openCustomise?.(); return; }
    if (!allowHidden && settings.nav.hidden.includes(view.id)) view = VIEWS[0];   // hidden pages fall back to Home (unless opened via More)
    const prevView = state.view;
    state.view = view.id;
    saveState();
    dispose?.();
    dispose = null;

    for (const b of ui.navButtons) b.classList.toggle('active', b.dataset.id === view.id);
    syncNavHighlight(view.id);
    moreMenuClose();                            // opening any page collapses the More expansion
    closeStudioMenus();                        // ...and the Studio dropdowns
    ui.title.textContent = '';
    ui.title.append(iconNode(view.icon), el('span', 'title-text', view.label));
    ui.sub.textContent = new Date().toLocaleDateString(undefined,
      { weekday: 'long', day: 'numeric', month: 'long' });
    placePageHeading();
    ui.pageHead.classList.remove('scrolled');
    ui.pageActions.replaceChildren();

    // Mounts the new page. The outgoing one stays in the DOM until its exit animation
    // has finished, so the swap reads as a transition instead of a jump cut (see the
    // Page Transition playbook: an exit animation only runs while the element is mounted).
    const seq = ++showSeq;
    const paint = () => {
      if (seq !== showSeq) return;                  // a newer navigation already took over
      ui.main.scrollTop = 0;
      ui.pageBody.replaceChildren();
      // the .page element is shared by every view, so a view that set an inline custom
      // property on it (the feed widens --page-max) must not leave it behind: that is
      // what made some pages keep wide side margins until another page reset them
      ui.page.style.removeProperty('--page-max');
      ui.pageBody.classList.remove('fill');
      ui.page.classList.remove('page-fill');
      try {
        dispose = view.render(ui.pageBody, { show, views: VIEWS, pageActions: ui.pageActions }) ?? null;
        // Only animate the entrance on a real page change: re-rendering the same page (a colour
        // change, a re-fetch, stepping back to it) must not replay the entrance over and over.
        // The very first show always animates.
        if (!fxEntered || prevView !== view.id) { fxEnter(ui.main); fxEntered = true; }
        // the view may have added buttons to the page head, which decides whether the
        // head is worth showing at all when the heading lives in the app bar
        const headingInBar = settings.appearance.layout === 'classic';
        ui.pageHead.classList.toggle('head-empty', headingInBar && !ui.pageActions.childElementCount);
        placeNavPill(ui.nav);
        refractCtl?.reset();      // the glass canvas still shows the old page: clear it
      } catch (err) {
        console.error('[Complus]', err);
        sfx('error');
        ui.pageBody.replaceChildren(el('p', 'status', `This page failed to render (${err.message}).`));
      }
    };

    // Only a change of page gets an exit animation: re-rendering the same page (a colour
    // change, say) swaps straight away, the way it always did.
    const outgoing = prevView === view.id ? [] : [...ui.pageBody.children];
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || settings.appearance.fx.pageEnter === 'none';
    // a navigation that is already on its way out stops here; the new one takes over
    for (const a of exitAnims) a.cancel();
    exitAnims = [];
    if (!outgoing.length || reduce || !outgoing[0].animate) { paint(); return; }
    const F = settings.appearance.fx;
    const dur = 130 * (100 / F.speed);
    const anims = outgoing.map(n => n.animate(
      [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }],
      { duration: dur, easing: 'cubic-bezier(.4,0,1,1)' }));
    exitAnims = anims;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      exitAnims = [];
      for (const a of anims) a.cancel();
      paint();
    };
    anims[0].addEventListener('finish', finish, { once: true });
    setTimeout(finish, dur + 150);       // in case the animation never reports finishing
  }

  // ---- toggle: cover the page, make it inert, keep ExtJS untouched underneath ----
  function setActive(on) {
    state.enabled = on;
    saveState();

    host.style.cssText = on
      ? 'display:block;position:fixed;inset:0;z-index:2147483646'
      : 'display:block';
    try { applyAll(); } catch (err) { console.error('[Complus] applyAll failed', err); }
    ui.shell.hidden = !on;
    ui.bg.hidden = !on;
    fab.hidden = on;                            // the app-bar button takes over while Complus is visible
    fab.textContent = 'Custom view';
    ui.appToggle.textContent = 'Show original';

    if (on && !applied) prevOverflow = document.documentElement.style.overflow;
    document.body.inert = on;
    document.documentElement.style.overflow = on ? 'hidden' : prevOverflow;
    applied = on;

    if (on) {
      try { healthStopOriginalCapture?.(); } catch { /* ignore */ }
      show(state.view, true);                 // keep hidden pages (for example Health check) when returning from the original view
    } else {
      showSeq++;
      for (const a of exitAnims) a.cancel();
      exitAnims = [];
      dispose?.(); dispose = null; closeLessonWindow?.(); closePalette?.(); closeProfile?.(); closeCustomise?.();
      try { healthStartOriginalCapture?.(); } catch { /* ignore */ }
    }
  }

  // ---- More dropdown: hang it under its button, in viewport coordinates ----
  // The panel is a sibling of the scaled .shell, so these are plain viewport pixels: it cannot be clipped by
  // the nav's scroll and it cannot end up in a random corner. It drops downwards; if there is no room below
  // (the dock bar sits at the very bottom), it drops upwards instead so it stays on screen.
  function moreMenuPlace() {
    const panel = ui?.moreMenu, btn = ui?.moreBtn;
    if (!panel || !btn) return;
    const b = btn.getBoundingClientRect();
    const vw = innerWidth, vh = innerHeight, m = 10, gap = 8;
    panel.style.width = 'max-content';
    panel.style.maxHeight = 'none';
    panel.style.overflowY = 'visible';
    const natW = panel.offsetWidth, natH = panel.offsetHeight;
    const w = Math.min(Math.max(b.width, 168, natW), vw - 2 * m);
    panel.style.width = w + 'px';
    const left = Math.min(Math.max(m, b.left), Math.max(m, vw - m - w));
    let top = b.bottom + gap, flip = false;
    if (natH > vh - m - top) {
      const room = b.top - gap - m;
      if (room >= Math.min(natH, 140)) { flip = true; top = Math.max(m, b.top - gap - Math.min(natH, room)); }
      else top = Math.max(m, vh - m - Math.min(natH, 180));
    }
    panel.classList.toggle('up', flip);
    panel.style.left = Math.round(left) + 'px';
    panel.style.top = Math.round(top) + 'px';
    panel.style.maxHeight = Math.max(120, vh - top - m) + 'px';
    panel.style.overflowY = 'auto';
  }

  // The classic layout shows the page title and the date in the app bar; the other
  // layouts keep them at the top of the page. It is the same heading element either
  // way, so there is only ever one title.
  function placePageHeading() {
    if (!ui?.pageHeading || !ui?.pageHead || !ui?.appbarTitle) return;
    const inBar = settings.appearance.layout === 'classic';
    if (inBar) ui.appbarTitle.append(ui.pageHeading);
    else ui.pageHead.prepend(ui.pageHeading);
    // with the heading in the bar, the page head only exists for the page's own
    // buttons, and an empty one is just a blank strip above the content
    ui.pageHead.classList.toggle('heading-in-bar', inBar);
    ui.pageHead.classList.toggle('head-empty', inBar && !ui.pageActions.childElementCount);
  }

  // ---- settings -> theme variables, background layer, sidebar ----
  function applyAll() {
    if (!host || !ui) return;
    applySettingsToHost(host);
    applyBackground(host.shadowRoot);
    updateEdgeFade(ui.main);
    placePageHeading();
    const hiddenIds = settings.nav.hidden;
    const rank = id => { const i = settings.nav.order.indexOf(id); return i < 0 ? VIEWS.length : i; };
    const buttonFor = id => ui.navButtons.find(b => b.dataset.id === id);
    const pinnedIds = (settings.nav.pinned ?? []).filter(id => id !== 'settings');
    const pinnedSet = new Set(pinnedIds);
    // Quick actions: shortcut buttons that are not .nav-item, so the pill and page order ignore them.
    if (ui.navQuick) {
      ui.navQuick.replaceChildren();
      for (const id of settings.nav.quick ?? []) {
        const act = (typeof NAV_QUICK_ACTIONS !== 'undefined' ? NAV_QUICK_ACTIONS : []).find(a => a.id === id);
        if (!act) continue;
        const b = el('button', 'nav-quick-btn');
        b.type = 'button';
        b.title = act.label;
        b.setAttribute('aria-label', act.label);
        b.dataset.quick = act.id;
        b.append(iconNode(act.icon), el('span', 'lbl', act.label));
        b.onclick = () => runNavQuick(act);
        ui.navQuick.append(b);
      }
      ui.navQuick.hidden = !ui.navQuick.childElementCount;
    }
    // Pinned pages: the same buttons move to a group at the top. Their order is settings.nav.pinned.
    if (ui.pinnedGroup) {
      const shownPinned = pinnedIds.filter(id => !hiddenIds.includes(id));
      ui.pinnedGroup.replaceChildren(el('div', 'nav-group-label', 'Pinned'));
      for (const id of shownPinned) { const b = buttonFor(id); if (b) ui.pinnedGroup.append(b); }
      ui.pinnedGroup.hidden = !shownPinned.length;
    }
    for (const { ids, group } of ui.navGroups ?? []) {
      group.append(...ids.filter(id => !pinnedSet.has(id)).sort((a, b) => rank(a) - rank(b)).map(buttonFor));
    }
    for (const b of ui.navButtons) b.hidden = hiddenIds.includes(b.dataset.id);
    // Studio: the same pages, one dropdown per group (plus a Pinned one when anything is pinned).
    for (const m of ui.studioMenus ?? []) {
      const ids = m.pinned
        ? pinnedIds.filter(id => !hiddenIds.includes(id))
        : m.ids.filter(id => !hiddenIds.includes(id) && !pinnedSet.has(id));
      if (m.pinned) { m.wrap.hidden = !ids.length; m.ids = ids; }
      m.inner.replaceChildren();
      const orderedIds = m.pinned ? ids : [...ids].sort((a, b) => rank(a) - rank(b));
      for (const id of orderedIds) {
        const v = VIEWS.find(x => x.id === id);
        if (!v || hiddenIds.includes(id)) continue;
        const b = el('button', 'nav-item');
        b.append(iconNode(v.icon), el('span', 'lbl', v.label));
        b.dataset.id = id;
        b.classList.toggle('active', state.view === id);
        b.onclick = () => { sfx('nav'); closeStudioMenus(); show(id, true); };
        m.inner.append(b);
      }
      m.btn.classList.toggle('active', ids.includes(state.view));
    }
    syncNavHighlight(state.view);
    if (closeProfile) closeProfile();
    if (closePalette) closePalette();
    // rebuild the More expansion from the hidden views
    if (ui.moreMenu) {
      ui.moreMenuIn.replaceChildren();
      let i = 0;
      for (const v of orderedViews()) {
        if (!hiddenIds.includes(v.id)) continue;
        const b = el('button', 'nav-item nav-more-item');
        b.append(iconNode(v.icon), el('span', 'lbl', v.label));
        b.dataset.id = v.id;
        b.setAttribute('role', 'menuitem');
        b.classList.toggle('active', state.view === v.id);
        b.style.setProperty('--i', i++);                                     // stagger for the dock-style pop
        b.onclick = () => { sfx('nav'); moreMenuClose(); show(v.id, true); };   // B10: More can open hidden pages
        ui.moreMenuIn.append(b);
      }
      const showMore = hiddenIds.length > 0;
      ui.moreBtn.hidden = !showMore;
      if (!showMore) moreMenuClose();
      else if (ui.moreMenu.classList.contains('open')) moreMenuPlace();
    }
    refreshIcons(host.shadowRoot);          // nav, brand, More items and page icons follow the icon style
    ui.shell.style.setProperty('--rail-w', settings.nav.width + 'px');
    ui.navResize?.setAttribute('aria-valuenow', String(settings.nav.width));
    const c = settings.nav.collapsed;
    ui.shell.classList.toggle('nav-collapsed', c);
    const navIco = ui.navToggle.querySelector('.ico');
    const freshIco = iconNode(c ? 'right' : 'left');
    if (navIco) navIco.replaceWith(freshIco); else ui.navToggle.prepend(freshIco);
    ui.navToggle.querySelector('.lbl').textContent = 'Collapse';
    ui.navToggle.title = c ? 'Expand sidebar' : 'Collapse sidebar';
    placeNavPill(ui.nav);
    refractCtl?.update();
  }
  settings.onChange = applyAll;

  // Settings that change how the current page is drawn (layout, news layout, timetable, ...) apply live:
  // re-render the page when they change, without needing a reload.
  let lastViewKey = '';
  let viewRefreshTimer = 0;
  const viewSettingsKey = () => JSON.stringify({
    layout: settings.appearance.layout,
    rawMarkup: settings.appearance.rawMarkup, highlightSubject: settings.appearance.highlightSubject,
    timetable: settings.timetable, demo: settings.advanced.demo, tasks: settings.tasks,
    theme: settings.appearance.theme, palette: settings.appearance.palette,
    resolvedPalette: palResolve(settings.appearance.palette), card: themeColours.card, dark: themeColours.dark,
  });
  settings.onViewChange = () => {
    refreshNextClass?.();
    clearTimeout(viewRefreshTimer);
    viewRefreshTimer = setTimeout(() => {
      if (!host?.isConnected || !ui || !state.enabled) return;
      const key = viewSettingsKey();
      if (key === lastViewKey) return;
      lastViewKey = key;
      if (state.view && state.view !== 'settings') show(state.view, true);
    }, 220);
  };

  // ---- mounting ----
  async function mount() {
    if (mounting || document.getElementById(HOST_ID)) return;
    mounting = true;
    try {
      dispose?.();
      dispose = null;
      shellCleanup();
      shellCleanup = () => {};
      await Promise.all([loadCustom(), loadState(), loadSettings(), loadBgImage(), loadArrange(), loadPhotos(), typeof TOOLS !== 'undefined' ? TOOLS.load() : Promise.resolve()]);
      // demo mode (Settings > Advanced): every Compass service answers with placeholders
      if (settings.advanced?.demo) {
        try { enableDemoMode(); } catch (err) { console.warn('[Complus] demo mode failed to enable', err); }
      }

      host = document.createElement('div');
      host.id = HOST_ID;
      const root = host.attachShadow({ mode: 'open' });

      // A content-script fetch and an inline <style> both follow the page's CSP.
      // Compass's sign-in page can therefore leave the shell completely unstyled:
      // enormous SVGs and native buttons scattered over its login form. Fetch our own
      // resource in the extension's background context, then use a constructed sheet,
      // which is not an inline style governed by that CSP. Never show an unstyled shell.
      const style = document.createElement('style');
      try {
        const answer = await browser.runtime.sendMessage({ type: 'getStylesheet' });
        if (!answer?.ok || typeof answer.css !== 'string' || !answer.css.trim()) {
          throw new Error(answer?.error || 'the extension stylesheet was empty');
        }
        if (typeof CSSStyleSheet === 'function' && 'adoptedStyleSheets' in root) {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(answer.css);
          root.adoptedStyleSheets = [sheet];
        } else {
          // Older Firefox versions still get the complete stylesheet where CSP permits it.
          style.textContent = answer.css;
        }
      } catch (err) {
        throw new Error(`Could not load the extension styles: ${err?.message || err}`, { cause: err });
      }

      const nav = el('aside', 'nav');
      nav.setAttribute('aria-label', 'Pages');
      nav.append(el('div', 'nav-pill'));
      setupNavPillDrag(nav);
      // Quick actions and pinned pages live above the normal groups. Their buttons are not
      // .nav-item[data-id] until pinned, so the sliding pill and its drag ignore quick actions.
      const navQuick = el('div', 'nav-quick');
      navQuick.setAttribute('role', 'group');
      navQuick.setAttribute('aria-label', 'Quick actions');
      navQuick.hidden = true;
      nav.append(navQuick);
      const pinnedGroup = el('div', 'nav-group nav-pinned');
      pinnedGroup.setAttribute('role', 'group');
      pinnedGroup.setAttribute('aria-label', 'Pinned pages');
      pinnedGroup.hidden = true;
      nav.append(pinnedGroup);
      const buttonById = new Map(VIEWS.map(v => {
        const b = el('button', 'nav-item');
        b.append(iconNode(v.icon), el('span', 'lbl', v.label));
        b.title = v.label;                                  // shown when the sidebar is collapsed to icons
        b.dataset.id = v.id;
        // Settings lives in the Customise drawer (the button in the app bar), so the nav entry opens that.
        b.onclick = () => { sfx('nav'); if (v.id === 'settings') openCustomise(); else show(v.id); };
        return [v.id, b];
      }));
      // Static wrappers group related destinations without changing .nav as the pill's offset parent.
      // Home is a normal page here, but it can be hidden in Settings; the logo always leads to it.
      const groups = [
        ['Workspace', ['home', 'timetable', 'news', 'tasks', 'tools', 'events']],
        ['School', ['reports', 'notifications', 'staff', 'rooms', 'classes', 'docs', 'attendance']],
        ['Complus', ['health', 'changelog', 'settings']],
      ];
      const navGroups = [];
      for (const [label, ids] of groups) {
        const group = el('div', 'nav-group');
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', label);
        group.append(el('div', 'nav-group-label', label), ...ids.map(id => buttonById.get(id)));
        nav.append(group);
        navGroups.push({ ids, group });
      }
      const navButtons = [...buttonById.values()];
      // B10: hidden pages live behind a "More" item. Clicking More drops a vertical dropdown below the button:
      // the same pill-shaped nav buttons stacked in a straight column, like another navbar turned vertical.
      // The panel is a sibling of the scaled .shell (not inside the nav), so the nav's scroll can never clip it
      // and its position is plain viewport pixels — it can never land in the wrong corner.
      const moreMenu = el('div', 'nav-more');
      moreMenu.setAttribute('role', 'menu');
      moreMenu.setAttribute('aria-label', 'Hidden pages');
      const moreMenuIn = el('div', 'nav-more-in');
      moreMenu.append(moreMenuIn);
      const moreBtn = el('button', 'nav-item nav-more-btn');
      moreBtn.append(iconNode('more'), el('span', 'lbl', 'More'));
      moreBtn.title = 'Pages hidden from the sidebar';
      moreBtn.setAttribute('aria-haspopup', 'menu');
      moreBtn.setAttribute('aria-expanded', 'false');
      moreBtn.onclick = () => {
        const open = !moreMenu.classList.contains('open');
        if (open) moreMenuPlace();                     // measure and position it before it appears
        moreMenu.classList.toggle('open', open);
        moreBtn.classList.toggle('active', open);
        moreBtn.setAttribute('aria-expanded', String(open));
        sfx('expand');
      };
      nav.append(moreBtn);

      // Studio layout: the navigation is folded into the app bar as one dropdown per group of pages.
      // The same buttons are reused, so hiding or reordering a page updates both places at once.
      const studioGroups = el('div', 'studio-groups');
      const studioMenus = [];
      const addStudioMenu = (label, ids, pinned = false) => {
        const wrap = el('div', 'studio-group');
        const btn = el('button', 'studio-group-btn');
        btn.type = 'button';
        btn.setAttribute('aria-expanded', 'false');
        btn.append(el('span', 'lbl', label), iconNode('down'));
        const panel = el('div', 'studio-menu');
        const inner = el('div', 'studio-menu-in');
        panel.append(inner);
        wrap.append(btn, panel);
        studioGroups.append(wrap);
        const menu = { ids, btn, inner, panel, wrap, pinned };
        studioMenus.push(menu);
        btn.onclick = e => {
          e.stopPropagation();
          const open = panel.classList.contains('open');
          for (const m of studioMenus) {
            const on = m.panel === panel && !open;      // compare the panel, not the menu record
            m.panel.classList.toggle('open', on);
            // "open" is the menu that is showing; "active" is the group that holds the page
            // you are on. They used to share one class, so the two fought each other.
            m.btn.classList.toggle('open', on);
            m.btn.setAttribute('aria-expanded', String(on));
          }
          sfx('expand');
        };
        // the same click must not be seen as an outside click (it bubbles past the shadow root)
        btn.addEventListener('click', e => e.stopPropagation());
        return menu;
      };
      const studioPinned = addStudioMenu('Pinned', [], true);
      studioPinned.wrap.hidden = true;
      for (const [label, ids] of groups) addStudioMenu(label, ids);
      closeStudioMenus = () => {
        for (const m of studioMenus) {
          m.panel.classList.remove('open');
          m.btn.classList.remove('open');
          m.btn.setAttribute('aria-expanded', 'false');
        }
      };
      const navToggle = el('button', 'nav-item nav-toggle');
      navToggle.append(el('span', 'ico'), el('span', 'lbl'));
      navToggle.onclick = () => { settings.nav.collapsed = !settings.nav.collapsed; settings.onChange?.(); saveSettings(); };
      nav.append(navToggle);

      const appbar = el('header', 'appbar glass');
      // In the classic layout the page title and the date live in the app bar, so the
      // page itself starts with its content. The other layouts keep them in the page.
      const appbarTitle = el('div', 'appbar-title');
      // The logo is the way home: it is the landing page, so it is not a separate navigation item.
      const brand = el('button', 'brand appbar-brand');
      brand.type = 'button';
      brand.title = 'Complus — go to Home';
      brand.setAttribute('aria-label', 'Complus — go to Home');
      const logoDoc = new DOMParser().parseFromString(LOGO_SVG, 'image/svg+xml');
      const logo = document.importNode(logoDoc.documentElement, true);
      logo.classList.add('brand-logo');
      logo.setAttribute('aria-hidden', 'true');   // decorative: the button has its own accessible name
      logo.setAttribute('focusable', 'false');
      logo.removeAttribute('width'); logo.removeAttribute('height');
      const brandText = el('span', 'brand-text');
      brandText.append(el('span', 'brand-name', 'Complus'));
      brand.append(logo, brandText);
      brand.onclick = () => { sfx('nav'); show('home', true); };   // the logo always leads Home, even if the page is hidden

      const searchWrap = el('div', 'app-search');
      const search = el('input', 'app-search-input');
      search.type = 'search';
      search.placeholder = 'Search pages, tasks, news, people…';
      search.autocomplete = 'off';
      search.setAttribute('aria-label', 'Search pages and Compass');
      const searchHint = el('kbd', '', navigator.platform?.includes('Mac') ? '⌘K' : 'Ctrl K');
      const searchFilterBtn = el('button', 'app-search-filter');
      searchFilterBtn.type = 'button';
      searchFilterBtn.title = 'Search filters';
      searchFilterBtn.setAttribute('aria-label', 'Search filters');
      searchFilterBtn.setAttribute('aria-expanded', 'false');
      searchFilterBtn.append(iconNode('filter'));
      const searchSaveBtn = el('button', 'app-search-save');
      searchSaveBtn.type = 'button';
      searchSaveBtn.title = 'Save this search';
      searchSaveBtn.setAttribute('aria-label', 'Save this search');
      searchSaveBtn.append(iconNode('save'));
      searchSaveBtn.disabled = true;
      const searchResults = el('div', 'search-results');
      searchResults.hidden = true;
      const searchSaveBox = el('div', 'search-save-box');
      searchSaveBox.hidden = true;
      const searchBody = el('div', 'search-body');
      searchResults.append(searchSaveBox, searchBody);
      const searchFilters = buildSearchFilters(() => updateSearch(false), { views: VIEWS });
      searchFilters.hidden = true;
      searchWrap.append(iconNode('search'), search, searchFilterBtn, searchSaveBtn, searchHint, searchFilters, searchResults);
      let searchMatches = [], searchActive = 0, searchManageOpen = false;
      const filterPanel = attachFilterPanel({ button: searchFilterBtn, panel: searchFilters, container: searchWrap, align: 'right' });
      const closeSearch = () => {
        filterPanel.close();
        searchResults.hidden = true;
        searchSaveBox.hidden = true;
        searchSaveBox.replaceChildren();
        searchManageOpen = false;
      };
      searchFilterBtn.onclick = () => {
        if (filterPanel.isOpen()) filterPanel.close();
        else { filterPanel.open(); updateSearch(false); }
      };
      const searchCtx = { root, show };
      const chooseSearch = entry => {
        if (!entry) return;
        const query = search.value.trim();
        if (query.length >= 2) rememberSearch(query);
        search.value = '';
        searchMatches = [];
        closeSearch();
        sfx('nav');
        entry.run?.(searchCtx);
      };
      const applySearchTerm = term => { searchManageOpen = false; search.value = term; updateSearch(true); search.focus(); };
      const openSaveSearch = () => {
        const raw = search.value.trim();
        if (raw.length < 2) return;
        searchSaveBox.replaceChildren();
        const row = el('div', 'search-save-row');
        const label = el('span', 'search-save-label', 'Save this search');
        const input = el('input', 'search-save-name');
        input.type = 'text'; input.maxLength = 40;
        input.value = raw.slice(0, 40);
        input.placeholder = 'Name this search';
        input.setAttribute('aria-label', 'Name for the saved search');
        for (const t of ['keydown', 'keyup', 'keypress']) input.addEventListener(t, e => e.stopPropagation());
        const alertBox = el('input'); alertBox.type = 'checkbox';
        const alertLabel = el('label', 'row check search-save-alert');
        alertLabel.append(alertBox, el('span', '', 'Notify me in the bell'));
        const save = el('button', 'btn small primary', 'Save'); save.type = 'button';
        const cancel = el('button', 'btn small', 'Cancel'); cancel.type = 'button';
        const closeBox = () => { searchSaveBox.hidden = true; searchSaveBox.replaceChildren(); };
        const commit = async () => {
          if (!searchSaveBox.childElementCount) return;
          const name = input.value.trim() || raw.slice(0, 40);
          const saved = await saveSearchNow(raw, name, { alert: alertBox.checked });
          if (!saved) {
            if (typeof showUndoToast === 'function') showUndoToast(`You can save up to ${SAVED_SEARCH_MAX} searches. Remove one with Manage.`);
            return;
          }
          closeBox();
          updateSearch(false);
          if (typeof showUndoToast === 'function') showUndoToast(`Saved search “${saved.name}”`, async () => { await removeSavedSearch(saved.id); updateSearch(false); });
        };
        save.onclick = commit;
        cancel.onclick = () => { closeBox(); search.focus(); };
        input.addEventListener('keydown', e => {
          if (e.key === 'Enter') { e.preventDefault(); commit(); }
          else if (e.key === 'Escape') { e.preventDefault(); closeBox(); search.focus(); }
        });
        row.append(label, input, alertLabel, save, cancel);
        searchSaveBox.append(row);
        searchSaveBox.hidden = false;
        input.focus(); input.select();
      };
      searchSaveBtn.onclick = () => {
        if (searchSaveBox.hidden || !searchSaveBox.childElementCount) openSaveSearch();
        else { searchSaveBox.hidden = true; searchSaveBox.replaceChildren(); }
      };
      function renderSearchManage() {
        searchSaveBox.hidden = true;
        searchMatches = [];
        const head = el('div', 'search-manage-head');
        head.append(el('span', 'search-manage-title', 'Saved searches'));
        const done = el('button', 'btn small', 'Done'); done.type = 'button';
        done.onclick = () => { searchManageOpen = false; updateSearch(false); search.focus(); };
        head.append(done);
        const list = el('div', 'search-manage-list');
        for (const s of savedSearches()) {
          const row = el('div', 'search-manage-row');
          const nameIn = el('input', 'search-manage-name');
          nameIn.type = 'text'; nameIn.maxLength = 40; nameIn.value = s.name;
          nameIn.setAttribute('aria-label', `Name for saved search ${s.name}`);
          for (const t of ['keydown', 'keyup', 'keypress']) nameIn.addEventListener(t, e => e.stopPropagation());
          const commitName = async () => {
            const nm = nameIn.value.trim();
            if (!nm) { nameIn.value = s.name; return; }
            await updateSavedSearch(s.id, { name: nm });
            updateSearch(false);
          };
          nameIn.addEventListener('change', commitName);
          nameIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); nameIn.blur(); } });
          const alertBox = el('input'); alertBox.type = 'checkbox'; alertBox.checked = !!s.alert;
          alertBox.setAttribute('aria-label', `Notify me about ${s.name}`);
          alertBox.onchange = () => { updateSavedSearch(s.id, { alert: alertBox.checked }); };
          const alertLbl = el('label', 'row check search-manage-alert');
          alertLbl.append(alertBox, el('span', '', 'Notify me'));
          const run = el('button', 'btn small', 'Open'); run.type = 'button';
          run.onclick = () => applySearchTerm(s.q);
          const rm = el('button', 'btn small', 'Remove'); rm.type = 'button';
          rm.onclick = async () => {
            const res = await removeSavedSearch(s.id);
            if (!res) return;
            updateSearch(false);
            if (typeof showUndoToast === 'function') showUndoToast(`Removed search “${res.removed.name}”`, async () => { await restoreSavedSearch(res.removed, res.at); if (host?.isConnected && !search.value.trim()) updateSearch(false); });
          };
          row.append(nameIn, el('span', 'search-manage-q', s.q), alertLbl, run, rm);
          list.append(row);
        }
        searchBody.replaceChildren(head, list, buildSearchChipHint(applySearchTerm));
        searchResults.hidden = false;
        searchSaveBtn.disabled = true;
      }
      const syncSearchActive = () => {
        [...searchResults.querySelectorAll('.search-result')].forEach((b, i) => {
          b.classList.toggle('active', i === searchActive);
          if (i === searchActive) b.scrollIntoView?.({ block: 'nearest' });
        });
      };
      const updateSearch = (reset = false) => {
        if (!host?.isConnected) return;
        if (reset) { searchActive = 0; searchSaveBox.hidden = true; searchSaveBox.replaceChildren(); searchManageOpen = false; }
        const raw = search.value.trim();
        const parsed = searchParseQuery(raw);
        const tokens = parsed.tokens;
        const chips = parsed.chips;
        searchMatches = [];
        searchSaveBtn.disabled = raw.length < 2 || searchManageOpen;
        if (!raw) {
          // Empty box: saved searches first, then recent searches, once they have loaded.
          if (!searchRecentsLoaded() || !savedSearchesLoaded()) {
            Promise.all([loadRecentSearches(), loadSavedSearches()]).then(() => { if (host?.isConnected && !search.value.trim()) updateSearch(false); });
          }
          const savedList = savedSearches();
          if (searchManageOpen && savedList.length) { renderSearchManage(); return; }
          searchManageOpen = false;
          const recents = searchRecents();
          const entries = [];
          for (const s of savedList) entries.push({ group: 'Saved searches', title: s.name, meta: s.q, icon: 'search', run: () => applySearchTerm(s.q) });
          for (const term of recents) entries.push({ group: 'Recent', title: term, icon: 'search', run: () => applySearchTerm(term) });
          searchMatches = entries;
          if (entries.length) {
            renderSearchList(searchBody, searchMatches, {
              variant: 'bar', emptyText: '',
              onChoose: chooseSearch,
              onHover: (entry, i) => { if (searchActive !== i) { searchActive = i; syncSearchActive(); } },
              decorate: b => b.classList.add('search-recent'),
            });
            if (savedList.length) {
              const mg = el('button', 'search-more search-saved-manage', 'Manage saved searches');
              mg.type = 'button';
              mg.onclick = () => { searchManageOpen = true; updateSearch(false); };
              searchBody.append(mg);
            }
            if (recents.length) {
              const clr = el('button', 'search-more search-recent-clear', 'Clear recent searches');
              clr.type = 'button';
              clr.onclick = () => { clearRecentSearches(); updateSearch(false); };
              searchBody.append(clr);
            }
            searchBody.append(buildSearchChipHint(applySearchTerm));
            searchResults.hidden = false;
            searchActive = Math.min(searchActive, Math.max(0, searchMatches.length - 1));
            syncSearchActive();
          } else {
            // Nothing saved or recent yet: show the filter examples so the chips are easy to find.
            searchBody.replaceChildren(buildSearchChipHint(applySearchTerm));
            searchResults.hidden = false;
          }
          return;
        }
        const q = normKey(parsed.free);
        const typeChip = searchChipType(chips);
        const entries = [];
        if (q) {
          for (const s of savedSearches().filter(x => normKey(`${x.name} ${x.q}`).includes(q)).slice(0, 3)) {
            entries.push({ group: 'Saved searches', title: s.name, meta: s.q, icon: 'search', run: () => applySearchTerm(s.q) });
          }
        }
        // Pages always rank above content; exact/prefix page names come first.
        // With only a filter chip (due:, class:), leave the pages out of the way.
        const pagesAllowed = typeChip === 'page' || (!typeChip && (!!q || !chips.length));
        if (pagesAllowed) {
          const pages = orderedViews().filter(v => searchPageOn(v.id) && (!q || normKey(`${v.label} ${v.id}`).includes(q)))
            .sort((a, b) => (normKey(a.label).startsWith(q) ? 0 : 1) - (normKey(b.label).startsWith(q) ? 0 : 1)).slice(0, typeChip === 'page' ? 12 : 5);
          for (const v of pages) entries.push({
            group: 'Pages', title: v.label, meta: settings.nav.hidden.includes(v.id) ? 'Hidden page' : 'Page', icon: v.icon,
            run: () => show(v.id, true),
          });
          if (typeof TOOLS !== 'undefined' && searchPageOn('tools')) entries.push(...TOOLS.searchEntries(q, show));
        }
        let pending = false;
        if (!typeChip || !['page', 'command'].includes(typeChip)) {
          const found = contentSearchEntries(raw, tokens, { limit: 4, onUpdate: updateSearch, chips });
          entries.push(...found.entries);
          pending = found.pending;
        }
        searchMatches = entries;
        searchActive = Math.min(searchActive, Math.max(0, searchMatches.length - 1));
        const onMore = (tokens.length || chips.length) && raw.length >= 2 ? () => { if (host?.isConnected && search.value.trim()) updateSearch(false); } : null;
        renderSearchList(searchBody, entries, {
          variant: 'bar', tokens, pending, chips,
          emptyText: pending ? 'Searching Compass…' : (typeChip === 'command' ? 'Commands are in the command palette (Ctrl K).' : 'No matching pages or content.'),
          onChoose: chooseSearch,
          onHover: (entry, i) => { if (searchActive !== i) { searchActive = i; syncSearchActive(); } },
          onMore,
          onRemoveChip: chip => { search.value = searchRemoveChipText(search.value, chip); updateSearch(true); search.focus(); },
        });
        searchResults.hidden = false;
        syncSearchActive();
      };
      search.addEventListener('input', () => updateSearch(true));
      search.addEventListener('focus', () => updateSearch(true));
      searchWrap.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        search.value = '';
        searchMatches = [];
        searchActive = 0;
        closeSearch();
        search.focus();
      });
      search.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          if (!searchMatches.length) return;
          e.preventDefault();
          searchActive = (searchActive + (e.key === 'ArrowDown' ? 1 : -1) + searchMatches.length) % searchMatches.length;
          syncSearchActive();
        } else if (e.key === 'Enter' && searchMatches.length) {
          e.preventDefault();
          chooseSearch(searchMatches[searchActive] ?? searchMatches[0]);
        }
      });

      // Current or next lesson today, shown in the app bar. Click it to open the lesson window.
      const nextClassBtn = el('button', 'next-class');
      nextClassBtn.type = 'button';
      nextClassBtn.hidden = true;
      const nextClassIcon = el('span', 'next-class-ico');
      nextClassIcon.append(iconNode('clock'));
      const nextClassText = el('span', 'next-class-text');
      const nextClassMain = el('strong', 'next-class-main');
      const nextClassMeta = el('span', 'next-class-meta');
      nextClassText.append(nextClassMain, nextClassMeta);
      nextClassBtn.append(nextClassIcon, nextClassText);
      let nextClassItem = null, nextClassTimer = 0, nextClassSeq = 0;
      const nextClassUpdate = async () => {
        const seq = ++nextClassSeq;
        try {
          const today = startOfDay(new Date());
          const raw = await getEvents(today, today);
          if (seq !== nextClassSeq || !host?.isConnected) return;
          const now = new Date();
          const items = asList(raw).map(normalise)
            .filter(i => !i.hidden && !i.cancelled && !i.allDay && !i.customId && !isNaN(i.start) && i.finish > now)
            .sort((a, b) => a.start - b.start);
          const current = items.find(i => i.start <= now && i.finish > now);
          const upcoming = items.find(i => i.start > now);
          const item = current || upcoming || null;
          nextClassItem = item;
          if (!item) { nextClassBtn.hidden = true; return; }
          const name = item.subject || item.code || 'Lesson';
          const room = item.room ? ` · ${item.room}` : '';
          if (current) {
            nextClassMain.textContent = `Now: ${name}`;
            nextClassMeta.textContent = `Until ${hm(item.finish)}${room}`;
          } else {
            const mins = Math.max(0, Math.round((item.start - now) / 60000));
            const when = mins < 1 ? 'Starting now' : mins < 60 ? `In ${mins} min` : `In ${Math.floor(mins / 60)} h${mins % 60 ? ` ${mins % 60} min` : ''}`;
            nextClassMain.textContent = `Next: ${name}`;
            nextClassMeta.textContent = `${when}${room}`;
          }
          const full = `${name}, ${hm(item.start)} – ${hm(item.finish)}${item.room ? `, ${item.room}` : ''}`;
          nextClassBtn.title = `${full}. Click to open the lesson.`;
          nextClassBtn.hidden = false;
        } catch {
          if (seq === nextClassSeq) nextClassBtn.hidden = true;
        }
      };
      nextClassBtn.onclick = () => { if (nextClassItem && nextClassBtn.isConnected) openLesson(nextClassItem, nextClassBtn); };
      const onNextClassVisible = () => { if (!document.hidden) nextClassUpdate(); };
      document.addEventListener('visibilitychange', onNextClassVisible);
      nextClassTimer = setInterval(nextClassUpdate, 30000);
      refreshNextClass = nextClassUpdate;
      nextClassUpdate();

      const appActions = el('div', 'app-actions');
      const notifyWrap = el('div', 'notify-wrap');
      const bellBtn = el('button', 'btn small app-icon-btn bell-btn');
      bellBtn.type = 'button';
      bellBtn.title = 'Notifications';
      bellBtn.setAttribute('aria-label', 'Notifications');
      bellBtn.setAttribute('aria-expanded', 'false');
      bellBtn.append(iconNode('bell'));
      const badge = el('span', 'bell-badge');
      badge.hidden = true;
      bellBtn.append(badge);
      notifyWrap.append(bellBtn);

      let notifyDropdown = null, notifyOutside = null, notifyOutsideTimer = 0;
      const closeNotifications = (restoreFocus = false) => {
        clearTimeout(notifyOutsideTimer);
        notifyOutsideTimer = 0;
        if (notifyOutside) document.removeEventListener('click', notifyOutside);
        notifyOutside = null;
        notifyDropdown?.remove();
        notifyDropdown = null;
        bellBtn.setAttribute('aria-expanded', 'false');
        if (restoreFocus && state.enabled && bellBtn.isConnected) bellBtn.focus();
      };
      bellBtn.onclick = (e) => {
        e.stopPropagation();
        if (notifyDropdown) { closeNotifications(); return; }
        closePalette?.(); closeProfile?.(); moreMenuClose();
        bellBtn.setAttribute('aria-expanded', 'true');
        notifyDropdown = el('div', 'notify-dropdown guard');
        notifyDropdown.setAttribute('role', 'dialog');
        notifyDropdown.setAttribute('aria-label', 'Notifications');
        notifyDropdown.tabIndex = -1;
        notifyDropdown.addEventListener('keydown', e => {
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeNotifications(true); return; }
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
          const items = [...notifyDropdown.querySelectorAll('button:not([disabled])')];
          if (!items.length) return;
          const at = items.indexOf(root.activeElement);
          let next = at;
          if (e.key === 'Home') next = 0;
          else if (e.key === 'End') next = items.length - 1;
          else next = (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
          e.preventDefault();
          items[next]?.focus();
        });
        const notifyHeader = el('div', 'notify-header');
        notifyHeader.append(el('h4', '', 'Notifications'));
        const markAllBtn = el('button', 'btn small notify-mark-all', 'Mark all read');
        markAllBtn.type = 'button';
        markAllBtn.onclick = () => { markAllNotificationsRead(); closeNotifications(true); };
        notifyHeader.append(markAllBtn);
        notifyDropdown.append(notifyHeader);
        const list = el('div', 'notify-list');
        notifyDropdown.append(list);
        (async () => {
          try {
            const saved = await browser.storage.local.get('notifications');
            const items = saved.notifications?.items?.slice(0, 10) || [];
            list.replaceChildren(...(items.length
              ? items.map(i => {
                const row = el('button', `notify-item${i.read ? '' : ' unread'}`);
                row.type = 'button';
                row.append(el('div', 'notify-title', i.title), el('div', 'notify-meta', i.body || ''));
                row.onclick = () => {
                  const item = notifyState.items.find(n => n.id === i.id) ?? i;
                  closeNotifications();
                  if (!openNotification(item)) show('notifications');
                };
                return row;
              })
              : [el('div', 'notify-empty', 'No notifications.')]));
          } catch { list.replaceChildren(el('div', 'notify-empty', 'No notifications.')); }
        })();
        notifyOutside = ev => {
          const path = ev.composedPath?.() ?? [];        // shadow DOM: ev.target is the host, not the dropdown
          if (!path.includes(notifyWrap)) closeNotifications();
        };
        notifyOutsideTimer = setTimeout(() => {
          notifyOutsideTimer = 0;
          if (notifyOutside) document.addEventListener('click', notifyOutside);
        }, 10);
        notifyWrap.append(notifyDropdown);
        notifyDropdown.focus();
      };

      const appToggle = el('button', 'btn small app-toggle', 'Show original');
      appToggle.type = 'button';
      appToggle.onclick = () => setActive(false);
      const profileWrap = el('div', 'profile-wrap');
      const profileBtn = el('button', 'app-icon-btn profile-btn');
      profileBtn.type = 'button';
      profileBtn.title = 'Profile and view options';
      profileBtn.setAttribute('aria-label', 'Profile and view options');
      profileBtn.setAttribute('aria-haspopup', 'menu');
      profileBtn.setAttribute('aria-expanded', 'false');
      profileBtn.append(iconNode('user'));
      profileWrap.append(profileBtn);

      const customiseBtn = el('button', 'app-icon-btn customise-btn');
      customiseBtn.type = 'button';
      customiseBtn.title = 'Customise Complus';
      customiseBtn.setAttribute('aria-label', 'Customise Complus');
      customiseBtn.append(iconNode('settings'));

      // School favourites: a hover/click dropdown of the school's star links, in the top bar between search and notifications.
      const favWrap = el('div', 'fav-wrap');
      const favBtn = el('button', 'btn small app-icon-btn fav-btn');
      favBtn.type = 'button';
      favBtn.title = 'School favourites';
      favBtn.setAttribute('aria-label', 'School favourites');
      favBtn.setAttribute('aria-expanded', 'false');
      favBtn.append(iconNode('star'));
      favWrap.append(favBtn);
      let favDropdown = null, favOutside = null, favOutsideTimer = 0;
      const closeFavourites = (restoreFocus = false) => {
        clearTimeout(favOutsideTimer);
        favOutsideTimer = 0;
        if (favOutside) document.removeEventListener('click', favOutside);
        favOutside = null;
        const closing = favDropdown;
        closing?.classList.remove('open');
        // let the fade-out finish before removing the node
        if (closing) setTimeout(() => closing.remove(), 180);
        favDropdown = null;
        favBtn.setAttribute('aria-expanded', 'false');
        if (restoreFocus && state.enabled && favBtn.isConnected) favBtn.focus();
      };
      const openFavourites = () => {
        if (favDropdown) { closeFavourites(true); return; }
        closeNotifications(); closePalette?.(); closeProfile?.(); moreMenuClose();
        favBtn.setAttribute('aria-expanded', 'true');
        favDropdown = el('div', 'fav-dropdown');
        favDropdown.setAttribute('role', 'menu');
        favDropdown.setAttribute('aria-label', 'School favourites');
        favDropdown.tabIndex = -1;
        favDropdown.addEventListener('keydown', e => {
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeFavourites(true); return; }
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
          const items = [...favDropdown.querySelectorAll('[role="menuitem"]')];
          if (!items.length) return;
          const at = items.indexOf(root.activeElement);
          let next = at;
          if (e.key === 'Home') next = 0;
          else if (e.key === 'End') next = items.length - 1;
          else next = (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
          e.preventDefault();
          items[next]?.focus();
        });
        const loading = el('p', 'fav-status', 'Loading favourites…');
        favDropdown.append(loading);
        favWrap.append(favDropdown);
        // layout once so the absolute position is correct, then reveal
        void favDropdown.offsetHeight;
        favDropdown.classList.add('open');
        favDropdown.focus();
        (async () => {
          try {
            const links = await getSchoolFavourites();
            favDropdown.replaceChildren(...(links.length
              ? links.map(f => {
                const b = el('a', 'fav-item');
                b.href = safeResourceUrl(f.url) || '#';
                b.target = '_blank'; b.rel = 'noopener noreferrer';
                b.setAttribute('role', 'menuitem');
                b.append(el('span', 'fav-item-title', f.title));
                if (!safeResourceUrl(f.url)) b.style.color = 'var(--muted)';
                return b;
              })
              : [el('div', 'fav-empty', 'No school favourites.')]));
          } catch { favDropdown.replaceChildren(el('div', 'fav-empty', 'Could not load favourites.')); }
        })();
        favOutside = ev => {
          const path = ev.composedPath?.() ?? [];
          if (!path.includes(favWrap)) closeFavourites();
        };
        favOutsideTimer = setTimeout(() => {
          favOutsideTimer = 0;
          if (favOutside) document.addEventListener('click', favOutside);
        }, 10);
      };
      favBtn.onclick = (e) => { e.stopPropagation(); openFavourites(); };
      appActions.append(favWrap, notifyWrap, customiseBtn, profileWrap, appToggle);

      const updateNotifications = async () => {
        await loadNotify();
        if (!host?.isConnected) return;
        const n = unreadCount();
        badge.textContent = n > 99 ? '99+' : String(n);
        badge.hidden = n === 0;
        bellBtn.classList.toggle('has-new', n > 0);
      };
      notifyBus.add(updateNotifications);
      updateNotifications();

      openCustomise = () => {
        if (closeCustomise) { closeCustomise(); return; }
        closePalette?.(); closeProfile?.(); closeNotifications();
        const ctl = openBcCustomise(root, { views: VIEWS, show, onHomeLayout: () => { homeUi.editing = true; show('home'); } });
        customiseBtn.setAttribute('aria-expanded', 'true');
        closeCustomise = () => { closeCustomise = null; ctl.close(); };
        const observer = new MutationObserver(() => {
          if (!ctl.overlay.isConnected) {
            observer.disconnect();
            closeCustomise = null;
            customiseBtn.setAttribute('aria-expanded', 'false');
            // the settings inside the drawer own a timeout and a palette hook: let them go
            ctl.dispose?.();
          }
        });
        observer.observe(root, { childList: true, subtree: true });
      };
      const openPalette = () => {
        if (closePalette) { closePalette(); return; }
        closeNotifications(); closeProfile?.(); moreMenuClose();
        const ctl = openBcPalette(root, {
          views: VIEWS, show, setActive, customise: openCustomise,
          apply: () => { applyAll(); settings.onViewChange?.(); saveSettings(); },
          focusSearch: () => { closeSearch(); search.focus(); search.select?.(); },
        });
        closePalette = () => { ctl.close(); closePalette = null; };
        const observer = new MutationObserver(() => {
          if (!ctl.overlay.isConnected) { observer.disconnect(); closePalette = null; }
        });
        observer.observe(root, { childList: true, subtree: true });
      };
      runNavQuick = act => {
        sfx('nav');
        if (act.id === 'search') { openPalette(); return; }
        if (act.id === 'customise') { openCustomise?.(); return; }
        if (act.id === 'original') { setActive(false); return; }
        show(act.id, true);
      };
      const openProfile = () => {
        if (closeProfile) { closeProfile(); profileBtn.focus(); return; }
        closeNotifications(); moreMenuClose(); closePalette?.();
        const menu = el('div', 'profile-popover guard');
        menu.setAttribute('role', 'menu');
        menu.setAttribute('aria-label', 'Profile and view options');
        const identity = el('div', 'profile-identity');
        const avatar = el('span', 'profile-avatar'); avatar.append(iconNode('user'));
        const names = el('span', 'profile-names');
        names.append(el('strong', '', 'Your Compass'), el('span', '', location.hostname));
        identity.append(avatar, names);
        const action = (label, icon, fn) => {
          const b = el('button', 'profile-menu-item');
          b.type = 'button'; b.setAttribute('role', 'menuitem');
          b.append(iconNode(icon), el('span', '', label));
          b.onclick = () => { closeProfile?.(); fn(); };
          return b;
        };
        menu.append(identity,
          action('Customise Complus', 'settings', openCustomise),
          action('Show original Compass', 'compass', () => setActive(false)),
          // "true" so it still opens when the page is hidden from the sidebar (like More and the palette do)
          action("What's new", 'whatsnew', () => show('changelog', true)));
        profileWrap.append(menu);
        profileBtn.setAttribute('aria-expanded', 'true');
        // The person's own details: their name, code and year level.
        resolveUserId()
          .then(id => (id ? getUserDetails(id) : null))
          .then(raw => {
            if (!raw || !menu.isConnected) return;
            const u = normaliseUserDetails(raw, raw.userId);
            if (!u) return;
            const bits = [u.code, u.yearLevel ? `Year ${u.yearLevel}` : '', u.formGroup].filter(Boolean);
            names.replaceChildren(
              el('strong', '', u.preferred || u.name || 'Your Compass'),
              el('span', '', bits.join(' · ') || location.hostname));
            // the house, as its own pill with its colour, when Compass knows it
            if (u.house) {
              const pill = el('span', 'profile-house');
              const dot = el('i', 'house-dot');
              dot.style.background = u.houseColour || houseColourFor(u.house);
              pill.append(dot, document.createTextNode(u.house));
              names.append(pill);
            }
            const url = photoFor(u.id) || u.photo;
            if (url) {
              const img = document.createElement('img');
              img.src = url;
              img.alt = '';
              avatar.replaceChildren(img);
            }
          })
          .catch(() => {});
        const onDoc = e => { if (!e.composedPath().includes(profileWrap)) closeProfile?.(); };
        const onKey = e => {
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeProfile?.(); profileBtn.focus(); return; }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            const items = [...menu.querySelectorAll('button')], at = items.indexOf(root.activeElement);
            const next = items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length];
            if (next) { e.preventDefault(); next.focus(); }
          }
        };
        document.addEventListener('click', onDoc, true);
        menu.addEventListener('keydown', onKey);
        closeProfile = () => {
          menu.remove(); document.removeEventListener('click', onDoc, true);
          profileBtn.setAttribute('aria-expanded', 'false'); closeProfile = null;
        };
        menu.querySelector('button')?.focus();
      };
      profileBtn.onclick = openProfile;
      customiseBtn.onclick = openCustomise;
      const onGlobalKey = e => {
        if (!state.enabled || e.altKey) return;
        const key = e.key.toLowerCase();
        if (key === 'k' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); openPalette(); return; }
        if (e.key === 'Escape') {
          const notifyOpen = !!notifyDropdown;
          const favOpen = !!favDropdown;
          const profileOpen = !!closeProfile;
          const moreOpen = moreMenu.classList.contains('open');
          const openStudio = (ui?.studioMenus ?? []).find(m => m.panel.classList.contains('open'));
          const hadOpen = notifyOpen || favOpen || profileOpen || moreOpen || !!openStudio;
          closeNotifications(); closeFavourites(); closeProfile?.(); moreMenuClose(); closeStudioMenus();
          if (notifyOpen) bellBtn.focus();
          else if (favOpen) favBtn.focus();
          else if (profileOpen) profileBtn.focus();
          else if (moreOpen) ui?.moreBtn?.focus();
          else if (openStudio) openStudio.btn?.focus();
          // Escape with nothing open: disable the extension so the user can always recover
          if (!hadOpen) { e.preventDefault(); try { setActive(false); } catch {} }
          return;
        }
        const target = e.composedPath?.()[0] ?? e.target;
        const editing = /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName || '') || target?.isContentEditable;
        if (key === '/' && !editing && !e.metaKey && !e.ctrlKey) { e.preventDefault(); openPalette(); }
      };
      document.addEventListener('keydown', onGlobalKey);
      setNotifyViewHooks?.(show, root);
      // Open after the click that chose the notification has finished, so the outside-click handler
      // does not immediately close the dropdown again.
      if (notifyViewHooks) notifyViewHooks.openSearch = q => { setTimeout(() => { if (host?.isConnected) applySearchTerm(String(q ?? '')); }, 0); };
      const notifyCleanup = initNotifyWatcher({ isEnabled: () => state.enabled });
      shellCleanup = () => {
        setNotifyViewHooks?.(null, null);
        notifyCleanup?.();
        notifyBus.delete(updateNotifications);
        clearInterval(nextClassTimer);
        if (refreshNextClass === nextClassUpdate) refreshNextClass = null;
        document.removeEventListener('visibilitychange', onNextClassVisible);
        document.removeEventListener('keydown', onGlobalKey);
        closePalette?.(); closeProfile?.(); closeNotifications();
        closeSearch(); moreMenuClose();
        document.removeEventListener('click', onMoreOutside);
        document.removeEventListener('click', onSearchOutside);
        document.removeEventListener('click', onStudioOutside);
        window.removeEventListener('resize', onWindowResize);
        // the effects and the refraction canvas outlive the shell unless they are told to stop
        fxCleanup?.();
        fxCleanup = null;
        refractCtl?.dispose();
        refractCtl = null;
      };

      appbar.append(brand, studioGroups, appbarTitle, searchWrap, nextClassBtn, appActions);

      const title = el('h1');
      const sub = el('span', 'sub');
      const pageHeading = el('div', 'page-heading');
      pageHeading.append(title, sub);
      const pageActions = el('div', 'page-actions');
      // Keep "top" as a compatibility alias for existing user CSS; page-head is the frame-level name.
      const pageHead = el('header', 'top page-head');
      pageHead.append(pageHeading, pageActions);

      const pageBody = el('div', 'page-body');
      const sessionSlot = el('div', 'session-slot');           // the signed-out notice lives here
      const page = el('div', 'page');
      page.append(sessionSlot, pageHead, pageBody);
      const main = el('main', 'main');
      main.append(page);
      const body = el('div', 'body');
      body.append(main);

      const bgEl = el('div', 'bg');
      const orbs = el('div', 'bg-orbs');
      orbs.append(el('i'), el('i'), el('i'));              // floating glow shapes (Liquid glass option)
      bgEl.append(el('div', 'bg-img'), orbs, el('div', 'bg-dim'));
      bgEl.hidden = true;

      const navResize = el('div', 'nav-resize');
      navResize.setAttribute('role', 'separator');
      navResize.setAttribute('aria-orientation', 'vertical');
      navResize.setAttribute('aria-label', 'Resize sidebar');
      navResize.setAttribute('aria-valuemin', String(SETTING_LIMITS.navWidth[0]));
      navResize.setAttribute('aria-valuemax', String(SETTING_LIMITS.navWidth[1]));
      navResize.title = 'Drag to resize the sidebar';
      navResize.tabIndex = 0;

      const shellEl = el('div', 'shell');
      shellEl.append(appbar, nav, navResize, body);
      shellEl.hidden = true;

      fab = el('button', 'fab', 'Custom view');
      fab.onclick = () => setActive(!state.enabled);

      moreMenuClose = () => {
        ui?.moreMenu?.classList.remove('open', 'up');
        ui?.moreBtn?.classList.remove('active');
        ui?.moreBtn?.setAttribute('aria-expanded', 'false');
      };
      // Shadow DOM: the event target is retargeted to the host element, so closest() never finds the button.
      // Use the composed path instead. This also closes on "click", not "pointerdown": a pointerdown close
      // collapses the panel before the item's click lands, which made the hidden pages unclickable.
      function onMoreOutside(e) {
        if (!ui?.moreMenu?.classList.contains('open')) return;
        const path = e.composedPath?.() ?? [];
        if (path.includes(ui.moreMenu) || path.includes(ui.moreBtn)) return;
        moreMenuClose();
      }
      document.addEventListener('click', onMoreOutside);
      function onSearchOutside(e) {
        if ((!searchResults.hidden || filterPanel.isOpen()) && !(e.composedPath?.() ?? []).includes(searchWrap)) closeSearch();
      }
      document.addEventListener('click', onSearchOutside);
      function onStudioOutside(e) {
        const path = e.composedPath?.() ?? [];
        if (!path.includes(studioGroups)) closeStudioMenus();
      }
      document.addEventListener('click', onStudioOutside);
      function onWindowResize() { if (ui?.moreMenu?.classList.contains('open')) moreMenuPlace(); }
      window.addEventListener('resize', onWindowResize);
      shellEl.addEventListener('transitionend', e => {
        if (e.propertyName === 'grid-template-columns' && !shellEl.classList.contains('resizing')) placeNavPill(ui?.nav);
      });
      ui = {
        shell: shellEl, bg: bgEl, appbar, nav, navResize, title, sub, main, page, pageHead, pageBody, pageActions,
        appToggle, search, navButtons, navToggle, navGroups, moreBtn, moreMenu, moreMenuIn, studioMenus,
        sessionSlot, appbarTitle, pageHeading, navQuick, pinnedGroup,
      };
      // Drag the sidebar's right edge to resize it. The width is saved in nav.width (CSS px, so
      // the UI scale is divided out of the pointer movement), clamped to SETTING_LIMITS.navWidth.
      let navResizeDrag = null;
      const setNavWidth = (w, commit) => {
        const [minW, maxW] = SETTING_LIMITS.navWidth;
        const width = Math.max(minW, Math.min(maxW, Math.round(w)));
        settings.nav.width = width;
        ui.shell.style.setProperty('--rail-w', width + 'px');
        ui.navResize.setAttribute('aria-valuenow', String(width));
        placeNavPill(ui.nav);
        if (ui.moreMenu?.classList.contains('open')) moreMenuPlace();
        if (commit) {
          saveSettings();
          // keyboard/double-click resizes animate the grid column, so keep the pill's width in step
          const end = performance.now() + 360;
          const step = () => { if (performance.now() < end) { placeNavPill(ui.nav); requestAnimationFrame(step); } };
          requestAnimationFrame(step);
        }
      };
      navResize.addEventListener('pointerdown', e => {
        if (e.button !== 0 || ui.shell.classList.contains('nav-collapsed') || !navResize.getClientRects().length) return;
        e.preventDefault();
        const z = parseFloat(getComputedStyle(ui.shell).getPropertyValue('--z')) || 1;
        navResizeDrag = { id: e.pointerId, x: e.clientX, w: settings.nav.width, z };
        ui.shell.classList.add('resizing');
        try { navResize.setPointerCapture(e.pointerId); } catch (err) {}
      });
      window.addEventListener('pointermove', e => {
        if (!navResizeDrag || e.pointerId !== navResizeDrag.id) return;
        setNavWidth(navResizeDrag.w + (e.clientX - navResizeDrag.x) / navResizeDrag.z, false);
      });
      const endNavResize = e => {
        if (!navResizeDrag || (e && e.pointerId !== undefined && e.pointerId !== navResizeDrag.id)) return;
        navResizeDrag = null;
        ui.shell.classList.remove('resizing');
        saveSettings();
        placeNavPill(ui.nav);
      };
      window.addEventListener('pointerup', endNavResize);
      window.addEventListener('pointercancel', endNavResize);
      navResize.addEventListener('keydown', e => {
        const step = e.key === 'ArrowLeft' ? -16 : e.key === 'ArrowRight' ? 16 : 0;
        if (!step || ui.shell.classList.contains('nav-collapsed')) return;
        e.preventDefault();
        setNavWidth(settings.nav.width + step, true);
      });
      navResize.addEventListener('dblclick', () => setNavWidth(SETTINGS_DEFAULT.nav.width, true));
      root.append(style, bgEl, shellEl, fab, moreMenu);   // the dropdown lives outside the scaled .shell, so nothing clips it
      document.documentElement.append(host);   // outside <body>, so body can be made inert
      applyAll();
      lastViewKey = viewSettingsKey();
      fxCleanup = initFx(root, main);
      // Compass redirects a page with no session to its sign-in page: say so straight away.
      if (/\/login(?:\.aspx)?(?:[/?#]|$)/i.test(location.pathname + location.search)) {
        markSignedOut('Compass sent you to its sign-in page.');
      }
      mountSessionBanner(ui.sessionSlot, { onSwitch: () => setActive(false) });
      refractCtl = initRefraction(root, main);
      refractPoke = ms => refractCtl?.live?.(ms);

      // B9: shrink the title / hide the date once the page is scrolled (the app bar stays put)
      let scrolled = false;
      main.addEventListener('scroll', () => {
        const s = main.scrollTop > 36;
        if (s !== scrolled) { scrolled = s; pageHead.classList.toggle('scrolled', s); }
      }, { passive: true });

      applied = false;
      try { setActive(state.enabled); } catch (err) { console.error('[Complus] setActive failed', err); }
    } catch (err) {
      // A failed mount used to leave an unhandled rejection: the extension simply never appeared,
      // with nothing on the page to say why. Say it instead, and tidy up so a later mount can retry.
      console.error('[Complus] mount failed', err);
      try { host?.remove(); } catch {}
      host = null; ui = null; fab = null;
      showMountError(err);
    } finally {
      mounting = false;
    }
  }

  // ---- re-render when nicknames/colours change (this tab or another) ----
  let rr;
  const rerender = () => {
    clearTimeout(rr);
    // the Settings page edits these values itself; rebuilding it would steal focus while you type
    rr = setTimeout(() => { if (state.enabled && ui && state.view !== 'settings') show(state.view, true); }, 0);
  };
  custom.onChange = rerender;
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.custom) {
      applyCustom(changes.custom.newValue);
      rerender();
    }
    if (changes.settings && !isOwnSettingsWrite(changes.settings.newValue)) {   // changed in another tab
      const wasDemo = !!settings.advanced?.demo;
      replaceSettings(changes.settings.newValue);
      const isDemo = !!settings.advanced?.demo;
      if (wasDemo !== isDemo) {
        try { if (isDemo) enableDemoMode(); else disableDemoMode(); } catch (err) { console.warn('[Complus] demo mode failed to change', err); }
        try { if (typeof clearApiCaches === 'function') clearApiCaches(); } catch { /* ignore */ }
        try { if (typeof searchSourceCache !== 'undefined') searchSourceCache.clear(); } catch { /* ignore */ }
        try { if (typeof svcCache !== 'undefined') svcCache.clear(); } catch { /* ignore */ }
        try { if (typeof chronicleCache !== 'undefined') { chronicleCache = null; chronicleCacheAt = 0; } } catch { /* ignore */ }
      }
      applyAll();
      refreshNextClass?.();
      rerender();
    }
    if (changes.bgImage) {
      const v = changes.bgImage.newValue;
      bgState.image = typeof v === 'string' && BG_OK.test(v) ? v : '';
      if (host) { applyBackground(host.shadowRoot); refractCtl?.update(); }
    }
  });

  // Compass re-renders a lot: re-mount if our host disappears
  let t;
  const ensure = () => { clearTimeout(t); t = setTimeout(() => { mount().catch(err => console.error('[Complus] mount failed', err)); }, 200); };
  new MutationObserver(ensure).observe(document.body, { childList: true, subtree: true });
  addEventListener('popstate', ensure);
  addEventListener('hashchange', ensure);
  mount().catch(err => console.error('[Complus] mount failed', err));
})();
