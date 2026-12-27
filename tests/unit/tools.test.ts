import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const root = process.cwd();
type AnyRecord = Record<string, any>;
const readSource = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');

const TOOL_FILES = [
  'content/tools-calc.js', 'content/tools-convert.js', 'content/tools-formulas.js', 'content/tools-cite.js',
  'content/tools-circuits.js', 'content/tools-board.js', 'content/tools-graph.js', 'content/tools-timer.js', 'content/tools.js',
];

function loadTools(): AnyRecord {
  const source = TOOL_FILES.map(readSource).join('\n;\n');
  return new Function(`
    const normKey = s => String(s ?? '').toLowerCase();
    const sfx = (...args) => { sfx.calls.push(args); };
    sfx.calls = [];
    ${source}
    return { TOOLS, TOOLS_CALC, TOOLS_CONVERT, TOOLS_FORMULAS, TOOLS_CITE, TOOLS_CIRCUITS, TOOLS_BOARD, TOOLS_GRAPH, TOOLS_TIMER, sfx };
  `)() as AnyRecord;
}

const T = loadTools();
const { TOOLS, TOOLS_CALC: calc, TOOLS_CONVERT: conv, TOOLS_FORMULAS: formulas, TOOLS_CITE: cite,
  TOOLS_CIRCUITS: circuits, TOOLS_GRAPH: graph, TOOLS_TIMER: timer } = T;

afterEach(() => { vi.useRealTimers(); T.sfx.calls.length = 0; });

describe('calculator', () => {
  it('evaluates arithmetic with correct precedence and implicit multiplication', () => {
    expect(calc.calcEval('2+3*4', 'deg', 0)).toMatchObject({ ok: true, value: 14 });
    expect(calc.calcEval('2(3+4)', 'deg', 0)).toMatchObject({ ok: true, value: 14 });
    expect(calc.calcEval('2π', 'deg', 0).value).toBeCloseTo(2 * Math.PI, 10);
    expect(calc.calcEval('2^3^2', 'deg', 0).value).toBe(512);
    expect(calc.calcEval('-2^2', 'deg', 0).value).toBe(-4);
  });

  it('handles percent, factorial and Ans', () => {
    expect(calc.calcEval('200*10%', 'deg', 0).value).toBe(20);
    expect(calc.calcEval('5!', 'deg', 0).value).toBe(120);
    expect(calc.calcEval('ans+1', 'deg', 41).value).toBe(42);
    expect(calc.calcEval('3.5!', 'deg', 0).ok).toBe(false);
    expect(calc.calcEval('171!', 'deg', 0).ok).toBe(false);
  });

  it('uses degrees or radians for trigonometry and inverse functions', () => {
    expect(calc.calcEval('sin(30)', 'deg', 0).value).toBeCloseTo(0.5, 10);
    expect(calc.calcEval('sin(pi/2)', 'rad', 0).value).toBeCloseTo(1, 10);
    expect(calc.calcEval('asin(0.5)', 'deg', 0).value).toBeCloseTo(30, 10);
    expect(calc.calcEval('atan(1)', 'deg', 0).value).toBeCloseTo(45, 10);
  });

  it('reports domain errors instead of crashing', () => {
    expect(calc.calcEval('1/0', 'deg', 0)).toMatchObject({ ok: false, message: 'Cannot divide by zero' });
    expect(calc.calcEval('sqrt(-1)', 'deg', 0)).toMatchObject({ ok: false, message: 'Not a real number' });
    expect(calc.calcEval('ln(0)', 'deg', 0)).toMatchObject({ ok: false });
    expect(calc.calcEval('tan(90)', 'deg', 0)).toMatchObject({ ok: false, message: 'Undefined' });
    expect(calc.calcEval('asin(2)', 'deg', 0)).toMatchObject({ ok: false });
    expect(calc.calcEval('2+*3', 'deg', 0).ok).toBe(false);
    expect(calc.calcEval('', 'deg', 0).ok).toBe(true);
  });

  it('formats floating point noise and extreme values', () => {
    expect(calc.fmtNum(0.1 + 0.2)).toBe('0.3');
    expect(calc.fmtNum(-0)).toBe('0');
    expect(calc.fmtNum(1 / 3)).toBe('0.333333333333');
    expect(calc.fmtNum(1e13)).toBe('1e13');
    expect(calc.prettyExpr('2*3+sqrt(4)')).toBe('2 × 3 + √(4)');
  });

  it('compiles expressions with x for the graph plotter in radians', () => {
    expect(calc.compile('x^2')(3)).toBe(9);
    expect(calc.compile('sin(x)')(Math.PI / 2)).toBeCloseTo(1, 10);
    expect(Number.isNaN(calc.compile('sqrt(x)')(-4))).toBe(true);
    expect(Number.isNaN(calc.compile('x+*2')(1))).toBe(true);
  });

  it('sanitises angle mode and caps history at 20 entries', () => {
    const history = Array.from({ length: 30 }, (_, i) => ({ expr: `1+${i}`, result: String(1 + i) }));
    const s = calc.sanitise({ angle: 'grad', history: [...history, { expr: '', result: '1' }, { expr: '2', result: '' }, 'bad'] });
    expect(s.angle).toBe('deg');
    expect(s.history).toHaveLength(20);
    expect(s.history[0]).toEqual({ expr: '1+0', result: '1' });
    expect(calc.sanitise({ angle: 'rad' }).angle).toBe('rad');
  });
});

