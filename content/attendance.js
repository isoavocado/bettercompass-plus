// Attendance: a green/red day timeline, term summary, half-day calendar and per-activity figures.
// Endpoints (see api.js): GetPeriodsForTimeline, GetDayOverviewForTimeline, GetTermAttendanceDays,
// GetHalfDaySummaryGridLines, GetAttendanceSummary.

const TONE_LABEL = { ok: 'Present', off: 'Off-site / school activity', warn: 'Late / other', bad: 'Absent', none: 'Not marked' };

// Compass status numbers aren't documented, so decide the colour from the wording (the real text is always in the tooltip).
function toneOfDescription(status, desc) {
  const d = String(desc || '').trim();
  if (!d && (status == null || status === '' || Number(status) === 0)) return 'none';
  if (Number(status) === 1 || /^present\b/i.test(d)) return 'ok';
  if (/not marked|unmarked/i.test(d)) return 'none';
  // "unapproved"/"unauthorised" is a bad mark, so it is read before "approved" (an
  // authorised absence, which is not penalised) further down.
  if (/unapproved|unauthori[sz]ed/i.test(d)) return 'bad';
  // "late" is read before "approved" too: a parent-approved late arrival is still late,
  // which is what toneOfPeriod() says as well (periodCalc_LateParentApproved).
  if (/\blate\b/i.test(d)) return 'warn';
  if (/off-?site|educational|excursion|camp|school activity|sport|approved/i.test(d)) return 'off';
  if (/absent|unexplained|sick|illness|medical|truan|holiday|family|leave/i.test(d)) return 'bad';
  return 'warn';
}

function toneOfPeriod(p) {
  const x = p.extendedStatus;
  if (x) {                                              // Compass's own flags are the most reliable signal
    if (x.periodCalc_Present) return 'ok';
    if (x.periodCalc_NotPresentUnapproved) return 'bad';
    if (x.periodCalc_LateUnapproved || x.periodCalc_LateParentApproved) return 'warn';
    if (x.periodCalc_NotMarked) return 'none';
  }
  return toneOfDescription(p.status, p.statusName || x?.n);
}

const validRange = p => !isNaN(p.start) && !isNaN(p.finish) && p.finish > p.start;

function normalisePeriods(data) {
  return asList(data).map(p => {
    const x = p.extendedStatus ?? null;
    return {
      id: p.periodId, name: p.name || p.importIdentifier || 'Period', code: p.importIdentifier || '',
      start: new Date(p.start), finish: new Date(p.finish),
      status: p.status, statusName: p.statusName || x?.n || '', desc: x?.d || '', shortCode: x?.shortCode || '',
      cancelled: /cancel+ed/i.test(`${p.statusName || x?.n || ''} ${x?.d || ''}`),
      teaching: !!p.teachingTime, onCampus: !!p.onCampus, tone: toneOfPeriod(p),
    };
  }).filter(validRange).sort((a, b) => a.start - b.start);
}

function normaliseOverview(data) {
  return asList(data).map(s => ({
    start: new Date(s.start), finish: new Date(s.finish), status: s.status, statusName: s.statusName || '',
    onCampus: !!s.onCampus, tone: toneOfDescription(s.status, s.statusName),
  })).filter(validRange).sort((a, b) => a.start - b.start);
}

