// Health check endpoint tester. background.js runs this from the extension background;
// tools/preview_server.py loads the same file in the preview page.
// Runs a GET or POST so the Compass page's CSP does not block it. Compass paths on the same
// site send the session cookie; other sites are fetched without cookies. Sites that allow
// other sites to read their reply return the status and body; other sites are retried as an
// opaque request, which still shows whether the site answered at all.
const ENDPOINT_TIMEOUT_MS = 15000;
const ENDPOINT_BODY_LIMIT = 1500000;
const ENDPOINT_SHOW_LIMIT = 60000;
const ENDPOINT_SENT_LIMIT = 100000;
const ENDPOINT_TEXT_TYPE = /^(text\/|application\/(json|xml|javascript|x-www-form-urlencoded|graphql)|.*\+(json|xml))/i;

async function runEndpointTest(raw, baseUrl, rawMethod, rawBody) {
  let text = String(raw ?? '').trim();
  if (!text) return { ok: false, error: 'Type an endpoint address first.' };
  const method = String(rawMethod || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST') return { ok: false, error: 'Only GET and POST requests can be tested.' };
  const sentBody = method === 'POST' && rawBody != null ? String(rawBody) : '';
  if (sentBody.length > ENDPOINT_SENT_LIMIT) return { ok: false, error: `The request body is over ${ENDPOINT_SENT_LIMIT} characters.` };
  let url;
  try {
    if (text.startsWith('/')) {
      url = new URL(text, baseUrl || undefined);
    } else {
      if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
        if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+(?:[:/?#]|$)/i.test(text)) return { ok: false, error: 'Type a full address (https://…) or a path that starts with /.' };
        text = `https://${text}`;
      }
      url = new URL(text);
    }
  } catch { return { ok: false, error: 'That is not a valid web address.' }; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, error: 'Only http:// and https:// addresses can be tested.' };
  let sameOrigin = false;
  if (baseUrl) { try { sameOrigin = url.origin === new URL(baseUrl).origin; } catch { /* no base */ } }
  const headers = { Accept: sameOrigin ? 'application/json, text/javascript, */*; q=0.01' : '*/*' };
  if (sameOrigin) headers['X-Requested-With'] = 'XMLHttpRequest';
  if (sentBody.trim()) {
    let json = false;
    try { JSON.parse(sentBody); json = true; } catch { /* plain text */ }
    headers['Content-Type'] = json ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8';
  }
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ENDPOINT_TIMEOUT_MS);
  try {
    let res;
    try {
      res = await fetch(url.href, {
        method, redirect: 'follow', cache: 'no-store', signal: controller.signal,
        credentials: sameOrigin ? 'include' : 'omit', headers,
        ...(method === 'POST' ? { body: sentBody } : {}),
      });
    } catch (err) {
      if (err?.name === 'AbortError') return { ok: false, method, url: url.href, duration: Date.now() - started, error: `No reply within ${ENDPOINT_TIMEOUT_MS / 1000} s.` };
      if (!sameOrigin) {
        // no-cors allows only a simple Content-Type, so the body goes as text/plain.
        const opaqueInit = { method, mode: 'no-cors', redirect: 'follow', cache: 'no-store', credentials: 'omit', signal: controller.signal };
        if (method === 'POST') { opaqueInit.body = sentBody; if (sentBody) opaqueInit.headers = { 'Content-Type': 'text/plain;charset=UTF-8' }; }
        try {
          const opaque = await fetch(url.href, opaqueInit);
          if (opaque.type === 'opaque') return { ok: true, opaque: true, method, url: opaque.url || url.href, status: 0, statusText: '', duration: Date.now() - started };
        } catch (again) {
          if (again?.name === 'AbortError') return { ok: false, method, url: url.href, duration: Date.now() - started, error: `No reply within ${ENDPOINT_TIMEOUT_MS / 1000} s.` };
        }
      }
      return { ok: false, method, url: url.href, duration: Date.now() - started, error: 'No response. Check the address and your connection.' };
    }
    const duration = Date.now() - started;
    const contentType = res.headers.get('content-type') || '';
    const declared = Number(res.headers.get('content-length')) || 0;
    let body = '', skipped = '', bytes = declared || null;
    if (declared > ENDPOINT_BODY_LIMIT) skipped = `The response is ${declared} bytes, so the body was not read.`;
    else if (contentType && !ENDPOINT_TEXT_TYPE.test(contentType.trim())) skipped = `The response type is ${contentType.split(';')[0].trim()}, so the body was not read.`;
    else {
      try {
        const all = await res.text();
        bytes = all.length;
        body = all.length > ENDPOINT_SHOW_LIMIT ? all.slice(0, ENDPOINT_SHOW_LIMIT) : all;
        if (all.length > ENDPOINT_SHOW_LIMIT) skipped = `Showing the first ${ENDPOINT_SHOW_LIMIT} of ${all.length} characters.`;
      } catch { skipped = 'The reply arrived, but its body could not be read.'; }
    }
    return { ok: true, opaque: false, method, url: res.url || url.href, status: res.status, statusText: res.statusText || '', contentType, body, skipped, bytes, duration };
  } finally { clearTimeout(timer); }
}
