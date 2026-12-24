if (typeof globalThis.browser === 'undefined' && globalThis.chrome) globalThis.browser = globalThis.chrome;
// BetterCompass+ extension popup: a read-only, offline-first weekly timetable
// rendered from the timetable cache the extension already builds when you use Compass online.
// Reuses the timetable widget's CSS classes (tt-*) so it looks identical to the in-page view.
const el = (tag, cls, ...children) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const c of children) {
    if (c == null) continue;
    e.append(c.nodeType === 1 ? c : document.createTextNode(String(c)));
  }
  return e;
};

const dayKey = d => d.toLocaleDateString('sv');                 // YYYY-MM-DD local
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const mondayOf = d => { const x = startOfDay(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const hm = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const minsOf = d => d.getHours() * 60 + d.getMinutes();
const parseDate = v => {
  if (v == null) return null;
  const m = /^\/Date\((-?\d+)/.exec(v);
  const dd = m ? new Date(+m[1]) : new Date(v);
  return isNaN(dd) ? null : dd;
};

// Normalise a raw Compass event (as cached by getEvents) into the shape the renderer needs.
function normalise(e) {
  if (!e) return null;
  const start = parseDate(e.start ?? e.St), finish = parseDate(e.finish ?? e.Fn);
  if (!start || !finish || isNaN(start) || isNaN(finish)) return null;
  const loc = e.LocationDetails || {};
  const mgr = (e.managers || [])[0] || {};
  return {
    id: e.id || e.InstanceId || '',
    subject: e.SubjectName || e.ActivityDisplayName || e.title || '',
    code: e.ActivityImportIdentifier || e.code || '',
    title: e.name || '',
    room: loc.longName || e.l || '',
    teacher: mgr.ManagerName || mgr.ManagerTextReadable || '',
    start, finish,
    bg: e.backgroundColor, fg: e.textColor,
    cancelled: e.RunningStatus === false,
    allDay: !!e.allDay,
    period: e.period,
  };
}

// Colour a lesson card the way the timetable does: theme card washed with the subject colour.
function lessonCardColours(tint, tintPct, subjectFg) {
  const cardHex = '#12141a';
  if (!tint || !/^#[0-9a-f]{6}$/i.test(String(tint))) return { fg: '#e8eaed', accent: null };
  const a = hexToRgb(cardHex).map(v => v * 255);
  const b = hexToRgb(tint).map(v => v * 255);
  if (!a || !b || a.some(Number.isNaN)) return { fg: '#e8eaed', accent: null };
  const t = Math.max(0, Math.min(1, tintPct / 100));
  const bg = '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
  const fg = luminance(bg) > 0.5 ? '#0b1115' : '#e8eaed';
  let accent = fg;
  if (subjectFg && /^#[0-9a-f]{6}$/i.test(String(subjectFg))) accent = subjectFg;
  return { bg, fg, accent };
}
function hexToRgb(h) { const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(h); return m ? [parseInt(m[1],16), parseInt(m[2],16), parseInt(m[3],16)] : null; }
function luminance(hex) { const rgb = hexToRgb(hex); if (!rgb) return 0; const [r,g,b] = rgb.map(c => { c = c/255; return c <= 0.03928 ? c/12.92 : Math.pow((c+0.055)/1.055, 2.4); }); return 0.2126*r + 0.7152*g + 0.0722*b; }
const hourLabel = h => new Date(2000, 0, 1, h % 24).toLocaleTimeString([], { hour: 'numeric' });

// Cluster events that overlap in time into side-by-side lanes.
function clusterOverlaps(items) {
  const groups = [];
  let currentEnd = 0;
  let current = null;
  for (const i of items) {
    if (i.allDay) { groups.push([i]); current = null; continue; }
    if (current && i.start.getTime() < currentEnd) { current.push(i); currentEnd = Math.max(currentEnd, i.finish.getTime()); }
    else { current = [i]; currentEnd = i.finish.getTime(); groups.push(current); }
  }
  return groups;
}
const pct = v => `${Math.round(v * 1000) / 1000}%`;

// Load the timetable cache the extension already saves when you use Compass online.
async function loadEventStore() {
  try { return (await browser.storage.local.get('eventStore')).eventStore || {}; }
  catch { return {}; }
}
// All cached events whose stored range covers `day`, de-duplicated by id.
function eventsForDay(store, day) {
  const k = dayKey(day);
  const found = [];
  for (const [range, entry] of Object.entries(store || {})) {
    const [a, b] = range.split('|');
    const da = new Date(a + 'T00:00'), db = new Date(b + 'T00:00');
    if (day >= da && day <= db) {
      const evs = Array.isArray(entry.events) ? entry.events : [];
      for (const e of evs) { const n = normalise(e); if (n) found.push(n); }
    }
  }
  const seen = new Set(); return found.filter(e => { if (seen.has(e.id)) return false; seen.add(e.id); return true; });
}

function buildCard(i, lo, hi, total, lane, lanes) {
  const card = el('article', 'tt-card' + (i.cancelled ? ' cancelled' : '') + (i.allDay ? ' allday' : ''));
  if (i.bg) card.style.setProperty('--tint', i.bg);
  card.style.setProperty('--tint-pct', '35');
  const tone = lessonCardColours(i.bg, 35, i.fg);
  card.style.setProperty('--card-fg', tone.fg);
  if (tone.accent) card.style.setProperty('--accent-card', tone.accent);
  else if (i.fg) card.style.setProperty('--accent-card', i.fg);
  card.style.setProperty('--accent-card', tone.accent || '#7dd3fc');
  const range = i.allDay ? 'All day' : `${hm(i.start)} – ${hm(i.finish)}`;
  const title = i.room ? `${i.subject} in ${i.room}` : i.subject;
  if (!i.allDay) card.append(el('div', 'time', range));
  card.append(el('div', 'title', title));
  const top = Math.max(0, (minsOf(i.start) - lo) / total * 100);
  const height = Math.max(((minsOf(i.finish) - minsOf(i.start)) / total * 100), 6);
  card.style.top = top + '%'; card.style.height = height + '%';
  const laneW = 100 / i._lanes;
  card.style.left = (i._lane * laneW) + '%'; card.style.width = laneW + '%';
  return card;
}

let viewMonday = mondayOf(new Date());
const root = document.getElementById('timetable');
const statusEl = document.getElementById('status');
const daysContainer = document.getElementById('days');
const empty = document.getElementById('empty');

async function render() {
  const store = await loadEventStore();
  daysContainer.replaceChildren();
  root.replaceChildren();
  empty.classList.remove('show');

  const today = startOfDay(new Date());
  const todayKey = dayKey(today);

  // Prev / Next shift the whole week; the day tabs highlight Mon-Fri of the shown week.
  for (let i = 0; i < 5; i++) {
    const d = addDays(viewMonday, i);
    const isToday = dayKey(d) === todayKey;
    const b = el('button', 'daytab' + (isToday ? ' today' : ''));
    b.textContent = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()] + ' ' + d.getDate();
    b.title = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    b.onclick = () => { /* keep showing this week; just re-highlight */ render(); };
    daysContainer.append(b);
  }

  const days = [];
  for (let i = 0; i < 5; i++) days.push({ key: dayKey(addDays(viewMonday, i)), date: addDays(viewMonday, i), events: eventsForDay(store, addDays(viewMonday, i)) });
  const anyEvents = days.some(d => d.events.length);
  if (!anyEvents) { empty.classList.add('show'); statusEl.textContent = 'No cached timetable for this week.'; return; }
  empty.classList.remove('show');

  // Shared hour range across the week.
  const timed = days.flatMap(d => d.events.filter(e => !e.allDay));
  let lo = 8 * 60, hi = 18 * 60;
  if (timed.length) {
    lo = Math.floor(Math.min(...timed.map(e => minsOf(e.start))) / 60) * 60;
    hi = Math.ceil(Math.max(...timed.map(e => minsOf(e.finish))) / 60) * 60;
    if (hi - lo < 120) hi = lo + 120;
  }
  const total = hi - lo;

  const container = el('div', 'tt');
  container.dataset.start = String(lo); container.dataset.end = String(hi);
  container.style.setProperty('--cols', '5');
  const heads = el('div', 'tt-heads');
  heads.append(el('div', 'tt-corner'));
  const main = el('div', 'tt-main');
  const axis = el('div', 'tt-axis');
  main.append(axis);
  container.append(heads, main);

  const lines = el('div', 'tt-lines');
  for (let m = Math.ceil(lo / 60) * 60; m <= hi; m += 60) {
    if (m > lo) { const l = el('div', 'tt-line'); l.style.top = pct((m - lo) / total * 100); lines.append(l); }
    const t = el('div', 'tt-hour', hourLabel(m / 60)); t.style.top = pct((m - lo) / total * 100); axis.append(t);
  }
  main.append(lines);

  for (const d of days) {
    const isToday = d.key === todayKey;
    const head = el('div', 'tt-dayhead' + (isToday ? ' today' : ''));
    head.append(el('h3', '', d.date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })));
    const allDay = d.events.filter(e => e.allDay);
    if (allDay.length) {
      const strip = el('div', 'tt-allday');
      for (const e of allDay) strip.append(buildCard(e, lo, hi, total, 0, 1));
      head.append(strip);
    }
    heads.append(head);

    const col = el('section', 'tt-col' + (isToday ? ' today' : ''));
    const timed = d.events.filter(e => !e.allDay && minsOf(e.finish) > lo && minsOf(e.start) < hi);
    const groups = clusterOverlaps([...timed].sort((a, b) => a.start - b.start));
    for (const group of groups) {
      const lanes = [];
      for (const i of group) {
        let lane = lanes.findIndex(end => end <= minsOf(i.start));
        if (lane < 0) { lane = lanes.length; lanes.push(0); }
        lanes[lane] = minsOf(i.finish); i._lane = lane;
      }
      for (const i of group) i._lanes = lanes.length;
      for (const i of group) col.append(buildCard(i, lo, hi, total, i._lane, i._lanes));
    }
    if (!timed.length && !allDay.length) col.append(el('p', 'tt-empty', 'No classes'));
    main.append(col);
  }
  container.append(main);
  root.append(container);

  const nEvents = days.reduce((s, d) => s + d.events.length, 0);
  const when = new Date().toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  statusEl.textContent = `Cached timetable · ${nEvents} lesson${nEvents !== 1 ? 's' : ''} this week`;
}

document.getElementById('prev').onclick = () => { viewMonday = addDays(viewMonday, -7); render(); };
document.getElementById('next').onclick = () => { viewMonday = addDays(viewMonday, 7); render(); };

render();
