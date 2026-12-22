// Two to four round glass actions with a word under each: what a person does here most often.
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { glass, pill } from '@/theme/tokens';
import { Icon, type IconName } from '@/components/Icon';
import { useOnCard } from './cardContext';
import { CountBadge } from './CountBadge';
import { Text } from './Text';

export type QuickAction = { key?: string; icon: IconName; label: string; onPress: () => void; badge?: number; testID?: string };

export function QuickActions({ items, testID }: { items: QuickAction[]; testID?: string }) {
  const { colors: c } = useTheme();
  const onCard = useOnCard();
  return (
    <View style={styles.row} testID={testID}>
      {items.slice(0, 4).map((a) => (
        <Pressable
          key={a.key ?? a.label}
          onPress={a.onPress}
          testID={a.testID}
          accessibilityRole="button"
          accessibilityLabel={a.badge ? `${a.label}, ${a.badge}` : a.label}
          style={styles.item}
        >
          {({ pressed }) => (
            <>
              <View style={[styles.circle, onCard ? pill(c) : glass(c), pressed && styles.pressed]}>
                <Icon name={a.icon} size={26} color={c.brandStrong} />
                {!!a.badge && (
                  <View style={styles.badge}>
                    <CountBadge count={a.badge} />
                  </View>
                )}
              </View>
              <Text variant="caption" weight="600" numberOfLines={2} style={styles.label}>
                {a.label}
              </Text>
            </>
          )}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, paddingVertical: 2 },
  item: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6 },
  circle: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.94 }] },
  badge: { position: 'absolute', top: -3, right: -3 },
  label: { textAlign: 'center' },
});
