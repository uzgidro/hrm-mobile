// Round 44×44 glass button (back, search, bell). The badge stops at 9+.
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { barGlass, pill, radii } from '@/theme/tokens';
import { Icon, type IconName } from '@/components/Icon';
import { useOnCard } from './cardContext';
import { CountBadge } from './CountBadge';

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  badge,
  tone = 'plain',
  disabled = false,
  testID,
}: {
  icon: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  badge?: number;
  /** `soft` — green icon: the button that starts something, not one that moves around. */
  tone?: 'plain' | 'soft';
  disabled?: boolean;
  testID?: string;
}) {
  const { colors: c } = useTheme();
  const onCard = useOnCard();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={disabled ? { disabled } : undefined}
      style={({ pressed }) => [styles.btn, onCard ? pill(c) : barGlass(c), pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Icon name={icon} size={21} color={tone === 'soft' ? c.brandStrong : c.fg} />
      {!!badge && badge > 0 && (
        <View style={styles.badge}>
          <CountBadge count={badge} max={9} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 44, height: 44, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.94 }] },
  disabled: { opacity: 0.35 },
  badge: { position: 'absolute', top: -4, right: -4 },
});
