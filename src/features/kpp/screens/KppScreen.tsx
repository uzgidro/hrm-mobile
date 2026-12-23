// v3 KPP posti — web v2 `pages/KppPage.tsx` porti. Mehmonlar (qidiruv + tashrif
// filtri, oxirgi tashrif kuni bo'yicha guruhlangan) va bugungi turniket
// o'tishlari. Mehmonni bosish o'tishlarni unga filtrlaydi, qayta bosish bekor
// qiladi (v2). Real vaqt: v2 dagi soket (`useLiveSocket`), u uzilsa — tez-tez so'rov. Planshetda ikki ustun.
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { moduleTint, radii } from '@/theme/tokens';
import { useAuthStore } from '@/store/authStore';
import { useBreakpoint } from '@/utils/responsive';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { isGuestCard, passInBranch } from '@/lib/liveSocket';
import { useLiveSocket } from '@/lib/useLiveSocket';
import { useThrottled } from '@/lib/useThrottled';
import { usePull } from '@/lib/usePull';
import { LiveBadge } from '@/components/LiveBadge';
import {
  Avatar,
  Badge,
  Button,
  Bento,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  Screen,
  SearchField,
  Segmented,
  Skeleton,
  Text,
} from '@/ui';
import { flattenPages, pagesTotal } from '@/lib/pagedList';
import { kppBarrierQuery, kppCarsQuery, kppVisitorsQuery, visitorEventsQuery, type VisitFilter } from '../api/queries';
import { countPasses, entryCount, groupKppEntries, kppBranchId, NO_VISIT, type KppGuest } from '../utils/kpp';
import { KppBarrierCard, KppGuestCarsCard } from '../components/KppCars';
import { PlateChip } from '@/features/vehicles/components/FleetBits';

/** How often the lists are asked for while the live socket is down. */
const DOWN_POLL_MS = 30_000;

/** Bugungi sana — daqiqada bir yangilanadi (yarim tundan keyin «bugun» almashadi). */
function useToday(): string {
  const { data } = useQuery({
    queryKey: ['kpp', 'today'],
    queryFn: () => dayjs().format('YYYY-MM-DD'),
    initialData: () => dayjs().format('YYYY-MM-DD'),
    refetchInterval: 60_000,
    staleTime: 0,
  });
  return data;
}

