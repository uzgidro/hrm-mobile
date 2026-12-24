// Everyone who passes the gates, as it happens (web v2 LiveFeed; the same source,
// `day-board?latest=-1`): search, direction, «inside now», department, guests, phone marks, day.
// A row opens the photo of the pass, the place and the map. Stands alone (`/jonli-tashrif`) or
// as the first part of the «Attendance» tab (`embedded`) for those who watch the branch.
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SearchBox } from '@/components/SearchBox';
import { ChipScroll } from '@/components/ChipScroll';
import { PickerModal } from '@/components/PickerModal';
import { BranchSwitcher } from '@/components/BranchSwitcher';
import { LiveBadge } from '@/components/LiveBadge';
import { getApiErrorMessage } from '@/api/errors';
import { monthName, weekdayName } from '@/i18n/dates';
import { useActiveBranchId } from '@/lib/useActiveBranch';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { Card, Chip, EmptyState, ErrorState, IconButton, Segmented, Skeleton, StatTile, Text } from '@/ui';
import { GroupRow } from '@/ui/GroupedList';
import { useTabBarInset } from '@/ui/shellStore';
import { WEB_PAN_Y } from '@/ui/webText';
import { useDayFeed } from '../hooks/useDayFeed';
import { type BoardEvent } from '../utils/attendanceBoard';
import { feedDepartments, filterFeed, NO_FILTER, type FeedDir, type FeedFilter } from '../utils/feedFilter';
import { LiveEventRow } from '../components/leader/LiveEventRow';

const ALL = -1;

