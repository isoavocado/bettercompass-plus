// Widget registry. Each widget type has:
//   label, w (default width in 12 columns), minW, defaults (its config),
//   fields (declarative settings UI), render(body, config, ctx) -> dispose()
// ctx = { id, actions (header slot for buttons), show(viewId) }

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const parseLocalDate = s => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};

// ---------- week numbers ----------
// ISO-8601 week of the year (weeks start Monday; week 1 contains the first Thursday).
const isoWeek = d => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
};

// 'year' = week of the year; 'custom' = counted from the week containing cfg.weekOne (e.g. the start of term).
function weekNumberFor(cfg, d) {
  if (cfg.weekNumber !== 'custom') return isoWeek(d);
  const first = parseLocalDate(cfg.weekOne);
  if (!first) return null;
  const n = Math.floor(Math.round((mondayOf(d) - mondayOf(first)) / 864e5) / 7) + 1;
  return n >= 1 ? n : null;                              // before week 1 there is nothing to show
}

function weekBadgeText(cfg, start, end) {
  if (cfg.weekNumber === 'off') return '';
  // real term dates from Compass; until they have loaded (or if Compass can't be reached) this shows the week of the year
  if (cfg.weekNumber === 'term' && termsState.list?.length) return termBadgeText(termsState.list, start, end);
  const a = weekNumberFor(cfg, start), b = weekNumberFor(cfg, end);
  if (a == null && b == null) return '';
  if (a == null || a === b) return `Week ${b ?? a}`;
  if (b == null) return `Week ${a}`;
  return `Weeks ${a}–${b}`;
}

// per-widget runtime state that should survive a re-render but not a reload (e.g. which week you're viewing)
const widgetRuntime = new Map();
const rt = id => {
  if (!widgetRuntime.has(id)) widgetRuntime.set(id, { offset: 0 });
  return widgetRuntime.get(id);
};

// ---------- timetable range ----------
const MAX_RANGE_DAYS = 42;

function dateRangeFor(cfg, offset) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (cfg.mode === 'days') {
    const n = clamp(Math.round(Number(cfg.days)) || 5, 1, 14);
    const start = addDays(today, offset * n);
    return { start, end: addDays(start, n - 1) };
  }
  if (cfg.mode === 'range') {
    const s = parseLocalDate(cfg.start), e = parseLocalDate(cfg.end);
    if (s && e && e >= s) {
      const len = Math.min(MAX_RANGE_DAYS, Math.round((e - s) / 864e5) + 1);
      const start = addDays(s, offset * len);
      return { start, end: addDays(start, len - 1) };
    }
  }
  const start = addDays(startWeek(), offset * 7);       // default: Mon-Fri week
  return { start, end: addDays(start, 4) };
}

// ---------- up next ----------
const minsText = ms => {
  const m = Math.max(0, Math.round(ms / 60000));
  return m < 60 ? `in ${m} min` : `in ${Math.floor(m / 60)} h ${m % 60} min`;
};

function upNextNodes(events) {
  const now = new Date();
  const today = events.map(normalise)
    .filter(i => !i.allDay && !i.hidden && !(i.cancelled && settings.timetable.cancelled === 'hide') && dayKey(i.start) === dayKey(now))
    .sort((a, b) => a.start - b.start);

  const current = today.filter(i => i.start <= now && now < i.finish);
  const later = today.filter(i => i.start > now);
  const nextStart = later.length ? Math.min(...later.map(i => +i.start)) : null;
  const next = later.filter(i => +i.start === nextStart);   // overlaps start together

  const group = (label, list, note) => {
    const g = el('div', 'upgroup');
    g.append(el('h4', 'group-label', label));
    const row = el('div', 'slot');
    for (const i of list) {
      const c = buildCard(i);
      c.append(el('div', 'countdown', note(i)));
      row.append(c);
    }
    g.append(row);
    return g;
  };

  const out = [];
  if (current.length) out.push(group('Now', current, i => `Ends ${minsText(i.finish - now)}`));
  if (next.length) out.push(group('Next', next, i => `Starts ${minsText(i.start - now)}`));
  if (!out.length) out.push(el('p', 'status', today.length ? 'No more classes today.' : 'No classes today.'));
  return out;
}

