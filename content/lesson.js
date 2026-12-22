// Class/lesson details in a floating window (click a timetable card or a class). Data: Activity.svc/GetLessonsByInstanceIdQuick
// for the lesson, GetLessonsByInstanceId for the class's lesson list.
let closeLessonWindow = null;
const lessonUi = { plansOnly: false };      // survives window re-opens

const ROOM_FACILITIES = [
  ['hasSmartboard', 'Smartboard'], ['hasProjector', 'Projector'], ['hasTv', 'TV'], ['hasWhiteboard', 'Whiteboard'],
  ['hasSpeakers', 'Speakers'], ['hasSoundfield', 'Soundfield'], ['hasDvd', 'DVD'],
  ['hasCooling', 'Cooling'], ['hasHeating', 'Heating'], ['hasGas', 'Gas'], ['hasWater', 'Water'],
  ['hasWheelchair', 'Wheelchair access'],
];

function normaliseLesson(raw) {
  const L = normaliseLessonRaw(raw);
  if (L) notePhoto(L.teacher.id, L.teacher.photo);           // remember the signed photo link for the staff list
  return L;
}

function normaliseLessonRaw(raw) {
  const d = Array.isArray(raw) ? raw[0] : raw;
  if (!d || typeof d !== 'object') return null;
  const mgr = (d.managers ?? [])[0] ?? {};
  const loc = d.LocationDetails ?? {};
  const covered = d.managers?.length ? d.managers[0] : {};
  const isCovered = covered.CoveringName || d.CoveringName;
  return {
    instanceId: d.id,
    code: d.ActivityImportIdentifier || d.ActivityDisplayName || '',
    subject: String(d.SubjectName ?? '').trim(),
    kind: d.ActivitySingular || 'Class',
    title: d.name || '',
    start: parseDate(d.st),
    finish: parseDate(d.fn),
    cancelled: d.RunningStatus === false,
    state: d.RunningStatus === false ? 'Cancelled' : d.CurrentInstance ? 'Now' : d.PastInstance ? 'Past' : (d.FutureInstance || d.UpcomingInstance) ? 'Upcoming' : '',
    teacher: {
      id: isCovered ? ((covered.CoveringUserId ?? covered.ManagerUserId) ?? d.mi ?? d.ActivityManagerId ?? null) : ((covered.ManagerUserId ?? d.mi) ?? d.ActivityManagerId ?? null),
      code: isCovered ? ((covered.CoveringImportIdentifier ?? covered.ManagerImportIdentifier) || d.m || '') : ((covered.ManagerImportIdentifier || d.m) || ''),
      name: isCovered ? (covered.CoveringName || d.CoveringName || '') : (d.ManagerTextReadable || covered.ManagerName || ''),
      photo: isCovered ? ((covered.CoveringPhotoPath ?? covered.ManagerPhotoPath) || d.ManagerPhotoPath || '') : (covered.ManagerPhotoPath || d.ManagerPhotoPath || ''),
      covering: isCovered ? (covered.CoveringName || d.CoveringName || '') : '',
    },
    room: {
      name: loc.longName || d.l || '',
      building: loc.building || '',
      seats: loc.seatNumber || 0,
      computers: loc.computerNumber || 0,
      facilities: ROOM_FACILITIES.filter(([k]) => loc[k]).map(([, label]) => label),
    },
    attendees: d.AttendeeCount ?? null,
    // the subject's own colour, so the window can tint its hero and pick readable text for it
    subjectColour: safeColour(subjectColourFor(d.SubjectName ?? d.ActivityDisplayName ?? '')),
    plan: d.lp ? { name: d.lp.name || '', wikiNodeId: d.lp.wnid ?? null, fileAssetId: d.lp.fileAssetId ?? null } : null,
  };
}

function setAvatarPhoto(box, path) {
  if (!path || /nopic/i.test(path)) return;
  const img = document.createElement('img');
  img.alt = ''; img.src = path;
  img.onload = () => { box.replaceChildren(img); makeZoomable(box, path); };         // on error we keep the initials
}

function photoAvatar(name, path) {
  const initials = String(name).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const box = el('div', 'avatar', initials || '?');
  box.dataset.name = String(name);
  setAvatarPhoto(box, path);
  return box;
}

