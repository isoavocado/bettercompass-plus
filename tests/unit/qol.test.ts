import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
type AnyRecord = Record<string, any>;
const readSource = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');

function loadSearch(): AnyRecord {
  const source = readSource('content/search.js');
  return new Function(`
    const normKey = s => String(s ?? '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase();
    const settings = { search: { titles: true, details: true, commands: true, sourcesOff: [], pagesOff: [] } };
    ${source}
    return { searchParseQuery, searchChipText, searchRemoveChipText, searchEntryPassesChips, searchDueMatches };
  `)() as AnyRecord;
}

function loadCustomEvents(): AnyRecord {
  const source = readSource('content/custom-events.js');
  return new Function(`
    const dayKey = d => {
      const p = n => String(n).padStart(2, '0');
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    };
    const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
    const asList = v => Array.isArray(v) ? v : Array.isArray(v && v.data) ? v.data : (v && typeof v === 'object' ? Object.values(v) : []);
    ${source}
    return {
      CUSTOM_EVENTS_MAX, sanitiseCustomEvents, customEventOccursOn, customEventRawFor,
      customEventOccurrences, withCustomEvents, customEventAddMinutes,
    };
  `)() as AnyRecord;
}

function loadIcs(): AnyRecord {
  const source = readSource('content/ics.js');
  return new Function(`
    const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
    const htmlToText = h => String(h ?? '').replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' ').trim();
    const isDismissed = t => !!t.dismissed;
    ${source}
    return { icsEscape, icsFold, icsUtc, icsDateOnly, icsEventBlock, icsBuild, icsTaskItems };
  `)() as AnyRecord;
}

const search = loadSearch();
const ce = loadCustomEvents();
const ics = loadIcs();

const D = (y: number, m: number, d: number, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi, 0, 0);

describe('search chips', () => {
  it('parses chips and keeps the rest as free words', () => {
    const p = search.searchParseQuery('type:task due:today maths');
    expect(p.tokens).toEqual(['maths']);
    expect(p.chips.map((c: AnyRecord) => [c.kind, c.value])).toEqual([['type', 'tasks'], ['due', 'today']]);
    expect(p.free).toBe('maths');
  });

  it('accepts aliases, replaces repeated chips and leaves unknown pairs as words', () => {
    const aliases = search.searchParseQuery('source:event subject:Mathematics');
    expect(aliases.chips.map((c: AnyRecord) => [c.kind, c.value, c.display])).toEqual([['type', 'events', undefined], ['class', 'mathematics', 'Mathematics']]);
    const replaced = search.searchParseQuery('due:today due:overdue');
    expect(replaced.chips).toHaveLength(1);
    expect(replaced.chips[0].value).toBe('overdue');
    const unknown = search.searchParseQuery('type:unknown due:soon class: room:12');
    expect(unknown.chips).toEqual([]);
    expect(unknown.tokens).toEqual(['type:unknown', 'due:soon', 'class:', 'room:12']);
  });

  it('labels chips and removes them from the query text', () => {
    const type = search.searchParseQuery('type:tasks');
    expect(search.searchChipText(type.chips[0])).toBe('Type: Learning tasks');
    const due = search.searchParseQuery('due:today');
    expect(search.searchChipText(due.chips[0])).toBe('Due: Today');
    const cls = search.searchParseQuery('class:maths');
    expect(search.searchChipText(cls.chips[0])).toBe('Class: maths');
    expect(search.searchRemoveChipText('maths due:today sheet', due.chips[0])).toBe('maths sheet');
  });

  it('filters entries by type, due date and class', () => {
    const now = new Date();
    const today = D(now.getFullYear(), now.getMonth() + 1, now.getDate(), 23, 59);
    today.setSeconds(59, 999);
    const yesterday = new Date(Date.now() - 26 * 3600 * 1000);
    const entry = (over: AnyRecord = {}) => ({
      _source: 'tasks', _keys: { title: 'maths sheet', meta: '8a mathematics', keywords: 'task maths', detail: '' }, ...over,
    });
    const dueChip = search.searchParseQuery('due:today').chips;
    expect(search.searchEntryPassesChips(entry({ _due: today.getTime() }), dueChip)).toBe(true);
    expect(search.searchEntryPassesChips(entry({ _due: yesterday.getTime() }), dueChip)).toBe(false);
    expect(search.searchEntryPassesChips(entry({ _due: today.getTime(), _submitted: true }), dueChip)).toBe(false);
    expect(search.searchEntryPassesChips(entry({ _due: today.getTime(), _source: 'events' }), dueChip)).toBe(false);

    const overdue = search.searchParseQuery('due:overdue').chips;
    expect(search.searchEntryPassesChips(entry({ _due: yesterday.getTime() }), overdue)).toBe(true);
    expect(search.searchEntryPassesChips(entry({ _due: today.getTime() }), overdue)).toBe(false);

    const week = search.searchParseQuery('due:week').chips;
    expect(search.searchEntryPassesChips(entry({ _due: new Date(Date.now() + 2 * 864e5).getTime() }), week)).toBe(true);
    const typeTask = search.searchParseQuery('type:task').chips;
    expect(search.searchEntryPassesChips(entry(), typeTask)).toBe(true);
    expect(search.searchEntryPassesChips(entry({ _source: 'news' }), typeTask)).toBe(false);

    const maths = search.searchParseQuery('class:maths').chips;
    expect(search.searchEntryPassesChips(entry(), maths)).toBe(true);
    expect(search.searchEntryPassesChips(entry({ _keys: { title: 'history essay', meta: '', keywords: '', detail: '' } }), maths)).toBe(false);
  });
});

