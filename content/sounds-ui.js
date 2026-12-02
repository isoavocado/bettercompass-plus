// Settings > Sounds. The engine is in sounds.js; this builds the tab: master switch, volume and pack, then one row per action
// with its own on/off, sound (built-in or your own file), preview and volume. Uses the same helpers as the rest of the
// settings page (section / slider / toggle / select / button) so it looks and behaves like the other tabs.
function buildSoundsTab({ section, slider, toggle, select, button, apply, rebuild }) {
  const S = () => settings.sounds;
  const refreshers = [];

  // ---- master ----
  const main = section('Sounds', 'Little sound effects for clicks, windows, switches and more. They are off until you turn them on, and nothing is ever downloaded: the built-in sounds are made on the spot.');
  const syncAll = () => { eventsCard?.classList.toggle('snd-muted', !S().on); };
  toggle(main, 'Turn on interface sounds', S(), 'on', syncAll);
  slider(main, 'Volume', S(), 'volume', [0, 100], v => `${v}%`);
  select(main, 'Sound pack', S(), 'pack', Object.entries(SND_PACKS).map(([id, p]) => [id, p.name]), () => refreshers.forEach(f => f()));
  slider(main, 'Pitch variation', S(), 'humanise', [0, 100], v => (v ? `${v}%` : 'Off'));
  main.append(el('p', 'set-desc', 'Pitch variation nudges each sound up or down a little so that clicking quickly doesn’t sound robotic. Your browser only allows sound after you have clicked or pressed a key on the page.'));
  const test = el('div', 'set-actions');
  const testBtn = button('Play a test sound', () => playSound('success', { force: true }));
  testBtn.dataset.snd = 'none';
  test.append(testBtn);
  main.append(test);

  // ---- one row per action ----
  const eventsCard = section('Sound for each action', 'Pick a built-in sound or upload your own for any action. Your files (mp3, wav, ogg, m4a or flac; up to 512 KB and 6 seconds each) stay in this browser. Use ▶ to hear a choice even while sounds are off.', { wide: true });
  const msg = el('p', 'status');

  for (const ev of SND_EVENTS) {
    const cfg = () => S().events[ev.id];
    const box = el('div', 'snd-row');

    const head = el('label', 'snd-head');
    const on = document.createElement('input');
    on.type = 'checkbox'; on.checked = cfg().on;
    on.onchange = () => { cfg().on = on.checked; apply(); };
    const names = el('span', 'snd-names');
    names.append(el('strong', '', ev.label), el('span', 'set-desc', ev.desc));
    head.append(on, names);

    const pick = document.createElement('select');
    pick.dataset.snd = 'none';                                // changing it previews the sound itself
    pick.setAttribute('aria-label', `${ev.label}: sound`);
    const fill = () => {
      const files = sndState.files, packId = SND_PACKS[S().pack]?.map[ev.id];
      const add = (parent, value, text) => parent.append(Object.assign(document.createElement('option'), { value, textContent: text }));
      pick.replaceChildren();
      add(pick, 'pack', `Pack default: ${SND_DEFS[packId]?.name ?? 'none'}`);
      add(pick, 'none', 'No sound');
      if (files[ev.id]) add(pick, 'custom', `My file: ${files[ev.id].name}`);
      const groups = new Map();
      for (const [id, d] of Object.entries(SND_DEFS)) {
        if (!groups.has(d.cat)) { const g = document.createElement('optgroup'); g.label = d.cat; groups.set(d.cat, g); pick.append(g); }
        add(groups.get(d.cat), id, d.name);
      }
      pick.value = cfg().sound === 'custom' && !files[ev.id] ? 'pack' : cfg().sound;
      rm.hidden = !files[ev.id];
      fname.textContent = files[ev.id] ? files[ev.id].name : '';
    };
    pick.onchange = () => { cfg().sound = pick.value; apply(); playSound(ev.id, { force: true }); };

    const play = button('▶', () => playSound(ev.id, { force: true }));
    play.classList.add('small');
    play.title = `Preview: ${ev.label}`;
    play.setAttribute('aria-label', `Preview ${ev.label}`);
    play.dataset.snd = 'none';

    const fileIn = document.createElement('input');
    fileIn.type = 'file'; fileIn.hidden = true;
    fileIn.accept = 'audio/*,.mp3,.wav,.ogg,.oga,.opus,.m4a,.aac,.flac,.webm';
    const up = button('Upload…', () => fileIn.click());
    up.classList.add('small');
    const fname = el('span', 'snd-file');
    const rm = button('Remove file', async () => {
      try {
        await sndRemoveFile(ev.id);
        if (cfg().sound === 'custom') cfg().sound = 'pack';
        apply(); fill();
        msg.className = 'status'; msg.textContent = `Removed the file for “${ev.label}”.`;
      } catch (err) { msg.className = 'status error'; msg.textContent = `Couldn't remove it: ${err.message}.`; }
    });
    rm.classList.add('small');
    fileIn.onchange = async () => {
      const f = fileIn.files?.[0];
      fileIn.value = '';
      if (!f) return;
      msg.className = 'status'; msg.textContent = 'Reading…';
      try {
        const rec = await sndFileToRecord(f);
        await sndSetFile(ev.id, { name: rec.name, data: rec.data });
        cfg().sound = 'custom';
        apply(); fill();
        msg.textContent = `“${rec.name}” (${rec.seconds.toFixed(1)} s) is now the sound for “${ev.label}”.`;
        playSound(ev.id, { force: true });
      } catch (err) {
        msg.className = 'status error'; msg.textContent = `Couldn't use that file: ${err.message}.`;
        playSound('error');
      }
    };

    const controls = el('div', 'snd-controls');
    controls.append(pick, play, up, fname, rm, fileIn);
    box.append(head, controls);
    eventsCard.append(box);
    slider(box, 'Volume', cfg(), 'vol', [0, 100], v => `${v}%`);
    fill();
    refreshers.push(fill);
  }
  eventsCard.append(msg);
  syncAll();

  // ---- reset ----
  const rs = section('Reset sounds', 'Turns sounds off again and puts every choice back to the Soft pack. Also removes the files you uploaded. Nothing else is changed.');
  let armed = 0;
  const resetBtn = button('Reset sounds', async () => {
    if (!armed) {
      resetBtn.textContent = 'Click again to confirm';
      armed = setTimeout(() => { armed = 0; resetBtn.textContent = 'Reset sounds'; }, 3000);
      return;
    }
    clearTimeout(armed); armed = 0;
    try { await sndClearFiles(); } catch { /* the settings reset below still matters */ }
    settings.sounds = sndDefaults();
    apply();
    rebuild?.();
  });
  rs.append(resetBtn);
  return () => clearTimeout(armed);
}
