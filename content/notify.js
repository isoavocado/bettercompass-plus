// Notifications: the bell and dropdown in the page header, a toast when something new turns up, desktop notifications
// (optional), and a page that lists them. Sources: new reports, lesson changes, due/overdue tasks, new grades and school news.
// Checked soon after the page opens, every 20 minutes, and when the tab becomes visible again. Kept in storage.local so they
// survive reloads; what was seen is remembered so nothing is announced twice. Quiet hours keep items in the bell but stop
// sound, toasts and desktop notifications.
const NOTIFY_MAX = 120;
const NOTIFY_EASE_OUT = 'cubic-bezier(.2, .8, .2, 1)';
const NOTIFY_EASE_IN = 'cubic-bezier(.4, 0, 1, 1)';
const notifyReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const notifyNoAnim = () => notifyReducedMotion() || settings.appearance?.fx?.windowAnim === 'none';
const notifyMotionMs = ms => ms * (100 / (settings.appearance?.fx?.speed ?? 100));
const notifyState = { items: [], seen: {}, primed: false, loaded: false };
const notifyUi = { unreadOnly: false };                       // survives re-renders of the notifications page
const notifyBus = new Set();                                  // functions to call when the list changes
let notifySaveTimer = 0;
let notifyViewHooks = null;                                   // { show, root } set by main.js after mount

function setNotifyViewHooks(show, root) {
  notifyViewHooks = show ? { show, root } : null;
}

function markAllNotificationsRead() {
  let changed = false;
  for (const i of notifyState.items) if (!i.read) { i.read = true; changed = true; }
  if (changed) saveNotify();
  return changed;
}

const notifyKindIcon = kind =>
  kind === 'report' ? 'reports' : kind === 'task' ? 'tasks' : kind === 'grade' ? 'chart' : kind === 'news' ? 'news' : kind === 'search' ? 'search' : 'warning';

// Open the page or window a notification is about. Falls back to the Notifications page.
function openNotification(item) {
  if (!item) return false;
  if (!item.read) { item.read = true; saveNotify(); }
  const hooks = notifyViewHooks;
  if (!hooks) return false;
  const t = item.target;
  try {
    if (t?.type === 'report') {
      hooks.show('reports', true);
      focusSearchHit(hooks.root, root => [...root.querySelectorAll('.rep-row')].find(n => n.dataset.searchId === String(t.id)));
      return true;
    }
    if (t?.type === 'lesson' && t.id) {
      hooks.show('timetable', true);
      openLesson({ ...t, start: t.start ? new Date(t.start) : null }, searchAnchor(hooks.root));
      return true;
    }
    if (t?.type === 'task' && t.id != null) {
      hooks.show('tasks', true);
      const want = String(t.id);
      focusSearchHit(hooks.root, root => {
        for (const n of root.querySelectorAll('.task[data-task-id]')) if (n.dataset.taskId === want) return n;
        return null;
      }, node => { try { node.click(); } catch { /* ignore */ } });
      return true;
    }
    if (t?.type === 'news') {
      try { invalidateFeed(); } catch { /* ignore */ }
      if (t.id != null) { try { newsFocusId = String(t.id); } catch { /* ignore */ } }
      hooks.show('news', true);
      return true;
    }
    if (t?.type === 'savedSearch' && t.q) {
      if (typeof hooks.openSearch === 'function') { hooks.openSearch(t.q); return true; }
      return false;
    }
  } catch (err) {
    console.warn('[Complus] could not open notification target', err);
  }
  hooks.show('notifications');
  return true;
}

