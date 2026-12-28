const el = (tag, cls = '', text = '') =>
  Object.assign(document.createElement(tag), { className: cls, textContent: text });

// A centered, animated loading indicator for pages and panels.
const loadingIndicator = (text = 'Loading…') => {
  const box = el('span', 'loading-indicator');
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'polite');
  const spin = el('span', 'loading-spinner');
  spin.setAttribute('aria-hidden', 'true');
  box.append(spin, el('span', 'loading-text', text));
  return box;
};

const hour12Opt = () => {
  const f = settings.timetable.timeFormat;
  return f === '12h' ? { hour12: true } : f === '24h' ? { hour12: false } : {};
};
const hm = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', ...hour12Opt() });
const hms = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit', ...hour12Opt() });
const hourLabel = h => new Date(2000, 0, 1, h % 24).toLocaleTimeString([], { hour: 'numeric', ...hour12Opt() });
const safeColour = c => (c && CSS.supports('color', c)) ? c : null;

// ---- cancelled lessons ----
// A normal lesson has runningStatus 1. Anything else on a class counts as not running, and any
// "cancelled" wording in the title/comment does too. statusSeen feeds the diagnostics in Settings.
const statusSeen = new Map();       // 'Type:status' -> example
const subjectsSeen = new Map();     // subjectKey -> { name, bg, fg }

function isCancelledEvent(e) {
  const text = [e.longTitle, e.comment, e.description, e.periodComment].filter(Boolean).join(' ');
  if (/\bcancel+ed\b/i.test(text)) return true;
  const rs = e.runningStatus;
  return e.activityTypeName === 'StandardClass' && rs != null && !(rs === true || Number(rs) === 1);
}

// The subject's colours: what you set for it, else Compass's own, optionally re-toned to the palette (Settings > Colours)
function subjectColours(key, mine, origBg, origFg) {
  const own = { bg: safeColour(mine.bg), fg: safeColour(mine.fg) };
  const base = palRetint(key, origBg, origFg);
  return { bg: own.bg ?? base.bg, fg: own.fg ?? base.fg };
}

