import { test, expect, type Page } from '@playwright/test';
import { gotoPage, openApp, previewErrors } from './helpers';

declare const healthLog: { entries: any[] };
declare const healthOriginal: { entries: any[] };
declare const healthRecordExternal: (..._args: [string, string, unknown]) => void;
declare const healthPrune: (..._args: [number?, boolean?]) => number;
declare const healthShape: (..._args: [string, unknown, number, boolean]) => { state: string; notes: string[] };
declare const healthExport: (..._args: []) => unknown;
declare const healthEntryText: (..._args: [unknown, { redact?: boolean }?]) => string;

async function seedRequest(page: Page, label: string, url: string, data: unknown): Promise<void> {
  await page.evaluate(({ label, url, data }) => {
    healthRecordExternal(label, url, { data });
  }, { label, url, data });
}

test.describe('Health check log', () => {
  test('clears requests and original-view entries older than one hour', async ({ page }) => {
    await openApp(page);
    await page.evaluate(() => { healthLog.entries.length = 0; healthOriginal.entries.length = 0; });
    await seedRequest(page, 'Staff', '/Services/User.svc/GetAllStaffWithoutActiveAt', { d: [] });
    await seedRequest(page, 'Learning tasks', '/Services/LearningTasks.svc/GetAllLearningTasksByUserId', { d: [] });
    const counts = await page.evaluate(() => {
      healthLog.entries[0].time = Date.now() - 2 * 60 * 60 * 1000;       // Learning tasks: old
      healthLog.entries[1].time = Date.now() - 59 * 60 * 1000;            // Staff: fresh
      healthOriginal.entries.unshift(
        { path: '/Services/Old', endpoint: '/Services/Old', label: 'Old', count: 1, duration: 5, lastAt: Date.now() - 2 * 60 * 60 * 1000 },
        { path: '/Services/Fresh', endpoint: '/Services/Fresh', label: 'Fresh', count: 1, duration: 5, lastAt: Date.now() - 10 * 60 * 1000 },
      );
      healthPrune();
      return { log: healthLog.entries.map(e => e.label), original: healthOriginal.entries.map(e => e.path) };
    });
    expect(counts).toEqual({ log: ['Staff'], original: ['/Services/Fresh'] });

    await gotoPage(page, 'health');
    await expect(page.locator('.health-privacy')).toContainText('clear automatically after 1 hour');
    await expect(page.locator('.health-list .health-row')).toHaveCount(1);
    await expect(page.locator('.health-list')).toContainText('Staff');
    await expect(page.locator('.health-list')).not.toContainText('Learning tasks');
    await expect(page.locator('.health-original')).toContainText('/Services/Fresh');
    await expect(page.locator('.health-original')).not.toContainText('/Services/Old');

    await page.evaluate(() => {
      healthOriginal.entries[0].lastAt = Date.now() - 61 * 60 * 1000;
      healthPrune();
    });
    expect(await page.evaluate(() => healthOriginal.entries.length)).toBe(0);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('shape checks cover clubs, report rows and report queue replies', async ({ page }) => {
    await openApp(page);
    const shapes = await page.evaluate(() => ({
      clubsOk: healthShape('Clubs', { d: [] }, 200, true),
      clubBad: healthShape('Clubs', { d: [{ name: 'No id' }] }, 200, true),
      reportBad: healthShape('Reports list', { d: [{ cycleId: 1, t: 'Report' }] }, 200, true),
      queueOk: healthShape('Report queue', { d: { generationSessionId: '12345678-abcd' } }, 200, true),
      queueBad: healthShape('Report queue', { d: { foo: 'bar' } }, 200, true),
    }));
    expect(shapes.clubsOk.state).toBe('ok');
    expect(shapes.clubBad.state).toBe('warn');
    expect(shapes.clubBad.notes.join(' ')).toContain('1 clubs have no id');
    expect(shapes.reportBad.state).toBe('warn');
    expect(shapes.reportBad.notes.join(' ')).toContain('no schoolId');
    expect(shapes.reportBad.notes.join(' ')).toContain('no userId');
    expect(shapes.queueOk.state).toBe('ok');
    expect(shapes.queueBad.state).toBe('warn');
    expect(shapes.queueBad.notes.join(' ')).toContain('session id');
  });

  test('endpoint tester sends a path on Compass, shows the reply and adds a log row', async ({ page }) => {
    await openApp(page);
    await page.evaluate(() => { healthLog.entries.length = 0; });
    await gotoPage(page, 'health');
    const tester = page.locator('.health-tester');
    await expect(tester).toBeVisible();
    const input = tester.locator('.health-tester-url');
    const method = tester.locator('.health-tester-method');
    const bodyWrap = tester.locator('.health-tester-body-wrap');
    const bodyInput = tester.locator('.health-tester-body-input');
    const preset = tester.locator('.health-tester-preset');
    await preset.selectOption('https://www.google.com/generate_204');
    await expect(input).toHaveValue('https://www.google.com/generate_204');
    await expect(method).toHaveValue('GET');
    await expect(bodyWrap).toBeHidden();

    // Compass endpoint presets fill the address, method and body.
    await preset.selectOption('compass:terms');
    await expect(input).toHaveValue('/Services/ReferenceDataCache.svc/GetAllTerms?sessionstate=readonly&page=1&start=0&limit=100');
    await expect(method).toHaveValue('GET');
    await expect(bodyWrap).toBeHidden();
    await expect(preset).toHaveValue('');
    await tester.locator('.health-tester-run').click();
    const result = tester.locator('.health-tester-result');
    await expect(result).toContainText('HTTP 200');
    await expect(result.locator('.health-tester-body')).toContainText('Term 1');
    await input.fill('/Services/ReferenceDataCache.svc/GetAllTerms?sessionstate=readonly');
    await tester.locator('.health-tester-run').click();
    await expect(result).toContainText('HTTP 200');
    await expect(result).toContainText('application/json');
    await expect(result.locator('.health-tester-body')).toContainText('Term 1');
    await expect(page.locator('.health-list .health-row').first()).toContainText('Endpoint tester');
    await expect(page.locator('.health-list .health-row').first()).toContainText('GetAllTerms');

    // POST with a JSON body reaches a service that GET cannot fetch.
    await method.selectOption('POST');
    await expect(bodyWrap).toBeVisible();
    await preset.selectOption('compass:calendar');
    await expect(input).toHaveValue('/Services/Calendar.svc/GetCalendarEventsByUser?sessionstate=readonly&ExcludeNonRelevantPd=true');
    await expect(method).toHaveValue('POST');
    await expect(bodyWrap).toBeVisible();
    await expect(bodyInput).toHaveValue(/"userId":1/);
    // OneRoster preset fills a GET path and hides the body box.
    await preset.selectOption('oneroster:oneroster-students');
    await expect(input).toHaveValue('/ims/oneroster/students');
    await expect(method).toHaveValue('GET');
    await expect(bodyWrap).toBeHidden();
    await method.selectOption('POST');
    await preset.selectOption('compass:calendar');
    await expect(bodyInput).toHaveValue(/"userId":1/);
    await input.fill('/Services/Calendar.svc/GetCalendarEventsByUser');
    const postBody = '{"userId":1,"startDate":"2026-12-21","endDate":"2026-12-21","password":"hunter2-secret"}';
    await bodyInput.fill(postBody);
    await bodyInput.press('Enter');
    await expect(bodyInput).toHaveValue(`${postBody}\n`);   // Enter adds a line, it does not send
    expect(await page.evaluate(() => healthLog.entries.length)).toBe(2);
    await bodyInput.fill(postBody);
    await tester.locator('.health-tester-run').click();
    await expect(result).toContainText('HTTP 200');
    await expect(result).toContainText('POST http://127.0.0.1');
    await expect(result.locator('.health-tester-body')).toContainText('Mathematics');
    const postRow = page.locator('.health-list .health-row').first();
    await expect(postRow).toContainText('Endpoint tester');
    await expect(postRow).toContainText('POST /Services/Calendar.svc/GetCalendarEventsByUser');
    await postRow.locator('.health-sum').click();
    await expect(postRow.locator('.health-detail')).toContainText('Sent');
    await expect(postRow.locator('.health-detail')).toContainText('userId');
    await expect(postRow.locator('.health-detail')).toContainText('[redacted]');
    await expect(postRow.locator('.health-detail')).not.toContainText('hunter2-secret');
    await method.selectOption('GET');
    await expect(bodyWrap).toBeHidden();

    await input.fill('ftp://example.com/file');
    await tester.locator('.health-tester-run').click();
    await expect(result).toContainText('Only http:// and https:// addresses can be tested.');
    expect(await page.evaluate(() => healthLog.entries.filter(e => e.label === 'Endpoint tester' && !e.ok).length)).toBe(1);

    await input.fill('');
    await tester.locator('.health-tester-run').click();
    await expect(result).toContainText('Type an endpoint address first.');
    expect(await page.evaluate(() => healthLog.entries.length)).toBe(4);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('export and copy text redact tokens, emails and secret fields', async ({ page }) => {
    await openApp(page);
    await seedRequest(
      page,
      'User details',
      'https://school.compass.education/Services/User.svc/GetUserDetailsBlobByUserId?token=SECRET-TOKEN-123',
      {
        userEmail: 'student@example.com',
        userFirstName: 'Ava',
        accessToken: 'tok-abc-999',
        nested: { password: 'hunter2-secret', contact: 'teacher@example.com', note: 'keep this' },
      },
    );
    const result = await page.evaluate(() => {
      const entry = healthLog.entries[0];
      const exported = JSON.stringify(healthExport());
      const copied = healthEntryText(entry, { redact: true });
      return { exported, copied };
    });
    for (const secret of ['SECRET-TOKEN-123', 'student@example.com', 'tok-abc-999', 'hunter2-secret', 'teacher@example.com']) {
      expect(result.exported).not.toContain(secret);
      expect(result.copied).not.toContain(secret);
    }
    expect(result.exported).toContain('Ava');
    expect(result.copied).toContain('keep this');
    expect(result.exported).toContain('[redacted]');
    expect(result.exported).toContain('[redacted email]');
    expect(await previewErrors(page)).toEqual([]);
  });
});
