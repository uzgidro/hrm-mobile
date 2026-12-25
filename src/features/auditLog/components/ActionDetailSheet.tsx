// Everything one journal row holds, for a reader who is not a programmer: the sentence, what changed,
// then who / when / where. Codes, addresses and raw data are folded under «Technical».
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { formatTashkentDateTime } from '@/utils/tashkentTime';
import { Badge, Sheet, Text } from '@/ui';
import { maskSecrets, shortAgent } from '../utils/auditLog';
import { kindBadge, resourceName, resultKey, roleLabel, rowSentence, spotWords, type ActionRow } from '../utils/actions';
import { RowChanges } from './RowChanges';
import { RawBox, Technical } from './Technical';

type Item = [string, string | number | null | undefined];

export function Facts({ items }: { items: Item[] }) {
  return (
    <View style={styles.grid}>
      {items
        .filter(([, v]) => v != null && v !== '')
        .map(([k, v]) => (
          <View key={k} style={styles.item}>
            <Text variant="caption" tone="subtle">
              {k}
            </Text>
            <Text variant="label" numberOfLines={3}>
              {String(v)}
            </Text>
          </View>
        ))}
    </View>
  );
}

export function ActionDetailSheet({ row, onClose }: { row: ActionRow; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const status = kindBadge(row.kind, row.event, t);
  const result = resultKey(row.status_code, !!row.error);
  const resource = [resourceName(row.resource_type, t), row.resource_label ?? ''].filter(Boolean).join(' ');
  const details = row.details && Object.keys(row.details).length ? JSON.stringify(maskSecrets(row.details), null, 2) : null;

  return (
    <Sheet visible onClose={onClose} title={t('auditLog.detailTitle')}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        {status && <Badge testID="action-kind" label={status.label} tone={status.tone} />}
        <Text variant="body" weight="600" testID="action-sentence">
          {rowSentence(row, t, i18n.language)}
        </Text>
        <RowChanges row={row} />
        <Facts
          items={[
            [t('auditLog.colTime'), formatTashkentDateTime(row.happened_at || row.created_at)],
            [t('auditLog.colUser'), row.user_name],
            [t('auditLog.colRole'), row.user_role ? roleLabel(row.user_role, t) : null],
            [t('auditLog.colActorBranch'), row.branch_name],
            [t('auditLog.colPage'), row.page_title],
            [t('auditLog.colTarget'), row.target],
            [t('auditLog.colPlace'), row.place],
            [t('auditLog.colSpot'), spotWords(row.details, t)],
            [t('auditLog.colResource'), resource],
            [t('auditLog.colResult'), result ? t(result) : null],
            [t('auditLog.colSource'), row.source ? t(`auditLog.src_${row.source}`, { defaultValue: '' }) : null],
          ]}
        />
        <Technical>
          <Facts
            items={[
              [t('auditLog.colAction'), row.event],
              [t('auditLog.colPath'), row.page],
              [t('auditLog.colRecordId'), row.resource_id],
              [t('auditLog.colCode'), row.status_code],
              [t('auditLog.colSession'), row.session_id],
              [t('auditLog.colIp'), row.ip_address],
              [t('auditLog.device'), row.user_agent ? shortAgent(row.user_agent, t('auditLog.mobileApp')) : null],
            ]}
          />
          {details && <RawBox text={details} testID="action-details" />}
        </Technical>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  body: { gap: 12, paddingBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, columnGap: 16 },
  item: { flexBasis: '45%', flexGrow: 1, minWidth: 0 },
});
