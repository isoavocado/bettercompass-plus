// Shared modal surface for the command palette and Customise drawer.
// Lives inside the existing shadow root and restores focus to the control that opened it.
let bcDialogSeq = 0;
function openBcDialog(root, { label, className = '', dialogClass = '', initialFocus = null, backdropClose = true, onEscape = null, onClose = null } = {}) {
  const previous = root.activeElement instanceof HTMLElement ? root.activeElement : null;
  const overlay = el('div', `bc-overlay ${className}`.trim());
  const dialog = el('section', `bc-dialog ${dialogClass}`.trim());
  const headingId = `bc-dialog-${++bcDialogSeq}`;
  dialog.id = headingId;
  dialog.tabIndex = -1;
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', label || 'Dialog');
  overlay.append(dialog);
  root.append(overlay);
  // Inert the other shadow-root children, not the host: host.inert would also disable this dialog.
  const inerted = [...root.children].filter(n => n !== overlay).map(n => ({ node: n, inert: n.inert }));
  for (const { node } of inerted) node.inert = true;

  let closed = false;
  const focusables = () => [...dialog.querySelectorAll('button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter(n => !n.hidden && n.getAttribute('aria-hidden') !== 'true');
  const keydown = e => {
    if (closed) return;
    if (e.key === 'Escape') {
      if (onEscape?.() === true) { e.preventDefault(); e.stopPropagation(); return; }
      e.preventDefault(); e.stopPropagation(); close(); return;
    }
    if (e.key !== 'Tab') return;
    const items = focusables();
    if (!items.length) { e.preventDefault(); dialog.focus(); return; }
    const active = root.activeElement;
    const first = items[0], last = items[items.length - 1];
    if (!dialog.contains(active)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && (active === first || active === dialog)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  };
  const backdrop = e => { if (backdropClose && e.target === overlay) close(); };
  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', keydown, true);
    overlay.removeEventListener('pointerdown', backdrop);
    // play the closing animation before the overlay goes away, so it does not just vanish
    const anim = dialog.getAnimations?.().find(a => a.playState === 'running' && a.effect?.getTiming?.().duration > 0);
    const finish = () => {
      overlay.remove();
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

// Search pages and common preferences without leaving the current view.
function openBcPalette(root, { views = [], show, setActive, customise, apply } = {}) {
  const input = el('input', 'bc-palette-input');
  input.type = 'search';
  input.placeholder = 'Search pages, actions and preferences…';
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
  const head = el('label', 'bc-palette-search');
  head.append(iconNode('search'), input, el('kbd', '', navigator.platform?.includes('Mac') ? '⌘K' : 'Ctrl K'));
  ctl.dialog.append(head, list, hint);
  input.focus();
  for (const type of ['keydown', 'keyup', 'keypress']) input.addEventListener(type, e => e.stopPropagation());

  const ordered = [...views].sort((a, b) => {
    const ai = settings.nav.order.indexOf(a.id), bi = settings.nav.order.indexOf(b.id);
    return (ai < 0 ? views.length : ai) - (bi < 0 ? views.length : bi);
  });
  const commands = [
    ...ordered.map(v => ({ id: `page-${v.id}`, group: 'Navigation', icon: v.icon, title: v.label,
      meta: settings.nav.hidden.includes(v.id) ? 'Hidden page' : 'Page', keywords: `${v.id} go open`,
      run: () => show?.(v.id, true) })),
    { id: 'customise', group: 'Actions', icon: 'settings', title: 'Customise BetterCompass', meta: 'Action', keywords: 'appearance widgets preferences', run: customise },
    { id: 'original', group: 'Actions', icon: 'compass', title: 'Show original Compass', meta: 'Action', keywords: 'default disable classic', run: () => setActive?.(false) },
    { id: 'home-layout', group: 'Actions', icon: 'home', title: 'Edit Home widget layout', meta: 'Action', keywords: 'arrange widgets bento', run: () => { homeUi.editing = true; show?.('home'); } },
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
  ];
  let matches = [], active = 0, lastGroup = '';
  const syncActive = (scroll = true) => {
    const buttons = [...list.querySelectorAll('.bc-palette-result')];
    buttons.forEach((b, i) => {
      b.classList.toggle('active', i === active);
      b.setAttribute('aria-selected', String(i === active));
      if (i === active) { input.setAttribute('aria-activedescendant', b.id); if (scroll) b.scrollIntoView?.({ block: 'nearest' }); }
    });
    if (!buttons.length) input.removeAttribute('aria-activedescendant');
  };
  const paint = () => {
    const q = normKey(input.value), tokens = q.split(/\s+/).filter(Boolean);
    matches = commands.filter(c => tokens.every(t => normKey(`${c.title} ${c.group} ${c.keywords}`).includes(t))).slice(0, 50);
    active = Math.min(active, Math.max(0, matches.length - 1));
    list.replaceChildren(); lastGroup = '';
    if (!matches.length) list.append(el('div', 'bc-palette-empty', 'No matching pages or commands.'));
    matches.forEach((c, i) => {
      if (c.group !== lastGroup) { list.append(el('div', 'bc-palette-group', c.group)); lastGroup = c.group; }
      const b = el('button', 'bc-palette-result');
      b.type = 'button'; b.id = `bc-command-${c.id}`; b.setAttribute('role', 'option');
      b.append(iconNode(c.icon), el('span', 'bc-palette-title', c.title), el('span', 'bc-palette-meta', c.meta || ''));
      const choose = () => { ctl.close(); c.run?.(); };
      b.onclick = choose;
      b.onpointermove = () => { active = i; syncActive(false); };
      list.append(b);
    });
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
  paint();
  return ctl;
}
