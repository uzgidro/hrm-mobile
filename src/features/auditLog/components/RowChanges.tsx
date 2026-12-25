// What a row changed («field: old → new») and why it failed, under its sentence.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from '@/ui';
import { valueText } from '../utils/auditLog';
import type { ActionRow } from '../utils/actions';

const shown = (v: unknown) => (v == null || v === '' ? '—' : valueText(v));

export function RowChanges({ row }: { row: ActionRow }) {
  const { t } = useTranslation();
  const changes = row.changes ?? [];
  if (!changes.length && !row.error && !row.note) return null;
  return (
    <View style={styles.wrap}>
      {!!row.note && (
        <Text variant="label" tone="muted" testID="row-note">
          {row.note}
        </Text>
      )}
      {changes.map((x, i) => (
        <Text key={`${x.field}-${i}`} variant="label" testID="row-change">
          <Text variant="label" tone="muted">{x.label ? `${x.label}: ` : ''}</Text>
          {`${shown(x.old)} → ${shown(x.new)}`}
        </Text>
      ))}
      {!!row.error && (
        <Text variant="label" tone="danger" testID="row-error">
          {`${t('auditLog.failed')}: ${row.error}`}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: 2 } });
