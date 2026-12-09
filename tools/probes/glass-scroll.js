/* Does the glass stay with the cards while the page scrolls?
 *
 * Turns the glass on, goes to a page with cards, scrolls, and then works out
 * where the glass *should* be for each card: the canvas is drawn in document
 * space and moved on the compositor, so the glass for a card at (x, y) on
 * screen has to be at (x + scrollLeft, y + scrollTop) inside the canvas.
 */
const done = arguments[arguments.length - 1];

const root = () => document.getElementById('cct-tt-host')?.shadowRoot || null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const report = { ok: false, steps: [] };
  const note = (name, value) => report.steps.push({ name, value });

  try {
    // the glass on, through the real settings drawer
    const r0 = root();
    r0?.querySelector('.customise-btn')?.click();
    await sleep(600);
    const tabs = [...(r0?.querySelectorAll('.set-tab') || [])];
    tabs.find(t => (t.textContent || '').includes('Liquid glass'))?.click();
    await sleep(300);
    const toggle = [...(r0?.querySelectorAll('label.row.check') || [])]
      .find(l => (l.textContent || '').includes('Turn on Liquid glass'));
    const box = toggle?.querySelector('input[type=checkbox]');
    if (box && !box.checked) { box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true })); }
    await sleep(600);
    r0?.querySelector('.bc-drawer-head .app-icon-btn')?.click();
    await sleep(800);

    const r = root();
    const host = r?.host;
    const canvas = r?.querySelector('.lg-layer');
    const main = r?.querySelector('.main');
    note('glass', { live: host?.hasAttribute('data-refract-live'), canvas: !!canvas });

    const navTo = async id => {
      [...(r?.querySelectorAll('.nav-item') || [])].find(b => b.dataset.id === id)?.click();
      await sleep(1800);
    };

    for (const page of ['tasks', 'timetable', 'home']) {
      await navTo(page);
      const scroller = root()?.querySelector('.main');
      if (!scroller) continue;
      scroller.scrollTop = Math.min(420, Math.max(0, scroller.scrollHeight - scroller.clientHeight));
      await sleep(500);
      scroller.scrollTop += 10;                      // a small nudge, like a real scroll
      await sleep(600);

      const wrap = root()?.querySelector('.lg-wrap');
      const cv = root()?.querySelector('.lg-layer');
      const transform = cv ? getComputedStyle(cv).transform : '';
      const clip = wrap ? getComputedStyle(wrap).clipPath : '';
      const st = scroller.scrollTop;
      const sl = scroller.scrollLeft;

      // for every card that is see-through, the glass has to be drawn where the card is
      const cards = [...(root()?.querySelectorAll('.main .card:not(.in-widget)') || [])];
      const problems = [];
      for (const card of cards) {
        const box = card.getBoundingClientRect();
        if (box.bottom < 0 || box.top > innerHeight || !box.width) continue;
        const style = getComputedStyle(card);
        const seeThrough = style.backgroundColor === 'rgba(0, 0, 0, 0)' || style.backgroundColor === 'transparent';
        if (!seeThrough) continue;                 // it still has its own CSS glass: fine
        // where the canvas must hold the glass for this card
        const wantX = Math.round((box.left + sl) * (window.devicePixelRatio || 1));
        const wantY = Math.round((box.top + st) * (window.devicePixelRatio || 1));
        const canvasH = cv ? cv.getBoundingClientRect().height : 0;
        const past = wantY > canvasH;
        if (past) problems.push({ card: card.className, wantY, canvasH, why: 'the card is past the bottom of the canvas' });
      }
      note(page, {
        scrollTop: st, transform, clip,
        canvasSize: cv ? [cv.width, cv.height, Math.round(cv.getBoundingClientRect().height)] : null,
        seeThroughCards: cards.length, problems: problems.slice(0, 4),
      });

      // how tall is the page, and what is making it that tall?
      if (page === 'tasks') {
        const heights = {};
        for (const sel of ['.page', '.page-body', '.tasks-split', '.tasks-side', '.tasks-main',
                           '.tasks-list', '.task-group', '.tg-body', '.task', '.grades-card']) {
          const node = root()?.querySelector(sel);
          if (node) heights[sel] = Math.round(node.getBoundingClientRect().height);
        }
        const groups = [...(root()?.querySelectorAll('.tasks-list > .task-group') || [])]
          .map(g => Math.round(g.getBoundingClientRect().height));
        // the computed styles of the chain, to see who is stretching it
        const chain = {};
        for (const sel of ['.tasks-list', '.task-group', '.tg-body', '.task']) {
          const node = root()?.querySelector(sel);
          if (!node) continue;
          const st = getComputedStyle(node);
          chain[sel] = {
            display: st.display, flexDirection: st.flexDirection, alignItems: st.alignItems,
            height: st.height, maxHeight: st.maxHeight, minHeight: st.minHeight,
            flex: st.flex, gridTemplateRows: st.gridTemplateRows, overflowY: st.overflowY,
            position: st.position, contain: st.contain,
          };
        }
        note('tasks-heights', {
          scrollHeight: scroller.scrollHeight, clientHeight: scroller.clientHeight,
          heights, groupHeights: groups.slice(0, 4), groupCount: groups.length, chain,
        });

        // the sticky grades pane cannot be drawn on the moving canvas: it must keep its CSS glass
        const stickyPane = root()?.querySelector('.tasks-side .grades-card');
        note('sticky-pane', {
          found: !!stickyPane,
          position: stickyPane ? getComputedStyle(stickyPane.parentElement).position : null,
          dataGlassCss: stickyPane?.hasAttribute('data-glass-css') ?? null,
          background: stickyPane ? getComputedStyle(stickyPane).backgroundColor : null,
          backdrop: stickyPane ? getComputedStyle(stickyPane).backdropFilter : null,
        });

        // what is inside the first task body?
        const body = root()?.querySelector('.tg-body');
        if (body) {
          const kids = [...body.children].map(k => ({
            tag: k.tagName, cls: k.className,
            offsetHeight: k.offsetHeight, scrollHeight: k.scrollHeight,
            rect: Math.round(k.getBoundingClientRect().height),
            childCount: k.children.length,
          }));
          note('tg-body', {
            clientHeight: body.clientHeight, scrollHeight: body.scrollHeight,
            childCount: body.children.length, kids: kids.slice(0, 4),
            bodyStyle: body.getAttribute('style'),
          });
        }
      }
      scroller.scrollTop = 0;
      await sleep(300);
    }
    // leave the Learning tasks page on screen, scrolled, so the screenshot shows the glass in place
    await navTo('tasks');
    const last = root()?.querySelector('.main');
    if (last) { last.scrollTop = 420; await sleep(700); }
    report.ok = true;
  } catch (err) {
    report.error = String(err && err.stack ? err.stack : err).slice(0, 900);
  }
  done(report);
})();
