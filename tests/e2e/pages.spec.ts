import { test, expect } from '@playwright/test';
import { closeCustomise, gotoPage, openApp, openCustomise, pinSnapshotFont, previewErrors } from './helpers';

const screenshotNote = 'body > div[style*="position:fixed"][style*="z-index:0"]';

test.describe('pages and layout', () => {
  test('all main pages render without runtime errors', async ({ page }) => {
    await openApp(page);
    const pages = ['home', 'timetable', 'news', 'tasks', 'events', 'reports', 'notifications', 'staff', 'rooms', 'classes', 'attendance', 'docs', 'changelog', 'health'];
    for (const id of pages) {
      await gotoPage(page, id);
      const body = page.locator('.page-body');
      await expect(body, `${id} should render a page body`).toBeVisible();
      const text = (await body.innerText()).trim();
      expect(text.length, `${id} should show content`).toBeGreaterThan(10);
      const overflow = await page.evaluate(() => {
        const root = document.getElementById('cct-tt-host')?.shadowRoot;
        const el = root?.querySelector('.page') as HTMLElement | null;
        return el ? el.scrollWidth - el.clientWidth : 0;
      });
      expect(overflow, `${id} should not scroll sideways`).toBeLessThanOrEqual(4);
    }
    expect(await previewErrors(page)).toEqual([]);
  });

  test('title icon is vertically centred with the page title', async ({ page }) => {
    await openApp(page);
    const measure = async () => page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      const ico = root?.querySelector('.appbar-title .page-heading .ico') as HTMLElement | null;
      const h1 = root?.querySelector('.appbar-title h1') as HTMLElement | null;
      const svg = ico?.querySelector('svg') as SVGSVGElement | null;
      if (!ico || !h1 || !svg) return null;
      const a = ico.getBoundingClientRect(), b = h1.getBoundingClientRect(), s = svg.getBoundingClientRect();
      return {
        icoCy: a.top + a.height / 2, h1Cy: b.top + b.height / 2,
        svgCy: s.top + s.height / 2,
        iconHeight: s.height, headingHeight: b.height,
        titleText: h1.innerText.trim(),
      };
    });
    const desktop = await measure();
    expect(desktop).not.toBeNull();
    expect(Math.abs((desktop?.icoCy ?? 0) - (desktop?.h1Cy ?? 0)), 'desktop icon centre vs h1 centre').toBeLessThanOrEqual(1);
    expect(Math.abs((desktop?.svgCy ?? 0) - (desktop?.h1Cy ?? 0)), 'desktop svg centre vs h1 centre').toBeLessThanOrEqual(1);
    expect(desktop?.titleText).toContain('Home');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    const mobile = await measure();
    expect(mobile).not.toBeNull();
    expect(Math.abs((mobile?.icoCy ?? 0) - (mobile?.h1Cy ?? 0)), 'mobile icon centre vs h1 centre').toBeLessThanOrEqual(1);
  });

  test('mobile app bar fits at 390 px without overlap', async ({ page }) => {
    await openApp(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    await expect(page.locator('.appbar-title h1')).toBeVisible();
    await expect(page.locator('.app-search')).toBeVisible();
    await expect(page.locator('.customise-btn')).toBeVisible();
    await expect(page.locator('.appbar-brand')).toBeHidden();
    const layout = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      const appbar = root?.querySelector('.appbar') as HTMLElement | null;
      if (!appbar) return null;
      const box = (selector: string) => {
        const el = appbar.querySelector(selector) as HTMLElement | null;
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, width: r.width };
      };
      const buttons = [...appbar.querySelectorAll('.app-actions button')]
        .filter(el => getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0)
        .map(el => {
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right };
        });
      return {
        clientWidth: appbar.clientWidth, scrollWidth: appbar.scrollWidth,
        title: box('.appbar-title'), search: box('.app-search'), actions: box('.app-actions'), buttons,
        viewport: window.innerWidth,
      };
    });
    expect(layout).not.toBeNull();
    expect(layout!.scrollWidth, 'app bar does not scroll sideways').toBeLessThanOrEqual(layout!.clientWidth + 1);
    expect(layout!.title?.right ?? Infinity, 'title ends before search').toBeLessThanOrEqual((layout!.search?.left ?? 0) + 1);
    expect(layout!.search?.right ?? Infinity, 'search ends before actions').toBeLessThanOrEqual((layout!.actions?.left ?? 0) + 1);
    expect(layout!.search?.width ?? 0, 'search keeps usable width').toBeGreaterThan(90);
    expect(layout!.actions?.right ?? 0, 'actions fit inside the viewport').toBeLessThanOrEqual(layout!.viewport + 1);
    for (const button of layout!.buttons) {
      expect(button.right, 'each button fits inside the viewport').toBeLessThanOrEqual(layout!.viewport + 1);
    }
  });

  test('visual snapshots: home, timetable, news, tasks, customise, mobile home', async ({ page }, testInfo) => {
    await openApp(page);
    await pinSnapshotFont(page);
    const mask = [page.locator(screenshotNote)];
    await expect(page).toHaveScreenshot('home.png', { mask });

    await gotoPage(page, 'timetable');
    await page.waitForTimeout(500);
    await expect(page).toHaveScreenshot('timetable.png', { mask });

    await gotoPage(page, 'news');
    await page.locator('.feed-index-item').first().click();
    await page.waitForTimeout(300);
    await expect(page).toHaveScreenshot('news.png', { mask });

    await gotoPage(page, 'tasks');
    await page.waitForTimeout(300);
    await expect(page).toHaveScreenshot('tasks.png', { mask });

    await openCustomise(page, 'Appearance');
        await expect(page).toHaveScreenshot('customise.png', { mask });
    await closeCustomise(page);
    await gotoPage(page, 'home');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    await expect(page).toHaveScreenshot('mobile-home.png', { mask });
    expect(testInfo.project.name).toBe('chromium');
  });
});
