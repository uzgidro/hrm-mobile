// What a row changed («field: old → new») and why it failed, under its sentence.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from '@/ui';
import { valueText } from '../utils/auditLog';
import type { ActionRow, RowChange } from '../utils/actions';

const shown = (v: unknown) => (v == null || v === '' ? '—' : valueText(v));

type Told = Pick<ActionRow, 'changes' | 'touched' | 'note' | 'error'>;

function Lines({ changes, testID }: { changes: RowChange[]; testID: string }) {
  return (
    <>
      {changes.map((x, i) => (
        <Text key={`${x.field}-${i}`} variant="label" testID={testID}>
          <Text variant="label" tone="muted">{x.label ? `${x.label}: ` : ''}</Text>
          {`${shown(x.old)} → ${shown(x.new)}`}
        </Text>
      ))}
    </>
  );
}

export function RowChanges({ row }: { row: Told }) {
  const { t } = useTranslation();
  const changes = row.changes ?? [];
  const touched = row.touched ?? [];
  if (!changes.length && !touched.length && !row.error && !row.note) return null;
  return (
    <View style={styles.wrap}>
      {!!row.note && (
        <Text variant="label" tone="muted" testID="row-note">
          {row.note}
        </Text>
      )}
      <Lines changes={changes} testID="row-change" />
      {touched.length > 0 && (
        <View style={styles.touched}>
          <Text variant="label" tone="muted" weight="700">
            {t('auditLog.alsoChanged')}
          </Text>
          {touched.map((it, i) => (
            <View key={i} style={styles.wrap} testID="row-touched">
              <Text variant="label">{it.title}</Text>
              <Lines changes={it.changes ?? []} testID="row-touched-change" />
            </View>
          ))}
        </View>
      )}
      {!!row.error && (
        <Text variant="label" tone="danger" testID="row-error">
          {`${t('auditLog.failed')}: ${row.error}`}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: 2 }, touched: { gap: 6, marginTop: 6 } });
