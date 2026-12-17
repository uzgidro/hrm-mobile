// Blocks of the management dashboard. Each takes its slice of the `management` response and draws it
// with the same chart kit as the analytics page.
import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import dayjs from 'dayjs';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { Badge, Card, ListRow, StatTile, Text } from '@/ui';
import type { Management, MgmtGuests, MgmtNow, MgmtRoomSplit } from '../../api/management';
import { attentionRoute, changeText, daysOf, knownAttention, nothingToCompare, monthLabel, percentOf, splitRows, sumMoney, toMillions } from '../../utils/management';
import { bucketSeries } from '../../utils/sections2';
import { buildingName, fmtDate, fmtMoney as fmtFull } from '../../utils/sanatorium';
import { fmtMoney } from '../../utils/weekly';
import { ColumnChart, GroupedColumns } from './Charts';
import { HBar } from './kit';

const dm = (d: string) => dayjs(d).format('DD.MM');
const TYPES = ['treatment', 'hotel', 'rest', 'contract'];
const SEX = ['m', 'f', 'unknown'];

/** Two tiles per row; one per row on a narrow phone so the numbers are not cut. */
function useTileStyle() {
  const narrow = useWindowDimensions().width < 360;
  return [styles.tile, narrow && styles.full];
}

export function NowBlock({ now }: { now: MgmtNow }) {
  const { t } = useTranslation();
  const tile = useTileStyle();
  const mln = t('sanDay.week.mln');
  const types = splitRows(now.in_house_by_type, TYPES);
  // `expected` is who has not come (or left) yet, not the total of the day.
  const expected = (n: number) => (n ? t('sanMgmt.now.moreExpected', { n }) : t('sanMgmt.now.noneExpected'));
  return (
    <View style={styles.stack} testID="mgmt-now">
      <View style={styles.tiles}>
        <StatTile label={t('sanMgmt.now.beds')} value={`${now.beds_taken} / ${now.beds_total}`} sub={t('sanMgmt.now.bedsSub', { percent: Math.round(now.occupancy_percent), free: now.beds_free })} icon="building" tint="cyan" progress={now.occupancy_percent / 100} labelLines={2} style={tile} testID="mgmt-beds" />
        <StatTile label={t('sanMgmt.now.inHouse')} value={now.in_house} icon="users" tint="green" labelLines={2} style={tile} testID="mgmt-in-house" />
        <StatTile label={t('sanMgmt.now.arrivals')} value={now.arrivals.done} sub={expected(now.arrivals.expected)} icon="arrowDown" tint="drop" labelLines={2} style={tile} testID="mgmt-arrivals" />
        <StatTile label={t('sanMgmt.now.departures')} value={now.departures.done} sub={expected(now.departures.expected)} icon="arrowUp" tint="amber" labelLines={2} style={tile} testID="mgmt-departures" />
        <StatTile label={t('sanMgmt.now.leavingTomorrow')} value={now.leaving_tomorrow} icon="clock" tint="amber" labelLines={2} style={tile} testID="mgmt-tomorrow" />
        <StatTile label={t('sanMgmt.now.visits')} value={`${now.visits.done} / ${now.visits.total}`} icon="user" tint="violet" labelLines={2} style={tile} testID="mgmt-visits" />
        <StatTile label={t('sanMgmt.now.treatments')} value={`${now.treatments.done} / ${now.treatments.active}`} icon="checklist" tint="drop" labelLines={2} style={tile} testID="mgmt-treatments" />
        <StatTile label={t('sanMgmt.now.meals')} value={now.meals} icon="gift" tint="pink" labelLines={2} style={tile} testID="mgmt-meals" />
        <StatTile label={t('sanMgmt.now.collected')} value={fmtMoney(now.collected, mln)} icon="wallet" tint="green" labelLines={2} style={tile} testID="mgmt-collected" />
        <StatTile label={t('sanMgmt.now.debt')} value={fmtMoney(now.debt, mln)} sub={Number(now.debt_booked) > 0 ? t('sanMgmt.now.debtBooked', { sum: fmtMoney(now.debt_booked, mln) }) : undefined} icon="wallet" tint="amber" labelLines={2} subLines={3} style={tile} testID="mgmt-debt" />
        <StatTile label={t('sanMgmt.now.newRequests')} value={now.new_requests} icon="inbox" tint="pink" labelLines={2} style={tile} testID="mgmt-requests" />
      </View>
      {types.length > 0 && (
        <Text variant="caption" tone="muted" testID="mgmt-by-type">
          {types.map((x) => `${t(`sanatorium.guestType.${x.key}`, { defaultValue: x.key })}: ${x.count}`).join(' · ')}
        </Text>
      )}
    </View>
  );
}

