import { darkColors, lightColors } from './palettes';

type Pair = readonly [string, string];

/** Ground and the three wave gradients of the wallpaper. */
// Quiet on purpose: on a real phone stronger waves competed with the text of the cards (2026-12-23).
const LIGHT: readonly Pair[] = [['#E4F5E9', '#CFECD9'], ['#E2F6EC', '#D0EDE3'], ['#EBF8E8', '#D8F0DB']];
const DARK: readonly Pair[] = [['#132E21', '#0F241A'], ['#112C26', '#0F2721'], ['#132D1F', '#163626']];

export const waves = (isDark: boolean): { ground: string; pairs: readonly Pair[] } =>
  isDark ? { ground: darkColors.bg, pairs: DARK } : { ground: lightColors.bg, pairs: LIGHT };
