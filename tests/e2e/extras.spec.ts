import { test, expect, type Page } from '@playwright/test';
import { closeCustomise, gotoPage, openApp, openCustomise, previewErrors } from './helpers';

// Page globals used inside page.evaluate callbacks (provided by the extension at runtime).
declare const browser: any;
declare const buildBackup: (_opts?: { withImage?: boolean }) => unknown;
declare const resetSettings: () => void;
declare const checkNotifications: () => Promise<any[]>;
declare const runNotificationCheck: (_opts?: { announce?: boolean }) => Promise<any[]>;
declare const loadSavedSearches: () => Promise<{ id: string; q: string; alert: boolean }[]>;
declare const searchParseQuery: (_raw: string) => { tokens: string[]; chips: unknown[] };
declare const ensureContentSearch: (_onChange: () => void) => void;
declare const contentSearchPending: () => boolean;
declare const contentSearchMatches: (_tokens: string[], _limit?: number, _chips?: unknown[]) => { src: { id: string }; hits: { id?: string; title: string }[] }[];
declare const notifyState: { seen: Record<string, number> };
declare const saveSearchNow: (_q: string, _name: string, _opts?: { alert?: boolean }) => Promise<{ id: string; name: string; q: string; alert?: boolean } | null>;
declare const setGradeGoal: (_subject: string, _target: number) => boolean;
declare const defaultLayout: () => unknown[];
declare const saveSettings: (_opts?: { now?: boolean }) => Promise<void> | void;
declare const settings: any;
declare const sanitiseThemePresets: (_raw: unknown) => { id: string; name: string; look: { theme?: string } }[];
declare const checkBackup: (_b: unknown) => any;

async function openLayouts(page: Page): Promise<void> {
  const btn = page.locator('.layouts-wrap > .btn');
  if ((await btn.getAttribute('aria-expanded')) !== 'true') await btn.click();
  await expect(page.locator('.layout-menu')).toBeVisible();
}

