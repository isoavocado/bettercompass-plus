// App shell: full-page overlay that replaces the Compass UI, plus nav and view routing.
(() => {
  // compass.education's own public pages (marketing, help, status) are not a school's Compass: leave them alone
  if (/^(?:www|support|help|docs|status|blog|community)\.compass\.education$/i.test(location.hostname) || location.hostname === 'compass.education') return;
  const HOST_ID = 'cct-tt-host';
  const state = { enabled: false, view: 'home' };
  let host, ui, fab, refractCtl = null;
  let moreMenuClose = () => {};
  let dispose = null, mounting = false, applied = false, prevOverflow = '';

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
    { id: 'events',  icon: 'events',    label: 'Events',         render: renderEvents },
    { id: 'reports', icon: 'reports',   label: 'Reports',        render: renderReports },
    { id: 'notifications', icon: 'bell', label: 'Notifications', render: renderNotifications },
    { id: 'staff',   icon: 'staff',     label: 'Staff',          render: renderStaff },
    { id: 'rooms',   icon: 'rooms',     label: 'Locations',      render: renderRooms },
    { id: 'classes', icon: 'classes',   label: 'Classes',        render: renderClasses },
    { id: 'attendance', icon: 'attendance', label: 'Attendance', render: renderAttendance },
    { id: 'changelog', icon: 'whatsnew', label: "What's new",    render: renderChangelog },
    { id: 'settings', icon: 'settings', label: 'Settings',       render: renderSettings },
  ];

  // ---- persisted UI state ----
  async function loadState() {
    const { prefs } = await browser.storage.local.get('prefs');
    Object.assign(state, prefs ?? {});
  }
  const saveState = () =>
    browser.storage.local.set({ prefs: { enabled: state.enabled, view: state.view } });

  // ---- routing ----
  function show(id, allowHidden = false) {
    let view = VIEWS.find(v => v.id === id) ?? VIEWS[0];
    if (!allowHidden && settings.nav.hidden.includes(view.id)) view = VIEWS[0];   // hidden pages fall back to Home (unless opened via More)
    state.view = view.id;
    saveState();
    dispose?.();
    dispose = null;

    for (const b of ui.navButtons) b.classList.toggle('active', b.dataset.id === view.id);
    moreMenuClose();                            // opening any page collapses the More expansion
    ui.title.textContent = '';
    ui.title.append(iconNode(view.icon), document.createTextNode(' ' + view.label));
    ui.sub.textContent = new Date().toLocaleDateString(undefined,
      { weekday: 'long', day: 'numeric', month: 'long' });
    ui.main.replaceChildren();
    try {
      dispose = view.render(ui.main, { show, views: VIEWS }) ?? null;
      fxEnter(ui.main);
      placeNavPill(ui.nav);
    } catch (err) {
      console.error('[Compass Timetable]', err);
      sfx('error');
      ui.main.replaceChildren(el('p', 'status', `This page failed to render (${err.message}).`));
    }
  }

  // ---- toggle: cover the page, make it inert, keep ExtJS untouched underneath ----
  function setActive(on) {
    state.enabled = on;
    saveState();

    host.style.cssText = on
      ? 'display:block;position:fixed;inset:0;z-index:2147483646'
      : 'display:block';
    applyAll();                                   // cssText above wipes the theme variables set on the host
    ui.shell.hidden = !on;
    ui.bg.hidden = !on;
    fab.textContent = on ? 'Show original' : 'Custom view';

    if (on && !applied) prevOverflow = document.documentElement.style.overflow;
    document.body.inert = on;
    document.documentElement.style.overflow = on ? 'hidden' : prevOverflow;
    applied = on;

    if (on) show(state.view);
    else { dispose?.(); dispose = null; closeLessonWindow?.(); }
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

  // ---- settings -> theme variables, background layer, sidebar ----
  function applyAll() {
    if (!host || !ui) return;
    applySettingsToHost(host);
    applyBackground(host.shadowRoot);
    updateEdgeFade(ui.main);
    const hiddenIds = settings.nav.hidden;
    for (const b of ui.navButtons) b.hidden = hiddenIds.includes(b.dataset.id);
    // rebuild the More expansion from the hidden views
    if (ui.moreMenu) {
      ui.moreMenuIn.replaceChildren();
      let i = 0;
      for (const v of VIEWS) {
        if (!hiddenIds.includes(v.id)) continue;
        const b = el('button', 'nav-item nav-more-item');
        b.append(iconNode(v.icon), el('span', 'lbl', v.label));
        b.dataset.id = v.id;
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
    const c = settings.nav.collapsed;
    ui.shell.classList.toggle('nav-collapsed', c);
    ui.navToggle.querySelector('.ico').textContent = c ? '»' : '«';
    ui.navToggle.querySelector('.lbl').textContent = 'Collapse';
    ui.navToggle.title = c ? 'Expand sidebar' : 'Collapse sidebar';
    placeNavPill(ui.nav);
    refractCtl?.update();
  }
  settings.onChange = applyAll;

  // ---- mounting ----
  async function mount() {
    if (mounting || document.getElementById(HOST_ID)) return;
    mounting = true;
    try {
      dispose?.();
      dispose = null;
      await Promise.all([loadCustom(), loadState(), loadSettings(), loadBgImage(), loadArrange(), loadPhotos()]);

      host = document.createElement('div');
      host.id = HOST_ID;
      const root = host.attachShadow({ mode: 'open' });

      const style = document.createElement('style');
      try {
        style.textContent = await (await fetch(browser.runtime.getURL('content/timetable.css'))).text();
      } catch (e) { console.warn('[Compass Timetable] CSS failed to load', e); }

      const nav = el('aside', 'nav');
      nav.append(el('div', 'nav-pill'));
      const brand = el('div', 'brand');
      brand.append(iconNode('compass'), el('span', 'lbl', 'Compass'));
      nav.append(brand);
      const navButtons = VIEWS.map(v => {
        const b = el('button', 'nav-item');
        b.append(iconNode(v.icon), el('span', 'lbl', v.label));
        b.title = v.label;                                  // shown when the sidebar is collapsed to icons
        b.dataset.id = v.id;
        b.onclick = () => { sfx('nav'); show(v.id); };
        nav.append(b);
        return b;
      });
      // B10: hidden pages live behind a "More" item. Clicking More drops a vertical dropdown below the button:
      // the same pill-shaped nav buttons stacked in a straight column, like another navbar turned vertical.
      // The panel is a sibling of the scaled .shell (not inside the nav), so the nav's scroll can never clip it
      // and its position is plain viewport pixels — it can never land in the wrong corner.
      const moreMenu = el('div', 'nav-more');
      const moreMenuIn = el('div', 'nav-more-in');
      moreMenu.append(moreMenuIn);
      const moreBtn = el('button', 'nav-item nav-more-btn');
      moreBtn.append(iconNode('more'), el('span', 'lbl', 'More'));
      moreBtn.title = 'Pages hidden from the sidebar';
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
      const navToggle = el('button', 'nav-item nav-toggle');
      navToggle.append(el('span', 'ico'), el('span', 'lbl'));
      navToggle.onclick = () => { settings.nav.collapsed = !settings.nav.collapsed; settings.onChange?.(); saveSettings(); };
      nav.append(navToggle);

      const title = el('h1');
      const sub = el('span', 'sub');
      const top = el('header', 'top');
      top.append(title, sub);

      // Notifications bell button (top-right corner) with dropdown
      const bellBtn = el('button', 'btn small bell-btn');
      bellBtn.type = 'button';
      bellBtn.title = 'Notifications';
      bellBtn.append(iconNode('bell'));
      const badge = el('span', 'bell-badge');
      badge.hidden = true;
      bellBtn.append(badge);
      top.append(bellBtn);

      let notifyDropdown = null;
      bellBtn.onclick = (e) => {
        e.stopPropagation();
        if (notifyDropdown) { notifyDropdown.remove(); notifyDropdown = null; return; }
        notifyDropdown = el('div', 'notify-dropdown');
        notifyDropdown.append(el('div', 'notify-header', ''), el('h4', '', 'Notifications'));
        const list = el('div', 'notify-list');
        notifyDropdown.append(list);
        (async () => {
          try {
            const saved = await browser.storage.local.get('notifications');
            const items = saved.notifications?.items?.slice(0, 10) || [];
            list.replaceChildren(...(items.length
              ? items.map(i => el('div', 'notify-item', el('div', 'notify-title', i.title), el('div', 'notify-meta', i.body || '')))
              : [el('div', 'notify-empty', 'No notifications.')]));
          } catch { list.replaceChildren(el('div', 'notify-empty', 'No notifications.')); }
        })();
        const closeOnOutside = (ev) => {
          const path = ev.composedPath?.() ?? [];        // shadow DOM: ev.target is the host, not the dropdown
          if (!path.includes(notifyDropdown) && !path.includes(bellBtn)) {
            notifyDropdown.remove(); notifyDropdown = null;
            document.removeEventListener('click', closeOnOutside);
          }
        };
        setTimeout(() => document.addEventListener('click', closeOnOutside), 10);
        top.append(notifyDropdown);
      };

      const main = el('main', 'main');
      const content = el('div', 'content');
      content.append(top, main);

      const bgEl = el('div', 'bg');
      const orbs = el('div', 'bg-orbs');
      orbs.append(el('i'), el('i'), el('i'));              // floating glow shapes (Liquid glass option)
      bgEl.append(el('div', 'bg-img'), orbs, el('div', 'bg-dim'));
      bgEl.hidden = true;

      const shellEl = el('div', 'shell');
      shellEl.append(nav, content);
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
      document.addEventListener('click', e => {
        if (!ui?.moreMenu?.classList.contains('open')) return;
        const path = e.composedPath?.() ?? [];
        if (path.includes(ui.moreMenu) || path.includes(ui.moreBtn)) return;
        moreMenuClose();
      });
      window.addEventListener('resize', () => { if (ui?.moreMenu?.classList.contains('open')) moreMenuPlace(); });
      ui = { shell: shellEl, bg: bgEl, nav, title, sub, main, navButtons, navToggle, moreBtn, moreMenu, moreMenuIn };
      root.append(style, bgEl, shellEl, fab, moreMenu);   // the dropdown lives outside the scaled .shell, so nothing clips it
      document.documentElement.append(host);   // outside <body>, so body can be made inert
      applyAll();
      initFx(root, main);
      refractCtl = initRefraction(root, main);
      refractPoke = ms => refractCtl?.live?.(ms);

      // B9: shrink the title / hide the date once the page is scrolled (the toolbar row stays put)
      let scrolled = false;
      main.addEventListener('scroll', () => {
        const s = main.scrollTop > 36;
        if (s !== scrolled) { scrolled = s; top.classList.toggle('scrolled', s); }
      }, { passive: true });

      applied = false;
      setActive(state.enabled);
    } finally {
      mounting = false;
    }
  }

  // ---- re-render when nicknames/colours change (this tab or another) ----
  let rr;
  const rerender = () => {
    clearTimeout(rr);
    // the Settings page edits these values itself; rebuilding it would steal focus while you type
    rr = setTimeout(() => { if (state.enabled && ui && state.view !== 'settings') show(state.view); }, 0);
  };
  custom.onChange = rerender;
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.custom) {
      applyCustom(changes.custom.newValue);
      rerender();
    }
    if (changes.settings && !isOwnSettingsWrite(changes.settings.newValue)) {   // changed in another tab
      replaceSettings(changes.settings.newValue);
      applyAll();
      rerender();
    }
    if (changes.bgImage) {
      const v = changes.bgImage.newValue;
      bgState.image = typeof v === 'string' && BG_OK.test(v) ? v : '';
      if (host) applyBackground(host.shadowRoot);
    }
  });

  // Compass re-renders a lot: re-mount if our host disappears
  let t;
  const ensure = () => { clearTimeout(t); t = setTimeout(mount, 200); };
  new MutationObserver(ensure).observe(document.body, { childList: true, subtree: true });
  addEventListener('popstate', ensure);
  addEventListener('hashchange', ensure);
  mount();
})();
