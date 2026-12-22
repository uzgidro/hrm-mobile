// «Act now» blocks: what waits for this person. Each asks for its own data and speaks for itself.
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { router, type Href } from 'expo-router';
import { menuBadgesQuery } from '@/lib/menuBadges';
import { useAuthStore } from '@/store/authStore';
import { Badge, Button, Card, CountBadge, GroupedList, HeroCard, IconCircle, ListRow, PeopleRow, Skeleton, Text } from '@/ui';
import { homeAwaitingLeavesQuery } from '@/features/leaves/components/HomeLeavesCard';
import { canActOnLeave } from '@/features/leaves/utils';
import { dayMonth } from '@/i18n/dates';
import { leaveStatusGroup, leaveTypeLabel, leaveRangeText } from '@/utils/leaveStatus';
import { canAccessPage } from '@/utils/roles';
import { timeRange } from '@/utils/timeText';
import { homeMyLeavesQuery } from '../../api/queries';
import { farCheckinsQuery, signingQuery } from '../../api/roleQueries';
import { clip } from '../../faces/faceRows';
import { faceQuery } from '../../faces/faceQueries';
import { entryOf } from '../../board/homeBlocks';
import { agendaOf, deskRows, type DeskRow } from '../../utils/homeFacts';
import { givenName } from '../../utils/shiftProgress';
import { BlockError, RowsSkeleton, useSilent, useTagPlace } from '../blockState';

const go = (href: string | Href) => () => router.push(href as Href);

/** «Waiting for you»: one row per module that has something. Nothing waits — no block. */
export function DeskBlock({ shown }: { shown: readonly string[] }) {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const badges = useQuery(menuBadgesQuery());
  const far = useQuery(farCheckinsQuery(canAccessPage(user, 'mobileCheckins')));
  const rows = deskRows(user, badges.data, far.data, shown);
  useSilent(rows.length === 0 && !badges.isPending && !badges.isError);
  const title = t('dashboard.blocks.desk');
  if (badges.isPending) return <RowsSkeleton title={title} rows={2} />;
  if (badges.isError && !badges.data) return <BlockError title={title} onRetry={() => void badges.refetch()} />;
  if (rows.length === 0) return null;
  const say = (r: DeskRow) => {
    const hint = { orders: 'orders', letters: 'letters', leaves: 'leaves', farCheckins: 'far' }[r.key];
    return hint ? t(`dashboard.desk.${hint}`) : undefined;
  };
  return (
    <GroupedList title={title} testID="card-desk">
      {rows.map((r) => (
        <ListRow
          key={r.key}
          testID={`desk-${r.key}`}
          title={t(entryOf(r.page)?.labelKey ?? '')}
          subtitle={say(r)}
          left={<IconCircle icon={r.icon} />}
          right={<CountBadge count={r.count} />}
          chevron
          onPress={go(r.href)}
        />
      ))}
    </GroupedList>
  );
}

/** Orders to read and sign, with the letters and requests that wait next to them. */
export function SigningBlock() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const q = useQuery(signingQuery());
  const { data: badges } = useQuery(menuBadgesQuery());
  const title = t('dashboard.blocks.signing');
  if (q.isPending) return <Skeleton height={190} radius={30} />;
  if (q.isError) return <BlockError title={title} onRetry={() => void q.refetch()} />;
  const { items, total } = q.data;
  const actions = [{ label: t('modules.labels.orders'), onPress: go('/documents?seg=orders'), testID: 'signing-orders' }];
  if (canAccessPage(user, 'letters')) {
    const n = badges?.letters ?? 0;
    const label = t('modules.labels.letters');
    actions.push({ label: n > 0 ? `${label}: ${n}` : label, onPress: go('/documents?seg=letters'), testID: 'signing-letters' });
  }
  return (
    <View style={styles.stack}>
      <HeroCard
        testID="card-signing"
        label={title}
        value={total > 0 ? total : undefined}
        unit={total > 0 ? t('dashboard.facts.orders', { count: total }) : undefined}
        title={total > 0 ? undefined : t('dashboard.facts.signingNone')}
        icon="edit"
        actions={actions}
      />
      {items.length > 0 ? (
        <GroupedList>
          {items.map((o) => (
            <ListRow
              key={o.id}
              testID={`signing-${o.id}`}
              title={o.category_rel?.name || t('orders.fallbackTitle')}
              titleLines={2}
              subtitle={[o.employee?.legal_name, clip(o.summary || o.description, 60)].filter(Boolean).join(', ') || undefined}
              left={<IconCircle icon="orders" />}
              right={o.act_date ? <Text variant="caption" tone="muted">{dayMonth(o.act_date)}</Text> : undefined}
              chevron
              onPress={go({ pathname: '/order-detail', params: { id: String(o.id) } } as Href)}
            />
          ))}
        </GroupedList>
      ) : null}
    </View>
  );
}

