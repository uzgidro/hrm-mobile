// What the management sees of the branch: who is at work, who is late, the four numbers of the
// day and the state of the system.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { router, type Href } from 'expo-router';
import type { IconName } from '@/components/Icon';
import { menuBadgesQuery } from '@/lib/menuBadges';
import { useAuthStore } from '@/store/authStore';
import { useLargeText } from '@/store/textSizeStore';
import { Avatar, Badge, CountBadge, GroupedList, IconCircle, ListRow, Skeleton, StatTile } from '@/ui';
import { ijroSummaryQuery } from '@/features/ijro/api/queries';
import { terminalSummaryQuery } from '@/features/terminals/api/queries';
import { canAccessPage } from '@/utils/roles';
import { lateTodayQuery, pendingRegistrationsQuery, tileStatsQuery } from '../../api/roleQueries';
import { entryOf, type SYSTEM_PAGES } from '../../board/homeBlocks';
import { ijroRate, presenceOf } from '../../utils/homeFacts';
import { BlockError, RowsSkeleton, useTagPlace } from '../blockState';
import { Trio, TrioSkeleton } from './Trio';

type Branch = { branchId: number | undefined };
const go = (href: string) => () => router.push(href as Href);

/** The list behind an attendance number; a viewer who may not open it gets a plain number. */
function useAttendanceLink() {
  const allowed = canAccessPage(useAuthStore((s) => s.user), 'attendance');
  return (filter: 'present' | 'late' | 'absent') => (allowed ? go(`/attendance-detail?filter=${filter}`) : undefined);
}

export function PresenceBlock({ branchId }: Branch) {
  const { t } = useTranslation();
  const link = useAttendanceLink();
  const q = useQuery(tileStatsQuery(branchId));
  if (q.isPending) return <TrioSkeleton />;
  if (q.isError) return <BlockError title={t('dashboard.blocks.presence')} onRetry={() => void q.refetch()} />;
  const p = presenceOf(q.data);
  return (
    <Trio
      testID="presence"
      share={p.pct / 100}
      value={String(p.arrived)}
      unit={t('dashboard.facts.ofTotal', { total: p.total })}
      caption={t('dashboard.facts.arrived')}
      onPress={link('present')}
      sides={[
        { key: 'late', icon: 'clock', value: p.late, label: t('dashboard.facts.late'), tone: p.late ? 'warning' : 'neutral', onPress: link('late') },
        { key: 'absent', icon: 'user', value: p.absent, label: t('dashboard.facts.absent'), tone: p.absent ? 'danger' : 'neutral', onPress: link('absent') },
      ]}
    />
  );
}

export function PulseBlock({ branchId, columns }: Branch & { columns: 2 | 4 }) {
  // A half-width tile with a ring would cut an enlarged number («2…» for 296).
  const large = useLargeText();
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const link = useAttendanceLink();
  const stats = useQuery(tileStatsQuery(branchId));
  const badges = useQuery(menuBadgesQuery());
  const can = { orders: canAccessPage(user, 'orders'), letters: canAccessPage(user, 'letters'), ijro: canAccessPage(user, 'ijro') };
  const ijro = useQuery({ ...ijroSummaryQuery(''), enabled: can.ijro });
  if (stats.isPending) {
    return (
      <View style={styles.tiles} testID="block-loading">
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={{ flexBasis: columns === 4 ? '22%' : large ? '100%' : '46%', flexGrow: 1 }}>
            <Skeleton height={128} radius={30} />
          </View>
        ))}
      </View>
    );
  }
  if (stats.isError) return <BlockError title={t('dashboard.blocks.pulse')} onRetry={() => void stats.refetch()} />;
  const p = presenceOf(stats.data);
  const rate = ijroRate(ijro.data);
  const waits = (n: number | undefined) => ({ value: n ?? '—', tone: n ? ('warning' as const) : ('neutral' as const) });
  const tiles = [
    <StatTile key="p" style={styles.fill} testID="pulse-presence" label={t('dashboard.facts.arrived')} value={p.arrived} sub={t('dashboard.facts.ofTotal', { total: p.total })} ring={p.pct / 100} onPress={link('present')} />,
    can.orders && <StatTile key="o" style={styles.fill} testID="pulse-orders" label={t('modules.labels.orders')} {...waits(badges.data?.orders)} sub={t('dashboard.facts.waitsYou')} icon="orders" onPress={go('/documents?seg=orders')} />,
    can.letters && <StatTile key="l" style={styles.fill} testID="pulse-letters" label={t('modules.labels.letters')} {...waits(badges.data?.letters)} sub={t('dashboard.facts.waitsYou')} icon="mail" onPress={go('/documents?seg=letters')} />,
    // Without closed tasks there is no share: the tile would be a guess.
    can.ijro && rate != null && (
      <StatTile key="i" style={styles.fill} testID="pulse-ijro" label={t('dashboard.facts.ijro')} value={rate} unit="%" sub={t('dashboard.facts.ijroOnTime')} ring={rate / 100} onPress={go('/ijro')} />
    ),
  ].filter((x) => !!x);
  return (
    <View style={styles.tiles} testID="card-pulse">
      {tiles.map((x) => (
        <View key={x.key} style={{ flexBasis: columns === 4 ? '22%' : large ? '100%' : '46%', flexGrow: 1 }}>
          {x}
        </View>
      ))}
    </View>
  );
}

