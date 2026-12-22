// Staff directory with search. Only name, code, extension and photo are shown; contact details are ignored.
const staffUi = { q: '', former: false, sortBy: 'last', groupByName: false };     // survives re-renders

const normKey = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// `pv` (on each person in GetAllStaff) is the end of their signed photo address: "<id>_<stamp>?requestguid=...&verify=<expiry>-<signature>".
// It goes on after /download/secure/cdn/full/ exactly as it is (it already contains its own query string, so it must not be
// URL-encoded). Some people have no pv, or the grey placeholder. Anything that doesn't look like that is ignored.
const PV_OK = /^[\w.-]+(?:\?[\w=&%.+-]*)?$/;
function staffPvUrl(userId, pv) {
  if (typeof pv !== 'string' || !pv || /nopic/i.test(pv) || !PV_OK.test(pv)) return '';
  const url = `/download/secure/cdn/full/${pv}`;
  notePhoto(userId, url);                                     // keeps it for the lesson window, news and the other avatars
  return url;
}

function normaliseStaff(data) {
  const list = Array.isArray(data) ? data
    : Array.isArray(data?.data) ? data.data
    : Object.values(data ?? {}).filter(x => x && typeof x === 'object');
  const now = Date.now();
  return list.filter(s => s && s.id != null).map(s => {
    const first = s.namePrefFirst || s.fn || s.firstName || '';
    const last = s.ln || s.lastName || '';
    const code = s.ii || s.displayCode || s.importIdentifier || '';
    const finish = parseDate(s.finish);
    noteTeacher(s.id, code);                               // timetable teacher code <-> user id, for shared nicknames
    return {
      id: s.id,
      name: (first + ' ' + last).trim() || s.n || s.displayName || code,
      first, last, code,
      ext: s.phoneExtension || '',
      photo: photoFor(s.id) || staffPvUrl(s.id, s.pv),
      former: !!(finish && finish.getTime() < now),
      key: normKey(`${first} ${last} ${s.fn ?? ''} ${s.displayName ?? ''} ${code}`),
    };
  }).sort(staffUi.sortBy === 'first'
    ? (a, b) => a.first.localeCompare(b.first) || a.last.localeCompare(b.last)
    : (a, b) => a.last.localeCompare(b.last) || a.first.localeCompare(b.first));
}

// ---- signed photo links ----
// Compass only serves photos through signed, expiring links (/download/secure/cdn/...?requestguid=...&verify=<expiry>-<signature>),
// and hands them out with lessons and news posts. Every one we see is kept (memory + storage) so the staff list can use it.
const photoUrls = new Map();                                 // user id -> { url, exp }
const SAFE_PHOTO = /^\/download\/secure\/cdn\//;
const photoExpiry = url => { const m = /verify=(\d+)-/.exec(url); return m ? Number(m[1]) * 1000 : Date.now() + 3600e3; };
let photoSaveTimer = 0;
function savePhotos() {
  clearTimeout(photoSaveTimer);
  photoSaveTimer = setTimeout(() => {
    const out = {};
    for (const [id, p] of photoUrls) if (p.exp > Date.now()) out[id] = [p.url, p.exp];
    Promise.resolve(browser.storage.local.set({ photoUrls: out })).catch(() => {});
  }, 1000);
}
function notePhoto(userId, url) {
  if (userId == null || typeof url !== 'string' || !SAFE_PHOTO.test(url) || /nopic/i.test(url)) return;
  const exp = photoExpiry(url), cur = photoUrls.get(String(userId));
  if (cur && cur.exp >= exp) return;
  photoUrls.set(String(userId), { url, exp });
  savePhotos();
}
const photoFor = userId => { const p = photoUrls.get(String(userId)); return p && p.exp > Date.now() + 60e3 ? p.url : ''; };
async function loadPhotos() {
  const { photoUrls: saved } = await browser.storage.local.get('photoUrls');
  if (saved && typeof saved === 'object') for (const [id, v] of Object.entries(saved)) {
    if (Array.isArray(v) && typeof v[0] === 'string' && SAFE_PHOTO.test(v[0]) && Number(v[1]) > Date.now() + 60e3) photoUrls.set(id, { url: v[0], exp: Number(v[1]) });
  }
}

