// Learning tasks, mapped to the real GetAllLearningTasksByUserId shape.
const tasksUi = { q: '', status: 'all', subject: '', showHidden: false, showDismissed: false, groupBy: 'class', closed: new Set(), dismissed: new Set(), academicGroupId: null, yearFilterUserSet: false, visibleCategoryIds: new Set(), mode: 'list', planWeek: null, planStart: null, planWeekMode: null, goalEdit: null };    // survives re-renders
let dismissedLoaded = false;
let dismissedLoading = null;

// ---- task planner (local only: never sent to Compass) ----
// taskPlan maps String(task id) -> { day: 'YYYY-MM-DD', order: number }. Kept in storage.local and local backups.
const TASK_PLAN_MAX_KEYS = 1000;
const TASK_PLAN_MAX_JSON = 500000;
const TASK_PLAN_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const PLAN_UNPLANNED = 'unplanned';               // explicit "stay in Unplanned" for a task due this week
let taskPlan = {};
let taskPlanLoaded = false;
let taskPlanLoading = null;
let taskPlanSaveTimer = 0;
let taskPlanDirty = false;
const planDayValid = s => {
  if (typeof s !== 'string' || !TASK_PLAN_DAY_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
};
const planDayDate = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
function plannerWeekStartFor(date = new Date()) {
  const x = startOfDay(date);
  const sunday = settings.tasks?.weekStart === 'sunday';
  x.setDate(x.getDate() - (sunday ? x.getDay() : (x.getDay() + 6) % 7));
  return x;
}
// Move unfinished tasks planned for a past day to today. Only active, visible tasks roll over;
// submitted, dismissed and hidden tasks keep their stored day.
function applyTaskPlanRollover(tasks, now = new Date()) {
  if (!settings.tasks?.rollOver) return false;
  const today = dayKey(now);
  const active = new Set();
  for (const t of tasks || []) {
    if (!t || t.submitted || t.hidden || t.dismissed || isDismissed(t)) continue;
    active.add(String(t.id));
  }
  const stale = [];
  for (const [id, p] of Object.entries(taskPlan)) {
    if (!active.has(id) || !p || p.day === PLAN_UNPLANNED || !planDayValid(p.day) || p.day >= today) continue;
    stale.push([id, p]);
  }
  if (!stale.length) return false;
  stale.sort((a, b) => a[1].day.localeCompare(b[1].day) || a[1].order - b[1].order);
  let order = Object.values(taskPlan)
    .filter(v => v && v.day === today)
    .reduce((max, v) => Math.max(max, Number.isFinite(v.order) ? v.order : -1), -1);
  for (const [, p] of stale) { p.day = today; p.order = ++order; }
  saveTaskPlan();
  return true;
}
function sanitiseTaskPlan(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  let count = 0;
  for (const [id, v] of Object.entries(raw)) {
    if (count >= TASK_PLAN_MAX_KEYS) break;
    if (!id || !v || typeof v !== 'object' || Array.isArray(v)) continue;
    if (!planDayValid(v.day) && v.day !== PLAN_UNPLANNED) continue;
    const order = Number(v.order);
    if (!Number.isFinite(order)) continue;
    out[String(id)] = { day: v.day, order: Math.round(order) };
    count++;
    if (count % 100 === 0 && JSON.stringify(out).length > TASK_PLAN_MAX_JSON) break;
  }
  if (JSON.stringify(out).length > TASK_PLAN_MAX_JSON) return {};
  return out;
}
async function loadTaskPlan() {
  if (taskPlanLoaded) return taskPlan;
  if (!taskPlanLoading) taskPlanLoading = (async () => {
    try {
      const saved = (await browser.storage.local.get('taskPlan')).taskPlan;
      // Keep any edit made while storage was still loading.
      taskPlan = { ...sanitiseTaskPlan(saved), ...taskPlan };
    } catch { taskPlan = {}; }
    taskPlanLoaded = true;
    taskPlanLoading = null;
    return taskPlan;
  })();
  return taskPlanLoading;
}
function saveTaskPlan() {
  taskPlanDirty = true;
  clearTimeout(taskPlanSaveTimer);
  taskPlanSaveTimer = setTimeout(flushTaskPlan, 250);
}
function flushTaskPlan() {
  if (!taskPlanDirty) return Promise.resolve();
  taskPlanDirty = false;
  clearTimeout(taskPlanSaveTimer);
  taskPlanSaveTimer = 0;
  return Promise.resolve(browser.storage.local.set({ taskPlan })).catch(() => {});
}
// ---- grade goals (local only: a target percentage per subject; kept in storage.local and backups) ----
const GRADE_GOAL_KEY = 'gradeGoals';
const GRADE_GOAL_MAX = 60;
let gradeGoals = {};
let gradeGoalsLoaded = false;
let gradeGoalsLoading = null;
function sanitiseGradeGoals(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  let n = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (n >= GRADE_GOAL_MAX) break;
    const key = String(k).trim().slice(0, 80);
    const target = Math.round(Number(v && typeof v === 'object' ? v.target : v));
    if (!key || !Number.isFinite(target) || target < 1 || target > 100) continue;
    out[key] = { target, setAt: Number.isFinite(Number(v && typeof v === 'object' ? v.setAt : 0)) ? Math.round(Number(v.setAt)) : 0 };
    n++;
  }
  return out;
}
async function loadGradeGoals() {
  if (gradeGoalsLoaded) return gradeGoals;
  if (!gradeGoalsLoading) gradeGoalsLoading = (async () => {
    try {
      const saved = (await browser.storage.local.get(GRADE_GOAL_KEY))[GRADE_GOAL_KEY];
      gradeGoals = { ...sanitiseGradeGoals(saved), ...gradeGoals };
    } catch { /* start empty */ }
    gradeGoalsLoaded = true;
    gradeGoalsLoading = null;
    return gradeGoals;
  })();
  return gradeGoalsLoading;
}
function saveGradeGoals() {
  return Promise.resolve(browser.storage.local.set({ [GRADE_GOAL_KEY]: gradeGoals })).catch(() => {});
}
function setGradeGoal(subject, target) {
  const t = Math.round(Number(target));
  if (!subject || !Number.isFinite(t) || t < 1 || t > 100) return false;
  gradeGoals[String(subject).slice(0, 80)] = { target: t, setAt: Date.now() };
  saveGradeGoals();
  return true;
}
function removeGradeGoal(subject) {
  if (!gradeGoals[subject]) return false;
  delete gradeGoals[subject];
  saveGradeGoals();
  return true;
}

// Persist dismissed task ids so a falsely-overdue task stays dismissed across reloads.
function ensureDismissedLoaded() {
  if (dismissedLoading) return dismissedLoading;
  dismissedLoading = (async () => {
    try {
      const { dismissedTaskIds = [] } = await browser.storage.local.get('dismissedTaskIds');
      for (const id of dismissedTaskIds) tasksUi.dismissed.add(String(id));
    } catch { /* storage may not be available on this page */ }
    dismissedLoaded = true;
  })();
  return dismissedLoading;
}
function persistDismissed() {
  browser.storage.local.set({ dismissedTaskIds: [...tasksUi.dismissed] }).catch(() => {});
}

function normaliseTasks(data, userId) {
  const list = Array.isArray(data) ? data
    : Array.isArray(data?.data) ? data.data
    : Object.values(data ?? {}).filter(x => x && typeof x === 'object' && 'id' in x);
  const now = Date.now();

  return list.map(t => {
    const mine = (t.students ?? []).find(s => s.userId === userId) ?? null;
    const me = mine ?? (t.students ?? [])[0] ?? null;
    const due = parseDate(t.dueDateTimestamp);
    const subs = me?.submissions ?? [];
    const subTimes = subs.map(s => parseDate(s.timestamp)).filter(Boolean).sort((a, b) => a - b);
    const submittedAt = parseDate(me?.submittedTimestamp) ?? subTimes[0] ?? null;
    const submitted = !!submittedAt || subs.length > 0;
    const late = !!(submitted && due && submittedAt && submittedAt > due);

    const gradingItems = new Map((t.gradingItems ?? []).map(g => [g.id, g]));
    const results = (me?.results ?? [])
      .filter(r => r.result != null && r.result !== '')
      .map(r => {
        const g = gradingItems.get(r.taskGradingItemId);
        return {
          name: g?.name || 'Result', value: String(r.result), max: g?.max || '',
          short: g?.shortName || '', primary: !!g?.isPrimaryGrade, order: g?.ordinal ?? 99,
        };
      })
      .sort((a, b) => a.order - b.order);

    const submissionItems = (t.submissionItems ?? []).map(i => ({ id: i.id, name: i.name || 'Submission' }));
    const canSubmit = !!mine && submissionItems.length > 0
      && (t.securityOptions ?? []).some(o => o.userBaseRole === 1 && o.allowSubmission);

    return {
      id: t.id,
      name: t.name || t.taskTitleOnReport || '(untitled task)',
      group: t.groupName || '',
      subject: t.subjectName || '',
      type: t.type ?? null,
      due,
      submitted, late,
      dismissed: tasksUi.dismissed.has(String(t.id)),
      overdue: !submitted && !!due && !tasksUi.dismissed.has(String(t.id)) && due.getTime() < now,
      categoryId: t.categoryId ?? null,
      academicGroupId: t.academicGroupId ?? null,
      important: !!t.important,
      hidden: !!t.hidden,
      description: t.description || '',
      results,
      primary: results.find(r => r.primary) ?? results[0] ?? null,
      graded: results.length > 0,
      pct: taskPercent(results),
      submissions: subs.map(s => ({ id: s.id ?? null, name: s.fileName || 'Submission', at: parseDate(s.timestamp) })),
      taskStudentId: mine?.id ?? null,
      submissionItems, canSubmit,
      rawStatus: me?.submissionStatus,
    };
  });
}