const LATE_SHOWN = 4;
export function LateBlock({ branchId }: Branch) {
  const { t } = useTranslation();
  const link = useAttendanceLink();
  const q = useQuery(lateTodayQuery(branchId));
  const title = t('dashboard.blocks.late');
  const place = useTagPlace();
  if (q.isPending) return <RowsSkeleton title={title} />;
  if (q.isError) return <BlockError title={title} onRetry={() => void q.refetch()} />;
  const rows = [...q.data].sort((a, b) => b.late_minutes - a.late_minutes);
  const open = link('late');
  return (
    <GroupedList
      title={title}
      testID="card-late"
      more={rows.length > 0 && open ? { label: t('common.all'), onPress: open } : undefined}
      empty={t('dashboard.facts.lateNone')}
    >
      {rows.slice(0, LATE_SHOWN).map((r) => (
        <ListRow
          key={r.employee_id}
          title={r.employee?.legal_name ?? '—'}
          subtitle={r.employee?.job_position?.name ?? r.employee?.department?.name ?? undefined}
          left={<Avatar name={r.employee?.legal_name ?? ''} uri={r.employee?.photo_path} thumb={r.employee?.photo_thumb_path} size={42} />}
          {...place(<Badge label={t('dashboard.facts.lateBy', { n: r.late_minutes })} tone="warning" />)}
        />
      ))}
    </GroupedList>
  );
}

const SYSTEM: { page: (typeof SYSTEM_PAGES)[number]; icon: IconName; hint: string }[] = [
  { page: 'registrations', icon: 'user', hint: 'sysRegistrations' },
  { page: 'terminals', icon: 'fingerprint', hint: 'sysTerminals' },
  { page: 'sysHealth', icon: 'chart', hint: 'sysHealth' },
  { page: 'auditLog', icon: 'eye', hint: 'sysAudit' },
];

export function SystemBlock() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const pending = useQuery(pendingRegistrationsQuery(canAccessPage(user, 'registrations')));
  const terminals = useQuery({ ...terminalSummaryQuery(), enabled: canAccessPage(user, 'terminals'), retry: false, meta: { skipErrorToast: true } });
  const offline = terminals.data?.devices_offline ?? 0;
  // The rows are links first: a count that did not come leaves the link working.
  const right = (page: string) => {
    if (page === 'registrations' && pending.data) return <CountBadge count={pending.data} />;
    if (page === 'terminals' && offline > 0) return <Badge label={t('dashboard.facts.offline', { n: offline })} tone="danger" />;
    return undefined;
  };
  return (
    <GroupedList title={t('dashboard.blocks.system')} testID="card-system">
      {SYSTEM.filter((r) => canAccessPage(user, r.page)).map((r) => {
        const entry = entryOf(r.page);
        return (
          <ListRow
            key={r.page}
            testID={`system-${r.page}`}
            title={t(entry?.labelKey ?? '')}
            subtitle={t(`dashboard.facts.${r.hint}`)}
            left={<IconCircle icon={r.icon} />}
            right={right(r.page)}
            chevron
            onPress={entry && go(entry.route)}
          />
        );
      })}
    </GroupedList>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1 }, tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 } });
