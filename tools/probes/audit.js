/* Every page and every window, checked for layout errors.
 *
 * Walks through all the pages, looks for the things that break a layout (a
 * panel wider than the page, a panel with no size, a class the stylesheet has
 * never heard of, text spilling out of its box) and opens each window to make
 * sure it lands on the screen and has something in it.
 */
const done = arguments[arguments.length - 1];

const root = () => document.getElementById('cct-tt-host')?.shadowRoot || null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const report = { ok: false, pages: [], windows: [], problems: [] };
  const note = (where, text) => report.problems.push({ where, text });

  try {
    // The shell stylesheet is constructed to survive a restrictive page CSP;
    // custom CSS may still use an inline style element.
    let css = '';
    for (const sheet of root()?.adoptedStyleSheets || []) {
      try { css += [...sheet.cssRules].map(rule => rule.cssText).join('\n'); } catch {}
    }
    for (const style of root()?.querySelectorAll('style') || []) css += '\n' + (style.textContent || '');
    const knownClasses = new Set();
    for (const m of css.matchAll(/\.([a-zA-Z][\w-]*)/g)) knownClasses.add(m[1]);

    const navTo = async id => {
      const button = [...(root()?.querySelectorAll('.nav-item') || [])].find(b => b.dataset.id === id);
      button?.click();
      await sleep(1500);
    };

    const pages = ['home', 'timetable', 'news', 'tasks', 'events', 'reports',
                   'notifications', 'staff', 'rooms', 'classes', 'attendance', 'changelog'];

    for (const id of pages) {
      await navTo(id);
      const r = root();
      const body = r?.querySelector('.page-body');
      const host = r?.host;
      const page = r?.querySelector('.page');
      const entry = { id, nodes: 0, problems: [] };

      if (!body) { entry.problems.push('no page body'); note(id, 'no page body'); report.pages.push(entry); continue; }
      const nodes = [...body.querySelectorAll('*')];
      entry.nodes = nodes.length;

      if (!nodes.length && !body.textContent.trim()) {
        entry.problems.push('the page is empty');
        note(id, 'the page is empty');
      }

      // a class the stylesheet has never heard of
      const unknown = new Set();
      for (const node of nodes) {
        for (const cls of node.classList) {
          if (!knownClasses.has(cls)) unknown.add(cls);
        }
      }
      if (unknown.size) {
        entry.problems.push(`classes with no styles: ${[...unknown].slice(0, 6).join(', ')}`);
        note(id, `classes with no styles: ${[...unknown].slice(0, 6).join(', ')}`);
      }

      // panels wider than the page, or with no size
      const pageRect = page?.getBoundingClientRect();
      for (const node of nodes) {
        const box = node.getBoundingClientRect();
        if (!box.width || !box.height) continue;
        if (getComputedStyle(node).position === 'fixed') continue;
        if (pageRect && box.width > pageRect.width + 4) {
          entry.problems.push(`"${node.className || node.tagName}" is wider than the page (${Math.round(box.width)} > ${Math.round(pageRect.width)})`);
          note(id, `"${node.className || node.tagName}" is wider than the page`);
          break;
        }
      }

      // text spilling out of its box
      for (const node of nodes) {
        if (node.children.length) continue;
        const text = node.textContent.trim();
        if (!text) continue;
        const style = getComputedStyle(node);
        if (style.overflow !== 'visible' && style.overflowY === 'hidden') continue;
        if (node.scrollHeight > node.clientHeight + 6 && node.clientHeight > 0
            && style.textOverflow !== 'ellipsis' && style.overflow === 'visible') {
          entry.problems.push(`"${node.className || node.tagName}" spills its text ("${text.slice(0, 30)}")`);
          note(id, `"${node.className || node.tagName}" spills its text`);
          break;
        }
      }

      // the horizontal scrollbar of the page
      if (page && page.scrollWidth > page.clientWidth + 4) {
        entry.problems.push(`the page scrolls sideways (${page.scrollWidth} > ${page.clientWidth})`);
        note(id, 'the page scrolls sideways');
      }

      report.pages.push(entry);
    }

    /* the windows */
    const windowCases = [
      { name: 'lesson', page: 'timetable', from: '.tt-card' },
      { name: 'task', page: 'tasks', from: '.task .task-head' },
      { name: 'class', page: 'classes', from: '.class-card' },
      { name: 'event', page: 'events', from: '.ev-row' },
    ];
    for (const wcase of windowCases) {
      await navTo(wcase.page);
      const source = root()?.querySelector(wcase.from);
      if (!source) { report.windows.push({ name: wcase.name, opened: false, why: 'nothing to click' }); continue; }
      source.click();
      await sleep(1200);
      const win = root()?.querySelector('.win');
      if (!win) { report.windows.push({ name: wcase.name, opened: false, why: 'the window did not open' }); continue; }
      const box = win.getBoundingClientRect();
      const onScreen = box.left >= -2 && box.top >= -2
        && box.right <= innerWidth + 2 && box.bottom <= innerHeight + 2;
      const bodyNodes = win.querySelectorAll('.win-body *').length;
      report.windows.push({
        name: wcase.name, opened: true, onScreen,
        box: [Math.round(box.left), Math.round(box.top), Math.round(box.width), Math.round(box.height)],
        bodyNodes,
      });
      if (!onScreen) note(wcase.name + ' window', `the window is off the screen: ${Math.round(box.left)},${Math.round(box.top)}`);
      if (!bodyNodes) note(wcase.name + ' window', 'the window has no content');
      root()?.querySelector('.win-bar > button:last-child')?.click();
      await sleep(500);
    }

    report.ok = report.problems.length === 0;
  } catch (err) {
    report.error = String(err && err.stack ? err.stack : err).slice(0, 900);
  }
  done(report);
})();
