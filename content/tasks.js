// Learning tasks, mapped to the real GetAllLearningTasksByUserId shape.
const tasksUi = { q: '', status: 'all', subject: '', showHidden: false, showDismissed: false, groupBy: 'class', closed: new Set(), dismissed: new Set(), academicGroupId: null, yearFilterUserSet: false, visibleCategoryIds: new Set() };    // survives re-renders
let dismissedLoaded = false;
// Persist dismissed task ids so a falsely-overdue task stays dismissed across reloads.
async function ensureDismissedLoaded() {
  if (dismissedLoaded) return;
  dismissedLoaded = true;
  try {
    const { dismissedTaskIds = [] } = await browser.storage.local.get('dismissedTaskIds');
    for (const id of dismissedTaskIds) tasksUi.dismissed.add(String(id));
  } catch { /* storage may not be available on this page */ }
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

// Circle with a horizontal dash inside — replaces the filled-warning triangle for
// submitted-late. Filled/duotone variants use a solid circle + dash; others dashed.
function warningIcon(filled = false) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20'); svg.setAttribute('height', '20');
  svg.style.display = 'inline-block';
  const circle = document.createElementNS(ns, 'circle');
  circle.setAttribute('cx', '12'); circle.setAttribute('cy', '12'); circle.setAttribute('r', '10');
  circle.setAttribute('fill', 'none'); circle.setAttribute('stroke', 'currentColor');
  circle.setAttribute('stroke-width', filled ? '2.5' : '1.8');
  if (!filled) circle.setAttribute('stroke-dasharray', '3 3');
  const line = document.createElementNS(ns, 'line');
  line.setAttribute('x1', '7'); line.setAttribute('x2', '17');
  line.setAttribute('y1', '12'); line.setAttribute('y2', '12');
  line.setAttribute('stroke', 'currentColor'); line.setAttribute('stroke-width', filled ? '2.5' : '1.8');
  line.setAttribute('stroke-linecap', 'round');
  svg.append(circle, line);
  return svg;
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
    const filled = settings.appearance.iconStyle === 'fill' || settings.appearance.iconStyle === 'duotone';
    const icon = t.late ? warningIcon(filled) : iconNode('done');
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
    console.error('[Compass Timetable]', err);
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
  const filled = settings.appearance.iconStyle === 'fill' || settings.appearance.iconStyle === 'duotone';
  const status = el('div', 'tw-status');
  const statusIcon = t.submitted ? iconNode('done') : warningIcon(filled);
  statusIcon.classList.add('chip-icon');
  statusIcon.style.color = t.submitted ? '#2e9e5b' : (t.late ? '#e07b1a' : 'var(--muted)');
  status.append(statusIcon, el('span', '', t.submitted ? 'Submitted online' : (t.canSubmit ? 'Not submitted' : 'Not allowed to submit online')));
  hero.append(status);
  body.append(hero);

  if (t.results.length) {
    const c = lwCard('📊', 'Results');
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
    const c = lwCard('✅', 'Your submissions');
    const list = el('div', 'task-subs');
    for (const s of t.submissions) {
      const row = el('div', 'sub-row');
      if (isLinkName(s.name)) {
        const a = el('a', '', `🔗 ${s.name}`);
        a.href = s.name; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = 'Open the link';
        row.append(a);
      } else if (s.id != null) {
        const a = el('a', '', `📎 ${s.name}`);
        a.href = taskFileUrl(t.id, s.id); a.download = s.name; a.rel = 'noopener'; a.title = 'Download';
        row.append(a);
      } else {
        row.append(el('span', '', `📎 ${s.name}`));            // just submitted: no id until the list is refreshed
      }
      if (s.at) row.append(el('span', 'feed-meta', fmtDate(s.at)));
      list.append(row);
    }
    c.append(list);
    body.append(c);
  }
  if (t.canSubmit) body.append(lwCard('⬆️', 'Submit work', buildSubmitBox(t, onSubmitted)));
  return body;
}