describe('unit converter', () => {
  it('lists all twelve categories with defaults', () => {
    expect(conv.CATEGORY_IDS).toHaveLength(12);
    expect(conv.CATEGORY_IDS).toEqual(expect.arrayContaining(['length', 'mass', 'temperature', 'area', 'volume', 'speed', 'time', 'angle', 'energy', 'power', 'pressure', 'data']));
  });

  it('converts length, speed and temperature correctly', () => {
    expect(conv.convertValue('length', 'm', 'cm', 1)).toBeCloseTo(100, 10);
    expect(conv.convertValue('length', 'km', 'mi', 1.609344)).toBeCloseTo(1, 10);
    expect(conv.convertValue('speed', 'kmh', 'ms', 36)).toBeCloseTo(10, 10);
    expect(conv.convertValue('temperature', 'c', 'f', 0)).toBeCloseTo(32, 10);
    expect(conv.convertValue('temperature', 'c', 'f', 100)).toBeCloseTo(212, 10);
    expect(conv.convertValue('temperature', 'c', 'k', 0)).toBeCloseTo(273.15, 10);
    expect(conv.convertValue('data', 'gb', 'mb', 1)).toBeCloseTo(1000, 10);
  });

  it('round-trips a value through any unit', () => {
    for (const cat of conv.CATEGORY_IDS) {
      const [from, to] = conv.UNITS[cat].def;
      for (const v of [0, 1, -2.5, 123.456]) {
        const there = conv.convertValue(cat, from, to, v);
        const back = conv.convertValue(cat, to, from, there);
        expect(back, `${cat} ${from}->${to} ${v}`).toBeCloseTo(v, 6);
      }
    }
  });

  it('formats numbers without float noise', () => {
    expect(conv.fmtUnit(0.30000000000000004)).toBe('0.3');
    expect(conv.fmtUnit(-0)).toBe('0');
    expect(conv.fmtUnit(Infinity)).toBe('—');
  });

  it('sanitises category and unit choices', () => {
    expect(conv.sanitise({ category: 'nope', from: 'x', to: 'y' })).toEqual({ category: 'length', from: 'm', to: 'cm' });
    expect(conv.sanitise({ category: 'temperature', from: 'c', to: 'bad' })).toEqual({ category: 'temperature', from: 'c', to: 'f' });
  });
});

