/* Liquid-glass probe.
 *
 * Runs inside the page the extension has taken over. It:
 *   - reports what the host and the cards actually look like (attributes, CSS
 *     variables, the computed backdrop-filter);
 *   - drives the real Customise drawer, so the settings path is the one a
 *     person would use;
 *   - measures how long frames take while the page scrolls, which is where the
 *     glass layer's cost shows up.
 *
 * The last argument Marionette passes in is the completion callback.
 */
const done = arguments[arguments.length - 1];

const root = () => document.getElementById('cct-tt-host')?.shadowRoot || null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitFor(fn, timeout = 8000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    let value = null;
    try { value = fn(); } catch (err) { value = null; }
    if (value) return value;
    await sleep(80);
  }
  return null;
}

/* ---- the settings drawer ---- */
async function openSettingsTab(tabName) {
  const r = root();
  if (!r) return false;
  r.querySelector('.customise-btn')?.click();
  const drawer = await waitFor(() => r.querySelector('.bc-customise'));
  if (!drawer) return false;
  const tab = [...r.querySelectorAll('.set-tab')]
    .find(b => (b.textContent || '').includes(tabName));
  if (tab) tab.click();
  await sleep(200);
  return true;
}

async function closeSettings() {
  const r = root();
  r?.querySelector('.bc-drawer-head .app-icon-btn')?.click();
  await sleep(250);
}

function setToggle(label, on) {
  const r = root();
  const wrap = [...(r?.querySelectorAll('label.row.check') || [])]
    .find(l => (l.textContent || '').includes(label));
  const box = wrap?.querySelector('input[type=checkbox]');
  if (!box) return false;
  if (box.checked !== on) {
    box.checked = on;
    box.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return true;
}

function setSlider(label, value) {
  const r = root();
  const row = [...(r?.querySelectorAll('.set-row') || [])]
    .find(x => (x.firstElementChild?.textContent || '').trim() === label);
  const input = row?.querySelector('input[type=range]');
  if (!input) return false;
  input.value = String(value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

/* ---- what the glass looks like right now ---- */
function snapshot() {
  const r = root();
  if (!r) return { error: 'no shadow root' };
  const host = r.host;
  const hostStyle = getComputedStyle(host);
  const cards = [...r.querySelectorAll('.card:not(.in-widget)')];
  const card = cards[0] || r.querySelector('.card');
  const cardStyle = card ? getComputedStyle(card) : null;
  const nav = r.querySelector('.nav');
  const navStyle = nav ? getComputedStyle(nav) : null;
  return {
    attributes: {
      liquid: host.hasAttribute('data-liquid'),
      refract: host.hasAttribute('data-refract'),
      refractLive: host.hasAttribute('data-refract-live'),
    },
    variables: {
      '--lg-blur': hostStyle.getPropertyValue('--lg-blur').trim(),
      '--lg-a': hostStyle.getPropertyValue('--lg-a').trim(),
      '--surf': hostStyle.getPropertyValue('--surf').trim(),
      '--panel-blur': hostStyle.getPropertyValue('--panel-blur').trim(),
      '--bc-surface-solid': hostStyle.getPropertyValue('--bc-surface-solid').trim(),
    },
    card: card ? {
      className: card.className,
      backdropFilter: cardStyle.backdropFilter,
      backgroundColor: cardStyle.backgroundColor,
      backgroundImage: cardStyle.backgroundImage.slice(0, 90),
      opacity: cardStyle.opacity,
      panelCount: cards.length,
    } : null,
    nav: nav ? {
      backdropFilter: navStyle.backdropFilter,
      backgroundColor: navStyle.backgroundColor,
    } : null,
    glassCanvas: !!r.querySelector('.lg-layer'),
  };
}

/* ---- frame timing while scrolling ---- */
async function measureScroll(ms = 2600) {
  const r = root();
  const main = r?.querySelector('.main');
  const deltas = [];
  let longTasks = 0, longTaskMs = 0;
  let observer = null;
  try {
    observer = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) { longTasks++; longTaskMs += entry.duration; }
    });
    observer.observe({ entryTypes: ['longtask'] });
  } catch (err) { observer = null; }

  let last = performance.now();
  let running = true;
  const tick = now => {
    deltas.push(now - last);
    last = now;
    if (running) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  const start = main ? main.scrollTop : 0;
  const steps = Math.max(30, Math.round(ms / 16));
  for (let i = 0; i < steps; i++) {
    if (main) main.scrollTop = start + i * 3;
    await sleep(16);
  }
  running = false;
  await sleep(80);
  try { observer?.disconnect(); } catch (err) { /* ignore */ }

  const sorted = deltas.slice(2).sort((a, b) => a - b);
  const pct = p => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0);
  return {
    frames: sorted.length,
    expectedFrames: steps,
    frameP50: +pct(0.5).toFixed(1),
    frameP95: +pct(0.95).toFixed(1),
    frameMax: +(sorted[sorted.length - 1] || 0).toFixed(1),
    framesOver50ms: sorted.filter(x => x > 50).length,
    framesOver100ms: sorted.filter(x => x > 100).length,
    longTasks,
    longTaskMs: +longTaskMs.toFixed(0),
  };
}

