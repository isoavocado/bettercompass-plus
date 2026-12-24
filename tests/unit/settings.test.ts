import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

const root = process.cwd();
type AnyRecord = Record<string, any>;

let api: AnyRecord;
const savedWrites: AnyRecord[] = [];
const store: AnyRecord = {};

function readSource(file: string): string {
  return fs.readFileSync(path.join(root, file), 'utf8');
}


async function getFromStore(keys: unknown): Promise<AnyRecord> {
  if (keys == null) return structuredClone(store);
  const list = Array.isArray(keys) ? keys : [keys];
  const out: AnyRecord = {};
  for (const key of list) if (typeof key === 'string' && key in store) out[key] = structuredClone(store[key]);
  return out;
}

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  });
  (window as unknown as AnyRecord).browser = {
    storage: {
      local: {
        get: getFromStore,
        set: async (values: AnyRecord) => {
          const copy = structuredClone(values);
          savedWrites.push(copy);
          Object.assign(store, copy);
        },
        remove: async (keys: string | string[]) => {
          for (const key of Array.isArray(keys) ? keys : [keys]) delete store[key];
        },
      },
    },
  };
  // Evaluate the browser scripts in one function scope so their top-level consts share scope.
  const source = [
    'content/bc-core.js', 'content/palette.js', 'content/icons.js', 'content/settings.js',
  ].map(readSource).join('\n;\n');
  const loader = new Function(`const browser = window.browser;
${source}
return {
    SETTINGS_DEFAULT, SETTING_LIMITS, sanitiseSettings, replaceSettings, resetSettings,
    saveSettings, loadSettings, settings, cleanUserCss, applySettingsToHost, applyUserCss
  };`);
  api = loader() as AnyRecord;
});

beforeEach(() => {
  for (const key of Object.keys(store)) delete store[key];
  savedWrites.length = 0;
  api.replaceSettings(null);
});

