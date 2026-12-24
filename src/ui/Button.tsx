// Pill button. `primary` is the one main action of a screen; `soft` is the ordinary second
// one (a light pill); `white` is for the green card. `ghost`, `link`, `neutral` and
// `dangerGhost` have no ground: links, «cancel», a destructive action of second rank.
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { pill, radii } from '@/theme/tokens';
import { Icon, type IconName } from '@/components/Icon';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'soft' | 'ghost' | 'danger' | 'dangerGhost' | 'white' | 'link' | 'neutral';
const HEIGHT = { sm: 38, md: 50, lg: 54 } as const;

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  disabled = false,
  full = false,
  style,
  testID,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: keyof typeof HEIGHT;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  full?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { colors: c } = useTheme();
  const inactive = disabled || loading;
  const none: ViewStyle = { backgroundColor: 'transparent' };
  const skin: { box: ViewStyle; down?: string; fg: string } = {
    primary: { box: { backgroundColor: c.brand }, down: c.brandDeep, fg: c.fgOnBrand },
    danger: { box: { backgroundColor: c.dangerMark }, fg: c.fgOnBrand },
    white: { box: pill(c), fg: c.onPill },
    soft: { box: pill(c), fg: c.fg },
    ghost: { box: none, fg: c.brandStrong },
    dangerGhost: { box: none, fg: c.danger },
    link: { box: none, fg: c.drop },
    neutral: { box: none, fg: c.fgMuted },
  }[variant];
  // A faded green button still looks alive; an off one is grey and stays readable.
  const off = disabled && (variant === 'primary' || variant === 'danger');
  const fg = off ? c.fgMuted : skin.fg;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      testID={testID}
      hitSlop={size === 'sm' ? 4 : undefined}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={[styles.press, full && styles.full, style]}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.face,
            size === 'sm' && styles.small,
            { minHeight: HEIGHT[size] },
            off ? { backgroundColor: c.track } : skin.box,
            pressed && !inactive && [styles.pressed, skin.down ? { backgroundColor: skin.down } : styles.dim],
            disabled && !off && styles.inactive,
          ]}
        >
          {loading ? (
            <ActivityIndicator color={fg} />
          ) : (
            <>
              {icon && <Icon name={icon} size={size === 'sm' ? 16 : 20} color={fg} />}
              <Text variant={size === 'sm' ? 'label' : 'heading'} weight="600" style={[styles.label, { color: fg }]}>
                {label}
              </Text>
            </>
          )}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Centred, not grown: Yoga (unlike the browser) lets a growing child fill all the height a parent
  // MAY take, so a button in a plain flex:1 page (an error state) became a tall green slab.
  // A button stretched by its row (two side by side) keeps its face in the middle instead.
  // A label longer than its row wraps inside the button.
  press: { justifyContent: 'center', maxWidth: '100%' },
  full: { alignSelf: 'stretch' },
  face: {
    borderRadius: 27,
    paddingHorizontal: 18,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  small: { borderRadius: radii.pill, paddingHorizontal: 14, gap: 5 },
  label: { flexShrink: 1, textAlign: 'center' },
  dim: { opacity: 0.7 },
  pressed: { transform: [{ scale: 0.98 }] },
  inactive: { opacity: 0.5 },
});
