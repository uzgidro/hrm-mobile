import { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { Badge, Button, Card, Chip, Donut, ListRow, ProgressBar, StatTile, Text } from '@/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { useBreakpoint } from '@/utils/responsive';
import { ColumnChart } from '@/features/sanatorium/components/sections2/Charts';
import type { ManagerDashboard, RankedSheet } from './types';
import { bandTone, canOpenCard, fmtNum, fmtPct, monthLong, trendColumns } from './utils';

const DEPT_PREVIEW = 10;

const openEntry = (id: number) => router.push({ pathname: '/kpi-entry', params: { id: String(id) } });

/** Team view: the numbers for people who oversee others' KPIs (web KpiDashboardManager). */
export function ManagerView({
  data, departmentId, onDepartment,
}: { data: ManagerDashboard; departmentId: number | null; onDepartment: (id: number | null) => void }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const { isTablet } = useBreakpoint();
  const [allDepts, setAllDepts] = useState(false);

  const cur = data.trend.find((p) => p.month === data.month);
  const hasSheets = (cur?.sheets ?? 0) > 0;
  const trend = trendColumns(data.trend, (p) => (p.sheets > 0 ? p.avg_percent : null));
  const openCard = canOpenCard(data.scope)
    ? (id: number) => router.push({ pathname: '/kpi', params: { employeeId: String(id), period: data.month } })
    : undefined;

  const scope = data.scope.kind === 'manager'
    ? data.scope.branch_ids == null
      ? t('kpi.dashAllBranches')
      : t('kpi.dashBranches', { count: data.scope.branch_ids.length })
    : [
        data.scope.includes_subordinates ? t('kpi.dashSubordinates') : null,
        data.scope.includes_stakeholder ? t('kpi.dashStakeholder') : null,
      ].filter(Boolean).join(' · ');

  const bands = [
    { key: 'low', label: t('kpi.dashBandLow'), value: data.distribution.below_50, color: c.dangerMark },
    { key: 'mid', label: t('kpi.dashBandMid'), value: data.distribution.from_50_to_75, color: c.warningMark },
    { key: 'high', label: t('kpi.dashBandHigh'), value: data.distribution.from_75, color: c.successMark },
    { key: 'none', label: t('kpi.dashBandNone'), value: data.distribution.no_result, color: c.chart6 },
  ];

  const depts = allDepts ? data.departments : data.departments.slice(0, DEPT_PREVIEW);
  const tile = [styles.tile, isTablet && styles.tileWide];

  const ranked = (title: string, list: RankedSheet[]) =>
    list.length > 0 && (
      <View>
        <Text variant="label" tone="muted">{title}</Text>
        {list.map((r) => (
          <ListRow
            key={r.employee_id}
            title={r.employee_name}
            subtitle={r.department_name ?? t('kpi.dashNoDepartment')}
            right={<Badge tone={bandTone(r.percent)} label={fmtPct(r.percent)} />}
            onPress={openCard ? () => openCard(r.employee_id) : undefined}
          />
        ))}
      </View>
    );

  return (
    <View style={styles.stack}>
      <Text variant="label" tone="muted">{scope}</Text>
      {departmentId != null && (
        <Chip
          selected
          label={t('kpi.dashResetDepartment', {
            name: data.departments.find((d) => d.department_id === departmentId)?.department_name ?? '',
          })}
          onPress={() => onDepartment(null)}
        />
      )}

      <View style={styles.tiles}>
        <StatTile style={tile} tint="violet" icon="doc" labelLines={2} label={t('kpi.dashSheets')} value={cur?.sheets ?? 0} />
        <StatTile style={tile} tint="green" icon="chart" labelLines={2} label={t('kpi.dashAvg')} value={hasSheets ? fmtPct(cur?.avg_percent) : '—'} />
        <StatTile style={tile} tint="drop" icon="checkDouble" labelLines={2} label={t('kpi.dashDoneShare')} value={hasSheets ? fmtPct(cur?.done_share) : '—'} />
        <StatTile style={tile} tint="cyan" icon="target" labelLines={2} label={t('kpi.dashKpisDone')} value={cur && cur.kpis > 0 ? `${cur.kpis_done}/${cur.kpis}` : '—'} />
        <StatTile style={tile} tint="amber" icon="edit" labelLines={2} subLines={2} label={t('kpi.dashMissing')} value={data.missing_facts.total} sub={t('kpi.dashEmployees', { count: data.missing_facts.employees_total })} />
        <StatTile style={tile} tint="orange" icon="clock" labelLines={2} label={t('kpi.dashAwaiting')} value={data.pending_tasks.total} />
      </View>

      {trend.values.length > 0 && (
        <Card title={t('kpi.dashTrend')}>
          <ColumnChart title={t('kpi.dashTrend')} values={trend.values} labels={trend.labels} unit="%" testID="team-trend" />
        </Card>
      )}

      {data.distribution.total > 0 && (
        <Card title={t('kpi.dashDistribution')}>
          <View style={styles.distRow}>
            <Donut
              segments={bands.map((b) => ({ key: b.key, value: b.value, color: b.color }))}
              accessibilityLabel={bands.map((b) => `${b.label}: ${b.value}`).join(', ')}
              center={<Text variant="number">{data.distribution.total}</Text>}
            />
            <View style={styles.legend}>
              {bands.map((b) => (
                <View key={b.key} style={styles.legendRow}>
                  <View style={[styles.dot, { backgroundColor: b.color }]} />
                  <Text variant="caption">{b.label}: {b.value}</Text>
                </View>
              ))}
            </View>
          </View>
        </Card>
      )}

      {data.departments.length > 0 && (
        <Card title={t('kpi.dashDepartments')}>
          {depts.map((d) => (
            <ListRow
              key={d.department_id ?? 'none'}
              title={d.department_name || t('kpi.dashNoDepartment')}
              titleLines={2}
              subtitle={`${t('kpi.dashEmployees', { count: d.employees })} · ${t('kpi.dashKpisDone')} ${d.kpis_done}/${d.kpis}`}
              right={<Badge tone={bandTone(d.avg_percent)} label={fmtPct(d.avg_percent)} />}
              below={<ProgressBar value={(d.avg_percent ?? 0) / 100} />}
              onPress={d.department_id != null ? () => onDepartment(departmentId === d.department_id ? null : d.department_id) : undefined}
            />
          ))}
          {data.departments.length > DEPT_PREVIEW && (
            <Button
              variant="link"
              label={allDepts ? t('kpi.dashLess') : t('kpi.dashShowAll', { count: data.departments.length })}
              onPress={() => setAllDepts((v) => !v)}
            />
          )}
        </Card>
      )}

      <Card title={t('kpi.dashMissingTitle')}>
        {data.missing_facts.top_employees.length === 0 ? (
          <Text variant="caption" tone="muted">{t('kpi.dashMissingEmpty')}</Text>
        ) : (
          data.missing_facts.top_employees.map((e) => (
            <ListRow
              key={e.employee_id}
              title={e.employee_name}
              subtitle={e.department_name ?? t('kpi.dashNoDepartment')}
              right={<Badge tone="warning" label={t('kpi.dashMissingCount', { count: e.missing })} />}
              onPress={openCard ? () => openCard(e.employee_id) : undefined}
            />
          ))
        )}
      </Card>

      <Card title={t('kpi.dashInbox')}>
        {data.pending_tasks.items.length === 0 ? (
          <Text variant="caption" tone="muted">{t('kpi.dashInboxEmpty')}</Text>
        ) : (
          data.pending_tasks.items.map((p) => (
            <ListRow
              key={p.task_id}
              testID={`pending-${p.task_id}`}
              title={p.title}
              titleLines={2}
              subtitle={`${p.employee_name} · ${p.indicator_name}`}
              below={<Text variant="caption" tone="muted">{dayjs(p.submitted_at).format('DD.MM.YYYY')}</Text>}
              onPress={() => openEntry(p.entry_id)}
              chevron
            />
          ))
        )}
      </Card>

      {(data.top_bottom.top.length > 0 || data.top_bottom.bottom.length > 0) && (
        <Card title={t('kpi.dashRank')}>
          {ranked(t('kpi.dashTop'), data.top_bottom.top)}
          {ranked(t('kpi.dashBottom'), data.top_bottom.bottom)}
        </Card>
      )}

      {data.corporate && (
        <Card
          title={`${t('kpiCorp.title')} ${data.corporate.label}`}
          action={{ label: t('kpi.dashOpen'), onPress: () => router.push('/kpi-corporate') }}
        >
          {data.corporate.indicators.map((i) => (
            <ListRow
              key={i.indicator_id}
              title={i.name}
              titleLines={2}
              subtitle={`${t('kpi.plan')} ${fmtNum(i.plan)} · ${t('kpi.fact')} ${fmtNum(i.fact)} · ${t('kpi.dashBranchesDone')} ${i.branches_done}/${i.branches_total}`}
              right={<Badge tone={bandTone(i.percent)} label={fmtPct(i.percent)} />}
            />
          ))}
        </Card>
      )}
      {!hasSheets && data.distribution.total === 0 && (
        <Text variant="caption" tone="muted">{t('kpi.dashNoSheets', { month: monthLong(data.month) })}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexBasis: '45%', flexGrow: 1 },
  tileWide: { flexBasis: '30%' },
  distRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 },
  legend: { flex: 1, minWidth: 140, gap: 6 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
