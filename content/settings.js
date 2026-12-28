// User settings (appearance, timetable, sidebar). Stored in browser.storage.local under "settings".
// Read them anywhere as settings.<section>.<key>; every value is validated on load.
const SETTINGS_DEFAULT = {
  appearance: {
    theme: 'auto', fontSize: 14, scale: 100, radius: 12, density: 'normal',
    bgBlur: 0,                 // px, blur of the background image
    bgDim: 0,                  // %, darkening over the background image
    layout: 'classic',         // classic (sidebar) | studio (top bar, fluid) | dock (nav along the bottom)
    flair: 'subtle',           // off | subtle | bold: decorative touches (gradient titles, accent bars, glows)
    softEdges: true,           // content fades out where it scrolls under the header instead of being cut off
    pageMargin: 16,            // px, page margins on left/right
    pageGap: 16,               // px, gap between page sections
    pageMaxWidth: 1180,        // px, max width of page content (0 = unlimited)
    iconStyle: 'regular',      // regular | bold | fill | duotone | emoji  (see icons.js)
    font: { family: 'system', custom: '' },   // system | rounded | humanist | serif | friendly | mono | custom (names you type) | file (one you uploaded)
    listColumns: 'auto',       // auto | 1 | 2 | 3  (tasks, staff, locations)
    rawMarkup: false,          // show the raw HTML of news posts, task descriptions and lesson plans instead of formatting it
    highlightSubject: '',      // subject to highlight on timetable pages (name match)
    newsSplit: 50,             // % of the news page row given to the news feed (rest goes to the Chronicle)
    // Colours: off = the built-in colours; image = built from the background image; colour = built from one colour;
    // custom = every colour chosen by hand. See palette.js.
    palette: {
      mode: 'off',             // off | image | colour | custom
      scheme: 'materialYou',   // see PAL_SCHEMES
      seed: 'vivid',           // for mode image: vivid | common | #rrggbb (one of the colours found in the image)
      seedColour: '#2951a5',   // for mode colour
      tints: 'subject',        // subject colours: subject (as they are) | tone (re-toned to the palette) | palette (the palette's own accents)
      light: { ...PAL_BASE.light },   // for mode custom
      dark: { ...PAL_BASE.dark },
    },
    presets: [],               // saved theme presets: { id, name, look } — see captureThemeLook()
    customCss: '',             // the user's own CSS, added last inside the interface
    // Card borders (cards, widgets, windows and menus)
    border: {
      width: 1,                // px, 0 = none
      style: 'solid',          // solid | dashed | dotted | double
      color: 'auto',           // auto (the theme's line colour) | accent | #rrggbb
      strength: 100,           // % opacity of the border colour
    },
    // Optional "Liquid glass" look (tokens adapted from the Liquid Glass Framework, MIT)
    liquid: {
      on: false,
      mode: 'refraction',      // 'refraction' = WebGPU liquid glass (WebGL fallback) | 'frosted' = plain CSS blur
      blur: 20,                // px, how frosted the glass is
      overlayColor: 'auto',    // colour laid over the glass: auto (lightened accent in light mode, darkened accent in dark), accent2, accent3 or #rrggbb
      overlayBrightness: 0,    // -80..80: darkens (-) or lightens (+) the overlay colour
      overlayOpacity: 30,      // % strength of that colour
      refraction: 50,          // % how much the background bends at the glass edges (0 = plain frosted glass, no WebGL)
      aberration: 30,          // % colour splitting at the edges (only with refraction)
      depth: 36,               // px: how far in from the edge the bending reaches
      distance: 100,           // % how far the background is shifted at the edge
      clarity: 90,             // % how clearly the bent rim shows the sharp background through the frosted glass
      shine: 20,               // % brightness of the lit edge
      // More surfaces that get the glass look (frosted and see-through). Refraction itself stays on the big panels.
      lessons: true,           // timetable lesson cards
      rows: true,              // list rows, grade rows, tabs and option cards
      inner: true,             // the blocks inside windows (class and task windows)
      controls: false,         // buttons, text boxes and drop-downs
    },
    // Motion and eye candy (independent of Liquid glass)
    fx: {
      speed: 100, feel: 'ios', stagger: 50,
      pageEnter: 'rise',       // none | fade | rise | scale | blur | slide
      cardHover: 'lift',       // none | lift | scale | tilt
      tilt: 8,                 // degrees for the tilt hover
      buttons: 'both',         // none | press | fill | both
      ripple: false, navPill: true, navSpring: 50, navBounce: 50, smooth: true,
      windowAnim: 'pop',       // none | pop | slide | zoom
      orbs: false, orbSpeed: 100, orbOpacity: 28,
      glow: false, glowSize: 220, glowIntensity: 18, glowColor: 'white',    // white | accent | #rrggbb
      parallax: false,
      squish: 'jelly',         // off | subtle | jelly | stretch | wobble: cards squash and spring back when pressed
      squishAmount: 60,        // % how strongly
      shockwave: true,         // a soft ring spreads from where a card is pressed
    },
  },
  timetable: {
    fit: true,                 // scale lessons so the whole day fits the available height
    pxPerHour: 72,             // used when fit is off
    minPxPerHour: 36,          // when fitting: below this the timetable scrolls instead of squashing
    hours: 'auto',             // 'auto' = earliest start to latest finish, 'custom' = startHour..endHour
    startHour: 8, endHour: 16,
    timeFormat: 'auto',        // auto | 12h | 24h
    showAxis: true, gridLines: true, nowLine: true,
    gapLabels: true, minGapMin: 10,
    fields: { time: true, room: true, teacher: true, code: true, period: true },
    cancelled: 'grey',         // grey | hide | normal
    tint: 35,                  // card colour strength, %
  },
  // hidden pages, icon-only rail, page order, sidebar width, quick-action ids, pinned page ids
  // Health check is hidden by default; it stays available from More, search and the command palette.
  nav: { hidden: ['health'], collapsed: false, order: [], width: 232, quick: ['search', 'timetable', 'tasks', 'notifications'], pinned: [] },
  sound: {
    on: false, volume: 40, pack: 'soft',          // soft | retro | none; per-effect switches below
    effects: { click: true, nav: true, window: true, toggle: true, expand: true, success: true, error: true, notify: true },
    custom: false,                                 // play the uploaded file instead of the synth for every effect
  },
  // Search and command palette filters. The on/off lists store only what is switched off, so new content types
  // and pages are searched by default.
  search: {
    titles: true,                                  // match titles, names, subjects and authors
    details: true,                                 // match details: task instructions, news posts, chronicle entries, event info
    commands: true,                                // command palette actions and preferences
    sourcesOff: [],                                // content source ids hidden from search (see SEARCH_SOURCES)
    pagesOff: [],                                  // page ids hidden from page results
  },
  // Notifications: bell sources, desktop notifications and quiet hours.
  notify: {
    dueTasks: true, grades: true, news: true, savedSearches: true,
    browser: false, quiet: false, quietStart: '22:00', quietEnd: '07:00',
  },
  // Learning tasks Planner.
  tasks: {
    weekStart: 'monday',                           // monday | sunday
    rollOver: true,                                // move unfinished past plans to today
    plannerDays: 4,                                // day columns shown at once (3-5); scroll sideways for more
  },
  advanced: {
    demo: false,                                   // demo mode: every Compass service answers with placeholder data (see demo.js)
    debugLayers: false,                            // tint every layout box and show its element name (Settings > Advanced)
  },
};

