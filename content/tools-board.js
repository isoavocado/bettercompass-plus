// Whiteboard tool: endless canvas drawing (pen, highlighter, eraser, text, panning, zooming)
// with paper styles and PNG export. Strokes store an ink name and world coordinates, so they
// survive resizes, pan/zoom and theme changes. The board is a scratch space: it is kept in
// memory only, never stored.
const TOOLS_BOARD = (() => {
  const html = `
        <div class="card board-card">
          <div class="card-head">
            <h2 class="card-title">Whiteboard</h2>
            <span class="chip" id="boardStatus">Pen</span>
          </div>
          <div class="board-toolbar">
            <div class="seg" role="group" aria-label="Drawing tool">
              <button class="seg-btn active" type="button" data-board-tool="pen">Pen</button>
              <button class="seg-btn" type="button" data-board-tool="highlighter">Highlighter</button>
              <button class="seg-btn" type="button" data-board-tool="eraser">Eraser</button>
              <button class="seg-btn" type="button" data-board-tool="text">Text</button>
              <button class="seg-btn" type="button" data-board-tool="pan">Pan</button>
            </div>
            <div class="swatches" role="group" aria-label="Ink colour" id="boardSwatches">
              <button class="swatch active" type="button" data-ink="ink" aria-label="Main ink" title="Main ink"></button>
              <button class="swatch" type="button" data-ink="blue" aria-label="Blue" title="Blue"></button>
              <button class="swatch" type="button" data-ink="red" aria-label="Red" title="Red"></button>
              <button class="swatch" type="button" data-ink="green" aria-label="Green" title="Green"></button>
              <button class="swatch" type="button" data-ink="orange" aria-label="Orange" title="Orange"></button>
              <button class="swatch" type="button" data-ink="purple" aria-label="Purple" title="Purple"></button>
            </div>
            <label class="board-size">Size <input id="boardSize" type="range" min="1" max="24" value="4" aria-label="Brush size"></label>
            <span class="spacer"></span>
            <button class="icon-action" id="boardUndo" type="button" title="Undo" aria-label="Undo" disabled><span class="tic" data-ico="undo"></span></button>
            <button class="icon-action" id="boardRedo" type="button" title="Redo" aria-label="Redo" disabled><span class="tic" data-ico="redo"></span></button>
            <button class="icon-action danger" id="boardClear" type="button" title="Clear board" aria-label="Clear board" disabled><span class="tic" data-ico="trash"></span></button>
          </div>
          <div class="board-text-row" id="boardTextRow" hidden>
            <div class="field">
              <label for="boardText">Text label: click the board where it should go, type, then press Enter</label>
              <div class="board-text-in">
                <input class="input" id="boardText" maxlength="120" placeholder="Type a label or note…" autocomplete="off">
                <button class="btn small" id="boardTextAdd" type="button">Place</button>
              </div>
            </div>
          </div>
          <div class="board-wrap" id="boardWrap" data-paper="dots">
            <canvas id="boardCanvas" aria-label="Endless whiteboard drawing area. Drag to draw; choose Pan or hold Space to move the canvas; scroll to pan and Ctrl+scroll to zoom."></canvas>
            <div class="board-hint" id="boardHint">Draw here with a mouse, finger or stylus. Pan tool or Space+drag moves the endless canvas. Scroll to pan and Ctrl+scroll to zoom.</div>
          </div>
          <div class="board-foot">
            <div class="board-paper">
              <label for="boardPaper">Paper</label>
              <select id="boardPaper" class="input">
                <option value="dots">Dots</option>
                <option value="grid">Grid</option>
                <option value="lines">Lines</option>
                <option value="plain">Plain</option>
              </select>
            </div>
            <div class="board-zoom" role="group" aria-label="Board zoom">
              <button class="icon-action" id="boardZoomOut" type="button" title="Zoom out" aria-label="Zoom out">−</button>
              <button class="btn small ghost" id="boardZoomReset" type="button" title="Reset pan and zoom" aria-label="Reset pan and zoom"><span id="boardZoomLabel">100%</span></button>
              <button class="icon-action" id="boardZoomIn" type="button" title="Zoom in" aria-label="Zoom in">+</button>
            </div>
            <div class="board-foot-actions">
              <span class="hint">Your drawing is not saved and clears on reload.</span>
              <button class="btn small primary" id="boardDownload" type="button"><span class="tic" data-ico="download"></span>Download PNG</button>
            </div>
          </div>
        </div>`;

  const TOOL_LABEL = { pen: 'Pen', highlighter: 'Highlighter', eraser: 'Eraser', text: 'Text', pan: 'Pan' };
  const ZOOM_MIN = 0.25, ZOOM_MAX = 4;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  // Kept for the lifetime of the page so a theme or palette re-render does not wipe the drawing.
  const scratch = {
    tool: 'pen', color: 'ink', size: 4, paper: 'dots', strokes: [], redo: [],
    view: { x: 0, y: 0, zoom: 1 },
  };
  let resizeActive = () => {};

  const hex = v => /^#[0-9a-f]{6}$/i.test(String(v || '').trim()) ? String(v).trim() : null;
  const rgbOf = h => { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h || ''); return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null; };
  const mixHex = (a, b, t) => {
    const x = rgbOf(a), y = rgbOf(b);
    if (!x || !y) return a;
    const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  };
  const rgba = (h, a) => { const c = rgbOf(h); return c ? `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})` : h; };

  // Work out the board colours from the live theme and palette on the page.
  function applyPalette(wrap) {
    const cs = getComputedStyle(wrap);
    const v = n => (cs.getPropertyValue(n) || '').trim();
    const dark = !!themeColours.dark;
    const bg = hex(v('--bg')) || hex(themeColours.bg) || (dark ? '#14161a' : '#ffffff');
    const card = hex(v('--card')) || hex(themeColours.card) || (dark ? '#1e2127' : '#f5f6f8');
    const text = hex(v('--text')) || hex(themeColours.text) || (dark ? '#e8eaed' : '#1b1f24');
    const accent = hex(v('--accent')) || (dark ? '#8fb0f2' : '#2951a5');
    const muted = hex(v('--muted')) || (dark ? '#9aa3ad' : '#667085');
    const palette = {
      paper: dark ? mixHex(bg, '#000000', 0.14) : mixHex(bg, card, 0.55),
      ink: text, blue: accent,
      red: dark ? '#f08a8a' : '#d64545', green: dark ? '#63d391' : '#1f9d55',
      orange: dark ? '#f0b25e' : '#d97706', purple: dark ? '#b79bf5' : '#7c3aed',
      dot: rgba(accent, dark ? 0.28 : 0.22), grid: rgba(accent, dark ? 0.16 : 0.12),
      line: rgba(accent, dark ? 0.18 : 0.13), hint: muted,
      font: cs.fontFamily || 'system-ui, sans-serif',
    };
    wrap.style.setProperty('--board-paper', palette.paper);
    wrap.style.setProperty('--board-ink', palette.ink);
    wrap.style.setProperty('--board-blue', palette.blue);
    wrap.style.setProperty('--board-red', palette.red);
    wrap.style.setProperty('--board-green', palette.green);
    wrap.style.setProperty('--board-orange', palette.orange);
    wrap.style.setProperty('--board-purple', palette.purple);
    wrap.style.setProperty('--board-dot', palette.dot);
    wrap.style.setProperty('--board-grid', palette.grid);
    wrap.style.setProperty('--board-line', palette.line);
    wrap.style.setProperty('--board-hint', palette.hint);
    return palette;
  }

  // Draws a stroke in world coordinates (the caller sets the pan/zoom transform).
  function drawStroke(ctx, s, color, font) {
    if (s.tool === 'text') {
      ctx.save();
      ctx.fillStyle = color;
      ctx.font = `600 ${Math.max(10, s.font)}px ${font || 'system-ui, sans-serif'}`;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(s.text, s.x, s.y);
      ctx.restore();
      return;
    }
    const pts = s.points;
    if (!pts.length) return;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (s.tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = Math.max(2, s.width * 5);
    } else if (s.tool === 'highlighter') {
      ctx.globalAlpha = 0.32;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, s.width * 3.2);
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(0.8, s.width);
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 1) ctx.lineTo(pts[0].x + 0.01, pts[0].y);
    else for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.restore();
  }

  function mount(root, api) {
    const $ = s => root.querySelector(s);
    const $$ = s => [...root.querySelectorAll(s)];
    const wrapEl = root.querySelector('.tools-page') || root;
    const board = {
      ...scratch, view: scratch.view, strokes: scratch.strokes, redo: scratch.redo,
      canvas: $('#boardCanvas'), wrap: $('#boardWrap'), w: 0, h: 0, dpr: 1, drawing: null, pan: null, textPoint: null,
      pal: null,
    };
    board.pal = applyPalette(wrapEl);
    const ctx = board.canvas.getContext('2d');
    let dead = false;
    let spaceDown = false, hovering = false;

    function syncPaper() {
      const z = board.view.zoom;
      const px = `${-board.view.x * z}px`, py = `${-board.view.y * z}px`;
      if (board.paper === 'dots') {
        board.wrap.style.backgroundSize = `${26 * z}px ${26 * z}px`;
        board.wrap.style.backgroundPosition = `${px} ${py}`;
      } else if (board.paper === 'grid') {
        board.wrap.style.backgroundSize = `${40 * z}px ${40 * z}px`;
        board.wrap.style.backgroundPosition = `${px} ${py}`;
      } else if (board.paper === 'lines') {
        board.wrap.style.backgroundSize = `auto ${32 * z}px`;
        board.wrap.style.backgroundPosition = `0 ${py}`;
      } else {
        board.wrap.style.removeProperty('background-size');
        board.wrap.style.removeProperty('background-position');
      }
    }

    function renderBoard() {
      if (!board.w || !board.h) return;
      const { canvas, w, h, dpr, view } = board;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      syncPaper();
      const pal = board.pal || applyPalette(wrapEl);
      const z = view.zoom;
      ctx.save();
      ctx.setTransform(dpr * z, 0, 0, dpr * z, -view.x * z * dpr, -view.y * z * dpr);
      for (const s of board.strokes) drawStroke(ctx, s, pal[s.color] || pal.ink, pal.font);
      ctx.restore();
      board.wrap.classList.toggle('has-ink', board.strokes.length > 0);
      $('#boardUndo').disabled = !board.strokes.length;
      $('#boardRedo').disabled = !board.redo.length;
      $('#boardClear').disabled = !board.strokes.length;
      const zl = $('#boardZoomLabel');
      if (zl) zl.textContent = `${Math.round(view.zoom * 100)}%`;
    }
    function boardResize() {
      if (dead || !board.wrap.isConnected) return;
      const rect = board.wrap.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      board.w = rect.width; board.h = rect.height; board.dpr = dpr;
      board.canvas.width = Math.round(rect.width * dpr);
      board.canvas.height = Math.round(rect.height * dpr);
      renderBoard();
    }
    function boardPoint(e) {
      const rect = board.canvas.getBoundingClientRect();
      const cx = (e.clientX - rect.left) * (board.w / Math.max(1, rect.width));
      const cy = (e.clientY - rect.top) * (board.h / Math.max(1, rect.height));
      return { x: board.view.x + cx / board.view.zoom, y: board.view.y + cy / board.view.zoom };
    }
    function setTool(tool) {
      if (!TOOL_LABEL[tool]) tool = 'pen';
      board.tool = tool; scratch.tool = tool;
      for (const b of $$('[data-board-tool]')) {
        const on = b.dataset.boardTool === tool;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      }
      $('#boardStatus').textContent = TOOL_LABEL[tool];
      $('#boardTextRow').hidden = tool !== 'text';
      board.canvas.style.cursor = tool === 'text' ? 'text' : tool === 'pan' ? 'grab' : 'crosshair';
    }
    function setInk(ink) {
      board.color = ink; scratch.color = ink;
      for (const b of $$('#boardSwatches .swatch')) {
        const on = b.dataset.ink === ink;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      }
    }
    function zoomAt(fx, fy, factor) {
      const view = board.view;
      const next = clamp(view.zoom * factor, ZOOM_MIN, ZOOM_MAX);
      if (next === view.zoom) return;
      const wx = view.x + (fx * board.w) / view.zoom;
      const wy = view.y + (fy * board.h) / view.zoom;
      view.zoom = next;
      view.x = wx - (fx * board.w) / next;
      view.y = wy - (fy * board.h) / next;
      renderBoard();
    }

    // restore the scratch state into the fresh controls
    setTool(board.tool);
    setInk(board.color);
    $('#boardSize').value = String(board.size);
    $('#boardPaper').value = board.paper;
    board.wrap.dataset.paper = board.paper;

    function startPan(e) {
      board.pan = { id: e.pointerId, startX: e.clientX, startY: e.clientY, x: board.view.x, y: board.view.y };
      board.wrap.classList.add('panning');
      try { board.canvas.setPointerCapture(e.pointerId); } catch { /* optional */ }
      e.preventDefault();
    }
    board.canvas.addEventListener('pointerdown', e => {
      const wantsPan = board.tool === 'pan' || (e.pointerType === 'mouse' && e.button === 1) || (e.button === 0 && spaceDown);
      if (wantsPan) { startPan(e); return; }
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const p = boardPoint(e);
      if (board.tool === 'text') {
        board.textPoint = p;
        $('#boardText').focus();
        return;
      }
      e.preventDefault();
      try { board.canvas.setPointerCapture(e.pointerId); } catch { /* pointer capture optional */ }
      board.redo = []; scratch.redo = board.redo;
      board.drawing = { tool: board.tool, color: board.color, width: board.size / board.view.zoom, points: [p] };
      board.strokes.push(board.drawing);
      renderBoard();
    });
    board.canvas.addEventListener('pointermove', e => {
      if (board.pan) {
        board.view.x = board.pan.x - (e.clientX - board.pan.startX) / board.view.zoom;
        board.view.y = board.pan.y - (e.clientY - board.pan.startY) / board.view.zoom;
        renderBoard();
        return;
      }
      if (!board.drawing) return;
      const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of events.length ? events : [e]) {
        const p = boardPoint(ev);
        const pts = board.drawing.points;
        const last = pts[pts.length - 1];
        const dx = (p.x - last.x) * board.view.zoom, dy = (p.y - last.y) * board.view.zoom;
        if (dx * dx + dy * dy >= 1) pts.push(p);
      }
      renderBoard();
    });
    function endPointer(e) {
      if (board.pan) {
        board.pan = null;
        board.wrap.classList.remove('panning');
        try { board.canvas.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
        renderBoard();
        return;
      }
      if (!board.drawing) return;
      board.drawing = null;
      try { board.canvas.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
      renderBoard();
    }
    board.canvas.addEventListener('pointerup', endPointer);
    board.canvas.addEventListener('pointercancel', endPointer);
    board.wrap.addEventListener('pointerenter', () => { hovering = true; });
    board.wrap.addEventListener('pointerleave', () => { hovering = false; spaceDown = false; });
    board.wrap.addEventListener('wheel', e => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const rect = board.canvas.getBoundingClientRect();
        const fx = (e.clientX - rect.left) / Math.max(1, rect.width);
        const fy = (e.clientY - rect.top) / Math.max(1, rect.height);
        let dy = e.deltaY;
        if (e.deltaMode === 1) dy *= 16;
        if (e.deltaMode === 2) dy *= 400;
        zoomAt(clamp(fx, 0, 1), clamp(fy, 0, 1), Math.exp(clamp(-dy * 0.0015, -0.8, 0.8)));
        return;
      }
      let dx = e.deltaX, dy = e.deltaY;
      if (e.shiftKey && !dx) { dx = dy; dy = 0; }
      if (e.deltaMode === 1) { dx *= 16; dy *= 16; }
      else if (e.deltaMode === 2) { dx *= 400; dy *= 400; }
      board.view.x += dx / board.view.zoom;
      board.view.y += dy / board.view.zoom;
      renderBoard();
    }, { passive: false });
    $('#boardZoomIn').addEventListener('click', () => zoomAt(0.5, 0.5, 1.25));
    $('#boardZoomOut').addEventListener('click', () => zoomAt(0.5, 0.5, 0.8));
    $('#boardZoomReset').addEventListener('click', () => { board.view.x = 0; board.view.y = 0; board.view.zoom = 1; renderBoard(); });

    const typingTarget = e => {
      const t = e.composedPath?.()[0] ?? e.target;
      return !!(t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]'));
    };
    const onKeyDown = e => {
      if (e.code !== 'Space' || typingTarget(e) || !root.isConnected) return;
      spaceDown = true;
      if (hovering) e.preventDefault();
    };
    const onKeyUp = e => { if (e.code === 'Space') spaceDown = false; };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    for (const btn of $$('[data-board-tool]')) btn.addEventListener('click', () => setTool(btn.dataset.boardTool));
    for (const btn of $$('#boardSwatches .swatch')) btn.addEventListener('click', () => setInk(btn.dataset.ink));
    $('#boardSize').addEventListener('input', e => { board.size = Number(e.target.value); scratch.size = board.size; });
    $('#boardPaper').addEventListener('change', e => {
      board.paper = e.target.value; scratch.paper = board.paper;
      board.wrap.dataset.paper = board.paper;
      syncPaper();
    });
    function placeBoardText() {
      const input = $('#boardText');
      const text = input.value.trim();
      if (!text) { input.focus(); return; }
      const p = board.textPoint || { x: board.view.x + board.w * 0.08 / board.view.zoom, y: board.view.y + board.h * 0.18 / board.view.zoom };
      board.redo = []; scratch.redo = board.redo;
      board.strokes.push({ tool: 'text', color: board.color, text, x: p.x, y: p.y, font: (board.size * 5 + 12) / board.view.zoom });
      input.value = '';
      board.textPoint = null;
      renderBoard();
    }
    $('#boardTextAdd').addEventListener('click', placeBoardText);
    $('#boardText').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); placeBoardText(); }
    });
    $('#boardUndo').addEventListener('click', () => {
      if (!board.strokes.length) return;
      board.redo.push(board.strokes.pop());
      renderBoard();
    });
    $('#boardRedo').addEventListener('click', () => {
      if (!board.redo.length) return;
      board.strokes.push(board.redo.pop());
      renderBoard();
    });
    $('#boardClear').addEventListener('click', () => {
      if (!board.strokes.length) return;
      board.strokes.length = 0; board.redo.length = 0; board.drawing = null;
      renderBoard();
      api.toast('Whiteboard cleared');
    });
    function drawPaperPattern(octx, pal, kx, ky) {
      const view = board.view;
      const xmin = view.x, xmax = view.x + board.w / view.zoom;
      const ymin = view.y, ymax = view.y + board.h / view.zoom;
      octx.save();
      octx.setTransform(kx, 0, 0, ky, -view.x * kx, -view.y * ky);
      if (board.paper === 'dots') {
        octx.fillStyle = pal.dot;
        const step = 26;
        const x0 = Math.floor(xmin / step) * step, y0 = Math.floor(ymin / step) * step;
        for (let x = x0; x <= xmax + step; x += step) {
          for (let y = y0; y <= ymax + step; y += step) {
            octx.beginPath();
            octx.arc(x, y, 1.3 / view.zoom, 0, Math.PI * 2);
            octx.fill();
          }
        }
      } else if (board.paper === 'grid' || board.paper === 'lines') {
        const step = board.paper === 'grid' ? 40 : 32;
        octx.strokeStyle = board.paper === 'grid' ? pal.grid : pal.line;
        octx.lineWidth = 1 / view.zoom;
        octx.beginPath();
        if (board.paper === 'grid') {
          const x0 = Math.floor(xmin / step) * step;
          for (let x = x0; x <= xmax + step; x += step) { octx.moveTo(x, ymin); octx.lineTo(x, ymax); }
        }
        const y0 = Math.floor(ymin / step) * step;
        for (let y = y0; y <= ymax + step; y += step) { octx.moveTo(xmin, y); octx.lineTo(xmax, y); }
        octx.stroke();
      }
      octx.restore();
    }
    function downloadBoard() {
      const pal = board.pal || applyPalette(wrapEl);
      const W = 1600, H = 1000;
      const out = document.createElement('canvas'); out.width = W; out.height = H;
      const octx = out.getContext('2d');
      octx.fillStyle = pal.paper; octx.fillRect(0, 0, W, H);
      const bw = board.w || W, bh = board.h || H;
      const kx = W * board.view.zoom / bw, ky = H * board.view.zoom / bh;
      drawPaperPattern(octx, pal, kx, ky);
      octx.save();
      octx.setTransform(kx, 0, 0, ky, -board.view.x * kx, -board.view.y * ky);
      for (const s of board.strokes) drawStroke(octx, s, pal[s.color] || pal.ink, pal.font);
      octx.restore();
      out.toBlob(blob => {
        if (!blob) { api.toast('Could not save the image'); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'complus-whiteboard.png';
        root.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        api.toast('Whiteboard saved as PNG');
      }, 'image/png');
    }
    $('#boardDownload').addEventListener('click', downloadBoard);
    let ro = null;
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(() => boardResize()); ro.observe(board.wrap); }
    window.addEventListener('resize', boardResize);
    resizeActive = boardResize;
    boardResize();
    // keep references in sync across remounts
    scratch.strokes = board.strokes; scratch.redo = board.redo; scratch.view = board.view;
    return () => {
      dead = true;
      ro?.disconnect();
      window.removeEventListener('resize', boardResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      if (resizeActive === boardResize) resizeActive = () => {};
      scratch.strokes = board.strokes; scratch.redo = board.redo; scratch.view = board.view;
    };
  }

  function shown() { resizeActive(); }

  return { id: 'board', html, mount, shown, applyPalette, drawStroke, mixHex };
})();