// ---------- countdown ----------
// Whole days are counted on the calendar (so 11 pm tonight -> midnight is "1 day"), skipping Sat/Sun when asked.
function countdownInfo(cfg, now) {
  const day = parseLocalDate(cfg.date);
  if (!day) return null;
  const tm = /^(\d{1,2}):(\d{2})$/.exec(cfg.time || '');
  const target = new Date(day.getFullYear(), day.getMonth(), day.getDate(), tm ? +tm[1] : 0, tm ? +tm[2] : 0);
  const today = startOfDay(now);
  const calDays = Math.round((day - today) / 864e5);

  let n = Math.abs(calDays);
  if (cfg.weekdaysOnly && n) {                          // days in (earlier, later] that are Mon-Fri
    const earlier = calDays > 0 ? today : day;
    n = 0;
    for (let i = 1, len = Math.abs(calDays); i <= len; i++) if (![0, 6].includes(addDays(earlier, i).getDay())) n++;
  }
  const noun = cfg.weekdaysOnly ? (n === 1 ? 'school day' : 'school days') : (n === 1 ? 'day' : 'days');
  const name = (cfg.name || '').trim();
  const dateText = target.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    + (tm ? ` · ${hm(target)}` : '');

  let big, unit, label;
  if (calDays > 0) { big = String(n); unit = `${noun} to go`; label = name ? `until ${name}` : ''; }
  else if (calDays === 0) { big = 'Today'; unit = ''; label = name; }
  else { big = String(n); unit = `${noun} ago`; label = name ? `since ${name}` : ''; }

  let precise = '';
  const ms = target - now;
  if (cfg.showTime && ms > 0) {
    const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60);
    precise = [d ? `${d} d` : '', (d || h) ? `${h} h` : '', `${m % 60} min`].filter(Boolean).join(' ');
  }
  return { big, unit, name: label, dateText, precise };
}

// "Compass can't be reached" banner shown above a timetable that came from the saved copy
function offlineNotice(savedAt, retry) {
  const box = el('div', 'offline-note');
  box.setAttribute('role', 'status');
  const saved = new Date(savedAt);
  const when = saved.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + hm(saved);
  const text = el('span', '', `${navigator.onLine === false ? "You're offline" : "Compass can't be reached"}, so this is the timetable saved on ${when}. Lessons may have changed since.`);
  const btn = el('button', 'btn small', 'Try again');
  btn.onclick = retry;
  box.append(text, btn);
  return box;
}