// A task's score as a percentage, when that can be worked out: a result that is already a %, or mark / maximum.
// Letter or word grades have no reliable numeric value (scales differ), so they are not averaged.
const plainNumber = v => /^\s*-?\d+([.,]\d+)?\s*%?\s*$/.test(String(v ?? '')) ? parseFloat(String(v).replace(',', '.')) : NaN;
function taskPercent(results) {
  for (const r of results) if (r.short === '%' || /^percent/i.test(r.name)) { const n = plainNumber(r.value); if (Number.isFinite(n)) return n; }
  for (const r of results) { const n = plainNumber(r.value), max = plainNumber(r.max); if (Number.isFinite(n) && Number.isFinite(max) && max > 0) return n / max * 100; }
  return null;
}
const taskSubject = t => t.subject || t.group || 'Other';

// Average per subject over the graded tasks that have a numeric score (newest due date = "latest").
function subjectGrades(tasks) {
  const map = new Map();
  for (const t of tasks) {
    if (!t.graded) continue;
    const key = taskSubject(t);
    const g = map.get(key) ?? { subject: key, scores: [], lettered: 0, graded: 0 };
    g.graded++;
    if (t.pct != null) g.scores.push({ pct: t.pct, due: t.due }); else g.lettered++;
    map.set(key, g);
  }
  return [...map.values()].map(g => {
    const n = g.scores.length, sorted = g.scores.slice().sort((a, b) => (a.due ?? 0) - (b.due ?? 0));
    return { ...g, n, avg: n ? g.scores.reduce((s, x) => s + x.pct, 0) / n : null,
      min: n ? Math.min(...g.scores.map(x => x.pct)) : null, max: n ? Math.max(...g.scores.map(x => x.pct)) : null,
      latest: n ? sorted[n - 1].pct : null };
  }).sort((a, b) => a.subject.localeCompare(b.subject));
}

const fmtResult = r => {
  if (r.short === '%') return `${r.value}%`;
  const num = /^\d+(\.\d+)?$/;
  if (r.max && num.test(r.max) && num.test(r.value)) return `${r.value} / ${r.max}`;
  return r.value;
};

function relTime(ms) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? '' : 's'}`;
}

const dueWhen = d => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + hm(d);

function dueText(t, now = Date.now()) {
  if (!t.due) return 'No due date';
  if (t.submitted) return `Due ${dueWhen(t.due)}`;
  const diff = t.due - now;
  return diff >= 0 ? `Due in ${relTime(diff)} (${dueWhen(t.due)})` : `Overdue by ${relTime(-diff)} (${dueWhen(t.due)})`;
}
const dueShort = (t, now = Date.now()) =>
  !t.due ? 'No due date' : t.due - now >= 0 ? `Due in ${relTime(t.due - now)}` : `Overdue by ${relTime(now - t.due)}`;

// A task is "due soon" when it is not yet submitted, has a due date, and that date is within 3 days.
const DUE_SOON_MS = 3 * 24 * 60 * 60 * 1000;
const FETCH_LIMIT = 500;
function dueSoonText(d, now = Date.now()) {
  if (!d) return null;
  const diff = d.getTime() - now;
  if (diff <= 0 || diff > DUE_SOON_MS) return null;
  const totalMin = Math.round(diff / 60000);
  if (totalMin < 60) return `Due in ${totalMin} min`;
  const h = Math.floor(totalMin / 60), m = totalMin % 60;
  return `Due in ${h}h ${m}m`;
}

// Colour-scaled grade pill: evil red below 50%, amber 50-69, emerald 70-89, sky blue 90-100
// (100% is a signature glowing blue pill).
function gradePillColour(pct) {
  if (pct == null) return null;
  if (pct === 100) return { bg: 'rgba(56, 189, 248, 0.22)', color: '#7dd3fc', border: 'rgba(125, 211, 252, 0.6)', shadow: '0 0 12px rgba(56, 189, 248, 0.35)' };
  if (pct < 50) return { bg: 'rgba(220, 38, 38, 0.25)', color: '#ff2a2a', border: 'rgba(239, 68, 68, 0.6)', shadow: '0 0 10px rgba(239, 68, 68, 0.3)' };
  if (pct < 70) return { bg: 'rgba(251, 191, 36, 0.15)', color: '#fbbf24' };
  if (pct < 90) return { bg: 'rgba(52, 211, 153, 0.15)', color: '#34d399' };
  return { bg: 'rgba(56, 189, 248, 0.22)', color: '#38bdf8', border: 'rgba(125, 211, 252, 0.6)', shadow: '0 0 12px rgba(56, 189, 248, 0.35)' };
}

// Compute overdue/dismissed dynamically so a dismissal takes effect immediately
// without waiting for the items to be re-normalised from the network.
function isDismissed(t) { return tasksUi.dismissed.has(String(t.id)); }
function isOverdue(t, now = Date.now()) {
  return !t.submitted && !!t.due && !isDismissed(t) && t.due.getTime() < now;
}
function isDueSoon(t, now = Date.now()) {
  if (t.submitted || isDismissed(t) || isOverdue(t, now) || !t.due) return null;
  const diff = t.due.getTime() - now;
  if (diff <= 0 || diff > DUE_SOON_MS) return null;
  return dueSoonText(t.due, now);
}

// Task category colour legend: match each task's categoryID to its colour.
// Loaded once when the tasks page is opened.
const taskCategoryById = new Map();   // categoryId -> { categoryId, categoryName, categoryColour }
let taskCategoriesLoaded = false;
async function ensureTaskCategoriesLoaded() {
  if (taskCategoriesLoaded) return;
  taskCategoriesLoaded = true;
  try {
    const cats = await getTaskCategories();
    for (const c of cats ?? []) taskCategoryById.set(String(c.categoryId), c);
  } catch { /* categories are a nice-to-have visual extra */ }
}

// The school's academic year groups. Auto-show the year flagged isRelevant so tasks
// from other years don't clutter the list.
const academicGroupById = new Map();   // groupId -> { id, importIdentifier, name, isRelevant }
let relevantAcademicGroupId = null;
let academicGroupsLoaded = false;
async function ensureAcademicGroupsLoaded() {
  if (academicGroupsLoaded) return relevantAcademicGroupId;
  academicGroupsLoaded = true;
  try {
    const groups = await getAcademicGroups();
    for (const g of groups ?? []) academicGroupById.set(String(g.id), g);
    const relevant = groups?.find(g => g.isRelevant === true);
    relevantAcademicGroupId = relevant ? String(relevant.id) : null;
    if (!tasksUi.yearFilterUserSet) tasksUi.academicGroupId = relevantAcademicGroupId;
    // The page's redraw populates the select; no cross-scope UI callback here.
  } catch { /* academic groups are a nice-to-have filter extra */ }
  return relevantAcademicGroupId;
}

function taskChips(t) {
  const row = el('div', 'chips');
  const add = (text, colour) => {
    const c = el('span', 'chip', text);
    if (colour) c.style.setProperty('--chip', colour);
    row.append(c);
    return c;
  };
  if (t.important) add('Important', '#d9a400');
  const dismissed = isDismissed(t);
  if (dismissed) {
    const c = add('Dismissed', '#94a3b8');
    c.classList.add('dismissed-chip');
    const undo = el('button', 'btn small', 'Undo');
    undo.type = 'button';
    undo.title = 'Undo dismiss';
    undo.onclick = ev => { ev.stopPropagation(); tasksUi.dismissed.delete(String(t.id)); persistDismissed(); redraw(); };
    row.append(undo);
    return row;
  }
  if (t.submitted) {
    const icon = t.late ? iconNode('warning') : iconNode('done');
    icon.classList.add('chip-icon');
    icon.style.color = t.late ? '#e07b1a' : '#2e9e5b';
    row.append(icon);
  }
  else if (isOverdue(t)) {
    add('Overdue', '#d64545');
    const d = el('button', 'btn small dismiss-btn');
    d.type = 'button';
    d.textContent = 'Dismiss';
    d.title = 'Mark this overdue task as dismissed';
    d.onclick = ev => { ev.stopPropagation(); tasksUi.dismissed.add(String(t.id)); persistDismissed(); redraw(); };
    row.append(d);
  } else {
    const soon = isDueSoon(t);
    if (soon) {
      const c = add(soon, '#fb923c');
      c.style.background = 'rgba(251, 146, 60, 0.15)';
      c.style.borderColor = 'rgba(251, 146, 60, 0.5)';
      c.classList.add('due-soon');
    } else add('To do');
  }
  if (t.primary) {
    const g = gradePillColour(t.primary.value);
    const text = String(fmtResult(t.primary));
    const c = el('span', 'chip grade-pill', text);
    if (g) {
      c.style.background = g.bg;
      c.style.color = g.color;
      c.style.borderColor = g.border ?? 'transparent';
      if (g.shadow) c.style.boxShadow = g.shadow;
    }
    row.append(c);
  }
  return row;
}

// Upload + submit. Two-click confirm because a submission can't be undone from here.
// Submit work: a file, or a link. Both are two steps for Compass (get a file id, then attach it to the task) and both ask you
// to click twice, because a submission goes to your teacher.
function buildSubmitBox(t, onSubmitted) {
  const box = el('div', 'task-upload');
  const msg = el('p', 'status');
  let busy = false;

  let itemSelect = null;
  if (t.submissionItems.length > 1) {
    itemSelect = el('select');
    for (const i of t.submissionItems) {
      const o = el('option', '', i.name);
      o.value = i.id;
      itemSelect.append(o);
    }
  }
  const itemId = () => (itemSelect ? Number(itemSelect.value) : t.submissionItems[0].id);

  const modes = el('div', 'tabs');
  const fileTab = el('button', 'btn active', 'File');
  const linkTab = el('button', 'btn', 'Link');
  modes.append(fileTab, linkTab);

  // a button that needs a second click within 4 seconds
  const confirmable = (btn, label, run) => {
    let armed = null;
    const disarm = () => { clearTimeout(armed); armed = null; btn.textContent = label; };
    btn.onclick = async () => {
      if (btn.disabled || busy) return;
      if (!armed) { btn.textContent = 'Click again to confirm'; armed = setTimeout(disarm, 4000); return; }
      disarm();
      await run();
    };
    return disarm;
  };
  const lateNote = () => (isOverdue(t) ? 'This task is overdue, so it will be recorded as late.' : '');
  const finish = (res, name) => {
    invalidateTasks();
    const newId = Number.isInteger(res) ? res : Number.isInteger(res?.id) ? res.id : null;
    const now = new Date();
    t.submissions.push({ id: newId, name, at: now });
    t.late = !!(t.due && now > t.due);
    t.submitted = true;
    t.overdue = false;
    onSubmitted?.();
  };
  const fail = (err, ...controls) => {
    console.error('[Complus]', err);
    msg.className = 'status error';
    msg.textContent = `Couldn't submit: ${err.message}`;
    busy = false;
    for (const c of controls) c.disabled = false;
  };

  // --- a file ---
  const filePane = el('div', 'task-upload-row');
  const input = document.createElement('input');
  input.type = 'file'; input.hidden = true;
  const pick = el('button', 'btn small', 'Choose file…');
  const name = el('span', 'muted file-name', 'No file chosen');
  const go = el('button', 'btn small primary', 'Submit');
  go.disabled = true;
  let file = null;
  const disarmFile = confirmable(go, 'Submit', async () => {
    if (!file) return;
    busy = true; go.disabled = pick.disabled = true;
    msg.className = 'status';
    try {
      msg.textContent = 'Uploading…';
      const fileId = await uploadTaskFile(file);
      msg.textContent = 'Submitting…';
      finish(await createTaskSubmission({ taskSubmissionItemId: itemId(), taskStudentId: t.taskStudentId, fileId, fileName: file.name }), file.name);
    } catch (err) { fail(err, go, pick); }
  });
  pick.onclick = () => { if (!busy) input.click(); };
  input.onchange = () => {
    file = input.files?.[0] ?? null;
    name.textContent = file ? file.name : 'No file chosen';
    go.disabled = !file;
    msg.className = 'status'; msg.textContent = file ? lateNote() : '';
    disarmFile();
  };
  filePane.append(pick, name, go, input);

  // --- a link ---
  const linkPane = el('div', 'task-upload-row');
  linkPane.hidden = true;
  const url = el('input', 'task-link');
  url.type = 'text'; url.placeholder = 'https://…'; url.setAttribute('aria-label', 'Link to submit');
  for (const k of ['keydown', 'keyup', 'keypress']) url.addEventListener(k, e => e.stopPropagation());
  const goLink = el('button', 'btn small primary', 'Submit link');
  goLink.disabled = true;
  const disarmLink = confirmable(goLink, 'Submit link', async () => {
    const address = normaliseUrl(url.value);
    if (!address) { msg.className = 'status error'; msg.textContent = 'Enter a full link that starts with http:// or https://.'; return; }
    busy = true; goLink.disabled = url.disabled = true;
    msg.className = 'status';
    try {
      msg.textContent = 'Checking the link…';
      const up = await uploadTaskLink(address);
      msg.textContent = 'Submitting…';
      finish(await createTaskSubmission({
        taskSubmissionItemId: itemId(), taskStudentId: t.taskStudentId, fileId: up.fileId, fileName: up.fileName, submissionFileType: TASK_FILE_TYPE.link,
      }), up.fileName);
    } catch (err) { fail(err, goLink, url); }
  });
  url.addEventListener('input', () => { goLink.disabled = !url.value.trim(); msg.className = 'status'; msg.textContent = url.value.trim() ? lateNote() : ''; disarmLink(); });
  linkPane.append(url, goLink);

  const setMode = link => {
    fileTab.classList.toggle('active', !link); linkTab.classList.toggle('active', link);
    filePane.hidden = link; linkPane.hidden = !link;
    msg.className = 'status'; msg.textContent = '';
  };
  fileTab.onclick = () => setMode(false);
  linkTab.onclick = () => setMode(true);

  box.append(...[modes, itemSelect, filePane, linkPane, msg].filter(Boolean));
  return box;
}

