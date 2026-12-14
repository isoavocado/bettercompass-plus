/* Screenshot: settings panel showing Glass style toggle at top, refraction hidden in frosted mode. */
const done = arguments[arguments.length - 1];
const root = () => document.getElementById('cct-tt-host')?.shadowRoot || null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(fn, timeout = 6000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { let v = null; try { v = fn(); } catch { v = null; } if (v) return v; await sleep(80); }
  return null;
}
(async () => {
  const r = root();
  // open settings
  r.querySelector('.customise-btn')?.click();
  await waitFor(() => r.querySelector('.bc-customise'), 5000);
  const tab = [...r.querySelectorAll('.set-tab')].find(b => (b.textContent || '').includes('Liquid glass'));
  if (tab) tab.click();
  await sleep(800);
  done({ ok: true });
})();
