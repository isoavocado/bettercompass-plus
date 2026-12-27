// Global search: looks through the pages and Compass content (learning tasks, events, reports, news,
// chronicle, classes, staff, locations, school docs and this fortnight's lessons).
// Shared by the app-bar search and the command palette. Each source loads in parallel, is cached
// for a short time, and returns results with a run(ctx) that opens the item where it lives.
// A content item can also carry a `detail` body (task instructions, news posts, chronicle entries,
// event information). Search matches it when the Details filter is on, and results show a
// highlighted snippet of the part that matched.

const SEARCH_SOURCE_TTL = 2 * 60 * 1000;
const searchSourceCache = new Map();

// ---- recent searches (stored in this browser only) ----
const SEARCH_RECENT_KEY = 'recentSearches';
const SEARCH_RECENT_MAX = 8;
let searchRecentList = [];
let searchRecentLoaded = false;
let searchRecentPromise = null;
function sanitiseSearchRecents(list) {
  const out = [], seen = new Set();
  for (const x of Array.isArray(list) ? list : []) {
    if (typeof x !== 'string') continue;
    const s = x.trim().slice(0, 100);
    if (s.length < 2) continue;
    const k = s.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k); out.push(s);
    if (out.length >= SEARCH_RECENT_MAX) break;
  }
  return out;
}
function persistSearchRecents() {
  try { Promise.resolve(browser.storage.local.set({ [SEARCH_RECENT_KEY]: searchRecentList })).catch(() => {}); } catch { /* storage unavailable */ }
}
function loadRecentSearches() {
  if (searchRecentLoaded) return Promise.resolve(searchRecentList);
  if (!searchRecentPromise) {
    searchRecentPromise = Promise.resolve(browser.storage.local.get(SEARCH_RECENT_KEY))
      .then(r => { searchRecentList = sanitiseSearchRecents(r?.[SEARCH_RECENT_KEY]); })
      .catch(() => { searchRecentList = []; })
      .finally(() => { searchRecentLoaded = true; searchRecentPromise = null; });
  }
  return searchRecentPromise;
}
const searchRecents = () => searchRecentList.slice();
const searchRecentsLoaded = () => searchRecentLoaded;
function rememberSearch(raw) {
  const s = String(raw ?? '').trim().slice(0, 100);
  if (s.length < 2) return;
  const k = s.toLowerCase();
  const add = () => {
    searchRecentList = [s, ...searchRecentList.filter(x => x.toLowerCase() !== k)].slice(0, SEARCH_RECENT_MAX);
    persistSearchRecents();
  };
  if (!searchRecentLoaded) {
    // stored recent searches are still loading: merge after they arrive instead of overwriting them
    loadRecentSearches().then(() => { searchRecentList = searchRecentList.filter(x => x.toLowerCase() !== k); add(); });
    return;
  }
  add();
}
function clearRecentSearches() {
  searchRecentList = [];
  searchRecentLoaded = true;
  persistSearchRecents();
}

// ---- saved searches (stored in this browser only; included in backups) ----
const SAVED_SEARCH_KEY = 'savedSearches';
const SAVED_SEARCH_MAX = 20;
let savedSearchList = [], savedSearchLoaded = false, savedSearchPromise = null;
function sanitiseSavedSearches(list) {
  const out = [], seen = new Set();
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || typeof x !== 'object') continue;
    const id = typeof x.id === 'string' && /^[a-z0-9-]{1,40}$/i.test(x.id) ? x.id : '';
    const q = typeof x.q === 'string' ? x.q.trim().slice(0, 200) : '';
    if (!id || seen.has(id) || q.length < 2) continue;
    seen.add(id);
    const name = (typeof x.name === 'string' ? x.name.trim() : '').slice(0, 40) || q.slice(0, 40);
    out.push({ id, name, q, alert: x.alert === true, createdAt: Number.isFinite(Number(x.createdAt)) ? Math.round(Number(x.createdAt)) : 0 });
    if (out.length >= SAVED_SEARCH_MAX) break;
  }
  return out;
}
function persistSavedSearches() {
  try { Promise.resolve(browser.storage.local.set({ [SAVED_SEARCH_KEY]: savedSearchList })).catch(() => {}); } catch { /* storage unavailable */ }
}
function loadSavedSearches() {
  if (savedSearchLoaded) return Promise.resolve(savedSearchList);
  if (!savedSearchPromise) {
    savedSearchPromise = Promise.resolve(browser.storage.local.get(SAVED_SEARCH_KEY))
      .then(r => { savedSearchList = sanitiseSavedSearches(r?.[SAVED_SEARCH_KEY]); })
      .catch(() => { savedSearchList = []; })
      .finally(() => { savedSearchLoaded = true; savedSearchPromise = null; });
  }
  return savedSearchPromise;
}
const savedSearches = () => savedSearchList.slice();
const savedSearchesLoaded = () => savedSearchLoaded;
function saveSearchNow(q, name, { alert = false, id = '' } = {}) {
  const query = String(q ?? '').trim().slice(0, 200);
  if (query.length < 2) return Promise.resolve(null);
  return loadSavedSearches().then(() => {
    const nm = (String(name ?? '').trim() || query).slice(0, 40);
    const existing = id ? savedSearchList.find(x => x.id === id) : null;
    if (existing) {
      existing.name = nm; existing.q = query; existing.alert = !!alert;
      persistSavedSearches();
      return { ...existing };
    }
    if (savedSearchList.length >= SAVED_SEARCH_MAX) return null;
    const item = { id: 'ss' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: nm, q: query, alert: !!alert, createdAt: Date.now() };
    savedSearchList.unshift(item);
    persistSavedSearches();
    return { ...item };
  });
}
function updateSavedSearch(id, patch) {
  return loadSavedSearches().then(() => {
    const s = savedSearchList.find(x => x.id === id);
    if (!s) return false;
    if (patch && typeof patch.name === 'string') s.name = patch.name.trim().slice(0, 40) || s.name;
    if (patch && typeof patch.alert === 'boolean') s.alert = patch.alert;
    persistSavedSearches();
    return true;
  });
}
function removeSavedSearch(id) {
  return loadSavedSearches().then(() => {
    const at = savedSearchList.findIndex(x => x.id === id);
    if (at < 0) return null;
    const [removed] = savedSearchList.splice(at, 1);
    persistSavedSearches();
    return { removed, at };
  });
}
function restoreSavedSearch(item, at = 0) {
  if (!item || typeof item !== 'object') return Promise.resolve();
  return loadSavedSearches().then(() => {
    if (savedSearchList.length >= SAVED_SEARCH_MAX || savedSearchList.some(x => x.id === item.id)) return;
    savedSearchList.splice(Math.min(Math.max(0, at), savedSearchList.length), 0, item);
    persistSavedSearches();
  });
}

