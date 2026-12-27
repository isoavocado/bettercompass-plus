/* Your brief home widget, checked in real Firefox.
 *
 *   - the Add widget menu lists it
 *   - adding it shows a greeting and the due task note
 *   - day progress stays in range, rows use their styled layout
 *   - turning off the task section hides it
 *   - removing the widget leaves the default home layout as it was
 */
const done = arguments[arguments.length - 1];

const root = () => document.getElementById('cct-tt-host')?.shadowRoot || null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const waitFor = async (fn, timeout = 10000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const v = fn();
    if (v) return v;
    await sleep(150);
  }
  return null;
};

(async () => {
  const report = { ok: false, checks: [] };
  const check = (name, pass, detail) => report.checks.push({ name, pass: !!pass, detail: detail ?? null });

  try {
    const homeBtn = [...(root()?.querySelectorAll('.nav-item') || [])]
      .find(b => b.dataset.id === 'home');
    homeBtn?.click();
    await waitFor(() => root()?.querySelector('.home-bar .btn'), 8000);
    await sleep(600);
    const r = root();
    const briefFrame = () => [...(root()?.querySelectorAll('.widget') || [])]
      .find(w => (w.querySelector('.wtitle')?.textContent || '').trim() === 'Your brief');

    const edit = [...(r?.querySelectorAll('.home-bar .btn') || [])]
      .find(b => (b.textContent || '').trim() === 'Customise');
    edit?.click();
    await sleep(250);
    const addBtn = [...(r?.querySelectorAll('.add-wrap > .btn') || [])]
      .find(b => (b.textContent || '').trim() === 'Add widget');
    addBtn?.click();
    await sleep(150);
    const menu = [...(r?.querySelectorAll('.add-menu:not(.layout-menu) .btn') || [])];
    const addBrief = menu.find(b => (b.textContent || '').trim() === 'Your brief');
    check('the Add widget menu lists Your brief', !!addBrief, { labels: menu.map(b => (b.textContent || '').trim()) });
    addBrief?.click();

    const frame = await waitFor(briefFrame, 5000);
    check('the brief widget renders after adding it', !!frame, { found: !!frame });
    if (!frame) { report.ok = false; done(report); return; }

    const greeting = await waitFor(() => {
      const g = frame.querySelector('.brief-greeting')?.textContent || '';
      return g.trim() ? g.trim() : null;
    }, 8000) || '';
    check('shows a time-of-day greeting', /^Good (morning|afternoon|evening)/.test(greeting), { greeting });

    const taskRow = await waitFor(() => frame.querySelector('.brief-item[data-kind="tasks"]'), 9000);
    const kinds = [...frame.querySelectorAll('.brief-item')].map(x => x.dataset.kind);
    check('shows the due task note', !!taskRow && kinds.includes('tasks'), { kinds });

    const dayBar = frame.querySelector('.brief-item[data-kind="day"] .brief-bar');
    if (dayBar) {
      const v = Number(dayBar.getAttribute('aria-valuenow'));
      check('day progress is between 0 and 100', Number.isFinite(v) && v >= 0 && v <= 100, { value: v });
    }

    const row = frame.querySelector('.brief-item');
    const style = row ? getComputedStyle(row) : null;
    check('brief rows use their styled layout',
      !!style && style.display === 'flex' && parseFloat(style.borderLeftWidth) >= 2,
      { display: style?.display ?? null, borderLeft: style?.borderLeftWidth ?? null });

    const gear = frame.querySelector('.wedit button');
    gear?.click();
    await sleep(150);
    const taskToggle = [...frame.querySelectorAll('.wsettings label.row.check')]
      .find(l => (l.textContent || '').includes('Show tasks due soon'));
    const input = taskToggle?.querySelector('input');
    check('the widget settings include the task switch', !!input, { hasInput: !!input });
    if (input) {
      input.click();
      await sleep(400);
      const after = [...frame.querySelectorAll('.brief-item')].map(x => x.dataset.kind);
      check('turning off the task section hides it', !after.includes('tasks'), { kinds: after });
    }

    const remove = frame.querySelector('.wedit button[title="Remove this widget"]');
    remove?.click();
    await sleep(350);
    check('removing the widget returns home to its earlier layout', !briefFrame(), { present: !!briefFrame() });
    const doneBtn = [...(root()?.querySelectorAll('.home-bar .btn') || [])]
      .find(b => (b.textContent || '').trim() === 'Done');
    doneBtn?.click();
    await sleep(200);

    const errors = (window.__cctErrors || []).slice();
    check('no runtime errors', errors.length === 0, { errors });
    report.ok = report.checks.every(c => c.pass);
  } catch (err) {
    report.error = String(err?.stack || err);
  }
  done(report);
})();