// Content sources that search can look through (their ids match SEARCH_SOURCES in search.js).
const SEARCH_SOURCE_IDS = ['tasks', 'events', 'news', 'chronicle', 'classes', 'reports', 'staff', 'rooms', 'docs', 'lessons'];

const clone = o => JSON.parse(JSON.stringify(o));
const settings = clone(SETTINGS_DEFAULT);
settings.onChange = null;      // set by main.js
const NAV_VIEW_ORDER = ['home', 'timetable', 'news', 'tasks', 'tools', 'events', 'reports', 'notifications', 'staff', 'rooms', 'classes', 'attendance', 'docs', 'health', 'changelog', 'settings'];
const NAV_VIEW_IDS = new Set(NAV_VIEW_ORDER);

const SETTING_LIMITS = {
  fontSize: [11, 22], scale: [70, 150], radius: [0, 24],
  pxPerHour: [30, 240], minPxPerHour: [20, 120], startHour: [0, 23], endHour: [1, 24],
  minGapMin: [5, 60], tint: [0, 100], navWidth: [160, 420], newsSplit: [20, 80],
  bgBlur: [0, 40], bgDim: [0, 80],
  pageMargin: [0, 48], pageGap: [0, 48], pageMaxWidth: [0, 2000],
};

// Small declarative validator for the nested option groups: ['num', lo, hi] | ['enum', [...]] | ['bool'] | ['hex'] | ['color'] | ['overlay'] | {nested}
const HEX = /^#[0-9a-f]{6}$/i;
const LIQUID_SCHEMA = {
  on: ['bool'], mode: ['enum', ['refraction', 'frosted']], blur: ['num', 0, 60], overlayColor: ['overlay'], overlayBrightness: ['num', -80, 80], overlayOpacity: ['num', 0, 90],
  refraction: ['num', 0, 100], aberration: ['num', 0, 100],
  depth: ['num', 8, 120], distance: ['num', 20, 300], clarity: ['num', 0, 100], shine: ['num', 0, 100],
  lessons: ['bool'], rows: ['bool'], inner: ['bool'], controls: ['bool'],
};
const PALETTE_SCHEMA = {
  mode: ['enum', ['off', 'image', 'colour', 'custom']], tints: ['enum', ['subject', 'tone', 'palette']], scheme: ['enum', PAL_SCHEMES.map(x => x.id)], seed: ['seed'], seedColour: ['hex'],
  light: Object.fromEntries(PAL_KEYS.map(k => [k, ['hex']])), dark: Object.fromEntries(PAL_KEYS.map(k => [k, ['hex']])),
};
const BORDER_SCHEMA = {
  width: ['num', 0, 6], style: ['enum', ['solid', 'dashed', 'dotted', 'double']], color: ['color'], strength: ['num', 0, 100],
};
const FONT_SCHEMA = { family: ['enum', ['system', 'rounded', 'humanist', 'serif', 'friendly', 'mono', 'custom', 'file']], custom: ['str', 80] };
const SOUND_SCHEMA = {
  on: ['bool'], volume: ['num', 0, 100], pack: ['enum', ['soft', 'retro']], custom: ['bool'],
  effects: { click: ['bool'], nav: ['bool'], window: ['bool'], toggle: ['bool'], expand: ['bool'], success: ['bool'], error: ['bool'], notify: ['bool'] },
};
const FX_SCHEMA = {
  speed: ['num', 25, 250], feel: ['enum', ['ios', 'spring', 'smooth', 'bouncy', 'snappy', 'linear']], stagger: ['num', 0, 200],
  pageEnter: ['enum', ['none', 'fade', 'rise', 'scale', 'blur', 'slide']],
  cardHover: ['enum', ['none', 'lift', 'scale', 'tilt']], tilt: ['num', 2, 20],
  buttons: ['enum', ['none', 'press', 'fill', 'both']],
  ripple: ['bool'], navPill: ['bool'], navSpring: ['num', 0, 100], navBounce: ['num', 0, 100], smooth: ['bool'],
  windowAnim: ['enum', ['none', 'pop', 'slide', 'zoom']],
  orbs: ['bool'], orbSpeed: ['num', 25, 300], orbOpacity: ['num', 5, 60],
  glow: ['bool'], glowSize: ['num', 60, 500], glowIntensity: ['num', 3, 60], glowColor: ['color'],
  parallax: ['bool'],
  squish: ['enum', ['off', 'subtle', 'jelly', 'stretch', 'wobble']], squishAmount: ['num', 0, 100], shockwave: ['bool'],
};

