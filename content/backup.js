// Backup and restore of your settings and layout (Settings > Advanced). Everything is already saved in this browser as you
// go; a backup is for moving to another computer or keeping a copy. Caches (timetable, photos, weather, terms) are not included.
const BACKUP_KEYS = ['settings', 'layout', 'custom', 'arrange', 'windowGeo', 'prefs', 'migrations', 'taskPlan', 'customEvents'];

async function buildBackup({ withImage = false } = {}) {
  if (typeof flushTaskPlan === 'function') await flushTaskPlan();
  const data = await browser.storage.local.get([...BACKUP_KEYS, ...(withImage ? ['bgImage'] : [])]);
  for (const k of Object.keys(data)) if (data[k] === undefined || data[k] === '') delete data[k];
  return { app: 'complus', backup: 1, version: browser.runtime.getManifest().version, exported: new Date().toISOString(), data };
}

const isPlainObject = v => !!v && typeof v === 'object' && !Array.isArray(v);

// Checks a backup file and returns only what is safe to store (settings and layout go through the same cleaning as normal loads).
function checkBackup(obj) {
  // 'complus' is the current id; 'compass-timetable' keeps older backups working.
  if (!isPlainObject(obj) || (obj.app !== 'complus' && obj.app !== 'compass-timetable') || !isPlainObject(obj.data)) throw new Error("this file isn't a Complus backup");
  const d = obj.data, out = {};
  if (d.settings != null) {
    // Keep every section sanitiseSettings knows about (appearance, timetable, nav, sound, advanced, ...),
    // otherwise restoring a backup silently drops the settings it didn't list.
    const s = sanitiseSettings(d.settings);
    out.settings = { ...s, rev: `import-${Date.now()}` };
  }
  if (Array.isArray(d.layout)) out.layout = sanitiseLayout(d.layout) ?? [];
  for (const k of ['custom', 'arrange', 'windowGeo', 'prefs', 'migrations', 'taskPlan']) {
    if (isPlainObject(d[k]) && JSON.stringify(d[k]).length < 600000) out[k] = JSON.parse(JSON.stringify(d[k]));
  }
  if (Array.isArray(d.customEvents) && typeof sanitiseCustomEvents === 'function') {
    out.customEvents = sanitiseCustomEvents(d.customEvents);
  }
  if (typeof d.bgImage === 'string' && BG_OK.test(d.bgImage)) out.bgImage = d.bgImage;
  if (!Object.keys(out).length) throw new Error('the backup is empty');
  return out;
}

async function restoreBackup(obj) {
  const clean = checkBackup(obj);
  await browser.storage.local.set(clean);
  return Object.keys(clean);
}

function downloadJson(name, obj) {
  const href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = href; a.download = name;
  document.documentElement.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
}
