// A compact, live-preview customisation drawer. Full controls stay in Settings.
function openBcCustomise(root, { onHomeLayout, onSettings } = {}) {
  let resetArmed = 0;
  const ctl = openBcDialog(root, {
    label: 'Customise BetterCompass', className: 'bc-customise-overlay', dialogClass: 'bc-customise',
    onClose: () => clearTimeout(resetArmed),
  });
  const { dialog, close } = ctl;
  const header = el('header', 'bc-drawer-head');
  const heading = el('div', '');
  heading.append(el('span', 'eyebrow', 'Make it yours'), el('h2', '', 'Customise'), el('p', '', 'Changes preview instantly and save on this device.'));
  const x = el('button', 'app-icon-btn'); x.type = 'button'; x.setAttribute('aria-label', 'Close customisation'); x.append(iconNode('close')); x.onclick = close;
  header.append(heading, x);
  const body = el('div', 'bc-drawer-body');
  const update = () => { settings.onChange?.(); saveSettings(); };
  const choice = (label, key, options) => {
    const row = el('label', 'bc-drawer-control');
    const select = el('select', 'select');
    select.id = `bc-${key}`;
    for (const [value, text] of options) { const o = el('option', '', text); o.value = value; select.append(o); }
    select.value = settings.appearance[key];
    select.onchange = () => { settings.appearance[key] = select.value; update(); };
    row.append(el('span', '', label), select);
    return row;
  };
  const liquid = settings.appearance.liquid;
  const glassRow = el('label', 'bc-drawer-control');
  const glass = el('select', 'select');
  glass.id = 'bc-glass';
  for (const [value, text] of [['on', 'Glass'], ['off', 'Solid surfaces']]) {
    const option = el('option', '', text); option.value = value; glass.append(option);
  }
  glass.value = liquid.on ? 'on' : 'off';
  glassRow.append(el('span', '', 'Surface style'), glass);
  const appearance = el('section', 'bc-drawer-section');
  appearance.append(el('h3', '', 'Appearance'),
    choice('Colour theme', 'theme', [['auto', 'Match device'], ['light', 'Light'], ['dark', 'Dark']]),
    choice('Icon style', 'iconStyle', ICON_STYLES.map(([id, label]) => [id, label])),
    choice('Interface layout', 'layout', [['classic', 'Classic'], ['studio', 'Studio'], ['dock', 'Dock']]),
    glassRow);
  const blurRow = el('label', 'bc-drawer-control bc-range-control');
  const blur = el('input'); blur.type = 'range'; blur.min = '0'; blur.max = '60'; blur.step = '1'; blur.value = liquid.blur;
  blur.id = 'bc-blur';
  const blurValue = el('output', '', `${liquid.blur}px`);
  const syncGlass = () => {
    glass.value = liquid.on ? 'on' : 'off';
    blur.value = liquid.blur;
    blur.disabled = !liquid.on;
    blurValue.textContent = `${liquid.blur}px`;
  };
  glass.onchange = () => { liquid.on = glass.value === 'on'; syncGlass(); update(); };
  blur.oninput = () => { liquid.blur = Number(blur.value); blurValue.textContent = `${blur.value}px`; update(); };
  blurRow.append(el('span', '', 'Glass blur'), blur, blurValue);
  appearance.append(blurRow);
  syncGlass();
  const home = el('section', 'bc-drawer-section');
  home.append(el('h3', '', 'Home & navigation'));
  const editHome = el('button', 'btn glass'); editHome.type = 'button'; editHome.append(iconNode('home'), el('span', '', 'Edit Home widget layout'));
  editHome.onclick = () => { close(); onHomeLayout?.(); };
  const nav = el('button', 'btn glass'); nav.type = 'button'; nav.append(iconNode('menu'), el('span', '', 'Navigation & full settings'));
  nav.onclick = () => { close(); onSettings?.(); setTimeout(() => root.querySelector('[data-settings-section="nav"]')?.scrollIntoView?.({ block: 'start' }), 80); };
  home.append(editHome, nav);
  const background = el('section', 'bc-drawer-section');
  background.append(el('h3', '', 'Background'));
  const bg = el('button', 'btn glass'); bg.type = 'button'; bg.append(iconNode('image'), el('span', '', 'Wallpaper, tint & effects'));
  bg.onclick = () => { close(); onSettings?.(); setTimeout(() => root.querySelector('[data-settings-section="wallpaper"]')?.scrollIntoView?.({ block: 'start' }), 80); };
  background.append(bg);
  body.append(appearance, home, background);
  const footer = el('footer', 'bc-drawer-foot');
  const reset = el('button', 'btn small', 'Reset quick controls'); reset.type = 'button';
  reset.onclick = () => {
    if (!resetArmed) {
      reset.textContent = 'Click again to confirm reset';
      resetArmed = setTimeout(() => { resetArmed = 0; reset.textContent = 'Reset quick controls'; }, 3000);
      return;
    }
    clearTimeout(resetArmed); resetArmed = 0;
    reset.textContent = 'Reset quick controls';
    const defaults = SETTINGS_DEFAULT.appearance;
    Object.assign(settings.appearance, { theme: defaults.theme, iconStyle: defaults.iconStyle, layout: defaults.layout });
    Object.assign(liquid, { on: defaults.liquid.on, blur: defaults.liquid.blur });
    for (const key of ['theme', 'iconStyle', 'layout']) body.querySelector(`#bc-${key}`).value = settings.appearance[key];
    syncGlass();
    update();
  };
  const done = el('button', 'btn glass', 'Done'); done.type = 'button'; done.onclick = close;
  footer.append(reset, done);
  dialog.append(header, body, footer);
  return ctl;
}