export function AttentionBlock({ rows }: { rows: Management['attention'] }) {
  const { t } = useTranslation();
  const list = knownAttention(rows);
  return (
    <Card title={t('sanMgmt.attention.title')} icon="bell" tint="amber" testID="mgmt-attention">
      {list.length === 0 ? (
        <Text variant="body" tone="muted" testID="mgmt-attention-ok">{t('sanMgmt.attention.allGood')}</Text>
      ) : (
        <View style={styles.stack}>
          {list.map((r) => {
            const route = attentionRoute(r.kind);
            const label = r.kind === 'left_in_debt' && r.amount != null ? `${r.count} · ${fmtFull(r.amount)}` : String(r.count);
            return (
              <ListRow
                key={r.kind}
                testID={`attention-${r.kind}`}
                title={t(`sanMgmt.attention.${r.kind}`)}
                titleLines={3}
                right={<Badge label={label} tone={r.level === 'danger' ? 'danger' : r.level === 'warning' ? 'warning' : 'info'} />}
                pressable={!!route}
                chevron={!!route}
                onPress={route ? () => router.push(route as never) : undefined}
              />
            );
          })}
        </View>
      )}
    </Card>
  );
}

export function PeriodTiles({ m }: { m: Management }) {
  const { t } = useTranslation();
  const tile = useTileStyle();
  const n = m.numbers;
  const days = daysOf(m.previous);
  const empty = nothingToCompare(m.change);
  const mln = t('sanDay.week.mln');
  const dec = (v: number | null) => String(Math.round((v ?? 0) * 10) / 10).replace('.', ',');
  const was = (k: keyof typeof n) => (k === 'occupancy_percent' || k === 'average_stay' || k === 'rating'
    ? t('sanMgmt.period.was', { n: days, v: `${dec(m.previous[k])}${k === 'occupancy_percent' ? '%' : ''}` }) : '');
  const sub = (k: keyof typeof n) => (empty ? undefined : changeText(m.change, k, was(k)) || t('sanMgmt.period.noCompare'));
  return (
    <View style={styles.stack}>
      <Text variant="caption" tone="muted" testID="mgmt-prev">{empty ? t('sanMgmt.period.noBase', { n: days }) : t('sanMgmt.period.vsPrev', { from: fmtDate(m.previous.from), to: fmtDate(m.previous.to) })}</Text>
      <View style={styles.tiles}>
        <StatTile label={t('sanMgmt.num.occupancy_percent', { n: days })} value={`${Math.round(n.occupancy_percent)}%`} sub={sub('occupancy_percent')} subLines={2} icon="building" tint="cyan" progress={n.occupancy_percent / 100} labelLines={2} style={tile} testID="num-occupancy_percent" />
        <StatTile label={t('sanMgmt.num.arrivals')} value={n.arrivals} sub={sub('arrivals')} icon="arrowDown" tint="drop" labelLines={2} style={tile} testID="num-arrivals" />
        <StatTile label={t('sanMgmt.num.departures')} value={n.departures} sub={sub('departures')} icon="arrowUp" tint="amber" labelLines={2} style={tile} testID="num-departures" />
        <StatTile label={t('sanMgmt.num.average_stay')} value={n.average_stay != null ? n.average_stay.toFixed(1) : '—'} sub={sub('average_stay')} subLines={2} icon="clock" tint="violet" labelLines={2} style={tile} testID="num-average_stay" />
        <StatTile label={t('sanMgmt.num.revenue')} value={fmtMoney(n.revenue, mln)} sub={sub('revenue')} icon="wallet" tint="green" labelLines={2} style={tile} testID="num-revenue" />
        <StatTile label={t('sanMgmt.num.collected')} value={fmtMoney(n.collected, mln)} sub={sub('collected')} icon="wallet" tint="green" labelLines={2} style={tile} testID="num-collected" />
        <StatTile label={t('sanMgmt.num.visits_done')} value={n.visits_done} sub={sub('visits_done')} icon="user" tint="violet" labelLines={2} style={tile} testID="num-visits_done" />
        {n.rating != null && <StatTile label={t('sanMgmt.num.rating')} value={String(Math.round(n.rating * 10) / 10).replace('.', ',')} sub={sub('rating')} subLines={2} icon="target" tint="pink" labelLines={2} style={tile} testID="num-rating" />}
      </View>
    </View>
  );
}