async function loadNotify() {
  if (notifyState.loaded) return;
  try {
    const saved = (await browser.storage.local.get('notifications')).notifications;
    if (saved && Array.isArray(saved.items)) Object.assign(notifyState, { items: saved.items.slice(0, NOTIFY_MAX), seen: saved.seen ?? {}, primed: !!saved.primed });
  } catch { /* start empty */ }
  notifyState.loaded = true;
}
function saveNotify() {
  clearTimeout(notifySaveTimer);
  notifySaveTimer = setTimeout(() => {
    const prune = (list, max) => { if (list.length > max) for (const k of list.sort((a, b) => notifyState.seen[a] - notifyState.seen[b]).slice(0, list.length - max)) delete notifyState.seen[k]; };
    const keys = Object.keys(notifyState.seen);
    prune(keys.filter(k => !k.startsWith('saved-search')), 600);
    prune(keys.filter(k => k.startsWith('saved-search')), 2000);      // alert matches have their own, larger cap
    Promise.resolve(browser.storage.local.set({ notifications: { items: notifyState.items, seen: notifyState.seen, primed: notifyState.primed } })).catch(() => {});
  }, 400);
  for (const f of notifyBus) f();
}
const unreadCount = () => notifyState.items.filter(i => !i.read).length;

// returns the new item, or null if this key was already announced (or `quiet`: remember it without listing it)
function addNotification({ key, kind, title, body = '', target = null }, quiet = false) {
  if (notifyState.seen[key]) return null;
  notifyState.seen[key] = Date.now();
  if (quiet) return null;
  const item = { id: key, kind, title, body, at: Date.now(), read: false, ...(target ? { target } : {}) };
  notifyState.items.unshift(item);
  notifyState.items = notifyState.items.slice(0, NOTIFY_MAX);
  return item;
}

const nfWhen = d => `${d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}, ${hm(d)}`;

