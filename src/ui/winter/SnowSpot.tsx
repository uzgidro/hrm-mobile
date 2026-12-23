// The open item of a menu in season: a little snow lies along the bottom of its light spot and a few
// flakes hang above. It is part of the spot, behind the icon and the word, and moves with it.
import React, { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { winterInk } from '@/theme/winter';

const TILE = 70;
const TALL = 13;
const DRIFT = 'M0 7C7 1 14 3 20 7.5C27 11 33 6 41 7C49 8 53 11 59 6.5C63 3 67 4 70 7';
/** Across and down the spot in percent, and the size. */
const FLAKES = [[14, 26, 2.6], [87, 36, 3.2], [81, 14, 2], [21, 50, 2]] as const;

/** `tiles`: how many times the drift repeats across, more on a wide row. */
export function SnowSpot({ radius, tiles = 1 }: { radius: number; tiles?: number }) {
  const { isDark } = useTheme();
  const c = winterInk(isDark);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View testID="snow-spot" style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: radius }]} aria-hidden importantForAccessibility="no-hide-descendants">
      {FLAKES.map(([x, y, d]) => (
        <View key={x} style={[styles.flake, { left: `${x}%`, top: `${y}%`, width: d, height: d, backgroundColor: c.shine }]} />
      ))}
      <Svg width="100%" height={TALL} viewBox={`0 0 ${TILE * tiles} 16`} preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.3" stopColor={c.shine} />
            <Stop offset="1" stopColor={c.heapShade} />
          </LinearGradient>
        </Defs>
        {Array.from({ length: tiles }, (_, i) => (
          <G key={i} x={i * TILE}>
            <Path d={`${DRIFT}V20H0Z`} fill={`url(#${id})`} />
            <Path d={DRIFT} fill="none" stroke={c.heapEdge} strokeWidth={0.8} />
          </G>
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden', justifyContent: 'flex-end', pointerEvents: 'none' },
  flake: { position: 'absolute', borderRadius: 2 },
});
