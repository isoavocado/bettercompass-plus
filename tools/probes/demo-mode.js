/* Demo mode: enable it via settings store, then check the extension still loads with the custom-view toggle. */
const done = arguments[arguments.length - 1];

const root = () => document.getElementById('cct-tt-host')?.shadowRoot || null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const report = { ok: false, checks: [] };
  const check = (name, pass, detail) => report.checks.push({ name, pass: !!pass, detail: detail ?? null });

  try {
    // Wait for the extension to mount
    const end = Date.now() + 25000;
    let mounted = false;
    while (Date.now() < end) {
      const r = root();
      if (r?.querySelector('.appbar') && r?.querySelector('.main')) {
        mounted = true;
        break;
      }
      await sleep(200);
    }
    check('the extension mounts in demo mode', mounted, { root: !!root() });

    if (mounted) {
      const fab = root()?.querySelector('.fab');
      const shell = root()?.querySelector('.shell');
      check('the custom-view toggle (FAB) is present', !!fab, { fab: !!fab });
      check('the shell is visible (extension active)', shell ? shell.hidden === false : false,
        { shell: !!shell, shellHidden: shell?.hidden });
      // Check --z is not extreme
      let z = '';
      try { z = shell ? getComputedStyle(shell).getPropertyValue('--z') || '' : ''; } catch {}
      check('UI scale is sane (<= 3x)', z ? parseFloat(z) <= 3 : true, { z });
    }

    report.ok = mounted && report.checks.every(c => c.pass);
  } catch (err) {
    report.error = String(err?.stack || err);
  }
  done(report);
})();
