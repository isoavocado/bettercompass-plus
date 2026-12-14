/* Screenshot: settings panel switched to Frosted blur mode - refraction settings should hide. */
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
  r.querySelector('.customise-btn')?.click();
  await waitFor(() => r.querySelector('.bc-customise'), 5000);
  const tab = [...r.querySelectorAll('.set-tab')].find(b => (b.textContent || '').includes('Liquid glass'));
  if (tab) tab.click();
  await sleep(300);
  // switch to frosted mode
  const row = [...r.querySelectorAll('.set-row')].find(x => (x.firstElementChild?.textContent || '').trim() === 'Glass style');
  const s = row?.querySelector('select');
  if (s) { s.value = 'frosted'; s.dispatchEvent(new Event('change', { bubbles: true })); }
  await sleep(600);
  done({ ok: true });
})();
