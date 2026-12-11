// «Hafta xulosasi» on the analytics page: the finished week in tiles with the change against the week before, previous /
// next week. Hidden quietly on a server without the route.
import React, { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card, IconButton, StatTile, Text } from '@/ui';
import { weeklyQuery } from '../api/care2';
import { fmtChange, fmtMoney, shiftWeek, trendOf, type Trend } from '../utils/weekly';
import { fmtDate, todayIso } from '../utils/sanatorium';

const ARROW: Record<Trend, string> = { up: '▲ ', down: '▼ ', flat: '= ', none: '' };

export function WeekSummary() {
  const { t } = useTranslation();
  // '' = the last finished week (the server decides).
  const [day, setDay] = useState('');
  const q = useQuery(weeklyQuery(day));
  // On a 320 px phone two tiles per row cut the numbers: one per row there.
  const narrow = useWindowDimensions().width < 360;
  const d = q.data;
  if (q.isError || (q.isSuccess && !d)) return null;
  if (!d) return <Card testID="week-summary-loading"><Text variant="caption" tone="muted">{t('sanDay.week.loading')}</Text></Card>;
  const pt = t('sanDay.week.points');
  const change = (v: number | null | undefined, unit: '%' | 'pt') => {
    const txt = fmtChange(v, unit, pt);
    return txt ? `${ARROW[trendOf(v)]}${txt}` : '—';
  };
  const c = d.current;
  const nextFrom = shiftWeek(d.from, 1);
  const mln = t('sanDay.week.mln');
  return (
    <View style={styles.stack} testID="week-summary">
      <View style={styles.head}>
        <IconButton icon="chevronLeft" tone="soft" accessibilityLabel={t('sanatorium.prevWeek')} onPress={() => setDay(shiftWeek(d.from, -1))} testID="week-prev" />
        <View style={styles.flex}>
          <Text variant="heading" accessibilityRole="header">{t('sanDay.week.title')}</Text>
          <Text variant="caption" tone="muted" testID="week-range">{`${fmtDate(d.from)} – ${fmtDate(d.to)}${d.finished ? '' : ` · ${t('sanDay.week.partial')}`}`}</Text>
          <Text variant="caption" tone="muted">{t('sanDay.week.vsPrev')}</Text>
        </View>
        <IconButton icon="chevronRight" tone="soft" accessibilityLabel={t('sanatorium.nextWeek')} disabled={nextFrom > todayIso()} onPress={() => setDay(nextFrom)} testID="week-next" />
      </View>
      <View style={styles.tiles}>
        {c.occupancy_percent != null && <StatTile label={t('sanatorium.s2.avgOccupancy')} value={`${Math.round(c.occupancy_percent)}%`} sub={change(d.change.occupancy_percent, 'pt')} icon="building" tint="cyan" style={[styles.tile, narrow && styles.full]} testID="week-occupancy" />}
        <StatTile label={t('sanatorium.s2.arrivals')} value={c.arrivals} sub={change(d.change.arrivals, '%')} icon="arrowDown" tint="drop" style={[styles.tile, narrow && styles.full]} testID="week-arrivals" />
        <StatTile label={t('sanatorium.s2.departures')} value={c.departures} sub={change(d.change.departures, '%')} icon="arrowUp" tint="amber" style={[styles.tile, narrow && styles.full]} testID="week-departures" />
        <StatTile label={t('sanDay.week.earlyLeaves')} labelLines={2} value={c.early_leaves} icon="logout" tint="amber" style={[styles.tile, narrow && styles.full]} testID="week-early" />
        <StatTile label={t('sanatorium.s2.revenue')} value={fmtMoney(c.revenue, mln)} sub={change(d.change.revenue, '%')} icon="wallet" tint="green" style={[styles.tile, narrow && styles.full]} testID="week-revenue" />
        {c.rating != null && <StatTile label={t('sanDay.week.rating')} value={String(Math.round(c.rating * 10) / 10).replace('.', ',')} sub={`${t('sanDay.week.ratings', { count: c.ratings })} · ${change(d.change.rating, 'pt')}`} icon="target" tint="violet" labelLines={2} style={[styles.tile, narrow && styles.full]} testID="week-rating" />}
        <StatTile label={t('sanDay.week.debt')} value={fmtMoney(d.debt_now, mln)} icon="wallet" tint="amber" style={[styles.tile, narrow && styles.full]} testID="week-debt" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: '45%' },
  full: { flexBasis: '100%' },
});
