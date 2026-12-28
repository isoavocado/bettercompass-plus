// Classes: a plain list of the school's class groups, and the classes inside them.
// Clicking a class opens a subject window listing every class in that subject
// across the whole school (GetStandardClassesOfSubject).
// The school list comes from GetStudentFormGroups; classes for a group come from
// GetStandardClassesOfUserInAcademicGroup (which also works for the whole school
// when the user id is omitted).
let formGroups = null;
async function loadFormGroups() {
  if (formGroups) return formGroups;
  try { formGroups = await getStudentFormGroups(); } catch { formGroups = []; }
  return formGroups;
}

// Standard classes for the user's group (and the whole school if userId is null).
async function loadClassesByAcademicGroup(academicGroupId, userId) {
  const body = { academicGroupId, page: 1, start: 0, limit: 200,
    sort: [{ property: 'yearLevelShortName', direction: 'ASC' }, { property: 'name', direction: 'ASC' }] };
  if (userId != null) body.userId = userId;
  const res = await getStandardClassesOfUserInAcademicGroup(body);
  return res?.data ?? [];
}

// Build the body of a subject window: every class of the subject, sorted by year.
function buildSubjectBody(subject, classes) {
  const body = el('div', 'subject-body');
  const head = el('div', 'subject-head');
  head.append(el('h3', 'subject-title', subject.subjectLongName || subject.name || '(subject)'));
  const count = el('span', 'muted', `${classes.length} class${classes.length === 1 ? '' : 'es'}`);
  head.append(count);
  body.append(head);
  const list = el('div', 'subject-list');
  for (const c of classes) {
    const row = el('div', 'subject-row');
    const left = el('div', 'sr-left');
    left.append(el('div', 'feed-title', c.name || c.importIdentifier || '(class)'));
    const meta = [c.importIdentifier, c.facultyName, c.yearLevelShortName].filter(Boolean).join(' · ');
    if (meta) left.append(el('div', 'feed-meta', meta));
    const right = el('div', 'sr-right');
    if (c.colour) {
      const dot = el('span', 'sr-dot');
      dot.style.background = c.colour;
      right.append(dot);
    }
    row.append(left, right);
    list.append(row);
  }
  body.append(list);
  return body;
}

// Open a window listing every class of a subject across the school.
function openSubjectWindow(subject, from) {
  const w = makeWindow(from.getRootNode(), { name: 'subject', from, width: 680 });
  w.setTitle(subject.subjectLongName || subject.name || 'Subject',
    [subject.importIdentifier, subject.facultyName].filter(Boolean).join(' · '));
  const body = el('div', 'subject-body');
  body.append(loadingIndicator('Loading classes…'));
  w.body.append(body);
  getStandardClassesOfSubject(subject.subjectId).then(res => {
    const classes = res?.data ?? [];
    body.replaceChildren(buildSubjectBody(subject, classes));
  }).catch(err => {
    body.replaceChildren(el('p', 'status', `Could not load classes (${err.message}).`));
  });
  return w;
}

function renderClasses(container) {
  let dead = false;
  const page = el('div', 'feed-page');
  container.append(page);

  const header = el('div', 'classes-header');
  const refreshBtn = el('button', 'btn small', 'Refresh');
  header.append(el('h2', '', 'Class groups'), refreshBtn);
  page.append(header);

  const split = el('div', 'classes-split');
  const aside = el('aside', 'classes-groups');
  const main = el('div', 'classes-main');
  const note = el('p', 'status');
  note.append(loadingIndicator('Loading…'));
  const grid = el('div', 'classes-grid');
  main.append(note, grid);
  split.append(aside, main);
  page.append(split);

  let groups = [];
  let selectedGroupId = null;
  let userId = null;

  function drawGroups() {
    aside.replaceChildren();
    if (!groups.length) { aside.append(el('p', 'muted', 'No class groups.')); return; }
    for (const g of groups) {
      const row = el('button', 'group-row' + (String(g.id) === String(selectedGroupId) ? ' active' : ''));
      row.append(el('span', 'group-name', g.n || '(group)'),
        el('span', 'muted group-year', g.y != null ? String(g.y) : ''));
      row.onclick = () => { selectedGroupId = String(g.id); loadClasses(); drawGroups(); };
      aside.append(row);
    }
  }

  async function load() {
    note.replaceChildren(loadingIndicator('Loading…'));
    grid.replaceChildren();
    try {
      const [gRes, uid] = await Promise.all([loadFormGroups(), resolveUserId()]);
      groups = gRes ?? [];
      userId = uid;
      if (dead) return;
      const relevantId = relevantAcademicGroupId != null ? String(relevantAcademicGroupId) : '-1';
      selectedGroupId = relevantId;
      drawGroups();
      refreshBtn.onclick = () => loadClasses();
      await loadClasses();
    } catch (err) {
      if (dead) return;
      console.error('[Complus]', err);
      note.textContent = `Could not load class groups (${err.message}).`;
    }
  }

  async function loadClasses() {
    if (selectedGroupId === null) return;
    const gid = Number(selectedGroupId);
    note.replaceChildren(loadingIndicator('Loading classes…'));
    grid.replaceChildren();
    try {
      // -1 = "current relevant year", which Compass resolves server-side.
      const classes = await loadClassesByAcademicGroup(isNaN(gid) ? -1 : gid, userId);
      if (dead) return;
      note.textContent = classes.length
        ? `${classes.length} class${classes.length === 1 ? '' : 'es'}. Click one to see every class in its subject.`
        : 'No classes in this group.';
      grid.replaceChildren(...classes.map(c => {
        const card = el('article', 'card class-card');
        const text = el('div', 'class-text');
        text.append(
          el('div', 'feed-title', c.subjectLongName || c.name || '(untitled)'),
          el('div', 'feed-meta', [c.importIdentifier, c.facultyName, c.yearLevelShortName].filter(Boolean).join(' · '))
        );
        card.append(text);
        card.dataset.id = String(c.id);
        card.tabIndex = 0;
        card.setAttribute('role', 'button');
        const open = () => openSubjectWindow(c, card);
        card.onclick = open;
        card.addEventListener('keydown', e => { if (e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); } });
        return card;
      }));
    } catch (err) {
      if (dead) return;
      console.error('[Complus]', err);
      note.textContent = `Could not load classes (${err.message}).`;
    }
  }

  load();

  return () => { dead = true; };
}
