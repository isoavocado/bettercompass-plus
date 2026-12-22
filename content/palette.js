// Colour palettes: pull colours out of the background image, then build a full set of interface colours from one of them
// with a named scheme (Material You, tonal spot, analogous, complementary, ...). All colour maths is in OKLCH, which keeps
// "the same lightness" looking the same across hues, so every scheme gets readable text and surfaces by construction.
//
// A palette is { bg, card, text, muted, line, accent, accent2, accent3, onAccent } for the light theme and again for the dark one.
// settings.js (applySettingsToHost) writes the right half onto the host as --bg, --card, --text, --muted, --line, --accent,
// --accent2, --accent3 and --on-accent.

const PAL_KEYS = ['bg', 'card', 'text', 'muted', 'line', 'accent', 'accent2', 'accent3'];
const PAL_LABELS = {
  bg: 'Page background', card: 'Cards and buttons', text: 'Text', muted: 'Quiet text and icons', line: 'Borders and dividers',
  accent: 'Accent', accent2: 'Second accent (title bar, glows)', accent3: 'Third accent (bold flair)',
};
// the built-in colours, as in DESIGN.md: the starting point for a custom palette
const PAL_BASE = {
  light: { bg: '#ffffff', card: '#f5f6f8', text: '#1b1f24', muted: '#667085', line: '#e3e6ea', accent: '#2951a5', accent2: '#af52de', accent3: '#ff2d55' },
  dark: { bg: '#14161a', card: '#1e2127', text: '#e8eaed', muted: '#9aa3ad', line: '#2b2f36', accent: '#2951a5', accent2: '#af52de', accent3: '#ff2d55' },
};

// ---------- colour maths ----------
const palHexToRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const palToLin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const palFromLin = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

