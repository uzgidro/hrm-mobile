// "◀ Avgust 2026 ▶" month stepper shared by the timesheet/duty/calendar
// screens.
//
// The month itself stays in the caller's useState; this only renders and steps.
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/ui/scaled';
import type { Dayjs } from 'dayjs';
import i18n from '@/i18n';
import { trackFilter } from '@/services/actionLog/events';
import { useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { monthName } from '@/i18n/dates';
import { IconButton } from '@/ui/IconButton';

export function MonthNavigator({
  month,
  onChange,
}: {
  month: Dayjs;
  onChange: (next: Dayjs) => void;
}) {
  const prev = month.subtract(1, 'month');
  const next = month.add(1, 'month');
  const label = (m: Dayjs) => `${monthName(m.month())} ${m.year()}`;
  const styles = useThemedStyles(makeStyles);
  const step = (to: Dayjs) => {
    const word = i18n.t('auditLog.month');
    trackFilter(word, { [word]: [label(month), label(to)] });
    onChange(to);
  };

  return (
    <View style={styles.monthNav}>
      <IconButton icon="chevronLeft" accessibilityLabel={label(prev)} onPress={() => step(prev)} />
      <Text style={styles.monthTitle}>{label(month)}</Text>
      <IconButton icon="chevronRight" accessibilityLabel={label(next)} onPress={() => step(next)} />
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    monthNav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    monthTitle: { fontSize: 20, lineHeight: 26, ...ff('900'), color: c.text },
  });