describe('citation generator', () => {
  const book = { authors: 'Orwell, George', year: '1949', title: 'Nineteen Eighty-Four', container: 'Secker & Warburg', place: 'London' };

  it('formats an APA 7 book with italics and an in-text citation', () => {
    const r = cite.buildCitation('book', 'apa7', book);
    expect(r.ok).toBe(true);
    expect(r.plain).toBe('Orwell, G. (1949). Nineteen Eighty-Four. Secker & Warburg.');
    expect(r.html).toContain('<em>Nineteen Eighty-Four</em>');
    expect(r.inText).toBe('(Orwell, 1949)');
    expect(r.narrative).toBe('Orwell (1949)');
  });

  it('formats Harvard books with place and publisher', () => {
    const r = cite.buildCitation('book', 'harvard', book);
    expect(r.ok).toBe(true);
    expect(r.plain).toBe('Orwell, G. (1949) Nineteen Eighty-Four. London: Secker & Warburg.');
    expect(r.inText).toBe('(Orwell, 1949)');
  });

  it('handles two, three and many authors differently per style', () => {
    const field = { year: '2020', title: 'A study' };
    const two = cite.buildCitation('journal', 'apa7', { ...field, authors: 'Smith, Jane\nJones, Alex', container: 'Journal of Tests', volume: '12', issue: '3', pages: '1-10', url: '10.1000/abc' });
    expect(two.plain).toContain('Smith, J., & Jones, A. (2020).');
    expect(two.plain).toContain('https://doi.org/10.1000/abc');
    expect(two.inText).toBe('(Smith & Jones, 2020)');

    const three = cite.buildCitation('book', 'apa7', { ...field, authors: 'Ash, Bea\nCole, Dan\nEvans, Fay' });
    expect(three.inText).toBe('(Ash et al., 2020)');

    const threeHarv = cite.buildCitation('book', 'harvard', { ...field, authors: 'Ash, Bea\nCole, Dan\nEvans, Fay' });
    expect(threeHarv.inText).toBe('(Ash, Cole and Evans, 2020)');

    const fiveHarv = cite.buildCitation('book', 'harvard', { ...field, authors: 'A, A\nB, B\nC, C\nD, D\nE, E' });
    expect(fiveHarv.inText).toBe('(A et al., 2020)');
  });

  it('handles organisations and no-date websites', () => {
    const org = cite.buildCitation('website', 'apa7', { authors: 'World Health Organization', year: '2024', title: 'Health topics', container: 'WHO', url: 'https://who.int', accessed: '21 December 2026' });
    expect(org.ok).toBe(true);
    expect(org.plain).toContain('World Health Organization. (2024).');
    expect(org.inText).toBe('(World Health Organization, 2024)');

    const noDate = cite.buildCitation('website', 'apa7', { noDate: true, title: 'Climate change', container: 'Example', url: 'www.example.com', accessed: '21 December 2026' });
    expect(noDate.ok).toBe(true);
    expect(noDate.plain).toContain('(n.d.)');
    expect(noDate.plain).toContain('https://www.example.com');
    expect(noDate.inText).toBe('(“Climate change”, n.d.)');
  });

  it('escapes HTML in titles and validates required fields', () => {
    const injected = cite.buildCitation('book', 'apa7', { authors: 'Doe, Jane', year: '2020', title: '<script>alert(1)</script>' });
    expect(injected.html).not.toContain('<script>');
    expect(injected.html).toContain('&lt;script&gt;');
    expect(cite.buildCitation('book', 'apa7', { authors: 'Doe, Jane', year: '2020' })).toMatchObject({ ok: false, message: 'Add a title.' });
    expect(cite.buildCitation('book', 'apa7', { authors: 'Doe, Jane', title: 'T', year: '20' })).toMatchObject({ ok: false });
    expect(cite.buildCitation('book', 'apa7', { title: 'T', year: '2020' })).toMatchObject({ ok: false });
    expect(cite.buildCitation('website', 'apa7', { title: 'T', year: '2020' })).toMatchObject({ ok: false, message: 'Add the URL.' });
  });

  it('sanitises saved citations and caps the list', () => {
    const items = Array.from({ length: 25 }, (_, i) => ({ id: `x${i}`, type: 'book', fields: { title: `Book ${i}`, year: '2000', authors: 'A'.repeat(200) }, savedAt: 5 }));
    items.push({ type: 'video', fields: { title: '', year: '2020' } } as never);
    items.push({ type: 'unknown', fields: { title: 'Bad', year: '2020' } } as never);
    const s = cite.sanitise({ style: 'mla', history: items });
    expect(s.style).toBe('apa7');
    expect(s.history).toHaveLength(20);
    expect(s.history[0].fields.authors.length).toBe(80);
    expect(cite.sanitise({ style: 'harvard' }).style).toBe('harvard');
  });
});

