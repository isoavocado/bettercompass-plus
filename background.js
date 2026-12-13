// Background helper (an event page). It does three things:
//  1. fetches JSON from the weather hosts for the content script (the Compass page itself may not talk to other sites),
//  2. keeps the content script registered on any extra Compass addresses you add in the options page, and
//  3. loads the shell stylesheet without the page's CSP, and
//  4. opens the options page when asked.
const FETCH_ALLOWED = new Set(['api.open-meteo.com', 'geocoding-api.open-meteo.com']);
const COMPASS_HOST = /^https:\/\/(?:[a-z0-9-]+\.)+compass\.education\//i;
const SCRIPT_PREFIX = 'compass-timetable-';

async function customOrigins() {
  return (await browser.storage.local.get('customOrigins')).customOrigins ?? [];
}
const scriptId = origin => SCRIPT_PREFIX + origin.replace(/[^a-z0-9]+/gi, '-');

async function registerOrigin(origin) {
  const files = browser.runtime.getManifest().content_scripts[0].js;
  const id = scriptId(origin);
  try { await browser.scripting.unregisterContentScripts({ ids: [id] }); } catch { /* wasn't registered */ }
  await browser.scripting.registerContentScripts([{ id, matches: [`${origin}/*`], js: files, runAt: 'document_idle', persistAcrossSessions: true }]);
}
async function unregisterOrigin(origin) {
  try { await browser.scripting.unregisterContentScripts({ ids: [scriptId(origin)] }); } catch { /* already gone */ }
}

// after an install, update or browser start: register every address you added (and still have permission for)
async function syncRegistrations() {
  const origins = await customOrigins();
  for (const origin of origins) {
    try {
      if (await browser.permissions.contains({ origins: [`${origin}/*`] })) await registerOrigin(origin);
    } catch (err) { console.warn('[Compass Timetable] could not register', origin, err); }
  }
}
browser.runtime.onInstalled.addListener(syncRegistrations);
browser.runtime.onStartup.addListener(syncRegistrations);

async function senderAllowed(sender) {
  const url = sender?.url || '';
  if (!sender?.tab || !url) return false;
  if (COMPASS_HOST.test(url)) return true;
  return (await customOrigins()).some(o => url.startsWith(`${o}/`));
}

// ---- a picture from a web address (for the background image) ----
// Only https, never local or private addresses, images only, 20 MB at most. The site has to allow other sites to read its images (CORS).
const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[?::1?\]?$|\[?f[cd][0-9a-f]{2}:)/i;
const IMAGE_MAX = 20 * 1024 * 1024;
async function fetchImage(raw) {
  let url;
  try { url = new URL(String(raw).trim()); } catch { return { ok: false, error: 'That is not a web address.' }; }
  if (url.protocol !== 'https:') return { ok: false, error: 'The address has to start with https://.' };
  if (PRIVATE_HOST.test(url.hostname)) return { ok: false, error: 'That address is not reachable from here.' };
  let res;
  try { res = await fetch(url.href, { credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'follow' }); }
  catch { return { ok: false, error: "That site doesn't allow other websites to use its images. Save the picture and choose the file instead." }; }
  if (PRIVATE_HOST.test(new URL(res.url || url.href).hostname)) return { ok: false, error: 'That address is not reachable from here.' };
  if (!res.ok) return { ok: false, error: `The site answered ${res.status}.` };
  const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!/^image\/(png|jpe?g|webp|gif|avif)$/.test(type)) return { ok: false, error: 'That address is not a picture (png, jpg, webp, gif or avif).' };
  if (Number(res.headers.get('content-length') || 0) > IMAGE_MAX) return { ok: false, error: 'That picture is over 20 MB.' };
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > IMAGE_MAX) return { ok: false, error: 'That picture is over 20 MB.' };
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { ok: true, type, data: btoa(bin) };
}

browser.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type === 'getStylesheet') {
    return senderAllowed(sender).then(async yes => {
      if (!yes) return { ok: false, error: 'not allowed' };
      try {
        const res = await fetch(browser.runtime.getURL('content/timetable.css'));
        if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
        return { ok: true, css: await res.text() };
      } catch (err) {
        return { ok: false, error: String(err?.message || err) };
      }
    });
  }
  if (msg?.type === 'openOptions') { browser.runtime.openOptionsPage(); return Promise.resolve({ ok: true }); }
  // from the options page (an extension page, not a tab)
  if (msg?.type === 'registerOrigin' && !sender.tab) return registerOrigin(String(msg.origin)).then(() => ({ ok: true }), err => ({ ok: false, error: String(err?.message || err) }));
  if (msg?.type === 'unregisterOrigin' && !sender.tab) return unregisterOrigin(String(msg.origin)).then(() => ({ ok: true }));
  if (msg?.type === 'fetchImage') return senderAllowed(sender).then(yes => (yes ? fetchImage(msg.url) : { ok: false, error: 'not allowed' }));
  if (msg?.type !== 'fetchJson') return undefined;
  return (async () => {
    if (!(await senderAllowed(sender))) return { ok: false, error: 'not allowed' };
    let url;
    try { url = new URL(String(msg.url)); } catch { return { ok: false, error: 'bad url' }; }
    if (url.protocol !== 'https:' || !FETCH_ALLOWED.has(url.hostname)) return { ok: false, error: 'host not allowed' };
    try {
      const r = await fetch(url.href, { credentials: 'omit', cache: 'no-store' });
      return r.ok ? { ok: true, data: await r.json() } : { ok: false, error: `HTTP ${r.status}` };
    } catch (err) { return { ok: false, error: String(err?.message || err) }; }
  })();
});
