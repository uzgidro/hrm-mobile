// Red number of things that wait for the person: on a tab, a round button, a row.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Text } from './Text';

export function CountBadge({ count, max = 99 }: { count: number; max?: number }) {
  const { colors: c } = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: c.dangerMark }]}>
      <Text maxFontSizeMultiplier={1} style={[styles.text, { color: c.fgOnBrand }]}>
        {count > max ? `${max}+` : String(count)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 0 },
});
