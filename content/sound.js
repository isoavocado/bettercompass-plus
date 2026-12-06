// Sounds (B13): tiny synthesized effects via WebAudio, no audio files needed. A master switch, a volume, a pack
// (soft / retro) and a switch per effect live in settings.sound; an uploaded file (storage.local.soundFile)
// can replace the synth entirely. The AudioContext only starts after a user gesture, per browser rules.
const SOUND_EFFECTS = ['click', 'nav', 'window', 'toggle', 'expand', 'success', 'error', 'notify'];
let sfxCtx = null, sfxCustomBuf = null, sfxCustomReady = false;

function sfxCtxGet() {
  if (!settings.sound.on) return null;
  if (!sfxCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    sfxCtx = new AC();
  }
  if (sfxCtx.state === 'suspended') sfxCtx.resume().catch(() => {});
  return sfxCtx;
}

// decode the uploaded file once; until then the synth plays
async function sfxLoadCustom() {
  if (sfxCustomReady || !settings.sound.custom) return;
  sfxCustomReady = true;
  try {
    const { soundFile } = await browser.storage.local.get('soundFile');
    if (!soundFile) return;
    const ctx = sfxCtxGet(); if (!ctx) return;
    const bin = atob(String(soundFile).split(',')[1] || '');
    const buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    sfxCustomBuf = await ctx.decodeAudioData(buf.buffer);
  } catch { sfxCustomBuf = null; }
}

// ---- the synth: each effect is a short oscillator blip with its own pitch, shape and envelope ----
const SFX_PACKS = {
  soft: {
    click:   { f: 660, f2: 440, dur: 0.05, type: 'sine',     vol: 0.5 },
    nav:     { f: 520, f2: 780, dur: 0.08, type: 'sine',     vol: 0.45 },
    window:  { f: 300, f2: 600, dur: 0.14, type: 'triangle', vol: 0.5 },
    toggle:  { f: 440, f2: 660, dur: 0.06, type: 'square',   vol: 0.18 },
    expand:  { f: 380, f2: 570, dur: 0.09, type: 'sine',     vol: 0.4 },
    success: { f: 523, f2: 784, dur: 0.16, type: 'sine',     vol: 0.5, arp: true },
    error:   { f: 220, f2: 160, dur: 0.18, type: 'sawtooth', vol: 0.22 },
    notify:  { f: 880, f2: 1174, dur: 0.12, type: 'sine',    vol: 0.5, arp: true },
  },
  retro: {
    click:   { f: 1200, f2: 800, dur: 0.03, type: 'square',  vol: 0.25 },
    nav:     { f: 900, f2: 1400, dur: 0.05, type: 'square',  vol: 0.25 },
    window:  { f: 400, f2: 900, dur: 0.10, type: 'square',  vol: 0.3 },
    toggle:  { f: 700, f2: 1000, dur: 0.04, type: 'square', vol: 0.22 },
    expand:  { f: 500, f2: 750, dur: 0.06, type: 'square',  vol: 0.25 },
    success: { f: 660, f2: 990, dur: 0.12, type: 'square',  vol: 0.3, arp: true },
    error:   { f: 180, f2: 120, dur: 0.15, type: 'square',  vol: 0.28 },
    notify:  { f: 1050, f2: 1400, dur: 0.09, type: 'square', vol: 0.3, arp: true },
  },
};

function sfx(name) {
  if (!settings.sound.on || !settings.sound.effects?.[name]) return;
  const ctx = sfxCtxGet();
  if (!ctx) return;
  const vol = (settings.sound.volume ?? 40) / 100;
  if (vol <= 0) return;
  try {
    if (settings.sound.custom && sfxCustomBuf) {
      const src = ctx.createBufferSource();
      src.buffer = sfxCustomBuf;
      const g = ctx.createGain();
      g.gain.value = Math.min(1, vol * 1.4);
      src.connect(g).connect(ctx.destination);
      src.start();
      return;
    }
    const spec = (SFX_PACKS[settings.sound.pack] ?? SFX_PACKS.soft)[name] ?? SFX_PACKS.soft[name];
    if (!spec) return;
    const t0 = ctx.currentTime;
    const play = (f0, f1, dt, dur) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = spec.type;
      o.frequency.setValueAtTime(f0, t0 + dt);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dt + dur);
      g.gain.setValueAtTime(0.0001, t0 + dt);
      g.gain.exponentialRampToValueAtTime(spec.vol * vol * 0.5, t0 + dt + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t0 + dt); o.stop(t0 + dt + dur + 0.02);
    };
    play(spec.f, spec.f2, 0, spec.dur);
    if (spec.arp) play(spec.f2, spec.f2 * 1.335, spec.dur * 0.9, spec.dur * 0.9);   // a little two-note chirp
  } catch { /* audio is a nice-to-have: never break the UI over it */ }
}

// unlock audio on the first gesture anywhere in our UI (browsers require a gesture before sound)
function sfxUnlock() {
  if (settings.sound.on) sfxCtxGet();
  if (settings.sound.custom) sfxLoadCustom();
}
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, sfxUnlock, { passive: true });
