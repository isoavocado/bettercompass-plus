import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const root = process.cwd();
type AnyRecord = Record<string, any>;

let api: AnyRecord;
const savedWrites: AnyRecord[] = [];
const store: AnyRecord = {};

function readSource(file: string): string {
  return fs.readFileSync(path.join(root, file), 'utf8');
}

async function getFromStore(keys: unknown): Promise<AnyRecord> {
  if (keys == null) return structuredClone(store);
  const list = Array.isArray(keys) ? keys : [keys];
  const out: AnyRecord = {};
  for (const key of list) if (typeof key === 'string' && key in store) out[key] = structuredClone(store[key]);
  return out;
}

beforeAll(() => {
  (window as unknown as AnyRecord).browser = {
    storage: {
      local: {
        get: getFromStore,
        set: async (values: AnyRecord) => {
          const copy = structuredClone(values);
          savedWrites.push(copy);
          Object.assign(store, copy);
        },
        remove: async (keys: string | string[]) => {
          for (const key of Array.isArray(keys) ? keys : [keys]) delete store[key];
        },
      },
    },
  };
  const source = ['content/terms.js', 'content/brief.js'].map(readSource).join('\n;\n');
  const loader = new Function(`
    const browser = window.browser;
    const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
    const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const dayKey = d => {
      const p = n => String(n).padStart(2, '0');
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    };
    const asList = v => Array.isArray(v) ? v : Array.isArray(v && v.data) ? v.data : (v && typeof v === 'object' ? Object.values(v) : []);
    const WIDGETS = {};
    ${source}
    return {
      WIDGETS, BRIEF_HOT_C, BRIEF_COLD_C, BRIEF_WIND_KMH,
      briefWeatherNote, briefDayProgress, briefDayItem, briefTaskNote,
      briefHolidayNote, briefAbsenceNote, briefGreeting, briefBuild,
    };
  `);
  api = loader() as AnyRecord;
});

const D = (y: number, m: number, d: number, h = 9, mi = 0) => new Date(y, m - 1, d, h, mi, 0, 0);
// Same options as briefShortDate, so the check does not depend on the machine locale.
const shortDate = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

function weather(v: AnyRecord = {}) {
  const temp = v.temp ?? 20;
  const feels = v.feels ?? temp;
  const hi = v.hi ?? (v.units === 'f' ? 72 : 22);
  const lo = v.lo ?? (v.units === 'f' ? 50 : 12);
  return {
    current: {
      temperature_2m: temp, apparent_temperature: feels,
      weather_code: v.code ?? 1, wind_speed_10m: v.wind ?? 5,
      relative_humidity_2m: 50, is_day: 1,
      ...(v.current || {}),
    },
    current_units: { wind_speed_10m: v.windUnit ?? (v.units === 'f' ? 'mph' : 'km/h') },
    daily: {
      weather_code: v.dailyCode ?? [v.code ?? 1],
      temperature_2m_max: [hi],
      temperature_2m_min: [lo],
      precipitation_probability_max: [v.rain ?? 0],
    },
  };
}

function task(over: AnyRecord = {}) {
  return { id: over.id ?? 1, name: 'Essay draft', subject: 'English', due: D(2026, 12, 22), submitted: false, hidden: false, dismissed: false, ...over };
}

function halfDay(over: AnyRecord = {}) {
  const ok = { tone: 'ok', desc: 'Present at school', status: 1 };
  return {
    date: D(2026, 12, 18, 0), am: ok, pm: ok,
    counted: false, whole: false, partial: false, ...over,
  };
}