// "20260202" -> local Date (the row's own `date` is UTC midnight, which can land on the wrong local day)
function dateFromRow(r) {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(String(r.dateEqualityProperty ?? ''));
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(r.date);
  return isNaN(d) ? null : new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function normaliseHalfDays(data) {
  return asList(data).map(r => {
    const date = dateFromRow(r);
    if (!date) return null;
    const half = (status, d1, d2) => { const desc = d1 || d2 || ''; return { status, desc, tone: toneOfDescription(status, desc) }; };
    return {
      key: dayKey(date), date, dow: date.getDay(),
      am: half(r.amStatus, r.amStatusDesc, r.amStatusName),
      pm: half(r.pmStatus, r.pmStatusDesc, r.pmStatusName),
      counted: !!r.countedAbsence, whole: !!r.wholeDayAbsence, partial: !!r.partialAbsence,
    };
  }).filter(Boolean).sort((a, b) => a.date - b.date);
}

const normaliseTerms = data => asList(data).map(r => ({
  name: r.termName || 'Term', rate: r.attendanceRatePercent,
  wholePresent: r.wholePresent ?? 0, wholeCounted: r.wholeCounted ?? 0, wholeNotCounted: r.wholeNotCounted ?? 0,
  partPresent: r.partialPresent ?? 0, partCounted: r.partialCounted ?? 0, partNotCounted: r.partialNotCounted ?? 0,
  fullAbs: r.fullDayAbsence ?? 0, halfAbs: r.halfDayAbsence ?? 0,
}));

const normaliseActivities = data => asList(data).map(r => ({
  name: r.an || 'Activity', group: r.fg || '', total: r.ta ?? 0, present: r.p ?? 0, pct: r.pa ?? '',
  absAuth: r.authorizedabsence ?? 0, absUnauth: r.unauthorizedabsence ?? 0, late: r.l ?? 0,
})).sort((a, b) => a.name.localeCompare(b.name));

// ---- school days (skip weekends when stepping) ----
const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
function schoolDay(d) {                                    // weekends show the Friday before
  const x = startOfDay(d);
  if (x.getDay() === 6) x.setDate(x.getDate() - 1);
  else if (x.getDay() === 0) x.setDate(x.getDate() - 2);
  return x;
}
function shiftSchoolDay(d, dir) {
  const x = new Date(d);
  do { x.setDate(x.getDate() + dir); } while (x.getDay() === 0 || x.getDay() === 6);
  return x;
}

// Pair each attendance period with the timetable lesson that was on at the time (most overlap wins).
function attachLessons(periods, lessons) {
  for (const p of periods) {
    let best = null, bestOverlap = 0;
    for (const l of lessons) {
      const o = Math.min(p.finish, l.finish) - Math.max(p.start, l.start);
      if (o > bestOverlap) { bestOverlap = o; best = l; }
    }
    const shorter = best ? Math.min(p.finish - p.start, best.finish - best.start) : 0;
    p.lesson = best && bestOverlap >= shorter * 0.5 ? best : null;
  }
  return periods;
}
const dayLessons = events => {
  try { return asList(events).filter(e => e && !e.allDay).map(normalise).filter(l => !isNaN(l.start) && !isNaN(l.finish)); }
  catch { return []; }
};

// ---- one day, laid out by time, coloured by attendance ----
const cancelledText = p => {
  const L = p.lesson, time = `${hm(p.start)} – ${hm(p.finish)}`;
  return L ? [L.subject, L.code, time, L.room].filter(Boolean).join(' · ')
    : [p.name, time, p.statusName].filter(Boolean).join(' · ');
};
function buildCancelledNotice(cancelled) {
  const box = el('div', 'att-notice');
  box.setAttribute('role', 'status');
  const ic = el('span', 'att-notice-ic');
  ic.append(iconNode('warning'));
  const body = el('div', 'att-notice-body');
  body.append(el('strong', 'att-notice-title', cancelled.length === 1 ? 'Cancelled session' : `${cancelled.length} cancelled sessions`));
  for (const p of cancelled) body.append(el('div', 'att-notice-line', cancelledText(p)));
  box.append(ic, body);
  return box;
}
function buildDayTimeline(periods, overview, lessons = []) {
  const shown = [], cancelled = [], cancelledLessons = new Set();
  for (const p of periods) {
    if (p.cancelled || p.lesson?.cancelled) {
      cancelled.push(p);
      if (p.lesson) cancelledLessons.add(p.lesson);
      continue;
    }
    // The attendance feed can keep periods after the school day or term ended early,
    // with no timetable lesson and no status. Those periods do not exist: hide them.
    if (!p.lesson && p.tone === 'none') continue;
    shown.push(p);
  }
  // A cancelled lesson can be missing from the attendance feed; still say it was cancelled.
  for (const l of lessons) {
    if (l.cancelled && !cancelledLessons.has(l)) {
      cancelled.push({ start: l.start, finish: l.finish, lesson: l, name: l.subject || 'Lesson', tone: 'none', statusName: '', desc: '' });
    }
  }
  if (cancelled.length > 1) cancelled.sort((a, b) => a.start - b.start);
  const frag = el('div', 'att-wrap');
  if (cancelled.length) frag.append(buildCancelledNotice(cancelled));
  if (!shown.length && !overview.length) {
    frag.classList.add('att-empty');
    frag.append(el('p', 'status', 'No attendance recorded for this day.'));
    return frag;
  }
  const wrap = el('div', 'att-day');
  const all = [...shown, ...overview];
  const endMin = p => dayKey(p.finish) === dayKey(p.start) ? minsOf(p.finish) : 1440;
  const lo = Math.floor(Math.min(...all.map(p => minsOf(p.start))) / 60) * 60;
  let hi = Math.ceil(Math.max(...all.map(endMin)) / 60) * 60;
  if (hi - lo < 60) hi = lo + 60;
  const total = hi - lo;
  wrap.style.minHeight = `${Math.max(300, total / 60 * 56)}px`;
  wrap.dataset.start = String(lo); wrap.dataset.end = String(hi);

  const axis = el('div', 'att-axis'), band = el('div', 'att-band'), blocks = el('div', 'att-blocks');
  const lines = el('div', 'att-lines');
  for (let m = Math.ceil(lo / 60) * 60; m <= hi; m += 60) {
    const top = pct((m - lo) / total * 100);
    const t = el('div', 'att-hour', hourLabel(m / 60)); t.style.top = top; axis.append(t);
    const l = el('div', 'att-line'); l.style.top = top; lines.append(l);
  }
  blocks.append(lines);

  const place = (node, p) => {
    const s = Math.max(minsOf(p.start), lo), f = Math.min(endMin(p), hi);
    node.style.top = pct((s - lo) / total * 100);
    node.style.height = pct(Math.max(f - s, 1) / total * 100);
    return node;
  };
  for (const s of overview) {
    const seg = place(el('div', `att-seg tone-${s.tone}`), s);
    seg.title = `${s.statusName || 'Status'}${s.onCampus ? ' · on campus' : ''}\n${hm(s.start)} – ${hm(s.finish)}`;
    band.append(seg);
  }
  const used = new Set();
  for (const p of shown) {
    used.add(p.tone);
    const b = place(el('div', `att-block tone-${p.tone}` + (p.teaching ? '' : ' nonteaching')), p);
    const L = p.lesson;                                       // the subject you actually had, from your timetable
    b.append(el('div', 'title', L ? L.subject : p.name),
      el('div', 'time', [p.name !== (L?.subject) ? p.name : '', `${hm(p.start)} – ${hm(p.finish)}`, p.statusName || TONE_LABEL[p.tone]].filter(Boolean).join(' · ')));
    if (L) b.append(el('div', 'meta', [L.code, L.room, L.teacher].filter(Boolean).join(' · ')));
    b.title = [L ? `${L.subject} (${L.code})` : '', p.name, `${hm(p.start)} – ${hm(p.finish)}`, p.statusName, p.desc, L?.room, L?.teacher].filter(Boolean).join('\n');
    blocks.append(b);
  }
  wrap.append(axis, band, blocks);
  frag.append(wrap);
  const legend = el('div', 'att-legend');
  for (const t of [...used, ...(overview.length ? [] : [])]) {
    const k = el('span', `att-key tone-${t}`);
    k.append(el('i'), document.createTextNode(TONE_LABEL[t]));
    legend.append(k);
  }
  if (overview.length) legend.append(el('span', 'att-key note', 'Left strip: your day on campus'));
  frag.append(legend);
  return frag;
}

// shared by the Attendance page and the home widget
function mountAttendanceDay(body, actions, state) {
  let dead = false, seq = 0;
  state.date ??= schoolDay(new Date());
  const label = el('span', 'range-label');
  const prev = el('button', 'btn small');
  prev.append(iconNode('left'));
  prev.title = 'Earlier';
  prev.setAttribute('aria-label', 'Earlier');
  const today = el('button', 'btn small', 'Today');
  const next = el('button', 'btn small');
  next.append(iconNode('right'));
  next.title = 'Later';
  next.setAttribute('aria-label', 'Later');
  actions.append(label, prev, today, next);
  const content = el('div', 'att-content');
  body.append(content);

  async function draw() {
    const mine = ++seq, d = state.date;
    label.textContent = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    content.replaceChildren(el('p', 'status', 'Loading…'));
    try {
      const [periods, overview, events] = await Promise.all([getDayPeriods(d), getDayOverview(d), getEvents(d, d).catch(() => [])]);
      if (dead || mine !== seq) return;
      const lessons = dayLessons(events);
      content.replaceChildren(buildDayTimeline(attachLessons(normalisePeriods(periods), lessons), normaliseOverview(overview), lessons));
    } catch (err) {
      if (dead || mine !== seq) return;
      console.error('[Compass Timetable]', err);
      content.replaceChildren(el('p', 'status', `Could not load attendance (${err.message}).`));
    }
  }
  prev.onclick = () => { state.date = shiftSchoolDay(state.date, -1); draw(); };
  next.onclick = () => { state.date = shiftSchoolDay(state.date, 1); draw(); };
  today.onclick = () => { state.date = schoolDay(new Date()); draw(); };
  draw();
  return () => { dead = true; };
}

// ---- half-day calendar: AM on top, PM underneath ----
function buildHalfDayCalendar(rows) {
  const root = el('div', 'att-months');
  if (!rows.length) { root.append(el('p', 'status', 'No attendance recorded for this year.')); return root; }
  const months = new Map();
  for (const r of rows) {
    if (r.dow === 0 || r.dow === 6) continue;
    const mk = `${r.date.getFullYear()}-${String(r.date.getMonth() + 1).padStart(2, '0')}`;
    if (!months.has(mk)) months.set(mk, []);
    months.get(mk).push(r);
  }
  for (const [mk, list] of [...months].sort()) {
    const month = el('section', 'att-month');
    month.append(el('h4', 'group-label', list[0].date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })));
    const grid = el('div', 'att-grid');
    for (const d of ['M', 'T', 'W', 'T', 'F']) grid.append(el('div', 'att-dow', d));
    for (const r of list) {
      const col = (r.date.getDay() + 6) % 7;                         // Mon = 0; an explicit column makes each week wrap
      const cell = el('div', 'att-cell');
      cell.style.gridColumn = String(col + 1);
      const am = el('div', `half am tone-${r.am.tone}`), pm = el('div', `half pm tone-${r.pm.tone}`);
      cell.append(am, pm, el('span', 'num', String(r.date.getDate())));
      cell.title = `${r.date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}\nAM: ${r.am.desc || '—'}\nPM: ${r.pm.desc || '—'}`;
      grid.append(cell);
    }
    month.append(grid);
    root.append(month);
  }
  return root;
}