export default function LiveFeedScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const { t } = useTranslation();
  const branchId = useActiveBranchId();
  const bottom = useTabBarInset();
  // `?day=YYYY-MM-DD` — bildirishnoma/havoladan aniq kunni ochish uchun (bo'lmasa bugun).
  const params = useLocalSearchParams<{ day?: string }>();
  const [day, setDay] = useState(() =>
    typeof params.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params.day) && !dayjs(params.day).isAfter(dayjs(), 'day')
      ? params.day
      : dayjs().format('YYYY-MM-DD'),
  );
  const [filter, setFilter] = useState<FeedFilter>(NO_FILTER);
  const [picking, setPicking] = useState(false);
  const set = (x: Partial<FeedFilter>) => setFilter((f) => ({ ...f, ...x }));
  const search = useDebouncedValue(filter.search, 200);
  const isToday = day === dayjs().format('YYYY-MM-DD');
  const { q, events, entries, exits, status } = useDayFeed(branchId, day, isToday);

  const rows = useMemo(() => filterFeed(events, { ...filter, search }), [events, filter, search]);
  const departments = useMemo(() => feedDepartments(events), [events]);
  const department = departments.find((d) => d.value === filter.departmentId);
  const filtered = filter.dir !== 'all' || !!filter.search || filter.departmentId != null || filter.guests || filter.phone;

  const shift = (n: number) => setDay((d) => dayjs(d).add(n, 'day').format('YYYY-MM-DD'));
  const at = dayjs(day);
  const dateLabel = `${at.date()} ${monthName(at.month(), { genitive: true })}, ${weekdayName(at.day())}`;
  const dateNav = (
    <View style={styles.nav}>
      <IconButton icon="chevronLeft" accessibilityLabel={t('dashboard.home.feedPrevDay')} onPress={() => shift(-1)} testID="feed-prev" />
      <IconButton icon="chevronRight" accessibilityLabel={t('dashboard.home.feedNextDay')} disabled={isToday} onPress={() => shift(1)} testID="feed-next" />
    </View>
  );

  const renderItem = useCallback(
    ({ item, index }: { item: BoardEvent; index: number }) => (
      <GroupRow first={index === 0} last={index === rows.length - 1}>
        <View style={styles.row}>
          <LiveEventRow e={item} />
        </View>
      </GroupRow>
    ),
    [rows.length],
  );

  const header = (
    <View style={styles.head}>
      {embedded && (
        <View style={styles.date}>
          <View style={styles.dateText}>
            <View style={styles.dateTitle}>
              <Text variant="heading">{isToday ? t('dashboard.home.today') : dateLabel}</Text>
              {isToday && <LiveBadge status={status} />}
            </View>
            {isToday && (
              <Text variant="caption" tone="muted">
                {dateLabel}
              </Text>
            )}
          </View>
          {dateNav}
        </View>
      )}
      <View style={styles.counters}>
        <StatTile size="row" value={entries} label={t('dashboard.home.entries')} style={styles.counter} testID="feed-entries" />
        <StatTile size="row" value={exits} label={t('dashboard.home.exits')} style={styles.counter} testID="feed-exits" />
      </View>
      <SearchBox value={filter.search} onChangeText={(v) => set({ search: v })} placeholder={t('dashboard.home.feedSearch')} testID="feed-search" />
      <Segmented<FeedDir>
        testID="feed-dir"
        value={filter.dir}
        onChange={(dir) => set({ dir })}
        options={[
          { value: 'all', label: t('dashboard.home.feedAll') },
          { value: 'in', label: t('dashboard.home.feedIn') },
          { value: 'out', label: t('dashboard.home.feedOut') },
          { value: 'inside', label: t('dashboard.home.feedInside') },
        ]}
      />
      <ChipScroll contentContainerStyle={styles.chips}>
        {(departments.length > 1 || filter.departmentId != null) && (
          <Chip
            testID="feed-department"
            label={department?.label ?? t('dashboard.home.feedDepartment')}
            selected={filter.departmentId != null}
            oneLine
            onPress={() => setPicking(true)}
          />
        )}
        <Chip testID="feed-guests" label={t('dashboard.home.feedGuests')} selected={filter.guests} onPress={() => set({ guests: !filter.guests })} />
        <Chip testID="feed-phone" label={t('dashboard.home.feedPhone')} selected={filter.phone} onPress={() => set({ phone: !filter.phone })} />
        {filtered && <Chip testID="feed-clear" label={t('attendance.showAll')} onPress={() => setFilter(NO_FILTER)} />}
      </ChipScroll>
      {embedded && <BranchSwitcher />}
    </View>
  );

  const body = q.isError && !q.data ? (
    <ErrorState gutter message={getApiErrorMessage(q.error, t('errors.refreshFailed'))} onRetry={() => q.refetch()} />
  ) : (
    <FlatList
      testID="feed-list"
      style={WEB_PAN_Y}
      data={q.isPending ? [] : rows}
      keyExtractor={(e, i) => String(e.id ?? i)}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListEmptyComponent={
        q.isPending ? (
          <Skeleton height={240} radius={24} />
        ) : (
          <Card>
            <EmptyState title={filtered ? t('common.noMatch') : t('dashboard.home.feedEmpty')} />
          </Card>
        )
      }
      contentContainerStyle={[styles.content, { paddingBottom: bottom || 32 }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      initialNumToRender={20}
      maxToRenderPerBatch={30}
      windowSize={11}
      removeClippedSubviews
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
    />
  );
  const picker = (
    <PickerModal
      visible={picking}
      avatars={false}
      title={t('dashboard.home.feedDepartment')}
      options={[{ value: ALL, label: t('dashboard.home.feedAllDepartments') }, ...departments]}
      selected={filter.departmentId ?? ALL}
      onClose={() => setPicking(false)}
      onSelect={(v) => {
        set({ departmentId: v === ALL ? null : v });
        setPicking(false);
      }}
    />
  );

  if (embedded) {
    return (
      <View style={styles.flex}>
        {body}
        {picker}
      </View>
    );
  }
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.flex}>
      <ScreenHeader title={t('dashboard.home.live')} subtitle={isToday ? t('dashboard.home.today') : dateLabel} right={dateNav} />
      {body}
      {picker}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 16 },
  head: { gap: 12, paddingTop: 8, paddingBottom: 12 },
  date: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dateText: { flex: 1, minWidth: 0 },
  dateTitle: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4 },
  counters: { flexDirection: 'row', gap: 12 },
  counter: { flex: 1 },
  chips: { gap: 8, paddingVertical: 2 },
  nav: { flexDirection: 'row', gap: 8 },
  row: { paddingHorizontal: 16 },
});