// Mixes two colours: `amount` is how much of `over` goes into `base` (0..1).
function mixColours(base, over, amount) {
  const a = palHexToRgb(base).map(v => v * 255);
  const b = palHexToRgb(over).map(v => v * 255);
  if (!a || !b || a.some(Number.isNaN)) return base;
  const t = Math.max(0, Math.min(1, amount));
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

// What a lesson card actually looks like: the theme's own card colour with the subject's
// colour washed over it. The text and the accent have to follow *this*, not the pure
// subject colour: a bright subject over a dark card is still a dark card, and dark text
// on it cannot be read.
function lessonCardColours(tint, tintPct, subjectFg) {
  const cardHex = /^#[0-9a-f]{6}$/i.test(themeColours.card || '') ? themeColours.card : '#f5f6f8';
  if (!tint || !/^#[0-9a-f]{6}$/i.test(String(tint))) {
    return { fg: 'var(--text)', accent: null };
  }
  const bg = mixColours(cardHex, tint, tintPct / 100);
  const fg = palOn(bg);
  // The strip down the side keeps the subject's own colour when it can actually be seen
  // against the card; otherwise it falls back to the readable contrast colour.
  let accent = fg;
  if (subjectFg && /^#[0-9a-f]{6}$/i.test(String(subjectFg))) {
    try { if (palContrast(subjectFg, bg) >= 1.6) accent = subjectFg; } catch (err) { /* keep the fallback */ }
  }
  return { bg, fg, accent };
}

function normalise(e) {
  const subjectKey = e.subjectLongName || e.title || '';
  const mgr = e.managers?.[0];
  const teacherKey = mgr?.managerImportIdentifier ?? '';
  const teacherId = mgr?.managerUserId ?? null;
  noteTeacher(teacherId, teacherKey);                 // lets the news feed reuse teacher nicknames
  const s = custom.subjects[subjectKey] ?? {};
  const origBg = safeColour(e.backgroundColor);
  const origFg = safeColour(e.textColor);
  const start = new Date(e.start);
  if (isNaN(start)) start.setTime(Date.now());   // a malformed date must not become an Invalid Date cell

  if (!e._sample) {                                    // the Settings preview uses made-up events
    const sk = `${e.activityTypeName}: ${e.runningStatus ?? 'none'}`;
    if (!statusSeen.has(sk)) statusSeen.set(sk, `${e.subjectLongName || e.title || '?'}, ${dayKey(start)}`);
    if (subjectKey && !e.allDay && e.activityTypeName === 'StandardClass' && !subjectsSeen.has(subjectKey)) {
      subjectsSeen.set(subjectKey, { name: subjectKey, bg: origBg, fg: origFg });
    }
  }

  return {
    id: e.instanceId,
    start,
    finish: new Date(e.finish),
    allDay: e.allDay,
    type: e.activityTypeName,
    activityId: e.activityId ?? null,
    period: e.period,
    code: e.title,
    room: e.locations?.[0]?.locationName ?? '',
    roomIds: (e.locations ?? []).map(l => l.locationId).filter(v => v != null),
    subjectKey, teacherKey, teacherId,
    origSubject: e.subjectLongName || e.title || '',
    subject: s.nick || e.subjectLongName || e.title || '',
    teacher: getTeacherNick(teacherId, teacherKey) || teacherKey,
    ...subjectColours(subjectKey, s, origBg, origFg),
    hidden: !!s.hide,
    cancelled: isCancelledEvent(e),
    status: e.runningStatus ?? null,
    customId: e.customId ?? null,
  };
}

function buildCard(i) {
  const cfg = settings.timetable;
  const f = cfg.fields;
  const greyed = i.cancelled && cfg.cancelled === 'grey';
  const isCustom = !!i.customId;
  const card = el('article', 'period' + (greyed ? ' cancelled' : '') + (i.allDay ? ' allday' : '') + (isCustom ? ' custom-event' : ''));
  const highlight = settings.appearance.highlightSubject?.trim();
  if (highlight && normKey(i.subject).includes(normKey(highlight))) card.classList.add('subject-highlight');
  if (i.bg) card.style.setProperty('--tint', i.bg);
  card.style.setProperty('--tint-pct', cfg.tint + '%');
  // A lesson is tinted with its subject's colour, so its text has to follow that colour: dark text on a
  // bright subject colour, light text on a dark one. The card is really the theme's own colour with a
  // wash of the subject's over it, so the contrast is worked out from that mixed colour: a bright
  // subject over a dark card is still dark, and dark text on it cannot be read.
  const tone = lessonCardColours(i.bg, cfg.tint, i.fg);
  card.style.setProperty('--card-fg', tone.fg);
  if (tone.accent) card.style.setProperty('--accent-card', tone.accent);
  else if (i.fg) card.style.setProperty('--accent-card', i.fg);
  card.dataset.id = i.id;
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  if (!isCustom) card.addEventListener('contextmenu', ev => openMenu(ev, i));
  const open = () => { if (isCustom) openCustomEventDialog?.(card.getRootNode(), { id: i.customId }); else openLesson(i, card); };
  card.addEventListener('click', ev => { if (!ev.target.closest('a')) open(); });
  card.addEventListener('keydown', ev => {
    if (ev.target !== card || (ev.key !== 'Enter' && ev.key !== ' ')) return;
    ev.preventDefault();
    open();
  });

  const range = i.allDay ? 'All day' : `${hm(i.start)} – ${hm(i.finish)}`;
  const timeText = [greyed ? 'Cancelled' : '', (f.time || i.allDay) ? range : '', f.period ? i.period : '']
    .filter(Boolean).join(' · ');
  const title = i.room && f.room ? `${i.subject} in ${i.room}` : i.subject;
  const metaText = [f.code ? i.code : '', f.teacher ? i.teacher : ''].filter(Boolean).join(' · ');

  if (timeText) card.append(el('div', 'time', timeText));
  card.append(el('div', 'title', title));
  const durMin = (i.finish - i.start) / 60000;
  // short lessons (e.g. 20-minute homeroom) keep the subject + time readable instead of the metadata
  if (metaText && (i.allDay || durMin >= 45)) card.append(el('div', 'meta', metaText));
  card.title = [i.subject, range, i.room, i.teacher, greyed ? 'Cancelled' : ''].filter(Boolean).join('\n');
  return card;
}

function rangeLabel(start, end) {
  const fmt = { day: 'numeric', month: 'short' };
  if (dayKey(start) === dayKey(end)) {
    return start.toLocaleDateString(undefined, { weekday: 'short', ...fmt });
  }
  return `${start.toLocaleDateString(undefined, fmt)} – ${end.toLocaleDateString(undefined, fmt)}`;
}
const weekLabel = monday => rangeLabel(monday, addDays(monday, 4));

// Group events that overlap in time (items must be sorted by start).
// Back-to-back events (one ends exactly when the next starts) are NOT grouped.
function clusterOverlaps(items) {
  const groups = [];
  let current = null, currentEnd = 0;
  for (const i of items) {
    if (i.allDay) { groups.push([i]); current = null; continue; }
    if (current && i.start < currentEnd) {
      current.push(i);
      currentEnd = Math.max(currentEnd, i.finish);
    } else {
      current = [i];
      currentEnd = +i.finish;
      groups.push(current);
    }
  }
  return groups;
}

const minsOf = d => d.getHours() * 60 + d.getMinutes();
const fmtGap = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`;
const pct = v => `${Math.round(v * 1000) / 1000}%`;

// Time-scaled timetable: every lesson sits at its real time and is as tall as it is long, so gaps are
// breaks and short lessons look short. Positions are percentages of one shared hour range, so with
// settings.timetable.fit the whole day always fits the available height (it scrolls below the minimum).
// One column per day from start to end (inclusive); empty weekends are skipped when skipWeekends is set.
function buildView(events, start, end, { skipWeekends = true } = {}) {
  const cfg = settings.timetable;
  const items = events.map(normalise)
    .filter(i => !i.hidden && !(i.cancelled && cfg.cancelled === 'hide'))
    .sort((a, b) => a.start - b.start);

  const byDay = new Map();
  for (const i of items) {
    const k = dayKey(i.start);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(i);
  }

  const keys = [];
  for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
    const k = dayKey(d);
    const weekend = d.getDay() === 0 || d.getDay() === 6;
    if (skipWeekends && weekend && !byDay.has(k)) continue;
    keys.push(k);
  }
  for (const k of byDay.keys()) if (!keys.includes(k)) keys.push(k);   // events just outside the range
  keys.sort();

  if (!keys.length) return el('p', 'status', 'No weekdays in this range.');

  // ---- shared hour range ----
  for (const i of items) {
    if (i.allDay) continue;
    i._s = minsOf(i.start);
    i._f = Math.max(dayKey(i.finish) === dayKey(i.start) ? minsOf(i.finish) : 1440, i._s + 1);
  }
  const timedAll = items.filter(i => !i.allDay);
  let lo, hi;
  if (cfg.hours === 'custom') { lo = cfg.startHour * 60; hi = cfg.endHour * 60; }
  else if (timedAll.length) {
    lo = Math.floor(Math.min(...timedAll.map(i => i._s)) / 60) * 60;
    hi = Math.ceil(Math.max(...timedAll.map(i => i._f)) / 60) * 60;
  } else { lo = 8 * 60; hi = 15 * 60; }
  if (hi - lo < 60) hi = lo + 60;
  const total = hi - lo;

  const root = el('div', 'tt ' + (cfg.fit ? 'fit' : 'fixed'));
  root.dataset.start = String(lo);
  root.dataset.end = String(hi);
  root.style.setProperty('--cols', String(keys.length));
  root.style.setProperty('--axis-w', cfg.showAxis ? '3.4em' : '0px');

  const heads = el('div', 'tt-heads');
  heads.append(el('div', 'tt-corner'));
  const main = el('div', 'tt-main');
  const axis = el('div', 'tt-axis');
  main.append(axis);
  root.append(heads, main);
  if (cfg.fit) main.style.minHeight = `${cfg.minPxPerHour * total / 60}px`;
  else main.style.height = `${cfg.pxPerHour * total / 60}px`;

  // hour lines + labels
  const labels = [];
  const lines = el('div', 'tt-lines');
  for (let m = Math.ceil(lo / 60) * 60; m <= hi; m += 60) {
    const top = pct((m - lo) / total * 100);
    if (cfg.gridLines) { const l = el('div', 'tt-line'); l.style.top = top; lines.append(l); }
    if (cfg.showAxis) {
      const t = el('div', 'tt-hour', hourLabel(m / 60));
      t.style.top = top;
      axis.append(t);
      labels.push([m, t]);
    }
  }
  main.append(lines);

  // ---- day columns ----
  const todayKey = dayKey(new Date());
  let nowLine = null;
  for (const k of keys) {
    const isToday = k === todayKey;
    const day = new Date(k + 'T00:00');
    const head = el('div', 'tt-dayhead' + (isToday ? ' today' : ''));
    head.append(el('h3', '', day.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })));

    const list = byDay.get(k) ?? [];
    const allDay = list.filter(i => i.allDay);
    if (allDay.length) {
      const strip = el('div', 'tt-allday');
      for (const i of allDay) strip.append(buildCard(i));
      head.append(strip);
    }
    heads.append(head);

    const col = el('section', 'tt-col' + (isToday ? ' today' : ''));
    const timed = list.filter(i => !i.allDay && i._f > lo && i._s < hi);
    if (!timed.length && !allDay.length) col.append(el('p', 'tt-empty', 'No classes'));

    const groups = clusterOverlaps(timed);
    for (const group of groups) {                       // side-by-side lanes inside an overlap group
      const lanes = [];
      for (const i of group) {
        let lane = lanes.findIndex(endMin => endMin <= i._s);
        if (lane < 0) { lane = lanes.length; lanes.push(0); }
        lanes[lane] = i._f;
        i._lane = lane;
      }
      for (const i of group) i._lanes = lanes.length;
    }

    if (cfg.gapLabels) {                                // breaks between lessons
      for (let g = 1; g < groups.length; g++) {
        const prevEnd = Math.max(...groups[g - 1].map(i => i._f));
        const nextStart = Math.min(...groups[g].map(i => i._s));
        const gap = nextStart - prevEnd;
        if (gap < cfg.minGapMin || prevEnd < lo || nextStart > hi) continue;
        const top = Math.max(prevEnd, lo), bottom = Math.min(nextStart, hi);
        const box = el('div', 'tt-gap');
        box.append(el('span', '', fmtGap(gap)));
        box.style.top = pct((top - lo) / total * 100);
        box.style.height = pct((bottom - top) / total * 100);
        col.append(box);
      }
    }

    for (const i of timed) {
      const s = Math.max(i._s, lo), f = Math.min(i._f, hi);
      const card = buildCard(i);
      card.classList.add('tt-card');
      card.dataset.lane = `${i._lane}/${i._lanes}`;
      Object.assign(card.style, {
        top: pct((s - lo) / total * 100),
        height: pct((f - s) / total * 100),
        left: `calc(${i._lane} * 100% / ${i._lanes} + 1px)`,
        width: `calc(100% / ${i._lanes} - 3px)`,
      });
      col.append(card);
    }

    if (isToday && cfg.nowLine) {
      nowLine = el('div', 'tt-now');
      col.append(nowLine);
    }
    main.append(col);
  }

  // current-time line (updates while it is on screen)
  if (nowLine) {
    const place = () => {
      const n = minsOf(new Date());
      nowLine.hidden = n < lo || n > hi;
      nowLine.style.top = pct((Math.min(Math.max(n, lo), hi) - lo) / total * 100);
    };
    place();
    const timer = setInterval(() => { if (!nowLine.isConnected) clearInterval(timer); else place(); }, 60000);
  }

  // thin out hour labels when the day is squashed
  if (labels.length && typeof ResizeObserver === 'function') {
    new ResizeObserver(() => {
      const perHour = main.clientHeight / (total / 60);
      const step = perHour >= 24 ? 1 : perHour >= 12 ? 2 : 4;
      for (const [m, node] of labels) node.hidden = (m / 60) % step !== 0;
    }).observe(main);
  }
  return root;
}

// ---- covering teachers and room changes on the timetable ----
// The calendar only has the original teacher and room. For lessons that haven't finished, ask for the class's lesson list (one request
// per class, shared with the lesson window) and write any change onto the card in red.
function applyChange(card, ch) {
  const teacherChanged = !!ch.teacher && ch.teacher !== ch.teacherWas;
  const roomChanged = !!ch.room && ch.room !== ch.roomWas;
  const notes = [];
  if (teacherChanged) {
    const t = card.querySelector('.meta .teacher');
    if (t) { t.textContent = ch.teacher; t.classList.add('changed'); }
    notes.push(`${ch.teacher} is covering${ch.teacherWas ? ` for ${ch.teacherWas}` : ''}`);
  }
  if (roomChanged) {
    const r = card.querySelector('.title .room');
    if (r) { r.textContent = ch.room; r.classList.add('changed'); }
    notes.push(`Room changed${ch.roomWas ? ` from ${ch.roomWas}` : ''} to ${ch.room}`);
  }
  if (ch.cancelled) card.classList.add('cancelled');
  card.classList.toggle('has-change', teacherChanged || roomChanged);
  if (notes.length) card.title = `${card.title}\n${notes.join('\n')}`;
  return { teacherChanged, roomChanged };
}

async function annotateChanges(root, isDead = () => false) {
  const cutoff = Date.now() - 60 * 60 * 1000;                // an hour of grace; finished lessons don't change
  const byClass = new Map();
  for (const card of root.querySelectorAll('.period[data-iid]')) {
    if (Number(card.dataset.finish || 0) < cutoff) continue;
    const k = activityIdOf(card.dataset.iid);
    if (!byClass.has(k)) byClass.set(k, []);
    byClass.get(k).push(card);
  }
  const queue = [...byClass.values()];
  let next = 0;
  const worker = async () => {
    while (next < queue.length && !isDead()) {
      const cards = queue[next++];
      for (const card of cards) {
        try { const ch = await getInstanceChanges(card.dataset.iid); if (ch && !isDead()) applyChange(card, ch); } catch { break; }
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}
// `done` runs once it has finished. Respects the animation speed setting and "reduce motion".
function slideToggle(node, show, done) {
  if (typeof sfx === 'function') sfx('expand');
  const F = settings.appearance.fx;
  node._slide?.cancel();
  if (!node.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { node.hidden = !show; done?.(); return; }
  node.hidden = false;
  const cs = getComputedStyle(node);
  const full = node.offsetHeight;
  const closed = { height: '0px', opacity: 0, paddingTop: '0px', paddingBottom: '0px', borderTopWidth: '0px', marginTop: '0px' };
  const open = { height: `${full}px`, opacity: 1, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, borderTopWidth: cs.borderTopWidth, marginTop: cs.marginTop };
  const prev = [node.style.overflow, node.style.boxSizing];
  node.style.overflow = 'hidden'; node.style.boxSizing = 'border-box';
  const anim = node._slide = node.animate(show ? [closed, open] : [open, closed], { duration: 300 * (100 / F.speed), easing: EASE[F.feel] ?? 'ease' });
  const finish = () => {
    [node.style.overflow, node.style.boxSizing] = prev;
    if (node._slide === anim) node._slide = null;
    if (!show) node.hidden = true;
    done?.();
    refractPoke(150);
  };
  anim.onfinish = finish;
  // A cancelled animation must still settle the node and let the caller continue,
  // otherwise anything awaiting `done` (e.g. the docs tree) waits forever.
  anim.oncancel = () => {
    [node.style.overflow, node.style.boxSizing] = prev;
    if (node._slide === anim) node._slide = null;
    if (!show) node.hidden = true;
    done?.();
  };
  refractPoke(300 * (100 / F.speed) + 100);
}


// Runs `mutate` (which changes what the block shows, e.g. toggles a class) and animates the block's height from what it was
// to what it is now. For things that expand in place. Respects the speed setting and "reduce motion".
function animateHeight(node, mutate, done) {
  const F = settings.appearance.fx;
  node._ah?.cancel();
  if (!node.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { mutate(); done?.(); return; }
  const z = uiScale();
  const from = node.getBoundingClientRect().height / z;
  mutate();
  const to = node.getBoundingClientRect().height / z;
  if (Math.abs(to - from) < 2) { done?.(); return; }
  const prev = node.style.overflow;
  node.style.overflow = 'hidden';
  const dur = 340 * (100 / F.speed);
  const anim = node._ah = node.animate(
    [{ height: `${from}px`, maxHeight: `${from}px` }, { height: `${to}px`, maxHeight: `${to}px` }],   // max-height too: clamped blocks have one
    { duration: dur, easing: EASE[F.feel] ?? 'ease' });
  const end = () => { node.style.overflow = prev; if (node._ah === anim) node._ah = null; done?.(); refractPoke(150); };
  anim.onfinish = end;
  // Cancelling must still finish the caller's work, same as onfinish (see slideToggle).
  anim.oncancel = () => { node.style.overflow = prev; if (node._ah === anim) node._ah = null; done?.(); };
  refractPoke(dur + 100);
}
