// Calendar export: a plain .ics file (iCalendar) for Google Calendar, Apple Calendar and other calendar apps.
// The pure text helpers are at the top so the unit tests can check them. The dialog below gathers the
// timetable lessons, personal events, school events and task due dates, then downloads one file.

function icsEscape(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

// RFC 5545: lines should be at most 75 octets; a wrapped continuation line starts with one space.
function icsFold(line) {
  const enc = new TextEncoder();
  const chars = [...String(line ?? '')];
  const parts = [];
  let cur = '', bytes = 0;
  for (const ch of chars) {
    const n = enc.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes + n > limit && cur) { parts.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += n;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

const icsPad = n => String(n).padStart(2, '0');
function icsUtc(d) {
  return `${d.getUTCFullYear()}${icsPad(d.getUTCMonth() + 1)}${icsPad(d.getUTCDate())}T${icsPad(d.getUTCHours())}${icsPad(d.getUTCMinutes())}${icsPad(d.getUTCSeconds())}Z`;
}
function icsDateOnly(d) {
  return `${d.getFullYear()}${icsPad(d.getMonth() + 1)}${icsPad(d.getDate())}`;
}

// One VEVENT as lines. All-day events use VALUE=DATE, with an exclusive end date of the next day.
function icsEventBlock({ uid, title, start, finish, allDay = false, location = '', description = '', stamp = new Date() } = {}) {
  if (!(start instanceof Date) || isNaN(start)) return [];
  const lines = ['BEGIN:VEVENT', `UID:${icsEscape(uid || 'event@bettercompass.plus')}`, `DTSTAMP:${icsUtc(stamp)}`];
  if (allDay) {
    lines.push(`DTSTART;VALUE=DATE:${icsDateOnly(start)}`, `DTEND;VALUE=DATE:${icsDateOnly(addDays(start, 1))}`);
  } else {
    const end = finish instanceof Date && !isNaN(finish) && finish > start ? finish : new Date(start.getTime() + 60 * 60000);
    lines.push(`DTSTART:${icsUtc(start)}`, `DTEND:${icsUtc(end)}`);
  }
  lines.push(`SUMMARY:${icsEscape(title || 'Event')}`);
  if (location) lines.push(`LOCATION:${icsEscape(location)}`);
  if (description) lines.push(`DESCRIPTION:${icsEscape(description)}`);
  lines.push('END:VEVENT');
  return lines;
}

function icsBuild({ items = [], stamp = new Date() } = {}) {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BetterCompass+//Calendar Export//EN',
    'CALSCALE:GREGORIAN', 'X-WR-CALNAME:BetterCompass+',
  ];
  for (const it of items) {
    if (!it || !(it.start instanceof Date) || isNaN(it.start)) continue;
    lines.push(...icsEventBlock({ ...it, stamp }));
  }
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}

// ---- mapping the app's own data into VEVENT items ----
function icsLessonItems(rawEvents) {
  const items = [];
  for (const raw of asList(rawEvents)) {
    if (!raw || raw._sample) continue;
    const i = normalise(raw);
    if (i.hidden || isNaN(i.start)) continue;
    const finish = isNaN(i.finish) ? new Date(i.start.getTime() + 60 * 60000) : i.finish;
    const title = [i.cancelled ? 'Cancelled:' : '', i.subject || i.code || 'Lesson'].filter(Boolean).join(' ');
    const description = [i.code, i.teacher, i.period, i.room].filter(Boolean).join(' · ');
    items.push({
      uid: `lesson-${i.id}@bettercompass.plus`, title,
      start: i.start, finish, allDay: !!i.allDay,
      location: i.room || '', description,
    });
  }
  return items;
}

function icsSchoolItems(upcoming, clubs, from, to) {
  const items = [];
  const add = list => {
    for (const e of list) {
      if (!e || isNaN(e.start) || e.start > to || (isNaN(e.finish) ? e.start : e.finish) < from) continue;
      const finish = isNaN(e.finish) || e.finish <= e.start ? new Date(e.start.getTime() + 60 * 60000) : e.finish;
      items.push({
        uid: `school-${e.id}@bettercompass.plus`, title: e.name,
        start: e.start, finish, allDay: false,
        location: e.place || '', description: htmlToText(e.about || '').slice(0, 1000),
      });
    }
  };
  add(upcoming); add(clubs);
  return items;
}

function icsTaskItems(tasks, from, to) {
  const items = [];
  for (const t of tasks) {
    if (!t || !t.due || isNaN(t.due) || t.hidden || t.submitted) continue;
    if (typeof isDismissed === 'function' && isDismissed(t)) continue;
    if (t.due < from || t.due > addDays(to, 1)) continue;
    const allDay = t.due.getHours() === 0 && t.due.getMinutes() === 0;
    items.push({
      uid: `task-${t.id}@bettercompass.plus`, title: `Due: ${t.name}`,
      start: t.due, finish: new Date(t.due.getTime() + 30 * 60000), allDay,
      location: '', description: [t.subject || t.group, t.description ? htmlToText(t.description).slice(0, 500) : ''].filter(Boolean).join('\n'),
    });
  }
  return items;
}

async function icsFetchTasks() {
  if (typeof ensureDismissedLoaded === 'function') await ensureDismissedLoaded().catch(() => {});
  const userId = await resolveUserId();
  const raw = [], seen = new Set();
  for (let page = 1; page <= 4; page++) {
    const data = await fetchTasks({ page, limit: 500, showHidden: false });
    const list = Array.isArray(data) ? data : (data?.data ?? []);
    let added = 0;
    for (const t of list) {
      if (t?.id != null) { if (seen.has(t.id)) continue; seen.add(t.id); }
      raw.push(t); added++;
    }
    if (list.length < 500 || !added) break;
  }
  return normaliseTasks(raw, userId).filter(t => !t.hidden);
}

function icsDownload(name, text) {
  const href = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = href; a.download = name;
  document.documentElement.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
}

function openIcsExportDialog(root) {
  const ctl = openBcDialog(root, { label: 'Export calendar', className: 'bc-ics-overlay', dialogClass: 'bc-ics-dialog' });
  ctl.dialog.addEventListener('keydown', e => e.stopPropagation());
  const form = el('form', 'bc-form ics-form');
  const opt = { timetable: true, events: true, tasks: true };
  const checks = el('div', 'set-checks ics-checks');
  for (const [key, label] of [['timetable', 'Timetable lessons and my events'], ['events', 'School events and clubs'], ['tasks', 'Task due dates']]) {
    const box = el('input');
    box.type = 'checkbox'; box.checked = true;
    box.onchange = () => { opt[key] = box.checked; };
    box.setAttribute('aria-label', label);
    const l = el('label', 'row check');
    l.append(box, el('span', '', label));
    checks.append(l);
  }
  const rangeSel = el('select');
  rangeSel.setAttribute('aria-label', 'Date range');
  for (const [value, label] of [['term', 'This term (or the next 8 weeks)'], ['4w', 'Next 4 weeks'], ['12w', 'Next 12 weeks']]) {
    rangeSel.append(Object.assign(document.createElement('option'), { value, textContent: label }));
  }
  const rangeField = el('label', 'bc-field');
  rangeField.append(el('span', '', 'Date range'), rangeSel);
  const status = el('p', 'status bc-form-status');
  const actions = el('div', 'bc-form-actions');
  const cancel = el('button', 'btn', 'Cancel');
  cancel.type = 'button'; cancel.onclick = () => ctl.close();
  const go = el('button', 'btn primary', 'Download .ics');
  go.type = 'submit';
  actions.append(el('span', 'bc-form-gap'), cancel, go);
  form.append(
    el('h3', '', 'Export calendar'),
    el('p', 'bc-form-note', 'Saves a single calendar file (.ics) you can import into Google Calendar, Apple Calendar or another calendar app.'),
    checks, rangeField, status, actions,
  );

  form.onsubmit = async e => {
    e.preventDefault();
    if (!opt.timetable && !opt.events && !opt.tasks) { status.textContent = 'Choose something to include.'; return; }
    go.disabled = true;
    status.textContent = 'Building the calendar file…';
    try {
      const now = new Date();
      const from = startOfDay(now);
      let to;
      if (rangeSel.value === '4w') to = addDays(from, 27);
      else if (rangeSel.value === '12w') to = addDays(from, 83);
      else {
        let term = null;
        try { term = termAt(await loadTerms(), from); } catch { /* no term dates: use a fallback range */ }
        to = term ? term.finish : addDays(from, 55);
      }
      if (to < from) to = addDays(from, 27);
      const items = [];
      if (opt.timetable) {
        try {
          await loadCustomEvents();
          const raw = await getEvents(from, to);
          items.push(...icsLessonItems(withCustomEvents(raw, from, to)));
        } catch (err) { console.warn('[Compass Timetable] calendar export: timetable failed', err); }
      }
      if (opt.tasks) {
        try { items.push(...icsTaskItems(await icsFetchTasks(), from, to)); }
        catch (err) { console.warn('[Compass Timetable] calendar export: tasks failed', err); }
      }
      if (opt.events) {
        try {
          const [up, clubs] = await Promise.allSettled([getActionCentre('GetEvents'), getActionCentre('GetUpcomingClubs')]);
          const upcoming = up.status === 'fulfilled' ? normaliseEvents(up.value) : [];
          const clubList = clubs.status === 'fulfilled' ? normaliseClubs(clubs.value) : [];
          items.push(...icsSchoolItems(upcoming, clubList, from, to));
        } catch (err) { console.warn('[Compass Timetable] calendar export: events failed', err); }
      }
      const seen = new Set();
      const unique = items.filter(it => {
        if (!it || !(it.start instanceof Date) || isNaN(it.start) || seen.has(it.uid)) return false;
        seen.add(it.uid); return true;
      });
      if (!unique.length) { status.textContent = 'There is nothing to export in that date range.'; return; }
      const stamp = new Date();
      const text = icsBuild({ items: unique, stamp });
      const name = `bettercompass-calendar-${dayKey(from)}.ics`;
      icsDownload(name, text);
      ctl.close();
      showUndoToast(`Exported ${unique.length} event${unique.length === 1 ? '' : 's'} to ${name}.`, null, { ms: 5000 });
    } catch (err) {
      status.textContent = `Could not build the calendar file: ${err.message}`;
    } finally {
      go.disabled = false;
    }
  };
  ctl.dialog.append(form);
  return ctl;
}