// ---- theme presets: a saved look (colours, glass, motion, font and shape; never the wallpaper or page layout) ----
const THEME_PRESET_MAX = 12;
const THEME_LOOK_KEYS = ['theme', 'fontSize', 'radius', 'density', 'iconStyle', 'flair', 'font', 'border', 'palette', 'liquid', 'fx'];
function sanitiseThemeLook(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const base = SETTINGS_DEFAULT.appearance;
  const intIn = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, n)) : d; };
  const styles = (typeof ICON_STYLES !== 'undefined' ? ICON_STYLES : [['regular'], ['bold'], ['fill'], ['duotone'], ['emoji']]).map(x => x[0]);
  const look = {
    theme: ['auto', 'light', 'dark'].includes(src.theme) ? src.theme : base.theme,
    fontSize: intIn(src.fontSize, 11, 22, base.fontSize),
    radius: intIn(src.radius, 0, 24, base.radius),
    density: ['compact', 'normal', 'relaxed'].includes(src.density) ? src.density : base.density,
    iconStyle: styles.includes(String(src.iconStyle)) ? String(src.iconStyle) : base.iconStyle,
    flair: ['off', 'subtle', 'bold'].includes(src.flair) ? src.flair : base.flair,
    font: clone(base.font), border: clone(base.border), palette: clone(base.palette), liquid: clone(base.liquid), fx: clone(base.fx),
  };
  sanitiseObj(src.font, look.font, FONT_SCHEMA);
  sanitiseObj(src.border, look.border, BORDER_SCHEMA);
  sanitiseObj(src.palette, look.palette, PALETTE_SCHEMA);
  sanitiseObj(src.liquid, look.liquid, LIQUID_SCHEMA);
  sanitiseObj(src.fx, look.fx, FX_SCHEMA);
  return look;
}
function sanitiseThemePresets(raw) {
  const out = [], seen = new Set();
  for (const p of Array.isArray(raw) ? raw : []) {
    if (!p || typeof p !== 'object') continue;
    const id = typeof p.id === 'string' && /^[a-z0-9-]{1,40}$/i.test(p.id) ? p.id : '';
    const key = id.toLowerCase();
    if (!id || key === 'default' || seen.has(key)) continue;
    seen.add(key);
    const name = (typeof p.name === 'string' ? p.name.trim() : '').slice(0, 40) || `My look ${out.length + 2}`;
    out.push({ id, name, look: sanitiseThemeLook(p.look) });
    if (out.length >= THEME_PRESET_MAX) break;
  }
  return out;
}
function captureThemeLook() {
  const A = settings.appearance;
  return sanitiseThemeLook(Object.fromEntries(THEME_LOOK_KEYS.map(k => [k, A[k]])));
}
const themeLookKey = look => JSON.stringify(sanitiseThemeLook(look));
const defaultThemeLook = () => sanitiseThemeLook(SETTINGS_DEFAULT.appearance);
function applyThemePresetLook(rawLook) {
  const look = sanitiseThemeLook(rawLook);
  const A = settings.appearance;
  for (const k of THEME_LOOK_KEYS) A[k] = clone(look[k]);
  const host = document.getElementById('cct-tt-host');
  if (host) applySettingsToHost(host);
  try { settings.onChange?.(); } catch { /* ignore */ }
  try { settings.onViewChange?.(); } catch { /* ignore */ }
  saveSettings({ now: true });
}
function applyThemePresetById(id) {
  const p = settings.appearance.presets.find(x => x.id === id);
  if (!p) return false;
  applyThemePresetLook(p.look);
  return true;
}
function themePresetCommands({ customise } = {}) {
  const list = settings.appearance.presets.map(p => ({
    id: `look-${p.id}`, group: 'Preferences', icon: 'palette', title: `Apply look: ${p.name}`, meta: 'Theme preset',
    keywords: 'theme preset look appearance colour glass motion', run: () => applyThemePresetById(p.id),
  }));
  list.push({ id: 'look-save', group: 'Preferences', icon: 'palette', title: 'Save current look as preset', meta: 'Action',
    keywords: 'theme preset look save appearance', run: () => {
      if (typeof settingsUi !== 'undefined') { settingsUi.tab = 'appearance'; settingsUi.openPresetSave = true; }
      customise?.();
    } });
  return list;
}
function sanitiseObj(raw, target, schema) {
  const src = raw && typeof raw === 'object' ? raw : {};
  for (const [k, spec] of Object.entries(schema)) {
    if (!Array.isArray(spec)) { sanitiseObj(src[k], target[k], spec); continue; }
    const v = src[k], d = target[k];
    if (spec[0] === 'bool') target[k] = typeof v === 'boolean' ? v : d;
    else if (spec[0] === 'enum') target[k] = spec[1].includes(v) ? v : d;
    else if (spec[0] === 'hex') target[k] = HEX.test(v) ? v : d;
    else if (spec[0] === 'seed') target[k] = v === 'vivid' || v === 'common' || HEX.test(v) ? v : d;
    else if (spec[0] === 'color') target[k] = (v === 'auto' || v === 'white' || v === 'accent' || HEX.test(v)) ? v : d;
    else if (spec[0] === 'overlay') target[k] = (v === 'auto' || v === 'accent2' || v === 'accent3' || HEX.test(v)) ? v : d;
    else if (spec[0] === 'str') target[k] = typeof v === 'string' ? v.slice(0, spec[1]) : d;
    else if (spec[0] === 'num') { const n = Math.round(Number(v)); target[k] = Number.isFinite(n) && v !== null && v !== '' ? Math.min(spec[2], Math.max(spec[1], n)) : d; }
  }
}

