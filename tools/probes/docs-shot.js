/* Quick screenshot: go to School docs and capture the tree expanded. */
const done = arguments[arguments.length - 1];
const root = () => document.getElementById('cct-tt-host')?.shadowRoot || null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const r = root();
  const docsBtn = [...(r?.querySelectorAll('.nav-item') || [])].find(b => b.dataset.id === 'docs');
  if (docsBtn) docsBtn.click();
  await sleep(2200);
  // expand first folder if collapsed
  const head = r?.querySelector('.doc-tree .res-head');
  if (head && head.getAttribute('aria-expanded') !== 'true') head.click();
  await sleep(600);
  done({ ok: true });
})();
