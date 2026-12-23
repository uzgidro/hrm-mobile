// The New Year wish on the home page, 25 December to 5 January. Closed once, it stays closed
// until the next New Year.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, IconButton, Text } from '@/ui';
import { DressedTree } from '@/ui/winter/DressedTree';
import { useWinter } from '@/lib/useWinter';
import { usePrefsStore } from '@/store/prefsStore';
import { daysToNewYear, newYearToWish } from '@/utils/winter';

export function NewYearCard() {
  const { t } = useTranslation();
  const winter = useWinter();
  const closed = usePrefsStore((s) => s.newYearClosed);
  const close = usePrefsStore((s) => s.closeNewYear);
  const now = new Date();
  const year = newYearToWish(now);
  const left = daysToNewYear(now);
  if (!winter || year === null || closed === year) return null;
  return (
    <Card style={styles.card} testID="new-year-card">
      <View style={styles.row}>
        <DressedTree height={92} />
        <View style={styles.text}>
          <Text variant="heading">{t(left > 0 ? 'common.newYearSoon' : 'common.newYearTitle', { year })}</Text>
          <Text variant="caption" tone="muted">
            {left > 0 ? t('common.newYearLeft', { count: left }) : t('common.newYearText')}
          </Text>
        </View>
        <IconButton icon="close" accessibilityLabel={t('common.newYearClose')} onPress={() => close(year)} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { flex: 1, gap: 2 },
});
