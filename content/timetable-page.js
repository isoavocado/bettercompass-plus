// The Timetable page: one week in full (as on the home page), a month at a glance, or a whole term as a grid of weeks.
// Clicking a day anywhere jumps to that week; clicking a lesson opens it.
const ttPageUi = { mode: 'week', anchor: null, termId: null };           // survives re-renders

const TT_MODES = [['week', 'Week'], ['month', 'Month'], ['term', 'Term']];
const ttVisible = events => events.map(normalise).filter(i => !i.hidden && !(i.cancelled && settings.timetable.cancelled === 'hide')).sort((a, b) => a.start - b.start);
const ttColour = i => i.bg || i.fg || 'var(--accent)';
const ttGrey = i => i.cancelled && settings.timetable.cancelled === 'grey';
const ttMatchesHighlight = subject => {
  const hl = settings.appearance.highlightSubject?.trim();
  return !!(hl && typeof normKey === 'function' && normKey(subject).includes(normKey(hl)));
};
const ttDay = d => d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

function renderTimetablePage(container) {
  const ui = ttPageUi;
  if (!ui.anchor) ui.anchor = startOfDay(new Date());
  let seq = 0, dead = false;
  container.classList.add('fill');            // the calendar fills the viewport height; the page keeps its normal margins and max width

  const page = el('div', 'tpg fill');
  const bar = el('div', 'tpg-bar');
  const modes = el('div', 'tabs');
  const modeBtns = TT_MODES.map(([id, label]) => {
    const b = el('button', `btn${ui.mode === id ? ' active' : ''}`, label);
    b.onclick = () => { ui.mode = id; for (const m of modeBtns) m.classList.toggle('active', m === b); draw(); };
    return b;
  });
  modes.append(...modeBtns);
  const prev = el('button', 'btn small');
  prev.append(iconNode('left'));
  const today = el('button', 'btn small', 'Today');
  const next = el('button', 'btn small');
  next.append(iconNode('right'));
  prev.title = 'Earlier'; next.title = 'Later';
  prev.setAttribute('aria-label', 'Earlier'); next.setAttribute('aria-label', 'Later');
  const nav = el('div', 'tpg-nav');
  nav.append(prev, today, next);
  const label = el('h2', 'tpg-label');
  const termSel = el('select');
  termSel.title = 'Choose a term';
  termSel.hidden = true;
  const addEventBtn = el('button', 'btn small tpg-add-event');
  addEventBtn.type = 'button';
  addEventBtn.append(iconNode('plus'), el('span', '', 'Add event'));
  addEventBtn.title = 'Add a personal event to your calendar';
  const exportBtn = el('button', 'btn small tpg-export');
  exportBtn.type = 'button';
  exportBtn.append(iconNode('download'), el('span', '', 'Export .ics'));
  exportBtn.title = 'Download your timetable, events and task due dates as a calendar file';
  const tpgActions = el('div', 'tpg-actions');
  tpgActions.append(addEventBtn, exportBtn);
  bar.append(modes, nav, label, el('span', 'tpg-spacer'), termSel, tpgActions);
  addEventBtn.onclick = () => openCustomEventDialog(container.getRootNode(), {
    date: dayKey(ui.anchor <= new Date() ? new Date() : ui.anchor),
  });
  exportBtn.onclick = () => openIcsExportDialog(container.getRootNode());
  const body = el('div', 'tpg-body fill');
  page.append(bar, body);
  container.append(page);

  // ---- moving around ----
  const goWeek = d => { ui.anchor = startOfDay(d); ui.mode = 'week'; for (const [i, m] of modeBtns.entries()) m.classList.toggle('active', TT_MODES[i][0] === 'week'); draw(); };
  const step = dir => {
    if (ui.mode === 'week') ui.anchor = addDays(ui.anchor, 7 * dir);
    else if (ui.mode === 'month') ui.anchor = new Date(ui.anchor.getFullYear(), ui.anchor.getMonth() + dir, 1);
    else {
      const list = termsState.list ?? [], i = list.findIndex(t => t.id === ui.termId);
      const to = list[i + dir];
      if (to) ui.termId = to.id;
    }
    draw();
  };
  prev.onclick = () => step(-1);
  next.onclick = () => step(1);
  today.onclick = () => { ui.anchor = startOfDay(new Date()); ui.termId = null; draw(); };
  termSel.onchange = () => { ui.termId = Number(termSel.value); draw(); };

  const notice = events => (events.staleAt ? [offlineNotice(events.staleAt, () => { eventCache.clear(); draw(); })] : []);
  const fail = err => {
    console.error('[Compass Timetable]', err);
    body.replaceChildren(el('p', 'status', navigator.onLine === false
      ? "You're offline and there is no saved timetable for this period yet."
      : `Could not load the timetable (${err.message}).`));
  };

  // ---- week: the full day-by-day timetable ----
  async function drawWeek(mine) {
    const mon = mondayOf(ui.anchor), sun = addDays(mon, 6);
    const wk = weekBadgeText({ weekNumber: 'term' }, mon, sun);
    label.replaceChildren(...(wk ? [el('b', 'wk', wk)] : []), rangeLabel(mon, addDays(mon, 4)));
    const events = withCustomEvents(await getEvents(mon, sun), mon, sun);
    if (dead || mine !== seq) return;
    const view = buildView(events, mon, sun, { skipWeekends: true });
    // the week grid fills the viewport height through .tpg-body.fill > .tt (see timetable.css)
    body.replaceChildren(...notice(events), view);
    // If the week is taller than the viewport, tell the user there's more below.
    // Compare the real layout heights rather than the scroller's scrollHeight: the page
    // entrance briefly translates the page down, which made scrollHeight look too big and
    // added the hint even when the whole week already fit on screen.
    requestAnimationFrame(() => {
      if (dead || mine !== seq) return;
      const heads = view.querySelector('.tt-heads'), grid = view.querySelector('.tt-main');
      if (heads && grid && heads.offsetHeight + grid.offsetHeight > view.clientHeight + 1) {
        view.appendChild(el('div', 'tt-scroll-notice', 'Scroll to view more lessons'));
      }
    });
  }

  // ---- month: a calendar ----
  async function drawMonth(mine) {
    const first = new Date(ui.anchor.getFullYear(), ui.anchor.getMonth(), 1), last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    const from = mondayOf(first), to = addDays(mondayOf(last), 6);
    label.textContent = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const events = withCustomEvents(await getEvents(from, to), from, to);
    if (dead || mine !== seq) return;
    const items = ttVisible(events);
    const byDay = new Map();
    for (const i of items) { const k = dayKey(i.start); (byDay.get(k) ?? byDay.set(k, []).get(k)).push(i); }
    const weekend = items.some(i => i.start.getDay() % 6 === 0);
    const cols = weekend ? 7 : 5;
    const grid = el('div', 'tpg-month glass fill');
    grid.style.setProperty('--cols', cols);
    // the day-name header is one row spanning every column, so the week rows below
    // can share whatever height the viewport has left
    const dowRow = el('div', 'tpg-dowrow');
    for (let d = 0; d < cols; d++) dowRow.append(el('div', 'tpg-dow', addDays(from, d).toLocaleDateString(undefined, { weekday: 'short' })));
    grid.append(dowRow);
    const todayKey = dayKey(new Date());
    for (let d = new Date(from); d <= to; d = addDays(d, 1)) {
      if (!weekend && d.getDay() % 6 === 0) continue;
      const k = dayKey(d), list = byDay.get(k) ?? [];
      const out = d.getMonth() !== first.getMonth();
      const inBreak = termsState.list?.length && !termAt(termsState.list, d);
      const cell = el('div', `tpg-cell${k === todayKey ? ' today' : ''}${out ? ' out' : ''}${inBreak ? ' break' : ''}`);
      const num = el('button', 'tpg-num', String(d.getDate()));
      num.title = `Open the week of ${ttDay(d)}`;
      num.onclick = () => goWeek(d);
      cell.append(num);
      for (const i of list.slice(0, 4)) {
        const b = el('button', `tpg-item${ttGrey(i) ? ' cancelled' : ''}${i.customId ? ' custom-event' : ''}${ttMatchesHighlight(i.subject) ? ' subject-highlight' : ''}`);
        b.style.setProperty('--spine', ttColour(i));
        b.append(el('span', 'tpg-t', i.allDay ? 'All day' : hm(i.start)), el('span', 'tpg-s', i.subject));
        b.title = `${i.subject}\n${i.allDay ? 'All day' : `${hm(i.start)} – ${hm(i.finish)}`}${i.room ? `\n${i.room}` : ''}`;
        b.onclick = () => { if (i.customId) openCustomEventDialog(container.getRootNode(), { id: i.customId }); else openLesson(i, b); };
        cell.append(b);
      }
      if (list.length > 4) {
        const more = el('button', 'tpg-more', `${list.length - 4} more`);
        more.onclick = () => goWeek(d);
        cell.append(more);
      }
      grid.append(cell);
    }
    body.replaceChildren(...notice(events), grid);
  }

  // ---- term: every week of a term, one row per week ----
  async function drawTerm(mine) {
    let terms = [];
    try { terms = await loadTerms(); } catch { /* fall back to the next ten weeks */ }
    if (dead || mine !== seq) return;
    let term = null, from, to, heading;
    if (terms.length) {
      const now = startOfDay(new Date());
      term = terms.find(t => t.id === ui.termId) ?? termAt(terms, now) ?? terms.find(t => t.start > now) ?? terms[terms.length - 1];
      ui.termId = term.id;
      from = term.start; to = term.finish;
      heading = `${term.name}, ${term.year}`;
      termSel.replaceChildren(...terms.filter(t => Math.abs(t.year - term.year) <= 1).map(t => { const o = el('option', '', `${t.name}, ${t.year}`); o.value = t.id; return o; }));
      termSel.value = String(term.id);
      termSel.hidden = false;
      label.textContent = `${heading}, ${shortDate(from)} to ${shortDate(to)}`;
    } else {
      from = mondayOf(new Date()); to = addDays(from, 69);
      termSel.hidden = true;
      label.textContent = 'The next ten weeks';
    }
    const events = withCustomEvents(await getEvents(from, to), from, to);
    if (dead || mine !== seq) return;
    const items = ttVisible(events);
    const byDay = new Map();
    for (const i of items) { const k = dayKey(i.start); (byDay.get(k) ?? byDay.set(k, []).get(k)).push(i); }
    const todayKey = dayKey(new Date());
    const grid = el('div', 'tpg-term');
    grid.append(el('span', ''), ...[0, 1, 2, 3, 4].map(d => el('div', 'tpg-dow', addDays(mondayOf(from), d).toLocaleDateString(undefined, { weekday: 'short' }))));
    const subjects = new Map();
    for (let mon = mondayOf(from), n = 1; mon <= to; mon = addDays(mon, 7), n++) {
      const wk = el('div', 'tpg-wk');
      wk.append(el('strong', '', term ? `Week ${n}` : shortDate(mon)), el('span', 'muted', term ? shortDate(mon) : ''));
      grid.append(wk);
      for (let d = 0; d < 5; d++) {
        const day = addDays(mon, d), k = dayKey(day), list = byDay.get(k) ?? [];
        const outside = day < from || day > to;
        const hasHl = list.some(i => ttMatchesHighlight(i.subject));
        const cell = el('button', `tpg-day${k === todayKey ? ' today' : ''}${outside ? ' out' : ''}${!list.length ? ' empty' : ''}${hasHl ? ' subject-highlight' : ''}`);
        cell.title = `${ttDay(day)}\n${list.length ? list.map(i => `${i.allDay ? 'All day' : hm(i.start)} ${i.subject}`).join('\n') : 'Nothing scheduled'}`;
        cell.setAttribute('aria-label', cell.title.replace(/\n/g, ', '));
        cell.append(el('span', 'tpg-dn', String(day.getDate())));
        // the classes on the day, named (with their colour as a spine), not just pips
        for (const i of list.slice(0, 3)) {
          const name = el('span', `tpg-name${ttGrey(i) ? ' cancelled' : ''}${ttMatchesHighlight(i.subject) ? ' subject-highlight' : ''}`, i.subject);
          name.style.setProperty('--spine', ttColour(i));
          name.style.borderLeft = `3px solid ${ttColour(i)}`;
          name.style.paddingLeft = '5px';
          cell.append(name);
          if (!subjects.has(i.subject)) subjects.set(i.subject, ttColour(i));
        }
        if (list.length > 3) cell.append(el('span', 'tpg-name', `+${list.length - 3} more`));
        const pips = el('span', 'tpg-pips');
        for (const i of list) {
          const p = el('i', ttGrey(i) ? 'cancelled' : '');
          p.style.background = ttColour(i);
          pips.append(p);
        }
        cell.append(pips);
        cell.onclick = () => goWeek(day);
        grid.append(cell);
      }
    }
    const legend = el('div', 'tpg-legend');
    for (const [name, colour] of [...subjects].sort((a, b) => a[0].localeCompare(b[0]))) {
      const chip = el('span', 'tpg-key');
      const dot = el('i');
      dot.style.background = colour;
      chip.append(dot, name);
      legend.append(chip);
    }
    body.replaceChildren(...notice(events), grid, ...(subjects.size ? [legend] : []));
  }

  function draw() {
    const mine = ++seq;
    termSel.hidden = ui.mode !== 'term';
    prev.disabled = next.disabled = false;
    body.replaceChildren(el('p', 'status', 'Loading…'));
    const run = { week: drawWeek, month: drawMonth, term: drawTerm }[ui.mode];
    run(mine).catch(err => { if (!dead && mine === seq) fail(err); });
  }

  setCustomEventsRefresh(() => { if (!dead) draw(); });
  if (!termsState.list) loadTerms().then(() => { if (!dead && ui.mode === 'week') draw(); }).catch(() => {});   // so the week badge can say Term 4, Week 8
  loadCustomEvents().then(() => { if (!dead) draw(); }).catch(() => { if (!dead) draw(); });
  return () => { dead = true; setCustomEventsRefresh(null); };
}

const shortDate = d => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
