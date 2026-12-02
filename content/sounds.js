// Interface sounds: a small Web Audio engine. No audio files are bundled; every built-in sound is synthesised from a few
// oscillator / noise layers described in SND_DEFS (so they are tiny and easy to tweak). Users can also upload their own file
// for any action (stored under storage.local "soundFiles", next to the settings like the background image is).
//
//   playSound('click')             play the sound for an action (does nothing if sounds are off)
//   playSound('success', {force})  play even if sounds/the action are switched off (used for previews)
//   data-snd="none|<action>"       on an element: silence it, or make it play another action's sound when clicked
//
// This file loads BEFORE settings.js (the settings schema needs SND_EVENTS / SND_DEFS / SND_PACKS), so nothing here may touch
// `settings` while the file is loading, only inside functions.

// ---- the actions that can make a sound ----
const SND_EVENTS = [
  { id: 'click',     label: 'Clicks',                desc: 'Buttons, links, cards and anything else you press.', vol: 100, on: true },
  { id: 'hover',     label: 'Hover',                 desc: 'Moving the pointer over something clickable (mouse only).', vol: 35, on: false },
  { id: 'nav',       label: 'Changing page',         desc: 'The sidebar and the settings tabs.', vol: 100, on: true },
  { id: 'toggleOn',  label: 'Switching on',          desc: 'Ticking a box.', vol: 100, on: true },
  { id: 'toggleOff', label: 'Switching off',         desc: 'Unticking a box.', vol: 100, on: true },
  { id: 'select',    label: 'Choosing an option',    desc: 'Drop-down lists, colour pickers and radio buttons.', vol: 100, on: true },
  { id: 'slider',    label: 'Sliders',               desc: 'A tick as you drag. The pitch follows the slider.', vol: 55, on: true },
  { id: 'open',      label: 'Window or menu opens',  desc: 'Lesson, task and photo windows, and right-click menus.', vol: 100, on: true },
  { id: 'close',     label: 'Window or menu closes', desc: 'Closing a window or menu.', vol: 100, on: true },
  { id: 'success',   label: 'Done',                  desc: 'Something worked: a task submitted, a backup saved.', vol: 100, on: true },
  { id: 'error',     label: 'Something went wrong',  desc: 'A request failed or a file could not be used.', vol: 100, on: true },
];

