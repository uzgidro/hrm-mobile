// Glass card. `variant="hero"` is the solid green one for the key number of a screen: at most
// one per screen (HeroCard builds on it). A card inside a card is a flat lighter patch, a card
// on a sheet is white without a deep shadow.
import React from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ThemeColorsOverride, useTheme } from '@/theme/ThemeProvider';
import { heroColors, type ThemeColors } from '@/theme/palettes';
import { glass, heroGlass, radii, type ModuleTintKey } from '@/theme/tokens';
import { useCardLook } from '@/theme/CardLook';
import type { IconName } from '@/components/Icon';
import { GroundContext, useGround, type Ground } from './cardContext';
import { IconCircle } from './IconCircle';
import { Text } from './Text';

export type CardVariant = 'glass' | 'hero';

/** Ground of a card by what it lies on. */
export function cardGround(c: ThemeColors, on: Ground): ViewStyle {
  if (on === 'card') return { backgroundColor: c.press, borderRadius: radii.lg };
  if (on === 'sheet') return { backgroundColor: c.field, borderRadius: radii.card, boxShadow: `inset 0px 0px 0px 0.5px ${c.glassEdge}, 0px 3px 14px 0px ${c.glassShadow}` };
  return { ...glass(c), borderRadius: radii.card };
}

export function Card({
  title,
  icon,
  action,
  children,
  padded = true,
  variant = 'glass',
  onPress,
  accessibilityLabel,
  style,
  testID,
}: {
  title?: string;
  icon?: IconName;
  /** Old API: the look has one accent, the key is not drawn. */
  tint?: ModuleTintKey;
  action?: { label: string; onPress: () => void };
  children?: React.ReactNode;
  padded?: boolean;
  variant?: CardVariant;
  /** The whole card is a button. Do not put other buttons into such a card. */
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { colors: c } = useTheme();
  const on = useGround();
  const look = useCardLook();
  const hero = variant === 'hero';
  const box: StyleProp<ViewStyle> = [
    hero ? [heroGlass(c), styles.hero] : cardGround(c, on),
    !hero && look.ground ? { backgroundColor: look.ground } : null,
    !hero && (look.style === 'flat' || look.style === 'outline') && styles.flat,
    !hero && look.style === 'outline' && { borderWidth: 1, borderColor: c.borderStrong },
    look.radius !== undefined && { borderRadius: look.radius },
    padded && styles.padded,
    style,
  ];
  const body = (
    <GroundContext.Provider value="card">
      {(title || action) && (
        <View style={styles.header}>
          {icon && <IconCircle icon={icon} size={34} />}
          {title ? (
            <Text variant="heading" style={styles.title} numberOfLines={2} accessibilityRole="header">
              {title}
            </Text>
          ) : (
            <View style={styles.title} />
          )}
          {action && (
            <Pressable onPress={action.onPress} accessibilityRole="link" hitSlop={12}>
              <Text variant="heading" tone="link">
                {action.label}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      {children}
    </GroundContext.Provider>
  );
  const inner = hero ? <ThemeColorsOverride colors={heroColors(c)}>{body}</ThemeColorsOverride> : body;
  if (!onPress) {
    return (
      <View testID={testID} style={box}>
        {inner}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [box, pressed && styles.pressed]}
    >
      {inner}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radii.card },
  flat: { boxShadow: Platform.OS === 'web' ? 'none' : [] },
  padded: { padding: 16 },
  pressed: { transform: [{ scale: 0.98 }] },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12, minHeight: 34 },
  title: { flex: 1, minWidth: 0 },
});
