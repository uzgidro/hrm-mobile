// KPP «Mashinalar» mode — web v2 `KppGuestCars` + `KppCars` port: one card per guest car (plate, people,
// permit window, host) and below it the day's barrier camera log, read-only.
import React from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { Avatar, Badge, Card, EmptyState, ErrorState, ListRow, Skeleton, Text } from '@/ui';
import { PlateChip } from '@/features/vehicles/components/FleetBits';
import type { BarrierEvent, VisitorCarRow } from '../api/queries';
import { carWindowState } from '../utils/kpp';

const fmt = (iso: string | null | undefined) => (iso ? dayjs(iso).format('DD.MM.YYYY HH:mm') : '—');

/** One guest car: plate, status, the people in it (owner first), permit window, host and reason. */
export function CarCard({ r }: { r: VisitorCarRow }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const state = carWindowState(r);
  const pending = r.status === 'pending';
  const people = [
    { id: r.visitor_id, name: r.visitor_name, org: r.visitor_organization, thumb: r.visitor_photo_thumb_path, photo: r.visitor_photo_path, owner: true },
    ...(r.passengers ?? []).map((p) => ({
      id: p.id,
      name: p.legal_name ?? '',
      org: p.organization_name,
      thumb: p.photo_thumb_path,
      photo: p.photo_path,
      owner: false,
    })),
  ];
  return (
    <View
      testID={`kpp-car-${r.id}`}
      style={[
        styles.car,
        { borderColor: pending ? c.warning : c.border, backgroundColor: pending ? c.warningSoft : c.surface },
        pending && styles.dashed,
      ]}
    >
      <View style={styles.carHead}>
        <PlateChip plate={r.plate_number} />
        <View style={styles.flex}>
          {!!r.vehicle_model && (
            <Text variant="label" numberOfLines={1} grow>
              {r.vehicle_model}
            </Text>
          )}
          <Text variant="caption" tone="subtle">
            {t('kpp.carPeople', { count: people.length })}
          </Text>
        </View>
        {pending ? (
          <Badge label={t('kpp.carPending')} tone="danger" />
        ) : (
          <Badge
            label={t(state === 'now' ? 'kpp.carNow' : state === 'soon' ? 'kpp.carSoon' : 'kpp.carLeft')}
            tone={state === 'now' ? 'success' : state === 'soon' ? 'warning' : 'neutral'}
          />
        )}
      </View>
      {people.map((p) => (
        <ListRow
          key={p.id}
          title={p.name || '—'}
          subtitle={p.org || undefined}
          left={<Avatar name={p.name || '?'} uri={p.photo} thumb={p.thumb} size={32} />}
          right={p.owner ? <Badge label={t('kpp.carOwner')} tone="info" /> : undefined}
        />
      ))}
      <View style={styles.dl}>
        <Text variant="caption" tone="muted">
          {t('kpp.carWindow')}: {fmt(r.valid_from)} — {fmt(r.valid_until)}
        </Text>
        {!!r.host_employee_name && (
          <Text variant="caption" tone="muted">
            {t('kpp.host')}: {r.host_employee_name}
            {r.host_employee_internal_phone ? (
              <Text
                variant="caption"
                tone="link"
                onPress={() => void Linking.openURL(`tel:${r.host_employee_internal_phone}`).catch(() => {})}
              >
                {'  ☎ '}
                {r.host_employee_internal_phone}
              </Text>
            ) : null}
          </Text>
        )}
        {!!r.reason && (
          <Text variant="caption" tone="muted" numberOfLines={2}>
            {r.reason}
          </Text>
        )}
      </View>
    </View>
  );
}

type Q<T> = { data: T[] | undefined; isPending: boolean; isError: boolean; refetch: () => unknown };

/** Guest cars card (web v2 `KppGuestCars`); a rejected car is never listed. */
export function KppGuestCarsCard({ q }: { q: Q<VisitorCarRow> }) {
  const { t } = useTranslation();
  const rows = (q.data ?? []).filter((r) => r.status !== 'rejected');
  return (
    <Card title={t('kpp.guestCars')} icon="idcard" tint="green">
      <Text variant="caption" tone="subtle" style={styles.hint}>
        {t('kpp.guestCarsHint')}
      </Text>
      {q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : q.isPending ? (
        <Skeleton height={140} />
      ) : rows.length === 0 ? (
        <EmptyState title={t('kpp.guestCarsEmpty')} />
      ) : (
        <View style={styles.cars}>
          {rows.map((r) => (
            <CarCard key={r.id} r={r} />
          ))}
        </View>
      )}
    </Card>
  );
}

/** The day's barrier camera log, read-only (web v2 `EventsView canManage={false}`, without filters). */
export function KppBarrierCard({ q }: { q: Q<BarrierEvent> }) {
  const { t } = useTranslation();
  const events = q.data ?? [];
  return (
    <Card title={t('kpp.barrierLog')} icon="camera" tint="amber">
      {q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : q.isPending ? (
        <Skeleton height={120} />
      ) : events.length === 0 ? (
        <EmptyState title={t('kpp.barrierEmpty')} message={t('kpp.barrierEmptyHint')} />
      ) : (
        events.map((e) => {
          const entrance = e.direction === 'entrance';
          const sub = [e.owner_name || e.model_name, e.camera_name].filter(Boolean).join(' · ');
          return (
            <ListRow
              key={e.id}
              testID={`kpp-barrier-${e.id}`}
              title={e.plate_number}
              subtitle={sub || undefined}
              left={<PlateChip plate={e.plate_number} small />}
              right={
                <View style={styles.right}>
                  <Text variant="label" style={styles.time}>
                    {dayjs(e.happen_time).format('HH:mm:ss')}
                  </Text>
                  <Badge label={entrance ? t('kpp.barrierIn') : t('kpp.barrierOut')} tone={entrance ? 'success' : 'warning'} />
                  <Badge
                    label={t(e.list_status === 'allow' ? 'kpp.barrierAllow' : e.list_status === 'block' ? 'kpp.barrierBlock' : 'kpp.barrierOther')}
                    tone={e.list_status === 'allow' ? 'success' : e.list_status === 'block' ? 'danger' : 'warning'}
                  />
                </View>
              }
            />
          );
        })
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hint: { marginBottom: 8 },
  cars: { gap: 10 },
  car: { borderWidth: 1, borderRadius: radii.md, padding: 10, gap: 6 },
  dashed: { borderStyle: 'dashed' },
  carHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dl: { gap: 2, marginTop: 4 },
  right: { alignItems: 'flex-end', gap: 4 },
  time: { fontVariant: ['tabular-nums'] },
});
