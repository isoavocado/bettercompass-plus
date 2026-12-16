/* The reports page, checked in the real browser.
 *
 *   - the report list renders (all three shapes of report)
 *   - a downloadable report has a Download button, one that cannot be downloaded says so
 *   - clicking Download opens a real address, not "[object Promise]"
 *   - the page renders without a runtime error
 *
 * The bug this guards against: the render loop read a `dl` variable that only existed
 * in the old, synchronous version of the download helper. Reading it threw a
 * ReferenceError, the promise rejected, and the page showed nothing but an error
 * message instead of the reports.
 *
 * The probe drives the page through the DOM only. A probe runs in Marionette's own
 * sandbox, so it cannot call the content scripts' functions directly -- it has to
 * click what a user clicks.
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

    const errorsBefore = (window.__cctErrors || []).slice();

    await navTo('reports');

    // the list arrives asynchronously: wait for the rows
    let rows = [...(root()?.querySelectorAll('.rep-row') || [])];
    const end = Date.now() + 5000;
    while (rows.length === 0 && Date.now() < end) {
      await sleep(200);
      rows = [...(root()?.querySelectorAll('.rep-row') || [])];
    }

    const status = root()?.querySelector('.reports-page .status')?.textContent?.trim() || '';
    check('the report list renders', rows.length === 4,
      { rows: rows.length, status,
        titles: rows.map(r => r.querySelector('.ev-name')?.textContent || '') });

    // three reports can be downloaded (sync + async); the fourth cannot
    const downloads = [...(root()?.querySelectorAll('.rep-actions .btn.primary') || [])];
    check('the downloadable reports have a Download button', downloads.length === 3,
      { downloads: downloads.length,
        labels: downloads.map(b => b.textContent?.trim() || '') });

    const notAvailable = [...(root()?.querySelectorAll('.rep-actions .muted') || [])]
      .map(m => m.textContent?.trim() || '');
    check('a report that cannot be downloaded says so',
      notAvailable.some(t => /not available/i.test(t)), { notAvailable });

    // the report that has a direct path also gets an Open button
    const opens = [...(root()?.querySelectorAll('.rep-actions a.btn:not(.primary)') || [])];
    check('the report with a direct path gets an Open button', opens.length === 1,
      { opens: opens.length, href: opens[0]?.getAttribute('href') || null });

    /* Clicking Download opens the report address in a new tab.
     * The address is built asynchronously -- the helper queues a Compass task first --
     * so the click and the open are separated by a fetch.
     * Intercept window.open to see what it was handed.
     * The anchor's own default is swallowed too: without a working click handler the
     * browser would navigate away to "[object Promise]" and take the page with it,
     * hiding the failure instead of showing it. */
    const opened = [];
    const realOpen = window.open;
    window.open = (url, ...rest) => { opened.push(String(url)); return null; };
    const swallow = e => e.preventDefault();
    for (const a of (root()?.querySelectorAll('a') || [])) a.addEventListener('click', swallow, true);
    try {
      // the queued report is the one with a Download button but no Open button next to it
      const queued = downloads.find(d => !d.closest('.rep-actions')?.querySelector('a.btn:not(.primary)'));
      queued?.click();
      const until = Date.now() + 6000;
      while (opened.length === 0 && Date.now() < until) await sleep(150);
    } finally {
      window.open = realOpen;
      root()?.removeEventListener('click', swallow, true);
    }
    const url = opened[0] || '';
    check('clicking Download opens a real address, not a Promise',
      url.startsWith('/Services/Reports/Download?') && !url.includes('[object Promise]'),
      { opened: opened.slice(0, 2), url: url.slice(0, 140) });

    // asyncDownload=true / canDownload=false must still produce a Download button that
    // queues a generation session and opens the real Download URL, not the defunct link.
    const asyncOpened = [];
    const realOpen2 = window.open;
    window.open = (u, ...rest) => { asyncOpened.push(String(u)); return null; };
    const asyncBtn = rows.find(r => /Async Report/.test(r.textContent))?.querySelector('.rep-actions .btn.primary');
    asyncBtn?.click();
    const asyncUntil = Date.now() + 6000;
    while (asyncOpened.length === 0 && Date.now() < asyncUntil) await sleep(150);
    window.open = realOpen2;
    const asyncUrl = asyncOpened[0] || '';
    check('asyncDownload report downloads via a queued session id',
      asyncUrl.startsWith('/Services/Reports/Download?') && !asyncUrl.includes('[object Promise]'),
      { url: asyncUrl.slice(0, 140) });

    const newErrors = (window.__cctErrors || []).slice(errorsBefore.length);
    check('the reports page rendered without a runtime error', newErrors.length === 0,
      { errors: newErrors.slice(0, 4) });

    report.ok = report.checks.every(c => c.pass);
  } catch (err) {
    report.error = String(err && err.stack ? err.stack : err).slice(0, 900);
  }
  done(report);
})();