const isLinkName = n => /^https?:\/\//i.test(String(n ?? ''));

// Left of the task window: what it is, your results, what you've handed in, and a way to hand in more.
function buildTaskSide(t, onSubmitted) {
  const body = el('div', 'lw-body');
  const hero = el('section', 'lw-hero');
  // the hero is tinted with the subject's colour, so its text colour has to follow it
  const tint = subjectColourFor(t.subject || t.group);
  if (tint) hero.style.setProperty('--card-fg', palOnAny(tint, 'var(--text)'));
  hero.append(el('div', 'lw-title', t.name));
  const meta = [t.subject && t.subject !== t.group ? t.subject : t.group, dueText(t)].filter(Boolean);
  if (meta.length) { const when = el('div', 'lw-when'); for (const m of meta) when.append(el('span', 'lw-date', m)); hero.append(when); }
  const chips = taskChips(t);
  if (chips.childNodes.length) hero.append(chips);
  // In the expanded window, spell out what the icon means rather than repeating it
  // on its own: "Submitted online", "Not submitted", or "Not allowed to submit online".
  const status = el('div', 'tw-status');
  const statusIcon = t.submitted ? iconNode('done') : iconNode('warning');
  statusIcon.classList.add('chip-icon');
  statusIcon.style.color = t.submitted ? '#2e9e5b' : (t.late ? '#e07b1a' : 'var(--muted)');
  status.append(statusIcon, el('span', '', t.submitted ? 'Submitted online' : (t.canSubmit ? 'Not submitted' : 'Not allowed to submit online')));
  hero.append(status);
  body.append(hero);

  if (t.results.length) {
    const c = lwCard('chart', 'Results');
    const box = el('div', 'task-results');
    for (const r of t.results) {
      const text = String(fmtResult(r));
      const line = el('div', `task-result${text.length > 36 || text.includes('\n') ? ' long' : ''}`);
      line.append(el('span', 'muted', r.name), el('strong', '', text));
      box.append(line);
    }
    c.append(box);
    body.append(c);
  }
  if (t.submissions.length) {
    const c = lwCard('done', 'Your submissions');
    const list = el('div', 'task-subs');
    for (const s of t.submissions) {
      const row = el('div', 'sub-row');
      const linkIcon = isLinkName(s.name) ? 'link' : 'folder';
      if (isLinkName(s.name)) {
        const a = el('a', '', '');
        a.append(iconNode(linkIcon), el('span', '', s.name));
        a.href = s.name; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = 'Open the link';
        row.append(a);
      } else if (s.id != null) {
        const a = el('a', '', '');
        a.append(iconNode(linkIcon), el('span', '', s.name));
        a.href = taskFileUrl(t.id, s.id); a.download = s.name; a.rel = 'noopener'; a.title = 'Download';
        row.append(a);
      } else {
        const span = el('span', '');                       // just submitted: no id until the list is refreshed
        span.append(iconNode(linkIcon), el('span', '', s.name));
        row.append(span);
      }
      if (s.at) row.append(el('span', 'feed-meta', fmtDate(s.at)));
      list.append(row);
    }
    c.append(list);
    body.append(c);
  }
  if (t.canSubmit) body.append(lwCard('upload', 'Submit work', buildSubmitBox(t, onSubmitted)));
  return body;
}

// Right of the task window: the instructions, as large as the window allows.
function buildTaskInstructions(t) {
  const box = el('article', 'tw-instr');
  box.append(el('h3', 'tw-instr-h', 'Instructions'));
  if (htmlToText(t.description)) box.append(el('div', 'tw-instr-body', ''));
  const holder = box.lastChild;
  if (htmlToText(t.description)) {
    if (settings.appearance.rawMarkup) holder.append(el('pre', 'rich raw', String(t.description ?? '')));
    else holder.append(richText(t.description));
  } else box.append(el('p', 'status', 'This task has no written instructions.'));
  return box;
}

let closeTaskWindow = null;
// The window: what you need to do and hand in on the left, the task's own instructions in the big pane on the right.
function openTaskWindow(t, fromEl, onChanged) {
  closeTaskWindow?.();
  const w = makeWindow(fromEl.getRootNode(), { name: 'task', width: 960, from: fromEl, onClose: () => { closeTaskWindow = null; } });
  closeTaskWindow = w.close;
  w.win.classList.add('tw-win');
  const spine = subjectColourFor(t.subject || t.group);
  if (spine) w.win.style.setProperty('--spine', spine);
  w.setTitle(t.name, [t.subject && t.subject !== t.group ? t.subject : t.group, dueText(t)].filter(Boolean).join(', '));
  const side = el('div', 'lw-list tw-side');
  const detail = el('div', 'lw-detail tw-detail');
  const paint = () => {
    side.replaceChildren(buildTaskSide(t, () => { onChanged?.(); paint(); }));
    detail.replaceChildren(buildTaskInstructions(t));
  };
  paint();
  w.body.append(side, detail);
  return w;
}

