// User customisation: subject nicknames + colours, teacher nicknames. Stored in browser.storage.local.
// Teachers are keyed by import code (e.g. "ABC") when known, else by "u:<Compass user id>".
// custom.teacherIds maps user id -> code (learned from the timetable) so the news feed can reuse the same nicknames.
const custom = { subjects: {}, teachers: {}, teacherIds: {}, onChange: null };
let closeMenu = null;

function applyCustom(saved) {
  // Stored/imported maps are local data, but keep them to plain objects so a
  // special key such as "__proto__" can never become an inherited property.
  const plainMap = v => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype'))
    : {};
  custom.subjects = plainMap(saved?.subjects);
  custom.teachers = plainMap(saved?.teachers);
}

async function loadCustom() {
  const { custom: saved, teacherIds } = await browser.storage.local.get(['custom', 'teacherIds']);
  applyCustom(saved);
  custom.teacherIds = teacherIds ?? {};
}

const saveCustom = () =>
  browser.storage.local.set({ custom: { subjects: custom.subjects, teachers: custom.teachers } });

// merge a patch into map[key]; empty values are removed, empty entries deleted
function put(map, key, patch) {
  if (key === '__proto__' || key === 'constructor' || key === 'prototype') return;
  const next = { ...(map[key] ?? {}), ...patch };
  for (const k of Object.keys(next)) if (!next[k]) delete next[k];
  if (Object.keys(next).length) map[key] = next; else delete map[key];
}

// any CSS colour -> #rrggbb (what <input type=color> needs)
function toHex(c) {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.fillStyle = '#888888';
  ctx.fillStyle = c;
  return ctx.fillStyle;
}

// ---- teacher nicknames (shared by timetable + news feed) ----
let teacherIdsTimer;
function noteTeacher(userId, code) {
  if (userId == null || !code || custom.teacherIds[userId] === code) return;
  custom.teacherIds[userId] = code;
  clearTimeout(teacherIdsTimer);
  teacherIdsTimer = setTimeout(() => browser.storage.local.set({ teacherIds: custom.teacherIds }), 500);
}

function getTeacherNick(userId, code) {
  const c = code || (userId != null ? custom.teacherIds[userId] : '');
  return (c && custom.teachers[c]?.nick) || (userId != null && custom.teachers['u:' + userId]?.nick) || '';
}

function setTeacherNick(userId, code, nick) {
  const c = code || (userId != null ? custom.teacherIds[userId] : '');
  const key = c || (userId != null ? 'u:' + userId : null);
  if (!key) return;
  put(custom.teachers, key, { nick });
  if (userId != null && key !== 'u:' + userId) delete custom.teachers['u:' + userId];   // consolidate
}

function clearTeacherNick(userId, code) {
  const c = code || (userId != null ? custom.teacherIds[userId] : '');
  if (c) delete custom.teachers[c];
  if (userId != null) delete custom.teachers['u:' + userId];
}

// ---- shared menu plumbing ----
function showMenu(root, menu, ev, focusEl) {
  closeMenu?.();
  // keep Compass's key handlers away from our inputs
  for (const t of ['keydown', 'keyup', 'keypress']) menu.addEventListener(t, e => e.stopPropagation());
  const away = e => { if (!e.composedPath().includes(menu)) closeMenu?.(); };
  const esc = e => { if (e.key === 'Escape') closeMenu?.(); };
  closeMenu = () => {
    menu.remove();
    document.removeEventListener('pointerdown', away, true);
    document.removeEventListener('keydown', esc, true);
    closeMenu = null;
  };
  document.addEventListener('pointerdown', away, true);
  document.addEventListener('keydown', esc, true);

  root.append(menu);
  const z = settings.appearance.scale / 100;
  if (z !== 1) { menu.style.transformOrigin = '0 0'; menu.style.transform = `scale(${z})`; }
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(ev.clientX, innerWidth - r.width - 8)) + 'px';
  menu.style.top  = Math.max(8, Math.min(ev.clientY, innerHeight - r.height - 8)) + 'px';
  focusEl?.focus();
}

