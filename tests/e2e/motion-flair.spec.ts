import { test, expect, type Locator, type Page } from '@playwright/test';
import { closeCustomise, gotoPage, openApp, openCustomise, settingsRow } from './helpers';

function rgb(color: string): [number, number, number] | null {
  const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return m ? [Number(m[1] ?? 0), Number(m[2] ?? 0), Number(m[3] ?? 0)] : null;
}
function contrastRatio(a: string, b: string): number {
  const pa = rgb(a), pb = rgb(b);
  if (!pa || !pb) throw new Error(`could not parse colours: ${a} / ${b}`);
  const lum = ([r, g, bl]: [number, number, number]) => {
    const lin = (x: number) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(bl);
  };
  const la = lum(pa), lb = lum(pb);
  const hi = Math.max(la, lb), lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}
async function expectFillContrast(page: Page, row: Locator, child: Locator) {
  await expect(row).toBeVisible();
  await row.hover();
  await page.waitForTimeout(300);
  await expect(child).toBeVisible();
  const [bg, fg] = await Promise.all([
    row.evaluate(el => getComputedStyle(el).backgroundColor),
    child.evaluate(el => getComputedStyle(el).color),
  ]);
  expect(contrastRatio(bg, fg), `hovered row text contrast (${fg} on ${bg})`).toBeGreaterThanOrEqual(4.5);
}

async function pseudo(page: Page, selector: string, prop: string, which: '::before' | '::after' = '::before') {
  const loc = page.locator(selector).first();
  await expect(loc, `${selector} should be present`).toBeVisible();
  return loc.evaluate((el, [which, prop]) => getComputedStyle(el, which).getPropertyValue(prop), [which, prop] as const);
}

async function hoverTransform(page: Page, selector: string) {
  const loc = page.locator(selector).first();
  await expect(loc, `${selector} should be present`).toBeVisible();
  await page.waitForTimeout(150);
  await loc.hover();
  await page.waitForTimeout(380);
  return loc.evaluate((el) => getComputedStyle(el).transform);
}

