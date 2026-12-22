// Notifications: a bell in the page header, a toast when something new turns up, and a page that lists them. Sources for now:
// new reports, and changes to your upcoming lessons (cancelled, a covering teacher, a different room). Checked when the page opens
// and every 20 minutes. Kept in storage.local so they survive reloads; what was seen is remembered so nothing is announced twice.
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
  } catch (err) {
    console.warn('[Compass Timetable] could not open notification target', err);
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
    const keys = Object.keys(notifyState.seen);
    if (keys.length > 600) for (const k of keys.sort((a, b) => notifyState.seen[a] - notifyState.seen[b]).slice(0, keys.length - 600)) delete notifyState.seen[k];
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

// What to look at: reports and the next six days of lessons. Returns the new items.
async function checkNotifications() {
  await loadNotify();
  const fresh = [], quiet = !notifyState.primed;               // first run: learn what exists without announcing all of it
  try {
    for (const r of normaliseReports(await getMyReports())) {
      const it = addNotification({ key: `report:${r.id}`, kind: 'report', title: 'A report has been published', body: r.title + (r.school ? ` (${r.school})` : ''), target: { type: 'report', id: r.id } }, quiet);
      if (it) fresh.push(it);
    }
  } catch { /* reports not available: carry on */ }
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
      const push = (kind, title, body, v) => { const it = addNotification({ key: `chg:${l.id}:${kind}:${v}`, kind: 'change', title, body, target }); if (it) fresh.push(it); };
      if (ch.cancelled || l.cancelled) push('cancel', 'A lesson was cancelled', label, 'x');
      if (ch.teacher && ch.teacher !== ch.teacherWas) push('teacher', `${ch.teacher} is covering`, `${label}${ch.teacherWas ? `. Usually ${ch.teacherWas}.` : ''}`, ch.teacher);
      if (ch.room && ch.room !== ch.roomWas) push('room', `Room change to ${ch.room}`, `${label}${ch.roomWas ? `. Usually ${ch.roomWas}.` : ''}`, ch.room);
    }
  } catch { /* timetable not available: carry on */ }
  notifyState.primed = true;
  saveNotify();
  return fresh;
}

// ---- the bell and the toasts ----
function initNotifications({ top, root, show }) {
  const bell = el('button', 'bell');
  bell.type = 'button';
  bell.title = 'Notifications';
  bell.setAttribute('aria-label', 'Notifications');
  bell.append(iconNode('bell'));
  const badge = el('span', 'bell-badge');
  bell.append(badge);
  bell.onclick = () => show('notifications');
  top.append(bell);
  const toasts = el('div', 'toasts');
  toasts.setAttribute('aria-live', 'polite');
  root.append(toasts);

  const paint = () => { const n = unreadCount(); badge.textContent = n > 9 ? '9+' : String(n); badge.hidden = n === 0; bell.classList.toggle('has-new', n > 0); };
  notifyBus.add(paint);

  const toast = items => {
    if (items?.length) sfx('notify');
    const t = el('div', 'toast');
    t.setAttribute('role', 'status');
    const ic = el('span', 'toast-ic');
    ic.append(iconNode(items[0].kind === 'report' ? 'reports' : 'warning'));
    const text = el('div', 'toast-text');
    text.append(el('strong', '', items.length === 1 ? items[0].title : `${items.length} new notifications`), el('span', '', items.length === 1 ? items[0].body : items.slice(0, 2).map(i => i.title).join('. ')));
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
      notifyViewHooks?.show ? notifyViewHooks.show('notifications') : show('notifications');
    };
    toasts.append(t);
    while (toasts.children.length > 3) toasts.firstChild.remove();
    if (!notifyNoAnim() && t.animate) t.animate([{ opacity: 0, translate: '32px 0' }, { opacity: 1, translate: '0 0' }], { duration: notifyMotionMs(320), easing: NOTIFY_EASE_OUT });
    setTimeout(out, 8000);
  };

  let timer = 0, last = 0;
  const run = async () => {
    last = Date.now();
    const fresh = await checkNotifications().catch(() => []);
    if (fresh.length) toast(fresh);
    paint();
  };
  loadNotify().then(() => { paint(); setTimeout(run, 2500); });
  timer = setInterval(run, 20 * 60 * 1000);
  const onVisible = () => { if (!document.hidden && Date.now() - last > 5 * 60 * 1000) run(); };
  document.addEventListener('visibilitychange', onVisible);
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); notifyBus.delete(paint); };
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
      ic.append(iconNode(i.kind === 'report' ? 'reports' : 'warning'));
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
      : 'Nothing new. Published reports and changes to your lessons show up here.');
    clear.disabled = !notifyState.items.length;
    readAll.disabled = !unreadCount();
  };
  const markRead = () => { markAllNotificationsRead(); };
  unreadOnly.onclick = () => { notifyUi.unreadOnly = !notifyUi.unreadOnly; draw(); };
  readAll.onclick = () => { markRead(); draw(); };
  clear.onclick = () => { notifyState.items = []; saveNotify(); draw(); };
  refresh.onclick = async () => { refresh.disabled = true; refresh.textContent = 'Checking…'; await checkNotifications().catch(() => {}); refresh.textContent = 'Check now'; refresh.disabled = false; draw(); };
  notifyBus.add(draw);
  loadNotify().then(draw);
  // Read state changes only when the user opens an item or marks all as read.
  return () => { notifyBus.delete(draw); };
}
