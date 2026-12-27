// The Customise drawer: the settings themselves, in the nicer drawer UI.
// The full settings UI (settings-ui.js) is mounted inside it, so the drawer is the one place for settings.
function openBcCustomise(root, { onHomeLayout, views = [], show } = {}) {
  let resetArmed = 0;
  const ctl = openBcDialog(root, {
    label: 'Customise Complus', className: 'bc-customise-overlay', dialogClass: 'bc-customise',
    // A side panel, not a modal: the page stays usable and shifts left to make room.
    modal: false, panel: true, backdropClose: false,
    onClose: () => clearTimeout(resetArmed),
  });
  const { dialog, close } = ctl;
  const header = el('header', 'bc-drawer-head');
  const headTop = el('div', 'bc-drawer-head-top');
  const heading = el('div', '');
  heading.append(el('h2', '', 'Settings'));
  const x = el('button', 'app-icon-btn'); x.type = 'button'; x.setAttribute('aria-label', 'Close settings'); x.append(iconNode('close')); x.onclick = close;
  headTop.append(heading, x);
  const strip = el('div', 'bc-drawer-strip');
  header.append(headTop, strip);
  const body = el('div', 'bc-drawer-body');
  const footer = el('footer', 'bc-drawer-foot');
  const home = el('button', 'btn glass');
  home.type = 'button';
  home.append(iconNode('home'), el('span', '', 'Edit Home layout'));
  home.onclick = () => { close(); onHomeLayout?.(); };
  const done = el('button', 'btn glass', 'Done'); done.type = 'button'; done.onclick = close;
  footer.append(home, done);
  dialog.append(header, body, footer);

  // The real settings, mounted in the drawer. Rebuilt in place after a reset so the controls
  // show the defaults and the drawer stays open.
  let disposeSettings = () => {};
  const mountSettings = () => {
    disposeSettings?.();
    body.replaceChildren();
    disposeSettings = renderSettings(body, { views, show, rebuild: () => mountSettings(), railHost: strip });
  };
  mountSettings();

  return { ...ctl, dispose: () => disposeSettings?.() };
}