describe('formula sheets', () => {
  it('ships the nine built-in sheets with complete entries', () => {
    expect(formulas.SHEETS).toHaveLength(9);
    const ids = formulas.SHEETS.map((s: AnyRecord) => s.id);
    expect(ids).toEqual(['math10', 'math11', 'science10', 'biology', 'physics', 'chemistry', 'electrical', 'business', 'hpe']);
    for (const sheet of formulas.SHEETS) {
      expect(sheet.formulas.length).toBeGreaterThan(2);
      for (const f of sheet.formulas) {
        expect(f.id && f.name && f.html && f.where && f.copy).toBeTruthy();
        expect(f.html).not.toMatch(/<script|onerror=/i);
      }
    }
  });

  it('keeps only known note keys and caps note length', () => {
    const s = formulas.sanitise({
      notes: { 'math10/pythagoras': 'x'.repeat(400), 'math10/nope': 'bad', 'nope/x': 'bad' },
      sheetNotes: { math10: 'y'.repeat(500), nope: 'bad' },
    });
    expect(Object.keys(s.notes)).toEqual(['math10/pythagoras']);
    expect(s.notes['math10/pythagoras']).toHaveLength(300);
    expect(Object.keys(s.sheetNotes)).toEqual(['math10']);
    expect(s.sheetNotes.math10).toHaveLength(300);
    expect(formulas.sanitise(null)).toEqual({ notes: {}, sheetNotes: {} });
  });
});

describe('circuits', () => {
  it('solves Ohm’s law and power from any two values', () => {
    expect(circuits.solvePair(12, NaN, 4, NaN)).toMatchObject({ ok: true, out: { i: 3, p: 36 } });
    expect(circuits.solvePair(NaN, 2, NaN, 8)).toMatchObject({ ok: true, out: { v: 4, r: 2 } });
    expect(circuits.solvePair(240, NaN, NaN, 60)).toMatchObject({ ok: true, out: { i: 0.25, r: 960 } });
    expect(circuits.solvePair(12, NaN, NaN, 48)).toMatchObject({ ok: true, out: { i: 4, r: 3 } });
    expect(circuits.solvePair(NaN, 3, 4, NaN)).toMatchObject({ ok: true, out: { v: 12, p: 36 } });
    expect(circuits.solvePair(NaN, 2, NaN, NaN)).toMatchObject({ ok: false, reason: 'need-two' });
    expect(circuits.solvePair(-12, NaN, 4, NaN)).toMatchObject({ ok: false, reason: 'negative' });
    expect(circuits.solvePair(12, NaN, 0, NaN)).toMatchObject({ ok: false });
    expect(circuits.solvePair(0, NaN, 0, NaN)).toMatchObject({ ok: false });
  });

  it('does not accept zero current with a power value', () => {
    expect(circuits.solvePair(NaN, 0, NaN, 5)).toMatchObject({ ok: false });
  });

  it('adds resistors in series and parallel', () => {
    const r = circuits.parseResistors('100, 220, 330');
    expect(r).toMatchObject({ ok: true, count: 3, series: 650 });
    expect(r.parallel).toBeCloseTo(1 / (1 / 100 + 1 / 220 + 1 / 330), 8);
    expect(circuits.parseResistors('')).toMatchObject({ ok: false, count: 0 });
    expect(circuits.parseResistors('100, abc')).toMatchObject({ ok: false, count: 2 });
    expect(circuits.parseResistors('100, 0')).toMatchObject({ ok: true, series: 100, parallel: 0 });
    expect(circuits.parseResistors('10 20')).toMatchObject({ ok: true, count: 2, series: 30 });
  });

  it('formats significant figures compactly', () => {
    expect(circuits.fmtSig(0.30000000000000004)).toBe('0.3');
    expect(circuits.fmtSig(123456)).toBe('123500');
    expect(circuits.fmtSig(0)).toBe('0');
    expect(circuits.fmtSig(Infinity)).toBe('—');
  });
});

