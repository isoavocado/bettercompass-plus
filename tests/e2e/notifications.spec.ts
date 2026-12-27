import { test, expect, type Page } from '@playwright/test';
import { closeCustomise, openApp, openCustomise, settingsRow } from './helpers';

interface TaskOptions {
  grade?: number | null;
  submitted?: boolean;
  hidden?: boolean;
  subject?: string;
  group?: string;
}

interface FeedState {
  tasks: Record<string, unknown>[];
  news: Record<string, unknown>[];
}

interface FreshInfo {
  kind: string;
  title: string;
  body: string;
  target?: { type?: string; id?: string | null } | null;
}

function makeTask(id: number, name: string, due: string, opts: TaskOptions = {}): Record<string, unknown> {
  const grade = opts.grade ?? null;
  return {
    id, name,
    groupName: opts.group ?? '8A Mathematics',
    subjectName: opts.subject ?? 'Mathematics',
    dueDateTimestamp: due,
    hidden: !!opts.hidden,
    important: false,
    students: [{
      id, userId: 1,
      submissionStatus: opts.submitted ? 'Submitted' : 'Pending',
      submissions: opts.submitted ? [{ id: id * 10, fileName: 'work.pdf', timestamp: '2026-12-20T08:00:00' }] : [],
      results: grade == null ? [] : [{ id: id + 1000, taskGradingItemId: 1, result: grade, ordinal: 1 }],
    }],
    gradingItems: [{ id: 1, name: 'Mark', shortName: '%', max: 100, ordinal: 1, isPrimaryGrade: true }],
    submissionItems: [],
    securityOptions: [],
  };
}

function newsItem(id: number, title: string, author = 'School Office'): Record<string, unknown> {
  return {
    feedItemId: id, title, itemContent: `<p>${title}</p>`,
    createdTimestamp: '2026-12-21T08:00:00', createdUserName: author,
    isRead: false, isSaved: false, tags: [], attachments: [],
  };
}

async function stubServices(page: Page, state: FeedState): Promise<void> {
  await page.route(/\/Services\/LearningTasks\.svc\/GetAllLearningTasksByUserId/, route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ d: state.tasks }),
  }));
  await page.route(/\/Services\/Reports\.svc\/GetMyReportsList/, route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ d: [] }),
  }));
  await page.route(/\/Services\/Feed\.svc\/GetFeedItems(?:\?|$)/, route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ d: state.news }),
  }));
  await page.route(/\/Services\/Calendar\.svc\/GetCalendarEventsByUser/, route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ d: [] }),
  }));
}

function evalInPage<T>(page: Page, expression: string): Promise<T> {
  return page.evaluate(expression) as Promise<T>;
}

async function primeQuietly(page: Page): Promise<void> {
  const count = await evalInPage<number>(page, `(async () => { await checkNotifications(); return notifyState.items.length; })()`);
  expect(count, 'first check should learn existing items without listing them').toBe(0);
  expect(await page.locator('.toast').count()).toBe(0);
}

async function freshCheck(page: Page): Promise<FreshInfo[]> {
  return evalInPage<FreshInfo[]>(page, `(async () => {
    const fresh = await runNotificationCheck();
    return fresh.map(i => ({ kind: i.kind, title: i.title, body: i.body, target: i.target || null }));
  })()`);
}

async function storedItems(page: Page): Promise<FreshInfo[]> {
  return evalInPage<FreshInfo[]>(page, `notifyState.items.map(i => ({ kind: i.kind, title: i.title, body: i.body, target: i.target || null }))`);
}

async function setNotifySettings(page: Page, patch: Record<string, unknown>): Promise<void> {
  await evalInPage<boolean>(page, `(() => { Object.assign(settings.notify, ${JSON.stringify(patch)}); return true; })()`);
}

