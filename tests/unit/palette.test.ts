import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
type Palette = Record<'bg' | 'card' | 'text' | 'muted' | 'line' | 'accent' | 'accent2' | 'accent3', string>;
type Built = { light: Palette; dark: Palette };
type Api = {
  palBuild: (_seed: string, _scheme: string) => Built;
  palContrast: (_a: string, _b: string) => number;
  palLum: (_hex: string) => number;
  palOklch: (_hex: string) => { L: number; C: number; h: number };
  palHex: (_value: { L: number; C: number; h: number }) => string;
  palOn: (_hex: string) => string;
  PAL_SCHEMES: Array<{ id: string }>;
};

const source = fs.readFileSync(path.join(root, 'content/palette.js'), 'utf8');
const api = new Function('HEX', `${source}\n;return { palBuild, palContrast, palLum, palOklch, palHex, palOn, PAL_SCHEMES };`)(/^#[0-9a-f]{6}$/i) as Api;

describe('one-colour palettes', () => {
  it('shows pale and deep seeds in the accent lightness without changing light/dark surfaces', () => {
    for (const scheme of api.PAL_SCHEMES) {
      const pale = api.palBuild('#90ee90', scheme.id);
      const deep = api.palBuild('#006400', scheme.id);
      for (const theme of ['light', 'dark'] as const) {
        expect(api.palLum(pale[theme].accent), `${scheme.id} ${theme} accent brightness`).toBeGreaterThan(api.palLum(deep[theme].accent));
        expect(api.palOklch(pale[theme].accent).L - api.palOklch(deep[theme].accent).L, `${scheme.id} ${theme} accent lightness`).toBeGreaterThan(0.06);
        expect(Math.abs(api.palOklch(pale[theme].bg).L - api.palOklch(deep[theme].bg).L), `${scheme.id} ${theme} background lightness follows light/dark mode`).toBeLessThan(0.005);
        expect(Math.abs(api.palOklch(pale[theme].card).L - api.palOklch(deep[theme].card).L), `${scheme.id} ${theme} card lightness follows light/dark mode`).toBeLessThan(0.005);
      }
    }
  });

  it('keeps white and black seeds as different neutral palettes', () => {
    for (const scheme of api.PAL_SCHEMES) {
      const white = api.palBuild('#ffffff', scheme.id);
      const black = api.palBuild('#000000', scheme.id);
      for (const theme of ['light', 'dark'] as const) {
        expect(white[theme].accent, `${scheme.id} ${theme} white and black accents differ`).not.toBe(black[theme].accent);
        expect(api.palLum(white[theme].accent), `${scheme.id} ${theme} white seed has the lighter accent`).toBeGreaterThan(api.palLum(black[theme].accent));
        expect(white[theme].bg, `${scheme.id} ${theme} surfaces stay clean`).toBe(black[theme].bg);
        expect(white[theme].card, `${scheme.id} ${theme} cards stay clean`).toBe(black[theme].card);
      }
      expect(api.palOklch(white.light.bg).L, 'light mode background stays white').toBeGreaterThanOrEqual(0.99);
      expect(api.palOklch(white.dark.bg).L, 'dark mode background stays dark').toBeLessThanOrEqual(0.2);
    }
  });

  it('keeps text, muted text, accents and button text readable for light and dark seeds', () => {
    const seeds = [
      '#90ee90', '#006400', '#d0f5d0', '#003300', '#ffd700', '#000080',
      '#ffffff', '#000000', '#808080',
      '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#00ffff', '#ff00ff',
    ];
    for (const seed of seeds) {
      for (const scheme of api.PAL_SCHEMES) {
        const pal = api.palBuild(seed, scheme.id);
        for (const theme of ['light', 'dark'] as const) {
          const t = pal[theme];
          expect(api.palContrast(t.text, t.card), `${seed} ${scheme.id} ${theme} text on card`).toBeGreaterThanOrEqual(7);
          expect(api.palContrast(t.muted, t.card), `${seed} ${scheme.id} ${theme} muted on card`).toBeGreaterThanOrEqual(4.5);
          expect(api.palContrast(t.accent, t.bg), `${seed} ${scheme.id} ${theme} accent on background`).toBeGreaterThanOrEqual(4.5);
          expect(api.palContrast(t.accent, t.card), `${seed} ${scheme.id} ${theme} accent on card`).toBeGreaterThanOrEqual(4.5);
          expect(api.palContrast(api.palOn(t.accent), t.accent), `${seed} ${scheme.id} ${theme} button text on accent`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('keeps white, black and grey seeds neutral instead of inventing a hue', () => {
    for (const seed of ['#ffffff', '#000000', '#808080', '#777777', '#cccccc']) {
      for (const scheme of api.PAL_SCHEMES) {
        const pal = api.palBuild(seed, scheme.id);
        for (const theme of ['light', 'dark'] as const) {
          for (const key of ['accent', 'accent2', 'accent3'] as const) {
            expect(api.palOklch(pal[theme][key]).C, `${seed} ${scheme.id} ${theme} ${key} must have no chroma`).toBe(0);
          }
          expect(api.palOklch(pal[theme].bg).C, `${seed} ${scheme.id} ${theme} background must have no chroma`).toBe(0);
        }
      }
    }
  });

  it('scales accents and surface tints with the seed saturation in every colour scheme', () => {
    for (const scheme of api.PAL_SCHEMES.filter(s => s.id !== 'monochrome')) {
      for (const theme of ['light', 'dark'] as const) {
        const vivid = api.palBuild('#2951a5', scheme.id)[theme];
        const muted = api.palBuild('#72798a', scheme.id)[theme];
        for (const key of ['accent', 'accent2', 'accent3', 'line', 'muted'] as const) {
          const mutedC = api.palOklch(muted[key]).C;
          const vividC = api.palOklch(vivid[key]).C;
          expect(mutedC, `${scheme.id} ${theme} ${key} keeps some colour`).toBeGreaterThan(0);
          expect(mutedC, `${scheme.id} ${theme} ${key} follows the lower seed saturation`).toBeLessThan(vividC);
        }
      }
    }
  });

  it('drops hue only for neutral seeds and keeps a hint of colour just above the threshold', () => {
    for (const grey of ['#ffffff', '#000000', '#808080']) {
      const o = api.palOklch(grey);
      expect(o.C, `${grey} chroma`).toBe(0);
      expect(o.h, `${grey} hue`).toBe(0);
    }
    const near = api.palOklch('#808081');
    expect(near.C).toBeGreaterThan(0);
    expect(near.h).toBeGreaterThan(0);
    const accent = api.palBuild('#808081', 'materialYou').light.accent;
    expect(api.palOklch(accent).C, 'near-grey seed keeps a faint tint').toBeGreaterThan(0);
    expect(api.palOklch(accent).C).toBeLessThan(0.01);
  });

  it('caps saturation at vivid seeds and keeps it proportional below the cap', () => {
    const vivid = api.palBuild('#2951a5', 'materialYou').light;
    const brighterVivid = api.palBuild('#0000ff', 'materialYou').light;
    for (const key of ['accent2', 'accent3', 'line', 'muted'] as const) {
      expect(api.palOklch(vivid[key]).C, `saturation cap on ${key}`).toBeCloseTo(api.palOklch(brighterVivid[key]).C, 2);
    }
    const muted = api.palBuild('#6b7487', 'materialYou').light;
    expect(api.palOklch(muted.line).C).toBeGreaterThan(0);
    expect(api.palOklch(muted.line).C).toBeLessThan(api.palOklch(vivid.line).C);
  });

  it('clips high-chroma colours to the screen gamut without changing lightness or hue', () => {
    const clipped = api.palHex({ L: 0.5, C: 0.6, h: 264 });
    expect(clipped).toMatch(/^#[0-9a-f]{6}$/);
    const o = api.palOklch(clipped);
    expect(Math.abs(o.L - 0.5), 'lightness stays at 0.5').toBeLessThan(0.005);
    expect(o.C, 'chroma is reduced to fit').toBeGreaterThan(0.2);
    expect(o.C).toBeLessThan(0.4);
    expect(Math.abs(o.h - 264), 'hue stays the same').toBeLessThan(1);
    for (const seed of ['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#00ffff', '#ff00ff']) {
      const pal = api.palBuild(seed, 'vibrant');
      for (const theme of ['light', 'dark'] as const) {
        for (const value of Object.values(pal[theme])) expect(value, `${seed} ${theme} colour is valid`).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });

  it('reuses cached palettes for the same seed and scheme', () => {
    const first = api.palBuild('#2951a5', 'materialYou');
    expect(api.palBuild('#2951A5', 'materialYou')).toBe(first);
    expect(api.palBuild('not-a-colour', 'materialYou'), 'invalid seeds fall back to the built-in accent').toBe(api.palBuild('#2951a5', 'materialYou'));
    expect(api.palBuild('#2951a5', 'vibrant')).not.toBe(first);
    expect(api.palBuild('#90ee90', 'materialYou')).not.toBe(first);
  });
});