// Teachers on your timetable and authors of your news posts are the people Compass will give signed links for.
let harvestedAt = 0, harvesting = null;
function harvestPhotos() {
  if (harvesting) return harvesting;
  if (Date.now() - harvestedAt < 10 * 60e3) return Promise.resolve(false);
  harvesting = (async () => {
    const before = [...photoUrls.values()].map(p => p.url).join('|');
    try { normaliseFeed(await getFeed(false)); } catch { /* optional */ }
    try {
      const events = await getWeekEvents(startWeek());
      const seen = new Set(), picks = [];
      for (const e of events) {
        if (e.allDay || e.activityTypeName !== 'StandardClass' || seen.has(e.activityId)) continue;
        seen.add(e.activityId); picks.push(e.instanceId);
      }
      let i = 0;
      await Promise.all(Array.from({ length: 4 }, async () => {
        while (i < picks.length && i < 40) { try { normaliseLesson(await getLesson(picks[i++])); } catch { /* skip */ } }
      }));
    } catch { /* optional */ }
    harvestedAt = Date.now();
    harvesting = null;
    return [...photoUrls.values()].map(p => p.url).join('|') !== before;
  })();
  return harvesting;
}

// ---- details for one user id (name, code, form group, house, email, photo) ----
// Only the practical fields are kept. Birthday, age and gender come back from Compass too, but nothing here needs them.
function normaliseUserDetails(raw, id) {
  if (!raw || typeof raw !== 'object') return null;
  const first = raw.userPreferredName || raw.userFirstName || '', last = raw.userPreferredLastName || raw.userLastName || '';
  const year = Number(raw.userYearLevelId);
  let photo = typeof raw.userPhotoPath === 'string' ? raw.userPhotoPath : '';
  if (photo.startsWith(location.origin)) photo = photo.slice(location.origin.length);
  if (/nopic/i.test(photo)) photo = '';                      // Compass's grey placeholder: show initials instead
  const u = {
    id, name: raw.userFullName || `${raw.userFirstName ?? ''} ${raw.userLastName ?? ''}`.trim() || `${first} ${last}`.trim(),
    preferred: `${first} ${last}`.trim(), code: raw.userDisplayCode || '', email: raw.userEmail || '',
    formGroup: raw.userFormGroup || '', house: raw.userHouse || '', houseColour: houseColourOf(raw),
    yearLevel: Number.isInteger(year) && year >= 0 && year <= 14 ? String(year) : '',
    photo,
  };
  notePhoto(id, u.photo);                                      // the signed link also feeds every other avatar
  return u;
}

