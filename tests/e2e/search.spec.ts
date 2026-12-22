import { test, expect, type Page } from '@playwright/test';
import { gotoPage, openApp, previewErrors } from './helpers';

async function appSearch(page: Page, text: string): Promise<void> {
  const input = page.locator('.app-search-input');
  await input.click();
  await input.fill(text);
}

const filterGroup = (panel: ReturnType<Page['locator']>, title: string) =>
  panel.locator('.search-filter-group').filter({ hasText: new RegExp(`^${title}`) });
const filterRow = (group: ReturnType<Page['locator']>, label: string) =>
  group.locator('.search-filter-row').filter({ has: group.page().locator('span', { hasText: new RegExp(`^${label}$`) }) });

test.describe('search snippets, content sources and filters', () => {
  test('app-bar search shows highlighted snippets from task details, news posts and chronicle entries', async ({ page }) => {
    await openApp(page);

    // "sheet" is only in the task instructions, not in any task title.
    await appSearch(page, 'sheet');
    const taskHit = page.locator('.search-result').filter({ has: page.locator('.search-result-snippet-label', { hasText: 'Task details' }) }).first();
    await expect(taskHit).toBeVisible();
    await expect(taskHit.locator('.search-result-snippet-label')).toHaveText('Task details');
    await expect(taskHit.locator('.search-result-snippet-text mark').first()).toHaveText(/sheet/i);

    // News post body: "backstroke" is only in the post text.
    await appSearch(page, 'backstroke');
    const newsHit = page.locator('.search-result').filter({ hasText: /Swimming carnival results/ }).first();
    await expect(newsHit).toBeVisible();
    await expect(newsHit.locator('.search-result-snippet-label')).toHaveText('News post');
    await expect(newsHit.locator('.search-result-snippet-text mark')).toHaveText(/backstroke/i);
    await expect(newsHit.locator('.search-result-title mark')).toHaveCount(0);

    // Chronicle entry body: the snippet says where the match came from.
    await appSearch(page, 'participation');
    const chronHit = page.locator('.search-result').filter({ hasText: /^Commendation/ }).first();
    await expect(chronHit).toBeVisible();
    await expect(chronHit.locator('.search-result-snippet-label')).toHaveText('Chronicle entry');
    await expect(chronHit.locator('.search-result-snippet-text mark')).toHaveText(/participation/i);

    // Titles are highlighted too, including folded accents ("garcia" marks "García").
    await appSearch(page, 'commendation');
    await expect(page.locator('.search-result').filter({ hasText: /^Commendation/ }).first().locator('.search-result-title mark')).toHaveText(/commendation/i);
    await appSearch(page, 'garcia');
    const staffHit = page.locator('.search-result').filter({ hasText: /García/ }).first();
    await expect(staffHit).toBeVisible();
    await expect(staffHit.locator('.search-result-title mark')).toHaveText(/García/i);

    // Choosing a chronicle hit opens the Chronicle side of the news page.
    await appSearch(page, 'participation');
    await page.locator('.search-result').filter({ hasText: /^Commendation/ }).first().click();
    await expect(page.locator('.news-columns')).toHaveClass(/show-chronicle/);
    await expect(page.locator('.chron-entry').first()).toBeVisible();

    // Choosing a news hit opens the news feed and selects that post.
    await appSearch(page, 'backstroke');
    await page.locator('.search-result').filter({ hasText: /Swimming carnival results/ }).first().click();
    await expect(page.locator('.news-columns')).toHaveClass(/show-feed/);
    await expect(page.locator('.feed-index-item.active')).toContainText(/Swimming carnival results/);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('app-bar search filters hide details, content sources and pages, persist and reset', async ({ page }) => {
    await openApp(page);
    await appSearch(page, 'sheet');
    const taskLabel = page.locator('.search-result-snippet-label', { hasText: 'Task details' });
    await expect(taskLabel.first()).toBeVisible();

    await page.locator('.app-search-filter').click();
    const filters = page.locator('.app-search > .search-filters');
    await expect(filters).toBeVisible();
    await expect(filters).toHaveClass(/filters-panel/);
    await expect(filters).toHaveClass(/open/);
    expect(await filters.evaluate(el => !el.closest('.search-results'))).toBe(true);
    const filterAnim = await filters.evaluate(el => {
      const s = getComputedStyle(el);
      return { prop: s.transitionProperty, dur: s.transitionDuration };
    });
    expect(filterAnim.prop).toContain('opacity');
    expect(filterAnim.prop).toContain('transform');
    expect(filterAnim.dur).not.toBe('0s');

    // Details off: task instructions no longer match "sheet".
    const detailsRow = filters.locator('.search-filter-row').filter({ hasText: 'Details:' }).locator('input');
    await detailsRow.uncheck();
    await expect(page.locator('.search-result-snippet-label', { hasText: 'Task details' })).toHaveCount(0);
    await detailsRow.check();
    await expect(taskLabel.first()).toBeVisible();

    // Content off: the News source no longer matches the post body.
    const newsRow = filterRow(filterGroup(filters, 'Content'), 'News').locator('input');
    await newsRow.uncheck();
    await appSearch(page, 'backstroke');
    await expect(page.locator('.search-empty')).toContainText('No matching pages or content');

    // Turn all on, then hide the News feed page from page results.
    await filters.locator('.search-filter-reset').click();
    await appSearch(page, 'news feed');
    const pageTitle = page.locator('.search-result-title').filter({ hasText: /^News feed$/ });
    await expect(pageTitle).toHaveCount(1);
    const pageRow = filterRow(filterGroup(filters, 'Pages'), 'News feed').locator('input');
    await pageRow.uncheck();
    await expect(pageTitle).toHaveCount(0);

    // A content filter choice is saved and survives a reload.
    await filters.locator('.search-filter-reset').click();
    await appSearch(page, 'backstroke');
    await expect(page.locator('.search-result').filter({ hasText: /Swimming carnival results/ }).first()).toBeVisible();
    await newsRow.uncheck();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await appSearch(page, 'backstroke');
    await expect(page.locator('.search-empty')).toContainText('No matching pages or content');
    await page.locator('.app-search-filter').click();
    const filtersAfter = page.locator('.app-search > .search-filters');
    await expect(filtersAfter).toBeVisible();
    const newsAfter = filterRow(filterGroup(filtersAfter, 'Content'), 'News').locator('input');
    await expect(newsAfter).not.toBeChecked();
    await filtersAfter.locator('.search-filter-reset').click();
    await expect(newsAfter).toBeChecked();
    await expect(page.locator('.search-result').filter({ hasText: /Swimming carnival results/ }).first()).toBeVisible();
    expect(await previewErrors(page)).toEqual([]);
  });

  test('command palette shows the matching snippet and its filters hide commands and pages', async ({ page }) => {
    await openApp(page);
    await page.keyboard.press('Control+k');
    const input = page.locator('.bc-palette-input');
    await expect(input).toBeFocused();
    await input.fill('sheet');
    const taskHit = page.locator('.bc-palette-result').filter({ has: page.locator('.bc-palette-snippet-label', { hasText: 'Task details' }) }).first();
    await expect(taskHit).toBeVisible();
    await expect(taskHit.locator('.bc-palette-snippet-text mark').first()).toHaveText(/sheet/i);

    const filterBtn = page.locator('.bc-palette-filter');
    await filterBtn.click();
    const panel = page.locator('.bc-palette-filters');
    await expect(panel).toBeVisible();
    await expect(panel).toHaveClass(/filters-panel/);
    await expect(panel).toHaveClass(/open/);
    expect(await panel.evaluate(el => !el.closest('.bc-palette-results'))).toBe(true);
    expect(await panel.evaluate(el => getComputedStyle(el).transitionProperty)).toContain('opacity');
    await filterBtn.click();
    await expect(panel).toBeHidden();

    // Commands filter.
    await input.fill('customise');
    const cmdHit = page.locator('.bc-palette-result').filter({ hasText: 'Customise BetterCompass' });
    await expect(cmdHit).toHaveCount(1);
    await filterBtn.click();
    const cmdRow = filterRow(filterGroup(panel, 'Commands'), 'Actions and preferences').locator('input');
    await cmdRow.uncheck();
    await expect(cmdHit).toHaveCount(0);
    await cmdRow.check();
    await expect(cmdHit).toHaveCount(1);
    await filterBtn.click();

    // Pages filter.
    await input.fill('news feed');
    const pageTitle = page.locator('.bc-palette-title').filter({ hasText: /^News feed$/ });
    await expect(pageTitle).toHaveCount(1);
    await filterBtn.click();
    const pageRow = filterRow(filterGroup(panel, 'Pages'), 'News feed').locator('input');
    await pageRow.uncheck();
    await expect(pageTitle).toHaveCount(0);
    await panel.locator('.search-filter-reset').click();
    await expect(pageTitle).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('.bc-palette')).toHaveCount(0);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('search filter boxes stay inside a narrow viewport', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await openApp(page);

    await page.locator('.app-search-filter').click();
    const appPanel = page.locator('.app-search > .search-filters');
    await expect(appPanel).toHaveClass(/open/);
    const appBox = await appPanel.boundingBox();
    expect(appBox).not.toBeNull();
    expect(appBox!.x).toBeGreaterThanOrEqual(0);
    expect(appBox!.x + appBox!.width).toBeLessThanOrEqual(320);
    await page.keyboard.press('Escape');
    await expect(appPanel).toBeHidden();

    await page.keyboard.press('Control+k');
    await expect(page.locator('.bc-palette')).toBeVisible();
    await page.locator('.bc-palette-filter').click();
    const palPanel = page.locator('.bc-palette-filters');
    await expect(palPanel).toHaveClass(/open/);
    const palBox = await palPanel.boundingBox();
    expect(palBox).not.toBeNull();
    expect(palBox!.x).toBeGreaterThanOrEqual(0);
    expect(palBox!.x + palBox!.width).toBeLessThanOrEqual(320);
    const overlay = page.locator('.bc-palette-overlay');
    const overflow = await overlay.evaluate(el => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('floating windows from search grow from their card, or fade when the card is not on the page', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'news');

    // Task 700 has a card on the Tasks page, so the window grows from that card.
    await appSearch(page, 'NO GROUP');
    const growHit = page.locator('.search-result').filter({ hasText: 'NO GROUP Task' }).first();
    await expect(growHit).toBeVisible();
    await growHit.click();
    const win = page.locator('.win').last();
    await expect(win).toBeVisible();
    await expect(win).toHaveClass(/win-grow/);
    await expect(page.locator('.task[data-task-id="700"]')).toBeVisible();
    expect(await win.evaluate(el => getComputedStyle(el).animationName)).toContain('fx-win-grow');
    const ws = parseFloat(await win.evaluate(el => el.style.getPropertyValue('--ws-from')));
    expect(ws).toBeGreaterThan(0);
    expect(ws).toBeLessThan(0.8);
    await page.keyboard.press('Escape');
    await expect(page.locator('.win')).toHaveCount(0);

    // Hide every task on the Tasks page with its own search box. The search result still exists,
    // but there is no card to grow from, so the window fades in instead of zooming from the page.
    const taskFilter = page.locator('.page-body input[aria-label="Search learning tasks"]');
    await taskFilter.fill('zzzz-no-task');
    await expect(page.locator('.task')).toHaveCount(0);
    await appSearch(page, 'NO GROUP');
    const fadeHit = page.locator('.search-result').filter({ hasText: 'NO GROUP Task' }).first();
    await expect(fadeHit).toBeVisible();
    await fadeHit.click();
    const win2 = page.locator('.win').last();
    await expect(win2).toBeVisible();
    await expect(win2).toHaveClass(/win-fade/);
    await expect(page.locator('.task[data-task-id="700"]')).toHaveCount(0);
    expect(await win2.evaluate(el => getComputedStyle(el).animationName)).toContain('fx-win-fade');
    await page.keyboard.press('Escape');
    await expect(page.locator('.win')).toHaveCount(0);
    expect(await previewErrors(page)).toEqual([]);
  });
});
