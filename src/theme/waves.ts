import { darkColors, lightColors } from './palettes';

type Pair = readonly [string, string];

/** Ground and the three wave gradients of the wallpaper. */
const LIGHT: readonly Pair[] = [['#CDEED6', '#9BD9B2'], ['#C9F0DE', '#9FDCC6'], ['#E0F5DC', '#B4E3BC']];
const DARK: readonly Pair[] = [['#1B4A35', '#123526'], ['#17483F', '#143A33'], ['#1C4630', '#205A3E']];

export const waves = (isDark: boolean): { ground: string; pairs: readonly Pair[] } =>
  isDark ? { ground: darkColors.bg, pairs: DARK } : { ground: lightColors.bg, pairs: LIGHT };