describe('settings validation', () => {
  it('returns full defaults for missing or invalid input', () => {
    const empty = api.sanitiseSettings(null);
    expect(empty).toEqual(api.SETTINGS_DEFAULT);
    expect(api.sanitiseSettings('not an object')).toEqual(empty);
    const partial = api.sanitiseSettings({});
    expect(partial.appearance).toEqual(api.SETTINGS_DEFAULT.appearance);
    expect(partial.timetable).toEqual(api.SETTINGS_DEFAULT.timetable);
    expect(partial.nav.hidden).toEqual(['health']);
    expect(partial.nav.order).toEqual([
      'home', 'timetable', 'news', 'tasks', 'events', 'reports', 'notifications',
      'staff', 'rooms', 'classes', 'attendance', 'docs', 'health', 'changelog', 'settings',
    ]);
  });

  it('clamps numeric settings and falls back on bad numbers', () => {
    const s = api.sanitiseSettings({
      appearance: {
        fontSize: 999, scale: 10, radius: -20, bgBlur: 999, pageMargin: 100, newsSplit: 5,
        pageMaxWidth: 'abc', pageGap: '', density: 'compact',
      },
      nav: { width: 9999 },
      timetable: { pxPerHour: 5, minPxPerHour: 999, minGapMin: 1000, tint: -30 },
    });
    expect(s.appearance.fontSize).toBe(22);
    expect(s.appearance.scale).toBe(70);
    expect(s.appearance.radius).toBe(0);
    expect(s.appearance.bgBlur).toBe(40);
    expect(s.appearance.pageMargin).toBe(48);
    expect(s.appearance.newsSplit).toBe(20);
    expect(s.appearance.pageMaxWidth).toBe(api.SETTINGS_DEFAULT.appearance.pageMaxWidth);
    expect(s.appearance.pageGap).toBe(api.SETTINGS_DEFAULT.appearance.pageGap);
    expect(s.appearance.density).toBe('compact');
    expect(s.nav.width).toBe(420);
    expect(s.timetable.pxPerHour).toBe(30);
    expect(s.timetable.minPxPerHour).toBe(120);
    expect(s.timetable.minGapMin).toBe(60);
    expect(s.timetable.tint).toBe(0);
  });

  it('accepts only known enum values and types', () => {
    const s = api.sanitiseSettings({
      appearance: {
        theme: 'neon', layout: 'grid', iconStyle: 'sketch', listColumns: '3',
        newsLayout: 'grid', rawMarkup: 'yes',
      },
      timetable: { cancelled: 'explode', timeFormat: '99h', showAxis: 0 },
      nav: { collapsed: 'true' },
    });
    expect(s.appearance.theme).toBe('auto');
    expect(s.appearance.layout).toBe('classic');
    expect(s.appearance.iconStyle).toBe('regular');
    expect(s.appearance.listColumns).toBe('3');
    expect(s.appearance.newsLayout).toBe('list');       // legacy grid migrates
    expect(s.appearance.rawMarkup).toBe(false);
    expect(s.timetable.cancelled).toBe('grey');
    expect(s.timetable.timeFormat).toBe('auto');
    expect(s.timetable.showAxis).toBe(true);
    expect(s.nav.collapsed).toBe(true); // legacy truthy values are kept as a boolean
  });

  it('sanitises search filters and clamps the news feed / Chronicle split', () => {
    expect(api.sanitiseSettings({ appearance: { newsSplit: 999 } }).appearance.newsSplit).toBe(80);
    expect(api.sanitiseSettings({ appearance: { newsSplit: 'wide' } }).appearance.newsSplit).toBe(50);
    expect(api.sanitiseSettings(null).search).toEqual({ titles: true, details: true, commands: true, sourcesOff: [], pagesOff: [] });
    const s = api.sanitiseSettings({
      search: {
        titles: false, details: 'no', commands: false,
        sourcesOff: ['news', 'news', 'nope', 5], pagesOff: ['tasks', 'settings', 'nope'],
      },
    });
    expect(s.search.titles).toBe(false);
    expect(s.search.details).toBe(true);
    expect(s.search.commands).toBe(false);
    expect(s.search.sourcesOff).toEqual(['news']);
    expect(s.search.pagesOff).toEqual(['tasks']);
  });

  it('validates Planner and notification settings', () => {
    const defaults = api.sanitiseSettings(null);
    expect(defaults.tasks).toEqual({ weekStart: 'monday', rollOver: true, plannerDays: 4 });
    expect(defaults.notify).toEqual({
      dueTasks: true, grades: true, news: true,
      browser: false, quiet: false, quietStart: '22:00', quietEnd: '07:00',
    });
    const s = api.sanitiseSettings({
      tasks: { weekStart: 'friday', rollOver: 'yes', plannerDays: 9 },
      notify: {
        dueTasks: false, grades: 'no', news: false, browser: true, quiet: true,
        quietStart: '25:00', quietEnd: '07:30',
      },
    });
    expect(s.tasks).toEqual({ weekStart: 'monday', rollOver: true, plannerDays: 5 });
    expect(s.notify).toEqual({
      dueTasks: false, grades: true, news: false, browser: true, quiet: true,
      quietStart: '22:00', quietEnd: '07:30',
    });
    expect(api.sanitiseSettings({ tasks: { weekStart: 'sunday', rollOver: false, plannerDays: 2 } }).tasks)
      .toEqual({ weekStart: 'sunday', rollOver: false, plannerDays: 3 });
  });

  it('validates nested border, liquid, motion, font and palette objects', () => {
    const s = api.sanitiseSettings({
      appearance: {
        border: { width: 99, style: 'wavy', color: 'javascript:1', strength: -5 },
        liquid: { mode: 'plastic', blur: 999, controls: 'yes', refraction: -3, depth: 500 },
        fx: { speed: 5, feel: 'warp', pageEnter: 'explode', ripple: 'yes', squish: 'giant' },
        font: { family: 'comic-sans', custom: 42 },
        palette: { mode: 'magic', scheme: 'nope', light: { bg: 'red', text: '#123456' } },
      },
      sound: { volume: 500, pack: 'metal', effects: { click: false } },
    });
    expect(s.appearance.border).toEqual({ width: 6, style: 'solid', color: 'auto', strength: 0 });
    expect(s.appearance.liquid.mode).toBe('refraction');
    expect(s.appearance.liquid.blur).toBe(60);
    expect(s.appearance.liquid.controls).toBe(false);
    expect(s.appearance.liquid.refraction).toBe(0);
    expect(s.appearance.liquid.depth).toBe(120);
    expect(s.appearance.fx.speed).toBe(25);
    expect(s.appearance.fx.feel).toBe('ios');
    expect(s.appearance.fx.pageEnter).toBe('rise');
    expect(s.appearance.fx.ripple).toBe(false);
    expect(s.appearance.fx.squish).toBe('jelly');
    expect(s.appearance.font.family).toBe('system');
    expect(s.appearance.font.custom).toBe('');
    expect(s.appearance.palette.mode).toBe('off');
    expect(s.appearance.palette.light.bg).toBe(api.SETTINGS_DEFAULT.appearance.palette.light.bg);
    expect(s.appearance.palette.light.text).toBe('#123456');
    expect(s.sound.volume).toBe(100);
    expect(s.sound.pack).toBe('soft');
    expect(s.sound.effects.click).toBe(false);
  });

  it('limits custom CSS', () => {
    const stored = api.sanitiseSettings({ appearance: { customCss: 'x'.repeat(25000) } }).appearance.customCss;
    expect(stored).toHaveLength(20000);
    expect(api.sanitiseSettings({ appearance: { customCss: 123 } }).appearance.customCss).toBe('');
    const cleaned = api.cleanUserCss(api.sanitiseSettings({ appearance: { customCss: '@import url(x); .card { color: red }' } }).appearance.customCss);
    expect(cleaned).toContain('.card');
    expect(cleaned).not.toContain('@import');
  });

  it('repairs invalid timetable hours and keeps valid custom hours', () => {
    const broken = api.sanitiseSettings({ timetable: { startHour: 20, endHour: 5 } }).timetable;
    expect([broken.startHour, broken.endHour]).toEqual([8, 16]);
    const valid = api.sanitiseSettings({ timetable: { hours: 'custom', startHour: 9, endHour: 15 } }).timetable;
    expect([valid.hours, valid.startHour, valid.endHour]).toEqual(['custom', 9, 15]);
  });

  it('normalises navigation lists and removes unknown or duplicate ids', () => {
    const s = api.sanitiseSettings({
      nav: {
        hidden: ['news', 'news', 'settings', 'unknown', 'home'],
        order: ['tasks', 'nope', 'home', 'tasks'],
        quick: ['search', 'search', 'unknown', 'timetable', 'tasks', 'notifications', 'customise', 'original', 'news'],
        pinned: ['staff', 'staff', 'settings', 'rooms', 'home', 'docs', 'news'],
      },
    });
    expect(s.nav.hidden).toEqual(['news', 'home']);
    expect(s.nav.order.slice(0, 3)).toEqual(['tasks', 'home', 'timetable']);
    expect(new Set(s.nav.order).size).toBe(s.nav.order.length);
    expect(s.nav.order).toHaveLength(api.settings.nav.order.length || 15);
    expect(s.nav.quick).toEqual(['search', 'timetable', 'tasks', 'notifications']);
    expect(s.nav.pinned).toEqual(['staff', 'rooms', 'home']);
  });

  it('keeps accent and custom glass overlay colours', () => {
    for (const colour of ['auto', 'accent2', 'accent3', '#7a5cff']) {
      expect(api.sanitiseSettings({ appearance: { liquid: { overlayColor: colour } } }).appearance.liquid.overlayColor).toBe(colour);
    }
    expect(api.sanitiseSettings({ appearance: { liquid: { overlayColor: 'javascript:1' } } }).appearance.liquid.overlayColor).toBe('auto');
  });

  it('builds the liquid glass tint and backdrop from the accent or the chosen overlay colour', () => {
    const props: Record<string, string> = {};
    const host: AnyRecord = {
      dataset: {},
      style: {
        setProperty: (k: string, v: string) => { props[k] = v; },
        removeProperty: (k: string) => { delete props[k]; },
      },
      toggleAttribute() {}, removeAttribute() {}, hasAttribute() { return false; },
    };
    const read = (appearance: AnyRecord) => {
      api.replaceSettings({ appearance });
      api.applySettingsToHost(host);
      return { tint: props['--lg-tint'], gradient: props['--lg-gradient'], accent2: props['--accent2'] };
    };
    // Automatic is a lightened accent in light mode and a darkened accent in dark mode.
    expect(read({ theme: 'light', liquid: { on: true, overlayColor: 'auto' } }).tint).toBe('225, 231, 242');
    expect(read({ theme: 'dark', liquid: { on: true, overlayColor: 'auto' } }).tint).toBe('7, 13, 26');
    expect(read({ theme: 'light', liquid: { on: true, overlayColor: 'auto' } }).gradient).toContain('#f2f5fa');
    expect(read({ theme: 'dark', liquid: { on: true, overlayColor: 'auto' } }).gradient).toContain('#161c28');
    // The dropdown choices use their own accent colours, not the main accent.
    expect(read({ theme: 'light', liquid: { on: true, overlayColor: 'accent2' } }).tint).toBe('175, 82, 222');
    expect(read({ theme: 'dark', liquid: { on: true, overlayColor: 'accent3' } }).tint).toBe('255, 45, 85');
    expect(read({ theme: 'light', liquid: { on: true, overlayColor: '#7a5cff' } }).tint).toBe('122, 92, 255');
    // A custom palette feeds both the automatic colour and the accent choices.
    expect(read({ theme: 'light', liquid: { on: true, overlayColor: 'auto' }, palette: { mode: 'custom', light: { accent: '#2e7d32' } } }).tint).toBe('226, 237, 226');
    expect(read({ theme: 'light', liquid: { on: true, overlayColor: 'accent2' }, palette: { mode: 'custom', light: { accent2: '#123456' } } }).tint).toBe('18, 52, 86');
    // Overlay brightness darkens with negative values and lightens with positive ones; values clamp to ±80.
    expect(read({ theme: 'light', liquid: { on: true, overlayColor: 'auto', overlayBrightness: -50 } }).tint).toBe('113, 116, 121');
    expect(read({ theme: 'light', liquid: { on: true, overlayColor: '#7a5cff', overlayBrightness: 50 } }).tint).toBe('189, 174, 255');
    expect(read({ theme: 'light', liquid: { on: true, overlayColor: '#7a5cff', overlayBrightness: -80 } }).tint).toBe('24, 18, 51');
    expect(api.sanitiseSettings({ appearance: { liquid: { overlayBrightness: 200 } } }).appearance.liquid.overlayBrightness).toBe(80);
    expect(api.sanitiseSettings({ appearance: { liquid: { overlayBrightness: -200 } } }).appearance.liquid.overlayBrightness).toBe(-80);
    expect(api.sanitiseSettings({ appearance: { liquid: { overlayBrightness: 'nope' } } }).appearance.liquid.overlayBrightness).toBe(0);
  });

  it('migrates old liquid glass settings and legacy motion flags', () => {
    const s = api.sanitiseSettings({
      appearance: {
        liquid: { level: 'strong', refract: { on: true, strength: 40, aberration: 20 }, orbs: true, glow: true, lift: false, fade: false, btnFill: false },
      },
    });
    expect(s.appearance.liquid.on).toBe(false);
    expect(s.appearance.liquid.blur).toBe(25);
    expect(s.appearance.liquid.overlayOpacity).toBe(45);
    expect(s.appearance.liquid.refraction).toBe(40);
    expect(s.appearance.liquid.aberration).toBe(20);
    expect(s.appearance.fx.orbs).toBe(true);
    expect(s.appearance.fx.glow).toBe(true);
    expect(s.appearance.fx.cardHover).toBe('none');
    expect(s.appearance.fx.pageEnter).toBe('none');
    expect(s.appearance.fx.buttons).toBe('press');

    const oldPanels = api.sanitiseSettings({ appearance: { panelBlur: 14, panelOpacity: 60 } }).appearance.liquid;
    expect(oldPanels.on).toBe(true);
    expect(oldPanels.blur).toBe(14);
    expect(oldPanels.overlayOpacity).toBe(60);
    expect(oldPanels.refraction).toBe(0);
  });
});