describe('graph helpers', () => {
  it('chooses readable tick steps and labels', () => {
    expect(graph.niceStep(20, 5)).toBe(5);
    expect(graph.niceStep(10, 5)).toBe(2);
    expect(graph.niceStep(1, 5)).toBe(0.2);
    expect(graph.fmtTick(0, 1)).toBe('0');
    expect(graph.fmtTick(2.5, 0.5)).toBe('2.5');
    expect(graph.fmtTick(0.30000000000000004, 0.1)).toBe('0.3');
  });

  it('builds a padded automatic y range', () => {
    const r = graph.autoRange([0, 1, 2, 3, 4, 100]);
    expect(r).not.toBeNull();
    expect(r[0]).toBeLessThan(0);
    expect(r[1]).toBeGreaterThanOrEqual(98);
    expect(graph.autoRange([])).toBeNull();
    const flat = graph.autoRange([5, 5, 5]);
    expect(flat[0]).toBeLessThan(5);
    expect(flat[1]).toBeGreaterThan(5);
  });

  it('finds x-axis roots, the y-intercept and curve intersections', () => {
    const roots = graph.findCrossings((x: number) => x * x - 4, -10, 10);
    expect(roots).toHaveLength(2);
    expect(roots[0]).toBeCloseTo(-2, 6);
    expect(roots[1]).toBeCloseTo(2, 6);
    const info = graph.findIntersections((x: number) => x * x, (x: number) => 2 * x, -5, 5);
    expect(info.roots).toHaveLength(1);
    expect(info.roots[0].x).toBeCloseTo(0, 6);
    expect(info.yIntercept?.y).toBeCloseTo(0, 6);
    expect(info.crossings).toHaveLength(2);
    expect(info.crossings[0].x).toBeCloseTo(0, 6);
    expect(info.crossings[1].x).toBeCloseTo(2, 6);
    expect(info.crossings[1].y).toBeCloseTo(4, 5);
    const none = graph.findIntersections((x: number) => x * x + 1, (x: number) => x - 1, -2, 2);
    expect(none.roots).toHaveLength(0);
    expect(none.crossings).toHaveLength(0);
  });
});

