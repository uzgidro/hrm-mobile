import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Text } from '@/ui';

/** Says the form was pre-filled and offers to empty those fields again. */
export function PrefillHint({ text, onClear }: { text: string; onClear: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.row} testID="prefill-hint">
      <Text variant="caption" tone="muted" style={styles.text}>
        {text}
      </Text>
      <Button label={t('components.prefillClear')} variant="link" onPress={onClear} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  text: { flex: 1 },
});
