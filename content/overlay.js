// Shared dialog surface for the command palette (modal) and Customise settings (side panel).
// Lives inside the existing shadow root and restores focus to the control that opened it.
let bcDialogSeq = 0;

// ---- small bottom toast: short feedback, with an optional Undo button ----
let undoToastNode = null, undoToastTimer = 0;
function showUndoToast(message, onUndo = null, { ms = 7000, undoLabel = 'Undo' } = {}) {
  const root = document.getElementById('cct-tt-host')?.shadowRoot;
  if (!root) return null;
  clearTimeout(undoToastTimer);
  undoToastNode?.remove();
  const toast = el('div', 'undo-toast');
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  const text = el('span', 'undo-toast-text', message);
  toast.append(text);
  const hide = () => {
    clearTimeout(undoToastTimer);
    undoToastTimer = 0;
    toast.remove();
    if (undoToastNode === toast) undoToastNode = null;
  };
  if (onUndo) {
    const undo = el('button', 'btn small undo-toast-btn', undoLabel);
    undo.type = 'button';
    undo.onclick = () => { hide(); onUndo(); };
    toast.append(undo);
  }
  const close = el('button', 'undo-toast-x');
  close.type = 'button';
  close.setAttribute('aria-label', 'Dismiss');
  close.title = 'Dismiss';
  close.append(iconNode('close'));
  close.onclick = hide;
  toast.append(close);
  root.append(toast);
  undoToastNode = toast;
  undoToastTimer = setTimeout(hide, ms);
  return { close: hide };
}

// Copy plain text, using the clipboard API first and a hidden text area as a fallback.
async function bcCopyText(text) {
  const value = String(text ?? '');
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(value); return true; }
  } catch { /* fall through to the old way */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0';
    const root = document.getElementById('cct-tt-host')?.shadowRoot;
    (root ?? document.body).append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}
