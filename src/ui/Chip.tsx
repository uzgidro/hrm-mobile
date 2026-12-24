// Filter or reason chip, 44 high when it can be pressed. Selected: solid green. An optional count.
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { pill, radii } from '@/theme/tokens';
import { Text } from './Text';

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand';

/** Semantik ton → (yumshoq fon, matn, belgi) — Chip, Badge va statuslar uchun yagona xarita. */
export function toneColors(c: ThemeColors, tone: Tone): { soft: string; fg: string; mark: string } {
  switch (tone) {
    case 'success':
      return { soft: c.successSoft, fg: c.success, mark: c.successMark };
    case 'warning':
      return { soft: c.warningSoft, fg: c.warning, mark: c.warningMark };
    case 'danger':
      return { soft: c.dangerSoft, fg: c.danger, mark: c.dangerMark };
    case 'info':
      return { soft: c.infoSoft, fg: c.info, mark: c.chart5 };
    case 'brand':
      return { soft: c.brandSoft, fg: c.brandStrong, mark: c.brand };
    default:
      return { soft: c.pill, fg: c.fg, mark: c.chart6 };
  }
}

export function Chip({
  label,
  selected = false,
  onPress,
  tone = 'neutral',
  count,
  tintSelected = false,
  onLongPress,
  oneLine = false,
  testID,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  tone?: Tone;
  count?: number;
  /** Tanlangan holat brand emas, o'z toni bilan (status tanlovi: sog'lom — yashil, kasal — qizil). */
  tintSelected?: boolean;
  onLongPress?: () => void;
  /** A long label is cut to one line of limited width; a screen reader still reads it whole. */
  oneLine?: boolean;
  testID?: string;
}) {
  const { colors: c } = useTheme();
  const t = toneColors(c, tone);
  const tinted = tintSelected && tone !== 'neutral';
  const pressable = !!onPress;
  const bg = selected ? (tinted ? t.soft : c.brand) : c.pill;
  const fg = selected ? (tinted ? t.fg : c.fgOnBrand) : c.fg;
  const body = (
    <View
      style={[
        styles.chip,
        oneLine && styles.oneLine,
        pressable && styles.tap,
        !selected && pill(c),
        { backgroundColor: bg },
        // The outline has one width in both states: the chip does not jump when chosen.
        tinted && { borderWidth: 1.5, borderColor: selected ? t.mark : pressable ? c.borderStrong : 'transparent' },
      ]}
    >
      {tone !== 'neutral' && (!selected || tinted) && <View style={[styles.dot, { backgroundColor: t.mark }]} />}
      <Text variant="label" weight="600" numberOfLines={oneLine ? 1 : undefined} style={[{ color: fg }, styles.shrink, tinted && selected && styles.strong]}>
        {label}
      </Text>
      {count !== undefined && (
        <Text variant="label" weight="600" style={[styles.count, { color: fg }]}>
          {String(count)}
        </Text>
      )}
    </View>
  );
  if (!onPress) return <View testID={testID} style={styles.fit}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={oneLine ? label : undefined}
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.fit, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // A label longer than the row (a department name) wraps inside the chip instead of leaving the screen.
  fit: { maxWidth: '100%' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 32,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
  },
  tap: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22 },
  pressed: { transform: [{ scale: 0.97 }] },
  oneLine: { maxWidth: 240 },
  shrink: { flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  count: { opacity: 0.8 },
  strong: { fontWeight: '700' },
});
