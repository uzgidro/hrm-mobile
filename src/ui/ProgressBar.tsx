// Thin progress line: `value` is a share from 0 to 1.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';

export function ProgressBar({
  value,
  color,
  height = 6,
  testID,
}: {
  value: number;
  color?: string;
  height?: number;
  testID?: string;
}) {
  const { colors: c } = useTheme();
  const v = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  return (
    <View
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      style={[styles.track, { height, backgroundColor: c.track }]}
    >
      <View style={[styles.fill, { width: `${v * 100}%`, backgroundColor: color ?? c.mark }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { borderRadius: radii.pill, overflow: 'hidden', alignSelf: 'stretch' },
  fill: { height: '100%', borderRadius: radii.pill },
});
