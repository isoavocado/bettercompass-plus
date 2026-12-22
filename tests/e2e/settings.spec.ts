import { test, expect } from '@playwright/test';
import {
  closeCustomise, gotoPage, hostSetting, openApp, openCustomise, previewErrors, selectSettingsTab, settingsRow,
} from './helpers';

test.describe('settings that do work', () => {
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
    await openCustomise(page, 'Liquid glass');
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
    await openCustomise(page, 'Liquid glass');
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

  test('page specific news split applies live, survives a reload, and layout changes need no reload', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'news');
    await openCustomise(page, 'Layout and pages');
    // News feed width is gone; the news feed / Chronicle split lives under Page specific settings.
    await expect(page.locator('.bc-customise .set-row').filter({ hasText: 'News feed width' })).toHaveCount(0);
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
    await expect(section.locator('.set-row .val')).toHaveText('70 / 30');

    // Changing the news layout re-renders the page behind the open drawer without a reload.
    await expect(page.locator('.feed-reader')).toBeVisible();
    const newsLayout = (await settingsRow(page, 'News feed layout')).locator('select');
    await newsLayout.selectOption('list');
    await expect.poll(async () => page.evaluate(() => document.getElementById('cct-tt-host')?.shadowRoot?.querySelectorAll('.feed-item').length ?? 0)).toBeGreaterThan(0);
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
    await expect(page.locator('.feed-reader')).toContainText(/medley/i);
    await openCustomise(page, 'Layout and pages');
    // Put the news feed into list layout first; reset must put the reading pane back live.
    const newsLayout = (await settingsRow(page, 'News feed layout')).locator('select');
    await newsLayout.selectOption('list');
    await expect.poll(async () => page.evaluate(() => document.getElementById('cct-tt-host')?.shadowRoot?.querySelectorAll('.feed-item').length ?? 0)).toBeGreaterThan(0);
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
      return !!root?.querySelector('.feed-reader') && /medley/i.test(root.querySelector('.feed-reader')?.textContent ?? '');
    })).toBe(true);
    const demoAfter = page.locator('.bc-customise label.row.check').filter({ hasText: 'Demo mode' }).locator('input');
    await expect(demoAfter).not.toBeChecked();
    await selectSettingsTab(page, 'Layout and pages');
    await expect(page.locator('.bc-customise section[data-id="page-specific-settings"] .set-row').filter({ hasText: 'News feed / Chronicle split' }).locator('input[type="range"]')).toHaveValue('50');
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
});