describe('tools state sanitising', () => {
  it('returns full defaults for bad input', () => {
    const d = TOOLS.sanitiseToolsState(null);
    expect(d.v).toBe(1);
    expect(d.lastTab).toBe('calc');
    expect(d.calc).toEqual({ angle: 'deg', history: [] });
    expect(d.convert).toEqual({ category: 'length', from: 'm', to: 'cm' });
    expect(d.formulas).toEqual({ notes: {}, sheetNotes: {} });
    expect(d.cite).toEqual({ style: 'apa7', history: [] });
    expect(d.timer.mode).toBe('focus');
    expect(d.timer.running).toBe(false);
    expect(d.timer.focusMin).toBe(25);
    expect(TOOLS.sanitiseToolsState('nope')).toEqual(d);
  });

  it('fixes invalid fields and unknown tab ids', () => {
    const s = TOOLS.sanitiseToolsState({
      lastTab: 'hack', calc: { angle: 'rad', history: [] }, convert: { category: 'mass', from: 'kg', to: 'lb' },
      cite: { style: 'harvard', history: [] }, timer: { focusMin: 500, shortMin: 0, longMin: -3, cycle: 9, sessionsToday: -4, running: true, endsAt: 'soon' },
    });
    expect(s.lastTab).toBe('calc');
    expect(s.calc.angle).toBe('rad');
    expect(s.convert).toEqual({ category: 'mass', from: 'kg', to: 'lb' });
    expect(s.cite.style).toBe('harvard');
    expect(s.timer).toMatchObject({ focusMin: 120, shortMin: 1, longMin: 1, cycle: 4, sessionsToday: 0, running: false, endsAt: null });
  });

  it('clamps timer values and drops unsafe prototype keys', () => {
    expect(timer.sanitise({ remainingMs: 99999999 }).remainingMs).toBe(7200000);
    expect(timer.sanitise({ remainingMs: -5 }).remainingMs).toBe(0);
    expect(timer.sanitise({ running: true, endsAt: 1234567890, autoStart: 'yes' })).toMatchObject({ running: true, endsAt: 1234567890, autoStart: false });
    expect(timer.sanitise({ mode: 'nap' }).mode).toBe('focus');
    expect(timer.sanitise({ sessionsDate: 'yesterday', sessionsToday: 2 })).toMatchObject({ sessionsDate: '', sessionsToday: 2 });
    const raw = JSON.parse('{"__proto__":{"polluted":true},"lastTab":"calc","calc":{"__proto__":{"x":1}}}');
    const s = TOOLS.sanitiseToolsState(raw);
    expect(Object.prototype).not.toHaveProperty('polluted');
    expect(Object.keys(s)).not.toContain('__proto__');
    expect(({} as AnyRecord).x).toBeUndefined();
  });
});

describe('saved graphs and timer focus task', () => {
  it('sanitises saved graphs and keeps them out of bad shapes', () => {
    const s = graph.sanitise({ saved: [
      { id: 'g1', name: 'Parabola', expr: ' x^2 ', expr2: '2*x', xmin: -4, xmax: 4, yrange: '-5,5' },
      { name: 'Parabola', expr: 'x^3' },
      { name: 'Empty', expr: '' },
      'nope',
      { name: 'Odd', expr: 'x', xmin: 9, xmax: 1, yrange: 'nope' },
    ] });
    expect(s.saved).toHaveLength(2);
    expect(s.saved[0]).toMatchObject({ name: 'Parabola', expr: 'x^2', expr2: '2*x', xmin: -4, xmax: 4, yrange: '-5,5' });
    expect(s.saved[1]).toMatchObject({ name: 'Odd', xmin: -10, xmax: 10, yrange: 'auto' });
    expect(graph.sanitise(null).saved).toEqual([]);
    expect(TOOLS.sanitiseToolsState({ graph: { saved: s.saved } }).graph.saved).toHaveLength(2);
  });

  it('keeps a valid focus task on the timer state', () => {
    expect(timer.sanitise({ focusTask: { id: ' 42 ', name: ' Essay ' } }).focusTask).toEqual({ id: '42', name: 'Essay' });
    expect(timer.sanitise({ focusTask: { id: '', name: 'Essay' } }).focusTask).toBeNull();
    expect(timer.sanitise({ focusTask: 'x' }).focusTask).toBeNull();
    expect(timer.sanitise({ focusTask: { id: '1', name: 'x'.repeat(300) } }).focusTask.name).toHaveLength(120);
  });
});