// The lesson plan is shown straight away (no click needed). Cached, so stepping back and forth is instant.
function buildPlanBox(L) {
  if (!L.plan) return el('div');                          // the heading already says there is no plan
  const box = el('div', 'plan-box');
  if (!L.plan.fileAssetId) {
    box.append(el('div', 'feed-meta', 'No readable file is attached to this plan.'));
    return box;
  }
  const content = el('div', 'plan-slot');
  box.append(content);
  const load = async () => {
    content.replaceChildren(el('p', 'status', 'Loading lesson plan…'));
    try {
      const html = await getPlanHtml(L.plan.fileAssetId, L.plan.wikiNodeId);
      if (!box.isConnected) return;                    // the window moved on to another lesson
      if (settings.appearance.rawMarkup) {
        content.replaceChildren(String(html ?? '').trim()
          ? el('pre', 'rich raw plan-content', String(html ?? ''))
          : el('p', 'status', 'This lesson plan is empty.'));
        return;
      }
      const doc = richText(html, { images: true });
      content.replaceChildren(doc.textContent.trim() || doc.querySelector('img')
        ? Object.assign(doc, { className: 'rich plan-content' })
        : el('p', 'status', 'This lesson plan is empty.'));
    } catch (err) {
      if (!box.isConnected) return;
      console.error('[Compass Timetable]', err);
      const retry = el('button', 'btn small', 'Try again');
      retry.onclick = load;
      content.replaceChildren(el('p', 'status', `Could not load the lesson plan (${err.message}).`), retry);
    }
  };
  load();
  return box;
}

// A titled, bordered block: icon tile + sentence-case heading, then the content.
function lwCard(icon, title, ...nodes) {
  const card = el('section', 'lw-card');
  const head = el('header', 'lw-card-h');
  const ic = el('span', 'lw-ic');
  ic.append(iconNode(icon));
  head.append(ic, el('h4', '', title));
  card.append(head, ...nodes);
  return card;
}

// The same block, with a short note on the heading's own line ("Lesson plan — 10/12/2026").
function lwCardMeta(icon, title, meta, ...nodes) {
  const card = lwCard(icon, title, ...nodes);
  card.querySelector('.lw-card-h').append(el('span', 'lw-card-meta', meta));
  return card;
}

function buildLessonBody(L) {
  const body = el('div', 'lw-body');

  // what and when: the one thing you look at first
  const hero = el('section', 'lw-hero');
  // the hero is tinted with the subject's colour, so its text colour has to follow it
  const tint = L.subjectColour;
  if (tint) hero.style.setProperty('--card-fg', palOnAny(tint, 'var(--text)'));
  hero.append(el('div', 'lw-title', L.title || L.subject || 'Lesson'));
  if (L.start) {
    const when = el('div', 'lw-when');
    when.append(
      el('span', 'lw-date', L.start.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })),
      el('span', 'lw-time', `${hm(L.start)}${L.finish ? ' to ' + hm(L.finish) : ''}`));
    hero.append(when);
  }
  const chips = el('div', 'chips');
  if (L.kind) chips.append(el('span', 'chip', L.kind));
  if (L.state) chips.append(el('span', 'chip', L.state));
  if (L.cancelled) { const c = el('span', 'chip', 'Cancelled'); c.style.setProperty('--chip', '#d64545'); chips.append(c); }
  if (chips.childNodes.length) hero.append(chips);
  body.append(hero);

  // who and where, side by side where there is room
  const cards = el('div', 'lw-cards');
  if (L.teacher.name) {
    const nick = getTeacherNick(L.teacher.id, L.teacher.code);
    const who = el('div', 'staff-who');
    who.append(el('div', 'feed-title', nick || L.teacher.name));
    const sub = [nick ? L.teacher.name : '', L.teacher.code].filter(Boolean).join(' · ');
    if (sub) who.append(el('div', 'feed-meta', sub));
    if (L.teacher.covering) who.append(el('div', 'feed-meta', `Covered by ${L.teacher.covering}`));
    const av = photoAvatar(nick || L.teacher.name, L.teacher.photo);
    if (!L.teacher.photo) staffPhotoFor(L.teacher.id, L.teacher.code).then(p => setAvatarPhoto(av, p)).catch(() => {});
    const row = el('div', 'd-person');
    row.append(av, who);
    cards.append(lwCard('user', 'Teacher', row));
  }
  if (L.room.name) {
    const info = [L.room.building, L.room.seats ? `${L.room.seats} seats` : '', L.room.computers ? `${L.room.computers} computers` : '']
      .filter(Boolean).join(' · ');
    const nodes = [el('div', 'feed-title', L.room.name)];
    if (info) nodes.push(el('div', 'feed-meta', info));
    if (L.room.facilities.length) {
      const fac = el('div', 'chips');
      for (const f of L.room.facilities) fac.append(el('span', 'chip', f));
      nodes.push(fac);
    }
    cards.append(lwCard('rooms', 'Room', ...nodes));
  }
  if (L.attendees != null) {
    cards.append(lwCard('staff', L.kind || 'Class', el('div', 'feed-title', `${L.attendees} student${L.attendees === 1 ? '' : 's'}`),
      ...(L.code ? [el('div', 'feed-meta', L.code)] : [])));
  }
  if (cards.childNodes.length) body.append(cards);

  // Compass names the plan after the lesson it belongs to ("LP: 10/12/2026 - 9:00 am").
  // That belongs beside the heading, on the same line, rather than on a line of its own.
  const plan = lwCardMeta('reports', 'Lesson plan', planMeta(L), buildPlanBox(L));
  plan.classList.add('lw-plan');
  body.append(plan);
  body.append(buildResourcesCard(L));
  body.append(buildClassNewsCard(L));
  return body;
}

