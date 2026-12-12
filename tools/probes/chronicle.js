/* The Chronicle redesign, checked in the real browser.
 *
 *   - the Chronicle is a timeline, not a column of news items
 *   - each entry has a dot on the rail, in the rating's colour
 *   - the title, the points, the date and the author are all there
 *   - an entry opens in place
 *   - the lesson window has the same entries in a panel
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

    /* 1. the news page's Chronicle */
    await navTo('news');
    const pane = root()?.querySelector('.chronicle-pane');
    const days = [...(pane?.querySelectorAll('.chron-day-group') || [])];
    const entries = [...(pane?.querySelectorAll('.chron-entry') || [])];
    check('the Chronicle is a timeline', !!pane && days.length > 0 && entries.length > 0,
      { days: days.length, entries: entries.length });

    /* 2. the old news-item markup is gone */
    const legacy = pane?.querySelectorAll('.chronicle-item, .chronicle-mini, .chronicle-item-wrap, .feed-item').length ?? 0;
    check('the Chronicle no longer uses the news item markup', legacy === 0, { legacy });

    /* 3. every entry has a dot on the rail, outside the card */
    const dots = entries.map(e => e.querySelector('.chron-dot'));
    const dotsOnRail = entries.every((e, i) => {
      const d = dots[i], r = d?.getBoundingClientRect(), c = e.getBoundingClientRect();
      return !!r && !!c && r.right <= c.left + 2 && r.width >= 8;
    });
    check('each entry has its dot on the rail', dotsOnRail,
      { dots: dots.filter(Boolean).length, entries: entries.length });

    /* 4. the rating gives the entry its colour */
    const tones = entries.map(e => [...e.classList].find(c => /^tone-/.test(c)) || null);
    check('each entry is coloured by its rating',
      tones.every(t => ['tone-ok', 'tone-warn', 'tone-bad', 'tone-none'].includes(t)),
      { tones: [...new Set(tones)] });
    const dotColours = entries.map((e, i) => getComputedStyle(dots[i]).backgroundColor);
    check('the dots take the rating colour', new Set(dotColours).size > 1, { colours: [...new Set(dotColours)] });

    /* 5. the title, the points, the date and the author are all there */
    const first = entries[0];
    const title = first?.querySelector('.chron-title')?.textContent?.trim() || '';
    const when = first?.querySelector('.chron-when')?.textContent?.trim() || '';
    const author = first?.querySelector('.chron-author')?.textContent?.trim() || '';
    check('the entry shows its title, date and author', !!title && !!when && !!author,
      { title, when, author });
    const points = [...pane.querySelectorAll('.chron-points')].map(p => p.textContent.trim());
    check('the points are shown', points.length > 0, { points: points.slice(0, 4) });

    /* 6. an entry opens in place */
    const top = first?.querySelector('.chron-top');
    const beforeH = first?.getBoundingClientRect().height ?? 0;
    const expandedBefore = top?.getAttribute('aria-expanded');
    top?.click();
    await sleep(600);
    const afterH = first?.getBoundingClientRect().height ?? 0;
    const expandedAfter = first?.querySelector('.chron-top')?.getAttribute('aria-expanded');
    const clamped = first?.querySelector('.chron-body')?.classList.contains('clamped') ?? false;
    check('an entry opens in place', expandedBefore !== expandedAfter && afterH >= beforeH,
      { expandedBefore, expandedAfter, beforeH: Math.round(beforeH), afterH: Math.round(afterH) });
    check('an open entry is not clipped', expandedAfter === 'true' && !clamped, { clamped });

    /* 7. the lesson window has the same entries */
    await navTo('timetable');
    const card = root()?.querySelector('.tt-card');
    if (card) {
      card.click();
      await sleep(2400);
      const win = [...(root()?.querySelectorAll('.win') || [])].pop();
      const panel = win?.querySelector('.lw-chronicle');
      const panelEntries = [...(win?.querySelectorAll('.lw-chronicle .chron-entry') || [])];
      check('the lesson window has a Chronicle panel', !!panel && panelEntries.length > 0,
        { panel: !!panel, entries: panelEntries.length,
          status: panel?.querySelector('.status')?.textContent || null });
      check('the panel entries are on the same timeline',
        panelEntries.every(e => e.querySelector('.chron-title') && e.querySelector('.chron-body')));
    } else {
      check('the lesson window has a Chronicle panel', false, 'no lesson card to click');
    }

    report.ok = report.checks.every(c => c.pass);
  } catch (err) {
    report.error = String(err?.stack || err);
  }
  done(report);
})();
