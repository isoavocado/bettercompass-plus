import { expect, type Page } from '@playwright/test';

// The browser context runs in Australia/Melbourne (playwright.config.ts). Use an explicit offset so
// the Node process timezone (UTC on CI runners) does not shift the fixed clock to another hour.
export const FIXED_TIME = new Date('2026-12-21T09:00:00+11:00');
// Screenshot tests pin a font that exists on developer Linux machines and on the CI runner
// (Playwright installs fonts-liberation), so glyph widths match on every machine.
export async function pinSnapshotFont(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.getElementById('cct-tt-host')?.style.setProperty('--font', '"Liberation Sans", system-ui, sans-serif');
  });
}

export async function openApp(page: Page, path = '/'): Promise<void> {
  await page.clock.setFixedTime(FIXED_TIME);
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.appbar')).toBeVisible();
  await expect(page.locator('.nav-item[data-id="home"]').first()).toBeAttached();
  await page.waitForTimeout(400);
}

export async function gotoPage(page: Page, id: string): Promise<void> {
  const btn = page.locator(`.nav-item[data-id="${id}"]:visible`).first();
  if (!(await btn.isVisible().catch(() => false))) {
    await page.locator('.nav-more-btn').click();
    await page.locator(`.nav-more .nav-item[data-id="${id}"]`).click();
  } else if (!(await btn.evaluate(el => el.classList.contains('active')))) {
    // The active item is covered by the draggable accent pill (which re-opens it on release).
    await btn.click();
  }
  await page.waitForTimeout(650);
}

export async function openCustomise(page: Page, tab?: string): Promise<void> {
  await page.locator('.customise-btn').click();
  await expect(page.locator('.bc-customise')).toBeVisible();
  if (tab) await selectSettingsTab(page, tab);
  await page.waitForTimeout(200);
}

export async function selectSettingsTab(page: Page, label: string): Promise<void> {
  const btn = page.locator('.set-tab').filter({ hasText: label }).first();
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await page.waitForTimeout(150);
}

export async function closeCustomise(page: Page): Promise<void> {
  await page.locator('.bc-drawer-foot .btn', { hasText: 'Done' }).click();
  await expect(page.locator('.bc-customise')).toHaveCount(0);
  await page.waitForTimeout(100);
}

export async function settingsRow(page: Page, label: string) {
  return page.locator('.bc-customise .set-row').filter({ has: page.locator('span', { hasText: label }) }).first();
}

export async function deepActive(page: Page): Promise<{ tag: string; cls: string; label: string; text: string }> {
  return page.evaluate(() => {
    const host = document.getElementById('cct-tt-host');
    let active: Element | null = host?.shadowRoot?.activeElement ?? null;
    if (!active) {
      let el = document.activeElement as Element | null;
      while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
      active = el;
    }
    return {
      tag: active?.tagName ?? '',
      cls: typeof active?.className === 'string' ? active.className : '',
      label: active?.getAttribute('aria-label') ?? '',
      text: (active?.textContent ?? '').trim().slice(0, 50),
    };
  });
}

export async function previewErrors(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __previewErrors?: string[] }).__previewErrors ?? []);
}

export async function hostSetting(page: Page, name: string): Promise<string | null> {
  return page.evaluate((attr) => document.getElementById('cct-tt-host')?.getAttribute(attr) ?? null, name);
}