function sanitiseSettings(raw) {
  const out = clone(SETTINGS_DEFAULT);
  if (!raw || typeof raw !== 'object') return out;
  const num = (v, key, d) => {
    if (v == null || v === '') return d;
    const n = Math.round(Number(v));
    const [lo, hi] = SETTING_LIMITS[key];
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
  };
  const oneOf = (v, list, d) => list.includes(v) ? v : d;
  const bool = (v, d) => typeof v === 'boolean' ? v : d;

  const a = raw.appearance ?? {}, A = out.appearance;
  A.theme = oneOf(a.theme, ['auto', 'light', 'dark'], A.theme);
  A.fontSize = num(a.fontSize, 'fontSize', A.fontSize);
  A.scale = num(a.scale, 'scale', A.scale);
  A.radius = num(a.radius, 'radius', A.radius);
  A.density = oneOf(a.density, ['compact', 'normal', 'relaxed'], A.density);
  for (const k of ['bgBlur', 'bgDim']) A[k] = num(a[k], k, A[k]);
  A.layout = oneOf(a.layout, ['classic', 'studio', 'dock'], A.layout);
  A.flair = oneOf(a.flair, ['off', 'subtle', 'bold'], A.flair);
  A.softEdges = bool(a.softEdges, A.softEdges);
  A.iconStyle = oneOf(String(a.iconStyle), (typeof ICON_STYLES !== 'undefined' ? ICON_STYLES : [['regular','Line'],['bold','Bold'],['fill','Solid'],['duotone','Two-tone'],['emoji','Emoji']]).map(x => x[0]), A.iconStyle);
  A.listColumns = oneOf(String(a.listColumns), ['auto', '1', '2', '3'], A.listColumns);
  A.rawMarkup = bool(a.rawMarkup, A.rawMarkup);
  A.highlightSubject = typeof a.highlightSubject === 'string' ? a.highlightSubject.slice(0, 100) : A.highlightSubject;
  A.newsSplit = num(a.newsSplit, 'newsSplit', A.newsSplit);
  A.pageMargin = num(a.pageMargin, 'pageMargin', A.pageMargin);
  A.pageGap = num(a.pageGap, 'pageGap', A.pageGap);
  A.pageMaxWidth = num(a.pageMaxWidth, 'pageMaxWidth', A.pageMaxWidth);
  sanitiseObj(a.font, A.font, FONT_SCHEMA);
  sanitiseObj(a.border, A.border, BORDER_SCHEMA);
  sanitiseObj(a.palette, A.palette, PALETTE_SCHEMA);
  sanitiseObj(raw.sound ?? {}, out.sound, SOUND_SCHEMA);
  const sr = raw.search && typeof raw.search === 'object' ? raw.search : {}, S = out.search;
  S.titles = bool(sr.titles, S.titles);
  S.details = bool(sr.details, S.details);
  S.commands = bool(sr.commands, S.commands);
  const idList = (v, allowed) => [...new Set((Array.isArray(v) ? v : []).filter(x => typeof x === 'string' && allowed.includes(x)))];
  S.sourcesOff = idList(sr.sourcesOff, SEARCH_SOURCE_IDS);
  S.pagesOff = idList(sr.pagesOff, NAV_VIEW_ORDER.filter(id => id !== 'settings'));
  const nr = raw.notify && typeof raw.notify === 'object' ? raw.notify : {}, N = out.notify;
  N.dueTasks = bool(nr.dueTasks, N.dueTasks);
  N.grades = bool(nr.grades, N.grades);
  N.news = bool(nr.news, N.news);
  N.savedSearches = bool(nr.savedSearches, N.savedSearches);
  N.browser = bool(nr.browser, N.browser);
  N.quiet = bool(nr.quiet, N.quiet);
  const clockValue = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null;
  N.quietStart = clockValue(nr.quietStart) ?? N.quietStart;
  N.quietEnd = clockValue(nr.quietEnd) ?? N.quietEnd;
  const tk = raw.tasks && typeof raw.tasks === 'object' ? raw.tasks : {}, TK = out.tasks;
  TK.weekStart = oneOf(tk.weekStart, ['monday', 'sunday'], TK.weekStart);
  TK.rollOver = bool(tk.rollOver, TK.rollOver);
  const plannerDays = Math.round(Number(tk.plannerDays));
  TK.plannerDays = Number.isFinite(plannerDays) && tk.plannerDays !== null && tk.plannerDays !== '' ? Math.min(5, Math.max(3, plannerDays)) : TK.plannerDays;
  A.customCss = typeof a.customCss === 'string' ? a.customCss.slice(0, 20000) : '';
  A.presets = sanitiseThemePresets(a.presets);
  let lq = a.liquid ?? {};
  if (!('overlayOpacity' in lq) && ('level' in lq || a.panelOpacity != null || a.panelBlur != null)) {   // from v0.20 / v0.21
    const lvl = { soft: [10, 25], medium: [20, 30], strong: [25, 45] }[lq.level] ?? [20, 30];
    lq = { on: lq.on === true, blur: lq.blur > 0 ? lq.blur : lvl[0], overlayOpacity: lvl[1],
      refraction: lq.refract?.on ? lq.refract.strength : 0, aberration: lq.refract?.aberration };
    if (!lq.on && (a.panelBlur > 0 || a.panelOpacity < 100)) {          // old "card opacity / frosted blur" sliders -> glass
      lq.on = true; lq.blur = a.panelBlur || 10; lq.overlayOpacity = Math.min(90, a.panelOpacity ?? 60); lq.refraction = 0;
    }
  }
  sanitiseObj(lq, A.liquid, LIQUID_SCHEMA);
  sanitiseObj(a.fx, A.fx, FX_SCHEMA);
  // v0.20 kept the effect toggles inside "liquid"; carry them over once
  if (a.liquid && !a.fx) {
    const l = a.liquid, F = A.fx;
    if (typeof l.orbs === 'boolean') F.orbs = l.orbs;
    if (typeof l.glow === 'boolean') F.glow = l.glow;
    if (typeof l.parallax === 'boolean') F.parallax = l.parallax;
    if (l.lift === false) F.cardHover = 'none';
    if (l.fade === false) F.pageEnter = 'none';
    if (l.btnFill === false) F.buttons = 'press';
  }

  const t = raw.timetable ?? {}, T = out.timetable;
  T.fit = bool(t.fit, T.fit);
  T.pxPerHour = num(t.pxPerHour, 'pxPerHour', T.pxPerHour);
  T.minPxPerHour = num(t.minPxPerHour, 'minPxPerHour', T.minPxPerHour);
  T.hours = oneOf(t.hours, ['auto', 'custom'], T.hours);
  T.startHour = num(t.startHour, 'startHour', T.startHour);
  T.endHour = num(t.endHour, 'endHour', T.endHour);
  if (T.endHour <= T.startHour) { T.startHour = SETTINGS_DEFAULT.timetable.startHour; T.endHour = SETTINGS_DEFAULT.timetable.endHour; }
  T.timeFormat = oneOf(t.timeFormat, ['auto', '12h', '24h'], T.timeFormat);
  for (const k of ['showAxis', 'gridLines', 'nowLine', 'gapLabels']) T[k] = bool(t[k], T[k]);
  T.minGapMin = num(t.minGapMin, 'minGapMin', T.minGapMin);
  for (const k of Object.keys(T.fields)) T.fields[k] = bool(t.fields?.[k], T.fields[k]);
  T.cancelled = oneOf(t.cancelled, ['grey', 'hide', 'normal'], T.cancelled);
  T.tint = num(t.tint, 'tint', T.tint);

  // 'home' can be hidden like any other page (the logo still leads there); 'settings' cannot, because it
  // lives in the Customise drawer rather than in the navigation.
  out.nav.hidden = Array.isArray(raw.nav?.hidden)
    ? [...new Set(raw.nav.hidden.filter(x => NAV_VIEW_IDS.has(x) && x !== 'settings'))] : [...SETTINGS_DEFAULT.nav.hidden];
  out.nav.collapsed = !!raw.nav?.collapsed;
  // Preserve the user's saved prefix, then append pages omitted by an older or partial order.
  const savedOrder = Array.isArray(raw.nav?.order)
    ? raw.nav.order.filter(x => NAV_VIEW_IDS.has(x)) : [];
  out.nav.order = [...new Set([...savedOrder, ...NAV_VIEW_ORDER])];
  out.nav.width = num(raw.nav?.width, 'navWidth', out.nav.width);
  // Quick actions: known ids only, in the saved order, up to NAV_QUICK_MAX.
  const quickIds = typeof NAV_QUICK_IDS !== 'undefined' ? NAV_QUICK_IDS : new Set(SETTINGS_DEFAULT.nav.quick);
  const quickMax = typeof NAV_QUICK_MAX === 'number' ? NAV_QUICK_MAX : 6;
  out.nav.quick = Array.isArray(raw.nav?.quick)
    ? [...new Set(raw.nav.quick.filter(x => typeof x === 'string' && quickIds.has(x)))].slice(0, quickMax)
    : [...SETTINGS_DEFAULT.nav.quick];
  // Pinned pages: known pages only, never Settings, up to NAV_PINNED_MAX.
  const pinnedMax = typeof NAV_PINNED_MAX === 'number' ? NAV_PINNED_MAX : 3;
  out.nav.pinned = Array.isArray(raw.nav?.pinned)
    ? [...new Set(raw.nav.pinned.filter(x => NAV_VIEW_IDS.has(x) && x !== 'settings'))].slice(0, pinnedMax) : [];
  out.advanced.demo = bool(raw.advanced?.demo, out.advanced.demo);
  out.advanced.debugLayers = bool(raw.advanced?.debugLayers, out.advanced.debugLayers);
  return out;
}

