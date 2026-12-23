import { darkColors, heroColors, lightColors, type ThemeColors } from '../palettes';
import { ACCENTS, withAccent } from '../accents';
import { gradients, moduleTint, radii } from '../tokens';
import { winterInk } from '../winter';

type Rgb = [number, number, number];
function parse(color: string): { rgb: Rgb; a: number } {
  if (color.startsWith('#')) {
    const n = (i: number) => parseInt(color.slice(i, i + 2), 16);
    return { rgb: [n(1), n(3), n(5)], a: color.length > 7 ? n(7) / 255 : 1 };
  }
  const p = color.match(/[\d.]+/g)!.map(Number);
  return { rgb: [p[0], p[1], p[2]], a: p[3] ?? 1 };
}
/** `top` painted over an opaque `under`. */
function over(top: string, under: Rgb): Rgb {
  const { rgb, a } = parse(top);
  return rgb.map((v, i) => v * a + under[i] * (1 - a)) as Rgb;
}
function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(text: string, ground: Rgb): number {
  const [a, b] = [luminance(over(text, ground)), luminance(ground)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

const themes: [string, ThemeColors, string[]][] = [
  ['light', lightColors, [winterInk(false).wood, winterInk(false).woodSnow]],
  ['dark', darkColors, [winterInk(true).wood, winterInk(true).woodSnow]],
];

describe('palettes', () => {
  it('approved values', () => {
    expect(lightColors).toMatchObject({ bg: '#EFF9F1', fg: '#0B0B0D', fgMuted: '#454A50', brand: '#0A6440', brandStrong: '#085636' });
    expect(darkColors).toMatchObject({ bg: '#0A1712', fg: '#F4FBF7', fgMuted: '#CFE0D7', brand: '#137A54', brandStrong: '#A6EBC7' });
  });

  it('old keys are aliases of the new ones', () => {
    for (const c of [lightColors, darkColors]) {
      expect(c.primary).toBe(c.brand);
      expect(c.card).toBe(c.surface);
      expect(c.text).toBe(c.fg);
      expect(c.textSecondary).toBe(c.fgMuted);
      expect(c.cardBorder).toBe(c.border);
      expect(c.error).toBe(c.danger);
    }
  });

  it('both themes have the same keys', () => {
    expect(Object.keys(darkColors).sort()).toEqual(Object.keys(lightColors).sort());
  });

  it('radii and tints', () => {
    expect(radii).toMatchObject({ card: 30, md: 18, sheet: 40, pill: 999 });
    // One accent: every module gets the same green.
    expect(moduleTint(lightColors, 'violet')).toEqual(moduleTint(lightColors, 'orange'));
  });
});

describe.each(themes)('contrast, %s', (_name, c, firs) => {
  const grounds: [string, Rgb][] = [
    ['page', parse(c.bg).rgb],
  ];
  // The winter firs stand behind the cards.
  const cards = [...grounds, ...firs.map((w): [string, Rgb] => [`fir ${w}`, parse(w).rgb])].map(([n, g]): [string, Rgb] => [`card on ${n}`, over(c.glass, g)]);

  it.each([...grounds, ...cards])('text reads on %s', (_g, ground) => {
    for (const text of [c.fg, c.fgMuted, c.fgSubtle, c.brandStrong]) expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(cards)('status text reads on its soft ground, %s', (_g, ground) => {
    for (const [fg, soft] of [
      [c.success, c.successSoft],
      [c.warning, c.warningSoft],
      [c.danger, c.dangerSoft],
    ]) {
      expect(contrast(fg, over(soft, ground))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(fg, ground)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('white reads on solid green, whatever accent the person chose', () => {
    for (const a of ACCENTS) {
      const t = withAccent(c, a);
      for (const g of [t.brand, t.heroTop, t.heroBottom]) expect(contrast(t.fgOnBrand, parse(g).rgb)).toBeGreaterThanOrEqual(4.5);
      const hero = heroColors(t);
      for (const g of [t.heroTop, t.heroBottom]) {
        expect(contrast(hero.fg, parse(g).rgb)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(hero.fgMuted, parse(g).rgb)).toBeGreaterThanOrEqual(4.5);
      }
    }
    for (const g of [...gradients.hero, ...gradients.heroDark]) expect(contrast('#FFFFFF', parse(g).rgb)).toBeGreaterThanOrEqual(4.5);
  });
});
