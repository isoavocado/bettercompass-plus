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
  head.append(buildAvatar(item), who);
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

// A chronicle entry in the list: it reads like a news item and opens where it
// sits, instead of swapping the whole panel for a reader.
function buildChronicleItem(item, { onToggle } = {}) {
  const wrap = el('div', 'chronicle-item-wrap');
  const draw = open => {
    if (open) {
      const card = buildChronicleCard(item, { expanded: true });
      card.classList.add('in-widget');
      const collapse = el('button', 'btn small', 'Collapse ▴');
      collapse.onclick = () => { onToggle?.(false); animateHeight(wrap, () => draw(false)); };
      const bar = el('div', 'feed-expand-bar');
      bar.append(collapse);
      wrap.replaceChildren(card, bar);
    } else {
      const row = el('div', `feed-mini expandable chronicle-mini ${chronicleTone(item.rating)}`);
      row.tabIndex = 0;
      row.setAttribute('role', 'button');
      row.title = 'Click to read';
      const who = el('div', 'feed-who');
      who.append(el('div', 'feed-title', item.title));
      const meta = el('div', 'feed-meta');
      if (item.author) meta.append(el('span', '', item.author));
      const when = fmtDate(item.date);
      if (when) meta.append(document.createTextNode((item.author ? ' · ' : '') + when));
      who.append(meta);
      row.append(buildAvatar(item), who);
      if (item.points) {
        row.append(el('span', 'chip chronicle-points',
          `${item.points} point${item.points === 1 ? '' : 's'}`));
      }
      row.append(el('span', 'expand-hint', 'Read ▾'));
      const go = () => { onToggle?.(true); animateHeight(wrap, () => draw(true)); };
      row.onclick = go;
      row.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
      wrap.replaceChildren(row);
    }
  };
  draw(false);
  return wrap;
}

// The panel: a list of entries, each of which opens where it sits, the same
// way a news item does.
function renderChronicle(container) {
  const ac = new AbortController();
  const PAGE = 20;
  let items = [], done = false, busy = false, gen = 0, lastDay = '';
  const open = new Set();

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
      gen++; items = []; done = false; lastDay = ''; open.clear();
      list.replaceChildren();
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
        const key = String(item.id ?? items.length);
        const node = buildChronicleItem(item, {
          onToggle: state => { if (state) open.add(key); else open.delete(key); },
        });
        if (open.has(key)) node.querySelector('.expandable')?.click();
        list.append(node);
      }
      done = got.length < PAGE;
      status.textContent = items.length ? '' : 'No chronicle entries.';
      status.classList.remove('error');      // a successful load must not keep the error colour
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
