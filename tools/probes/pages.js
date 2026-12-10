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
        const after = lesson2.getBoundingClientRect();
        const wantX = after.left + after.width / 2;
        const wantY = after.top + after.height / 2;
        const main = root()?.querySelector('.main');
        check('window grows out of the card', Math.abs(cx - wantX) < 14 && Math.abs(cy - wantY) < 14,
          { from: [Math.round(cx), Math.round(cy)], want: [Math.round(wantX), Math.round(wantY)],
            grow, wy, scale,
            scrollTop: main?.scrollTop, cardConnected: lesson2.isConnected,
            cardLeft: Math.round(after.left), cardTop: Math.round(after.top) });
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
    const entries = [...(root()?.querySelectorAll('.chronicle-list .chronicle-item-wrap') || [])];
    check('the chronicle is in its own column',
      !!columns && !!chronicle && columns.querySelector('.news-pane') && columns.children.length >= 2,
      { columns: columns?.children.length ?? 0, entries: entries.length });
    check('the chronicle has entries', entries.length > 0, { entries: entries.length });
    const tones = entries.map(e => e.querySelector('.chronicle-mini')?.className.match(/tone-\w+/)?.[0] || 'none');
    check('the chronicle entries are coloured by rating', tones.some(t => t !== 'none'), { tones });

    // clicking a chronicle entry opens it where it sits
    const first = entries[0]?.querySelector('.chronicle-mini');
    if (first) {
      const before = entries[0].getBoundingClientRect().height;
      first.click();
      await sleep(600);
      const after = entries[0].getBoundingClientRect().height;
      const expanded = !!entries[0].querySelector('.chronicle-item .feed-body');
      check('a chronicle entry expands where it sits', expanded && after > before,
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
    // no card should be running an entrance animation any more.
    const playing = [...(root()?.querySelectorAll('.page-body, .page-body *') || [])].filter(n => {
      const a = getComputedStyle(n).animationName;
      return a && a !== 'none' && /^fx-/.test(a);
    }).length;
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

    report.ok = report.checks.every(c => c.pass);
  } catch (err) {
    report.error = String(err && err.stack ? err.stack : err).slice(0, 900);
  }
  done(report);
})();