const searchTokens = q => normKey(q).split(/\s+/).filter(Boolean);
const searchAnchor = root => root.querySelector('.page') || root.querySelector('.shell') || root;

// ---- search chips: due:today, class:maths, type:task ----
const SEARCH_DUE_VALUES = ['today', 'tomorrow', 'week', 'overdue'];
const SEARCH_TYPE_VALUES = {
  task: 'tasks', tasks: 'tasks', event: 'events', events: 'events', news: 'news', chronicle: 'chronicle',
  class: 'classes', classes: 'classes', report: 'reports', reports: 'reports', staff: 'staff', person: 'staff', people: 'staff',
  room: 'rooms', rooms: 'rooms', location: 'rooms', locations: 'rooms', doc: 'docs', docs: 'docs', document: 'docs', documents: 'docs',
  lesson: 'lessons', lessons: 'lessons', calendar: 'lessons', timetable: 'lessons',
  page: 'page', pages: 'page', command: 'command', commands: 'command', action: 'command', actions: 'command',
};
const SEARCH_TYPE_LABELS = {
  tasks: 'Learning tasks', events: 'Events', news: 'News', chronicle: 'Chronicle', classes: 'Classes', reports: 'Reports',
  staff: 'Staff', rooms: 'Locations', docs: 'School docs', lessons: 'Calendar', page: 'Pages', command: 'Commands',
};
const SEARCH_CHIP_EXAMPLES = ['due:today', 'type:task', 'class:maths'];

// Split a query into free words and filter chips. Unknown or empty key:value pairs stay as plain words.
function searchParseQuery(raw) {
  const chips = [], free = [];
  const setChip = chip => {
    const at = chips.findIndex(c => c.kind === chip.kind);
    if (at >= 0) chips[at] = chip; else chips.push(chip);
  };
  for (const part of String(raw ?? '').trim().split(/\s+/).filter(Boolean)) {
    const m = /^(due|type|source|class|subject):(.*)$/i.exec(part);
    if (!m) { free.push(part); continue; }
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (!val) { free.push(part); continue; }
    const nv = normKey(val);
    if (key === 'due') {
      if (SEARCH_DUE_VALUES.includes(nv)) setChip({ kind: 'due', value: nv, raw: part });
      else free.push(part);
    } else if (key === 'type' || key === 'source') {
      const type = SEARCH_TYPE_VALUES[nv];
      if (type) setChip({ kind: 'type', value: type, raw: part });
      else free.push(part);
    } else if (nv) {
      setChip({ kind: 'class', value: nv, display: val.slice(0, 40), raw: part });
    }
  }
  const freeText = free.join(' ');
  return { free: freeText, tokens: searchTokens(freeText), chips, raw: String(raw ?? '') };
}
function searchChipText(chip) {
  if (chip.kind === 'due') return `Due: ${chip.value[0].toUpperCase()}${chip.value.slice(1)}`;
  if (chip.kind === 'type') return `Type: ${SEARCH_TYPE_LABELS[chip.value] ?? chip.value}`;
  return `Class: ${chip.display ?? chip.value}`;
}
function searchRemoveChipText(raw, chip) {
  const parts = String(raw ?? '').trim().split(/\s+/).filter(Boolean);
  const at = parts.findIndex(p => p.toLowerCase() === String(chip.raw).toLowerCase());
  if (at >= 0) parts.splice(at, 1);
  return parts.join(' ');
}
// A small row of example filters for the empty search dropdown and command palette. Clicking one fills it in.
function buildSearchChipHint(onPick) {
  const hint = el('div', 'search-chip-hint');
  hint.append(el('span', 'search-chip-hint-label', 'Filter with'));
  for (const example of SEARCH_CHIP_EXAMPLES) {
    const b = el('button', 'search-chip-hint-btn', example);
    b.type = 'button';
    b.title = `Search with ${example}`;
    b.setAttribute('aria-label', `Use the filter ${example}`);
    b.onclick = e => { e.stopPropagation(); onPick?.(example); };
    hint.append(b);
  }
  return hint;
}
const searchChipType = (chips = []) => chips.find(c => c.kind === 'type')?.value ?? '';
function searchDueMatches(ts, value, now = new Date()) {
  if (!Number.isFinite(ts)) return false;
  const due = new Date(ts);
  const day = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((day - today) / 864e5);
  if (value === 'overdue') return ts < now.getTime();
  if (value === 'today') return diff === 0;
  if (value === 'tomorrow') return diff === 1;
  if (value === 'week') return diff >= 0 && diff < 7;
  return false;
}
function searchEntryPassesChips(e, chips = []) {
  if (!chips.length) return true;
  const type = searchChipType(chips);
  if (type) {
    if (type === 'page' || type === 'command' || e._source !== type) return false;
  }
  const due = chips.find(c => c.kind === 'due');
  if (due && (e._source !== 'tasks' || e._submitted || !searchDueMatches(e._due, due.value))) return false;
  const cls = chips.find(c => c.kind === 'class');
  if (cls) {
    const k = e._keys;
    if (!k) return false;
    const hay = `${k.title} ${k.meta} ${k.keywords}`;
    if (!cls.value.split(/\s+/).filter(Boolean).every(w => hay.includes(w))) return false;
  }
  return true;
}

