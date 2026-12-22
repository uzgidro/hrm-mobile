import { View, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { Badge, Card, ListRow, ProgressBar, Text, toneColors } from '@/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { ColumnChart } from '@/features/sanatorium/components/sections2/Charts';
import type { MyDashboard, MyTaskRow } from './types';
import { bandTone, fmtNum, fmtPct, latestResult, monthLong, trendColumns } from './utils';

const openEntry = (id: number) => router.push({ pathname: '/kpi-entry', params: { id: String(id) } });

export const statusKey = (s: string) => `kpi.entryStatus_${s === 'D' || s === 'I' ? s : 'N'}`;

/** Personal view: own results, KPIs and tasks (web KpiDashboardMe). */
export function MeView({ data }: { data: MyDashboard }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const last = latestResult(data.trend);
  const cmp = data.comparison?.department_avg_percent != null ? data.comparison : null;
  const trend = trendColumns(data.trend, (p) => p.percent);
  const gMax = Math.max(1, ...data.groups.flatMap((g) => [g.points_fact, g.points_plan]));

  const tasks = (title: string, list: MyDashboard['tasks_to_do'], empty: string) => (
    <Card title={`${title} (${list.total})`}>
      {list.items.length === 0 ? (
        <Text variant="caption" tone="muted">{empty}</Text>
      ) : (
        list.items.map((r: MyTaskRow) => (
          <ListRow
            key={r.task_id}
            title={r.title}
            titleLines={2}
            subtitle={[r.indicator_name, r.deadline ? dayjs(r.deadline).format('DD.MM.YYYY') : null].filter(Boolean).join(' · ')}
            onPress={() => openEntry(r.entry_id)}
            chevron
            below={
              <>
                {r.status !== 'draft' && (
                  <Badge
                    tone={r.status === 'rejected' ? 'danger' : 'info'}
                    label={t(r.status === 'rejected' ? 'kpi.taskStateRejected' : 'kpi.taskStateSubmitted')}
                  />
                )}
                {!!r.review_note && <Text variant="caption" tone="danger">{r.review_note}</Text>}
              </>
            }
          />
        ))
      )}
    </Card>
  );

  return (
    <View style={styles.stack}>
      <Card title={t('kpi.dashLatest')}>
        {!last ? (
          <Text variant="caption" tone="muted">{t('kpi.dashNoResult')}</Text>
        ) : (
          <View style={styles.block}>
            <Text variant="caption" tone="muted">{monthLong(last.month)}</Text>
            <Text variant="display" style={{ color: toneColors(c, bandTone(last.percent)).fg }}>{fmtPct(last.percent)}</Text>
            {!!last.status && <Badge tone={last.status === 'D' ? 'success' : 'info'} label={t(statusKey(last.status))} />}
            {last.change != null && (
              <Text variant="caption" tone="muted">
                {t('kpi.dashVsPrev', { value: `${last.change > 0 ? '+' : ''}${fmtNum(last.change)}` })}
              </Text>
            )}
            <Text variant="label">
              {t('kpi.dashPoints')}: {fmtNum(last.points_fact)} / {fmtNum(last.points_plan)}
            </Text>
            <Text variant="label">
              {t('kpi.dashKpisDone')}: {last.kpis_done} / {last.kpis}
            </Text>
            {last.status !== 'D' && <Text variant="caption" tone="subtle">{t('kpi.dashNotFinal')}</Text>}
          </View>
        )}
        {cmp && (
          <View style={styles.block}>
            <Text variant="label" tone="muted">{t('kpi.dashVsDepartment')}</Text>
            <Text variant="caption">{t('kpi.dashMe')}: {fmtPct(cmp.my_percent)}</Text>
            <ProgressBar value={(cmp.my_percent ?? 0) / 100} />
            <Text variant="caption">{t('kpi.dashDeptAvg')}: {fmtPct(cmp.department_avg_percent)}</Text>
            <ProgressBar value={(cmp.department_avg_percent ?? 0) / 100} color={c.chart6} />
          </View>
        )}
      </Card>

      {trend.values.length > 0 && (
        <Card title={t('kpi.dashMyTrend')}>
          <ColumnChart title={t('kpi.dashMyTrend')} values={trend.values} labels={trend.labels} unit="%" testID="me-trend" />
        </Card>
      )}

      {data.groups.length > 0 && (
        <Card title={t('kpi.dashGroups')}>
          {data.groups.map((g) => (
            <View key={g.group_name ?? 'none'} style={styles.block}>
              <Text variant="label">{g.group_name || t('kpi.dashNoGroup')}</Text>
              <Text variant="caption" tone="muted">
                {t('kpi.fact')} {fmtNum(g.points_fact)} · {t('kpi.plan')} {fmtNum(g.points_plan)} · {t('kpi.dashKpisDone')} {g.kpis_done}/{g.kpis}
              </Text>
              <ProgressBar value={g.points_fact / gMax} />
              <ProgressBar value={g.points_plan / gMax} color={c.chart6} height={4} />
            </View>
          ))}
        </Card>
      )}

      <Card title={t('kpi.dashCurrent')}>
        {data.current_kpis.length === 0 ? (
          <Text variant="caption" tone="muted">{t('kpi.emptyPeriod')}</Text>
        ) : (
          data.current_kpis.map((k) => (
            <ListRow
              key={k.entry_id}
              title={k.indicator_name}
              titleLines={2}
              subtitle={`${t('kpi.plan')} ${fmtNum(k.plan)} · ${t('kpi.fact')} ${fmtNum(k.fact)} · ${t(statusKey(k.status))}`}
              right={<Badge tone={bandTone(k.live_percent)} label={fmtPct(k.live_percent)} />}
              onPress={() => openEntry(k.entry_id)}
            />
          ))
        )}
      </Card>

      {tasks(t('kpi.dashToDo'), data.tasks_to_do, t('kpi.dashToDoEmpty'))}
      {tasks(t('kpi.dashInReview'), data.tasks_in_review, t('kpi.dashInReviewEmpty'))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  block: { gap: 6, marginBottom: 10 },
});