describe('focus timer engine', () => {
  function setup(over: AnyRecord = {}) {
    const tools = loadTools();
    const tt = tools.TOOLS_TIMER;
    const state = {
      timer: tt.sanitise({
        focusMin: 1, shortMin: 1, longMin: 2, remainingMs: 60000, sessionsDate: tt.todayKey(), sessionsToday: 0, ...over,
      }),
    };
    const ext: AnyRecord[] = [];
    const api = { state, save: vi.fn(), onExternal: (fn: AnyRecord) => { ext.push(fn); return () => {}; } };
    tt.init(api);
    return { tools, tt, api, ext };
  }
  const advance = (ms: number) => vi.advanceTimersByTime(ms);

  it('counts down from the wall clock and survives pause and resume', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T09:00:00'));
    const { tt, api } = setup();
    tt.start();
    expect(api.state.timer.running).toBe(true);
    expect(tt.remainingMs()).toBe(60000);
    advance(20000);
    expect(tt.remainingMs()).toBe(40000);
    tt.pause();
    expect(api.state.timer).toMatchObject({ running: false, endsAt: null, remainingMs: 40000 });
    advance(120000);
    expect(tt.remainingMs()).toBe(40000);
    tt.start();
    advance(40000);
    expect(api.state.timer.running).toBe(false);
  });

  it('completes focus, counts the session, chimes and moves to a break', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T09:00:00'));
    const { tools, tt, api } = setup();
    tt.start();
    advance(60000);
    const t = api.state.timer;
    expect(t).toMatchObject({ running: false, mode: 'short', cycle: 1, sessionsToday: 1, remainingMs: 60000 });
    expect(tools.sfx.calls).toHaveLength(1);
    expect(tt.status).toContain('short break');
    tt.start();
    advance(60000);
    expect(api.state.timer).toMatchObject({ running: false, mode: 'focus', cycle: 1, sessionsToday: 1, remainingMs: 60000 });
    expect(tools.sfx.calls).toHaveLength(2);
  });

  it('gives a long break after four focus sessions', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T09:00:00'));
    const { tt, api } = setup({ cycle: 3 });
    tt.start();
    advance(60000);
    expect(api.state.timer).toMatchObject({ mode: 'long', cycle: 0, sessionsToday: 1, remainingMs: 120000 });
  });

  it('auto-starts the next session when the setting is on', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T09:00:00'));
    const { tt, api } = setup({ autoStart: true });
    tt.start();
    advance(60000);
    expect(api.state.timer).toMatchObject({ running: true, mode: 'short', sessionsToday: 1 });
    expect(api.state.timer.endsAt).toBe(Date.now() + 60000);
    advance(60000);
    expect(api.state.timer).toMatchObject({ running: true, mode: 'focus', sessionsToday: 1 });
  });

  it('skips between modes without changing the count', () => {
    const { tt, api } = setup({ cycle: 0 });
    tt.skip();
    expect(api.state.timer).toMatchObject({ mode: 'short', running: false, sessionsToday: 0 });
    tt.skip();
    expect(api.state.timer.mode).toBe('focus');
    api.state.timer.cycle = 3;
    tt.skip();
    expect(api.state.timer.mode).toBe('long');
  });

  it('applies presets and clamps custom times', () => {
    const { tt, api } = setup();
    tt.setPreset(50, 10, 20);
    expect(api.state.timer).toMatchObject({ focusMin: 50, shortMin: 10, longMin: 20, remainingMs: 50 * 60000, running: false });
    tt.setCustom(999, 0, 'abc');
    expect(api.state.timer).toMatchObject({ focusMin: 120, shortMin: 1, longMin: 15 });
  });

  it('finishes an expired session on reload without a chime or auto-start', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T09:00:00'));
    const { tools, tt, api } = setup({ running: true, endsAt: Date.now() - 5000, remainingMs: 5000, autoStart: true });
    expect(api.state.timer).toMatchObject({ running: false, mode: 'short', sessionsToday: 1 });
    expect(tools.sfx.calls).toHaveLength(0);
    expect(tt.status).toContain('short break');
  });

  it('starts a stored running session with the time that is left', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T09:00:00'));
    const { tt, api } = setup({ running: true, endsAt: Date.now() + 30000, remainingMs: 30000 });
    expect(tt.remainingMs()).toBe(30000);
    expect(tt.status).toBe('Focusing. Stay with it.');
    advance(30000);
    expect(api.state.timer).toMatchObject({ mode: 'short', sessionsToday: 1 });
  });

  it('resets the daily count when a new day starts', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-22T08:00:00'));
    const { api } = setup({ sessionsDate: '2026-12-21', sessionsToday: 4 });
    expect(api.state.timer).toMatchObject({ sessionsDate: '2026-12-22', sessionsToday: 0 });
  });
});

