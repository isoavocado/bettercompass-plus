// News feed, mapped to the real GetFeedItems response shape.
const DEBUG_FEED = false;   // set true to show the raw first/last item under the feed

// ---------- text helpers ----------
const htmlToText = h => {
  const d = new DOMParser().parseFromString(String(h ?? ''), 'text/html');   // inert: no scripts, no loads
  return (d.body.textContent ?? '').replace(/\s+/g, ' ').trim();
};

function parseDate(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return new Date(v);
  const m = /\/Date\((-?\d+)/.exec(v);                 // WCF style /Date(123456)/
  const d = m ? new Date(+m[1]) : new Date(v);
  return isNaN(d) ? null : d;
}

// ---------- safe rich text: rebuild the HTML from an allow-list, never inject it ----------
const RICH_DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'BUTTON',
  'SELECT', 'TEXTAREA', 'LINK', 'META', 'SVG', 'MATH', 'VIDEO', 'AUDIO', 'CANVAS', 'NOSCRIPT', 'TEMPLATE']);
const RICH_KEEP = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'UL', 'OL', 'LI',
  'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'DIV', 'SPAN', 'HR', 'A',
  'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH']);

function safeUrl(href) {
  try {
    const u = new URL(href, location.origin);
    return ['http:', 'https:', 'mailto:'].includes(u.protocol) ? u.href : null;
  } catch { return null; }
}

// same-origin http(s) URLs only (so a plan can never make the browser contact another site)
function sameOriginUrl(src) {
  try {
    const u = new URL(src, location.origin);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.origin === location.origin ? u.href : null;
  } catch { return null; }
}

function cleanInto(parent, node, opts) {
  for (const n of node.childNodes) {
    if (n.nodeType === Node.TEXT_NODE) { parent.append(document.createTextNode(n.textContent)); continue; }
    if (n.nodeType !== Node.ELEMENT_NODE) continue;
    const tag = n.tagName.toUpperCase();
    if (tag === 'IMG') {
      const src = opts.images ? sameOriginUrl(n.getAttribute('src')) : null;
      if (src) {
        const img = document.createElement('img');
        img.src = src;
        img.alt = n.getAttribute('alt') || '';
        img.loading = 'lazy';
        parent.append(img);
      }
      continue;
    }
    if (RICH_DROP.has(tag)) continue;
    if (tag === 'P' && !n.textContent.trim()) continue;        // blank spacer paragraphs
    if (!RICH_KEEP.has(tag)) { cleanInto(parent, n, opts); continue; } // unwrap unknown tags, keep their text
    const out = document.createElement(tag.toLowerCase());
    if (tag === 'A') {
      const h = safeUrl(n.getAttribute('href'));
      if (h) { out.href = h; out.target = '_blank'; out.rel = 'noopener noreferrer'; }
    }
    if (tag === 'TD' || tag === 'TH') {                     // keep merged cells, nothing else
      for (const attr of ['colspan', 'rowspan']) {
        const v = parseInt(n.getAttribute(attr), 10);
        if (v > 1 && v <= 20) out.setAttribute(attr, String(v));
      }
    }
    cleanInto(out, n, opts);
    parent.append(out);
  }
}

// opts.images: keep <img> tags that point at this same site (used for lesson plans)
// opts.raw: show the markup itself (true/false); when it isn't given, the "Show raw HTML" setting decides
function richText(html, opts = {}) {
  if (opts.raw ?? settings.appearance.rawMarkup) {
    const pre = el('pre', 'rich raw');
    pre.textContent = String(html ?? '');
    return pre;
  }
  const doc = new DOMParser().parseFromString(String(html ?? ''), 'text/html');
  const box = el('div', 'rich');
  cleanInto(box, doc.body, opts);
  return box;
}

// ---------- normalise ----------
function normaliseFeed(data) {
  const list = normaliseFeedRaw(data);
  for (const i of list) notePhoto(i.creatorId, i.photo);     // remember authors' signed photo links for the staff list
  return list;
}