async function commitCustom() {
  await saveCustom();
  custom.onChange?.();
  closeMenu?.();
}

const menuField = (label, input) => {
  const l = el('label', 'row');
  l.append(el('span', '', label), input);
  return l;
};
const menuText = (value, placeholder) => {
  const t = el('input');
  t.type = 'text'; t.value = value; t.placeholder = placeholder;
  return t;
};

// ---- timetable card menu: subject nickname, teacher nickname, colours ----
function openMenu(ev, i) {
  ev.preventDefault();
  ev.stopPropagation();
  const root = ev.currentTarget.getRootNode();

  const colour = value => {
    const c = el('input');
    c.type = 'color'; c.value = toHex(value ?? '#888888');
    return c;
  };

  const subj  = menuText(custom.subjects[i.subjectKey]?.nick ?? '', i.origSubject);
  const teach = menuText(getTeacherNick(i.teacherId, i.teacherKey), i.teacherKey);
  const bg = colour(i.bg), fg = colour(i.fg);
  let bgTouched = false, fgTouched = false;
  bg.addEventListener('input', () => bgTouched = true);
  fg.addEventListener('input', () => fgTouched = true);

  const save = el('button', 'btn primary', 'Save');
  const reset = el('button', 'btn', 'Reset');
  const cancel = el('button', 'btn', 'Cancel');

  const colours = el('div', 'colours');
  colours.append(menuField('Card colour', bg), menuField('Accent colour', fg));
  const actions = el('div', 'actions');
  actions.append(reset, cancel, save);

  const menu = el('div', 'menu');
  menu.append(
    el('h4', '', i.origSubject),
    el('p', 'hint', 'Applies to every class of this subject'),
    menuField('Subject nickname', subj)
  );
  if (i.teacherKey) menu.append(menuField(`Teacher nickname (${i.teacherKey})`, teach));
  const hideBox = el('input');
  hideBox.type = 'checkbox';
  hideBox.checked = !!custom.subjects[i.subjectKey]?.hide;
  const hideRow = el('label', 'row check');
  hideRow.append(hideBox, el('span', '', 'Hide this subject (undo in Settings)'));
  menu.append(colours, hideRow, actions);

  save.onclick = () => {
    put(custom.subjects, i.subjectKey, {
      nick: subj.value.trim(),
      hide: hideBox.checked,
      ...(bgTouched && { bg: bg.value }),
      ...(fgTouched && { fg: fg.value }),
    });
    if (i.teacherKey) setTeacherNick(i.teacherId, i.teacherKey, teach.value.trim());
    commitCustom();
  };
  reset.onclick = () => {
    delete custom.subjects[i.subjectKey];
    clearTeacherNick(i.teacherId, i.teacherKey);
    commitCustom();
  };
  cancel.onclick = () => closeMenu?.();

  showMenu(root, menu, ev, subj);
}

// ---- small menu for a teacher shown elsewhere (news feed author) ----
function openNickMenu(ev, { userId, name }) {
  ev.preventDefault();
  ev.stopPropagation();
  const root = ev.currentTarget.getRootNode();

  const nick = menuText(getTeacherNick(userId, null), name);
  const save = el('button', 'btn primary', 'Save');
  const reset = el('button', 'btn', 'Reset');
  const cancel = el('button', 'btn', 'Cancel');
  const actions = el('div', 'actions');
  actions.append(reset, cancel, save);

  const menu = el('div', 'menu');
  menu.append(
    el('h4', '', name),
    el('p', 'hint', 'Nickname is used everywhere this teacher appears'),
    menuField('Nickname', nick),
    actions
  );

  save.onclick = () => { setTeacherNick(userId, null, nick.value.trim()); commitCustom(); };
  reset.onclick = () => { clearTeacherNick(userId, null); commitCustom(); };
  cancel.onclick = () => closeMenu?.();
  nick.addEventListener('keydown', e => { if (e.key === 'Enter') save.click(); });

  showMenu(root, menu, ev, nick);
}
