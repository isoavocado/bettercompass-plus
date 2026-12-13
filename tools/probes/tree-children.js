/* Verify: the shared tree actually has children inside folder bodies, not just empty heads.
 * Also checks that the mode toggle (frosted/refraction) is present in Liquid glass settings.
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
    // go to docs
    const r = root();
    const docsBtn = [...(r?.querySelectorAll('.nav-item') || [])].find(b => b.dataset.id === 'docs');
    if (docsBtn) docsBtn.click();
    await sleep(2000);
    const tree = r?.querySelector('.doc-tree');
    if (!tree) { report.error = 'docs tree not found'; done(report); return; }

    const folders = [...tree.querySelectorAll('.res-folder')];
    const heads = [...tree.querySelectorAll('.res-head')];
    report.folderCount = folders.length;
    report.headCount = heads.length;

    // expand the first folder
    const firstHead = heads[0];
    if (!firstHead) { report.error = 'no folder heads'; done(report); return; }
    firstHead.click();
    await sleep(500);

    // find its body
    const firstFolder = folders[0];
    const body = firstFolder?.querySelector('.res-body');
    const bodyChildren = body ? [...body.children] : [];
    report.firstFolderBodyChildren = bodyChildren.length;
    report.firstFolderBodyTagNames = bodyChildren.map(c => c.tagName + '.' + c.className);

    // also check right-panel folder rows open the tree head (not the wrapper)
    const previewFolders = [...(r.querySelectorAll('.doc-row:not(.doc-file)') || [])];
    report.previewFolderRows = previewFolders.length;
    if (previewFolders.length) {
      previewFolders[0].click();
      await sleep(400);
      // after clicking, the tree should have expanded the folder
      report.afterRightPanelClick = {
        firstBodyHidden: body?.hidden ?? null,
        firstBodyChildCount: body?.children.length ?? 0,
      };
    }

    // mode toggle check
    r.querySelector('.customise-btn')?.click();
    await waitFor(() => r.querySelector('.bc-customise'), 5000);
    const tab = [...r.querySelectorAll('.set-tab')].find(b => (b.textContent || '').includes('Liquid glass'));
    if (tab) tab.click();
    await sleep(200);
    const modeRow = [...r.querySelectorAll('.set-row')].find(x => (x.firstElementChild?.textContent || '').trim() === 'Glass style');
    report.modeToggle = {
      present: !!modeRow,
      options: modeRow ? [...(modeRow.querySelectorAll('option') || [])].map(o => o.value + ': ' + o.textContent) : [],
    };
    r.querySelector('.bc-drawer-head .app-icon-btn')?.click();
    await sleep(300);

    report.ok = bodyChildren.length > 0 && report.modeToggle.present;
  } catch (err) {
    report.error = String(err && err.stack ? err.stack : err).slice(0, 600);
  }
  done(report);
})();