// ---------- registry ----------
const WIDGETS = {
  upnext: {
    label: 'Up next', w: 8, minW: 3, h: 7, minH: 3, defaults: {}, fields: [],
    render(body) {
      const box = el('div', 'up-next-body');
      body.append(box);
      let dead = false;
      const draw = async () => {
        try {
          const events = await getWeekEvents(mondayOf(new Date()));
          if (dead) return;
          box.replaceChildren(...upNextNodes(events));
        } catch (err) {
          if (!dead) box.replaceChildren(el('p', 'status', `Could not load (${err.message}).`));
        }
      };
      draw();
      const timer = setInterval(draw, 30000);               // keep countdowns fresh
      return () => { dead = true; clearInterval(timer); };
    },
  },

  news: {
    label: 'News feed', w: 4, minW: 3, h: 8, minH: 3,
    defaults: { count: 3, savedOnly: false, preview: false },
    fields: [
      { key: 'count', label: 'Items to show', type: 'number', min: 1, max: 20 },
      { key: 'savedOnly', label: 'Saved items only', type: 'checkbox' },
      { key: 'preview', label: 'Show a text preview', type: 'checkbox' },
    ],
    render(body, cfg, ctx) {
      const list = el('div', 'news-mini');
      const state = rt(ctx.id);
      state.open ??= new Set();                           // expanded posts survive a re-render
      const open = el('button', 'btn small', 'Open News feed');
      open.onclick = () => ctx.show('news');
      body.append(list, open);
      let dead = false;
      (async () => {
        try {
          const n = clamp(Math.round(Number(cfg.count)) || 3, 1, 20);
          const items = normaliseFeed(await getFeed(!!cfg.savedOnly)).slice(0, n);
          if (dead) return;
          list.replaceChildren(...(items.length
            ? items.map(i => expandableMini(i, {
                preview: !!cfg.preview, open: state.open.has(i.id),
                onToggle: o => { if (o) state.open.add(i.id); else state.open.delete(i.id); },
              }))
            : [el('p', 'status', cfg.savedOnly ? 'No saved items.' : 'No news.')]));
        } catch (err) {
          if (!dead) list.replaceChildren(el('p', 'status', `Could not load (${err.message}).`));
        }
      })();
      return () => { dead = true; };
    },
  },

  tasks: {
    label: 'Tasks due', w: 4, minW: 3, h: 8, minH: 3,
    defaults: { count: 5, within: '14', includeOverdue: true },
    fields: [
      { key: 'count', label: 'Items to show', type: 'number', min: 1, max: 15 },
      { key: 'within', label: 'Due within', type: 'select',
        options: [['7', '7 days'], ['14', '14 days'], ['30', '30 days'], ['0', 'Any time']] },
      { key: 'includeOverdue', label: 'Include overdue (last 30 days)', type: 'checkbox' },
    ],
    render(body, cfg, ctx) {
      const list = el('div', 'news-mini');
      const open = el('button', 'btn small', 'Open Learning tasks');
      open.onclick = () => ctx.show('tasks');
      body.append(list, open);
      let dead = false;
      (async () => {
        try {
          // newest due date first, so upcoming work is on the first page
          const data = await getTasks({ limit: 30, sort: TASK_SORT_DUE });
          if (dead) return;
          const now = Date.now();
          const within = Number(cfg.within) || 0;
          const n = clamp(Math.round(Number(cfg.count)) || 5, 1, 15);
          const tasks = normaliseTasks(data, cachedUserId)
            .filter(t => !t.submitted && t.due)
            .filter(t => t.due >= now
              ? (!within || t.due - now <= within * 864e5)
              : cfg.includeOverdue !== false && now - t.due <= 30 * 864e5)
            .sort((a, b) => a.due - b.due)
            .slice(0, n);
          list.replaceChildren(...(tasks.length ? tasks.map(t => {
            const row = el('div', 'feed-mini');
            row.append(
              el('div', 'feed-title', t.name),
              el('div', 'feed-meta', [t.subject || t.group, dueShort(t, now)].filter(Boolean).join(' · '))
            );
            if (t.overdue) row.classList.add('overdue');
            return row;
          }) : [el('p', 'status', 'Nothing due. 🎉')]));
        } catch (err) {
          if (!dead) list.replaceChildren(el('p', 'status', `Could not load (${err.message}).`));
        }
      })();
      return () => { dead = true; };
    },
  },

  timetable: {
    label: 'Timetable', w: 12, minW: 4, h: 20, minH: 8,
    defaults: { mode: 'week', days: 5, start: '', end: '', skipWeekends: true, weekNumber: 'term', weekOne: '' },
    fields: [
      { key: 'mode', label: 'Range', type: 'select',
        options: [['week', 'Week (Mon–Fri)'], ['days', 'Next N days'], ['range', 'Custom dates']] },
      { key: 'days', label: 'Number of days', type: 'number', min: 1, max: 14, showIf: c => c.mode === 'days' },
      { key: 'start', label: 'From', type: 'date', showIf: c => c.mode === 'range' },
      { key: 'end', label: `To (max ${MAX_RANGE_DAYS} days)`, type: 'date', showIf: c => c.mode === 'range' },
      { key: 'skipWeekends', label: 'Hide empty weekends', type: 'checkbox', showIf: c => c.mode !== 'week' },
      { key: 'weekNumber', label: 'Week number', type: 'select',
        options: [['off', 'Hidden'], ['term', 'Week of the school term'], ['year', 'Week of the year'], ['custom', 'Counted from a start date']] },
      { key: 'weekOne', label: 'Week 1 starts (e.g. term start)', type: 'date', showIf: c => c.weekNumber === 'custom' },
    ],
    render(body, cfg, ctx) {
      const state = rt(ctx.id);
      let dead = false, seq = 0;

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
      ctx.actions.append(label, prev, today, next);
      const content = el('div', 'tt-content');
      body.append(content);

      let shown = null;
      const paintLabel = () => {
        const { start, end } = shown;
        const wk = weekBadgeText(cfg, start, end);
        label.replaceChildren();
        if (wk) label.append(el('b', 'wk', wk));
        label.append(rangeLabel(start, end));
      };
      if (cfg.weekNumber === 'term') loadTerms().then(() => { if (!dead && shown) paintLabel(); }).catch(() => {});   // no terms: stays on week of the year

      async function draw() {
        const mine = ++seq;
        const { start, end } = dateRangeFor(cfg, state.offset);
        shown = { start, end };
        paintLabel();
        content.replaceChildren(el('p', 'status', 'Loading…'));
        try {
          const events = await getEvents(start, end);
          if (dead || mine !== seq) return;
          const view = buildView(events, start, end, { skipWeekends: cfg.skipWeekends !== false });
          content.classList.toggle('has-note', !!events.staleAt);
          content.replaceChildren(...(events.staleAt ? [offlineNotice(events.staleAt, () => { eventCache.clear(); draw(); }), view] : [view]));
        } catch (err) {
          if (dead || mine !== seq) return;
          console.error('[Compass Timetable]', err);
          content.classList.remove('has-note');
          content.replaceChildren(el('p', 'status', navigator.onLine === false
            ? "You're offline and there is no saved timetable for this period yet. It will load when you are back online."
            : `Could not load timetable (${err.message}).`));
        }
      }
      const onOnline = () => { if (content.classList.contains('has-note')) { eventCache.clear(); draw(); } };   // back online: refresh a saved copy
      addEventListener('online', onOnline);

      prev.onclick = () => { state.offset -= 1; draw(); };
      next.onclick = () => { state.offset += 1; draw(); };
      today.onclick = () => { state.offset = 0; draw(); };
      draw();
      return () => { dead = true; removeEventListener('online', onOnline); };
    },
  },

  countdown: {
    label: 'Countdown', w: 4, minW: 3, h: 6, minH: 3,
    defaults: { name: '', date: '', time: '', weekdaysOnly: false, showTime: false },
    fields: [
      { key: 'name', label: 'Event name', type: 'text', placeholder: 'e.g. Summer holidays' },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'time', label: 'Time (optional)', type: 'time' },
      { key: 'weekdaysOnly', label: 'Count school days only (skip weekends)', type: 'checkbox' },
      { key: 'showTime', label: 'Show hours and minutes', type: 'checkbox' },
    ],
    render(body, cfg) {
      const box = el('div', 'cd');
      body.append(box);
      const draw = () => {
        const c = countdownInfo(cfg, new Date());
        if (!c) { box.replaceChildren(el('p', 'status', 'No date yet. Press Customise, then use the gear to pick one.')); return; }
        const nodes = [el('div', 'cd-num', c.big)];
        if (c.unit) nodes.push(el('div', 'cd-unit', c.unit));
        if (c.name) nodes.push(el('div', 'cd-name', c.name));
        nodes.push(el('div', 'cd-date', c.dateText));
        if (c.precise) nodes.push(el('div', 'cd-precise', c.precise));
        box.replaceChildren(...nodes);
      };
      draw();
      const timer = setInterval(draw, 30000);            // also rolls over at midnight
      return () => clearInterval(timer);
    },
  },

  hello: {
    label: 'Welcome', w: 12, minW: 4, h: 6, minH: 3, defaults: {}, fields: [],
    render(body) {
      const box = el('div', 'hello');
      const left = el('div', 'hello-text'), title = el('div', 'hello-title', 'Hello'), sub = el('div', 'hello-sub');
      const chips = el('div', 'hello-chips');
      left.append(title, sub);
      box.append(left, chips);
      body.append(box);
      let dead = false, lessons = [], name = '';
      const chip = (label, text) => { const c = el('div', 'hello-chip'); c.append(el('span', 'k', label), el('span', 'v', text)); return c; };
      const draw = () => {
        const now = new Date(), h = now.getHours();
        const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
        title.textContent = name ? `${part}, ${name}` : part;
        sub.textContent = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
        const live = lessons.filter(l => !l.hidden && !l.cancelled);
        const cur = live.find(l => l.start <= now && now < l.finish), next = live.find(l => l.start > now);
        const mins = Math.max(1, Math.round((next?.start - now) / 60000));
        const where = l => [l.subject, l.room].filter(Boolean).join(' · ');
        const out = [];
        if (cur) out.push(chip('Now', `${where(cur)} · until ${hm(cur.finish)}`));
        if (next) out.push(chip('Next', `${where(next)} · ${mins < 60 ? `in ${mins} min` : `at ${hm(next.start)}`}`));
        const left = live.filter(l => l.finish > now).length;
        out.push(chip('Lessons left', left ? String(left) : 'none today'));
        chips.replaceChildren(...out);
      };
      draw();
      const day = startOfDay(new Date());
      getEvents(day, day).then(raw => {
        if (dead) return;
        lessons = asList(raw).filter(e => e && !e.allDay && e.activityTypeName === 'StandardClass').map(normalise).sort((a, b) => a.start - b.start);
        draw();
      }).catch(() => {});
      resolveUserId().then(async id => normaliseUserDetails(await getUserDetails(id), id)).then(u => {
        if (dead || !u) return;
        name = (u.preferred || u.name || '').split(' ')[0];
        draw();
      }).catch(() => {});                                       // optional: without a name it just says "Good morning"
      const timer = setInterval(draw, 30000);
      return () => { dead = true; clearInterval(timer); };
    },
  },
  attendance: {
    label: 'Attendance (day)', w: 4, minW: 3, h: 20, minH: 8, defaults: {}, fields: [],
    render(body, cfg, ctx) { return mountAttendanceDay(body, ctx.actions, rt(ctx.id)); },
  },
};