/** Money per day of the period, the last twelve months and the beds of the next two weeks. */
export function TimeCharts({ m }: { m: Management }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const daily = bucketSeries(toMillions(m.collected_daily), m.collected_daily.map((d) => dm(d.date)), 36, 'sum');
  const months = m.months;
  const mLabels = months.map((x) => monthLabel(x.month));
  const fLabels = m.forecast.map((d) => dm(d.date));
  return (
    <View style={styles.stack}>
      <Card title={t('sanMgmt.chart.collected')} icon="wallet" tint="green" testID="mgmt-collected-chart">
        <Text variant="caption" tone="muted">{t('sanMgmt.chart.collectedTotal', { sum: fmtFull(sumMoney(m.collected_daily)) })}</Text>
        <ColumnChart title={t('sanMgmt.chart.collected')} values={daily.values} labels={daily.labels} color={c.success} testID="mgmt-collected-columns" />
      </Card>
      {months.length > 0 && (
        <Card title={t('sanMgmt.chart.months')} icon="chart" tint="cyan" testID="mgmt-months">
          <ColumnChart title={t('sanMgmt.chart.months')} values={months.map((x) => x.occupancy_percent)} labels={mLabels} max={100} unit="%" testID="mgmt-months-occ" />
          <Text variant="label" tone="muted">{t('sanMgmt.chart.monthsArrivals')}</Text>
          <ColumnChart title={t('sanMgmt.chart.monthsArrivals')} values={months.map((x) => x.arrivals)} labels={mLabels} color={c.info} testID="mgmt-months-arrivals" />
          <Text variant="label" tone="muted">{t('sanMgmt.chart.monthsMoney')}</Text>
          <ColumnChart title={t('sanMgmt.chart.monthsMoney')} values={toMillions(months)} labels={mLabels} color={c.success} testID="mgmt-months-money" />
        </Card>
      )}
      {m.forecast.length > 0 && (
        <Card title={t('sanMgmt.chart.forecast')} icon="calendar" tint="drop" testID="mgmt-forecast">
          <ColumnChart title={t('sanMgmt.chart.forecast')} values={m.forecast.map((d) => d.percent)} labels={fLabels} max={100} unit="%" testID="mgmt-forecast-occ" />
          <GroupedColumns
            title={t('sanMgmt.chart.forecast')}
            labels={fLabels}
            series={[
              { key: 'arr', label: t('sanatorium.s2.arrivals'), color: c.success, values: m.forecast.map((d) => d.arrivals) },
              { key: 'dep', label: t('sanatorium.s2.departures'), color: c.info, values: m.forecast.map((d) => d.departures) },
            ]}
            testID="mgmt-forecast-flow"
          />
          <Text variant="caption" tone="subtle">{t('sanMgmt.chart.forecastHint')}</Text>
        </Card>
      )}
    </View>
  );
}

function CountBars({ rows, label }: { rows: { key: string; count: number }[]; label: (k: string) => string }) {
  const total = rows.reduce((s, r) => s + r.count, 0);
  return <>{rows.map((r) => <HBar key={r.key} label={label(r.key)} value={r.count} max={Math.max(1, total)} right={`${r.count} · ${percentOf(r.count, total)}%`} />)}</>;
}

