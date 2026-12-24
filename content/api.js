// ---- date helpers (all LOCAL time) ----
const dayKey = d => d.toLocaleDateString('sv'); // YYYY-MM-DD in local time

const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

function mondayOf(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

// On Sat/Sun default to next week
function startWeek(d = new Date()) {
  const m = mondayOf(d);
  if (d.getDay() === 0 || d.getDay() === 6) m.setDate(m.getDate() + 7);
  return m;
}

// ---- user id ----
let cachedUserId = null;

function getUserId() {
  try {
    const w = window.wrappedJSObject ?? window;
    const id = Number(w.Compass?.organisationUserId ?? w.Compass?.userId);
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch { return null; }
}

async function resolveUserId() {
  if (cachedUserId) return cachedUserId;
  for (let i = 0; i < 20; i++) {              // page may set it slightly after document_idle
    const id = getUserId();
    if (id) {
      cachedUserId = id;
      browser.storage.local.set({ userId: id });
      return id;
    }
    // Chrome content scripts cannot read the page's window.Compass: ask the background to read it in the page world.
    if (!window.wrappedJSObject) {
      try {
        const answer = await browser.runtime.sendMessage({ type: 'getPageUserId' });
        const remote = Number(answer?.id);
        if (answer?.ok && Number.isInteger(remote) && remote > 0) {
          cachedUserId = remote;
          browser.storage.local.set({ userId: remote });
          return remote;
        }
      } catch { /* background may not be ready yet */ }
    }
    await new Promise(r => setTimeout(r, 250));
  }
  const { userId } = await browser.storage.local.get('userId');   // last known good
  if (!userId) markSignedOut("Compass didn't give this page a user, so it looks like you're signed out.");
  return (cachedUserId = userId ?? null);
}

// ---- calendar ----
// start/end are local-midnight Dates, inclusive.
async function fetchEvents(userId, start, end, signal) {
  const days = Math.round((end - start) / 864e5) + 1;
  const res = checkAuth(await netFetch('Calendar events',
    `/Services/Calendar.svc/GetCalendarEventsByUser?sessionstate=readonly&ExcludeNonRelevantPd=true&_dc=${Date.now()}`,
    {
      method: 'POST',
      signal,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json, text/plain, */*',
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        userId,
        homePage: true,
        activityId: null,
        subjectId: null,
        locationId: null,
        staffIds: null,
        startDate: dayKey(start),
        endDate: dayKey(end),
        page: 1,
        start: 0,
        limit: Math.max(200, days * 12),
      }),
    }
  ));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return json.d ?? json;
}

// Shared, de-duplicated, short-lived cache. Callers share one in-flight request per range
// and should check their own AbortSignal after awaiting rather than cancelling it.
const eventCache = new Map();            // 'start|end' -> { at, promise }
const EVENT_TTL = 10 * 60 * 1000;

// Saved copies of timetable ranges, so the timetable still shows when Compass can't be reached. Kept in storage.local
// (newest 24 ranges). A copy that was served instead of a live answer carries `staleAt` (when it was saved).
const EVENT_STORE_MAX = 24;
let eventStore = null, eventStoreTimer = 0;
async function loadEventStore() {
  if (eventStore) return eventStore;
  try { eventStore = (await browser.storage.local.get('eventStore')).eventStore ?? {}; } catch { eventStore = {}; }
  return eventStore;
}
function persistEvents(key, events) {
  loadEventStore().then(store => {
    store[key] = { at: Date.now(), events };
    const keys = Object.keys(store);
    if (keys.length > EVENT_STORE_MAX) for (const k of keys.sort((a, b) => store[a].at - store[b].at).slice(0, keys.length - EVENT_STORE_MAX)) delete store[k];
    clearTimeout(eventStoreTimer);
    eventStoreTimer = setTimeout(() => Promise.resolve(browser.storage.local.set({ eventStore: store })).catch(() => {}), 800);
  });
}

function getEvents(start, end) {
  const key = dayKey(start) + '|' + dayKey(end);
  const hit = eventCache.get(key);
  if (hit && Date.now() - hit.at < EVENT_TTL) return hit.promise;

  const promise = (async () => {
    try {
      const userId = await resolveUserId();
      if (!userId) throw new Error("Couldn't determine your Compass user ID");
      const events = await fetchEvents(userId, start, end);
      persistEvents(key, events);
      return events;
    } catch (err) {                                          // Compass is unreachable (or refusing us): use the saved copy if there is one
      const saved = (await loadEventStore())[key];
      if (!saved) throw err;
      const copy = Array.isArray(saved.events) ? [...saved.events] : { ...saved.events };
      Object.defineProperty(copy, 'staleAt', { value: saved.at, enumerable: false });
      return copy;
    }
  })();
  eventCache.set(key, { at: Date.now(), promise });
  promise.then(r => { if (r?.staleAt) eventCache.set(key, { at: Date.now() - EVENT_TTL + 30000, promise }); })   // a saved copy is retried after 30 s
    .catch(() => eventCache.delete(key));
  return promise;
}

const getWeekEvents = monday => getEvents(monday, addDays(monday, 4));

// ---- news feed (Services/Feed.svc) ----
const FEED_WRITE_LABELS = { GetFeedItems: 'News feed', SetRead: 'News read state', SaveToUser: 'News saved state', ReactToItem: 'News reaction' };
async function feedPost(method, body, signal) {
  const res = checkAuth(await netFetch(FEED_WRITE_LABELS[method] ?? `News: ${method}`, `/Services/Feed.svc/${method}`, {
    method: 'POST',
    signal,
    credentials: 'same-origin',
    headers: { Accept: '*/*', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  if (!text) return null;
  try { const j = JSON.parse(text); return j.d ?? j; }
  catch {
    // Not JSON. The write actions (SetRead, SaveToUser, ReactToItem) only care that the
    // call went through, so they get the raw text back; fetchFeed turns it into an error.
    return text;
  }
}

// cursor = id of the last item you already have (as a string); omit for the first page
const fetchFeed = async ({ count = 20, cursor = null, savedOnly = false } = {}, signal) => {
  const raw = await feedPost('GetFeedItems', {
    ...(cursor != null && { cursor: String(cursor) }),
    count,
    sortBy: 2,
    filterOptions: { isSavedOnly: savedOnly, readFilter: 1, tags: [] },
  }, signal);
  // feedPost hands back the raw text when the answer was not JSON: that is a broken
  // reply, not an empty feed, so say so rather than showing "no items".
  if (typeof raw === 'string') throw new Error('the feed service answered with something unreadable');
  return raw;
};

const feedCache = new Map();            // 'all' | 'saved' -> { at, promise } (first page only)
const FEED_TTL = 2 * 60 * 1000;
const invalidateFeed = () => feedCache.clear();

function getFeed(savedOnly = false) {
  const key = savedOnly ? 'saved' : 'all';
  const hit = feedCache.get(key);
  if (hit && Date.now() - hit.at < FEED_TTL) return hit.promise;
  const promise = fetchFeed({ count: 20, savedOnly });
  feedCache.set(key, { at: Date.now(), promise });
  promise.catch(() => feedCache.delete(key));
  return promise;
}

// actions (the caller owns optimistic UI + rollback)
const setFeedRead = (feedItemId, isRead) => feedPost('SetRead', { feedItemId, isRead });
const setFeedSaved = async (feedItemId, isSaved) =>
  feedPost('SaveToUser', { feedItemId, isSaved, userId: await resolveUserId() });

// ---- a class's own news feed ----
// Feed.svc/GetFeedItemsByActivityId answers with the same item shape as the main feed.
// These items cannot be saved or marked read, so there are no write calls for them.
async function fetchClassFeed(activityId, count = 10, signal) {
  const res = checkAuth(await netFetch('Class news feed', '/Services/Feed.svc/GetFeedItemsByActivityId', {
    method: 'POST', signal, credentials: 'same-origin',
    headers: { Accept: 'application/json, text/javascript, */*; q=0.01', 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ count, activityId: String(activityId) }),
  }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json().then(j => j.d ?? j);
}

const classFeedCache = new Map();         // activity id -> { at, promise }
const CLASS_FEED_TTL = 2 * 60 * 1000;
function getClassFeed(activityId, count = 10) {
  const key = String(activityId);
  const hit = classFeedCache.get(key);
  if (hit && Date.now() - hit.at < CLASS_FEED_TTL) return hit.promise;
  const promise = fetchClassFeed(key, count);
  classFeedCache.set(key, { at: Date.now(), promise });
  promise.catch(() => classFeedCache.delete(key));
  return promise;
}

const reactToFeedItem = (feedItemId, reactionType = 1) =>
  feedPost('ReactToItem', { feedItemId, reactionType });

// ---- chronicle (the school's entries about you: commendations, detentions, ...) ----
async function fetchChronicle({ start = 0, pageSize = 20, signal } = {}) {
  const userId = await resolveUserId();
  if (!userId) throw new Error("Couldn't determine your Compass user ID");
  const year = new Date().getFullYear();
  const res = checkAuth(await netFetch('Chronicle', '/Services/ChronicleV2.svc/GetUserChronicleFeedThin', {
    method: 'POST',
    signal,
    credentials: 'same-origin',
    headers: { Accept: '*/*', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify({
      targetUserId: userId,
      startDate: `${year}-01-01T00:00:00.000Z`,
      endDate: `${year}-12-31T12:59:59.000Z`,
      filterCategoryIds: [-1],
      asParent: false,
      start,
      pageSize,
      sortOrder: 0,
    }),
  }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return json.d ?? json;
}

// ---- staff directory ----
async function fetchStaff(signal) {
  const res = checkAuth(await netFetch('Staff', '/Services/User.svc/GetAllStaffWithoutActiveAt', {
    method: 'POST',
    signal,
    credentials: 'same-origin',
    headers: { Accept: '*/*', 'Content-Type': 'application/json' },
    body: '{}',
  }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return json.d ?? json;
}

let staffCache = null;                         // { at, promise }
const STAFF_TTL = 30 * 60 * 1000;
function getStaff() {
  if (staffCache && Date.now() - staffCache.at < STAFF_TTL) return staffCache.promise;
  const promise = fetchStaff();
  staffCache = { at: Date.now(), promise };
  promise.catch(() => { staffCache = null; });
  return promise;
}

// ---- learning tasks (Services/LearningTasks.svc) ----
// Compass's own sort: by class group, then newest due date first.
const TASK_SORT_DEFAULT = [
  { property: 'groupName', direction: 'ASC' },
  { property: 'dueDateTimestamp', direction: 'DESC' },
];
const TASK_SORT_DUE = [{ property: 'dueDateTimestamp', direction: 'DESC' }];
const TASK_SORT_DUE_ASC = [{ property: 'dueDateTimestamp', direction: 'ASC' }];

async function fetchTasks({ page = 1, limit = 20, sort = TASK_SORT_DEFAULT, showHidden = false, academicGroupId = null, visibleCategoryIds = [] } = {}, signal) {
  const userId = await resolveUserId();
  if (!userId) throw new Error("Couldn't determine your Compass user ID");
  const res = checkAuth(await netFetch('Learning tasks',
    `/Services/LearningTasks.svc/GetAllLearningTasksByUserId?sessionstate=readonly&_dc=${Date.now()}`,
    {
      method: 'POST',
      signal,
      credentials: 'same-origin',
      headers: {
        Accept: '*/*',
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        userId,
        forceTaskId: 0,
        showHiddenTasks: showHidden,
        // With no academicGroupId Compass returns the current relevant year.
        // An explicit id switches years; category ids are numeric API filters.
        ...(academicGroupId != null && academicGroupId !== '' ? { academicGroupId: Number(academicGroupId) } : {}),
        ...(visibleCategoryIds.length ? { visibleCategoryIds: visibleCategoryIds.map(Number) } : {}),
        page,
        start: (page - 1) * limit,
        limit,
        sort: JSON.stringify(sort),          // Compass sends the sort as a JSON *string*
      }),
    }
  ));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return json.d ?? json;
}

// first page only, short cache (tasks are big)
const taskCache = new Map();
const TASK_TTL = 5 * 60 * 1000;
function getTasks(opts = {}) {
  const key = JSON.stringify([opts.sort ?? 'default', opts.limit ?? 20, !!opts.showHidden,
    opts.academicGroupId ?? '', [...(opts.visibleCategoryIds ?? [])].map(Number).sort((a, b) => a - b)]);
  const hit = taskCache.get(key);
  if (hit && Date.now() - hit.at < TASK_TTL) return hit.promise;
  const promise = fetchTasks({ ...opts, page: 1 });
  taskCache.set(key, { at: Date.now(), promise });
  promise.catch(() => taskCache.delete(key));
  return promise;
}

// The school's academic year groups: id, importIdentifier ("2025"), name, isRelevant.
// Auto-show the year flagged isRelevant when filtering tasks by year.
async function getAcademicGroups() {
  const res = checkAuth(await netFetch('Academic years',
    `/Services/ReferenceDataCache.svc/GetAllAcademicGroups?sessionstate=readonly&page=1&start=0&limit=25&_dc=${Date.now()}`,
    { credentials: 'same-origin', headers: { Accept: '*/*', 'X-Requested-With': 'XMLHttpRequest' } }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return json.d ?? json;
}

// Task categories (colour legend): POST {"page":1,"start":0,"limit":25}.
const getTaskCategories = () => svcPost('/Services/LearningTasks.svc/GetAllTaskCategories',
  { page: 1, start: 0, limit: 25 });

// ---- task files: download / upload / submit ----
// Download is a plain same-origin GET (the browser handles the Content-Disposition).
const taskFileUrl = (taskId, submissionId) =>
  `/Services/FileDownload/FileRequestHandler?FileDownloadType=2&taskId=${encodeURIComponent(taskId)}&submissionId=${encodeURIComponent(submissionId)}`;

const GUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

// Step 1: multipart upload -> a file id (GUID). Compass's response shape isn't confirmed, so look for
// a fileId key in JSON first, then fall back to the first GUID anywhere in the response text.
async function uploadTaskFile(file, signal) {
  const form = new FormData();
  form.append('FileUploadType', '7');                                   // 7 = learning task submission
  form.append('fileuploadfield-1269-inputEl', file, file.name);        // field name Compass's own form uses
  const res = checkAuth(await netFetch('Task file upload', '/Services/FileUpload/FileUploadHandler', {
    method: 'POST', signal, credentials: 'same-origin', body: form,      // no Content-Type: the browser adds the boundary
  }));
  if (!res.ok) throw new Error(`upload failed (HTTP ${res.status})`);
  const text = await res.text();
  let id = null;
  try {
    const j = JSON.parse(text);
    const d = j?.d ?? j;
    id = [d?.fileId, d?.FileId, d?.id, d?.Id, d?.data?.fileId].find(v => typeof v === 'string' && GUID_RE.test(v)) ?? null;
  } catch { /* not JSON (Ext sends these as HTML/text) */ }
  id ??= text.match(GUID_RE)?.[0] ?? null;
  if (!id) {
    console.error('[Compass Timetable] upload response had no file id:', text.slice(0, 500));
    throw new Error("upload finished but Compass didn't return a file id");
  }
  return id;
}

// Step 1 for a link: Compass turns the address into a file id, the same kind of id an uploaded file gets.
async function uploadTaskLink(address, signal) {
  const res = checkAuth(await netFetch('Task link upload', '/Services/FileAssets.svc/UploadSubmissionUrlWithPost?sessionstate=readonly', {
    method: 'POST', signal, credentials: 'same-origin',
    headers: {
      Accept: 'application/json, text/javascript, */*; q=0.01',
      'Content-Type': 'application/json; charset=utf-8',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify({ addressString: address }),
  }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const d = json?.d ?? json;
  if (!d?.success || !d.fileId) throw new Error(d?.message || "Compass didn't accept that link");
  return { fileId: d.fileId, fileName: d.fileName || address };
}

// What Compass calls a file in a submission (both confirmed from real requests): 1 = an uploaded file, 4 = a link.
const TASK_FILE_TYPE = { file: 1, link: 4 };

// Step 2: attach the uploaded file (or link) to the task as a submission.
async function createTaskSubmission({ taskSubmissionItemId, taskStudentId, fileId, fileName, submissionFileType = TASK_FILE_TYPE.file }, signal) {
  const res = checkAuth(await netFetch('Task submission', '/Services/LearningTasks.svc/CreateTaskStudentSubmission', {
    method: 'POST', signal, credentials: 'same-origin',
    headers: {
      Accept: 'application/json, text/javascript, */*; q=0.01',
      'Content-Type': 'application/json; charset=utf-8',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify({
      taskStudentSubmission: {
        taskSubmissionItemId, taskStudentId,
        submitterBaseRole: 1,                                            // 1 = student
        fileId, fileName,
        submissionFileType,                                              // see TASK_FILE_TYPE
      },
    }),
  }));
  if (!res.ok) throw new Error(`submit failed (HTTP ${res.status})`);
  const json = await res.json().catch(() => null);
  return json?.d ?? json;
}

const invalidateTasks = () => taskCache.clear();

// ---- Action Centre (events, past events, clubs) ----
// POST {} to ActionCentre.svc/<method>. Kept for 5 minutes. The reply is a list under `d`; if it is an object holding lists
// (the shape is not known for the methods that were empty when captured), those lists are joined.
const actionCache = new Map();
function getActionCentre(method) {
  const hit = actionCache.get(method);
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.promise;
  const promise = (async () => {
    const actionLabels = { GetEvents: 'Events', GetPastEvents: 'Past events', GetUpcomingClubs: 'Clubs' };
    const res = checkAuth(await netFetch(actionLabels[method] ?? 'Action centre', `/Services/ActionCentre.svc/${method}`, {
      method: 'POST', credentials: 'same-origin',
      headers: { Accept: 'application/json, text/javascript, */*; q=0.01', 'Content-Type': 'application/json; charset=utf-8', 'X-Requested-With': 'XMLHttpRequest' },
      body: '{}',
    }));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const d = json?.d ?? json;
    if (Array.isArray(d)) return d;
    const lists = Object.values(d ?? {}).filter(Array.isArray);
    return lists.length ? lists.flat() : [];
  })();
  actionCache.set(method, { at: Date.now(), promise });
  promise.catch(() => actionCache.delete(method));
  return promise;
}

// ---- locations (rooms) ----
// Response lists can arrive as an array, {data: [...]}, or an index-keyed object.
const asList = data => Array.isArray(data) ? data
  : Array.isArray(data?.data) ? data.data
  : Object.values(data ?? {}).filter(x => x && typeof x === 'object');

async function fetchLocations(signal) {
  // Compass's UI sends limit=25 and a cache-version "v"; we ask for everything and omit "v".
  const res = checkAuth(await netFetch('Locations', '/Services/ReferenceDataCache.svc/GetAllLocations?sessionstate=readonly&page=1&start=0&limit=10000', {
    signal,
    credentials: 'same-origin',
    headers: { Accept: '*/*', 'X-Requested-With': 'XMLHttpRequest' },
  }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return json.d ?? json;
}

let locationCache = null;                    // { at, promise }
const LOCATION_TTL = 60 * 60 * 1000;
function getLocations() {
  if (locationCache && Date.now() - locationCache.at < LOCATION_TTL) return locationCache.promise;
  const promise = fetchLocations();
  locationCache = { at: Date.now(), promise };
  promise.catch(() => { locationCache = null; });
  return promise;
}

// ---- lesson detail (Services/Activity.svc) ----
// instanceId is the calendar event's own instanceId (activityId + UTC ddMMyyyyHHmm).
async function fetchLesson(instanceId, signal) {
  const res = checkAuth(await netFetch('Lesson details', '/Services/Activity.svc/GetLessonsByInstanceIdQuick?sessionstate=readonly', {
    method: 'POST',
    signal,
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json, text/javascript, */*; q=0.01',
      'Content-Type': 'application/json; charset=utf-8',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify({ instanceId: String(instanceId) }),
  }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return json.d ?? json;
}

const lessonCache = new Map();                 // instanceId -> { at, promise }
const LESSON_TTL = 5 * 60 * 1000;
function getLesson(instanceId) {
  const key = String(instanceId);
  const hit = lessonCache.get(key);
  if (hit && Date.now() - hit.at < LESSON_TTL) return hit.promise;
  const promise = fetchLesson(key);
  lessonCache.set(key, { at: Date.now(), promise });
  promise.catch(() => lessonCache.delete(key));
  return promise;
}

// ---- all lessons of a class ----
// The activity id is the instanceId minus its last 12 digits (ddMMyyyyHHmm in UTC).
const activityIdOf = instanceId => {
  const s = String(instanceId);
  return s.length > 12 ? s.slice(0, -12) : s;
};

async function fetchClassLessons(instanceId, signal) {
  const res = checkAuth(await netFetch('Class lessons', '/Services/Activity.svc/GetLessonsByInstanceId?sessionstate=readonly', {
    method: 'POST',
    signal,
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json, text/javascript, */*; q=0.01',
      'Content-Type': 'application/json; charset=utf-8',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify({ instanceId: String(instanceId) }),
  }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return json.d ?? json;
}

const classLessonCache = new Map();             // activityId -> { at, promise }
function getClassLessons(instanceId) {
  const key = activityIdOf(instanceId);
  const hit = classLessonCache.get(key);
  if (hit && Date.now() - hit.at < LESSON_TTL) return hit.promise;
  const promise = fetchClassLessons(instanceId);
  classLessonCache.set(key, { at: Date.now(), promise });
  promise.catch(() => classLessonCache.delete(key));
  return promise;
}

// GetLessonsByInstanceId returns the whole class (an "activity") with every one of its lessons under `Instances`.
const classInstances = d => (Array.isArray(d?.Instances) ? d.Instances : asList(d).filter(x => x && typeof x === 'object' && x.id != null && !Array.isArray(x)));

// What changed for one lesson (a covering teacher, a different room, cancelled), read from the class's lesson list. The timetable
// itself only carries the original teacher and room, so this is what makes changes show up there. Shares the class cache.
async function getInstanceChanges(instanceId) {
  const inst = classInstances(await getClassLessons(instanceId)).find(x => String(x.id) === String(instanceId));
  if (!inst) return null;
  const mgr = (inst.managers ?? [])[0] ?? {}, loc = (inst.locations ?? [])[0] ?? {};
  const roomName = d => d?.longName || d?.shortName || '';
  return {
    teacher: mgr.CoveringName || '', teacherWas: mgr.ManagerName || inst.ManagerTextReadable || '',
    room: roomName(loc.CoveringLocationDetails), roomWas: roomName(loc.LocationDetails) || roomName(inst.LocationDetails) || inst.l || '',
    cancelled: inst.RunningStatus === false,
  };
}

// ---- a class's resources (Wiki.svc): folders and files the teacher shared ----
const classResourceCache = new Map();
function getClassResources(activityId) {
  const key = String(activityId);
  const hit = classResourceCache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.promise;
  const promise = (async () => {
    const res = checkAuth(await netFetch('Class resources', '/Services/Wiki.svc/GetActivityAndSubjectResourcesNode?sessionstate=readonly', {
      method: 'POST', credentials: 'same-origin',
      headers: { Accept: 'application/json, text/javascript, */*; q=0.01', 'Content-Type': 'application/json; charset=utf-8', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({ activityId: key }),
    }));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return json.d ?? json;
  })();
  classResourceCache.set(key, { at: Date.now(), promise });
  promise.catch(() => classResourceCache.delete(key));
  return promise;
}
const resourceFileUrl = (fileAssetId, nodeId) => `/Services/FileAssets.svc/DownloadFile?id=${encodeURIComponent(fileAssetId)}&nodeId=${encodeURIComponent(nodeId)}`;

// ---- lesson plan content (Services/FileAssets.svc) ----
// id = lp.fileAssetId, nodeId = lp.wnid. The response is an HTML (or XML-ish) document.
async function fetchPlanHtml(fileAssetId, nodeId, signal) {
  const params = new URLSearchParams({ sessionstate: 'readonly', id: String(fileAssetId) });
  if (nodeId != null && nodeId !== '') params.set('nodeId', String(nodeId));
  const res = checkAuth(await netFetch('Lesson plan', `/Services/FileAssets.svc/DownloadFile?${params}`, {
    signal,
    credentials: 'same-origin',
    headers: { Accept: '*/*', 'X-Requested-With': 'XMLHttpRequest' },
  }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

const planCache = new Map();               // 'id|nodeId' -> { at, promise }
const PLAN_TTL = 10 * 60 * 1000;
function getPlanHtml(fileAssetId, nodeId) {
  const key = `${fileAssetId}|${nodeId ?? ''}`;
  const hit = planCache.get(key);
  if (hit && Date.now() - hit.at < PLAN_TTL) return hit.promise;
  const promise = fetchPlanHtml(fileAssetId, nodeId);
  planCache.set(key, { at: Date.now(), promise });
  promise.catch(() => planCache.delete(key));
  return promise;
}

// ---- the school's favourites ----
// There is no service for these: they live in the star menu on the Compass home page,
// so they are read out of the page's own HTML.
async function fetchSchoolFavourites(signal) {
  const res = checkAuth(await netFetch('School favourites', '/', { signal, credentials: 'same-origin', headers: { Accept: 'text/html' } }, { noBody: true }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // the star icon, then every link in the menu it sits in
  const star = doc.querySelector('#mnuContainer [aria-label*="Favourite" i], #mnuContainer [title*="Favourite" i], #mnuContainer .fa-star, #mnuContainer [class*="star"]')
    || doc.querySelector('[aria-label*="Favourite" i], [title*="Favourite" i], .fa-star, [class*="star"]');
  const menu = star?.closest('li, div, nav') || doc.querySelector('#mnuContainer');
  if (!menu) return [];
  const out = [];
  for (const a of menu.querySelectorAll('a[href]')) {
    const title = (a.textContent || '').trim();
    const url = (a.getAttribute('href') || '').trim();
    if (!title || !url) continue;
    // the star's own toggle is a javascript: link, not a favourite
    if (/^javascript:/i.test(url)) continue;
    out.push({ title, url });
  }
  return out;
}

const favouritesCache = { at: 0, promise: null };
const FAVOURITES_TTL = 30 * 60 * 1000;
function getSchoolFavourites() {
  if (favouritesCache.promise && Date.now() - favouritesCache.at < FAVOURITES_TTL) return favouritesCache.promise;
  const promise = fetchSchoolFavourites();
  favouritesCache.at = Date.now();
  favouritesCache.promise = promise;
  promise.catch(() => { favouritesCache.promise = null; });
  return promise;
}

// ---- a class's header image ----
// Activity.svc/GetHeaderImageUrlByActivityId answers with a path, not a URL:
// "assetPath/Pix/ActivityHeader/Health.svg". The full address is that path under the
// site's Assets folder.
async function fetchActivityHeaderPath(activityId, signal) {
  const res = checkAuth(await netFetch('Class banner', '/Services/Activity.svc/GetHeaderImageUrlByActivityId', {
    method: 'POST', signal, credentials: 'same-origin',
    headers: { Accept: 'application/json, text/javascript, */*; q=0.01', 'Content-Type': 'application/json; charset=utf-8', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify({ activityId: String(activityId) }),
  }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json().then(j => j.d ?? j);
}

// The path is relative to the site's Assets folder, whose name carries the build number.
const ACTIVITY_ASSETS_DIR = '/Assets12.9.44.10/';
function activityHeaderUrl(path) {
  const p = String(path ?? '').trim();
  if (!p) return '';
  if (/^https?:/i.test(p)) return p;
  return new URL(ACTIVITY_ASSETS_DIR + p.replace(/^\/+/, ''), location.origin).href;
}

const activityHeaderCache = new Map();     // activity id -> { at, url }
const HEADER_TTL = 30 * 60 * 1000;
async function getActivityHeaderUrl(activityId, signal) {
  const key = String(activityId);
  const hit = activityHeaderCache.get(key);
  if (hit && Date.now() - hit.at < HEADER_TTL) return hit.url;
  const url = activityHeaderUrl(await fetchActivityHeaderPath(key, signal));
  activityHeaderCache.set(key, { at: Date.now(), url });
  return url;
}

// ---- a shared file's bytes, for the preview on the documentation page ----
// The same signed download the lesson plan uses, but kept as a Blob so the page can
// show a PDF or an image without going through the HTML sanitiser.
const fileCache = new Map();              // 'id|nodeId' -> { at, url }
const FILE_TTL = 10 * 60 * 1000;
async function fetchResourceFile(fileAssetId, nodeId, signal) {
  const params = new URLSearchParams({ sessionstate: 'readonly', id: String(fileAssetId) });
  if (nodeId != null && nodeId !== '') params.set('nodeId', String(nodeId));
  const res = checkAuth(await netFetch('File preview', `/Services/FileAssets.svc/DownloadFile?${params}`, {
    signal,
    credentials: 'same-origin',
    headers: { Accept: '*/*', 'X-Requested-With': 'XMLHttpRequest' },
  }, { file: true, noBody: true }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return { blob: await res.blob(), type: (res.headers.get('content-type') || '').toLowerCase() };
}

// The preview's object URL, kept so it can be revoked when the page goes away.
async function getResourceFileUrl(fileAssetId, nodeId, signal) {
  const key = `${fileAssetId}|${nodeId ?? ''}`;
  const hit = fileCache.get(key);
  if (hit && Date.now() - hit.at < FILE_TTL) return hit;
  const { blob, type } = await fetchResourceFile(fileAssetId, nodeId, signal);
  const entry = { at: Date.now(), url: URL.createObjectURL(blob), type, size: blob.size };
  fileCache.set(key, entry);
  return entry;
}
function releaseResourceFiles() {
  for (const e of fileCache.values()) URL.revokeObjectURL(e.url);
  fileCache.clear();
}

// Queue a long-running report task: returns a sessionId GUID to plug into
// /Services/Reports/Download?generationSessionId=<sessionId>
async function queueReportTask({ type = 9, parameters }) {
  const res = checkAuth(await netFetch('Report generation',
    '/Services/LongRunningFileRequest.svc/QueueTask',
    {
      method: 'POST', credentials: 'same-origin',
      headers: {
        Accept: 'application/json, text/javascript, */*; q=0.01',
        'Content-Type': 'application/json; charset=utf-8',
        'X-Requested-With': 'XMLHttpRequest',
      },
      // Compass expects `parameters` as a JSON *string* (it double-encodes the payload),
      // not as a nested object. Sending an object makes the queue call fail silently.
      body: JSON.stringify({ type, parameters: typeof parameters === 'string' ? parameters : JSON.stringify(parameters) }),
    }
  ));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const raw = json?.d ?? json;
  const sessionId = typeof raw === 'string' ? raw.trim()
    : raw && typeof raw === 'object' ? String(raw.generationSessionId ?? raw.sessionId ?? raw.id ?? '').trim() : '';
  if (!/^[\w-]{8,64}$/.test(sessionId)) throw new Error('The report service did not return a session id');
  return sessionId;
}

// Get the school's class (form) groups: [{id, n, y}]
async function getStudentFormGroups() {
  const res = checkAuth(await netFetch('Form groups',
    '/Services/User.svc/GetStudentFormGroups?sessionstate=readonly&_dc=' + Date.now(),
    {
      method: 'POST', credentials: 'same-origin',
      headers: { Accept: '*/*', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({ page: 1, start: 0, limit: 25 }),
    }
  ));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return json.d ?? json;
}

// Get the standard classes of a user within an academic group.
// body: { academicGroupId, userId, page, start, limit, sort }
// returns { total, data: [...] } of StandardClass objects
async function getStandardClassesOfUserInAcademicGroup(body) {
  const res = checkAuth(await netFetch('Class list',
    '/Services/Subjects.svc/GetStandardClassesOfUserInAcademicGroup?_dc=' + Date.now(),
    {
      method: 'POST', credentials: 'same-origin',
      headers: { Accept: '*/*', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify(body),
    }
  ));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return json.d ?? json;
}

// Get every class in a subject across the whole school.
// body: { subjectId, page, start, limit }
// returns { total, data: [...] } of StandardClass objects
async function getStandardClassesOfSubject(subjectId) {
  const res = checkAuth(await netFetch('Class list',
    '/Services/Subjects.svc/GetStandardClassesOfSubject?_dc=' + Date.now(),
    {
      method: 'POST', credentials: 'same-origin',
      headers: { Accept: '*/*', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({ subjectId, page: 1, start: 0, limit: 200 }),
    }
  ));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return json.d ?? json;
}

// ---- attendance (AttendanceV2.svc, Attendance.svc, ReferenceData.svc) ----
async function svcPost(path, body, { readonly = true, signal, label } = {}) {
  const url = `${path}?${readonly ? 'sessionstate=readonly&' : ''}_dc=${Date.now()}`;
  const res = checkAuth(await netFetch(label || healthLabelFor(path), url, {
    method: 'POST', signal, credentials: 'same-origin',
    headers: { Accept: '*/*', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify(body),
  }));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  return json.d ?? json;
}

const attCache = new Map();                     // key -> { at, promise }
function attCached(key, ttl, fn) {
  const hit = attCache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.promise;
  const promise = fn();
  attCache.set(key, { at: Date.now(), promise });
  promise.catch(() => attCache.delete(key));
  return promise;
}
const invalidateAttendance = () => attCache.clear();

// Compass sends a day as local midnight in UTC (e.g. 15 Oct in Melbourne = "2026-10-14T13:00:00.000Z").
const localMidnightIso = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString();

const getDayPeriods = d => attCached('periods|' + dayKey(d), 2 * 60 * 1000, async () =>
  svcPost('/Services/AttendanceV2.svc/GetPeriodsForTimeline',
    { userId: await resolveUserId(), date: localMidnightIso(d), page: 1, start: 0, limit: 25 }, { readonly: false }));

const getDayOverview = d => attCached('overview|' + dayKey(d), 2 * 60 * 1000, async () =>
  svcPost('/Services/AttendanceV2.svc/GetDayOverviewForTimeline',
    { userId: await resolveUserId(), date: localMidnightIso(d), page: 1, start: 0, limit: 25 }, { readonly: false }));

const getTermDays = year => attCached('terms|' + year, 10 * 60 * 1000, async () =>
  svcPost('/Services/ReferenceData.svc/GetTermAttendanceDays',
    { userId: await resolveUserId(), year, includeYearSummaryRow: true, page: 1, start: 0, limit: 25 }));

// Compass's grid pages 25 at a time; ask for more and keep going until nothing new arrives.
const getHalfDays = year => attCached('halfdays|' + year, 10 * 60 * 1000, async () => {
  const userId = await resolveUserId();
  const LIMIT = 200, rows = new Map();
  let start = 0;
  for (let n = 0; n < 12; n++) {
    const got = asList(await svcPost('/Services/AttendanceV2.svc/GetHalfDaySummaryGridLines',
      { userId, year, page: Math.floor(start / LIMIT) + 1, start, limit: LIMIT }));
    let fresh = 0;
    for (const r of got) {
      const k = r.dateEqualityProperty ?? r.date;
      if (!rows.has(k)) { rows.set(k, r); fresh++; }
    }
    if (!got.length || !fresh) break;
    start += got.length;
  }
  return [...rows.values()];
});

const getAttendanceSummary = (from, to) => attCached(`summary|${dayKey(from)}|${dayKey(to)}`, 10 * 60 * 1000, async () => {
  const userId = await resolveUserId();
  return svcPost('/Services/Attendance.svc/GetAttendanceSummary', {
    startDate: localMidnightIso(from), endDate: localMidnightIso(to),
    studentStatus: '2', inClass: ['0', '1'], overall: ['0', '1'], okClass: ['0', '1'], vce: ['0', '1'], schl: ['0', '1'],
    perspective: '1', totalWholeDayLimit: '0', totalPartialDayLimit: '0', userId: String(userId),
  });
});

// ---- user details by id (User.svc/GetUserDetailsBlobByUserId; the request shape is documented by github.com/heheleo/compass-education) ----
// Works without Compass's own search bar: give it a user id. What comes back depends on what Compass lets your account see.
const getUserDetails = userId => {
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0) return Promise.reject(new Error('that is not a user ID'));
  return attCached('user|' + id, 30 * 60 * 1000, () =>
    svcPost('/Services/User.svc/GetUserDetailsBlobByUserId', { targetUserId: id }, { readonly: false }));
};

// Drop every in-memory Compass response cache. Used when Demo mode changes the data source
// or settings are reset, so pages and search fetch fresh answers.
function clearApiCaches() {
  for (const m of [eventCache, feedCache, classFeedCache, taskCache, actionCache, lessonCache, classLessonCache, classResourceCache, planCache, activityHeaderCache, attCache]) m.clear();
  staffCache = null;
  locationCache = null;
  favouritesCache.at = 0;
  favouritesCache.promise = null;
  releaseResourceFiles();
}