// The class's own news feed. These items cannot be saved or marked read, so the card
// shows them as they are, without the save and read controls. Each item can be clicked
// to expand and read the full message in place, animated open.
function buildClassNewsCard(L) {
  const holder = el('div', 'class-news');
  holder.append(el('p', 'status', 'Loading class news…'));
  const card = lwCard('news', 'Class news', holder);
  card.classList.add('lw-classnews');
  const activityId = activityIdOf(L.instanceId);
  getClassFeed(activityId, 10).then(raw => {
    const items = normaliseFeedRaw(raw);
    if (!items.length) {
      holder.replaceChildren(el('p', 'status', 'No class news yet.'));
      return;
    }
    const list = el('div', 'class-news-list');
    for (const i of items) {
      const row = el('div', 'class-news-item');
      const hasText = Boolean(i.text);
      const head = el(hasText ? 'button' : 'div', 'class-news-head');
      if (hasText) {
        head.type = 'button';
        head.title = 'Click to read';
        head.setAttribute('aria-expanded', 'false');
      }
      head.append(el('div', 'feed-title', i.title || i.text.slice(0, 80) || '(untitled)'), buildMeta(i));
      if (i.viewCount != null) {
        const views = el('span', 'class-news-views');
        views.append(iconNode('eye'), el('span', '', formatViewCount(i.viewCount)));
        head.append(views);
      }
      row.append(head);
      if (hasText) {
        const bodyText = el('div', 'class-news-text clamped');
        bodyText.textContent = i.text;
        const open = () => {
          const showing = !row.classList.contains('open');
          animateHeight(bodyText, () => {
            row.classList.toggle('open');
            bodyText.classList.toggle('clamped', !showing);
            head.setAttribute('aria-expanded', String(showing));
            // clear any inline height/max-height left by a previous animation so CSS takes over
            bodyText.style.height = ''; bodyText.style.maxHeight = '';
          });
        };
        head.onclick = open;
        row.onclick = e => { if (e.target.closest?.('a, button')) return; open(); };
        row.append(bodyText);
      }
      // Attachments stay outside the expand button so links are never nested in a button.
      const attachments = buildFeedAttachments(i);
      if (attachments) row.append(attachments);
      list.append(row);
    }
    holder.replaceChildren(list);
  }).catch(err => holder.replaceChildren(el('p', 'status', `Could not load the class news (${err.message}).`)));
  return card;
}

// What to say beside the "Lesson plan" heading: the date Compass put on the plan,
// or a note that there is not one.
function planMeta(L) {
  if (!L.plan) return 'No lesson plan attached';
  const name = String(L.plan.name || '').replace(/^LP:\s*/i, '').trim();
  if (!name || name === L.title) return 'Lesson plan attached';
  return name;
}

