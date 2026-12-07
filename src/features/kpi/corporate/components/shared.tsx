// Small presentational pieces shared by the corporate KPI list, matrix and sheets.
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { Badge, Chip, ProgressBar, Segmented, Text } from '@/ui';
import { fmt, fmtPercent, resultTone, yearOptions, type ResultTone } from '../utils';
import type { CorporatePeriod, CorporateStatus } from '../types';

const STATUS_TONE = { N: 'warning', I: 'info', D: 'success' } as const;

export function StatusBadge({ status }: { status: CorporateStatus }) {
  const { t } = useTranslation();
  return <Badge testID={`status-${status}`} label={t(`kpiCorp.status${status}` as const)} tone={STATUS_TONE[status]} />;
}

export function useToneColor() {
  const { colors: c } = useTheme();
  return (tone: ResultTone): string =>
    tone === 'good' ? c.success : tone === 'mid' ? c.warning : tone === 'bad' ? c.danger : c.fgSubtle;
}

/** «Natija %» with a thin bar. */
export function PercentBar({ percent }: { percent: number | null }) {
  const color = useToneColor();
  const tone = resultTone(percent);
  return (
    <View style={styles.pct}>
      <View style={styles.pctBar}>
        <ProgressBar value={percent == null ? 0 : percent / 100} color={color(tone)} height={6} />
      </View>
      <Text variant="label" weight="700" style={{ color: color(tone) }}>
        {fmtPercent(percent)}
      </Text>
    </View>
  );
}

/** Plan / fact / result as one compact line. */
export function PlanFact({ plan, fact, measure }: { plan: number | null; fact: number | null; measure?: string | null }) {
  const { t } = useTranslation();
  return (
    <Text variant="caption" tone="muted">
      {`${t('kpiCorp.plan')}: ${fmt(plan)} · ${t('kpiCorp.fact')}: ${fmt(fact)}${measure ? ` ${measure}` : ''}`}
    </Text>
  );
}

/** Year chips + quarter segments (the period picker of every view and of the copy sheet). */
export function PeriodPicker({
  value,
  onChange,
  include = [],
}: {
  value: CorporatePeriod;
  onChange: (p: CorporatePeriod) => void;
  include?: number[];
}) {
  const { t } = useTranslation();
  const years = yearOptions([value.year, ...include]);
  return (
    <View style={styles.period}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.years}>
        {years.map((y) => (
          <Chip
            key={y}
            testID={`year-${y}`}
            label={String(y)}
            selected={y === value.year}
            onPress={() => onChange({ ...value, year: y })}
          />
        ))}
      </ScrollView>
      <Segmented
        testID="quarter-segments"
        value={String(value.quarter) as '1' | '2' | '3' | '4'}
        onChange={(q) => onChange({ ...value, quarter: Number(q) })}
        options={(['1', '2', '3', '4'] as const).map((q) => ({ value: q, label: t(`kpiCorp.q${q}` as const) }))}
      />
    </View>
  );
}

/** A locked (read-only) field line inside a form sheet. */
export function ReadField({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.read}>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text variant="body">{value || '—'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pct: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pctBar: { flex: 1 },
  period: { gap: 8 },
  years: { gap: 6, paddingVertical: 2 },
  read: { gap: 2 },
});