// The house colour, if Compass sends one with the details; otherwise a stable colour
// derived from the house name, so the same house always gets the same colour.
function houseColourOf(raw) {
  for (const k of ['userHouseColour', 'userHouseColor', 'houseColour', 'houseColor', 'userHouseBackgroundColour', 'userHouseBackgroundColor'])
    if (typeof raw?.[k] === 'string' && raw[k]) return raw[k];
  return '';
}
function houseColourFor(name) {
  if (!name) return 'var(--accent)';
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h} 62% 46%)`;
}

// Lookups run three at a time. If Compass keeps refusing (it may not share other people's details with every account),
// stop asking after a few failures instead of hammering it.
const lookup = { active: 0, queue: [], fails: 0, ok: 0, off: false, reason: '', onOff: null };
function lookupDetails(userId) {
  return new Promise(resolve => { lookup.queue.push({ userId, resolve }); pumpLookups(); });
}
function pumpLookups() {
  while (!lookup.off && lookup.active < 3 && lookup.queue.length) {
    const job = lookup.queue.shift();
    lookup.active++;
    getUserDetails(job.userId)
      .then(raw => { lookup.ok++; lookup.fails = 0; job.resolve(normaliseUserDetails(raw, job.userId)); })
      .catch(err => {
        lookup.fails++;
        job.resolve(null);
        if (lookup.fails >= 4 && !lookup.ok) {
          lookup.off = true; lookup.reason = err.message;
          for (const j of lookup.queue.splice(0)) j.resolve(null);
          lookup.onOff?.();
        }
      })
      .finally(() => { lookup.active--; pumpLookups(); });
  }
}

function buildUserCard(u, { compact = false } = {}) {
  const card = el('section', compact ? 'staff-detail' : 'card user-card');
  const url = photoFor(u.id) || u.photo;
  if (url) {
    const img = el('img', 'user-photo');
    img.alt = ''; img.src = url;
    img.onerror = () => img.remove();
    card.append(img);
  }
  const body = el('div');
  body.append(el('div', 'feed-title', u.preferred || u.name));
  if (u.name && u.preferred && u.name !== u.preferred) body.append(el('div', 'feed-meta', u.name));
  const dl = el('dl', 'user-fields');
  for (const [k, v] of [['User ID', u.id], ['Code', u.code], ['Year level', u.yearLevel], ['Form group', u.formGroup], ['House', u.house], ['Email', u.email]]) {
    if (v === '' || v == null) continue;
    dl.append(el('dt', '', k), el('dd', '', String(v)));
  }
  body.append(dl);
  card.append(body);
  return card;
}

// Initials first. The photo starts loading when the row scrolls into view (our own IntersectionObserver,
// not loading="lazy"), and swaps in on success. If it fails, the status/content-type go to the console.
const photoObserver = typeof IntersectionObserver === 'function'
  ? new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        photoObserver.unobserve(e.target);
        e.target._loadPhoto?.();
      }
    }, { rootMargin: '150px' })
  : null;

async function explainPhotoFailure(url) {
  try {
    const r = await netFetch('Photo', url, { credentials: 'same-origin' }, { file: true, noBody: true });
    console.warn('[Compass Timetable] staff photo did not display:', url, `HTTP ${r.status}`, r.headers.get('content-type'));
  } catch (err) {
    console.warn('[Compass Timetable] staff photo request failed:', url, err.message);
  }
}

const barePhotos = { ok: 0, fails: 0 };                      // the unsigned path: stop trying once it clearly doesn't work
function lazyAvatar(initials, photo, userId, name = '') {
  const box = el('div', 'avatar lazy');
  box.dataset.name = String(name);
  box.append(el('span', 'ini', initials));
  let started = false;
  const show = url => {
    const img = document.createElement('img');
    img.alt = '';
    img.onload = () => { box.classList.add('has-photo'); box._photoUrl = url; makeZoomable(box, url); box.dispatchEvent(new Event('photo')); };   // until then the initials stay
    img.onerror = () => explainPhotoFailure(url);
    img.src = url;
    box.append(img);
  };
  const signed = photo && /verify=/.test(photo);
  box._loadPhoto = () => {
    if (started) return;
    started = true;
    if (signed) { show(photo); return; }
    if (userId != null && !lookup.off) {                      // ask Compass for this person's details, which include a signed photo link
      lookupDetails(userId).then(u => {
        const url = u?.photo || photoFor(userId);
        if (url) show(url);
        else if (photo && !(barePhotos.fails >= 4 && !barePhotos.ok)) bareTry();
      }).catch(() => {
        // The lookup can fail (Compass does not share every account's details).
        // Fall back to the signed link we already have, or the plain address,
        // rather than giving up and leaving the initials there for good.
        const url = photoFor(userId);
        if (url) show(url);
        else if (photo && !(barePhotos.fails >= 4 && !barePhotos.ok)) bareTry();
      });
      return;
    }
    if (photo) bareTry();
  };
  function bareTry() {                                       // last resort: the unsigned path (Compass usually refuses it)
    if (barePhotos.fails >= 4 && !barePhotos.ok) return;
    const img = document.createElement('img');
    img.alt = '';
    img.onload = () => { barePhotos.ok++; box.classList.add('has-photo'); box._photoUrl = photo; makeZoomable(box, photo); box.dispatchEvent(new Event('photo')); };
    img.onerror = () => { barePhotos.fails++; explainPhotoFailure(photo); };
    img.src = photo;
    box.append(img);
  }
  if (!photo && userId == null) return box;
  if (photoObserver) photoObserver.observe(box); else box._loadPhoto();
  return box;
}

// Photo path for a teacher seen on the timetable (matched by user id or import code), from the staff list.
let staffIndex = null;
function staffPhotoFor(id, code) {
  const signed = photoFor(id);
  if (signed) return Promise.resolve(signed);
  staffIndex ??= getStaff().then(normaliseStaff).catch(() => { staffIndex = null; return []; });
  return staffIndex.then(list =>
    (list.find(s => (id != null && s.id === id) || (code && s.code === code)) ?? {}).photo || '');
}

function renderStaff(container) {
  const ac = new AbortController();
  const SHOW = 100;
  let all = [], showAll = false;

  const search = el('input');
  search.type = 'text';
  search.placeholder = 'Search staff by name or code…';
  search.setAttribute('aria-label', 'Search staff');
  search.value = staffUi.q;
  for (const t of ['keydown', 'keyup', 'keypress']) search.addEventListener(t, e => e.stopPropagation());

  const formerBox = el('input');
  formerBox.type = 'checkbox';
  formerBox.checked = staffUi.former;
  const formerLabel = el('label', 'row check');
  formerLabel.append(formerBox, el('span', '', 'Include former staff'));

  // every listed person's photo (the ones Compass shares) in one .zip
  const dlAll = el('button', 'btn small', 'Download photos');
  dlAll.title = 'Download the photos of everyone listed here as one zip file';
  dlAll.onclick = async () => {
    const tokens = normKey(staffUi.q).split(/\s+/).filter(Boolean);
    const people = all.filter(s => (staffUi.former || !s.former) && matches(s, tokens))
      .map(s => ({ name: getTeacherNick(s.id, s.code) || s.name, url: photoFor(s.id) || s.photo }))
      .filter(p => p.url && /verify=/.test(p.url));                      // the signed links; the bare path is refused by Compass
    if (!people.length) { count.textContent = 'None of the people listed have a photo that Compass shares.'; return; }
    dlAll.disabled = true;
    try {
      const r = await downloadPhotosZip(people, (done, total) => { count.textContent = `Downloading photos… ${done} of ${total}`; });
      count.textContent = `Saved ${r.saved} photo${r.saved === 1 ? '' : 's'} to staff-photos.zip${r.failed ? ` (${r.failed} could not be downloaded)` : ''}.`;
    } catch (err) { count.textContent = `Couldn't download the photos (${err.message}).`; }
    dlAll.disabled = false;
  };

  const bar = el('div', 'staff-bar');
  const sortSel = el('select');
  sortSel.setAttribute('aria-label', 'Sort staff');
  sortSel.append(
    Object.assign(document.createElement('option'), { value: 'last', textContent: 'Sort by last name' }),
    Object.assign(document.createElement('option'), { value: 'first', textContent: 'Sort by first name' })
  );
  sortSel.value = staffUi.sortBy;
  sortSel.onchange = () => { staffUi.sortBy = sortSel.value; redraw(); };
  const groupBox = el('input'); groupBox.type = 'checkbox'; groupBox.checked = staffUi.groupByName;
  const groupLabel = el('label', 'row check'); groupLabel.append(groupBox, el('span', '', 'Group by name'));
  groupBox.onchange = () => { staffUi.groupByName = groupBox.checked; redraw(); };
  bar.append(sortSel, groupLabel, search, formerLabel, dlAll);

  // look up anyone by user id (no need for Compass's own search)
  const idBox = el('input');
  idBox.type = 'text'; idBox.inputMode = 'numeric'; idBox.placeholder = 'Look up a user ID…';
  idBox.setAttribute('aria-label', 'Look up a user ID');
  for (const t of ['keydown', 'keyup', 'keypress']) idBox.addEventListener(t, e => e.stopPropagation());
  const idBtn = el('button', 'btn small', 'Look up');
  const lookupBar = el('div', 'staff-bar');
  lookupBar.append(idBox, idBtn);
  const result = el('div', 'user-result');
  async function doLookup() {
    const id = Number(idBox.value.trim());
    if (!Number.isInteger(id) || id <= 0) { result.replaceChildren(el('p', 'status error', 'Enter a numeric user ID, for example 12345.')); return; }
    result.replaceChildren(el('p', 'status', 'Looking up…'));
    try {
      const u = normaliseUserDetails(await getUserDetails(id), id);
      if (!u || !u.name) throw new Error('Compass returned no details for that ID');
      if (ac.signal.aborted) return;
      result.replaceChildren(buildUserCard(u));
    } catch (err) {
      if (!ac.signal.aborted) result.replaceChildren(el('p', 'status error', `Couldn't look up ${id}: ${err.message}. Compass may only share details for some people.`));
    }
  }
  idBtn.onclick = doLookup;
  idBox.onkeydown = e => { if (e.key === 'Enter') doLookup(); };
  const count = el('p', 'status');
  const list = el('div', 'staff-list');
  const more = el('button', 'btn', 'Show all');
  more.hidden = true;

  const page = el('div', 'staff-page');
  const photoNote = el('p', 'set-desc', 'Photos and details come from Compass, loaded as each person scrolls into view.');
  const syncNote = () => {
    photoNote.textContent = lookup.off
      ? `Compass wouldn't return other people's details (${lookup.reason}), so photos show only for your own teachers and news authors.`
      : 'Photos and details come from Compass, loaded as each person scrolls into view.';
  };
  lookup.onOff = syncNote;
  page.append(bar, lookupBar, result, count, list, more, photoNote);
  container.append(page);

  function matches(s, tokens) {
    if (!tokens.length) return true;
    const hay = s.key + ' ' + normKey(getTeacherNick(s.id, s.code));    // nicknames are searchable too
    return tokens.every(t => hay.includes(t));
  }

  function buildRow(s) {
    const nick = getTeacherNick(s.id, s.code);
    const row = el('div', 'staff-row' + (s.former ? ' former' : ''));
    row.dataset.staffId = String(s.id);
    const initials = ((s.first[0] ?? '') + (s.last[0] ?? '')).toUpperCase() || '?';
    const who = el('div', 'staff-who');
    who.append(el('div', 'feed-title', nick || s.name));
    const sub = [nick ? s.name : '', s.code, s.ext ? `ext. ${s.ext}` : '', s.former ? 'former' : '']
      .filter(Boolean).join(' · ');
    if (sub) who.append(el('div', 'feed-meta', sub));
    const edit = el('button', 'btn small');
    edit.append(iconNode('pencil'));
    edit.title = 'Set a nickname';
    edit.setAttribute('aria-label', `Set a nickname for ${nick || s.name}`);
    edit.onclick = ev => openNickMenu(ev, { userId: s.id, name: s.name });
    row.addEventListener('contextmenu', ev => openNickMenu(ev, { userId: s.id, name: s.name }));
    const info = el('button', 'btn small');
    info.append(iconNode('info'));
    info.title = 'Show details';
    info.setAttribute('aria-label', `Show details for ${nick || s.name}`);
    info.onclick = async () => {
      const open = [...row.children].find(c => c.classList.contains('staff-detail'));
      if (open) { open.remove(); row.classList.remove('open'); return; }
      row.classList.add('open');
      const holder = el('div', 'staff-detail');
      holder.append(el('p', 'status', 'Loading…'));
      row.append(holder);
      try {
        const u = normaliseUserDetails(await getUserDetails(s.id), s.id);
        holder.replaceWith(u ? buildUserCard(u, { compact: true }) : el('p', 'status staff-detail', 'Compass returned no details.'));
      } catch (err) {
        holder.replaceChildren(el('p', 'status error', `Couldn't load details: ${err.message}.`));
      }
    };
    const av = lazyAvatar(initials, photoFor(s.id) || s.photo, s.id, nick || s.name);
    const save = el('button', 'btn small');                   // appears once the photo has loaded
    save.append(iconNode('download'));
    save.title = 'Download this photo';
    save.setAttribute('aria-label', `Download photo of ${nick || s.name}`);
    save.hidden = true;
    save.onclick = async ev => {
      ev.stopPropagation();
      save.disabled = true; save.textContent = '…';
      try { await downloadPhoto(av._photoUrl, nick || s.name); save.replaceChildren(iconNode('check')); }
      catch (err) { save.textContent = '!'; save.title = `Couldn't download (${err.message})`; }
      setTimeout(() => { save.replaceChildren(iconNode('download')); save.title = 'Download this photo'; save.disabled = false; }, 1800);
    };
    av.addEventListener('photo', () => { save.hidden = false; });
    row.append(av, who, save, info, edit);
    return row;
  }

  function redraw() {
    const tokens = normKey(staffUi.q).split(/\s+/).filter(Boolean);
    const hits = all.filter(s => (staffUi.former || !s.former) && matches(s, tokens));
    const shown = showAll ? hits : hits.slice(0, SHOW);
    list.replaceChildren();
    if (staffUi.groupByName) {
      const groups = new Map();
      for (const s of shown) {
        const letter = (s.last[0] ?? '#').toUpperCase();
        if (!groups.has(letter)) groups.set(letter, []);
        groups.get(letter).push(s);
      }
      for (const [letter, people] of [...groups.entries()].sort()) {
        const h = el('h3', 'group-label', letter);
        list.append(h, ...people.map(buildRow));
      }
    } else {
      list.replaceChildren(...shown.map(buildRow));
    }
    count.textContent = hits.length
      ? `${hits.length} staff${hits.length > shown.length ? ` (showing ${shown.length})` : ''}. Right-click anyone to set a nickname.`
      : 'No staff match.';
    more.hidden = hits.length <= shown.length;
    more.textContent = `Show all ${hits.length}`;
    syncNote();
  }

  let t;
  search.oninput = () => { staffUi.q = search.value; showAll = false; clearTimeout(t); t = setTimeout(redraw, 60); };
  formerBox.onchange = () => { staffUi.former = formerBox.checked; showAll = false; redraw(); };
  more.onclick = () => { showAll = true; redraw(); };

  count.textContent = 'Loading…';
  (async () => {
    try {
      const data = await getStaff();
      if (ac.signal.aborted) return;
      all = normaliseStaff(data);
      redraw();
      search.focus();
      harvestPhotos().then(changed => { if (changed && !ac.signal.aborted) { all = normaliseStaff(data); redraw(); } });
    } catch (err) {
      if (ac.signal.aborted) return;
      console.error('[Compass Timetable]', err);
      count.textContent = `Could not load staff (${err.message}).`;
    }
  })();

  return () => { ac.abort(); clearTimeout(t); lookup.onOff = null; };
}
