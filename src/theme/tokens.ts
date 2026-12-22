// Scales of the mint glass look and the styles that draw it. Glass is a plain ViewStyle on
// purpose: a stylesheet written by hand gets it with one spread (`...glass(c)`), without a
// wrapper view. It needs no blur to be readable.
import { Platform, type ViewStyle } from 'react-native';
import { darkColors, type ThemeColors } from './palettes';

export const radii = { xs: 10, sm: 14, md: 18, lg: 24, xl: 30, card: 30, sheet: 40, tag: 13, pill: 999 } as const;
export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40 } as const;
/** Pressable things no longer have a raised bottom edge; the constant stays for old styles. */
export const LIP = 0;

const isDark = (c: ThemeColors) => c.bg === darkColors.bg;

/** `linear-gradient(...)` as a style; React Native still has the property under a prefix. */
export function gradientStyle(angle: number, ...stops: string[]): ViewStyle {
  const value = `linear-gradient(${angle}deg, ${stops.join(', ')})`;
  return (Platform.OS === 'web' ? { backgroundImage: value } : { experimental_backgroundImage: value }) as ViewStyle;
}

/** Glass ground of a card. `soft` drops the outer shadow (many cards in a list, a card in a card). */
export function glass(c: ThemeColors, { soft = false }: { soft?: boolean } = {}): ViewStyle {
  return {
    backgroundColor: c.glass,
    ...gradientStyle(160, c.glassTop, c.glassBottom),
    boxShadow: [
      `inset 0px 0px 0px 0.5px ${c.glassEdge}`,
      `inset 1.2px 1.5px 0.5px 0px ${c.glassRim}`,
      soft ? `0px 3px 12px 0px ${c.glassShadow}` : `0px 10px 30px 0px ${c.glassShadow}`,
    ].join(', '),
  };
}

/** Light raised spot: avatar, round icon, secondary button, chip. */
export function pill(c: ThemeColors): ViewStyle {
  return {
    backgroundColor: c.pill,
    boxShadow: `inset 0px 0px 0px 0.5px ${c.glassEdge}, 0px 1px 5px 0px ${c.pillShadow}`,
  };
}

/** Floating glass: tab bar, side rail, round header buttons. */
export function barGlass(c: ThemeColors): ViewStyle {
  return {
    ...gradientStyle(160, c.barTop, c.barBottom),
    boxShadow: [
      `inset 0px 0px 0px 0.5px ${c.glassEdge}`,
      `inset 1px 1.5px 1px 0px ${c.barRim}`,
      `0px 8px 26px 0px ${c.barShadow}`,
    ].join(', '),
  };
}

/** The solid green card: at most one on a screen. */
export function heroGlass(c: ThemeColors): ViewStyle {
  return {
    backgroundColor: c.heroBottom,
    ...gradientStyle(170, c.heroTop, c.heroBottom),
    boxShadow: [
      'inset 0px 0px 0px 0.5px rgba(255,255,255,0.35)',
      'inset 1.2px 1.5px 0.5px 0px rgba(255,255,255,0.5)',
      `0px 12px 32px 0px ${isDark(c) ? 'rgba(0,0,0,0.28)' : 'rgba(10,80,50,0.28)'}`,
    ].join(', '),
  };
}

/** Panel of a sheet or a dialog: solid, because it lies over a dimmed screen. */
export function sheetSurface(c: ThemeColors): ViewStyle {
  return {
    backgroundColor: c.sheetBottom,
    ...gradientStyle(170, c.sheetTop, c.sheetBottom),
    boxShadow: `inset 1.2px 1.5px 0.5px 0px ${c.barRim}, 0px 16px 60px 0px ${isDark(c) ? 'rgba(0,0,0,0.5)' : 'rgba(10,80,50,0.3)'}`,
  };
}

const SHADOWS = {
  xs: '0px 1px 4px 0px',
  sm: '0px 4px 16px 0px',
  md: '0px 10px 30px 0px',
} as const;

/** Tinted soft shadow of a solid element. `boxShadow` is cut out under the box, so it also suits glass. */
export function shadow(level: keyof typeof SHADOWS, c: ThemeColors): ViewStyle {
  return { boxShadow: `${SHADOWS[level]} ${c.glassShadow}` };
}

/** Ground of the hero panels drawn with LinearGradient. White text reads on every stop. */
export const gradients = {
  hero: ['#0C7D4F', '#0A6A43', '#075837'] as const,
  heroDark: ['#147E56', '#0E6E4A', '#095E3E'] as const,
  accent: ['#0C7D4F', '#0A6440', '#075837'] as const,
  trip: ['#0C7D4F', '#0A6A43', '#075837'] as const,
  tripDark: ['#147E56', '#0E6E4A', '#095E3E'] as const,
};

export type ModuleTintKey = 'violet' | 'green' | 'orange' | 'drop' | 'pink' | 'amber' | 'cyan' | 'grey';

/**
 * Colour of a module's icon. The look has one accent, so every key gives the same green:
 * amber and red are left for meaning (`tone` of StatTile, Badge, Chip). The keys stay
 * because modules, tabs and cards name them.
 *
 * `fg` is for an icon or text, `wash` for its soft ground, `solid` for a filled circle with
 * a white icon (`fg` is light mint in the dark theme and would hide it).
 */
export function moduleTint(c: ThemeColors, _key: ModuleTintKey): { fg: string; wash: string; solid: string } {
  return { fg: c.brandStrong, wash: c.brandSoft, solid: c.brand };
}
