import { test, expect } from '@playwright/test';
import { gotoPage, openApp } from './helpers';

test.describe('untrusted Compass data', () => {
  test('hostile feed HTML is sanitised before it reaches the page', async ({ page }) => {
    await page.route('**/Services/Feed.svc/GetFeedItems', async route => {
      const response = await route.fetch();
      const data = await response.json();
      const list = Array.isArray(data) ? data : (data.d ?? data.data ?? data.items ?? data.feedItems ?? []);
      expect(Array.isArray(list)).toBe(true);
      list[0].title = '<img src="/x.png" onerror="window.__xss=\'title\'">Hostile but readable title';
      list[0].itemContent = [
        '<p id="safe-para" onclick="window.__xss=\'click\'">Safe text <strong>bold</strong>',
        '<script>window.__xss=\'script\'</script></p>',
        '<img src="https://evil.example/track.png" alt="tracker" onerror="window.__xss=\'img\'">',
        '<img src="/download/secure/cdn/mock-photo.svg" alt="Allowed local" onerror="window.__xss=\'img2\'">',
        '<a id="bad-link" href="javascript:window.__xss=\'link\'">bad link</a>',
        '<a id="good-link" href="https://example.com/page" target="_self" rel="opener">good link</a>',
        '<iframe src="https://evil.example/frame"></iframe>',
        '<svg onload="window.__xss=\'svg\'"><circle r="4"></circle></svg>',
      ].join('');
      await route.fulfill({ response, json: data });
    });

    await openApp(page);
    await gotoPage(page, 'news');
    await page.locator('.feed-index-item').first().click();
    await expect(page.locator('.feed-reader')).toBeVisible();
    await expect(page.locator('.feed-reader')).toContainText('Hostile but readable title');
    await expect(page.locator('.feed-reader')).toContainText('Safe text bold');
    await page.waitForTimeout(350);

    expect(await page.evaluate(() => (window as unknown as { __xss?: string }).__xss)).toBeUndefined();
    const rich = page.locator('.feed-reader .rich');
    await expect(rich).toBeVisible();
    await expect(rich.locator('script')).toHaveCount(0);
    await expect(rich.locator('iframe')).toHaveCount(0);
    await expect(rich.locator('svg')).toHaveCount(0);
    await expect(rich.locator('img[src*="evil.example"]')).toHaveCount(0);
    await expect(rich.locator('[onclick], [onerror], [onload]')).toHaveCount(0);
    const bad = rich.locator('a', { hasText: 'bad link' });
    await expect(bad).toHaveCount(1);
    await expect(bad).not.toHaveAttribute('href', /javascript/i);
    await expect(bad).not.toHaveAttribute('id');
    const good = rich.locator('a[href="https://example.com/page"]');
    await expect(good).toHaveCount(1);
    await expect(good).toHaveAttribute('target', '_blank');
    await expect(good).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