function replaceSettings(next) {
  const s = sanitiseSettings(next);
  settings.appearance = s.appearance;
  settings.timetable = s.timetable;
  settings.nav = s.nav;
  settings.sound = s.sound;
  settings.search = s.search;
  settings.notify = s.notify;
  settings.tasks = s.tasks;
  settings.advanced = s.advanced;
}

// Migration flags share one storage object. Serialise read/merge/write cycles so independent
// migrations cannot overwrite each other's markers when pages load at the same time.
let migrationWrites = Promise.resolve();
function markMigration(key) {
  const write = async () => {
    const { migrations } = await browser.storage.local.get('migrations');
    await browser.storage.local.set({ migrations: { ...(migrations ?? {}), [key]: true } });
  };
  migrationWrites = migrationWrites.catch(() => {}).then(write);
  return migrationWrites;
}

async function loadSettings() {
  const [settingsStore, migrationStore] = await Promise.all([
    browser.storage.local.get('settings'), browser.storage.local.get('migrations'),
  ]);
  replaceSettings(settingsStore.settings);
  // Apply the loaded settings to the host element (theme, glass, blur, etc.)
  // so they take effect immediately on startup, not just when the user changes something.
  const host = document.getElementById('cct-tt-host');
  if (host) applySettingsToHost(host);
  // Health check is hidden by default. Saved settings from older versions stored every
  // visible page, so add it once unless the user has already gone through this migration.
  // If they show it again later, the saved list stays respected.
  const storedSettings = settingsStore.settings;
  if (storedSettings && typeof storedSettings === 'object' && !migrationStore.migrations?.healthHiddenDefault) {
    const hadHealthHidden = settings.nav.hidden.includes('health');
    if (!hadHealthHidden) {
      settings.nav.hidden = [...settings.nav.hidden, 'health'];
      await saveSettings({ now: true });
    }
    await markMigration('healthHiddenDefault').catch(() => {});
  }
  loadFontFile();
}

// Our own writes come back through storage.onChanged; the rev lets us ignore them (they may be stale by then).
const myRevs = new Set();
let settingsTimer = 0;
let settingsDirty = false;
function saveSettings({ now = false } = {}) {
  clearTimeout(settingsTimer);
  settingsDirty = true;
  const write = () => {
    settingsDirty = false;
    const rev = Math.random().toString(36).slice(2);
    myRevs.add(rev);
    return Promise.resolve(browser.storage.local.set({
      settings: { appearance: settings.appearance, timetable: settings.timetable, nav: settings.nav, sound: settings.sound, search: settings.search, notify: settings.notify, tasks: settings.tasks, advanced: settings.advanced, rev },
    })).catch(() => {});
  };
  if (now) return write();
  settingsTimer = setTimeout(write, 300);
}
// leaving the page or switching tab: write anything still waiting for its delay
addEventListener('visibilitychange', () => { if (document.hidden && settingsDirty) saveSettings({ now: true }); });
addEventListener('pagehide', () => { if (settingsDirty) saveSettings({ now: true }); });
const isOwnSettingsWrite = v => !!v && myRevs.has(v.rev);

const DENSITY = { compact: 0.7, normal: 1, relaxed: 1.3 };

// The colours the theme resolves to, kept in one place so code that has to work out
// what is on screen (the lesson cards) does not have to read the stylesheet.
const themeColours = { bg: '#ffffff', card: '#f5f6f8', text: '#1b1f24', dark: false };

// Mixes `amount` (0..1) of hex colour `to` into `from`. Used for the accent-based liquid glass tones.
function lgMix(from, to, amount) {
  const a = palHexToRgb(from), b = palHexToRgb(to);
  if (!a || !b || a.some(Number.isNaN) || b.some(Number.isNaN)) return from;
  const t = Math.max(0, Math.min(1, amount));
  return '#' + a.map((v, i) => Math.round((v + (b[i] - v) * t) * 255).toString(16).padStart(2, '0')).join('');
}

// Liquid glass readability: the glass keeps the chosen tint's hue but stays at the theme's light or
// dark tone, so the theme text colours and controls keep their contrast on every glass surface.
// Blends `hex` toward `toward` until it reaches `ratio` against `against`.
function glassReadable(hex, against, toward, ratio) {
  let c = hex;
  for (let i = 0; i < 28 && palContrast(c, against) < ratio; i++) c = lgMix(c, toward, 0.08);
  return c;
}

