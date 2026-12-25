// Bitta jurnal yozuvi to'liq (v2 `AuditDetailModal`): metod + endpoint, kim/qayerdan/qachon,
// qurilma; keyin «nima yuborildi» — o'zgarishlar «kalit: eski → yangi» matni, qolgan maydonlar
// va to'liq tana (parol/token server tomonida `***`; server o'tkazib yuborgan `api_key` kabilarni
// `describeDetails` → `maskSecrets` maskalaydi). Faqat o'qish. Ota `key` bilan mount qiladi.
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { formatTashkentDateTime } from '@/utils/tashkentTime';
import { Sheet, Text } from '@/ui';
import { describeDetails, shortAgent, type AuditLog } from '../utils/auditLog';
import { kindBadge, resultKey, roleLabel } from '../utils/actions';
import { Facts } from './ActionDetailSheet';
import { RowChanges } from './RowChanges';
import { MONO, RawBox, Technical } from './Technical';

export function AuditDetailSheet({
  row,
  actionLabel,
  resourceLabel,
  onClose,
}: {
  row: AuditLog;
  actionLabel: (a?: string | null) => string;
  resourceLabel: (r: string) => string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const d = describeDetails(row.details);
  const result = resultKey(row.status_code);

  return (
    <Sheet visible onClose={onClose} title={t('auditLog.detailTitle')}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        {!!row.sentence && (
          <Text variant="body" weight="600" testID="audit-sentence">
            {row.sentence}
          </Text>
        )}
        {!!row.sentence && <RowChanges row={{ changes: row.changes, touched: row.touched }} />}
        <Facts
          items={[
            [t('auditLog.colTime'), formatTashkentDateTime(row.created_at)],
            [t('auditLog.colUser'), row.employee_name || '—'],
            // Newer servers only: nothing is drawn for an old row.
            [t('auditLog.colRole'), row.actor_role ? roleLabel(row.actor_role, t) : null],
            [t('auditLog.colActorBranch'), row.actor_branch_name || '—'],
            [t('auditLog.colBranch'), row.organization_branch_name || '—'],
            [t('auditLog.colPage'), row.page_title],
            [t('auditLog.colAction'), kindBadge(row.kind, null, t)?.label ?? actionLabel(row.action)],
            [t('auditLog.colResource'), (row.resource_type && resourceLabel(row.resource_type)) || '—'],
            [t('auditLog.colResult'), result ? t(result) : null],
            [t('auditLog.createdRecord'), d.created],
          ]}
        />

        {d.snapshot && (
          <Text variant="label" tone="muted" testID="audit-snapshot">
            {`${t(d.snapshot.kind === 'deleted' ? 'auditLog.deletedRecord' : 'auditLog.targetRecord')}: ${
              d.snapshot.label
            }`}
          </Text>
        )}
        {/* Servers that word the row send names for the fields; the raw keys are for older ones. */}
        {!row.changes?.length && d.changes.length > 0 && (
          <View style={styles.section}>
            <Text variant="label" tone="muted" weight="700">
              {t('auditLog.changes')}
            </Text>
            {d.changes.map((x) => (
              <Text key={x.key} variant="label" testID={`audit-change-${x.key}`}>
                <Text variant="label" tone="muted">{`${x.key}: `}</Text>
                <Text variant="label" tone="danger">
                  {x.from}
                </Text>
                {' → '}
                <Text variant="label" tone="success">
                  {x.to}
                </Text>
              </Text>
            ))}
          </View>
        )}

        <Technical>
          <Text variant="label" selectable style={styles.mono} testID="audit-endpoint">
            {`${row.method ? `${row.method} ` : ''}${row.endpoint || '—'}`}
          </Text>
          <Facts
            items={[
              [t('auditLog.colRecordId'), row.resource_id],
              [t('auditLog.colCode'), row.status_code],
              [t('auditLog.colSession'), row.session_id],
              [t('auditLog.colIp'), row.ip_address || '—'],
              [t('auditLog.device'), shortAgent(row.user_agent, t('auditLog.mobileApp'))],
            ]}
          />
          {d.fields.length > 0 && (
            <View style={styles.section}>
              <Text variant="label" tone="muted" weight="700">
                {d.changes.length ? t('auditLog.otherFields') : t('auditLog.fields')}
              </Text>
              {d.fields.map((x) => (
                <Text key={x.key} variant="label" testID={`audit-field-${x.key}`}>
                  <Text variant="label" style={styles.mono}>{`${x.key}: `}</Text>
                  {x.value}
                </Text>
              ))}
            </View>
          )}
          <View style={styles.section}>
            <Text variant="label" tone="muted" weight="700">
              {t('auditLog.requestBody')}
            </Text>
            {d.raw ? (
              <RawBox text={d.raw} testID="audit-raw" />
            ) : (
              <Text variant="caption" tone="subtle">
                {t('auditLog.noBody')}
              </Text>
            )}
          </View>
        </Technical>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  body: { gap: 12, paddingBottom: 8 },
  section: { gap: 4 },
  mono: { fontFamily: MONO },
});
