// Graph plotter: plots one or two functions of x with the calculator parser in radian mode.
// Curve, grid, axes and labels come from theme CSS variables; it redraws on input and on
// theme or palette changes (the page re-renders with a fresh canvas). Drag pans, the wheel
// zooms around the pointer, and clicking the curve selects the nearest point. The second
// function is optional and adds curve-to-curve intersections to the x-axis and y-axis ones.
const TOOLS_GRAPH = (() => {
  const html = `
        <div class="grid graph-grid">
          <div class="graph-split">
            <div class="graph-side col">
              <div class="card">
                <div class="card-head">
                  <h2 class="card-title">Function plotter</h2>
                  <div class="card-head-actions">
                    <span class="tp-pop-wrap" id="graphSavedWrap"></span>
                    <span class="chip">y = f(x)</span>
                    <span id="graphPinSlot"></span>
                  </div>
                </div>
                <div class="field">
                  <label for="graphExpr">y = f(x)</label>
                  <input class="input" id="graphExpr" value="x^2" autocomplete="off" spellcheck="false" placeholder="e.g. sin(x) + x/2">
                </div>
                <div class="field graph-expr2">
                  <label for="graphExpr2">Second function (optional, for intersections)</label>
                  <input class="input" id="graphExpr2" autocomplete="off" spellcheck="false" placeholder="e.g. x + 2">
                </div>
                <div class="example-row">
                  <button class="btn small" type="button" data-graph="x^2">x²</button>
                  <button class="btn small" type="button" data-graph="sin(x)">sin x</button>
                  <button class="btn small" type="button" data-graph="sin(x)/x">sin x / x</button>
                  <button class="btn small" type="button" data-graph="sqrt(x)">√x</button>
                  <button class="btn small" type="button" data-graph="2^x">2ˣ</button>
                </div>
                <p class="hint" id="graphHint" aria-live="polite">Use x as the variable. Angles are in radians.</p>
                <div class="form-row two graph-range">
                  <div class="field"><label for="graphXmin">x min</label><input class="input" id="graphXmin" type="number" step="any" value="-10"></div>
                  <div class="field"><label for="graphXmax">x max</label><input class="input" id="graphXmax" type="number" step="any" value="10"></div>
                </div>
                <div class="field">
                  <label for="graphYRange">y range</label>
                  <select id="graphYRange" class="input">
                    <option value="auto">Auto</option>
                    <option value="-10,10">−10 to 10</option>
                    <option value="-5,5">−5 to 5</option>
                    <option value="-1,1">−1 to 1</option>
                    <option value="0,10">0 to 10</option>
                    <option value="free">Free view (drag or zoom)</option>
                  </select>
                </div>
              </div>
              <div class="card graph-info-card">
                <div class="card-head">
                  <h2 class="card-title">Point and intersections</h2>
                  <button class="btn small ghost" id="graphClearPoint" type="button">Clear point</button>
                </div>
                <div class="graph-point" id="graphPoint"><span class="muted">Click the curve to pick a point.</span></div>
                <div class="graph-intersections" id="graphIntersections"></div>
                <div class="graph-sep"></div>
                <h3 class="graph-sub-title">Point table</h3>
                <div class="graph-marks-bar" id="graphMarksBar" hidden><span id="graphMarksText"></span><button class="btn small ghost" id="graphMarksClear" type="button">Remove</button></div>
                <div class="graph-table-ctrl" id="graphTableCtrl">
                  <label class="graph-table-field">From <input class="input" id="graphTableFrom" type="number" step="any" value="-10"></label>
                  <label class="graph-table-field">To <input class="input" id="graphTableTo" type="number" step="any" value="10"></label>
                  <label class="graph-table-field">Step <select id="graphTableStep" class="input"><option value="auto">Auto</option><option value="0.5">0.5</option><option value="1">1</option><option value="2">2</option></select></label>
                  <button class="btn small ghost" id="graphTableUseView" type="button">Use view</button>
                </div>
                <div class="ref-list" id="graphTable"></div>
                <p class="hint" id="graphTableHint" hidden></p>
              </div>
              <div class="card note-card">
                <h2 class="card-title">Reading the graph</h2>
                <p class="muted">Drag the graph to pan and use the wheel to zoom around the pointer. Click near a curve to pick a point and read its <strong>x</strong> and <strong>y</strong>. Add a second function to list where the curves intersect.</p>
              </div>
            </div>
            <div class="graph-resizer" id="graphResizer" role="separator" aria-orientation="vertical" aria-label="Resize the graph panel" aria-valuemin="25" aria-valuemax="60" aria-valuenow="30" tabindex="0" title="Drag to resize · double-click to reset"></div>
            <div class="card graph-card">
              <div class="card-head">
                <h2 class="card-title">Function graph</h2>
                <div class="graph-tools">
                  <span class="chip">Radians</span>
                  <button class="icon-action" id="graphZoomOut" type="button" title="Zoom out" aria-label="Zoom out">−</button>
                  <button class="btn small" id="graphZoomReset" type="button">Reset view</button>
                  <button class="btn small" id="graphTrace" type="button" aria-pressed="false" title="Follow the curve as you move the pointer">Trace</button>
                  <button class="icon-action" id="graphZoomIn" type="button" title="Zoom in" aria-label="Zoom in">+</button>
                </div>
              </div>
              <div class="graph-wrap"><canvas id="graphCanvas" tabindex="0" aria-label="Graph of the function. Drag to pan, use the wheel to zoom, and click the curve to select a point."></canvas></div>
              <p class="hint graph-help" id="graphHelp">Drag to pan · Wheel to zoom · Click the curve to select a point</p>
            </div>
          </div>
        </div>`;

  const GRAPH_HINT = 'Use x as the variable. Angles are in radians.';
  const PAD = { left: 48, right: 14, top: 14, bottom: 30 };
  const plotBox = (W, H) => ({ x: PAD.left, y: PAD.top, w: Math.max(10, W - PAD.left - PAD.right), h: Math.max(10, H - PAD.top - PAD.bottom) });
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const YR_OPTIONS = ['auto', '-10,10', '-5,5', '-1,1', '0,10', 'free'];

  function compileAny(raw) {
    const src = String(raw || '').trim().replace(/^y\s*=/i, '').replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/').toLowerCase();
    if (!src) return null;
    try { return TOOLS_CALC.compile(src); } catch { return undefined; }
  }

  // Saved graphs are local data: keep named entries with valid expressions and ranges.
  function sanitise(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = [], seen = new Set();
    for (const s of Array.isArray(src.saved) ? src.saved : []) {
      if (!s || typeof s !== 'object') continue;
      const expr = String(s.expr ?? '').trim().slice(0, 120);
      if (!expr) continue;
      const name = String(s.name ?? '').trim().slice(0, 40) || `Graph ${out.length + 1}`;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const xmin = Number(s.xmin), xmax = Number(s.xmax);
      const ok = Number.isFinite(xmin) && Number.isFinite(xmax) && xmax > xmin;
      const id = typeof s.id === 'string' && /^[a-z0-9-]{1,40}$/i.test(s.id) ? s.id : `g-${Math.random().toString(36).slice(2, 8)}`;
      out.push({ id, name, expr, expr2: String(s.expr2 ?? '').trim().slice(0, 120), xmin: ok ? xmin : -10, xmax: ok ? xmax : 10, yrange: YR_OPTIONS.includes(s.yrange) ? s.yrange : 'auto' });
      if (out.length >= 20) break;
    }
    return { saved: out };
  }

  function fmtSig(v, digits = 4) {
    if (!Number.isFinite(v)) return '—';
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1e9 || a < 1e-4) return v.toExponential(digits - 1).replace(/\.?0+e/, 'e').replace('e+', 'e');
    return String(Number.parseFloat(v.toPrecision(digits)));
  }
  function niceStep(span, target) {
    const raw = Math.abs(span) / Math.max(1, target);
    if (!(raw > 0)) return 1;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
    return step * mag;
  }
  function fmtTick(v, step) {
    if (Object.is(v, -0)) v = 0;
    const a = Math.abs(v);
    if (a !== 0 && (a >= 1e5 || a < 1e-4)) return v.toExponential(1).replace('e+', 'e');
    const decimals = Math.max(0, Math.min(8, -Math.floor(Math.log10(step))));
    let s = v.toFixed(decimals);
    if (decimals > 0) s = s.replace(/\.?0+$/, '');
    return s === '-0' ? '0' : s;
  }
  function autoRange(values) {
    if (!values.length) return null;
    const ys = [...values].sort((a, b) => a - b);
    const pick = q => ys[Math.min(ys.length - 1, Math.max(0, Math.round(q * (ys.length - 1))))];
    let ymin = pick(0.02), ymax = pick(0.98);
    if (!(ymax > ymin)) {
      const pad = Math.max(1, Math.abs(ymin) * 0.1);
      ymin -= pad; ymax += pad;
    } else {
      const pad = (ymax - ymin) * 0.08;
      ymin -= pad; ymax += pad;
    }
    return [ymin, ymax];
  }

  // Finds where fn(x) = 0 in [xmin, xmax] with sign-change checks and bisection.
  function findCrossings(fn, xmin, xmax, count = 700) {
    const roots = [];
    const span = xmax - xmin;
    const tol = Math.max(1e-9, span * 1e-4);
    const add = x => { if (Number.isFinite(x) && !roots.some(r => Math.abs(r - x) <= tol)) roots.push(x); };
    const safe = x => { try { const y = fn(x); return Number.isFinite(y) ? y : NaN; } catch { return NaN; } };
    const bisect = (a, b) => {
      let fa = safe(a), fb = safe(b);
      if (!Number.isFinite(fa) || !Number.isFinite(fb)) return NaN;
      if (fa === 0) return a;
      if (fb === 0) return b;
      for (let i = 0; i < 48; i++) {
        const m = (a + b) / 2, fm = safe(m);
        if (!Number.isFinite(fm)) return NaN;
        if (Math.abs(fm) < 1e-12) return m;
        if ((fa < 0 && fm < 0) || (fa > 0 && fm > 0)) { a = m; fa = fm; } else { b = m; fb = fm; }
      }
      return (a + b) / 2;
    };
    let prevX = null, prevY = null;
    for (let i = 0; i <= count; i++) {
      const x = xmin + span * i / count;
      const y = safe(x);
      if (!Number.isFinite(y)) { prevX = null; prevY = null; continue; }
      if (Math.abs(y) < 1e-10) add(x);
      if (prevX !== null && ((prevY < 0 && y > 0) || (prevY > 0 && y < 0))) add(bisect(prevX, x));
      prevX = x; prevY = y;
    }
    return roots.sort((a, b) => a - b);
  }

  function findIntersections(f, g, xmin, xmax) {
    const roots = findCrossings(f, xmin, xmax).map(x => ({ x, y: 0 }));
    let yIntercept = null;
    if (xmin <= 0 && xmax >= 0) {
      const y = f(0);
      if (Number.isFinite(y)) yIntercept = { x: 0, y };
    }
    let crossings = [];
    if (g) {
      crossings = findCrossings(x => f(x) - g(x), xmin, xmax)
        .map(x => ({ x, y: f(x) }))
        .filter(p => Number.isFinite(p.y));
    }
    return { roots, yIntercept, crossings };
  }

  let redrawActive = () => {};

  function mount(root, api) {
    const $ = s => root.querySelector(s);
    const $$ = s => [...root.querySelectorAll(s)];
    const wrapEl = root.closest('.tools-page') || root;
    const graph = {
      expr: $('#graphExpr'), expr2: $('#graphExpr2'), xmin: $('#graphXmin'), xmax: $('#graphXmax'), yrange: $('#graphYRange'),
      canvas: $('#graphCanvas'), hint: $('#graphHint'), help: $('#graphHelp'), table: $('#graphTable'),
      point: $('#graphPoint'), intersections: $('#graphIntersections'), clearPoint: $('#graphClearPoint'),
      trace: $('#graphTrace'), tableFrom: $('#graphTableFrom'), tableTo: $('#graphTableTo'), tableStep: $('#graphTableStep'),
      tableUse: $('#graphTableUseView'), tableHint: $('#graphTableHint'), tableCtrl: $('#graphTableCtrl'),
      marksBar: $('#graphMarksBar'), marksText: $('#graphMarksText'), marksClear: $('#graphMarksClear'),
    };
    const ctx = graph.canvas.getContext('2d');
    const view = { xmin: -10, xmax: 10, ymin: -5, ymax: 5 };
    // The x range the user asked for; pan and zoom move the view without changing it, so Reset view can return here.
    const baseX = { xmin: -10, xmax: 10 };
    let yMode = 'auto';
    let dead = false;
    let f = null, g = null, samples = [];
    let selectedX = null;
    let drag = null;
    let trace = false, tracePointer = null, traceRaf = 0, tracePos = null;
    const tableState = { from: -10, to: 10, step: 'auto', auto: true };
    let marks = null;                                     // { subject, points: [{ x, y, label, due }] }
    let pinBtnG = null;
    const activeEl = () => root.getRootNode?.()?.activeElement || document.activeElement;
    function tableXs() {
      const from = tableState.from, to = tableState.to;
      if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return { xs: [], clipped: false };
      let step = tableState.step === 'auto' ? (to - from) / 4 : Number(tableState.step);
      if (!(step > 0)) step = (to - from) / 4;
      const xs = [];
      let clipped = false;
      for (let i = 0; i <= 40; i++) {
        const x = from + i * step;
        if (x > to + step * 1e-9) break;
        xs.push(x);
        if (i === 40) clipped = true;
      }
      return { xs, clipped };
    }
    function syncTableInputs() {
      if (graph.tableFrom && activeEl() !== graph.tableFrom) graph.tableFrom.value = String(Number(tableState.from.toPrecision(6)));
      if (graph.tableTo && activeEl() !== graph.tableTo) graph.tableTo.value = String(Number(tableState.to.toPrecision(6)));
      if (graph.tableStep) graph.tableStep.value = tableState.step;
    }

    // Draggable divider: the left controls stay at 30% unless the border is dragged or nudged with the arrow keys.
    const resizerEl = $('#graphResizer');
    const splitEl = $('.graph-split');
    const sideEl = $('.graph-side');
    const sideAbort = new AbortController();
    let resizeDrag = null;
    function setSideWidth(px) {
      const total = splitEl?.getBoundingClientRect().width ?? 0;
      if (!splitEl || !resizerEl || total < 2) return;
      const min = 200;
      const max = Math.max(min, total * 0.6);
      const width = clamp(px, min, max);
      splitEl.style.setProperty('--graph-side', `${Math.round(width)}px`);
      resizerEl.setAttribute('aria-valuenow', String(Math.round((width / total) * 100)));
    }
    if (resizerEl && splitEl && sideEl) {
      const signal = sideAbort.signal;
      resizerEl.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        resizeDrag = { id: e.pointerId, startX: e.clientX, startW: sideEl.getBoundingClientRect().width };
        resizerEl.classList.add('dragging');
        try { resizerEl.setPointerCapture(e.pointerId); } catch { /* optional */ }
      }, { signal });
      resizerEl.addEventListener('pointermove', e => {
        if (!resizeDrag || e.pointerId !== resizeDrag.id) return;
        setSideWidth(resizeDrag.startW + (e.clientX - resizeDrag.startX));
      }, { signal });
      const endResize = e => {
        if (!resizeDrag || (e && e.pointerId !== resizeDrag.id)) return;
        const d = resizeDrag; resizeDrag = null;
        try { resizerEl.releasePointerCapture(d.id); } catch { /* ignore */ }
        resizerEl.classList.remove('dragging');
        renderGraph();
      };
      resizerEl.addEventListener('pointerup', endResize, { signal });
      resizerEl.addEventListener('pointercancel', endResize, { signal });
      resizerEl.addEventListener('lostpointercapture', () => { if (resizeDrag) endResize(); }, { signal });
      const resetSide = () => {
        splitEl.style.removeProperty('--graph-side');
        resizerEl.setAttribute('aria-valuenow', '30');
        renderGraph();
      };
      resizerEl.addEventListener('dblclick', resetSide, { signal });
      resizerEl.addEventListener('keydown', e => {
        if (e.key === 'Home') { e.preventDefault(); resetSide(); return; }
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        setSideWidth(sideEl.getBoundingClientRect().width + (e.key === 'ArrowRight' ? 24 : -24));
        renderGraph();
      }, { signal });
    }

    function graphFail(msg) {
      graph.hint.classList.add('bad');
      graph.hint.textContent = msg;
      graph.table.replaceChildren();
      graph.intersections.replaceChildren();
      graph.point.replaceChildren(el('span', 'muted', 'Click the curve to pick a point.'));
    }
    function autoY(fn) {
      const N = Math.max(160, Math.min(600, Math.round(graph.canvas.clientWidth || 800)));
      const vals = [];
      for (let i = 0; i <= N; i++) {
        const x = view.xmin + (view.xmax - view.xmin) * (i / N);
        const y = fn(x);
        if (Number.isFinite(y)) vals.push(y);
      }
      return autoRange(vals);
    }
    function syncXInputs() {
      graph.xmin.value = String(Number(view.xmin.toPrecision(6)));
      graph.xmax.value = String(Number(view.xmax.toPrecision(6)));
    }
    function setFreeMode() {
      yMode = 'free';
      if ([...graph.yrange.options].some(o => o.value === 'free')) graph.yrange.value = 'free';
    }

    function updateInfo(intersections) {
      graph.point.replaceChildren();
      if (selectedX != null && f) {
        const y = f(selectedX);
        if (Number.isFinite(y)) {
          const label = el('span', 'graph-point-label', 'Selected point');
          const coords = el('div', 'graph-coords');
          coords.append(el('strong', '', `x = ${fmtSig(selectedX, 5)}`), el('strong', '', `y = ${fmtSig(y, 5)}`));
          graph.point.append(label, coords);
        } else {
          graph.point.append(el('span', 'muted', 'Click the curve to pick a point.'));
        }
      } else {
        graph.point.append(el('span', 'muted', 'Click the curve to pick a point.'));
      }
      graph.intersections.replaceChildren();
      const row = (label, value) => {
        const r = el('div', 'ref-row');
        r.append(el('span', '', label), el('strong', '', value));
        return r;
      };
      graph.intersections.append(el('h3', 'graph-sub-title', 'Intersections'));
      if (intersections.roots.length) {
        graph.intersections.append(row('x-axis', intersections.roots.map(p => `x = ${fmtSig(p.x, 4)}`).join(', ')));
      } else {
        graph.intersections.append(row('x-axis', 'None in view'));
      }
      if (intersections.yIntercept) {
        graph.intersections.append(row('y-axis', `(0, ${fmtSig(intersections.yIntercept.y, 4)})`));
      }
      if (g) {
        if (intersections.crossings.length) {
          const shown = intersections.crossings.slice(0, 6).map(p => `(${fmtSig(p.x, 4)}, ${fmtSig(p.y, 4)})`);
          const more = intersections.crossings.length > 6 ? ` +${intersections.crossings.length - 6} more` : '';
          graph.intersections.append(row('With second function', shown.join(', ') + more));
        } else {
          graph.intersections.append(row('With second function', 'None in view'));
        }
      }
    }

    // source: 'xrange' re-reads x min/max and the y range control; 'expr' keeps the view
    // and refreshes an automatic y range; 'view' keeps the panned/zoomed view as is.
    function renderGraph({ source = 'view', light = false } = {}) {
      if (dead) return;
      const rect = graph.canvas.getBoundingClientRect();
      const W = rect.width, H = rect.height;
      if (W < 20 || H < 20) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (graph.canvas.width !== Math.round(W * dpr) || graph.canvas.height !== Math.round(H * dpr)) {
        graph.canvas.width = Math.round(W * dpr);
        graph.canvas.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (source === 'view' && !light && !marks && tableState.auto) {
        tableState.from = view.xmin;
        tableState.to = view.xmax;
        syncTableInputs();
      }
      if (source === 'xrange') {
        const xmin = Number(graph.xmin.value), xmax = Number(graph.xmax.value);
        if (!Number.isFinite(xmin) || !Number.isFinite(xmax) || xmax <= xmin) return graphFail('Check the x range: x max must be greater than x min.');
        view.xmin = xmin; view.xmax = xmax;
        const mode = graph.yrange.value;
        if (mode === 'free') yMode = 'free';
        else if (mode === 'auto') yMode = 'auto';
        else {
          const [a, b] = mode.split(',').map(Number);
          if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return graphFail('Check the y range.');
          view.ymin = a; view.ymax = b; yMode = 'fixed';
        }
        selectedX = null;
        tableState.from = view.xmin; tableState.to = view.xmax; tableState.step = 'auto'; tableState.auto = true;
        syncTableInputs();
      }

      const src = String(graph.expr.value || '').trim().replace(/^y\s*=/i, '').replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/').toLowerCase();
      if (!src) return graphFail('Type a function of x, such as x^2 or sin(x).');
      f = compileAny(src);
      if (!f) return graphFail('Check the expression. Use x as the variable, for example x^2 or sin(x).');
      const src2 = String(graph.expr2.value || '').trim().replace(/^y\s*=/i, '').replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/').toLowerCase();
      g = null;
      if (src2) {
        g = compileAny(src2);
        if (!g) return graphFail('Check the second function, or leave it blank.');
      }
      if (yMode === 'auto') {
        const yr = autoY(f);
        if (yr) { view.ymin = yr[0]; view.ymax = yr[1]; } else { view.ymin = -10; view.ymax = 10; }
      }

      const cs = getComputedStyle(wrapEl);
      const cssVar = n => cs.getPropertyValue(n).trim();
      const hexOr = (v, fb) => /^#[0-9a-f]{6}$/i.test(v) ? v : fb;
      const dark = !!themeColours.dark;
      const colPanel = hexOr(cssVar('--bg'), dark ? '#14161a' : '#ffffff');
      const colGrid = hexOr(cssVar('--line'), dark ? '#2b2f36' : '#e3e6ea');
      const colMuted = hexOr(cssVar('--muted'), dark ? '#9aa3ad' : '#667085');
      const colAccent = hexOr(cssVar('--accent'), dark ? '#8fb0f2' : '#2951a5');
      const colSecond = hexOr(cssVar('--accent2'), dark ? '#f0a5c8' : '#af52de');
      ctx.fillStyle = colPanel;
      ctx.fillRect(0, 0, W, H);
      graph.hint.classList.remove('bad');
      graph.hint.textContent = GRAPH_HINT;

      const plot = plotBox(W, H);
      const sx = x => plot.x + ((x - view.xmin) / (view.xmax - view.xmin)) * plot.w;
      const sy = y => plot.y + ((view.ymax - y) / (view.ymax - view.ymin)) * plot.h;
      const N = Math.max(240, Math.min(1200, Math.round(plot.w * 1.4)));
      samples = [];
      for (let i = 0; i <= N; i++) {
        const x = view.xmin + (view.xmax - view.xmin) * (i / N);
        samples.push({ x, y: f(x) });
      }
      const finite = samples.filter(s => Number.isFinite(s.y));
      if (!finite.length) return graphFail('No points to plot. Check the expression and the x range.');

      const xstep = niceStep(view.xmax - view.xmin, Math.max(4, Math.floor(plot.w / 70)));
      const ystep = niceStep(view.ymax - view.ymin, Math.max(3, Math.floor(plot.h / 55)));
      const xLines = [], yLines = [];
      const xFirst = Math.ceil(view.xmin / xstep - 1e-9) * xstep;
      for (let i = 0; i < 200; i++) { const x = xFirst + i * xstep; if (x > view.xmax + xstep * 1e-7) break; xLines.push(x); }
      const yFirst = Math.ceil(view.ymin / ystep - 1e-9) * ystep;
      for (let i = 0; i < 200; i++) { const y = yFirst + i * ystep; if (y > view.ymax + ystep * 1e-7) break; yLines.push(y); }
      ctx.lineWidth = 1;
      ctx.strokeStyle = colGrid;
      ctx.beginPath();
      for (const x of xLines) { const px = Math.round(sx(x)) + 0.5; ctx.moveTo(px, plot.y); ctx.lineTo(px, plot.y + plot.h); }
      for (const y of yLines) { const py = Math.round(sy(y)) + 0.5; ctx.moveTo(plot.x, py); ctx.lineTo(plot.x + plot.w, py); }
      ctx.stroke();
      ctx.strokeStyle = colMuted;
      ctx.beginPath();
      if (view.ymin <= 0 && view.ymax >= 0) { const py = Math.round(sy(0)) + 0.5; ctx.moveTo(plot.x, py); ctx.lineTo(plot.x + plot.w, py); }
      if (view.xmin <= 0 && view.xmax >= 0) { const px = Math.round(sx(0)) + 0.5; ctx.moveTo(px, plot.y); ctx.lineTo(px, plot.y + plot.h); }
      ctx.stroke();
      ctx.fillStyle = colMuted;
      ctx.font = '11px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (const x of xLines) if (Math.abs(x) > 1e-9) ctx.fillText(fmtTick(x, xstep), sx(x), plot.y + plot.h + 7);
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (const y of yLines) if (Math.abs(y) > 1e-9) ctx.fillText(fmtTick(y, ystep), plot.x - 7, sy(y));

      const drawCurve = (fn, color, dashed) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(plot.x, plot.y, plot.w, plot.h);
        ctx.clip();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        if (dashed) ctx.setLineDash([7, 5]);
        ctx.beginPath();
        let pen = false, prevY = null;
        const jump = (view.ymax - view.ymin) * 2;
        for (let i = 0; i <= N; i++) {
          const x = view.xmin + (view.xmax - view.xmin) * (i / N);
          const y = fn(x);
          if (!Number.isFinite(y)) { pen = false; prevY = null; continue; }
          const px = sx(x), py = sy(y);
          if (!pen) { ctx.moveTo(px, py); pen = true; }
          else if (prevY !== null && Math.abs(y - prevY) > jump) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
          prevY = y;
        }
        ctx.stroke();
        ctx.restore();
      };
      drawCurve(f, colAccent, false);
      if (g) drawCurve(g, colSecond, true);

      const intersections = findIntersections(f, g, view.xmin, view.xmax);
      ctx.save();
      ctx.beginPath();
      ctx.rect(plot.x, plot.y, plot.w, plot.h);
      ctx.clip();
      const marker = (x, y, color, r) => {
        const px = sx(x), py = sy(y);
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = colPanel;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = color;
        ctx.stroke();
      };
      for (const p of intersections.roots) marker(p.x, p.y, colMuted, 4);
      if (intersections.yIntercept) marker(intersections.yIntercept.x, intersections.yIntercept.y, colMuted, 4);
      if (g) for (const p of intersections.crossings) marker(p.x, p.y, colSecond, 4.5);
      if (selectedX != null) {
        const y = f(selectedX);
        if (Number.isFinite(y)) {
          const px = sx(selectedX), py = sy(y);
          ctx.strokeStyle = colorAlpha(colAccent, .35);
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(px, plot.y); ctx.lineTo(px, plot.y + plot.h); ctx.moveTo(plot.x, py); ctx.lineTo(plot.x + plot.w, py); ctx.stroke();
          ctx.beginPath();
          ctx.arc(px, py, 6, 0, Math.PI * 2);
          ctx.fillStyle = colAccent;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = colPanel;
          ctx.stroke();
        }
      }
      if (marks && marks.points.length) {
        for (const p of marks.points) {
          const px = sx(p.x), py = sy(p.y);
          if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
          ctx.beginPath();
          ctx.arc(px, py, 5, 0, Math.PI * 2);
          ctx.fillStyle = colSecond;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = colPanel;
          ctx.stroke();
        }
      }
      ctx.restore();

      if (!light) drawPointTable(f, g);
      updateInfo(intersections);
      graph.canvas.style.cursor = drag ? 'grabbing' : 'crosshair';
      pinBtnG?.refresh?.();
    }

    function drawPointTable(fn, gn) {
      if (marks) {
        graph.marksBar.hidden = false;
        graph.marksText.textContent = `Showing marks for ${marks.subject}`;
        graph.tableCtrl.hidden = true;
        graph.tableHint.hidden = true;
        const rows = marks.points.map(p => {
          const row = el('div', 'ref-row graph-table-row is-static');
          if (p.due) row.title = new Date(p.due).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
          row.append(el('span', '', p.label), el('strong', '', `${Number(p.y.toFixed(1))}%`));
          return row;
        });
        graph.table.replaceChildren(...(rows.length ? rows : [el('p', 'muted', 'No marks yet.')]));
        return;
      }
      graph.marksBar.hidden = true;
      graph.tableCtrl.hidden = false;
      const { xs, clipped } = tableXs();
      graph.table.replaceChildren(...xs.map(x => {
        const row = el('button', 'ref-row graph-table-row');
        row.type = 'button';
        row.title = 'Select this point on the graph';
        const y = fn(x);
        let txt = Number.isFinite(y) ? `y = ${fmtSig(Number.parseFloat(y.toPrecision(5)), 5)}` : 'undefined';
        if (gn) {
          const y2 = gn(x);
          txt += Number.isFinite(y2) ? ` · y₂ = ${fmtSig(Number.parseFloat(y2.toPrecision(5)), 5)}` : ' · y₂ undefined';
        }
        row.append(el('span', '', `x = ${fmtSig(x, 3)}`), el('strong', '', txt));
        row.onclick = () => { selectedX = x; renderGraph({ source: 'view' }); };
        return row;
      }));
      graph.tableHint.hidden = !clipped && xs.length > 0;
      if (clipped) graph.tableHint.textContent = 'Showing the first 41 rows. Use a bigger step to see the rest.';
      else if (!xs.length) graph.tableHint.textContent = 'Check the table range: To must be greater than From.';
    }

    function colorAlpha(hex, alpha) {
      const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
      return m ? `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${alpha})` : hex;
    }

    function zoomAt(fx, fy, factor) {
      const xs = view.xmax - view.xmin, ys = view.ymax - view.ymin;
      const nxs = clamp(xs * factor, 1e-7, 1e9), nys = clamp(ys * factor, 1e-7, 1e9);
      if (nxs === xs && nys === ys) return;
      const wx = view.xmin + fx * xs;
      const wy = view.ymax - fy * ys;
      view.xmin = wx - fx * nxs; view.xmax = view.xmin + nxs;
      view.ymax = wy + fy * nys; view.ymin = view.ymax - nys;
      setFreeMode();
      syncXInputs();
      renderGraph();
    }

    function nearestSample(clientX, clientY, maxDist) {
      if (!samples.length) return null;
      const rect = graph.canvas.getBoundingClientRect();
      const W = rect.width, H = rect.height;
      const plot = plotBox(W, H);
      const px = clientX - rect.left, py = clientY - rect.top;
      let best = null, bestD = Infinity;
      for (const s of samples) {
        if (!Number.isFinite(s.y)) continue;
        const qx = plot.x + ((s.x - view.xmin) / (view.xmax - view.xmin)) * plot.w;
        const qy = plot.y + ((view.ymax - s.y) / (view.ymax - view.ymin)) * plot.h;
        const d = (qx - px) * (qx - px) + (qy - py) * (qy - py);
        if (d < bestD) { bestD = d; best = s; }
      }
      if (!best || (maxDist != null && bestD > maxDist * maxDist)) return null;
      return best;
    }
    function selectNearestPoint(clientX, clientY) {
      const best = nearestSample(clientX, clientY, 36);
      if (!best) return;
      selectedX = best.x;
      renderGraph();
    }
    function traceAt(clientX, clientY) {
      const best = nearestSample(clientX, clientY, null);
      if (!best || selectedX === best.x) return;
      selectedX = best.x;
      renderGraph({ source: 'view', light: true });
    }
    function queueTrace(x, y) {
      tracePos = { x, y };
      if (traceRaf) return;
      traceRaf = requestAnimationFrame(() => {
        traceRaf = 0;
        if (!trace || !tracePos || drag) return;
        const p = tracePos;
        tracePos = null;
        traceAt(p.x, p.y);
      });
    }
    function setTrace(on) {
      trace = !!on;
      graph.trace?.classList.toggle('active', trace);
      graph.trace?.setAttribute('aria-pressed', String(trace));
      if (graph.help) graph.help.textContent = trace
        ? 'Move to trace · Click to pin · Drag to pan'
        : 'Drag to pan · Wheel to zoom · Click the curve to select a point';
      if (!trace) { cancelAnimationFrame(traceRaf); traceRaf = 0; tracePos = null; tracePointer = null; }
    }
    function applySnapshot(snap) {
      if (!snap || typeof snap !== 'object') return;
      graph.expr.value = String(snap.expr || 'x^2').slice(0, 120);
      graph.expr2.value = String(snap.expr2 || '').slice(0, 120);
      const xmin = Number(snap.xmin), xmax = Number(snap.xmax);
      const ok = Number.isFinite(xmin) && Number.isFinite(xmax) && xmax > xmin;
      graph.xmin.value = String(ok ? xmin : -10);
      graph.xmax.value = String(ok ? xmax : 10);
      baseX.xmin = ok ? xmin : -10;
      baseX.xmax = ok ? xmax : 10;
      const yr = snap.yrange === 'free' ? 'auto' : snap.yrange;
      graph.yrange.value = YR_OPTIONS.includes(yr) && [...graph.yrange.options].some(o => o.value === yr) ? yr : 'auto';
      marks = null;
      selectedX = null;
      renderGraph({ source: 'xrange' });
    }

    graph.expr.addEventListener('input', () => { selectedX = null; renderGraph({ source: 'expr' }); });
    graph.expr2.addEventListener('input', () => renderGraph({ source: 'expr' }));
    const onXInput = () => {
      const a = Number(graph.xmin.value), b = Number(graph.xmax.value);
      if (Number.isFinite(a) && Number.isFinite(b) && b > a) { baseX.xmin = a; baseX.xmax = b; }
      renderGraph({ source: 'xrange' });
    };
    graph.xmin.addEventListener('input', onXInput);
    graph.xmax.addEventListener('input', onXInput);
    graph.yrange.addEventListener('change', () => {
      if (graph.yrange.value === 'free') yMode = 'free';
      renderGraph({ source: graph.yrange.value === 'free' ? 'view' : 'xrange' });
    });
    for (const btn of $$('[data-graph]')) btn.addEventListener('click', () => {
      graph.expr.value = btn.dataset.graph;
      renderGraph({ source: 'xrange' });
    });
    $('#graphZoomReset')?.addEventListener('click', () => {
      graph.xmin.value = String(baseX.xmin);
      graph.xmax.value = String(baseX.xmax);
      if ([...graph.yrange.options].some(o => o.value === 'auto')) graph.yrange.value = 'auto';
      renderGraph({ source: 'xrange' });
    });
    $('#graphZoomIn')?.addEventListener('click', () => zoomAt(0.5, 0.5, 0.8));
    $('#graphZoomOut')?.addEventListener('click', () => zoomAt(0.5, 0.5, 1.25));
    graph.clearPoint?.addEventListener('click', () => { selectedX = null; renderGraph(); });

    graph.canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const rect = graph.canvas.getBoundingClientRect();
      const plot = plotBox(rect.width, rect.height);
      const fx = clamp((e.clientX - rect.left - plot.x) / plot.w, 0, 1);
      const fy = clamp((e.clientY - rect.top - plot.y) / plot.h, 0, 1);
      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 16;
      if (e.deltaMode === 2) dy *= 400;
      const factor = Math.exp(clamp(dy * 0.0015, -0.8, 0.8));
      zoomAt(fx, fy, factor);
    }, { passive: false });

    graph.canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (trace && e.pointerType !== 'mouse') {
        tracePointer = e.pointerId;
        try { graph.canvas.setPointerCapture(e.pointerId); } catch { /* optional */ }
        e.preventDefault();
        traceAt(e.clientX, e.clientY);
        return;
      }
      const rect = graph.canvas.getBoundingClientRect();
      drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, view: { ...view }, moved: false, rect };
      try { graph.canvas.setPointerCapture(e.pointerId); } catch { /* optional */ }
      graph.canvas.style.cursor = 'grabbing';
      e.preventDefault();
    });
    graph.canvas.addEventListener('pointermove', e => {
      if (tracePointer === e.pointerId) { traceAt(e.clientX, e.clientY); return; }
      if (!drag && trace && e.pointerType === 'mouse') queueTrace(e.clientX, e.clientY);
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      drag.moved = true;
      const rect = drag.rect;
      const plot = plotBox(rect.width, rect.height);
      const xs = drag.view.xmax - drag.view.xmin, ys = drag.view.ymax - drag.view.ymin;
      view.xmin = drag.view.xmin - (dx / plot.w) * xs;
      view.xmax = drag.view.xmax - (dx / plot.w) * xs;
      view.ymin = drag.view.ymin + (dy / plot.h) * ys;
      view.ymax = drag.view.ymax + (dy / plot.h) * ys;
      setFreeMode();
      syncXInputs();
      renderGraph();
    });
    const endDrag = e => {
      if (tracePointer != null && e && e.pointerId === tracePointer) {
        try { graph.canvas.releasePointerCapture(tracePointer); } catch { /* ignore */ }
        tracePointer = null;
        return;
      }
      if (!drag || (e && e.pointerId !== drag.id)) return;
      const d = drag; drag = null;
      try { graph.canvas.releasePointerCapture(d.id); } catch { /* ignore */ }
      graph.canvas.style.cursor = 'crosshair';
      if (!d.moved && e && e.type === 'pointerup') selectNearestPoint(e.clientX, e.clientY);
    };
    graph.canvas.addEventListener('pointerup', endDrag);
    graph.canvas.addEventListener('pointercancel', endDrag);
    graph.canvas.addEventListener('lostpointercapture', () => { if (drag) endDrag(); });

    graph.trace?.addEventListener('click', () => setTrace(!trace));
    graph.canvas.addEventListener('keydown', e => {
      if (!trace || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault();
      const step = (view.xmax - view.xmin) * 0.02;
      const start = selectedX == null ? (view.xmin + view.xmax) / 2 : selectedX;
      selectedX = clamp(start + (e.key === 'ArrowRight' ? step : -step), view.xmin, view.xmax);
      renderGraph({ source: 'view', light: true });
    });
    graph.tableFrom?.addEventListener('change', () => {
      const v = Number(graph.tableFrom.value);
      if (Number.isFinite(v)) tableState.from = v;
      tableState.auto = false;
      renderGraph({ source: 'table' });
    });
    graph.tableTo?.addEventListener('change', () => {
      const v = Number(graph.tableTo.value);
      if (Number.isFinite(v)) tableState.to = v;
      tableState.auto = false;
      renderGraph({ source: 'table' });
    });
    graph.tableStep?.addEventListener('change', () => {
      tableState.step = ['auto', '0.5', '1', '2'].includes(graph.tableStep.value) ? graph.tableStep.value : 'auto';
      tableState.auto = false;
      renderGraph({ source: 'table' });
    });
    graph.tableUse?.addEventListener('click', () => {
      tableState.from = view.xmin;
      tableState.to = view.xmax;
      tableState.step = 'auto';
      tableState.auto = false;
      syncTableInputs();
      renderGraph({ source: 'table' });
    });
    graph.marksClear?.addEventListener('click', () => {
      marks = null;
      tableState.from = view.xmin;
      tableState.to = view.xmax;
      tableState.step = 'auto';
      tableState.auto = false;
      syncTableInputs();
      renderGraph({ source: 'table' });
    });

    function showMarks(subject, list) {
      const sorted = list.slice().sort((a, b) => ((a.due ?? 0) - (b.due ?? 0)) || a.name.localeCompare(b.name));
      const points = sorted.map((t, i) => ({ x: i + 1, y: t.pct, label: t.name, due: t.due }));
      marks = { subject, points };
      tableState.auto = false;
      setTrace(false);
      selectedX = null;
      const n = Math.max(1, points.length);
      view.xmin = 0.5; view.xmax = n + 0.5; view.ymin = 0; view.ymax = 100;
      graph.xmin.value = String(0.5);
      graph.xmax.value = String(n + 0.5);
      baseX.xmin = 0.5; baseX.xmax = n + 0.5;
      graph.yrange.value = 'free';
      yMode = 'free';
      renderGraph({ source: 'view' });
    }

    // Saved graphs and subject marks menu.
    const savedWrap = $('#graphSavedWrap');
    if (savedWrap && api?.popover) {
      const savedBtn = el('button', 'btn small ghost');
      savedBtn.type = 'button';
      savedBtn.title = 'Saved graphs and school marks';
      savedBtn.append(el('span', '', 'Graphs'), iconNode('down'));
      const savedPanel = el('div', 'tp-pop graph-saved-menu');
      const savedPop = api.popover(savedBtn, savedPanel, savedWrap);
      let graded = null, gradedLoading = false, gradedFailed = false;
      const savedList = () => {
        const st = api?.state?.graph;
        return st && Array.isArray(st.saved) ? st.saved : [];
      };
      const setSaved = next => {
        if (!api?.state) return;
        api.state.graph = api.state.graph || { saved: [] };
        api.state.graph.saved = next;
        api.save?.();
      };
      const currentName = () => {
        const e1 = String(graph.expr.value || '').trim() || 'x^2';
        const e2 = String(graph.expr2.value || '').trim();
        return (`y = ${e1}` + (e2 ? ` and y = ${e2}` : '')).slice(0, 40);
      };
      const drawMenu = () => {
        const keepName = savedPanel.querySelector('.graph-save-name')?.value ?? '';
        savedPanel.replaceChildren();
        savedPanel.append(el('div', 'pop-title', 'Save current graph'));
        const row = el('div', 'graph-save-row');
        const nameInput = el('input', 'input graph-save-name');
        nameInput.type = 'text';
        nameInput.maxLength = 40;
        nameInput.placeholder = currentName();
        nameInput.setAttribute('aria-label', 'Graph name');
        if (keepName) nameInput.value = keepName;
        nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveCurrent(); } });
        const saveBtn = el('button', 'btn small primary', 'Save');
        saveBtn.type = 'button';
        saveBtn.onclick = saveCurrent;
        row.append(nameInput, saveBtn);
        savedPanel.append(row);
        const list = savedList();
        if (list.length) {
          savedPanel.append(el('div', 'pop-title', 'Saved graphs'));
          for (const s of list) {
            const r = el('div', 'saved-row');
            const open = el('button', 'saved-main graph-saved-open');
            open.type = 'button';
            open.title = `Open ${s.name}`;
            open.append(el('span', 'saved-title', s.name), el('span', 'saved-meta', `y = ${s.expr}${s.expr2 ? ` · y = ${s.expr2}` : ''}`));
            open.onclick = () => { savedPop.close(); applySnapshot(s); api?.toast?.(`Opened “${s.name}”`); };
            const del = el('button', 'icon-action');
            del.type = 'button';
            del.title = `Delete ${s.name}`;
            del.setAttribute('aria-label', `Delete ${s.name}`);
            del.append(iconNode('trash'));
            del.onclick = e => {
              e.stopPropagation();
              setSaved(savedList().filter(x => x.id !== s.id));
              drawMenu();
              if (typeof showUndoToast === 'function') {
                showUndoToast(`Deleted graph “${s.name}”`, () => {
                  const cur = savedList().slice();
                  if (!cur.some(x => x.id === s.id) && cur.length < 20) { cur.push(s); setSaved(cur); drawMenu(); }
                });
              }
            };
            r.append(open, del);
            savedPanel.append(r);
          }
        }
        savedPanel.append(el('div', 'pop-sep'));
        savedPanel.append(el('div', 'pop-title', 'Plot marks from a subject'));
        if (gradedFailed) savedPanel.append(el('p', 'pop-note', 'Marks will appear when Compass can be reached.'));
        else if (!graded) savedPanel.append(el('p', 'pop-note', gradedLoading ? 'Loading marks…' : 'No graded tasks yet.'));
        else {
          const groups = new Map();
          for (const it of graded) { if (!groups.has(it.subject)) groups.set(it.subject, []); groups.get(it.subject).push(it); }
          if (!groups.size) savedPanel.append(el('p', 'pop-note', 'No graded tasks yet.'));
          for (const [subject, rows] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
            const b = el('button', 'pop-item');
            b.type = 'button';
            b.append(el('span', 'pop-item-name', subject), el('span', 'pop-item-meta', `${rows.length} mark${rows.length === 1 ? '' : 's'}`));
            b.onclick = () => { savedPop.close(); showMarks(subject, rows); };
            savedPanel.append(b);
          }
        }
      };
      function saveCurrent() {
        const nameInput = savedPanel.querySelector('.graph-save-name');
        const name = String(nameInput?.value || '').trim().slice(0, 40) || currentName();
        const raw = String(graph.expr.value || '').trim();
        if (!raw) { api?.toast?.('Type a function first'); return; }
        const xmin = Number(graph.xmin.value), xmax = Number(graph.xmax.value);
        const ok = Number.isFinite(xmin) && Number.isFinite(xmax) && xmax > xmin;
        const entry = {
          id: 'g-' + Math.random().toString(36).slice(2, 8), name,
          expr: raw.slice(0, 120), expr2: String(graph.expr2.value || '').trim().slice(0, 120),
          xmin: ok ? xmin : baseX.xmin, xmax: ok ? xmax : baseX.xmax,
          yrange: YR_OPTIONS.includes(graph.yrange.value) ? graph.yrange.value : 'auto',
        };
        const list = savedList().slice();
        const at = list.findIndex(s => s.name.toLowerCase() === name.toLowerCase());
        if (at >= 0) { entry.id = list[at].id; list[at] = entry; }
        else {
          if (list.length >= 20) { api?.toast?.('Saved graphs are full (20)'); return; }
          list.push(entry);
        }
        setSaved(list);
        api?.toast?.(at >= 0 ? `Updated graph “${name}”` : `Saved graph “${name}”`);
        drawMenu();
      }
      const loadGraded = async () => {
        if (graded || gradedLoading) return;
        gradedLoading = true;
        try { graded = await TOOLS.loadGradedTasks(); gradedFailed = false; }
        catch { graded = null; gradedFailed = true; }
        gradedLoading = false;
        if (savedPop.isOpen()) drawMenu();
      };
      savedBtn.addEventListener('click', () => { if (savedPop.isOpen()) { drawMenu(); loadGraded(); } });
      drawMenu();
    }

    // Pin the current graph to Home.
    const pinSlot = $('#graphPinSlot');
    if (pinSlot && api?.pinControl) {
      pinBtnG = api.pinControl('graph', () => {
        const raw = String(graph.expr.value || '').trim();
        if (!raw) return null;
        const expr = raw.slice(0, 120);
        const expr2 = String(graph.expr2.value || '').trim().slice(0, 120);
        const xmin = Number(graph.xmin.value), xmax = Number(graph.xmax.value);
        const ok = Number.isFinite(xmin) && Number.isFinite(xmax) && xmax > xmin;
        const label = (`y = ${expr}` + (expr2 ? ` and y = ${expr2}` : '')).slice(0, 60);
        return { title: `Graph: ${label}`.slice(0, 60), pinned: { kind: 'graph', id: 'graph', label, expr, expr2, xmin: ok ? xmin : baseX.xmin, xmax: ok ? xmax : baseX.xmax, yrange: YR_OPTIONS.includes(graph.yrange.value) ? graph.yrange.value : 'auto' } };
      });
      if (pinBtnG) pinSlot.append(pinBtnG);
    }

    const preSnap = api?.takeHandoff?.('graph');
    if (preSnap) applySnapshot(preSnap);

    let ro = null;
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(() => renderGraph()); ro.observe(graph.canvas); }
    window.addEventListener('resize', renderGraph);
    redrawActive = () => renderGraph();
    renderGraph({ source: 'xrange' });
    syncXInputs();
    return () => {
      dead = true;
      cancelAnimationFrame(traceRaf);
      sideAbort.abort();
      resizerEl?.classList.remove('dragging');
      ro?.disconnect();
      window.removeEventListener('resize', renderGraph);
      if (redrawActive === renderGraph) redrawActive = () => {};
    };
  }

  // Read-only graph drawing for a pinned Home widget. Returns a dispose function.
  function renderSnapshot(canvas, snap, hostEl) {
    if (!canvas) return null;
    let dead = false;
    const draw = () => {
      if (dead) return;
      const rect = canvas.getBoundingClientRect();
      const W = Math.max(40, Math.round(rect.width || 360));
      const H = Math.max(40, Math.round(rect.height || 220));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cs = getComputedStyle(hostEl || canvas.parentElement || document.documentElement);
      const cssVar = n => cs.getPropertyValue(n).trim();
      const hexOr = (v, fb) => /^#[0-9a-f]{6}$/i.test(v) ? v : fb;
      const dark = !!themeColours.dark;
      const colPanel = hexOr(cssVar('--bg'), dark ? '#14161a' : '#ffffff');
      const colGrid = hexOr(cssVar('--line'), dark ? '#2b2f36' : '#e3e6ea');
      const colMuted = hexOr(cssVar('--muted'), dark ? '#9aa3ad' : '#667085');
      const colAccent = hexOr(cssVar('--accent'), dark ? '#8fb0f2' : '#2951a5');
      const colSecond = hexOr(cssVar('--accent2'), dark ? '#f0a5c8' : '#af52de');
      ctx.fillStyle = colPanel;
      ctx.fillRect(0, 0, W, H);
      const fn = compileAny(snap?.expr || 'x^2');
      if (typeof fn !== 'function') return;
      const gn = snap?.expr2 ? compileAny(snap.expr2) : null;
      if (gn === undefined) return;
      const xmin = Number(snap?.xmin), xmax = Number(snap?.xmax);
      const view = { xmin: Number.isFinite(xmin) ? xmin : -10, xmax: Number.isFinite(xmax) && xmax > xmin ? xmax : 10, ymin: -5, ymax: 5 };
      const sampleY = () => {
        const vals = [];
        for (let i = 0; i <= 200; i++) { const x = view.xmin + (view.xmax - view.xmin) * i / 200; const y = fn(x); if (Number.isFinite(y)) vals.push(y); }
        return autoRange(vals);
      };
      const mode = snap?.yrange || 'auto';
      const fixed = mode !== 'auto' && mode !== 'free' ? mode.split(',').map(Number) : null;
      if (fixed && Number.isFinite(fixed[0]) && Number.isFinite(fixed[1]) && fixed[1] > fixed[0]) { view.ymin = fixed[0]; view.ymax = fixed[1]; }
      else { const r = sampleY(); if (r) { view.ymin = r[0]; view.ymax = r[1]; } }
      const plot = plotBox(W, H);
      const sx = x => plot.x + ((x - view.xmin) / (view.xmax - view.xmin)) * plot.w;
      const sy = y => plot.y + ((view.ymax - y) / (view.ymax - view.ymin)) * plot.h;
      const xstep = niceStep(view.xmax - view.xmin, Math.max(4, Math.floor(plot.w / 70)));
      const ystep = niceStep(view.ymax - view.ymin, Math.max(3, Math.floor(plot.h / 55)));
      const xFirst = Math.ceil(view.xmin / xstep - 1e-9) * xstep;
      const yFirst = Math.ceil(view.ymin / ystep - 1e-9) * ystep;
      ctx.lineWidth = 1; ctx.strokeStyle = colGrid; ctx.beginPath();
      for (let i = 0; i < 200; i++) { const x = xFirst + i * xstep; if (x > view.xmax + xstep * 1e-7) break; const px = Math.round(sx(x)) + 0.5; ctx.moveTo(px, plot.y); ctx.lineTo(px, plot.y + plot.h); }
      for (let i = 0; i < 200; i++) { const y = yFirst + i * ystep; if (y > view.ymax + ystep * 1e-7) break; const py = Math.round(sy(y)) + 0.5; ctx.moveTo(plot.x, py); ctx.lineTo(plot.x + plot.w, py); }
      ctx.stroke();
      ctx.strokeStyle = colMuted; ctx.beginPath();
      if (view.ymin <= 0 && view.ymax >= 0) { const py = Math.round(sy(0)) + 0.5; ctx.moveTo(plot.x, py); ctx.lineTo(plot.x + plot.w, py); }
      if (view.xmin <= 0 && view.xmax >= 0) { const px = Math.round(sx(0)) + 0.5; ctx.moveTo(px, plot.y); ctx.lineTo(px, plot.y + plot.h); }
      ctx.stroke();
      ctx.fillStyle = colMuted;
      ctx.font = '11px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (let i = 0; i < 200; i++) { const x = xFirst + i * xstep; if (x > view.xmax + xstep * 1e-7) break; if (Math.abs(x) > 1e-9) ctx.fillText(fmtTick(x, xstep), sx(x), plot.y + plot.h + 7); }
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (let i = 0; i < 200; i++) { const y = yFirst + i * ystep; if (y > view.ymax + ystep * 1e-7) break; if (Math.abs(y) > 1e-9) ctx.fillText(fmtTick(y, ystep), plot.x - 7, sy(y)); }
      const curves = [[fn, colAccent, false]];
      if (typeof gn === 'function') curves.push([gn, colSecond, true]);
      for (const [curve, color, dashed] of curves) {
        ctx.save(); ctx.beginPath(); ctx.rect(plot.x, plot.y, plot.w, plot.h); ctx.clip();
        ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        if (dashed) ctx.setLineDash([7, 5]);
        ctx.beginPath();
        let pen = false, prevY = null;
        const jump = (view.ymax - view.ymin) * 2;
        const N = Math.max(200, Math.min(900, Math.round(plot.w * 1.4)));
        for (let i = 0; i <= N; i++) {
          const x = view.xmin + (view.xmax - view.xmin) * i / N;
          const y = curve(x);
          if (!Number.isFinite(y)) { pen = false; prevY = null; continue; }
          const px = sx(x), py = sy(y);
          if (!pen) { ctx.moveTo(px, py); pen = true; }
          else if (prevY !== null && Math.abs(y - prevY) > jump) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
          prevY = y;
        }
        ctx.stroke(); ctx.restore();
      }
    };
    let ro = null;
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(draw); ro.observe(canvas); }
    window.addEventListener('resize', draw);
    draw();
    return () => { dead = true; ro?.disconnect(); window.removeEventListener('resize', draw); };
  }

  function shown() { redrawActive(); }

  return { id: 'graph', html, mount, shown, sanitise, renderSnapshot, niceStep, fmtTick, autoRange, findCrossings, findIntersections, GRAPH_HINT };
})();
