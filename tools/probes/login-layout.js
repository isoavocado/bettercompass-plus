/* The real sign-in page must remain debuggable: the saved custom-view preference is
 * restored, and a restrictive page CSP cannot strip the extension's own styles.
 * Run with: --path /login.aspx --enabled --restrict-csp --probe login-layout
 */
const done = arguments[arguments.length - 1];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// This probe's purpose is to check the sign-in page under a restrictive CSP.
const inCspMode = window.__cctMode?.restrictCsp;
const inSignedOutMode = window.__cctMode?.signedOut;
if (!inCspMode) {
  done({ ok: true, skipped: `login-layout needs --restrict-csp (ran as origin=${window.__cctMode?.origin ?? ''}, signedOut=${inSignedOutMode})` });
  return;
}

(async () => {
  const report = { ok: false, checks: [] };
  const check = (name, pass, detail) => report.checks.push({ name, pass: !!pass, detail: detail ?? null });
  try {
    const end = Date.now() + 10000;
    let host, root, shell;
    while (Date.now() < end) {
      host = document.getElementById('cct-tt-host');
      root = host?.shadowRoot;
      shell = root?.querySelector('.shell');
      if (shell && !shell.hidden) break;
      await sleep(100);
    }
    check('custom view restores on the sign-in page', !!shell && !shell.hidden,
      { present: !!shell, hidden: shell?.hidden, error: document.getElementById('cct-tt-error')?.textContent });
    if (!shell) { done(report); return; }

    // Confirm that this run really blocks the old inline-<style> path.
    const cspStyle = document.createElement('style');
    cspStyle.textContent = '.cct-csp-probe { display: none !important; }';
    const cspProbe = document.createElement('div');
    cspProbe.className = 'cct-csp-probe';
    root.append(cspStyle, cspProbe);
    const inlineDisplay = getComputedStyle(cspProbe).display;
    cspStyle.remove(); cspProbe.remove();
    check('the test page blocks the legacy inline stylesheet', inlineDisplay === 'block', { inlineDisplay });

    await sleep(600); // let the first entrance animation and icon refresh settle
    const nav = root.querySelector('.nav');
    const appbar = root.querySelector('.appbar');
    const home = root.querySelector('.nav .nav-item[data-id="home"]');
    const svg = home?.querySelector('svg');
    const shellRect = shell.getBoundingClientRect();
    const navStyle = getComputedStyle(nav);
    const appbarRect = appbar.getBoundingClientRect();
    const svgRect = svg?.getBoundingClientRect();
    check('the stylesheet is attached to the shadow root', root.adoptedStyleSheets.length > 0,
      { sheets: root.adoptedStyleSheets.length });
    check('navigation uses its flex layout under the restrictive CSP', navStyle.display === 'flex',
      { display: navStyle.display, flexDirection: navStyle.flexDirection });
    check('the shell covers the viewport', shellRect.width >= innerWidth - 1 && shellRect.height >= innerHeight - 1,
      { width: shellRect.width, height: shellRect.height, viewport: [innerWidth, innerHeight] });
    check('the app bar has its intended height', appbarRect.height >= 55 && appbarRect.height <= 75,
      { height: appbarRect.height });
    check('icons are constrained instead of using their natural SVG size', !!svgRect && svgRect.width > 0 && svgRect.height > 0 && svgRect.width <= 30 && svgRect.height <= 30,
      svgRect ? { width: svgRect.width, height: svgRect.height } : null);
    // the banner only exists when the mock Compass is answering 401
    if (inSignedOutMode) {
      check('the signed-out notice remains available for debugging', !!root.querySelector('.session-banner'));
    } else {
      report.checks.push({ name: 'the signed-out notice remains available for debugging', pass: true,
        detail: 'skipped: page not run as signed out' });
    }

    root.querySelector('.app-toggle')?.click();
    await sleep(150);
    check('Show original returns to the school login form', shell.hidden && document.body.inert === false);
    root.querySelector('.fab')?.click();
    await sleep(150);
    check('Custom view can be reopened', !shell.hidden && getComputedStyle(nav).display === 'flex');
    report.ok = report.checks.every(c => c.pass);
  } catch (err) {
    report.error = String(err?.stack || err);
  }
  done(report);
})();