// Right of the task window: the instructions, as large as the window allows.
function buildTaskInstructions(t) {
  const box = el('article', 'tw-instr');
  box.append(el('h3', 'tw-instr-h', 'Instructions'));
  if (htmlToText(t.description)) box.append(el('div', 'tw-instr-body', ''));
  const holder = box.lastChild;
  if (htmlToText(t.description)) holder.append(richText(t.description));
  else box.append(el('p', 'status', 'This task has no written instructions.'));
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
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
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
  const chev = el('span', 'tg-chev', '▾');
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
  ensureDismissedLoaded();
  ensureTaskCategoriesLoaded().then(() => redraw());
  ensureAcademicGroupsLoaded().then(() => {
    setGroups();
    if (tasksUi.yearFilterUserSet && tasksUi.academicGroupId == null) loadPage(true).then(loadAll);
    else redraw();
  });

  const search = el('input');
  search.type = 'text';
  search.placeholder = 'Search tasks or subjects…';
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
  const tabs = el('div', 'tabs');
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

  const filtersBtn = el('button', 'btn small', 'Filters ▾');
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

  let filterCloseTimer = 0;
  const openPanel = () => {
    clearTimeout(filterCloseTimer);
    filtersPanel.hidden = false;
    filtersBtn.setAttribute('aria-expanded', 'true');
    filtersPanel.classList.remove('open');
    // position under the button, then clamp inside the viewport so the panel never opens offscreen
    const barRect = bar.getBoundingClientRect();
    const panelWidth = Math.max(filtersPanel.offsetWidth, 240);
    const vw = document.documentElement.clientWidth;
    let left = filtersBtn.offsetLeft;
    if (barRect.left + left + panelWidth + 8 > vw) left = Math.max(0, vw - panelWidth - 8 - barRect.left);
    filtersPanel.style.left = `${Math.max(0, left)}px`;
    // one frame as visible-but-collapsed, then transition in
    requestAnimationFrame(() => filtersPanel.classList.add('open'));
  };
  const closePanel = () => {
    clearTimeout(filterCloseTimer);
    filtersPanel.classList.remove('open');
    filtersBtn.setAttribute('aria-expanded', 'false');
    filterCloseTimer = setTimeout(() => {
      if (!filtersPanel.classList.contains('open')) filtersPanel.hidden = true;
    }, 200);
  };
  filtersBtn.setAttribute('aria-expanded', 'false');
  filtersBtn.setAttribute('aria-haspopup', 'true');
  filtersBtn.onclick = e => { e.stopPropagation(); filtersPanel.hidden ? openPanel() : closePanel(); };
  // composedPath sees the real controls inside the shadow root; ev.target is
  // retargeted to the host at document level and made inside clicks look outside.
  const onDocumentClick = ev => {
    const path = ev.composedPath();
    if (!filtersPanel.hidden && !path.includes(filtersPanel) && !path.includes(filtersBtn)) closePanel();
  };
  document.addEventListener('click', onDocumentClick);

  const bar = el('div', 'staff-bar');
  bar.append(search, filtersBtn, filtersPanel);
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
  const wrap = el('div', 'feed-page');
  wrap.append(bar, tabs, split);
  container.append(wrap);
  wrap.style.setProperty('--pad', '0.6'); // reduce oversized margins on tasks page
  const arr = makeArrangeable(list, { page: 'tasks' });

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
      r.append(el('span', 'grade-name', g.subject), bar,
        el('strong', 'grade-avg', g.avg != null ? `${g.avg.toFixed(1)}%` : '—'),
        el('span', 'muted grade-meta', g.n
          ? `${g.n} task${g.n === 1 ? '' : 's'} · ${g.min.toFixed(0)}–${g.max.toFixed(0)}% · latest ${g.latest.toFixed(0)}%${g.lettered ? ` · +${g.lettered} letter/word grade${g.lettered === 1 ? '' : 's'}` : ''}`
          : `${g.lettered} letter/word grade${g.lettered === 1 ? '' : 's'} (not averaged)`));
      r.onclick = () => { tasksUi.subject = tasksUi.subject === g.subject ? '' : g.subject; subjectSel.value = tasksUi.subject; redraw(); };
      return r;
    });
    const foot = el('div', 'grades-foot');
    foot.append(el('span', 'muted', done ? 'Based on all your tasks.' : `Based on the ${items.length} tasks loaded so far.`));
    if (!done) { const b = el('button', 'btn small', 'Load all tasks'); b.onclick = loadAll; foot.append(b); }
    gradesBox.replaceChildren(head, ...rows, foot);
  }
  async function loadAll() {
    const my = gen;
    for (let n = 0; n < 60 && !done && my === gen && !ac.signal.aborted; n++) {
      if (busy) { await new Promise(r => setTimeout(r, 120)); continue; }
      status.textContent = `Loading the rest of your tasks… (${items.length} so far)`;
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
    const shown = items.filter(t => taskMatchesStatus(t, tasksUi.status)
      && (!tasksUi.subject || taskSubject(t) === tasksUi.subject)
      && (!t.hidden || tasksUi.showHidden)
      && (!isDismissed(t) || tasksUi.showDismissed)
      && tokens.every(tok => normKey(`${t.name} ${t.group} ${t.subject}`).includes(tok)));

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
    status.textContent = busy ? 'Loading…'
      : !items.length ? 'No tasks.' : !shown.length ? 'No tasks match.' : '';
    more.hidden = done || busy || !items.length;
  }

  async function loadPage(reset) {
    if (reset) { gen++; items = []; page = 0; done = false; list.replaceChildren(); }
    else if (busy || done) return;
    const my = gen;
    busy = true;
    more.hidden = true;
    status.textContent = 'Loading…';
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
      console.error('[Compass Timetable]', err);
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

  loadPage(true).then(loadAll);                // the subject list and averages need every page, so fetch them all
  return () => { ac.abort(); clearTimeout(t); clearTimeout(filterCloseTimer); document.removeEventListener('click', onDocumentClick); };
}
