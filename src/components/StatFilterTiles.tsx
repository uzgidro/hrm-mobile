// Stat tiles that double as filters (guests, the support inbox).
// Tapping a tile selects its filter; tapping the active one clears it.
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '@/ui/scaled';
import { trackFilter } from '@/services/actionLog/events';
import { useThemedStyles } from '../theme/ThemeProvider';
import type { ThemeColors } from '../theme/palettes';
import { ff } from '../theme/typography';
import type { Tone } from '../theme/tones';
import { glass, radii } from '../theme/tokens';
import { IconCircle } from '../ui/IconCircle';
import type { IconName } from './Icon';

export type StatTile<K extends string> = {
  key: K;
  label: string;
  value: number | null | undefined;
  icon: IconName;
  tone: Tone;
};

export function StatFilterTiles<K extends string>({
  tiles,
  active,
  onSelect,
  testID,
}: {
  tiles: StatTile<K>[];
  active: K;
  /** Called with the tapped key; the caller maps a re-tap to its «all» key. */
  onSelect: (key: K) => void;
  testID?: string;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.grid} testID={testID}>
      {tiles.map((tile) => {
        const on = tile.key === active;
        return (
          <TouchableOpacity
            key={tile.key}
            style={[styles.tile, on && styles.tileOn]}
            onPress={() => {
              const before = tiles.find((x) => x.key === active)?.label ?? '';
              trackFilter(tile.label, { [tile.label]: [before, tile.label] });
              onSelect(tile.key);
            }}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${tile.label}: ${tile.value ?? '—'}`}
            testID={testID ? `${testID}-${tile.key}` : undefined}
          >
            <IconCircle icon={tile.icon} size={38} />
            <View style={styles.texts}>
              <Text style={styles.label} numberOfLines={1} grow>{tile.label}</Text>
              <Text style={styles.value}>{tile.value ?? '—'}</Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    tile: {
      ...glass(c, { soft: true }),
      flexGrow: 1,
      flexBasis: '46%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 68,
      paddingVertical: 10,
      paddingHorizontal: 13,
      borderRadius: radii.lg,
    },
    tileOn: { outlineWidth: 2, outlineColor: c.brandStrong, outlineStyle: 'solid' },
    texts: { flex: 1, minWidth: 0 },
    label: { fontSize: 13, color: c.textSecondary, ...ff('800') },
    value: { fontSize: 22, lineHeight: 27, color: c.text, ...ff('900'), fontVariant: ['tabular-nums'] },
  });