describe('brief weather notes', () => {
  it('uses 26 degrees for hot and 16 for cold, and handles feels-like and the daily high', () => {
    expect(api.briefWeatherNote(weather({ temp: 26 }), 'c')?.tone).toBe('hot');
    expect(api.briefWeatherNote(weather({ temp: 25.9 }), 'c')).toBeNull();
    expect(api.briefWeatherNote(weather({ temp: 20, feels: 27 }), 'c')?.tone).toBe('hot');
    expect(api.briefWeatherNote(weather({ temp: 15, hi: 30 }), 'c')?.tone).toBe('hot');
    expect(api.briefWeatherNote(weather({ temp: 15.9 }), 'c')?.tone).toBe('cold');
    expect(api.briefWeatherNote(weather({ temp: 16 }), 'c')).toBeNull();
    expect(api.briefWeatherNote(weather({ temp: 18, hi: 15 }), 'c')?.tone).toBe('cold');
  });

  it('reports rain, storms, snow and wind in that order', () => {
    expect(api.briefWeatherNote(weather({ code: 61 }), 'c')).toMatchObject({ tone: 'rain', title: 'Rainy day' });
    expect(api.briefWeatherNote(weather({ code: 3, rain: 50 }), 'c')).toMatchObject({ tone: 'rain', title: 'Rainy day' });
    expect(api.briefWeatherNote(weather({ code: 3, rain: 49 }), 'c')).toBeNull();
    expect(api.briefWeatherNote(weather({ code: 1, dailyCode: [95] }), 'c')).toMatchObject({ tone: 'storm', title: 'Stormy day' });
    expect(api.briefWeatherNote(weather({ code: 71 }), 'c')).toMatchObject({ tone: 'cold', title: 'Snowy day' });
    expect(api.briefWeatherNote(weather({ wind: 30 }), 'c')).toMatchObject({ tone: 'wind', title: 'Windy day' });
    expect(api.briefWeatherNote(weather({ wind: 29 }), 'c')).toBeNull();
    expect(api.briefWeatherNote(weather({ code: 61, wind: 40 }), 'c')?.tone).toBe('rain');
    expect(api.briefWeatherNote(weather({ code: 95, temp: 35 }), 'c')?.tone).toBe('storm');
  });

  it('converts limits for Fahrenheit and mph', () => {
    expect(api.briefWeatherNote(weather({ units: 'f', temp: 79, hi: 80 }), 'f')).toMatchObject({ tone: 'hot' });
    expect(api.briefWeatherNote(weather({ units: 'f', temp: 78, hi: 78 }), 'f')).toBeNull();
    expect(api.briefWeatherNote(weather({ units: 'f', temp: 60 }), 'f')).toMatchObject({ tone: 'cold' });
    expect(api.briefWeatherNote(weather({ units: 'f', temp: 61 }), 'f')).toBeNull();
    const windy = api.briefWeatherNote(weather({ units: 'f', temp: 70, wind: 19 }), 'f');
    expect(windy).toMatchObject({ tone: 'wind' });
    expect(windy?.text).toContain('19 mph');
    expect(api.briefWeatherNote(weather({ units: 'f', temp: 70, wind: 18 }), 'f')).toBeNull();
  });

  it('returns nothing when weather data is missing', () => {
    expect(api.briefWeatherNote(null)).toBeNull();
    expect(api.briefWeatherNote({})).toBeNull();
  });
});

describe('brief school day progress', () => {
  const now = D(2026, 12, 21, 0);
  const lessons = [
    { start: D(2026, 12, 21, 9), finish: D(2026, 12, 21, 10) },
    { start: D(2026, 12, 21, 11), finish: D(2026, 12, 21, 13) },
  ];

  it('is 0 before school, counts through to home time, and stays 100 after it', () => {
    const before = api.briefDayProgress(lessons, D(2026, 12, 21, 8, 30));
    expect(before).toMatchObject({ pct: 0, before: true, atHome: false });
    expect(api.briefDayProgress(lessons, D(2026, 12, 21, 9))).toMatchObject({ pct: 0, before: false, atHome: false });
    expect(api.briefDayProgress(lessons, D(2026, 12, 21, 10))).toMatchObject({ pct: 25, atHome: false });
    expect(api.briefDayProgress(lessons, D(2026, 12, 21, 12))).toMatchObject({ pct: 75, atHome: false });
    expect(api.briefDayProgress(lessons, D(2026, 12, 21, 13))).toMatchObject({ pct: 100, atHome: true });
    expect(api.briefDayProgress(lessons, D(2026, 12, 21, 15))).toMatchObject({ pct: 100, atHome: true });
    const item = api.briefDayItem(api.briefDayProgress(lessons, D(2026, 12, 21, 13)));
    expect(item.title).toBe('100% through the school day');
    expect(item.text).toContain('Home time');
    expect(item.pct).toBe(100);
  });

  it('ignores cancelled lessons and weekend or empty days', () => {
    expect(api.briefDayProgress(lessons.map(l => ({ ...l, cancelled: true })), D(2026, 12, 21, 10))).toBeNull();
    expect(api.briefDayProgress([], D(2026, 12, 21, 10))).toBeNull();
    expect(api.briefDayProgress(lessons, D(2026, 12, 19, 10))).toBeNull();
    expect(api.briefDayProgress(lessons, D(2026, 12, 22, 10))).toBeNull();
  });

  it('only counts today for now', () => {
    expect(api.briefDayProgress(lessons, now)).not.toBeNull();
  });
});

