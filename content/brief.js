// "Your brief" home widget: a few short, rule-based notes about today.
// No AI service and no extra network calls: it reuses existing Compass data and the weather fetch.

const BRIEF_HOT_C = 26;
const BRIEF_COLD_C = 16;
const BRIEF_WIND_KMH = 30;
const BRIEF_TASK_SOON_MS = 3 * 864e5;
const BRIEF_TASK_OVERDUE_MS = 7 * 864e5;
const BRIEF_TASK_PAGE = 100;
const BRIEF_TASK_MAX_PAGES = 8;
const BRIEF_RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82]);
const BRIEF_STORM_CODES = new Set([95, 96, 99]);
const BRIEF_SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
const BRIEF_DEFAULTS = {
  place: 'Melbourne', units: 'c',
  showDay: true, showWeather: true, showTasks: true, showHolidays: true, showAbsence: true,
  holidayDays: 14, absenceDays: 7,
};

const briefClamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const briefStartOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const briefDayDiff = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
const briefPlural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const briefClock = d => typeof hm === 'function' ? hm(d) : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const briefShortDate = d => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const briefLongDate = d => d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

// How long a stretch of time feels in a short sentence.
function briefRel(ms) {
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.round(m / 60)} h`;
  const d = Math.max(1, Math.floor(m / 1440));
  return briefPlural(d, 'day');
}

// ---------- weather ----------
// Open-Meteo values are already in the chosen unit (C/km/h or F/mph), so thresholds convert to match.
function briefWeatherNote(weather, units = 'c') {
  if (!weather || typeof weather !== 'object') return null;
  const f = units === 'f';
  const cur = weather.current && typeof weather.current === 'object' ? weather.current : {};
  const daily = weather.daily && typeof weather.daily === 'object' ? weather.daily : {};
  const code = v => Number(v);
  const codes = [code(cur.weather_code), code(Array.isArray(daily.weather_code) ? daily.weather_code[0] : undefined)].filter(Number.isFinite);
  const rainChance = Number(Array.isArray(daily.precipitation_probability_max) ? daily.precipitation_probability_max[0] : NaN);
  const wind = Number(cur.wind_speed_10m);
  const windUnit = (weather.current_units && weather.current_units.wind_speed_10m) || (f ? 'mph' : 'km/h');
  const hotLimit = f ? BRIEF_HOT_C * 9 / 5 + 32 : BRIEF_HOT_C;
  const coldLimit = f ? BRIEF_COLD_C * 9 / 5 + 32 : BRIEF_COLD_C;
  const windLimit = f ? BRIEF_WIND_KMH * 0.621371 : BRIEF_WIND_KMH;
  const deg = v => `${Math.round(v)}°`;

  if (codes.some(c => BRIEF_STORM_CODES.has(c))) {
    return { tone: 'storm', icon: 'storm', title: 'Stormy day', text: 'Thunderstorms are forecast. Stay inside if you can and take care travelling.' };
  }
  if (codes.some(c => BRIEF_SNOW_CODES.has(c))) {
    return { tone: 'cold', icon: 'snow', title: 'Snowy day', text: 'Snow is forecast. Dress warmly and take care on the way.' };
  }
  if (codes.some(c => BRIEF_RAIN_CODES.has(c)) || (Number.isFinite(rainChance) && rainChance >= 50)) {
    const text = Number.isFinite(rainChance) && rainChance >= 50
      ? `Rain is likely today (${Math.round(rainChance)}%). Pack an umbrella.`
      : 'It is raining. Pack an umbrella.';
    return { tone: 'rain', icon: 'rain', title: 'Rainy day', text };
  }

  const temp = Number(cur.temperature_2m), feels = Number(cur.apparent_temperature);
  const hi = Number(Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max[0] : NaN);
  const temps = [temp, feels, hi].filter(Number.isFinite);
  const hottest = Math.max(...temps);
  if (Number.isFinite(hottest) && hottest >= hotLimit) {
    const byFeels = Number.isFinite(feels) && feels >= hotLimit && feels >= hottest;
    return {
      tone: 'hot', icon: 'thermometer', title: 'Hot day',
      text: byFeels
        ? `It feels like ${deg(feels)} today. Take a water bottle and stay in the shade.`
        : `It will reach ${deg(hottest)} today. Take a water bottle and stay in the shade.`,
    };
  }
  const coldest = Math.min(...temps);
  if (Number.isFinite(coldest) && coldest < coldLimit) {
    const byFeels = Number.isFinite(feels) && feels < coldLimit;
    return {
      tone: 'cold', icon: 'thermometer', title: 'Cold day',
      text: byFeels
        ? `It feels like ${deg(feels)} right now. Grab a jumper before you head out.`
        : `It only reaches ${deg(coldest)} today. Dress warmly.`,
    };
  }
  if (Number.isFinite(wind) && wind >= windLimit) {
    return { tone: 'wind', icon: 'wind', title: 'Windy day', text: `Winds are around ${Math.round(wind)} ${windUnit}. Hold onto your hat.` };
  }
  return null;
}

// ---------- school day progress ----------
function briefDayProgress(lessons, now = new Date()) {
  if (now.getDay() === 0 || now.getDay() === 6) return null;
  const today = dayKey(now);
  const list = (Array.isArray(lessons) ? lessons : [])
    .filter(l => l && !l.cancelled && !l.allDay && !l.hidden)
    .map(l => ({ start: l.start instanceof Date ? l.start : new Date(l.start), finish: l.finish instanceof Date ? l.finish : new Date(l.finish) }))
    .filter(l => !isNaN(l.start) && !isNaN(l.finish) && l.finish > l.start && dayKey(l.start) === today)
    .sort((a, b) => a.start - b.start);
  if (!list.length) return null;
  const start = Math.min(...list.map(l => +l.start));
  const finish = Math.max(...list.map(l => +l.finish));
  const atNow = +now;
  const at = briefClamp(atNow, start, finish);
  const pct = Math.round((at - start) / (finish - start) * 100);
  return {
    pct,
    before: atNow < start, atHome: atNow >= finish,
    start: new Date(start), finish: new Date(finish),
    minsLeft: Math.max(0, Math.round((finish - atNow) / 60000)),
  };
}

function briefDayItem(progress) {
  if (!progress) return null;
  let text;
  if (progress.before) text = `School starts at ${briefClock(progress.start)}.`;
  else if (progress.atHome) text = `Home time at ${briefClock(progress.finish)}. The school day is done.`;
  else text = `${briefRel(progress.minsLeft * 60000)} until home time (${briefClock(progress.finish)}).`;
  return { id: 'day', tone: 'day', icon: 'timer', title: `${progress.pct}% through the school day`, text, pct: progress.pct };
}

// ---------- tasks due soon ----------
function briefDueWhen(due, now) {
  const diff = due - now;
  if (diff < 0) return `overdue by ${briefRel(-diff)}`;
  const days = briefDayDiff(now, due);
  const time = briefClock(due);
  if (days === 0) return `due today at ${time}`;
  if (days === 1) return `due tomorrow at ${time}`;
  return `due ${due.toLocaleDateString(undefined, { weekday: 'short' })} at ${time}`;
}

function briefTaskNote(tasks, now = new Date()) {
  const list = (Array.isArray(tasks) ? tasks : [])
    .filter(t => t && !t.submitted && !t.hidden && !t.dismissed && t.due)
    .map(t => ({ ...t, due: t.due instanceof Date ? t.due : new Date(t.due) }))
    .filter(t => !isNaN(t.due));
  const t0 = +now;
  const done = new Set();
  const unique = list.filter(t => { const k = String(t.id ?? `${t.name}|${t.due}`); if (done.has(k)) return false; done.add(k); return true; });
  const soon = unique.filter(t => +t.due >= t0 && +t.due <= t0 + BRIEF_TASK_SOON_MS).sort((a, b) => a.due - b.due);
  const overdue = unique.filter(t => +t.due < t0 && +t.due >= t0 - BRIEF_TASK_OVERDUE_MS).sort((a, b) => a.due - b.due);
  const all = [...overdue, ...soon];
  if (!all.length) return null;
  const n = all.length, over = overdue.length, upcoming = soon.length;
  const title = over && upcoming ? `${n} tasks need attention`
    : over ? `${over} overdue task${over === 1 ? '' : 's'}`
      : `${upcoming} task${upcoming === 1 ? '' : 's'} due soon`;
  const lines = all.slice(0, 2).map(t => {
    const subject = t.subject || t.group || '';
    return `${t.name || 'Task'}${subject ? ` · ${subject}` : ''} — ${briefDueWhen(t.due, now)}`;
  });
  if (n > 2) lines.push(`+ ${n - 2} more`);
  return { id: 'tasks', tone: 'task', icon: 'tasks', title, lines };
}

// ---------- school holidays ----------
function briefHolidayNote(terms, now = new Date(), horizonDays = 14) {
  const list = Array.isArray(terms) ? terms : [];
  if (!list.length) return null;
  const today = briefStartOfDay(now);
  const brk = nextBreak(list, now);
  if (!brk) return null;
  if (today >= brk.start) {
    if (!brk.next) {
      return { id: 'holidays', tone: 'holiday', icon: 'holiday', title: 'School holidays', text: `You are on the ${brk.name.toLowerCase()} now. The dates for next term are not published yet.` };
    }
    const days = dayDiff(today, brk.next.start);
    const startText = `${brk.next.name} starts in ${briefPlural(days, 'day')} (${briefLongDate(brk.next.start)}).`;
    return { id: 'holidays', tone: 'holiday', icon: 'holiday', title: 'School holidays', text: `You are on the ${brk.name.toLowerCase()} now. ${startText}` };
  }
  const days = dayDiff(today, brk.start);
  const horizon = briefClamp(Math.round(Number(horizonDays)) || 14, 1, 60);
  if (days > horizon) return null;
  const schoolDays = weekdaysBetween(today, brk.start);
  const title = days === 1 ? `1 day until the ${brk.name.toLowerCase()}` : `${days} days until the ${brk.name.toLowerCase()}`;
  const text = `${briefPlural(schoolDays, 'school day')} left of ${brk.after.name}. It ends on ${briefLongDate(brk.after.finish)}.`;
  return { id: 'holidays', tone: 'holiday', icon: 'holiday', title, text };
}

// ---------- recent absence ----------
const briefHalfAbsent = h => {
  if (!h) return false;
  const desc = String(h.desc || '');
  if (/not marked|unmarked/i.test(desc)) return false;
  return h.tone === 'bad' || /absent/i.test(desc);
};

function briefAbsenceNote(halfDays, now = new Date(), lookbackDays = 7) {
  const today = briefStartOfDay(now);
  const look = briefClamp(Math.round(Number(lookbackDays)) || 7, 1, 30);
  const byDate = new Map();
  for (const row of Array.isArray(halfDays) ? halfDays : []) {
    if (!row || !row.date) continue;
    const date = row.date instanceof Date ? row.date : new Date(row.date);
    if (isNaN(date)) continue;
    const diff = briefDayDiff(date, today);
    if (diff < 0 || diff > look) continue;
    const halves = [];
    if (briefHalfAbsent(row.am)) halves.push('AM');
    if (briefHalfAbsent(row.pm)) halves.push('PM');
    if (!halves.length) continue;
    const key = dayKey(date);
    const hit = byDate.get(key) ?? { date, halves: [] };
    hit.halves.push(...halves);
    byDate.set(key, hit);
  }
  const entries = [...byDate.values()].sort((a, b) => b.date - a.date);
  if (!entries.length) return null;
  const latest = entries[0], count = entries.length;
  const period = latest.halves.includes('AM') && latest.halves.includes('PM') ? 'all day' : latest.halves.join(' and ');
  const when = briefDayDiff(latest.date, today) === 0 ? 'today' : `on ${briefShortDate(latest.date)}`;
  let text = `You were marked absent ${when} (${period}).`;
  if (count > 1) text += ` ${count} days have an absence mark in the last ${look} days.`;
  else text += ' Check Attendance if that is not right.';
  return { id: 'absence', tone: 'absence', icon: 'attendance', title: count === 1 ? 'Recent absence' : 'Recent absences', text };
}

// ---------- greeting and full brief ----------
function briefGreeting(now = new Date(), name = '') {
  const h = now.getHours();
  const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const first = String(name || '').trim().split(/\s+/)[0] || '';
  return {
    title: first ? `${part}, ${first}` : part,
    sub: now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }),
  };
}

function briefBuild(input = {}) {
  const now = input.now instanceof Date ? input.now : new Date();
  const cfg = { ...BRIEF_DEFAULTS, ...(input.cfg && typeof input.cfg === 'object' ? input.cfg : {}) };
  const items = [];
  if (cfg.showDay !== false) {
    const item = briefDayItem(briefDayProgress(input.lessons, now));
    if (item) items.push(item);
  }
  if (cfg.showWeather !== false) {
    const item = briefWeatherNote(input.weather, cfg.units === 'f' ? 'f' : 'c');
    if (item) items.push({ id: 'weather', ...item });
  }
  if (cfg.showTasks !== false) {
    const item = briefTaskNote(input.tasks, now);
    if (item) items.push(item);
  }
  if (cfg.showHolidays !== false) {
    const item = briefHolidayNote(input.terms, now, cfg.holidayDays);
    if (item) items.push(item);
  }
  if (cfg.showAbsence !== false) {
    const item = briefAbsenceNote(input.halfDays, now, cfg.absenceDays);
    if (item) items.push(item);
  }
  if (!items.length && !input.loading) {
    items.push({ id: 'calm', tone: 'ok', icon: 'check', title: 'Nothing urgent today', text: 'No alerts for today. Check your timetable for what is on.' });
  }
  return { greeting: briefGreeting(now, input.name), items };
}

function briefPaint(box, built, loading) {
  const frag = document.createDocumentFragment();
  const head = el('div', 'brief-head');
  head.append(el('div', 'brief-greeting', built.greeting.title), el('div', 'brief-date', built.greeting.sub));
  frag.append(head);
  if (built.items.length) {
    const list = el('div', 'brief-list');
    for (const item of built.items) {
      const row = el('div', `brief-item tone-${item.tone || 'ok'}`);
      row.dataset.kind = item.id || '';
      const ic = el('span', 'brief-ic');
      ic.append(iconNode(item.icon || 'info'));
      const body = el('div', 'brief-body');
      body.append(el('div', 'brief-item-title', item.title));
      if (item.pct != null) {
        const bar = el('div', 'brief-bar');
        bar.setAttribute('role', 'progressbar');
        bar.setAttribute('aria-label', 'School day progress');
        bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100');
        bar.setAttribute('aria-valuenow', String(item.pct));
        const fill = el('i');
        fill.style.width = `${briefClamp(item.pct, 0, 100)}%`;
        bar.append(fill);
        body.append(bar);
      }
      if (item.text) body.append(el('div', 'brief-item-text', item.text));
      for (const line of item.lines || []) body.append(el('div', 'brief-item-line', line));
      row.append(ic, body);
      list.append(row);
    }
    frag.append(list);
  } else {
    frag.append(el('p', `status brief-loading`, loading ? 'Loading your brief…' : 'Nothing to show yet.'));
  }
  box.replaceChildren(frag);
}

Object.assign(WIDGETS, {
  brief: {
    label: 'Your brief', w: 6, minW: 3, h: 11, minH: 4,
    defaults: { ...BRIEF_DEFAULTS },
    fields: [
      { key: 'place', label: 'Weather place', type: 'text', placeholder: 'Suburb or city' },
      { key: 'units', label: 'Weather units', type: 'select', options: [['c', '°C · km/h'], ['f', '°F · mph']] },
      { key: 'showWeather', label: 'Show weather note', type: 'checkbox' },
      { key: 'showDay', label: 'Show day progress', type: 'checkbox' },
      { key: 'showTasks', label: 'Show tasks due soon', type: 'checkbox' },
      { key: 'showHolidays', label: 'Show holiday countdown', type: 'checkbox' },
      { key: 'showAbsence', label: 'Show recent absence', type: 'checkbox' },
      { key: 'holidayDays', label: 'Holiday notice days', type: 'number', min: 1, max: 60 },
      { key: 'absenceDays', label: 'Absence lookback days', type: 'number', min: 1, max: 30 },
    ],
    render(body, cfg, ctx) {
      const wrap = el('div', 'brief');
      body.append(wrap);
      const c = { ...BRIEF_DEFAULTS, ...(cfg && typeof cfg === 'object' ? cfg : {}) };
      const units = c.units === 'f' ? 'f' : 'c';
      const state = { name: '', weather: null, tasks: null, terms: null, lessons: null, halfDays: null };
      let dead = false, pending = 0, shownDay = dayKey(new Date());
      const refresh = el('button', 'btn small');
      refresh.type = 'button';
      refresh.append(iconNode('refresh'));
      refresh.title = 'Refresh brief';
      refresh.setAttribute('aria-label', 'Refresh brief');
      ctx.actions.append(refresh);

      const draw = () => {
        if (dead) return;
        const loading = pending > 0;
        refresh.disabled = loading;
        briefPaint(wrap, briefBuild({ ...state, now: new Date(), cfg: c, loading }), loading);
      };

      const loadName = async () => {
        try {
          const id = await resolveUserId();
          if (!id) return;
          const u = normaliseUserDetails(await getUserDetails(id), id);
          if (dead || !u) return;
          state.name = (u.preferred || u.name || '').split(' ')[0] || '';
          draw();
        } catch { /* the greeting works without a name */ }
      };

      const loadWeather = async force => {
        const place = String(c.place ?? '').trim();
        if (!place) { state.weather = null; return; }
        try {
          const loc = await wxLocate(place);
          const data = await wxForecast(loc, units === 'f', !!force);
          if (!dead) state.weather = data;
        } catch (err) {
          state.weather = null;
          throw err;
        }
      };

      const taskRows = d => Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : [];
      const loadTaskRecords = async force => {
        // Ascending due date puts the near window first; extra pages cover students with many tasks.
        const opts = { limit: BRIEF_TASK_PAGE, sort: TASK_SORT_DUE_ASC };
        const first = force ? await fetchTasks({ ...opts, page: 1 }) : await getTasks(opts);
        const raw = taskRows(first);
        if (raw.length < BRIEF_TASK_PAGE) return raw;
        const seen = new Set(raw.map(t => t?.id).filter(id => id != null));
        for (let page = 2; page <= BRIEF_TASK_MAX_PAGES; page++) {
          const batch = taskRows(await fetchTasks({ ...opts, page }));
          let added = 0;
          for (const t of batch) {
            if (t?.id != null) { if (seen.has(t.id)) continue; seen.add(t.id); }
            raw.push(t); added++;
          }
          if (batch.length < BRIEF_TASK_PAGE || (!added && batch.length)) break;
        }
        return raw;
      };

      const loadTasks = async force => {
        try {
          if (typeof ensureDismissedLoaded === 'function') await ensureDismissedLoaded();
          const data = await loadTaskRecords(force);
          if (!dead) state.tasks = normaliseTasks(data, cachedUserId);
        } catch (err) {
          state.tasks = null;
          throw err;
        }
      };

      const loadHolidays = async force => {
        try {
          const list = await loadTerms(!!force);
          if (!dead) state.terms = list;
        } catch (err) {
          state.terms = null;
          throw err;
        }
      };

      const loadEvents = async force => {
        try {
          if (force && typeof eventCache !== 'undefined' && eventCache.clear) eventCache.clear();
          const d = startOfDay(new Date());
          const raw = await getEvents(d, d);
          if (!dead) {
            state.lessons = asList(raw)
              .filter(e => e && !e.allDay && e.activityTypeName === 'StandardClass')
              .map(normalise);
          }
        } catch (err) {
          state.lessons = null;
          throw err;
        }
      };

      const loadAbsences = async force => {
        try {
          if (force && typeof invalidateAttendance === 'function') invalidateAttendance();
          const now = new Date(), year = now.getFullYear();
          const look = briefClamp(Math.round(Number(c.absenceDays)) || 7, 1, 30);
          const years = [year];
          if (now.getMonth() === 0 && now.getDate() <= look + 2) years.unshift(year - 1);
          const raws = await Promise.all(years.map(y => getHalfDays(y)));
          if (!dead) state.halfDays = raws.flatMap(raw => normaliseHalfDays(raw));
        } catch (err) {
          state.halfDays = null;
          throw err;
        }
      };

      const runLoads = async force => {
        if (pending > 0) return;                        // one refresh at a time
        pending = 0;
        shownDay = dayKey(new Date());
        const jobs = [];
        const add = (on, fn) => {
          if (!on) return;
          pending++;
          jobs.push((async () => {
            try { await fn(); } catch { /* hide only the part that failed */ }
            finally { pending--; draw(); }
          })());
        };
        add(c.showDay !== false, () => loadEvents(force));
        add(c.showWeather !== false && !!String(c.place ?? '').trim(), () => loadWeather(force));
        add(c.showTasks !== false, () => loadTasks(force));
        add(c.showHolidays !== false, () => loadHolidays(force));
        add(c.showAbsence !== false, () => loadAbsences(force));
        draw();
        await Promise.all(jobs);
        if (!dead) draw();
      };

      refresh.onclick = () => { if (!dead) runLoads(true); };
      loadName();
      runLoads(false);

      const tick = () => {
        if (dead) return;
        if (dayKey(new Date()) !== shownDay) { runLoads(false); return; }
        draw();
      };
      const tickTimer = setInterval(tick, 30000);
      let weatherTimer = 0;
      if (c.showWeather !== false && String(c.place ?? '').trim()) {
        weatherTimer = setInterval(() => {
          if (dead || pending > 0) return;
          loadWeather(true).then(() => { if (!dead) draw(); }).catch(() => { if (!dead) draw(); });
        }, 5 * 60 * 1000);
      }
      return () => { dead = true; clearInterval(tickTimer); clearInterval(weatherTimer); };
    },
  },
});