function normaliseFeedRaw(data) {
  const list = Array.isArray(data) ? data
    : data?.data ?? data?.items ?? data?.feedItems ?? data?.FeedItems ?? [];
  return list.map(it => ({
    id: it.feedItemId ?? it.id ?? null,
    title: htmlToText(it.title),
    html: it.itemContent ?? '',
    text: htmlToText(it.itemContent),
    viewCount: it.viewCount,
    author: it.overrideCreatorName || it.createdUserName || '',
    creatorId: it.userIdCreator ?? null,
    creatorCode: it.createdUserImportIdentifier || it.creatorImportIdentifier || '',
    overridden: !!it.overrideCreatorName,
    date: parseDate(it.createdTimestamp ?? it.start),
    photo: it.userPhotoPath && !/nopic/i.test(it.userPhotoPath) ? it.userPhotoPath : null,
    unread: it.isRead === false,
    saved: !!it.isSaved,
    priority: !!it.isPriority,
    canReact: !!it.canReact,
    reaction: Number(it.reaction) || 0,
    counts: Object.fromEntries((it.reactionCount ?? []).map(r => [r.reactionType, r.count])),
    tags: it.tags ?? [],
    attachments: it.attachments ?? [],
    raw: it,
  }));
}

const fmtDate = d => d
  ? d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + hm(d)
  : '';

// Author name with the user's teacher nickname applied (not for overridden/system names)
const authorOf = i => (!i.overridden && getTeacherNick(i.creatorId, null)) || i.author;

// "Author · date" line; right-click the author to set a nickname
function buildMeta(i) {
  const meta = el('div', 'feed-meta');
  const name = authorOf(i);
  if (name) {
    const a = el('span', 'feed-author', name);
    if (!i.overridden && i.creatorId != null) {
      a.title = 'Right-click to set a nickname';
      a.addEventListener('contextmenu', ev => openNickMenu(ev, { userId: i.creatorId, name: i.author }));
    }
    meta.append(a);
  }
  const when = fmtDate(i.date);
  if (when) meta.append(document.createTextNode((name ? ' \u00b7 ' : '') + when));
  return meta;
}

function feedMini(i, { preview = false } = {}) {
  const row = el('div', 'feed-mini');
  row.append(
    el('div', 'feed-title', i.title || i.text.slice(0, 80) || '(untitled)'),
    buildMeta(i)
  );
  if (preview && i.text) row.append(el('div', 'feed-preview', i.text.slice(0, 160)));
  return row;
}

// Home widget row: click a headline to read the whole post right there (reactions, save, etc. included).
function expandableMini(i, { preview = false, open = false, onToggle = () => {} } = {}) {
  const wrap = el('div', 'feed-mini-wrap');
  const draw = isOpen => {
    if (isOpen) {
      const card = buildFeedCard(i);
      card.classList.add('in-widget');
      const collapse = el('button', 'btn small', 'Collapse ▴');
      collapse.onclick = () => { onToggle(false); draw(false); };
      const bar = el('div', 'feed-expand-bar');
      bar.append(collapse);
      wrap.replaceChildren(card, bar);
    } else {
      const row = feedMini(i, { preview });
      row.classList.add('expandable');
      row.tabIndex = 0;
      row.setAttribute('role', 'button');
      row.title = 'Click to read';
      row.append(el('span', 'expand-hint', 'Read ▾'));
      const go = () => { onToggle(true); draw(true); };
      row.onclick = go;
      row.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
      wrap.replaceChildren(row);
    }
  };
  draw(open);
  return wrap;
}

// Order matches Compass's reaction bar, left to right (confirmed 1-7).
const REACTIONS = [
  { type: 1, emoji: '👍', label: 'Like' },
  { type: 2, emoji: '❤️', label: 'Love' },
  { type: 3, emoji: '🤗', label: 'Hug' },
  { type: 4, emoji: '🤣', label: 'Haha' },
  { type: 5, emoji: '😮', label: 'Wow' },
  { type: 6, emoji: '😢', label: 'Sad' },
  { type: 7, emoji: '😠', label: 'Angry' },
];

const RATING_COLOURS = {
  green: '#2e9e5b', yellow: '#d9a400', amber: '#d9a400',
  orange: '#e07b1a', red: '#d64545', grey: '#8a8f98', gray: '#8a8f98',
};

function buildChips(i) {
  const row = el('div', 'chips');
  if (i.priority) row.append(el('span', 'chip priority', 'Priority'));
  for (const t of i.tags) {
    if (t.name === 'Chronicle Involvee') continue;          // that's you; no need to show it
    const chip = el('span', 'chip', t.displayValue || t.value || '');
    if (t.name === 'Chronicle Rating') {
      chip.style.setProperty('--chip', RATING_COLOURS[String(t.value).toLowerCase()] ?? 'var(--muted)');
    }
    row.append(chip);
  }
  return row.childNodes.length ? row : null;
}