// ---- filters (Settings > search / the Filters button in the search box and command palette) ----
const searchSourceOn = id => !settings.search.sourcesOff.includes(id);
const searchPageOn = id => !settings.search.pagesOff.includes(id);

// Scroll the matching element into view and flash an outline round it. Pages load asynchronously,
// so keep looking for a few seconds before giving up.
function focusSearchHit(root, find, after = null, tries = 60) {
  const tick = () => {
    const node = find(root);
    if (!node) { if (tries-- > 0) setTimeout(tick, 100); return; }
    node.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    node.classList.add('search-hit');
    setTimeout(() => node.classList.remove('search-hit'), 2400);
    after?.(node);
  };
  setTimeout(tick, 80);
}

// A pointerdown on a search result opens a floating window after the chosen page has loaded.
// Wait briefly for the page to draw the row or card that normally opens that window and grow
// from it; if it never appears (filtered out, or slow), the window fades in instead of zooming
// from the whole page.
function openSearchWindow(ctx, find, open, tries = 12) {
  let done = false;
  const go = from => { if (done) return; done = true; open(from); };
  const tick = left => {
    if (!ctx.root) return;
    const el = find(ctx.root);
    if (el) { go(el); return; }
    if (left > 0) setTimeout(() => tick(left - 1), 70);
    else go(null);
  };
  setTimeout(() => tick(tries), 60);
}

async function searchLoadTasks() {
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
  return normaliseTasks(raw, userId)
    .filter(t => !t.hidden && !isDismissed(t))
    .map(t => ({
      id: `task-${t.id}`, icon: 'tasks', title: t.name,
      _due: t.due ? t.due.getTime() : null, _submitted: !!t.submitted,
      meta: [t.subject || t.group, t.due ? (t.submitted ? 'Submitted' : dueWhen(t.due)) : ''].filter(Boolean).join(' · '),
      detail: htmlToText(t.description), detailLabel: 'Task details',
      keywords: `task ${t.subject} ${t.group}`,
      run: ctx => {
        ctx.show('tasks', true);
        openSearchWindow(ctx,
          root => [...root.querySelectorAll('.task')].find(n => n.dataset.taskId === String(t.id)),
          from => openTaskWindow(t, from ?? ctx.root));
      },
    }));
}

async function searchLoadEvents() {
  const [up, past, clubs] = await Promise.allSettled([
    getActionCentre('GetEvents'), getActionCentre('GetPastEvents'), getActionCentre('GetUpcomingClubs'),
  ]);
  const out = [], seen = new Set();
  const add = (list, tab) => {
    for (const e of list) {
      const key = String(e.id ?? e.name);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: `event-${tab}-${e.id}`, icon: 'events', title: e.name,
        meta: [isNaN(e.start) ? '' : evDate(e.start), e.place].filter(Boolean).join(' · '),
        detail: [htmlToText(e.about), htmlToText(e.bring), htmlToText(e.dress)].filter(Boolean).join(' '),
        detailLabel: 'Event details',
        keywords: `${tab} event club ${e.place}`,
        run: ctx => {
          eventsUi.tab = tab; eventsUi.q = '';
          ctx.show('events', true);
          openSearchWindow(ctx,
            root => [...root.querySelectorAll('.ev-row')].find(n => n.dataset.eventId === String(e.id)),
            from => openEventWindow(e, from ?? ctx.root));
        },
      });
    }
  };
  if (up.status === 'fulfilled') add(normaliseEvents(up.value).filter(e => (isNaN(e.finish) ? e.start : e.finish) >= startOfDay(new Date())), 'upcoming');
  if (past.status === 'fulfilled') add(normaliseEvents(past.value).slice(-200), 'past');
  if (clubs.status === 'fulfilled') add(normaliseClubs(clubs.value), 'clubs');
  return out;
}

async function searchLoadReports() {
  const reports = normaliseReports(await getMyReports());
  return reports.map(r => ({
    id: `report-${r.id}`, icon: 'reports', title: r.title,
    meta: r.school || 'Reports',
    keywords: `report results semester ${r.school}`,
    run: ctx => {
      ctx.show('reports', true);
      focusSearchHit(ctx.root, root => [...root.querySelectorAll('.rep-row')].find(n => n.dataset.searchId === String(r.id)));
    },
  }));
}

function newsSearchEntry(it, older = false) {
  return {
    id: `news-${it.id}`, icon: 'news',
    title: it.title || it.text.slice(0, 80) || 'News item',
    meta: [authorOf(it), it.date ? fmtDate(it.date).split(',')[0] : ''].filter(Boolean).join(' · '),
    detail: it.text, detailLabel: 'News post',
    keywords: `news feed post ${it.author}`,
    ...(older ? { _older: true } : {}),
    run: ctx => { newsFocusId = it.id; ctx.show('news', true); },
  };
}

