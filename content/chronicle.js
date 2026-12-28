// The Chronicle: the school's record of commendations, detentions and other
// entries about you.
//
// It used to be built out of the news feed's own parts, so every entry inherited
// the news item's layout: an avatar, a title bar, a body that was clipped and
// then opened in place. On its own, in a narrow column, that read as a wall of
// near-identical cards.
//
// It is a timeline now. Each entry is a row on a rail, marked with a dot in the
// rating's colour, with the date, the author and the category on one line under
// the title and the points on the other side of it.
//
// A Compass service answers with one group per entry; each group holds the
// entry itself, with the text in `inputFields` ("Overview" and "Details").

let chronicleFocusId = null;     // entry picked from global search

// 1 is good (green), 3 is bad (red), 2 is in between (amber). Anything else is grey.
const CHRONICLE_TONES = { 1: 'tone-ok', 2: 'tone-warn', 3: 'tone-bad' };

function chronicleTone(rating) {
  return CHRONICLE_TONES[Number(rating)] ?? 'tone-none';
}

function normaliseChronicle(data) {
  const groups = Array.isArray(data) ? data : (data?.data ?? []);
  const out = [];
  for (const group of groups) {
    const entries = Array.isArray(group?.chronicleEntries) ? group.chronicleEntries : [];
    for (const entry of entries) {
      if (!entry) continue;
      const fields = (entry.inputFields ?? []).filter(f => f && String(f.value ?? '').trim());
      const named = re => fields.find(f => re.test(String(f.name ?? '')))?.value ?? '';
      const overview = named(/overview/i) || fields[0]?.value || '';
      const details = named(/detail/i) || fields.slice(1).map(f => f.value).join('\n\n');
      const body = [overview, details].filter(Boolean).join('\n\n');
      out.push({
        id: entry.id ?? entry.entryId ?? null,
        title: entry.name || entry.templateName || entry.categoryName || 'Chronicle entry',
        text: htmlToText(body),
        author: entry.userNameCreated || entry.creatorName || '',
        creatorId: entry.userIdCreator ?? null,
        creatorCode: entry.creatorImportIdentifier || entry.creatorCode || '',
        overridden: true,                              // the school's name, not a teacher's: no nickname menu
        date: parseDate(entry.occurredTimestamp || entry.createdTimestamp),
        rating: Number(entry.rating) || 0,
        points: Number(entry.points) || 0,
        category: entry.categoryName || '',
        raw: entry,
      });
    }
  }
  return out;
}

// "2 points", "1 point", "-1 point": the sign is kept, because a negative number
// of points is the point of some of these entries.
function chroniclePoints(points) {
  const n = Number(points) || 0;
  if (!n) return '';
  const sign = n > 0 ? '+' : '−';
  return `${sign}${Math.abs(n)} point${Math.abs(n) === 1 ? '' : 's'}`;
}

// One entry on the timeline: a dot on the rail, then the entry itself.
function buildChronicleEntry(item, { expanded = false, onToggle = null } = {}) {
  const entry = el('article', `chron-entry ${chronicleTone(item.rating)}`);

  const dot = el('span', 'chron-dot');
  dot.setAttribute('aria-hidden', 'true');
  dot.textContent = item.points > 0 ? '+' + item.points : (item.points < 0 ? String(item.points) : '');
  entry.append(dot);

  const main = el('div', 'chron-main');

  // the heading: the title, the points, the chevron that opens the entry, and
  // under it the date, the author and the category. It is all one button, so
  // the whole heading opens the entry.
  const top = el('button', 'chron-top');
  top.type = 'button';
  top.setAttribute('aria-expanded', expanded ? 'true' : 'false');
  const titleRow = el('span', 'chron-title-row');
  titleRow.append(el('span', 'chron-title', item.title));
  const points = chroniclePoints(item.points);
  if (points) titleRow.append(el('span', 'chron-points', points));
  top.append(titleRow);

  const chev = el('span', 'chron-chev');
  chev.setAttribute('aria-hidden', 'true');
  chev.append(iconNode('down'));
  top.append(chev);

  // when it happened, who did it, and under what name
  const meta = el('span', 'chron-meta');
  const when = fmtDate(item.date);
  if (when) meta.append(el('span', 'chron-when', when));
  if (item.author) meta.append(el('span', 'chron-author', item.author));
  if (item.category) meta.append(el('span', 'chron-cat', item.category));
  if (meta.childNodes.length) top.append(meta);
  main.append(top);

  const body = el('div', 'chron-body');
  body.textContent = item.text || '(no details)';
  main.append(body);

  // the whole heading opens the entry, in place: the timeline keeps its shape
  const setOpen = open => {
    top.setAttribute('aria-expanded', open ? 'true' : 'false');
    entry.classList.toggle('open', open);
    onToggle?.(open, item);
  };
  top.onclick = e => {
    if (e.target.closest('a')) return;
    animateHeight(body, () => setOpen(!entry.classList.contains('open')));
  };

  // a long entry is clipped until it is opened
  if (!expanded) {
    requestAnimationFrame(() => {
      if (body.scrollHeight > body.clientHeight + 4) body.classList.add('clamped');
    });
  } else {
    entry.classList.add('open');
  }
  entry.append(main);
  return entry;
}

