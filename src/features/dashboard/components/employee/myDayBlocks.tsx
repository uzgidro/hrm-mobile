// The «my day» blocks of the home screen. Each brings its own data (the shared month of
// turnstile events is one request whatever the number of blocks), so a block that is off
// asks for nothing.
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { router, type Href } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { useLargeText } from '@/store/textSizeStore';
import { menuBadgesQuery } from '@/lib/menuBadges';
import type { AttendanceEvent } from '@/types';
import { Card, MiniBars, SectionHeader, Skeleton, StatTile, Text } from '@/ui';
import { myTeamQuery } from '@/features/attendance/api/queries';
import { buildRosterFromMyTeam } from '@/utils/attendanceRoster';
import { myScorecardQuery } from '@/features/kpi/api/queries';
import { OUTCOME_LABEL_KEY, kpiOutcome } from '@/features/kpi/utils';
import { ownDaysRoute, canAccessPage } from '@/utils/roles';
import { leaveStatusGroup } from '@/utils/leaveStatus';
import { homeAttendanceQuery, homeMyCalendarQuery, homeMyLeavesQuery } from '../../api/queries';
import { dayTimeline, weekSummary } from '../../utils/dayTimeline';
import { isExitEvent } from '../../utils/attendanceBoard';
import { shiftMinutes, weekMinutes } from '../../utils/homeFacts';
import { BlockError, RowsSkeleton } from '../blockState';
import { Trio, TrioSkeleton, type TrioSide } from '../blocks/Trio';
import { DayTimelineCard } from './DayTimelineCard';
import { MyStatsStrip } from './MyStatsStrip';
import { MyWeekCard } from './MyWeekCard';

function useMyEvents() {
  const employee = useAuthStore((s) => s.user?.employee);
  const now = dayjs();
  const today = now.format('YYYY-MM-DD');
  const monthStart = now.startOf('month').format('YYYY-MM-DD');
  // Oy boshidan (yoki 6 kun oldindan — hafta oy chegarasidan o'tsa) bugungacha.
  const sixAgo = now.subtract(6, 'day').format('YYYY-MM-DD');
  const from = monthStart < sixAgo ? monthStart : sixAgo;
  const q = useQuery(homeAttendanceQuery(employee?.id, `${from}_${today}`, from, today));
  const data = q.data;
  const events = useMemo(() => data ?? [], [data]);
  return { q, employee, events, today, monthStart };
}

function useMyTimeline() {
  const mine = useMyEvents();
  const { events, today } = mine;
  const timeline = useMemo(
    () => dayTimeline(events.filter((e) => dayjs(e.happen_time).format('YYYY-MM-DD') === today)),
    [events, today],
  );
  return { ...mine, timeline };
}

const daysAt = (events: AttendanceEvent[], monthStart: string): number => {
  const days = new Set<string>();
  for (const e of events) {
    const day = dayjs(e.happen_time).format('YYYY-MM-DD');
    if (!isExitEvent(e) && day >= monthStart) days.add(day);
  }
  return days.size;
};

/** This month's KPI in one word; a month without bonus or penalty is «normal», not «0». */
function useMyKpi() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const allowed = !!user?.employee?.id && canAccessPage(user, 'kpi');
  const { data } = useQuery({ ...myScorecardQuery('', undefined, allowed), meta: { skipErrorToast: true } });
  if (!allowed || data?.result_percent == null) return null;
  const n = Math.round(Number(data.result_percent));
  return n > 0 ? `${n}%` : t(OUTCOME_LABEL_KEY[kpiOutcome(data.result_percent, data.penalty_points)]);
}

const go = (href: string) => () => router.push(href as Href);

/** «Am I at work, since when»: the ring fills through the working day. */
export function HeroBlock() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const { q, employee, timeline, events, monthStart } = useMyTimeline();
  const lead = canAccessPage(user, 'team');
  const team = useQuery({ ...myTeamQuery(dayjs().format('YYYY-MM-DD')), enabled: lead, meta: { skipErrorToast: true } });
  const kpi = useMyKpi();
  if (q.isLoading) return <TrioSkeleton />;
  if (q.isError) return <BlockError title={t('dashboard.home.myDay')} onRetry={() => void q.refetch()} />;

  const arrived = !!timeline.firstIn;
  const start = employee?.working_hours_start;
  const end = employee?.working_hours_end;
  const full = shiftMinutes(start, end);
  const { counts } = buildRosterFromMyTeam(team.data, false);
  const days: TrioSide = {
    key: 'days', icon: 'calendar', value: t('dashboard.facts.days', { count: daysAt(events, monthStart) }), label: t('dashboard.facts.thisMonth'), onPress: go(ownDaysRoute(user)),
  };
  const sides: TrioSide[] = [
    lead && team.data && counts.total > 0
      ? { key: 'team', icon: 'users', value: `${counts.present + counts.late} / ${counts.total}`, label: t('dashboard.facts.teamAtWork'), onPress: go('/team') }
      : days,
  ];
  if (kpi) sides.push({ key: 'kpi', icon: 'target', value: kpi, label: t('dashboard.facts.kpiMonth'), onPress: go('/kpi') });
  else if (sides[0]!.key === 'team') sides.push(days);
  else if (start && end) sides.push({ key: 'hours', icon: 'clock', value: end.slice(0, 5), label: t('dashboard.facts.dayEnd') });

  return (
    <Trio
      testID="hero"
      share={full ? timeline.workedMinutes / full : 0}
      value={arrived ? t('dashboard.facts.hours', { n: Math.floor(timeline.workedMinutes / 60) }) : (start?.slice(0, 5) ?? '—')}
      unit={arrived ? t('dashboard.facts.minutes', { n: timeline.workedMinutes % 60 }) : start ? t('dashboard.facts.dayStart') : undefined}
      caption={
        !arrived
          ? t('dashboard.home.noPasses')
          : timeline.inside
            ? t('dashboard.facts.insideSince', { time: timeline.firstIn })
            : t('dashboard.facts.leftAt', { time: timeline.lastOut })
      }
      onPress={go(ownDaysRoute(user))}
      sides={sides}
    />
  );
}