// Tiny inline SVG icons for the feed action buttons.
const feedIcon = (kind) => {
  const s = {
    source: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M9 4H7c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-2v2z"/></svg>',
    save: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M19 21V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v2c0 1.1.9 2 2 2v14zM8 11c0-1.1.9-2 2-2s2 .9 2 2-.9 2-2 2-2-.9-2-2z"/></svg>',
    read: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
  };
  // innerHTML on an SVGElement parses as HTML (not SVG), so the icon never
  // renders and the element takes its default (large) size. Parse as SVG XML instead.
  const svgText = s[kind] ?? '';
  const doc = new DOMParser().parseFromString(svgText.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.tagName === 'parsererror') return document.createElement('span');
  const svg = document.importNode(root, true);
  svg.style.display = 'inline-block';
  return svg;
};

function buildAvatar(i) {
  const initials = authorOf(i).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  // The same pattern the Staff page uses: the picture goes into the box first and
  // the initials stay until it arrives. (A picture that is never in the document
  // does not load at all, which is why the feed showed no photos.)
  const box = el('div', 'avatar lazy');
  box.append(el('span', 'ini', initials || '?'));
  const use = url => {
    if (!url || box._photoUrl) return;
    box._photoUrl = url;
    const img = document.createElement('img');
    img.alt = '';
    img.onload = () => box.classList.add('has-photo');
    img.onerror = () => box.classList.remove('has-photo');
    img.src = url;
    box.append(img);
  };
  use(i.photo);
  // The staff list knows the right photo address for a person (the signed one
  // Compass hands out with the staff directory), so ask it as well.
  if (i.creatorId != null || i.creatorCode) {
    Promise.resolve(staffPhotoFor(i.creatorId, i.creatorCode)).then(use).catch(() => {});
  }
  return box;
}

function buildFeedCard(i, { expanded = false, onChange = null } = {}) {
  const card = el('article', 'card feed-item');

  // header
  const head = el('div', 'feed-head');
  const who = el('div', 'feed-who');
  who.append(el('div', 'feed-title', i.title || '(untitled)'), buildMeta(i));
  head.append(buildAvatar(i), who);

  // body (rich, clamped, click to expand)
  const body = el('div', 'feed-body');
  let raw = settings.appearance.rawMarkup;                  // per post: the button below flips it
  const srcBtn = el('button', 'btn small');
  const showMore = el('button', 'btn small feed-show-more');
  showMore.type = 'button';
  let canClamp = false;          // true when the body overflows its collapsed height
  const setShowMore = () => {
    const on = body.classList.contains('expanded');
    showMore.textContent = on ? 'Show less ▴' : 'Show more ▾';
    showMore.classList.toggle('active', on);
  };
  const toggleBody = () => { body.classList.toggle('expanded'); setShowMore(); };
  const paintBody = () => {
    body.replaceChildren(richText(i.html, { raw }));
    body.classList.toggle('is-raw', raw);
    srcBtn.textContent = raw ? 'Show formatted' : 'Show source';
    body.classList.remove('clamped');
    body.classList.toggle('expanded', expanded);
    // "Show more" only exists when there is more to show: a fully-expanded card
    // (the reader pane) has nothing to collapse, and a short post never clamps.
    showMore.hidden = expanded || !canClamp;
    requestAnimationFrame(() => {
      canClamp = !expanded && body.scrollHeight > body.clientHeight + 4;
      if (canClamp) body.classList.add('clamped');
      showMore.hidden = expanded || !canClamp;
    });
  };
  srcBtn.onclick = () => { raw = !raw; paintBody(); };
  showMore.onclick = e => { e.stopPropagation(); animateHeight(body, toggleBody); };
  body.onclick = e => {
    if (e.target.closest('a')) return;
    animateHeight(body, toggleBody);
  };
  setShowMore();
  paintBody();

  // actions
  const readBtn = el('button', 'btn small feed-read-btn');
  readBtn.type = 'button';
  readBtn.append(feedIcon('read'), el('span', 'btn-label', i.unread ? 'Mark read' : 'Mark unread'));
  const saveBtn = el('button', 'btn small feed-save-btn');
  saveBtn.type = 'button';
  saveBtn.append(feedIcon('save'), el('span', 'btn-label', i.saved ? 'Saved' : 'Save'));
  const react = el('div', 'reactions');
  const reactBtns = REACTIONS.map(r => {
    const b = el('button', 'react-btn');
    b.title = r.label;
    react.append(b);
    return { b, r };
  });
  react.hidden = !i.canReact;
  const actions = el('div', 'feed-actions');
  actions.append(react, el('span', 'spacer'), srcBtn, readBtn, saveBtn);

  const refresh = () => {
    card.classList.toggle('unread', i.unread);
    readBtn.classList.toggle('read', !i.unread);
    readBtn.querySelector('.btn-label').textContent = i.unread ? 'Mark read' : 'Mark unread';
    saveBtn.classList.toggle('saved', i.saved);
    saveBtn.querySelector('.btn-label').textContent = i.saved ? 'Saved' : 'Save';
    for (const { b, r } of reactBtns) {
      const n = i.counts[r.type] ?? 0;
      b.replaceChildren(document.createTextNode(r.emoji), ...(n ? [el('span', 'count', String(n))] : []));
      b.classList.toggle('on', i.reaction === r.type);
    }
    onChange?.(i);
  };

  // optimistic update, rolled back if the request fails
  const act = (btn, flip, call) => async () => {
    btn.disabled = true;
    flip(); refresh();
    try {
      await call();
      invalidateFeed();
      btn.title = '';
    } catch (err) {
      flip(); refresh();
      console.error('[Compass Timetable]', err);
      btn.title = `Failed: ${err.message}`;
    } finally {
      btn.disabled = false;
    }
  };

  if (i.id == null) {
    for (const b of [readBtn, saveBtn, ...reactBtns.map(x => x.b)]) { b.disabled = true; b.title = 'No item id found'; }
  } else {
    readBtn.onclick = act(readBtn, () => { i.unread = !i.unread; }, () => setFeedRead(i.id, !i.unread));
    saveBtn.onclick = act(saveBtn, () => { i.saved = !i.saved; }, () => setFeedSaved(i.id, i.saved));

    // Posting a reaction type toggles it: same type again removes it.
    const bump = (type, d) => { if (type) i.counts[type] = Math.max(0, (i.counts[type] ?? 0) + d); };
    const setReaction = next => { bump(i.reaction, -1); i.reaction = next; bump(next, +1); };
    let pending = false;
    for (const { b, r } of reactBtns) {
      b.onclick = async () => {
        if (pending) return;
        pending = true;
        const prev = i.reaction;
        setReaction(prev === r.type ? 0 : r.type);
        refresh();
        try {
          await reactToFeedItem(i.id, r.type);
          invalidateFeed();
          b.title = r.label;
        } catch (err) {
          setReaction(prev);
          refresh();
          console.error('[Compass Timetable]', err);
          b.title = `${r.label} (failed: ${err.message})`;
        } finally {
          pending = false;
        }
      };
    }
  }

  refresh();
  card.append(head);
  const chips = buildChips(i);
  if (chips) card.append(chips);
  card.append(body);
  card.append(showMore);
  if (i.attachments.length) {
    card.append(el('div', 'feed-meta', `📎 ${i.attachments.length} attachment${i.attachments.length > 1 ? 's' : ''} (open in original Compass)`));
  }
  card.append(actions);
  return card;
}