// One row in the list. Clicking it opens the task in a window.
function buildTaskCard(t) {
  const card = el('article', 'task');
  if (t.id != null) card.dataset.taskId = String(t.id);
  card.tabIndex = 0;
  // Not role="button": the chips inside the card have their own action buttons (Undo, Dismiss).
  card.setAttribute('role', 'group');
  card.setAttribute('aria-label', `Task: ${t.name || 'untitled'}`);
  const head = el('div', 'task-head');
  const main = el('div', 'task-main');
  const meta = el('div', 'feed-meta', [t.subject && t.subject !== t.group ? t.subject : '', dueText(t)].filter(Boolean).join(' · '));
  const title = el('div', 'feed-title', t.name);
  // The task type (Summative / Formative / General ...) right after the title as a coloured pill
  const cat = t.categoryId != null ? taskCategoryById.get(String(t.categoryId)) : null;
  if (cat?.categoryName) {
    // A space between the title and the pill; no border, just a tinted background
    // so it doesn't draw the eye away from the task name.
    const pill = el('span', 'chip task-type', cat.categoryName);
    pill.style.background = `color-mix(in srgb, ${cat.categoryColour ?? '#94a3b8'} 15%, transparent)`;
    pill.style.color = cat.categoryColour ?? '#94a3b8';
    pill.style.border = 'none';
    pill.style.marginLeft = '6px';
    title.append(pill);
  }
  main.append(title, meta);
  head.append(main, taskChips(t));
  card.append(head);
  const open = () => openTaskWindow(t, card, () => card.replaceWith(buildTaskCard(t)));
  card.onclick = open;
  card.addEventListener('keydown', e => { if (e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); } });
  return card;
}

const TASK_FILTERS = [['all', 'All'], ['todo', 'To do'], ['overdue', 'Overdue'], ['submitted', 'Submitted'], ['graded', 'Graded']];
const taskMatchesStatus = (t, s) =>
  s === 'all' ? true
  : s === 'todo' ? !t.submitted && !isOverdue(t)
  : s === 'overdue' ? isOverdue(t)
  : s === 'submitted' ? t.submitted
  : s === 'graded' ? t.graded : true;

const DUE_ORDER = ['Overdue', 'Due today', 'Due this week', 'Later', 'No due date', 'Handed in'];
function dueBucket(t, now = new Date()) {
  if (t.submitted || t.graded) return 'Handed in';
  if (t.overdue) return 'Overdue';
  if (!t.due) return 'No due date';
  const days = Math.round((startOfDay(t.due) - startOfDay(now)) / 864e5);
  return days <= 0 ? 'Due today' : days < 7 ? 'Due this week' : 'Later';
}

function buildTaskGroup(name, g, forceOpen) {
  const sec = el('section', 'task-group glass');
  sec.dataset.id = name || 'all';
  const rows = g.tasks;
  if (!name) { sec.classList.add('flat'); sec.append(...rows.map(buildTaskCard)); return sec; }
  // The accent a person set for the subject by right-clicking a lesson on the
  // timetable follows the subject onto these cards, so the two pages match.
  const colour = tasksUi.groupBy === 'due' ? (name === 'Overdue' ? '#d64545' : null) : subjectAccentFor(g.subject || name);
  if (colour) sec.style.setProperty('--spine', colour);
  const open = forceOpen || !tasksUi.closed.has(name);

  const head = el('button', 'tg-head');
  head.type = 'button';
  head.setAttribute('aria-expanded', String(open));
  const chev = iconNode('down');
  chev.classList.add('tg-chev');
  const title = el('span', 'tg-title', name);
  head.append(chev, title);
  if (g.subject && g.subject !== name && tasksUi.groupBy === 'class') head.append(el('span', 'tg-sub muted', g.subject));
  head.append(el('span', 'tg-spacer'));
  const now = Date.now();
  const active = rows.filter(t => !t.submitted && !isDismissed(t));
  const late = active.filter(t => isOverdue(t, now)).length;
  if (late) { const c = el('span', 'chip', `${late} overdue`); c.style.setProperty('--chip', '#d64545'); head.append(c); }
  const soon = active.filter(t => isDueSoon(t, now)).length;
  if (soon) {
    const c = el('span', 'chip', `${soon} due soon`);
    c.style.background = 'rgba(251, 146, 60, 0.15)';
    c.style.color = '#fb923c';
    c.style.borderColor = 'rgba(251, 146, 60, 0.5)';
    head.append(c);
  }
  const todo = active.filter(t => !t.submitted && !isOverdue(t, now) && !t.graded && !isDueSoon(t, now)).length;
  if (todo) head.append(el('span', 'chip', `${todo} to do`));
  head.append(el('span', 'tg-count muted', `${rows.length} task${rows.length === 1 ? '' : 's'}`));

  const body = el('div', 'tg-body');
  body.append(...rows.map(buildTaskCard));
  // each task card carries the subject's accent on its own left edge, the same as a
  // lesson card on the timetable does
  for (const row of body.children) if (colour) row.style.setProperty('--spine', colour);
  body.hidden = !open;
  head.onclick = () => {
    const show = body.hidden;
    if (show) tasksUi.closed.delete(name); else tasksUi.closed.add(name);
    head.setAttribute('aria-expanded', String(show));
    slideToggle(body, show);
  };
  sec.append(head, body);
  return sec;
}

