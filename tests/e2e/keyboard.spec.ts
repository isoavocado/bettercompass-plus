import { test, expect } from '@playwright/test';
import { deepActive, gotoPage, openApp } from './helpers';

async function activeInside(page: Parameters<typeof deepActive>[0], selector: string): Promise<boolean> {
  return page.evaluate((sel) => {
    const root = document.getElementById('cct-tt-host')?.shadowRoot;
    const box = root?.querySelector(sel);
    const active = root?.activeElement;
    return !!(box && active && box.contains(active));
  }, selector);
}

test.describe('keyboard and focus', () => {
  test('Customise panel pushes the page aside, stays non-modal, closes on Escape and restores focus', async ({ page }) => {
    await openApp(page);
    const trigger = page.locator('.customise-btn');
    await trigger.focus();
    const shellWidth = () => page.evaluate(() => document.getElementById('cct-tt-host')?.shadowRoot?.querySelector('.shell')?.getBoundingClientRect().width ?? 0);
    const before = await shellWidth();
    await trigger.click();
    const dialog = page.locator('.bc-customise');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('role', 'dialog');
    await expect(dialog).toHaveAttribute('aria-modal', 'false');
    await expect(dialog).toHaveAttribute('aria-label', 'Customise BetterCompass');

    // The drawer is a side panel: the page shifts left, stays interactive and gets no scrim.
    await expect.poll(shellWidth).toBeLessThan(before - 400);
    await expect.poll(async () => (await deepActive(page)).cls).toContain('bc-dialog');
    const panelState = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      const overlay = root?.querySelector('.bc-customise-overlay') as HTMLElement | null;
      const cs = overlay ? getComputedStyle(overlay) : null;
      return {
        hostAttr: document.getElementById('cct-tt-host')?.hasAttribute('data-customise-open'),
        pointerEvents: cs?.pointerEvents,
        background: cs?.backgroundColor,
        othersInert: [...(root?.children ?? [])].filter(n => !n.classList.contains('bc-customise-overlay')).some(n => (n as HTMLElement).inert),
      };
    });
    expect(panelState).toEqual({ hostAttr: true, pointerEvents: 'none', background: 'rgba(0, 0, 0, 0)', othersInert: false });

    // The page behind is still usable while settings are open.
    await page.locator('.nav-item[data-id="news"]:visible').first().click();
    await expect(page.locator('.news-columns')).toBeVisible();
    await expect(dialog).toBeVisible();

    // A dialog opened above the panel takes Escape first; the panel stays open.
    await page.keyboard.press('Control+k');
    await expect(page.locator('.bc-palette')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.bc-palette')).toHaveCount(0);
    await expect(dialog).toBeVisible();

    // Escape in a page popup (notifications) closes the popup, not the settings panel.
    await page.locator('.bell-btn').click();
    await expect(page.locator('.notify-dropdown')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.notify-dropdown')).toHaveCount(0);
    await expect(dialog).toBeVisible();

    // Focus inside the panel: Escape closes it.
    await dialog.locator('.set-tab').first().click();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(await activeInside(page, '.customise-btn')).toBe(true);
    await expect.poll(async () => page.evaluate(() => document.getElementById('cct-tt-host')?.hasAttribute('data-customise-open'))).toBe(false);
    await expect.poll(shellWidth).toBeGreaterThan(before - 20);
  });

  test('command palette opens from the keyboard, traps focus and restores it', async ({ page }) => {
    await openApp(page);
    await page.locator('.nav-item[data-id="home"]:visible').first().focus();
    await page.keyboard.press('Control+k');
    const palette = page.locator('.bc-palette');
    await expect(palette).toBeVisible();
    await expect(page.locator('.bc-palette-input')).toBeFocused();
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      expect(await activeInside(page, '.bc-palette')).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(palette).toHaveCount(0);
    expect(await activeInside(page, '.nav .nav-item[data-id="home"]')).toBe(true);
  });

  test('floating window is an accessible modal, closes on Escape and restores focus', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'timetable');
    const card = page.locator('.tt-card').first();
    await expect(card).toBeVisible();
    await card.click();
    const win = page.locator('.win');
    await expect(win).toBeVisible();
    await expect(win).toHaveAttribute('role', 'dialog');
    await expect(win).toHaveAttribute('aria-modal', 'true');
    await expect(win).toHaveAttribute('aria-labelledby', /bc-win-title-/);
    const closeBtn = win.locator('.win-bar > button[aria-label="Close window"]');
    await expect(closeBtn).toBeVisible();
    const outerInert = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      return [...(root?.children ?? [])].filter(n => !n.classList.contains('win') && !n.classList.contains('win-scrim')).every(n => (n as HTMLElement).inert === true);
    });
    expect(outerInert).toBe(true);

    await expect(win.locator('.win-split')).toHaveAttribute('role', 'separator');
    const handle = win.locator('.win-split');
    await expect(handle).toHaveAttribute('tabindex', '0');
    await handle.focus();
    await expect(handle).toBeFocused();
    expect(await activeInside(page, '.win')).toBe(true);
    const before = Number(await handle.getAttribute('aria-valuenow'));
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => Number(await handle.getAttribute('aria-valuenow'))).not.toBe(before);
    const after = Number(await handle.getAttribute('aria-valuenow'));
    expect(after).toBeGreaterThan(before);

    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      expect(await activeInside(page, '.win')).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(win).toHaveCount(0);
    const outerRestored = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      return [...(root?.children ?? [])].every(n => (n as HTMLElement).inert === false);
    });
    expect(outerRestored).toBe(true);
    await expect.poll(async () => (await deepActive(page)).cls).toContain('tt-card');
  });

  test('clicking outside an open window closes it and restores the page', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'classes');
    const card = page.locator('.class-card').first();
    await expect(card).toBeVisible();
    await card.click();
    const win = page.locator('.win');
    await expect(win).toBeVisible();
    await win.locator('.win-titles').click();
    await expect(win).toBeVisible();
    await page.mouse.click(80, 420);
    await expect(win).toHaveCount(0);
    await expect.poll(async () => (await deepActive(page)).cls).toContain('class-card');
  });

  test('stacked windows keep the page inert until the last one closes', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'tasks');
    const task = page.locator('.task').first();
    await expect(task).toBeVisible();
    await task.locator('.feed-title').click();
    await expect(page.locator('.win')).toHaveCount(1);
    await page.keyboard.press('Control+k');
    const input = page.locator('.bc-palette-input');
    await expect(input).toBeVisible();
    await input.fill('Swimming carnival');
    // The event result (exact title), not the news post "Swimming carnival results".
    const result = page.locator('.bc-palette-result').filter({ has: page.locator('.bc-palette-title', { hasText: /^Swimming carnival$/ }) }).first();
    await expect(result).toBeVisible();
    await result.click();
    await expect(page.locator('.win')).toHaveCount(2);

    // Close the lower window while the top one stays open.
    await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      const lower = root?.querySelectorAll('.win')[0];
      const close = lower?.querySelector('.win-bar > button[aria-label="Close window"]') as HTMLElement | null;
      close?.click();
    });
    await expect(page.locator('.win')).toHaveCount(1);
    await expect.poll(() => page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      const wins = [...(root?.querySelectorAll('.win') ?? [])];
      const top = wins[wins.length - 1] as HTMLElement | undefined;
      const others = [...(root?.children ?? [])].filter(n => !n.classList.contains('win') && !n.classList.contains('win-scrim'));
      return !!top && top.inert === false && others.length > 0 && others.every(n => (n as HTMLElement).inert === true);
    })).toBe(true);

    await page.keyboard.press('Escape');
    await expect(page.locator('.win')).toHaveCount(0);
    const restored = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      return [...(root?.children ?? [])].every(n => (n as HTMLElement).inert === false);
    });
    expect(restored).toBe(true);
  });

  test('photo viewer traps focus, makes the page inert and restores focus', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'staff');
    const zoom = page.locator('.zoomable').first();
    if (!(await zoom.isVisible().catch(() => false))) {
      test.skip(true, 'mock staff photos did not load in this run');
      return;
    }
    await zoom.focus();
    await zoom.click();
    const viewer = page.locator('.pv');
    await expect(viewer).toBeVisible();
    await expect(viewer).toHaveAttribute('role', 'dialog');
    await expect(viewer).toHaveAttribute('aria-modal', 'true');
    const outerInert = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      return [...(root?.children ?? [])].filter(n => !n.classList.contains('pv')).every(n => (n as HTMLElement).inert === true);
    });
    expect(outerInert).toBe(true);
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Tab');
      expect(await activeInside(page, '.pv')).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
    expect(await activeInside(page, '.zoomable')).toBe(true);
  });

  test('notification dropdown closes on Escape and restores focus', async ({ page }) => {
    await openApp(page);
    const bell = page.locator('.bell-btn');
    await bell.click();
    await expect(page.locator('.notify-dropdown')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.notify-dropdown')).toHaveCount(0);
    expect(await activeInside(page, '.bell-btn')).toBe(true);
  });

  test('More menu for hidden pages closes on Escape and restores focus', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('bcPreviewStorageV1', JSON.stringify({ settings: { nav: { hidden: ['news'] } } }));
    });
    await openApp(page);
    const more = page.locator('.nav-more-btn');
    await expect(more).toBeVisible();
    await more.click();
    await expect(page.locator('.nav-more')).toHaveClass(/open/);
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.nav-more-item[data-id="news"]')).toBeVisible();
    await expect(page.locator('.nav-more-item[data-id="news"]')).toHaveAttribute('role', 'menuitem');
    await page.keyboard.press('Escape');
    await expect(page.locator('.nav-more')).not.toHaveClass(/open/);
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(await activeInside(page, '.nav-more-btn')).toBe(true);
  });
});
