// Analytics (registrar): key numbers, occupancy / flow / request / doctor charts, early leaves,
// revenue, procedures, feedback and waitlist, plus the Excel export (periods up to a year).
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { SANATORIUM_ANALYTICS_EXPORT } from '@/api/urls';
import { analyticsQuery } from '../../api/sections2';
import { QueryBlock } from '../../components/common';
import { WeekSummary } from '../../components/WeekSummary';
import { DateField, ErrorLine } from '../../components/forms';
import { AnalyticsBody } from '../../components/sections2/AnalyticsBody';
import { ChipWrap, DownloadButton, SectionScreen } from '../../components/sections2/kit';
import { ANALYTICS_PRESETS, presetRange, rangeTooLong } from '../../utils/sections2';
import { todayIso } from '../../utils/sanatorium';

type Mode = number | 'custom';

export default function AnalyticsScreen() {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>(30);
  const [{ from, to }, setRange] = useState(() => presetRange(30, todayIso()));
  const tooLong = rangeTooLong(from, to);
  const valid = to >= from && !tooLong;
  const q = useQuery(analyticsQuery(from, to, valid));
  const pick = (m: Mode) => {
    setMode(m);
    if (m !== 'custom') setRange(presetRange(m, todayIso()));
  };
  return (
    <SectionScreen title={t('sanatorium.s2.analytics')} feature="analytics" roles={['registrar']} testID="san-analytics-screen" refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <WeekSummary />
      <ChipWrap
        testID="an-presets"
        options={[...ANALYTICS_PRESETS.map((n) => ({ value: n as Mode, label: t('sanatorium.s2.lastDays', { n }) })), { value: 'custom' as Mode, label: t('sanCatalog.an.custom') }]}
        isOn={(v) => v === mode}
        onToggle={pick}
      />
      {mode === 'custom' && (
        <>
          <DateField label={t('sanatorium.dateFrom')} value={from} onChange={(v) => setRange((r) => ({ ...r, from: v }))} testID="an-from" />
          <DateField label={t('sanatorium.dateTo')} value={to} onChange={(v) => setRange((r) => ({ ...r, to: v }))} testID="an-to" />
        </>
      )}
      {to < from && <ErrorLine message={t('sanatorium.errors.invalid_period')} testID="an-period-error" />}
      {tooLong && <ErrorLine message={t('sanCatalog.an.tooLong')} testID="an-too-long" />}
      <DownloadButton testID="an-export" label={t('sanatorium.s2.exportExcel')} format="xlsx" disabled={!valid} url={SANATORIUM_ANALYTICS_EXPORT} params={{ from, to }} filename={`sanatoriy_analitika_${from}_${to}.xlsx`} />
      {valid && <QueryBlock query={q}>{(a) => <AnalyticsBody a={a} />}</QueryBlock>}
    </SectionScreen>
  );
}