// ---- the built-in sounds ----
// Each sound is a list of layers started together. A layer is a tone (an oscillator) or noise (filtered white noise):
//   at  delay in seconds        d  length        g  peak level (0..1)       a  attack in seconds (default 3 ms)
//   f   frequency, f2 = glide to this by the end (Hz)
//   tone:  type = sine | triangle | square | sawtooth,  lp = low-pass cut-off
//   noise: noise: true,  ft = bandpass | highpass | lowpass,  q = filter sharpness
// cat groups them in the picker.
const SND_DEFS = {
  tick:        { name: 'Tick',           cat: 'Clicks', layers: [{ noise: true, ft: 'highpass', f: 3500, d: .012, g: .5 }, { f: 2400, f2: 1800, d: .03, g: .25 }] },
  soft:        { name: 'Soft click',     cat: 'Clicks', layers: [{ f: 480, f2: 300, d: .07, g: .55, a: .004 }] },
  pop:         { name: 'Pop',            cat: 'Clicks', layers: [{ f: 200, f2: 620, d: .08, g: .6 }] },
  bubble:      { name: 'Bubble',         cat: 'Clicks', layers: [{ f: 380, f2: 1100, d: .11, g: .5 }, { f: 760, f2: 2200, d: .08, g: .12, at: .01 }] },
  key:         { name: 'Key press',      cat: 'Clicks', layers: [{ noise: true, ft: 'highpass', f: 1800, d: .015, g: .5 }, { f: 150, f2: 60, d: .05, g: .55 }, { noise: true, ft: 'bandpass', f: 900, q: 2, d: .02, g: .25, at: .012 }] },
  knock:       { name: 'Wood knock',     cat: 'Clicks', layers: [{ noise: true, ft: 'bandpass', f: 700, q: 6, d: .05, g: .9 }, { type: 'triangle', f: 190, f2: 110, d: .09, g: .5 }] },
  blip:        { name: 'Blip (8-bit)',   cat: 'Clicks', layers: [{ type: 'square', f: 880, f2: 1320, d: .06, g: .32 }] },
  glass:       { name: 'Glass tap',      cat: 'Clicks', layers: [{ f: 1760, d: .25, g: .28 }, { f: 2637, d: .18, g: .18 }, { f: 3520, d: .1, g: .08 }, { noise: true, ft: 'highpass', f: 5000, d: .008, g: .2 }] },

  'on-soft':   { name: 'Switch on (soft)',    cat: 'Switches', layers: [{ f: 520, d: .07, g: .4 }, { f: 780, d: .1, g: .4, at: .06 }] },
  'off-soft':  { name: 'Switch off (soft)',   cat: 'Switches', layers: [{ f: 780, d: .07, g: .4 }, { f: 520, d: .1, g: .4, at: .06 }] },
  'on-glass':  { name: 'Switch on (glass)',   cat: 'Switches', layers: [{ f: 1568, d: .15, g: .25 }, { f: 2349, d: .2, g: .25, at: .07 }] },
  'off-glass': { name: 'Switch off (glass)',  cat: 'Switches', layers: [{ f: 2349, d: .15, g: .25 }, { f: 1568, d: .2, g: .25, at: .07 }] },
  'on-retro':  { name: 'Switch on (8-bit)',   cat: 'Switches', layers: [{ type: 'square', f: 660, d: .05, g: .28 }, { type: 'square', f: 990, d: .07, g: .28, at: .05 }] },
  'off-retro': { name: 'Switch off (8-bit)',  cat: 'Switches', layers: [{ type: 'square', f: 990, d: .05, g: .28 }, { type: 'square', f: 660, d: .07, g: .28, at: .05 }] },

  'whoosh-up':   { name: 'Whoosh up',     cat: 'Windows', layers: [{ noise: true, ft: 'bandpass', f: 500, f2: 2600, q: 1.2, d: .18, g: 1.6, a: .04 }] },
  'whoosh-down': { name: 'Whoosh down',   cat: 'Windows', layers: [{ noise: true, ft: 'bandpass', f: 2600, f2: 500, q: 1.2, d: .15, g: .9, a: .02 }] },
  'pop-open':    { name: 'Pop open',      cat: 'Windows', layers: [{ f: 260, f2: 700, d: .1, g: .5 }, { f: 520, f2: 1400, d: .08, g: .12 }] },
  'pop-close':   { name: 'Pop close',     cat: 'Windows', layers: [{ f: 700, f2: 260, d: .09, g: .5 }] },
  'retro-open':  { name: 'Open (8-bit)',  cat: 'Windows', layers: [{ type: 'square', f: 440, d: .05, g: .26 }, { type: 'square', f: 660, d: .05, g: .26, at: .05 }, { type: 'square', f: 880, d: .08, g: .26, at: .1 }] },
  'retro-close': { name: 'Close (8-bit)', cat: 'Windows', layers: [{ type: 'square', f: 880, d: .05, g: .26 }, { type: 'square', f: 660, d: .05, g: .26, at: .05 }, { type: 'square', f: 440, d: .08, g: .26, at: .1 }] },

  chime:       { name: 'Chime',            cat: 'Alerts', layers: [{ f: 880, d: .5, g: .35 }, { f: 1320, d: .5, g: .3, at: .08 }, { f: 1760, d: .25, g: .08, at: .08 }] },
  sparkle:     { name: 'Sparkle',          cat: 'Alerts', layers: [{ f: 1319, d: .14, g: .3 }, { f: 1568, d: .14, g: .3, at: .05 }, { f: 2093, d: .25, g: .3, at: .1 }] },
  'retro-win': { name: 'Level up (8-bit)', cat: 'Alerts', layers: [{ type: 'square', f: 523, d: .08, g: .27 }, { type: 'square', f: 659, d: .08, g: .27, at: .08 }, { type: 'square', f: 784, d: .08, g: .27, at: .16 }, { type: 'square', f: 1047, d: .2, g: .27, at: .24 }] },
  thud:        { name: 'Thud',             cat: 'Alerts', layers: [{ f: 130, f2: 45, d: .16, g: .8 }, { noise: true, ft: 'lowpass', f: 400, d: .05, g: .3 }] },
  buzz:        { name: 'Buzz',             cat: 'Alerts', layers: [{ type: 'sawtooth', f: 140, f2: 110, lp: 800, d: .2, g: .4 }] },
  'retro-lose': { name: 'Game over (8-bit)', cat: 'Alerts', layers: [{ type: 'square', f: 330, d: .09, g: .27 }, { type: 'square', f: 247, d: .09, g: .27, at: .09 }, { type: 'square', f: 165, d: .2, g: .27, at: .18 }] },
};

