// ---- School favourites ----
// The links the school has favourited (library resources, forms, policies): a star menu on
// the Compass home page. There is no service for them, so they are read out of the page's
// own HTML — see fetchSchoolFavourites() in api.js.
//
// The URL is kept exactly as the school wrote it. Query parameters, OAuth returnUrl state
// and SharePoint sharing tokens are all part of how the link reaches the right place, so
// nothing is stripped from it.

const favouritesUi = { q: '' };           // survives re-renders

function renderFavourites(container) {
  const ac = new AbortController();
  const page = el('div', 'fav-page');
  container.append(page);

  const bar = el('header', 'doc-bar');
  const title = el('h2', 'doc-title', 'School favourites');
  const search = el('input', 'doc-search');
  search.type = 'search';
  search.placeholder = 'Search favourites…';
  search.value = favouritesUi.q;
  for (const t of ['keydown', 'keyup', 'keypress']) search.addEventListener(t, e => e.stopPropagation());
  bar.append(title, search);
  page.append(bar);

  const status = el('p', 'status');
  const list = el('div', 'fav-list');
  page.append(status, list);

  let all = [];

  const draw = () => {
    const q = favouritesUi.q.trim().toLowerCase();
    const shown = q ? all.filter(f => f.title.toLowerCase().includes(q) || f.url.toLowerCase().includes(q)) : all;
    status.textContent = shown.length
      ? `${shown.length} link${shown.length === 1 ? '' : 's'}`
      : (all.length ? 'Nothing matches that search.' : 'The school has not favourited any links yet.');
    list.replaceChildren();
    for (const f of shown) {
      const row = el('a', 'fav-row');
      const href = safeResourceUrl(f.url);
      if (href) { row.href = href; row.target = '_blank'; row.rel = 'noopener noreferrer'; }
      else row.removeAttribute('href');
      row.append(iconNode('link'), el('span', 'fav-name', f.title), el('span', 'fav-url', f.url));
      list.append(row);
    }
  };

  search.oninput = e => { favouritesUi.q = e.target.value; draw(); };

  getSchoolFavourites().then(links => {
    if (ac.signal.aborted) return;
    all = links;
    draw();
  }).catch(err => {
    if (ac.signal.aborted) return;
    status.textContent = `Could not read the school's favourites (${err.message}).`;
  });

  return () => ac.abort();
}