describe('custom events', () => {
  const base = (over: AnyRecord = {}) => ({
    id: 'ev1', title: 'Soccer practice', date: '2026-12-21', allDay: true, start: '', end: '', place: '', note: '', repeat: 'none', until: '', ...over,
  });

  it('cleans saved events and fills safe defaults', () => {
    const raw = [
      null,
      { title: '', date: '2026-12-21' },
      { title: 'Bad date', date: '2026-02-31' },
      { title: '  Dentist  ', date: '2026-12-22', repeat: 'sometimes', until: '2026-12-01' },
      { title: 'Swim', date: '2026-12-23', allDay: false, start: '15:00', end: '14:00', repeat: 'weekly', until: '2026-12-23' },
      { id: 'ev1', title: 'A', date: '2026-12-24' },
      { id: 'ev1', title: 'B', date: '2026-12-25' },
    ];
    const out = ce.sanitiseCustomEvents(raw);
    expect(out.map((e: AnyRecord) => e.title)).toEqual(['Dentist', 'Swim', 'A', 'B']);
    expect(out[0]).toMatchObject({ start: '09:00', end: '10:00', allDay: false, repeat: 'none', until: '' });
    expect(out[1]).toMatchObject({ start: '15:00', end: '16:00', repeat: 'weekly', until: '2026-12-23' });
    expect(new Set(out.map((e: AnyRecord) => e.id)).size).toBe(4);
    expect(ce.sanitiseCustomEvents('nope')).toEqual([]);
    expect(ce.customEventAddMinutes('23:30', 60)).toBe('23:59');
    const many = Array.from({ length: ce.CUSTOM_EVENTS_MAX + 5 }, (_, i) => ({ title: `E${i}`, date: '2026-12-21' }));
    expect(ce.sanitiseCustomEvents(many)).toHaveLength(ce.CUSTOM_EVENTS_MAX);
  });

  it('works out repeat days for each rule and the until date', () => {
    expect(ce.customEventOccursOn(base(), D(2026, 12, 21))).toBe(true);
    expect(ce.customEventOccursOn(base(), D(2026, 12, 22))).toBe(false);
    expect(ce.customEventOccursOn(base(), D(2026, 12, 20))).toBe(false);

    const weekly = base({ repeat: 'weekly', until: '2026-12-28' });
    expect(ce.customEventOccursOn(weekly, D(2026, 12, 28))).toBe(true);
    expect(ce.customEventOccursOn(weekly, D(2026, 12, 22))).toBe(false);
    expect(ce.customEventOccursOn(weekly, D(2027, 1, 4))).toBe(false);

    const fortnightly = base({ repeat: 'fortnightly', date: '2026-12-21' });
    expect(ce.customEventOccursOn(fortnightly, D(2026, 12, 28))).toBe(false);
    expect(ce.customEventOccursOn(fortnightly, D(2027, 1, 4))).toBe(true);

    const daily = base({ repeat: 'daily' });
    expect(ce.customEventOccursOn(daily, D(2026, 12, 23))).toBe(true);

    // Friday start: weekdays repeat skips Saturday and Sunday.
    const weekdays = base({ repeat: 'weekdays', date: '2026-12-18' });
    expect(ce.customEventOccursOn(weekdays, D(2026, 12, 18))).toBe(true);
    expect(ce.customEventOccursOn(weekdays, D(2026, 12, 19))).toBe(false);
    expect(ce.customEventOccursOn(weekdays, D(2026, 12, 20))).toBe(false);
    expect(ce.customEventOccursOn(weekdays, D(2026, 12, 21))).toBe(true);

    const monthly = base({ repeat: 'monthly', date: '2026-12-15' });
    expect(ce.customEventOccursOn(monthly, D(2027, 1, 15))).toBe(true);
    expect(ce.customEventOccursOn(monthly, D(2027, 1, 16))).toBe(false);
    expect(ce.customEventOccursOn(monthly, D(2026, 12, 15))).toBe(true);
  });

  it('builds calendar occurrences and merges them with Compass events', () => {
    const daily = ce.sanitiseCustomEvents([{ title: 'Soccer practice', date: '2026-12-21', allDay: true, repeat: 'daily', until: '2026-12-23', place: 'Oval' }]);
    const list = ce.customEventOccurrences(D(2026, 12, 20), D(2026, 12, 25), daily);
    expect(list).toHaveLength(3);
    expect(list.map((x: AnyRecord) => x.instanceId)).toEqual(['custom-ev', 'custom-ev', 'custom-ev'].map((_, i) => `custom-${daily[0].id}-2026-12-2${i + 1}`));
    expect(list[0]).toMatchObject({ customId: daily[0].id, allDay: true, subjectLongName: 'Soccer practice', locations: [{ locationName: 'Oval' }] });

    const compass: AnyRecord = [{ instanceId: 'school-1' }];
    compass.staleAt = '2026-12-21T08:00:00Z';
    const merged = ce.withCustomEvents(compass, D(2026, 12, 21), D(2026, 12, 21), daily);
    expect(merged).toHaveLength(2);
    expect(merged.staleAt).toBe('2026-12-21T08:00:00Z');
    expect(Object.keys(merged)).not.toContain('staleAt');
  });
});