// ---------- settings form (generated from a widget's `fields`) ----------
function buildSettingsForm(def, w, cb) {
  const form = el('div', 'wsettings-form');
  for (const t of ['keydown', 'keyup', 'keypress']) form.addEventListener(t, e => e.stopPropagation());
  const row = (label, input) => {
    const l = el('label', 'row');
    l.append(el('span', '', label), input);
    return l;
  };

  const draw = () => {
    form.replaceChildren();

    const title = el('input');
    title.type = 'text'; title.value = w.title; title.placeholder = def.label;
    title.oninput = () => { w.title = title.value; cb.onTitle(); };
    form.append(row('Title', title));

    for (const f of def.fields) {
      if (f.showIf && !f.showIf(w.config)) continue;

      if (f.type === 'checkbox') {
        const box = el('input');
        box.type = 'checkbox'; box.checked = !!w.config[f.key];
        box.onchange = () => { w.config[f.key] = box.checked; cb.onConfig(); };
        const l = el('label', 'row check');
        l.append(box, el('span', '', f.label));
        form.append(l);
        continue;
      }

      if (f.type === 'note') { form.append(el('p', 'set-desc', f.text)); continue; }
      if (f.type === 'button') {
        const b = el('button', 'btn small', f.label);
        b.onclick = () => { f.run(w.config); cb.onConfig(); draw(); };
        form.append(b);
        continue;
      }
      if (f.type === 'code') {                                  // a code box: updates the widget a moment after you stop typing
        const ta = el('textarea', 'code-field');
        ta.value = w.config[f.key] ?? ''; ta.rows = f.rows ?? 8; ta.spellcheck = false; ta.maxLength = f.max ?? 20000;
        if (f.placeholder) ta.placeholder = f.placeholder;
        let timer = 0;
        ta.oninput = () => { w.config[f.key] = ta.value; clearTimeout(timer); timer = setTimeout(cb.onConfig, 350); };
        const l = el('label', 'row code');
        l.append(el('span', '', f.label), ta);
        form.append(l);
        continue;
      }

      let input;
      if (f.type === 'select') {
        input = el('select');
        for (const [value, text] of f.options) {
          input.append(Object.assign(document.createElement('option'), { value, textContent: text }));
        }
        input.value = w.config[f.key];
        input.onchange = () => { w.config[f.key] = input.value; cb.onConfig(); draw(); };   // redraw: showIf may change
      } else {
        input = el('input');
        input.type = f.type;
        if (f.placeholder) input.placeholder = f.placeholder;
        if (f.min != null) input.min = f.min;
        if (f.max != null) input.max = f.max;
        input.value = w.config[f.key] ?? '';
        input.onchange = () => {
          let v = input.value;
          if (f.type === 'number') { v = clamp(Math.round(Number(v)) || f.min, f.min, f.max); input.value = v; }
          w.config[f.key] = v;
          cb.onConfig();
        };
      }
      form.append(row(f.label, input));
    }
  };
  draw();
  return form;
}
