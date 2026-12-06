// Background helper (an event page). It does three things:
//  1. fetches JSON from the weather hosts for the content script (the Compass page itself may not talk to other sites),
//  2. keeps the content script registered on any extra Compass addresses you add in the options page, and
//  3. opens the options page when asked.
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

browser.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type === 'openOptions') { browser.runtime.openOptionsPage(); return Promise.resolve({ ok: true }); }
  // from the options page (an extension page, not a tab)
  if (msg?.type === 'registerOrigin' && !sender.tab) return registerOrigin(String(msg.origin)).then(() => ({ ok: true }), err => ({ ok: false, error: String(err?.message || err) }));
  if (msg?.type === 'unregisterOrigin' && !sender.tab) return unregisterOrigin(String(msg.origin)).then(() => ({ ok: true }));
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
