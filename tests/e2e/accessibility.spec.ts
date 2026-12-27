import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { closeCustomise, deepActive, gotoPage, hostSetting, openApp, openCustomise, selectSettingsTab, settingsRow } from './helpers';

const PAGES = ['home', 'timetable', 'news', 'tasks', 'tools', 'events', 'reports', 'notifications', 'staff', 'rooms', 'classes', 'attendance', 'docs', 'changelog', 'health'];
const SETTINGS_TABS = ['Appearance', 'Colours', 'Layout and pages', 'Motion', 'Blur', 'Timetable', 'Sounds', 'Notifications', 'Subjects', 'Advanced'];

async function scan(page: Page, context: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const detail = results.violations.map(v => ({
    id: v.id, impact: v.impact, help: v.help,
    nodes: v.nodes.slice(0, 4).map(n => ({ target: n.target.join(' '), summary: n.failureSummary?.split('\n')[0] })),
  }));
  if (detail.length) console.log(`[axe:${context}]`, JSON.stringify(detail, null, 2));
  return results.violations;
}

function descriptions(violations: Awaited<ReturnType<typeof scan>>) {
  return violations.map(v => `${v.id} (${v.impact}): ${v.nodes.length} node(s) — ${v.nodes[0]?.target.join(' ')}`);
}

async function expectClean(page: Page, context: string) {
  const violations = await scan(page, context);
  expect(descriptions(violations), `${context} WCAG A/AA violations`).toEqual([]);
}

test.describe('accessibility (axe WCAG A/AA)', () => {
  for (const id of PAGES) {
    test(`${id} page has no WCAG A/AA violations`, async ({ page }) => {
      await openApp(page);
      await gotoPage(page, id);
      await expectClean(page, id);
    });
  }

  test('all Customise settings tabs have no WCAG A/AA violations', async ({ page }) => {
    test.setTimeout(60_000);
    await openApp(page);
    await openCustomise(page, SETTINGS_TABS[0]);
    for (const tab of SETTINGS_TABS) {
      await selectSettingsTab(page, tab);
      await expectClean(page, `customise-${tab.toLowerCase().replace(/\s+/g, '-')}`);
    }
  });

  test('command palette has no WCAG A/AA violations', async ({ page }) => {
    await openApp(page);
    await page.keyboard.press('Control+k');
    await expect(page.locator('.bc-palette')).toBeVisible();
    await expectClean(page, 'palette');
    await page.keyboard.press('Escape');
    await expect(page.locator('.bc-palette')).toHaveCount(0);
    expect((await deepActive(page)).cls).not.toContain('bc-palette');
  });

  test('notifications dropdown and profile menu have no WCAG A/AA violations', async ({ page }) => {
    await openApp(page);
    await page.locator('.bell-btn').click();
    await expect(page.locator('.notify-dropdown')).toBeVisible();
    await expectClean(page, 'notifications-dropdown');
    await page.keyboard.press('Escape');
    await expect(page.locator('.notify-dropdown')).toHaveCount(0);

    await page.locator('.profile-btn').click();
    await expect(page.locator('.profile-popover')).toBeVisible();
    await expectClean(page, 'profile-menu');
    await page.keyboard.press('Escape');
    await expect(page.locator('.profile-popover')).toHaveCount(0);
  });

  test('lesson window has no WCAG A/AA violations', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'timetable');
    const card = page.locator('.tt-card').first();
    await expect(card).toBeVisible();
    await card.click();
    const win = page.locator('.win');
    await expect(win).toBeVisible();
    await expect(win.locator('.class-news-item').first()).toBeVisible();
    await expectClean(page, 'lesson-window');
  });

  test('learning task window has no WCAG A/AA violations', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'tasks');
    const task = page.locator('.task').first();
    await expect(task).toBeVisible();
    await task.locator('.feed-title').click();
    await expect(page.locator('.win')).toBeVisible();
    await expectClean(page, 'task-window');
  });

  test('event window has no WCAG A/AA violations', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'events');
    const row = page.locator('.ev-row').first();
    await expect(row).toBeVisible();
    await row.click();
    await expect(page.locator('.win')).toBeVisible();
    await expectClean(page, 'event-window');
  });

  test('class window has no WCAG A/AA violations', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'classes');
    const card = page.locator('.class-card').first();
    await expect(card).toBeVisible();
    await card.click();
    await expect(page.locator('.win')).toBeVisible();
    await expectClean(page, 'class-window');
  });

  test('studio, dock and mobile home have no WCAG A/AA violations', async ({ page }) => {
    test.setTimeout(60_000);
    await openApp(page);
    for (const layout of ['studio', 'dock']) {
      await openCustomise(page, 'Layout and pages');
      const select = (await settingsRow(page, 'Interface layout')).locator('select');
      await select.selectOption(layout);
      await expect.poll(() => hostSetting(page, 'data-layout')).toBe(layout);
      await closeCustomise(page);
      await expectClean(page, `home-${layout}`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    await expectClean(page, 'mobile-home');
  });
});
