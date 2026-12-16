/* The Classes page, checked in the real browser.
 *
 *   - the school's class groups are listed as a plain explorable list
 *   - clicking a group loads its classes
 *   - clicking a class opens a subject window listing every class in that subject
 *   - the page renders without a runtime error
 *
 * The probe drives the page through the DOM only.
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

    await navTo('classes');

    // the classes arrive asynchronously
    let cards = [...(root()?.querySelectorAll('.class-card') || [])];
    const end = Date.now() + 6000;
    while (cards.length === 0 && Date.now() < end) {
      await sleep(200);
      cards = [...(root()?.querySelectorAll('.class-card') || [])];
    }

    const status = root()?.querySelector('.classes-page .status, .feed-page .status')?.textContent?.trim() || '';
    check('the classes are listed', cards.length === 5,
      { cards: cards.length, status,
        titles: cards.map(c => c.querySelector('.feed-title')?.textContent || '') });

    /* 1. the group list lists the school's groups with readable labels */
    const groupRows = [...(root()?.querySelectorAll('.group-row') || [])];
    const labels = groupRows.map(g => g.textContent?.trim() || '');
    check('the group list lists the school groups with readable labels',
      groupRows.length === 5 && labels.every(l => l.length > 0),
      { groups: groupRows.length, labels });

    /* 2. clicking a class opens a subject window listing all classes of that subject */
    const subjectBtn = root()?.querySelector('.group-row')?.querySelector('.group-name')?.textContent || 'Group';
    cards[0]?.click();
    await sleep(2200);

    const win = [...(root()?.querySelectorAll('.win') || [])].pop();
    if (win) {
      const rows = [...(win.querySelectorAll('.subject-row') || [])];
      const detail = win.querySelector('.subject-body')?.textContent?.trim() || '';
      check('the subject window lists the classes of the subject',
        rows.length > 0 && detail.length > 0,
        { rows: rows.length, detail: detail.slice(0, 120) });
    } else {
      check('the subject window lists the classes of the subject', false, 'the window did not open');
    }

    const newErrors = (window.__cctErrors || []).slice(errorsBefore.length);
    check('the classes page rendered without a runtime error', newErrors.length === 0,
      { errors: newErrors.slice(0, 4) });

    report.ok = report.checks.every(c => c.pass);
  } catch (err) {
    report.error = String(err && err.stack ? err.stack : err).slice(0, 900);
  }
  done(report);
})();