test.describe('home layouts, theme presets, saved searches and grade goals', () => {
  test('Home layouts save, switch, rename, delete with undo, survive a reset, reload and backup', async ({ page }) => {
    await openApp(page);
    await page.locator('.home-bar .btn', { hasText: 'Customise' }).click();
    const widgets = page.locator('.widgets .widget');
    const defaultCount = await widgets.count();
    expect(defaultCount).toBeGreaterThan(0);

    await openLayouts(page);
    const menu = page.locator('.layout-menu');
    await expect(menu.locator('.layout-row.active .layout-pick')).toContainText('Default');
    await expect(menu.locator('.layout-builtin')).toHaveText('Built in');

    // Add a widget that the default layout does not have, then save the layout.
    await page.locator('.add-wrap > .btn').click();
    await page.locator('.add-menu .btn', { hasText: 'School holidays' }).click();
    const countWithHolidays = await widgets.count();
    expect(countWithHolidays).toBe(defaultCount + 1);

    await openLayouts(page);                     // choosing a widget closes the menu
    const nameIn = menu.locator('.layout-save input');
    await nameIn.fill('Default');
    await menu.locator('.layout-save .btn', { hasText: 'Save' }).click();
    await expect(nameIn).toBeVisible();
    expect(await nameIn.evaluate((n: HTMLInputElement) => n.validationMessage)).toContain('Default');
    await nameIn.fill('Evening');
    await menu.locator('.layout-save .btn', { hasText: 'Save' }).click();
    await expect(page.locator('.layouts-wrap > .btn')).toContainText('Layout: Evening');
    await expect(page.locator('.undo-toast')).toContainText('Saved layout “Evening”');
    await expect.poll(async () => page.evaluate(async () => {
      const r = await browser.storage.local.get(['layoutPresets', 'activeLayoutId']);
      return { names: (r.layoutPresets || []).map((p: { name: string }) => p.name), active: r.activeLayoutId };
    })).toEqual({ names: ['Evening'], active: expect.stringMatching(/^l/) });

    // Switch to Default and back through the menu.
    await menu.locator('.layout-row').filter({ hasText: 'Default' }).locator('.layout-pick').click();
    await expect.poll(async () => widgets.count()).toBe(defaultCount);
    await expect(page.locator('.layouts-wrap > .btn')).toContainText('Layouts');
    await openLayouts(page);
    await menu.locator('.layout-row').filter({ hasText: 'Evening' }).locator('.layout-pick').click();
    await expect.poll(async () => widgets.count()).toBe(countWithHolidays);

    // Rename inline.
    await openLayouts(page);
    await menu.locator('button[aria-label="Rename Evening"]').click();
    const rename = menu.locator('.layout-rename');
    await rename.fill('Night');
    await rename.press('Enter');
    await expect(menu.locator('.layout-row').filter({ hasText: 'Night' })).toBeVisible();
    await expect(page.locator('.layouts-wrap > .btn')).toContainText('Layout: Night');

    // Escape cancels a rename without closing the menu.
    await menu.locator('button[aria-label="Rename Night"]').click();
    const rename2 = menu.locator('.layout-rename');
    await rename2.fill('Temp');
    await rename2.press('Escape');
    await expect(menu).toBeVisible();
    await expect(menu.locator('.layout-row').filter({ hasText: 'Night' })).toBeVisible();

    // Delete with two-step confirm, then Undo brings it back as the active layout.
    await menu.locator('button[aria-label="Delete Night"]').click();
    await menu.locator('button[aria-label="Delete Night"]').click();
    await expect(page.locator('.undo-toast')).toContainText('Deleted layout “Night”');
    await expect(menu.locator('.layout-row')).toHaveCount(1);
    await page.locator('.undo-toast-btn').click();
    await expect(page.locator('.layouts-wrap > .btn')).toContainText('Layout: Night');
    await expect.poll(async () => widgets.count()).toBe(countWithHolidays);

    // Reset goes back to Default but keeps saved layouts.
    await page.locator('.home-bar .btn', { hasText: 'Reset layout' }).click();
    await page.locator('.home-bar .btn', { hasText: 'Click again to confirm' }).click();
    await expect(page.locator('.layouts-wrap > .btn')).toContainText('Layouts');
    await expect.poll(async () => widgets.count()).toBe(defaultCount);
    await openLayouts(page);
    await expect(menu.locator('.layout-row')).toHaveCount(2);
    await expect(menu.locator('.layout-row').filter({ hasText: 'Night' })).toBeVisible();

    // The preset and the backup include it.
    const backup = await page.evaluate(() => buildBackup({ withImage: false }));
    expect((backup as { data: { layoutPresets?: { name: string }[] } }).data.layoutPresets?.map(p => p.name)).toEqual(['Night']);

    // Reload: the saved layout is still listed.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await page.locator('.home-bar .btn', { hasText: 'Customise' }).click();
    await openLayouts(page);
    await expect(menu.locator('.layout-row').filter({ hasText: 'Night' })).toBeVisible();
    expect(await previewErrors(page)).toEqual([]);
  });

  test('theme presets save the current look, apply, rename, delete with undo and survive a reset', async ({ page }) => {
    await openApp(page);
    await openCustomise(page, 'Appearance');
    const gallery = page.locator('.look-gallery');
    await expect(gallery.locator('.look-tile').first()).toContainText('Default');
    await expect(gallery.locator('.look-tile.active .look-apply')).toContainText('Default');
    await expect(page.locator('.look-builtin')).toHaveText('Built in');

    // Change the theme, then save the current look as a preset.
    const themeSelect = page.locator('.bc-customise .set-row').filter({ has: page.locator('span', { hasText: /^Theme$/ }) }).locator('select').first();
    await themeSelect.selectOption('dark');
    await expect(page.locator('.look-gallery .look-tile.active')).toHaveCount(0);
    await page.locator('.look-add').click();
    const form = page.locator('.look-form');
    await form.locator('.look-name').fill('Night study');
    await form.locator('.btn', { hasText: 'Save' }).click();
    await expect(page.locator('.undo-toast')).toContainText('Saved look “Night study”');
    await expect(gallery.locator('.look-tile.active .look-apply')).toContainText('Night study');
    await expect(page.locator('.bc-customise')).toContainText('Using “Night study”.');
    await expect.poll(async () => page.evaluate(async () => {
      const s = (await browser.storage.local.get('settings')).settings;
      return (s?.appearance?.presets ?? []).map((p: { name: string; look: { theme: string } }) => [p.name, p.look.theme]);
    })).toEqual([['Night study', 'dark']]);

    // Settings search finds the saved look by name.
    const setSearch = page.locator('.set-search');
    await setSearch.fill('night study');
    await expect(gallery.locator('.look-tile:not(.set-search-hide)')).toHaveCount(1);
    await expect(gallery.locator('.look-tile:not(.set-search-hide)')).toContainText('Night study');
    await setSearch.fill('');
    await expect(gallery.locator('.look-tile:not(.look-add)')).toHaveCount(2);

    // Change away, then apply the saved tile to bring the look back.
    await themeSelect.selectOption('light');
    await expect(page.locator('.bc-customise')).toContainText('Changed from presets');
    await gallery.locator('.look-tile').filter({ hasText: 'Night study' }).locator('.look-apply').click();
    await expect(page.locator('.bc-customise .set-row').filter({ has: page.locator('span', { hasText: /^Theme$/ }) }).locator('select').first()).toHaveValue('dark');
    await expect(gallery.locator('.look-tile.active .look-apply')).toContainText('Night study');

    // Rename inline.
    await gallery.locator('button[aria-label="Rename Night study"]').click();
    const rename = gallery.locator('.look-rename');
    await rename.fill('Evening');
    await rename.press('Enter');
    await expect(gallery.locator('.look-tile.active .look-apply')).toContainText('Evening');
    await expect(page.locator('.bc-customise')).toContainText('Using “Evening”.');

    // Delete with two-step confirm, then Undo restores it.
    await gallery.locator('button[aria-label="Remove Evening"]').click();
    await gallery.locator('button[aria-label="Remove Evening"]').click();
    await expect(page.locator('.undo-toast')).toContainText('Removed look “Evening”');
    await expect(gallery.locator('.look-tile').filter({ hasText: 'Evening' })).toHaveCount(0);
    await page.locator('.undo-toast-btn').click();
    await expect(gallery.locator('.look-tile').filter({ hasText: 'Evening' })).toHaveCount(1);

    // A settings reset keeps the saved presets.
    await page.evaluate(() => { resetSettings(); });
    await expect.poll(async () => page.evaluate(async () => {
      const s = (await browser.storage.local.get('settings')).settings;
      return (s?.appearance?.presets ?? []).map((p: { name: string }) => p.name);
    })).toEqual(['Evening']);
    await closeCustomise(page);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('saved searches save from the search bar, manage, alert and open from a notification', async ({ page }) => {
    await openApp(page);
    const input = page.locator('.app-search-input');
    await input.click();
    await input.fill('CURRENT YEAR');
    const saveBtn = page.locator('.app-search-save');
    await expect(saveBtn).toBeEnabled();
    await saveBtn.click();
    const box = page.locator('.search-save-box');
    await expect(box).toBeVisible();
    await box.locator('.search-save-name').fill('Year 8 work');
    await box.locator('.search-save-alert input').check();
    await box.locator('.btn', { hasText: 'Save' }).click();
    await expect(page.locator('.undo-toast')).toContainText('Saved search “Year 8 work”');
    await expect.poll(async () => page.evaluate(async () => {
      const list = (await browser.storage.local.get('savedSearches')).savedSearches || [];
      return list.map((s: { name: string; q: string; alert: boolean }) => [s.name, s.q, s.alert]);
    })).toEqual([['Year 8 work', 'CURRENT YEAR', true]]);

    // Empty box lists saved searches; choosing one runs its query.
    await input.fill('');
    const savedHit = page.locator('.search-result').filter({ hasText: 'Year 8 work' });
    await expect(savedHit).toBeVisible();
    await savedHit.click();
    await expect(input).toHaveValue('CURRENT YEAR');
    await expect(page.locator('.search-result').filter({ hasText: 'CURRENT YEAR Task: work for Year 8' }).first()).toBeVisible();

    // Manage: rename, remove and undo a saved search.
    await input.fill('');
    await page.locator('.search-saved-manage').click();
    const manage = page.locator('.search-manage-list');
    await expect(manage.locator('.search-manage-row')).toHaveCount(1);
    const nameIn = manage.locator('.search-manage-name');
    await nameIn.fill('Year 8 tasks');
    await nameIn.press('Enter');
    await expect(page.locator('.search-manage-name')).toHaveValue('Year 8 tasks');
    await manage.locator('.btn', { hasText: 'Remove' }).click();
    await expect(page.locator('.undo-toast')).toContainText('Removed search “Year 8 tasks”');
    await page.locator('.undo-toast-btn').click();
    // Removing the last search closes Manage; Undo puts it back in the saved list.
    await input.click();
    await expect(page.locator('.search-result').filter({ hasText: 'Year 8 tasks' })).toBeVisible();

    // Typing while Manage is open leaves Manage and enables Save; clearing the box does not return to Manage.
    await page.locator('.search-saved-manage').click();
    await expect(manage.locator('.search-manage-row')).toHaveCount(1);
    await input.fill('CURRENT YEAR');
    await expect(page.locator('.search-manage-row')).toHaveCount(0);
    await expect(saveBtn).toBeEnabled();
    await input.fill('');
    await expect(page.locator('.search-result').filter({ hasText: 'Year 8 tasks' })).toBeVisible();
    await expect(page.locator('.search-manage-row')).toHaveCount(0);
    await page.keyboard.press('Escape');

    // A new match for the alert search becomes a notification that opens the search.
    const info = await page.evaluate(async () => {
      await checkNotifications();                       // arms the alert quietly and remembers current matches
      const s = (await loadSavedSearches()).find((x: { alert: boolean }) => x.alert)!;
      const parsed = searchParseQuery(s.q);
      ensureContentSearch(() => {});
      for (let i = 0; i < 80 && contentSearchPending(); i++) await new Promise(r => setTimeout(r, 100));
      const groups = contentSearchMatches(parsed.tokens, 3, parsed.chips);
      const grp = (groups.find((g: { src: { id: string } }) => g.src.id === 'tasks') || groups[0])!;
      const hit = grp.hits[0]!;
      delete notifyState.seen[`saved-search:${s.id}:${grp.src.id}:${hit.id ?? hit.title}`];
      const fresh = await runNotificationCheck({ announce: false });
      return {
        fresh: fresh.map((i: { kind: string; title: string; target?: { type?: string } }) => ({ kind: i.kind, title: i.title, target: i.target })),
        q: s.q,
      };
    });
    expect(info.fresh.some((i: { kind: string; title: string; target?: { type?: string } }) => i.kind === 'search' && i.title === 'New match for “Year 8 tasks”' && i.target?.type === 'savedSearch')).toBe(true);
    await gotoPage(page, 'notifications');
    const row = page.locator('.notify-row').filter({ hasText: 'New match for “Year 8 tasks”' }).first();
    await expect(row).toBeVisible();
    await row.click();
    await page.waitForTimeout(500);
    await expect(page.locator('.app-search-input')).toHaveValue(info.q);
    await expect(page.locator('.search-results')).toBeVisible();
    await expect(page.locator('.search-result').filter({ hasText: 'CURRENT YEAR Task: work for Year 8' }).first()).toBeVisible();
    expect(await previewErrors(page)).toEqual([]);
  });

  test('grade goals set, mark, summarise, persist and remove for a subject', async ({ page }) => {
    await openApp(page);
    await gotoPage(page, 'tasks');
    const card = page.locator('.grades-card');
    await expect(card).toBeVisible();
    const first = card.locator('.grade-item').first();
    const subject = (await first.locator('.grade-name').textContent())!.trim();

    // A goal must be a whole number from 1 to 100.
    await first.locator('.grade-goal-add').click();
    const editor = page.locator('.grade-goal-editor');
    await editor.locator('.grade-goal-input').fill('150');
    await editor.locator('.btn', { hasText: 'Save' }).click();
    await expect(editor).toBeVisible();
    expect(await page.evaluate(async () => Object.keys((await browser.storage.local.get('gradeGoals')).gradeGoals || {}).length)).toBe(0);

    await editor.locator('.grade-goal-input').fill('95');
    await editor.locator('.btn', { hasText: 'Save' }).click();
    const chip = card.locator('.grade-item').first().locator('.grade-goal-chip');
    await expect(chip).toHaveText('Goal 95%');
    await expect(card.locator('.grade-item').first().locator('.grade-goal-mark')).toBeVisible();
    await expect(card.locator('.grade-goal-summary')).toContainText(/\d+ of \d+ subject/);
    await expect.poll(async () => page.evaluate(async (name) => {
      const goals = (await browser.storage.local.get('gradeGoals')).gradeGoals || {};
      return goals[name]?.target ?? null;
    }, subject)).toBe(95);

    // The goal survives a reload.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await gotoPage(page, 'tasks');
    const reloaded = page.locator('.grades-card .grade-item').filter({ has: page.locator('.grade-name', { hasText: subject }) }).first();
    await expect(reloaded.locator('.grade-goal-chip')).toHaveText('Goal 95%');

    // Remove the goal.
    await reloaded.locator('.grade-goal-chip').click();
    const edit2 = page.locator('.grade-goal-editor');
    await expect(edit2).toBeVisible();
    await edit2.locator('.btn', { hasText: 'Remove goal' }).click();
    await expect(page.locator('.grades-card .grade-goal-chip')).toHaveCount(0);
    expect(await page.evaluate(async () => Object.keys((await browser.storage.local.get('gradeGoals')).gradeGoals || {}).length)).toBe(0);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('a backup round-trips saved searches, grade goals, Home layouts and theme presets', async ({ page }) => {
    await openApp(page);
    await page.evaluate(async () => {
      await saveSearchNow('NO GROUP', 'Saved work', { alert: true });
      setGradeGoal('Mathematics', 85);
      await browser.storage.local.set({
        layoutPresets: [{ id: 'l1', name: 'Evening', widgets: defaultLayout() }],
        activeLayoutId: 'l1',
      });
      settings.appearance.presets = sanitiseThemePresets([{ id: 't1', name: 'Night', look: { theme: 'dark', fontSize: 18 } }]);
      await saveSettings({ now: true });
      await new Promise(r => setTimeout(r, 30));
    });
    const backup = await page.evaluate(() => buildBackup({ withImage: false }));
    const restored = await page.evaluate((b) => checkBackup(b), backup);
    expect(restored.activeLayoutId).toBe('l1');
    expect(restored.layoutPresets.map((p: { name: string }) => p.name)).toEqual(['Evening']);
    expect(restored.savedSearches).toHaveLength(1);
    expect(restored.savedSearches[0]).toMatchObject({ name: 'Saved work', q: 'NO GROUP', alert: true });
    expect(restored.gradeGoals.Mathematics).toMatchObject({ target: 85 });
    expect(restored.settings.appearance.presets.map((p: { name: string }) => p.name)).toEqual(['Night']);
    expect(restored.settings.appearance.presets[0].look.theme).toBe('dark');
    expect(await previewErrors(page)).toEqual([]);
  });
});
