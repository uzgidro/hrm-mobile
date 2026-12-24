// Stays list for the registrar and the room keeper: web-style filters (status, guest type, room,
// date, search, left early), real pagination, «new booking» / «guest arrived» for the registrar and a
// bulk check-in of booked rows (registrar + room keeper).
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChipScroll } from '@/components/ChipScroll';
import { Icon } from '@/components/Icon';
import { ListFilterBar } from '@/components/ListFilterBar';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useTheme } from '@/theme/ThemeProvider';
import { useAuthStore } from '@/store/authStore';
import { Badge, Button, Chip, EmptyState, IconButton, ListRow, PageHeader, Screen, Text } from '@/ui';
import { checkIn } from '../api/mutations';
import { BulkToolbar, useBulkAvailable, useSelection } from '../bulk';
import { roomsQuery, sanKeys, staysInfinite, type StayFilter } from '../api/queries';
import { BookingSheet } from '../components/BookingSheet';
import { StayMoneyLine, TypeBadge } from '../components/GuestParts';
import { Denied, PagedBlock, useSanAccess } from '../components/common';
import { DateField } from '../components/forms';
import { warningText } from '../simple/warnings';
import { warningsOf } from '../simple/utils';
import { useSimpleAvailable } from '../simple/useSimpleAvailable';
import { GUEST_TYPES, type StayFull } from '../types';
import { bookingIssues, canSeeManagement } from '../utils/management';
import { runBulkWithChoice } from '../utils/stayChoice';
import { useStayChoice } from '../components/StayChoiceSheet';
import { canSanWrite, fmtDate, sanErrorMessage, stayTone, roomLabel } from '../utils/sanatorium';

type F = 'all' | 'booked' | 'checked_in' | 'checked_out' | 'left_early' | 'cancelled';
const FILTERS: F[] = ['all', 'booked', 'checked_in', 'checked_out', 'left_early', 'cancelled'];