const LEAVES_SHOWN = 6;
/** Requests that wait for this person's answer, as people. `create` — no other way to ask on this screen. */
export function LeavesBlock({ create }: { create: boolean }) {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const { data: badges } = useQuery(menuBadgesQuery());
  const q = useQuery(homeAwaitingLeavesQuery(user?.employee?.id));
  const awaiting = useMemo(() => (q.data ?? []).filter((l) => canActOnLeave(l, user).canSign), [q.data, user]);
  const title = t('dashboard.blocks.leaves');
  if (q.isLoading) return <RowsSkeleton title={title} rows={1} />;
  if (q.isError) return <BlockError title={title} onRetry={() => void q.refetch()} />;
  const count = badges?.leaves ?? awaiting.length;
  return (
    <Card title={title} testID="home-leaves-card" action={{ label: t('common.all'), onPress: go('/work-leaves') }}>
      {awaiting.length > 0 ? (
        <PeopleRow
          people={awaiting.slice(0, LEAVES_SHOWN).map((l) => ({
            id: l.id,
            testID: `home-leave-${l.id}`,
            name: l.employee?.legal_name ?? '—',
            short: givenName(l.employee?.legal_name ?? '') || '—',
            photo: l.employee?.photo_path,
            thumb: l.employee?.photo_thumb_path,
            sub: l.type ? leaveTypeLabel(t, l.type) : t('leaves.typeFallback'),
            onPress: go({ pathname: '/leave-detail', params: { id: l.id } } as Href),
          }))}
        />
      ) : (
        <Text variant="label" weight="400" tone="muted" testID="home-leaves-count">
          {count > 0 ? t('leaves.homeAwaiting', { count }) : t('dashboard.facts.leavesNone')}
        </Text>
      )}
      {create ? (
        <View style={styles.action}>
          <Button testID="home-leave-create" label={t('leaves.homeCreate')} icon="plus" variant="soft" full onPress={go('/create-leave')} />
        </View>
      ) : null}
    </Card>
  );
}

/** My own requests nobody has answered yet. None — no block. */
export function RequestBlock() {
  const { t } = useTranslation();
  const id = useAuthStore((s) => s.user?.employee?.id);
  const q = useQuery(homeMyLeavesQuery(id));
  const rows = (q.data ?? []).filter((l) => leaveStatusGroup(l.status) === 'pending').slice(0, 2);
  useSilent(!q.isLoading && !q.isError && rows.length === 0);
  const title = t('dashboard.blocks.request');
  const place = useTagPlace(true);
  if (q.isLoading) return <RowsSkeleton title={title} rows={1} />;
  if (q.isError) return <BlockError title={title} onRetry={() => void q.refetch()} />;
  if (rows.length === 0) return null;
  return (
    <GroupedList title={title} more={{ label: t('common.all'), onPress: go('/work-leaves') }} testID="card-request">
      {rows.map((l) => (
        <ListRow
          key={l.id}
          testID={`request-${l.id}`}
          title={l.type ? leaveTypeLabel(t, l.type) : t('leaves.typeFallback')}
          subtitle={leaveRangeText(l.start_date, l.end_date, 'D MMM')}
          left={<IconCircle icon="clock" />}
          {...place(<Badge label={t('dashboard.status.pending')} tone="warning" />)}
          onPress={go({ pathname: '/leave-detail', params: { id: l.id } } as Href)}
        />
      ))}
    </GroupedList>
  );
}

/** 100 → «1:40». */
const clock = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;

/** The chairman's next meeting. */
export function AgendaBlock() {
  const { t } = useTranslation();
  const q = useQuery(faceQuery('chairman'));
  if (q.isPending) return <Skeleton height={200} radius={30} />;
  const label = t('dashboard.blocks.agenda');
  if (q.isError) return <BlockError title={label} onRetry={() => void q.refetch()} />;
  const a = agendaOf(q.data.page === 'chairman' ? q.data.data : []);
  const { next } = a;
  if (!next) {
    return (
      <HeroCard
        testID="card-agenda"
        label={t('modules.labels.chairman')}
        title={a.done > 0 ? t('dashboard.facts.agendaDone') : t('dashboard.facts.agendaEmpty')}
        icon="calendar"
        onPress={go('/chairman-tasks')}
      />
    );
  }
  const time = next.start_time ? (next.end_time ? timeRange(next.start_time, next.end_time) : next.start_time.slice(0, 5)) : null;
  return (
    <HeroCard
      testID="card-agenda"
      label={a.now ? t('dashboard.facts.agendaNow') : label}
      title={clip(next.title || next.description, 80)}
      sub={[time, clip(next.participants, 60)].filter(Boolean).join(', ') || undefined}
      icon="calendar"
      cols={[
        ...(a.startsIn != null ? [{ value: clock(a.startsIn), label: t('dashboard.facts.agendaStarts') }] : []),
        { value: a.rest.length, label: t('dashboard.facts.agendaRest') },
        { value: a.done, label: t('dashboard.facts.agendaPast') },
      ]}
      onPress={go('/chairman-tasks')}
    />
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 }, action: { marginTop: 10 } });