// Compass says who put a file there and when. The name comes in `createdByUsername`
// (with `createdBy` holding only the user id), and the fields have moved about
// between versions, so look in the places it has used before.
function resourceUploader(node) {
  const c = node?.content ?? {};
  const who = String(c.createdByUsername || c.userNameCreated || c.createdUserName || c.userDisplayName || c.createdByName
    || node?.createdByUsername || node?.userNameCreated || node?.createdUserName || node?.userDisplayName || node?.createdByName || '').trim();
  const raw = c.createdTimestamp || c.createdDate || node?.createdTimestamp || node?.createdDate || '';
  return { who, when: formatWhen(raw) };
}

// A date from the API, in the way the rest of the app writes dates.
function formatWhen(raw) {
  if (raw == null || raw === '') return '';
  let d;
  if (raw instanceof Date) d = raw;
  else if (typeof raw === 'number') d = new Date(raw < 1e12 ? raw * 1000 : raw);
  else if (/^\d+$/.test(String(raw).trim())) { const n = Number(raw); d = new Date(n < 1e12 ? n * 1000 : n); }
  else d = new Date(raw);
  if (isNaN(d)) return '';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) + ', ' + hm(d);
}

// The folders and files the teacher has shared with the class.
// The tree itself is the shared one (see tree.js), the same as the School Documentation page.
function buildResourcesCard(L) {
  const holder = el('div', 'res-tree');
  holder.append(el('p', 'status', 'Loading resources…'));
  const card = lwCard('folder', 'Class resources', holder);
  card.classList.add('lw-res');
  getClassResources(activityIdOf(L.instanceId)).then(root => {
    const nodes = (root?.children ?? []).map(c => ({
      ...c,
      name: String(c?.name || '').replace(/^Class:\s*/i, '') || 'Resources',
    }));
    const t = buildFileTree({
      nodes,
      fileUrl: treeFileHref,
      fileMeta: node => {
        const up = resourceUploader(node);
        const who = up.who ? `Shared by ${up.who}` : '';
        return [who, up.when].filter(Boolean).join(' · ');
      },
      emptyText: 'No resources have been shared for this class.',
    });
    holder.replaceChildren(t.tree);
  }).catch(err => holder.replaceChildren(el('p', 'status', `Could not load the class resources (${err.message}).`)));
  return card;
}

const lessonDate = L => !L.start ? '' :
  L.start.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + hm(L.start);