function openBcDialog(root, { label, className = '', dialogClass = '', initialFocus = null, backdropClose = true, modal = true, panel = false, onEscape = null, onClose = null } = {}) {
  const previous = root.activeElement instanceof HTMLElement ? root.activeElement : null;
  const overlay = el('div', `bc-overlay ${className}`.trim());
  const dialog = el('section', `bc-dialog ${dialogClass}`.trim());
  const headingId = `bc-dialog-${++bcDialogSeq}`;
  dialog.id = headingId;
  dialog.tabIndex = -1;
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', String(modal));
  dialog.setAttribute('aria-label', label || 'Dialog');
  if (panel) root.host?.setAttribute('data-customise-open', '');
  overlay.append(dialog);
  root.append(overlay);
  // Modal dialogs inert the other shadow-root children (not the host: host.inert would also
  // disable this dialog). A side panel leaves the page usable and pushes it aside instead.
  const inerted = modal ? [...root.children].filter(n => n !== overlay).map(n => ({ node: n, inert: n.inert })) : [];
  for (const { node } of inerted) node.inert = true;

  let closed = false;
  const focusables = () => [...dialog.querySelectorAll('button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter(n => !n.hidden && n.getAttribute('aria-hidden') !== 'true');
  const keydown = e => {
    if (closed) return;
    if (e.key === 'Escape') {
      // A non-modal side panel only takes Escape when focus is inside it. Dialogs, windows,
      // search boxes, dropdowns and menus on the page handle their own Escape first.
      if (!modal && !dialog.contains(root.activeElement)) return;
      // stopImmediatePropagation: the page-level Escape handler is also on document
      // and would otherwise treat this as "nothing open" and disable the extension.
      e.stopImmediatePropagation();
      if (onEscape?.() === true) { e.preventDefault(); return; }
      e.preventDefault(); close(); return;
    }
    if (!modal || e.key !== 'Tab') return;
    const items = focusables();
    if (!items.length) { e.preventDefault(); dialog.focus(); return; }
    const active = root.activeElement;
    const first = items[0], last = items[items.length - 1];
    if (!dialog.contains(active)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && (active === first || active === dialog)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  };
  const backdrop = e => { if (modal && backdropClose && e.target === overlay) close(); };
  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', keydown, true);
    overlay.removeEventListener('pointerdown', backdrop);
    // play the closing animation before the overlay goes away, so it does not just vanish
    const anim = dialog.getAnimations?.().find(a => a.playState === 'running' && a.effect?.getTiming?.().duration > 0);
    const finish = () => {
      overlay.remove();
      if (panel) root.host?.removeAttribute('data-customise-open');
      for (const { node, inert } of inerted) node.inert = inert;
      onClose?.();
      if (previous?.isConnected) previous.focus();
    };
    if (anim) {
      overlay.classList.add('closing');
      dialog.classList.add('closing');
      anim.reverse?.();
      let done = false;
      const once = () => { if (done) return; done = true; finish(); };
      anim.addEventListener?.('finish', once, { once: true });
      setTimeout(once, 400);
    } else finish();
  }
  document.addEventListener('keydown', keydown, true);
  overlay.addEventListener('pointerdown', backdrop);
  (initialFocus ?? dialog).focus();
  return { overlay, dialog, close };
}

// Search pages, content and common preferences without leaving the current view.
function openBcPalette(root, { views = [], show, setActive, customise, apply, focusSearch } = {}) {
  const input = el('input', 'bc-palette-input');
  input.type = 'search';
  input.placeholder = 'Search pages, tasks, news, people…';
  input.autocomplete = 'off';
  input.setAttribute('aria-label', 'Command palette search');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'true');
  const list = el('div', 'bc-palette-results');
  list.setAttribute('role', 'listbox');
  list.id = `bc-palette-list-${++bcDialogSeq}`;
  input.setAttribute('aria-controls', list.id);
  const hint = el('div', 'bc-palette-hint', '↑↓ to move · Enter to choose · Esc to close');
  const ctl = openBcDialog(root, { label: 'Command palette', className: 'bc-palette-overlay', dialogClass: 'bc-palette' });
  const searchCtx = { root, show };
  const head = el('div', 'bc-palette-search');
  const filterBtn = el('button', 'bc-palette-filter');
  filterBtn.type = 'button';
  filterBtn.title = 'Search filters';
  filterBtn.setAttribute('aria-label', 'Search filters');
  filterBtn.setAttribute('aria-expanded', 'false');
  filterBtn.append(iconNode('filter'));
  head.append(iconNode('search'), input, filterBtn, el('kbd', '', navigator.platform?.includes('Mac') ? '⌘K' : 'Ctrl K'));
  ctl.dialog.append(head, list, hint);
  input.focus();
  for (const type of ['keydown', 'keyup', 'keypress']) input.addEventListener(type, e => e.stopPropagation());

  const ordered = [...views].sort((a, b) => {
    const ai = settings.nav.order.indexOf(a.id), bi = settings.nav.order.indexOf(b.id);
    return (ai < 0 ? views.length : ai) - (bi < 0 ? views.length : bi);
  });
  const commands = [
    ...ordered.map(v => ({ id: `page-${v.id}`, kind: 'page', pageId: v.id, group: 'Navigation', icon: v.icon, title: v.label,
      meta: settings.nav.hidden.includes(v.id) ? 'Hidden page' : 'Page', keywords: `${v.id} go open`,
      run: () => show?.(v.id, true) })),
    ...(typeof TOOLS !== 'undefined' && settings.search.commands ? TOOLS.paletteCommands(show) : []),
    ...[
      { id: 'health', group: 'Actions', icon: 'medical', title: 'Open Health check', meta: 'Page', keywords: 'network log diagnostics requests shapes', run: () => show?.('health', true) },
      { id: 'search-new', group: 'Actions', icon: 'search', title: 'New search', meta: 'Search', keywords: 'find app bar content query', run: () => focusSearch?.() },
      { id: 'sidebar', group: 'Actions', icon: 'window', title: 'Toggle sidebar', meta: settings.nav.collapsed ? 'Expand' : 'Collapse', keywords: 'collapse expand side bar nav icons', run: () => {
        settings.nav.collapsed = !settings.nav.collapsed; apply?.();
      } },
      { id: 'customise', group: 'Actions', icon: 'settings', title: 'Customise Complus', meta: 'Action', keywords: 'appearance widgets preferences', run: customise },
      { id: 'original', group: 'Actions', icon: 'compass', title: 'Show original Compass', meta: 'Action', keywords: 'default disable classic', run: () => setActive?.(false) },
      { id: 'home-layout', group: 'Actions', icon: 'home', title: 'Edit Home widget layout', meta: 'Action', keywords: 'arrange widgets bento', run: () => { homeUi.editing = true; show?.('home'); } },
      ...(typeof homePresetCommands === 'function' ? homePresetCommands(show) : []),
      ...(typeof themePresetCommands === 'function' ? themePresetCommands({ customise }) : []),
      { id: 'nav-reset', group: 'Actions', icon: 'more', title: 'Reset navigation order', meta: 'Action', keywords: 'sidebar restore defaults', run: () => {
        settings.nav.order = views.map(v => v.id); apply?.();
      } },
      { id: 'theme', group: 'Preferences', icon: 'palette', title: 'Cycle colour theme', meta: settings.appearance.theme, keywords: 'light dark auto', run: () => {
        const modes = ['auto', 'light', 'dark'];
        settings.appearance.theme = modes[(modes.indexOf(settings.appearance.theme) + 1) % modes.length]; apply?.();
      } },
      { id: 'icons', group: 'Preferences', icon: 'sparkle', title: 'Cycle icon style', meta: settings.appearance.iconStyle, keywords: 'line bold fill duotone emoji', run: () => {
        const ids = (typeof ICON_STYLES !== 'undefined' ? ICON_STYLES : []).map(x => x[0]);
        if (ids.length) settings.appearance.iconStyle = ids[(ids.indexOf(settings.appearance.iconStyle) + 1) % ids.length];
        apply?.();
      } },
      { id: 'layout', group: 'Preferences', icon: 'window', title: 'Cycle interface layout', meta: settings.appearance.layout, keywords: 'classic studio dock', run: () => {
        const layouts = ['classic', 'studio', 'dock'];
        settings.appearance.layout = layouts[(layouts.indexOf(settings.appearance.layout) + 1) % layouts.length]; apply?.();
      } },
    ].map(c => ({ kind: 'command', ...c })),
  ];
  let matches = [], active = 0;
  const syncActive = (scroll = true) => {
    const buttons = [...list.querySelectorAll('.bc-palette-result')];
    buttons.forEach((b, i) => {
      b.classList.toggle('active', i === active);
      b.setAttribute('aria-selected', String(i === active));
      if (i === active) { input.setAttribute('aria-activedescendant', b.id); if (scroll) b.scrollIntoView?.({ block: 'nearest' }); }
    });
    if (!buttons.length) input.removeAttribute('aria-activedescendant');
  };
  function repaint() { if (ctl.overlay.isConnected) paint(); }
  const paint = () => {
    if (!searchRecentsLoaded()) loadRecentSearches().then(repaint);
    if (typeof savedSearchesLoaded === 'function' && !savedSearchesLoaded()) loadSavedSearches().then(repaint);
    const raw = input.value.trim();
    const parsed = searchParseQuery(raw);
    const tokens = parsed.tokens;
    const chips = parsed.chips;
    const typeChip = searchChipType(chips);
    const hl = raw.length >= 2 ? tokens : [];
    const chipsOnly = chips.some(c => c.kind !== 'type') && !tokens.length;
    const recent = [];
    if (!raw && typeof savedSearches === 'function') {
      for (const s of savedSearches()) recent.push({ group: 'Saved searches', icon: 'save', title: s.name, meta: s.q,
        keepOpen: true, run: () => { input.value = s.q; active = 0; paint(); input.focus(); } });
    }
    if (!raw && searchRecentsLoaded() && searchRecents().length) {
      const list0 = searchRecents();
      for (const term of list0) recent.push({ group: 'Recent', icon: 'clock', title: term, meta: 'Recent search',
        keepOpen: true, run: () => { input.value = term; active = 0; paint(); input.focus(); } });
      recent.push({ group: 'Recent', icon: 'trash', title: 'Clear recent searches', meta: 'Action',
        keepOpen: true, run: () => { clearRecentSearches(); paint(); input.focus(); } });
    }
    const saveAction = [];
    if (raw.length >= 2 && typeof savedSearches === 'function') {
      const savedHit = savedSearches().find(s => normKey(`${s.name} ${s.q}`) === normKey(raw));
      if (!savedHit) saveAction.push({ group: 'Saved searches', icon: 'save', title: `Save search “${raw.slice(0, 60)}”`, meta: 'Action',
        keepOpen: true, run: async () => {
          const saved = await saveSearchNow(raw, raw); paint(); input.focus();
          if (!saved) {
            if (typeof showUndoToast === 'function') showUndoToast(`You can save up to ${SAVED_SEARCH_MAX} searches. Remove one with Manage.`);
            return;
          }
          if (typeof showUndoToast === 'function') showUndoToast(`Saved search “${saved.name}”`, async () => { await removeSavedSearch(saved.id); paint(); });
        } });
      for (const s of savedSearches().filter(x => normKey(`${x.name} ${x.q}`).includes(normKey(raw)))) {
        recent.push({ group: 'Saved searches', icon: 'search', title: s.name, meta: s.q,
          keepOpen: true, run: () => { input.value = s.q; active = 0; paint(); input.focus(); } });
      }
    }
    const cmdMatches = commands.filter(c => {
      if (chipsOnly) return false;
      if (typeChip === 'page' && c.kind !== 'page') return false;
      if (typeChip === 'command' && c.kind !== 'command') return false;
      if (typeChip && typeChip !== 'page' && typeChip !== 'command') return false;
      if (c.kind === 'page' && !searchPageOn(c.pageId)) return false;
      if (c.kind === 'command' && !settings.search.commands) return false;
      return !tokens.length || tokens.every(t => normKey(`${c.title} ${c.group} ${c.keywords}`).includes(t));
    });
    let content = [], pending = false;
    if (!typeChip || !['page', 'command'].includes(typeChip)) {
      const found = contentSearchEntries(raw, tokens, { limit: 5, onUpdate: repaint, chips });
      content = found.entries; pending = found.pending;
    }
    // Saving the query is offered after the matches, so the best result stays first for Enter.
    matches = [...recent, ...cmdMatches, ...content, ...saveAction].slice(0, 80);
    active = Math.min(active, Math.max(0, matches.length - 1));
    renderSearchList(list, matches, {
      variant: 'palette', tokens: hl, pending,
      emptyText: pending ? 'Searching Compass…' : 'No matching pages, commands or content.',
      onChoose: c => {
        if (raw.length >= 2) rememberSearch(raw);
        if (c.keepOpen) { c.run?.(); return; }
        ctl.close(); c.run?.(searchCtx);
      },
      onHover: (c, i) => { active = i; syncActive(false); },
      decorate: (b, c, i) => { b.id = `bc-command-${i}`; b.setAttribute('role', 'option'); },
      chips,
      onRemoveChip: chip => { input.value = searchRemoveChipText(input.value, chip); active = 0; paint(); input.focus(); },
      onMore: (tokens.length || chips.length) && raw.length >= 2 ? repaint : null,
    });
    chipHint.hidden = !!raw;
    syncActive(false);
  };
  input.addEventListener('input', () => { active = 0; paint(); });
  input.addEventListener('keydown', e => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'Enter') { const b = list.querySelectorAll('.bc-palette-result')[active]; b?.click(); return; }
    if (!matches.length) return;
    if (e.key === 'Home') active = 0;
    else if (e.key === 'End') active = matches.length - 1;
    else active = (active + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
    syncActive();
  });
  const filterPanel = buildSearchFilters(() => { active = 0; paint(); }, { commands: true, views });
  filterPanel.classList.add('bc-palette-filters');
  filterPanel.hidden = true;
  head.append(filterPanel);
  const filterPopover = attachFilterPanel({ button: filterBtn, panel: filterPanel, container: head, align: 'right' });
  filterBtn.onclick = () => filterPopover.toggle();
  // Example filters sit between the search row and the results list (not inside the listbox),
  // so they are visible before scrolling and keep the list's option roles valid.
  const chipHint = buildSearchChipHint(example => { input.value = example; active = 0; paint(); input.focus(); });
  chipHint.hidden = true;
  ctl.dialog.insertBefore(chipHint, list);
  paint();
  return ctl;
}
