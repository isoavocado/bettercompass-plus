// Classes found in your timetable (this week + next two), used by the Classes page.
async function loadClasses() {
  const start = mondayOf(new Date());
  const events = await getEvents(start, addDays(start, 20));
  const now = Date.now();

  const byActivity = new Map();
  for (const i of events.map(normalise)) {
    if (i.type !== 'StandardClass' || i.activityId == null || i.allDay) continue;
    const entry = byActivity.get(i.activityId) ?? { count: 0, pick: null };
    entry.count++;
    const upcoming = i.start.getTime() >= now;
    // pick the next upcoming lesson, or else the most recent one
    if (!entry.pick
      || (upcoming && (entry.pick.start.getTime() < now || i.start < entry.pick.start))
      || (!upcoming && entry.pick.start.getTime() < now && i.start > entry.pick.start)) entry.pick = i;
    byActivity.set(i.activityId, entry);
  }
  // Enrich each class with attendee count from the lesson detail (GetLessonsByInstanceIdQuick)
  const classes = [...byActivity.values()].sort((a, b) => a.pick.subject.localeCompare(b.pick.subject));
  for (const c of classes) {
    try {
      const lesson = await getLesson(c.pick.id);
      const L = normaliseLesson(lesson);
      if (L?.attendees != null) c.attendees = L.attendees;
    } catch { /* ignore - attendee count optional */ }
  }
  return classes;
}

function renderClasses(container) {
  let dead = false;
  const page = el('div', 'feed-page');
  const note = el('p', 'status', 'Loading…');
  const grid = el('div', 'classes-grid');
  page.append(note, grid);
  container.append(page);
  const arr = makeArrangeable(grid, { page: 'classes' });

  (async () => {
    try {
      const classes = await loadClasses();
      if (dead) return;
      note.textContent = classes.length
        ? `${classes.length} classes in your timetable (this week and the next two). Click one to see its lessons and plans.`
        : 'No classes found in your timetable for the next three weeks.';

      grid.replaceChildren(...classes.map(({ count, pick }) => {
        const card = el('article', 'card class-card');
        const text = el('div', 'class-text');
        text.append(
          el('div', 'feed-title', pick.subject),
          el('div', 'feed-meta', [pick.code, pick.teacher, pick.room].filter(Boolean).join(' · ')),
          el('div', 'feed-meta', `${count} lesson${count === 1 ? '' : 's'} in view · ${pick.attendees != null ? pick.attendees + ' student' + (pick.attendees === 1 ? '' : 's') : ''} · next: ${lessonDate(pick)}`)
        );
        card.append(text);
        if (pick.teacherKey || pick.teacherId != null) {            // the teacher's photo, when Compass shares it; click it to enlarge
          const av = photoAvatar(pick.teacher || pick.teacherKey, '');
          av.classList.add('class-av');
          card.prepend(av);
          staffPhotoFor(pick.teacherId, pick.teacherKey).then(p => setAvatarPhoto(av, p)).catch(() => {});
        }
        card.dataset.id = String(pick.code || pick.subject);
        card.onclick = () => openLesson({ id: pick.id, subject: pick.subject, code: pick.code, fg: pick.fg, bg: pick.bg }, card);
        return card;
      }));
      arr.refresh();
    } catch (err) {
      if (dead) return;
      console.error('[Compass Timetable]', err);
      note.textContent = `Could not load classes (${err.message}).`;
    }
  })();

  return () => { dead = true; };
}
