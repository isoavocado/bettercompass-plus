/* Full-sweep probe: every page and every window, over a checkered background,
 * with refraction ON and OFF.
 *
 * The probe installs window.__cctFullSweepSetup(scene) and returns the list of
 * scenes. The harness then calls the setup for each scene and screenshots it,
 * so every page/window gets a screenshot in both refraction states.
 */
const done = arguments[arguments.length - 1];

const root = () => document.getElementById('cct-tt-host')?.shadowRoot || null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(fn, timeout = 6000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    let v = null;
    try { v = fn(); } catch { v = null; }
    if (v) return v;
    await sleep(80);
  }
  return null;
}

// A crisp checkerboard, so any refraction is unmistakable: the lines bend at the
// glass rim when refraction is on, and blur softly when it is off.
function checkerDataUrl() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const s = 32;
  for (let yy = 0; yy < 8; yy++) {
    for (let xx = 0; xx < 8; xx++) {
      x.fillStyle = (xx + yy) % 2 ? '#152449' : '#e9edf6';
      x.fillRect(xx * s, yy * s, s, s);
    }
  }
  return c.toDataURL('image/png');
}

const PAGES = ['home', 'timetable', 'news', 'tasks', 'events', 'reports',
  'notifications', 'staff', 'rooms', 'classes', 'attendance', 'docs', 'changelog'];
const WINDOWS = [
  { name: 'lesson', page: 'timetable', from: '.tt-card' },
  { name: 'task', page: 'tasks', from: '.task .task-head' },
  { name: 'class', page: 'classes', from: '.class-card' },
  { name: 'event', page: 'events', from: '.ev-row' },
  { name: 'settings', drawer: true },
];

(async () => {
  const report = { ok: false };
  try {
    // 1. lay down the checkered background before any glass is turned on
    await browser.storage.local.set({ bgImage: checkerDataUrl() });
    await sleep(250);

    let currentMode = null;

    async function navTo(id) {
      const r = root();
      const btn = [...(r?.querySelectorAll('.nav-item') || [])].find(b => b.dataset.id === id);
      if (btn) btn.click();
      await sleep(1400);
    }

    async function setRefractionMode(mode) {
      const r = root();
      r.querySelector('.customise-btn')?.click();
      await waitFor(() => r.querySelector('.bc-customise'), 5000);
      const tab = [...r.querySelectorAll('.set-tab')].find(b => (b.textContent || '').includes('Liquid glass'));
      if (tab) tab.click();
      await sleep(200);
      const wrap = [...r.querySelectorAll('label.row.check')].find(l => (l.textContent || '').includes('Turn on Liquid glass'));
      const box = wrap?.querySelector('input[type=checkbox]');
      if (box && !box.checked) { box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true })); }
      await sleep(200);
      const row = [...r.querySelectorAll('.set-row')].find(x => (x.firstElementChild?.textContent || '').trim() === 'Refraction strength');
      const input = row?.querySelector('input[type=range]');
      if (input) {
        input.value = mode === 'on' ? '50' : '0';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await sleep(300);
      r.querySelector('.bc-drawer-head .app-icon-btn')?.click();
      await sleep(300);
      if (mode === 'on') {
        for (let i = 0; i < 100; i++) {
          if (r.host.hasAttribute('data-refract-live')) break;
          await sleep(50);
        }
      }
      await sleep(700);   // let the checkerboard bitmap load into the refraction scene
    }

    function snapshot(scene) {
      const r = root();
      if (!r) return { name: scene.name, error: 'no shadow root' };
      const host = r.host;
      const cards = [...r.querySelectorAll('.card:not(.in-widget)')];
      const card = cards[0] || r.querySelector('.card');
      const cardStyle = card ? getComputedStyle(card) : null;
      const win = r.querySelector('.win');
      const bg = r.querySelector('.bg-img');
      return {
        name: scene.name,
        mode: scene.mode,
        refractLive: host.hasAttribute('data-refract-live'),
        refractAttr: host.hasAttribute('data-refract'),
        liquidAttr: host.hasAttribute('data-liquid'),
        glassCanvas: !!r.querySelector('.lg-layer'),
        panels: cards.length,
        backdropFilter: cardStyle?.backdropFilter ?? null,
        cardBackground: cardStyle?.backgroundColor ?? null,
        backgroundImage: bg ? (getComputedStyle(bg).backgroundImage.slice(0, 40)) : null,
        windowOpen: !!win,
        windowTitle: win?.querySelector('h2')?.textContent ?? null,
        drawerOpen: !!r.querySelector('.bc-customise'),
      };
    }

    window.__cctFullSweepSetup = async (scene) => {
      try {
        if (scene.mode !== currentMode) {
          await setRefractionMode(scene.mode);
          currentMode = scene.mode;
        }
        const r = root();
        // close any open window from the previous scene
        const openWin = r?.querySelector('.win');
        if (openWin) {
          openWin.querySelector('.win-bar > button:last-child')?.click();
          await sleep(400);
        }
        // close the drawer if it is open from a settings scene
        if (r?.querySelector('.bc-customise')) {
          r.querySelector('.bc-drawer-head .app-icon-btn')?.click();
          await sleep(300);
        }
        if (scene.kind === 'page') {
          await navTo(scene.page);
        } else if (scene.drawer) {
          await navTo('home');
          r.querySelector('.customise-btn')?.click();
          await waitFor(() => r.querySelector('.bc-customise'), 5000);
        } else {
          await navTo(scene.page);
          const src = await waitFor(() => r.querySelector(scene.from), 6000);
          if (src) {
            src.click();
            await waitFor(() => r.querySelector('.win'), 5000);
          }
        }
        await sleep(700);
        return snapshot(scene);
      } catch (err) {
        return { name: scene.name, error: String(err && err.stack ? err.stack : err).slice(0, 400) };
      }
    };

    const scenes = [];
    for (const mode of ['on', 'off']) {
      for (const p of PAGES) scenes.push({ name: `${mode}-page-${p}`, kind: 'page', page: p, mode });
      for (const w of WINDOWS) scenes.push({ name: `${mode}-win-${w.name}`, kind: 'window', ...w, mode });
    }
    report.ok = true;
    report.scenes = scenes;
  } catch (err) {
    report.error = String(err && err.stack ? err.stack : err).slice(0, 600);
  }
  done(report);
})();