function chronicleSearchEntry(it, older = false) {
  return {
    id: `chronicle-${it.id ?? `${it.title}-${it.date?.getTime?.() ?? ''}`}`, icon: 'whatsnew', title: it.title,
    meta: [it.date ? fmtDate(it.date).split(',')[0] : '', chroniclePoints(it.points), it.category].filter(Boolean).join(' · '),
    detail: it.text, detailLabel: 'Chronicle entry',
    keywords: `chronicle entry ${it.author} ${it.category}`,
    ...(older ? { _older: true } : {}),
    run: ctx => {
      chronicleFocusId = it.id ?? null;
      newsShowChronicle = true;
      ctx.show('news', true);
      if (it.id == null) focusSearchHit(ctx.root, root => [...root.querySelectorAll('.chron-entry')].find(n => n.textContent.includes(it.title)), node => node.querySelector('.chron-top')?.click());
    },
  };
}

// Older news and chronicle entries are loaded only when the user asks. Both sources share one
// paging record and one loader (searchLoadOlder); only fetching and the next-page marker differ.
const SEARCH_MORE_PAGE = 20;
const CHRONICLE_SEARCH_MAX_PAGES = 8;
const searchMore = {
  news: { next: null, done: true, loading: false, oldLoaded: false },
  chronicle: { next: 0, done: true, loading: false, oldLoaded: false },
};
// Keep the paging pointer in place on reset so an in-flight fetch finishes against a valid
// number; the next full load re-initialises it in init().
function resetSearchMore(id) {
  const st = searchMore[id];
  if (!st) return;
  st.done = true; st.loading = false; st.oldLoaded = false;
}

function lastNewsId(items) {
  const withIds = items.filter(it => it.id != null);
  return withIds.length ? withIds[withIds.length - 1].id : null;
}

function chronicleMoreDone(items, nextStart, data) {
  const total = Number(data?.total), raw = Array.isArray(data) ? data : (data?.data ?? []);
  return !items.length
    || nextStart >= SEARCH_MORE_PAGE * CHRONICLE_SEARCH_MAX_PAGES
    || (Number.isFinite(total) ? nextStart >= total : raw.length < SEARCH_MORE_PAGE);
}

const SEARCH_OLDER = {
  news: {
    label: 'older news', busy: 'Searching older news…', button: 'Search older news posts',
    barClass: 'search-more search-more-news', paletteClass: 'bc-palette-more',
    entry: newsSearchEntry,
    fetch: state => fetchFeed({ count: SEARCH_MORE_PAGE, cursor: state.next }),
    items: data => normaliseFeed(data),
    init(items, state) {
      state.next = lastNewsId(items);
      state.done = items.length < SEARCH_MORE_PAGE || !state.next;
    },
    advance(items, state, data, fresh) {
      state.next = lastNewsId(items);
      if (items.length < SEARCH_MORE_PAGE || !state.next || !fresh.length) state.done = true;
    },
  },
  chronicle: {
    label: 'older chronicle entries', busy: 'Searching older chronicle entries…', button: 'Search older chronicle entries',
    barClass: 'search-more search-more-chronicle', paletteClass: 'bc-palette-more bc-palette-more-chronicle',
    entry: chronicleSearchEntry,
    fetch: state => fetchChronicle({ start: state.next, pageSize: SEARCH_MORE_PAGE }),
    items: data => normaliseChronicle(data),
    init(items, state, data) {
      state.next = items.length;
      state.done = chronicleMoreDone(items, state.next, data);
    },
    advance(items, state, data, fresh) {
      state.next += items.length;
      state.done = !fresh.length || chronicleMoreDone(items, state.next, data);
    },
  },
};

async function searchLoadNews() {
  const items = normaliseFeed(await getFeed(false));
  SEARCH_OLDER.news.init(items, searchMore.news);
  return items.map(it => newsSearchEntry(it));
}

async function searchLoadChronicle() {
  const data = await fetchChronicle({ start: 0, pageSize: SEARCH_MORE_PAGE });
  const items = normaliseChronicle(data);
  SEARCH_OLDER.chronicle.init(items, searchMore.chronicle, data);
  return items.map(it => chronicleSearchEntry(it));
}

async function searchLoadClasses() {
  const userId = await resolveUserId();
  const classes = await loadClassesByAcademicGroup(-1, userId);
  return (classes || []).filter(Boolean).map((c, i) => ({
    id: `class-${c.id ?? i}`, icon: 'classes',
    title: c.subjectLongName || c.name || '(untitled)',
    meta: [c.importIdentifier, c.facultyName, c.yearLevelShortName].filter(Boolean).join(' · '),
    keywords: `class subject ${c.name || ''} ${c.subjectLongName || ''} ${c.facultyName || ''}`,
    run: ctx => {
      ctx.show('classes', true);
      openSearchWindow(ctx,
        root => [...root.querySelectorAll('.class-card')].find(n => n.dataset.id === String(c.id)),
        from => openSubjectWindow(c, from ?? ctx.root));
    },
  }));
}

async function searchLoadStaff() {
  const staff = normaliseStaff(await getStaff());
  return staff.map(s => ({
    id: `staff-${s.id}`, icon: 'staff', title: getTeacherNick(s.id, s.code) || s.name,
    meta: [s.code, s.former ? 'Former' : ''].filter(Boolean).join(' · '),
    keywords: `staff teacher person ${s.name} ${s.code}`,
    run: ctx => {
      staffUi.q = s.name;
      staffUi.former = staffUi.former || s.former;
      ctx.show('staff', true);
      focusSearchHit(ctx.root, root => [...root.querySelectorAll('.staff-row')].find(r => r.dataset.staffId === String(s.id)), () => {
        // The temporary filter only narrows this visit; later visits start clean.
        staffUi.q = '';
        const field = ctx.root.querySelector('.staff-page input[type="text"]');
        if (field) field.value = '';
      });
    },
  }));
}

