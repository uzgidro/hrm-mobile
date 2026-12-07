// Verifix «Audit» of one KPI: every change with when, who, the event and the state it left
// (status, plan, fact, result, note), newest first. Rows stay after the value is deleted.
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { getApiErrorMessage } from '@/api/errors';
import { useTheme } from '@/theme/ThemeProvider';
import { Badge, EmptyState, Sheet, Skeleton, Text } from '@/ui';
import { corporateHistoryQuery } from '../api/queries';
import { fmt, fmtPercent } from '../utils';
import type { CorporateCellRef, CorporateEvent } from '../types';

const EVENT_TONE = { create: 'success', update: 'info', status: 'brand', delete: 'danger', copy: 'warning' } as const;

export function HistorySheet({
  cell,
  title,
  measure,
  onClose,
}: {
  cell: CorporateCellRef & { year: number; quarter: number };
  title: string;
  measure: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const q = useQuery(corporateHistoryQuery(cell));
  const rows = q.data ?? [];
  return (
    <Sheet visible onClose={onClose} title={t('kpiCorp.audit')} scroll>
      <Text variant="caption" tone="muted" style={styles.sub}>
        {measure ? `${title} · ${measure}` : title}
      </Text>
      {q.isLoading ? (
        <Skeleton height={120} />
      ) : q.isError ? (
        <Text variant="label" tone="danger">
          {getApiErrorMessage(q.error)}
        </Text>
      ) : rows.length === 0 ? (
        <EmptyState title={t('kpiCorp.auditEmpty')} />
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {rows.map((h) => (
            <View key={h.id} style={[styles.item, { borderBottomColor: c.border }]} testID={`audit-${h.id}`}>
              <View style={styles.head}>
                <Text variant="label" weight="700">
                  {dayjs(h.created_at).format('DD.MM.YYYY HH:mm')}
                </Text>
                <Badge label={t(`kpiCorp.event_${h.event}` as `kpiCorp.event_${CorporateEvent}`)} tone={EVENT_TONE[h.event]} />
              </View>
              <Text variant="caption" tone="muted">
                {`${t('kpiCorp.auditUser')}: ${h.user_name || '—'}`}
              </Text>
              <Text variant="caption">
                {`${t('kpiCorp.colStatus')}: ${h.status ? t(`kpiCorp.status${h.status}` as const) : '—'} · ${t('kpiCorp.plan')}: ${fmt(h.plan)} · ${t('kpiCorp.fact')}: ${fmt(h.fact)} · ${t('kpiCorp.colResult')}: ${fmtPercent(h.percent)}`}
              </Text>
              {!!h.note && (
                <Text variant="caption" tone="muted">
                  {`${t('kpiCorp.note')}: ${h.note}`}
                </Text>
              )}
            </View>
          ))}
        </ScrollView>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sub: { marginBottom: 8 },
  list: { gap: 10, paddingBottom: 8 },
  item: { gap: 3, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
});