// Debug layer view (Settings > Advanced): tint every layout box in a different colour and label it with its
// tag and class names. The observer keeps newly rendered boxes stamped while the setting is on.
const DEBUG_LAYER_SEL = 'div, section, header, footer, nav, main, aside, article, form, ul, ol, table';
const DEBUG_LAYER_COLOURS = ['#e53935', '#d81b60', '#8e24aa', '#5e35b1', '#3949ab', '#1e88e5', '#00897b', '#43a047', '#f4511e', '#6d4c41', '#546e7a', '#c62828'];
const debugLayers = { root: null, observer: null, count: 0 };

function stampDebugLayer(el) {
  if (el.hasAttribute('data-debug-name') || el.closest('.set-prev')) return;
  const cls = typeof el.className === 'string' ? el.className.trim().replace(/\s+/g, '.') : '';
  const name = cls ? `${el.tagName.toLowerCase()}.${cls}` : el.tagName.toLowerCase();
  el.setAttribute('data-debug-name', name.length > 64 ? name.slice(0, 61) + '…' : name);
  el.style.setProperty('--dbg-c', DEBUG_LAYER_COLOURS[debugLayers.count++ % DEBUG_LAYER_COLOURS.length]);
  if (getComputedStyle(el).position === 'static') el.classList.add('dbg-rel');
}

function stampDebugTree(node) {
  if (node.matches?.(DEBUG_LAYER_SEL)) stampDebugLayer(node);
  for (const el of node.querySelectorAll?.(DEBUG_LAYER_SEL) ?? []) stampDebugLayer(el);
}

function applyDebugLayers(host) {
  const root = host.shadowRoot;
  if (!root) return;
  if (!settings.advanced?.debugLayers) {
    debugLayers.observer?.disconnect();
    debugLayers.observer = null; debugLayers.root = null; debugLayers.count = 0;
    for (const el of root.querySelectorAll('[data-debug-name]')) {
      el.removeAttribute('data-debug-name');
      el.classList.remove('dbg-rel');
      el.style.removeProperty('--dbg-c');
    }
    return;
  }
  if (debugLayers.root !== root || !debugLayers.observer) {
    debugLayers.observer?.disconnect();
    debugLayers.root = root; debugLayers.count = 0;
    debugLayers.observer = new MutationObserver(records => {
      for (const r of records) for (const n of r.addedNodes) stampDebugTree(n);
    });
    debugLayers.observer.observe(root, { childList: true, subtree: true });
  }
  stampDebugTree(root);
}

