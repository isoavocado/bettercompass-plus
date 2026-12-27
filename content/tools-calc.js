// Calculator tool: tokenizer, recursive-descent parser (no eval), formatter and panel.
const TOOLS_CALC = (() => {
  const html = `
        <div class="grid calc-grid">
          <div class="card">
            <div class="card-head">
              <h2 class="card-title">Calculator</h2>
              <div class="card-head-actions">
                <span class="tp-pop-wrap" id="calcMarksWrap"></span>
                <span class="chip" id="calcAngleChip">Degrees</span>
                <span id="calcPinSlot"></span>
              </div>
            </div>
            <div class="calc-display">
              <div class="calc-expr" id="calcExpr">0</div>
              <div class="calc-result preview" id="calcResult" aria-live="polite">0</div>
            </div>
            <div class="calc-modebar">
              <div class="seg" role="group" aria-label="Angle mode">
                <button class="seg-btn active" type="button" data-angle="deg">DEG</button>
                <button class="seg-btn" type="button" data-angle="rad">RAD</button>
              </div>
              <button class="mini-key" id="calcSecond" type="button" aria-pressed="false">2nd</button>
              <button class="mini-key" type="button" data-insert="%">%</button>
              <button class="mini-key" type="button" data-insert="!">n!</button>
              <span class="spacer"></span>
              <button class="mini-key warn" id="calcAc" type="button">AC</button>
            </div>
            <div class="keys" id="calcKeys">
              <button class="key fn" type="button" data-insert="sin(" data-second-label="sin⁻¹" data-second-insert="asin(">sin</button>
              <button class="key fn" type="button" data-insert="cos(" data-second-label="cos⁻¹" data-second-insert="acos(">cos</button>
              <button class="key fn" type="button" data-insert="tan(" data-second-label="tan⁻¹" data-second-insert="atan(">tan</button>
              <button class="key fn" type="button" data-insert="ln(" data-second-label="eˣ" data-second-insert="e^(">ln</button>
              <button class="key fn" type="button" data-insert="log(" data-second-label="10ˣ" data-second-insert="10^(">log</button>
              <button class="key fn" type="button" data-insert="^2">x²</button>
              <button class="key fn" type="button" data-insert="^">xʸ</button>
              <button class="key fn" type="button" data-insert="sqrt(" aria-label="square root">√</button>
              <button class="key fn" type="button" data-insert="(">(</button>
              <button class="key fn" type="button" data-insert=")">)</button>
              <button class="key" type="button" data-insert="7">7</button>
              <button class="key" type="button" data-insert="8">8</button>
              <button class="key" type="button" data-insert="9">9</button>
              <button class="key op" type="button" data-insert="/" aria-label="divide">÷</button>
              <button class="key op" type="button" data-action="back" aria-label="Backspace">⌫</button>
              <button class="key" type="button" data-insert="4">4</button>
              <button class="key" type="button" data-insert="5">5</button>
              <button class="key" type="button" data-insert="6">6</button>
              <button class="key op" type="button" data-insert="*" aria-label="times">×</button>
              <button class="key fn" type="button" data-insert="π" aria-label="pi">π</button>
              <button class="key" type="button" data-insert="1">1</button>
              <button class="key" type="button" data-insert="2">2</button>
              <button class="key" type="button" data-insert="3">3</button>
              <button class="key op" type="button" data-insert="-" aria-label="minus">−</button>
              <button class="key fn" type="button" data-insert="e">e</button>
              <button class="key" type="button" data-insert="0">0</button>
              <button class="key" type="button" data-insert=".">.</button>
              <button class="key fn" type="button" data-insert="ans">Ans</button>
              <button class="key op" type="button" data-insert="+">+</button>
              <button class="key eq" type="button" data-action="equals">=</button>
            </div>
            <p class="hint">Type numbers and operators on your keyboard too. <kbd>Enter</kbd> shows the result.</p>
          </div>
          <div class="col">
            <div class="card">
              <div class="card-head">
                <h2 class="card-title">History</h2>
                <button class="btn small ghost" id="calcClearHist" type="button">Clear</button>
              </div>
              <div class="hist-list" id="calcHist"></div>
            </div>
            <div class="card note-card">
              <h2 class="card-title">For study, not exams</h2>
              <p class="muted">Use this for homework and checking your work. Your school decides which calculator you may use in exams.</p>
              <ul class="tips">
                <li><kbd>Enter</kbd> shows the result.</li>
                <li><kbd>Esc</kbd> clears the expression.</li>
                <li>Use <strong>2nd</strong> for inverse trig, eˣ and 10ˣ.</li>
              </ul>
            </div>
          </div>
        </div>`;

  class CalcError extends Error {}
  const FACT_LIMIT = 170;
  function factorial(n) {
    if (!Number.isInteger(n) || n < 0) throw new CalcError('Check the expression');
    if (n > FACT_LIMIT) throw new CalcError('Too large');
    let out = 1;
    for (let i = 2; i <= n; i++) out *= i;
    return out;
  }
  const toRad = (x, mode) => mode === 'deg' ? x * Math.PI / 180 : x;
  const fromRad = (x, mode) => mode === 'deg' ? x * 180 / Math.PI : x;
  const snap = x => Math.abs(x) < 1e-12 ? 0 : x;
  const CALC_FUNCS = {
    sin: (x, m) => snap(Math.sin(toRad(x, m))),
    cos: (x, m) => snap(Math.cos(toRad(x, m))),
    tan: (x, m) => {
      const r = toRad(x, m), half = Math.PI / 2;
      const near = Math.abs(((r % Math.PI) + Math.PI) % Math.PI - half) < 1e-10;
      if (near) throw new CalcError('Undefined');
      return snap(Math.tan(r));
    },
    asin: x => { if (x < -1 || x > 1) throw new CalcError('Not a real number'); return fromRad(Math.asin(x), CALC_FUNCS._mode); },
    acos: x => { if (x < -1 || x > 1) throw new CalcError('Not a real number'); return fromRad(Math.acos(x), CALC_FUNCS._mode); },
    atan: x => fromRad(Math.atan(x), CALC_FUNCS._mode),
    sqrt: x => { if (x < 0) throw new CalcError('Not a real number'); return Math.sqrt(x); },
    ln: x => { if (x <= 0) throw new CalcError('Not a real number'); return Math.log(x); },
    log: x => { if (x <= 0) throw new CalcError('Not a real number'); return Math.log10(x); },
  };
  function tokenizeCalc(src) {
    const out = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === ' ' || c === '\t') { i++; continue; }
      if (/[0-9.]/.test(c)) {
        let j = i;
        while (j < src.length && /[0-9.]/.test(src[j])) j++;
        const raw = src.slice(i, j);
        if ((raw.match(/\./g) || []).length > 1) throw new CalcError('Check the expression');
        const v = Number(raw);
        if (!Number.isFinite(v)) throw new CalcError('Check the expression');
        out.push({ t: 'num', v });
        i = j;
        continue;
      }
      if (/[a-z]/.test(c)) {
        let j = i;
        while (j < src.length && /[a-z]/.test(src[j])) j++;
        out.push({ t: 'id', v: src.slice(i, j) });
        i = j;
        continue;
      }
      if (c === 'π') { out.push({ t: 'const', v: 'pi' }); i++; continue; }
      if ('+-*/^()!%'.includes(c)) { out.push({ t: c }); i++; continue; }
      throw new CalcError('Check the expression');
    }
    let balance = 0;
    for (const tok of out) {
      if (tok.t === '(') balance++;
      else if (tok.t === ')') { balance--; if (balance < 0) throw new CalcError('Check the expression'); }
    }
    while (balance-- > 0) out.push({ t: ')' });
    return out;
  }
  class CalcParser {
    constructor(tokens, angle, ans, x) {
      this.toks = tokens; this.pos = 0; this.angle = angle; this.ans = ans; this.x = x;
      CALC_FUNCS._mode = angle;
    }
    peek() { return this.toks[this.pos]; }
    next() { return this.toks[this.pos++]; }
    parse() {
      if (!this.toks.length) return 0;
      const v = this.expr();
      if (this.pos < this.toks.length) throw new CalcError('Check the expression');
      if (!Number.isFinite(v)) throw new CalcError('Too large');
      return v;
    }
    startsPrimary(t) { return !!t && (t.t === 'num' || t.t === 'id' || t.t === 'const' || t.t === '('); }
    expr() {
      let v = this.term();
      while (this.peek() && (this.peek().t === '+' || this.peek().t === '-')) {
        const op = this.next().t;
        const r = this.term();
        v = op === '+' ? v + r : v - r;
      }
      return v;
    }
    term() {
      let v = this.unary();
      for (;;) {
        const t = this.peek();
        if (t && (t.t === '*' || t.t === '/')) {
          this.next();
          const r = this.unary();
          if (t.t === '/' && r === 0) throw new CalcError('Cannot divide by zero');
          v = t.t === '*' ? v * r : v / r;
        } else if (this.startsPrimary(t)) {
          v *= this.unary();
        } else break;
      }
      return v;
    }
    unary() {
      const t = this.peek();
      if (t && t.t === '-') { this.next(); return -this.unary(); }
      if (t && t.t === '+') { this.next(); return this.unary(); }
      return this.power();
    }
    power() {
      const base = this.postfix();
      if (this.peek() && this.peek().t === '^') {
        this.next();
        const exp = this.unary();
        const r = Math.pow(base, exp);
        if (Number.isNaN(r)) throw new CalcError('Not a real number');
        return r;
      }
      return base;
    }
    postfix() {
      let v = this.primary();
      for (;;) {
        const t = this.peek();
        if (t && t.t === '%') { this.next(); v /= 100; }
        else if (t && t.t === '!') { this.next(); v = factorial(v); }
        else break;
      }
      return v;
    }
    primary() {
      const t = this.next();
      if (!t) throw new CalcError('Check the expression');
      if (t.t === 'num') return t.v;
      if (t.t === 'const') return Math.PI;
      if (t.t === '(') {
        const v = this.expr();
        const close = this.next();
        if (!close || close.t !== ')') throw new CalcError('Check the expression');
        return v;
      }
      if (t.t === 'id') {
        const name = t.v;
        if (name === 'pi') return Math.PI;
        if (name === 'e') return Math.E;
        if (name === 'ans') return this.ans;
        if (name === 'x') { if (typeof this.x !== 'number') throw new CalcError('Check the expression'); return this.x; }
        const fn = CALC_FUNCS[name];
        if (typeof fn !== 'function') throw new CalcError('Check the expression');
        const open = this.next();
        if (!open || open.t !== '(') throw new CalcError('Check the expression');
        const arg = this.expr();
        const close = this.next();
        if (!close || close.t !== ')') throw new CalcError('Check the expression');
        return fn(arg, this.angle);
      }
      throw new CalcError('Check the expression');
    }
  }
  function calcEval(expr, angle, ans) {
    try {
      const value = new CalcParser(tokenizeCalc(expr), angle, ans).parse();
      return { ok: true, value };
    } catch (e) {
      return { ok: false, message: e instanceof CalcError ? e.message : 'Check the expression' };
    }
  }
  // Evaluate with x bound to a number (used by the graph plotter, always in radians).
  function compile(expr) {
    const tokens = tokenizeCalc(expr);
    return x => {
      try {
        const y = new CalcParser(tokens, 'rad', 0, x).parse();
        return Number.isFinite(y) ? y : NaN;
      } catch { return NaN; }
    };
  }
  function fmtNum(v) {
    if (Object.is(v, -0)) v = 0;
    if (!Number.isFinite(v)) return 'Too large';
    const a = Math.abs(v);
    if (a !== 0 && (a >= 1e12 || a < 1e-6)) {
      return v.toExponential(7).replace(/\.?0+e/, 'e').replace('e+', 'e');
    }
    const rounded = Number.parseFloat(v.toPrecision(12));
    return String(rounded);
  }
  function prettyExpr(s) {
    return String(s ?? '')
      .replace(/asin\(/g, 'sin⁻¹(').replace(/acos\(/g, 'cos⁻¹(').replace(/atan\(/g, 'tan⁻¹(')
      .replace(/sqrt\(/g, '√(').replace(/pi/g, 'π').replace(/ans/g, 'Ans')
      .replace(/\*/g, ' × ').replace(/\//g, ' ÷ ')
      .replace(/\+/g, ' + ').replace(/-/g, ' − ')
      .replace(/\s+/g, ' ').trim();
  }

  function sanitise(raw, fallback) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const angle = src.angle === 'rad' || src.angle === 'deg' ? src.angle : 'deg';
    const history = (Array.isArray(src.history) ? src.history : []).filter(h => h && typeof h === 'object'
      && typeof h.expr === 'string' && typeof h.result === 'string' && h.expr.trim() && h.result.trim())
      .slice(0, 20).map(h => ({ expr: h.expr.slice(0, 240), result: h.result.slice(0, 80) }));
    return { angle, history };
  }

  function mount(root, api) {
    const $ = s => root.querySelector(s);
    const $$ = s => [...root.querySelectorAll(s)];
    const exprEl = $('#calcExpr');
    const resultEl = $('#calcResult');
    let expr = '';
    let ans = 0;
    let evaluated = false;
    let lastDisplay = '0';
    let lastOk = true;
    let second = false;
    let dead = false;
    let pinBtn = null;
    const pre = api.takeHandoff?.('calc');
    if (pre) { expr = pre; evaluated = false; }

    function angle() { return api.state.calc.angle === 'rad' ? 'rad' : 'deg'; }
    function history() { return api.state.calc.history; }
    function renderCalc() {
      exprEl.textContent = prettyExpr(expr) || '0';
      resultEl.classList.remove('preview', 'error');
      if (evaluated) {
        resultEl.textContent = lastDisplay;
        if (!lastOk) resultEl.classList.add('error');
      } else if (!expr.trim()) {
        resultEl.textContent = '0';
        resultEl.classList.add('preview');
      } else {
        const r = calcEval(expr, angle(), ans);
        resultEl.textContent = r.ok ? fmtNum(r.value) : '—';
        resultEl.classList.add('preview');
      }
      $('#calcAngleChip').textContent = angle() === 'deg' ? 'Degrees' : 'Radians';
      $$('.seg-btn[data-angle]').forEach(b => {
        const on = b.dataset.angle === angle();
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      pinBtn?.refresh?.();
    }
    function renderCalcHist() {
      const list = $('#calcHist');
      list.replaceChildren();
      const items = history();
      if (!items.length) {
        const p = el('p', 'muted empty-note', 'Your calculations will appear here.');
        list.append(p);
        return;
      }
      for (const item of items) {
        const btn = el('button', 'hist-item');
        btn.type = 'button'; btn.title = 'Use this expression again';
        btn.append(el('span', 'hist-expr', prettyExpr(item.expr)), el('span', 'hist-res', '= ' + item.result));
        btn.addEventListener('click', () => {
          expr = item.expr; evaluated = false; renderCalc();
        });
        list.append(btn);
      }
    }
    function calcInsert(token) {
      if (evaluated) {
        if ('+-*/^'.includes(token)) expr = (Number.isFinite(ans) ? String(ans) : 'ans') + token;
        else expr = token;
        evaluated = false;
      }
      expr += token;
      renderCalc();
    }
    function calcBackspace() {
      if (evaluated) { expr = ''; evaluated = false; renderCalc(); return; }
      expr = expr.replace(/(asin|acos|atan|sqrt|sin|cos|tan|ln|log)\($/, '').slice(0, -1);
      renderCalc();
    }
    function calcClear() {
      expr = ''; evaluated = false; renderCalc();
    }
    function calcEquals() {
      if (!expr.trim()) return;
      const r = calcEval(expr, angle(), ans);
      evaluated = true;
      if (r.ok) {
        ans = r.value;
        lastDisplay = fmtNum(r.value);
        lastOk = true;
        const entry = { expr, result: lastDisplay };
        const list = history();
        list.unshift(entry);
        const seen = new Set();
        const next = [];
        for (const h of list) {
          const key = h.expr + '\u0000' + h.result;
          if (seen.has(key)) continue;
          seen.add(key); next.push(h);
        }
        api.state.calc.history = next.slice(0, 20);
        api.save();
        renderCalcHist();
      } else {
        lastDisplay = r.message;
        lastOk = false;
      }
      renderCalc();
    }
    $$('#calcKeys [data-second-label]').forEach(btn => {
      btn.dataset.firstLabel = btn.textContent;
      btn.dataset.firstInsert = btn.dataset.insert;
    });
    function applyCalcSecond() {
      $$('#calcKeys [data-second-label]').forEach(btn => {
        btn.textContent = second ? btn.dataset.secondLabel : btn.dataset.firstLabel;
        btn.dataset.insert = second ? btn.dataset.secondInsert : btn.dataset.firstInsert;
      });
      $('#calcSecond').setAttribute('aria-pressed', String(second));
    }
    $('#calcKeys').addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.action === 'back') calcBackspace();
      else if (btn.dataset.action === 'equals') calcEquals();
      else if (btn.dataset.insert != null) calcInsert(btn.dataset.insert);
    });
    $$('.calc-modebar [data-insert]').forEach(b => b.addEventListener('click', () => calcInsert(b.dataset.insert)));
    $$('.seg-btn[data-angle]').forEach(b => b.addEventListener('click', () => {
      api.state.calc.angle = b.dataset.angle; evaluated = false; api.save(); renderCalc();
    }));
    $('#calcSecond').addEventListener('click', () => { second = !second; applyCalcSecond(); });
    $('#calcAc').addEventListener('click', calcClear);
    $('#calcClearHist').addEventListener('click', () => { api.state.calc.history = []; api.save(); renderCalcHist(); });

    // From marks: insert a percentage from the student's graded tasks.
    const marksWrap = $('#calcMarksWrap');
    if (marksWrap && api.popover) {
      const marksBtn = el('button', 'btn small ghost');
      marksBtn.type = 'button';
      marksBtn.title = 'Insert a mark from Learning tasks';
      marksBtn.append(el('span', '', 'From marks'), iconNode('down'));
      const marksPanel = el('div', 'tp-pop align-right');
      const pop = api.popover(marksBtn, marksPanel, marksWrap);
      const gradeText = pct => String(Number(pct.toFixed(1)));
      let marksLoaded = false, marksLoading = false;
      const drawMarks = (items, failed) => {
        marksPanel.replaceChildren();
        marksPanel.append(el('div', 'pop-title', 'Your marks'));
        if (failed) { marksPanel.append(el('p', 'pop-note', 'Marks will appear when Compass can be reached.')); return; }
        if (!items.length) { marksPanel.append(el('p', 'pop-note', 'No graded tasks yet.')); return; }
        const groups = new Map();
        for (const it of items) { if (!groups.has(it.subject)) groups.set(it.subject, []); groups.get(it.subject).push(it); }
        for (const [subject, list] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
          marksPanel.append(el('div', 'pop-group', subject));
          for (const it of list) {
            const b = el('button', 'pop-item');
            b.type = 'button';
            b.append(el('span', 'pop-item-name', it.name), el('span', 'pop-item-meta', `${gradeText(it.pct)}%`));
            b.onclick = () => { pop.close(); calcInsert(gradeText(it.pct)); };
            marksPanel.append(b);
          }
        }
      };
      const loadMarks = async () => {
        if (marksLoaded || marksLoading) return;
        marksLoading = true;
        marksPanel.replaceChildren(el('p', 'pop-note', 'Loading marks…'));
        try {
          const items = await TOOLS.loadGradedTasks();
          marksLoaded = true;
          drawMarks(items, false);
        } catch { drawMarks([], true); }
        marksLoading = false;
      };
      marksBtn.addEventListener('click', () => { if (pop.isOpen()) loadMarks(); });
    }

    // Pin the current calculation to Home.
    const pinSlot = $('#calcPinSlot');
    if (pinSlot && api.pinControl) {
      pinBtn = api.pinControl('calc', () => {
        const src = expr.trim();
        if (!src) return null;
        if (evaluated && !lastOk) return null;
        let result = '';
        if (evaluated) result = lastDisplay;
        else { const r = calcEval(expr, angle(), ans); if (r.ok) result = fmtNum(r.value); }
        if (!result) return null;
        return { title: `Calculator: ${src}`.slice(0, 60), pinned: { kind: 'calc', id: 'calc', expr: src.slice(0, 120), result: result.slice(0, 40), at: Date.now() } };
      });
      if (pinBtn) pinSlot.append(pinBtn);
    }

    function onKey(e) {
      if (dead || api.activeTool() !== 'calc' || e.ctrlKey || e.metaKey || e.altKey || !root.isConnected) return;
      const rawTarget = (e.composedPath?.()[0] ?? e.target);
      const t = rawTarget && rawTarget.closest ? rawTarget : null;
      if (t && t.closest('input, textarea, select, [contenteditable="true"], .bc-overlay, .bc-drawer, .bc-customise, .bc-palette, .bc-dialog')) return;
      const inCalc = !!(t && t.closest('#panel-calc'));
      if (e.key === 'Enter' || e.key === '=') {
        if (inCalc && t.closest('button[data-insert], button[data-action]')) return;
        if (t && t.closest('button') && !inCalc) return;
        e.preventDefault(); e.stopPropagation(); calcEquals(); return;
      }
      if (e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); calcBackspace(); return; }
      if (e.key === 'Escape') { e.stopPropagation(); calcClear(); return; }
      if (/^[0-9.+\-*/^()%!]$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); calcInsert(e.key); return; }
      if (e.key === 'p' || e.key === 'P') { e.preventDefault(); e.stopPropagation(); calcInsert('π'); return; }
    }
    // Capture phase: the calculator gets keys such as / before the app-wide shortcut that opens the command palette.
    document.addEventListener('keydown', onKey, true);
    renderCalc();
    renderCalcHist();
    return () => { dead = true; document.removeEventListener('keydown', onKey, true); };
  }

  return { id: 'calc', html, mount, sanitise, tokenizeCalc, calcEval, fmtNum, prettyExpr, compile };
})();
