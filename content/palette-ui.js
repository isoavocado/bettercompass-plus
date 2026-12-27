// Settings > Colours: where the interface colours come from, the scheme gallery, hand-made palettes and custom CSS.
// Called from settings-ui.js with that file's small helpers.

const PAL_TINTS = [
  ['subject', 'As they are', "The colours Compass gives each subject, or the ones you set yourself. They don't change with the palette."],
  ['tone', "Match the palette's tone", "Keeps each subject's own hue, but uses the palette's lightness and strength so lessons sit comfortably with the rest."],
  ['palette', "Use the palette's colours", "Hands the subjects the palette's own accents, so the timetable and tasks are made of the same colours as everything else."],
];

const PAL_MODE_ICONS = { off: 'sun', image: 'image', colour: 'palette', custom: 'edit' };
const PAL_TINT_ICONS = { subject: 'classes', tone: 'palette', palette: 'rainbow' };

const PAL_MODES = [
  ['off', 'Built-in colours', 'The standard light and dark colours.'],
  ['image', 'From my background image', 'Finds the colours in your wallpaper and builds the whole palette around one of them.'],
  ['colour', 'From one colour', 'You choose a colour, and the palette is built around it.'],
  ['custom', 'Fully custom', 'You choose every colour yourself, for light and for dark.'],
];

// a little picture of a palette: light and dark side by side, each with a card, a line of text and the three accents
function palPreview(pal) {
  const wrap = el('span', 'pal-prev');
  for (const [name, t] of [['light', pal.light], ['dark', pal.dark]]) {
    const half = el('span', `pal-half ${name}`);
    half.style.background = t.bg;
    const card = el('i', 'pal-card');
    card.style.background = t.card; card.style.borderColor = t.line;
    const text = el('i', 'pal-text');
    text.style.background = t.text;
    const quiet = el('i', 'pal-text quiet');
    quiet.style.background = t.muted;
    card.append(text, quiet);
    const dots = el('span', 'pal-dots');
    for (const k of ['accent', 'accent2', 'accent3']) { const d = el('i'); d.style.background = t[k]; dots.append(d); }
    half.append(card, dots);
    wrap.append(half);
  }
  return wrap;
}

function palHexField(obj, key, apply) {
  const wrap = el('span', 'pal-hex');
  const c = el('input');
  c.type = 'color'; c.value = obj[key];
  const t = el('input');
  t.type = 'text'; t.value = obj[key]; t.maxLength = 7; t.spellcheck = false; t.setAttribute('aria-label', 'Hex colour');
  stopKeys(t);
  c.oninput = () => { obj[key] = c.value; t.value = c.value; apply(); };
  t.onchange = () => {
    let v = t.value.trim();
    if (v && v[0] !== '#') v = `#${v}`;
    if (HEX.test(v)) { obj[key] = v.toLowerCase(); c.value = obj[key]; apply(); }
    t.value = obj[key];
  };
  wrap.append(c, t);
  return wrap;
}

// shows or hides a section that only applies to some options (settings-ui's tab logic honours data-off)
const palSectionVisible = (card, on) => { card.dataset.off = on ? '' : '1'; card.hidden = !on || card.dataset.tab !== settingsUi.tab; };