test.describe('notifications from more sources', () => {
  test('primes quietly, then announces a due-soon task and an overdue task once', async ({ page }) => {
    const state: FeedState = {
      tasks: [makeTask(8000, 'Existing homework', '2026-12-24T09:00:00')],
      news: [],
    };
    await stubServices(page, state);
    await openApp(page);
    await evalInPage<void>(page, `(() => {
      window.__sfxCalls = 0;
      window.__origSfx = sfx;
      sfx = () => { window.__sfxCalls++; };
    })()`);
    await primeQuietly(page);

    state.tasks.push(
      makeTask(8001, 'Essay draft', '2026-12-21T20:00:00'),
      makeTask(8002, 'Lab report', '2026-12-20T09:00:00'),
    );
    const fresh = await freshCheck(page);
    expect(fresh.map(i => i.title).sort()).toEqual(['Overdue task: Lab report', 'Task due soon: Essay draft']);
    expect(fresh.every(i => i.kind === 'task')).toBe(true);
    expect(fresh.every(i => i.target?.type === 'task' && i.target.id)).toBe(true);
    expect(fresh.map(i => i.body).join(' | ')).toContain('8A Mathematics');
    expect(fresh.map(i => i.body).join(' | ')).toContain('Overdue by');
    expect(await evalInPage<number>(page, 'window.__sfxCalls')).toBe(1);

    await expect(page.locator('.toast')).toBeVisible();
    await expect(page.locator('.toast')).toContainText('2 new notifications');
    await expect(page.locator('.bell-badge')).toBeVisible();
    await expect(page.locator('.bell-badge')).toHaveText('2');

    const again = await freshCheck(page);
    expect(again).toEqual([]);
    expect(await storedItems(page)).toHaveLength(2);

    await page.waitForTimeout(500);
    const saved = await evalInPage<{ primed?: boolean; items?: unknown[] }>(page,
      `(async () => (await browser.storage.local.get('notifications')).notifications)()`);
    expect(saved.primed).toBe(true);
    expect(saved.items).toHaveLength(2);
  });

  test('notifies about a new grade and new school news, then opens their targets', async ({ page }) => {
    const state: FeedState = {
      tasks: [makeTask(8201, 'Trigonometry test', '2026-12-24T09:00:00', { grade: 82 })],
      news: [newsItem(6001, 'Old news')],
    };
    await stubServices(page, state);
    await openApp(page);
    await primeQuietly(page);

    state.tasks[0] = makeTask(8201, 'Trigonometry test', '2026-12-24T09:00:00', { grade: 91 });
    state.news.push(newsItem(6002, 'Excursion approved'));
    const fresh = await freshCheck(page);
    expect(fresh.map(i => i.kind).sort()).toEqual(['grade', 'news']);
    expect(fresh.find(i => i.kind === 'grade')?.title).toBe('New grade: 91% in Mathematics');
    expect(fresh.find(i => i.kind === 'grade')?.body).toContain('Trigonometry test');
    expect(fresh.find(i => i.kind === 'news')?.title).toBe('New school news');
    expect(fresh.find(i => i.kind === 'news')?.body).toBe('Excursion approved · School Office');
    expect(fresh.find(i => i.kind === 'grade')?.target).toMatchObject({ type: 'task', id: '8201' });
    expect(fresh.find(i => i.kind === 'news')?.target).toMatchObject({ type: 'news', id: '6002' });
    await expect(page.locator('.toast')).toContainText('2 new notifications');

    expect(await freshCheck(page)).toEqual([]);

    // Both targets open from the Notifications page.
    await page.locator('.nav-item[data-id="notifications"]:visible').first().click();
    await expect(page.locator('.notify-row')).toHaveCount(2);
    await page.locator('.notify-row').filter({ hasText: 'New school news' }).click();
    await expect(page.locator('.feed-item').filter({ hasText: 'Excursion approved' }).first()).toBeVisible();
    await page.locator('.nav-item[data-id="notifications"]:visible').first().click();
    await expect(page.locator('.notify-row').filter({ hasText: 'New grade' })).toBeVisible();
    await page.locator('.notify-row').filter({ hasText: 'New grade' }).click();
    await expect(page.locator('.task[data-task-id="8201"]')).toBeVisible();
    await expect(page.locator('.win.tw-win')).toBeVisible();
    await expect(page.locator('.win.tw-win')).toContainText('Trigonometry test');
    await page.keyboard.press('Escape');
    await expect(page.locator('.win')).toHaveCount(0);
  });

  test('source toggles suppress each source independently', async ({ page }) => {
    const state: FeedState = { tasks: [], news: [] };
    await stubServices(page, state);
    await openApp(page);
    await primeQuietly(page);

    await setNotifySettings(page, { dueTasks: false, grades: false, news: false });
    state.tasks.push(
      makeTask(8301, 'Toggled due task', '2026-12-21T20:00:00'),
      makeTask(8302, 'Toggled graded task', '2026-12-24T09:00:00', { grade: 95 }),
    );
    state.news.push(newsItem(6003, 'Toggled news'));
    expect(await freshCheck(page)).toEqual([]);
    expect(await storedItems(page)).toHaveLength(0);

    await setNotifySettings(page, { dueTasks: true });
    let fresh = await freshCheck(page);
    expect(fresh.map(i => i.title)).toEqual(['Task due soon: Toggled due task']);
    expect(fresh[0]?.kind).toBe('task');

    await setNotifySettings(page, { grades: true });
    fresh = await freshCheck(page);
    expect(fresh.map(i => i.title)).toEqual(['New grade: 95% in Mathematics']);

    await setNotifySettings(page, { news: true });
    fresh = await freshCheck(page);
    expect(fresh.map(i => i.title)).toEqual(['New school news']);
    expect(fresh[0]?.body).toBe('Toggled news · School Office');

    expect(await freshCheck(page)).toEqual([]);
    expect(await storedItems(page)).toHaveLength(3);
  });

  test('quiet hours suppress sound, toast and desktop alerts but keep the bell item', async ({ page }) => {
    const state: FeedState = { tasks: [], news: [] };
    await stubServices(page, state);
    await openApp(page);
    await evalInPage<void>(page, `(() => {
      window.__sfxCalls = 0;
      window.__origSfx = sfx;
      sfx = () => { window.__sfxCalls++; };
      window.__sentNotifications = [];
      const orig = browser.runtime.sendMessage.bind(browser.runtime);
      browser.runtime.sendMessage = msg => {
        if (msg && msg.type === 'showNotification') {
          window.__sentNotifications.push(msg);
          return Promise.resolve({ ok: true });
        }
        return orig(msg);
      };
    })()`);
    await primeQuietly(page);

    const quiet = await evalInPage<{ cross: boolean[]; same: boolean; off: boolean }>(page, `(() => {
      Object.assign(settings.notify, { quiet: true, quietStart: '22:00', quietEnd: '07:00' });
      const at = (h, m) => notifyInQuietHours(new Date(2026, 11, 21, h, m));
      const cross = [at(23, 0), at(6, 59), at(7, 0), at(12, 0)];
      settings.notify.quietStart = '22:00'; settings.notify.quietEnd = '22:00';
      const same = notifyInQuietHours(new Date(2026, 11, 21, 22, 0));
      settings.notify.quiet = false;
      const off = notifyInQuietHours(new Date(2026, 11, 21, 23, 0));
      return { cross, same, off };
    })()`);
    expect(quiet).toEqual({ cross: [true, true, false, false], same: false, off: false });

    // 09:00 fixed clock is inside 08:00..10:00.
    await setNotifySettings(page, { quiet: true, quietStart: '08:00', quietEnd: '10:00', browser: true });
    state.tasks.push(makeTask(8401, 'Quiet task', '2026-12-21T20:00:00'));
    let fresh = await freshCheck(page);
    expect(fresh).toHaveLength(1);
    expect(fresh[0]?.title).toBe('Task due soon: Quiet task');
    expect(await storedItems(page)).toHaveLength(1);
    expect(await evalInPage<number>(page, 'window.__sfxCalls')).toBe(0);
    expect(await evalInPage<unknown[]>(page, 'window.__sentNotifications')).toEqual([]);
    expect(await page.locator('.toast').count()).toBe(0);
    await expect(page.locator('.bell-badge')).toBeVisible();
    await expect(page.locator('.bell-badge')).toHaveText('1');

    // Outside quiet hours the same kind of alert speaks, toasts and sends a desktop notification.
    await setNotifySettings(page, { quietStart: '20:00', quietEnd: '22:00', browser: true });
    state.tasks.push(makeTask(8402, 'After quiet task', '2026-12-21T21:00:00'));
    fresh = await freshCheck(page);
    expect(fresh).toHaveLength(1);
    expect(fresh[0]?.title).toBe('Task due soon: After quiet task');
    expect(await evalInPage<number>(page, 'window.__sfxCalls')).toBe(1);
    const sent = await evalInPage<Array<{ type: string; title: string; body: string }>>(page, 'window.__sentNotifications');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: 'showNotification', title: 'Task due soon: After quiet task' });
    await expect(page.locator('.toast')).toBeVisible();
    await expect(page.locator('.toast')).toContainText('Task due soon: After quiet task');
  });

  test('notification settings in the Customise drawer update and survive a reload', async ({ page }) => {
    const state: FeedState = { tasks: [], news: [] };
    await stubServices(page, state);
    await openApp(page);
    await openCustomise(page, 'Notifications');

    const gradesBox = page.locator('.bc-customise label.row.check').filter({ hasText: 'New grades' }).locator('input');
    await expect(gradesBox).toBeChecked();
    await gradesBox.uncheck();

    const quietBox = page.locator('.bc-customise label.row.check').filter({ hasText: 'Quiet hours' }).locator('input');
    await quietBox.check();

    const start = (await settingsRow(page, 'Quiet hours start')).locator('input[type="time"]');
    const end = (await settingsRow(page, 'Quiet hours end')).locator('input[type="time"]');
    await start.fill('21:30');
    await end.fill('06:45');
    await expect(start).toHaveValue('21:30');
    await expect(end).toHaveValue('06:45');

    const desktopBox = page.locator('.bc-customise label.row.check').filter({ hasText: 'Show desktop notifications' }).locator('input');
    await desktopBox.check();
    await expect(desktopBox).toBeChecked();

    await closeCustomise(page);
    await page.waitForTimeout(500);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await openCustomise(page, 'Notifications');

    await expect(page.locator('.bc-customise label.row.check').filter({ hasText: 'New grades' }).locator('input')).not.toBeChecked();
    await expect(page.locator('.bc-customise label.row.check').filter({ hasText: 'Quiet hours' }).locator('input')).toBeChecked();
    await expect((await settingsRow(page, 'Quiet hours start')).locator('input[type="time"]')).toHaveValue('21:30');
    await expect((await settingsRow(page, 'Quiet hours end')).locator('input[type="time"]')).toHaveValue('06:45');
    await expect(page.locator('.bc-customise label.row.check').filter({ hasText: 'Show desktop notifications' }).locator('input')).toBeChecked();
  });
});