describe('saving, loading and reset', () => {
  it('writes validated settings and ignores unknown fields', async () => {
    api.replaceSettings({ appearance: { theme: 'dark', accent: '#112233', pageMargin: 24 }, nav: { width: 300 } });
    await api.saveSettings({ now: true });
    expect(savedWrites.length).toBeGreaterThan(0);
    const written = savedWrites[savedWrites.length - 1]?.settings;
    expect(written).toBeTruthy();
    expect(written.appearance.theme).toBe('dark');
    expect(written.appearance).not.toHaveProperty('accent');
    expect(written.appearance.pageMargin).toBe(24);
    expect(written.nav.width).toBe(300);
    expect(written.search).toEqual({ titles: true, details: true, commands: true, sourcesOff: [], pagesOff: [] });
    expect(typeof written.rev).toBe('string');
    expect(written.appearance).not.toHaveProperty('unknown');
  });

  it('loads stored settings and runs the legacy news-layout migration once', async () => {
    store.settings = { appearance: { theme: 'dark', newsLayout: 'grid', fontSize: 17 }, nav: { width: 280 } };
    store.migrations = {};
    await api.loadSettings();
    expect(api.settings.appearance.theme).toBe('dark');
    expect(api.settings.appearance.fontSize).toBe(17);
    expect(api.settings.appearance.newsLayout).toBe('list');
    expect(api.settings.nav.width).toBe(280);
    expect(store.migrations.newsLayoutList).toBe(true);
    expect(store.settings.appearance.newsLayout).toBe('list');
  });

  it('hides Health check once for settings saved before it was hidden by default', async () => {
    store.settings = { nav: { hidden: [] } };
    store.migrations = {};
    await api.loadSettings();
    expect(api.settings.nav.hidden).toContain('health');
    expect(store.settings.nav.hidden).toContain('health');
    expect(store.migrations.healthHiddenDefault).toBe(true);

    // If the user shows Health check again, a later reload must respect that.
    api.replaceSettings({ ...api.settings, nav: { ...api.settings.nav, hidden: [] } });
    await api.saveSettings({ now: true });
    await api.loadSettings();
    expect(api.settings.nav.hidden).not.toContain('health');
  });

  it('resets back to defaults and saves the reset', () => {
    api.replaceSettings({ appearance: { theme: 'dark', accent: '#000000', customCss: '.card { color: red }' }, nav: { hidden: ['news'] } });
    expect(api.settings.appearance.theme).toBe('dark');
    api.resetSettings();
    expect(api.settings.appearance.theme).toBe('auto');
    expect(api.settings.appearance).not.toHaveProperty('accent');
    expect(api.settings.appearance.customCss).toBe('');
    expect(api.settings.nav.hidden).toEqual(['health']);
    expect(store.settings.appearance.theme).toBe('auto');
  });

  it('applies sanitised custom CSS to the host shadow root', () => {
    const host = document.createElement('div');
    host.id = 'test-host';
    const root = host.attachShadow({ mode: 'open' });
    document.body.append(host);
    api.replaceSettings({ appearance: { customCss: '@import url(x); .card { color: red; }' } });
    api.applyUserCss(host);
    const style = root.getElementById('cct-user-css');
    expect(style?.textContent?.trim()).toBe('.card { color: red; }');
    host.remove();
  });
});