/** `showBack` — stack'dan (Modullar → KPP) ochilganda; Post tabida kerak emas. */
export default function KppScreen({ showBack = false }: { showBack?: boolean } = {}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const { sizeClass } = useBreakpoint();
  const user = useAuthStore((s) => s.user);
  const branchId = kppBranchId(user);
  const today = useToday();

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [visit, setVisit] = useState<VisitFilter>('all');
  const [mode, setMode] = useState<'guests' | 'cars'>('guests');
  const [selected, setSelected] = useState<{ id: number; name: string } | null>(null);

  // A pass or a changed guest card asks for the lists again. Several come together (a car with
  // its passengers, the morning queue): they share one request.
  const canSeeCars = !!user?.can_view_parking;
  const queryClient = useQueryClient();
  const reload = useThrottled(() => {
    void queryClient.invalidateQueries({ queryKey: ['kpp', 'visitors'] });
    void queryClient.invalidateQueries({ queryKey: ['kpp', 'events'] });
    void queryClient.invalidateQueries({ queryKey: ['kpp', 'cars'] });
  }, 700);
  const live = useLiveSocket(true, {
    message: (m) => {
      if (isGuestCard(m) || (m.visitor_id && passInBranch(m, branchId))) reload();
    },
    resync: reload,
  });
  // While the socket is down the lists are polled instead.
  const poll = live === 'down' ? { refetchInterval: DOWN_POLL_MS } : {};

  const { pulling, pull } = usePull();
  const visitorsQ = useInfiniteQuery({ ...kppVisitorsQuery({ search: debounced, visit, branchId }), ...poll });
  const visitors = useMemo(() => flattenPages(visitorsQ.data?.pages), [visitorsQ.data]);
  const visitorsTotal = pagesTotal(visitorsQ.data?.pages) ?? visitors.length;
  const eventsQ = useQuery({ ...visitorEventsQuery(today, selected?.id ?? null), ...poll });
  const events = eventsQ.data ?? [];
  const groups = useMemo(() => groupKppEntries(visitors as KppGuest[]), [visitors]);
  // Cars mode only: the guest cars (60 s refetch inside the query) and the day's barrier log.
  const carsQ = useQuery({ ...kppCarsQuery(), enabled: canSeeCars && mode === 'cars' });
  const barrierQ = useQuery({ ...kppBarrierQuery(today), enabled: canSeeCars && mode === 'cars' });
  const passes = countPasses(events);

  const dayLabel = (key: string) => {
    if (key === NO_VISIT) return t('kpp.noVisit');
    if (key === today) return t('kpp.today');
    if (key === dayjs(today).subtract(1, 'day').format('YYYY-MM-DD')) return t('kpp.yesterday');
    return dayjs(key).format('DD.MM.YYYY');
  };

  const green = moduleTint(c, 'green');
  const amber = moduleTint(c, 'amber');

  const renderGuest = (v: KppGuest) => {
        const active = selected?.id === v.id;
        const sub = [v.organization_name || t('kpp.noOrganization'), v.host_employee_name && `${t('kpp.host')}: ${v.host_employee_name}`]
          .filter(Boolean)
          .join(' · ');
        return (
          <View key={v.id} style={[styles.guest, active && { backgroundColor: c.brandSoft }]}>
            <ListRow
              testID={`kpp-guest-${v.id}`}
              title={v.legal_name ?? '—'}
              subtitle={sub}
              left={<Avatar name={v.legal_name ?? '?'} uri={v.photo_path} thumb={v.photo_thumb_path} size={36} />}
              right={
                v.last_visit_time ? (
                  <View style={styles.right}>
                    <Text variant="label" tone="brand" style={styles.time}>
                      {dayjs(v.last_visit_time).format('HH:mm')}
                    </Text>
                    {(v.visit_count ?? 0) > 0 && (
                      <Text variant="caption" tone="subtle">
                        {t('kpp.visits', { count: v.visit_count ?? 0 })}
                      </Text>
                    )}
                  </View>
                ) : undefined
              }
              onPress={() => setSelected(active ? null : { id: v.id, name: v.legal_name ?? '' })}
            />
          </View>
        );
  };

  const guests = (
    <Card title={t('kpp.guests')} icon="guest" tint="amber">
      <SearchField value={search} onChangeText={setSearch} placeholder={t('kpp.searchGuest')} />
      <View style={styles.filter}>
        <Segmented<VisitFilter>
          options={[
            { value: 'all', label: t('kpp.all') },
            { value: 'today', label: t('kpp.today') },
            { value: 'yesterday', label: t('kpp.yesterday') },
            { value: 'never', label: t('kpp.noVisitShort') },
          ]}
          value={visit}
          onChange={setVisit}
        />
      </View>
      {visitorsQ.isError ? (
        <ErrorState onRetry={() => visitorsQ.refetch()} />
      ) : visitorsQ.isPending ? (
        <Skeleton height={160} />
      ) : groups.length === 0 ? (
        <EmptyState title={t('kpp.noGuests')} />
      ) : (
        groups.map((g) => (
          <View key={g.key}>
            <View style={styles.groupHead}>
              <Text variant="caption" tone="subtle" style={styles.groupTitle}>
                {dayLabel(g.key)}
              </Text>
              <Text variant="caption" tone="subtle" style={styles.time}>
                {entryCount(g.items)}
              </Text>
            </View>
            {g.items.map((e) =>
              e.kind === 'guest' ? (
                renderGuest(e.guest)
              ) : (
                <View key={`c${e.id}`} testID={`kpp-car-group-${e.id}`} style={[styles.carGroup, { backgroundColor: c.brandSoft }]}>
                  <View style={styles.carGroupHead}>
                    <PlateChip plate={e.plate} small />
                    {!!e.model && (
                      <Text variant="caption" tone="muted" numberOfLines={1} grow style={styles.flex}>
                        {e.model}
                      </Text>
                    )}
                    {e.pending && <Badge label={t('kpp.carPending')} tone="danger" />}
                    <Text variant="caption" tone="subtle" style={styles.carCount}>
                      {t('kpp.carPeople', { count: e.members.length })}
                    </Text>
                  </View>
                  <View style={[styles.carMembers, { borderLeftColor: c.brand }]}>{e.members.map((m) => renderGuest(m))}</View>
                </View>
              ),
            )}
          </View>
        ))
      )}
      {visitorsQ.hasNextPage && (
        <Button
          testID="kpp-guests-more"
          label={t('common.loadMoreCount', { shown: visitors.length, total: visitorsTotal })}
          variant="link"
          loading={visitorsQ.isFetchingNextPage}
          onPress={() => void visitorsQ.fetchNextPage()}
        />
      )}
    </Card>
  );

  const passesCard = (
    <Card
      title={t('kpp.todayPasses')}
      icon="clock"
      tint="green"
      action={selected ? { label: t('kpp.clearSelection'), onPress: () => setSelected(null) } : undefined}
    >
      {selected && (
        <View style={styles.selectedRow}>
          <Badge label={selected.name} tone="brand" />
        </View>
      )}
      {eventsQ.isError ? (
        <ErrorState onRetry={() => eventsQ.refetch()} />
      ) : eventsQ.isPending ? (
        <Skeleton height={120} />
      ) : events.length === 0 ? (
        <EmptyState title={t('kpp.noPasses')} message={t('kpp.noPassesHint')} />
      ) : (
        events.map((e, i) => {
          const entrance = e.direction_type === 'entrance';
          const name = e.visitor?.legal_name ?? '—';
          return (
            <ListRow
              key={String(e.event_id ?? e.id ?? i)}
              title={name}
              subtitle={e.turnstile?.display_name || e.turnstile?.acs_dev_name || undefined}
              left={<Avatar name={name} uri={e.visitor?.photo_path} thumb={e.visitor?.photo_thumb_path} size={32} />}
              right={
                <View style={styles.right}>
                  <Text variant="label" style={styles.time}>
                    {e.happen_time ? dayjs(e.happen_time).format('HH:mm:ss') : '—'}
                  </Text>
                  <Badge label={entrance ? t('kpp.entered') : t('kpp.exited')} tone={entrance ? 'success' : 'warning'} />
                </View>
              }
            />
          );
        })
      )}
    </Card>
  );

  return (
    <Screen refreshing={pulling} onRefresh={() => void pull(() => Promise.all([visitorsQ.refetch(), eventsQ.refetch(), ...(canSeeCars && mode === 'cars' ? [carsQ.refetch(), barrierQ.refetch()] : [])]))}>
      <View style={styles.header}>
        {showBack && <IconButton icon="chevronLeft" accessibilityLabel={t('common.back')} onPress={() => router.back()} />}
        <View style={styles.titleBox}>
          <Text variant="title" accessibilityRole="header" numberOfLines={1}>
            {t('kpp.title')}
          </Text>
          <LiveBadge status={live} />
        </View>
        <View style={[styles.counter, { backgroundColor: green.wash }]} testID="kpp-entered">
          <Text variant="caption" tone="muted">
            {t('kpp.entered')}
          </Text>
          <Text variant="heading">{String(passes.entered)}</Text>
        </View>
        <View style={[styles.counter, { backgroundColor: amber.wash }]} testID="kpp-exited">
          <Text variant="caption" tone="muted">
            {t('kpp.exited')}
          </Text>
          <Text variant="heading">{String(passes.exited)}</Text>
        </View>
      </View>
      {canSeeCars && (
        <View style={styles.mode}>
          <Segmented<'guests' | 'cars'>
            testID="kpp-mode"
            options={[
              { value: 'guests', label: t('kpp.modeGuests') },
              { value: 'cars', label: t('kpp.modeCars') },
            ]}
            value={mode}
            onChange={setMode}
          />
        </View>
      )}
      {mode === 'cars' && canSeeCars ? (
        <Bento columns={sizeClass === 'compact' ? 1 : 2}>
          <Bento.Item>
            <KppGuestCarsCard q={carsQ} />
          </Bento.Item>
          <Bento.Item>
            <KppBarrierCard q={barrierQ} />
          </Bento.Item>
        </Bento>
      ) : (
        <Bento columns={sizeClass === 'compact' ? 1 : 2}>
          <Bento.Item>{guests}</Bento.Item>
          <Bento.Item>{passesCard}</Bento.Item>
        </Bento>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, paddingBottom: 12 },
  flex: { flex: 1 },
  titleBox: { flex: 1, alignItems: 'flex-start', gap: 4 },
  counter: { borderRadius: radii.md, paddingHorizontal: 12, paddingVertical: 6, alignItems: 'center', minWidth: 64 },
  filter: { marginTop: 10, marginBottom: 6 },
  groupHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 10, marginBottom: 2 },
  groupTitle: {  },
  guest: { borderRadius: radii.md, paddingHorizontal: 4 },
  right: { alignItems: 'flex-end', gap: 4 },
  time: { fontVariant: ['tabular-nums'] },
  mode: { marginBottom: 12 },
  carGroup: { borderRadius: radii.md, marginVertical: 4, paddingBottom: 2 },
  carGroupHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingTop: 8, paddingBottom: 4 },
  carCount: { marginLeft: 'auto' },
  carMembers: { marginLeft: 12, borderLeftWidth: 2 },
  selectedRow: { marginBottom: 6 },
});