function openLesson(item, fromEl) {
  closeLessonWindow?.();
  const root = fromEl.getRootNode();
  let dead = false, token = 0, current = String(item.id);
  let sorted = [];
  const rows = new Map();                                // instanceId -> row button

  const w = makeWindow(root, { name: 'lesson', from: fromEl, onClose: () => { dead = true; closeLessonWindow = null; } });
  closeLessonWindow = w.close;
  w.setTitle(item.subject || item.code || 'Lesson', item.code && item.subject ? item.code : '');
  // The class's banner image, shown in the top section of the window with the subject title.
  let bannerUrl = null;
  const applyBanner = () => {
    if (!bannerUrl) return;
    const hero = detail.querySelector('.lw-hero');
    if (!hero) return;
    const clean = bannerUrl.replace(/"/g, '%22');
    hero.classList.add('has-banner');
    hero.style.setProperty('--banner', `url("${clean}")`);
  };
  getActivityHeaderUrl(activityIdOf(item.id)).then(url => {
    if (dead || !url) return;
    bannerUrl = url;
    applyBanner();
  }).catch(() => {});
  const spine = [item.fg, item.bg].find(c => /^#[0-9a-f]{6}$/i.test(String(c)));             // the subject's own colour
  if (spine) w.win.style.setProperty('--spine', spine);

  const prevBtn = el('button', 'btn small');
  prevBtn.append(iconNode('left'), el('span', '', 'Prev'));
  const nextBtn = el('button', 'btn small');
  nextBtn.append(el('span', '', 'Next'), iconNode('right'));
  prevBtn.disabled = nextBtn.disabled = true;           // enabled once the class's lesson list arrives
  w.tools.append(prevBtn, nextBtn);

  const listPane = el('div', 'lw-list');
  listPane.append(el('p', 'status', 'Loading lessons…'));
  const detail = el('div', 'lw-detail');
  detail.append(el('p', 'status', 'Loading…'));
  w.body.append(listPane, detail);
  makeSplit(w.body, listPane, detail, 'lesson', { min: 170, max: 420, def: 230 });   // B3: draggable divider

  const showDetail = L => {
    w.setTitle(L.subject || item.subject || item.code || 'Lesson',
      [L.kind, L.code, L.state].filter(Boolean).join(' · '));
    detail.replaceChildren(buildLessonBody(L));
    applyBanner();
  };
  const indexOfCurrent = () => sorted.findIndex(x => String(x.instanceId) === current);
  const sync = () => {
    for (const [id, row] of rows) row.classList.toggle('current', id === current);
    const i = indexOfCurrent();
    prevBtn.disabled = !(i > 0);
    nextBtn.disabled = !(i >= 0 && i < sorted.length - 1);
    rows.get(current)?.scrollIntoView?.({ block: 'nearest' });
  };
  const go = L => {
    token++;
    current = String(L.instanceId);
    showDetail(L);
    sync();
    detail.scrollTop = 0;
  };
  prevBtn.onclick = () => { const i = indexOfCurrent(); if (i > 0) go(sorted[i - 1]); };
  nextBtn.onclick = () => { const i = indexOfCurrent(); if (i >= 0 && i < sorted.length - 1) go(sorted[i + 1]); };

  // both requests start together: the single lesson is quick, the class list is bigger
  const quick = getLesson(item.id).then(normaliseLesson);
  const all = getClassLessons(item.id).then(d => classInstances(d).map(normaliseLesson).filter(Boolean));
  all.catch(() => {});                                   // handled below; avoids an unhandled rejection

  const first = token;
  quick.then(L => {
    if (dead || token !== first) return;
    if (L) showDetail(L); else detail.replaceChildren(el('p', 'status', 'No details found for this lesson.'));
  }).catch(async err => {                                // fall back to the matching item from the class list
    try {
      const list = await all;
      const L = list.find(x => String(x.instanceId) === String(item.id));
      if (dead || token !== first) return;
      if (L) showDetail(L); else throw err;
    } catch (e) {
      if (dead || token !== first) return;
      console.error('[Compass Timetable]', err);
      detail.replaceChildren(el('p', 'status', `Could not load lesson details (${err.message}).`));
    }
  });

  all.then(list => {
    if (dead) return;
    sorted = list.slice().sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
    const plansBox = el('input');
    plansBox.type = 'checkbox';
    plansBox.checked = lessonUi.plansOnly;
    const plansLabel = el('label', 'row check');
    plansLabel.append(plansBox, el('span', '', 'Only with a plan'));
    const header = el('div', 'lesson-head');
    const count = el('span', 'chip', String(sorted.length));
    const heading = el('h4', 'lw-list-h', 'Lessons');
    heading.append(count);
    header.append(heading, plansLabel);
    const listEl = el('div', 'lesson-list');

    for (const L of sorted) {
      const row = el('button', 'lesson-row' + (L.state === 'Past' ? ' past' : '') + (L.cancelled ? ' cancelled' : ''));
      const planCell = el('span', 'lr-plan');
      if (L.plan) planCell.append(iconNode('reports'));
      row.append(
        el('span', 'lr-date', lessonDate(L)),
        el('span', 'lr-title', L.title || '—'),
        planCell
      );
      row.hidden = lessonUi.plansOnly && !L.plan;
      row.onclick = () => go(L);
      rows.set(String(L.instanceId), row);
      listEl.append(row);
    }
    plansBox.onchange = () => {
      lessonUi.plansOnly = plansBox.checked;
      for (const L of sorted) rows.get(String(L.instanceId)).hidden = lessonUi.plansOnly && !L.plan;
    };
    listPane.replaceChildren(header, sorted.length ? listEl : el('p', 'status', 'No lessons found.'));
    sync();
  }).catch(err => {
    if (dead) return;
    console.error('[Compass Timetable]', err);
    listPane.replaceChildren(el('p', 'status', `Could not load the class's lesson list (${err.message}).`));
  });
}