export default function BookingsScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { colors: c } = useTheme();
  const allowed = useSanAccess('registrar', 'room_keeper');
  const user = useAuthStore((s) => s.user);
  const registrar = canSanWrite(user, 'registrar');
  const canBulk = canSanWrite(user, 'registrar', 'room_keeper');
  const simple = useSimpleAvailable(allowed && registrar);
  const [f, setF] = useState<F>('all');
  // Opened from a number on the management's dashboard: the list holds exactly those stays until the chip is closed.
  const params = useLocalSearchParams<{ issue?: string }>();
  const issues = bookingIssues(user);
  const [issue, setIssue] = useState<string | null>(() => (issues.includes(params.issue ?? '') ? params.issue! : null));
  const [term, setTerm] = useState('');
  const [type, setType] = useState<string | null>(null);
  const [roomId, setRoomId] = useState<number | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const sel = useSelection(`${term}|${f}|${type}|${roomId}|${date}|${issue}`);
  const selecting = sel.on;
  const picked = sel.ids;
  // With the Excel tools (registrar, server knows them) every row can be picked for bulk edit; otherwise
  // only booked rows can be picked, for the bulk check-in (also the room keeper's).
  const tools = useBulkAvailable(allowed && registrar);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const choice = useStayChoice();
  const q = useDebouncedValue(term);
  const rooms = useQuery(roomsQuery(allowed));
  const early = f === 'left_early';
  const filter: StayFilter = {
    ...(q.trim() ? { q: q.trim() } : {}),
    ...(early ? { left_early: true } : f !== 'all' ? { status: f } : {}),
    ...(type ? { guest_type: type } : {}),
    ...(roomId ? { room_id: roomId } : {}),
    ...(date ? { on_date: date } : {}),
    ...(issue ? { issue } : {}),
  };
  const list = useInfiniteQuery(staysInfinite(filter, allowed));
  if (!allowed) return <Denied />;
  const rows: StayFull[] = list.data?.pages.flatMap((p) => p.items) ?? [];
  const bookedIds = rows.filter((r) => r.status === 'booked').map((r) => r.id);

  const toggle = sel.toggle;
  const stopSelect = sel.stop;
  const checkInIds = rows.filter((r) => r.status === 'booked' && picked.includes(r.id)).map((r) => r.id);
  const bulkCheckIn = async () => {
    if (progress || checkInIds.length === 0) return;
    if (!(await confirm({ title: t('sanGuests.bulkCheckIn'), message: t('sanFlow.bulk.ask', { n: checkInIds.length }), confirmLabel: t('sanGuests.bulkCheckIn'), cancelLabel: t('common.cancel') }))) return;
    const names = new Map(rows.map((r) => [r.id, r.guest?.full_name ?? `#${r.id}`]));
    setProgress({ done: 0, total: checkInIds.length });
    const res = await runBulkWithChoice(checkInIds, (id, body) => checkIn({ id, body }), (e) => sanErrorMessage(e, t('errors.generic')), choice.ask, (done, total) => setProgress({ done, total }));
    setProgress(null);
    void qc.invalidateQueries({ queryKey: sanKeys.all });
    // One toast per distinct warning (room not ready, room full ...), not one per stay.
    const texts = new Set(res.warnings.flatMap((w) => warningsOf(w)).filter((w) => w.code !== 'debt' && w.code !== 'overpaid').map(warningText));
    texts.forEach((x) => toast.info(x, 8000));
    if (res.ok.length > 0) toast.success(t('sanGuests.bulkDone', { count: res.ok.length }));
    if (res.failed.length > 0) {
      const list = res.failed.map((x) => `${names.get(x.id)}: ${x.error}`).join('; ');
      toast.error(t('sanGuests.bulkFailed', { count: res.failed.length, list }), 10000);
    }
    // Failed ones stay selected so the keeper can retry after fixing the room.
    sel.setAll(res.failed.map((x) => x.id));
    if (res.failed.length === 0) stopSelect();
  };

  return (
    <Screen refreshing={list.isRefetching} onRefresh={() => void list.refetch()} testID="sanatorium-bookings-screen">
      <PageHeader
        title={t('sanatorium.nav.bookings')}
        right={
          registrar ? (
            <View style={styles.headRight}>
              {simple && <Button testID="booking-arrive" label={t('sanGuests.arrived')} icon="check" size="sm" onPress={() => router.push('/sanatorium-arrive')} />}
              {simple ? (
                // Beside the main button a second worded one pushed the row over the back button.
                <IconButton testID="booking-add" icon="plus" accessibilityLabel={t('sanatorium.add')} onPress={() => setBooking(true)} />
              ) : (
                <Button testID="booking-add" label={t('sanatorium.add')} icon="plus" size="sm" onPress={() => setBooking(true)} />
              )}
            </View>
          ) : undefined
        }
      />
      <ListFilterBar
        flush
        testID="bf"
        search={term}
        onSearch={setTerm}
        placeholder={t('sanatorium.guestSearch')}
        groups={[
          ...(!early && issues.length > 0
            ? [{ key: 'issue', title: t('sanMgmt.attention.title'), allValue: '', value: issue ?? '', options: issues.map((k) => ({ value: k as string, label: t(`sanMgmt.attention.${k}`) })), onChange: (v: string) => setIssue(v || null) }]
            : []),
          { key: 'type', title: t('sanatorium.guestTypeLabel'), allValue: '', value: type ?? '', options: GUEST_TYPES.map((g) => ({ value: g as string, label: t(`sanatorium.guestType.${g}`) })), onChange: (v) => setType(v || null) },
          { key: 'room', title: t('sanatorium.room'), allValue: '', value: roomId ? String(roomId) : '', options: (rooms.data ?? []).map((r) => ({ value: String(r.id), label: roomLabel(r) })), onChange: (v) => setRoomId(v ? Number(v) : null) },
          { key: 'date', title: t('sanatorium.onDate'), allValue: '', value: date ?? '', valueLabel: date ? fmtDate(date) : undefined, options: [], onChange: (v) => setDate(v || null), control: <DateField label={t('sanatorium.onDate')} value={date} onChange={setDate} testID="bf-date" /> },
        ]}
      />
      <ChipScroll bleed contentContainerStyle={styles.chips}>
        {FILTERS.map((x) => (
          <Chip
            key={x}
            testID={`bf-${x}`}
            label={t(`sanatorium.filter.${x}`)}
            selected={f === x}
            onPress={() => {
              setF(x);
              // The left-early view has no attention filter (web resets it too).
              if (x === 'left_early') setIssue(null);
            }}
          />
        ))}
      </ChipScroll>
      {tools && (
        <BulkToolbar
          entity="bookings"
          sel={sel}
          allIds={rows.map((r) => r.id)}
          filter={filter}
          extra={
            <View style={styles.bulk} testID="bulk-bar">
              {progress && <Text variant="label" testID="bulk-progress">{t('sanGuests.bulkProgress', { done: progress.done, total: progress.total })}</Text>}
              <Button testID="bulk-checkin" label={t('sanGuests.bulkCheckIn')} icon="check" variant="soft" full disabled={checkInIds.length === 0} loading={!!progress} onPress={() => void bulkCheckIn()} />
              {checkInIds.length === 0 && <Text variant="caption" tone="muted" testID="bulk-checkin-reason">{t('sanBulk.noBooked')}</Text>}
            </View>
          }
        />
      )}
      {!tools && canBulk && bookedIds.length > 0 && (
        <View style={styles.selectBar}>
          {selecting ? (
            <>
              <Text variant="label" testID="bulk-count">{t('sanGuests.selected', { count: picked.length })}</Text>
              <Button testID="bulk-all" label={t('sanGuests.selectAll')} variant="link" size="sm" onPress={() => sel.setAll(bookedIds)} />
              <Button testID="bulk-cancel" label={t('common.cancel')} variant="link" size="sm" onPress={stopSelect} />
            </>
          ) : (
            <Button testID="bulk-select" label={t('sanGuests.select')} icon="checklist" variant="soft" size="sm" onPress={sel.start} />
          )}
        </View>
      )}
      <PagedBlock query={list}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title={t('sanatorium.noStays')} />
          ) : (
            <View style={styles.stack} testID="bookings-list">
              {items.map((s) => {
                const booked = s.status === 'booked' || tools;
                const on = picked.includes(s.id);
                return (
                  <ListRow
                    key={s.id}
                    pressable
                    testID={`booking-${s.id}`}
                    title={s.guest?.full_name ?? '—'}
                    subtitle={[`${fmtDate(s.planned_from)} → ${fmtDate(s.planned_to)}`, s.room ? `${t('sanatorium.room')} ${roomLabel(s.room)}` : t('sanatorium.noRoom')].filter(Boolean).join(' · ')}
                    left={
                      selecting && booked ? (
                        <Pressable
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: on }}
                          onPress={() => toggle(s.id)}
                          hitSlop={8}
                          testID={`booking-check-${s.id}`}
                          style={[styles.box, { borderColor: on ? c.brand : c.border, backgroundColor: on ? c.brand : c.surface }]}
                        >
                          {on && <Icon name="check" size={14} color={c.fgOnBrand} />}
                        </Pressable>
                      ) : undefined
                    }
                    below={
                      <View style={styles.meta}>
                        <View style={styles.badges}>
                          <TypeBadge type={s.guest_type} testID={`booking-type-${s.id}`} />
                        </View>
                        {early && (
                          <Text variant="caption" tone="muted" testID={`booking-early-${s.id}`}>
                            {t('sanGuests.earlyDate')}: {fmtDate(s.early_leave_date)}{s.early_leave_reason ? ` · ${s.early_leave_reason}` : ''}
                          </Text>
                        )}
                        {(registrar || canSeeManagement(user)) && <StayMoneyLine id={s.id} total={s.total_amount} debt={s.debt} status={s.payment_status} />}
                      </View>
                    }
                    right={<Badge label={t(`sanatorium.stayStatus.${s.status}`)} tone={stayTone(s.status)} />}
                    chevron={!selecting}
                    onPress={() => (selecting ? (booked ? toggle(s.id) : undefined) : router.push({ pathname: '/sanatorium-stay', params: { id: String(s.id) } }))}
                  />
                );
              })}
            </View>
          )
        }
      </PagedBlock>
      {selecting && !tools && (
        <View style={styles.bulk} testID="bulk-bar">
          {progress && <Text variant="label" testID="bulk-progress">{t('sanGuests.bulkProgress', { done: progress.done, total: progress.total })}</Text>}
          <Button
            testID="bulk-checkin"
            label={t('sanGuests.bulkCheckIn')}
            icon="check"
            full
            disabled={picked.length === 0}
            loading={!!progress}
            onPress={() => void bulkCheckIn()}
          />
        </View>
      )}
      {choice.sheet}
      <BookingSheet open={booking ? { guests: [] } : null} onClose={() => setBooking(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  headRight: { flexDirection: 'row', gap: 8 },
  chips: { paddingVertical: 10 },
  stack: { gap: 8, marginTop: 8, marginBottom: 8 },
  selectBar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  bulk: { gap: 6, marginVertical: 8 },
  meta: { gap: 3, marginTop: 2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
