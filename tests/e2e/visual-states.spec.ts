import { test, expect } from '@playwright/test';
import { FIXED_TIME, openApp, pinSnapshotFont, previewErrors } from './helpers';

const screenshotNote = 'body > div[style*="position:fixed"][style*="z-index:0"]';

test.describe('palette and flair visual states', () => {
  test('palette edge cases and flair modes match snapshots', async ({ page }) => {
    await openApp(page);
    const mask = [page.locator(screenshotNote)];
    const setState = async (palette: { mode: string; seedColour: string } | null, flair: string | null) => {
      await page.evaluate(({ palette, flair }) => {
        const appearance = {
          ...(palette ? { palette } : {}),
          ...(flair ? { flair } : {}),
        };
        // Use the preview's storage API so its in-memory copy and localStorage stay in sync.
        const w = window as unknown as { browser: { storage: { local: { set: (_values: unknown) => Promise<void> } } } };
        return w.browser.storage.local.set({ settings: { appearance } });
      }, { palette, flair });
      await page.clock.setFixedTime(FIXED_TIME);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('.appbar')).toBeVisible();
      await expect(page.locator('.nav-item[data-id="home"]').first()).toBeAttached();
      await pinSnapshotFont(page);
      await page.waitForTimeout(400);
    };

    const palettes: Array<[string, string, string]> = [
      ['white', '#ffffff', '#676767'],
      ['black', '#000000', '#3e3e3e'],
      ['grey', '#808080', '#555555'],
      ['pale-green', '#90ee90', '#1e7c26'],
      ['deep-green', '#006400', '#005b00'],
      ['vivid-blue', '#2951a5', '#1e4497'],
      ['muted-blue', '#72798a', '#4d5363'],
    ];
    for (const [name, seedColour, accent] of palettes) {
      await setState({ mode: 'colour', seedColour }, null);
      await expect.poll(() => page.evaluate(() => document.getElementById('cct-tt-host')?.style.getPropertyValue('--accent')), {
        message: `palette ${name} should be applied`,
      }).toBe(accent);
      await expect(page).toHaveScreenshot(`palette-${name}.png`, { mask });
    }

    for (const flair of ['bold', 'off']) {
      await setState(null, flair);
      await expect.poll(() => page.evaluate(() => document.getElementById('cct-tt-host')?.getAttribute('data-flair')), {
        message: `flair ${flair} should be applied`,
      }).toBe(flair);
      await expect(page).toHaveScreenshot(`flair-${flair}.png`, { mask });
    }
    expect(await previewErrors(page)).toEqual([]);
  });
});
