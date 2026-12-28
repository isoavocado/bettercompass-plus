// Locations (rooms) with search. Expanding a room shows your own classes held there in the next two weeks.
const locationsUi = { q: '', archived: false };     // survives re-renders

function normaliseLocations(data) {
  return asList(data).filter(l => l && (l.id ?? l.locationId) != null).map(l => {
    const id = l.id ?? l.locationId;
    const name = l.longName || l.roomName || l.locationName || l.n || String(id);
    const building = l.building || l.buildingName || '';
    return {
      id,
      name,
      building,
      archived: !!l.archived,
      key: normKey(`${name} ${l.roomName ?? ''} ${l.locationName ?? ''} ${l.n ?? ''} ${building}`),
    };
  }).sort((a, b) =>
    a.building.localeCompare(b.building, undefined, { numeric: true }) ||
    a.name.localeCompare(b.name, undefined, { numeric: true }));
}

function renderRooms(container) {
  const ac = new AbortController();
  const SHOW = 150;
  let all = [], showAll = false;

  const search = el('input');
  search.type = 'text';
  search.placeholder = 'Search rooms, e.g. AC01…';
  search.setAttribute('aria-label', 'Search locations');
  search.value = locationsUi.q;
  for (const t of ['keydown', 'keyup', 'keypress']) search.addEventListener(t, e => e.stopPropagation());

  const archBox = el('input');
  archBox.type = 'checkbox';
  archBox.checked = locationsUi.archived;
  const archLabel = el('label', 'row check');
  archLabel.append(archBox, el('span', '', 'Include archived'));

  const bar = el('div', 'staff-bar');
  bar.append(search, archLabel);
  const count = el('p', 'status');
  const list = el('div', 'tasks-list');
  const more = el('button', 'btn', 'Show all');
  more.hidden = true;

  const page = el('div', 'staff-page');
  page.append(bar, count, list, more);
  container.append(page);
  const arr = makeArrangeable(list, { page: 'rooms' });

  async function fillClasses(box, loc) {
    box.replaceChildren(loadingIndicator('Checking your timetable…'));
    try {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const events = await getEvents(start, addDays(start, 13));
      if (ac.signal.aborted) return;
      const mine = events.map(normalise)
        .filter(i => !i.allDay && !i.hidden && i.roomIds.includes(loc.id))
        .sort((a, b) => a.start - b.start);
      box.replaceChildren(...(mine.length
        ? mine.map(i => el('div', 'room-class',
            `${i.start.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · ` +
            `${hm(i.start)} – ${hm(i.finish)} · ${i.subject}${i.period ? ` (${i.period})` : ''}`))
        : [el('p', 'status', 'None of your classes are in this room in the next two weeks.')]));
    } catch (err) {
      if (!ac.signal.aborted) box.replaceChildren(el('p', 'status', `Could not check your timetable (${err.message}).`));
    }
  }

  function buildRoom(loc) {
    const row = el('div', 'room' + (loc.archived ? ' archived' : ''));
    row.dataset.roomId = String(loc.id);
    const head = el('div', 'room-head');
    head.append(el('div', 'feed-title', loc.name), el('div', 'feed-meta', loc.archived ? 'Archived' : ''));
    row.append(head);
    let detail = null;
    head.onclick = () => {
      if (!detail) {
        detail = el('div', 'room-detail');
        row.append(detail);
        fillClasses(detail, loc);
      } else {
        slideToggle(detail, detail.hidden);
      }
    };
    return row;
  }

  function redraw() {
    const tokens = normKey(locationsUi.q).split(/\s+/).filter(Boolean);
    const hits = all.filter(l => (locationsUi.archived || !l.archived) && tokens.every(t => l.key.includes(t)));
    const shown = showAll ? hits : hits.slice(0, SHOW);

    const groups = new Map();
    for (const l of shown) {
      const key = l.building || 'Rooms';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(l);
    }
    const nodes = [];
    for (const [name, locs] of groups) {
      const sec = el('section', 'task-group glass');
      sec.dataset.id = name;
      const grid = el('div', 'room-grid');
      grid.append(...locs.map(buildRoom));
      sec.append(el('h3', 'task-group-title', name), grid);
      nodes.push(sec);
    }
    list.replaceChildren(...nodes);
    arr.refresh();

    count.textContent = hits.length
      ? `${hits.length} location${hits.length === 1 ? '' : 's'}${hits.length > shown.length ? ` (showing ${shown.length})` : ''}. Click a room to see your classes there.`
      : 'No locations match.';
    more.hidden = hits.length <= shown.length;
    more.textContent = `Show all ${hits.length}`;
  }

  let t;
  search.oninput = () => { locationsUi.q = search.value; showAll = false; clearTimeout(t); t = setTimeout(redraw, 60); };
  archBox.onchange = () => { locationsUi.archived = archBox.checked; showAll = false; redraw(); };
  more.onclick = () => { showAll = true; redraw(); };

  count.replaceChildren(loadingIndicator('Loading…'));
  (async () => {
    try {
      const data = await getLocations();
      if (ac.signal.aborted) return;
      all = normaliseLocations(data);
      redraw();
      search.focus();
    } catch (err) {
      if (ac.signal.aborted) return;
      console.error('[Complus]', err);
      count.textContent = `Could not load locations (${err.message}).`;
    }
  })();

  return () => { ac.abort(); clearTimeout(t); };
}