// "Today", "Yesterday", the weekday for this week, otherwise the date
function dayHeading(d) {
  if (!(d instanceof Date) || isNaN(d)) return 'Earlier';
  const days = Math.round((startOfDay(new Date()) - startOfDay(d)) / 864e5);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}

function renderNews(container) {
  const ac = new AbortController();
  const PAGE = 20;
  const split = settings.appearance.newsLayout === 'split';
  let savedOnly = false, items = [], done = false, busy = false, gen = 0, lastDay = '', selectedItem = null;
  const cursorOf = i => i.id;                                // cursor = last feedItemId

  const page = el('div', `feed-page${split ? ' feed-split-page' : ''}`);
  const allBtn = el('button', 'btn active', 'All');
  const savedBtn = el('button', 'btn', 'Saved');
  const tabs = el('div', 'tabs');
  tabs.append(allBtn, savedBtn);
  const list = el('div', split ? 'feed-index' : 'feed');
  const reader = split ? el('section', 'feed-reader') : null;
  if (reader) reader.setAttribute('aria-label', 'Selected news item');
  const status = el('p', 'status');
  const more = el('button', 'btn', 'Load more');
  more.hidden = true;
  const debug = el('details', 'debug');
  page.append(tabs);
  if (split) {
    const panes = el('div', 'feed-split');
    list.setAttribute('aria-label', 'News items');
    panes.append(list, reader);
    page.append(panes);
  } else page.append(list);
  page.append(status, more);
  if (DEBUG_FEED) page.append(debug);
  container.append(page);

  // The Chronicle: the school's entries about you, in a column of its own to the right
  // of the feed, built from the same parts so it looks and behaves the same way.
  // It is a section of its own, so it is always here: the "News feed layout" setting
  // only decides how the feed itself is arranged.
  const pageEl = container.closest('.page');
  const columns = el('div', 'news-columns show-feed');
  // When the page is too narrow for two panels, the Chronicle gets a switch
  // rather than being pushed below the feed, where it would be miles away.
  const switchBar = el('div', 'news-switch');
  const feedBtn = el('button', 'btn active', 'News feed');
  const chronBtn = el('button', 'btn', 'Chronicle');
  const pick = which => {
    columns.classList.toggle('show-feed', which === 'feed');
    columns.classList.toggle('show-chronicle', which === 'chronicle');
    feedBtn.classList.toggle('active', which === 'feed');
    chronBtn.classList.toggle('active', which === 'chronicle');
  };
  feedBtn.onclick = () => pick('feed');
  chronBtn.onclick = () => pick('chronicle');
  switchBar.append(feedBtn, chronBtn);
  const newsPane = el('section', 'news-pane');
  newsPane.append(page);
  columns.append(switchBar, newsPane);
  container.replaceChildren(columns);
  const disposeChronicle = renderChronicle(columns);

  function drawReader() {
    if (!split) return;
    if (!selectedItem) {
      reader.replaceChildren(el('p', 'status feed-reader-empty', 'Select a news item to read it here.'));
      return;
    }
    const card = buildFeedCard(selectedItem, {
      expanded: true,
      onChange: item => {
        for (const row of list.querySelectorAll('.feed-index-item')) {
          if (row.feedItem === item) row.classList.toggle('unread', item.unread);
        }
      },
    });
    card.classList.add('feed-reader-item');
    reader.replaceChildren(card);
  }

  function selectItem(item) {
    selectedItem = item;
    for (const row of list.querySelectorAll('.feed-index-item')) {
      const active = row.feedItem === item;
      row.classList.toggle('active', active);
      row.setAttribute('aria-pressed', String(active));
    }
    drawReader();
  }

  function buildIndexItem(item) {
    const row = el('button', `feed-index-item${item.unread ? ' unread' : ''}`);
    row.type = 'button';
    row.feedItem = item;                                   // object identity also handles items without an id
    row.dataset.feedId = String(item.id ?? '');
    row.setAttribute('aria-pressed', 'false');
    row.setAttribute('aria-label', `Read ${item.title || item.text.slice(0, 80) || 'untitled news item'}`);
    row.append(feedMini(item, { preview: true }));
    row.onclick = () => selectItem(item);
    return row;
  }

  function setTab(saved) {
    savedOnly = saved;
    allBtn.classList.toggle('active', !saved);
    savedBtn.classList.toggle('active', saved);
    loadPage(true);
  }
  allBtn.onclick = () => setTab(false);
  savedBtn.onclick = () => setTab(true);
  more.onclick = () => loadPage(false);

  async function loadPage(reset) {
    if (reset) {
      gen++; items = []; done = false; lastDay = ''; selectedItem = null;
      list.replaceChildren(); drawReader();
    } else if (busy || done) return;
    const my = gen;
    busy = true;
    more.hidden = true;
    status.textContent = 'Loading…';
    try {
      const data = reset ? await getFeed(savedOnly)
        : await fetchFeed({ count: PAGE, savedOnly,
            cursor: items.length ? cursorOf(items[items.length - 1]) : null }, ac.signal);
      if (ac.signal.aborted || my !== gen) return;

      const got = normaliseFeed(data);
      items.push(...got);
      for (const item of got) {                              // a heading each time the day changes, so a long feed reads as days, not a stream
        const label = dayHeading(item.date);
        if (label !== lastDay) { list.append(el('h3', 'day-head', label)); lastDay = label; }
        list.append(split ? buildIndexItem(item) : buildFeedCard(item));
      }
      if (split && !selectedItem && items.length) selectItem(items[0]);
      done = got.length < PAGE;
      status.textContent = items.length ? '' : (savedOnly ? 'No saved items.' : 'No news items.');
      more.hidden = done || !got.length;

      if (DEBUG_FEED && items.length) {
        debug.replaceChildren(
          el('summary', '', 'Debug: raw first and last item'),
          el('pre', '', (JSON.stringify({ first: items[0].raw, last: items[items.length - 1].raw }, null, 2) ?? '').slice(0, 4000))
        );
      }
    } catch (err) {
      if (ac.signal.aborted || my !== gen) return;
      console.error('[Compass Timetable]', err);
      status.textContent = `Could not load news (${err.message}).`;
      more.hidden = !items.length;                          // allow retry when paging
    } finally {
      if (my === gen) busy = false;
    }
  }

  loadPage(true);
  return () => { ac.abort(); disposeChronicle?.(); pageEl?.style.removeProperty('--page-max'); };
}
