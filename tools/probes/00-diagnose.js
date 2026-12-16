/* A first look at the page: is the extension there at all?
 *
 * Runs before the other probes (the file name sorts first) and reports what the
 * document looks like, so a broken harness is obvious straight away.
 */
const done = arguments[arguments.length - 1];

const host = document.getElementById('cct-tt-host');
const root = host?.shadowRoot || null;

done({
  ok: true,                                  // a diagnostic, not a check: it always succeeds
  url: location.href,
  hostInDocument: !!host,
  hostParent: host?.parentElement?.tagName || null,
  hasShadowRoot: !!root,
  shadowChildren: root ? [...root.children].map(c => c.tagName + '.' + (c.className || '')) : [],
  hasShell: !!root?.querySelector('.shell'),
  hasAppbar: !!root?.querySelector('.appbar'),
  hasMain: !!root?.querySelector('.main'),
  shellHidden: root?.querySelector('.shell')?.hidden ?? null,
  fabPresent: !!root?.querySelector('.fab'),
  fabText: root?.querySelector('.fab')?.textContent || null,
  documentChildren: [...document.documentElement.children].map(c => c.tagName + '#' + (c.id || '')),
  bodyChildren: [...document.body.children].map(c => c.tagName + '#' + (c.id || '') + '.' + (c.className || '')),
});
