// Background helper (an event page in Firefox, a service worker in Chrome). It:
//  1. fetches JSON from the weather hosts for the content script (the Compass page itself may not talk to other sites),
//  2. keeps the content script registered on any extra Compass addresses you add in the options page,
//  3. loads the shell stylesheet without the page's CSP,
//  4. opens the options page when asked, and
//  5. shows desktop notifications when the page asks for them.
if (typeof globalThis.browser === 'undefined' && globalThis.chrome) globalThis.browser = globalThis.chrome;
if (typeof runEndpointTest === 'undefined' && typeof importScripts === 'function') importScripts('endpoint.js');

const FETCH_ALLOWED = new Set(['api.open-meteo.com', 'geocoding-api.open-meteo.com']);
const COMPASS_HOST = /^https:\/\/(?:[a-z0-9-]+\.)+compass\.education\//i;
const SCRIPT_PREFIX = 'complus-';
const LEGACY_SCRIPT_PREFIX = 'compass-timetable-';
const NOTIFY_ICON = 'icons/icon-128.png';
const notificationTabs = new Map();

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

// Before the rename the extension was called Compass Timetable. Drop those old dynamic
// registrations so a custom Compass address does not get the content scripts injected twice.
async function removeLegacyRegistrations() {
  if (!browser.scripting?.getRegisteredContentScripts) return;
  try {
    const scripts = await browser.scripting.getRegisteredContentScripts();
    const ids = scripts.map(s => s.id).filter(id => id.startsWith(LEGACY_SCRIPT_PREFIX));
    if (ids.length) await browser.scripting.unregisterContentScripts({ ids });
  } catch (err) { console.warn('[Complus] could not remove old registrations', err); }
}

// after an install, update or browser start: register every address you added (and still have permission for)
async function syncRegistrations() {
  await removeLegacyRegistrations();
  const origins = await customOrigins();
  for (const origin of origins) {
    try {
      if (await browser.permissions.contains({ origins: [`${origin}/*`] })) await registerOrigin(origin);
    } catch (err) { console.warn('[Complus] could not register', origin, err); }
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

// ---- page user id (Chrome content scripts run in an isolated world and cannot read window.Compass) ----
async function getPageUserId(sender) {
  if (!sender?.tab?.id || !browser.scripting?.executeScript) return { ok: false, error: 'not available' };
  try {
    const result = await browser.scripting.executeScript({
      target: { tabId: sender.tab.id },
      world: 'MAIN',
      func: () => {
        try {
          const value = window.Compass?.organisationUserId ?? window.Compass?.userId;
          const id = Number(value);
          return Number.isInteger(id) && id > 0 ? id : null;
        } catch { return null; }
      },
    });
    const id = result?.[0]?.result ?? null;
    return { ok: true, id };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}

// ---- desktop notifications ----
async function showBrowserNotification(msg, sender) {
  if (!msg || typeof msg.title !== 'string') return { ok: false, error: 'bad notification' };
  const rawId = String(msg.id || `bc-${Date.now()}`);
  const id = (`bc-${rawId}`).replace(/[^a-z0-9:_-]/gi, '-').slice(0, 180);
  const title = msg.title.trim().slice(0, 120) || 'Complus';
  const message = String(msg.body ?? '').trim().slice(0, 300) || title;
  try {
    await browser.notifications.create(id, {
      type: 'basic', iconUrl: browser.runtime.getURL(NOTIFY_ICON), title, message,
    });
    if (sender?.tab?.id != null) notificationTabs.set(id, { tabId: sender.tab.id, windowId: sender.tab.windowId });
    return { ok: true, id };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
}
if (browser.notifications?.onClicked) {
  browser.notifications.onClicked.addListener(id => {
    const target = notificationTabs.get(id);
    notificationTabs.delete(id);
    try { browser.notifications.clear(id); } catch { /* ignore */ }
    if (!target) return;
    try { Promise.resolve(browser.tabs.update(target.tabId, { active: true })).catch(() => {}); } catch { /* ignore */ }
    try {
      if (target.windowId != null) Promise.resolve(browser.windows.update(target.windowId, { focused: true })).catch(() => {});
    } catch { /* ignore */ }
  });
  browser.notifications.onClosed.addListener(id => notificationTabs.delete(id));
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

async function handleMessage(msg, sender) {
  if (msg?.type === 'getStylesheet') {
    if (!(await senderAllowed(sender))) return { ok: false, error: 'not allowed' };
    try {
      const res = await fetch(browser.runtime.getURL('content/timetable.css'));
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      return { ok: true, css: await res.text() };
    } catch (err) {
      return { ok: false, error: String(err?.message || err) };
    }
  }
  if (msg?.type === 'openOptions') { browser.runtime.openOptionsPage(); return { ok: true }; }
  if (msg?.type === 'getPageUserId') return (await senderAllowed(sender)) ? getPageUserId(sender) : { ok: false, error: 'not allowed' };
  // from the options page (an extension page, not a tab)
  if (msg?.type === 'registerOrigin' && !sender.tab) return registerOrigin(String(msg.origin)).then(() => ({ ok: true }), err => ({ ok: false, error: String(err?.message || err) }));
  if (msg?.type === 'unregisterOrigin' && !sender.tab) return unregisterOrigin(String(msg.origin)).then(() => ({ ok: true }));
  if (msg?.type === 'fetchImage') return (await senderAllowed(sender)) ? fetchImage(msg.url) : { ok: false, error: 'not allowed' };
  if (msg?.type === 'showNotification') return (await senderAllowed(sender)) ? showBrowserNotification(msg, sender) : { ok: false, error: 'not allowed' };
  if (msg?.type === 'testEndpoint') return (await senderAllowed(sender)) ? runEndpointTest(msg.url, sender?.tab?.url || sender?.url, msg.method, msg.body) : { ok: false, error: 'not allowed' };
  if (msg?.type !== 'fetchJson') return undefined;
  if (!(await senderAllowed(sender))) return { ok: false, error: 'not allowed' };
  let url;
  try { url = new URL(String(msg.url)); } catch { return { ok: false, error: 'bad url' }; }
  if (url.protocol !== 'https:' || !FETCH_ALLOWED.has(url.hostname)) return { ok: false, error: 'host not allowed' };
  try {
    const r = await fetch(url.href, { credentials: 'omit', cache: 'no-store' });
    return r.ok ? { ok: true, data: await r.json() } : { ok: false, error: `HTTP ${r.status}` };
  } catch (err) { return { ok: false, error: String(err?.message || err) }; }
}

// Callback-style listener works in both Firefox and Chrome (Chrome does not accept a Promise return).
browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const result = handleMessage(msg, sender);
  if (result === undefined) return undefined;
  Promise.resolve(result).then(sendResponse, err => sendResponse({ ok: false, error: String(err?.message || err) }));
  return true;
});
