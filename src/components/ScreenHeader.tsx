// Shared header for stack (non-tab) screens. Gives every page the same
// clean back button + title, with an optional right-side action slot.
//
//   <ScreenHeader title="So'rovlar" right={<HeaderAction icon="plus" onPress={...} />} />
//
// A fixed row: glass back button, title with an optional count and a second line, actions.
// Screens built on ui/Screen use PageHeader instead (large title that collapses).

import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
import type { ThemeColors } from '../theme/palettes';
import { ff } from '../theme/typography';
import { barGlass, pill, radii } from '../theme/tokens';
import { Text } from '../ui/Text';
import { IconButton } from '../ui/IconButton';
import { Icon, IconName } from './Icon';
import { useIsTabRoot } from './TabRoot';

export function ScreenHeader({
  title,
  subtitle,
  scope,
  count,
  countTone = 'neutral',
  right,
  onBack,
}: {
  title: string;
  subtitle?: string;
  /** What the page is limited to, under the title: the branch chip. */
  scope?: React.ReactNode;
  count?: number;
  /** 'neutral' (default) is a plain grey "how many" indicator; 'attention' is
   *  today's orange "needs attention" badge (e.g. pending approvals). */
  countTone?: 'neutral' | 'attention';
  right?: React.ReactNode;
  onBack?: () => void;
}) {
  const { t } = useTranslation();
  const styles = useThemedStyles(makeStyles);
  // Tab ildizida (Davomat, Profil…) orqaga yo'q — navigatsiya tab bar / NavRail'da.
  const tabRoot = useIsTabRoot();

  return (
    <View style={styles.header}>
      {!tabRoot && (
        <IconButton icon="chevronLeft" onPress={onBack ?? (() => router.back())} accessibilityLabel={t('common.back')} />
      )}
      <View style={styles.titleCol}>
        <View style={styles.titleRow}>
          <Text variant="title" style={tabRoot ? styles.titleRoot : styles.title} numberOfLines={1} grow accessibilityRole="header">
            {title}
          </Text>
          {count != null && count > 0 && (
            <View style={[styles.countBadge, countTone === 'attention' && styles.countBadgeAttention]}>
              <Text variant="caption" style={[styles.countBadgeText, countTone === 'attention' && styles.countBadgeTextAttention]}>
                {count > 99 ? '99+' : String(count)}
              </Text>
            </View>
          )}
        </View>
        {subtitle != null && (
          <Text variant="label" weight="400" tone="muted" numberOfLines={1} grow>
            {subtitle}
          </Text>
        )}
        {scope}
      </View>
      <View style={styles.rightSlot}>{right ?? null}</View>
    </View>
  );
}

export function HeaderAction({
  icon,
  onPress,
  color,
  disabled = false,
  accessibilityLabel,
}: {
  icon: IconName;
  onPress: () => void;
  color?: string;
  /** While a mutation is pending — blocks the double tap (delete twice, etc). */
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        opacity: disabled ? 0.5 : pressed ? 0.75 : 1,
        width: 44,
        height: 44,
        borderRadius: radii.pill,
        alignItems: 'center',
        justifyContent: 'center',
        ...barGlass(colors),
      })}
    >
      <Icon name={icon} size={21} color={color ?? colors.brandStrong} />
    </Pressable>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, minHeight: 56, gap: 10 },
    titleCol: { flex: 1, minWidth: 0, justifyContent: 'center', paddingLeft: 2 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { fontSize: 22, lineHeight: 28, flexShrink: 1 },
    titleRoot: { fontSize: 30, lineHeight: 36, letterSpacing: -0.5, flexShrink: 1, paddingLeft: 4 },
    countBadge: { ...pill(c), borderRadius: radii.tag, paddingHorizontal: 9, paddingVertical: 3, minWidth: 26, alignItems: 'center' },
    countBadgeAttention: { backgroundColor: c.warningSoft },
    countBadgeText: { color: c.fg, ...ff('700', 'text') },
    countBadgeTextAttention: { color: c.warning },
    rightSlot: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  });
