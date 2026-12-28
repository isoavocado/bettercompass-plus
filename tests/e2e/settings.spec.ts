import { test, expect } from '@playwright/test';
import {
  closeCustomise, gotoPage, hostSetting, openApp, openCustomise, previewErrors, selectSettingsTab, settingsRow,
} from './helpers';

test.describe('settings that do work', () => {
  test('animated GIF wallpapers stay GIFs and apply as the background', async ({ page }) => {
    await openApp(page);
    const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
    const result = await page.evaluate(async (gifUrl) => {
      const w = window as unknown as {
        imageFileToDataUrl: (_f: File) => Promise<string>;
        setBgImage: (_u: string) => Promise<void>;
        applyBackground: (_r: ShadowRoot) => void;
      };
      const bytes = Uint8Array.from(atob(gifUrl.split(',')[1] ?? ''), c => c.charCodeAt(0));
      const dataUrl = await w.imageFileToDataUrl(new File([bytes], 'wallpaper.gif', { type: 'image/gif' }));
      await w.setBgImage(dataUrl);
      const root = document.getElementById('cct-tt-host')!.shadowRoot!;
      w.applyBackground(root);
      const img = root.querySelector('.bg-img') as HTMLElement;
      return {
        same: dataUrl === gifUrl,
        url: img.style.backgroundImage,
        hostBg: document.getElementById('cct-tt-host')!.hasAttribute('data-bgimg'),
      };
    }, gif);
    expect(result.same, 'the GIF data is kept, not re-encoded as JPEG').toBe(true);
    expect(result.url).toContain('data:image/gif;base64,');
    expect(result.hostBg).toBe(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await expect.poll(() => page.evaluate(() => {
      const img = document.getElementById('cct-tt-host')?.shadowRoot?.querySelector('.bg-img') as HTMLElement | null;
      return img?.style.backgroundImage ?? '';
    })).toContain('data:image/gif;base64,');
    expect(await previewErrors(page)).toEqual([]);
  });

  test('appearance changes apply live and survive a reload', async ({ page }) => {
    await openApp(page);
    await openCustomise(page, 'Appearance');
    const theme = (await settingsRow(page, 'Theme')).locator('select');
    await theme.selectOption('dark');
    await expect.poll(() => hostSetting(page, 'data-theme')).toBe('dark');
    const size = (await settingsRow(page, 'Font size')).locator('input[type="range"]');
    await size.evaluate((el) => {
      const input = el as HTMLInputElement;
      input.value = '18';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const fs = await page.evaluate(() => document.getElementById('cct-tt-host')?.style.getPropertyValue('--fs'));
    expect(fs).toBe('18');
    await closeCustomise(page);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await expect.poll(() => hostSetting(page, 'data-theme')).toBe('dark');
    expect(await page.evaluate(() => document.getElementById('cct-tt-host')?.style.getPropertyValue('--fs'))).toBe('18');
    expect(await previewErrors(page)).toEqual([]);
  });

  test('liquid glass frosted mode applies and survives a reload', async ({ page }) => {
    await openApp(page);
    await expect.poll(() => hostSetting(page, 'data-liquid')).toBeNull();
    await openCustomise(page, 'Blur');
    const toggle = page.locator('.bc-customise label.row.check').filter({ hasText: 'Turn on Liquid glass' }).locator('input');
    await toggle.check();
    await expect.poll(() => hostSetting(page, 'data-liquid')).toBe('');
    const style = (await settingsRow(page, 'Glass style')).locator('select');
    await style.selectOption('frosted');
    await expect.poll(() => hostSetting(page, 'data-glass-frosted')).toBe('');
    const blur = (await settingsRow(page, 'Blur radius')).locator('input[type="range"]');
    await blur.evaluate((el) => {
      const input = el as HTMLInputElement;
      input.value = '30';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect.poll(() => page.evaluate(() => document.getElementById('cct-tt-host')?.style.getPropertyValue('--lg-blur'))).toBe('30px');
    await closeCustomise(page);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await expect.poll(() => hostSetting(page, 'data-liquid')).toBe('');
    await expect.poll(() => hostSetting(page, 'data-glass-frosted')).toBe('');
    expect(await page.evaluate(() => document.getElementById('cct-tt-host')?.style.getPropertyValue('--lg-blur'))).toBe('30px');
    await openCustomise(page, 'Blur');
    await expect(toggle).toBeChecked();
    await expect(style).toHaveValue('frosted');
    await selectSettingsTab(page, 'Appearance');
    await expect(page.locator('.bc-customise')).toBeVisible();
  });

  test('layout and list settings apply live', async ({ page }) => {
    await openApp(page);
    await openCustomise(page, 'Layout and pages');
    const layout = (await settingsRow(page, 'Interface layout')).locator('select');
    await layout.selectOption('studio');
    await expect.poll(() => hostSetting(page, 'data-layout')).toBe('studio');
    await expect(page.locator('.studio-groups')).toBeVisible();
    const cols = (await settingsRow(page, 'Columns in task, staff and location lists')).locator('select');
    await cols.selectOption('2');
    await expect.poll(() => hostSetting(page, 'data-listcols')).toBe('2');
    await layout.selectOption('classic');
    await expect.poll(() => hostSetting(page, 'data-layout')).toBe('classic');
    await selectSettingsTab(page, 'Appearance');
    await closeCustomise(page);
    await gotoPage(page, 'staff');
    await expect(page.locator('.staff-row').first()).toBeVisible();
  });

  test('page specific news split applies live and survives a reload; the feed always uses cards', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'news');
    await openCustomise(page, 'Layout and pages');
    // News feed width and the reading pane layout setting are gone; the split lives under Page specific settings.
    await expect(page.locator('.bc-customise .set-row').filter({ hasText: 'News feed width' })).toHaveCount(0);
    await expect(page.locator('.bc-customise .set-row').filter({ hasText: 'News feed layout' })).toHaveCount(0);
    const section = page.locator('.bc-customise section[data-id="page-specific-settings"]');
    await expect(section).toContainText('Page specific settings');
    const split = section.locator('.set-row').filter({ hasText: 'News feed / Chronicle split' }).locator('input[type="range"]');
    await expect(split).toHaveValue('50');
    await split.evaluate((el) => {
      const input = el as HTMLInputElement;
      input.value = '70';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect.poll(() => page.evaluate(() => document.getElementById('cct-tt-host')?.style.getPropertyValue('--news-split'))).toBe('70%');
    await expect(section.locator('.set-row').filter({ hasText: 'News feed / Chronicle split' }).locator('.val')).toHaveText('70 / 30');

    // The feed is always the single-column card list; there is no reading pane or index.
    await expect(page.locator('.feed-item').first()).toBeVisible();
    await expect(page.locator('.feed-reader')).toHaveCount(0);
    await expect(page.locator('.feed-index')).toHaveCount(0);
    await expect(page.locator('.bc-customise')).toBeVisible();

    await closeCustomise(page);
    await page.waitForTimeout(400);
    const widths = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      const feed = root?.querySelector('.news-pane')?.getBoundingClientRect().width ?? 0;
      const chron = root?.querySelector('.chronicle-pane')?.getBoundingClientRect().width ?? 0;
      return { feed, chron };
    });
    expect(widths.feed, '70% news feed column').toBeGreaterThan(widths.chron * 2);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    expect(await page.evaluate(() => document.getElementById('cct-tt-host')?.style.getPropertyValue('--news-split'))).toBe('70%');
    await openCustomise(page, 'Layout and pages');
    const splitAfter = page.locator('.bc-customise section[data-id="page-specific-settings"] .set-row').filter({ hasText: 'News feed / Chronicle split' }).locator('input[type="range"]');
    await expect(splitAfter).toHaveValue('70');
    expect(await previewErrors(page)).toEqual([]);
  });

  test('demo mode and reset apply live, keeping the drawer open', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'news');
    await expect(page.locator('.feed').first()).toContainText(/medley/i);
    await openCustomise(page, 'Layout and pages');
    await selectSettingsTab(page, 'Advanced');
    const demoBox = page.locator('.bc-customise label.row.check').filter({ hasText: 'Demo mode' }).locator('input');
    await demoBox.check();
    // Demo mode swaps the data source and redraws the page behind the drawer (placeholder body, no "medley").
    await expect.poll(async () => page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      return root?.querySelector('.page-body')?.textContent?.toLowerCase().includes('medley') ?? true;
    })).toBe(false);
    await expect(page.locator('.bc-customise')).toBeVisible();

    const reset = page.locator('.bc-customise section[data-id="reset"] button');
    await reset.click();
    await expect(reset).toHaveText('Click again to confirm');
    await reset.click();
    // Reset keeps the drawer open, turns demo mode off, clears caches and redraws the page with defaults.
    await expect(page.locator('.bc-customise')).toBeVisible();
    await expect.poll(async () => page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      return (root?.querySelectorAll('.feed-item').length ?? 0) > 0 && /medley/i.test(root?.querySelector('.feed')?.textContent ?? '');
    })).toBe(true);
    const demoAfter = page.locator('.bc-customise label.row.check').filter({ hasText: 'Demo mode' }).locator('input');
    await expect(demoAfter).not.toBeChecked();
    await selectSettingsTab(page, 'Layout and pages');
    await expect(page.locator('.bc-customise section[data-id="page-specific-settings"] .set-row').filter({ hasText: 'News feed / Chronicle split' }).locator('input[type="range"]')).toHaveValue('50');
    expect(await previewErrors(page)).toEqual([]);
  });

  test('theme and time format changes redraw lesson cards and the next-class pill live', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'timetable');
    await expect(page.locator('.tt-card').first()).toBeVisible();
    const cardFg = () => page.locator('.tt-card').first().evaluate(el => el.style.getPropertyValue('--card-fg'));
    const lightFg = await cardFg();
    expect(lightFg).toBeTruthy();

    await openCustomise(page, 'Appearance');
    const theme = (await settingsRow(page, 'Theme')).locator('select');
    await theme.selectOption('dark');
    await expect.poll(() => hostSetting(page, 'data-theme')).toBe('dark');
    await expect.poll(cardFg).not.toBe(lightFg);

    const pill = page.locator('.next-class-meta');
    await expect(pill).toHaveText('Until 10:00 am · Science Lab 2');
    await selectSettingsTab(page, 'Timetable');
    const timeFormat = (await settingsRow(page, 'Time format')).locator('select');
    await timeFormat.selectOption('24h');
    await expect(pill).toHaveText('Until 10:00 · Science Lab 2', { timeout: 5000 });
    await expect(page.locator('.bc-customise')).toBeVisible();
    await closeCustomise(page);

    await gotoPage(page, 'health');
    await expect(page.locator('.health-time').first()).toBeVisible();
    await expect(page.locator('.health-time').first()).toHaveText(/^\d{1,2}:\d{2}:\d{2}$/);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('time format applies to attendance approvals', async ({ page }) => {
    await page.route(/\/Services\/Attendance\.svc\/GetSchoolApprovals/, route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ d: { total: 1, data: [{
        n: 'Excursion', l: 'Museum',
        start: '/Date(1797800700000)/', finish: '/Date(1797807900000)/', comment: 'Bring lunch',
      }] } }),
    }));
    await openApp(page);
    await gotoPage(page, 'attendance');
    const approvals = page.locator('.att-page section[data-id="approvals"]');
    const row = approvals.locator('table.diag.att-table tr').nth(1);
    await expect(row).toContainText('Excursion');
    await expect(row.locator('td').nth(2)).toHaveText('21 Dec 2026 8:05 am');
    await expect(row.locator('td').nth(3)).toHaveText('21 Dec 2026 10:05 am');

    await openCustomise(page, 'Timetable');
    const timeFormat = (await settingsRow(page, 'Time format')).locator('select');
    await timeFormat.selectOption('24h');
    await expect(row.locator('td').nth(2)).toHaveText('21 Dec 2026 08:05');
    await expect(row.locator('td').nth(3)).toHaveText('21 Dec 2026 10:05');
    await expect(page.locator('.bc-customise')).toBeVisible();
    await closeCustomise(page);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('time format applies to the Welcome widget and saved-timetable offline notice', async ({ page }) => {
    await page.addInitScript(() => {
      const at = new Date(2026, 11, 21, 8, 5).getTime();
      const event = (period: number, subject: string, code: string, startHour: number, finishHour: number, roomId: number, room: string) => ({
        instanceId: `saved-2026-12-21-${period}`, activityId: 1000 + period, activityTypeName: 'StandardClass',
        subjectLongName: subject, title: code, period, allDay: false,
        start: `2026-12-21T${String(startHour).padStart(2, '0')}:00:00`,
        finish: `2026-12-21T${String(finishHour).padStart(2, '0')}:00:00`,
        runningStatus: 1, backgroundColor: '#dbeafe', textColor: '#1e3a8a',
        locations: [{ locationId: roomId, locationName: room }],
        managers: [{ managerImportIdentifier: 'SMI001', managerUserId: 901 }],
      });
      const events = [
        event(1, 'English', 'ENG8B', 8, 9, 41, 'Room 7'),
        event(2, 'Science', 'SCI8C', 9, 10, 42, 'Science Lab 2'),
        event(3, 'History', 'HIS8D', 10, 11, 43, 'Library'),
      ];
      const store = {
        '2026-12-21|2026-12-25': { at, events },
        '2026-12-21|2026-12-21': { at, events },
      };
      const key = 'bcPreviewStorageV1';
      const current = JSON.parse(localStorage.getItem(key) || '{}') || {};
      current.eventStore = store;
      localStorage.setItem(key, JSON.stringify(current));
    });
    await page.route(/\/Services\/Calendar\.svc\/GetCalendarEventsByUser/, route => route.fulfill({
      status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'offline' }),
    }));
    await openApp(page);
    const chip = (label: string) => page.locator('.hello-chip')
      .filter({ has: page.locator('.k', { hasText: new RegExp(`^${label}$`) }) });
    await expect(chip('Now').locator('.v')).toHaveText('Science · Science Lab 2 · until 10:00 am');
    await expect(chip('Next').locator('.v')).toHaveText('History · Library · at 10:00 am');
    const note = page.locator('.offline-note');
    await expect(note).toContainText('saved on Monday 21 December, 8:05 am.');

    await openCustomise(page, 'Timetable');
    const timeFormat = (await settingsRow(page, 'Time format')).locator('select');
    await timeFormat.selectOption('24h');
    await closeCustomise(page);
    await expect(chip('Now').locator('.v')).toHaveText('Science · Science Lab 2 · until 10:00');
    await expect(chip('Next').locator('.v')).toHaveText('History · Library · at 10:00');
    await expect(note).toContainText('saved on Monday 21 December, 08:05.');
    expect(await previewErrors(page)).toEqual([]);
  });

  test('hidden subjects are left out of home widgets', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('bcPreviewStorageV1', JSON.stringify({
        custom: { subjects: { English: { hide: true }, Science: { hide: true } }, teachers: {} },
      }));
    });
    await page.route(/\/Services\/Calendar\.svc\/GetCalendarEventsByUser/, async route => {
      const request = JSON.parse(route.request().postData() || '{}');
      const res = await route.fetch();
      const data = await res.json();
      const events = (data.d ?? data).filter((e: { start?: string }) => {
        const day = String(e.start || '').slice(0, 10);
        return day >= request.startDate && day <= request.endDate;
      });
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ d: events }) });
    });
    await openApp(page);
    const hello = page.locator('.hello');
    const helloChip = (label: string) => hello.locator('.hello-chip')
      .filter({ has: page.locator('.k', { hasText: new RegExp(`^${label}$`) }) });
    await expect(helloChip('Now')).toHaveCount(0);
    await expect(helloChip('Next').locator('.v')).toContainText('History');
    await expect(helloChip('Next').locator('.v')).toContainText('Library');
    await expect(helloChip('Lessons left').locator('.v')).toHaveText('3');
    await expect(hello).not.toContainText('Science');
    await expect(hello).not.toContainText('English');

    const up = page.locator('.up-next-body');
    await expect(up.locator('.upgroup .group-label')).toHaveText(['Next']);
    await expect(up.locator('.period')).toHaveCount(1);
    await expect(up.locator('.period')).toContainText('History');
    await expect(up).not.toContainText('Science');
    await expect(up).not.toContainText('English');

    await page.locator('.home-bar .btn', { hasText: 'Customise' }).click();
    await page.locator('.add-wrap > .btn').click();
    await page.locator('.add-menu .btn', { hasText: 'Your brief' }).click();
    const brief = page.locator('.widget').filter({ has: page.locator('.wtitle', { hasText: 'Your brief' }) });
    const day = brief.locator('.brief-item[data-kind="day"]');
    await expect(day.locator('.brief-item-title')).toContainText('0% through the school day');
    await expect(day.locator('.brief-item-text')).toContainText('School starts at 10:00 am');
    expect(await previewErrors(page)).toEqual([]);
  });

  test('hidden subjects are left out of location class lists', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('bcPreviewStorageV1', JSON.stringify({
        custom: { subjects: { English: { hide: true }, Science: { hide: true } }, teachers: {} },
      }));
    });
    await openApp(page);
    await gotoPage(page, 'rooms');
    const room = page.locator('.room[data-room-id="41"]');
    await expect(room.locator('.room-head .feed-title')).toHaveText('Room 7');
    await room.locator('.room-head').click();
    const classes = room.locator('.room-class');
    await expect(classes.first()).toBeVisible();
    await expect(classes).toHaveCount(7);
    const text = (await classes.allTextContents()).join('\n');
    expect(text).not.toMatch(/English|Science/);
    expect(text).toMatch(/History/);
    expect(text).toMatch(/Mathematics/);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('cancelled lesson setting applies to Up next, month and term views', async ({ page }) => {
    await page.route(/\/Services\/Calendar\.svc\/GetCalendarEventsByUser/, async route => {
      const res = await route.fetch();
      const data = await res.json();
      const list = data.d ?? data;
      for (const e of list) if (e?.instanceId === 'mock-2026-12-21-2' || e?.instanceId === 'mock-2026-12-18-2') e.runningStatus = 0;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
    });
    await openApp(page);
    const up = page.locator('.up-next-body');
    await expect(up.locator('.upgroup .group-label')).toHaveText(['Now', 'Next']);
    await expect(up.locator('.period.cancelled')).toHaveCount(1);

    await gotoPage(page, 'timetable');
    await page.locator('.tpg-bar .tabs .btn', { hasText: /^Month$/ }).click();
    await expect(page.locator('.tpg-item.cancelled')).toHaveCount(2);
    await page.locator('.tpg-bar .tabs .btn', { hasText: /^Term$/ }).click();
    await expect(page.locator('.tpg-name.cancelled')).toHaveCount(1);
    await expect(page.locator('.tpg-pips i.cancelled')).toHaveCount(1);
    await page.locator('.tpg-bar .tabs .btn', { hasText: /^Month$/ }).click();

    await openCustomise(page, 'Timetable');
    const cancelled = (await settingsRow(page, 'Cancelled lessons')).locator('select');
    await cancelled.selectOption('normal');
    await expect(page.locator('.tpg-item.cancelled')).toHaveCount(0);
    await expect(page.locator('.tpg-cell.today .tpg-item').filter({ hasText: 'Science' })).toHaveCount(1);
    await cancelled.selectOption('hide');
    await expect(page.locator('.tpg-cell.today .tpg-item').filter({ hasText: 'Science' })).toHaveCount(0);
    await closeCustomise(page);

    await gotoPage(page, 'home');
    await expect(up.locator('.upgroup .group-label')).toHaveText(['Next']);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('flat task lists use the chosen column count', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'tasks');
    await page.locator('.tasks-tabs .btn', { hasText: 'Filters' }).click();
    const group = page.locator('.filters-panel select').nth(1);
    await group.selectOption('none');
    await expect(page.locator('.task-group.flat')).toBeVisible();

    await openCustomise(page, 'Layout and pages');
    const cols = (await settingsRow(page, 'Columns in task, staff and location lists')).locator('select');
    const tracks = () => page.locator('.task-group.flat').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    await cols.selectOption('2');
    await expect.poll(tracks).toBe(2);
    await cols.selectOption('3');
    await expect.poll(tracks).toBe(3);
    await closeCustomise(page);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('one-colour palette follows the seed lightness in accents and keeps light/dark surfaces', async ({ page }) => {
    await openApp(page);
    await openCustomise(page, 'Colours');
    await page.locator('.pal-mode').filter({ hasText: 'From one colour' }).click();
    const input = page.locator('.pal-src input[type=color]').first();
    const readPalette = async (hex: string) => {
      await input.evaluate((el, value) => {
        (el as HTMLInputElement).value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, hex);
      await page.waitForTimeout(150);
      return page.evaluate(() => {
        const style = document.getElementById('cct-tt-host')?.style;
        return {
          accent: style?.getPropertyValue('--accent') ?? '',
          card: style?.getPropertyValue('--card') ?? '',
          bg: style?.getPropertyValue('--bg') ?? '',
        };
      });
    };
    const lum = (hex: string) => {
      const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
      const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      const [r, g, b] = rgb.map(lin);
      return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
    };
    const pale = await readPalette('#90ee90');
    const deep = await readPalette('#006400');
    expect(pale.accent).not.toBe(deep.accent);
    expect(lum(pale.accent), 'pale seed gives a lighter accent').toBeGreaterThan(lum(deep.accent));
    expect(Math.abs(lum(pale.card) - lum(deep.card)), 'light mode keeps the same card lightness').toBeLessThan(0.01);
    expect(pale.bg, 'light mode keeps the same page background').toBe(deep.bg);
    await expect(page.locator('.pal-scheme').first()).toBeVisible();
  });

  test('Health check is hidden by default and can be shown from Sidebar settings', async ({ page }) => {
    await openApp(page);
    const healthNav = page.locator('.nav .nav-item[data-id="health"]');
    await expect(healthNav).toBeHidden();
    await page.locator('.nav-more-btn').click();
    await expect(page.locator('.nav-more .nav-item[data-id="health"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await openCustomise(page, 'Layout and pages');
    const healthBox = page.locator('.bc-customise section[data-id="sidebar"] .set-checks').last()
      .locator('label.row.check').filter({ has: page.locator('span', { hasText: /^Health check$/ }) }).locator('input');
    await expect(healthBox).not.toBeChecked();
    await healthBox.check();
    await closeCustomise(page);
    await expect(healthNav).toBeVisible();
  });

  test('reset restores appearance and layout defaults', async ({ page }) => {
    await openApp(page);
    await openCustomise(page, 'Layout and pages');
    const layout = (await settingsRow(page, 'Interface layout')).locator('select');
    await layout.selectOption('studio');
    await expect.poll(() => hostSetting(page, 'data-layout')).toBe('studio');
    const cols = (await settingsRow(page, 'Columns in task, staff and location lists')).locator('select');
    await cols.selectOption('2');
    await expect.poll(() => hostSetting(page, 'data-listcols')).toBe('2');
    await selectSettingsTab(page, 'Advanced');
    const reset = page.locator('.bc-customise section[data-id="reset"] button');
    await reset.click();
    await expect(reset).toHaveText('Click again to confirm');
    await reset.click();
    await expect.poll(() => hostSetting(page, 'data-layout')).toBe('classic');
    await expect.poll(() => hostSetting(page, 'data-listcols')).toBe('auto');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await expect.poll(() => hostSetting(page, 'data-layout')).toBe('classic');
    await expect.poll(() => hostSetting(page, 'data-listcols')).toBe('auto');
  });

  test('settings show icons, swatch chips and live previews', async ({ page }) => {
    await openApp(page);
    await openCustomise(page, 'Appearance');
    const drawer = page.locator('.bc-customise');
    await expect(drawer.locator('.bc-drawer-head h2')).toHaveText('Settings');
    await expect(drawer.locator('.bc-drawer-head')).not.toContainText('Make it yours');
    await expect(drawer.locator('.bc-drawer-head')).not.toContainText('Changes preview');
    await expect(drawer.locator('.set-title .icn').first()).toBeVisible();
    await expect((await settingsRow(page, 'Corner roundness')).locator('.set-label .icn')).toBeVisible();
    // The drawer is wider now, and each preview sits inside its own setting row, beside the control.
    const drawerBox = await drawer.boundingBox();
    expect(drawerBox!.width).toBeGreaterThan(560);
    for (const [label, prev] of [['Theme', '.theme-prev'], ['Corner roundness', '.radius-prev'], ['Thickness', '.border-prev']] as const) {
      const row = await settingsRow(page, label);
      const previewBox = await row.locator(prev).boundingBox();
      const labelBox = await row.locator('.set-label').boundingBox();
      expect(previewBox, `${label} preview is inside its row`).not.toBeNull();
      expect(previewBox!.x, `${label} preview is beside its label`).toBeGreaterThan(labelBox!.x + labelBox!.width);
    }
    // Each setting sits in its own bordered box, with a gap between boxes.
    const boxes = await page.evaluate(() => {
      const r = document.getElementById('cct-tt-host')!.shadowRoot!;
      const rows = [...r.querySelectorAll('.bc-customise .set-row')].filter(x => x.getClientRects().length);
      const first = rows[0]!, second = rows[1]!;
      const cs = getComputedStyle(first);
      return {
        border: cs.borderTopWidth,
        style: cs.borderTopStyle,
        radius: parseFloat(cs.borderTopLeftRadius),
        pseudo: getComputedStyle(first, '::before').content,
        gap: second.getBoundingClientRect().top - first.getBoundingClientRect().bottom,
      };
    });
    expect(boxes.border).toBe('1px');
    expect(boxes.style).toBe('solid');
    expect(boxes.radius).toBeGreaterThan(3);
    expect(boxes.pseudo).toBe('none');
    expect(boxes.gap).toBeGreaterThan(5);

    const previewStyle = (sel: string, prop: string) => page.evaluate(({ sel, prop }) => {
      const n = document.getElementById('cct-tt-host')!.shadowRoot!.querySelector(sel)!;
      return getComputedStyle(n).getPropertyValue(prop);
    }, { sel, prop });
    const radius = (await settingsRow(page, 'Corner roundness')).locator('input[type="range"]');
    await radius.fill('4');
    await expect.poll(() => previewStyle('.rp-corner', 'border-top-left-radius')).toBe('4px');
    await radius.fill('20');
    await expect.poll(() => previewStyle('.rp-corner', 'border-top-left-radius')).toBe('20px');

    const borderCard = drawer.locator('section[data-id="card-borders"]');
    await expect(borderCard.locator('.colour-chip', { hasText: 'Match the theme' }).locator('.colour-swatch')).toHaveAttribute('data-kind', 'theme');
    const accentChip = borderCard.locator('.colour-chip', { hasText: 'Accent colour' });
    await expect(accentChip.locator('.colour-swatch')).toHaveAttribute('data-kind', 'accent');
    await accentChip.click();
    await expect(accentChip).toHaveAttribute('aria-checked', 'true');
    await expect.poll(() => page.evaluate(() => document.getElementById('cct-tt-host')!.style.getPropertyValue('--bc'))).toBe('var(--accent)');
    const thickness = (await settingsRow(page, 'Thickness')).locator('input[type="range"]');
    await thickness.fill('4');
    await expect.poll(() => previewStyle('.bp-card', 'border-top-width')).toBe('4px');
    await expect.poll(() => previewStyle('.bp-card', 'border-top-style')).toBe('solid');

    // Pages tab: layout, flair and column previews live in their rows and follow the controls.
    await selectSettingsTab(page, 'Layout and pages');
    for (const [label, prev] of [['Visual flair', '.flair-prev'], ['Interface layout', '.layout-prev'], ['Columns in task, staff and location lists', '.cols-prev'], ['Page margins', '.page-prev']] as const) {
      await expect((await settingsRow(page, label)).locator(prev)).toBeVisible();
    }
    await (await settingsRow(page, 'Interface layout')).locator('select').selectOption('studio');
    await expect.poll(() => previewStyle('.layout-prev .lp-top', 'display')).toBe('block');
    await (await settingsRow(page, 'Interface layout')).locator('select').selectOption('classic');
    await expect.poll(() => previewStyle('.layout-prev .lp-top', 'display')).toBe('none');
    const maxWidth = (await settingsRow(page, 'Max page width (0 = unlimited)')).locator('input[type="range"]');
    await maxWidth.fill('400');
    await expect.poll(() => page.evaluate(() => {
      const n = document.getElementById('cct-tt-host')!.shadowRoot!.querySelector('.page-prev')!;
      return getComputedStyle(n).width;
    })).toBe('76px');

    // Sounds tab: the volume preview is in the Volume row and follows the slider.
    await selectSettingsTab(page, 'Sounds');
    const volRow = await settingsRow(page, 'Volume');
    await expect(volRow.locator('.vol-prev')).toBeVisible();
    await volRow.locator('input[type="range"]').fill('50');
    await expect(volRow.locator('.vol-bar.on')).toHaveCount(4);
    await closeCustomise(page);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('settings strip sits in the header and tabs use the sidebar pill', async ({ page }) => {
    await openApp(page);
    await openCustomise(page);
    const drawer = page.locator('.bc-customise');
    await expect(drawer.locator('.bc-drawer-head .set-tabs .set-search')).toBeVisible();
    await expect(drawer.locator('.bc-drawer-head .set-tab-row .set-tab')).toHaveCount(10);
    await expect(drawer.locator('.bc-drawer-body .set-tabs')).toHaveCount(0);
    await expect(drawer.locator('.bc-drawer-head .set-tab .ico').first()).toBeVisible();
    expect(await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')!.shadowRoot!;
      const row = root.querySelector('.bc-customise .set-tab-row')!;
      const empty = root.querySelector('.bc-customise .set-search-empty')!;
      return !!(row.compareDocumentPosition(empty) & Node.DOCUMENT_POSITION_FOLLOWING);
    })).toBe(true);

    const pill = () => page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')!.shadowRoot!;
      const p = root.querySelector('.bc-customise .set-pill') as HTMLElement | null;
      const active = root.querySelector('.bc-customise .set-tab[aria-current="page"]') as HTMLElement | null;
      if (!p || !active) return null;
      const pr = p.getBoundingClientRect(), ar = active.getBoundingClientRect();
      return {
        display: getComputedStyle(p).display,
        opacity: getComputedStyle(p).opacity,
        radius: getComputedStyle(p).borderRadius,
        translate: p.style.translate,
        covers: pr.left <= ar.left + 1 && pr.right >= ar.right - 1 && pr.top <= ar.top + 1 && pr.bottom >= ar.bottom - 1,
        activeBg: getComputedStyle(active).backgroundColor,
      };
    });
    await expect.poll(async () => (await pill())?.display).toBe('block');
    const first = await pill();
    expect(first?.opacity).toBe('1');
    expect(first?.radius).toBe('999px');
    expect(first?.covers).toBe(true);

    await selectSettingsTab(page, 'Layout and pages');
    await expect.poll(async () => (await pill())?.translate).not.toBe(first?.translate);
    await expect.poll(async () => (await pill())?.covers).toBe(true);
    await expect.poll(async () => (await pill())?.activeBg).toBe('rgba(0, 0, 0, 0)');
    await closeCustomise(page);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('advanced debug layers tint boxes and show their names', async ({ page }) => {
    await openApp(page);
    await openCustomise(page, 'Advanced');
    const debugCard = page.locator('.bc-customise .card').filter({ hasText: 'Debug layers' });
    const box = debugCard.locator('.row.check input[type="checkbox"]');
    await expect(box).not.toBeChecked();
    await box.check();
    await expect.poll(() => page.evaluate(() => document.getElementById('cct-tt-host')?.hasAttribute('data-debug-layers'))).toBe(true);
    await closeCustomise(page);

    const info = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')!.shadowRoot!;
      const els = [...root.querySelectorAll('[data-debug-name]')].filter(e => e.getClientRects().length);
      const card = els.find(e => e.classList.contains('card')) ?? els[0];
      const child = card?.querySelector('[data-debug-name]') ?? null;
      const cs = card ? getComputedStyle(card) : null;
      return {
        count: els.length,
        name: card?.getAttribute('data-debug-name') ?? '',
        outlineStyle: cs?.outlineStyle,
        outlineWidth: cs?.outlineWidth,
        colour: card ? (card as HTMLElement).style.getPropertyValue('--dbg-c') : '',
        childColour: child ? (child as HTMLElement).style.getPropertyValue('--dbg-c') : '',
        label: card ? getComputedStyle(card, '::after').content : '',
      };
    });
    expect(info.count).toBeGreaterThan(10);
    expect(info.name).toContain('card');
    expect(info.outlineStyle).toBe('dashed');
    expect(info.outlineWidth).toBe('1px');
    expect(info.label).toContain('card');
    expect(info.childColour).not.toBe(info.colour);

    // Turning it off removes the attribute, the stamps and the colours.
    await openCustomise(page, 'Advanced');
    await page.locator('.bc-customise .card').filter({ hasText: 'Debug layers' }).locator('.row.check input[type="checkbox"]').uncheck();
    await expect.poll(() => page.evaluate(() => document.getElementById('cct-tt-host')?.hasAttribute('data-debug-layers'))).toBe(false);
    await expect.poll(() => page.evaluate(() => document.getElementById('cct-tt-host')!.shadowRoot!.querySelectorAll('[data-debug-name]').length)).toBe(0);
    await closeCustomise(page);
    expect(await previewErrors(page)).toEqual([]);
  });
});
