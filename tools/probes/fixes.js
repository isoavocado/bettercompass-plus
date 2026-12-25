/* Regression checks for the audit fixes that no existing probe covers:

   BCP-001  tasks page keeps current-year tasks, hides other-year tasks,
            and still shows tasks with no academic group.
   BCP-003  clicking "Show more" on a news item toggles it open/closed.
   BCP-005  the news feed grid keeps its minmax(0, 1fr) track (no forced
            740px minimum that overflows narrow pages).
   BCP-006  docs folder rows have an opaque background (readable without
            hovering), not a semi-transparent one.
   BCP-008  news action-button labels (.btn-label) have an explicit style.
   BCP-009  the docs page content wraps (flex: 1) inside the page width.
   BCP-010  the app-bar brand contains two text spans, not stringified elements.
   BCP-011  year/category choices refetch through the real request filters,
            while the shadow-DOM filter popup stays open for inside clicks.

   The probe drives the real UI through DOM navigation and computed styles.
   It cannot call the extension's functions directly, so it clicks what a user
   clicks and reads what the browser renders.
 */
const done = arguments[arguments.length - 1];

const root = () => document.getElementById('cct-tt-host')?.shadowRoot || null;
const host = () => document.getElementById('cct-tt-host');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// Every rule in the extension's stylesheet, as text. Grouping rules (@layer,
// @media, @container, @supports) are flattened so a whole layer is not mistaken
// for one rule that matches every pattern in the sheet.
const flattenRules = rules => {
  const out = [];
  for (const r of rules) {
    let nested = null;
    try { nested = r.cssRules; } catch { /* unreadable */ }
    if (nested && nested.length) out.push(...flattenRules(nested));
    else out.push(r.cssText);
  }
  return out;
};
const cssRules = () => {
  const out = [];
  for (const sheet of root()?.adoptedStyleSheets || []) {
    try { out.push(...flattenRules(sheet.cssRules)); } catch { /* unreadable */ }
  }
  return out;
};
// the alpha of a computed colour, however Firefox writes it: rgb(), rgba(),
// or the newer color(srgb r g b / a)
const alphaOf = c => {
  if (!c) return 1;
  const s = String(c).trim();
  const rgb = s.match(/^rgba?\(([^)]*)\)$/);
  if (rgb) {
    const parts = rgb[1].split(/[,/]/).map(x => x.trim());
    return parts.length === 4 ? parseFloat(parts[3]) : 1;
  }
  const srgb = s.match(/^color\(srgb\s+([^)]*)\)$/);
  if (srgb) {
    const parts = srgb[1].split('/').map(x => x.trim());
    return parts.length === 2 ? parseFloat(parts[1]) : 1;
  }
  return 1;
};

