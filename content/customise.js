// The Customise drawer: the settings themselves, in the nicer drawer UI.
// The full settings UI (settings-ui.js) is mounted inside it, so the drawer is the one place for settings.
function openBcCustomise(root, { onHomeLayout, views = [], show } = {}) {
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
  const footer = el('footer', 'bc-drawer-foot');
  const home = el('button', 'btn glass');
  home.type = 'button';
  home.append(iconNode('home'), el('span', '', 'Edit Home layout'));
  home.onclick = () => { close(); onHomeLayout?.(); };
  const done = el('button', 'btn glass', 'Done'); done.type = 'button'; done.onclick = close;
  footer.append(home, done);
  dialog.append(header, body, footer);

  // the real settings, mounted in the drawer
  const disposeSettings = renderSettings(body, { views, show });

  return { ...ctl, dispose: disposeSettings };
}
