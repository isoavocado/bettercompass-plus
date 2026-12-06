// A home widget you write yourself: your HTML and your CSS, drawn inside its own little shadow root so its styles stay
// inside it. Scripts, frames, forms and event handlers are removed (it is a card, not an app), links open in a new tab,
// and the theme's colour variables (--bg, --card, --text, --muted, --line, --accent, ...) are available to your CSS.

const CW_TAGS = new Set(('a abbr article aside b blockquote br caption cite code col colgroup dd del details div dl dt em figcaption figure footer ' +
  'h1 h2 h3 h4 h5 h6 header hr i img ins kbd li main mark nav ol p pre q s samp section small span strong sub summary sup table tbody td tfoot ' +
  'th thead time tr u ul var svg g path circle ellipse rect line polyline polygon text tspan defs lineargradient radialgradient stop').split(' '));
const CW_ATTRS = new Set(('class id style title lang dir role colspan rowspan datetime start alt width height loading viewbox fill stroke stroke-width ' +
  'stroke-linecap stroke-linejoin d cx cy r rx ry x y x1 y1 x2 y2 points transform opacity offset stop-color stop-opacity gradientunits ' +
  'preserveaspectratio text-anchor font-size font-weight fill-opacity xmlns').split(' '));

const cwCleanCss = css => String(css ?? '')
  .replace(/@import[^;{]*;?/gi, '').replace(/expression\s*\(/gi, '(').replace(/javascript:/gi, '')
  .replace(/-moz-binding\s*:[^;}]*/gi, '').replace(/behavior\s*:[^;}]*/gi, '')
  .replace(/url\(\s*(['"]?)\s*(?!https:|data:image\/(?:png|jpeg|gif|webp|svg\+xml)|#)[^)]*\)/gi, 'none')    // only https and image data URLs
  .slice(0, 20000);

// Rebuilds the HTML from an allow-list of tags and attributes. Returns a DocumentFragment.
function cwSanitise(html) {
  const doc = new DOMParser().parseFromString(`<body>${String(html ?? '').slice(0, 40000)}</body>`, 'text/html');
  let budget = 2500;
  const out = document.createDocumentFragment();
  const copy = (node, depth) => {
    if (budget-- <= 0 || depth > 40) return null;
    if (node.nodeType === 3) return document.createTextNode(node.nodeValue);
    if (node.nodeType !== 1) return null;
    const tag = node.localName.toLowerCase();
    if (!CW_TAGS.has(tag)) {                                  // unknown tag: keep its text and children, drop the tag itself
      if (['script', 'style', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'form', 'input', 'button', 'textarea', 'select', 'template', 'noscript'].includes(tag)) return null;
      const frag = document.createDocumentFragment();
      for (const c of node.childNodes) { const k = copy(c, depth + 1); if (k) frag.append(k); }
      return frag;
    }
    const ns = node.namespaceURI;
    const n = ns && ns !== 'http://www.w3.org/1999/xhtml' ? document.createElementNS(ns, node.localName) : document.createElement(tag);
    for (const a of node.attributes) {
      const name = a.name.toLowerCase(), v = a.value;
      if (name.startsWith('on')) continue;                    // no event handlers
      if (name === 'style') { n.setAttribute('style', cwCleanCss(v)); continue; }
      if (name === 'href' && tag === 'a') { if (/^(https?:|mailto:|#)/i.test(v.trim())) n.setAttribute('href', v.trim()); continue; }
      if (name === 'src' && tag === 'img') { if (/^(https:|data:image\/(png|jpeg|gif|webp);)/i.test(v.trim())) n.setAttribute('src', v.trim()); continue; }
      if (CW_ATTRS.has(name) || name.startsWith('aria-') || name.startsWith('data-')) n.setAttribute(a.name, v);
    }
    if (tag === 'a') { n.target = '_blank'; n.rel = 'noopener noreferrer'; }
    for (const c of node.childNodes) { const k = copy(c, depth + 1); if (k) n.append(k); }
    return n;
  };
  for (const c of doc.body.childNodes) { const k = copy(c, 0); if (k) out.append(k); }
  return out;
}

const CW_EXAMPLE = {
  html: `<div class="hero">
  <div class="big">Hello</div>
  <p>This is your own widget. Open the cog to change the HTML and the CSS.</p>
  <a href="https://example.com">A link</a>
</div>`,
  css: `.hero { padding: 4px; }
.big { font-size: 30px; font-weight: 700; color: var(--accent); }
p { color: var(--muted); margin: 6px 0 10px; }
a { color: var(--accent); }`,
};

Object.assign(WIDGETS, {
  custom: {
    label: 'Custom (HTML and CSS)', w: 4, minW: 2, h: 8, minH: 3,
    defaults: { html: CW_EXAMPLE.html, css: CW_EXAMPLE.css },
    fields: [
      { key: 'html', label: 'HTML', type: 'code', rows: 9 },
      { key: 'css', label: 'CSS', type: 'code', rows: 9 },
      { type: 'note', text: 'Scripts, frames and forms are removed. Your CSS stays inside this widget and can use the colour variables --bg, --card, --text, --muted, --line, --accent and --accent2.' },
      { type: 'button', label: 'Reset to the example', run: cfg => { cfg.html = CW_EXAMPLE.html; cfg.css = CW_EXAMPLE.css; } },
    ],
    render(body, cfg) {
      const host = el('div', 'cw');
      const root = host.attachShadow({ mode: 'open' });
      const base = document.createElement('style');
      base.textContent = ':host { display: block; min-height: 100%; color: var(--text); font: inherit; contain: layout paint; } * { box-sizing: border-box; } img, svg { max-width: 100%; }';
      const own = document.createElement('style');
      own.textContent = cwCleanCss(cfg.css);
      const stage = document.createElement('div');
      stage.className = 'cw-root';
      stage.append(cwSanitise(cfg.html));
      root.append(base, own, stage);
      body.append(host);
      return () => {};
    },
  },
});