test.describe('newer cards, motion and visual flair', () => {
  test('newer page cards follow hover, press, ripple and click settings', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('bcPreviewStorageV1', JSON.stringify({
        settings: { appearance: { fx: { ripple: true } } },
      }));
    });
    await openApp(page);

    await gotoPage(page, 'docs');
    expect(await hoverTransform(page, '.doc-tree-wrap'), 'docs tree panel lifts on hover').not.toBe('none');
    const docFile = page.locator('.doc-tree .res-file').first();
    await expectFillContrast(page, docFile, docFile.locator('.chip').first());
    const head = page.locator('.doc-tree .res-head').first();
    await expect(head).toBeVisible();
    await head.click();
    await expect(head.locator('.ripple'), 'docs tree row gets a click ripple').toHaveCount(1);

    await gotoPage(page, 'classes');
    expect(await hoverTransform(page, '.classes-groups'), 'classes group panel lifts on hover').not.toBe('none');
    expect(await hoverTransform(page, '.class-card'), 'class card lifts on hover').not.toBe('none');

    await gotoPage(page, 'health');
    const healthSum = page.locator('.health-sum').first();
    await expectFillContrast(page, healthSum, healthSum.locator('.health-dur'));
    const stat = page.locator('.health-stat').first();
    expect(await hoverTransform(page, '.health-stat'), 'health stat card lifts on hover').not.toBe('none');
    const box = await stat.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await expect.poll(() => stat.evaluate((el) => el.classList.contains('squishing'))).toBe(true);
    expect(await stat.evaluate((el) => el.style.scale)).not.toBe('');
    await page.mouse.up();
    await expect.poll(() => stat.evaluate((el) => el.classList.contains('squishing'))).toBe(false);

    await gotoPage(page, 'events');
    expect(await hoverTransform(page, '.ev-panel'), 'events panel lifts on hover').not.toBe('none');
    const evRow = page.locator('.ev-row').first();
    await expect(evRow).toBeVisible();
    await expectFillContrast(page, evRow, evRow.locator('.ev-tile span').first());
    const evBox = await evRow.boundingBox();
    expect(evBox).not.toBeNull();
    await page.mouse.move(evBox!.x + evBox!.width / 2, evBox!.y + evBox!.height / 2);
    await page.mouse.down();
    await expect.poll(() => evRow.evaluate((el) => el.classList.contains('squishing'))).toBe(true);
    await expect(evRow.locator('.ripple'), 'event rows get a click ripple').toHaveCount(1);
    await page.mouse.up();
    await expect(page.locator('.win')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.win')).toHaveCount(0);

    await gotoPage(page, 'reports');
    expect(await hoverTransform(page, '.ev-panel'), 'reports panel lifts on hover').not.toBe('none');
    const repRow = page.locator('.rep-row').first();
    await expect(repRow).toBeVisible();
    await expectFillContrast(page, repRow, repRow.locator('.ev-name'));
    const repBox = await repRow.boundingBox();
    expect(repBox).not.toBeNull();
    await page.mouse.move(repBox!.x + 40, repBox!.y + repBox!.height / 2);
    await page.mouse.down();
    await expect.poll(() => repRow.evaluate((el) => el.classList.contains('squishing'))).toBe(true);
    await expect(repRow.locator('.ripple'), 'report rows get a click ripple').toHaveCount(1);
    await page.mouse.up();

    await gotoPage(page, 'tasks');
    const tgHead = page.locator('.tg-head').first();
    await expectFillContrast(page, tgHead, tgHead.locator('.chip').first());
    await gotoPage(page, 'news');
    const chronTop = page.locator('.chron-top').first();
    await expectFillContrast(page, chronTop, chronTop.locator('.chron-title'));
  });

  test('home widgets keep 3D tilt and cursor glow', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('bcPreviewStorageV1', JSON.stringify({
        settings: { appearance: { fx: { cardHover: 'tilt', glow: true } } },
      }));
    });
    await openApp(page);
    const widget = page.locator('.card.widget').first();
    await expect(widget).toBeVisible();
    const box = await widget.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width * 0.35, box!.y + box!.height * 0.4);
    await expect.poll(() => widget.evaluate((el) => el.style.transform)).toContain('perspective');
    await expect.poll(() => widget.evaluate((el) => el.classList.contains('glow'))).toBe(true);
  });

  test('visual flair adds accent bars and soft glows to newer pages and can be turned off', async ({ page }) => {
    await openApp(page);
    const backgroundImage = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).backgroundImage);
    // Default "subtle" already washes the shell, while keeping the controls readable.
    expect(await backgroundImage('.appbar'), 'subtle app bar wash').toContain('linear-gradient');
    expect(await backgroundImage('.nav'), 'subtle sidebar wash').toContain('linear-gradient');
    expect(await backgroundImage('.main'), 'subtle page glows').toContain('radial-gradient');
    expect(await backgroundImage('.nav-quick-btn'), 'subtle quick action tint').toContain('linear-gradient');
    await openCustomise(page, 'Layout and pages');
    const flair = (await settingsRow(page, 'Visual flair')).locator('select');
    await flair.selectOption('bold');
    await closeCustomise(page);

    await gotoPage(page, 'docs');
    expect(await backgroundImage('.appbar'), 'app bar has a soft accent wash').toContain('linear-gradient');
    expect(await backgroundImage('.nav'), 'sidebar has a soft accent wash').toContain('linear-gradient');
    expect(await backgroundImage('.main'), 'page background has soft accent glows').toContain('radial-gradient');
    expect(await backgroundImage('.nav-quick-btn'), 'quick actions get a subtle tint').toContain('linear-gradient');
    expect(await pseudo(page, '.doc-title', 'content')).not.toBe('none');
    expect(await pseudo(page, '.doc-title', 'background-image')).toContain('linear-gradient');
    expect(await pseudo(page, '.doc-tree-wrap', 'background-image')).toContain('radial-gradient');
    expect(await pseudo(page, '.doc-preview-wrap', 'background-image')).toContain('radial-gradient');
    expect(await pseudo(page, '.doc-preview', 'background-image')).toContain('radial-gradient');

    await gotoPage(page, 'health');
    expect(await pseudo(page, '.health-stat-label', 'background-image')).toContain('linear-gradient');
    expect(await pseudo(page, '.health-stat', 'background-image')).toContain('radial-gradient');
    expect(await pseudo(page, '.health-original-title', 'background-image')).toContain('linear-gradient');
    expect(await pseudo(page, '.health-original', 'background-image')).toContain('radial-gradient');

    await gotoPage(page, 'classes');
    expect(await pseudo(page, '.classes-header h2', 'background-image')).toContain('linear-gradient');
    expect(await pseudo(page, '.class-card .feed-title', 'background-image')).toContain('linear-gradient');
    expect(await pseudo(page, '.classes-groups', 'background-image')).toContain('radial-gradient');

    await gotoPage(page, 'reports');
    expect(await pseudo(page, '.ev-month', 'background-image')).toContain('linear-gradient');
    expect(await pseudo(page, '.ev-panel', 'background-image')).toContain('radial-gradient');

    await gotoPage(page, 'events');
    expect(await pseudo(page, '.ev-month', 'background-image')).toContain('linear-gradient');
    expect(await pseudo(page, '.ev-panel', 'background-image')).toContain('radial-gradient');

    await openCustomise(page, 'Layout and pages');
    await (await settingsRow(page, 'Visual flair')).locator('select').selectOption('off');
    await closeCustomise(page);
    expect(await pseudo(page, '.ev-panel', 'content')).toBe('none');
    expect(await pseudo(page, '.ev-month', 'content')).toBe('none');
    expect(await backgroundImage('.appbar'), 'flair off removes the app bar wash').toBe('none');
    expect(await backgroundImage('.nav'), 'flair off removes the sidebar wash').toBe('none');
    expect(await backgroundImage('.main'), 'flair off removes the page glows').toBe('none');
    expect(await backgroundImage('.nav-quick-btn'), 'flair off removes the quick action tint').toBe('none');
  });
});
