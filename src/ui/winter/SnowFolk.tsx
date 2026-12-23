// Snowmen on a bank of snow that lies on the first cards of the home page, in season. They stand
// under the greeting, never over it. One still drawing: no animation, no image files.
import React, { useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { winterInk } from '@/theme/winter';

const HEIGHT = 74;
/** Where the feet are, and how far the snow hangs over the cards below. */
const FEET = 60;
const OVER = 7;
/** The bank: two ends that keep their shape, and a middle repeated between them across the page. */
const END = 60;
const TILE = 238;
type Curve = readonly (readonly number[])[];
const LEFT: Curve = [[-2, 68, -1, 61, 8, 60], [20, 56, 38, 55, 60, 57]];
const TOP: Curve = [[24, 59, 44, 60, 66, 58], [90, 55, 112, 57, 134, 59], [160, 61, 184, 59, 202, 57], [214, 56, 226, 56, 238, 57]];
/** From the right edge, which is 0. */
const RIGHT: Curve = [
  [-40, 58, -20, 55, -8, 60], [2, 62, 1, 69, -5, 71], [-12, 74, -18, 72, -24, 70], [-32, 69, -40, 70, -47, 72], [-52, 73, -56, 71, -60, 70],
];
/** Right to left. */
const BOTTOM: Curve = [[208, 68, 176, 71, 154, 70], [146, 73, 137, 73, 130, 70], [100, 68, 74, 71, 48, 70], [40, 73, 32, 73, 26, 70], [16, 69, 8, 69, 0, 70]];
const LEFT_BACK: Curve = [[52, 69, 46, 70, 40, 71], [32, 74, 24, 73, 18, 70], [12, 71, 8, 73, 4, 71]];

export function bankPath(width: number): string {
  const tiles = Math.max(1, Math.round((width - END * 2) / TILE));
  const step = (width - END * 2) / tiles;
  const draw = (curve: Curve, from: number, k = 1) =>
    curve.map((p) => `C${p.map((v, i) => (i % 2 ? v : (from + v * k).toFixed(1))).join(' ')}`).join('');
  const across = Array.from({ length: tiles }, (_, i) => END + i * step);
  return [
    'M4 71',
    draw(LEFT, 0),
    ...across.map((x) => draw(TOP, x, step / TILE)),
    draw(RIGHT, width),
    ...across.reverse().map((x) => draw(BOTTOM, x, step / TILE)),
    draw(LEFT_BACK, 0),
    'Z',
  ].join('');
}

type Ink = ReturnType<typeof winterInk>;

/** One snowman, feet at 0 and about 66 tall. `helmet`: the yellow one of the company, else a knitted hat. */
function Snowman({ x, scale = 1, face = 1, helmet, scarf, fill, c }: {
  x: number; scale?: number; face?: 1 | -1; helmet?: boolean; scarf: string; fill: string; c: Ink;
}) {
  const ball = { fill, stroke: c.heapEdge, strokeWidth: 0.8 };
  return (
    <G x={x} y={FEET} scaleX={scale * face} scaleY={scale}>
      <Path d="M-11 -34L-21 -42M-18 -39.5L-23 -38.5M11 -34L22 -40M18 -38L21.5 -44" stroke={c.bark} strokeWidth={1.6} strokeLinecap="round" fill="none" />
      <Ellipse cx={0} cy={-13} rx={18} ry={15.5} {...ball} />
      <Ellipse cx={0} cy={-34} rx={13} ry={11.5} {...ball} />
      <Circle cx={1} cy={-36} r={1.2} fill={c.coal} />
      <Circle cx={1.4} cy={-30} r={1.2} fill={c.coal} />
      <Circle cx={0} cy={-50} r={9.6} {...ball} />
      <Path d="M-9.5 -43.5C-4 -39.5 4 -39.5 9.5 -43.5L10.2 -40C4 -35.6 -4 -35.6 -10.2 -40Z" fill={scarf} />
      <Path d="M-7.5 -39.5L-2.8 -38L-4.6 -27.5L-9.4 -29Z" fill={scarf} />
      <Circle cx={-1.6} cy={-51.6} r={1.25} fill={c.coal} />
      <Circle cx={5} cy={-51.6} r={1.25} fill={c.coal} />
      <Path d="M1.8 -50L11 -47.6L2 -47Z" fill={c.carrot} />
      <Path d="M-2 -45.8C0 -44.2 3 -44.2 4.8 -45.6" stroke={c.coal} strokeWidth={0.9} strokeLinecap="round" fill="none" />
      {helmet ? (
        <G>
          <Path d="M-8.8 -55C-8.8 -62 -4.6 -65.6 0 -65.6C4.6 -65.6 8.8 -62 8.8 -55Z" fill={c.helmet} />
          <Path d="M-1.8 -65.3H1.8L1.5 -55H-1.5Z" fill={c.helmetEdge} />
          <Path d="M-10.6 -55.8C-4 -57.4 5 -57.4 13 -55.4C13.8 -54.8 13.6 -53.6 12.6 -53.6C5 -55 -4 -55 -10.4 -53.8C-11.4 -54.2 -11.4 -55.4 -10.6 -55.8Z" fill={c.helmetEdge} />
        </G>
      ) : (
        <G>
          <Path d="M-8.6 -55C-8 -61.6 -4 -65 0 -65C4 -65 8 -61.6 8.6 -55Z" fill={scarf} />
          <Path d="M-9.4 -56.6C-4 -58.8 4 -58.8 9.4 -56.6L9 -53C4 -55 -4 -55 -9 -53Z" fill={c.shine} stroke={c.heapEdge} strokeWidth={0.5} />
          <Circle cx={0} cy={-65.4} r={2.8} fill={c.shine} stroke={c.heapEdge} strokeWidth={0.5} />
        </G>
      )}
    </G>
  );
}

export function SnowFolk() {
  const { isDark } = useTheme();
  const c = winterInk(isDark);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [width, setWidth] = useState(0);
  const ball = `url(#${id}b)`;
  const d = bankPath(width);
  return (
    <View
      testID="snow-folk"
      style={styles.place}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
    >
      {width > END * 3 && (
        <Svg width={width} height={HEIGHT}>
          <Defs>
            <RadialGradient id={`${id}b`} cx="0.38" cy="0.3" r="0.8">
              <Stop offset="0.35" stopColor={c.snowLit} />
              <Stop offset="1" stopColor={c.heapShade} />
            </RadialGradient>
            <LinearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0.4" stopColor={c.snowLit} />
              <Stop offset="1" stopColor={c.heapShade} />
            </LinearGradient>
          </Defs>
          <Snowman x={42} scale={0.88} helmet scarf={c.bauble} fill={ball} c={c} />
          <Snowman x={76} scale={0.56} face={-1} scarf={c.tree} fill={ball} c={c} />
          <Circle cx={width * 0.52} cy={FEET - 5} r={7} fill={ball} stroke={c.heapEdge} strokeWidth={0.8} />
          <Circle cx={width * 0.52 + 12} cy={FEET - 3} r={4.6} fill={ball} stroke={c.heapEdge} strokeWidth={0.8} />
          <Snowman x={width - 48} scale={0.76} face={-1} scarf={c.knit} fill={ball} c={c} />
          <Path d={d} y={1.5} fill={c.heapCast} opacity={0.14} />
          <Path d={d} fill={`url(#${id}s)`} stroke={c.heapEdge} strokeWidth={0.7} />
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  place: { height: HEIGHT, marginTop: 2, marginBottom: -OVER, zIndex: 1, pointerEvents: 'none' },
});