describe('brief task notes', () => {
  const now = D(2026, 12, 21, 9);

  it('lists overdue and upcoming tasks within the windows', () => {
    const tasks = [
      task({ id: 1, name: 'Overdue sheet', due: D(2026, 12, 20, 9) }),
      task({ id: 2, name: 'Tomorrow essay', due: D(2026, 12, 22, 9) }),
      task({ id: 3, name: 'Later test', due: D(2026, 12, 24, 9) }),
      task({ id: 4, name: 'Too far', due: D(2026, 12, 25, 9) }),
    ];
    const note = api.briefTaskNote(tasks, now);
    expect(note.title).toBe('3 tasks need attention');
    expect(note.lines).toHaveLength(3);
    expect(note.lines[0]).toContain('Overdue sheet');
    expect(note.lines[0]).toContain('overdue by 1 day');
    expect(note.lines[1]).toContain('Tomorrow essay');
    expect(note.lines[2]).toContain('+ 1 more');
  });

  it('filters submitted, hidden, dismissed and old tasks', () => {
    const tasks = [
      task({ id: 1, submitted: true }),
      task({ id: 2, hidden: true }),
      task({ id: 3, dismissed: true }),
      task({ id: 4, due: D(2026, 12, 13, 9) }),
      task({ id: 5, name: 'Recent overdue', due: D(2026, 12, 14, 9) }),
    ];
    const note = api.briefTaskNote(tasks, now);
    expect(note.title).toBe('1 overdue task');
    expect(note.lines[0]).toContain('Recent overdue');
    expect(api.briefTaskNote(tasks.slice(0, 4), now)).toBeNull();
  });

  it('uses due soon when nothing is overdue', () => {
    const note = api.briefTaskNote([task({ id: 1, due: D(2026, 12, 22, 9) })], now);
    expect(note.title).toBe('1 task due soon');
    expect(note.lines[0]).toContain('due tomorrow');
  });

  it('counts a repeated task once', () => {
    const due = D(2026, 12, 22, 9);
    const note = api.briefTaskNote([task({ id: 7, due }), task({ id: 7, due })], now);
    expect(note.title).toBe('1 task due soon');
    expect(note.lines).toHaveLength(1);
  });
});

describe('brief holiday countdown', () => {
  const term1 = { name: 'Term 1', num: 1, start: D(2026, 1, 28, 0), finish: D(2026, 4, 3, 0) };
  const term2 = { name: 'Term 2', num: 2, start: D(2026, 4, 20, 0), finish: D(2026, 7, 3, 0) };
  const terms = [term1, term2];

  it('shows only when the next break is close', () => {
    const close = api.briefHolidayNote(terms, D(2026, 3, 25), 14);
    expect(close).toMatchObject({ id: 'holidays', tone: 'holiday' });
    expect(close.title).toContain('days until the autumn break');
    expect(close.text).toContain('school day');
    expect(api.briefHolidayNote(terms, D(2026, 3, 10), 14)).toBeNull();
    expect(api.briefHolidayNote(terms, D(2026, 3, 25), 7)).toBeNull();
  });

  it('shows the next term during holidays, and when dates are not published yet', () => {
    const away = api.briefHolidayNote(terms, D(2026, 4, 10), 14);
    expect(away.title).toBe('School holidays');
    expect(away.text).toContain('Term 2 starts in 10 days');
    const end = api.briefHolidayNote(terms, D(2026, 7, 4), 14);
    expect(end.title).toBe('School holidays');
    expect(end.text).toContain('not published');
  });

  it('returns nothing without term dates', () => {
    expect(api.briefHolidayNote([], D(2026, 4, 10), 14)).toBeNull();
  });
});

