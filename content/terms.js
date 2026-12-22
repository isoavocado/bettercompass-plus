// School terms, from Compass (ReferenceDataCache.svc/GetAllTerms). Drives the "Week N of Term N" badge, the school
// holiday countdown and the term progress widget. Items look like { cy: "2025", n: "Term 3", s: "21/07/2025", f: "19/09/2025", id: 1 }
// (s = first day, f = last day, both dd/mm/yyyy). Cached for half a day in memory and in storage.
const TERMS_TTL = 12 * 60 * 60 * 1000;
const termsState = { list: null, at: 0, promise: null };

const parseDMY = s => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(s ?? '').trim());
  return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
};

function parseSchoolTerms(raw) {
  const out = [];
  for (const t of asList(raw)) {
    const start = parseDMY(t?.s), finish = parseDMY(t?.f);
    if (!start || !finish || finish < start) continue;
    out.push({
      id: t.id ?? null, year: Number(t.cy) || start.getFullYear(), name: String(t.n || 'Term'),
      num: Number(/(\d+)/.exec(String(t.n ?? ''))?.[1]) || 0, start, finish,
    });
  }
  return out.sort((a, b) => a.start - b.start);
}

async function fetchTerms(signal) {
  const res = checkAuth(await netFetch('School terms', '/Services/ReferenceDataCache.svc/GetAllTerms?sessionstate=readonly&page=1&start=0&limit=100', {
    signal, credentials: 'same-origin', headers: { Accept: '*/*', 'X-Requested-With': 'XMLHttpRequest' },
  }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return json.d ?? json;
}

// Resolves to the sorted term list. Uses the stored copy while it is fresh, and falls back to an old one if Compass can't be reached.
function loadTerms(force = false) {
  if (!force && termsState.list && Date.now() - termsState.at < TERMS_TTL) return Promise.resolve(termsState.list);
  if (termsState.promise) return termsState.promise;
  termsState.promise = (async () => {
    let stored = null;
    try {
      stored = (await browser.storage.local.get('termsCache')).termsCache ?? null;
      if (!force && stored && Date.now() - stored.at < TERMS_TTL) {
        const list = parseSchoolTerms(stored.raw);
        if (list.length) { termsState.list = list; termsState.at = stored.at; return list; }
      }
    } catch { /* storage unavailable: just fetch */ }
    try {
      const raw = await fetchTerms();
      const list = parseSchoolTerms(raw);
      if (!list.length) throw new Error('Compass returned no term dates');
      termsState.list = list; termsState.at = Date.now();
      Promise.resolve(browser.storage.local.set({ termsCache: { at: termsState.at, raw: asList(raw).map(({ cy, n, s, f, id }) => ({ cy, n, s, f, id })) } })).catch(() => {});
      return list;
    } catch (err) {
      const old = stored ? parseSchoolTerms(stored.raw) : [];
      if (old.length) { termsState.list = old; termsState.at = stored.at; return old; }
      if (termsState.list) return termsState.list;
      throw err;
    }
  })().finally(() => { termsState.promise = null; });
  return termsState.promise;
}

// ---------- pure helpers (all take the list, so they are easy to test) ----------
const dayDiff = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / 864e5);        // whole calendar days, DST-safe

function termAt(list, d) {
  const t = startOfDay(d);
  return list.find(x => t >= x.start && t <= x.finish) ?? null;
}

// week 1 is the week (Mon-Sun) containing the first day of term
function termWeek(list, d) {
  const term = termAt(list, d);
  return term ? { term, week: Math.floor(dayDiff(mondayOf(term.start), mondayOf(d)) / 7) + 1 } : null;
}
const termWeeksTotal = term => Math.floor(dayDiff(mondayOf(term.start), mondayOf(term.finish)) / 7) + 1;

// Mon-Fri days from `from` up to, but not including, `to`
function weekdaysBetween(from, to) {
  let n = 0;
  for (let d = startOfDay(from); d < to; d = addDays(d, 1)) if (d.getDay() % 6) n++;
  return n;
}

// Victorian school year names; anything else is just "School holidays"
const holidayName = term => ({ 1: 'Autumn break', 2: 'Winter holidays', 3: 'Spring holidays', 4: 'Summer holidays' }[term?.num] ?? 'School holidays');

// The gap after each term: { after, next, start (first holiday day), end (last holiday day; null when the next term isn't published) }
function termBreaks(list) {
  const out = [];
  list.forEach((t, i) => {
    const next = list[i + 1] ?? null, start = addDays(t.finish, 1);
    if (next && next.start <= start) return;                       // terms back to back: no holidays between them
    out.push({ after: t, next, start, end: next ? addDays(next.start, -1) : null, name: holidayName(t) });
  });
  return out;
}

// the current or next break (the one we are counting towards)
const nextBreak = (list, now) => termBreaks(list).find(b => !b.end || startOfDay(now) <= b.end) ?? null;

// "Week 5 · Term 3" style text for the week badge. Weeks that fall in the holidays say so.
function termBadgeText(list, start, end) {
  const a = termWeek(list, start), b = termWeek(list, end);
  if (!a && !b) return 'School holidays';
  if (!a || !b || a.term !== b.term) {
    const short = x => `T${x.term.num || '?'} W${x.week}`;
    return a && b ? `${short(a)} to ${short(b)}` : `${a ? a.term.name : b.term.name} · Week ${(a ?? b).week}`;
  }
  return `${a.term.name} · ${a.week === b.week ? `Week ${a.week}` : `Weeks ${a.week}-${b.week}`}`;
}
