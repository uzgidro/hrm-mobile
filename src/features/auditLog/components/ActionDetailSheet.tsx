// Everything one journal row holds: the sentence, then who / where / from what, then the raw details.
import React from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { formatTashkentDateTime } from '@/utils/tashkentTime';
import { Badge, Sheet, Text } from '@/ui';
import { maskSecrets, shortAgent } from '../utils/auditLog';
import { actionSentence, actionTone, resourceName, roleLabel, type ActionRow } from '../utils/actions';

export function ActionDetailSheet({ row, onClose }: { row: ActionRow; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const box = { backgroundColor: c.surface2, borderColor: c.border };
  const resource = [
    resourceName(row.resource_type, t),
    row.resource_id != null && row.resource_id !== '' ? `#${row.resource_id}` : '',
    row.resource_label ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  const items = (
    [
      [t('auditLog.colTime'), formatTashkentDateTime(row.happened_at || row.created_at)],
      [t('auditLog.colUser'), row.user_name],
      [t('auditLog.colRole'), row.user_role ? roleLabel(row.user_role, t) : null],
      [t('auditLog.colActorBranch'), row.branch_name],
      [t('auditLog.colPage'), [row.page_title, row.page].filter(Boolean).join(' · ')],
      [t('auditLog.colTarget'), row.target],
      [t('auditLog.colPlace'), row.place],
      [t('auditLog.colResource'), resource],
      [t('auditLog.colResult'), row.status_code],
      [t('auditLog.colSession'), row.session_id],
      [t('auditLog.colSource'), row.source ? t(`auditLog.src_${row.source}`, { defaultValue: row.source }) : null],
      [t('auditLog.colIp'), row.ip_address],
      [t('auditLog.device'), row.user_agent ? shortAgent(row.user_agent, t('auditLog.mobileApp')) : null],
    ] as [string, string | number | null | undefined][]
  ).filter(([, v]) => v != null && v !== '');
  const details = row.details && Object.keys(row.details).length ? JSON.stringify(maskSecrets(row.details), null, 2) : null;

  return (
    <Sheet visible onClose={onClose} title={t('auditLog.detailTitle')}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        <Badge label={row.event} tone={actionTone(row.event)} />
        <Text variant="body" weight="600" testID="action-sentence">
          {actionSentence(row, t)}
        </Text>
        <View style={styles.grid}>
          {items.map(([k, v]) => (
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
        {details && (
          <ScrollView style={[styles.code, box]} nestedScrollEnabled>
            <Text variant="caption" tone="muted" selectable style={styles.mono} testID="action-details">
              {details}
            </Text>
          </ScrollView>
        )}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  body: { gap: 12, paddingBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, columnGap: 16 },
  item: { flexBasis: '45%', flexGrow: 1, minWidth: 0 },
  code: { maxHeight: 240, borderRadius: radii.sm, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  mono: { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) },
});
