// The Chronicle: the school's record of commendations, detentions and other
// entries about you. It sits beside the news feed and is built from the same
// parts, so it looks and behaves like a news item.
//
// A Compass service answers with one group per entry; each group holds the
// entry itself, with the text in `inputFields` ("Overview" and "Details").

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

// The entry itself: the same shape as a news item, with the rating in the colour.
function buildChronicleCard(item, { expanded = false } = {}) {
  const card = el('article', `card feed-item chronicle-item ${chronicleTone(item.rating)}`);

  const head = el('div', 'feed-head');
  const who = el('div', 'feed-who');
  who.append(el('div', 'feed-title', item.title));
  const meta = el('div', 'feed-meta');
  if (item.author) meta.append(el('span', '', item.author));
  const when = fmtDate(item.date);
  if (when) meta.append(document.createTextNode((item.author ? ' · ' : '') + when));
  who.append(meta);
  head.append(who);
  if (item.points) {
    head.append(el('span', 'chip chronicle-points',
      `${item.points} point${item.points === 1 ? '' : 's'}`));
  }
  card.append(head);

  const body = el('div', 'feed-body');
  body.textContent = item.text || '(no details)';
  body.classList.toggle('expanded', expanded);
  if (!expanded) {
    body.onclick = e => {
      if (e.target.closest('a')) return;
      animateHeight(body, () => body.classList.toggle('expanded'));
    };
    requestAnimationFrame(() => {
      if (body.scrollHeight > body.clientHeight + 4) body.classList.add('clamped');
    });
  }
  card.append(body);

  if (item.category) card.append(el('div', 'feed-meta chronicle-category', item.category));
  return card;
}

// The panel: an index on the left and the chosen entry on the right, exactly like the news feed.
function renderChronicle(container) {
  const ac = new AbortController();
  const PAGE = 20;
  let items = [], done = false, busy = false, gen = 0, selected = null, lastDay = '';

  const pane = el('section', 'chronicle-pane');
  const head = el('header', 'chronicle-head');
  head.append(el('h2', 'chronicle-title', 'Chronicle'), el('span', 'muted', 'Entries about you'));
  const list = el('div', 'feed-index chronicle-index');
  list.setAttribute('aria-label', 'Chronicle entries');
  const reader = el('section', 'feed-reader chronicle-reader');
  reader.setAttribute('aria-label', 'Selected chronicle entry');
  const panes = el('div', 'feed-split');
  panes.append(list, reader);
  const status = el('p', 'status');
  const more = el('button', 'btn', 'Load more');
  more.hidden = true;
  pane.append(head, panes, status, more);
  container.append(pane);

  function drawReader() {
    if (!selected) {
      reader.replaceChildren(el('p', 'status feed-reader-empty', 'Choose a chronicle entry to read it here.'));
      return;
    }
    const card = buildChronicleCard(selected, { expanded: true });
    card.classList.add('feed-reader-item');
    reader.replaceChildren(card);
  }

  function select(item) {
    selected = item;
    for (const row of list.querySelectorAll('.feed-index-item')) {
      const active = row.chronicleItem === item;
      row.classList.toggle('active', active);
      row.setAttribute('aria-pressed', String(active));
    }
    drawReader();
  }

  function buildIndexItem(item) {
    const row = el('button', `feed-index-item chronicle-item ${chronicleTone(item.rating)}`);
    row.type = 'button';
    row.chronicleItem = item;
    row.setAttribute('aria-pressed', 'false');
    row.setAttribute('aria-label', `Read ${item.title}`);
    const mini = el('div', 'feed-mini');
    mini.append(el('div', 'feed-title', item.title));
    const meta = el('div', 'feed-meta');
    if (item.author) meta.append(el('span', '', item.author));
    const when = fmtDate(item.date);
    if (when) meta.append(document.createTextNode((item.author ? ' · ' : '') + when));
    mini.append(meta);
    if (item.text) mini.append(el('div', 'feed-preview', item.text.slice(0, 160)));
    row.append(mini);
    row.onclick = () => select(item);
    return row;
  }

  async function loadPage(reset) {
    if (reset) {
      gen++; items = []; done = false; lastDay = ''; selected = null;
      list.replaceChildren(); drawReader();
    } else if (busy || done) return;
    const my = gen;
    busy = true;
    more.hidden = true;
    status.textContent = 'Loading…';
    try {
      const data = await fetchChronicle({ start: items.length, pageSize: PAGE, signal: ac.signal });
      if (ac.signal.aborted || my !== gen) return;
      const got = normaliseChronicle(data);
      items.push(...got);
      for (const item of got) {
        const label = dayHeading(item.date);
        if (label !== lastDay) { list.append(el('h3', 'day-head', label)); lastDay = label; }
        list.append(buildIndexItem(item));
      }
      if (!selected && items.length) select(items[0]);
      done = got.length < PAGE;
      status.textContent = items.length ? '' : 'No chronicle entries.';
      more.hidden = done || !got.length;
    } catch (err) {
      if (ac.signal.aborted || my !== gen) return;
      console.error('[Compass Timetable]', err);
      // Say what went wrong, and offer to try again: a school whose Compass has
      // no Chronicle should say so rather than show an empty panel.
      status.textContent = `Could not load the chronicle (${err.message}).`;
      status.classList.add('status', 'error');
      const retry = el('button', 'btn small', 'Try again');
      retry.onclick = () => { status.textContent = 'Loading…'; loadPage(true); };
      status.replaceChildren(document.createTextNode(`Could not load the chronicle (${err.message}). `), retry);
    } finally {
      busy = false;
    }
  }

  more.onclick = () => loadPage(false);
  loadPage(true);

  return () => { ac.abort(); };
}
