// Guest car requests (web v2 ParkingTab «guests»): the barrier manager approves or rejects them.
import React, { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { AccessDenied } from '@/components/AccessDenied';
import { FormInput } from '@/components/FormInput';
import { confirm } from '@/lib/confirm';
import { flattenPages } from '@/lib/pagedList';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/store/authStore';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Screen, Segmented, Sheet, Skeleton, Text } from '@/ui';
import { guestCarsInfinite, useDecideGuestCar } from '../api/guestCars';
import { PlateChip } from '../components/FleetBits';
import {
  canDecideGuestCars,
  GUEST_CAR_FILTERS,
  guestCarActions,
  type GuestCarFilter,
  type GuestCarRequest,
  type GuestCarStatus,
} from '../utils/guestCars';

const TONE: Record<GuestCarStatus, 'warning' | 'success' | 'danger'> = { pending: 'warning', approved: 'success', rejected: 'danger' };
const fmt = (iso: string | null) => (iso ? dayjs(iso).format('DD.MM.YYYY HH:mm') : '—');

export default function GuestCarsScreen() {
  const { t } = useTranslation();
  const allowed = canDecideGuestCars(useAuthStore((s) => s.user));
  const [filter, setFilter] = useState<GuestCarFilter>('pending');
  const [rejecting, setRejecting] = useState<GuestCarRequest | null>(null);
  const list = useInfiniteQuery(guestCarsInfinite(filter, allowed));
  const decide = useDecideGuestCar();

  if (!allowed) return <AccessDenied title={t('vehicles.guestCars.title')} />;
  const rows = flattenPages(list.data?.pages);

  const approve = async (r: GuestCarRequest) => {
    const ok = await confirm({
      title: t('vehicles.guestCars.approveTitle'),
      message: r.plate_number,
      confirmLabel: t('vehicles.guestCars.approve'),
      cancelLabel: t('common.cancel'),
    });
    if (!ok) return;
    try {
      await decide.mutateAsync({ id: r.id, approve: true });
      toast.success(t('vehicles.guestCars.approved'));
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('errors.generic')));
    }
  };

  const busy = (id: number) => decide.isPending && decide.variables?.id === id;

  return (
    <Screen refreshing={list.isRefetching} onRefresh={() => void list.refetch()} testID="guest-cars-screen">
      <PageHeader title={t('vehicles.guestCars.title')} />
      <Segmented<GuestCarFilter>
        testID="guest-cars-filter"
        options={GUEST_CAR_FILTERS.map((x) => ({ value: x, label: t(`vehicles.guestCars.status_${x}`) }))}
        value={filter}
        onChange={setFilter}
      />
      <View style={styles.list}>
        {list.isError && !list.data ? (
          <ErrorState onRetry={() => list.refetch()} />
        ) : list.isPending ? (
          <Skeleton height={220} />
        ) : rows.length === 0 ? (
          <EmptyState title={t('vehicles.guestCars.empty')} />
        ) : (
          rows.map((r) => {
            const can = guestCarActions(r.status, allowed);
            const riders = (r.passengers ?? []).map((p) => p.legal_name).filter(Boolean);
            return (
              <Card key={r.id} testID={`guest-car-${r.id}`}>
                <View style={styles.body}>
                  <View style={styles.head}>
                    <PlateChip plate={r.plate_number} />
                    <Text variant="label" style={styles.flex}>
                      {r.vehicle_model ?? ''}
                    </Text>
                    <Badge label={t(`vehicles.guestCars.status_${r.status}`)} tone={TONE[r.status]} />
                  </View>
                  <Text variant="body">{[r.visitor_name, r.visitor_organization].filter(Boolean).join(' · ')}</Text>
                  {riders.length > 0 && (
                    <Text variant="caption" tone="muted">
                      {t('vehicles.guestCars.passengers', { names: riders.join(', ') })}
                    </Text>
                  )}
                  <Text variant="caption" tone="muted">
                    {fmt(r.valid_from)} — {fmt(r.valid_until)}
                  </Text>
                  {!!r.host_employee_name && (
                    <Text variant="caption" tone="muted">
                      {t('vehicles.guestCars.host', { name: r.host_employee_name })}
                    </Text>
                  )}
                  {!!r.host_employee_internal_phone && (
                    <Button
                      variant="link"
                      size="sm"
                      label={r.host_employee_internal_phone}
                      onPress={() => void Linking.openURL(`tel:${r.host_employee_internal_phone}`).catch(() => {})}
                    />
                  )}
                  {!!r.reason && <Text variant="caption">{r.reason}</Text>}
                  {!!(r.decision_note || r.decided_by_name) && (
                    <Text variant="caption" tone="subtle">
                      {[r.decided_by_name, r.decision_note].filter(Boolean).join(': ')}
                    </Text>
                  )}
                  {can.approve && (
                    <Button
                      testID={`guest-car-approve-${r.id}`}
                      label={t('vehicles.guestCars.approve')}
                      icon="check"
                      full
                      loading={busy(r.id) && decide.variables?.approve === true}
                      disabled={busy(r.id)}
                      onPress={() => void approve(r)}
                    />
                  )}
                  {can.reject && (
                    <Button
                      testID={`guest-car-reject-${r.id}`}
                      label={t('vehicles.guestCars.reject')}
                      variant="dangerGhost"
                      full
                      disabled={busy(r.id)}
                      onPress={() => setRejecting(r)}
                    />
                  )}
                </View>
              </Card>
            );
          })
        )}
        {list.hasNextPage && (
          <Button
            testID="guest-cars-more"
            label={t('vehicles.guestCars.more')}
            variant="soft"
            loading={list.isFetchingNextPage}
            onPress={() => void list.fetchNextPage()}
          />
        )}
      </View>
      {rejecting && <RejectSheet key={rejecting.id} row={rejecting} onClose={() => setRejecting(null)} />}
    </Screen>
  );
}

function RejectSheet({ row, onClose }: { row: GuestCarRequest; onClose: () => void }) {
  const { t } = useTranslation();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const decide = useDecideGuestCar();

  const submit = async () => {
    if (!note.trim()) return setError(t('vehicles.guestCars.reasonRequired'));
    try {
      await decide.mutateAsync({ id: row.id, approve: false, note });
      toast.success(t('vehicles.guestCars.rejected'));
      onClose();
    } catch (e) {
      setError(getApiErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <Sheet visible onClose={onClose} title={t('vehicles.guestCars.rejectTitle')} scroll>
      <Text variant="caption" tone="muted">
        {row.plate_number}
      </Text>
      <FormInput
        testID="guest-car-reason"
        label={t('vehicles.guestCars.reason')}
        value={note}
        onChangeText={(v) => {
          setNote(v);
          setError(null);
        }}
        multiline
        required
        maxLength={2000}
        error={error ?? undefined}
      />
      <Button testID="guest-car-reject-send" label={t('vehicles.guestCars.reject')} variant="danger" full loading={decide.isPending} onPress={() => void submit()} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10, marginTop: 12 },
  body: { gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  flex: { flex: 1 },
});
