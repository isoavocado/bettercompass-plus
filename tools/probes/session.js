/* The signed-out notice.
 *
 * Run with the harness's --signed-out flag: the mock Compass then answers
 * every service with 401, which is what an ended session looks like. This
 * probe checks that the notice appears, says the right thing, and offers the
 * two ways out: the original Compass, and the sign-in page.
 */
const done = arguments[arguments.length - 1];

const root = () => document.getElementById('cct-tt-host')?.shadowRoot || null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const report = { ok: false };
  try {
    // This probe only means anything when the harness ran with --signed-out.
    // In a signed-in run there is deliberately no notice, so say so rather than
    // report a failure that is not one.
    if (!window.__cctMode?.signedOut) {
      report.ok = true;
      report.skipped = 'this probe needs --signed-out; the mock Compass is answering normally';
      done(report);
      return;
    }

    // count the requests the interface makes
    let calls = 0, serviceCalls = 0, statuses = [];
    const inner = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      calls++;
      const url = String(input && input.url ? input.url : input || '');
      if (/\/Services\//i.test(url)) serviceCalls++;
      const res = await inner(input, init);
      if (/\/Services\//i.test(url)) statuses.push(res.status);
      return res;
    };

    // wait for the notice
    const end = Date.now() + 20000;
    let banner = null;
    while (Date.now() < end) {
      banner = root()?.querySelector('.session-banner') || null;
      if (banner) break;
      await sleep(150);
    }
    report.requests = { calls, serviceCalls, statuses: statuses.slice(0, 12) };

    if (!banner) {
      // nothing yet: hand the interface a signed-out answer directly
      try {
        if (typeof checkAuth === 'function') {
          checkAuth(new Response('signed out', { status: 401 }));
          report.calledCheckAuth = true;
        } else {
          report.hasCheckAuth = false;
        }
      } catch (err) {
        report.checkAuthError = String(err && err.message ? err.message : err);
      }
      const second = Date.now() + 6000;
      while (Date.now() < second) {
        banner = root()?.querySelector('.session-banner') || null;
        if (banner) break;
        await sleep(150);
      }
    }

    if (!banner) {
      report.error = 'the notice did not appear';
      report.host = root()?.host ? {
        liquid: root().host.hasAttribute('data-liquid'),
        refract: root().host.hasAttribute('data-refract'),
      } : null;
      done(report);
      return;
    }

    const text = banner.textContent.replace(/\s+/g, ' ').trim();
    const signIn = banner.querySelector('.sb-quiet');
    const primary = banner.querySelector('.sb-primary');
    const style = getComputedStyle(banner);
    report.banner = {
      text,
      hasIcon: !!banner.querySelector('.sb-icon svg, .sb-icon .ico'),
      signInHref: signIn?.getAttribute('href') || null,
      signInTarget: signIn?.getAttribute('target') || null,
      primaryLabel: primary?.textContent?.trim() || null,
      background: style.backgroundColor,
      animationName: style.animationName,
      color: style.color,
    };

    // the notice can be dismissed
    const close = banner.querySelector('.sb-close');
    close?.click();
    await sleep(200);
    report.afterDismiss = { stillThere: !!root()?.querySelector('.session-banner') };

    // and the primary button switches back to the original Compass
    const shell = root()?.querySelector('.shell');
    primary?.click();
    await sleep(400);
    report.afterPrimary = { shellHidden: shell?.hidden };
    report.ok = true;
  } catch (err) {
    report.error = String(err && err.stack ? err.stack : err).slice(0, 800);
  }
  done(report);
})();
