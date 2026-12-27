// Focus timer: the engine lives at module scope (outside the page panel) so a session keeps
// running, and can chime, after the student moves to another Complus page or browser tab.
// Remaining time is always worked out from the wall clock (endsAt), never from interval ticks.
const TOOLS_TIMER = (() => {
  const html = `
        <div class="grid timer-grid">
          <div class="card timer-card">
            <div class="card-head timer-head"><h2 class="card-title">Focus timer</h2><span class="timer-head-actions" id="timerHeadActions"></span></div>
            <div class="mode-pills" role="group" aria-label="Timer mode">
              <button class="mode-btn active" type="button" data-mode="focus">Focus</button>
              <button class="mode-btn" type="button" data-mode="short">Short break</button>
              <button class="mode-btn" type="button" data-mode="long">Long break</button>
            </div>
            <div class="timer-ring" id="timerRing">
              <div class="timer-inner">
                <div class="timer-mode-label" id="timerModeLabel">Focus</div>
                <div class="timer-digits" id="timerDigits">25:00</div>
                <div class="timer-sub" id="timerSub">Session 1 of 4</div>
              </div>
            </div>
            <div class="timer-status" id="timerStatus" aria-live="polite">Ready when you are.</div>
            <div class="timer-controls">
              <button class="btn round" id="timerReset" type="button" title="Reset timer" aria-label="Reset timer"><span class="tic" data-ico="reset"></span></button>
              <button class="btn primary timer-start" id="timerStart" type="button"><span class="tic" data-ico="play"></span>Start</button>
              <button class="btn round" id="timerSkip" type="button" title="Skip to next mode" aria-label="Skip to next mode"><span class="tic" data-ico="skip"></span></button>
            </div>
            <div class="timer-task" id="timerTaskWrap">
              <div class="timer-task-row" id="timerTaskRow" hidden>
                <span class="timer-task-label">Focusing on: <strong id="timerTaskName"></strong></span>
                <button class="btn small ghost" id="timerTaskOpen" type="button">Open task</button>
                <button class="icon-action" id="timerTaskClear" type="button" title="Clear task" aria-label="Clear task">×</button>
              </div>
              <span class="tp-pop-wrap" id="timerTaskPickWrap"></span>
            </div>
            <p class="hint">The timer keeps running when you switch Complus pages. Keep the Compass tab open to hear the chime.</p>
          </div>
          <div class="col">
            <div class="card">
              <h2 class="card-title">Today</h2>
              <div class="today-row">
                <span class="today-num" id="timerToday">0</span>
                <div><strong>focus sessions</strong><span class="muted">completed today</span></div>
              </div>
              <div class="cycle-row">
                <span class="muted">This cycle</span>
                <div class="cycle-dots" id="cycleDots" aria-label="Cycle progress"></div>
              </div>
            </div>
            <div class="card">
              <h2 class="card-title">Presets</h2>
              <div class="preset-list" id="presetList">
                <button class="preset" type="button" data-focus="25" data-short="5" data-long="15">
                  <span><strong>25 / 5</strong><small>Classic Pomodoro</small></span><span class="chip">25 min</span>
                </button>
                <button class="preset" type="button" data-focus="50" data-short="10" data-long="20">
                  <span><strong>50 / 10</strong><small>Longer homework block</small></span><span class="chip">50 min</span>
                </button>
                <button class="preset" type="button" data-focus="15" data-short="5" data-long="10">
                  <span><strong>15 / 5</strong><small>Quick start</small></span><span class="chip">15 min</span>
                </button>
                <button class="preset" type="button" id="customPresetBtn" data-custom="1">
                  <span><strong>Custom</strong><small>Set your own minutes</small></span><span class="chip">Your choice</span>
                </button>
              </div>
              <div class="custom-timer" id="customTimer" hidden>
                <div class="form-row three">
                  <div class="field"><label for="customFocus">Focus</label><input class="input" id="customFocus" type="number" min="1" max="120" value="25"></div>
                  <div class="field"><label for="customShort">Short</label><input class="input" id="customShort" type="number" min="1" max="60" value="5"></div>
                  <div class="field"><label for="customLong">Long</label><input class="input" id="customLong" type="number" min="1" max="60" value="15"></div>
                </div>
                <button class="btn small" id="applyCustom" type="button">Apply custom times</button>
              </div>
              <label class="switch-row">
                <span><strong>Auto-start next session</strong><small class="muted">Start breaks without pressing Start</small></span>
                <input class="switch" id="timerAuto" type="checkbox">
              </label>
            </div>
            <div class="card note-card">
              <h2 class="card-title">Sound</h2>
              <p class="muted">Uses your Complus sound settings. You will hear a chime when a session ends if sound is on. No extra setting to manage.</p>
            </div>
          </div>
        </div>`;

  const MODE_LABEL = { focus: 'Focus', short: 'Short break', long: 'Long break' };
  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const clampInt = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };

  function sanitise(raw, fallback) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = {
      focusMin: clampInt(src.focusMin, 1, 120, 25),
      shortMin: clampInt(src.shortMin, 1, 60, 5),
      longMin: clampInt(src.longMin, 1, 60, 15),
      autoStart: src.autoStart === true,
      mode: ['focus', 'short', 'long'].includes(src.mode) ? src.mode : 'focus',
      running: src.running === true,
      endsAt: null,
      remainingMs: clampInt(src.remainingMs, 0, 120 * 60000, 25 * 60000),
      cycle: clampInt(src.cycle, 0, 4, 0),
      sessionsDate: typeof src.sessionsDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(src.sessionsDate) ? src.sessionsDate : '',
      sessionsToday: clampInt(src.sessionsToday, 0, 9999, 0),
      focusTask: (() => {
        const ft = src.focusTask && typeof src.focusTask === 'object' ? src.focusTask : null;
        const id = ft ? String(ft.id ?? '').trim().slice(0, 60) : '';
        const name = ft ? String(ft.name ?? '').trim().slice(0, 120) : '';
        return id && name ? { id, name } : null;
      })(),
    };
    const ends = Number(src.endsAt);
    if (out.running && Number.isFinite(ends) && ends > 0) out.endsAt = ends;
    else out.running = false;
    return out;
  }

  // ---- engine ----
  let api = null;
  let timeout = 0;
  let statusText = 'Ready when you are.';
  const subscribers = new Set();
  const T = () => api.state.timer;
  const minutes = mode => (mode === 'short' ? T().shortMin : mode === 'long' ? T().longMin : T().focusMin) * 60000;

  function remainingMs(t = T()) {
    if (t.running && t.endsAt != null) return Math.max(0, t.endsAt - Date.now());
    return Math.max(0, t.remainingMs);
  }
  function emit() {
    for (const fn of [...subscribers]) { try { fn(); } catch { /* keep other panels alive */ } }
  }
  function subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); }
  function saveNow() { if (api) api.save({ now: true }); }
  function syncDay(t = T()) {
    const today = todayKey();
    if (t.sessionsDate !== today) { t.sessionsDate = today; t.sessionsToday = 0; return true; }
    return false;
  }
  function clearSchedule() { clearTimeout(timeout); timeout = 0; }
  function schedule() {
    clearSchedule();
    const t = T();
    if (!api || !t.running || t.endsAt == null) return;
    const left = t.endsAt - Date.now();
    if (left <= 0) { complete(true); return; }
    timeout = setTimeout(() => {
      timeout = 0;
      if (api && T().running) complete(true);
    }, Math.min(left, 2147483647));
  }
  function startTimer(autoNext = false) {
    const t = T();
    if (t.running) return;
    if (t.remainingMs <= 0) t.remainingMs = minutes(t.mode);
    t.running = true;
    t.endsAt = Date.now() + t.remainingMs;
    if (!autoNext) statusText = t.mode === 'focus' ? 'Focusing. Stay with it.' : 'Break time. Stretch and reset.';
    saveNow();
    schedule();
    emit();
  }
  function pauseTimer() {
    const t = T();
    if (!t.running) return;
    t.remainingMs = Math.max(0, (t.endsAt ?? Date.now()) - Date.now());
    t.running = false; t.endsAt = null;
    clearSchedule();
    statusText = 'Paused.';
    saveNow();
    emit();
  }
  function resetTimer(msg) {
    const t = T();
    t.running = false; t.endsAt = null;
    clearSchedule();
    t.remainingMs = minutes(t.mode);
    statusText = msg || 'Ready when you are.';
    saveNow();
    emit();
  }
  function setMode(mode, msg) {
    if (!MODE_LABEL[mode]) return;
    T().mode = mode;
    resetTimer(msg || 'Ready when you are.');
  }
  function complete(chime) {
    const t = T();
    if (!t.running && chime) return;
    clearSchedule();
    t.running = false; t.endsAt = null;
    let msg;
    if (t.mode === 'focus') {
      t.cycle = (t.cycle + 1) % 4;
      syncDay(t);
      t.sessionsToday += 1;
      const next = t.cycle === 0 ? 'long' : 'short';
      t.mode = next;
      t.remainingMs = minutes(next);
      msg = next === 'long' ? 'Focus session complete. Take a long break.' : 'Focus session complete. Take a short break.';
    } else {
      t.mode = 'focus';
      t.remainingMs = minutes('focus');
      msg = 'Break complete. Ready for the next focus session.';
    }
    statusText = msg;
    saveNow();
    if (chime) { try { if (typeof sfx === 'function') sfx('notify'); } catch { /* sound is optional */ } }
    if (chime && t.autoStart) {
      startTimer(true);
      statusText = msg + ' Next session started.';
    }
    emit();
  }
  function skip() {
    const t = T();
    if (t.mode === 'focus') {
      const next = t.cycle === 3 ? 'long' : 'short';
      setMode(next, 'Skipped focus. Timer reset for the next mode.');
    } else {
      setMode('focus', 'Break skipped. Back to focus.');
    }
  }
  function setPreset(focus, short, long) {
    const t = T();
    t.focusMin = clampInt(focus, 1, 120, 25);
    t.shortMin = clampInt(short, 1, 60, 5);
    t.longMin = clampInt(long, 1, 60, 15);
    resetTimer(`Preset set to ${t.focusMin} / ${t.shortMin}.`);
  }
  function setCustom(focus, short, long) {
    const t = T();
    t.focusMin = clampInt(focus, 1, 120, 25);
    t.shortMin = clampInt(short, 1, 60, 5);
    t.longMin = clampInt(long, 1, 60, 15);
    resetTimer(`Custom times set: ${t.focusMin} / ${t.shortMin} / ${t.longMin}.`);
  }
  function setFocusTask(task) {
    if (!api) return;
    const t = T();
    const id = task && task.id != null ? String(task.id).trim().slice(0, 60) : '';
    const name = task && task.name ? String(task.name).trim().slice(0, 120) : '';
    t.focusTask = id && name ? { id, name } : null;
    saveNow();
    emit();
  }
  function tickDay() {
    if (!api) return;
    if (syncDay()) { saveNow(); emit(); }
  }

  function init(apiIn) {
    if (api) return;
    api = apiIn;
    const t = T();
    const dayChanged = syncDay(t);
    if (t.running && t.endsAt != null && t.endsAt <= Date.now()) {
      // The session ended while the Compass tab was closed: mark it complete without a chime.
      t.running = false;
      complete(false);
      return;
    }
    if (t.running) statusText = t.mode === 'focus' ? 'Focusing. Stay with it.' : 'Break time. Stretch and reset.';
    if (!t.running && t.remainingMs <= 0) t.remainingMs = minutes(t.mode);
    if (dayChanged) saveNow();
    api.onExternal(() => {
      const cur = T();
      if (cur.running && cur.endsAt != null) schedule(); else clearSchedule();
      emit();
    });
    schedule();
  }

  function mount(root, panelApi) {
    const $ = s => root.querySelector(s);
    const $$ = s => [...root.querySelectorAll(s)];
    const startBtn = $('#timerStart');
    let ticker = 0;
    let dead = false;
    const headActions = $('#timerHeadActions');
    if (headActions && panelApi.pinControl) {
      const pin = panelApi.pinControl('timer', () => ({ title: 'Focus timer', pinned: { kind: 'timer', id: 'timer' } }));
      if (pin) headActions.append(pin);
    }

    function timerSubText(t) {
      if (t.mode === 'focus') return `Session ${t.cycle + 1} of 4`;
      if (t.mode === 'short') return `Break after session ${t.cycle}`;
      return 'Long break after 4 sessions';
    }
    function renderTimer() {
      if (dead || !root.isConnected) return;
      const t = panelApi.state.timer;
      const ms = remainingMs(t);
      const totalSec = Math.ceil(ms / 1000);
      const mm = Math.floor(totalSec / 60), ss = totalSec % 60;
      $('#timerDigits').textContent = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
      const pct = Math.max(0, Math.min(100, (ms / Math.max(1, minutes(t.mode))) * 100));
      $('#timerRing').style.setProperty('--p', pct.toFixed(2));
      $('#timerModeLabel').textContent = MODE_LABEL[t.mode];
      $('#timerSub').textContent = timerSubText(t);
      $('#timerToday').textContent = String(t.sessionsToday);
      const dots = $('#cycleDots');
      dots.replaceChildren();
      for (let i = 0; i < 4; i++) dots.append(el('span', 'dot' + (i < t.cycle ? ' on' : '')));
      dots.setAttribute('aria-label', `${t.cycle} of 4 sessions completed in this cycle`);
      for (const b of $$('.mode-btn')) {
        const on = b.dataset.mode === t.mode;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      }
      startBtn.innerHTML = t.running ? panelApi.iconHtml('pause') + 'Pause' : panelApi.iconHtml('play') + (t.mode === 'focus' ? 'Start' : 'Start break');
      startBtn.setAttribute('aria-label', t.running ? 'Pause timer' : 'Start timer');
      const builtIn = $$('#presetList .preset[data-focus]');
      const anyActive = builtIn.some(p => Number(p.dataset.focus) === t.focusMin && Number(p.dataset.short) === t.shortMin && Number(p.dataset.long) === t.longMin);
      for (const p of builtIn) {
        const on = Number(p.dataset.focus) === t.focusMin && Number(p.dataset.short) === t.shortMin && Number(p.dataset.long) === t.longMin;
        p.classList.toggle('active', on);
        p.setAttribute('aria-pressed', String(on));
      }
      $('#customPresetBtn').classList.toggle('active', !anyActive);
      const status = $('#timerStatus');
      if (status.textContent !== statusText) status.textContent = statusText;
      const taskRow = $('#timerTaskRow');
      if (taskRow) {
        taskRow.hidden = !t.focusTask;
        if (t.focusTask) $('#timerTaskName').textContent = t.focusTask.name;
      }
      $('#timerAuto').checked = t.autoStart;
      const f = $('#customFocus'), s = $('#customShort'), l = $('#customLong');
      if (document.activeElement !== f && root.getRootNode().activeElement !== f) f.value = String(t.focusMin);
      if (root.getRootNode().activeElement !== s) s.value = String(t.shortMin);
      if (root.getRootNode().activeElement !== l) l.value = String(t.longMin);
    }
    function stopTicker() { if (ticker) { clearInterval(ticker); ticker = 0; } }
    const unsub = subscribe(renderTimer);
    startBtn.addEventListener('click', () => { if (panelApi.state.timer.running) pauseTimer(); else startTimer(); });
    $('#timerReset').addEventListener('click', () => resetTimer());
    $('#timerSkip').addEventListener('click', skip);
    for (const b of $$('.mode-btn')) b.addEventListener('click', () => {
      if (b.dataset.mode === panelApi.state.timer.mode && !panelApi.state.timer.running) return;
      setMode(b.dataset.mode, '');
    });
    $('#timerAuto').addEventListener('change', e => { T().autoStart = e.target.checked; saveNow(); });
    for (const p of $$('#presetList .preset[data-focus]')) p.addEventListener('click', () => {
      $('#customTimer').hidden = true;
      setPreset(Number(p.dataset.focus), Number(p.dataset.short), Number(p.dataset.long));
    });
    $('#customPresetBtn').addEventListener('click', () => {
      const box = $('#customTimer');
      box.hidden = !box.hidden;
      if (!box.hidden) {
        const t = T();
        $('#customFocus').value = String(t.focusMin); $('#customShort').value = String(t.shortMin); $('#customLong').value = String(t.longMin);
        $('#customFocus').focus();
      }
      renderTimer();
    });
    $('#applyCustom').addEventListener('click', () => {
      setCustom($('#customFocus').value, $('#customShort').value, $('#customLong').value);
    });
    // Choose a task to focus on.
    const taskWrap = $('#timerTaskPickWrap');
    if (taskWrap && panelApi.popover) {
      const pickBtn = el('button', 'btn small');
      pickBtn.type = 'button';
      pickBtn.title = 'Focus on a Learning task';
      pickBtn.append(el('span', '', 'Choose a task'), iconNode('down'));
      const panelEl = el('div', 'tp-pop timer-task-pop');
      const pop = panelApi.popover(pickBtn, panelEl, taskWrap);
      let loaded = false, loading = false;
      const drawTasks = (tasks, failed) => {
        panelEl.replaceChildren();
        panelEl.append(el('div', 'pop-title', 'Choose a task'));
        if (failed) { panelEl.append(el('p', 'pop-note', 'Tasks will appear when Compass can be reached.')); return; }
        if (!tasks.length) { panelEl.append(el('p', 'pop-note', 'Nothing due right now.')); return; }
        for (const t of tasks) {
          const b = el('button', 'pop-item');
          b.type = 'button';
          const due = t.due == null ? 'No due date'
            : (t.overdue ? 'Overdue · ' : 'Due ') + new Date(t.due).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
          b.append(el('span', 'pop-item-name', t.name), el('span', 'pop-item-meta', [t.subject, due].filter(Boolean).join(' · ')));
          b.onclick = () => { pop.close(); setFocusTask({ id: t.id, name: t.name }); };
          panelEl.append(b);
        }
      };
      const loadTasks = async () => {
        if (loaded || loading) return;
        loading = true;
        panelEl.replaceChildren(el('p', 'pop-note', 'Loading tasks…'));
        try {
          const tasks = await TOOLS.loadUpcomingTasks();
          loaded = true;
          drawTasks(tasks, false);
        } catch { drawTasks([], true); }
        loading = false;
      };
      pickBtn.addEventListener('click', () => { if (pop.isOpen()) loadTasks(); });
    }
    $('#timerTaskOpen')?.addEventListener('click', () => { const ft = T().focusTask; if (ft) TOOLS.openTaskById(ft.id); });
    $('#timerTaskClear')?.addEventListener('click', () => setFocusTask(null));
    ticker = setInterval(() => { if (!dead) { tickDay(); renderTimer(); } }, 500);
    renderTimer();
    return () => { dead = true; stopTicker(); unsub(); };
  }

  // Compact timer for a pinned Home widget. Shares the same engine and state as the Tools page.
  function mountCompact(root, panelApi, opts = {}) {
    const box = el('div', 'pinned-timer');
    const modeLabel = el('div', 'timer-mode-label');
    const digits = el('div', 'timer-digits');
    const ring = el('div', 'timer-ring');
    const inner = el('div', 'timer-inner');
    inner.append(modeLabel, digits);
    ring.append(inner);
    const status = el('div', 'timer-status');
    status.setAttribute('aria-live', 'polite');
    const controls = el('div', 'timer-controls');
    const resetBtn = el('button', 'btn round');
    resetBtn.type = 'button'; resetBtn.title = 'Reset timer'; resetBtn.setAttribute('aria-label', 'Reset timer'); resetBtn.append(iconNode('reset'));
    const startBtn = el('button', 'btn primary timer-start');
    startBtn.type = 'button';
    const skipBtn = el('button', 'btn round');
    skipBtn.type = 'button'; skipBtn.title = 'Skip to next mode'; skipBtn.setAttribute('aria-label', 'Skip to next mode'); skipBtn.append(iconNode('skip'));
    controls.append(resetBtn, startBtn, skipBtn);
    box.append(ring, status, controls);
    const taskRow = el('div', 'timer-task-row');
    taskRow.hidden = true;
    const taskName = el('strong');
    const taskLabel = el('span', 'timer-task-label');
    taskLabel.append(document.createTextNode('Focusing on: '), taskName);
    const taskOpen = el('button', 'btn small ghost', 'Open task'); taskOpen.type = 'button';
    const taskClear = el('button', 'icon-action', '×'); taskClear.type = 'button'; taskClear.title = 'Clear task'; taskClear.setAttribute('aria-label', 'Clear task');
    taskRow.append(taskLabel, taskOpen, taskClear);
    box.append(taskRow);
    const todayLine = el('div', 'pinned-timer-today muted');
    if (opts.showToday !== false) box.append(todayLine);
    root.append(box);
    let dead = false;
    const render = () => {
      if (dead) return;
      const t = panelApi.state.timer;
      const ms = remainingMs(t);
      const totalSec = Math.ceil(ms / 1000);
      const mm = Math.floor(totalSec / 60), ss = totalSec % 60;
      digits.textContent = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
      ring.style.setProperty('--p', String(Math.max(0, Math.min(100, (ms / Math.max(1, minutes(t.mode))) * 100))));
      modeLabel.textContent = MODE_LABEL[t.mode];
      if (status.textContent !== statusText) status.textContent = statusText;
      startBtn.replaceChildren(iconNode(t.running ? 'pause' : 'play'), el('span', '', t.running ? 'Pause' : (t.mode === 'focus' ? 'Start' : 'Start break')));
      startBtn.setAttribute('aria-label', t.running ? 'Pause timer' : 'Start timer');
      taskRow.hidden = !t.focusTask;
      if (t.focusTask) taskName.textContent = t.focusTask.name;
      todayLine.textContent = `${t.sessionsToday} focus session${t.sessionsToday === 1 ? '' : 's'} today`;
    };
    const unsub = subscribe(render);
    startBtn.addEventListener('click', () => { if (panelApi.state.timer.running) pauseTimer(); else startTimer(); });
    resetBtn.addEventListener('click', () => resetTimer());
    skipBtn.addEventListener('click', () => skip());
    taskOpen.addEventListener('click', () => { const ft = T().focusTask; if (ft) TOOLS.openTaskById(ft.id); });
    taskClear.addEventListener('click', () => setFocusTask(null));
    const ticker = setInterval(() => { if (!dead) { tickDay(); render(); } }, 500);
    render();
    return () => { dead = true; clearInterval(ticker); unsub(); };
  }

  return {
    id: 'timer', html, mount, mountCompact, sanitise, init, subscribe, remainingMs, todayKey, setFocusTask,
    start: startTimer, pause: pauseTimer, reset: resetTimer, skip, setMode, setPreset, setCustom, complete,
    get status() { return statusText; },
  };
})();