export function GuestsCard({ g }: { g: MgmtGuests }) {
  const { t } = useTranslation();
  const ages = g.by_age.map((a) => ({ key: a.group, count: a.count })).filter((a) => a.count > 0);
  return (
    <Card title={t('sanMgmt.guests.title')} icon="users" tint="violet" testID="mgmt-guests">
      {g.total === 0 ? (
        <Text variant="body" tone="muted">{t('sanMgmt.guests.empty')}</Text>
      ) : (
        <View style={styles.stack}>
          <Text variant="body" testID="mgmt-guests-summary">{t('sanMgmt.guests.summary', { total: g.total, people: g.people, returning: g.returning })}</Text>
          <Text variant="label" tone="muted">{t('sanMgmt.guests.byType')}</Text>
          <CountBars rows={splitRows(g.by_type, TYPES)} label={(k) => t(`sanatorium.guestType.${k}`, { defaultValue: k })} />
          <Text variant="label" tone="muted">{t('sanMgmt.guests.bySex')}</Text>
          <CountBars rows={splitRows(g.by_sex, SEX)} label={(k) => t(`sanMgmt.sex.${k}`, { defaultValue: k })} />
          <Text variant="label" tone="muted">{t('sanMgmt.guests.byAge')}</Text>
          <CountBars rows={ages} label={(k) => (k === 'unknown' ? t('sanMgmt.age.unknown') : k)} />
          {g.organizations.length > 0 && (
            <View testID="mgmt-orgs">
              <Text variant="label" tone="muted">{t('sanMgmt.guests.orgs')}</Text>
              {g.organizations.map((o) => <ListRow key={o.name} title={o.name} subtitle={String(o.guests)} right={<Text variant="body">{fmtFull(o.amount)}</Text>} />)}
            </View>
          )}
        </View>
      )}
    </Card>
  );
}

function RoomBars({ rows, building }: { rows: MgmtRoomSplit[]; building?: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      {rows.map((r, i) => (
        <HBar
          key={`${r.name}-${i}`}
          label={r.name ? (building ? buildingName(r.name) : r.name) : t('sanMgmt.rooms.none')}
          value={r.percent}
          max={100}
          right={`${Math.round(r.percent)}% · ${t('sanMgmt.rooms.line', { rooms: r.rooms, beds: r.beds })}`}
        />
      ))}
    </>
  );
}

export function RoomsCard({ rooms }: { rooms: Management['rooms'] }) {
  const { t } = useTranslation();
  if (rooms.by_building.length === 0 && rooms.by_type.length === 0) return null;
  return (
    <Card title={t('sanMgmt.rooms.title')} icon="building" tint="cyan" testID="mgmt-rooms">
      <Text variant="label" tone="muted">{t('sanMgmt.rooms.byBuilding')}</Text>
      <RoomBars rows={rooms.by_building} building />
      <Text variant="label" tone="muted">{t('sanMgmt.rooms.byType')}</Text>
      <RoomBars rows={rooms.by_type} />
    </Card>
  );
}

const openStay = (id: number) => router.push({ pathname: '/sanatorium-stay', params: { id: String(id) } });

export function DebtorsCard({ rows }: { rows: Management['debtors'] }) {
  const { t } = useTranslation();
  return (
    <Card title={t('sanMgmt.debtors.title')} icon="wallet" tint="amber" testID="mgmt-debtors">
      {rows.length === 0 ? <Text variant="body" tone="muted">{t('sanMgmt.debtors.empty')}</Text> : (
        <View style={styles.stack}>
          {rows.map((d) => (
            <ListRow
              key={d.stay_id}
              pressable
              chevron
              testID={`debtor-${d.stay_id}`}
              title={d.name}
              subtitle={[d.room, `${fmtDate(d.from)} – ${fmtDate(d.to)}`].filter(Boolean).join(' · ')}
              right={<Text variant="body" tone="danger">{fmtFull(d.debt)}</Text>}
              onPress={() => openStay(d.stay_id)}
            />
          ))}
        </View>
      )}
    </Card>
  );
}

export function LowRatingsCard({ rows }: { rows: Management['low_ratings'] }) {
  const { t } = useTranslation();
  return (
    <Card title={t('sanMgmt.low.title')} icon="news" tint="pink" testID="mgmt-low">
      {rows.length === 0 ? <Text variant="body" tone="muted">{t('sanMgmt.low.empty')}</Text> : (
        <View style={styles.stack}>
          {rows.map((r) => (
            <ListRow
              key={`${r.stay_id}-${r.at}`}
              pressable
              chevron
              testID={`low-${r.stay_id}`}
              title={r.name ?? '—'}
              subtitle={r.comment ?? fmtDate(r.at)}
              right={<Badge label={`${r.overall}/5`} tone="warning" />}
              onPress={() => openStay(r.stay_id)}
            />
          ))}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexBasis: '47%', flexGrow: 1 },
  full: { flexBasis: '100%' },
});
