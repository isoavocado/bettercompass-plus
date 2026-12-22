import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { openApp, previewErrors } from './helpers';

const HOT_WEATHER = {
  current: { temperature_2m: 30, apparent_temperature: 31, relative_humidity_2m: 35, weather_code: 0, wind_speed_10m: 12, is_day: 1 },
  current_units: { wind_speed_10m: 'km/h' },
  daily: { weather_code: [0], temperature_2m_max: [32], temperature_2m_min: [19], precipitation_probability_max: [5] },
};

async function stubForecast(page: Page, data: unknown) {
  await page.evaluate((weather) => {
    const w = window as unknown as { browser: { runtime: { sendMessage: (_msg: unknown) => Promise<unknown> } } };
    const orig = w.browser.runtime.sendMessage;
    w.browser.runtime.sendMessage = async (msg) => {
      const m = msg as { type?: string; url?: string } | null;
      if (m?.type === 'fetchJson' && String(m.url || '').includes('api.open-meteo.com/v1/forecast')) {
        return weather == null ? { ok: false, error: 'weather unavailable' } : { ok: true, data: weather };
      }
      return orig(msg);
    };
  }, data);
}

async function addBrief(page: Page) {
  await page.locator('.home-bar .btn', { hasText: 'Customise' }).click();
  await page.locator('.add-wrap > .btn').click();
  const add = page.locator('.add-menu .btn', { hasText: 'Your brief' });
  await expect(add).toBeVisible();
  await add.click();
  const widget = page.locator('.widget').filter({ has: page.locator('.wtitle', { hasText: 'Your brief' }) });
  await expect(widget).toBeVisible();
  await expect(widget.locator('.brief-item').first()).toBeVisible();
  return widget;
}

