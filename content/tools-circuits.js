// Circuits tool: Ohm's law and power solver, series/parallel resistor calculator and panel.
const TOOLS_CIRCUITS = (() => {
  const html = `
        <div class="grid circuit-grid">
          <div class="card">
            <div class="card-head">
              <h2 class="card-title">Ohm’s law and power</h2>
              <span class="chip" id="ohmChip">Need two values</span>
            </div>
            <div class="ohm-grid">
              <div class="field">
                <label for="ohmVoltage">Voltage</label>
                <div class="unit-field"><input class="input" id="ohmVoltage" type="number" inputmode="decimal" step="any" placeholder="12" autocomplete="off"><span>V</span></div>
              </div>
              <div class="field">
                <label for="ohmCurrent">Current</label>
                <div class="unit-field"><input class="input" id="ohmCurrent" type="number" inputmode="decimal" step="any" placeholder="3" autocomplete="off"><span>A</span></div>
              </div>
              <div class="field">
                <label for="ohmResistance">Resistance</label>
                <div class="unit-field"><input class="input" id="ohmResistance" type="number" inputmode="decimal" step="any" placeholder="4" autocomplete="off"><span>Ω</span></div>
              </div>
              <div class="field">
                <label for="ohmPower">Power</label>
                <div class="unit-field"><input class="input" id="ohmPower" type="number" inputmode="decimal" step="any" placeholder="36" autocomplete="off"><span>W</span></div>
              </div>
            </div>
            <div class="example-row">
              <button class="btn small" type="button" data-ohm data-v="12" data-r="4">12 V, 4 Ω</button>
              <button class="btn small" type="button" data-ohm data-i="1.5" data-r="8">1.5 A, 8 Ω</button>
              <button class="btn small" type="button" data-ohm data-p="60" data-v="240">60 W, 240 V</button>
              <button class="btn small ghost" type="button" id="ohmClear">Clear</button>
            </div>
            <p class="hint" id="ohmHint" aria-live="polite">Enter any two values. The other two are calculated.</p>
            <div class="tip-box">Rearranged Ohm’s law: <strong>I = V / R</strong> and <strong>R = V / I</strong>. Power: <strong>P = V I</strong>, also <strong>P = I²R</strong> or <strong>P = V² / R</strong>.</div>
          </div>
          <div class="col">
            <div class="card">
              <div class="card-head">
                <h2 class="card-title">Resistors in series and parallel</h2>
                <span class="chip" id="resCount">3 resistors</span>
              </div>
              <div class="field">
                <label for="resValues">Resistor values (Ω)</label>
                <input class="input" id="resValues" value="100, 220, 330" autocomplete="off" spellcheck="false">
              </div>
              <p class="hint">Separate values with commas or spaces. Use the same unit for every resistor.</p>
              <div class="ref-list">
                <div class="ref-row"><span>In series</span><strong id="resSeries">—</strong></div>
                <div class="ref-row"><span>In parallel</span><strong id="resParallel">—</strong></div>
              </div>
              <div class="tip-box">Series: <strong>R = R₁ + R₂ + …</strong> Parallel: <strong>1/R = 1/R₁ + 1/R₂ + …</strong></div>
            </div>
            <div class="card note-card">
              <h2 class="card-title">Circuit rules</h2>
              <p class="muted">In a series circuit, the current is the same through every component and the voltages add. In a parallel circuit, the voltage is the same across every branch and the currents add. Adding a resistor in parallel always lowers the total resistance.</p>
            </div>
          </div>
        </div>`;

  function fmtSig(v, digits = 4) {
    if (!Number.isFinite(v)) return '—';
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1e9 || a < 1e-4) return v.toExponential(digits - 1).replace(/\.?0+e/, 'e').replace('e+', 'e');
    return String(Number.parseFloat(v.toPrecision(digits)));
  }
  // Work out the other two electrical values from any pair of voltage, current, resistance and power.
  function solvePair(v, i, r, p) {
    const has = { v: Number.isFinite(v), i: Number.isFinite(i), r: Number.isFinite(r), p: Number.isFinite(p) };
    const keys = Object.keys(has).filter(k => has[k]);
    if (keys.length < 2) return { ok: false, reason: 'need-two' };
    const vals = { v, i, r, p };
    const a = keys[0], b = keys[1];
    const pair = [a, b].sort().join('');
    if (vals[a] < 0 || vals[b] < 0) return { ok: false, reason: 'negative' };
    const out = {};
    switch (pair) {
      case 'ip': out.v = p / i; out.r = p / (i * i); break;
      case 'ir': out.v = i * r; out.p = i * i * r; break;
      case 'iv': out.r = v / i; out.p = v * i; break;
      case 'pr': out.i = Math.sqrt(p / r); out.v = Math.sqrt(p * r); break;
      case 'pv': out.i = p / v; out.r = (v * v) / p; break;
      default: out.i = v / r; out.p = (v * v) / r; break;   // voltage + resistance
    }
    if (Object.values(out).some(n => !Number.isFinite(n))) return { ok: false, reason: 'invalid' };
    if (Object.values(out).some(n => n < 0)) return { ok: false, reason: 'negative' };
    return { ok: true, out };
  }
  function parseResistors(text) {
    const raw = String(text ?? '').split(/[\s,;]+/).map(s => s.trim()).filter(Boolean);
    if (!raw.length) return { ok: false, count: 0 };
    const nums = raw.map(Number);
    if (nums.some(n => !Number.isFinite(n) || n < 0)) return { ok: false, count: raw.length };
    const series = nums.reduce((a, b) => a + b, 0);
    const zero = nums.some(n => n === 0);
    const inv = nums.reduce((a, b) => a + 1 / b, 0);
    return { ok: true, count: nums.length, series, parallel: zero ? 0 : (Number.isFinite(inv) && inv > 0 ? 1 / inv : 0) };
  }

  function mount(root) {
    const $ = s => root.querySelector(s);
    const $$ = s => [...root.querySelectorAll(s)];
    const ohm = { v: $('#ohmVoltage'), i: $('#ohmCurrent'), r: $('#ohmResistance'), p: $('#ohmPower'), hint: $('#ohmHint'), chip: $('#ohmChip'), order: [] };
    function solveOhm(changed) {
      if (changed) {
        ohm.order = ohm.order.filter(k => k !== changed);
        if (ohm[changed].value.trim() !== '') ohm.order.unshift(changed);
      }
      ohm.order = ohm.order.filter(k => ohm[k].value.trim() !== '');
      const keys = ohm.order.slice(0, 2);
      ohm.hint.classList.remove('bad');
      if (keys.length < 2) {
        for (const k of ['v', 'i', 'r', 'p']) if (!keys.includes(k)) ohm[k].value = '';
        ohm.chip.textContent = 'Need two values';
        ohm.hint.textContent = 'Enter any two values. The other two are calculated.';
        return;
      }
      const val = { [keys[0]]: Number(ohm[keys[0]].value), [keys[1]]: Number(ohm[keys[1]].value) };
      if (!Number.isFinite(val[keys[0]]) || !Number.isFinite(val[keys[1]])) {
        ohm.chip.textContent = 'Check the numbers';
        ohm.hint.classList.add('bad');
        ohm.hint.textContent = 'Use numbers only.';
        return;
      }
      const res = solvePair(val.v ?? NaN, val.i ?? NaN, val.r ?? NaN, val.p ?? NaN);
      if (!res.ok) {
        ohm.chip.textContent = 'Check the values';
        ohm.hint.classList.add('bad');
        ohm.hint.textContent = res.reason === 'negative' ? 'Use positive values only.' : 'These values do not make a valid circuit. Check for a zero.';
        return;
      }
      for (const k of Object.keys(res.out)) ohm[k].value = fmtSig(res.out[k]);
      ohm.chip.textContent = 'Solved';
      ohm.hint.textContent = 'Solved. Change any value to recalculate.';
    }
    for (const k of ['v', 'i', 'r', 'p']) ohm[k].addEventListener('input', () => solveOhm(k));
    for (const btn of $$('[data-ohm]')) btn.addEventListener('click', () => {
      for (const k of ['v', 'i', 'r', 'p']) ohm[k].value = btn.dataset[k] || '';
      ohm.order = ['v', 'i', 'r', 'p'].filter(k => btn.dataset[k]);
      solveOhm();
    });
    $('#ohmClear').addEventListener('click', () => {
      for (const k of ['v', 'i', 'r', 'p']) ohm[k].value = '';
      ohm.order = [];
      solveOhm();
    });
    solveOhm();

    const resInput = $('#resValues');
    function renderResistors() {
      const res = parseResistors(resInput.value);
      const seriesEl = $('#resSeries'), parEl = $('#resParallel'), countEl = $('#resCount');
      if (!res.ok) {
        seriesEl.textContent = '—'; parEl.textContent = '—';
        countEl.textContent = res.count ? 'Check values' : '0 resistors';
        return;
      }
      seriesEl.textContent = `${fmtSig(res.series)} Ω`;
      parEl.textContent = `${fmtSig(res.parallel)} Ω`;
      countEl.textContent = `${res.count} resistor${res.count === 1 ? '' : 's'}`;
    }
    resInput.addEventListener('input', renderResistors);
    renderResistors();
    return () => {};
  }

  return { id: 'circuits', html, mount, fmtSig, solvePair, parseResistors };
})();