// Theme, font size, UI scale, accent, corner radius and density are CSS variables / attributes on the host element.
function applySettingsToHost(host) {
  if (!host) return;
  const a = settings.appearance;
  host.dataset.theme = a.theme;
  host.style.setProperty('--fs', String(a.fontSize));
  // Clamp UI scale so a corrupted setting can never blow the interface up to an unusable size.
host.style.setProperty('--z', String(Math.min(3, Math.max(0.5, a.scale / 100))));
  host.style.setProperty('--radius', a.radius + 'px');
  host.style.setProperty('--pad', String(DENSITY[a.density] ?? 1));
  host.style.setProperty('--bg-blur', a.bgBlur + 'px');
  host.style.setProperty('--bg-dim', String(a.bgDim));

  const L = a.liquid, lg = L.on, F = a.fx;
  const on = (name, v) => host.toggleAttribute(name, !!v);
  const vars = {};                                    // set, or removed when null

  // Liquid glass: blur, overlay colour and strength go in as variables; the glass CSS (and refract.js) read them.
  on('data-liquid', lg);
  on('data-refract', lg && L.mode === 'refraction' && L.refraction > 0 && !refractState.failed);
  const frostedOn = lg && L.mode === 'frosted';
  on('data-glass-frosted', frostedOn);
  // In frosted (CSS-only) mode there is no WebGL layer, so data-refract-live
  // must never be present — otherwise the reduced-transparency fallback forces
  // solid backgrounds and kills the backdrop-filter blur.
  if (frostedOn || !(lg && L.refraction > 0 && !refractState.failed)) host.removeAttribute('data-refract-live');
  on('data-glass-lessons', lg && L.lessons);
  on('data-glass-rows', lg && L.rows);
  on('data-glass-inner', lg && L.inner);
  on('data-glass-controls', lg && L.controls);
  // Colours: a palette (from the image, a colour, or by hand) replaces the built-in colours
  const dark = palIsDark(a);
  const pal = palResolve(a.palette);
  palHost = host;
  Object.assign(vars, palVars(pal, dark));
  if (!pal) vars['--accent'] = PAL_BASE.light.accent;
  if (a.palette.mode === 'image' && !pal) palEnsureSeeds(() => {
    if (palHost) applySettingsToHost(palHost);
    settings.onPalette?.();
    settings.onViewChange?.();                      // resolved palette colours reached cards and subject tints
  });
  // Liquid glass colours follow the active accent (from the palette, or the built-in defaults):
  // the backdrop gradient mixes a little accent into the page background, and the Automatic
  // overlay is a lightened accent in light mode and a darkened accent in dark mode. Second
  // accent and Third accent use the palette accents (built-in purple / pink when no palette is
  // on), and a custom #rrggbb colour is used as chosen.
  const tPal = pal ? (dark ? pal.dark : pal.light) : (dark ? PAL_BASE.dark : PAL_BASE.light);
  const accentHex = HEX.test(tPal.accent) ? tPal.accent : PAL_BASE.light.accent;
  const baseHex = HEX.test(tPal.bg) ? tPal.bg : (dark ? '#14161a' : '#ffffff');
  const gradAmt = dark ? [0.9, 0.84, 0.76] : [0.94, 0.9, 0.85];
  vars['--lg-gradient'] = `linear-gradient(135deg, ${gradAmt.map(t => lgMix(accentHex, baseHex, t)).join(', ')})`;
  vars['--lg-blur'] = L.blur + 'px';
  vars['--lg-a'] = String(L.overlayOpacity / 100);
  const overlayKey = L.overlayColor === 'accent2' || L.overlayColor === 'accent3' ? L.overlayColor : null;
  const tintHex = overlayKey
    ? (HEX.test(tPal[overlayKey]) ? tPal[overlayKey] : accentHex)
    : HEX.test(L.overlayColor) ? L.overlayColor
      : lgMix(accentHex, dark ? '#000000' : '#ffffff', dark ? 0.84 : 0.86);
  const bright = Math.max(-80, Math.min(80, Number(L.overlayBrightness) || 0));
  const finalTint = bright > 0 ? lgMix(tintHex, '#ffffff', bright / 100) : bright < 0 ? lgMix(tintHex, '#000000', -bright / 100) : tintHex;
  vars['--lg-tint'] = HEX.test(finalTint) ? [1, 3, 5].map(i => parseInt(finalTint.slice(i, i + 2), 16)).join(', ') : null;

  // What the theme actually resolves to, for the code that has to work out what is on screen.
  const hexOr = (v, fb) => HEX.test(v) ? v : fb;
  themeColours.dark = dark;
  themeColours.bg = hexOr(vars['--bg'], dark ? '#14161a' : '#ffffff');
  themeColours.card = hexOr(vars['--card'], dark ? '#1e2127' : '#f5f6f8');
  themeColours.text = hexOr(vars['--text'], dark ? '#e8eaed' : '#1b1f24');

  // Liquid glass readability: the tint sets the hue, the theme sets the tone. The glass base is mixed toward
  // the theme background until theme text stays at 7:1 or more and strong muted text at 4.6:1 or more on it.
  // Page text that sits on the glass scrim uses its own strong muted colour, checked against the worst wallpaper.
  const lgThemeMuted = hexOr(vars['--muted'], dark ? '#9aa3ad' : '#667085');
  const lgChosen = hexOr(finalTint, dark ? '#070d1a' : '#e1e7f2');
  const lgStrength = Math.max(0, Math.min(1, L.overlayOpacity / 100));
  const lgToneTarget = dark ? '#05080f' : '#ffffff';
  let lgBase = lgMix(lgChosen, themeColours.bg, 1 - (0.35 + 0.45 * lgStrength));
  let lgGlassMuted = lgMix(lgThemeMuted, themeColours.text, 0.35);
  lgBase = glassReadable(lgBase, themeColours.text, lgToneTarget, 7);
  lgBase = glassReadable(lgBase, lgGlassMuted, lgToneTarget, 4.6);
  lgGlassMuted = glassReadable(lgGlassMuted, lgBase, themeColours.text, 4.6);
  const lgScrimA = 0.84;
  const lgWorstBg = lgMix(dark ? '#ffffff' : '#000000', themeColours.bg, lgScrimA);
  const lgGapMuted = glassReadable(lgThemeMuted, lgWorstBg, themeColours.text, 4.6);
  vars['--lg-base'] = palHexToRgb(lgBase).map(v => Math.round(v * 255)).join(', ');
  vars['--lg-a-base'] = (0.86 + 0.08 * lgStrength).toFixed(2);
  vars['--lg-scrim'] = `rgba(${palHexToRgb(themeColours.bg).map(v => Math.round(v * 255)).join(', ')}, ${lgScrimA})`;
  vars['--glass-muted'] = lgGlassMuted;
  vars['--lg-muted-gap'] = lgGapMuted;

  // Motion and effects (work with or without glass)
  host.dataset.enter = F.pageEnter;
  host.dataset.hover = F.cardHover;
  host.dataset.btn = F.buttons;
  host.dataset.winanim = F.windowAnim;
  on('data-ripple', F.ripple); on('data-navpill', F.navPill); on('data-smooth', F.smooth);
  on('data-orbs', F.orbs); on('data-glow', F.glow); on('data-parallax', F.parallax);
  host.dataset.layout = a.layout;
  host.dataset.flair = a.flair;
  on('data-softedges', a.softEdges);
  host.dataset.listcols = a.listColumns;
  // Card borders: width, style and colour (colour mixed with transparent for the strength). --bc-glass is only set for a
  // custom colour, so plain glass keeps its own light rim.
  const B = a.border, bHex = HEX.test(B.color) ? B.color : null;
  const bBase = B.color === 'accent' ? 'var(--accent)' : bHex ?? 'var(--line)';
  vars['--bw'] = B.width + 'px';
  vars['--bs'] = B.style;
  vars['--bc'] = B.strength >= 100 ? bBase : `color-mix(in srgb, ${bBase} ${B.strength}%, transparent)`;
  vars['--bc-glass'] = B.color === 'auto' && B.strength >= 100 ? null : vars['--bc'];
  vars['--font'] = fontFamilyFor(a.font);
  vars['--tk'] = String(100 / F.speed);                       // duration multiplier
  vars['--ease'] = EASE[F.feel];
  vars['--stagger'] = F.stagger + 'ms';
  // Jelly sidebar: springiness sets how quickly it moves and settles, bounciness how far it
  // stretches, bounces and overshoots. Both scale around the default of 50.
  const jellySpring = 0.25 + (F.navSpring / 50) * 0.75;
  vars['--jelly-slide'] = (0.42 / jellySpring).toFixed(3) + 's';
  vars['--jelly-back'] = (0.55 / jellySpring).toFixed(3) + 's';
  vars['--jelly-b'] = (F.navBounce / 50).toFixed(2);
  vars['--jelly-spring'] = `cubic-bezier(.34, ${(1 + F.navBounce / 100 * 1.12).toFixed(2)}, .64, 1)`;
  vars['--orb-speed'] = String(100 / F.orbSpeed);
  vars['--orb-op'] = String(F.orbOpacity / 100);
  vars['--glow-size'] = F.glowSize + 'px';
  vars['--glow-a'] = String(F.glowIntensity);
  vars['--glow-c'] = F.glowColor === 'accent' ? 'var(--accent)' : HEX.test(F.glowColor) ? F.glowColor : '#ffffff';
  if (!F.parallax) vars['--parallax'] = null;
  vars['--page-margin'] = a.pageMargin + 'px';
  vars['--page-gap'] = a.pageGap + 'px';
  vars['--page-max'] = (a.pageMaxWidth > 0 ? a.pageMaxWidth + 'px' : 'none');
  vars['--page-max-w'] = (a.pageMaxWidth > 0 ? Math.min(a.pageMaxWidth, 2000) : 2000) + 'px';      // preview: unlimited counts as the widest
  // News page: share of the row given to the news feed; the Chronicle takes the rest.
  vars['--news-split'] = a.newsSplit + '%';
  for (const [k, v] of Object.entries(vars)) { if (v == null) host.style.removeProperty(k); else host.style.setProperty(k, v); }
  host.toggleAttribute('data-debug-layers', !!settings.advanced?.debugLayers);
  applyDebugLayers(host);
  applyUserCss(host);
}