test.describe('personalised brief widget', () => {
  test('adds from the widget menu and shows greeting, day progress, weather, tasks, holidays and absence', async ({ page }) => {
    await openApp(page);
    await stubForecast(page, HOT_WEATHER);
    const widget = await addBrief(page);

    await expect(widget.locator('.brief-greeting')).toContainText('Good morning, Test');
    await expect(widget.locator('.brief-date')).toContainText('Monday 21 December');

    const day = widget.locator('.brief-item[data-kind="day"]');
    await expect(day).toBeVisible();
    await expect(day.locator('.brief-item-title')).toContainText('20% through the school day');
    await expect(day.locator('.brief-bar')).toHaveAttribute('aria-valuenow', '20');
    await expect(day.locator('.brief-item-text')).toContainText('home time');

    const weather = widget.locator('.brief-item[data-kind="weather"]');
    await expect(weather).toHaveClass(/tone-hot/);
    await expect(weather.locator('.brief-item-title')).toHaveText('Hot day');
    await expect(weather.locator('.brief-item-text')).toContainText('water bottle');

    const tasks = widget.locator('.brief-item[data-kind="tasks"]');
    await expect(tasks).toBeVisible();
    await expect(tasks.locator('.brief-item-line').first()).toBeVisible();
    await expect(tasks.locator('.brief-item-line').first()).toContainText(/overdue|due/);

    const holidays = widget.locator('.brief-item[data-kind="holidays"]');
    await expect(holidays).toHaveClass(/tone-holiday/);
    await expect(holidays.locator('.brief-item-title')).toHaveText('School holidays');
    await expect(holidays.locator('.brief-item-text')).toContainText('summer holidays');
    await expect(holidays.locator('.brief-item-text')).toContainText('not published');

    const absence = widget.locator('.brief-item[data-kind="absence"]');
    await expect(absence).toHaveClass(/tone-absence/);
    await expect(absence.locator('.brief-item-title')).toContainText('Recent absence');
    await expect(absence.locator('.brief-item-text')).toContainText('18 Dec');

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(results.violations.map(v => `${v.id}: ${v.help}`)).toEqual([]);

    await widget.locator('button[aria-label="Refresh brief"]').click();
    await expect(widget.locator('.brief-item[data-kind="day"]')).toBeVisible();
    expect(await previewErrors(page)).toEqual([]);
  });

  test('widget settings hide a section and survive a reload', async ({ page }) => {
    await openApp(page);
    await stubForecast(page, HOT_WEATHER);
    const widget = await addBrief(page);
    await expect(widget.locator('.brief-item.tone-hot')).toBeVisible();

    await widget.locator('.wedit button').first().click();
    const toggle = widget.locator('.wsettings label.row.check').filter({ hasText: 'Show weather note' }).locator('input');
    await expect(toggle).toBeChecked();
    await toggle.uncheck();
    await expect(widget.locator('.brief-item.tone-hot')).toHaveCount(0);
    await expect(widget.locator('.brief-item[data-kind="day"]')).toBeVisible();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await stubForecast(page, HOT_WEATHER);
    const again = page.locator('.widget').filter({ has: page.locator('.wtitle', { hasText: 'Your brief' }) });
    await expect(again).toBeVisible();
    await expect(again.locator('.brief-item[data-kind="day"]')).toBeVisible();
    await expect(again.locator('.brief-item.tone-hot')).toHaveCount(0);
    await page.locator('.home-bar .btn', { hasText: 'Customise' }).click();
    await again.locator('.wedit button').first().click();
    const after = again.locator('.wsettings label.row.check').filter({ hasText: 'Show weather note' }).locator('input');
    await expect(after).not.toBeChecked();
    expect(await previewErrors(page)).toEqual([]);
  });

  test('finds near tasks beyond the first page when many tasks sit outside the window', async ({ page }) => {
    const dueAt = (offset: number) => {
      const d = new Date(Date.UTC(2026, 11, 21));
      d.setUTCDate(d.getUTCDate() + offset);
      return `${d.toISOString().slice(0, 10)}T09:00:00`;
    };
    const make = (id: number, name: string, offset: number) => ({
      id, name, groupName: 'Test group', subjectName: 'Test subject', dueDateTimestamp: dueAt(offset),
      hidden: false, important: false, students: [], gradingItems: [], submissionItems: [], securityOptions: [],
    });
    const all = [
      ...Array.from({ length: 50 }, (_, i) => make(5000 + i, `Far future ${i + 1}`, 30 + i)),
      ...Array.from({ length: 120 }, (_, i) => make(4000 + i, `Old task ${i + 1}`, -20 - i)),
      make(3002, 'Near tomorrow', 1),
      make(3001, 'Near overdue', -1),
    ];
    const briefRequests: { page: number; limit: number; direction: string }[] = [];
    await page.route('**/Services/LearningTasks.svc/GetAllLearningTasksByUserId*', async route => {
      const body = JSON.parse(route.request().postData() || '{}') as Record<string, any>;
      let spec = body.sort;
      if (typeof spec === 'string') { try { spec = JSON.parse(spec); } catch { spec = []; } }
      const rule = Array.isArray(spec) && spec[0] ? spec[0] : { property: 'dueDateTimestamp', direction: 'DESC' };
      const desc = String(rule.direction || 'ASC').toUpperCase() === 'DESC';
      const prop = String(rule.property || 'dueDateTimestamp');
      const value = (t: Record<string, any>) => prop === 'dueDateTimestamp' ? new Date(t.dueDateTimestamp).getTime() : String(t[prop] ?? '');
      const sorted = [...all].sort((a, b) => {
        const av = value(a), bv = value(b);
        const cmp = av < bv ? -1 : av > bv ? 1 : 0;
        return desc ? -cmp : cmp;
      });
      const pageNo = Number(body.page) || 1;
      const limit = Number(body.limit) || 20;
      if (!desc) briefRequests.push({ page: pageNo, limit, direction: 'ASC' });
      await route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ d: sorted.slice((pageNo - 1) * limit, pageNo * limit) }),
      });
    });

    await openApp(page);
    const widget = await addBrief(page);
    const tasks = widget.locator('.brief-item[data-kind="tasks"]');
    await expect(tasks.locator('.brief-item-title')).toHaveText('2 tasks need attention');
    await expect(tasks.locator('.brief-item-line').nth(0)).toContainText('Near overdue');
    await expect(tasks.locator('.brief-item-line').nth(1)).toContainText('Near tomorrow');
    expect(briefRequests[0]).toMatchObject({ page: 1, limit: 100, direction: 'ASC' });
    expect(briefRequests.some(r => r.page === 2)).toBe(true);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('shows a holiday countdown before a break', async ({ page }) => {
    await page.route('**/Services/ReferenceDataCache.svc/GetAllTerms*', route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ d: [
        { id: 1, cy: '2026', n: 'Term 1', s: '28/01/2026', f: '03/04/2026' },
        { id: 2, cy: '2026', n: 'Term 2', s: '20/04/2026', f: '03/07/2026' },
        { id: 3, cy: '2026', n: 'Term 3', s: '13/07/2026', f: '18/09/2026' },
        { id: 4, cy: '2026', n: 'Term 4', s: '05/10/2026', f: '28/12/2026' },
      ] }),
    }));
    await openApp(page);
    const widget = await addBrief(page);
    const holidays = widget.locator('.brief-item[data-kind="holidays"]');
    await expect(holidays.locator('.brief-item-title')).toHaveText('8 days until the summer holidays');
    await expect(holidays.locator('.brief-item-text')).toHaveText('6 school days left of Term 4. It ends on Monday 28 December.');
    expect(await previewErrors(page)).toEqual([]);
  });

  test('keeps the other notes when the weather source fails and fits a narrow screen', async ({ page }) => {
    await openApp(page);
    await stubForecast(page, null);
    const widget = await addBrief(page);
    await expect(widget.locator('.brief-item[data-kind="day"]')).toBeVisible();
    await expect(widget.locator('.brief-item[data-kind="tasks"]')).toBeVisible();
    await expect(widget.locator('.brief-item[data-kind="weather"]')).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    await expect(widget).toBeVisible();
    const overflow = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      const el = root?.querySelector('.page') as HTMLElement | null;
      return el ? el.scrollWidth - el.clientWidth : 0;
    });
    expect(overflow).toBeLessThanOrEqual(4);
    expect(await previewErrors(page)).toEqual([]);
  });
});