async function searchLoadRooms() {
  const rooms = normaliseLocations(await getLocations());
  return rooms.map(l => ({
    id: `room-${l.id}`, icon: 'rooms', title: l.name,
    meta: [l.building, l.archived ? 'Archived' : ''].filter(Boolean).join(' · '),
    keywords: `location room ${l.building}`,
    run: ctx => {
      locationsUi.q = l.name;
      locationsUi.archived = locationsUi.archived || l.archived;
      ctx.show('rooms', true);
      focusSearchHit(ctx.root, root => [...root.querySelectorAll('.room')].find(r => r.dataset.roomId === String(l.id)), () => {
        locationsUi.q = '';
        const field = ctx.root.querySelector('.staff-page input[type="text"]');
        if (field) field.value = '';
      });
    },
  }));
}

async function searchLoadDocs() {
  const res = checkAuth(await netFetch('School docs', '/Services/Wiki.svc/GetSchoolDocumentationNode?sessionstate=readonly', {
    method: 'POST', credentials: 'same-origin',
    headers: { Accept: 'application/json, text/javascript, */*; q=0.01', 'Content-Type': 'application/json; charset=utf-8', 'X-Requested-With': 'XMLHttpRequest' },
    body: '{}',
  }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const rootNode = json.d ?? json;
  const out = [];
  const walk = (nodes, path) => {
    for (const n of nodes ?? []) {
      if (!n) continue;
      const folder = n.type === 1;
      const title = String(n.name || n.content?.filename || '').trim();
      if (!title) continue;
      if (folder) walk(n.children, [...path, title]);
      if (out.length < 600) out.push({
        id: `doc-${n.id ?? title}`, icon: 'book', title,
        meta: folder ? 'Folder' : (path.join(' / ') || 'School docs'),
        keywords: `document docs file folder ${path.join(' ')}`,
        run: ctx => {
          docsUi.q = title;
          ctx.show('docs', true);
          focusSearchHit(ctx.root, root => root.querySelector('.doc-search'), field => {
            field.focus(); field.select?.();
            field.value = ''; docsUi.q = '';          // temporary filter only for this jump
          });
        },
      });
    }
  };
  walk(rootNode?.children, []);
  return out;
}

async function searchLoadLessons() {
  const monday = startWeek();
  const raw = asList(await getEvents(monday, addDays(monday, 11)));
  const seen = new Set(), out = [];
  for (const e of raw) {
    if (e.allDay || !e.instanceId || seen.has(e.instanceId)) continue;
    seen.add(e.instanceId);
    const item = normalise(e);
    if (item.hidden) continue;
    const day = dayKey(item.start) === dayKey(new Date()) ? 'Today'
      : item.start.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    out.push({
      id: `lesson-${item.id}`, icon: 'calendar', title: item.subject || item.code || 'Lesson',
      meta: [day, hm(item.start), item.room, item.teacher].filter(Boolean).join(' · '),
      keywords: `lesson class calendar timetable ${item.code} ${item.subject} ${item.teacher} ${item.room} ${item.period || ''}`,
      run: ctx => {
        ctx.show('timetable', true);
        openSearchWindow(ctx,
          root => [...root.querySelectorAll('.tt-card')].find(n => String(n.dataset.id) === String(item.id)),
          from => openLesson(item, from ?? ctx.root));
      },
    });
  }
  return out;
}

const SEARCH_SOURCES = [
  { id: 'tasks', label: 'Learning tasks', load: searchLoadTasks },
  { id: 'events', label: 'Events', load: searchLoadEvents },
  { id: 'news', label: 'News', load: searchLoadNews },
  { id: 'chronicle', label: 'Chronicle', load: searchLoadChronicle },
  { id: 'classes', label: 'Classes', load: searchLoadClasses },
  { id: 'reports', label: 'Reports', load: searchLoadReports },
  { id: 'staff', label: 'Staff', load: searchLoadStaff },
  { id: 'rooms', label: 'Locations', load: searchLoadRooms },
  { id: 'docs', label: 'School docs', load: searchLoadDocs },
  { id: 'lessons', label: 'Calendar', load: searchLoadLessons },
];

// Pre-compute the lowercase search keys once per item (diacritics folded by normKey).
function prepSearchEntry(e, sourceId = '') {
  e._source = e._source || sourceId;
  e._keys = {
    title: normKey(e.title ?? ''),
    meta: normKey(e.meta ?? ''),
    keywords: normKey(e.keywords ?? ''),
    detail: normKey(e.detail ?? ''),
  };
  return e;
}

function searchCachedSource(src) {
  const hit = searchSourceCache.get(src.id);
  if (hit && Date.now() - hit.at < SEARCH_SOURCE_TTL) return hit;
  if (searchMore[src.id]) resetSearchMore(src.id);
  const rec = { at: Date.now(), entries: null, done: false, failed: false, listeners: new Set() };
  rec.promise = src.load()
    .then(list => {
      rec.entries = (list || []).filter(Boolean).map(e => prepSearchEntry(e, src.id));
    })
    .catch(err => { rec.failed = true; console.warn(`[Complus] search: could not load ${src.label}`, err); })
    .finally(() => {
      rec.done = true;
      for (const fn of rec.listeners) { try { fn(); } catch (err) { /* ignore */ } }
      rec.listeners.clear();
    });
  searchSourceCache.set(src.id, rec);
  return rec;
}

// Start loading any enabled sources that are not cached yet; onChange runs again as each one settles.
function ensureContentSearch(onChange) {
  for (const src of SEARCH_SOURCES) {
    if (!searchSourceOn(src.id)) continue;
    const rec = searchCachedSource(src);
    if (!rec.done) rec.listeners.add(onChange);
  }
}

function contentSearchPending() {
  for (const src of SEARCH_SOURCES) {
    if (!searchSourceOn(src.id)) continue;
    const rec = searchSourceCache.get(src.id);
    if (rec && !rec.done) return true;
  }
  return false;
}

// Does this item match the chips and every free token, using only the fields the filters allow?
function searchEntryMatches(e, tokens, chips = []) {
  const f = settings.search, k = e._keys;
  if (!k) return false;
  if (!searchEntryPassesChips(e, chips)) return false;
  if (!tokens.length) return true;
  if (!f.titles && !f.details) return false;
  return tokens.every(t =>
    (f.titles && (k.title.includes(t) || k.meta.includes(t) || k.keywords.includes(t)))
    || (f.details && k.detail.includes(t)));
}

// A single result's match quality: title starts/word starts beat title substrings, which beat meta,
// keywords and details (details are full bodies, so they naturally match more often).
function searchEntryScore(e, tokens) {
  const f = settings.search, k = e._keys;
  if (!k) return 0;
  let score = 0;
  for (const t of tokens) {
    if (f.titles) {
      const words = k.title.split(/\s+/).filter(Boolean);
      if (k.title === t) score += 24;
      else if (k.title.startsWith(t)) score += 14;
      else if (words.some(w => w.startsWith(t))) score += 9;
      else if (k.title.includes(t)) score += 5;
      if (k.meta.includes(t)) score += 2;
      if (k.keywords.includes(t)) score += 1;
    }
    if (f.details && k.detail.includes(t)) score += 1.5;
  }
  return score;
}

// Matching results grouped by source, at most `limit` per source, best matches first.
function contentSearchMatches(tokens, limit = 5, chips = []) {
  const groups = [];
  const type = searchChipType(chips);
  if (type === 'page' || type === 'command') return groups;
  if ((!tokens.length && !chips.length) || (tokens.length && !settings.search.titles && !settings.search.details)) return groups;
  for (const src of SEARCH_SOURCES) {
    if (!searchSourceOn(src.id)) continue;
    if (type && src.id !== type) continue;
    const rec = searchSourceCache.get(src.id);
    if (!rec?.entries?.length) continue;
    const scored = [];
    for (const e of rec.entries) {
      if (!searchEntryMatches(e, tokens, chips)) continue;
      scored.push({ e, score: tokens.length ? searchEntryScore(e, tokens) : 0 });
    }
    if (!scored.length) continue;
    scored.sort((a, b) => b.score - a.score);
    let hits = scored.slice(0, limit).map(x => x.e);
    // After the user asks for older items, make sure matching older entries stay visible
    // even when newer ones fill the normal result cap.
    if (searchMore[src.id]?.oldLoaded) {
      const older = scored.filter(x => x.e._older && !hits.includes(x.e)).slice(0, 2).map(x => x.e);
      hits = [...hits, ...older];
    }
    groups.push({ src, hits });
  }
  return groups;
}

// ---- result snippets and highlighting ----
// The plain text around the first matching token, cut to a readable length.
function searchSnippet(text, tokens, { before = 48, after = 110 } = {}) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const { norm, map } = foldWithMap(clean);
  const normPos = foldedIndex(norm, tokens);
  const pos = normPos >= 0 ? map[normPos] : -1;
  if (pos < 0) return clean.length > 150 ? clean.slice(0, 150).trimEnd() + '…' : clean;
  let start = Math.max(0, pos - before);
  let end = Math.min(clean.length, pos + after);
  if (start > 0) { const sp = clean.indexOf(' ', start); if (sp > 0 && sp < pos) start = sp + 1; }
  if (end < clean.length) { const sp = clean.lastIndexOf(' ', end); if (sp > pos) end = sp; }
  return (start > 0 ? '…' : '') + clean.slice(start, end).trim() + (end < clean.length ? '…' : '');
}

// Fold text the same way normKey does (lowercase, diacritics removed) and keep a map back to
// original character positions, so "garcia" highlights and cuts snippets from "García" too.
function foldWithMap(text) {
  const raw = String(text ?? '');
  let norm = '';
  const map = [];
  for (let i = 0; i < raw.length; i++) {
    const f = normKey(raw[i]);
    for (let j = 0; j < f.length; j++) { norm += f[j]; map.push(i); }
  }
  map.push(raw.length);
  return { norm, map };
}
function foldedIndex(norm, tokens) {
  let pos = -1;
  for (const raw of tokens || []) {
    const t = normKey(raw);
    if (!t) continue;
    const i = norm.indexOf(t);
    if (i >= 0 && (pos < 0 || i < pos)) pos = i;
  }
  return pos;
}

// A document fragment with every matching token wrapped in <mark class="search-mark">.
function searchHighlightNodes(text, tokens) {
  const frag = document.createDocumentFragment();
  const raw = String(text ?? '');
  if (!raw) return frag;
  const toks = [...new Set((tokens || []).map(t => normKey(t)).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!toks.length) { frag.append(document.createTextNode(raw)); return frag; }
  const { norm, map } = foldWithMap(raw);
  let n = 0, last = 0;
  while (n < norm.length) {
    let hit = null;
    for (const t of toks) if (norm.startsWith(t, n)) { hit = t; break; }
    if (!hit) { n++; continue; }
    const s = map[n], e = map[n + hit.length];
    if (s > last) frag.append(document.createTextNode(raw.slice(last, s)));
    const mark = document.createElement('mark');
    mark.className = 'search-mark';
    mark.textContent = raw.slice(s, e);
    frag.append(mark);
    last = e; n += hit.length;
  }
  if (last < raw.length) frag.append(document.createTextNode(raw.slice(last)));
  return frag;
}

// The snippet to show under a result. It names the part that matched (Task details, News post,
// Chronicle entry, ...). When only the title or meta matched, no extra snippet is needed.
function searchEntryHint(e, tokens) {
  const k = e._keys;
  if (!k || !tokens.length) return null;
  const hit = key => tokens.some(t => k[key]?.includes(t));
  if (hit('detail')) {
    const text = searchSnippet(e.detail, tokens);
    if (text) return { label: e.detailLabel || 'Details', text };
  }
  if (!hit('title') && !hit('meta') && hit('keywords')) {
    const text = searchSnippet(e.keywords, tokens);
    if (text) return { label: 'Related', text };
  }
  return null;
}

// One result row's main column: highlighted title, then an optional labelled snippet.
function searchResultBody(entry, tokens, prefix) {
  const main = el('span', `${prefix}-main`);
  const title = el('span', `${prefix}-title`);
  title.append(searchHighlightNodes(entry.title, tokens));
  main.append(title);
  const hint = searchEntryHint(entry, tokens);
  if (hint) {
    const snippet = el('span', `${prefix}-snippet`);
    snippet.append(el('span', `${prefix}-snippet-label`, hint.label), document.createTextNode(' '));
    const text = el('span', `${prefix}-snippet-text`);
    text.append(searchHighlightNodes(hint.text, tokens));
    snippet.append(text);
    main.append(snippet);
  }
  return main;
}

// The complete result button for a content item, page or recent search.
function buildSearchResult(entry, tokens, { buttonClass = 'search-result', prefix = 'search-result', metaClass = 'search-meta' } = {}) {
  const b = el('button', buttonClass);
  b.type = 'button';
  b.append(iconNode(entry.icon), searchResultBody(entry, tokens, prefix));
  if (entry.meta) {
    const meta = el('span', metaClass);
    meta.append(searchHighlightNodes(entry.meta, tokens));
    b.append(meta);
  }
  return b;
}

// Content hits flattened into result entries with their source's group label.
function contentSearchEntries(raw, tokens, { limit = 4, onUpdate, chips = [] } = {}) {
  if ((!tokens.length && !chips.length) || raw.length < 2) return { entries: [], pending: false };
  ensureContentSearch(onUpdate);
  const pending = contentSearchPending();
  const entries = [];
  for (const { src, hits } of contentSearchMatches(tokens, limit, chips)) {
    for (const e of hits) entries.push({ ...e, group: src.label });
  }
  return { entries, pending };
}

// "Load older" buttons for news and chronicle, in a shared order and style per UI variant.
function searchMoreButtons(onChange, variant = 'bar') {
  const buttons = [];
  for (const [id, cfg] of Object.entries(SEARCH_OLDER)) {
    const state = searchMoreState(id);
    if (!state.available && !state.loading) continue;
    const b = el('button', variant === 'palette' ? cfg.paletteClass : cfg.barClass);
    b.type = 'button';
    b.textContent = state.loading ? cfg.busy : cfg.button;
    b.disabled = state.loading;
    b.onclick = () => { if (!state.loading) searchLoadOlder(id, onChange); };
    buttons.push(b);
  }
  return buttons;
}

const SEARCH_LIST = {
  bar: {
    groupClass: 'search-group', emptyClass: 'search-empty', loadingClass: 'search-loading',
    result: { buttonClass: 'search-result', prefix: 'search-result', metaClass: 'search-meta' },
  },
  palette: {
    groupClass: 'bc-palette-group', emptyClass: 'bc-palette-empty', loadingClass: 'bc-palette-loading',
    result: { buttonClass: 'bc-palette-result', prefix: 'bc-palette', metaClass: 'bc-palette-meta' },
  },
};

// Shared result list for the app-bar search dropdown ('bar') and the command palette ('palette').
// Entries are flat, each with a `group` label; a heading is drawn whenever the group changes.
// decorate(button, entry, index) adds palette roles and ids; onMore adds the older-item buttons.
function renderSearchList(container, entries, {
  variant = 'bar', tokens = [], pending = false, emptyText = '', chips = [],
  onChoose, onHover, decorate, onMore = null, onRemoveChip = null,
} = {}) {
  const ui = SEARCH_LIST[variant] || SEARCH_LIST.bar;
  container.replaceChildren();
  if (chips.length) {
    const bar = el('div', 'search-chips');
    for (const chip of chips) {
      const b = el('button', 'search-chip');
      b.type = 'button';
      b.title = 'Remove this filter';
      b.setAttribute('aria-label', `Remove filter ${searchChipText(chip)}`);
      b.append(el('span', 'search-chip-label', searchChipText(chip)), el('span', 'search-chip-x', '×'));
      b.onclick = e => { e.stopPropagation(); onRemoveChip?.(chip); };
      bar.append(b);
    }
    container.append(bar);
  }
  let lastGroup = '';
  if (!entries.length) container.append(el('div', ui.emptyClass, emptyText));
  entries.forEach((entry, i) => {
    if (entry.group && entry.group !== lastGroup) {
      container.append(el('div', ui.groupClass, entry.group));
      lastGroup = entry.group;
    }
    const b = buildSearchResult(entry, tokens, ui.result);
    decorate?.(b, entry, i);
    b.onclick = () => onChoose?.(entry);
    b.onpointermove = () => onHover?.(entry, i);
    container.append(b);
  });
  if (pending && entries.length) container.append(el('div', ui.loadingClass, 'Searching Compass…'));
  if (onMore) container.append(...searchMoreButtons(onMore, variant));
}

// Shared Filters panel, used inside the app-bar search dropdown and the command palette.
function buildSearchFilters(onChange, { commands = false, views = [] } = {}) {
  const panel = el('div', 'filters-panel search-filters');
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', 'Search filters');
  const S = () => settings.search;
  const commit = () => { saveSettings({ now: true }); onChange?.(); };
  const boolRow = (parent, label, key) => {
    const row = el('label', 'search-filter-row');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = !!S()[key];
    box.onchange = () => { S()[key] = box.checked; commit(); };
    row.append(box, el('span', '', label));
    parent.append(row);
  };
  const listRow = (parent, label, key, id) => {
    const row = el('label', 'search-filter-row');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = !S()[key].includes(id);
    box.onchange = () => {
      const set = new Set(S()[key]);
      if (box.checked) set.delete(id); else set.add(id);
      S()[key] = [...set];
      commit();
    };
    row.append(box, el('span', '', label));
    parent.append(row);
  };
  const group = title => {
    const g = el('div', 'search-filter-group');
    g.append(el('div', 'search-filter-title', title));
    const list = el('div', 'search-filter-list');
    g.append(list);
    panel.append(g);
    return list;
  };
  const inList = group('Search in');
  boolRow(inList, 'Titles and names', 'titles');
  boolRow(inList, 'Details: task instructions, news posts, chronicle entries', 'details');
  const contentList = group('Content');
  for (const src of SEARCH_SOURCES) listRow(contentList, src.label, 'sourcesOff', src.id);
  if (commands) {
    const cmdList = group('Commands');
    boolRow(cmdList, 'Actions and preferences', 'commands');
  }
  const pageViews = views.filter(v => v.id !== 'settings');
  if (pageViews.length) {
    const pageList = group('Pages');
    for (const v of pageViews) listRow(pageList, v.label, 'pagesOff', v.id);
  }
  const actions = el('div', 'search-filter-actions');
  const reset = el('button', 'search-filter-reset', 'Turn all on');
  reset.type = 'button';
  reset.onclick = () => {
    settings.search = { ...SETTINGS_DEFAULT.search, sourcesOff: [], pagesOff: [] };
    for (const box of panel.querySelectorAll('input[type="checkbox"]')) box.checked = true;
    commit();
  };
  actions.append(reset);
  panel.append(actions);
  const hint = el('p', 'search-filter-hint');
  hint.append(
    el('span', '', 'Tip: type '), el('code', '', 'due:today'), el('span', '', ', '),
    el('code', '', 'type:task'), el('span', '', ' or '), el('code', '', 'class:maths'),
    el('span', '', ' in the search box to filter results.'),
  );
  panel.append(hint);
  return panel;
}

// Open, close and position a filter panel as a separate floating box: it fades/slides down
// below its button and hides after closing. Shared by learning task, app-bar search and palette filters.
function attachFilterPanel({ button, panel, container, align = 'left' }) {
  let isOpen = false, closeTimer = 0, frame = 0;
  const place = () => {
    const box = container.getBoundingClientRect();
    const width = panel.offsetWidth;
    const vw = document.documentElement.clientWidth;
    let left = align === 'right' ? button.offsetLeft + button.offsetWidth - width : button.offsetLeft;
    left = Math.min(left, vw - width - 8 - box.left);
    left = Math.max(left, 8 - box.left);
    panel.style.left = `${left}px`;
  };
  const open = () => {
    clearTimeout(closeTimer);
    closeTimer = 0;
    isOpen = true;
    panel.hidden = false;
    panel.classList.remove('open');
    place();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { if (isOpen) panel.classList.add('open'); });
    button.setAttribute('aria-expanded', 'true');
  };
  const close = () => {
    if (!isOpen && panel.hidden) return;
    isOpen = false;
    cancelAnimationFrame(frame);
    panel.classList.remove('open');
    button.setAttribute('aria-expanded', 'false');
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => { if (!isOpen) panel.hidden = true; }, 200);
  };
  const toggle = () => { if (isOpen) close(); else open(); };
  const dispose = () => { clearTimeout(closeTimer); cancelAnimationFrame(frame); };
  button.setAttribute('aria-haspopup', 'true');
  button.setAttribute('aria-expanded', 'false');
  return { open, close, toggle, isOpen: () => isOpen, dispose };
}

