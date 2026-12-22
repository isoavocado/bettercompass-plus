import { test, expect, type Page } from '@playwright/test';
import { closeCustomise, gotoPage, hostSetting, openApp, openCustomise, settingsRow } from './helpers';

interface FrameStats {
  page: string;
  glass: boolean;
  frames: number;
  avg: number;
  p95: number;
  max: number;
  longTasks: number;
  scrolled: number;
  maxScroll: number;
}

async function measureScroll(page: Page): Promise<Omit<FrameStats, 'page' | 'glass'>> {
  return page.evaluate(async () => {
    const root = document.getElementById('cct-tt-host')?.shadowRoot;
    const scroller = (root?.querySelector('.main') ?? root?.querySelector('.page-body')) as HTMLElement | null;
    if (!scroller) return { frames: 0, avg: 0, p95: 0, max: 0, longTasks: 0, scrolled: 0, maxScroll: 0 };
    const startTop = 0;
    const prevBehavior = scroller.style.getPropertyValue('scroll-behavior');
    const prevPriority = scroller.style.getPropertyPriority('scroll-behavior');
    scroller.style.setProperty('scroll-behavior', 'auto', 'important');   // measure frames, not smooth-scroll easing
    scroller.scrollTop = startTop;
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    let longTasks = 0;
    let obs: PerformanceObserver | null = null;
    try {
      obs = new PerformanceObserver(list => { longTasks += list.getEntries().length; });
      obs.observe({ entryTypes: ['longtask'] });
    } catch { /* longtask not supported */ }
    const deltas: number[] = [];
    const duration = 1100;
    let start = 0, last = 0;
    await new Promise<void>(resolve => {
      const tick = (t: number) => {
        if (!start) { start = t; last = t; }
        else { deltas.push(t - last); last = t; }
        const p = Math.min(1, (t - start) / duration);
        scroller.scrollTop = maxScroll > 0 ? startTop + (maxScroll - startTop) * p : startTop;
        if (t - start < duration) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    obs?.disconnect();
    const scrolled = Math.abs(scroller.scrollTop - startTop);
    scroller.scrollTop = startTop;
    if (prevBehavior) scroller.style.setProperty('scroll-behavior', prevBehavior, prevPriority);
    else scroller.style.removeProperty('scroll-behavior');
    deltas.sort((a, b) => a - b);
    const sum = deltas.reduce((a, b) => a + b, 0);
    const p95 = deltas[Math.min(deltas.length - 1, Math.floor(deltas.length * 0.95))] ?? 0;
    return {
      frames: deltas.length,
      avg: deltas.length ? sum / deltas.length : 0,
      p95,
      max: deltas[deltas.length - 1] ?? 0,
      longTasks,
      scrolled,
      maxScroll,
    };
  });
}

test.describe('scroll performance', () => {
  test('main pages stay smooth with glass off and frosted glass on', async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await openApp(page);
    const pages = ['home', 'timetable', 'news', 'tasks'];
    const results: FrameStats[] = [];

    const run = async (glass: boolean) => {
      for (const id of pages) {
        await gotoPage(page, id);
        await page.waitForTimeout(350);
        const stats = await measureScroll(page);
        results.push({ page: id, glass, ...stats });
      }
    };

    await run(false);
    await openCustomise(page, 'Liquid glass');
    await page.locator('.bc-customise label.row.check').filter({ hasText: 'Turn on Liquid glass' }).locator('input').check();
    await (await settingsRow(page, 'Glass style')).locator('select').selectOption('frosted');
    await closeCustomise(page);
    await expect.poll(() => hostSetting(page, 'data-liquid')).toBe('');
    await expect.poll(() => hostSetting(page, 'data-glass-frosted')).toBe('');
    await run(true);

    for (const line of results) console.log(`[perf] ${JSON.stringify(line)}`);
    for (const r of results) {
      expect(r.frames, `${r.page} glass=${r.glass} should collect frames`).toBeGreaterThan(20);
      expect(r.avg, `${r.page} glass=${r.glass} average frame time`).toBeLessThan(34);
      expect(r.p95, `${r.page} glass=${r.glass} p95 frame time`).toBeLessThan(60);
      expect(r.longTasks, `${r.page} glass=${r.glass} long tasks`).toBeLessThanOrEqual(4);
      if (r.maxScroll > 10) expect(r.scrolled, `${r.page} glass=${r.glass} should actually scroll`).toBeGreaterThan(5);
    }
  });
});
