import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { closeCustomise, gotoPage, hostSetting, openApp, openCustomise, previewErrors, settingsRow, FIXED_TIME } from './helpers';

async function openTools(page: Page, tab?: string): Promise<void> {
  await gotoPage(page, 'tools');
  if (tab) {
    await page.locator(`.tools-page .tab[data-tool="${tab}"]`).click();
    await page.waitForTimeout(350);
  }
}

async function boardPixel(page: Page, fx: number, fy: number): Promise<number[]> {
  return page.evaluate(([x, y]) => {
    const root = document.getElementById('cct-tt-host')?.shadowRoot;
    const c = root?.querySelector('#boardCanvas') as HTMLCanvasElement | null;
    if (!c) return [0, 0, 0, 0];
    const ctx = c.getContext('2d');
    if (!ctx) return [0, 0, 0, 0];
    return [...ctx.getImageData(Math.round(c.width * x), Math.round(c.height * y), 1, 1).data];
  }, [fx, fy] as const);
}

test.describe('tools page', () => {
  test('opens from the sidebar, the search bar and the command palette, with keyboard tabs', async ({ page }) => {
    await openApp(page);
    await expect(page.locator('.nav-item[data-id="tools"]:visible').first()).toBeVisible();
    await openTools(page);
    await expect(page.locator('.tools-page .tab')).toHaveCount(8);
    await expect(page.locator('.tools-page .tab[aria-selected="true"]')).toHaveAttribute('data-tool', 'calc');
    await expect(page.locator('#panel-calc .calc-display')).toBeVisible();

    // Keyboard arrows move between tabs and activate them.
    await page.locator('.tools-page .tab[data-tool="calc"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.tools-page .tab[aria-selected="true"]')).toHaveAttribute('data-tool', 'convert');
    await expect(page.locator('#panel-convert')).toBeVisible();
    await page.keyboard.press('End');
    await expect(page.locator('.tools-page .tab[aria-selected="true"]')).toHaveAttribute('data-tool', 'timer');
    await page.keyboard.press('Home');
    await expect(page.locator('.tools-page .tab[aria-selected="true"]')).toHaveAttribute('data-tool', 'calc');
    expect(await previewErrors(page)).toEqual([]);
  });

  test('app bar search opens a named tool, and the palette lists tool commands', async ({ page }) => {
    await openApp(page);
    await page.locator('.app-search-input').fill('calculator');
    const result = page.locator('.search-result').filter({ hasText: 'Calculator' }).first();
    await expect(result).toBeVisible();
    await result.click();
    await page.waitForTimeout(600);
    await expect(page.locator('.tools-page .tab[aria-selected="true"]')).toHaveAttribute('data-tool', 'calc');

    await page.keyboard.press('Control+k');
    await expect(page.locator('.bc-palette')).toBeVisible();
    await page.locator('.bc-palette-input').fill('whiteboard');
    const cmd = page.locator('.bc-palette-result').filter({ hasText: 'Open whiteboard' }).first();
    await expect(cmd).toBeVisible();
    await cmd.click();
    await page.waitForTimeout(600);
    await expect(page.locator('.tools-page .tab[aria-selected="true"]')).toHaveAttribute('data-tool', 'board');
    await expect(page.locator('#boardCanvas')).toBeVisible();
  });

  test('a Tools page switched off in search filters is left out of results', async ({ page }) => {
    await openApp(page);
    await page.locator('.app-search-filter').click();
    const row = page.locator('.search-filter-row').filter({ hasText: /^Tools$/ }).first();
    await expect(row).toBeVisible();
    await row.locator('input').uncheck();
    await page.locator('.app-search-input').fill('calculator');
    await page.waitForTimeout(250);
    await expect(page.locator('.search-result').filter({ hasText: 'Calculator' })).toHaveCount(0);
  });

  test('calculator works from keys and keyboard, reports errors and keeps history', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'calc');
    await page.locator('.tools-page .calc-display').click();
    await page.keyboard.type('0.1+0.2');
    await page.keyboard.press('Enter');
    await expect(page.locator('#calcResult')).toHaveText('0.3');
    await expect(page.locator('#calcHist .hist-item')).toHaveCount(1);

    await page.keyboard.type('1/0');
    await page.keyboard.press('Enter');
    await expect(page.locator('#calcResult')).toHaveText('Cannot divide by zero');
    await expect(page.locator('#calcResult')).toHaveClass(/error/);
    await expect(page.locator('#calcHist .hist-item')).toHaveCount(1);

    await page.locator('#calcAc').click();
    await page.locator('.seg-btn[data-angle="rad"]').click();
    await page.locator('#calcKeys .key[data-insert="sin("]').click();
    await page.keyboard.type('p/2');
    await page.locator('#calcKeys .key[data-action="equals"]').click();
    await expect(page.locator('#calcResult')).toHaveText('1');
    await expect(page.locator('#calcHist .hist-item')).toHaveCount(2);

    await page.locator('#calcKeys .key[data-insert="sqrt("]').click();
    await page.keyboard.type('-4');
    await page.locator('#calcKeys .key[data-action="equals"]').click();
    await expect(page.locator('#calcResult')).toHaveText('Not a real number');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await openTools(page, 'calc');
    await expect(page.locator('.seg-btn[data-angle="rad"]')).toHaveClass(/active/);
    await expect(page.locator('#calcHist .hist-item')).toHaveCount(2);
    await page.locator('#calcHist .hist-item').first().click();
    await expect(page.locator('#calcExpr')).toContainText('sin');
    await expect(page.locator('#calcResult')).toHaveText('1');
    await page.locator('#calcClearHist').click();
    await expect(page.locator('#calcHist .hist-item')).toHaveCount(0);
  });

  test('unit converter converts values, changes category and swaps units', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'convert');
    await expect(page.locator('#convEq')).toHaveText('1 m = 100 cm');
    await page.locator('#convFrom').fill('5');
    await expect(page.locator('#convTo')).toHaveValue('500');
    await page.locator('#convCategory').selectOption('temperature');
    await expect(page.locator('#convFrom')).toHaveValue('0');
    await expect(page.locator('#convTo')).toHaveValue('32');
    await page.locator('#convFrom').fill('100');
    await expect(page.locator('#convTo')).toHaveValue('212');
    await page.locator('#convSwap').click();
    await expect(page.locator('#convFromUnit')).toHaveValue('f');
    await expect(page.locator('#convToUnit')).toHaveValue('c');
  });

  test('formula sheets search, copy and keep notes after reload', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'formulas');
    await expect(page.locator('#formulaCards .formula-card')).toHaveCount(7);
    await expect(page.locator('#sheetList .sheet-btn')).toHaveCount(9);
    await page.locator('#formulaSearch').fill('pythagoras');
    await expect(page.locator('#formulaCards .formula-card')).toHaveCount(1);
    await page.locator('#formulaSearch').fill('');
    await page.locator('#sheetList .sheet-btn').filter({ hasText: 'Biology' }).click();
    await expect(page.locator('#sheetTitle')).toContainText('Biology');
    await page.locator('#formulaCards .formula-note').first().fill('Remember this one');
    await page.locator('#sheetNotes').fill('Biology sheet notes');
    await page.waitForTimeout(450);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await openTools(page, 'formulas');
    await page.locator('#sheetList .sheet-btn').filter({ hasText: 'Biology' }).click();
    await expect(page.locator('#sheetNotes')).toHaveValue('Biology sheet notes');
    await expect(page.locator('#formulaCards .formula-note').first()).toHaveValue('Remember this one');
  });

  test('citation generator previews APA 7, saves and reloads citations', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'cite');
    await page.locator('#citeAuthors').fill('Orwell, George');
    await page.locator('#citeYear').fill('1949');
    await page.locator('#citeTitle').fill('Nineteen Eighty-Four');
    await page.locator('#citeContainer').fill('Secker & Warburg');
    await expect(page.locator('#citePreview')).toContainText('Orwell, G. (1949). Nineteen Eighty-Four. Secker & Warburg.');
    await expect(page.locator('#citeInText')).toContainText('(Orwell, 1949)');
    await page.locator('#citeSave').click();
    await expect(page.locator('#citeSavedCount')).toHaveText('1');
    await expect(page.locator('#citeSaved .saved-row')).toHaveCount(1);
    await expect(page.locator('#citeSaved .saved-row')).toContainText('Nineteen Eighty-Four');

    await page.locator('.seg-btn[data-style="harvard"]').click();
    await expect(page.locator('#citePreview')).toContainText('Orwell, G. (1949) Nineteen Eighty-Four.');
    await page.locator('.seg-btn[data-style="apa7"]').click();

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await openTools(page, 'cite');
    await expect(page.locator('#citeSavedCount')).toHaveText('1');
    await expect(page.locator('#citeSaved .saved-row')).toContainText('Nineteen Eighty-Four');
  });

  test('circuits solves Ohm’s law and resistor totals', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'circuits');
    await page.locator('#ohmClear').click();
    await page.locator('#ohmVoltage').fill('12');
    await page.locator('#ohmResistance').fill('4');
    await expect(page.locator('#ohmCurrent')).toHaveValue('3');
    await expect(page.locator('#ohmPower')).toHaveValue('36');
    await expect(page.locator('#ohmChip')).toHaveText('Solved');
    await page.locator('[data-ohm][data-p="60"][data-v="240"]').click();
    await expect(page.locator('#ohmCurrent')).toHaveValue('0.25');
    await expect(page.locator('#ohmPower')).toHaveValue('60');
    await page.locator('#resValues').fill('10, 10');
    await expect(page.locator('#resSeries')).toHaveText('20 Ω');
    await expect(page.locator('#resParallel')).toHaveText('5 Ω');
    await page.locator('#resValues').fill('');
    await expect(page.locator('#resSeries')).toHaveText('—');
  });

  test('whiteboard draws, undoes, exports a 1600×1000 PNG, keeps strokes and recolours with the theme', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'board');
    await page.waitForTimeout(700);
    const box = await page.locator('#boardCanvas').boundingBox();
    expect(box).not.toBeNull();
    const lightPaper = await page.locator('.tools-page').evaluate(el => el.style.getPropertyValue('--board-paper'));
    // Draw a line across the upper third.
    await page.mouse.move(box!.x + box!.width * 0.2, box!.y + box!.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width * 0.6, box!.y + box!.height * 0.3, { steps: 10 });
    await page.mouse.up();
    await expect(page.locator('#boardWrap')).toHaveClass(/has-ink/);
    await expect(page.locator('#boardUndo')).toBeEnabled();
    const inkLight = await boardPixel(page, 0.4, 0.3);
    expect(inkLight[3], 'a stroke pixel is drawn').toBeGreaterThan(0);
    expect(inkLight[0], 'light theme ink is dark').toBeLessThan(120);

    await page.locator('#boardUndo').click();
    await expect(page.locator('#boardWrap')).not.toHaveClass(/has-ink/);
    await expect(page.locator('#boardRedo')).toBeEnabled();
    await page.locator('#boardRedo').click();
    await expect(page.locator('#boardWrap')).toHaveClass(/has-ink/);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#boardDownload').click(),
    ]);
    expect(download.suggestedFilename()).toBe('complus-whiteboard.png');
    const file = await download.path();
    const png = fs.readFileSync(file);
    expect(png.readUInt32BE(16)).toBe(1600);
    expect(png.readUInt32BE(20)).toBe(1000);

    // Strokes survive a page switch.
    await gotoPage(page, 'home');
    await gotoPage(page, 'tools');
    await expect(page.locator('.tools-page .tab[aria-selected="true"]')).toHaveAttribute('data-tool', 'board');
    await page.waitForTimeout(300);
    await expect(page.locator('#boardWrap')).toHaveClass(/has-ink/);

    // Dark theme redraws the board ink and paper from the new palette.
    await openCustomise(page, 'Appearance');
    await (await settingsRow(page, 'Theme')).locator('select').selectOption('dark');
    await expect.poll(() => hostSetting(page, 'data-theme')).toBe('dark');
    await closeCustomise(page);
    await page.waitForTimeout(900);
    await expect(page.locator('#boardWrap')).toHaveClass(/has-ink/);
    const darkPaper = await page.locator('.tools-page').evaluate(el => el.style.getPropertyValue('--board-paper'));
    expect(darkPaper).not.toBe(lightPaper);
    const inkDark = await boardPixel(page, 0.4, 0.3);
    expect(inkDark[3]).toBeGreaterThan(0);
    expect(inkDark[0], 'dark theme ink is light').toBeGreaterThan(170);
    expect(inkDark[0]).not.toBe(inkLight[0]);

    await page.locator('#boardClear').click();
    await expect(page.locator('#boardWrap')).not.toHaveClass(/has-ink/);
  });

  test('graph plots a function, updates the point table and reports bad input', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'graph');
    await expect(page.locator('#graphTable .ref-row')).toHaveCount(5);
    await expect(page.locator('#graphExpr')).toHaveValue('x^2');
    const blank = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      const c = root?.querySelector('#graphCanvas') as HTMLCanvasElement | null;
      return !!c && c.width > 50 && c.height > 50;
    });
    expect(blank).toBe(true);
    const before = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      const c = root?.querySelector('#graphCanvas') as HTMLCanvasElement;
      return c.toDataURL().length;
    });
    await page.locator('[data-graph="sin(x)"]').click();
    await expect(page.locator('#graphExpr')).toHaveValue('sin(x)');
    await expect(page.locator('#graphTable .ref-row').first()).toContainText('x = -10');
    await expect(page.locator('#graphHint')).toHaveClass(/^(?!.*bad)/);
    const after = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      const c = root?.querySelector('#graphCanvas') as HTMLCanvasElement;
      return c.toDataURL().length;
    });
    expect(after).not.toBe(before);
    await page.locator('#graphXmin').fill('5');
    await page.locator('#graphXmax').fill('1');
    await expect(page.locator('#graphHint')).toContainText('x max must be greater than x min');
    await page.locator('#graphXmin').fill('-10');
    await page.locator('#graphXmax').fill('10');
    await page.locator('#graphYRange').selectOption('-5,5');
    await expect(page.locator('#graphHint')).not.toHaveClass(/bad/);
    await page.locator('#graphExpr').fill('sqrt(-1)');
    await expect(page.locator('#graphHint')).toContainText('No points');
  });

  test('focus timer counts down with a running clock, pauses, resets and completes a session', async ({ page }) => {
    test.setTimeout(90_000);
    await page.clock.install({ time: FIXED_TIME });
    await page.clock.pauseAt(FIXED_TIME);
    await page.goto('/');
    await expect(page.locator('.appbar')).toBeVisible();
    await expect(page.locator('.nav-item[data-id="home"]').first()).toBeAttached();
    await openTools(page, 'timer');
    await expect(page.locator('#timerDigits')).toHaveText('25:00');
    await expect(page.locator('#timerStatus')).toHaveText('Ready when you are.');

    await page.locator('#timerStart').click();
    await expect(page.locator('#timerStatus')).toHaveText('Focusing. Stay with it.');
    await expect(page.locator('#timerStart')).toContainText('Pause');
    await page.clock.runFor(21000);
    await expect(page.locator('#timerDigits')).toHaveText('24:39');
    // The ring has no animation and follows the remaining percentage.
    const anim = await page.locator('#timerRing').evaluate(el => getComputedStyle(el).animationName);
    expect(anim).toBe('none');

    await page.locator('#timerStart').click();
    await expect(page.locator('#timerStatus')).toHaveText('Paused.');
    await page.clock.runFor(10000);
    await expect(page.locator('#timerDigits')).toHaveText('24:39');
    await page.locator('#timerStart').click();
    await page.clock.runFor(8000);
    await expect(page.locator('#timerDigits')).toHaveText('24:31');
    await page.locator('#timerReset').click();
    await expect(page.locator('#timerDigits')).toHaveText('25:00');
    await expect(page.locator('#timerStatus')).toHaveText('Ready when you are.');

    await page.locator('.mode-btn[data-mode="short"]').click();
    await expect(page.locator('#timerDigits')).toHaveText('05:00');
    await page.locator('#timerSkip').click();
    await expect(page.locator('.mode-btn[data-mode="focus"]')).toHaveClass(/active/);

    // A 15-minute focus session completes, counts today and moves to a 5-minute break.
    await page.locator('.preset[data-focus="15"]').click();
    await expect(page.locator('#timerDigits')).toHaveText('15:00');
    await page.locator('#timerStart').click();
    await page.clock.runFor(15 * 60 * 1000 + 1000);
    await expect(page.locator('#timerToday')).toHaveText('1');
    await expect(page.locator('#timerModeLabel')).toHaveText('Short break');
    await expect(page.locator('#timerDigits')).toHaveText('05:00');
    await expect(page.locator('#timerStatus')).toContainText('Focus session complete');
    await expect(page.locator('#cycleDots .dot.on')).toHaveCount(1);

    // A custom count is clamped to its limits and shown in the panel.
    await page.locator('#customPresetBtn').click();
    await page.locator('#customFocus').fill('500');
    await page.locator('#customShort').fill('0');
    await page.locator('#applyCustom').click();
    await expect(page.locator('#timerDigits')).toHaveText('01:00');
    await expect(page.locator('#timerStatus')).toContainText('Custom times set');
    await page.locator('.mode-btn[data-mode="focus"]').click();
    await expect(page.locator('#timerDigits')).toHaveText('120:00');
  });

  test('focus timer keeps running across page changes and reload', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'timer');
    await page.locator('.preset[data-focus="50"]').click();
    await expect(page.locator('#timerDigits')).toHaveText('50:00');
    await page.locator('#timerStart').click();
    await expect(page.locator('#timerStart')).toContainText('Pause');

    await gotoPage(page, 'home');
    await gotoPage(page, 'tools');
    await expect(page.locator('.tools-page .tab[aria-selected="true"]')).toHaveAttribute('data-tool', 'timer');
    await expect(page.locator('#timerStart')).toContainText('Pause');
    await expect(page.locator('#timerStatus')).toHaveText('Focusing. Stay with it.');
    await expect(page.locator('#timerDigits')).toHaveText('50:00');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await openTools(page, 'timer');
    await expect(page.locator('#timerStart')).toContainText('Pause');
    await expect(page.locator('#timerStatus')).toHaveText('Focusing. Stay with it.');
    await expect(page.locator('#timerDigits')).toHaveText('50:00');
    await page.locator('#timerStart').click();
    await expect(page.locator('#timerStatus')).toHaveText('Paused.');
    await expect(page.locator('#timerStart')).toContainText('Start');
  });

  test('tools follow liquid glass frosted surfaces, rows and controls', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('bcPreviewStorageV1', JSON.stringify({
        settings: { appearance: { liquid: { on: true, mode: 'frosted', blur: 18, rows: true, controls: true } } },
      }));
    });
    await openApp(page);
    await openTools(page, 'calc');
    await expect.poll(() => hostSetting(page, 'data-liquid')).toBe('');
    await expect.poll(() => hostSetting(page, 'data-glass-frosted')).toBe('');
    await expect.poll(() => hostSetting(page, 'data-glass-rows')).toBe('');
    await expect.poll(() => hostSetting(page, 'data-glass-controls')).toBe('');
    const styles = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')!.shadowRoot!;
      const get = (sel: string) => {
        const n = root.querySelector(sel) as HTMLElement | null;
        if (!n) return null;
        const cs = getComputedStyle(n) as CSSStyleDeclaration & { webkitBackdropFilter?: string };
        return { backdrop: cs.backdropFilter || cs.webkitBackdropFilter || '', bg: cs.backgroundColor, color: cs.color };
      };
      const tabs = [...root.querySelectorAll('.tools-page .tab')] as HTMLElement[];
      const inactive = tabs.find(t => t.getAttribute('aria-selected') !== 'true')!;
      const active = tabs.find(t => t.getAttribute('aria-selected') === 'true')!;
      const pill = root.querySelector('.tools-page .tools-pill') as HTMLElement | null;
      return {
        card: get('.tools-page .tool-panel:not([hidden]) .card'),
        inactive: get('.tools-page .tab[aria-selected="false"]'),
        activeBg: getComputedStyle(active).backgroundColor,
        activeColor: getComputedStyle(active).color,
        pillBg: pill ? getComputedStyle(pill).backgroundColor : '',
        pillOpacity: pill ? getComputedStyle(pill).opacity : '',
        key: get('.tools-page .key'),
        input: get('.tools-page .input'),
        inactiveBg: getComputedStyle(inactive).backgroundColor,
      };
    });
    expect(styles.card?.backdrop, 'cards blur the backdrop').toContain('blur');
    expect(styles.inactive?.backdrop, 'inactive tabs get row glass').toContain('blur');
    expect(styles.key?.backdrop, 'keypad keys get control glass').toContain('blur');
    expect(styles.input?.backdrop, 'text inputs get control glass').toContain('blur');
    expect(styles.pillOpacity, 'the sliding selected-tab pill is visible').toBe('1');
    expect(styles.pillBg, 'the selected-tab pill carries the accent fill').not.toBe(styles.inactiveBg);
    expect(['rgb(255, 255, 255)', 'rgb(0, 0, 0)']).toContain(styles.activeColor);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('motion settings drive tools entrance, hover and buttons while the board stays still', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('bcPreviewStorageV1', JSON.stringify({
        settings: { appearance: { fx: { cardHover: 'lift', buttons: 'both', pageEnter: 'rise', speed: 100, stagger: 60, squish: 'jelly', ripple: true } } },
      }));
    });
    await openApp(page);
    await openTools(page, 'calc');
    expect(await hostSetting(page, 'data-hover')).toBe('lift');
    expect(await hostSetting(page, 'data-btn')).toBe('both');

    // Tab switch plays a staggered card entrance using --stagger.
    await page.locator('.tools-page .tab[data-tool="convert"]').click();
    const enter = await page.evaluate(() => {
      const host = document.getElementById('cct-tt-host')!;
      const root = host.shadowRoot!;
      const main = root.querySelector('.main')!;
      const cards = [...root.querySelectorAll('#panel-convert .card')] as HTMLElement[];
      return {
        main: main.classList.contains('fx-enter'),
        animations: cards.map(c => getComputedStyle(c).animationName),
        delays: cards.map(c => getComputedStyle(c).animationDelay),
        stagger: getComputedStyle(host).getPropertyValue('--stagger'),
      };
    });
    expect(enter.main, 'tab switch adds the entrance class').toBe(true);
    expect(enter.animations[0], 'cards use the chosen page entrance').toBe('fx-rise');
    expect(enter.animations[1]).toBe('fx-rise');
    expect(enter.delays[1], 'second card waits one stagger').toBe('0.06s');
    expect(enter.stagger.trim()).toBe('60ms');

    // Card hover lift on panel cards.
    const card = page.locator('#panel-convert .card').first();
    await card.hover();
    await page.waitForTimeout(420);
    expect(await card.evaluate(el => getComputedStyle(el).transform)).not.toBe('none');

    // Button fill on hover and press scale.
    const copyBtn = page.locator('#convCopy');
    const beforeBg = await copyBtn.evaluate(el => getComputedStyle(el).backgroundColor);
    await copyBtn.hover();
    await page.waitForTimeout(320);
    const hoverBg = await copyBtn.evaluate(el => getComputedStyle(el).backgroundColor);
    expect(hoverBg, 'hover fills the button with the accent').not.toBe(beforeBg);
    const key = page.locator('.tools-page .tab[data-tool="calc"]');
    await key.click();
    await page.waitForTimeout(300);
    const key7 = page.locator('#panel-calc .key[data-insert="7"]');
    const b = await key7.boundingBox();
    expect(b).not.toBeNull();
    await page.mouse.move(b!.x + b!.width / 2, b!.y + b!.height / 2);
    await page.mouse.down();
    await expect.poll(() => key7.evaluate(el => getComputedStyle(el).transform)).toContain('0.94');
    await page.mouse.up();

    // The whiteboard card does not lift, glow-tilt or squish.
    await page.locator('.tools-page .tab[data-tool="board"]').click();
    await page.waitForTimeout(800);
    const board = page.locator('.tools-page .board-card');
    await board.hover();
    await page.waitForTimeout(420);
    // The finished entrance animation can leave an identity matrix on the card; both mean no movement.
    expect(await board.evaluate(el => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    const box = await page.locator('#boardCanvas').boundingBox();
    await page.mouse.move(box!.x + box!.width * 0.5, box!.y + box!.height * 0.5);
    await page.mouse.down();
    await expect.poll(() => board.evaluate(el => el.classList.contains('squishing') || el.style.scale !== '')).toBe(false);
    await page.mouse.up();
    expect(await previewErrors(page)).toEqual([]);
  });

  test('reduced motion stops tools entrance, hover lift and button press', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('bcPreviewStorageV1', JSON.stringify({
        settings: { appearance: { fx: { cardHover: 'lift', buttons: 'both', pageEnter: 'rise', speed: 100, stagger: 60, squish: 'jelly' } } },
      }));
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    await openTools(page, 'calc');
    const card = page.locator('#panel-calc .card').first();
    await card.hover();
    await page.waitForTimeout(250);
    expect(await card.evaluate(el => getComputedStyle(el).transform)).toBe('none');
    await page.locator('.tools-page .tab[data-tool="timer"]').click();
    await page.waitForTimeout(150);
    const enter = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')!.shadowRoot!;
      const main = root.querySelector('.main')!;
      const c = root.querySelector('#panel-timer .card') as HTMLElement | null;
      return { main: main.classList.contains('fx-enter'), anim: c ? getComputedStyle(c).animationName : 'missing' };
    });
    expect(enter.main, 'no entrance class under reduced motion').toBe(false);
    expect(enter.anim).toBe('none');
    const pill = await page.locator('.tools-page .tools-pill').evaluate(el => ({ anim: getComputedStyle(el).animationName, scale: getComputedStyle(el).scale }));
    expect(pill.anim).toBe('none');
    expect(pill.scale).toBe('none');
    const start = page.locator('#timerStart');
    const b = await start.boundingBox();
    await page.mouse.move(b!.x + b!.width / 2, b!.y + b!.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(120);
    expect(await start.evaluate(el => getComputedStyle(el).transform)).toBe('none');
    await page.mouse.up();
    await gotoPage(page, 'home');
    expect(await page.locator('.main').evaluate(el => el.classList.contains('fx-enter'))).toBe(false);
  });

  test('backup export includes tools and restore brings the tool state back', async ({ page }) => {
    test.setTimeout(60_000);
    await openApp(page);
    await openTools(page, 'timer');
    await page.locator('.preset[data-focus="50"]').click();
    await expect(page.locator('#timerDigits')).toHaveText('50:00');
    await page.locator('.tools-page .tab[data-tool="cite"]').click();
    await page.waitForTimeout(300);

    await openCustomise(page, 'Advanced');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('.bc-customise .btn', { hasText: 'Download a backup' }).click(),
    ]);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'complus-tools-'));
    const backupPath = path.join(dir, 'backup.json');
    await download.saveAs(backupPath);
    const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
    expect(backup.data.tools).toBeTruthy();
    expect(backup.data.tools.timer.focusMin).toBe(50);
    expect(backup.data.tools.lastTab).toBe('cite');
    expect(backup.data.tools).not.toHaveProperty('board');
    await closeCustomise(page);

    // Change things after the backup, then restore the file.
    await gotoPage(page, 'tools');
    await page.locator('.tools-page .tab[data-tool="timer"]').click();
    await page.waitForTimeout(250);
    await page.locator('.preset[data-focus="15"]').click();
    await expect(page.locator('#timerDigits')).toHaveText('15:00');
    await page.locator('.tools-page .tab[data-tool="convert"]').click();
    await page.waitForTimeout(250);
    await openCustomise(page, 'Advanced');
    await page.locator('.bc-customise input[type="file"][accept*="json"]').setInputFiles(backupPath);
    const confirm = page.locator('.bc-customise .btn', { hasText: 'Replace my settings with this backup' });
    await expect(confirm).toBeVisible();
    await confirm.click();
    await page.waitForTimeout(1500);
    await expect(page.locator('.appbar')).toBeVisible();
    await gotoPage(page, 'tools');
    await expect(page.locator('.tools-page .tab[aria-selected="true"]')).toHaveAttribute('data-tool', 'cite');
    await page.locator('.tools-page .tab[data-tool="timer"]').click();
    await page.waitForTimeout(300);
    await expect(page.locator('#timerDigits')).toHaveText('50:00');
    await expect(page.locator('.preset[data-focus="50"]')).toHaveClass(/active/);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('tools page fits a 390 px phone screen without sideways scrolling', async ({ page }) => {
    await openApp(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await openTools(page, 'calc');
    const overflow = async () => page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')?.shadowRoot;
      const el = root?.querySelector('.page') as HTMLElement | null;
      return el ? el.scrollWidth - el.clientWidth : -1;
    });
    expect(await overflow()).toBeLessThanOrEqual(4);
    const cols = await page.locator('#panel-calc .calc-grid').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    expect(cols).toBe(1);
    await page.locator('.tools-page .tabs').evaluate(el => { el.scrollLeft = el.scrollWidth; });
    await page.locator('.tools-page .tab[data-tool="timer"]').click();
    await page.waitForTimeout(300);
    expect(await overflow()).toBeLessThanOrEqual(4);
    await expect(page.locator('#timerDigits')).toBeVisible();
    await page.locator('.tools-page .tab[data-tool="formulas"]').click();
    await page.waitForTimeout(300);
    expect(await overflow()).toBeLessThanOrEqual(4);
  });

  test('tab entrance plays once even when the panel updates during it', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'calc');
    await page.waitForTimeout(900);
    await page.evaluate(() => {
      (window as unknown as { __animStarts?: { cls: string; tag: string }[] }).__animStarts = [];
      const root = document.getElementById('cct-tt-host')!.shadowRoot!;
      root.addEventListener('animationstart', e => {
        const t = e.target as Element;
        (window as unknown as { __animStarts: { cls: string; tag: string }[] }).__animStarts.push({
          cls: typeof t.className === 'string' ? t.className : '', tag: t.tagName,
        });
      }, true);
    });
    await page.locator('.tools-page .tab[data-tool="graph"]').click();
    // A graph redraw replaces the point table while the card entrance is still running.
    await page.locator('#graphExpr').fill('sin(x)');
    await page.locator('#graphZoomOut').click();
    await page.waitForTimeout(900);
    const state = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')!.shadowRoot!;
      const pageEl = root.querySelector('.tools-page') as HTMLElement;
      const card = root.querySelector('#panel-graph .card') as HTMLElement;
      return {
        starts: (window as unknown as { __animStarts: { cls: string; tag: string }[] }).__animStarts,
        pageCls: pageEl.className,
        pageAnim: getComputedStyle(pageEl).animationName,
        cardAnim: getComputedStyle(card).animationName,
        mainEnter: !!root.querySelector('.main.fx-enter'),
      };
    });
    // Only cards animate; the page wrapper itself must not replay the whole page entrance.
    const doubles = state.starts.filter(s => s.cls.split(/\s+/).includes('tools-page'));
    expect(doubles, 'the tools page wrapper does not get its own entrance animation').toEqual([]);
    expect(state.starts.some(s => s.cls.includes('fx-in')), 'panel cards still animate').toBe(true);
    expect(state.pageCls).not.toMatch(/fx-in/);
    expect(state.pageAnim).toBe('none');
    expect(state.cardAnim).toBe('none');
    expect(state.mainEnter).toBe(false);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('no tool input extends past its card or panel', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'calc');
    const tabs = ['calc', 'convert', 'formulas', 'cite', 'circuits', 'board', 'graph', 'timer'];
    const badControls = () => page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')!.shadowRoot!;
      const panel = root.querySelector('.tools-page .tool-panel:not([hidden])') as HTMLElement | null;
      if (!panel) return [{ name: 'missing panel', over: 0 }];
      const out: { name: string; over: number }[] = [];
      for (const el of panel.querySelectorAll('input, select, textarea, .conv-value')) {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        const card = el.closest('.card') as HTMLElement | null;
        const parent = (el.closest('.field') as HTMLElement | null) || card || panel;
        for (const box of [card, parent]) {
          if (!box) continue;
          const b = box.getBoundingClientRect();
          const over = Math.max(0, r.right - b.right, b.left - r.left, r.bottom - b.bottom);
          if (over > 1.5) out.push({ name: (el.id || el.className || el.tagName).toString(), over: Math.round(over) });
        }
      }
      return out;
    });
    for (const width of [1400, 390]) {
      if (width === 390) await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(200);
      for (const tab of tabs) {
        await page.locator('.tools-page .tabs').evaluate(el => { el.scrollLeft = el.scrollWidth; });
        await page.locator(`.tools-page .tab[data-tool="${tab}"]`).click();
        await page.waitForTimeout(200);
        expect(await badControls(), `${tab} controls at ${width}px stay inside their containers`).toEqual([]);
      }
    }
  });

  test('toolbar pill slides with the active tab, wobbles and grows on hover', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'calc');
    const pill = page.locator('.tools-page .tools-pill');
    await expect(pill).toHaveCSS('opacity', '1');
    const before = await pill.evaluate(el => {
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, w: el.getBoundingClientRect().width, x: el.getBoundingClientRect().x };
    });
    const accent = await page.locator('.tools-page').evaluate(el => {
      const probe = document.createElement('span');
      probe.style.background = 'var(--accent)';
      el.append(probe);
      const c = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return c;
    });
    expect(before.bg).toBe(accent);
    await page.locator('.tools-page .tab[data-tool="convert"]').click();
    await expect(pill).toHaveClass(/wobble/);
    await expect.poll(() => pill.evaluate(el => el.classList.contains('wobble')), { timeout: 2000 }).toBe(false);
    await page.waitForTimeout(200);
    const after = await page.locator('.tools-page .tab[data-tool="convert"]').evaluate(el => {
      const r = el.getBoundingClientRect();
      return { x: r.x, w: r.width, h: r.height };
    });
    const pillBox = await pill.evaluate(el => {
      const r = el.getBoundingClientRect();
      return { x: r.x, w: r.width, h: r.height };
    });
    expect(pillBox.x).toBeLessThan(after.x);
    expect(pillBox.x + pillBox.w).toBeGreaterThan(after.x + after.w);
    expect(Math.abs(pillBox.x - before.x)).toBeGreaterThan(4);
    await page.locator('.tools-page .tabs').hover();
    await page.waitForTimeout(550);
    const hoverScale = await pill.evaluate(el => getComputedStyle(el).scale);
    expect(hoverScale).not.toBe('none');
    expect(await previewErrors(page)).toEqual([]);
  });

  test('graph follows page width, puts controls left with a resizable graph and pan/zoom', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('bcPreviewStorageV1', JSON.stringify({
        settings: { appearance: { pageMaxWidth: 1000, pageMargin: 42 } },
      }));
    });
    await openApp(page);
    await openTools(page, 'graph');
    await page.waitForTimeout(500);
    const layout = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')!.shadowRoot!;
      const pageEl = root.querySelector('.page') as HTMLElement;
      const split = root.querySelector('.graph-split') as HTMLElement;
      const side = root.querySelector('.graph-side') as HTMLElement;
      const card = root.querySelector('.graph-card') as HTMLElement;
      const resizer = root.querySelector('.graph-resizer') as HTMLElement;
      const plotter = side.querySelector('.card') as HTMLElement;
      const info = side.querySelector('.graph-info-card') as HTMLElement;
      const p = pageEl.getBoundingClientRect(), s = split.getBoundingClientRect(), c = card.getBoundingClientRect();
      const cs = getComputedStyle(pageEl);
      return {
        wide: pageEl.classList.contains('tools-graph-wide'),
        pageW: p.width, maxW: cs.maxWidth, padL: cs.paddingLeft, padR: cs.paddingRight,
        splitW: s.width, cardW: c.width, cardLeft: c.left, sideW: side.getBoundingClientRect().width,
        plotterTop: plotter.getBoundingClientRect().top, infoTop: info.getBoundingClientRect().top,
        plotterLeft: plotter.getBoundingClientRect().left, infoLeft: info.getBoundingClientRect().left,
        resizerW: resizer ? resizer.getBoundingClientRect().width : 0,
      };
    });
    expect(layout.wide, 'graph uses the normal page, not a full-width override').toBe(false);
    expect(layout.maxW).toBe('1000px');
    expect(Math.abs(layout.pageW - 1000)).toBeLessThan(4);
    expect(layout.padL).toBe('42px');
    expect(layout.padR).toBe('42px');
    expect(layout.resizerW).toBeGreaterThan(4);
    expect(layout.plotterLeft).toBeLessThan(layout.cardLeft - 100);
    expect(Math.abs(layout.plotterLeft - layout.infoLeft)).toBeLessThan(6);
    expect(layout.infoTop).toBeGreaterThan(layout.plotterTop + 50);
    const graphShare = layout.cardW / layout.splitW;
    expect(graphShare, 'graph takes about 70% of the page').toBeGreaterThan(0.6);
    expect(graphShare).toBeLessThan(0.78);

    // Dragging the divider makes the controls wider and the graph narrower.
    const resizerBox = await page.locator('.graph-resizer').boundingBox();
    expect(resizerBox).not.toBeNull();
    await page.mouse.move(resizerBox!.x + resizerBox!.width / 2, resizerBox!.y + 120);
    await page.mouse.down();
    await page.mouse.move(resizerBox!.x + resizerBox!.width / 2 + 90, resizerBox!.y + 120, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(150);
    const resized = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')!.shadowRoot!;
      const side = root.querySelector('.graph-side') as HTMLElement;
      const card = root.querySelector('.graph-card') as HTMLElement;
      return { sideW: side.getBoundingClientRect().width, cardW: card.getBoundingClientRect().width };
    });
    expect(resized.sideW).toBeGreaterThan(layout.sideW + 50);
    expect(resized.cardW).toBeLessThan(layout.cardW - 50);

    const firstX = await page.locator('#graphTable .ref-row').first().textContent();
    const box = await page.locator('#graphCanvas').boundingBox();
    expect(box).not.toBeNull();
    // Drag pans the view and updates the x inputs.
    await page.mouse.move(box!.x + box!.width * 0.5, box!.y + box!.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width * 0.5 + 90, box!.y + box!.height * 0.5, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('#graphTable .ref-row').first()).not.toHaveText(firstX!);
    const xminPanned = Number(await page.locator('#graphXmin').inputValue());
    const xmaxPanned = Number(await page.locator('#graphXmax').inputValue());
    expect(xminPanned).toBeLessThan(-10);
    const spanPanned = xmaxPanned - xminPanned;

    // Wheel zooms around the pointer.
    await page.mouse.move(box!.x + box!.width * 0.5, box!.y + box!.height * 0.5);
    await page.mouse.wheel(0, -320);
    await page.waitForTimeout(120);
    const xminZoomed = Number(await page.locator('#graphXmin').inputValue());
    const xmaxZoomed = Number(await page.locator('#graphXmax').inputValue());
    expect(xmaxZoomed - xminZoomed).toBeLessThan(spanPanned * 0.9);
    expect(await page.locator('#graphYRange').inputValue()).toBe('free');

    // Reset view returns to the x range the user asked for and resets the point selection.
    await page.locator('#graphZoomReset').click();
    await expect(page.locator('#graphXmin')).toHaveValue('-10');
    await expect(page.locator('#graphXmax')).toHaveValue('10');
    await page.locator('#graphYRange').selectOption('-5,5');
    const clickPoint = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')!.shadowRoot!;
      const c = root.querySelector('#graphCanvas') as HTMLCanvasElement;
      const r = c.getBoundingClientRect();
      // On x^2 with x in [-10, 10] and y in [-5, 5], x = 2 maps to graph point (2, 4).
      const pad = { left: 48, right: 14, top: 14, bottom: 30 };
      const px = r.left + pad.left + ((2 - -10) / 20) * (r.width - pad.left - pad.right);
      const py = r.top + pad.top + ((5 - 4) / 10) * (r.height - pad.top - pad.bottom);
      return { x: px, y: py };
    });
    await page.mouse.click(clickPoint.x, clickPoint.y);
    await expect(page.locator('#graphPoint')).toContainText('x = 2');
    await expect(page.locator('#graphPoint')).toContainText('y = 4');
    await page.locator('#graphClearPoint').click();
    await expect(page.locator('#graphPoint')).toContainText('Click the curve');

    // Second function adds curve-to-curve intersections and x-axis / y-axis rows.
    await page.locator('#graphExpr2').fill('2*x');
    await expect(page.locator('#graphIntersections')).toContainText('x-axis');
    await expect(page.locator('#graphIntersections')).toContainText('y-axis');
    await expect(page.locator('#graphIntersections')).toContainText('With second function');
    await expect(page.locator('#graphIntersections')).toContainText('(0, 0)');
    await expect(page.locator('#graphIntersections')).toContainText('(2, 4)');
    expect(await previewErrors(page)).toEqual([]);
  });

  test('whiteboard pans with drag and wheel, zooms with Ctrl+wheel and keeps drawing off-screen', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'board');
    await page.waitForTimeout(500);
    const box = await page.locator('#boardCanvas').boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width * 0.2, box!.y + box!.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width * 0.4, box!.y + box!.height * 0.3, { steps: 8 });
    await page.mouse.up();
    expect((await boardPixel(page, 0.3, 0.3))[3]).toBeGreaterThan(0);

    // Pan tool drags the canvas right; all strokes move with the world.
    await page.locator('[data-board-tool="pan"]').click();
    await page.mouse.move(box!.x + box!.width * 0.5, box!.y + box!.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width * 0.5 + 120, box!.y + box!.height * 0.5, { steps: 8 });
    await page.mouse.up();
    expect((await boardPixel(page, 0.3, 0.3))[3], 'old spot is empty after pan').toBe(0);
    const shifted = await boardPixel(page, 0.3 + 120 / box!.width, 0.3);
    expect(shifted[3], 'stroke moved with the pan').toBeGreaterThan(0);

    // Wheel pans the endless canvas too.
    await page.mouse.move(box!.x + box!.width * 0.5, box!.y + box!.height * 0.5);
    await page.mouse.wheel(0, 80);
    await page.waitForTimeout(100);
    expect((await boardPixel(page, 0.3 + 120 / box!.width, 0.3))[3]).toBe(0);

    // Ctrl+wheel zooms and the label follows; buttons and reset work.
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -300);
    await page.keyboard.up('Control');
    await page.waitForTimeout(120);
    const zoomText = await page.locator('#boardZoomLabel').textContent();
    expect(Number(zoomText!.replace('%', ''))).toBeGreaterThan(100);
    await page.locator('#boardZoomReset').click();
    await expect(page.locator('#boardZoomLabel')).toHaveText('100%');
    expect((await boardPixel(page, 0.3, 0.3))[3], 'stroke returns to its world spot after reset').toBeGreaterThan(0);

    // Drawing still works away from the origin after panning far.
    await page.locator('[data-board-tool="pen"]').click();
    const drawBox = await page.locator('#boardCanvas').boundingBox();
    expect(drawBox).not.toBeNull();
    await page.mouse.move(drawBox!.x + drawBox!.width * 0.5, drawBox!.y + drawBox!.height * 0.5);
    await page.mouse.wheel(3000, 0);
    await page.waitForTimeout(80);
    await page.mouse.move(drawBox!.x + drawBox!.width * 0.25, drawBox!.y + drawBox!.height * 0.25);
    await page.mouse.down();
    await page.mouse.move(drawBox!.x + drawBox!.width * 0.45, drawBox!.y + drawBox!.height * 0.25, { steps: 6 });
    await page.mouse.up();
    expect((await boardPixel(page, 0.35, 0.25))[3], 'new stroke draws on the panned canvas').toBeGreaterThan(0);
    await expect(page.locator('#boardZoomOut')).toBeEnabled();
    expect(await previewErrors(page)).toEqual([]);
  });

  test('tool text stays readable in dark glass mode, including hovered tabs', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('bcPreviewStorageV1', JSON.stringify({
        settings: { appearance: {
          theme: 'dark',
          liquid: { on: true, mode: 'frosted', rows: true, controls: true },
          palette: { mode: 'colour', seedColour: '#2951a5', scheme: 'materialYou' },
          fx: { buttons: 'both' },
        } },
      }));
    });
    await openApp(page);
    await openTools(page, 'calc');
    const colors = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')!.shadowRoot!;
      const probe = document.createElement('span');
      probe.style.color = 'var(--text)';
      root.querySelector('.tools-page')!.append(probe);
      const text = getComputedStyle(probe).color;
      probe.remove();
      const read = (sel: string) => {
        const n = root.querySelector(sel) as HTMLElement;
        const cs = getComputedStyle(n);
        return { color: cs.color, bg: cs.backgroundColor };
      };
      return { text, key: read('#calcKeys .key:not(.fn):not(.op):not(.eq)'), mini: read('#calcSecond') };
    });
    expect(colors.key.color, 'calculator number keys use the theme text colour').toBe(colors.text);
    expect(colors.mini.color, 'calculator 2nd and % keys use the theme text colour').toBe(colors.text);

    // Hovering an unselected tool tab must not put dark on-accent text on the dark glass row.
    const tab = page.locator('.tools-page .tab[data-tool="convert"]');
    await tab.hover();
    await page.waitForTimeout(220);
    expect(await tab.evaluate(el => getComputedStyle(el).color)).toBe(colors.text);

    // Formula sheet buttons and note inputs are readable too.
    await page.locator('.tools-page .tab[data-tool="formulas"]').click();
    await page.waitForTimeout(400);
    const formulaColors = await page.evaluate(() => {
      const root = document.getElementById('cct-tt-host')!.shadowRoot!;
      return {
        sheet: getComputedStyle(root.querySelector('.sheet-btn:not(.active)') as HTMLElement).color,
        note: getComputedStyle(root.querySelector('.formula-note') as HTMLElement).color,
      };
    });
    expect(formulaColors.sheet).toBe(colors.text);
    expect(formulaColors.note).toBe(colors.text);
    expect(await previewErrors(page)).toEqual([]);
  });

  test('formula sheets show shortcuts for the classes in the timetable', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'formulas');
    const row = page.locator('#formulaClasses');
    await expect(row).toBeVisible();
    await expect(row.locator('.btn').first()).toBeVisible();
    const sci = row.locator('.btn').filter({ hasText: 'Science' });
    await expect(sci).toBeVisible();
    await sci.click();
    await expect(page.locator('#sheetTitle')).toContainText('Science');
  });

  test('calculator inserts a mark and pins the result to Home', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'calc');
    await page.locator('#calcMarksWrap > .btn').click();
    const mark = page.locator('#calcMarksWrap .pop-item').first();
    await expect(mark).toBeVisible();
    const pct = (await mark.locator('.pop-item-meta').textContent())!.replace('%', '').trim();
    await mark.click();
    await expect(page.locator('#calcExpr')).toHaveText(pct);
    await expect(page.locator('#calcMarksWrap .tp-pop')).toBeHidden();
    const pin = page.locator('#calcPinSlot .pin-btn');
    await expect(pin).toHaveAttribute('aria-pressed', 'false');
    await pin.click();
    await expect(page.locator('.tools-toast.show')).toContainText('Pinned to Home');
    await expect(pin).toHaveAttribute('aria-pressed', 'true');
    await gotoPage(page, 'home');
    const widget = page.locator('.widget').filter({ has: page.locator('.pinned-calc') }).first();
    await expect(widget.locator('.pinned-calc-result')).toContainText(`= ${pct}`);
    await widget.locator('.pinned-calc .btn', { hasText: 'Open in Calculator' }).click();
    await page.waitForTimeout(600);
    await expect(page.locator('.tools-page .tab[aria-selected="true"]')).toHaveAttribute('data-tool', 'calc');
    await expect(page.locator('#calcExpr')).toContainText(pct);
    await expect(page.locator('#calcPinSlot .pin-btn')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#calcPinSlot .pin-btn').click();
    await expect(page.locator('.tools-toast.show')).toContainText('Unpinned from Home');
  });

  test('focus timer takes a task and the pinned compact timer shares its state on Home', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'timer');
    await page.locator('#timerTaskPickWrap > .btn').click();
    const first = page.locator('.timer-task-pop .pop-item').first();
    await expect(first).toBeVisible();
    const taskName = (await first.locator('.pop-item-name').textContent())!.trim();
    await first.click();
    await expect(page.locator('#timerTaskRow')).toBeVisible();
    await expect(page.locator('#timerTaskName')).toHaveText(taskName);
    await page.locator('#timerHeadActions .pin-btn').click();
    await expect(page.locator('.tools-toast.show')).toContainText('Pinned to Home');
    await gotoPage(page, 'home');
    const widget = page.locator('.widget').filter({ has: page.locator('.pinned-timer') }).first();
    await expect(widget.locator('.pinned-timer .timer-digits')).toHaveText('25:00');
    await expect(widget.locator('.timer-task-row')).toContainText(taskName);
    await widget.locator('.timer-start').click();
    await expect(widget.locator('.timer-start')).toContainText('Pause');
    await gotoPage(page, 'tools');
    await expect(page.locator('.tools-page .tab[aria-selected="true"]')).toHaveAttribute('data-tool', 'timer');
    await expect(page.locator('#timerStart')).toContainText('Pause');
    await expect(page.locator('#timerTaskName')).toHaveText(taskName);
    await page.locator('#timerStart').click();
    await page.locator('#timerTaskClear').click();
    await expect(page.locator('#timerTaskRow')).toBeHidden();
  });

  test('graph saves and reopens graphs, edits and selects table rows, traces and plots subject marks', async ({ page }) => {
    await openApp(page);
    await openTools(page, 'graph');
    const savedBtn = page.locator('#graphSavedWrap > .btn');
    await savedBtn.click();
    const nameInput = page.locator('.graph-saved-menu .graph-save-name');
    await expect(nameInput).toBeVisible();
    await nameInput.fill('Wave');
    await page.locator('.graph-saved-menu .btn', { hasText: /^Save$/ }).click();
    await expect(page.locator('.graph-saved-open').filter({ hasText: 'Wave' })).toBeVisible();
    await page.locator('.graph-card').click();
    await page.locator('#graphExpr').fill('x^3');
    await savedBtn.click();
    await page.locator('.graph-saved-open').filter({ hasText: 'Wave' }).click();
    await expect(page.locator('#graphExpr')).toHaveValue('x^2');

    // Table range and row selection.
    await page.locator('#graphTableFrom').fill('0');
    await page.locator('#graphTableFrom').press('Tab');
    await page.locator('#graphTableTo').fill('2');
    await page.locator('#graphTableTo').press('Tab');
    await expect(page.locator('#graphTable .ref-row')).toHaveCount(5);
    await expect(page.locator('#graphTable .ref-row').first()).toContainText('x = 0');
    await page.locator('#graphTable .ref-row').nth(2).click();
    await expect(page.locator('#graphPoint')).toContainText('x = 1');
    await page.locator('#graphZoomOut').click();
    await page.locator('#graphTableUseView').click();
    expect(Number(await page.locator('#graphTableFrom').inputValue())).toBeLessThan(0);

    // Trace mode follows the pointer and the hint changes.
    await page.locator('#graphTrace').click();
    await expect(page.locator('#graphTrace')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#graphHelp')).toContainText('Move to trace');
    const box = await page.locator('#graphCanvas').boundingBox();
    const before = await page.locator('#graphPoint').textContent();
    await page.mouse.move(box!.x + box!.width * 0.25, box!.y + box!.height * 0.4);
    await expect.poll(() => page.locator('#graphPoint').textContent()).not.toBe(before);
    await page.locator('#graphTrace').click();
    await expect(page.locator('#graphHelp')).toContainText('Drag to pan');

    // Subject marks mode and Remove.
    await savedBtn.click();
    const subject = page.locator('.graph-saved-menu .pop-item').first();
    await expect(subject).toBeVisible();
    const subjectName = (await subject.locator('.pop-item-name').textContent())!.trim();
    await subject.click();
    await expect(page.locator('#graphMarksText')).toContainText(`Showing marks for ${subjectName}`);
    await expect(page.locator('#graphTable .graph-table-row.is-static').first()).toBeVisible();
    await page.locator('#graphMarksClear').click();
    await expect(page.locator('#graphMarksBar')).toBeHidden();

    // Pin the graph to Home and open it again from the widget.
    await page.locator('#graphExpr').fill('sin(x)');
    await page.locator('#graphPinSlot .pin-btn').click();
    await expect(page.locator('.tools-toast.show')).toContainText('Pinned to Home');
    await gotoPage(page, 'home');
    const widget = page.locator('.widget').filter({ has: page.locator('.pinned-graph-wrap') }).first();
    await expect(widget.locator('.pinned-graph-wrap canvas')).toBeVisible();
    await widget.locator('.btn', { hasText: 'Open in Graph' }).click();
    await page.waitForTimeout(700);
    await expect(page.locator('.tools-page .tab[aria-selected="true"]')).toHaveAttribute('data-tool', 'graph');
    await expect(page.locator('#graphExpr')).toHaveValue('sin(x)');
    expect(await previewErrors(page)).toEqual([]);
  });

  test('a tool can be added to Home as a widget and switched between tools', async ({ page }) => {
    await openApp(page);
    await page.locator('.home-bar .btn', { hasText: 'Customise' }).click();
    expect(await page.locator('.home-bar').evaluate(el => getComputedStyle(el).position), 'home editing controls stick to the top').toBe('sticky');
    await page.locator('.add-wrap > .btn').click();
    const add = page.locator('.add-menu .btn', { hasText: /^Tools$/ });
    await expect(add).toBeVisible();
    await add.click();
    const widget = page.locator('.widget').filter({ has: page.locator('.wtitle', { hasText: 'Tools' }) });
    await expect(widget).toBeVisible();
    await expect(widget.locator('.calc-display')).toBeVisible();
    await widget.locator('.calc-display').click();
    await page.keyboard.type('7+8');
    await page.keyboard.press('Enter');
    await expect(widget.locator('#calcResult')).toHaveText('15');

    // Switch the widget to the converter from its gear settings.
    await widget.locator('.wedit .btn').first().click();
    await widget.locator('.wsettings select').first().selectOption('convert');
    await expect(widget.locator('#convFrom')).toBeVisible();
    await widget.locator('#convFrom').fill('5');
    await expect(widget.locator('#convTo')).toHaveValue('500');
    await expect(widget.locator('#convEq')).toHaveText('1 m = 100 cm');

    // The choice and the widget survive a reload.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.appbar')).toBeVisible();
    await page.waitForTimeout(600);
    const again = page.locator('.widget').filter({ has: page.locator('.wtitle', { hasText: 'Tools' }) });
    await expect(again).toBeVisible();
    await expect(again.locator('#convFrom')).toBeVisible();
    await expect(again.locator('#convEq')).toHaveText('1 m = 100 cm');
    expect(await previewErrors(page)).toEqual([]);
  });
});
