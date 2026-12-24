import { test, expect, type Page } from '@playwright/test';
import {
  closeCustomise, gotoPage, openApp, openCustomise, previewErrors, settingsRow,
} from './helpers';

declare const browser: any;
declare const buildBackup: any;
declare const restoreBackup: any;

const plannerTab = (page: Page) => page.locator('.planner-mode-tabs .planner-view-tab', { hasText: /^Planner$/ });
const listTab = (page: Page) => page.locator('.planner-mode-tabs .planner-view-tab', { hasText: /^List$/ });
const column = (page: Page, day: string) => page.locator(`.planner-col[data-day="${day}"]`);
const card = (page: Page, id: number | string) => page.locator(`.planner-card[data-task-id="${id}"]`);

async function openPlanner(page: Page): Promise<void> {
  await gotoPage(page, 'tasks');
  await plannerTab(page).click();
  await expect(page.locator('.planner-cols .planner-col').first()).toBeVisible();
  await expect(card(page, 700)).toBeVisible();
}

async function storedPlan(page: Page): Promise<Record<string, { day: string; order: number }>> {
  return page.evaluate(async () => {
    const got = await browser.storage.local.get('taskPlan');
    return got.taskPlan ?? {};
  });
}

async function visibleDays(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const root = document.getElementById('cct-tt-host')?.shadowRoot;
    const scroller = root?.querySelector('.planner-days');
    if (!scroller) return [];
    const box = scroller.getBoundingClientRect();
    return [...scroller.querySelectorAll<HTMLElement>('.planner-col[data-day]')]
      .filter(c => { const r = c.getBoundingClientRect(); return r.right > box.left + 8 && r.left < box.right - 8; })
      .map(c => c.dataset.day || '');
  });
}

async function columnWidth(page: Page, day: string): Promise<number> {
  return page.evaluate((key) => {
    const root = document.getElementById('cct-tt-host')?.shadowRoot;
    const col = root?.querySelector(`.planner-days .planner-col[data-day="${key}"]`);
    return col ? col.getBoundingClientRect().width : 0;
  }, day);
}

async function activeTaskId(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const root = document.getElementById('cct-tt-host')?.shadowRoot;
    return root?.activeElement?.getAttribute('data-task-id') ?? null;
  });
}

async function pointerDrag(page: Page, startSelector: string, day: string, pointerType: 'touch' | 'pen', pointerId: number): Promise<void> {
  await page.evaluate(({ startSelector, day, pointerType, pointerId }) => {
    const root = document.getElementById('cct-tt-host')?.shadowRoot;
    const start = root?.querySelector(startSelector) as HTMLElement | null;
    const target = root?.querySelector(`.planner-col[data-day="${day}"]`) as HTMLElement | null;
    if (!start || !target) throw new Error('drag source or target missing');
    const a = start.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const sx = a.left + a.width / 2;
    const sy = a.top + a.height / 2;
    const tx = b.left + b.width / 2;
    const ty = b.top + Math.min(40, b.height / 2);
    const ev = (type: string, x: number, y: number, buttons = 1) => new PointerEvent(type, {
      bubbles: true, cancelable: true, composed: true,
      pointerId, pointerType, isPrimary: true, button: 0, buttons, clientX: x, clientY: y,
    });
    start.dispatchEvent(ev('pointerdown', sx, sy));
    window.dispatchEvent(ev('pointermove', tx, ty));
    window.dispatchEvent(ev('pointerup', tx, ty, 0));
  }, { startSelector, day, pointerType, pointerId });
}