// ---- older items on demand (shared by news and chronicle) ----
function searchMoreState(id) {
  const st = searchMore[id];
  if (!st || !searchSourceOn(id)) return { available: false, loading: false };
  const rec = searchSourceCache.get(id);
  if (!rec || !rec.done || rec.failed) return { available: false, loading: false };
  return { available: !st.done && !st.loading, loading: st.loading };
}

async function searchLoadOlder(id, onChange) {
  const st = searchMore[id], cfg = SEARCH_OLDER[id];
  const rec = searchSourceCache.get(id);
  if (!cfg || !rec || !rec.done || rec.failed || st.loading || st.done) return 0;
  st.loading = true;
  try { onChange?.(); } catch { /* ignore */ }
  let added = 0;
  try {
    const data = await cfg.fetch(st);
    const items = cfg.items(data);
    const existing = new Set((rec.entries || []).map(e => e.id));
    const fresh = [];
    for (const it of items) {
      const e = cfg.entry(it, true);
      if (existing.has(e.id)) continue;
      existing.add(e.id);
      fresh.push(e);
    }
    for (const e of fresh) rec.entries.push(prepSearchEntry(e));
    added = fresh.length;
    if (added) st.oldLoaded = true;
    cfg.advance(items, st, data, fresh);
  } catch (err) {
    console.warn(`[Complus] search: could not load ${cfg.label}`, err);
  } finally {
    st.loading = false;
  }
  try { onChange?.(); } catch { /* ignore */ }
  return added;
}