// A pack picks one built-in sound for every action. A single action can still be changed on its own.
const SND_PACKS = {
  soft:   { name: 'Soft',        map: { click: 'soft',  hover: 'tick', nav: 'bubble', toggleOn: 'on-soft',  toggleOff: 'off-soft',  select: 'soft',  slider: 'tick', open: 'pop-open',    close: 'pop-close',    success: 'chime',    error: 'thud' } },
  crisp:  { name: 'Crisp',       map: { click: 'tick',  hover: 'tick', nav: 'key',    toggleOn: 'on-soft',  toggleOff: 'off-soft',  select: 'key',   slider: 'tick', open: 'whoosh-up',   close: 'whoosh-down',  success: 'sparkle',  error: 'buzz' } },
  glass:  { name: 'Glass',       map: { click: 'glass', hover: 'tick', nav: 'glass',  toggleOn: 'on-glass', toggleOff: 'off-glass', select: 'glass', slider: 'tick', open: 'whoosh-up',   close: 'whoosh-down',  success: 'chime',    error: 'thud' } },
  retro:  { name: '8-bit',       map: { click: 'blip',  hover: 'blip', nav: 'blip',   toggleOn: 'on-retro', toggleOff: 'off-retro', select: 'blip',  slider: 'blip', open: 'retro-open',  close: 'retro-close',  success: 'retro-win', error: 'retro-lose' } },
  wood:   { name: 'Wood',        map: { click: 'knock', hover: 'tick', nav: 'knock',  toggleOn: 'on-soft',  toggleOff: 'off-soft',  select: 'knock', slider: 'tick', open: 'pop-open',    close: 'pop-close',    success: 'chime',    error: 'thud' } },
  bubbly: { name: 'Bubbly',      map: { click: 'pop',   hover: 'tick', nav: 'bubble', toggleOn: 'on-soft',  toggleOff: 'off-soft',  select: 'pop',   slider: 'tick', open: 'pop-open',    close: 'pop-close',    success: 'sparkle',  error: 'thud' } },
};