describe('calendar export (.ics)', () => {
  it('escapes text and folds long lines by octets', () => {
    expect(ics.icsEscape('Maths, room; A\\B\nnext')).toBe('Maths\\, room\\; A\\\\B\\nnext');
    const folded = ics.icsFold('a'.repeat(100));
    const parts = folded.split('\r\n ');
    expect(parts.map((p: string) => p.length)).toEqual([75, 25]);
    expect(parts.join('')).toBe('a'.repeat(100));

    const emoji = '😀'.repeat(30);
    const emojiFolded = ics.icsFold(emoji);
    const enc = new TextEncoder();
    for (const line of emojiFolded.split('\r\n')) expect(enc.encode(line).length).toBeLessThanOrEqual(75);
    expect(emojiFolded.replace(/\r\n /g, '')).toBe(emoji);
  });

  it('builds a valid calendar with timed, all-day and skipped events', () => {
    const stamp = new Date(Date.UTC(2026, 11, 21, 9, 0, 0));
    const text = ics.icsBuild({
      stamp,
      items: [
        { uid: 'lesson-1@bettercompass.plus', title: 'Science, room 2', start: new Date(Date.UTC(2026, 11, 21, 9, 0, 0)), finish: new Date(Date.UTC(2026, 11, 21, 10, 0, 0)), location: 'Science Lab 2', description: 'SCI8C · Room 12' },
        { uid: 'event-1@bettercompass.plus', title: 'Soccer practice', start: D(2026, 12, 21), allDay: true },
        { uid: 'bad', title: 'No date', start: new Date(NaN) },
        { uid: 'short', title: 'Default end', start: new Date(Date.UTC(2026, 11, 22, 1, 0, 0)) },
      ],
    });
    expect(text.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(text).toContain('UID:lesson-1@bettercompass.plus');
    expect(text).toContain('DTSTAMP:20261221T090000Z');
    expect(text).toContain('DTSTART:20261221T090000Z');
    expect(text).toContain('DTEND:20261221T100000Z');
    expect(text).toContain('SUMMARY:Science\\, room 2');
    expect(text).toContain('LOCATION:Science Lab 2');
    expect(text).toContain('DESCRIPTION:SCI8C · Room 12');
    expect(text).toContain('DTSTART;VALUE=DATE:20261221');
    expect(text).toContain('DTEND;VALUE=DATE:20261222');
    expect(text).toContain('UID:short');
    expect(text).toContain('DTSTART:20261222T010000Z');
    expect(text).toContain('DTEND:20261222T020000Z');
    expect(text).not.toContain('No date');
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(text.match(/END:VEVENT/g)).toHaveLength(3);

    const long = ics.icsBuild({ stamp, items: [{ uid: 'u', title: 'Very long event title '.repeat(6), start: new Date(Date.UTC(2026, 11, 21, 9, 0, 0)) }] });
    expect(long).toContain('\r\n ');
    expect(long.replace(/\r\n /g, '')).toContain(`SUMMARY:${'Very long event title '.repeat(6).trim()}`);
  });

  it('turns task due dates into events', () => {
    const from = D(2026, 12, 21), to = D(2026, 12, 27);
    const items = ics.icsTaskItems([
      { id: 1, name: 'Essay draft', subject: 'English', due: D(2026, 12, 22, 9), description: '<p>Type it up</p>' },
      { id: 2, name: 'All day task', due: D(2026, 12, 23), hidden: false },
      { id: 3, name: 'Submitted', due: D(2026, 12, 23, 9), submitted: true },
      { id: 4, name: 'Hidden', due: D(2026, 12, 23, 9), hidden: true },
      { id: 5, name: 'Dismissed', due: D(2026, 12, 23, 9), dismissed: true },
      { id: 6, name: 'Far away', due: D(2026, 10, 1, 9) },
      { id: 7, name: 'No due date', due: null },
    ], from, to);
    expect(items.map((i: AnyRecord) => i.title)).toEqual(['Due: Essay draft', 'Due: All day task']);
    expect(items[0]).toMatchObject({ allDay: false, start: D(2026, 12, 22, 9) });
    expect(items[0].description).toContain('English');
    expect(items[0].description).toContain('Type it up');
    expect(items[1]).toMatchObject({ allDay: true, start: D(2026, 12, 23) });
  });
});
