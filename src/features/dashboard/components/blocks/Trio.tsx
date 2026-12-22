// The signature of a role's home: one ring with its number and two small cards beside it. Only
// the subject changes. With large text the parts stand one under another.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useLargeText } from '@/store/textSizeStore';
import type { IconName } from '@/components/Icon';
import { Card, Ring, Skeleton, StatTile, Text } from '@/ui';

export interface TrioSide {
  key: string;
  icon: IconName;
  value: string | number;
  label: string;
  tone?: 'neutral' | 'warning' | 'danger';
  onPress?: () => void;
}

export function Trio({
  share,
  value,
  unit,
  caption,
  sides,
  onPress,
  testID,
}: {
  /** 0..1 */
  share: number;
  value: string;
  unit?: string;
  caption: string;
  sides: TrioSide[];
  onPress?: () => void;
  testID?: string;
}) {
  const large = useLargeText();
  return (
    <View style={[styles.row, large && styles.column]} testID={testID}>
      {/* The half is a wrapper: the padding of the card itself would widen it past its half. */}
      <View style={!large && styles.half}>
        <Card
          padded={false}
          onPress={onPress}
          accessibilityLabel={[value, unit, caption].filter(Boolean).join(' ')}
          style={[styles.main, large && styles.mainLarge]}
          testID={testID && `${testID}-main`}
        >
          <Ring value={share} size={large ? 172 : 128} stroke={13}>
            <Text variant="title" numberOfLines={1} adjustsFontSizeToFit style={styles.value}>
              {value}
            </Text>
            {!!unit && (
              <Text variant="label" tone="muted" numberOfLines={1}>
                {unit}
              </Text>
            )}
          </Ring>
          <Text variant="label" tone="muted" numberOfLines={large ? 4 : 2} style={[styles.caption, large && styles.captionLarge]}>
            {caption}
          </Text>
        </Card>
      </View>
      <View style={[styles.sides, !large && styles.half]}>
        {sides.map((s) => (
          <StatTile
            key={s.key}
            testID={testID && `${testID}-${s.key}`}
            size="row"
            icon={s.icon}
            tone={s.tone}
            value={s.value}
            label={s.label}
            onPress={s.onPress}
            style={styles.side}
          />
        ))}
      </View>
    </View>
  );
}

export function TrioSkeleton() {
  const large = useLargeText();
  return (
    <View style={[styles.row, large && styles.column]} testID="block-loading">
      <View style={!large && styles.half}>
        <Skeleton height={184} radius={30} />
      </View>
      <View style={[styles.sides, !large && styles.half]}>
        <Skeleton height={86} radius={30} />
        <Skeleton height={86} radius={30} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  column: { flexDirection: 'column' },
  half: { flex: 1, minWidth: 0 },
  main: { flexGrow: 1, minHeight: 184, padding: 14, alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  // Large text: the ring keeps its size and the caption stands beside it.
  mainLarge: { flexDirection: 'row', justifyContent: 'flex-start', minHeight: 0, gap: 14 },
  captionLarge: { flex: 1, textAlign: 'left' },
  value: { maxWidth: 96, textAlign: 'center' },
  caption: { textAlign: 'center' },
  sides: { gap: 12 },
  side: { flexGrow: 1 },
});