describe('brief recent absence notes', () => {
  const now = D(2026, 12, 21, 9);
  const absent = { tone: 'bad', desc: 'Absent (unapproved)', status: 4 };

  it('shows the latest absence inside the lookback window', () => {
    const rows = [
      halfDay({ date: D(2026, 12, 18, 0), pm: absent, counted: true, partial: true }),
      halfDay({ date: D(2026, 12, 14, 0), am: absent }),              // exactly 7 days ago
      halfDay({ date: D(2026, 12, 13, 0), am: absent }),              // 8 days ago: outside
      halfDay({ date: D(2026, 12, 22, 0), am: absent }),              // future
    ];
    const note = api.briefAbsenceNote(rows, now, 7);
    expect(note.title).toBe('Recent absences');
    expect(note.text).toContain(shortDate(D(2026, 12, 18, 0)));
    expect(note.text).toContain('(PM)');
    expect(note.text).toContain('2 days have an absence mark');
    expect(api.briefAbsenceNote(rows, now, 2)).toBeNull();
  });

  it('describes a whole day once and ignores unmarked halves', () => {
    const row = halfDay({ date: D(2026, 12, 21, 0), am: absent, pm: absent, counted: true, whole: true });
    const note = api.briefAbsenceNote([row], now, 7);
    expect(note.title).toBe('Recent absence');
    expect(note.text).toContain('today (all day)');
    expect(api.briefAbsenceNote([halfDay({ date: D(2026, 12, 21, 0), am: { tone: 'none', desc: 'Not marked' } })], now, 7)).toBeNull();
  });

  it('counts an approved absence when it is still described as absent', () => {
    const approved = { tone: 'off', desc: 'Absent (approved)', status: 4 };
    const note = api.briefAbsenceNote([halfDay({ date: D(2026, 12, 17, 0), am: approved })], now, 7);
    expect(note.text).toContain(`${shortDate(D(2026, 12, 17, 0))} (AM)`);
  });
});

describe('brief greeting and build', () => {
  const now = D(2026, 12, 21, 9);

  it('greets by time of day and uses the first name when given', () => {
    expect(api.briefGreeting(D(2026, 12, 21, 8), 'Sam Taylor').title).toBe('Good morning, Sam');
    expect(api.briefGreeting(D(2026, 12, 21, 12), '').title).toBe('Good afternoon');
    expect(api.briefGreeting(D(2026, 12, 21, 17), 'Sam').title).toBe('Good evening, Sam');
  });

  it('orders the notes and respects section switches', () => {
    const term = { name: 'Term 3', num: 3, start: D(2026, 7, 13, 0), finish: D(2026, 12, 20, 0) };
    const input = {
      now, name: 'Sam',
      lessons: [{ start: D(2026, 12, 21, 9), finish: D(2026, 12, 21, 13) }],
      weather: weather({ temp: 30 }),
      tasks: [task({ due: D(2026, 12, 22) })],
      terms: [term],
      halfDays: [halfDay({ date: D(2026, 12, 18, 0), pm: { tone: 'bad', desc: 'Absent' } })],
    };
    const all = api.briefBuild(input);
    expect(all.greeting.title).toBe('Good morning, Sam');
    expect(all.items.map((i: AnyRecord) => i.id)).toEqual(['day', 'weather', 'tasks', 'holidays', 'absence']);
    const dayOnly = api.briefBuild({ ...input, cfg: { showWeather: false, showTasks: false, showHolidays: false, showAbsence: false } });
    expect(dayOnly.items.map((i: AnyRecord) => i.id)).toEqual(['day']);
  });

  it('shows a calm line only when loading is finished and nothing else applies', () => {
    const loading = api.briefBuild({ now, loading: true });
    expect(loading.items).toEqual([]);
    const calm = api.briefBuild({ now });
    expect(calm.items).toHaveLength(1);
    expect(calm.items[0]).toMatchObject({ id: 'calm', tone: 'ok', title: 'Nothing urgent today' });
  });

  it('registers the widget in the add-widget list with its defaults and fields', () => {
    const def = api.WIDGETS.brief;
    expect(def.label).toBe('Your brief');
    expect(def.defaults).toMatchObject({ place: 'Melbourne', units: 'c', showDay: true, showWeather: true, showTasks: true, showHolidays: true, showAbsence: true, holidayDays: 14, absenceDays: 7 });
    expect(def.fields.map((f: AnyRecord) => f.key)).toEqual(expect.arrayContaining(['place', 'units', 'showWeather', 'showDay', 'showTasks', 'showHolidays', 'showAbsence', 'holidayDays', 'absenceDays']));
  });
});
