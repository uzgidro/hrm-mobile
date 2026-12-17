// Management dashboard («Rahbariyat dashboardi»): the whole sanatorium on one scrolling screen. Today, what needs
// attention, the period with its comparison, then charts and lists. Read only. It exists only when the server
// sends `sanatorium_management` in /auth/me: without the flag nothing is drawn and no request is made.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { SANATORIUM_MANAGEMENT_EXPORT } from '@/api/urls';
import { useAuthStore } from '@/store/authStore';
import { ListRow, PageHeader, Screen, SectionHeader } from '@/ui';
import { managementQuery } from '../../api/management';
import { Denied, QueryBlock } from '../../components/common';
import { DateField, ErrorLine } from '../../components/forms';
import { AnalyticsCharts, AnalyticsRest } from '../../components/sections2/AnalyticsBody';
import { AttentionBlock, DebtorsCard, GuestsCard, LowRatingsCard, NowBlock, PeriodTiles, RoomsCard, TimeCharts } from '../../components/sections2/ManagementParts';
import { ChipWrap, DownloadButton } from '../../components/sections2/kit';
import { canSeeManagement } from '../../utils/management';
import { fmtDateTime, todayIso } from '../../utils/sanatorium';
import { ANALYTICS_PRESETS, presetRange, rangeTooLong } from '../../utils/sections2';

type Mode = number | 'custom';

export function ManagementView({ home = false }: { home?: boolean }) {
  const { t } = useTranslation();
  const allowed = canSeeManagement(useAuthStore((s) => s.user));
  const [mode, setMode] = useState<Mode>(30);
  const [{ from, to }, setRange] = useState(() => presetRange(30, todayIso()));
  const tooLong = rangeTooLong(from, to);
  const valid = to >= from && !tooLong;
  // Never ask an older server for a route it does not have.
  const q = useQuery({ ...managementQuery(from, to, allowed && valid), placeholderData: keepPreviousData });
  if (!allowed) return <Denied />;
  const pick = (m: Mode) => {
    setMode(m);
    if (m !== 'custom') setRange(presetRange(m, todayIso()));
  };
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()} testID="san-management-screen">
      <PageHeader title={t('sanMgmt.title')} subtitle={q.data ? t('sanMgmt.updated', { time: fmtDateTime(q.data.at) }) : undefined} />
      <View style={styles.stack}>
        {home && <ListRow pressable chevron testID="mgmt-desk-link" title={t('sanMgmt.deskLink')} onPress={() => router.push('/sanatorium-desk' as never)} />}
        <QueryBlock query={q} rows={4}>
          {(m) => (
            <>
              <SectionHeader title={t('sanMgmt.now.title')} />
              <NowBlock now={m.now} />
              <AttentionBlock rows={m.attention} />
              <SectionHeader title={t('sanMgmt.period.title')} />
              <ChipWrap
                testID="mgmt-presets"
                options={[...ANALYTICS_PRESETS.map((n) => ({ value: n as Mode, label: t('sanatorium.s2.lastDays', { n }) })), { value: 'custom' as Mode, label: t('sanCatalog.an.custom') }]}
                isOn={(v) => v === mode}
                onToggle={pick}
              />
              {mode === 'custom' && (
                <>
                  <DateField label={t('sanatorium.dateFrom')} value={from} onChange={(v) => setRange((r) => ({ ...r, from: v }))} testID="mgmt-from" />
                  <DateField label={t('sanatorium.dateTo')} value={to} onChange={(v) => setRange((r) => ({ ...r, to: v }))} testID="mgmt-to" />
                </>
              )}
              {to < from && <ErrorLine message={t('sanatorium.errors.invalid_period')} testID="mgmt-period-error" />}
              {tooLong && <ErrorLine message={t('sanCatalog.an.tooLong')} testID="mgmt-too-long" />}
              <DownloadButton testID="mgmt-export" label={t('sanatorium.s2.exportExcel')} format="xlsx" disabled={!valid} url={SANATORIUM_MANAGEMENT_EXPORT} params={{ from, to }} filename={`sihatgoh_dashboard_${from}_${to}.xlsx`} />
              <PeriodTiles m={m} />
              <AnalyticsCharts a={m.period} />
              <TimeCharts m={m} />
              <GuestsCard g={m.guests} />
              <RoomsCard rooms={m.rooms} />
              <AnalyticsRest a={m.period} />
              <DebtorsCard rows={m.debtors} />
              {m.period.feedback != null && <LowRatingsCard rows={m.low_ratings} />}
            </>
          )}
        </QueryBlock>
      </View>
    </Screen>
  );
}

export default function ManagementScreen() {
  return <ManagementView />;
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