function renderTasks(container) {
  const ac = new AbortController();
  const PAGE = 20;
  let items = [], page = 0, done = false, busy = false, gen = 0;
  ensureDismissedLoaded().then(() => { if (tasksUi.mode === 'planner') redraw(); });
  loadTaskPlan().then(() => { if (tasksUi.mode === 'planner') redraw(); });
  ensureTaskCategoriesLoaded().then(() => redraw());
  loadGradeGoals().then(() => redraw());
  ensureAcademicGroupsLoaded().then(() => {
    setGroups();
    if (tasksUi.yearFilterUserSet && tasksUi.academicGroupId == null) loadPage(true).then(loadAll);
    else redraw();
  });

  const search = el('input');
  search.type = 'text';
  search.placeholder = 'Search tasks or subjects…';
  search.setAttribute('aria-label', 'Search learning tasks');
  search.value = tasksUi.q;
  for (const t of ['keydown', 'keyup', 'keypress']) search.addEventListener(t, e => e.stopPropagation());

  const chips = TASK_FILTERS.map(([id, label]) => {
    const b = el('button', 'btn' + (tasksUi.status === id ? ' active' : ''), label);
    b.onclick = () => {
      tasksUi.status = id;
      for (const c of chips) c.classList.toggle('active', c === b);
      redraw();
    };
    return b;
  });
  const tabs = el('div', 'tabs tasks-tabs');
  tabs.append(...chips);

  const subjectSel = el('select');
  subjectSel.title = 'Filter by subject';
  subjectSel.onchange = () => { tasksUi.subject = subjectSel.value; redraw(); };

  const groupSel = el('select');
  groupSel.title = 'How to group the tasks';
  for (const [id, label] of [['class', 'Group by class'], ['subject', 'Group by subject'], ['due', 'Group by when it is due'], ['none', 'No grouping']]) {
    const o = el('option', '', label);
    o.value = id;
    groupSel.append(o);
  }
  groupSel.value = tasksUi.groupBy;
  groupSel.onchange = () => { tasksUi.groupBy = groupSel.value; redraw(); };

  const hiddenBox = el('input');
  hiddenBox.type = 'checkbox';
  hiddenBox.checked = tasksUi.showHidden;
  const hiddenLabel = el('label', 'row check');
  hiddenLabel.append(hiddenBox, el('span', '', 'Show hidden tasks'));
  hiddenBox.onchange = () => { tasksUi.showHidden = hiddenBox.checked; redraw(); };

  const dismissedBox = el('input');
  dismissedBox.type = 'checkbox';
  dismissedBox.checked = tasksUi.showDismissed ?? false;
  const dismissedLabel = el('label', 'row check');
  dismissedLabel.append(dismissedBox, el('span', '', 'Show dismissed tasks'));
  dismissedBox.onchange = () => { tasksUi.showDismissed = dismissedBox.checked; redraw(); };

  const yearSel = el('select', 'year-select');
  yearSel.append(el('option', '', 'All years'));
  const yearLabel = el('label', 'row check');
  yearLabel.append(el('span', '', 'Academic year'));
  const setGroups = () => {
    const sel = yearSel.value;
    yearSel.replaceChildren(el('option', '', 'All years'));
    for (const id of academicGroupById.keys()) {
      const g = academicGroupById.get(id);
      const o = el('option', '', g.name || g.importIdentifier || `Academic group ${g.id}`);
      o.value = String(g.id);
      yearSel.append(o);
    }
    yearSel.value = tasksUi.academicGroupId != null ? String(tasksUi.academicGroupId) : '';
    if (!yearSel.value) yearSel.value = sel || '';
  };
  yearSel.onchange = () => {
    tasksUi.academicGroupId = yearSel.value || null;
    tasksUi.yearFilterUserSet = true;
    loadPage(true).then(loadAll);
  };
  setGroups();

  const categoryRows = el('div', 'filter-categories');
  const drawCategoryFilters = () => {
    categoryRows.replaceChildren(...[...taskCategoryById.values()].map(c => {
      const id = String(c.categoryId);
      const box = el('input');
      box.type = 'checkbox';
      box.checked = tasksUi.visibleCategoryIds.has(id);
      box.setAttribute('aria-label', `Show only ${c.categoryName || `category ${id}`}`);
      const dot = el('span', 'category-dot');
      dot.style.background = c.categoryColour || 'var(--muted)';
      const label = el('label', 'row check category-check');
      label.append(box, dot, el('span', '', c.categoryName || `Category ${id}`));
      box.onchange = () => {
        if (box.checked) tasksUi.visibleCategoryIds.add(id);
        else tasksUi.visibleCategoryIds.delete(id);
        loadPage(true).then(loadAll);
      };
      return label;
    }));
  };

  const filtersBtn = el('button', 'btn small');
  filtersBtn.append(iconNode('filter'), el('span', '', 'Filters'));
  filtersBtn.type = 'button';
  const filtersPanel = el('div', 'filters-panel');
  filtersPanel.hidden = true;
  const filterRows = el('div', 'filter-rows');
  filterRows.append(
    el('div', 'filter-label', 'Subject'), subjectSel,
    el('div', 'filter-label', 'Group by'), groupSel,
    yearLabel, yearSel,
    el('div', 'filter-label', 'Categories (none selected = all)'), categoryRows,
    hiddenLabel, dismissedLabel,
  );
  filtersPanel.append(filterRows);

  const bar = el('div', 'staff-bar');
  const filterPopover = attachFilterPanel({ button: filtersBtn, panel: filtersPanel, container: tabs });
  filtersBtn.onclick = e => { e.stopPropagation(); filterPopover.toggle(); };
  // composedPath sees the real controls inside the shadow root; ev.target is
  // retargeted to the host at document level and made inside clicks look outside.
  const onDocumentClick = ev => {
    const path = ev.composedPath();
    if (!filtersPanel.hidden && !path.includes(filtersPanel) && !path.includes(filtersBtn)) filterPopover.close();
  };
  document.addEventListener('click', onDocumentClick);

  // Page view switch: List and Planner replace the whole page below the toolbar.
  const modeTabs = el('div', 'planner-mode-tabs');
  modeTabs.setAttribute('role', 'group');
  modeTabs.setAttribute('aria-label', 'Tasks page view');
  modeTabs.title = 'Switch the whole page between the task list and the Planner';
  const viewLabel = el('span', 'planner-view-label', 'Page view');
  const listTab = el('button', 'planner-view-tab' + (tasksUi.mode !== 'planner' ? ' active' : ''));
  const planTab = el('button', 'planner-view-tab' + (tasksUi.mode === 'planner' ? ' active' : ''));
  listTab.type = planTab.type = 'button';
  listTab.append(iconNode('notes'), el('span', '', 'List'));
  planTab.append(iconNode('calendar'), el('span', '', 'Planner'));
  modeTabs.append(viewLabel, listTab, planTab);
  bar.append(search);
  tabs.append(filtersBtn, filtersPanel);
  const gradesBox = el('section', 'card grades-card');
  const note = el('p', 'status');
  const list = el('div', 'tasks-list');
  const status = el('p', 'status');
  const more = el('button', 'btn', 'Load more');
  more.hidden = true;

  // grades by subject on one side, the tasks on the other
  const side = el('aside', 'tasks-side');
  side.append(gradesBox);
  const main = el('div', 'tasks-main');
  main.append(note, list, status, more);
  const split = el('div', 'tasks-split');
  split.append(side, main);

  // ---- Planner view ----
  const planner = el('div', 'planner');
  const planHead = el('div', 'planner-head');
  const planPrev = el('button', 'btn small');
  planPrev.append(iconNode('left'), el('span', '', 'Prev week'));
  const planNext = el('button', 'btn small');
  planNext.append(el('span', '', 'Next week'), iconNode('right'));
  const planToday = el('button', 'btn small', 'Today');
  planPrev.type = planNext.type = planToday.type = 'button';
  const planTitle = el('strong', 'planner-title');
  const planHint = el('span', 'planner-hint muted', 'Scroll sideways for more days. Drag a card or its grip. Left and Right arrow keys move a focused card.');
  const planLive = el('span', 'planner-live');
  planLive.setAttribute('aria-live', 'polite');
  planLive.setAttribute('aria-atomic', 'true');
  planHead.append(planPrev, planTitle, planNext, planToday, planHint, planLive);
  const planCols = el('div', 'planner-cols');
  const planDays = el('div', 'planner-days');
  planDays.tabIndex = 0;
  planDays.setAttribute('role', 'region');
  planDays.setAttribute('aria-label', 'Planner days (scroll sideways for more)');
  const planStrip = el('div', 'planner-strip');
  planDays.append(planStrip);
  planCols.append(planDays);
  planner.append(planHead, planCols);

  const wrap = el('div', 'feed-page');
  wrap.append(modeTabs, bar, tabs, split, planner);
  container.append(wrap);
  const arr = makeArrangeable(list, { page: 'tasks' });

  const syncMode = () => {
    const planning = tasksUi.mode === 'planner';
    listTab.classList.toggle('active', !planning);
    planTab.classList.toggle('active', planning);
    listTab.setAttribute('aria-pressed', String(!planning));
    planTab.setAttribute('aria-pressed', String(planning));
    split.hidden = planning;
    planner.hidden = !planning;
  };
  listTab.onclick = () => { tasksUi.mode = 'list'; syncMode(); redraw(); };
  planTab.onclick = () => { tasksUi.mode = 'planner'; syncMode(); loadTaskPlan().then(() => redraw()); };
  syncMode();

  // The same filtered list feeds both List and Planner, so filters agree everywhere.
  function filteredItems() {
    const tokens = normKey(tasksUi.q).split(/\s+/).filter(Boolean);
    return items.filter(t => taskMatchesStatus(t, tasksUi.status)
      && (!tasksUi.subject || taskSubject(t) === tasksUi.subject)
      && (!t.hidden || tasksUi.showHidden)
      && (!isDismissed(t) || tasksUi.showDismissed)
      && tokens.every(tok => normKey(`${t.name} ${t.group} ${t.subject}`).includes(tok)));
  }
  const planWeekStart = () => plannerWeekStartFor(tasksUi.planWeek && planDayValid(tasksUi.planWeek) ? planDayDate(tasksUi.planWeek) : new Date());
  const plannerAnchor = () => tasksUi.planStart && planDayValid(tasksUi.planStart) ? planDayDate(tasksUi.planStart) : planWeekStart();
  const PLANNER_PAD = 2;
  const plannerDaysShown = () => settings.tasks?.plannerDays ?? 4;
  let plannerWindowStart = null, plannerWindowCount = 0, plannerStep = 0, plannerLastWidth = 0;
  function setTaskPlan(t, day) {
    const id = String(t.id);
    if (!day) {
      if (taskPlan[id]) { delete taskPlan[id]; saveTaskPlan(); }
      return;
    }
    if (day !== PLAN_UNPLANNED && !planDayValid(day)) return;
    const order = Object.values(taskPlan).filter(v => v.day === day).reduce((max, v) => Math.max(max, v.order), -1) + 1;
    taskPlan[id] = { day, order };
    saveTaskPlan();
  }
  // A task with a due date sits in its due column by default. Moving it to Unplanned stores an
  // explicit marker so it stays there instead of dropping straight back into the due column.
  function planToUnplanned(t) {
    const p = taskPlan[String(t.id)];
    if (t.due || p?.day === PLAN_UNPLANNED) setTaskPlan(t, PLAN_UNPLANNED);
    else setTaskPlan(t, null);
  }

  function movePlannerTaskByDay(t, delta) {
    const ws = planWeekStart();
    const days = Array.from({ length: 7 }, (_, i) => { const d = addDays(ws, i); return { d, key: dayKey(d) }; });
    const id = String(t.id);
    const p = taskPlan[id];
    let idx = -1;
    if (p && p.day !== PLAN_UNPLANNED) {
      const plannedIdx = days.findIndex(x => x.key === p.day);
      if (plannedIdx >= 0) idx = plannedIdx;
    } else if (!p && !t.submitted && !isDismissed(t) && t.due) {
      idx = days.findIndex(x => x.key === dayKey(t.due));
    }
    if (idx < 0 && delta < 0) {
      planLive.textContent = `${t.name} is not planned for this week.`;
      return;
    }
    const next = idx < 0 ? 0 : Math.max(0, Math.min(6, idx + delta));
    if (next === idx) {
      planLive.textContent = `${t.name} is already at the ${delta > 0 ? 'end' : 'start'} of the week.`;
      return;
    }
    const day = days[next];
    const rangeStart = plannerWindowStart ? dayKey(plannerWindowStart) : '';
    const rangeEnd = plannerWindowStart ? dayKey(addDays(plannerWindowStart, plannerWindowCount - 1)) : '';
    if (!rangeStart || day.key < rangeStart || day.key > rangeEnd) tasksUi.planStart = day.key;
    setTaskPlan(t, day.key);
    plannerFocusId = id;
    planLive.textContent = `Moved ${t.name} to ${day.d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}.`;
    redraw();
  }

  let plannerDragId = null, plannerSuppressClick = false, plannerDragCleanup = null, plannerFocusId = null;

  function buildPlannerCard(t, { planned = false, due = false } = {}) {
    const id = String(t.id);
    const card = el('article', 'planner-card' + (t.submitted ? ' submitted' : '') + (isOverdue(t) ? ' overdue' : ''));
    card.dataset.taskId = id;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight');
    const head = el('div', 'planner-card-head');
    const grip = el('button', 'btn small planner-grip');
    grip.type = 'button';
    grip.append(iconNode('grip'));
    grip.title = `Drag ${t.name} to another day`;
    grip.setAttribute('aria-label', `Move ${t.name}: drag, or use the Left and Right arrow keys on the card`);
    grip.tabIndex = -1;
    head.append(grip, el('div', 'feed-title planner-card-title', t.name));
    if (due) {
      card.classList.add('planner-card-due');
      card.append(head, el('div', 'planner-due-day', 'Due this day'));
      return card;
    }
    if (planned) {
      const rm = el('button', 'btn small planner-remove');
      rm.append(iconNode('close'));
      rm.setAttribute('aria-label', `Remove ${t.name} from plan`);
      rm.type = 'button';
      rm.title = 'Remove from plan';
      rm.onclick = ev => {
        ev.stopPropagation();
        const prev = taskPlan[id] ? { ...taskPlan[id] } : null;
        setTaskPlan(t, null);
        redraw();
        if (prev) showUndoToast(`Removed “${t.name}” from the plan.`, () => {
          taskPlan[id] = prev;
          saveTaskPlan();
          if (wrap.isConnected) redraw();
        });
      };
      head.append(rm);
    }
    const metaText = [t.subject && t.subject !== t.group ? t.subject : t.group, t.due ? dueShort(t) : 'No due date'].filter(Boolean).join(' · ');
    const meta = el('div', 'feed-meta', metaText);
    const chips = taskChips(t);
    const foot = el('div', 'planner-card-foot');
    const move = el('select', 'planner-move');
    move.setAttribute('aria-label', `Plan day for ${t.name}`);
    move.title = 'Plan this task for a day';
    move.append(Object.assign(document.createElement('option'), { value: '', textContent: 'Unplanned' }));
    const firstDay = plannerWindowStart ? addDays(plannerWindowStart, PLANNER_PAD) : planWeekStart();
    const shownDays = plannerDaysShown();
    for (let i = 0; i < shownDays; i++) {
      const d = addDays(firstDay, i), key = dayKey(d);
      move.append(Object.assign(document.createElement('option'), { value: key, textContent: d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) }));
    }
    const cur = taskPlan[id]?.day ?? '';
    if (cur && cur !== PLAN_UNPLANNED && ![...move.options].some(o => o.value === cur)) {
      const d = planDayDate(cur);
      move.append(Object.assign(document.createElement('option'), { value: cur, textContent: d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) }));
    }
    move.value = cur === PLAN_UNPLANNED ? '' : cur;
    move.onchange = () => { if (move.value) setTaskPlan(t, move.value); else planToUnplanned(t); redraw(); };
    for (const k of ['keydown', 'keyup', 'keypress']) move.addEventListener(k, e => e.stopPropagation());
    foot.append(move);
    card.append(head, meta);
    if (chips.childNodes.length) card.append(chips);
    card.append(foot);
    return card;
  }

  function attachPlannerDrag(card, t) {
    const open = () => openTaskWindow(t, card, () => redraw());
    card.addEventListener('click', ev => {
      if (plannerSuppressClick) { ev.preventDefault(); ev.stopPropagation(); return; }
      if (ev.target?.closest?.('button, select, option, a, input, textarea')) return;
      open();
    });
    card.addEventListener('keydown', e => {
      if (e.target !== card) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!plannerSuppressClick) open();
        return;
      }
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      movePlannerTaskByDay(t, e.key === 'ArrowRight' ? 1 : -1);
    });
    card.addEventListener('pointerdown', e => {
      const fromGrip = !!e.target?.closest?.('.planner-grip');
      if (e.button !== 0 || plannerDragId != null) return;
      if (e.target?.closest?.('button, select, option, a, input, textarea') && !fromGrip) return;
      // On touch and pen, only the grip drags; touching the card body scrolls as usual.
      if ((e.pointerType === 'touch' || e.pointerType === 'pen') && !fromGrip) return;
      const pid = e.pointerId, sx = e.clientX, sy = e.clientY;
      let active = false, ghost = null, targetCol = null, colEls = [];
      plannerDragId = pid;
      const onMove = ev => {
        if (ev.pointerId !== pid) return;
        if (!active && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) {
          active = true;
          plannerSuppressClick = true;
          card.classList.add('dragging');
          const root = card.getRootNode();
          ghost = el('div', 'planner-ghost', t.name);
          root.append(ghost);
          colEls = [...planCols.querySelectorAll('.planner-col')];
        }
        if (!active) return;
        ev.preventDefault();
        ghost.style.left = ev.clientX + 'px';
        ghost.style.top = ev.clientY + 'px';
        let hit = null;
        for (const c of colEls) {
          const r = c.getBoundingClientRect();
          if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) { hit = c; break; }
        }
        if (hit !== targetCol) {
          targetCol?.classList.remove('planner-drop');
          targetCol = hit;
          targetCol?.classList.add('planner-drop');
        }
      };
      const onFinish = ev => {
        if (ev.pointerId !== pid) return;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onFinish);
        window.removeEventListener('pointercancel', onFinish);
        plannerDragId = null;
        plannerDragCleanup = null;
        if (!active) return;
        if (ev.type === 'pointerup' && targetCol) {
          if (targetCol.dataset.day === 'unplanned') planToUnplanned(t);
          else setTaskPlan(t, targetCol.dataset.day);
        }
        targetCol?.classList.remove('planner-drop');
        ghost?.remove();
        card.classList.remove('dragging');
        setTimeout(() => { plannerSuppressClick = false; }, 60);
        redraw();
      };
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onFinish);
      window.addEventListener('pointercancel', onFinish);
      plannerDragCleanup = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onFinish);
        window.removeEventListener('pointercancel', onFinish);
        targetCol?.classList.remove('planner-drop');
        ghost?.remove();
        card.classList.remove('dragging');
        plannerDragId = null;
        plannerDragCleanup = null;
      };
    });
  }

  function measurePlannerLayout() {
    const n = plannerDaysShown();
    const gap = parseFloat(getComputedStyle(planStrip).columnGap) || 10;
    const width = planDays.clientWidth;
    const colW = width ? Math.max(160, (width - gap * (n - 1)) / n) : 220;
    if (width) {
      plannerLastWidth = width;
      planDays.style.setProperty('--planner-col-w', `${colW}px`);
    }
    plannerStep = colW + gap;
    return { n, gap, colW };
  }

  function updatePlannerScrollState() {
    if (!plannerWindowStart || !plannerWindowCount) return;
    const offset = plannerStep > 0 ? planDays.scrollLeft / plannerStep : PLANNER_PAD;
    const firstIdx = Math.max(0, Math.min(plannerWindowCount - 1, Math.round(offset)));
    const lastIdx = Math.min(plannerWindowCount - 1, firstIdx + plannerDaysShown() - 1);
    const first = addDays(plannerWindowStart, firstIdx);
    const last = addDays(plannerWindowStart, lastIdx);
    planTitle.textContent = `${first.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${last.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;
    const firstKey = dayKey(first);
    if (tasksUi.planStart !== firstKey) {
      tasksUi.planStart = firstKey;
      tasksUi.planWeek = dayKey(plannerWeekStartFor(first));
    }
  }

  function plannerDayText(d, planned, due) {
    const lines = [d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })];
    if (!planned.length && !due.length) lines.push('Nothing planned.');
    else {
      for (const t of planned) lines.push(`- ${t.name}${t.due ? ` (due ${hm(t.due)})` : ''}`);
      if (due.length) {
        if (planned.length) lines.push('');
        lines.push('Due this day:');
        for (const t of due) lines.push(`- ${t.name}${t.subject && t.subject !== t.group ? ` (${t.subject})` : ''}`);
      }
    }
    return lines.join('\n');
  }

  function renderPlannerBoard(windowStart, count) {
    plannerWindowStart = windowStart;
    plannerWindowCount = count;
    const shown = filteredItems();
    const days = Array.from({ length: count }, (_, i) => { const d = addDays(windowStart, i); return { d, key: dayKey(d) }; });
    const byDay = new Map(days.map(x => [x.key, []]));
    const dueOn = new Map(days.map(x => [x.key, []]));
    const unplanned = [];
    for (const t of shown) {
      const id = String(t.id), p = taskPlan[id];
      if (p) {
        if (p.day === PLAN_UNPLANNED) unplanned.push(t);
        else if (byDay.has(p.day)) byDay.get(p.day).push(t);
        else unplanned.push(t);                       // planned outside the days on screen: still reachable here
        continue;
      }
      if (t.submitted || isDismissed(t)) continue;   // only active tasks sit in Unplanned / due slots
      const dueKey = t.due ? dayKey(t.due) : '';
      if (dueKey && dueOn.has(dueKey)) dueOn.get(dueKey).push(t);
      else unplanned.push(t);
    }
    const byOrder = (a, b) => (taskPlan[String(a.id)]?.order ?? 0) - (taskPlan[String(b.id)]?.order ?? 0)
      || (a.due?.getTime?.() ?? Infinity) - (b.due?.getTime?.() ?? Infinity);
    const byDue = (a, b) => (a.due?.getTime?.() ?? Infinity) - (b.due?.getTime?.() ?? Infinity) || a.name.localeCompare(b.name);
    const addCard = (bodyEl, t, opts) => {
      const card = buildPlannerCard(t, opts);
      attachPlannerDrag(card, t);
      bodyEl.append(card);
    };
    planCols.querySelector('.planner-col-unplanned')?.remove();
    const unCol = el('section', 'planner-col planner-col-unplanned');
    unCol.dataset.day = 'unplanned';
    unCol.title = 'Unplanned tasks stay pinned here while the days scroll sideways.';
    const unHead = el('header', 'planner-col-head');
    unHead.append(el('strong', 'planner-col-day', 'Unplanned'));
    if (unplanned.length) unHead.append(el('span', 'planner-col-count', String(unplanned.length)));
    const unSub = el('div', 'planner-col-sub');
    const pinned = el('span', 'planner-pin');
    pinned.append(iconNode('pin'), el('span', '', 'Pinned'));
    pinned.title = 'Stays in place while the days scroll sideways';
    unSub.append(pinned, el('span', 'planner-col-date', 'Not placed yet'));
    unHead.append(unSub);
    const unBody = el('div', 'planner-col-body');
    for (const t of unplanned.sort(byDue)) {
      const tp = taskPlan[String(t.id)];
      addCard(unBody, t, { planned: !!tp && tp.day !== PLAN_UNPLANNED, due: false });
    }
    if (!unplanned.length) unBody.append(el('p', 'planner-empty', 'All planned.'));
    unCol.append(unHead, unBody);
    planCols.insertBefore(unCol, planDays);
    const todayKey = dayKey(new Date());
    planStrip.replaceChildren(...days.map(({ d, key }) => {
      const col = el('section', 'planner-col' + (key === todayKey ? ' planner-today' : ''));
      col.dataset.day = key;
      const head = el('header', 'planner-col-head');
      head.append(
        el('strong', 'planner-col-day', d.toLocaleDateString(undefined, { weekday: 'short' })),
        el('span', 'planner-col-date', d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })),
      );
      const plannedTasks = (byDay.get(key) ?? []).sort(byOrder);
      const dueTasks = (dueOn.get(key) ?? []).sort(byDue);
      const total = plannedTasks.length + dueTasks.length;
      if (total) head.append(el('span', 'planner-col-count', String(total)));
      const copyDay = el('button', 'btn small planner-copy');
      copyDay.type = 'button';
      copyDay.append(iconNode('notes'));
      copyDay.title = 'Copy this day’s plan as text';
      copyDay.setAttribute('aria-label', `Copy the plan for ${d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}`);
      copyDay.onclick = async ev => {
        ev.stopPropagation();
        const ok = await bcCopyText(plannerDayText(d, plannedTasks, dueTasks));
        if (ok) showUndoToast(`Copied ${d.toLocaleDateString(undefined, { weekday: 'long' })}’s plan to the clipboard.`, null, { ms: 2600 });
        else showUndoToast('Could not copy to the clipboard.', null, { ms: 3200 });
      };
      head.append(copyDay);
      const bodyEl = el('div', 'planner-col-body');
      for (const t of plannedTasks) addCard(bodyEl, t, { planned: true, due: false });
      for (const t of dueTasks) addCard(bodyEl, t, { planned: false, due: true });
      if (!total) bodyEl.append(el('p', 'planner-empty', 'Nothing planned.'));
      col.append(head, bodyEl);
      return col;
    }));
  }

  function showPlannerFromAnchor(anchor) {
    const n = plannerDaysShown();
    measurePlannerLayout();
    renderPlannerBoard(addDays(anchor, -PLANNER_PAD), n + 2 * PLANNER_PAD);
    planDays.scrollLeft = PLANNER_PAD * plannerStep;
    updatePlannerScrollState();
  }

  function onPlannerScroll() {
    if (tasksUi.mode !== 'planner' || !planDays.isConnected) return;
    updatePlannerScrollState();
    if (plannerDragId != null || !plannerWindowStart || plannerStep <= 0) return;
    const max = planDays.scrollWidth - planDays.clientWidth;
    const left = planDays.scrollLeft;
    if (max <= 0 || (left >= plannerStep * 0.75 && left <= max - plannerStep * 0.75)) return;
    const offset = left / plannerStep;
    const rounded = Math.round(offset);
    const frac = offset - rounded;
    const visibleStart = addDays(plannerWindowStart, rounded);
    const root = planDays.getRootNode();
    const activeCard = root?.activeElement?.closest?.('.planner-card');
    const focusId = activeCard?.dataset.taskId ?? null;
    renderPlannerBoard(addDays(visibleStart, -PLANNER_PAD), plannerWindowCount);
    planDays.scrollLeft = (PLANNER_PAD + frac) * plannerStep;
    updatePlannerScrollState();
    if (focusId) {
      const target = [...planCols.querySelectorAll('.planner-card')].find(c => c.dataset.taskId === focusId);
      target?.focus({ preventScroll: true });
    }
  }

  function onPlannerResize() {
    if (tasksUi.mode !== 'planner' || !planDays.isConnected) return;
    const width = planDays.clientWidth;
    if (!width || width === plannerLastWidth) return;
    // Work out the first visible day from where the scroller is now, so a resize during a
    // sideways scroll (for example while the Customise drawer is closing) does not jump back.
    updatePlannerScrollState();
    showPlannerFromAnchor(plannerAnchor());
  }

  function drawPlanner() {
    if (tasksUi.mode !== 'planner') return;
    if (dismissedLoaded) applyTaskPlanRollover(items);
    const mode = settings.tasks?.weekStart === 'sunday' ? 'sunday' : 'monday';
    if (tasksUi.planWeekMode && tasksUi.planWeekMode !== mode) tasksUi.planStart = null;
    tasksUi.planWeekMode = mode;
    const anchor = plannerAnchor();
    tasksUi.planStart = dayKey(anchor);
    tasksUi.planWeek = dayKey(plannerWeekStartFor(anchor));
    showPlannerFromAnchor(anchor);
    if (plannerFocusId) {
      const target = [...planCols.querySelectorAll('.planner-card')].find(c => c.dataset.taskId === plannerFocusId);
      plannerFocusId = null;
      if (target) {
        target.focus();
        target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }
    }
  }

  planDays.addEventListener('scroll', onPlannerScroll, { passive: true });
  let plannerResizeRaf = 0;
  const plannerResizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    cancelAnimationFrame(plannerResizeRaf);
    plannerResizeRaf = requestAnimationFrame(onPlannerResize);
  }) : null;
  plannerResizeObserver?.observe(planDays);

  const shiftPlanner = days => {
    const next = addDays(plannerAnchor(), days);
    tasksUi.planStart = dayKey(next);
    tasksUi.planWeek = dayKey(plannerWeekStartFor(next));
    redraw();
  };
  planPrev.onclick = () => shiftPlanner(-7);
  planNext.onclick = () => shiftPlanner(7);
  planToday.onclick = () => { tasksUi.planWeek = null; tasksUi.planStart = null; redraw(); };

  // subject dropdown (with counts) and the grade averages card
  function drawSubjects() {
    const counts = new Map();
    for (const t of items) counts.set(taskSubject(t), (counts.get(taskSubject(t)) ?? 0) + 1);
    if (tasksUi.subject && !counts.has(tasksUi.subject)) tasksUi.subject = '';
    subjectSel.replaceChildren(Object.assign(document.createElement('option'), { value: '', textContent: `All subjects (${items.length})` }),
      ...[...counts].sort((a, b) => a[0].localeCompare(b[0])).map(([name, n]) =>
        Object.assign(document.createElement('option'), { value: name, textContent: `${name} (${n})` })));
    subjectSel.value = tasksUi.subject;
    subjectSel.hidden = counts.size < 2;
  }
  function drawGrades() {
    const grades = subjectGrades(items);
    gradesBox.hidden = !grades.length;
    split.classList.toggle('no-grades', !grades.length);
    if (!grades.length) return;
    const head = el('header', 'whead');
    head.append(el('h3', 'wtitle', 'Grades by subject'));
    const all = grades.flatMap(g => items.filter(t => t.graded && t.pct != null && taskSubject(t) === g.subject).map(t => t.pct));
    if (all.length) head.append(el('span', 'muted', `Overall ${(all.reduce((s, x) => s + x, 0) / all.length).toFixed(1)}% across ${all.length} graded task${all.length === 1 ? '' : 's'}`));
    const rows = grades.map(g => {
      const goal = gradeGoals[g.subject];
      const item = el('div', 'grade-item' + (goal ? ' has-goal' : ''));
      const r = el('button', 'grade-row' + (tasksUi.subject === g.subject ? ' current' : ''));
      r.title = 'Show only this subject';
      const bar = el('span', 'grade-bar');
      const fill = el('i');
      fill.style.transform = 'scaleX(0)';
      if (g.avg != null) {
        requestAnimationFrame(() => {
          if (fill.isConnected) fill.style.transform = `scaleX(${Math.min(1, Math.max(0, g.avg / 100))})`;
        });
      }
      // each bar is in the subject's own accent, the colour set on the timetable
      const gc = subjectAccentFor(g.subject);
      if (gc) fill.style.background = gc;
      bar.append(fill);
      if (goal) {
        const mark = el('b', 'grade-goal-mark');
        mark.style.left = `${Math.min(100, Math.max(0, goal.target))}%`;
        mark.setAttribute('aria-hidden', 'true');
        bar.append(mark);
      }
      r.append(el('span', 'grade-name', g.subject), bar,
        el('strong', 'grade-avg', g.avg != null ? `${g.avg.toFixed(1)}%` : '—'),
        el('span', 'muted grade-meta', g.n
          ? `${g.n} task${g.n === 1 ? '' : 's'} · ${g.min.toFixed(0)}–${g.max.toFixed(0)}% · latest ${g.latest.toFixed(0)}%${g.lettered ? ` · +${g.lettered} letter/word grade${g.lettered === 1 ? '' : 's'}` : ''}`
          : `${g.lettered} letter/word grade${g.lettered === 1 ? '' : 's'} (not averaged)`));
      r.onclick = () => { tasksUi.subject = tasksUi.subject === g.subject ? '' : g.subject; subjectSel.value = tasksUi.subject; redraw(); };
      item.append(r);
      // Goal control: a small chip or + Goal link, and an inline editor that opens under the row.
      const goalRow = el('div', 'grade-goal-row');
      if (tasksUi.goalEdit === g.subject) {
        const editor = el('div', 'grade-goal-editor');
        const input = el('input', 'grade-goal-input');
        input.type = 'number'; input.min = '1'; input.max = '100'; input.step = '1';
        input.value = goal ? String(goal.target) : '';
        input.placeholder = '80';
        input.setAttribute('aria-label', `Goal for ${g.subject}`);
        const close = () => { tasksUi.goalEdit = null; drawGrades(); };
        const commit = () => {
          const v = Math.round(Number(input.value));
          if (!Number.isFinite(v) || v < 1 || v > 100) { input.setCustomValidity('Enter a number from 1 to 100.'); input.reportValidity(); return; }
          setGradeGoal(g.subject, v);
          close();
        };
        const save = el('button', 'btn small primary', 'Save'); save.type = 'button'; save.onclick = commit;
        const cancel = el('button', 'btn small', 'Cancel'); cancel.type = 'button'; cancel.onclick = close;
        const clear = el('button', 'btn small ghost', 'Remove goal'); clear.type = 'button'; clear.hidden = !goal;
        clear.onclick = () => { removeGradeGoal(g.subject); close(); };
        input.addEventListener('input', () => input.setCustomValidity(''));
        input.addEventListener('keydown', e => {
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); commit(); }
          else if (e.key === 'Escape') { e.preventDefault(); close(); }
        });
        editor.append(input, el('span', 'muted', '%'), save, cancel, clear);
        goalRow.append(editor);
        requestAnimationFrame(() => { if (input.isConnected) input.focus(); });
      } else if (goal) {
        const chip = el('button', 'chip grade-goal-chip');
        chip.type = 'button';
        chip.textContent = `Goal ${goal.target}%`;
        chip.title = `Change the goal for ${g.subject}`;
        chip.setAttribute('aria-label', `Goal for ${g.subject}: ${goal.target}%. Change it.`);
        chip.onclick = () => { tasksUi.goalEdit = g.subject; drawGrades(); };
        goalRow.append(chip);
        if (g.avg != null) {
          const diff = g.avg - goal.target;
          const state = el('span', 'grade-goal-state ' + (diff >= 0 ? 'tone-ok' : diff >= -5 ? 'tone-warn' : 'grade-goal-far'));
          state.textContent = diff >= 0 ? (diff < 0.5 ? 'At goal' : `${diff.toFixed(1)}% above goal`) : `${Math.abs(diff).toFixed(1)}% to goal`;
          goalRow.append(state);
        }
      } else {
        const add = el('button', 'btn small ghost grade-goal-add', '+ Goal');
        add.type = 'button';
        add.title = `Set a goal for ${g.subject}`;
        add.setAttribute('aria-label', `Set a goal for ${g.subject}`);
        add.onclick = () => { tasksUi.goalEdit = g.subject; drawGrades(); };
        goalRow.append(add);
      }
      item.append(goalRow);
      return item;
    });
    const foot = el('div', 'grades-foot');
    foot.append(el('span', 'muted', done ? 'Based on all your tasks.' : `Based on the ${items.length} tasks loaded so far.`));
    if (!done) { const b = el('button', 'btn small', 'Load all tasks'); b.onclick = loadAll; foot.append(b); }
    const tracked = grades.filter(g => gradeGoals[g.subject] && g.avg != null);
    const met = tracked.filter(g => g.avg >= gradeGoals[g.subject].target).length;
    const summary = tracked.length ? el('p', 'muted grade-goal-summary', `${met} of ${tracked.length} subject${tracked.length === 1 ? '' : 's'} at goal`) : null;
    gradesBox.replaceChildren(head, ...(summary ? [summary] : []), ...rows, foot);
  }
  async function loadAll() {
    const my = gen;
    for (let n = 0; n < 60 && !done && my === gen && !ac.signal.aborted; n++) {
      if (busy) { await new Promise(r => setTimeout(r, 120)); continue; }
      status.replaceChildren(loadingIndicator(`Loading the rest of your tasks… (${items.length} so far)`));
      await loadPage(false);
    }
    if (my === gen && done) status.textContent = '';
  }

  function redraw() {
    setGroups();
    drawCategoryFilters();
    drawSubjects();
    drawGrades();
    const tokens = normKey(tasksUi.q).split(/\s+/).filter(Boolean);
    const shown = filteredItems();
    if (tasksUi.mode === 'planner') {
      drawPlanner();
      note.textContent = '';
      status.textContent = '';
      more.hidden = true;
      return;
    }

    // Related tasks live together under one heading: a class, a subject, or "when it is due". Each group is a single panel with a
    // row per task (not a card per task), with its subject colour down the side and a count of what needs doing.
    const groups = new Map();
    const keyOf = {
      class: t => t.group || t.subject || 'Other',
      subject: t => taskSubject(t),
      due: t => dueBucket(t),
      none: () => '',
    }[tasksUi.groupBy] ?? (() => '');
    for (const t of shown) {
      const key = keyOf(t);
      if (!groups.has(key)) groups.set(key, { subject: t.subject, tasks: [] });
      groups.get(key).tasks.push(t);
    }
    const names = [...groups.keys()];
    if (tasksUi.groupBy === 'due') {
      names.sort((a, b) => DUE_ORDER.indexOf(a) - DUE_ORDER.indexOf(b));
    } else if (tasksUi.groupBy === 'class' || tasksUi.groupBy === 'subject') {
      // Urgency: active overdue groups pin to the top, then groups whose earliest due task is
      // soonest, then everything else (only dismissed / completed) sinks to the bottom.
      const now = Date.now();
      const groupKey = (name) => {
        const g = groups.get(name);
        const activeOverdue = g.tasks.some(t => isOverdue(t, now));
        const soonest = Math.min(...g.tasks.filter(t => !t.submitted && !isOverdue(t, now) && t.due).map(t => t.due.getTime()), Infinity);
        return activeOverdue ? [0, 0] : soonest !== Infinity ? [1, soonest] : [2, 0];
      };
      names.sort((a, b) => {
        const ka = groupKey(a), kb = groupKey(b);
        if (ka[0] !== kb[0]) return ka[0] - kb[0];
        return ka[1] - kb[1];
      });
    }
    const nodes = names.map(name => buildTaskGroup(name, groups.get(name), tokens.length > 0));
    list.replaceChildren(...nodes);
    arr.refresh();

    note.textContent = !done && items.length
      ? `Filters apply to the ${items.length} tasks loaded so far.` : '';
    if (busy) status.replaceChildren(loadingIndicator('Loading…'));
    else status.textContent = !items.length ? 'No tasks.' : !shown.length ? 'No tasks match.' : '';
    more.hidden = done || busy || !items.length;
  }

  async function loadPage(reset) {
    if (reset) { gen++; items = []; page = 0; done = false; list.replaceChildren(); }
    else if (busy || done) return;
    const my = gen;
    busy = true;
    more.hidden = true;
    status.replaceChildren(loadingIndicator('Loading…'));
    try {
      // No academicGroupId means Compass's current relevant year. An explicit
      // selection sends its numeric id. "All years" fans out across the known
      // groups because omitting the id does NOT mean all years in this API.
      const allYears = tasksUi.yearFilterUserSet && tasksUi.academicGroupId == null && academicGroupById.size > 0;
      const opts = {
        page: 1,
        limit: FETCH_LIMIT,
        showHidden: tasksUi.showHidden,
        visibleCategoryIds: [...tasksUi.visibleCategoryIds],
      };
      let data;
      if (allYears) {
        const otherGroups = [...academicGroupById.keys()].filter(id => id !== relevantAcademicGroupId);
        const responses = await Promise.all([
          fetchTasks(opts, ac.signal), // relevant year + tasks without a group
          ...otherGroups.map(id => fetchTasks({ ...opts, academicGroupId: Number(id) }, ac.signal)),
        ]);
        data = responses.flatMap(response => Array.isArray(response) ? response : (response?.data ?? []));
      } else {
        data = await fetchTasks({
          ...opts,
          ...(tasksUi.yearFilterUserSet && tasksUi.academicGroupId != null
            ? { academicGroupId: Number(tasksUi.academicGroupId) } : {}),
        }, ac.signal);
      }
      if (ac.signal.aborted || my !== gen) return;
      const got = normaliseTasks(data, cachedUserId);
      page = 1;
      // A page that comes back twice (a caching proxy, or a server that ignores the page number) must not
      // put the same task in the list over and over: the list would grow without end.
      const seen = new Set(items.map(t => t.id));
      items.push(...got.filter(t => t.id == null || !seen.has(t.id)));
      done = allYears || got.length < FETCH_LIMIT;
      busy = false;
      redraw();
    } catch (err) {
      if (ac.signal.aborted || my !== gen) return;
      console.error('[Complus]', err);
      busy = false;
      status.textContent = `Could not load tasks (${err.message}).`;
      more.hidden = !items.length;
    } finally {
      if (my === gen) busy = false;
    }
  }

  let t;
  search.oninput = () => { tasksUi.q = search.value; clearTimeout(t); t = setTimeout(redraw, 60); };
  hiddenBox.onchange = () => { tasksUi.showHidden = hiddenBox.checked; loadPage(true).then(loadAll); };
  more.onclick = () => loadPage(false);

  const flushPagePlan = () => { flushTaskPlan(); };
  const onVisChange = () => { if (document.visibilityState === 'hidden') flushTaskPlan(); };
  window.addEventListener('pagehide', flushPagePlan);
  document.addEventListener('visibilitychange', onVisChange);

  loadPage(true).then(loadAll);                // the subject list and averages need every page, so fetch them all
  return () => {
    ac.abort(); clearTimeout(t); filterPopover.dispose();
    document.removeEventListener('click', onDocumentClick);
    window.removeEventListener('pagehide', flushPagePlan);
    document.removeEventListener('visibilitychange', onVisChange);
    planDays.removeEventListener('scroll', onPlannerScroll);
    cancelAnimationFrame(plannerResizeRaf);
    plannerResizeObserver?.disconnect();
    flushTaskPlan();
    if (plannerDragCleanup) plannerDragCleanup();
  };
}