// ---- quiet hours ----
function notifyClockMinutes(s) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(s || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
// True only when quiet hours are on and the local time is inside quietStart..quietEnd.
// Ranges that cross midnight (22:00 to 07:00) work, and equal start/end means off.
function notifyInQuietHours(now = new Date()) {
  const cfg = settings.notify;
  if (!cfg?.quiet) return false;
  const start = notifyClockMinutes(cfg.quietStart), end = notifyClockMinutes(cfg.quietEnd);
  if (start == null || end == null || start === end) return false;
  const mins = now.getHours() * 60 + now.getMinutes();
  return start < end ? mins >= start && mins < end : mins >= start || mins < end;
}

// ---- task, grade and news helpers ----
// Fetch one bounded page of tasks (the same page size as the Learning tasks page), earliest due first.
async function fetchNotifyTasks() {
  const userId = await resolveUserId();
  if (!userId) return [];
  const raw = await fetchTasks({ limit: 500, sort: TASK_SORT_DUE_ASC });
  await ensureDismissedLoaded().catch(() => {});
  return normaliseTasks(raw, userId);
}

// What to look at: reports, tasks and grades, school news, and the next six days of lessons. Returns the new items.
async function checkNotifications() {
  await loadNotify();
  const fresh = [], quiet = !notifyState.primed;               // first run: learn what exists without announcing all of it
  const cfg = settings.notify ?? {};
  try {
    for (const r of normaliseReports(await getMyReports())) {
      const it = addNotification({ key: `report:${r.id}`, kind: 'report', title: 'A report has been published', body: r.title + (r.school ? ` (${r.school})` : ''), target: { type: 'report', id: r.id } }, quiet);
      if (it) fresh.push(it);
    }
  } catch { /* reports not available: carry on */ }

  if (cfg.dueTasks !== false || cfg.grades !== false) {
    try {
      const tasks = await fetchNotifyTasks();
      const now = Date.now();
      const soonMs = 24 * 60 * 60 * 1000;                      // "due soon" = due in the next 24 hours
      for (const t of tasks) {
        if (!t || t.id == null || t.hidden) continue;
        const id = String(t.id);
        const name = String(t.name || 'Task').slice(0, 80);
        const subjectLabel = t.subject || t.group || '';
        const subject = [t.subject, t.group && t.group !== t.subject ? t.group : ''].filter(Boolean).join(' · ');
        const target = { type: 'task', id, name };
        if (cfg.dueTasks !== false && !t.submitted && !t.dismissed && t.due instanceof Date && !isNaN(t.due)) {
          const due = t.due.getTime();
          if (due > now && due <= now + soonMs) {
            const it = addNotification({
              key: `task-due:${id}:${due}`, kind: 'task', title: `Task due soon: ${name}`,
              body: `${subject ? `${subject} · ` : ''}${dueText(t, now)}`, target,
            }, quiet);
            if (it) fresh.push(it);
          } else if (due < now) {
            const it = addNotification({
              key: `task-overdue:${id}:${due}`, kind: 'task', title: `Overdue task: ${name}`,
              body: `${subject ? `${subject} · ` : ''}${dueText(t, now)}`, target,
            }, quiet);
            if (it) fresh.push(it);
          }
        }
        if (cfg.grades !== false && Array.isArray(t.results) && t.results.length) {
          const result = t.primary ?? t.results[0];
          const shown = fmtResult(result);
          const sig = t.results.map(r => `${r.name}:${r.short}:${r.value}:${r.max}`).join('~').slice(0, 300);
          const title = subjectLabel ? `New grade: ${shown} in ${subjectLabel}` : `New grade: ${shown}`;
          const it = addNotification({
            key: `grade:${id}:${sig}`, kind: 'grade', title,
            body: `${name}${result?.name ? ` · ${result.name}` : ''}`, target,
          }, quiet);
          if (it) fresh.push(it);
        }
      }
    } catch { /* tasks not available: carry on */ }
  }

  if (cfg.news !== false) {
    try {
      const items = normaliseFeedRaw(await fetchFeed({ count: 10 }));
      for (const it of items) {
        if (!it || (!it.title && !it.text)) continue;
        const id = it.id ?? it.raw?.newsFeedItemId ?? it.raw?.id ?? `${it.title}|${it.date ? it.date.getTime() : ''}`;
        const body = [it.title || '(untitled)', it.author].filter(Boolean).join(' · ');
        const note = addNotification({
          key: `news:${id}`, kind: 'news', title: 'New school news', body,
          target: { type: 'news', id: it.id != null ? String(it.id) : null },
        }, quiet);
        if (note) fresh.push(note);
      }
    } catch { /* feed not available: carry on */ }
  }

  try {
    const start = startOfDay(new Date()), now = Date.now();
    const lessons = asList(await getEvents(start, addDays(start, 6))).filter(e => e && !e.allDay).map(normalise)
      .filter(l => !isNaN(l.start) && l.finish > now && !l.hidden && l.id);
    const seenClass = new Set();
    for (const l of lessons) {
      const cls = activityIdOf(l.id);
      if (!seenClass.has(cls)) { seenClass.add(cls); try { await getClassLessons(l.id); } catch { continue; } }
      let ch = null;
      try { ch = await getInstanceChanges(l.id); } catch { continue; }
      if (!ch) continue;
      const label = `${l.subject}, ${nfWhen(l.start)}`;
      const target = { type: 'lesson', id: l.id, subject: l.subject, code: l.code,
        start: l.start instanceof Date ? l.start.toISOString() : l.start, bg: l.bg, fg: l.fg };
      const push = (kind, title, body, v) => { const it = addNotification({ key: `chg:${l.id}:${kind}:${v}`, kind: 'change', title, body, target }, quiet); if (it) fresh.push(it); };
      if (ch.cancelled || l.cancelled) push('cancel', 'A lesson was cancelled', label, 'x');
      if (ch.teacher && ch.teacher !== ch.teacherWas) push('teacher', `${ch.teacher} is covering`, `${label}${ch.teacherWas ? `. Usually ${ch.teacherWas}.` : ''}`, ch.teacher);
      if (ch.room && ch.room !== ch.roomWas) push('room', `Room change to ${ch.room}`, `${label}${ch.roomWas ? `. Usually ${ch.roomWas}.` : ''}`, ch.room);
    }
  } catch { /* timetable not available: carry on */ }
  // Saved searches with "Notify me" ticked: run each query over the search sources and add new matches.
  if (cfg.savedSearches !== false && typeof loadSavedSearches === 'function' && typeof contentSearchMatches === 'function') {
    try {
      const alerts = (await loadSavedSearches()).filter(s => s.alert);
      if (alerts.length) {
        ensureContentSearch(() => {});
        for (let i = 0; i < 80 && contentSearchPending(); i++) await new Promise(r => setTimeout(r, 100));
        for (const s of alerts) {
          const armKey = `saved-search-armed:${s.id}`;
          const firstRun = !notifyState.seen[armKey];      // remember current matches quietly, then announce only new ones
          if (firstRun) notifyState.seen[armKey] = Date.now();
          const parsed = searchParseQuery(s.q);
          const groups = contentSearchMatches(parsed.tokens, 3, parsed.chips);
          let added = 0;
          for (const { src, hits } of groups) {
            for (const hit of hits) {
              if (!firstRun && added >= 3) break;
              const key = `saved-search:${s.id}:${src.id}:${hit.id ?? hit.title}`;
              const note = addNotification({
                key, kind: 'search', title: `New match for “${s.name}”`,
                body: [hit.title, src.label].filter(Boolean).join(' · ').slice(0, 160),
                target: { type: 'savedSearch', id: s.id, q: s.q },
              }, quiet || firstRun);
              if (note) { fresh.push(note); if (!firstRun) added++; }
            }
          }
        }
      }
    } catch { /* saved search alerts are optional */ }
  }
  notifyState.primed = true;
  saveNotify();
  return fresh;
}

// ---- toasts and desktop notifications ----
function notifyToastBox(root) {
  if (!root) return null;
  let box = root.querySelector('.toasts');
  if (!box || box.getRootNode() !== root) {
    box?.remove();
    box = el('div', 'toasts');
    box.setAttribute('aria-live', 'polite');
    root.append(box);
  }
  return box;
}

function notifyShowToast(items) {
  const toasts = notifyToastBox(notifyViewHooks?.root);
  if (!toasts || !items?.length) return;
  const t = el('div', 'toast');
  t.setAttribute('role', 'status');
  const ic = el('span', 'toast-ic');
  ic.append(iconNode(notifyKindIcon(items[0].kind)));
  const text = el('div', 'toast-text');
  text.append(
    el('strong', '', items.length === 1 ? items[0].title : `${items.length} new notifications`),
    el('span', '', items.length === 1 ? (items[0].body || '') : items.slice(0, 2).map(i => i.title).join('. ')),
  );
  const close = el('button', 'btn small');
  close.append(iconNode('close'));
  close.setAttribute('aria-label', 'Dismiss');
  t.append(ic, text, close);
  const out = () => {
    if (!t.isConnected) return;
    const a = !notifyNoAnim() && t.animate ? t.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '24px 0' }], { duration: notifyMotionMs(200), easing: NOTIFY_EASE_IN, fill: 'forwards' }) : null;
    if (a) a.onfinish = () => t.remove(); else t.remove();
  };
  close.onclick = e => { e.stopPropagation(); out(); };
  t.onclick = () => {
    out();
    if (items.length === 1 && openNotification(items[0])) return;
    notifyViewHooks?.show?.('notifications');
  };
  toasts.append(t);
  while (toasts.children.length > 3) toasts.firstChild.remove();
  if (!notifyNoAnim() && t.animate) t.animate([{ opacity: 0, translate: '32px 0' }, { opacity: 1, translate: '0 0' }], { duration: notifyMotionMs(320), easing: NOTIFY_EASE_OUT });
  setTimeout(out, 8000);
}

