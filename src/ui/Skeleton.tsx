// Placeholder of loading data: a soft block that breathes.
import React, { useEffect } from 'react';
import { type DimensionValue } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme/ThemeProvider';

export function Skeleton({
  width = '100%',
  height,
  radius = 9,
}: {
  width?: DimensionValue;
  height: number;
  radius?: number;
}) {
  const { colors: c } = useTheme();
  const o = useSharedValue(1);
  const still = useReducedMotion();
  useEffect(() => {
    if (still) return;
    o.value = withRepeat(withTiming(0.5, { duration: 800 }), -1, true);
  }, [o, still]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width, height, borderRadius: radius, backgroundColor: c.skeleton }, anim]} />;
}