test.describe('Learning tasks Planner', () => {
  test('saves a plan across reloads and restores it from a backup', async ({ page }) => {
    await openApp(page);
    await openPlanner(page);
    await expect(column(page, 'unplanned').locator('.planner-card[data-task-id="700"]')).toBeVisible();

    await card(page, 700).locator('select.planner-move').selectOption('2026-12-22');
    await expect(column(page, '2026-12-22').locator('.planner-card[data-task-id="700"]')).toBeVisible();
    await expect.poll(async () => (await storedPlan(page))['700']?.day).toBe('2026-12-22');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await page.waitForTimeout(400);
    await openPlanner(page);
    await expect(column(page, '2026-12-22').locator('.planner-card[data-task-id="700"]')).toBeVisible();

    const backup = await page.evaluate(() => buildBackup({ withImage: false }));
    expect(backup.data.taskPlan['700'].day).toBe('2026-12-22');

    await page.evaluate(async () => { await browser.storage.local.remove('taskPlan'); });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await page.waitForTimeout(300);
    await openPlanner(page);
    await expect(column(page, 'unplanned').locator('.planner-card[data-task-id="700"]')).toBeVisible();

    await page.evaluate((b) => restoreBackup(b), backup);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await page.waitForTimeout(300);
    await openPlanner(page);
    await expect(column(page, '2026-12-22').locator('.planner-card[data-task-id="700"]')).toBeVisible();
    expect(await previewErrors(page)).toEqual([]);
  });

  test('Sunday week start persists and keeps the week containing the shown date', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 950 });
    await openApp(page);
    await openPlanner(page);
    const dayHead = (day: string) => page.locator(`.planner-col[data-day="${day}"] .planner-col-day`);
    await expect(dayHead('2026-12-21')).toHaveText('Mon');
    await expect(page.locator('.planner-title')).toHaveText(/21 Dec – 24 Dec 2026/);

    await page.locator('.planner-head .btn', { hasText: 'Next week' }).click();
    await expect(dayHead('2026-12-28')).toHaveText('Mon');
    await expect(page.locator('.planner-title')).toHaveText(/28 Dec – 31 Dec 2026/);

    await openCustomise(page, 'Layout and pages');
    const weekStart = (await settingsRow(page, 'Planner week starts on')).locator('select');
    await expect(weekStart).toHaveValue('monday');
    await weekStart.selectOption('sunday');
    await closeCustomise(page);
    await expect.poll(async () => page.evaluate(async () => {
      const got = await browser.storage.local.get('settings');
      return got.settings?.tasks?.weekStart;
    })).toBe('sunday');

    // The page re-renders when we come back; 28 Dec now sits in the week starting Sun 27 Dec.
    await gotoPage(page, 'home');
    await gotoPage(page, 'tasks');
    await expect(page.locator('.planner')).toBeVisible();
    await expect(dayHead('2026-12-27')).toHaveText('Sun');
    await expect(page.locator('.planner-title')).toHaveText(/27 Dec – 30 Dec 2026/);

    // The setting survives a reload; the default week is now Sun 20 Dec to Wed 23 Dec.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await page.waitForTimeout(400);
    await openPlanner(page);
    await expect(dayHead('2026-12-20')).toHaveText('Sun');
    await expect(page.locator('.planner-title')).toHaveText(/20 Dec – 23 Dec 2026/);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('shows 3 to 5 day columns, saves the count, and scrolls sideways without a week edge', async ({ page }) => {
    await openApp(page);
    await openPlanner(page);
    await expect.poll(() => visibleDays(page)).toEqual([
      '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24',
    ]);
    await expect(page.locator('.planner-title')).toHaveText(/21 Dec – 24 Dec 2026/);
    const widthAt4 = await columnWidth(page, '2026-12-21');
    await expect(page.locator('.planner-col-unplanned .planner-pin')).toHaveText(/Pinned/);
    const pinnedBox = await column(page, 'unplanned').boundingBox();

    await openCustomise(page, 'Layout and pages');
    const daysSlider = (await settingsRow(page, 'Planner days shown')).locator('input[type="range"]');
    await expect(daysSlider).toHaveValue('4');
    await daysSlider.evaluate((input: HTMLInputElement) => {
      input.value = '3';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect.poll(async () => page.evaluate(async () => {
      const got = await browser.storage.local.get('settings');
      return got.settings?.tasks?.plannerDays;
    })).toBe(3);
    await closeCustomise(page);
    await expect.poll(() => visibleDays(page)).toEqual(['2026-12-21', '2026-12-22', '2026-12-23']);
    await expect.poll(() => columnWidth(page, '2026-12-21')).toBeGreaterThan(widthAt4 + 50);

    // Scrolling right keeps producing days across week ends.
    const scroller = page.locator('.planner-days');
    let previousStart = (await visibleDays(page))[0] ?? '';
    for (let i = 0; i < 4; i++) {
      await scroller.evaluate(el => { el.scrollLeft = el.scrollWidth - el.clientWidth; });
      await page.waitForTimeout(150);
      const days = await visibleDays(page);
      expect(days).toHaveLength(3);
      expect((days[0] ?? '') > previousStart).toBe(true);
      previousStart = days[0] ?? '';
    }
    expect(previousStart > '2026-12-24').toBe(true);
    // The Unplanned column stays pinned in place while the days scroll.
    const pinnedAfter = await column(page, 'unplanned').boundingBox();
    expect(Math.abs(pinnedAfter!.x - pinnedBox!.x)).toBeLessThan(1);
    // Scrolling left goes back past the first week too.
    for (let i = 0; i < 8; i++) {
      await scroller.evaluate(el => { el.scrollLeft = 0; });
      await page.waitForTimeout(150);
      expect(await visibleDays(page)).toHaveLength(3);
    }
    expect(((await visibleDays(page))[0] ?? '') < '2026-12-21').toBe(true);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('List and Planner are a clear page view switch with pressed state', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'tasks');
    await expect(listTab(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(plannerTab(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.tasks-split')).toBeVisible();
    await expect(page.locator('.planner')).toBeHidden();

    await plannerTab(page).click();
    await expect(plannerTab(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(listTab(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.tasks-split')).toBeHidden();
    await expect(page.locator('.planner')).toBeVisible();

    await listTab(page).click();
    await expect(listTab(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.tasks-split')).toBeVisible();
    await expect(page.locator('.planner')).toBeHidden();
    expect(await previewErrors(page)).toEqual([]);
  });

  test('shows due-date cards compact with only the title and Due this day', async ({ page }) => {
    await openApp(page);
    await openPlanner(page);
    const dueCard = column(page, '2026-12-22').locator('.planner-card-due').first();
    await expect(dueCard).toBeVisible();
    await expect(dueCard.locator('.planner-card-title')).not.toBeEmpty();
    await expect(dueCard.locator('.planner-due-day')).toHaveText('Due this day');
    await expect(dueCard.locator('.planner-move')).toHaveCount(0);
    await expect(dueCard.locator('.feed-meta')).toHaveCount(0);
    await expect(dueCard.locator('.chips')).toHaveCount(0);
    await expect(dueCard.locator('.planner-remove')).toHaveCount(0);
    // A card the user placed stays full size.
    await expect(page.locator('.planner-col-unplanned .planner-card .planner-move').first()).toBeVisible();
    expect(await previewErrors(page)).toEqual([]);
  });

  test('rolls unfinished past plans over to today, skips submitted and dismissed tasks, and respects the setting', async ({ page }) => {
    await page.addInitScript(() => {
      const key = 'bcPreviewStorageV1';
      let saved: Record<string, any> = {};
      try { saved = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { saved = {}; }
      saved.taskPlan = {
        '700': { day: '2026-12-18', order: 0 },   // active: should roll to today (Mon 21 Dec)
        '701': { day: '2026-12-18', order: 1 },   // submitted: stays put
        '708': { day: '2026-12-18', order: 2 },   // active but dismissed: stays put
      };
      saved.dismissedTaskIds = [708];
      localStorage.setItem(key, JSON.stringify(saved));
    });
    await openApp(page);
    await openPlanner(page);

    await expect(column(page, '2026-12-21').locator('.planner-card[data-task-id="700"]')).toBeVisible();
    await expect.poll(async () => (await storedPlan(page))['700']?.day).toBe('2026-12-21');
    const rolled = await storedPlan(page);
    expect(rolled['701']?.day).toBe('2026-12-18');
    expect(rolled['708']?.day).toBe('2026-12-18');

    // Turning roll-over off leaves a past plan where it is.
    await openCustomise(page, 'Layout and pages');
    const rollBox = page.locator('.bc-customise label.row.check')
      .filter({ hasText: 'Roll unfinished planned tasks over to today' }).locator('input');
    await expect(rollBox).toBeChecked();
    await rollBox.uncheck();
    await closeCustomise(page);
    await expect.poll(async () => page.evaluate(async () => {
      const got = await browser.storage.local.get('settings');
      return got.settings?.tasks?.rollOver;
    })).toBe(false);

    await page.evaluate(async (plan) => { await browser.storage.local.set({ taskPlan: plan }); }, {
      ...rolled, '700': { day: '2026-12-18', order: 0 },
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await page.waitForTimeout(400);
    await openPlanner(page);
    await expect(column(page, 'unplanned').locator('.planner-card[data-task-id="700"]')).toBeVisible();
    await page.waitForTimeout(350);
    expect((await storedPlan(page))['700']?.day).toBe('2026-12-18');
    expect(await previewErrors(page)).toEqual([]);
  });

  test('arrow keys move a focused card by day, keep focus and clamp at the week edges', async ({ page }) => {
    await openApp(page);
    await openPlanner(page);
    await expect(column(page, 'unplanned').locator('.planner-card[data-task-id="700"]')).toBeVisible();
    await card(page, 700).focus();

    // An unplanned card cannot move left; it stays in the Unplanned column.
    await page.keyboard.press('ArrowLeft');
    await expect(column(page, 'unplanned').locator('.planner-card[data-task-id="700"]')).toBeVisible();
    await expect(page.locator('.planner-live')).toContainText('not planned for this week');

    await page.keyboard.press('ArrowRight');
    await expect(column(page, '2026-12-21').locator('.planner-card[data-task-id="700"]')).toBeVisible();
    await expect.poll(() => activeTaskId(page)).toBe('700');
    await expect(page.locator('.planner-live')).toContainText('Moved');

    await page.keyboard.press('ArrowRight');
    await expect(column(page, '2026-12-22').locator('.planner-card[data-task-id="700"]')).toBeVisible();
    await expect.poll(() => activeTaskId(page)).toBe('700');

    await page.keyboard.press('ArrowLeft');
    await expect(column(page, '2026-12-21').locator('.planner-card[data-task-id="700"]')).toBeVisible();
    await expect.poll(() => activeTaskId(page)).toBe('700');
    await expect.poll(async () => (await storedPlan(page))['700']?.day).toBe('2026-12-21');

    // Monday is the first day, so another ArrowLeft changes nothing.
    await page.keyboard.press('ArrowLeft');
    await expect(column(page, '2026-12-21').locator('.planner-card[data-task-id="700"]')).toBeVisible();
    await expect.poll(() => activeTaskId(page)).toBe('700');
    await expect(page.locator('.planner-live')).toContainText('start of the week');
    expect(await previewErrors(page)).toEqual([]);
  });

  test('touch drags from the grip, does not drag from the card body, and mouse dragging still works', async ({ page }) => {
    await page.setViewportSize({ width: 1800, height: 1000 });
    await openApp(page);
    await openPlanner(page);
    await expect(column(page, 'unplanned').locator('.planner-card[data-task-id="700"]')).toBeVisible();

    // Touch on the card body must not start a drag.
    await pointerDrag(page, '.planner-card[data-task-id="700"] .planner-card-title', '2026-12-23', 'touch', 91);
    await expect(column(page, 'unplanned').locator('.planner-card[data-task-id="700"]')).toBeVisible();
    await page.waitForTimeout(350);
    expect((await storedPlan(page))['700']).toBeUndefined();

    // Touch drag from the grip moves the card to Wednesday 23 Dec.
    await pointerDrag(page, '.planner-card[data-task-id="700"] .planner-grip', '2026-12-23', 'touch', 92);
    await expect(column(page, '2026-12-23').locator('.planner-card[data-task-id="700"]')).toBeVisible();
    await expect.poll(async () => (await storedPlan(page))['700']?.day).toBe('2026-12-23');

    // Pen drag also works from the grip.
    await pointerDrag(page, '.planner-card[data-task-id="700"] .planner-grip', '2026-12-22', 'pen', 93);
    await expect(column(page, '2026-12-22').locator('.planner-card[data-task-id="700"]')).toBeVisible();

    // Mouse drag from the card header moves it to Thursday 24 Dec.
    const from = await card(page, 700).boundingBox();
    const to = await column(page, '2026-12-24').boundingBox();
    expect(from).not.toBeNull();
    expect(to).not.toBeNull();
    await page.mouse.move(from!.x + from!.width / 2, from!.y + 10);
    await page.mouse.down();
    await page.mouse.move(to!.x + to!.width / 2, to!.y + 30, { steps: 10 });
    await page.mouse.up();
    await expect(column(page, '2026-12-24').locator('.planner-card[data-task-id="700"]')).toBeVisible();
    await expect.poll(async () => (await storedPlan(page))['700']?.day).toBe('2026-12-24');
    await expect(page.locator('.win')).toHaveCount(0);
    expect(await previewErrors(page)).toEqual([]);
  });
});
