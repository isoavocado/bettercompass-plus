// Settings page: a tab rail on the left (appearance, layout, motion, glass, timetable, subjects, advanced) and the
// matching sections on the right. Changes apply live.
const settingsUi = { tab: 'appearance' };            // survives re-renders

// Small icons on settings cards and rows. They follow the chosen icon style through iconNode().
const SECTION_ICONS = {
  'Theme presets': 'palette', 'Appearance': 'sliders', 'Card borders': 'window',
  'Where the colours come from': 'palette', 'Colour scheme': 'rainbow', 'Subject colours': 'classes',
  'Custom colours': 'edit', 'Your own CSS': 'code', 'Pages': 'window', 'Page specific settings': 'sliders',
  'Motion & effects': 'sparkle', 'Blur': 'eye', 'Background': 'image', 'Sounds': 'sound',
  'Notifications': 'bell', 'Timetable & lessons': 'calendar', 'Sidebar': 'menu', 'Subjects': 'classes',
  'Diagnostics': 'medical', 'Demo mode': 'tools', 'Debug layers': 'eye', 'Your Compass address': 'compass', 'Backup': 'download', 'Reset': 'refresh',
};
const SETTING_ICON_RULES = [
  [/^theme$|match system/i, 'sun'], [/icon style/i, 'sparkle'], [/^font$|font size/i, 'book'],
  [/scale/i, 'sliders'], [/corner/i, 'window'], [/spacing/i, 'board'], [/highlight/i, 'star'],
  [/line style/i, 'edit'], [/^thickness$/i, 'sliders'], [/^strength$/i, 'sliders'], [/visual flair/i, 'sparkle'],
  [/interface layout/i, 'window'], [/columns/i, 'board'], [/page margins|page gap|max page width/i, 'window'],
  [/news feed/i, 'news'], [/planner|week starts/i, 'calendar'],
  [/animation speed|^feel$|page entrance|stagger|card hover|tilt|press strength|^buttons$|windows and menus/i, 'bolt'],
  [/sidebar/i, 'menu'], [/shape speed|shape opacity|glow size|glow intensity/i, 'sparkle'],
  [/glass style/i, 'window'], [/blur radius|image blur/i, 'eye'],
  [/refraction|chromatic|edge depth|bend distance|rim clarity|edge shine/i, 'eye'],
  [/overlay|colour|color/i, 'palette'], [/glow colour/i, 'palette'],
  [/image darkening/i, 'image'], [/volume/i, 'sound'], [/sound pack/i, 'music'],
  [/quiet hours/i, 'moon'], [/minimum size|size per hour|hours shown|fixed hours/i, 'calendar'],
  [/time format/i, 'clock'], [/cancelled lessons/i, 'close'], [/lesson colour/i, 'palette'],
  [/shortest break/i, 'hourglass'],
];
const settingIcon = label => (SETTING_ICON_RULES.find(([re]) => re.test(label)) ?? [null, 'sliders'])[1];

// Made-up lessons for the preview (flagged _sample so they never show up in the diagnostics or subject list).
function sampleEvents(day) {
  const at = (h, m) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m).toISOString();
  const ev = (n, period, code, subj, s, f, extra = {}) => ({
    instanceId: `sample-${day.getDate()}-${n}`, allDay: false, activityTypeName: 'StandardClass', period, title: code,
    subjectLongName: subj, start: at(...s), finish: at(...f), managers: [{ managerUserId: null, managerImportIdentifier: 'ABC' }],
    locations: [{ locationName: 'R' + (10 + n) }], backgroundColor: '#dce6f4', textColor: '#2951a5', runningStatus: 1,
    _sample: true, ...extra,
  });
  return [
    ev(1, 'P1', '9ENG1', 'English', [8, 50], [9, 38]),
    ev(2, 'P2', '9MAT1', 'Maths', [9, 38], [10, 26], { backgroundColor: '#f4e3dc', textColor: '#b5451b' }),
    ev(3, 'P3', '9SCI1', 'Science', [10, 46], [11, 34], { backgroundColor: '#dcf4e3', textColor: '#1b8a3d' }),
    ev(4, 'P4', '9HIS1', 'History', [11, 34], [12, 22], { runningStatus: 0 }),               // cancelled
    ev(5, 'P5', '9ART1', 'Art', [13, 2], [14, 38], { backgroundColor: '#efdcf4', textColor: '#7a2aa5' }),
    ev(6, '', '9ELE1', 'Elective', [13, 40], [14, 10], { backgroundColor: '#f4efdc', textColor: '#8a6d1b' }), // overlaps Art
  ];
}

