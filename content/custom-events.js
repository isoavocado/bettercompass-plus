// Personal events for the Calendar page. They live in this browser only (storage.local key "customEvents"),
// go into backups, and are never sent to Compass. A repeating event keeps its first date and a simple
// repeat rule; the days on screen work out which occurrences fall on them.
const CUSTOM_EVENTS_KEY = 'customEvents';
const CUSTOM_EVENTS_MAX = 200;
const CUSTOM_EVENT_REPEATS = [
  ['none', 'Does not repeat'], ['daily', 'Every day'], ['weekdays', 'Every weekday (Mon–Fri)'],
  ['weekly', 'Every week'], ['fortnightly', 'Every 2 weeks'], ['monthly', 'Every month'],
];
const CUSTOM_EVENT_REPEAT_IDS = CUSTOM_EVENT_REPEATS.map(x => x[0]);
const customEventDayRe = /^\d{4}-\d{2}-\d{2}$/;
const customEventClockRe = /^([01]\d|2[0-3]):[0-5]\d$/;
let customEvents = [];
let customEventsLoaded = false;
let customEventsLoading = null;
let customEventsRefresh = null;

const customEventDayValid = s => {
  if (typeof s !== 'string' || !customEventDayRe.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
};
const customEventDayDate = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const customEventId = () => `ce-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// 09:00 + 60 -> "10:00"; never goes past 23:59.
function customEventAddMinutes(clock, add) {
  const [h, m] = clock.split(':').map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + m + add);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function sanitiseCustomEvents(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [], seen = new Set();
  for (const e of raw) {
    if (!e || typeof e !== 'object' || out.length >= CUSTOM_EVENTS_MAX) continue;
    const title = String(e.title ?? '').trim().slice(0, 120);
    if (!title || !customEventDayValid(e.date)) continue;
    let id = typeof e.id === 'string' && /^[a-z0-9_-]{1,64}$/i.test(e.id) ? e.id : customEventId();
    if (seen.has(id)) id = customEventId();
    seen.add(id);
    const allDay = !!e.allDay;
    let start = customEventClockRe.test(String(e.start ?? '')) ? String(e.start) : '';
    let end = customEventClockRe.test(String(e.end ?? '')) ? String(e.end) : '';
    if (allDay) { start = ''; end = ''; }
    else {
      if (!start) start = '09:00';
      if (!end || end <= start) end = customEventAddMinutes(start, 60);
    }
    const repeat = CUSTOM_EVENT_REPEAT_IDS.includes(e.repeat) ? e.repeat : 'none';
    const until = repeat !== 'none' && customEventDayValid(e.until) && e.until >= e.date ? e.until : '';
    out.push({
      id, title, date: e.date, allDay, start, end,
      place: String(e.place ?? '').trim().slice(0, 120),
      note: String(e.note ?? '').trim().slice(0, 1000),
      repeat, until,
    });
  }
  return out;
}

async function loadCustomEvents() {
  if (customEventsLoaded) return customEvents;
  if (!customEventsLoading) {
    customEventsLoading = (async () => {
      try {
        const saved = (await browser.storage.local.get(CUSTOM_EVENTS_KEY))[CUSTOM_EVENTS_KEY];
        customEvents = sanitiseCustomEvents(saved);
      } catch { customEvents = []; }
      customEventsLoaded = true;
      customEventsLoading = null;
      return customEvents;
    })();
  }
  return customEventsLoading;
}

const saveCustomEvents = () =>
  Promise.resolve(browser.storage.local.set({ [CUSTOM_EVENTS_KEY]: customEvents })).catch(() => {});
const setCustomEventsRefresh = fn => { customEventsRefresh = fn; };
function customEventsChanged() { try { customEventsRefresh?.(); } catch { /* page may be gone */ } }

// Does this event (or its repeat rule) fall on `day`?
function customEventOccursOn(e, day) {
  if (!e || !customEventDayValid(e.date)) return false;
  const dk = dayKey(day);
  if (dk < e.date) return false;
  if (e.until && dk > e.until) return false;
  const start = customEventDayDate(e.date);
  const diff = Math.round((Date.UTC(day.getFullYear(), day.getMonth(), day.getDate())
    - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 864e5);
  if (diff < 0) return false;
  switch (e.repeat) {
    case 'daily': return true;
    case 'weekdays': return day.getDay() % 6 !== 0;
    case 'weekly': return diff % 7 === 0;
    case 'fortnightly': return diff % 14 === 0;
    case 'monthly': {
      if (day.getDate() !== start.getDate()) return false;
      return (day.getFullYear() - start.getFullYear()) * 12 + (day.getMonth() - start.getMonth()) >= 0;
    }
    default: return diff === 0;
  }
}

// One occurrence in the same shape as a Compass calendar event, so normalise() and the views can draw it.
function customEventRawFor(e, day) {
  let start, finish;
  if (e.allDay) {
    start = new Date(day.getFullYear(), day.getMonth(), day.getDate());
    finish = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59);
  } else {
    const [sh, sm] = e.start.split(':').map(Number);
    const [eh, em] = e.end.split(':').map(Number);
    start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), sh, sm);
    finish = new Date(day.getFullYear(), day.getMonth(), day.getDate(), eh, em);
  }
  return {
    instanceId: `custom-${e.id}-${dayKey(day)}`,
    customId: e.id, activityTypeName: 'CustomEvent', allDay: e.allDay,
    subjectLongName: e.title, title: e.title,
    start: start.toISOString(), finish: finish.toISOString(),
    locations: e.place ? [{ locationName: e.place }] : [],
    backgroundColor: '#dbeafe', textColor: '#1d4ed8', runningStatus: 1,
  };
}

// Every personal event occurrence between two dates (inclusive).
function customEventOccurrences(from, to, list = customEvents) {
  const out = [];
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  let days = 0;
  for (let d = start; d <= end && days < 800; d = addDays(d, 1), days++) {
    for (const e of list) if (customEventOccursOn(e, d)) out.push(customEventRawFor(e, d));
  }
  return out;
}

// Compass events plus personal events, keeping the "saved copy" marker when there is one.
function withCustomEvents(raw, start, end, list = customEvents) {
  const base = Array.isArray(raw) ? raw : (typeof asList === 'function' ? asList(raw) : []);
  const merged = [...base, ...customEventOccurrences(start, end, list)];
  if (raw && raw.staleAt) Object.defineProperty(merged, 'staleAt', { value: raw.staleAt, enumerable: false });
  return merged;
}

// Add or edit a personal event. Used by the Calendar toolbar and by clicking a personal event.
function openCustomEventDialog(root, { id = null, date = null, onChange = null } = {}) {
  const existing = id != null ? customEvents.find(e => e.id === String(id)) ?? null : null;
  const ctl = openBcDialog(root, {
    label: existing ? 'Edit event' : 'Add event',
    className: 'bc-event-overlay', dialogClass: 'bc-event-dialog',
  });
  ctl.dialog.addEventListener('keydown', e => e.stopPropagation());
  for (const type of ['keyup', 'keypress']) ctl.dialog.addEventListener(type, e => e.stopPropagation());

  const form = el('form', 'bc-form');
  const done = () => { ctl.close(); onChange?.(); customEventsChanged(); };

  const titleIn = el('input');
  titleIn.type = 'text'; titleIn.maxLength = 120; titleIn.required = true;
  titleIn.placeholder = 'e.g. Maths tutoring, soccer practice';
  titleIn.value = existing?.title ?? '';
  titleIn.setAttribute('aria-label', 'Event title');

  const dateIn = el('input');
  dateIn.type = 'date';
  dateIn.value = existing?.date ?? (customEventDayValid(date) ? date : dayKey(new Date()));
  dateIn.setAttribute('aria-label', 'Date');

  const repeatSel = el('select');
  for (const [value, label] of CUSTOM_EVENT_REPEATS) repeatSel.append(Object.assign(document.createElement('option'), { value, textContent: label }));
  repeatSel.value = existing?.repeat ?? 'none';
  repeatSel.setAttribute('aria-label', 'Repeat');

  const untilIn = el('input');
  untilIn.type = 'date';
  untilIn.value = existing?.until ?? '';
  untilIn.setAttribute('aria-label', 'Repeat until');
  const untilField = el('label', 'bc-field');
  untilField.append(el('span', '', 'Repeat until (optional)'), untilIn);

  const allDayBox = el('input');
  allDayBox.type = 'checkbox';
  allDayBox.checked = existing ? existing.allDay : true;
  const allDayField = el('label', 'row check bc-check');
  allDayField.append(allDayBox, el('span', '', 'All day'));

  const startIn = el('input');
  startIn.type = 'time'; startIn.step = '300';
  startIn.value = existing?.start || '09:00';
  startIn.setAttribute('aria-label', 'Start time');
  const endIn = el('input');
  endIn.type = 'time'; endIn.step = '300';
  endIn.value = existing?.end || '10:00';
  endIn.setAttribute('aria-label', 'End time');
  const startField = el('label', 'bc-field');
  startField.append(el('span', '', 'Starts'), startIn);
  const endField = el('label', 'bc-field');
  endField.append(el('span', '', 'Ends'), endIn);
  const times = el('div', 'bc-form-row');
  times.append(startField, endField);

  const placeIn = el('input');
  placeIn.type = 'text'; placeIn.maxLength = 120;
  placeIn.value = existing?.place ?? '';
  placeIn.placeholder = 'Optional';
  placeIn.setAttribute('aria-label', 'Place');

  const noteIn = el('textarea');
  noteIn.rows = 2; noteIn.maxLength = 1000;
  noteIn.value = existing?.note ?? '';
  noteIn.placeholder = 'Optional';
  noteIn.setAttribute('aria-label', 'Notes');

  const sync = () => {
    times.hidden = allDayBox.checked;
    untilField.hidden = repeatSel.value === 'none';
  };
  allDayBox.onchange = sync;
  repeatSel.onchange = sync;

  const field = (label, input) => {
    const f = el('label', 'bc-field');
    f.append(el('span', '', label), input);
    return f;
  };
  const status = el('p', 'status bc-form-status');
  const actions = el('div', 'bc-form-actions');
  const cancel = el('button', 'btn', 'Cancel');
  cancel.type = 'button';
  cancel.onclick = () => ctl.close();
  const remove = el('button', 'btn', 'Delete');
  remove.type = 'button';
  remove.hidden = !existing;
  const save = el('button', 'btn primary', existing ? 'Save changes' : 'Add event');
  save.type = 'submit';
  actions.append(remove, el('span', 'bc-form-gap'), cancel, save);

  const dateRow = el('div', 'bc-form-row');
  dateRow.append(field('Date', dateIn), field('Repeat', repeatSel));
  form.append(
    el('h3', '', existing ? 'Edit event' : 'Add event'),
    el('p', 'bc-form-note', 'Personal events stay in this browser only and are included in backups. They do not go to Compass.'),
    field('Title', titleIn),
    dateRow,
    untilField,
    allDayField,
    times,
    field('Place', placeIn),
    field('Notes', noteIn),
    status,
    actions,
  );
  sync();

  form.onsubmit = async e => {
    e.preventDefault();
    const title = titleIn.value.trim();
    if (!title) { status.textContent = 'Give the event a title.'; titleIn.focus(); return; }
    if (!customEventDayValid(dateIn.value)) { status.textContent = 'Pick a date.'; dateIn.focus(); return; }
    if (!allDayBox.checked) {
      if (!customEventClockRe.test(startIn.value) || !customEventClockRe.test(endIn.value)) { status.textContent = 'Pick a start and end time.'; return; }
      if (endIn.value <= startIn.value) { status.textContent = 'The end time must be after the start time.'; endIn.focus(); return; }
    }
    const until = repeatSel.value === 'none' ? '' : untilIn.value;
    if (until && (!customEventDayValid(until) || until < dateIn.value)) { status.textContent = 'Repeat until must be on or after the event date.'; untilIn.focus(); return; }
    const next = {
      id: existing?.id ?? customEventId(),
      title, date: dateIn.value, allDay: allDayBox.checked,
      start: allDayBox.checked ? '' : startIn.value,
      end: allDayBox.checked ? '' : endIn.value,
      place: placeIn.value.trim(), note: noteIn.value.trim(),
      repeat: repeatSel.value, until,
    };
    if (existing) {
      const at = customEvents.findIndex(x => x.id === existing.id);
      if (at >= 0) customEvents[at] = next; else customEvents.push(next);
    } else {
      if (customEvents.length >= CUSTOM_EVENTS_MAX) { status.textContent = `You can keep up to ${CUSTOM_EVENTS_MAX} personal events.`; return; }
      customEvents.push(next);
    }
    await saveCustomEvents();
    done();
  };

  remove.onclick = async () => {
    if (!existing) return;
    const at = customEvents.findIndex(x => x.id === existing.id);
    if (at < 0) { ctl.close(); return; }
    const [removed] = customEvents.splice(at, 1);
    await saveCustomEvents();
    done();
    showUndoToast(`Deleted “${removed.title}” from your calendar.`, async () => {
      customEvents.splice(Math.min(at, customEvents.length), 0, removed);
      await saveCustomEvents();
      customEventsChanged();
    });
  };

  ctl.dialog.append(form);
  titleIn.focus?.();
  return ctl;
}
