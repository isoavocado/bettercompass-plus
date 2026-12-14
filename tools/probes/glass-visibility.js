/* Glass visibility diagnostic: checkered backdrop, frosted mode.
 * Screenshots every page + card styles, reports backdrop-filter and background.
 */
const done = arguments[arguments.length - 1];
const root = () => document.getElementById('cct-tt-host')?.shadowRoot || null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(fn, timeout = 6000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { let v = null; try { v = fn(); } catch { v = null; } if (v) return v; await sleep(80); }
  return null;
}
async function openGlass(mode) {
  const r = root();
  r.querySelector('.customise-btn')?.click();
  await waitFor(() => r.querySelector('.bc-customise'), 5000);
  const tab = [...r.querySelectorAll('.set-tab')].find(b => (b.textContent || '').includes('Liquid glass'));
  if (tab) tab.click();
  await sleep(200);
  const wrap = [...r.querySelectorAll('label.row.check')].find(l => (l.textContent || '').includes('Turn on Liquid glass'));
  const box = wrap?.querySelector('input[type=checkbox]');
  if (box && !box.checked) { box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true })); }
  await sleep(300);
  // Set Glass style toggle
  const row = [...r.querySelectorAll('.set-row')].find(x => (x.firstElementChild?.textContent || '').trim() === 'Glass style');
  if (row) {
    const s = row.querySelector('select');
    if (s) { s.value = mode; s.dispatchEvent(new Event('change', { bubbles: true })); }
  }
  await sleep(500);
  r.querySelector('.bc-drawer-head .app-icon-btn')?.click();
  await sleep(600);
}
const PAGES = ['home', 'timetable', 'news', 'tasks', 'events', 'reports', 'notifications', 'staff', 'rooms', 'classes', 'attendance', 'docs', 'changelog'];
(async () => {
  const report = { ok: false, pages: [] };
  try {
    // checkerboard background
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    const s = 32;
    for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 8; xx++) { x.fillStyle = (xx + yy) % 2 ? '#152449' : '#e9edf6'; x.fillRect(xx * s, yy * s, s, s); }
    await browser.storage.local.set({ bgImage: c.toDataURL('image/png') });
    await sleep(400);

    await openGlass('frosted');
    const r = root();
    const host = r.host;
    const hostCS = getComputedStyle(host);

    // navTo helper
    async function navTo(id) {
      const btn = [...(r?.querySelectorAll('.nav-item') || [])].find(b => b.dataset.id === id);
      if (btn) btn.click();
      await sleep(1400);
    }

    for (const page of PAGES) {
      await navTo(page);
      await sleep(700);
      const rr = root();
      const cards = [...rr.querySelectorAll('.card:not(.in-widget)')];
      const card = cards[0] || rr.querySelector('.card');
      const cardCS = card ? getComputedStyle(card) : null;
      const nav = rr.querySelector('.nav');
      const navCS = nav ? getComputedStyle(nav) : null;
      report.pages.push({
        page,
        host: {
          'data-liquid': host.hasAttribute('data-liquid'),
          'data-glass-frosted': host.hasAttribute('data-glass-frosted'),
          'data-refract': host.hasAttribute('data-refract'),
          'data-refract-live': host.hasAttribute('data-refract-live'),
        },
        cardCount: cards.length,
        card: card ? {
          tagName: card.tagName,
          className: card.className,
          backgroundColor: cardCS?.backgroundColor,
          backdropFilter: cardCS?.backdropFilter,
          webkitBackdropFilter: cardCS?.webkitBackdropFilter,
          opacity: cardCS?.opacity,
          visibility: cardCS?.visibility,
        } : null,
        nav: nav ? { backgroundColor: navCS?.backgroundColor, backdropFilter: navCS?.backdropFilter } : null,
      });
    }
    report.ok = true;
  } catch (err) {
    report.error = String(err && err.stack ? err.stack : err).slice(0, 600);
  }
  done(report);
})();