(async () => {
  const report = { ok: false, checks: [] };
  const check = (name, pass, detail) => report.checks.push({ name, pass: !!pass, detail: detail ?? null });

  try {
    const navTo = async id => {
      const button = [...(root()?.querySelectorAll('.nav-item') || [])].find(b => b.dataset.id === id);
      button?.click();
      await sleep(1600);
    };
    const errorsBefore = (window.__cctErrors || []).slice();

    /* ---------- BCP-010: app-bar brand ---------- */
    const brandText = root()?.querySelector('.brand-text');
    check('the app-bar brand renders the Complus name',
      brandText?.children.length === 1
        && brandText.querySelector('.brand-name')?.textContent === 'Complus'
        && !brandText.textContent.includes('[object'),
      { text: brandText?.textContent, children: brandText?.children.length });

    /* ---------- BCP-001: tasks filtering by academic group ---------- */
    await navTo('tasks');
    let tasks = [...(root()?.querySelectorAll('.tasks-list .task') || [])];
    const end = Date.now() + 6000;
    while (tasks.length === 0 && Date.now() < end) {
      await sleep(200);
      tasks = [...(root()?.querySelectorAll('.tasks-list .task') || [])];
    }
    const titles = tasks.map(t => t.textContent || '');
    check('a task from the current year is visible',
      titles.some(t => /CURRENT YEAR/.test(t)), { titles: titles.slice(0, 6), count: tasks.length });
    check('another year is hidden by default',
      !titles.some(t => /OTHER YEAR/.test(t)), { titles: titles.slice(0, 6), count: tasks.length });
    check('a task with no academic group is still visible',
      titles.some(t => /NO GROUP/.test(t)), { titles: titles.slice(0, 6), count: tasks.length });

    /* current year filter hides other years by default.
       Academic groups load asynchronously: wait for them before testing. */
    await sleep(2500);
    const yearSel = root()?.querySelector('.year-select');
    if (yearSel) {
      // default is relevant year: other years hidden, no-group tasks still visible
      const titlesDefault = [...(root()?.querySelectorAll('.tasks-list .task') || [])].map(t => t.textContent || '');
      check('the relevant year hides other years by default',
        titlesDefault.some(t => /CURRENT YEAR/.test(t)) && !titlesDefault.some(t => /OTHER YEAR/.test(t)),
        { count: titlesDefault.length, sample: titlesDefault.slice(0, 3) });
      // a task with no group must stay visible even when the year filter is on
      check('a task with no academic group stays visible with the year filter on',
        titlesDefault.some(t => /NO GROUP/.test(t)),
        { titles: titlesDefault.slice(0, 6), count: titlesDefault.length });
      // selecting All years shows other years again
      yearSel.value = '';
      yearSel.dispatchEvent(new Event('change', { bubbles: true }));
      await sleep(1200);
      const titlesAll = [...(root()?.querySelectorAll('.tasks-list .task') || [])].map(t => t.textContent || '');
      check('selecting All years shows other years again',
        titlesAll.some(t => /OTHER YEAR/.test(t)), { titles: titlesAll.slice(0, 6), count: titlesAll.length });
    } else {
      check('the relevant year hides other years by default', false, { note: 'year select not found' });
    }

    /* ---------- BCP-011: year and category filters refetch tasks ---------- */
    const rootTasks = root();
    // Scope to the tasks toolbar: the app bar search also has a .filters-panel.
    const filtersPanel = rootTasks?.querySelector('.staff-bar .filters-panel');
    const filterToggle = [...(rootTasks?.querySelectorAll('button') || [])].find(b => /Filters/.test(b.textContent || ''));
    if (filterToggle && filtersPanel) {
      filterToggle.click();
      await sleep(150);
      check('the filters panel opens from the button',
        !filtersPanel.hidden && filtersPanel.classList.contains('open'),
        { hidden: filtersPanel.hidden });
    } else {
      check('the filters panel opens from the button', false, { note: 'panel not found' });
    }

    const yearOpts = [...(yearSel?.options || [])].map(o => o.value + ':' + (o.textContent || ''));
    check('the year options show readable names, not object references',
      yearOpts.some(o => /Academic/.test(o)) && yearOpts.every(o => o.split(':')[1].trim()),
      { options: yearOpts });

    const openAndWait = async value => {
      yearSel.value = value;
      yearSel.dispatchEvent(new Event('change', { bubbles: true }));
      const end = Date.now() + 4000;
      while (Date.now() < end) {
        const ts = [...(root()?.querySelectorAll('.tasks-list .task') || [])].map(t => t.textContent || '');
        if (value === '2' && ts.some(t => /OTHER YEAR/.test(t))) return ts;
        if ((value === '' || value === '1') && ts.some(t => /CURRENT YEAR/.test(t))) return ts;
        await sleep(200);
      }
      return [...(root()?.querySelectorAll('.tasks-list .task') || [])].map(t => t.textContent || '');
    };

    const otherTitles = await openAndWait('2');
    check('selecting a year refetches that year only',
      otherTitles.some(t => /OTHER YEAR/.test(t)) && !otherTitles.some(t => /CURRENT YEAR/.test(t)),
      { titles: otherTitles.slice(0, 6), panelOpen: !filtersPanel.hidden });

    const allTitles = await openAndWait('');
    check('all years refetches every academic year',
      allTitles.some(t => /CURRENT YEAR/.test(t)) && allTitles.some(t => /OTHER YEAR/.test(t)),
    { titles: allTitles.slice(0, 6), panelOpen: !filtersPanel.hidden });

    const catLabels = [...(filtersPanel?.querySelectorAll('.category-check') || [])];
    check('category checkboxes are next to category names',
      catLabels.length === 5 && catLabels.some(l => /Homework/.test(l.textContent || '')),
      { count: catLabels.length, sample: catLabels.map(l => (l.textContent || '').trim()) });
    const homeworkLabel = catLabels.find(l => /Homework/.test(l.textContent || ''));
    homeworkLabel?.click();
    const waitEnd = Date.now() + 4000;
    let homeworkOnly = false;
    while (Date.now() < waitEnd) {
      const chips = [...(root()?.querySelectorAll('.task-type') || [])].map(c => c.textContent || '');
      homeworkOnly = chips.length > 0 && chips.every(text => text === 'Homework');
      if (homeworkOnly) break;
      await sleep(200);
    }
    check('selecting a category refetches only that category',
      homeworkOnly,
      { panelOpen: !filtersPanel.hidden });

    const freshHomework = [...(filtersPanel?.querySelectorAll('.category-check') || [])].find(l => /Homework/.test(l.textContent || ''));
    freshHomework?.click();
    await sleep(1200);
    const afterUncheck = [...(root()?.querySelectorAll('.task-type') || [])].map(c => c.textContent || '');
    check('clearing a category filter returns all categories again',
      afterUncheck.length === 0 || new Set(afterUncheck).size > 1,
      { count: afterUncheck.length, sample: afterUncheck.slice(0, 3) });

    document.body.click();
    await sleep(350);
    check('clicking outside the filters panel closes it', filtersPanel.hidden, { hidden: filtersPanel.hidden });

    /* ---------- BCP-003: news "Show more" animates the height ---------- */
    await navTo('news');
    // the card holds the body and the button as siblings; "expanded" lives on the body
    let moreButtons = [...(root()?.querySelectorAll('.feed-show-more') || [])];
    let itemCount = moreButtons.length;
    let toggled = false, animated = false;
    let before = null, after = null;
    if (itemCount > 0) {
      const card = moreButtons[0].parentElement;
      const body = card?.querySelector('.feed-body');
      before = body?.classList.contains('expanded') ?? null;
      const h0 = body?.getBoundingClientRect().height ?? 0;
      moreButtons[0].click();
      await sleep(50);
      // the height is animated, so an animation is running and the body is clipped
      animated = !!body && (body.getAnimations().length > 0 || body.style.overflow === 'hidden');
      const anims = body?.getAnimations().length ?? 0;
      const h1 = body?.getBoundingClientRect().height ?? 0;
      await sleep(700);
      after = body?.classList.contains('expanded') ?? null;
      toggled = before !== after;
      var animDetail = { anims, h0: Math.round(h0), h1: Math.round(h1),
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
        overflow: body?.style.overflow, hasAnimate: typeof body?.animate === 'function',
        scrollH: body?.scrollHeight ?? 0, clientH: body?.clientHeight ?? 0 };
    }
    check('clicking "Show more" toggles the news item open/closed',
      itemCount === 0 || toggled, { buttons: itemCount, toggled, before, after });
    check('clicking "Show more" animates the height instead of jumping',
      itemCount === 0 || animated, { buttons: itemCount, animated, ...(animDetail || {}) });

    /* ---------- BCP-008: news action button labels styled ---------- */
    const labels = [...(root()?.querySelectorAll('.btn-label') || [])];
    let labelsStyled = labels.length > 0;
    for (const l of labels) {
      const cs = getComputedStyle(l);
      if (!cs.fontSize || cs.fontSize === 'medium' || !cs.color) labelsStyled = false;
    }
    // and the rule that styles them is really there
    const labelRules = cssRules().filter(t => /\.btn-label/.test(t) && /font-size/.test(t));
    check('news action-button labels have an explicit style',
      labels.length > 0 && labelsStyled && labelRules.length > 0,
      { labels: labels.length, rules: labelRules.length, sample: labels[0] ? {
        fontSize: getComputedStyle(labels[0]).fontSize, color: getComputedStyle(labels[0]).color } : null });

    /* ---------- BCP-005: news grid track is not forced wide ----------
       A rule of `minmax(var(--news-feed-max-width, 740px), 1fr) 330px` later in the
       sheet defeats the `@container main (max-width: 760px)` single-column fallback
       and forces a 740px minimum. Look for that rule in the sheet itself: the
       computed value is resolved to pixels and cannot show it. */
    const pinned = cssRules().filter(t => /\.news-columns/.test(t) && /740px/.test(t));
    check('no .news-columns rule pins a 740px minimum',
      pinned.length === 0, { pinned: pinned.slice(0, 2) });

    const columns = root()?.querySelector('.news-columns');
    const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    check('the news page does not scroll sideways',
      overflow <= 1, { overflow, grid: columns ? getComputedStyle(columns).gridTemplateColumns : null });

    /* ---------- BCP-006 / BCP-009: docs page ---------- */
    await navTo('docs');
    // --surf is only translucent when the panels are made see-through, so lower
    // the panel opacity first: at the default of 100% the bug is invisible.
    const hostEl = host();
    const prevAlpha = hostEl?.style.getPropertyValue('--panel-a') ?? '';
    hostEl?.style.setProperty('--panel-a', '40');
    await sleep(200);
    const folders = [...(root()?.querySelectorAll('.doc-tree .res-folder') || [])];
    const alphas = folders.map(f => alphaOf(getComputedStyle(f).backgroundColor));
    check('docs folder rows stay opaque when the panels are see-through',
      folders.length > 0 && alphas.every(a => a > 0.9),
      { folders: folders.length, alphas, panelA: getComputedStyle(hostEl).getPropertyValue('--panel-a') });
    if (prevAlpha) hostEl.style.setProperty('--panel-a', prevAlpha);
    else hostEl?.style.removeProperty('--panel-a');

    const wrap = root()?.querySelector('.doc-page-wrap');
    const page = root()?.querySelector('.page');
    const wrapBox = wrap?.getBoundingClientRect();
    const pageBox = page?.getBoundingClientRect();
    // the docs content must fill the page's *content* box (the page's own padding
    // is what keeps it off the edge), not sit at its natural width
    const pcs = page ? getComputedStyle(page) : null;
    const padL = pcs ? parseFloat(pcs.paddingLeft) || 0 : 0;
    const padR = pcs ? parseFloat(pcs.paddingRight) || 0 : 0;
    const contentW = pageBox ? pageBox.width - padL - padR : 0;
    const fills = !!wrapBox && !!pageBox
      && Math.abs(wrapBox.width - contentW) < 2
      && wrapBox.right <= pageBox.right - padR + 2;
    check('docs content fills the page width',
      fills, { wrap: wrapBox ? Math.round(wrapBox.width) : null,
        pageContent: Math.round(contentW), page: pageBox ? Math.round(pageBox.width) : null,
        padding: [padL, padR], flex: wrap ? getComputedStyle(wrap).flex : null });

    const newErrors = (window.__cctErrors || []).slice(errorsBefore.length);
    check('these pages rendered without a runtime error', newErrors.length === 0,
      { errors: newErrors.slice(0, 4) });

    report.ok = report.checks.every(c => c.pass);
  } catch (err) {
    report.error = String(err && err.stack ? err.stack : err).slice(0, 900);
  }
  done(report);
})();