function buildColoursTab({ section, apply, A, button, goTab }) {
  const P = () => A().palette;
  const src = section('Where the colours come from', 'Pick a source. Everything in the interface, including the accent, follows it.');
  const sch = section('Colour scheme', 'How the palette is built from the colour. Each preview shows the light theme on the left and the dark theme on the right.');
  const tin = section('Subject colours', 'The tint on lessons, class cards and task groups. A colour you set yourself for a subject (right-click a lesson) is never changed.');
  const cus = section('Custom colours', 'Every colour in the interface, for light and for dark. Changes show straight away.');
  const css = section('Your own CSS', 'Extra CSS for the whole interface, applied last. Use the colour variables so it follows your palette.');
  const srcBody = el('div', 'pal-src'), schBody = el('div'), cusBody = el('div');
  const tinBody = el('div', 'pal-modes');
  src.append(srcBody); sch.append(schBody); tin.append(tinBody); cus.append(cusBody);

  const seedNow = () => {
    const p = P();
    if (p.mode === 'colour') return p.seedColour;
    const s = palState.seeds;
    if (p.mode === 'image' && s) return HEX.test(p.seed) ? p.seed : p.seed === 'common' ? s.common : s.vivid;
    return PAL_BASE.light.accent;
  };

  function drawSource() {
    const p = P();
    const modes = el('div', 'pal-modes');
    modes.setAttribute('role', 'radiogroup');
    for (const [id, name, blurb] of PAL_MODES) {
      const b = el('button', 'pal-mode');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(p.mode === id));
      b.append(iconNode(PAL_MODE_ICONS[id] ?? 'palette'), el('strong', '', name), el('span', 'muted', blurb));
      b.onclick = () => { p.mode = id; apply(); drawAll(); };
      modes.append(b);
    }
    const nodes = [modes];

    if (p.mode === 'image') {
      if (!bgState.image) {
        const note = el('div', 'pal-note');
        note.append(el('p', '', 'There is no background image yet. Add one and the colours are taken from it.'));
        note.append(button('Choose a background image', () => goTab('appearance')));
        nodes.push(note);
      } else if (!palState.seeds) {
        nodes.push(el('p', 'status', palState.failed ? "Couldn't read colours from this image. Try another image." : 'Reading the colours in your image…'));
      } else {
        const s = palState.seeds;
        const picker = el('div', 'pal-seeds');
        picker.append(el('p', 'set-desc', 'Build the palette around:'));
        const list = el('div', 'pal-seed-list');
        const choice = (label, value, hex) => {
          const b = el('button', 'pal-seed');
          b.type = 'button';
          const on = p.seed === value || (HEX.test(p.seed) && value === p.seed);
          b.setAttribute('aria-pressed', String(on));
          const sw = el('i'); sw.style.background = hex;
          b.append(sw, el('span', '', label));
          b.title = hex;
          b.onclick = () => { p.seed = value; apply(); drawAll(); };
          list.append(b);
        };
        choice('Most vivid', 'vivid', s.vivid);
        choice('Most common', 'common', s.common);
        s.swatches.forEach((hex, i) => choice(`Colour ${i + 1}`, hex, hex));
        picker.append(list);
        nodes.push(picker);
      }
    } else if (p.mode === 'colour') {
      const r = el('div', 'set-row plain');
      const c = el('input');
      c.type = 'color'; c.value = p.seedColour;
      c.setAttribute('aria-label', 'Colour');
      c.oninput = () => { p.seedColour = c.value; apply(); drawScheme(); };
      const lab = el('span', 'set-label');
      lab.append(iconNode('palette'), el('span', 'set-label-text', 'Colour'));
      const ctl = el('div', 'set-ctl');
      ctl.append(c);
      r.append(lab, ctl);
      nodes.push(r);
    }
    srcBody.replaceChildren(...nodes);
  }

  function drawScheme() {
    const p = P();
    palSectionVisible(sch, p.mode === 'image' || p.mode === 'colour');
    if (sch.dataset.off === '1') return;
    const seed = seedNow();
    const grid = el('div', 'pal-schemes');
    grid.setAttribute('role', 'radiogroup');
    for (const s of PAL_SCHEMES) {
      const b = el('button', 'pal-scheme');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(p.scheme === s.id));
      b.append(palPreview(palBuild(seed, s.id)), el('strong', '', s.name), el('span', 'muted', s.blurb));
      b.onclick = () => { p.scheme = s.id; apply(); drawScheme(); };
      grid.append(b);
    }
    schBody.replaceChildren(grid);
  }

  function drawTints() {
    const p = P();
    palSectionVisible(tin, p.mode !== 'off');
    if (tin.dataset.off === '1') return;
    tinBody.setAttribute('role', 'radiogroup');
    tinBody.replaceChildren(...PAL_TINTS.map(([id, name, blurb]) => {
      const b = el('button', 'pal-mode');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(p.tints === id));
      b.append(iconNode(PAL_TINT_ICONS[id] ?? 'palette'), el('strong', '', name), el('span', 'muted', blurb));
      b.onclick = () => { p.tints = id; apply(); drawTints(); };
      return b;
    }));
  }

  function drawCustom() {
    const p = P();
    palSectionVisible(cus, p.mode === 'custom');
    if (cus.dataset.off === '1') return;
    const grid = el('div', 'pal-edit');
    grid.append(el('span', ''), el('strong', '', 'Light'), el('strong', '', 'Dark'));
    for (const k of PAL_KEYS) grid.append(el('span', '', PAL_LABELS[k]), palHexField(p.light, k, apply), palHexField(p.dark, k, apply));
    const tools = el('div', 'pal-tools');
    tools.append(
      button('Use the built-in colours', () => { p.light = { ...PAL_BASE.light }; p.dark = { ...PAL_BASE.dark }; apply(); drawCustom(); }),
      button('Copy light to dark', () => { p.dark = { ...p.light }; apply(); drawCustom(); }),
    );
    const pal = palResolve(p);
    if (pal) tools.append(palPreview(pal));
    cusBody.replaceChildren(grid, tools);
  }

  // custom CSS
  const ta = el('textarea', 'pal-css');
  ta.value = A().customCss; ta.rows = 9; ta.spellcheck = false; ta.maxLength = 20000;
  ta.placeholder = '.card { border-radius: 4px; }';
  stopKeys(ta);
  ta.addEventListener('input', () => { A().customCss = ta.value; apply(); });
  css.append(
    ta,
    el('p', 'set-desc', 'Variables: --bg, --card, --text, --muted, --line, --accent, --accent2, --accent3, --on-accent, --radius. Classes you can style include .card, .btn, .widget, .lw-card and .task. @import is ignored.'),
    button('Clear', () => { ta.value = ''; A().customCss = ''; apply(); }),
  );

  function drawAll() { drawSource(); drawScheme(); drawTints(); drawCustom(); }
  drawAll();
  return { redraw: drawAll };
}