const settle = ms => sleep(ms);

(async () => {
  const report = { steps: [] };
  const note = (name, extra) => report.steps.push(Object.assign({ name }, extra || {}));

  try {
    /* 1. no glass at all: the baseline the other numbers are compared to */
    await settle();
    const base = { state: snapshot(), performance: await measureScroll() };
    report.baseline = base;
    note('baseline', { glassCanvas: base.state.glassCanvas });

    /* 2. liquid glass on, refraction at its default */
    const opened = await openSettingsTab('Liquid glass');
    note('drawer', { opened });
    const turnedOn = setToggle('Turn on Liquid glass', true);
    await sleep(400);
    // how long until the WebGL layer is really drawing? until then the cards carry a
    // CSS blur as well, which is expensive
    const t0 = performance.now();
    let liveAfter = null;
    for (let i = 0; i < 60; i++) {
      if (root()?.host?.hasAttribute('data-refract-live')) { liveAfter = Math.round(performance.now() - t0); break; }
      await sleep(50);
    }
    await closeSettings();
    await settle();
    const onState = snapshot();
    const onPerf = await measureScroll();
    // measured again straight away: if the second run is much faster, the first one
    // was the cost of building the scene (one-off), not the cost of every frame
    const onPerf2 = await measureScroll();
    report.liquidOn = { state: onState, performance: onPerf, performanceAgain: onPerf2,
                        liveAfterMs: liveAfter };
    note('liquid-on', { turnedOn, backdropFilter: onState.card?.backdropFilter,
                        glassCanvas: onState.glassCanvas, liveAfterMs: liveAfter,
                        panels: onState.card?.panelCount,
                        p50: onPerf.frameP50, p50Again: onPerf2.frameP50 });

    /* 3. refraction at 0%: this should fall back to plain frosted CSS glass */
    await openSettingsTab('Liquid glass');
    const moved = setSlider('Refraction strength', 0);
    await sleep(400);
    await closeSettings();
    await settle(900);
    const zeroState = snapshot();
    const zeroPerf = await measureScroll();
    report.refractionZero = { state: zeroState, performance: zeroPerf };
    note('refraction-0', { moved, backdropFilter: zeroState.card?.backdropFilter,
                           backgroundColor: zeroState.card?.backgroundColor,
                           glassCanvas: zeroState.glassCanvas });

    /* 4. back to a real refraction, so the two can be compared */
    await openSettingsTab('Liquid glass');
    setSlider('Refraction strength', 50);
    await sleep(400);
    await closeSettings();
    await settle(900);
    report.refraction50 = { state: snapshot(), performance: await measureScroll() };
    note('refraction-50', { backdropFilter: report.refraction50.state.card?.backdropFilter });

    report.ok = true;
  } catch (err) {
    report.ok = false;
    report.error = String(err && err.stack ? err.stack : err).slice(0, 800);
  }
  done(report);
})();
