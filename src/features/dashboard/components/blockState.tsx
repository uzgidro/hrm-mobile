// What every home block shares: it can say it has nothing to say (then it takes no room), and
// it shows its own failure without touching the blocks around it.
import React, { createContext, useContext, useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useLargeText } from '@/store/textSizeStore';
import { Button, Card, Skeleton, Text } from '@/ui';

const NARROW = 380;

const Silence = createContext<(silent: boolean) => void>(() => {});
export const SilenceProvider = Silence.Provider;

/** `true` — take this block out of the layout; it stays mounted and may come back. */
export function useSilent(silent: boolean) {
  const report = useContext(Silence);
  useEffect(() => report(silent), [report, silent]);
}

/**
 * Where a row puts its tag: at the right end, or under the text when the row has no room for
 * both (enlarged text; a narrow phone with a `long` tag). The title must stay readable.
 */
export function useTagPlace(long = false): (tag: React.ReactNode) => { right?: React.ReactNode; below?: React.ReactNode } {
  const { width } = useWindowDimensions();
  const large = useLargeText();
  const under = large || (long && width < NARROW);
  return (tag) => (!tag ? {} : under ? { below: <View style={styles.under}>{tag}</View> } : { right: tag });
}

/** Small error of one block: what failed and a way to try again. */
export function BlockError({ title, onRetry, small = false }: { title: string; onRetry: () => void; small?: boolean }) {
  const { t } = useTranslation();
  // Half of a row has no room for a button beside the words: the whole card is the button.
  if (small) {
    return (
      <Card testID="block-error" onPress={onRetry} accessibilityLabel={`${title}: ${t('common.retry')}`} style={styles.small}>
        <Text variant="label" weight="600" numberOfLines={2}>
          {title}
        </Text>
        <Text variant="label" tone="muted">
          {t('dashboard.faces.loadFailed')}
        </Text>
        <Text variant="label" weight="600" tone="brand">
          {t('common.retry')}
        </Text>
      </Card>
    );
  }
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
  small: { flex: 1, minHeight: 158, gap: 8 },
  under: { alignSelf: 'flex-start', marginTop: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  rows: { gap: 14 },
  lines: { flex: 1, gap: 8 },
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 140 },
});
