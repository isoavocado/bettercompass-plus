/* Reproduce: turn on liquid glass, set refraction to 0 — cards should stay frosted,
 * not go completely clear. Captures backdrop-filter, background, and attributes.
 */
const done = arguments[arguments.length - 1];
const root = () => document.getElementById('cct-tt-host')?.shadowRoot || null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(fn, timeout = 6000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { let v = null; try { v = fn(); } catch { v = null; } if (v) return v; await sleep(80); }
  return null;
}
(async () => {
  const report = { ok: false };
  try {
    // enable liquid glass
    const r = root();
    if (!r) { report.error = 'no shadow root'; done(report); return; }
    r.querySelector('.customise-btn')?.click();
    await waitFor(() => r.querySelector('.bc-customise'), 5000);
    const tab = [...r.querySelectorAll('.set-tab')].find(b => (b.textContent || '').includes('Liquid glass'));
    if (tab) tab.click();
    await sleep(200);
    const wrap = [...r.querySelectorAll('label.row.check')].find(l => (l.textContent || '').includes('Turn on Liquid glass'));
    const box = wrap?.querySelector('input[type=checkbox]');
    if (box && !box.checked) { box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true })); }
    await sleep(400);

    // refraction strength -> 0
    const row = [...r.querySelectorAll('.set-row')].find(x => (x.firstElementChild?.textContent || '').trim() === 'Refraction strength');
    const input = row?.querySelector('input[type=range]');
    if (input) {
      input.value = '0';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    await sleep(900);
    r.querySelector('.bc-drawer-head .app-icon-btn')?.click();
    await sleep(700);

    const host = r.host;
    const cards = [...r.querySelectorAll('.card:not(.in-widget)')];
    const card = cards[0] || r.querySelector('.card');
    const cardStyle = card ? getComputedStyle(card) : null;
    report.attributes = {
      liquid: host.hasAttribute('data-liquid'),
      refract: host.hasAttribute('data-refract'),
      refractLive: host.hasAttribute('data-refract-live'),
    };
    report.variables = {
      '--lg-blur': getComputedStyle(host).getPropertyValue('--lg-blur').trim(),
      '--lg-a': getComputedStyle(host).getPropertyValue('--lg-a').trim(),
      '--lg-tint': getComputedStyle(host).getPropertyValue('--lg-tint').trim(),
    };
    report.card = card ? {
      backdropFilter: cardStyle.backdropFilter,
      backgroundColor: cardStyle.backgroundColor,
      opacity: cardStyle.opacity,
    } : null;
    report.glassCanvas = !!r.querySelector('.lg-layer');
    // PASS if card retains a blur backdrop-filter (frosted), FAIL if it's clear
    report.ok = !!(cardStyle && /blur\(/.test(cardStyle.backdropFilter) && parseFloat(getComputedStyle(host).getPropertyValue('--lg-blur')) > 0);
  } catch (err) {
    report.error = String(err && err.stack ? err.stack : err).slice(0, 600);
  }
  done(report);
})();
