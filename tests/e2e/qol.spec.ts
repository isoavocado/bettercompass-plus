import fs from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import {
  gotoPage, openApp, openCustomise, previewErrors, selectSettingsTab, settingsRow,
} from './helpers';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

declare const browser: any;
declare const buildBackup: any;

const appSearch = async (page: Page, text: string): Promise<void> => {
  const input = page.locator('.app-search-input');
  await input.click();
  await input.fill(text);
};

test.describe('quality-of-life additions', () => {
  test('app bar shows the current class and opens the lesson', async ({ page }) => {
    await openApp(page);
    const pill = page.locator('.next-class');
    await expect(pill).toBeVisible();
    await expect(pill.locator('.next-class-main')).toHaveText('Now: Science');
    await expect(pill.locator('.next-class-meta')).toHaveText('Until 10:00 am · Science Lab 2');
    await pill.click();
    await expect(page.locator('.win').last()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.win')).toHaveCount(0);

    await page.setViewportSize({ width: 1000, height: 800 });
    await expect(pill).toBeHidden();
    await page.setViewportSize({ width: 1400, height: 900 });
    await expect(pill).toBeVisible();
    expect(await previewErrors(page)).toEqual([]);
  });

  test('search chips filter by type, due date and class, in the app bar and the palette', async ({ page }) => {
    await openApp(page);

    await appSearch(page, 'due:overdue');
    const chips = page.locator('.search-results .search-chip');
    await expect(chips).toHaveCount(1);
    await expect(chips.first()).toContainText('Due: Overdue');
    await expect(page.locator('.search-results .search-group', { hasText: 'Pages' })).toHaveCount(0);
    const results = page.locator('.search-results .search-result');
    await expect(results).toHaveCount(4);
    await expect(page.locator('.search-results .search-result').filter({ hasText: /NO GROUP Task/ })).toBeVisible();
    for (const text of await results.allTextContents()) expect(text).not.toContain('Submitted');

    await appSearch(page, 'type:task due:today');
    await expect(chips).toHaveCount(2);
    await expect(chips.filter({ hasText: 'Type: Learning tasks' })).toBeVisible();
    await chips.filter({ hasText: 'Due: Today' }).click();
    await expect(page.locator('.app-search-input')).toHaveValue('type:task');
    await expect(chips).toHaveCount(1);
    await expect(page.locator('.search-results .search-group', { hasText: 'Navigation' })).toHaveCount(0);
    await expect(results.first()).toBeVisible();

    await chips.first().click();
    await expect(page.locator('.app-search-input')).toHaveValue('');
    await expect(page.locator('.search-results .search-chip')).toHaveCount(0);
    await expect(page.locator('.search-results .search-chip-hint')).toBeVisible();

    await appSearch(page, 'class:music');
    await expect(page.locator('.search-results .search-chip')).toHaveCount(1);
    await expect(page.locator('.search-results .search-chip')).toContainText('Class: music');
    await expect(page.locator('.search-results .search-result').filter({ hasText: 'Task 6: work for 8F Music' })).toBeVisible();
    await expect(page.locator('.search-results .search-group', { hasText: 'Pages' })).toHaveCount(0);

    // The command palette has the same chips and removes them the same way.
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+k');
    const palInput = page.locator('.bc-palette-input');
    await expect(palInput).toBeFocused();
    await palInput.fill('type:task');
    const palChips = page.locator('.bc-palette-results .search-chip');
    await expect(palChips).toHaveCount(1);
    await expect(palChips.first()).toContainText('Type: Learning tasks');
    await expect(page.locator('.bc-palette-group', { hasText: 'Navigation' })).toHaveCount(0);
    await expect(page.locator('.bc-palette-result').first()).toBeVisible();
    await palChips.first().click();
    await expect(palInput).toHaveValue('');
    await palInput.fill('due:tomorrow');
    await expect(page.locator('.bc-palette-results .search-chip')).toContainText('Due: Tomorrow');
    await expect(page.locator('.bc-palette-group', { hasText: 'Navigation' })).toHaveCount(0);
    const palResult = page.locator('.bc-palette-result').first();
    await expect(palResult).toBeVisible();
    await expect(palResult).toContainText('Task 21: work for 8G Geography');
    await expect(palResult).not.toContainText('Submitted');
    await page.keyboard.press('Escape');
    await expect(page.locator('.bc-palette')).toHaveCount(0);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('search chip examples show in the empty dropdown, Filters panel and command palette', async ({ page }) => {
    await openApp(page);
    const input = page.locator('.app-search-input');
    await input.click();
    const hint = page.locator('.search-results .search-chip-hint');
    await expect(hint).toBeVisible();
    await expect(hint.locator('.search-chip-hint-btn')).toHaveText(['due:today', 'type:task', 'class:maths']);

    // Clicking an example fills in the filter and shows the chip.
    await hint.locator('.search-chip-hint-btn', { hasText: 'type:task' }).click();
    await expect(input).toHaveValue('type:task');
    await expect(page.locator('.search-results .search-chip')).toContainText('Type: Learning tasks');
    await expect(page.locator('.search-results .search-result').first()).toBeVisible();
    await page.locator('.search-results .search-chip').click();
    await expect(input).toHaveValue('');
    await expect(page.locator('.search-results .search-chip-hint')).toBeVisible();

    // The Filters panel shows the same examples as a short tip.
    await page.locator('.app-search-filter').click();
    const filters = page.locator('.app-search > .search-filters');
    await expect(filters).toBeVisible();
    const tip = filters.locator('.search-filter-hint');
    await expect(tip).toContainText('due:today');
    await expect(tip).toContainText('type:task');
    await expect(tip).toContainText('class:maths');
    await page.locator('.app-search-filter').click();
    await expect(filters).toBeHidden();

    // The command palette shows the examples while its search box is empty.
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+k');
    const palInput = page.locator('.bc-palette-input');
    await expect(palInput).toBeFocused();
    const palHint = page.locator('.bc-palette > .search-chip-hint');
    await expect(palHint).toBeVisible();
    await expect(palHint.locator('.search-chip-hint-btn')).toHaveText(['due:today', 'type:task', 'class:maths']);
    await palHint.locator('.search-chip-hint-btn', { hasText: 'class:maths' }).click();
    await expect(palInput).toHaveValue('class:maths');
    await expect(page.locator('.bc-palette > .search-chip-hint')).toBeHidden();
    await expect(page.locator('.bc-palette-results .search-chip')).toContainText('Class: maths');
    // The mock calls the subject Mathematics, so use a class name that matches it.
    await palInput.fill('class:music');
    await expect(page.locator('.bc-palette-result').filter({ hasText: 'Task 6: work for 8F Music' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.bc-palette')).toHaveCount(0);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('settings search finds rows across tabs and clears when a tab is chosen', async ({ page }) => {
    await openApp(page);
    await openCustomise(page);
    const box = page.locator('.bc-customise .set-search');
    await expect(box).toBeVisible();
    const boxRect = await box.boundingBox();
    const tabRect = await page.locator('.bc-customise .set-tab-row').boundingBox();
    expect(boxRect!.y).toBeLessThan(tabRect!.y);

    await box.fill('zzzz-no-setting');
    await expect(page.locator('.bc-customise .set-search-empty')).toBeVisible();
    await expect(page.locator('.bc-customise .card:visible')).toHaveCount(0);

    await box.fill('glass style');
    const glassRow = await settingsRow(page, 'Glass style');
    await expect(glassRow).toBeVisible();
    await expect(glassRow.locator('select')).toBeVisible();
    await expect(page.locator('.bc-customise .set-search-empty')).toBeHidden();
    await expect(await settingsRow(page, 'Theme')).toBeHidden();
    await expect(page.locator('.bc-customise .card:visible')).toHaveCount(1);

    // Clicking a tab clears the search and shows that tab again.
    await selectSettingsTab(page, 'Appearance');
    await expect(box).toHaveValue('');
    await expect(await settingsRow(page, 'Theme')).toBeVisible();
    await expect(page.locator('.bc-customise .set-search-empty')).toBeHidden();
    expect(await previewErrors(page)).toEqual([]);
  });

  test('planner copies a day plan and Undo restores a removed task', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'tasks');
    await page.locator('.planner-mode-tabs .planner-view-tab', { hasText: /^Planner$/ }).click();
    await expect(page.locator('.planner-cols .planner-col').first()).toBeVisible();

    const card700 = page.locator('.planner-card[data-task-id="700"]');
    await card700.locator('select.planner-move').selectOption('2026-12-22');
    const dayCol = page.locator('.planner-col[data-day="2026-12-22"]');
    await expect(dayCol.locator('.planner-card[data-task-id="700"]')).toBeVisible();

    await dayCol.locator('.planner-copy').click();
    await expect(page.locator('.undo-toast')).toContainText(/Copied Tuesday.s plan to the clipboard\./);
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip).toContain('Tuesday 22 December');
    expect(clip).toContain('- NO GROUP Task: work for everyone (due 9:00 am)');
    expect(clip).toContain('Due this day:');

    await dayCol.locator('.planner-card[data-task-id="700"] .planner-remove').click();
    await expect(page.locator('.undo-toast')).toContainText('Removed “NO GROUP Task: work for everyone” from the plan.');
    await expect(page.locator('.planner-col[data-day="2026-12-22"] .planner-card[data-task-id="700"]')).toHaveCount(0);
    await page.locator('.undo-toast-btn').click();
    await expect(page.locator('.planner-col[data-day="2026-12-22"] .planner-card[data-task-id="700"]')).toBeVisible();
    const savedDay = await page.evaluate(async () => (await browser.storage.local.get('taskPlan')).taskPlan?.['700']?.day);
    expect(savedDay).toBe('2026-12-22');
    expect(await previewErrors(page)).toEqual([]);
  });

  test('calendar adds a repeating personal event, deletes with undo and exports .ics', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'timetable');
    await expect(page.locator('.tpg-actions .tpg-add-event')).toBeVisible();

    await page.locator('.tpg-add-event').click();
    const dlg = page.locator('.bc-event-dialog');
    await expect(dlg).toBeVisible();
    await dlg.locator('input[aria-label="Event title"]').fill('Soccer practice');
    await dlg.locator('input[aria-label="Date"]').fill('2026-12-21');
    await dlg.locator('select[aria-label="Repeat"]').selectOption('daily');
    await dlg.locator('input[aria-label="Repeat until"]').fill('2026-12-23');
    await dlg.locator('input[aria-label="Place"]').fill('Oval');
    await dlg.locator('button[type="submit"]').click();
    await expect(dlg).toHaveCount(0);

    // Three daily occurrences: Mon 21, Tue 22 and Wed 23 December.
    await expect(page.locator('.period.custom-event')).toHaveCount(3);
    await expect(page.locator('.period.custom-event').first()).toContainText('Soccer practice');
    await expect.poll(async () => page.evaluate(async () => (await browser.storage.local.get('customEvents')).customEvents?.length ?? 0)).toBe(1);

    // The month view lists the same three occurrences and opens the editor on click.
    await page.locator('.tpg-bar .tabs .btn', { hasText: /^Month$/ }).click();
    const monthItems = page.locator('.tpg-item.custom-event');
    await expect(monthItems).toHaveCount(3);
    await expect(monthItems.first()).toContainText('Soccer practice');

    // Personal events go into backups.
    const backup = await page.evaluate(() => buildBackup({ withImage: false }));
    expect(backup.data.customEvents).toHaveLength(1);
    expect(backup.data.customEvents[0].title).toBe('Soccer practice');

    // Export the next 4 weeks as one .ics file (lessons, personal events, school events and tasks).
    const downloadPromise = page.waitForEvent('download');
    await page.locator('.tpg-export').click();
    const icsDlg = page.locator('.bc-ics-dialog');
    await expect(icsDlg).toBeVisible();
    await icsDlg.locator('select[aria-label="Date range"]').selectOption('4w');
    await icsDlg.locator('button[type="submit"]').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('bettercompass-calendar-2026-12-21.ics');
    const file = fs.readFileSync(await download.path(), 'utf8');
    expect(file).toContain('BEGIN:VCALENDAR');
    expect(file).toContain('SUMMARY:Soccer practice');
    expect(file).toContain('DTSTART;VALUE=DATE:20261221');
    expect(file).toContain('DTEND;VALUE=DATE:20261222');
    expect(file).toContain('SUMMARY:Science');
    expect(file).toMatch(/SUMMARY:Due: /);
    expect(file).toContain('LOCATION:Oval');
    await expect(page.locator('.undo-toast')).toContainText(/Exported \d+ events? to bettercompass-calendar-2026-12-21\.ics\./);

    // Delete from the edit dialog, then undo.
    await monthItems.first().click();
    await expect(dlg).toBeVisible();
    await expect(dlg.locator('input[aria-label="Event title"]')).toHaveValue('Soccer practice');
    await dlg.locator('button', { hasText: /^Delete$/ }).click();
    await expect(dlg).toHaveCount(0);
    await expect(page.locator('.undo-toast')).toContainText('Deleted “Soccer practice” from your calendar.');
    await expect(page.locator('.tpg-item.custom-event')).toHaveCount(0);
    await page.locator('.undo-toast-btn').click();
    await expect(page.locator('.tpg-item.custom-event')).toHaveCount(3);

    // Delete again without undo: the event is gone and stays gone after a reload.
    await page.locator('.tpg-item.custom-event').first().click();
    await dlg.locator('button', { hasText: /^Delete$/ }).click();
    await expect(page.locator('.tpg-item.custom-event')).toHaveCount(0);
    await expect.poll(async () => page.evaluate(async () => (await browser.storage.local.get('customEvents')).customEvents?.length ?? 0)).toBe(0);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await gotoPage(page, 'timetable');
    await page.locator('.tpg-bar .tabs .btn', { hasText: /^Month$/ }).click();
    await expect(page.locator('.tpg-item.custom-event')).toHaveCount(0);
    expect(await previewErrors(page)).toEqual([]);
  });
});