function palRgbToOklab(r, g, b) {                          // r, g, b in 0..1 (sRGB)
  const [lr, lg, lb] = [r, g, b].map(palToLin);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function palOklabToLinRgb(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
const palOklch = hex => {
  const [L, a, b] = palRgbToOklab(...palHexToRgb(hex));
  let C = Math.hypot(a, b), h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  if (C < 0.0005) { C = 0; h = 0; }                       // white, black and grey have no hue
  return { L, C, h };
};
// OKLCH -> #rrggbb. Colours outside the screen's range lose chroma (not lightness) until they fit.
function palHex({ L, C, h }) {
  const rad = (h * Math.PI) / 180;
  const at = c => palOklabToLinRgb(L, c * Math.cos(rad), c * Math.sin(rad));
  const fits = rgb => rgb.every(v => v >= -0.0005 && v <= 1.0005);
  let lo = 0, hi = Math.max(0, C), rgb = at(hi);
  if (!fits(rgb)) {
    for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (fits(at(mid))) lo = mid; else hi = mid; }
    rgb = at(lo);
  }
  return '#' + rgb.map(v => Math.round(palFromLin(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, '0')).join('');
}
const palLum = hex => { const [r, g, b] = palHexToRgb(hex).map(palToLin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const palContrast = (a, b) => { const [x, y] = [palLum(a), palLum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const palOn = hex => (palContrast(hex, '#ffffff') >= palContrast(hex, '#111111') ? '#ffffff' : '#111111');   // text colour that reads on `hex`
const palHue = h => ((h % 360) + 360) % 360;

// Reads a CSS colour (hex, rgb(), rgba(), or a CSS variable) and returns the text colour that sits on it
// legibly: dark text on a bright background, light text on a dark one. Used wherever a panel is filled with
// a colour we do not control (subject colours, tone colours, a user's own accent).
function palOnAny(css, fallback = '#ffffff') {
  if (!css) return fallback;
  const s = String(css).trim();
  if (!s || s === 'transparent' || s === 'none') return fallback;
  const m = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (m) {
    const h = m[1];
    const hex = h.length <= 4
      ? '#' + [...h].map(c => c + c).join('')
      : h.length === 8 ? '#' + h.slice(0, 6) : '#' + h;
    return palOn(hex);
  }
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(s);
  if (rgb) {
    const hex = '#' + [1, 2, 3].map(i => Math.round(Number(rgb[i])).toString(16).padStart(2, '0')).join('');
    return palOn(hex);
  }
  return fallback;
}

// ---------- colours from an image ----------
// pixels: RGBA bytes (a small downscaled copy of the image). Returns the colours it is made of, as
// { common: the biggest group, vivid: the most striking one, swatches: up to five distinct ones, best first }.
function palQuantise(pixels, k = 6) {
  const pts = [];
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    pts.push(palRgbToOklab(pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255));
  }
  if (!pts.length) return null;
  k = Math.min(k, pts.length);
  let cent = Array.from({ length: k }, (_, i) => pts[Math.floor(((i + 0.5) * pts.length) / k)].slice());
  let count = new Array(k).fill(0);
  for (let it = 0; it < 10; it++) {                        // a few rounds of k-means in OKLab
    const sum = Array.from({ length: k }, () => [0, 0, 0]);
    count = new Array(k).fill(0);
    for (const p of pts) {
      let best = 0, bd = Infinity;
      for (let j = 0; j < k; j++) {
        const d = (p[0] - cent[j][0]) ** 2 + (p[1] - cent[j][1]) ** 2 + (p[2] - cent[j][2]) ** 2;
        if (d < bd) { bd = d; best = j; }
      }
      sum[best][0] += p[0]; sum[best][1] += p[1]; sum[best][2] += p[2]; count[best]++;
    }
    cent = cent.map((c, j) => (count[j] ? sum[j].map(v => v / count[j]) : c));
  }
  const groups = cent.map((c, j) => {
    const C = Math.hypot(c[1], c[2]), h = ((Math.atan2(c[2], c[1]) * 180) / Math.PI + 360) % 360;
    const usable = c[0] > 0.2 && c[0] < 0.96 ? 1 : 0.15;   // near-black and near-white make poor seeds
    return { hex: palHex({ L: c[0], C, h }), n: count[j] / pts.length, C, h, score: count[j] / pts.length * (C ** 1.4) * usable };
  }).filter(g => g.n > 0);
  const common = [...groups].sort((a, b) => b.n - a.n)[0];
  const ranked = [...groups].sort((a, b) => b.score - a.score);
  const swatches = [];
  for (const g of ranked) {
    if (swatches.every(s => Math.min(Math.abs(s.h - g.h), 360 - Math.abs(s.h - g.h)) > 14 || Math.abs(s.C - g.C) > 0.06)) swatches.push(g);
    if (swatches.length === 5) break;
  }
  const vivid = ranked[0].C > 0.03 ? ranked[0] : common;    // a grey picture has no vivid colour: use what is there
  return { common: common.hex, vivid: vivid.hex, swatches: swatches.map(s => s.hex) };
}

async function palSeedsFromImage(dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  const bmp = await createImageBitmap(blob);
  const side = 56, k = Math.min(1, side / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(bmp.width * k)); cv.height = Math.max(1, Math.round(bmp.height * k));
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
  bmp.close?.();
  return palQuantise(ctx.getImageData(0, 0, cv.width, cv.height).data);
}

// What was found in the current background image (kept in memory; redone when the image changes)
const palState = { key: '', seeds: null, busy: false, failed: false };
const palImageKey = url => (url ? `${url.length}:${url.slice(40, 80)}:${url.slice(-60)}` : '');
function palEnsureSeeds(onReady) {
  const url = bgState.image, key = palImageKey(url);
  if (key === palState.key && (palState.seeds || palState.busy || palState.failed || !url)) return;
  palState.key = key; palState.seeds = null; palState.failed = false;
  if (!url) { onReady?.(); return; }
  palState.busy = true;
  palSeedsFromImage(url)
    .then(s => { if (palState.key === key) palState.seeds = s; })
    .catch(err => { palState.failed = true; console.error('[Compass Timetable] could not read colours from the background:', err); })
    .finally(() => { palState.busy = false; onReady?.(); });
}

// ---------- schemes ----------
// Each scheme turns the seed colour (hue h, chroma c) into three accent colours (p, s, t) and a tinted neutral (n).
// The seed's chroma sets how colourful the result is, so a white, black or grey seed gives a neutral palette.
const palSat = c => Math.min(1, c / 0.12);
const PAL_SCHEMES = [
  {
    id: 'materialYou', name: 'Material You',
    blurb: "Android's dynamic colour: a confident accent from your wallpaper, a softer partner colour and gently tinted surfaces.",
    make: (h, c, sat) => ({ p: { h, c: Math.min(0.15, c) }, s: { h, c: 0.05 * sat }, t: { h: h + 60, c: 0.09 * sat }, n: { h, c: 0.012 * sat } }),
  },
  {
    id: 'tonalSpot', name: 'Tonal spot',
    blurb: 'The calm version: a mid-strength accent and quiet, slightly tinted surfaces. Easy to live with all day.',
    make: (h, c, sat) => ({ p: { h, c: 0.105 * sat }, s: { h, c: 0.04 * sat }, t: { h: h + 60, c: 0.07 * sat }, n: { h, c: 0.008 * sat } }),
  },
  {
    id: 'vibrant', name: 'Vibrant',
    blurb: 'Turns the colour up: a punchy accent and lively, colourful surfaces.',
    make: (h, c, sat) => ({ p: { h, c: 0.2 * sat }, s: { h: h + 20, c: 0.1 * sat }, t: { h: h + 60, c: 0.14 * sat }, n: { h, c: 0.024 * sat } }),
  },
  {
    id: 'expressive', name: 'Expressive',
    blurb: 'Moves the hues away from the wallpaper for a playful, unexpected mix.',
    make: (h, c, sat) => ({ p: { h: h + 240, c: 0.14 * sat }, s: { h: h + 15, c: 0.07 * sat }, t: { h: h + 135, c: 0.12 * sat }, n: { h: h + 15, c: 0.016 * sat } }),
  },
  {
    id: 'faithful', name: 'Faithful',
    blurb: "Keeps the wallpaper's own colour and richness as the accent, so the interface looks like the picture.",
    make: (h, c, sat) => ({ p: { h, c: Math.min(0.24, c) }, s: { h, c: c * 0.35 }, t: { h: h + 30, c: c * 0.6 }, n: { h, c: 0.012 * sat } }),
  },
  {
    id: 'neutral', name: 'Neutral',
    blurb: 'Almost grey, with only a hint of the wallpaper. The accent stays quiet.',
    make: (h, c, sat) => ({ p: { h, c: 0.045 * sat }, s: { h, c: 0.02 * sat }, t: { h: h + 60, c: 0.03 * sat }, n: { h, c: 0.004 * sat } }),
  },
  {
    id: 'monochrome', name: 'Monochrome',
    blurb: 'Pure black, white and grey. Nothing but light and dark.',
    make: h => ({ p: { h, c: 0 }, s: { h, c: 0 }, t: { h, c: 0 }, n: { h, c: 0 } }),
  },
  {
    id: 'analogous', name: 'Analogous',
    blurb: 'Neighbouring colours on the wheel (about 30 degrees either side). Calm and cohesive.',
    make: (h, c, sat) => ({ p: { h, c: Math.min(0.17, c) }, s: { h: h - 30, c: 0.11 * sat }, t: { h: h + 30, c: 0.11 * sat }, n: { h, c: 0.01 * sat } }),
  },
  {
    id: 'complementary', name: 'Complementary',
    blurb: 'Pairs the accent with the colour directly opposite it. The strongest contrast.',
    make: (h, c, sat) => ({ p: { h, c: Math.min(0.17, c) }, s: { h: h + 180, c: 0.12 * sat }, t: { h: h + 180, c: 0.07 * sat }, n: { h, c: 0.01 * sat } }),
  },
  {
    id: 'splitComplementary', name: 'Split-complementary',
    blurb: 'Uses the two colours either side of the opposite one. Strong contrast with less tension.',
    make: (h, c, sat) => ({ p: { h, c: Math.min(0.17, c) }, s: { h: h + 150, c: 0.11 * sat }, t: { h: h + 210, c: 0.11 * sat }, n: { h, c: 0.01 * sat } }),
  },
  {
    id: 'triadic', name: 'Triadic',
    blurb: 'Three colours spaced evenly around the wheel. Balanced and colourful.',
    make: (h, c, sat) => ({ p: { h, c: Math.min(0.17, c) }, s: { h: h + 120, c: 0.11 * sat }, t: { h: h + 240, c: 0.11 * sat }, n: { h, c: 0.01 * sat } }),
  },
  {
    id: 'tetradic', name: 'Tetradic',
    blurb: 'Four colours in a square on the wheel (90 degrees apart). Rich, with the most variety.',
    make: (h, c, sat) => ({ p: { h, c: Math.min(0.17, c) }, s: { h: h + 90, c: 0.11 * sat }, t: { h: h + 180, c: 0.11 * sat }, n: { h: h + 270, c: 0.01 * sat } }),
  },
];

// One theme's colours from the scheme's roles. Light/dark mode alone sets the surfaces; the seed's lightness
// only moves the accent colours, so a pale seed and a deep seed stay visibly different without greying light
// or dark mode.
function palTheme(spec, dark, seedL) {
  const o = (r, L, mul = 1) => palHex({ L, C: r.c * mul, h: palHue(r.h) });
  const { p, s, t, n } = spec;
  const b = Math.max(-1, Math.min(1, (seedL - 0.56) / 0.28));
  const accL = dark ? 0.76 + b * 0.1 : 0.44 + b * 0.075;
  const acc2L = dark ? 0.74 + b * 0.1 : 0.54 + b * 0.075;
  return {
    bg: o(n, dark ? 0.175 : 1, dark ? 1 : 0.6),
    card: o(n, dark ? 0.227 : 0.99, dark ? 1.5 : 1.2),
    text: o(n, dark ? 0.93 : 0.21, dark ? 1 : 1.2),
    muted: o(n, dark ? 0.735 : 0.51, dark ? 2.2 : 2.4),
    line: o(n, dark ? 0.33 : 0.905, dark ? 1.8 : 1.4),
    accent: o(p, accL), accent2: o(t, acc2L), accent3: o(s, acc2L),
  };
}

// seedHex + scheme id -> { light, dark }. Keep recent results: the Colours tab redraws every scheme for the same seed.
const palCache = new Map();
const PAL_CACHE_MAX = 240;
function palBuild(seedHex, schemeId) {
  const scheme = PAL_SCHEMES.find(s => s.id === schemeId) ?? PAL_SCHEMES[0];
  const seed = (HEX.test(seedHex) ? seedHex : PAL_BASE.light.accent).toLowerCase();
  const key = `${seed}|${scheme.id}`;
  if (palCache.has(key)) return palCache.get(key);
  const { L, h, C } = palOklch(seed);
  const spec = scheme.make(h, C, palSat(C));
  const built = { light: palTheme(spec, false, L), dark: palTheme(spec, true, L) };
  if (palCache.size >= PAL_CACHE_MAX) palCache.delete(palCache.keys().next().value);
  palCache.set(key, built);
  return built;
}

// ---------- what the settings say ----------
// Returns { light, dark } or null when the palette is off (or the image's colours are not ready yet).
function palResolve(P) {
  if (!P || P.mode === 'off') return null;
  if (P.mode === 'custom') return { light: { ...PAL_BASE.light, ...P.light }, dark: { ...PAL_BASE.dark, ...P.dark } };
  let seed = null;
  if (P.mode === 'colour') seed = P.seedColour;
  else if (P.mode === 'image') {
    const s = palState.seeds;
    seed = HEX.test(P.seed) ? P.seed : s ? (P.seed === 'common' ? s.common : s.vivid) : null;
  }
  return seed ? palBuild(seed, P.scheme) : null;
}
// the host variables for one theme (null removes the variable)
function palVars(pal, dark) {
  const t = pal ? (dark ? pal.dark : pal.light) : null;
  const out = {};
  for (const k of PAL_KEYS) out[k === 'accent' ? '--accent' : `--${k}`] = t ? t[k] : null;
  out['--on-accent'] = t ? palOn(t.accent) : null;
  return out;
}


// ---------- subject colours ----------
// Timetable lessons, class cards and task groups are tinted with the subject's colour (from Compass, or the one you chose).
// With a palette on, Settings > Colours can re-tone them: 'tone' keeps each subject's hue but uses the palette's lightness and
// strength; 'palette' hands the subjects the palette's own accents. A colour you set yourself for a subject is never changed.
const palHash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return h >>> 0; };
function palRetint(key, bg, fg) {
  const P = settings.appearance.palette;
  if (!P || P.mode === 'off' || P.tints === 'subject') return { bg, fg };
  const pal = palResolve(P);
  if (!pal) return { bg, fg };
  const dark = palIsDark(settings.appearance), t = dark ? pal.dark : pal.light, ref = palOklch(t.accent);
  if (P.tints === 'tone') {
    const re = c => {
      if (!c || !HEX.test(c)) return c;
      const o = palOklch(c);
      return o.C < 0.03 ? c : palHex({ L: ref.L, C: Math.min(o.C, Math.max(ref.C, 0.08)), h: o.h });   // greys are text colours: leave them
    };
    return { bg: re(bg), fg: re(fg) };
  }
  const pool = [t.accent, t.accent2, t.accent3].flatMap(c => { const o = palOklch(c); return [c, palHex({ ...o, L: o.L + (dark ? -0.1 : 0.1) })]; });
  const c = pool[palHash(key) % pool.length];
  return { bg: c, fg: c };
}

// A colour for a subject by name (task groups, which don't come with colours): the one the timetable uses for it when the
// name matches, else a steady colour picked from the name.
function subjectColourFor(name) {
  const key = String(name ?? '').trim();
  const want = normKey(key);
  let found = null;
  for (const [k, v] of subjectsSeen) { const n = normKey(k); if (want && (n === want || n.includes(want) || want.includes(n))) { found = [k, v]; break; } }
  const [k, v] = found ?? [key, { bg: palHex({ L: 0.62, C: 0.12, h: palHash(key) % 360 }) }];
  const mine = customSubjectColours(key) ?? custom.subjects[k] ?? {};
  return subjectColours(k, mine, v.bg, v.fg).bg ?? v.bg;
}

// The colours someone set for a subject by right-clicking a lesson on the timetable.
// The key is the subject's name, but another page can spell that name a little
// differently ("8A Mathematics" vs "Mathematics"), so the match is the same fuzzy
// one subjectColourFor uses below, not just an exact one.
function customSubjectColours(name) {
  const want = normKey(name);
  if (!want) return null;
  const entries = Object.entries(custom.subjects);
  for (const [k, v] of entries) if (normKey(k) === want) return v;
  for (const [k, v] of entries) {
    const n = normKey(k);
    if (n && (n.includes(want) || want.includes(n))) return v;
  }
  return null;
}

// The accent for a subject: the "Accent colour" the person picked for it on the
// timetable, falling back to its card colour. The learning tasks use this, so a
// colour set on the timetable follows the subject onto them.
function subjectAccentFor(name) {
  const mine = customSubjectColours(name);
  if (mine?.fg) return safeColour(mine.fg) ?? subjectColourFor(name);
  return subjectColourFor(name);
}