function notifyDesktopNotifications(items) {
  if (!settings.notify?.browser || !Array.isArray(items) || !items.length) return;
  for (const item of items.slice(0, 3)) {
    try {
      Promise.resolve(browser.runtime.sendMessage({
        type: 'showNotification', id: item.id, title: item.title, body: item.body || '',
      })).catch(() => {});
    } catch { /* extension messaging can be unavailable */ }
  }
}

// Runs a check, updates the bell through notifyBus, and announces fresh items unless quiet hours are on.
async function runNotificationCheck({ announce = true } = {}) {
  const fresh = await checkNotifications().catch(() => []);
  if (announce && fresh.length && !notifyInQuietHours()) {
    sfx('notify');
    notifyShowToast(fresh);
    notifyDesktopNotifications(fresh);
  }
  return fresh;
}

// Starts the timers: soon after mount, every 20 minutes, and when the tab becomes visible after a break.
// Returns a cleanup function for the shell.
function initNotifyWatcher({ isEnabled = () => true, initialDelay = 4000 } = {}) {
  let timer = 0, boot = 0, last = 0;
  const run = () => {
    if (!isEnabled()) return;
    last = Date.now();
    runNotificationCheck({ announce: true }).catch(() => {});
  };
  loadNotify().catch(() => {});
  boot = setTimeout(run, initialDelay);
  timer = setInterval(run, 20 * 60 * 1000);
  const onVisible = () => {
    if (!document.hidden && isEnabled() && Date.now() - last > 5 * 60 * 1000) run();
  };
  document.addEventListener('visibilitychange', onVisible);
  return () => { clearTimeout(boot); clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
}

// ---- the page ----
function renderNotifications(container) {
  const page = el('div', 'notify-page');
  const bar = el('div', 'staff-bar');
  const readAll = el('button', 'btn small', 'Mark all as read');
  const clear = el('button', 'btn small', 'Clear all');
  const refresh = el('button', 'btn small', 'Check now');
  const unreadOnly = el('button', 'btn small', 'Unread only');
  unreadOnly.type = 'button';
  bar.append(refresh, unreadOnly, readAll, clear);
  const list = el('div', 'notify-list');
  const status = el('p', 'status');
  page.append(bar, list, status);
  container.append(page);

  const ago = t => {
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  };
  const draw = () => {
    const shown = notifyState.items.filter(i => !notifyUi.unreadOnly || !i.read);
    unreadOnly.classList.toggle('active', notifyUi.unreadOnly);
    unreadOnly.setAttribute('aria-pressed', String(notifyUi.unreadOnly));
    unreadOnly.textContent = notifyUi.unreadOnly ? 'Showing unread' : 'Unread only';
    const rows = shown.map(i => {
      const row = el('button', `notify-row${i.read ? '' : ' unread'}`);
      row.type = 'button';
      row.title = i.target ? 'Open this notification' : 'Mark as read';
      const ic = el('span', 'rep-ic');
      ic.append(iconNode(notifyKindIcon(i.kind)));
      const main = el('span', 'ev-main');
      main.append(el('span', 'ev-name', i.title), ...(i.body ? [el('span', 'ev-meta', i.body)] : []));
      row.append(ic, main, el('span', 'feed-meta', ago(i.at)));
      row.onclick = () => {
        if (!i.read) { i.read = true; saveNotify(); }
        openNotification(i);
      };
      return row;
    });
    const panel = el('div', 'ev-panel glass');
    panel.append(...rows);
    list.replaceChildren(...(rows.length ? [panel] : []));
    status.textContent = rows.length ? '' : (notifyUi.unreadOnly && notifyState.items.length
      ? 'No unread notifications.'
      : 'Nothing new. Reports, lesson changes, due tasks, grades and school news show up here.');
    clear.disabled = !notifyState.items.length;
    readAll.disabled = !unreadCount();
  };
  const markRead = () => { markAllNotificationsRead(); };
  unreadOnly.onclick = () => { notifyUi.unreadOnly = !notifyUi.unreadOnly; draw(); };
  readAll.onclick = () => { markRead(); draw(); };
  clear.onclick = () => { notifyState.items = []; saveNotify(); draw(); };
  refresh.onclick = async () => {
    refresh.disabled = true; refresh.textContent = 'Checking…';
    await runNotificationCheck({ announce: false }).catch(() => {});
    refresh.textContent = 'Check now'; refresh.disabled = false; draw();
  };
  notifyBus.add(draw);
  loadNotify().then(draw);
  // Read state changes only when the user opens an item or marks all as read.
  return () => { notifyBus.delete(draw); };
}
