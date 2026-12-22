// Typed shared core for BetterCompass+. Built into content/bc-core.js as global BC.
// Keep this module free of extension permissions and UI state so it is easy to test.

export interface RichTextOptions {
  images?: boolean;
}

const RICH_DROP = new Set([
  'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'BUTTON',
  'SELECT', 'TEXTAREA', 'LINK', 'META', 'SVG', 'MATH', 'VIDEO', 'AUDIO',
  'CANVAS', 'NOSCRIPT', 'TEMPLATE', 'BASE',
]);

const RICH_KEEP = new Set([
  'P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'UL', 'OL', 'LI',
  'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'DIV', 'SPAN', 'HR', 'A',
  'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH',
]);

const MAX_RICH_DEPTH = 64;
const MAX_RICH_HTML = 2_000_000;
const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
const HTTP_PROTOCOLS = new Set(['http:', 'https:']);

function baseOrigin(origin?: string): string {
  if (origin) return origin;
  try { return globalThis.location?.origin || 'http://localhost'; }
  catch { return 'http://localhost'; }
}

export function htmlToText(html: unknown, doc?: Document): string {
  const source = String(html ?? '');
  try {
    const parsed = doc
      ? new (doc.defaultView?.DOMParser ?? DOMParser)().parseFromString(source, 'text/html')
      : new DOMParser().parseFromString(source, 'text/html');
    return (parsed.body?.textContent ?? '').replace(/\s+/g, ' ').trim();
  } catch {
    return source.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

export function safeUrl(href: unknown, origin?: string): string | null {
  try {
    const raw = String(href ?? '').trim();
    // eslint-disable-next-line no-control-regex -- reject ASCII control characters in URLs
    if (!raw || /[\u0000-\u001f\u007f]/.test(raw)) return null;
    const url = new URL(raw, baseOrigin(origin));
    return SAFE_PROTOCOLS.has(url.protocol) ? url.href : null;
  } catch { return null; }
}

export function sameOriginUrl(src: unknown, origin?: string): string | null {
  try {
    const raw = String(src ?? '').trim();
    // eslint-disable-next-line no-control-regex -- reject ASCII control characters in URLs
    if (!raw || /[\u0000-\u001f\u007f]/.test(raw)) return null;
    const base = baseOrigin(origin);
    const url = new URL(raw, base);
    return HTTP_PROTOCOLS.has(url.protocol) && url.origin === new URL(base).origin ? url.href : null;
  } catch { return null; }
}

// Service data may contain a shared web address. Compass sometimes prefixes it
// with "uri:" (for example "uri: https://forms.cloud.microsoft/link").
// Only HTTP(S) links are returned.
export function cleanLinkUrl(raw: unknown, origin?: string): string {
  let value = String(raw ?? '');
  if (value.startsWith('uri:')) value = value.slice(4).trimStart();
  try {
    const url = new URL(value, baseOrigin(origin));
    return HTTP_PROTOCOLS.has(url.protocol) ? url.href : '';
  } catch { return ''; }
}

// Link widget / task link input: add https:// when there is no scheme, then
// accept only HTTP(S). Never accept javascript:, data: or file:.
export function normaliseUrl(raw: unknown, origin?: string): string | null {
  let value = String(raw ?? '').trim();
  if (!value) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value}`;
  try {
    const url = new URL(value, baseOrigin(origin));
    return HTTP_PROTOCOLS.has(url.protocol) ? url.href : null;
  } catch { return null; }
}

// User custom CSS is applied inside the shadow root. Strip remote imports and
// legacy script hooks, and cap the size before it is put into a style element.
export function cleanUserCss(css: unknown): string {
  return String(css ?? '')
    .replace(/@import[^;{]*;?/gi, '')
    .replace(/expression\s*\(/gi, '(')
    .replace(/javascript:/gi, '')
    .slice(0, 20000);
}

function cleanInto(
  parent: Node,
  node: Node,
  opts: RichTextOptions,
  doc: Document,
  origin: string,
  depth: number,
): void {
  if (depth > MAX_RICH_DEPTH) {
    if (node.textContent) parent.appendChild(doc.createTextNode(node.textContent));
    return;
  }
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3) {
      parent.appendChild(doc.createTextNode(child.textContent ?? ''));
      continue;
    }
    if (child.nodeType !== 1) continue;
    const el = child as Element;
    const tag = el.tagName.toUpperCase();
    if (tag === 'IMG') {
      const src = opts.images ? sameOriginUrl(el.getAttribute('src'), origin) : null;
      if (src) {
        const img = doc.createElement('img');
        img.setAttribute('src', src);
        img.setAttribute('alt', el.getAttribute('alt') || '');
        img.setAttribute('loading', 'lazy');
        img.setAttribute('decoding', 'async');
        img.setAttribute('referrerpolicy', 'no-referrer');
        parent.appendChild(img);
      }
      continue;
    }
    if (RICH_DROP.has(tag)) continue;
    if (tag === 'P' && !(el.textContent ?? '').trim()) continue;
    if (!RICH_KEEP.has(tag)) {
      cleanInto(parent, el, opts, doc, origin, depth + 1);
      continue;
    }
    const out = doc.createElement(tag.toLowerCase());
    if (tag === 'A') {
      const href = safeUrl(el.getAttribute('href'), origin);
      if (href) {
        out.setAttribute('href', href);
        out.setAttribute('target', '_blank');
        out.setAttribute('rel', 'noopener noreferrer');
        out.setAttribute('referrerpolicy', 'no-referrer');
      }
    }
    if (tag === 'TD' || tag === 'TH') {
      for (const attr of ['colspan', 'rowspan']) {
        const raw = Number.parseInt(el.getAttribute(attr) || '', 10);
        if (Number.isInteger(raw) && raw > 1 && raw <= 20) out.setAttribute(attr, String(raw));
      }
    }
    cleanInto(out, el, opts, doc, origin, depth + 1);
    parent.appendChild(out);
  }
}

// Rebuild Compass rich HTML from an allow-list. The parser document is inert,
// so scripts never run and images are never fetched while parsing.
export function sanitizeRichFragment(
  html: unknown,
  opts: RichTextOptions = {},
  doc?: Document,
  origin?: string,
): DocumentFragment {
  const targetDoc = doc ?? document;
  const fragment = targetDoc.createDocumentFragment();
  const source = String(html ?? '');
  if (!source || source.length > MAX_RICH_HTML) return fragment;
  const win = targetDoc.defaultView;
  const Parser = (win?.DOMParser ?? globalThis.DOMParser) as typeof DOMParser;
  if (!Parser) return fragment;
  const parsed = new Parser().parseFromString(source, 'text/html');
  cleanInto(fragment, parsed.body, opts, targetDoc, baseOrigin(origin ?? win?.location?.origin), 0);
  return fragment;
}
