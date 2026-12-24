// Small status tag (present, late, waiting): soft ground, strong text of the same meaning.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { Text } from './Text';
import { toneColors, type Tone } from './Chip';

export function Badge({ label, tone = 'neutral', end, testID }: { label: string; tone?: Tone; /** Stands at the right edge of its column. */ end?: boolean; testID?: string }) {
  const { colors: c } = useTheme();
  const t = toneColors(c, tone);
  return (
    <View testID={testID} style={[styles.badge, { backgroundColor: t.soft }, end && styles.end]}>
      <Text variant="caption" weight="600" style={{ color: t.fg }} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', maxWidth: '100%', minHeight: 26, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radii.tag },
  end: { alignSelf: 'flex-end' },
});