/** The same day in three small figures, for a role whose screen opens with something else. */
export function MyDayBlock() {
  const me = useAuthStore((x) => x.user);
  const { t } = useTranslation();
  const large = useLargeText();
  const { q, timeline, events, monthStart } = useMyTimeline();
  const kpi = useMyKpi();
  const title = t('dashboard.home.myDay');
  if (q.isLoading) return <Skeleton height={128} radius={24} />;
  if (q.isError) return <BlockError title={title} onRetry={() => void q.refetch()} />;
  const w = timeline.workedMinutes;
  const tiles = [
    { key: 'work', label: t('dashboard.facts.atWork'), value: timeline.firstIn ? `${Math.floor(w / 60)}:${String(w % 60).padStart(2, '0')}` : '—', sub: timeline.firstIn ? t('dashboard.facts.since', { time: timeline.firstIn }) : undefined, href: ownDaysRoute(me) },
    { key: 'days', label: t('dashboard.facts.monthTile'), value: t('dashboard.facts.days', { count: daysAt(events, monthStart) }), sub: undefined, href: ownDaysRoute(me) },
    ...(kpi ? [{ key: 'kpi', label: t('modules.labels.kpi'), value: kpi, sub: undefined, href: '/kpi' }] : []),
  ];
  return (
    <View testID="card-myday">
      <SectionHeader title={title} />
      <View style={[styles.tiles, large && styles.column]}>
        {tiles.map((x) => (
          <StatTile key={x.key} testID={`myday-${x.key}`} size="sm" label={x.label} value={x.value} sub={x.sub} onPress={go(x.href)} style={large ? undefined : styles.tile} />
        ))}
      </View>
    </View>
  );
}

export function TimelineBlock() {
  return <DayTimelineCard timeline={useMyTimeline().timeline} />;
}

export function StatsBlock() {
  const { employee, events, monthStart } = useMyEvents();
  const myLeaves = useQuery(homeMyLeavesQuery(employee?.id)).data ?? [];
  const { data: badges } = useQuery(menuBadgesQuery());
  const daysPresent = useMemo(() => daysAt(events, monthStart), [events, monthStart]);
  return (
    <MyStatsStrip
      stats={{
        daysPresent,
        pendingRequests: myLeaves.filter((l) => leaveStatusGroup(l.status) === 'pending').length,
        docsWaiting: (badges?.orders ?? 0) + (badges?.letters ?? 0) + (badges?.documents ?? 0),
        unread: badges?.unread_notifications ?? 0,
      }}
    />
  );
}

/** `small` — half of a row: the hours of this week as bars. */
export function WeekBlock({ small = false }: { small?: boolean }) {
  return small ? <WeekSmall /> : <WeekFull />;
}

function WeekSmall() {
  const me = useAuthStore((x) => x.user);
  const { t } = useTranslation();
  const { q, events } = useMyEvents();
  if (q.isLoading) return <Skeleton height={158} radius={30} />;
  if (q.isError) return <BlockError title={t('dashboard.facts.thisWeek')} onRetry={() => void q.refetch()} small />;
  const minutes = weekMinutes(events);
  const total = minutes.reduce((a, b) => a + b, 0);
  const hours = t('dashboard.facts.hours', { n: Math.round(total / 60) });
  return (
    <Card padded={false} onPress={go(ownDaysRoute(me))} accessibilityLabel={`${t('dashboard.facts.thisWeek')}: ${hours}`} style={styles.small} testID="card-week-small">
      <View>
        <Text variant="label" tone="muted">{t('dashboard.facts.thisWeek')}</Text>
        <Text variant="heading">{hours}</Text>
      </View>
      {/* The days still to come stand as low stubs, so the bars always read as a week. */}
      <MiniBars values={[...minutes, ...Array<number>(7 - minutes.length).fill(0)]} active={minutes.length - 1} height={58} />
    </Card>
  );
}

function WeekFull() {
  const { t } = useTranslation();
  const { q, employee, events, today } = useMyEvents();
  // The day's status comes from MY tabel (an approved leave reads «Ruxsat», as in Davomat).
  const weekFrom = dayjs(today).subtract(4, 'day').format('YYYY-MM-DD');
  const { data: calendar } = useQuery(homeMyCalendarQuery(employee?.id, weekFrom, today));
  const week = useMemo(
    () => weekSummary(events, today, employee?.working_hours_start, 5, calendar),
    [events, today, employee?.working_hours_start, calendar],
  );
  if (q.isLoading) return <RowsSkeleton title={t('dashboard.home.myWeek')} rows={4} />;
  if (q.isError) return <BlockError title={t('dashboard.home.myWeek')} onRetry={() => void q.refetch()} />;
  return <MyWeekCard days={week} />;
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: 12 },
  column: { flexDirection: 'column' },
  tile: { flex: 1, minWidth: 0 },
  small: { flex: 1, minHeight: 158, paddingVertical: 14, paddingHorizontal: 16, justifyContent: 'space-between', gap: 10 },
});