// ---- palette helpers ----
let palHost = null;                                          // the host the palette was last applied to
const palIsDark = a => a.theme === 'dark' || (a.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {   // "match system": refresh resolved colours
  if (!palHost || settings.appearance.theme !== 'auto') return;
  applySettingsToHost(palHost);
  settings.onViewChange?.();
});
const cleanUserCss = css => BC.cleanUserCss(css);
function applyUserCss(host) {
  const root = host?.shadowRoot;
  if (!root) return;
  let st = root.getElementById('cct-user-css');
  const css = cleanUserCss(settings.appearance.customCss);
  if (!css) { st?.remove(); return; }
  if (!st) { st = document.createElement('style'); st.id = 'cct-user-css'; root.append(st); }
  if (st.textContent !== css) st.textContent = css;
}

// Easing curves for the "feel" setting. The two springs are sampled into a CSS linear() easing, so they really overshoot.
function springEasing(zeta, cycles, steps = 40) {
  const w = 2 * Math.PI * cycles, wd = w * Math.sqrt(1 - zeta * zeta);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const v = i === steps ? 1 : 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + (zeta * w / wd) * Math.sin(wd * t));
    pts.push(+v.toFixed(4));
  }
  return `linear(${pts.join(', ')})`;
}
const EASE = {
  ios: 'cubic-bezier(.32, .72, 0, 1)',
  spring: springEasing(0.62, 1.1),
  smooth: 'cubic-bezier(.4, 0, .2, 1)',
  bouncy: springEasing(0.38, 1.5),
  snappy: 'cubic-bezier(.2, .9, .3, 1)',
  linear: 'linear',
};
// ---- font ----
const FONT_PRESETS = {
  system: ['System', 'system-ui, sans-serif'],
  rounded: ['Rounded', 'ui-rounded, "SF Pro Rounded", "Hiragino Maru Gothic ProN", "Arial Rounded MT Bold", Nunito, system-ui, sans-serif'],
  humanist: ['Humanist', '"Segoe UI", "Helvetica Neue", Calibri, "Gill Sans", Optima, system-ui, sans-serif'],
  serif: ['Serif', 'Georgia, "Iowan Old Style", "Palatino Linotype", Palatino, serif'],
  friendly: ['Comic Sans MS', '"Comic Sans MS", "Chalkboard SE", "Trebuchet MS", Verdana, sans-serif'],
  mono: ['Monospace', 'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace'],
};
const FONT_FILE_FAMILY = 'CCT Custom';
// "Inter, Fira Sans" -> '"Inter", "Fira Sans", system-ui, sans-serif'  (anything that isn't a plain font name is dropped)
const fontStack = custom => {
  const names = String(custom ?? '').split(',').map(n => n.replace(/[^\w\s-]/g, '').trim()).filter(Boolean).slice(0, 6);
  return names.length ? `${names.map(n => `"${n}"`).join(', ')}, system-ui, sans-serif` : FONT_PRESETS.system[1];
};
function fontFamilyFor(F) {
  if (F.family === 'custom') return fontStack(F.custom);
  if (F.family === 'file') return `"${FONT_FILE_FAMILY}", system-ui, sans-serif`;
  return (FONT_PRESETS[F.family] ?? FONT_PRESETS.system)[1];
}
// An uploaded font file is kept in storage.local and registered with the page's font set when the extension starts.
async function loadFontFile() {
  try {
    const { fontFile } = await browser.storage.local.get('fontFile');
    if (!fontFile?.data) return;
    const bytes = Uint8Array.from(atob(fontFile.data), c => c.charCodeAt(0));
    const face = new FontFace(FONT_FILE_FAMILY, bytes.buffer);
    await face.load();
    document.fonts.add(face);
  } catch (err) { console.warn('[Complus] could not load the font file:', err); }
}
const uiScale = () => settings.appearance.scale / 100;
const refractState = { failed: false, active: false, error: '', status: '', backend: '', gpuNote: '' };   // set by refract.js when no glass renderer is usable

function resetSettings() {
  const presets = clone(settings.appearance.presets);          // saved looks survive a reset of the live look
  replaceSettings(null);
  settings.appearance.presets = presets;
  saveSettings({ now: true });
}

// ---- background image (kept under its own storage key so slider tweaks don't rewrite it) ----
const bgState = { image: '' };
const BG_OK = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;

async function loadBgImage() {
  const { bgImage } = await browser.storage.local.get('bgImage');
  bgState.image = typeof bgImage === 'string' && BG_OK.test(bgImage) ? bgImage : '';
}
async function setBgImage(dataUrl) {
  if (!BG_OK.test(dataUrl)) throw new Error('not a supported image');
  bgState.image = dataUrl;
  await browser.storage.local.set({ bgImage: dataUrl });
}
async function clearBgImage() {
  bgState.image = '';
  await browser.storage.local.set({ bgImage: '' });
}
function applyBackground(root) {
  const layer = root?.querySelector?.('.bg');
  if (!layer) return;
  const img = layer.querySelector('.bg-img');
  if (img) img.style.backgroundImage = bgState.image ? `url("${bgState.image}")` : '';
  layer.classList.toggle('has-image', !!bgState.image);
  root.host?.toggleAttribute('data-bgimg', !!bgState.image);
}

// Pick a file -> downscale to at most 1920px and re-encode as JPEG (stays well inside the storage quota).
// Animated GIFs are kept byte-for-byte so they stay animated; they must already fit the size cap.
async function imageFileToDataUrl(file, maxSide = 1920, maxChars = 1_800_000) {
  if (file.type === 'image/gif') {
    const raw = await new Promise((ok, no) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result || ''));
      r.onerror = () => no(new Error("couldn't read that image"));
      r.readAsDataURL(file);
    });
    if (!/^data:image\/gif;base64,[A-Za-z0-9+/=]+$/.test(raw)) throw new Error('not a supported image');
    if (raw.length <= maxChars) return raw;
    throw new Error('that GIF is too large. Use a smaller GIF or a still image');
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => no(new Error("couldn't read that image"));
      i.src = url;
    });
    const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas is unavailable');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (let q = 0.85; q >= 0.4; q -= 0.15) {
      const out = canvas.toDataURL('image/jpeg', q);
      if (out.length <= maxChars) return out;
    }
    throw new Error('that image is too large even after shrinking');
  } finally {
    URL.revokeObjectURL(url);
  }
}
