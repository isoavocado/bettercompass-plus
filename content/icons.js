// Icons: iconNode(key | emoji) returns a <span class="ico icn"> with the icon.
// With emoji style (or when no SVG path exists for the key), the emoji itself is shown.
// SVG paths come from Phosphor Icons (MIT) via icons-data.js when available.

const ICON_STYLES = [
  ['regular', 'Line', 'Thin outlines. Light and quiet.'],
  ['bold', 'Bold line', 'Heavier outlines that read well when small.'],
  ['fill', 'Solid', 'Filled shapes. The punchiest.'],
  ['duotone', 'Two-tone', 'Outlines with a soft tinted fill.'],
  ['emoji', 'Emoji', "Your system's emoji."],
];

const ICON_EMOJI = {
  home: '🏠', calendar: '🗓️', news: '📰', tasks: '✅', events: '🎟️', staff: '👥',
  classes: '📚', rooms: '📍', attendance: '📊', reports: '📄', bell: '🔔', sparkle: '✨',
  settings: '⚙️', clock: '🕒', weather: '⛅', done: '✔️', notes: '📝', link: '🔗',
  whatsnew: '🆕', compass: '🧭', rainbow: '🌈', tools: '🛠️',
  holiday: '🏖️', term: '⏳', code: '💻', hello: '👋', timer: '⏱️', download: '⬇️',
  upload: '⬆️', close: '✕', down: '▾', right: '›', left: '‹', search: '🔍', eye: '👁️',
  eyeoff: '🙈', trash: '🗑️', plus: '+', grip: '⠿', palette: '🎨', window: '🪟',
  sound: '🔊', soundoff: '🔇', save: '💾', user: '👤', lock: '🔒', medical: '🩺',
  warning: '⚠️', info: 'ℹ️', check: '✓', image: '🖼️', sun: '☀️', moon: '🌙',
  chart: '📈', grad: '🎓', book: '📖', star: '⭐', refresh: '↻', radar: '🕸️',
  more: '⋯', menu: '☰', filter: '🔽', external: '↗', globe: '🌐', sliders: '🎚️',
  folder: '📁', tag: '🏷️', trophy: '🏆', pencil: '✏️', swap: '⇄', hourglass: '⌛',
  up: '▴', rain: '🌧️', storm: '⛈️', wind: '💨', thermometer: '🌡️', snow: '❄️',
  target: '🎯', heart: '❤️', music: '🎵', mail: '✉️', pin: '📌', shield: '🛡️', id: '🪪',
  bolt: '⚡', board: '🖍️', graph: '📉', copy: '📋', edit: '✎', reset: '⟲', undo: '↶', redo: '↷',
  play: '▶', pause: '⏸', skip: '⏭',
};

const ICON_BY_EMOJI = Object.fromEntries(Object.entries(ICON_EMOJI).map(([k, e]) => [e, k]));
const iconProto = new Map();

function iconKey(x) {
  return Object.prototype.hasOwnProperty.call(ICON_EMOJI, x) ? x : ICON_BY_EMOJI[x] ?? null;
}

// ICON_DATA may be defined by icons-data.js (generated from Phosphor). When absent, emoji fallback is used.
function iconSvg(style, key) {
  if (typeof ICON_DATA === 'undefined') return null;
  const id = `${style}/${key}`;
  if (!iconProto.has(id)) {
    let node = null;
    const markup = ICON_DATA[style]?.[key];
    if (markup) {
      const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor" focusable="false">${markup}</svg>`, 'image/svg+xml');
      if (!doc.querySelector('parsererror')) node = document.importNode(doc.documentElement, true);
    }
    iconProto.set(id, node);
  }
  return iconProto.get(id)?.cloneNode(true) ?? null;
}

function iconNode(x, { size } = {}) {
  const key = iconKey(x);
  const style = (typeof settings !== 'undefined' && settings.appearance?.iconStyle) || 'emoji';
  const span = document.createElement('span');
  span.className = 'ico icn';
  span.setAttribute('aria-hidden', 'true');
  if (key) span.dataset.icon = key;
  if (size) span.style.setProperty('--icon-size', size);
  const svg = (key && style !== 'emoji') ? iconSvg(style, key) : null;
  if (svg) span.append(svg);
  else { span.classList.add('emoji'); span.textContent = key ? ICON_EMOJI[key] : String(x ?? ''); }
  return span;
}

// swap every icon under `root` for one in the current style
function refreshIcons(root) {
  for (const old of root.querySelectorAll('.icn[data-icon]')) {
    const fresh = iconNode(old.dataset.icon);
    if (old.style.cssText) fresh.style.cssText = old.style.cssText;
    old.replaceWith(fresh);
  }
}