// The panel: a list of entries, each of which opens where it sits, the same
// way a news item does. New entries are added to the end of the timeline as
// they arrive, so an entry that was opened stays open.
function renderChronicle(container) {
  const ac = new AbortController();
  const PAGE = 20;
  let items = [], done = false, busy = false, gen = 0, lastLabel = null, currentGroup = null;

  const pane = el('section', 'chronicle-pane glass');   // glass, so the liquid-glass layer draws it like the feed's cards
  const head = el('header', 'chronicle-head');
  head.append(el('h2', 'chronicle-title', 'Chronicle'), el('span', 'muted', 'Entries about you'));
  const list = el('div', 'chronicle-list');
  list.setAttribute('aria-label', 'Chronicle entries');
  const status = el('p', 'status');
  const more = el('button', 'btn', 'Load more');
  more.hidden = true;
  pane.append(head, list, status, more);
  container.append(pane);

  async function loadPage(reset) {
    if (reset) {
      gen++; items = []; done = false; lastLabel = null; currentGroup = null;
      list.replaceChildren();
    } else if (busy || done) return;
    const my = gen;
    busy = true;
    more.hidden = true;
    status.replaceChildren(loadingIndicator('Loading…'));
    try {
      const data = await fetchChronicle({ start: items.length, pageSize: PAGE, signal: ac.signal });
      if (ac.signal.aborted || my !== gen) return;
      const got = normaliseChronicle(data);
      items.push(...got);
      for (const item of got) {
        const label = dayHeading(item.date);
        if (label !== lastLabel) {
          const group = el('section', 'chron-day-group');
          group.append(el('h3', 'chron-day', label));
          const rows = el('div', 'chron-day-entries');
          group.append(rows);
          list.append(group);
          currentGroup = rows;
          lastLabel = label;
        }
        const isHit = chronicleFocusId != null && String(item.id) === String(chronicleFocusId);
        const entry = buildChronicleEntry(item);
        currentGroup.append(entry);
        if (isHit) {
          chronicleFocusId = null;
          requestAnimationFrame(() => {
            entry.querySelector('.chron-top')?.click();
            entry.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
            entry.classList.add('search-hit');
            setTimeout(() => entry.classList.remove('search-hit'), 2400);
          });
        }
      }
      done = got.length < PAGE;
      status.textContent = items.length ? '' : 'No chronicle entries.';
      status.classList.remove('error');      // a successful load must not keep the error colour
      more.hidden = done || !got.length;
    } catch (err) {
      if (ac.signal.aborted || my !== gen) return;
      console.error('[Complus]', err);
      // Say what went wrong, and offer to try again: a school whose Compass has
      // no Chronicle should say so rather than show an empty panel.
      status.textContent = `Could not load the chronicle (${err.message}).`;
      status.classList.add('status', 'error');
      const retry = el('button', 'btn small', 'Try again');
      retry.onclick = () => { status.replaceChildren(loadingIndicator('Loading…')); loadPage(true); };
      status.replaceChildren(document.createTextNode(`Could not load the chronicle (${err.message}). `), retry);
    } finally {
      busy = false;
    }
  }

  more.onclick = () => loadPage(false);
  loadPage(true);

  return () => { ac.abort(); };
}

// The same entries, for a panel inside a window: a plain list, no day headings.
function buildChroniclePanel(items) {
  const list = el('div', 'chronicle-list chronicle-list-compact');
  list.setAttribute('aria-label', 'Chronicle entries');
  for (const item of items) list.append(buildChronicleEntry(item));
  return list;
}

// The chronicle, cached for a minute: the news page and every lesson window
// ask for it, and Compass does not need to be asked twice at once.
let chronicleCache = null;
let chronicleCacheAt = 0;
async function getChronicleEntries({ maxAge = 60000, count = 20 } = {}) {
  if (chronicleCache && Date.now() - chronicleCacheAt < maxAge) return chronicleCache;
  const data = await fetchChronicle({ start: 0, pageSize: count });
  chronicleCache = normaliseChronicle(data);
  chronicleCacheAt = Date.now();
  return chronicleCache;
}
