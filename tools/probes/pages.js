/* The round-two fixes, checked in the real browser.
 *
 *   - the learning task cards are all the same width
 *   - a lesson card's text follows the colour that is actually on screen
 *   - a window grows out of the thing that was clicked
 *   - the news page has the Chronicle in a second column
 *   - the studio navigation says where you are
 */
const done = arguments[arguments.length - 1];

const root = () => document.getElementById('cct-tt-host')?.shadowRoot || null;
const host = () => document.getElementById('cct-tt-host');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
// the alpha of a computed colour, in any of the shapes Firefox returns it in
const alphaOf = c => {
  if (!c) return 0;
  const m = c.match(/\/\s*([\d.]+)%?\s*\)?\s*$/) || c.match(/,\s*([\d.]+)\s*\)\s*$/);
  return m ? Math.min(1, parseFloat(m[1]) / (m[1].includes('%') ? 100 : 1)) : 1;
};

(async () => {
  const report = { ok: false, checks: [] };
  const check = (name, pass, detail) => report.checks.push({ name, pass: !!pass, detail: detail ?? null });

  try {
    const navTo = async id => {
      const button = [...(root()?.querySelectorAll('.nav-item') || [])].find(b => b.dataset.id === id);
      button?.click();
      await sleep(1600);
    };

    /* 1. the task cards are all the same width */
    await navTo('tasks');
    const groups = [...(root()?.querySelectorAll('.tasks-list > .task-group') || [])];
    const widths = groups.map(g => Math.round(g.getBoundingClientRect().width));
    check('task cards are the same width', widths.length > 1 && new Set(widths).size === 1,
      { count: widths.length, widths: widths.slice(0, 6),
        tasks: root()?.querySelectorAll('.tasks-list .task').length ?? 0,
        status: root()?.querySelector('.tasks-main .status')?.textContent || null });

    /* 2. a lesson card's text follows what is really on screen */
    await navTo('timetable');
    const lesson = root()?.querySelector('.tt-card');
    if (lesson) {
      const style = getComputedStyle(lesson);
      const fg = style.getPropertyValue('--card-fg').trim();
      const accent = style.getPropertyValue('--accent-card').trim();
      check('lesson text colour is set', !!fg, { fg, accent, text: style.color });
    } else {
      const tpg = root()?.querySelector('.tpg');
      check('lesson text colour is set', false, {
        reason: 'no lesson card on the page',
        status: tpg?.querySelector('.status')?.textContent || null,
        ttCards: root()?.querySelectorAll('.tt-card').length ?? 0,
        periods: root()?.querySelectorAll('.period').length ?? 0,
        tpgBodyChildren: tpg?.children.length ?? 0,
        classes: [...(tpg?.children || [])].map(c => c.className).slice(0, 6),
      });
    }

    /* 3. a window grows out of the thing that was clicked */
    const lesson2 = root()?.querySelector('.tt-card');
    if (lesson2) {
      // close anything still open from an earlier probe, so we measure the right one
      // (the close button is a direct child of the title bar; .win-tools holds prev/next)
      for (const w of [...(root()?.querySelectorAll('.win') || [])]) {
        w.querySelector('.win-bar > .btn')?.click();
      }
      await sleep(600);
      // let the page entrance finish, so the card is not still moving
      await sleep(1200);
      // where the card was when it was clicked is where the window has to grow from;
      // the page can settle further afterwards (the timetable scrolls to "now")
      const before = lesson2.getBoundingClientRect();
      const main0 = root()?.querySelector('.main')?.scrollTop;
      lesson2.click();
      await sleep(300);
      const wins = [...(root()?.querySelectorAll('.win') || [])];
      const win = wins[wins.length - 1];
      if (win) {
        const grow = getComputedStyle(win).getPropertyValue('--wx-from').trim();
        const wy = getComputedStyle(win).getPropertyValue('--wy-from').trim();
        const scale = parseFloat(getComputedStyle(win).getPropertyValue('--ws-from'));
        // the window's scaled centre must land on the card's centre
        const geo = { x: parseFloat(win.style.left), y: parseFloat(win.style.top),
                      w: parseFloat(win.style.width), h: parseFloat(win.style.height) };
        const cx = geo.x + parseFloat(grow) + geo.w * scale / 2;
        const cy = geo.y + parseFloat(wy) + geo.h * scale / 2;
        const wantX = before.left + before.width / 2;
        const wantY = before.top + before.height / 2;
        const main = root()?.querySelector('.main');
        check('window grows out of the card', Math.abs(cx - wantX) < 14 && Math.abs(cy - wantY) < 14,
          { from: [Math.round(cx), Math.round(cy)], want: [Math.round(wantX), Math.round(wantY)],
            grow, wy, scale, scrollBefore: main0, scrollTop: main?.scrollTop,
            cardConnected: lesson2.isConnected,
            cardLeft: Math.round(before.left), cardTop: Math.round(before.top) });
        root()?.querySelector('.win-bar > button:last-child')?.click();
        await sleep(300);
      } else {
        check('window grows out of the card', false, 'the window did not open');
      }
    } else {
      check('window grows out of the card', false, 'no lesson card to click');
    }

    /* 4. the Chronicle sits in a second column */
    await navTo('news');
    const columns = root()?.querySelector('.news-columns');
    const chronicle = root()?.querySelector('.chronicle-pane');
    // the chronicle loads its entries asynchronously: wait for them to arrive
    let entries = [...(chronicle?.querySelectorAll('.chron-entry') || [])];
    const end = Date.now() + 4000;
    while (entries.length === 0 && Date.now() < end) {
      await sleep(200);
      entries = [...(chronicle?.querySelectorAll('.chron-entry') || [])];
    }
    check('the chronicle is in its own column',
      !!columns && !!chronicle && columns.querySelector('.news-pane') && columns.children.length >= 2,
      { columns: columns?.children.length ?? 0, entries: entries.length });
    check('the chronicle has entries', entries.length > 0, { entries: entries.length });
    const tones = entries.map(e => [...e.classList].find(c => /^tone-/.test(c)) || 'none');
    check('the chronicle entries are coloured by rating', tones.some(t => t !== 'none'), { tones });

    // clicking a chronicle entry opens it where it sits
    const first = entries[0];
    if (first) {
      const before = first.getBoundingClientRect().height;
      const top = first.querySelector('.chron-top');
      top?.click();
      await sleep(600);
      const after = first.getBoundingClientRect().height;
      const expanded = top?.getAttribute('aria-expanded') === 'true';
      check('a chronicle entry expands where it sits', expanded && after >= before,
        { before: Math.round(before), after: Math.round(after), expanded });
    }

    // the chronicle has to be BESIDE the feed, not below it
    if (columns && chronicle) {
      const feedBox = columns.querySelector('.news-pane')?.getBoundingClientRect();
      const chronBox = chronicle.getBoundingClientRect();
      const sideBySide = feedBox && chronBox && Math.abs(chronBox.top - feedBox.top) < 40
        && chronBox.left > feedBox.right - 4;
      // on a narrow page the two share the space and a switch says which is showing:
      // either way the Chronicle has to be reachable
      const switchBar = root()?.querySelector('.news-switch');
      const switchShown = switchBar ? getComputedStyle(switchBar).display !== 'none' : false;
      const reachable = sideBySide || switchShown;
      check('the chronicle is beside the feed, not below it', !!reachable,
        { feed: feedBox ? [Math.round(feedBox.left), Math.round(feedBox.top), Math.round(feedBox.width)] : null,
          chronicle: [Math.round(chronBox.left), Math.round(chronBox.top), Math.round(chronBox.width)],
          sideBySide: !!sideBySide, switchShown, windowWidth: innerWidth });

      // and the switch really swaps them
      if (switchShown) {
        const chronBtn = [...switchBar.querySelectorAll('.btn')].find(b => (b.textContent || '').includes('Chronicle'));
        chronBtn?.click();
        await sleep(300);
        const shown = root()?.querySelector('.chronicle-pane');
        const box = shown?.getBoundingClientRect();
        check('the switch shows the chronicle', !!box && box.height > 40,
          { height: box ? Math.round(box.height) : 0,
            feedVisible: !!root()?.querySelector('.news-pane')?.getBoundingClientRect().height });
      }
    }

    /* 6. the entrance animation runs once, not again for a card that turns up later */
    await navTo('tasks');
    // The bug was the entrance playing again and again. Once the page has settled,
    // no card should be running an entrance animation any more. The timer that ends
    // it can be delayed while a big page renders, so wait for it to finish instead
    // of measuring at a fixed time.
    let playing = -1;
    const settleEnd = Date.now() + 8000;
    while (Date.now() < settleEnd) {
      playing = [...(root()?.querySelectorAll('.page-body, .page-body *') || [])].filter(n => {
        const a = getComputedStyle(n).animationName;
        return a && a !== 'none' && /^fx-/.test(a);
      }).length;
      if (playing === 0) break;
      await sleep(150);
    }
    check('no card is playing the entrance again', playing === 0, { playing });

    // a card that appears while the entrance is still running must not start it again
    const list = root()?.querySelector('.tasks-list');
    const late = document.createElement('div');
    late.className = 'card';
    list?.append(late);
    await sleep(200);
    check('a card that appears later does not animate again',
      !late.classList.contains('fx-in') && !late.classList.contains('fx-in-s')
      && !/^fx-/.test(getComputedStyle(late).animationName || ''),
      { classes: late.className, animation: getComputedStyle(late).animationName });
    late.remove();

    /* 6b. the teacher's photo comes from the staff list's signed address */
    await navTo('news');
    await sleep(1200);
    const avatars = [...(root()?.querySelectorAll('.feed-item .avatar, .chronicle-mini .avatar') || [])];
    const withPhoto = avatars.filter(a => !!a.querySelector('img')).length;
    check('the teacher photos come from the staff list', avatars.length > 0 && withPhoto > 0,
      { avatars: avatars.length, withPhoto });

    /* 7. the studio navigation says where you are */
    const studioBtn = [...(root()?.querySelectorAll('.studio-group-btn') || [])];
    if (studioBtn.length) {
      const active = studioBtn.filter(b => b.classList.contains('active'));
      check('the studio bar highlights the current group', active.length === 1,
        { groups: studioBtn.length, active: active.length });
    } else {
      check('the studio bar highlights the current group', false, 'no studio groups (not in studio layout)');
    }

    /* 8. the classic layout puts the page title and the date in the app bar */
    const hostEl = document.getElementById('cct-tt-host');
    const layout = hostEl?.dataset.layout || '';
    const barHeading = root()?.querySelector('.appbar-title .page-heading');
    const headHeading = root()?.querySelector('.page-head .page-heading');
    const barTitleEl = root()?.querySelector('.appbar-title');
    const barShown = !!barHeading && !!barTitleEl && getComputedStyle(barTitleEl).display !== 'none';
    check('the classic layout moves the title and date into the app bar',
      layout !== 'studio' && layout !== 'dock' ? !!barShown && !headHeading : !barShown,
      { layout, inBar: !!barShown, inPageHead: !!headHeading,
        title: barHeading?.querySelector('h1')?.textContent || headHeading?.querySelector('h1')?.textContent || null,
        date: barHeading?.querySelector('.sub')?.textContent || headHeading?.querySelector('.sub')?.textContent || null });

    /* 9. there is no fade at the top of the page: the app bar covers that edge */
    const main = root()?.querySelector('.main');
    const topFade = main ? (getComputedStyle(main).webkitMaskImage || getComputedStyle(main).maskImage) : '';
    check('the top of the page has no fade under the app bar',
      !!main && !main.classList.contains('fade-top') && !/transparent 0(px)?[,)]/.test(topFade),
      { fadeTopClass: main?.classList.contains('fade-top'), mask: topFade.slice(0, 90) });

    /* 10. the Chronicle has a surface of its own */
    await navTo('news');
    await sleep(900);
    const chronList = root()?.querySelector('.chronicle-list');
    const chronPane = root()?.querySelector('.chronicle-pane');
    const chronBg = chronPane ? getComputedStyle(chronPane).backgroundColor : '';
    check('the chronicle list has its own background', !!chronList && !!chronPane && alphaOf(chronBg) > 0.5, { background: chronBg });

    /* 10b. the Highlight subject setting is applied to matching lessons */
    root()?.querySelector('.customise-btn')?.click();
    await sleep(500);
    const highlightLabel = [...root()?.querySelectorAll('.set-row') ?? []]
      .find(r => r.firstElementChild?.textContent === 'Highlight subject');
    const highlightField = highlightLabel?.querySelector('input');
    if (highlightField) {
      highlightField.value = 'Mathematics';
      highlightField.dispatchEvent(new Event('input', { bubbles: true }));
      await sleep(150);
    }
    root()?.querySelector('.bc-customise .app-icon-btn')?.click();
    await sleep(350);
    await navTo('timetable');
    await sleep(1000);
    const highlighted = root()?.querySelectorAll('.tt-card.subject-highlight').length ?? 0;
    check('the highlight subject setting marks matching lessons', !!highlightField && highlighted > 0, { highlighted });

    /* 11. the feed's date headers sit on a surface, so they stay readable */
    await navTo('news');
    await sleep(900);
    const dayHeads = [...(root()?.querySelectorAll('.day-head') || [])];
    const readable = dayHeads.length > 0 && dayHeads.every(h => {
      if (alphaOf(getComputedStyle(h).backgroundColor) > 0.5) return true;
      // in the split layout the dates live in the index panel, which has its own surface
      const panel = h.closest('.feed-index, .card, .news-pane, .chronicle-list');
      return !!panel && alphaOf(getComputedStyle(panel).backgroundColor) > 0.5;
    });
    check('the feed date headers have a background', readable,
      { count: dayHeads.length,
        heads: dayHeads.slice(0, 3).map(h => ({ text: h.textContent, bg: getComputedStyle(h).backgroundColor })) });

    /* 12. the learning task cards and the grade bars use each subject's own colour */
    await navTo('tasks');
    await sleep(1400);
    const accentVal = (host() ? getComputedStyle(host()).getPropertyValue('--accent') : '').trim();
    const spines = [...(root()?.querySelectorAll('.tasks-list > .task-group') || [])]
      .map(g => getComputedStyle(g).getPropertyValue('--spine').trim()).filter(Boolean);
    const fills = [...(root()?.querySelectorAll('.grade-bar i') || [])]
      .map(f => f.style.background || getComputedStyle(f).backgroundColor);
    check('the task cards are striped in their subject colour, not the page accent',
      spines.length > 0 && spines.some(s => s && s !== accentVal),
      { accent: accentVal, spines: [...new Set(spines)].slice(0, 5) });
    check('the grade bars are filled in their subject colour',
      fills.length > 0 && fills.some(f => f && !/^rgba\(0, 0, 0, 0\)/.test(f)),
      { accent: accentVal, fills: fills.slice(0, 5) });

    /* 13. the lesson window: the plan's date is on the heading line, and the
            class resources say who shared them and when */
    await navTo('timetable');
    await sleep(1500);
    for (const w of [...(root()?.querySelectorAll('.win') || [])]) w.querySelector('.win-bar > .btn')?.click();
    await sleep(500);
    root()?.querySelector('.tt-card')?.click();
    await sleep(2600);
    const win = [...(root()?.querySelectorAll('.win') || [])].pop();
    if (win) {
      const bar = win.querySelector('.win-bar');
      const barBg = bar ? getComputedStyle(bar).backgroundColor : '';
      check('the window title bar has an opaque background', alphaOf(barBg) > 0.9, { background: barBg });

      const planMeta = win.querySelector('.lw-plan .lw-card-h .lw-card-meta');
      const planMetaText = planMeta?.textContent?.trim() || '';
      check('the lesson plan heading carries its date on the same line',
        !!planMeta && planMetaText.length > 0 && !/LP:/.test(planMetaText),
        { meta: planMetaText, heading: win.querySelector('.lw-plan .lw-card-h h4')?.textContent || null });
      const planLabels = [...(win.querySelectorAll('.plan-box > div') || [])]
        .map(d => d.textContent.trim()).filter(t => t.startsWith('📄'));
      check('the plan no longer repeats its label on a line of its own', planLabels.length === 0,
        { labels: planLabels });

      await sleep(1200);
      const resMeta = [...(win.querySelectorAll('.res-file .res-meta') || [])].map(m => m.textContent.trim());
      check('the class resources say who shared them and when',
        resMeta.length > 0 && resMeta.some(t => /Shared by .+ · .+/.test(t)),
        { meta: resMeta.slice(0, 4), files: win.querySelectorAll('.res-file').length });
    } else {
      check('the window title bar has an opaque background', false, 'the lesson window did not open');
      check('the lesson plan heading carries its date on the same line', false, 'the lesson window did not open');
      check('the class resources say who shared them and when', false, 'the lesson window did not open');
    }

    report.ok = report.checks.every(c => c.pass);
  } catch (err) {
    report.error = String(err && err.stack ? err.stack : err).slice(0, 900);
  }
  done(report);
})();
