/* Temporary probe: the Home page and the navigation highlight, once things have settled. */
const done = arguments[arguments.length - 1];
const root = () => document.getElementById('cct-tt-host')?.shadowRoot || null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  await sleep(3000);
  const r = root();
  const nav = r?.querySelector('.nav');
  const pill = nav?.querySelector('.nav-pill');
  const items = [...(nav?.querySelectorAll('.nav-item') || [])].map(b => {
    const cs = getComputedStyle(b);
    const box = b.getBoundingClientRect();
    return {
      id: b.dataset.id, hidden: b.hidden, active: b.classList.contains('active'),
      display: cs.display, color: cs.color, opacity: cs.opacity, visibility: cs.visibility,
      text: (b.textContent || '').trim(), rect: [Math.round(box.left), Math.round(box.top), Math.round(box.width), Math.round(box.height)],
    };
  });
  const pillBox = pill?.getBoundingClientRect();
  const pillStyle = pill ? getComputedStyle(pill) : null;
  const active = nav?.querySelector('.nav-item.active');

  const out = {
    hostAttrs: r?.host ? [...r.host.attributes].map(a => a.name + '=' + a.value) : [],
    navRect: nav ? (() => { const b = nav.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; })() : null,
    items,
    pill: pill ? {
      display: pillStyle.display, opacity: pillStyle.opacity, zIndex: pillStyle.zIndex,
      bg: pillStyle.backgroundColor, inlineOpacity: pill.style.opacity, inlineTransform: pill.style.transform,
      inlineWidth: pill.style.width, inlineHeight: pill.style.height,
      rect: pillBox ? [Math.round(pillBox.left), Math.round(pillBox.top), Math.round(pillBox.width), Math.round(pillBox.height)] : null,
    } : null,
    activeItem: active ? { id: active.dataset.id, rect: (() => { const b = active.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; })() } : null,
    pageBodyText: (r?.querySelector('.page-body')?.textContent || '').trim().slice(0, 200),
    pageBodyChildren: r?.querySelector('.page-body')?.children.length ?? 0,
    widgets: r?.querySelector('.widgets')?.children.length ?? 0,
  };
  out.ok = true;          // a diagnostic, not a check: it always succeeds
  done(out);
})();