const sndHas = (obj, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(obj, k);

// ---- settings: defaults and validation (called from settings.js) ----
function sndDefaults() {
  return {
    on: false,                 // off until the user turns it on: nobody expects sound from a school website
    volume: 60,                // % master volume
    pack: 'soft',
    humanise: 25,              // % random pitch variation, so repeated clicks don't sound identical
    events: Object.fromEntries(SND_EVENTS.map(e => [e.id, { on: e.on, sound: 'pack', vol: e.vol }])),   // sound: pack | none | custom | a SND_DEFS id
  };
}
function sndSanitise(raw, out) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const num = (v, lo, hi, d) => { const n = Math.round(Number(v)); return v !== null && v !== '' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  out.on = typeof r.on === 'boolean' ? r.on : out.on;
  out.volume = num(r.volume, 0, 100, out.volume);
  out.pack = sndHas(SND_PACKS, r.pack) ? r.pack : out.pack;
  out.humanise = num(r.humanise, 0, 100, out.humanise);
  for (const e of SND_EVENTS) {
    const c = r.events && typeof r.events === 'object' && r.events[e.id] && typeof r.events[e.id] === 'object' ? r.events[e.id] : {}, o = out.events[e.id];
    o.on = typeof c.on === 'boolean' ? c.on : o.on;
    o.sound = c.sound === 'pack' || c.sound === 'none' || c.sound === 'custom' || sndHas(SND_DEFS, c.sound) ? c.sound : o.sound;
    o.vol = num(c.vol, 0, 100, o.vol);
  }
}

// ---- the user's own sound files (kept under their own storage key, like the background image) ----
const SND_FILE_OK = /^data:audio\/[a-z0-9.+-]+(?:;[a-z0-9=.+-]+)*;base64,[A-Za-z0-9+/=]+$/i;
const SND_FILE_MAX = 512 * 1024;                 // bytes per file
const SND_SECONDS_MAX = 6;                       // longest a custom sound may be
const SND_TOTAL_MAX = 4_000_000;                 // characters of data in total
const SND_MIME = { mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', webm: 'audio/webm' };

const sndState = { ctx: null, master: null, files: {}, decoded: new Map(), noise: new WeakMap(), last: {}, voices: 0, hold: 0 };

// Only keeps records that are safe to store: a known action, a short name and an audio data URL of a sensible size.
function sndCleanFiles(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  let total = 0;
  for (const e of SND_EVENTS) {
    const rec = raw[e.id];
    if (!rec || typeof rec.name !== 'string' || typeof rec.data !== 'string') continue;
    if (rec.data.length > Math.ceil(SND_FILE_MAX * 4 / 3) + 200 || total + rec.data.length > SND_TOTAL_MAX || !SND_FILE_OK.test(rec.data)) continue;
    total += rec.data.length;
    out[e.id] = { name: rec.name.slice(0, 80), data: rec.data };
  }
  return out;
}
async function loadSounds() {
  try { sndState.files = sndCleanFiles((await browser.storage.local.get('soundFiles')).soundFiles); } catch { sndState.files = {}; }
  sndState.decoded.clear();
}
function sndUseFiles(raw) { sndState.files = sndCleanFiles(raw); sndState.decoded.clear(); sndPreload(); }   // changed in another tab
const sndSave = () => Promise.resolve(browser.storage.local.set({ soundFiles: sndState.files }));
async function sndSetFile(id, rec) {
  const next = { ...sndState.files, [id]: rec };
  if (Object.values(next).reduce((n, r) => n + r.data.length, 0) > SND_TOTAL_MAX) throw new Error('your sound files are using all the space set aside for them: remove one first');
  sndState.files = next;
  sndState.decoded.delete(id);
  await sndSave();
}
async function sndRemoveFile(id) {
  const next = { ...sndState.files };
  delete next[id];
  sndState.files = next;
  sndState.decoded.delete(id);
  await sndSave();
}
async function sndClearFiles() { sndState.files = {}; sndState.decoded.clear(); await sndSave(); }

function sndBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
// A picked file -> { name, data, seconds }. Checks the size, that the browser can really decode it, and the length.
async function sndFileToRecord(file) {
  const ext = (/\.([a-z0-9]+)$/i.exec(file.name) ?? [])[1]?.toLowerCase() ?? '';
  const mime = /^audio\/[a-z0-9.+-]+$/i.test(file.type) ? file.type.toLowerCase() : SND_MIME[ext];
  if (!mime) throw new Error("that doesn't look like an audio file (try mp3, wav, ogg, m4a or flac)");
  if (file.size > SND_FILE_MAX) throw new Error(`it is ${(file.size / 1024).toFixed(0)} KB; the limit is ${SND_FILE_MAX / 1024} KB`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const c = sndContext();
  if (!c) throw new Error('this browser has no audio support');
  let buf;
  try { buf = await c.decodeAudioData(bytes.buffer.slice(0)); } catch { throw new Error("the browser couldn't read that audio file"); }
  if (buf.duration > SND_SECONDS_MAX) throw new Error(`it is ${buf.duration.toFixed(1)} seconds long; keep it under ${SND_SECONDS_MAX}`);
  return { name: file.name.slice(0, 80), data: `data:${mime};base64,${sndBase64(bytes)}`, seconds: buf.duration };
}

// ---- audio plumbing ----
function sndContext() {
  if (sndState.ctx) return sndState.ctx;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return null;
  try {
    const c = new AC({ latencyHint: 'interactive' });
    const master = c.createGain();
    const comp = c.createDynamicsCompressor();           // keeps stacked sounds from clipping
    master.connect(comp); comp.connect(c.destination);
    sndState.ctx = c; sndState.master = master;
  } catch { return null; }
  return sndState.ctx;
}
function sndNoise(c) {
  let b = sndState.noise.get(c);
  if (!b) {
    b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate)), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    sndState.noise.set(c, b);
  }
  return b;
}

// Draw one built-in sound into any audio context (live, or an OfflineAudioContext in tests). Returns its length in seconds.
function sndRender(c, dest, def, t0, { pitch = 1, gain = 1 } = {}) {
  const out = c.createGain();
  out.gain.value = gain;
  out.connect(dest);
  let end = 0;
  for (const L of def.layers) {
    const t = t0 + (L.at ?? 0), d = L.d, a = Math.min(L.a ?? .003, d / 2);
    const env = c.createGain();
    env.gain.setValueAtTime(.0001, t);
    env.gain.exponentialRampToValueAtTime(Math.max(.0002, L.g), t + a);
    env.gain.exponentialRampToValueAtTime(.0001, t + d);
    let src, tail = env;
    if (L.noise) {
      src = c.createBufferSource();
      src.buffer = sndNoise(c); src.loop = true;
      const f = c.createBiquadFilter();
      f.type = L.ft ?? 'highpass'; f.Q.value = L.q ?? 1;
      f.frequency.setValueAtTime(L.f * pitch, t);
      if (L.f2) f.frequency.exponentialRampToValueAtTime(L.f2 * pitch, t + d);
      src.connect(f); f.connect(env);
    } else {
      src = c.createOscillator();
      src.type = L.type ?? 'sine';
      src.frequency.setValueAtTime(L.f * pitch, t);
      if (L.f2) src.frequency.exponentialRampToValueAtTime(L.f2 * pitch, t + d);
      if (L.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = L.lp * pitch; src.connect(f); f.connect(env); }
      else src.connect(env);
    }
    env.connect(out);
    src.start(t, L.noise ? Math.random() * .4 : 0);
    src.stop(t + d + .02);
    end = Math.max(end, t + d + .02 - t0);
  }
  return end;
}

function sndDecode(id) {
  const rec = sndState.files[id], c = sndContext();
  if (!rec || !c) return Promise.resolve(null);
  const hit = sndState.decoded.get(id);
  if (hit?.data === rec.data) return hit.p;
  const bin = atob(rec.data.slice(rec.data.indexOf(',') + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const p = c.decodeAudioData(bytes.buffer).catch(() => null);
  sndState.decoded.set(id, { data: rec.data, p });
  return p;
}
function sndPreload() { if (sndState.ctx) for (const id of Object.keys(sndState.files)) sndDecode(id); }

// What sound does this action play right now? -> { id } for a built-in, { file: true } for the user's file, or null for none.
function sndPick(event) {
  const S = settings.sounds, cfg = S.events[event];
  let s = cfg.sound;
  if (s === 'none') return null;
  if (s === 'custom') { if (sndState.files[event]) return { file: true }; s = 'pack'; }   // file missing: fall back to the pack
  if (s === 'pack') s = SND_PACKS[S.pack]?.map[event];
  return sndHas(SND_DEFS, s) ? { id: s } : null;
}

const SND_GAP = { hover: 60, slider: 35 };       // ms: the least time between two plays of the same action
// opts: force (ignore the on/off switches and the rate limit: previews), pitch (1 = normal; sliders pass their position)
function playSound(event, opts = {}) {
  try {
    const S = typeof settings === 'undefined' ? null : settings.sounds;
    if (!S || sndState.hold) return false;
    const cfg = S.events[event];
    if (!cfg || (!opts.force && (!S.on || !cfg.on))) return false;
    const pick = sndPick(event);
    if (!pick) return false;
    const now = performance.now();
    if (!opts.force && now - (sndState.last[event] ?? -1e9) < (SND_GAP[event] ?? 30)) return false;
    if (sndState.voices > 12) return false;
    const c = sndContext();
    if (!c) return false;
    sndState.last[event] = now;
    const go = async () => {
      const wobble = (S.humanise / 100) * .12;                          // up to +-12% pitch
      const pitch = (opts.pitch ?? 1) * (1 + (Math.random() * 2 - 1) * wobble);
      const gain = Math.pow(S.volume / 100, 1.5) * (cfg.vol / 100);
      if (gain <= 0) return;
      sndState.master.gain.value = 1;
      let len = 0;
      if (pick.file) {
        const buf = await sndDecode(event);
        if (!buf) return;
        const src = c.createBufferSource(), g = c.createGain();
        src.buffer = buf; src.playbackRate.value = pitch; g.gain.value = gain;
        src.connect(g); g.connect(sndState.master);
        len = Math.min(buf.duration / pitch, SND_SECONDS_MAX);
        src.start(); src.stop(c.currentTime + len);
      } else {
        len = sndRender(c, sndState.master, SND_DEFS[pick.id], c.currentTime + .005, { pitch, gain });
      }
      sndState.voices++;
      setTimeout(() => { sndState.voices--; }, len * 1000 + 100);
    };
    if (c.state === 'running') { go(); return true; }
    if (event === 'hover' || event === 'slider') { c.resume?.().catch(() => {}); return false; }   // never queue up sounds for later
    Promise.resolve(c.resume?.()).then(() => (c.state === 'running' ? go() : null)).catch(() => {});
    return true;
  } catch (err) {
    console.warn('[Compass Timetable] sound failed', err);
    return false;
  }
}
// Run something without it making sounds (a menu replacing another menu shouldn't "close" and "open").
function sndQuiet(fn) { sndState.hold++; try { return fn(); } finally { sndState.hold--; } }

// ---- listening to the interface ----
// One set of delegated listeners on the shadow root: nothing else in the app needs to know about sounds, apart from the few
// places that call playSound() themselves (windows, menus, finished submissions, backups).
function initSounds(root) {
  const active = () => {
    if (!settings.sounds.on) return false;
    const shell = root.querySelector('.shell');
    return !!shell && !shell.hidden;
  };
  const unlock = () => {                                  // browsers only start audio after a click or key press
    const c = sndContext();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
    sndPreload();
  };
  root.addEventListener('pointerdown', unlock, true);
  root.addEventListener('keydown', unlock, true);

  const NATIVE = 'button, a[href], summary, select, [role="button"], [role="tab"], label';
  // The nearest thing under the pointer that looks clickable: a control, or anything the stylesheet gives a pointer cursor.
  const clickable = e => {
    let n = 0;
    for (const node of e.composedPath()) {
      if (node === root || n++ > 10) break;
      if (!(node instanceof Element)) continue;
      if (node.matches('input[type="range"], textarea, input:not([type="button"]):not([type="submit"])') && !node.matches('input[type="checkbox"], input[type="radio"]')) return null;
      if (node.disabled || node.getAttribute('aria-disabled') === 'true') return null;
      if (node.matches(NATIVE) || node.matches('input[type="checkbox"], input[type="radio"]') || getComputedStyle(node).cursor === 'pointer') return node;
    }
    return null;
  };
  const isCheck = node => node.matches('input[type="checkbox"], input[type="radio"]') || (node.matches('label') && !!node.querySelector('input[type="checkbox"], input[type="radio"]'));

  root.addEventListener('click', e => {
    if (!active()) return;
    const node = clickable(e);
    if (!node || isCheck(node) || node.matches('select, label')) return;     // those play on "change"
    const tag = node.closest('[data-snd]')?.dataset.snd;
    if (tag === 'none') return;
    playSound(tag && sndHas(SND_PACKS.soft.map, tag) ? tag : node.closest('.nav-item, .set-tab') ? 'nav' : 'click');
  }, true);

  let over = null;
  root.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const node = clickable(e);
    if (node === over) return;
    over = node;
    if (node && !isCheck(node) && active() && node.closest('[data-snd]')?.dataset.snd !== 'none') playSound('hover');
  }, true);

  // change / input bubble up from the control after its own handler has stored the new value, so volume etc. are current
  root.addEventListener('change', e => {
    if (!active()) return;
    const t = e.target;
    if (!(t instanceof Element) || t.closest('[data-snd="none"]')) return;
    if (t.matches('input[type="checkbox"]')) playSound(t.checked ? 'toggleOn' : 'toggleOff');
    else if (t.matches('input[type="radio"], select, input[type="color"]')) playSound('select');
  });
  root.addEventListener('input', e => {
    if (!active()) return;
    const t = e.target;
    if (!(t instanceof Element) || !t.matches('input[type="range"]') || t.closest('[data-snd="none"]')) return;
    const lo = Number(t.min || 0), hi = Number(t.max || 100);
    const frac = hi > lo ? Math.min(1, Math.max(0, (Number(t.value) - lo) / (hi - lo))) : .5;
    playSound('slider', { pitch: .7 + frac * .9 });
  });
}
