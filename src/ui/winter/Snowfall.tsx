// Slow snow behind the content of every page, in season. Three layers move, not
// every flake: each layer is two copies of the same flakes, one screen apart, so it loops
// without a seam. Takes no touches and stands still when the phone asks for less motion.
import React, { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useIsFocused } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { winterInk } from '@/theme/winter';

type Flake = { x: number; y: number; size: number };
/** A six-armed snowflake in a 24×24 box. */
const CRYSTAL =
  'M12 2v20M3.34 7l17.32 10M3.34 17L20.66 7M9.5 4L12 6.5 14.5 4M9.5 20l2.5-2.5 2.5 2.5M3.8 10.2l3.4-.9-.9-3.4M20.2 13.8l-3.4.9.9 3.4M3.8 13.8l3.4.9-.9 3.4M20.2 10.2l-3.4-.9.9-3.4';

/** x and y as a share of the screen. The farther layer: smaller, slower, paler. */
const LAYERS: { ms: number; opacity: number; crystal?: boolean; flakes: Flake[] }[] = [
  { ms: 30_000, opacity: 0.8, crystal: true, flakes: [{ x: 0.08, y: 0.12, size: 15 }, { x: 0.86, y: 0.3, size: 12 }, { x: 0.42, y: 0.52, size: 16 }, { x: 0.2, y: 0.78, size: 12 }, { x: 0.7, y: 0.9, size: 14 }] },
  { ms: 38_000, opacity: 0.6, flakes: [{ x: 0.3, y: 0.06, size: 5 }, { x: 0.62, y: 0.2, size: 5 }, { x: 0.94, y: 0.46, size: 4 }, { x: 0.12, y: 0.44, size: 5 }, { x: 0.52, y: 0.72, size: 4 }, { x: 0.36, y: 0.9, size: 5 }] },
  { ms: 54_000, opacity: 0.45, flakes: [{ x: 0.75, y: 0.08, size: 3 }, { x: 0.18, y: 0.24, size: 3 }, { x: 0.48, y: 0.34, size: 3 }, { x: 0.8, y: 0.62, size: 3 }, { x: 0.04, y: 0.62, size: 3 }, { x: 0.6, y: 0.84, size: 3 }, { x: 0.92, y: 0.8, size: 3 }] },
];

export const Snowfall = React.memo(function Snowfall() {
  const { isDark } = useTheme();
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  const focused = useIsFocused();
  const color = winterInk(isDark).flake;
  // Only the open page snows: the pages under it keep nothing in memory.
  if (!focused) return null;
  return (
    <View testID="snowfall" style={[StyleSheet.absoluteFill, styles.clip]} aria-hidden importantForAccessibility="no-hide-descendants">
      {LAYERS.map((l) => (
        <Layer key={l.ms} {...l} width={width} height={height} color={color} moving={!still} />
      ))}
    </View>
  );
});

function Layer({ ms, opacity, crystal, flakes, width, height, color, moving }: (typeof LAYERS)[number] & { width: number; height: number; color: string; moving: boolean }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (!moving) return;
    p.value = 0;
    p.value = withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(p);
  }, [moving, ms, p]);
  const fall = useAnimatedStyle(() => ({
    transform: [{ translateY: (p.value - 1) * height }, { translateX: Math.sin(p.value * Math.PI * 4) * 10 }],
  }));
  return (
    <Animated.View style={[styles.layer, { height: height * 2 }, fall]}>
      {[0, 1].map((copy) =>
        flakes.map((f, i) =>
          crystal ? (
            <Svg key={`${copy}-${i}`} width={f.size} height={f.size} viewBox="0 0 24 24" style={{ position: 'absolute', left: f.x * width, top: (f.y + copy) * height, opacity }}>
              <Path d={CRYSTAL} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </Svg>
          ) : (
          <View
            key={`${copy}-${i}`}
            style={{ position: 'absolute', left: f.x * width, top: (f.y + copy) * height, width: f.size, height: f.size, borderRadius: f.size / 2, backgroundColor: color, opacity }}
          />
          ),
        ),
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden', pointerEvents: 'none' },
  layer: { position: 'absolute', left: 0, right: 0, top: 0 },
});