describe('backup includes tools safely', () => {
  function loadBackup(toolsSanitiser: (_d: AnyRecord) => AnyRecord) {
    const source = readSource('content/backup.js');
    const calls: AnyRecord[] = [];
    const store: AnyRecord = {};
    return new Function('__toolsSanitiser', 'calls', 'store', `
      const BG_OK = /^data:image\\/(png|jpeg|webp|gif);base64,/;
      const sanitiseSettings = s => ({ ...s, cleaned: true });
      const sanitiseLayout = l => l;
      const sanitiseCustomEvents = e => e;
      const browser = { runtime: { getManifest: () => ({ version: '9.9.9' }) }, storage: { local: {
        get: async keys => { calls.push({ keys }); return store; },
      } } };
      const flushTaskPlan = async () => {};
      const TOOLS = { flush: async () => { calls.push({ flush: true }); }, sanitiseToolsState: d => __toolsSanitiser(d) };
      ${source}
      return { buildBackup, checkBackup, BACKUP_KEYS, calls };
    `)(toolsSanitiser, calls, store) as AnyRecord;
  }
  const realSanitiser = (d: AnyRecord) => TOOLS.sanitiseToolsState(d);

  it('lists tools in the backup keys and flushes before export', async () => {
    const b = loadBackup(realSanitiser);
    expect(b.BACKUP_KEYS).toContain('tools');
    await b.buildBackup();
    expect(b.calls.some((c: AnyRecord) => c.flush)).toBe(true);
    const getCall = b.calls.find((c: AnyRecord) => c.keys);
    expect(getCall.keys).toContain('tools');
    expect(getCall.keys).not.toContain('bgImage');
  });

  it('imports old backups without tools and sanitises new ones', () => {
    const clean = loadBackup(realSanitiser);
    const old = clean.checkBackup({ app: 'complus', data: { prefs: { view: 'tools' } } });
    expect(old).toEqual({ prefs: { view: 'tools' } });
    const withTools = clean.checkBackup({ app: 'complus', data: { tools: { lastTab: 'timer', timer: { focusMin: 900 }, calc: { history: [] } } } });
    expect(withTools.tools.lastTab).toBe('timer');
    expect(withTools.tools.timer.focusMin).toBe(120);
    expect(withTools.tools.calc.angle).toBe('deg');
    expect(() => clean.checkBackup({ app: 'other', data: {} })).toThrow();
  });

  it('keeps an animated GIF background in backups', () => {
    const clean = loadBackup(realSanitiser);
    const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
    expect(clean.checkBackup({ app: 'complus', data: { bgImage: gif } }).bgImage).toBe(gif);
  });

  it('drops tools data larger than the 200,000 character cap', () => {
    const clean = loadBackup(() => ({ huge: 'x'.repeat(200001) }));
    const r = clean.checkBackup({ app: 'complus', data: { prefs: { view: 'home' }, tools: { big: true } } });
    expect(r.tools).toBeUndefined();
    expect(r.prefs).toEqual({ view: 'home' });
  });
});
