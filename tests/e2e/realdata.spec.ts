import { test, expect } from '@playwright/test';
import { gotoPage, openApp, previewErrors } from './helpers';

// Dates in this mock are Melbourne local time (AEDT in December); keep the offset explicit so the
// Node process timezone (UTC on CI runners) does not move them.
const wcf = (iso: string) => `/Date(${new Date(`${iso}+11:00`).getTime()})/`;

test.describe('real Compass payload variants', () => {
  test('events and clubs accept alternate field names, WCF dates and place fields', async ({ page }) => {
    await page.route(/\/Services\/ActionCentre\.svc\/GetEvents/, route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({
        d: {
          Events: [{
            id: 77, title: 'Sports carnival',
            startDate: wcf('2026-12-22T10:00:00'),
            locationName: 'Hall',
            sessions: [{ start: wcf('2026-12-22T10:00:00'), finish: wcf('2026-12-22T11:00:00'), place: 'Library' }],
            about: 'Bring a hat.', dress: 'House colours', bring: 'Water bottle',
            cost: '12.5', paid: 5, requiresPayment: true, canConsent: false, goingCount: '12', optIn: true,
          }],
        },
      }),
    }));
    await page.route(/\/Services\/ActionCentre\.svc\/GetPastEvents/, route => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ d: [] }),
    }));
    await page.route(/\/Services\/ActionCentre\.svc\/GetUpcomingClubs/, route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({
        d: {
          Clubs: [{
            clubId: 501, clubName: 'Chess club', nextSession: wcf('2026-12-23T15:00:00'),
            locationName: 'Room 12', description: 'Meets weekly',
          }],
        },
      }),
    }));

    await openApp(page);
    await gotoPage(page, 'events');
    await expect(page.locator('.ev-row')).toHaveCount(1);
    await page.locator('.ev-row').first().click();
    const win = page.locator('.win');
    await expect(win).toContainText('Sports carnival');
    await expect(win).toContainText('Library');
    await expect(win).toContainText('House colours');
    await expect(win).toContainText('Water bottle');
    await expect(win).toContainText('Bring a hat.');
    await expect(win).toContainText('Students going');
    await expect(win).toContainText('12');
    await page.keyboard.press('Escape');
    await expect(win).toHaveCount(0);

    await page.locator('.tabs .btn', { hasText: 'Clubs' }).click();
    await expect(page.locator('.ev-row')).toHaveCount(1);
    await expect(page.locator('.ev-row').first()).toContainText('Chess club');
    await page.locator('.ev-row').first().click();
    await expect(page.locator('.win')).toContainText('Chess club');
    await expect(page.locator('.win')).toContainText('Room 12');
    await expect(page.locator('.win')).toContainText('Meets weekly');
    expect(await previewErrors(page)).toEqual([]);
  });

  test('reports accept title/user variants and queue an object session id', async ({ page }) => {
    let queueCalls = 0;
    await page.route(/\/Services\/Reports\.svc\/GetMyReportsList/, route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({
        d: [{
          cycleId: 101, schoolId: 7, schoolName: 'Demo High', title: 'Semester 1 Report',
          userId: 9876, l: '', canDownload: true, asyncDownload: true,
        }],
      }),
    }));
    await page.route(/\/Services\/LongRunningFileRequest\.svc\/QueueTask/, route => {
      queueCalls++;
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ d: { generationSessionId: '12345678-abcd-1234-abcd-1234567890ab' } }),
      });
    });

    await openApp(page);
    await gotoPage(page, 'reports');
    const row = page.locator('.rep-row').filter({ hasText: 'Semester 1 Report' });
    await expect(row).toBeVisible();
    await expect(row).toContainText('Demo High');
    await page.evaluate(() => {
      const w = window as unknown as { __opened?: string[]; open: (..._args: (string | URL | undefined)[]) => Window | null };
      w.__opened = [];
      w.open = (url?: string | URL) => { w.__opened!.push(String(url)); return null; };
    });
    await row.locator('.btn.primary').click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __opened?: string[] }).__opened?.length ?? 0)).toBe(1);
    const opened = await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened[0]);
    const url = new URL(opened!, 'https://school.compass.education');
    expect(url.pathname).toBe('/Services/Reports/Download');
    expect(url.searchParams.get('cycleId')).toBe('101');
    expect(url.searchParams.get('schoolId')).toBe('7');
    expect(url.searchParams.get('userId')).toBe('9876');
    expect(url.searchParams.get('generationSessionId')).toBe('12345678-abcd-1234-abcd-1234567890ab');
    expect(queueCalls).toBe(1);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('reports fail cleanly when the queue reply has no usable session id', async ({ page }) => {
    let queueCalls = 0;
    await page.route(/\/Services\/Reports\.svc\/GetMyReportsList/, route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({
        d: [{ cycleId: 102, schoolId: 7, userIdForSchool: 555, t: 'Bad queue report', canDownload: true, l: '' }],
      }),
    }));
    await page.route(/\/Services\/LongRunningFileRequest\.svc\/QueueTask/, route => {
      queueCalls++;
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ d: { unexpected: true } }),
      });
    });

    await openApp(page);
    await gotoPage(page, 'reports');
    await page.evaluate(() => {
      const w = window as unknown as { __opened?: string[]; open: (..._args: (string | URL | undefined)[]) => Window | null };
      w.__opened = [];
      w.open = (url?: string | URL) => { w.__opened!.push(String(url)); return null; };
    });
    const btn = page.locator('.rep-row').filter({ hasText: 'Bad queue report' }).locator('.btn.primary');
    await btn.click();
    await expect.poll(() => queueCalls).toBeGreaterThanOrEqual(2);
    await expect(btn).toHaveText('Download');
    expect(await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened)).toEqual([]);
  });

  test('docs preview follows the reply MIME type instead of the file extension', async ({ page }) => {
    await page.route(/\/Services\/Wiki\.svc\/GetSchoolDocumentationNode/, route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({
        d: {
          id: 1, name: 'School documents', type: 0,
          children: [{
            id: 11, name: 'Forms', type: 1,
            children: [
              { id: 111, name: 'page.pdf', type: 4, content: { fileAssetId: 'a1', filename: 'page.pdf' } },
              { id: 112, name: 'poster.png', type: 4, content: { fileAssetId: 'a2', filename: 'poster.png' } },
            ],
          }],
        },
      }),
    }));
    await page.route(/\/Services\/FileAssets\.svc\/DownloadFile/, route => {
      const id = new URL(route.request().url()).searchParams.get('id');
      if (id === 'a1') return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>HTML mislabeled as PDF</p>' });
      return route.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4 test' });
    });

    await openApp(page);
    await gotoPage(page, 'docs');
    await page.locator('.doc-list .doc-file').filter({ hasText: 'page.pdf' }).click();
    await expect(page.locator('.doc-stage .doc-text')).toContainText('HTML mislabeled as PDF');
    await expect(page.locator('.doc-stage .doc-frame')).toHaveCount(0);
    await page.locator('.doc-tree .res-file').filter({ hasText: 'poster.png' }).click();
    await expect(page.locator('.doc-stage .doc-frame')).toBeVisible();
    await expect(page.locator('.doc-stage .doc-text')).toHaveCount(0);
    expect(await previewErrors(page)).toEqual([]);
  });
});