function renderSettings(container, ctx) {
  const root = container.getRootNode();
  const shell = el('div', 'settings-shell');
  const rail = el('nav', 'set-tabs' + (ctx?.railHost ? '' : ' glass'));
  rail.setAttribute('aria-label', 'Settings sections');
  const page = el('div', 'settings-page');
  // The drawer gives the rail a host in its header, so the search box and tabs stay above the scrolling cards.
  if (ctx?.railHost) {
    ctx.railHost.replaceChildren(rail);
    shell.append(page);
  } else {
    shell.append(rail, page);
  }
  container.append(shell);
  let buildTab = 'appearance';                          // which tab the sections being built belong to
  let previewBox = null;

  const apply = () => {
    settings.onChange?.(); settings.onViewChange?.(); saveSettings();
    // Keep the theme-preset tiles in step with look changes made in the other Appearance rows.
    if (lookGallery?.isConnected && !lookFormOpen && !lookRenameId) drawThemePresets();
  };
  const refractCtlHook = () => settings.onChange?.();
  const redrawPreview = () => {
    if (!previewBox) return;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const events = [0, 1, 2].flatMap(n => sampleEvents(addDays(today, n)));
    previewBox.replaceChildren(buildView(events, today, addDays(today, 2), { skipWeekends: false }));
  };

  // ---- controls ----
  const previewNode = (cls, ...nodes) => {
    const p = el('div', 'set-prev ' + cls);
    p.setAttribute('aria-hidden', 'true');
    p.append(...nodes);
    return p;
  };
  // Every row has a label (with its icon) and a control group. A visual setting can also pass a live
  // preview: it sits in the same row, beside the control, so it is clear which setting it shows.
  const buildRow = (parent, label, prev, nodes) => {
    const r = el('div', 'set-row' + (nodes.length < 2 ? ' plain' : '') + (prev ? ' has-prev' : ''));
    const lab = el('span', 'set-label');
    lab.append(iconNode(settingIcon(label)), el('span', 'set-label-text', label));
    const ctl = el('div', 'set-ctl');
    ctl.append(...nodes);
    r.append(lab, ctl);
    if (prev) r.append(prev);
    // Give every slider, picker and drop-down in this row an accessible name.
    for (const n of nodes) {
      const controls = [];
      if (n?.matches?.('input, select, textarea')) controls.push(n);
      if (n?.querySelectorAll) controls.push(...n.querySelectorAll('input:not([type="hidden"]), select, textarea'));
      for (const c of controls) {
        if (!c.getAttribute('aria-label') && !c.labels?.length) c.setAttribute('aria-label', label);
      }
    }
    parent.append(r);
    return r;
  };
  const row = (parent, label, ...nodes) => buildRow(parent, label, null, nodes);
  // onRelease: apply when the thumb is let go. Needed for the scale slider: the slider itself lives inside the
  // box being scaled, so resizing it mid-drag moves the thumb out from under the pointer and the value snaps back.
  const slider = (parent, label, obj, key, [lo, hi, step = 1], fmt = v => String(v), after = () => {}, { onRelease = false, prev = null } = {}) => {
    const input = el('input');
    input.type = 'range'; input.min = lo; input.max = hi; input.step = step; input.value = obj[key];
    const val = el('span', 'val', fmt(obj[key]));
    const commit = () => { obj[key] = Number(input.value); val.textContent = fmt(obj[key]); after(); apply(); };
    if (onRelease) {
      input.oninput = () => { val.textContent = fmt(Number(input.value)); };      // label follows, layout stays put
      input.onchange = commit;
    } else {
      input.oninput = commit;
    }
    buildRow(parent, label, prev, [input, val]);
    return input;
  };
  const toggle = (parent, label, obj, key, after = () => {}) => {
    const box = el('input');
    box.type = 'checkbox'; box.checked = !!obj[key];
    box.onchange = () => { obj[key] = box.checked; after(); apply(); };
    const l = el('label', 'row check');
    l.append(box, el('span', '', label));
    parent.append(l);
    return l;
  };
  const select = (parent, label, obj, key, options, after = () => {}, prev = null) => {
    const s = el('select');
    for (const [value, text] of options) s.append(Object.assign(document.createElement('option'), { value, textContent: text }));
    s.value = obj[key];
    s.onchange = () => { obj[key] = s.value; after(); apply(); };
    buildRow(parent, label, prev, [s]);
    return s;
  };
  // colour choice: swatch chips for the presets plus a custom colour picker
  const colourChoice = (parent, label, obj, key, presets) => {
    const wrap = el('div', 'colour-chips');
    wrap.setAttribute('role', 'radiogroup');
    wrap.setAttribute('aria-label', label);
    const c = el('input');
    c.type = 'color';
    const cur = obj[key];
    c.value = HEX.test(cur) ? cur : '#7a5cff';
    const swatchKind = value => value === 'auto' ? (key === 'overlayColor' ? 'auto' : 'theme') : value;
    let customSw = null;
    const sync = () => {
      const custom = HEX.test(obj[key]);
      const active = custom ? 'custom' : obj[key];
      for (const b of wrap.querySelectorAll('.colour-chip')) b.setAttribute('aria-checked', String(b.dataset.value === active));
      c.hidden = !custom;
      if (customSw) customSw.style.background = c.value;
    };
    const commit = value => {
      if (value === 'custom') { c.hidden = false; obj[key] = c.value; c.focus(); }
      else obj[key] = value;
      sync(); apply();
    };
    const chips = [];
    for (const [value, text] of presets) {
      const b = el('button', 'colour-chip');
      b.type = 'button'; b.dataset.value = value; b.setAttribute('role', 'radio');
      const sw = el('i', 'colour-swatch'); sw.dataset.kind = swatchKind(value);
      b.append(sw, el('span', '', text));
      b.onclick = () => commit(value);
      chips.push(b); wrap.append(b);
    }
    const customChip = el('button', 'colour-chip');
    customChip.type = 'button'; customChip.dataset.value = 'custom'; customChip.setAttribute('role', 'radio');
    customSw = el('i', 'colour-swatch'); customSw.style.background = c.value;
    customChip.append(customSw, el('span', '', 'Custom…'));
    customChip.onclick = () => commit('custom');
    chips.push(customChip); wrap.append(customChip);
    c.oninput = () => { obj[key] = c.value; sync(); apply(); };
    sync();
    row(parent, label, wrap, c);
    return [...chips, c];
  };
  const section = (title, desc, { wide = false } = {}) => {
    const card = el('section', 'card' + (wide ? ' wide' : ''));
    card.dataset.id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    card.dataset.tab = buildTab;
    const cardTitle = el('h3', 'card-title set-title');
    cardTitle.append(iconNode(SECTION_ICONS[title] ?? 'settings'), el('span', 'set-title-text', title));
    card.append(cardTitle);
    if (desc) card.append(el('p', 'set-desc', desc));
    page.append(card);
    return card;
  };
  const button = (text, fn) => { const b = el('button', 'btn', text); b.onclick = fn; return b; };
  const tt = () => settings.timetable;
  const A = () => settings.appearance;
  const pt = () => { redrawPreview(); };

  // ---- theme presets ----
  buildTab = 'appearance';
  const tp = section('Theme presets', 'Save the look (theme, colours, font, shape, borders, motion and blur) and switch between looks. Your background image, page layout, sounds and data stay as they are.', { wide: true });
  const lookGallery = el('div', 'look-gallery');
  lookGallery.setAttribute('role', 'radiogroup');
  lookGallery.setAttribute('aria-label', 'Theme presets');
  const lookStatus = el('p', 'set-desc look-status');
  let lookFormOpen = false, lookRenameId = null, lookDeleteArmed = null, lookDeleteTimer = 0;
  const stopLookKeys = node => { for (const t of ['keydown', 'keyup', 'keypress']) node.addEventListener(t, e => e.stopPropagation()); };
  const lookHint = look => {
    const bits = [look.theme === 'auto' ? 'Auto theme' : look.theme === 'dark' ? 'Dark' : 'Light'];
    if (look.liquid?.on) bits.push(look.liquid.mode === 'frosted' ? 'Frosted blur' : 'Liquid glass');
    if (look.palette?.mode && look.palette.mode !== 'off') bits.push('Palette');
    return bits.join(' · ');
  };
  const lookPreviewPal = look => {
    try { return (typeof palResolve === 'function' ? palResolve(look.palette) : null) || { light: PAL_BASE.light, dark: PAL_BASE.dark }; }
    catch { return { light: PAL_BASE.light, dark: PAL_BASE.dark }; }
  };
  function drawThemePresets() {
    lookGallery.replaceChildren();
    const presets = settings.appearance.presets;
    const currentKey = themeLookKey(captureThemeLook());
    let activeName = '';
    const tile = ({ id, name, look, builtin }) => {
      const on = themeLookKey(look) === currentKey;
      if (on) activeName = name;
      const wrap = el('div', 'look-tile' + (on ? ' active' : ''));
      const pick = el('button', 'look-apply');
      pick.type = 'button';
      pick.setAttribute('role', 'radio');
      pick.setAttribute('aria-checked', String(on));
      if (typeof palPreview === 'function') pick.append(palPreview(lookPreviewPal(look)));
      pick.append(el('strong', '', name), el('span', 'muted', lookHint(look)));
      pick.onclick = () => {
        applyThemePresetLook(builtin ? defaultThemeLook() : look);
        settingsUi.tab = 'appearance';
        if (typeof ctx?.rebuild === 'function') ctx.rebuild(); else drawThemePresets();
      };
      wrap.append(pick);
      if (builtin) {
        wrap.append(el('span', 'look-builtin', 'Built in'));
      } else if (lookRenameId === id) {
        const input = el('input', 'look-name look-rename');
        input.type = 'text'; input.maxLength = 40; input.value = name;
        input.setAttribute('aria-label', `New name for ${name}`);
        stopLookKeys(input);
        let done = false;
        const commit = () => {
          if (done) return;
          const next = input.value.trim();
          if (next.toLowerCase() === 'default') {
            input.setCustomValidity('“Default” is the built-in look name.'); input.reportValidity(); return;
          }
          if (next && presets.some(p => p.id !== id && p.name.toLowerCase() === next.toLowerCase())) {
            input.setCustomValidity('That name is already used.'); input.reportValidity(); return;
          }
          done = true; lookRenameId = null;
          if (next) {
            settings.appearance.presets = sanitiseThemePresets(presets.map(p => p.id === id ? { ...p, name: next.slice(0, 40) } : p));
            apply();
          } else {
            drawThemePresets();
          }
        };
        input.addEventListener('keydown', e => {
          if (e.key === 'Enter') { e.preventDefault(); commit(); }
          else if (e.key === 'Escape') { e.preventDefault(); done = true; lookRenameId = null; drawThemePresets(); }
        });
        input.addEventListener('blur', commit);
        pick.replaceWith(input);
        setTimeout(() => { input.focus(); input.select(); }, 0);
      } else {
        const acts = el('div', 'look-actions');
        const ren = el('button', 'icon-action look-act');
        ren.type = 'button'; ren.append(iconNode('edit'));
        ren.title = `Rename ${name}`; ren.setAttribute('aria-label', `Rename ${name}`);
        ren.onclick = e => { e.stopPropagation(); lookRenameId = id; drawThemePresets(); };
        const del = el('button', 'icon-action look-act');
        del.type = 'button'; del.append(iconNode('trash'));
        del.title = `Remove ${name}`; del.setAttribute('aria-label', `Remove ${name}`);
        del.onclick = e => {
          e.stopPropagation();
          if (lookDeleteArmed !== id) {
            lookDeleteArmed = id;
            del.textContent = 'Remove?';
            del.classList.add('look-arm');
            clearTimeout(lookDeleteTimer);
            lookDeleteTimer = setTimeout(() => { lookDeleteArmed = null; drawThemePresets(); }, 3000);
            return;
          }
          clearTimeout(lookDeleteTimer);
          lookDeleteArmed = null;
          const removed = presets.find(p => p.id === id);
          const at = presets.findIndex(p => p.id === id);
          settings.appearance.presets = sanitiseThemePresets(presets.filter(p => p.id !== id));
          apply();
          if (removed && typeof showUndoToast === 'function') {
            showUndoToast(`Removed look “${removed.name}”`, () => {
              const cur = settings.appearance.presets.slice();
              cur.splice(Math.min(at, cur.length), 0, removed);
              settings.appearance.presets = sanitiseThemePresets(cur);
              apply();
            });
          }
        };
        acts.append(ren, del);
        wrap.append(acts);
      }
      lookGallery.append(wrap);
    };
    tile({ id: 'default', name: 'Default', look: defaultThemeLook(), builtin: true });
    for (const p of presets) tile({ id: p.id, name: p.name, look: p.look });
    if (lookFormOpen || settingsUi.openPresetSave) {
      settingsUi.openPresetSave = false;
      lookFormOpen = true;
      const formWrap = el('div', 'look-tile look-form');
      const input = el('input', 'look-name');
      input.type = 'text'; input.maxLength = 40;
      input.placeholder = 'Name (for example “Night study”)';
      input.value = `My look ${presets.length + 2}`;
      input.setAttribute('aria-label', 'Name for the new theme preset');
      stopLookKeys(input);
      const close = () => { lookFormOpen = false; drawThemePresets(); };
      const commit = () => {
        if (!lookFormOpen) return;
        if (presets.length >= THEME_PRESET_MAX) {
          if (typeof showUndoToast === 'function') showUndoToast(`You can save up to ${THEME_PRESET_MAX} looks. Remove one first.`);
          return;
        }
        const name = (input.value.trim() || `My look ${presets.length + 2}`).slice(0, 40);
        if (name.toLowerCase() === 'default') {
          input.setCustomValidity('“Default” is the built-in look name.'); input.reportValidity(); return;
        }
        if (presets.some(p => p.name.toLowerCase() === name.toLowerCase())) {
          input.setCustomValidity('That name is already used.'); input.reportValidity(); return;
        }
        const id = 't' + Math.random().toString(36).slice(2, 9);
        settings.appearance.presets = sanitiseThemePresets([...presets, { id, name, look: captureThemeLook() }]);
        lookFormOpen = false;
        apply();
        if (typeof showUndoToast === 'function') {
          showUndoToast(`Saved look “${name}”`, () => {
            settings.appearance.presets = sanitiseThemePresets(settings.appearance.presets.filter(p => p.id !== id));
            apply();
          });
        }
      };
      input.addEventListener('input', () => input.setCustomValidity(''));
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); commit(); }
        else if (e.key === 'Escape') { e.preventDefault(); close(); }
      });
      const actions = el('div', 'set-actions look-form-actions');
      const save = el('button', 'btn small primary', 'Save');
      save.type = 'button'; save.onclick = commit;
      const cancel = el('button', 'btn small', 'Cancel');
      cancel.type = 'button'; cancel.onclick = close;
      actions.append(save, cancel);
      formWrap.append(el('strong', '', 'Save current look'), input, actions);
      lookGallery.append(formWrap);
      setTimeout(() => { if (input.isConnected) { input.focus(); input.select(); } }, 0);
    } else {
      const add = el('button', 'look-tile look-add');
      add.type = 'button';
      add.append(el('strong', '', '+ Save current look'), el('span', 'muted', `Up to ${THEME_PRESET_MAX} saved looks`));
      add.onclick = () => { lookFormOpen = true; drawThemePresets(); };
      lookGallery.append(add);
    }
    lookStatus.textContent = presets.length
      ? (activeName ? `Using “${activeName}”.` : 'Changed from presets. Save the current look to keep it.')
      : 'Presets keep the look only. Your background image, page layout and data stay as they are.';
  }
  drawThemePresets();
  tp.append(lookStatus, lookGallery);

  // ---- appearance ----
  const ap = section('Appearance');
  const themePrev = previewNode('theme-prev');
  for (const [id, name] of [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]) {
    const tile = el('span', 'tp-tile'); tile.dataset.kind = id;
    tile.append(el('i', 'tp-swatch'), el('span', '', name));
    themePrev.append(tile);
  }
  select(ap, 'Theme', A(), 'theme', [['auto', 'Match system'], ['light', 'Light'], ['dark', 'Dark']], undefined, themePrev);
  // icon style, with a preview of the real icons in each style
  const iconPrev = previewNode('icon-prev');
  const drawIconPrev = () => {
    iconPrev.replaceChildren(...['home', 'calendar', 'news', 'tasks', 'events', 'staff', 'palette', 'settings'].map(k => iconNode(k)));
    refreshIcons(root);                                         // everything else on screen follows
  };
  select(ap, 'Icon style', A(), 'iconStyle', (typeof ICON_STYLES !== 'undefined' ? ICON_STYLES : [['regular','Line: thin outlines'],['bold','Bold line'],['fill','Solid'],['duotone','Two-tone'],['emoji','Emoji']]).map(([id, name]) => [id, name]), drawIconPrev, iconPrev);
  drawIconPrev();
  // font: a preset, fonts installed on this computer, or a font file you upload
  const Fo = A().font;
  const fontPrev = previewNode('font-prev', el('span', '', 'The quick brown fox jumps over the lazy dog. 0123456789'));
  const fontCustom = el('input', 'font-custom');
  fontCustom.type = 'text'; fontCustom.placeholder = 'Font names on this computer, e.g. Inter, Fira Sans'; fontCustom.value = Fo.custom; fontCustom.setAttribute('aria-label', 'Font names');
  for (const k of ['keydown', 'keyup', 'keypress']) fontCustom.addEventListener(k, e => e.stopPropagation());
  const fontFileInput = document.createElement('input');
  fontFileInput.type = 'file'; fontFileInput.accept = '.woff2,.woff,.ttf,.otf'; fontFileInput.hidden = true;
  const fontNote = el('p', 'status');
  const fontFileBtn = button('Choose a font file…', () => fontFileInput.click());
  const fontExtras = el('div', 'set-actions font-extras');
  fontExtras.append(fontCustom, fontFileBtn, fontFileInput);
  const syncFont = () => {
    fontPrev.style.fontFamily = fontFamilyFor(Fo);
    fontCustom.hidden = Fo.family !== 'custom';
    fontFileBtn.hidden = Fo.family !== 'file';
    fontExtras.hidden = fontCustom.hidden && fontFileBtn.hidden;
    fontNote.textContent = Fo.family === 'custom' ? "Only fonts installed on this computer can be used. If a name isn't found, the system font is used."
      : Fo.family === 'file' ? 'A .woff2, .woff, .ttf or .otf file up to 2 MB. It is kept in this browser.' : '';
  };
  select(ap, 'Font', Fo, 'family', [...Object.entries(FONT_PRESETS).map(([id, [name]]) => [id, name]), ['custom', 'Fonts on my computer…'], ['file', 'A font file I upload…']], syncFont, fontPrev);
  fontCustom.addEventListener('input', () => { Fo.custom = fontCustom.value.slice(0, 80); fontPrev.style.fontFamily = fontFamilyFor(Fo); apply(); });
  fontFileInput.onchange = async () => {
    const f = fontFileInput.files?.[0];
    fontFileInput.value = '';
    if (!f) return;
    try {
      if (f.size > 2 * 1024 * 1024) throw new Error('that file is over 2 MB');
      const bytes = new Uint8Array(await f.arrayBuffer());
      const face = new FontFace(FONT_FILE_FAMILY, bytes.buffer.slice(0));
      await face.load();
      document.fonts.add(face);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      await browser.storage.local.set({ fontFile: { name: f.name, data: btoa(bin) } });
      Fo.family = 'file';
      fontNote.textContent = `Using ${f.name}.`;
      fontPrev.style.fontFamily = fontFamilyFor(Fo);
      apply();
    } catch (err) { fontNote.textContent = `Couldn't use that file: ${err.message}.`; }
  };
  ap.append(fontExtras, fontNote);
  syncFont();
  const fsLines = el('span', 'fs-lines');
  fsLines.append(el('i'), el('i'), el('i'));
  const fsPrev = previewNode('fs-prev', el('span', 'fs-a', 'Aa'), fsLines);
  slider(ap, 'Font size', A(), 'fontSize', [11, 22], v => `${v}px`, () => {}, { prev: fsPrev });
  slider(ap, 'Scale (whole interface)', A(), 'scale', [70, 150, 5], v => `${v}%`, () => {}, { onRelease: true });
  const radiusPrev = previewNode('radius-prev', el('span', 'rp-box'), el('span', 'rp-corner'));
  slider(ap, 'Corner roundness', A(), 'radius', [0, 24], v => `${v}px`, () => {}, { prev: radiusPrev });
  const densityPrev = previewNode('density-prev', el('i', 'dp-row'), el('i', 'dp-row'), el('i', 'dp-row'));
  select(ap, 'Spacing', A(), 'density', [['compact', 'Compact'], ['normal', 'Normal'], ['relaxed', 'Relaxed']], undefined, densityPrev);
  const highlightSubject = el('input', '', A().highlightSubject);
  highlightSubject.placeholder = 'e.g. PE, Music';
  highlightSubject.maxLength = 100;
  highlightSubject.setAttribute('aria-label', 'Highlight subject');
  highlightSubject.oninput = () => { A().highlightSubject = highlightSubject.value; apply(); };
  row(ap, 'Highlight subject', highlightSubject);

  // ---- card borders ----
  const Bd = A().border;
  const bd = section('Card borders', 'The outline on cards, home widgets, windows and menus.');
  const bpCard = el('span', 'bp-card');
  bpCard.append(el('i', 'bp-line'), el('i', 'bp-line short'));
  const borderPrev = previewNode('border-prev', bpCard);
  slider(bd, 'Thickness', Bd, 'width', [0, 6], v => (v ? `${v}px` : 'None'), () => {}, { prev: borderPrev });
  select(bd, 'Line style', Bd, 'style', [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted'], ['double', 'Double (needs 3px or more)']]);
  colourChoice(bd, 'Colour', Bd, 'color', [['auto', 'Match the theme'], ['accent', 'Accent colour']]);
  slider(bd, 'Strength', Bd, 'strength', [0, 100], v => `${v}%`);

  // ---- colours ----
  buildTab = 'colours';
  const colours = buildColoursTab({ section, apply, A, button, goTab: id => showTab(id) });
  settings.onPalette = () => colours.redraw();            // the image's colours finished loading

  // ---- pages ----
  buildTab = 'layout';
  const pg = section('Pages');
  const flairPrev = previewNode('flair-prev', el('span', 'fp-title'), el('span', 'fp-bar'), el('span', 'fp-glow'));
  select(pg, 'Visual flair', A(), 'flair', [['off', 'Off: plain'], ['subtle', 'Subtle: gradient titles, accent bars, soft glows'], ['bold', 'Bold: all of that, brighter, plus an animated accent line']], undefined, flairPrev);
  toggle(pg, 'Soft scroll edges (content fades out instead of being cut off)', A(), 'softEdges', () => updateEdgeFade(root.querySelector('.main')));
  const layoutPrev = previewNode('layout-prev', el('span', 'lp-side'), el('span', 'lp-top'), el('span', 'lp-main'));
  select(pg, 'Interface layout', A(), 'layout', [['classic', 'Classic: sidebar on the left'], ['studio', 'Studio: floating top bar, roomier and fluid'], ['dock', 'Dock: navigation bar along the bottom']], undefined, layoutPrev);
  toggle(pg, 'Show the raw HTML of news posts, task descriptions and lesson plans (each news post also has its own button)', A(), 'rawMarkup');
  const colsPrev = previewNode('cols-prev', el('span'), el('span'), el('span'));
  select(pg, 'Columns in task, staff and location lists', A(), 'listColumns', [['auto', 'Automatic (fit the screen)'], ['1', '1 column'], ['2', '2 columns'], ['3', '3 columns']], undefined, colsPrev);
  pg.append(el('p', 'set-desc', 'On pages with panels (Attendance, Classes, task groups), use “Arrange” at the top of the page to drag them into the order you like.'));
  const pagePrev = previewNode('page-prev', el('span', 'pp-block'), el('span', 'pp-block'));
  slider(pg, 'Page margins', A(), 'pageMargin', [0, 48], v => `${v}px`, () => updateEdgeFade(root.querySelector('.main')), { prev: pagePrev });
  slider(pg, 'Page gap', A(), 'pageGap', [0, 48], v => `${v}px`, () => updateEdgeFade(root.querySelector('.main')));
  slider(pg, 'Max page width (0 = unlimited)', A(), 'pageMaxWidth', [0, 2000, 20], v => v === 0 ? 'Unlimited' : `${v}px`, () => updateEdgeFade(root.querySelector('.main')));

  // ---- page specific settings ----
  const ps = section('Page specific settings', 'Settings that change one page only.');
  const splitPrev = previewNode('split-prev', el('span', 'sp-news'), el('span', 'sp-chron'));
  slider(ps, 'News feed / Chronicle split', A(), 'newsSplit', [20, 80], v => `${v} / ${100 - v}`, () => {}, { prev: splitPrev });
  ps.append(el('p', 'set-desc', 'On the News feed page, the news feed and the Chronicle share one row. The first number is the news feed share and the second is the Chronicle share: 50 / 50 gives equal width, 70 / 30 gives the news feed 70%.'));
  ps.append(el('h4', 'group-label', 'Learning tasks Planner'));
  select(ps, 'Planner week starts on', settings.tasks, 'weekStart', [['monday', 'Monday'], ['sunday', 'Sunday']]);
  slider(ps, 'Planner days shown', settings.tasks, 'plannerDays', [3, 5], v => `${v} days`);
  ps.append(el('p', 'set-desc', 'The Planner shows this many days at once. Scroll it sideways to move through more days without stopping at the week ends.'));
  toggle(ps, 'Roll unfinished planned tasks over to today', settings.tasks, 'rollOver');

  // ---- motion & effects ----
  buildTab = 'motion';
  const F = A().fx;
  const mo = section('Motion & effects', 'Make the interface feel fluid. All of this works with or without Liquid glass, and is switched off by your system’s “reduce motion” setting.');
  const moCtl = { tilt: [], orbs: [], glow: [], squish: [], jelly: [] };
  slider(mo, 'Animation speed', F, 'speed', [25, 250, 5], v => `${v}%`);
  const motionPrev = previewNode('motion-prev', el('span', 'mp-dot'));
  select(mo, 'Feel', F, 'feel', [['ios', 'iOS (smooth deceleration)'], ['spring', 'Spring (slight overshoot)'], ['bouncy', 'Bouncy'], ['smooth', 'Smooth'], ['snappy', 'Snappy'], ['linear', 'Linear']], undefined, motionPrev);
  select(mo, 'Page entrance', F, 'pageEnter', [['none', 'None'], ['fade', 'Fade'], ['rise', 'Rise'], ['scale', 'Scale up'], ['blur', 'Blur in'], ['slide', 'Slide in']]);
  slider(mo, 'Stagger between cards', F, 'stagger', [0, 200, 10], v => `${v} ms`);
  select(mo, 'Card hover', F, 'cardHover', [['none', 'None'], ['lift', 'Lift'], ['scale', 'Grow'], ['tilt', '3D tilt (follows the cursor)']], () => syncAll());
  moCtl.tilt.push(slider(mo, '3D tilt amount', F, 'tilt', [2, 20], v => `${v}°`));
  select(mo, 'When you press a card', F, 'squish', [['off', 'Nothing'], ['subtle', 'A small press'], ['jelly', 'Jelly: squashes, then springs back'], ['stretch', 'Stretches toward the pointer'], ['wobble', 'Wobbles']], () => syncAll());
  moCtl.squish.push(slider(mo, 'Press strength', F, 'squishAmount', [10, 100], v => `${v}%`));
  select(mo, 'Buttons', F, 'buttons', [['none', 'Plain'], ['press', 'Squish when pressed'], ['fill', 'Fill with accent on hover'], ['both', 'Both']]);
  select(mo, 'Windows and menus open with', F, 'windowAnim', [['none', 'No animation'], ['pop', 'Pop'], ['slide', 'Slide'], ['zoom', 'Zoom']]);
  const moChecks = el('div', 'set-checks');
  toggle(moChecks, 'Sliding sidebar highlight', F, 'navPill', () => { syncAll(); placeNavPill(root.querySelector('.nav')); });
  toggle(moChecks, 'Click ripple on buttons', F, 'ripple');
  toggle(moChecks, 'Ring spreads from where you press a card', F, 'shockwave');
  toggle(moChecks, 'Smooth scrolling', F, 'smooth');
  toggle(moChecks, 'Parallax background', F, 'parallax');
  toggle(moChecks, 'Floating glow shapes', F, 'orbs', () => syncAll());
  toggle(moChecks, 'Cursor glow on cards', F, 'glow', () => syncAll());
  mo.append(moChecks);
  moCtl.jelly.push(slider(mo, 'Sidebar springiness', F, 'navSpring', [0, 100], v => `${v}%`));
  moCtl.jelly.push(slider(mo, 'Sidebar bounciness', F, 'navBounce', [0, 100], v => `${v}%`));
  moCtl.orbs.push(slider(mo, 'Shape speed', F, 'orbSpeed', [25, 300, 5], v => `${v}%`));
  moCtl.orbs.push(slider(mo, 'Shape opacity', F, 'orbOpacity', [5, 60], v => `${v}%`));
  moCtl.glow.push(slider(mo, 'Glow size', F, 'glowSize', [60, 500, 10], v => `${v}px`));
  moCtl.glow.push(slider(mo, 'Glow intensity', F, 'glowIntensity', [3, 60], v => `${v}%`));
  moCtl.glow.push(...colourChoice(mo, 'Glow colour', F, 'glowColor', [['white', 'White'], ['accent', 'Accent colour']]));

  // ---- liquid glass (optional) ----
  buildTab = 'glass';
  const L = A().liquid;
  const lg = section('Blur', 'See-through, frosted cards. Choose how blurry the glass is, what colour is laid over it, how much the background bends at the edges, and how much the colours split there.');
  const lgControls = [];
  let refractAdv = [], refractRows = [];
  const syncAll = () => {
    const frosted = L.mode === 'frosted';
    const gpu = L.on && !frosted && !refractState.failed;
    // Glass style toggle is always at the top; refraction settings only show in GPU mode
    for (const c of lgControls) c.disabled = !L.on;
    for (const c of refractAdv) c.disabled = !gpu;
    for (const r of refractRows) r.hidden = !gpu;
    for (const c of moCtl.tilt) c.disabled = F.cardHover !== 'tilt';
    for (const c of moCtl.orbs) c.disabled = !F.orbs;
    for (const c of moCtl.glow) c.disabled = !F.glow;
    for (const c of moCtl.squish) c.disabled = F.squish === 'off';
    for (const c of moCtl.jelly) c.disabled = !F.navPill;
    const backendName = refractState.backend === 'webgpu' ? 'WebGPU' : refractState.backend === 'webgl' ? 'WebGL (fallback)' : 'WebGPU with WebGL fallback';
    refractNote.textContent = refractState.failed
      ? `Refraction was switched off because: ${refractState.error || 'no GPU glass renderer is available'}. Plain frosted glass is used instead.`
      : frosted ? 'Frosted blur (CSS only) — no GPU refraction.' : `Liquid glass uses ${backendName}. Set refraction to 0% for plain frosted glass.`;
  };
  toggle(lg, 'Turn on Liquid glass', L, 'on', () => syncAll());
  // Glass/blur toggle at the top of the liquid glass settings
  const modeSel = select(lg, 'Glass style', L, 'mode', [['refraction', 'Liquid glass (WebGPU, WebGL fallback)'], ['frosted', 'Frosted blur (CSS only)']], () => syncAll());
  const glassPrev = previewNode('glass-prev', el('span', 'gp-blob one'), el('span', 'gp-blob two'), el('span', 'gp-pane'));
  lgControls.push(slider(lg, 'Blur radius', L, 'blur', [0, 60], v => `${v}px`, () => {}, { prev: glassPrev }));
  lgControls.push(...colourChoice(lg, 'Colour overlay', L, 'overlayColor', [['auto', 'Automatic (light / dark accent)'], ['accent2', 'Second accent'], ['accent3', 'Third accent']]));
  lgControls.push(slider(lg, 'Overlay brightness', L, 'overlayBrightness', [-80, 80], v => `${v > 0 ? '+' : ''}${v}%`));
  lgControls.push(slider(lg, 'Overlay strength', L, 'overlayOpacity', [0, 90], v => `${v}%`));
  // Refraction settings — one group, shown only when GPU bending is active
  const refrWrap = el('div', 'set-refract');
  refrWrap.append(el('h4', 'group-label', 'Refraction'));
  const refrSlider = slider(refrWrap, 'Refraction strength', L, 'refraction', [0, 100], v => `${v}%`, () => syncAll());
  const abSlider = slider(refrWrap, 'Chromatic aberration', L, 'aberration', [0, 100], v => `${v}%`);
  refractAdv = [
    refrSlider, abSlider,
    slider(refrWrap, 'Edge depth (how far in the bending reaches)', L, 'depth', [8, 120], v => `${v}px`),
    slider(refrWrap, 'Bend distance (how far the background shifts)', L, 'distance', [20, 300, 5], v => `${v}%`),
    slider(refrWrap, 'Rim clarity (sharp view through the edge)', L, 'clarity', [0, 100], v => `${v}%`),
    slider(refrWrap, 'Edge shine (lit rim)', L, 'shine', [0, 100], v => `${v}%`),
  ];
  refractRows.push(refrWrap);
  lg.append(refrWrap);
  lg.append(el('p', 'set-desc', 'Also give the glass look to:'));
  lgControls.push(
    toggle(lg, 'Timetable lessons', L, 'lessons').querySelector('input'),
    toggle(lg, 'List rows, tabs and option cards', L, 'rows').querySelector('input'),
    toggle(lg, 'Blocks inside windows (class and task windows)', L, 'inner').querySelector('input'),
    toggle(lg, 'Buttons, text boxes and drop-downs', L, 'controls').querySelector('input'),
  );
  lg.append(el('p', 'set-desc', 'These get the blur and see-through tint. The bending at the edges stays on the big panels. With refraction on, the blur on these small surfaces shows the bent background; with plain frosted glass the blur inside a frosted card is subtle.'));
  const refractNote = el('p', 'set-desc');
  const credit = el('p', 'set-desc', 'Style adapted from the ');
  const link = el('a', '', 'Liquid Glass Framework');
  link.href = 'https://github.com/javascript2025course-Oliver/liquid-glass-framework';
  link.target = '_blank'; link.rel = 'noopener noreferrer';
  credit.append(link, document.createTextNode(' (MIT licence).'));
  const diagOut = el('p', 'set-desc set-diag');
  const diagBtn = button('Check refraction', async () => { diagOut.textContent = 'Checking…'; diagOut.textContent = await refractDiagnose(); console.log('[Complus] refraction check\n' + diagOut.textContent); });
  diagBtn.title = 'Runs a small test of the GPU glass in this browser';
  const diagRow = el('div', 'set-actions');
  diagRow.append(diagBtn);
  refractRows.push(diagRow, diagOut, credit);
  lg.append(refractNote, diagRow, diagOut, credit);

  // ---- background ----
  buildTab = 'appearance';
  const bg = section('Background', 'Pick an image, then use blur and darkening to keep text readable. The image is stored in this browser only; animated GIFs keep playing.');
  bg.dataset.settingsSection = 'wallpaper';
  const file = el('input');
  file.type = 'file'; file.accept = 'image/*'; file.hidden = true;
  const bgNote = el('p', 'status');
  const pick = button('Choose image…', () => file.click());
  const clear = button('Remove image', async () => { await clearBgImage(); applyBackground(root); refractCtlHook(); colours.redraw(); bgNote.textContent = 'Background removed.'; });
  file.onchange = async () => {
    const f = file.files?.[0];
    if (!f) return;
    bgNote.textContent = 'Processing…';
    try {
      await setBgImage(await imageFileToDataUrl(f));
      applyBackground(root);
      refractCtlHook();
      colours.redraw();
      bgNote.textContent = '';
    } catch (err) {
      bgNote.textContent = `Couldn't use that image: ${err.message}.`;
    }
    file.value = '';
  };
  const bgActions = el('div', 'set-actions');
  bgActions.append(pick, clear, file);
  // ... or from a web address (the site has to allow other sites to use its pictures)
  const urlBox = el('input', 'bg-url');
  urlBox.type = 'text'; urlBox.placeholder = 'Or paste a picture address: https://…'; urlBox.setAttribute('aria-label', 'Background image address');
  for (const k of ['keydown', 'keyup', 'keypress']) urlBox.addEventListener(k, e => e.stopPropagation());
  const useUrl = button('Use this picture', async () => {
    const address = urlBox.value.trim();
    if (!address) { bgNote.textContent = 'Paste the address of a picture first.'; return; }
    bgNote.textContent = 'Downloading…';
    try {
      const r = await browser.runtime.sendMessage({ type: 'fetchImage', url: address });
      if (!r?.ok) throw new Error(r?.error || 'no answer from the extension');
      const bytes = Uint8Array.from(atob(r.data), c => c.charCodeAt(0));
      await setBgImage(await imageFileToDataUrl(new File([bytes], 'wallpaper', { type: r.type })));
      applyBackground(root); refractCtlHook(); colours.redraw();
      urlBox.value = ''; bgNote.textContent = '';
    } catch (err) { bgNote.textContent = `Couldn't use that address. ${err.message}`; }
  });
  urlBox.addEventListener('keydown', e => { if (e.key === 'Enter') useUrl.click(); });
  const urlRow = el('div', 'set-actions url-row');
  urlRow.append(urlBox, useUrl);
  bg.append(bgActions, urlRow, bgNote);
  const bgPrev = previewNode('bg-prev', el('span', 'bgp-img'), el('span', 'bgp-dim'));
  slider(bg, 'Image blur', A(), 'bgBlur', [0, 40], v => `${v}px`, () => {}, { prev: bgPrev });
  slider(bg, 'Image darkening', A(), 'bgDim', [0, 80], v => `${v}%`);
  syncAll();

  // ---- sounds (B13) ----
  buildTab = 'sound';
  const S = () => settings.sound;
  const so = section('Sounds', 'Short synthesized sounds for clicks, navigation, windows and notifications — no audio files needed. Browsers only allow sound after you have clicked something, so the first click is always silent.');
  toggle(so, 'Play sounds', S(), 'on', () => sfx('toggle'));
  const volPrev = previewNode('vol-prev');
  const volBars = Array.from({ length: 8 }, (_, i) => { const b = el('span', 'vol-bar'); b.style.height = `${32 + i * 9}%`; volPrev.append(b); return b; });
  const syncVolPrev = () => { const n = Math.ceil((S().volume / 100) * volBars.length); volBars.forEach((b, i) => b.classList.toggle('on', i < n)); };
  slider(so, 'Volume', S(), 'volume', [0, 100], v => `${v}%`, () => { syncVolPrev(); sfx('click'); }, { prev: volPrev });
  syncVolPrev();
  select(so, 'Sound pack', S(), 'pack', [['soft', 'Soft: gentle sine blips'], ['retro', 'Retro: square-wave bleeps']], () => sfx('click'));
  const fxChecks = el('div', 'set-checks');
  const FX_LABELS = { click: 'Button clicks', nav: 'Switching pages', window: 'Windows opening / closing', toggle: 'Switches and sliders', expand: 'Sections expanding', success: 'Things saved', error: 'Errors', notify: 'New notifications' };
  for (const k of SOUND_EFFECTS) toggle(fxChecks, FX_LABELS[k] ?? k, S().effects, k, () => sfx('toggle'));
  so.append(fxChecks);
  toggle(so, 'Use my own sound file for every effect instead', S(), 'custom', () => sfxLoadCustom());
  const sndRow = el('div', 'set-actions');
  const sndPicker = document.createElement('input');
  sndPicker.type = 'file'; sndPicker.accept = 'audio/*'; sndPicker.hidden = true;
  const sndMsg = el('p', 'status', '');
  const sndName = el('span', 'status', '');
  sndPicker.onchange = () => {
    const f = sndPicker.files?.[0];
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) { sndMsg.textContent = 'That file is over 2 MB — pick a smaller one.'; return; }
    const r = new FileReader();
    r.onload = async () => {
      await browser.storage.local.set({ soundFile: String(r.result) });
      sfxCustomReady = false; sfxCustomBuf = null; await sfxLoadCustom();
      sndName.textContent = f.name;
      sndMsg.textContent = 'Saved. Every effect now plays this file.';
      sfx('success');
    };
    r.onerror = () => { sndMsg.textContent = 'Could not read that file.'; sfx('error'); };
    r.readAsDataURL(f);
  };
  sndRow.append(button('Choose a sound file…', () => sndPicker.click()), sndName);
  so.append(sndRow, sndMsg, sndPicker);
  browser.storage.local.get('soundFile').then(r => { if (r.soundFile) sndName.textContent = 'a custom file is set'; });

  // ---- notifications ----
  buildTab = 'notifications';
  const nt = section('Notifications', 'Choose what appears in the bell. Desktop notifications and quiet hours apply while a Compass tab is open.');
  nt.append(el('h4', 'group-label', 'Sources'));
  const ntSources = el('div', 'set-checks');
  toggle(ntSources, 'Due and overdue tasks', settings.notify, 'dueTasks');
  toggle(ntSources, 'New grades', settings.notify, 'grades');
  toggle(ntSources, 'School news', settings.notify, 'news');
  toggle(ntSources, 'Saved searches', settings.notify, 'savedSearches');
  nt.append(ntSources, el('p', 'set-desc', 'Saved searches alert you only when you tick “Notify me” on that search in the search box.'));
  toggle(nt, 'Show desktop notifications', settings.notify, 'browser');
  nt.append(el('p', 'set-desc', 'Desktop notifications use your browser and system notification settings. They are sent only while a Compass tab is open.'));
  toggle(nt, 'Quiet hours (keep items in the bell, but no sound, toasts or desktop alerts)', settings.notify, 'quiet');
  const timeField = (label, key) => {
    const inp = el('input');
    inp.type = 'time'; inp.value = settings.notify[key]; inp.setAttribute('aria-label', label);
    inp.onchange = () => {
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(inp.value)) { settings.notify[key] = inp.value; apply(); }
      else inp.value = settings.notify[key];
    };
    row(nt, label, inp);
    return inp;
  };
  timeField('Quiet hours start', 'quietStart');
  timeField('Quiet hours end', 'quietEnd');
  nt.append(el('p', 'set-desc', 'Quiet hours can cross midnight (for example 22:00 to 07:00).'));

  // ---- timetable + lessons ----
  buildTab = 'timetable';
  const tb = section('Timetable & lessons', 'Lessons are drawn at their real time, so short lessons look short and breaks show as gaps. The preview below uses made-up lessons.', { wide: true });
  toggle(tb, 'Fit the whole day into the available height', tt(), 'fit', pt);
  slider(tb, 'Minimum size per hour (when fitting)', tt(), 'minPxPerHour', [20, 120], v => `${v}px`, pt);
  slider(tb, 'Size per hour (when not fitting)', tt(), 'pxPerHour', [30, 240], v => `${v}px`, pt);
  select(tb, 'Hours shown', tt(), 'hours', [['auto', 'Earliest to latest lesson'], ['custom', 'Fixed hours']], pt);
  slider(tb, 'Fixed hours: start', tt(), 'startHour', [0, 23], v => `${v}:00`, pt);
  slider(tb, 'Fixed hours: end', tt(), 'endHour', [1, 24], v => `${v}:00`, pt);
  select(tb, 'Time format', tt(), 'timeFormat', [['auto', 'Match system'], ['12h', '12-hour'], ['24h', '24-hour']], pt);
  select(tb, 'Cancelled lessons', tt(), 'cancelled', [['grey', 'Grey them out'], ['hide', 'Hide them'], ['normal', 'Show normally']], pt);
  slider(tb, 'Lesson colour strength', tt(), 'tint', [0, 100], v => `${v}%`, pt);
  slider(tb, 'Shortest break to label', tt(), 'minGapMin', [5, 60], v => `${v} min`, pt);
  const checks = el('div', 'set-checks');
  toggle(checks, 'Hour labels', tt(), 'showAxis', pt);
  toggle(checks, 'Hour lines', tt(), 'gridLines', pt);
  toggle(checks, 'Current time line', tt(), 'nowLine', pt);
  toggle(checks, 'Label breaks', tt(), 'gapLabels', pt);
  tb.append(el('h4', 'group-label', 'Show on each lesson'), checks);
  const fields = el('div', 'set-checks');
  for (const [k, label] of [['time', 'Time'], ['room', 'Room'], ['teacher', 'Teacher'], ['code', 'Class code'], ['period', 'Period']]) {
    toggle(fields, label, tt().fields, k, pt);
  }
  tb.append(fields);
  previewBox = el('div', 'set-preview-box tt-content');
  tb.append(el('h4', 'group-label', 'Preview'), previewBox);

  // ---- sidebar ----
  buildTab = 'layout';
  const sb = section('Sidebar', 'Hide pages you never use. Hidden pages stay reachable from More, the page search and the command palette. Settings always stays — it lives in the Customise drawer.');
  toggle(sb, 'Collapse the sidebar to icons (more room for content)', settings.nav, 'collapsed');

  // Quick actions: small shortcut buttons at the top of the sidebar (hidden in Studio, Dock and mobile layouts).
  sb.append(el('h4', 'group-label', 'Quick actions'),
    el('p', 'set-desc', `Shortcut buttons at the top of the sidebar. Pick up to ${typeof NAV_QUICK_MAX === 'number' ? NAV_QUICK_MAX : 6}. They are hidden in the Studio, Dock and mobile layouts so those stay clean.`));
  const quickChecks = el('div', 'set-checks');
  const drawQuickChecks = () => {
    if (typeof NAV_QUICK_ACTIONS === 'undefined') return;
    const max = typeof NAV_QUICK_MAX === 'number' ? NAV_QUICK_MAX : 6;
    quickChecks.replaceChildren(...NAV_QUICK_ACTIONS.map(act => {
      const box = el('input');
      box.type = 'checkbox';
      box.checked = settings.nav.quick.includes(act.id);
      box.disabled = !box.checked && settings.nav.quick.length >= max;
      box.onchange = () => {
        const next = new Set(settings.nav.quick);
        if (box.checked) next.add(act.id); else next.delete(act.id);
        // keep the registry order so the sidebar always reads the same way
        settings.nav.quick = NAV_QUICK_ACTIONS.map(a => a.id).filter(id => next.has(id));
        apply(); drawQuickChecks();
      };
      const l = el('label', 'row check');
      l.append(box, el('span', '', act.label));
      return l;
    }));
  };
  drawQuickChecks();
  sb.append(quickChecks);

  // Pinned pages: up to 3 pages at the top of the sidebar, with drag (or arrow) reordering.
  sb.append(el('h4', 'group-label', 'Pinned pages'),
    el('p', 'set-desc', `Pin up to ${typeof NAV_PINNED_MAX === 'number' ? NAV_PINNED_MAX : 3} pages at the top of the sidebar. Drag the grip handle or use the arrows to reorder them. The rest of the sidebar keeps its groups.`));
  const pinChecks = el('div', 'set-checks');
  const pinnedRows = el('div', 'nav-order-list pinned-order-list');
  const pinViews = (ctx?.views ?? []).filter(v => v.id !== 'settings');
  const pinLabels = Object.fromEntries(pinViews.map(v => [v.id, v.label]));
  const syncPinned = (next, redrawRows = true) => {
    settings.nav.pinned = next.slice(0, typeof NAV_PINNED_MAX === 'number' ? NAV_PINNED_MAX : 3);
    apply(); drawPinChecks(); if (redrawRows) drawPinnedRows();
  };
  const drawPinChecks = () => {
    const max = typeof NAV_PINNED_MAX === 'number' ? NAV_PINNED_MAX : 3;
    pinChecks.replaceChildren(...pinViews.map(v => {
      const box = el('input');
      box.type = 'checkbox';
      box.checked = settings.nav.pinned.includes(v.id);
      box.disabled = !box.checked && settings.nav.pinned.length >= max;
      box.onchange = () => {
        const next = settings.nav.pinned.filter(id => id !== v.id);
        if (box.checked) next.push(v.id);
        syncPinned(next);
      };
      const l = el('label', 'row check');
      l.append(box, el('span', '', v.label));
      return l;
    }));
  };
  const drawPinnedRows = () => {
    const rows = settings.nav.pinned.map((id, index) => {
      const label = pinLabels[id] ?? id;
      const item = el('div', 'nav-order-row pinned-order-row');
      item.dataset.id = id;
      const grip = el('button', 'btn small pin-drag');
      grip.append(iconNode('grip'));
      grip.type = 'button'; grip.title = `Drag ${label} to reorder`; grip.setAttribute('aria-label', `Drag ${label} to reorder`);
      const up = el('button', 'btn small'); up.append(iconNode('up')); up.type = 'button'; up.title = `Move ${label} up`; up.disabled = index === 0;
      const down = el('button', 'btn small'); down.append(iconNode('down')); down.type = 'button'; down.title = `Move ${label} down`; down.disabled = index === settings.nav.pinned.length - 1;
      const move = delta => {
        const to = index + delta;
        if (to < 0 || to >= settings.nav.pinned.length) return;
        const next = [...settings.nav.pinned];
        [next[index], next[to]] = [next[to], next[index]];
        syncPinned(next);
      };
      up.onclick = () => move(-1); down.onclick = () => move(1);
      grip.addEventListener('pointerdown', e => {
        if (settings.nav.pinned.length < 2) return;
        startReorder(e, item, {
          container: pinnedRows,
          items: () => [...pinnedRows.querySelectorAll('.pinned-order-row[data-id]')],
          scroller: root.querySelector('.main'),
          onDone: () => {
            const next = [...pinnedRows.querySelectorAll('.pinned-order-row[data-id]')].map(n => n.dataset.id);
            settings.nav.pinned = next.slice(0, typeof NAV_PINNED_MAX === 'number' ? NAV_PINNED_MAX : 3);
            apply(); drawPinChecks();
            setTimeout(drawPinnedRows, 230);          // after the glide settles, refresh the arrow states
          },
        });
      });
      item.append(grip, el('span', '', label), up, down);
      return item;
    });
    pinnedRows.replaceChildren(...(rows.length ? rows : [el('p', 'status', 'No pinned pages yet. Tick pages above to pin them.')]));
  };
  drawPinChecks(); drawPinnedRows();
  sb.append(pinChecks, pinnedRows);

  const navChecks = el('div', 'set-checks');
  for (const v of ctx?.views ?? []) {
    if (v.id === 'settings') continue;                 // Settings lives in the Customise drawer
    const box = el('input');
    box.type = 'checkbox'; box.checked = !settings.nav.hidden.includes(v.id);
    box.onchange = () => {
      const hidden = new Set(settings.nav.hidden);
      if (box.checked) hidden.delete(v.id); else hidden.add(v.id);
      settings.nav.hidden = [...hidden];
      apply();
    };
    const l = el('label', 'row check');
    l.append(box, el('span', '', v.label));
    navChecks.append(l);
  }
  sb.append(navChecks);
  sb.dataset.settingsSection = 'nav';
  sb.append(el('h4', 'group-label', 'Navigation order'), el('p', 'set-desc', 'Reorder pages within the sidebar. Hidden pages remain available from More, search and the command palette.'));
  const navOrderRows = el('div', 'nav-order-list');
  const drawNavOrder = () => {
    const labels = Object.fromEntries((ctx?.views ?? []).map(v => [v.id, v.label]));
    navOrderRows.replaceChildren(...settings.nav.order.map((id, index) => {
      const label = labels[id] ?? id;
      const item = el('div', 'nav-order-row');
      const up = el('button', 'btn small'); up.append(iconNode('up')); up.type = 'button'; up.title = `Move ${label} up`; up.disabled = index === 0;
      const down = el('button', 'btn small'); down.append(iconNode('down')); down.type = 'button'; down.title = `Move ${label} down`; down.disabled = index === settings.nav.order.length - 1;
      const move = delta => {
        const to = index + delta;
        if (to < 0 || to >= settings.nav.order.length) return;
        [settings.nav.order[index], settings.nav.order[to]] = [settings.nav.order[to], settings.nav.order[index]];
        apply(); drawNavOrder();
      };
      up.onclick = () => move(-1); down.onclick = () => move(1);
      item.append(el('span', '', label), up, down);
      return item;
    }));
  };
  drawNavOrder();
  const resetOrder = button('Reset navigation order', () => {
    settings.nav.order = (ctx?.views ?? []).map(v => v.id); apply(); drawNavOrder();
  });
  sb.append(navOrderRows, resetOrder);

  // ---- subjects ----
  buildTab = 'subjects';
  const sj = section('Subjects', 'Nickname, recolour or hide a subject everywhere. (You can also right-click a lesson.) Subjects appear here once they have been on screen.', { wide: true });
  const keys = new Set([...subjectsSeen.keys(), ...Object.keys(custom.subjects)]);
  if (!keys.size) sj.append(el('p', 'status', 'No subjects yet. Open Home so your timetable loads, then come back.'));
  for (const key of [...keys].sort((a, b) => a.localeCompare(b))) {
    const cur = custom.subjects[key] ?? {}, seen = subjectsSeen.get(key) ?? {};
    const r = el('div', 'subj-row' + (cur.hide ? ' hiding' : ''));
    const nick = el('input');
    nick.type = 'text'; nick.value = cur.nick ?? ''; nick.placeholder = 'Nickname'; nick.setAttribute('aria-label', 'Teacher nickname');
    for (const t of ['keydown', 'keyup', 'keypress']) nick.addEventListener(t, e => e.stopPropagation());
    const bgc = el('input'); bgc.type = 'color'; bgc.value = toHex(cur.bg ?? seen.bg ?? '#888888'); bgc.title = 'Card colour';
    const fgc = el('input'); fgc.type = 'color'; fgc.value = toHex(cur.fg ?? seen.fg ?? '#888888'); fgc.title = 'Accent colour';
    let bgTouched = false, fgTouched = false;
    bgc.addEventListener('input', () => { bgTouched = true; });
    fgc.addEventListener('input', () => { fgTouched = true; });
    const hide = el('input'); hide.type = 'checkbox'; hide.checked = !!cur.hide;
    const hideL = el('label', 'row check'); hideL.append(hide, el('span', '', 'Hide'));
    const reset = el('button', 'btn small', 'Reset');
    const save = async () => {
      put(custom.subjects, key, {
        nick: nick.value.trim(),
        ...(bgTouched && { bg: bgc.value }), ...(fgTouched && { fg: fgc.value }),
        hide: hide.checked,
      });
      r.classList.toggle('hiding', hide.checked);
      await saveCustom();
    };
    nick.onchange = save; bgc.onchange = save; fgc.onchange = save; hide.onchange = save;
    reset.onclick = async () => {
      delete custom.subjects[key];
      await saveCustom();
      nick.value = ''; hide.checked = false; bgTouched = fgTouched = false;
      bgc.value = toHex(seen.bg ?? '#888888'); fgc.value = toHex(seen.fg ?? '#888888');
      r.classList.remove('hiding');
    };
    r.append(el('span', 'real', key), nick, bgc, fgc, hideL, reset);
    sj.append(r);
  }

  // ---- diagnostics ----
  buildTab = 'advanced';
  const dg = section('Diagnostics', 'Lessons count as cancelled when Compass reports a status other than running normally, or says "cancelled" in the lesson text. These are the statuses seen so far, so you can check it matches what Compass shows.', { wide: true });
  if (!statusSeen.size) dg.append(el('p', 'status', 'Nothing seen yet. Open Home first.'));
  else {
    const table = el('table', 'diag');
    const headRow = el('tr');
    headRow.append(el('th', '', 'Type: status'), el('th', '', 'Example'));
    table.append(headRow);
    for (const [k, example] of statusSeen) {
      const tr = document.createElement('tr');
      tr.append(Object.assign(document.createElement('td'), { textContent: k }), Object.assign(document.createElement('td'), { textContent: example }));
      table.append(tr);
    }
    dg.append(table);
  }

  // ---- demo mode ----
  const dm = section('Demo mode', 'Replace every Compass service answer with placeholder data, so you can debug or take screenshots without any real student data. Takes effect straight away.', { wide: true });
  const demoBox = el('input'); demoBox.type = 'checkbox'; demoBox.checked = !!settings.advanced?.demo;
  const demoLbl = el('label', 'row check');
  demoLbl.append(demoBox, el('span', '', 'Demo mode (placeholder data)'));
  const demoWarn = el('p', 'status', 'Placeholder data replaces every Compass service answer — feeds, timetable, tasks, staff, reports, attendance and the documentation tree will all show sample data.');
  // Demo mode swaps the data source, so every cached Compass answer and search index must go.
  const clearDataCaches = () => {
    try { if (typeof clearApiCaches === 'function') clearApiCaches(); } catch { /* ignore */ }
    try { if (typeof searchSourceCache !== 'undefined') searchSourceCache.clear(); } catch { /* ignore */ }
    try { if (typeof svcCache !== 'undefined') svcCache.clear(); } catch { /* ignore */ }
    try { if (typeof chronicleCache !== 'undefined') { chronicleCache = null; chronicleCacheAt = 0; } } catch { /* ignore */ }
  };
  const applyDemo = () => {
    if (demoBox.checked) enableDemoMode(); else disableDemoMode();
    clearDataCaches();
  };
  demoBox.onchange = async () => {
    settings.advanced.demo = demoBox.checked;
    await saveSettings({ now: true });
    applyDemo();
    settings.onViewChange?.();                     // redraw the page with the new data source
    demoWarn.textContent = demoBox.checked
      ? 'Demo mode is on — every Compass service answer is now placeholder data.'
      : 'Demo mode is off — real Compass service answers are used again.';
  };
  // Apply immediately on open if the saved setting says demo mode is on
  if (demoBox.checked) enableDemoMode();
  dm.append(demoLbl, demoWarn);

  // ---- debug layers ----
  const dl = section('Debug layers', 'Give every box and card a different outline and tint, and show its element name, to see how the page is built. Turn it off when you are done.', { wide: true });
  toggle(dl, 'Show layer colours and names', settings.advanced, 'debugLayers');

  // ---- your Compass address ----
  const ad = section('Your Compass address', 'Any address ending in compass.education works on its own. If your school uses a different address, you can add it.');
  const here = el('p', 'status', `This page is ${location.origin}.`);
  ad.append(here, button('Add another address…', async () => { try { await browser.runtime.sendMessage({ type: 'openOptions' }); } catch { here.textContent = 'Open the extension\'s options from the add-ons page (about:addons).'; } }));

  // ---- backup ----
  const bk = section('Backup', 'Your settings, colours, widget layout and nicknames are saved in this browser automatically. A backup file lets you keep a copy or move them to another computer.');
  const withImage = el('input');
  withImage.type = 'checkbox';
  const imgLabel = el('label', 'row check');
  imgLabel.append(withImage, el('span', '', 'Include the background image (makes the file larger)'));
  const bkMsg = el('p', 'status');
  const bkRow = el('div', 'set-actions');
  const picker = document.createElement('input');
  picker.type = 'file'; picker.accept = 'application/json,.json'; picker.hidden = true;
  let pending = null;
  bkRow.append(
    button('Download a backup', async () => {
      try {
        downloadJson(`complus-backup-${new Date().toLocaleDateString('sv')}.json`, await buildBackup({ withImage: withImage.checked }));
        bkMsg.className = 'status'; bkMsg.textContent = 'Backup saved to your downloads.';
      } catch (err) { bkMsg.className = 'status error'; bkMsg.textContent = `Couldn't make the backup: ${err.message}`; }
    }),
    button('Restore from a backup…', () => picker.click()),
    picker,
  );
  picker.onchange = async () => {
    const f = picker.files?.[0];
    picker.value = '';
    if (!f) return;
    try {
      pending = checkBackup(JSON.parse(await f.text()));
      bkMsg.className = 'status';
      const backupLabels = { settings: 'settings', layout: 'widget layout', layoutPresets: 'Home layouts', activeLayoutId: 'active Home layout', custom: 'nicknames and colours', arrange: 'page arrangement', windowGeo: 'window sizes', prefs: 'preferences', migrations: 'update history', taskPlan: 'Planner plans', customEvents: 'personal events', tools: 'Tools data', savedSearches: 'saved searches', gradeGoals: 'grade goals', bgImage: 'background image' };
      const replaced = Object.keys(pending).filter(k => backupLabels[k]).map(k => backupLabels[k]);
      bkMsg.textContent = replaced.length ? `This replaces your current ${replaced.join(', ')}.` : 'This backup has nothing to restore.';
      confirmBtn.hidden = false;
    } catch (err) { pending = null; confirmBtn.hidden = true; bkMsg.className = 'status error'; bkMsg.textContent = `Couldn't read that file: ${err.message}.`; }
  };
  const confirmBtn = button('Replace my settings with this backup', async () => {
    if (!pending) return;
    confirmBtn.disabled = true;
    try {
      // Flush live Tools edits before replacing storage, so their pending save cannot land after the restore.
      if (typeof TOOLS !== 'undefined') await TOOLS.flush();
      await browser.storage.local.set(pending);
      if (typeof TOOLS !== 'undefined') TOOLS.suspend?.();
      bkMsg.className = 'status'; bkMsg.textContent = 'Restored. Reloading…';
      setTimeout(() => location.reload(), 700);
    } catch (err) { confirmBtn.disabled = false; bkMsg.className = 'status error'; bkMsg.textContent = `Couldn't restore: ${err.message}`; }
  });
  confirmBtn.hidden = true;
  bk.append(imgLabel, bkRow, confirmBtn, bkMsg);

  // ---- reset ----
  const rs = section('Reset');
  let armed = 0;
  const resetBtn = button('Reset appearance & timetable settings', async () => {
    if (!armed) {
      resetBtn.textContent = 'Click again to confirm';
      armed = setTimeout(() => { armed = 0; resetBtn.textContent = 'Reset appearance & timetable settings'; }, 3000);
      return;
    }
    clearTimeout(armed); armed = 0;
    resetSettings();
    await clearBgImage();
    if (typeof disableDemoMode === 'function') disableDemoMode();
    clearDataCaches();
    settings.onChange?.();
    settings.onViewChange?.();
    applyBackground(root);
    ctx?.rebuild?.();                                      // rebuild the drawer with the defaults, keeping it open
  });
  rs.append(el('p', 'set-desc', 'Nicknames, subject colours, Home layouts and saved looks are kept.'), resetBtn);

  // ---- search inside settings ----
  const searchBox = el('input', 'set-search');
  searchBox.type = 'search';
  searchBox.placeholder = 'Search settings…';
  searchBox.autocomplete = 'off';
  searchBox.setAttribute('aria-label', 'Search settings');
  for (const t of ['keydown', 'keyup', 'keypress']) searchBox.addEventListener(t, e => e.stopPropagation());
  const searchWrap = el('div', 'set-search-wrap');
  searchWrap.append(iconNode('search'), searchBox);
  const searchEmpty = el('p', 'status set-search-empty', 'No settings match your search.');
  searchEmpty.hidden = true;
  const SEARCH_UNIT_SELECTOR = '.set-row, .subj-row, .pal-mode, .pal-scheme, .look-tile, .set-actions, .nav-order-row, .pinned-order-row, .set-preview-box, .pal-note, .diag, .row.check';
  const SEARCH_BASE_SELECTOR = '.set-row, .subj-row, .pal-mode, .pal-scheme, .look-tile, .set-actions, .nav-order-row, .pinned-order-row, .set-preview-box, .pal-note, .diag';
  const clearSearchHides = () => { for (const n of page.querySelectorAll('.set-search-hide')) n.classList.remove('set-search-hide'); };
  const applySettingsSearch = () => {
    const tokens = normKey(searchBox.value).split(/\s+/).filter(Boolean);
    clearSearchHides();
    if (!tokens.length) {
      shell.classList.remove('settings-searching');
      searchEmpty.hidden = true;
      showTab(settingsUi.tab);
      return;
    }
    shell.classList.add('settings-searching');
    let any = false;
    for (const card of page.children) {
      if (!card.classList?.contains('card')) continue;
      const titleText = card.querySelector(':scope > .card-title')?.textContent || '';
      if (tokens.every(t => normKey(titleText).includes(t))) { card.hidden = false; any = true; continue; }
      for (const d of card.querySelectorAll('.set-desc')) d.classList.add('set-search-hide');
      const units = [...card.querySelectorAll(SEARCH_UNIT_SELECTOR)]
        .filter(u => !(u.matches('.row.check') && u.parentElement?.closest(SEARCH_BASE_SELECTOR)));
      let visible = false;
      for (const unit of units) {
        const extra = [...unit.querySelectorAll('[aria-label], [title], [placeholder]')]
          .map(n => [n.getAttribute('aria-label'), n.getAttribute('title'), n.getAttribute('placeholder')].filter(Boolean).join(' ')).join(' ');
        const hay = normKey(`${unit.textContent} ${extra}`);
        const ok = tokens.every(t => hay.includes(t));
        unit.classList.toggle('set-search-hide', !ok);
        if (ok) visible = true;
      }
      card.hidden = !visible;
      if (visible) any = true;
    }
    searchEmpty.hidden = any;
    page.scrollTop = 0;
  };
  searchBox.addEventListener('input', applySettingsSearch);

  // ---- tab rail ----
  const TABS = [
    ['appearance', 'palette', 'Appearance'], ['colours', 'rainbow', 'Colours'], ['layout', 'compass', 'Layout and pages'], ['motion', 'sparkle', 'Motion'], ['glass', 'window', 'Blur'],
    ['timetable', 'calendar', 'Timetable'], ['sound', 'sound', 'Sounds'], ['notifications', 'bell', 'Notifications'], ['subjects', 'tag', 'Subjects'], ['advanced', 'tools', 'Advanced'],
  ];
  const tabBtns = new Map();
  // The accent pill slides between tabs like the sidebar highlight: same size growth, spring and wobble.
  const placeTabPill = () => {
    const pill = tabRow.querySelector('.set-pill');
    const item = tabRow.querySelector('.set-tab[aria-current="page"]');
    if (!pill) return;
    if (!item || !item.getClientRects().length) { pill.style.opacity = '0'; pill._placed = false; return; }
    pill.style.opacity = '1';
    const grow = 3;
    const x = item.offsetLeft - grow, y = item.offsetTop - grow;
    const w = item.offsetWidth + grow * 2, h = item.offsetHeight + grow * 2;
    const moved = pill._placed && (pill._x !== x || pill._y !== y);
    Object.assign(pill.style, { width: w + 'px', height: h + 'px', translate: `${x}px ${y}px` });
    pill._x = x; pill._y = y; pill._placed = true;
    if (moved) { pill.classList.remove('wobble'); void pill.offsetWidth; pill.classList.add('wobble'); }
  };
  const showTab = id => {
    if (searchBox.value.trim()) { searchBox.value = ''; clearSearchHides(); shell.classList.remove('settings-searching'); searchEmpty.hidden = true; }
    settingsUi.tab = TABS.some(t => t[0] === id) ? id : 'appearance';
    for (const card of page.children) card.hidden = card.dataset.tab !== settingsUi.tab || card.dataset.off === '1';   // data-off: a section that only applies to the chosen option
    for (const [tid, b] of tabBtns) { if (tid === settingsUi.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
    if (settingsUi.tab === 'timetable') redrawPreview();
    page.scrollTop = 0;
    placeTabPill();
  };
  rail.append(searchWrap);
  const tabRow = el('div', 'set-tab-row');
  const tabPill = el('span', 'set-pill');
  tabPill.setAttribute('aria-hidden', 'true');
  tabRow.append(tabPill);
  rail.append(tabRow, searchEmpty);
  for (const [id, icon, label] of TABS) {
    const b = el('button', 'set-tab');
    b.type = 'button';
    b.append(iconNode(icon), el('span', '', label));
    b.onclick = () => showTab(id);
    tabBtns.set(id, b);
    tabRow.append(b);
  }
  const tabPillRO = new ResizeObserver(() => placeTabPill());
  tabPillRO.observe(tabRow);
  for (const b of tabBtns.values()) tabPillRO.observe(b);
  showTab(settingsUi.tab);
  return () => {
    clearTimeout(armed); previewBox = null; settings.onPalette = undefined;
    tabPillRO.disconnect();
  };
}
