/* The round-seven work, checked in the real browser.
 *
 *   - the School Documentation page uses the shared file tree
 *   - each file in a folder carries its own download button
 *   - a file that can be previewed is previewed
 *   - the class window shows the class news and the class banner
 *   - the favourites page lists the school's star links
 *   - the page margins apply on the home page
 */
const done = arguments[arguments.length - 1];

const root = () => document.getElementById('cct-tt-host')?.shadowRoot || null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const report = { ok: false, checks: [] };
  const check = (name, pass, detail) => report.checks.push({ name, pass: !!pass, detail: detail ?? null });

  try {
    const navTo = async id => {
      const button = [...(root()?.querySelectorAll('.nav-item') || [])].find(b => b.dataset.id === id);
      button?.click();
      await sleep(1600);
    };

    /* 1. the School Documentation page, with the shared tree */
    await navTo('docs');
    const tree = root()?.querySelector('.doc-tree');
    const folders = [...(tree?.querySelectorAll('.res-folder') || [])];
    check('the docs page shows the shared tree', !!tree && folders.length > 0,
      { folders: folders.length, heads: tree?.querySelectorAll('.res-head').length ?? 0,
        oldTree: tree?.querySelectorAll('.doc-node').length ?? 0 });
    check('the docs tree has no old-style nodes', (tree?.querySelectorAll('.doc-node').length ?? 0) === 0);

    /* 2. clicking a folder toggles it and shows its contents on the right */
    const firstFolder = folders[0];
    const folderName = firstFolder?.querySelector('.res-name')?.textContent || '';
    const before = firstFolder?.querySelector('.res-head')?.getAttribute('aria-expanded');
    firstFolder?.querySelector('.res-head')?.click();
    await sleep(700);
    const after = firstFolder?.querySelector('.res-head')?.getAttribute('aria-expanded');
    check('clicking a folder toggles it open and closed', before !== after, { folderName, before, after });
    // leave it as it was, so the rest of the probe sees the same tree
    if (before !== 'true') { firstFolder?.querySelector('.res-head')?.click(); await sleep(700); }
    const files = [...(root()?.querySelectorAll('.doc-list .doc-file') || [])];
    check('the folder contents are listed on the right', files.length > 0,
      { folderName, files: files.length, head: root()?.querySelector('.doc-preview-head h3')?.textContent || null });

    /* 3. every file carries its own download button */
    const withButton = files.filter(f => !!f.querySelector('.btn'));
    check('each file has its own download button', files.length > 0 && withButton.length === files.length,
      { files: files.length, withButton: withButton.length });
    const strayActions = root()?.querySelectorAll('.doc-preview-actions .btn').length ?? 0;
    check('the download buttons are not grouped separately', strayActions === 0, { strayActions });

    /* 4. a PDF is previewed in a frame */
    const nameOf = row => (row.querySelector('.doc-name')?.textContent || '').trim();
    const pdfRow = files.find(f => /\.pdf$/i.test(nameOf(f)));
    if (pdfRow) {
      pdfRow.click();
      await sleep(1400);
      const frame = root()?.querySelector('.doc-stage .doc-frame');
      check('a PDF file is previewed in a frame', !!frame,
        { frame: !!frame, src: frame?.getAttribute('src')?.slice(0, 40) || null });
    } else {
      check('a PDF file is previewed in a frame', false,
        { reason: 'no PDF in the folder', files: files.map(nameOf) });
    }

    /* 5. a text file is previewed as text */
    const curriculum = folders.find(f => /curriculum/i.test(f.querySelector('.res-name')?.textContent || ''));
    curriculum?.querySelector('.res-head')?.click();
    await sleep(700);
    const curFiles = [...(root()?.querySelectorAll('.doc-list .doc-file') || [])];
    const textRow = curFiles.find(f => /\.txt$/i.test(nameOf(f)));
    if (textRow) {
      textRow.click();
      await sleep(1400);
      const pre = root()?.querySelector('.doc-stage .doc-text');
      check('a text file is previewed as text', !!pre, { text: pre?.textContent?.slice(0, 60) || null });
    } else {
      check('a text file is previewed as text', false,
        { reason: 'no text file in the folder', files: curFiles.map(nameOf) });
    }

    /* 6. the class window: the class news and the class banner */
    await navTo('timetable');
    const card = root()?.querySelector('.tt-card');
    if (card) {
      card.click();
      await sleep(2200);
      const win = [...(root()?.querySelectorAll('.win') || [])].pop();
      const news = win?.querySelector('.lw-classnews');
      const items = [...(win?.querySelectorAll('.class-news-item') || [])];
      check('the class window shows the class news', !!news && items.length > 0,
        { items: items.length, status: news?.querySelector('.status')?.textContent || null });
      check('the class news items have no save control',
        win?.querySelectorAll('.lw-classnews [data-act="save"], .lw-classnews .save-btn').length === 0);
      // the class banner shows in the top section (the hero), beside the subject title
      const winHero = win?.querySelector('.lw-hero');
      const bannerOnHero = winHero?.classList.contains('has-banner');
      const bannerVar = winHero ? getComputedStyle(winHero).getPropertyValue('--banner').trim() : '';
      check('the class window shows the class banner in its top section',
        !!bannerOnHero && bannerVar.includes('Health.svg'),
        { bannerOnHero, bannerVar: bannerVar.slice(0, 80) });
      check('the banner is visible in the top section', !!bannerOnHero && !!bannerVar);
      // class news items show the view count
      const viewCounts = [...(win?.querySelectorAll('.class-news-views') || [])].map(e => e.textContent);
      check('class news items show the view count', viewCounts.length > 0, { counts: viewCounts });
      // clicking a class news item expands it (multi-line text respected)
      const firstItem = items[0];
      if (firstItem) {
        firstItem.click();
        await sleep(600);
        const expanded = firstItem.classList.contains('open');
        const expandedAttr = firstItem.querySelector('.class-news-head')?.getAttribute('aria-expanded') === 'true';
        check('clicking a class news item expands it', expanded && expandedAttr,
          { expanded, expandedAttr });
      }
      root()?.querySelector('.win-bar > button:last-child')?.click();
      await sleep(400);
    } else {
      check('the class window shows the class news', false, 'no lesson card to click');
    }

    /* 7. the favourites dropdown in the top bar */
    const favBtn = [...(root()?.querySelectorAll('.fav-btn') || [])][0];
    check('the favourites button exists in the top bar', !!favBtn);
    favBtn?.click();
    await sleep(500);
    const favDropdown = root()?.querySelector('.fav-dropdown');
    check('the favourites dropdown opens smoothly', !!favDropdown && favDropdown.classList.contains('open'),
      { open: favDropdown?.classList.contains('open') });
    const favItems = [...(favDropdown?.querySelectorAll('.fav-item') || [])];
    check('the favourites dropdown lists links', favItems.length > 0, { items: favItems.length });
    const favNames = favItems.map(r => r.querySelector('.fav-item-title')?.textContent || '');
    check('the star toggle is not listed as a favourite', !favNames.includes('More'), { names: favNames.slice(0, 4) });
    const favHrefs = favItems.map(r => r.getAttribute('href') || '');
    check('the favourite links keep their address', favHrefs.every(h => h && !h.startsWith('javascript:')),
      { hrefs: favHrefs.slice(0, 3) });

    /* 8. the page margins apply on the home page */
    await navTo('home');
    const page = root()?.querySelector('.page');
    const cs = page ? getComputedStyle(page) : null;
    const padLeft = cs ? parseFloat(cs.paddingLeft) : 0;
    const padRight = cs ? parseFloat(cs.paddingRight) : 0;
    check('the home page has the page margins', padLeft > 0 && padRight > 0,
      { padLeft, padRight, maxWidth: cs?.maxWidth || null });

    report.ok = report.checks.every(c => c.pass);
  } catch (err) {
    report.error = String(err?.stack || err);
  }
  done(report);
})();
