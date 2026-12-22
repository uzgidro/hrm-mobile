// What every home block shares: it can say it has nothing to say (then it takes no room), and
// it shows its own failure without touching the blocks around it.
import React, { createContext, useContext, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, Skeleton, Text } from '@/ui';

const Silence = createContext<(silent: boolean) => void>(() => {});
export const SilenceProvider = Silence.Provider;

/** `true` — take this block out of the layout; it stays mounted and may come back. */
export function useSilent(silent: boolean) {
  const report = useContext(Silence);
  useEffect(() => report(silent), [report, silent]);
}

/** Small error of one block: what failed and a way to try again. */
export function BlockError({ title, onRetry }: { title: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <Card title={title} testID="block-error">
      <View style={styles.row}>
        <Text variant="label" tone="muted" style={styles.text}>
          {t('dashboard.faces.loadFailed')}
        </Text>
        <Button label={t('common.retry')} variant="soft" onPress={onRetry} />
      </View>
    </Card>
  );
}

/** Rows of a list block before its data comes. */
export function RowsSkeleton({ title, rows = 3 }: { title: string; rows?: number }) {
  return (
    <Card title={title} testID="block-loading">
      <View style={styles.rows}>
        {Array.from({ length: rows }, (_, i) => (
          <View key={i} style={styles.row}>
            <Skeleton width={42} height={42} radius={21} />
            <View style={styles.lines}>
              <Skeleton width="70%" height={14} />
              <Skeleton width="45%" height={12} />
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  rows: { gap: 14 },
  lines: { flex: 1, gap: 8 },
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 140 },
});
