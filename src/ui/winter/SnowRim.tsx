// Snow wrapped round the lower edge of a menu and hanging a little below it, in season. Drawn beside
// the menu, not inside: what makes it read as snow is that it goes over the edge. Takes no touches.
import React, { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, Path, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { winterInk } from '@/theme/winter';

/** How far the drawing goes past the sides and below the bottom of the menu. */
const OUT = 6;
const BELOW = 12;
const HEIGHT = 52;
/** Drawn for a menu this wide; its bottom edge is at y = 0. */
const BASE = 358;
/** The part between these stretches, the corners keep their shape. */
const LEFT = 90;
const RIGHT = 90;
const RIM: readonly (readonly number[])[] = [
  [-3, -25], [-3, -31, 4, -33, 7, -28], [10, -21, 15, -15, 23, -12], [32, -14, 41, -9, 52, -8], [66, -11, 76, -6, 90, -7],
  [106, -10, 118, -5, 134, -6], [150, -9, 162, -5, 178, -6], [196, -9, 208, -4, 224, -6], [238, -9, 252, -5, 268, -7],
  [282, -11, 294, -7, 306, -9], [318, -12, 326, -11, 335, -13], [343, -16, 348, -22, 351, -29], [354, -34, 361, -31, 361, -25],
  [361, -14, 353, -5, 345, 0], [344, 5, 337, 6, 335, 2], [330, 2, 328, 1, 324, 2], [323, 9, 315, 10, 313, 3], [302, 2, 296, 2, 286, 3],
  [284, 7, 278, 7, 276, 3], [260, 2, 246, 2, 234, 3], [232, 10, 223, 11, 221, 4], [206, 2, 190, 2, 174, 3], [172, 7, 166, 7, 164, 3],
  [148, 2, 136, 2, 122, 3], [120, 10, 111, 10, 109, 3], [96, 2, 84, 2, 72, 3], [70, 7, 63, 7, 61, 3], [50, 3, 42, 2, 36, 2],
  [33, 7, 25, 6, 24, 0], [12, -2, -3, -12, -3, -25],
];
const DENTS = [44, 96, 149, 206, 256, 314];

/** Places a point of the drawing on a menu of another width. */
export function rimX(x: number, width: number): number {
  if (x <= LEFT) return x;
  if (x >= BASE - RIGHT) return width - (BASE - x);
  return LEFT + ((x - LEFT) * (width - LEFT - RIGHT)) / (BASE - LEFT - RIGHT);
}

/** Narrower than this the two corners would run into each other. */
export const RIM_MIN = 210;

export function rimPath(width: number): string {
  const curve = RIM.map((p, i) => (i ? 'C' : 'M') + p.map((v, k) => (k % 2 ? v : rimX(v, width).toFixed(1))).join(' '));
  return `${curve.join('')}Z`;
}

export function SnowRim({ width }: { width: number }) {
  const { isDark } = useTheme();
  const c = winterInk(isDark);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  if (width < RIM_MIN) return null;
  const d = rimPath(width);
  return (
    <View testID="snow-rim" style={styles.place} aria-hidden importantForAccessibility="no-hide-descendants">
      <Svg width={width + OUT * 2} height={HEIGHT} viewBox={`${-OUT} ${BELOW - HEIGHT} ${width + OUT * 2} ${HEIGHT}`}>
        <Defs>
          <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-22" y2="9">
            <Stop offset="0" stopColor={c.shine} />
            <Stop offset="0.45" stopColor={c.shine} />
            <Stop offset="1" stopColor={c.heapShade} />
          </LinearGradient>
        </Defs>
        {/* Two offset copies stand in for a blurred shadow, which costs memory on Android. */}
        <Path d={d} y={2} fill={c.heapCast} opacity={0.12} />
        <Path d={d} y={1} fill={c.heapCast} opacity={0.18} />
        <Path d={d} fill={`url(#${id})`} stroke={c.heapEdge} strokeWidth={0.7} />
        {DENTS.map((x) => (
          <Ellipse key={x} cx={rimX(x, width)} cy={-3} rx={8} ry={1.3} fill={c.heapEdge} opacity={0.35} />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ place: { position: 'absolute', left: -OUT, bottom: -BELOW, pointerEvents: 'none' } });