function renderAttendance(container) {
  let dead = false;
  const state = { year: new Date().getFullYear(), dayState: {} };
  const page = el('div', 'att-page');
  container.append(page);
  let disposeDay = null;

  const card = (title, id, wide = false) => {
    const c = el('section', 'card' + (wide ? ' wide' : ''));
    c.dataset.id = id;
    const head = el('header', 'whead');
    const actions = el('div', 'wactions');
    head.append(el('h3', 'wtitle', title), actions);
    const body = el('div', 'att-card-body');
    c.append(head, body);
    page.append(c);
    return { c, body, actions };
  };

  // ---- summary (per term) ----
  const sum = card('Attendance summary', 'summary');
  const yPrev = el('button', 'btn small'), yLabel = el('span', 'range-label'), yNext = el('button', 'btn small');
  yPrev.append(iconNode('left')); yPrev.title = 'Earlier year'; yPrev.setAttribute('aria-label', 'Earlier year');
  yNext.append(iconNode('right')); yNext.title = 'Later year'; yNext.setAttribute('aria-label', 'Later year');
  sum.actions.append(yPrev, yLabel, yNext);

  // ---- day ----
  const day = card('Day', 'day');
  day.c.classList.add('att-dayhost');
  disposeDay = mountAttendanceDay(day.body, day.actions, state.dayState);

  // ---- calendar ----
  const cal = card('Year calendar', 'calendar', true);
  // ---- activities ----
  const act = card('By class / activity', 'activities', true);

  // ---- school approvals (item 15) ----
  const ap = card('School approvals', 'approvals', true);
  ap.body.append(el('p', 'status', 'Loading…'));

  const parseWcf = v => { if (v == null) return null; const s = String(v); const a = s.indexOf('Date('); return a < 0 ? new Date(s) : new Date(Number(s.slice(a + 5, s.indexOf(')', a)))); };
  const fmt = d => d ? d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '—';

  const drawApprovals = async () => {
    const userId = await resolveUserId();
    if (!userId) { ap.body.replaceChildren(el('p', 'status', 'Could not determine your Compass user ID.')); return; }
    const y = new Date().getFullYear();
    const body = {
      userId, activityNameFilter: null, extStatusIds: [], page: 1, start: 0, limit: 50,
      filter: JSON.stringify([{ property: 'start', value: `${y}-01-01T00:00:00`, type: '>=' }, { property: 'finish', value: `${y}-12-31T00:00:00`, type: '<=' }]),
    };
    try {
      const d = await postService('/Services/Attendance.svc/GetSchoolApprovals?sessionstate=readonly', body);
      const list = (d && d.data) || [];
      if (!list.length) { ap.body.replaceChildren(el('p', 'status', 'No school approvals this year.')); return; }
      const t = el('table', 'diag att-table');
      const hr = document.createElement('tr');
      for (const h of ['Activity', 'Location', 'Start', 'Finish', 'Comment']) hr.append(Object.assign(document.createElement('th'), { textContent: h }));
      t.append(hr);
      for (const a of list) {
        const tr = document.createElement('tr');
        tr.append(
          Object.assign(document.createElement('td'), { textContent: a.n || '—' }),
          Object.assign(document.createElement('td'), { textContent: a.l || '—' }),
          Object.assign(document.createElement('td'), { textContent: fmt(parseWcf(a.start)) }),
          Object.assign(document.createElement('td'), { textContent: fmt(parseWcf(a.finish)) }),
          Object.assign(document.createElement('td'), { textContent: a.comment || '—' }));
        t.append(tr);
      }
      ap.body.replaceChildren(t, el('p', 'set-desc', `Showing ${list.length} approval${list.length === 1 ? '' : 's'} for ${y}.`));
    } catch (err) { ap.body.replaceChildren(el('p', 'status error', `Could not load school approvals (${err.message}).`)); }
  };

  drawApprovals();

  makeArrangeable(page, { page: 'attendance' });

  const table = (head, rows, strongLast = false) => {
    const t = el('table', 'diag att-table');
    const hr = document.createElement('tr');
    for (const h of head) hr.append(Object.assign(document.createElement('th'), { textContent: h }));
    t.append(hr);
    rows.forEach((r, n) => {
      const tr = document.createElement('tr');
      if (strongLast && n === rows.length - 1) tr.className = 'strong';
      for (const v of r) tr.append(Object.assign(document.createElement('td'), { textContent: String(v) }));
      t.append(tr);
    });
    return t;
  };

  async function drawYear() {
    const year = state.year;
    yLabel.textContent = String(year);
    for (const b of [sum, cal, act]) b.body.replaceChildren(el('p', 'status', 'Loading…'));

    getTermDays(year).then(raw => {
      if (dead || year !== state.year) return;
      const terms = normaliseTerms(raw);
      if (!terms.length) { sum.body.replaceChildren(el('p', 'status', 'No attendance summary for this year.')); return; }
      const hasRate = terms.some(t => t.rate != null);
      const head = ['', 'Full days present', 'Absent: counted', 'Absent: not counted', 'Part days present', 'Part: counted', 'Part: not counted', ...(hasRate ? ['Rate'] : [])];
      const rows = terms.map(t => [t.name, t.wholePresent, t.wholeCounted, t.wholeNotCounted, t.partPresent, t.partCounted, t.partNotCounted,
        ...(hasRate ? [t.rate != null ? `${t.rate}%` : '—'] : [])]);
      const isTotal = terms.length > 1 && !/^term\s*\d/i.test(terms[terms.length - 1].name);
      sum.body.replaceChildren(table(head, rows, isTotal),
        el('p', 'set-desc', '“Counted” absences are the ones that count against your record; “not counted” ones are approved or not penalised.'));
    }).catch(err => { if (!dead && year === state.year) sum.body.replaceChildren(el('p', 'status', `Could not load (${err.message}).`)); });

    getHalfDays(year).then(raw => {
      if (dead || year !== state.year) return;
      const rows = normaliseHalfDays(raw);
      const legend = el('div', 'att-legend');
      const seen = new Map();
      for (const r of rows) for (const h of [r.am, r.pm]) if (h.desc && !seen.has(h.desc)) seen.set(h.desc, h.tone);
      for (const [desc, tone] of seen) {
        const k = el('span', `att-key tone-${tone}`);
        k.append(el('i'), document.createTextNode(desc));
        legend.append(k);
      }
      cal.body.replaceChildren(buildHalfDayCalendar(rows), legend);
    }).catch(err => { if (!dead && year === state.year) cal.body.replaceChildren(el('p', 'status', `Could not load (${err.message}).`)); });

    const from = new Date(year, 0, 1), to = year === new Date().getFullYear() ? addDays(startOfDay(new Date()), 1) : new Date(year + 1, 0, 1);
    getAttendanceSummary(from, to).then(raw => {
      if (dead || year !== state.year) return;
      const list = normaliseActivities(raw);
      if (!list.length) { act.body.replaceChildren(el('p', 'status', 'Nothing recorded for this year.')); return; }
      act.body.replaceChildren(table(['Class / activity', 'Group', 'Sessions', 'Present', 'Attended', 'Absent (auth.)', 'Absent (unauth.)', 'Late'],
        list.map(a => [a.name, a.group, a.total, a.present, a.pct !== '' ? `${a.pct}%` : '—', a.absAuth, a.absUnauth, a.late])));
    }).catch(err => { if (!dead && year === state.year) act.body.replaceChildren(el('p', 'status', `Could not load (${err.message}).`)); });
  }

  yPrev.onclick = () => { state.year -= 1; drawYear(); };
  yNext.onclick = () => { state.year += 1; drawYear(); };
  drawYear();
  return () => { dead = true; disposeDay?.(); };
}
