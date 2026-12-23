// The dressed New Year tree with two presents.
import React, { useId } from 'react';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { winterInk } from '@/theme/winter';
import { BAUBLES, STAR, TIERS } from './trees';

export function DressedTree({ height = 96 }: { height?: number }) {
  const { isDark } = useTheme();
  const c = winterInk(isDark);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg width={(height * 256) / 350} height={height} viewBox="-128 -334 256 350">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={c.treeEdge} />
          <Stop offset="0.55" stopColor={c.tree} />
          <Stop offset="1" stopColor={c.treeEdge} />
        </LinearGradient>
      </Defs>
      <Ellipse cx={0} cy={4} rx={118} ry={11} fill={c.snowShade} opacity={isDark ? 0.25 : 0.9} />
      <Rect x={-11} y={-26} width={22} height={32} rx={3} fill={c.bark} />
      {TIERS.map((t) => (
        <G key={t.from}>
          <Path d={`${t.side}${t.hem}Z`} fill={`url(#${id})`} />
          <Path d={`${t.from}${t.hem}`} fill="none" stroke={c.treeSnow} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
        </G>
      ))}
      {BAUBLES.map(([x, y, r, k]) => (
        <G key={`${x}${y}`}>
          <Circle cx={x} cy={y} r={r} fill={c.lights[k]} />
          <Circle cx={x - r * 0.32} cy={y - r * 0.34} r={r * 0.28} fill={c.shine} opacity={0.75} />
        </G>
      ))}
      <Path d={STAR} fill={c.lights[1]} stroke={c.goldLight} strokeWidth={2} strokeLinejoin="round" />
      <G x={-118} y={-34}>
        <Rect width={50} height={40} rx={4} fill={c.bauble} />
        <Rect x={20} width={10} height={40} fill={c.goldLight} />
        <Path d="M25 0Q6 -22 5 -8Q6 0 25 0Q44 -22 45 -8Q44 0 25 0Z" fill={c.goldLight} />
      </G>
      <G x={64} y={-26}>
        <Rect width={42} height={32} rx={4} fill={c.lights[3]} />
        <Rect y={12} width={42} height={8} fill={c.shine} opacity={0.85} />
        <Rect x={17} width={8} height={32} fill={c.shine} opacity={0.85} />
      </G>
    </Svg>
  );
}
