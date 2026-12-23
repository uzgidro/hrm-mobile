// v3 Monitoring — web v2 `pages/MonitoringPage.tsx` ning mobil shakli: bugungi 4
// ko'rsatkich, kechikkanlar (bugun), ko'p kechikadiganlar (oy), bugungi mehmonlar.
// Kechikish kartalari faqat `canSeeLateness` (v2) bo'lsa — aks holda so'rov ham yo'q.
// Filial — `utils/userBranch` (kiosk: `multi_modal_user`, admin: `admin`, xodim: bo'lim/asosiy).
// Global (master-admin / ministr) yoki ko'p filialli hisobga ekranning o'zida tanlagich —
// v2 buni sarlavhadagi `BranchSelector` bilan qiladi. Filial aniqlanmasa hech narsa so'ralmaydi.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { IconName } from '@/components/Icon';
import type { ModuleTintKey } from '@/theme/tokens';
import { useAuthStore } from '@/store/authStore';
import { isGuestCard, isPass, passInBranch } from '@/lib/liveSocket';
import { useLiveSocket } from '@/lib/useLiveSocket';
import { usePull } from '@/lib/usePull';
import { useThrottled } from '@/lib/useThrottled';
import { LiveBadge } from '@/components/LiveBadge';
import { canSeeLateness } from '@/utils/roles';
import {
  defaultGlobalBranchId,
  hasGlobalBranchScope,
  needsBranchPicker,
  primaryBranchId,
  userBranchIds,
} from '@/utils/userBranch';
import { PickerModal } from '@/components/PickerModal';
import { useBreakpoint } from '@/utils/responsive';
import {
  Avatar,
  Badge,
  Bento,
  Card,
  EmptyState,
  ErrorState,
  Button,
  IconButton,
  ListRow,
  Screen,
  SelectField,
  Skeleton,
  StatTile,
  Text,
} from '@/ui';
import {
  frequentLateQuery,
  lateEmployeesQuery,
  monitoringBranchesQuery,
  monitoringMainQuery,
  visitorPassesQuery,
} from '../api/queries';

const TOTALS_MS = 30_000;
/** How often the screen asks while the live socket is down. */
const DOWN_POLL_MS = 30_000;

export default function MonitoringScreen({ showBack = false }: { showBack?: boolean } = {}) {
  const { t } = useTranslation();
  const { sizeClass } = useBreakpoint();
  const user = useAuthStore((s) => s.user);
  const [picked, setPicked] = useState<number | null>(null);
  // Kech qolganlar: avval 20 ta, «Barchasini ko'rsatish» bilan hammasi (ilgari 20 dan keyingisi ko'rinmasdi).
  const [lateAll, setLateAll] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const own = userBranchIds(user);
  const global = hasGlobalBranchScope(user);
  const showPicker = needsBranchPicker(user);
  const branchesQ = useQuery(monitoringBranchesQuery(showPicker));
  // O'z filiali yo'q global hisob — v2 `useBranchInit` kabi bosh filial (ro'yxat kelgach).
  const seeded = global && branchesQ.isFetched ? defaultGlobalBranchId(branchesQ.data) : undefined;
  const branchId = picked ?? primaryBranchId(user) ?? seeded;
  const branchName = (id: number) => branchesQ.data?.find((b) => b.id === id)?.name || `#${id}`;
  const pickerIds = global ? (branchesQ.data ?? []).map((b) => b.id) : own;
  const lateness = canSeeLateness(user);
  const today = dayjs().format('YYYY-MM-DD');

  // A pass is a hint to ask the server again, never a verdict of its own: the totals and the
  // late list are heavy, so at most once in half a minute; the guests' list right away.
  const queryClient = useQueryClient();
  const { pulling, pull } = usePull();
  const reloadTotals = useThrottled(() => {
    void queryClient.invalidateQueries({ queryKey: ['monitoring', 'main'] });
    void queryClient.invalidateQueries({ queryKey: ['monitoring', 'late'] });
  }, TOTALS_MS, 2_000);
  const reloadGuests = useThrottled(() => void queryClient.invalidateQueries({ queryKey: ['monitoring', 'visitors'] }), 700);
  const live = useLiveSocket(branchId != null, {
    message: (m) => {
      if (isGuestCard(m)) return reloadGuests();
      if (!isPass(m) || !passInBranch(m, branchId)) return;
      reloadTotals();
      if (m.visitor_id) reloadGuests();
    },
    resync: () => {
      reloadTotals();
      reloadGuests();
    },
  });
  const poll = live === 'down' ? { refetchInterval: DOWN_POLL_MS } : {};

  const main = useQuery({ ...monitoringMainQuery(branchId, today), ...poll });
  const late = useQuery({ ...lateEmployeesQuery(branchId, lateness), ...poll });
  const frequent = useQuery(frequentLateQuery(branchId, today, lateness));
  const guests = useQuery({ ...visitorPassesQuery(branchId, today), ...poll });

  const header = (
    <View style={styles.header}>
      {showBack && <IconButton icon="chevronLeft" accessibilityLabel={t('common.back')} onPress={() => router.back()} />}
      <Text variant="title" accessibilityRole="header" numberOfLines={1} style={styles.title}>
        {t('monitoring.title')}
      </Text>
      <LiveBadge status={live} />
    </View>
  );

  const branchSelect = showPicker ? (
    <View style={styles.branch}>
      <SelectField
        testID="mon-branch"
        label={t('monitoring.branch')}
        value={branchId != null ? branchName(branchId) : ''}
        placeholder={t('monitoring.pickBranch')}
        icon="building"
        onPress={() => setPickerOpen(true)}
      />
    </View>
  ) : null;

  const branchPicker = pickerOpen ? (
    <PickerModal
      avatars={false}
      visible
      title={t('monitoring.branch')}
      options={pickerIds.map((id) => ({ value: id, label: branchName(id) }))}
      loading={branchesQ.isFetching}
      selected={branchId ?? null}
      onClose={() => setPickerOpen(false)}
      onSelect={(id) => {
        setPicked(id);
        setPickerOpen(false);
      }}
    />
  ) : null;

  if (branchId == null) {
    return (
      <Screen scroll={false}>
        {header}
        {branchSelect}
        {branchesQ.isPending && showPicker ? (
          <Skeleton height={120} />
        ) : (
          <EmptyState
            title={t('monitoring.noBranch')}
            message={showPicker ? t('monitoring.noBranchHint') : undefined}
          />
        )}
        {branchPicker}
      </Screen>
    );
  }

  const s = main.data ?? {};
  const tileDefs: { id: string; label: string; value: number; icon: IconName; tint: ModuleTintKey }[] = [
        { id: 'mon-total', label: t('monitoring.totalEmployees'), value: s.total_employees_count ?? 0, icon: 'users', tint: 'violet' },
        { id: 'mon-present', label: t('monitoring.presentToday'), value: s.present_employees_count ?? 0, icon: 'check', tint: 'green' },
        { id: 'mon-late', label: t('monitoring.lateToday'), value: s.late_employees_count ?? 0, icon: 'clock', tint: 'amber' },
        { id: 'mon-absent', label: t('monitoring.absentToday'), value: s.absent_employees_count ?? 0, icon: 'close', tint: 'pink' },
  ];
  // Birinchi yuklash xatosi — 4 ta 0 «haqiqiy ma'lumot»dek ko'rinmasin (kiosk ekrani).
  const tiles = main.isError ? (
    <ErrorState onRetry={() => main.refetch()} />
  ) : (
    <View style={styles.tiles}>
      {tileDefs.map((x) => (
        <View key={x.id} style={{ flexBasis: sizeClass === 'compact' ? '47%' : '23%', flexGrow: 1 }}>
          <StatTile testID={x.id} label={x.label} value={x.value} icon={x.icon} tint={x.tint} />
        </View>
      ))}
    </View>
  );

  const lateCard = lateness ? (
    <Card title={t('monitoring.lateLive')} icon="clock" tint="amber">
      {late.isError ? (
        <ErrorState onRetry={() => late.refetch()} />
      ) : late.isPending ? (
        <Skeleton height={120} />
      ) : (late.data ?? []).length === 0 ? (
        <Text variant="caption" tone="subtle">
          {t('monitoring.noLateToday')}
        </Text>
      ) : (
        <>
        {(late.data ?? []).slice(0, lateAll ? undefined : 20).map((r) => {
          const name = r.employee?.legal_name ?? '—';
          return (
            <ListRow
              key={`${r.employee_id}-${r.happen_time}`}
              title={name}
              subtitle={r.employee?.job_position?.name ?? r.employee?.department?.name ?? undefined}
              left={<Avatar name={name} uri={r.employee?.photo_path} thumb={r.employee?.photo_thumb_path} size={34} />}
              right={
                <View style={styles.right}>
                  <Text variant="label" style={styles.time}>
                    {dayjs(r.happen_time).format('HH:mm')}
                  </Text>
                  <Badge label={t('monitoring.lateMinutes', { count: r.late_minutes })} tone="warning" />
                </View>
              }
            />
          );
        })}
        {!lateAll && (late.data ?? []).length > 20 && (
          <Button
            testID="monitoring-late-all"
            label={t('common.showAllCount', { count: (late.data ?? []).length })}
            variant="link"
            onPress={() => setLateAll(true)}
          />
        )}
        </>
      )}
    </Card>
  ) : null;

  const frequentCard = lateness ? (
    <Card title={t('monitoring.frequentLate')} icon="chart" tint="pink">
      {frequent.isError ? (
        <ErrorState onRetry={() => frequent.refetch()} />
      ) : frequent.isPending ? (
        <Skeleton height={100} />
      ) : (frequent.data ?? []).length === 0 ? (
        <Text variant="caption" tone="subtle">
          {t('monitoring.noLate')}
        </Text>
      ) : (
        (frequent.data ?? []).map((r, i) => {
          const name = r.employee_name ?? '—';
          return (
            <ListRow
              key={r.employee_id ?? i}
              title={name}
              subtitle={r.job_position_name ?? r.department_name ?? undefined}
              left={<Avatar name={name} uri={r.photo_path} thumb={r.photo_thumb_path} size={34} />}
              right={<Badge label={t('monitoring.lateCount', { count: r.late_count ?? 0 })} tone="danger" />}
            />
          );
        })
      )}
    </Card>
  ) : null;

  const guestsCard = (
    <Card title={t('monitoring.guestsLive')} icon="guest" tint="drop">
      {guests.isError ? (
        <ErrorState onRetry={() => guests.refetch()} />
      ) : guests.isPending ? (
        <Skeleton height={100} />
      ) : (guests.data ?? []).length === 0 ? (
        <Text variant="caption" tone="subtle">
          {t('monitoring.noGuests')}
        </Text>
      ) : (
        (guests.data ?? []).map((e, i) => {
          const name = e.visitor?.legal_name ?? '—';
          const entrance = e.direction_type === 'entrance';
          return (
            <ListRow
              key={String(e.event_id ?? e.id ?? i)}
              title={name}
              subtitle={e.turnstile?.display_name || e.turnstile?.acs_dev_name || undefined}
              left={<Avatar name={name} uri={e.visitor?.photo_path} thumb={e.visitor?.photo_thumb_path} size={34} />}
              right={
                <View style={styles.right}>
                  <Text variant="label" style={styles.time}>
                    {e.happen_time ? dayjs(e.happen_time).format('HH:mm') : '—'}
                  </Text>
                  <Badge label={entrance ? t('monitoring.entered') : t('monitoring.exited')} tone={entrance ? 'success' : 'warning'} />
                </View>
              }
            />
          );
        })
      )}
    </Card>
  );

  return (
    <Screen
      refreshing={pulling}
      onRefresh={() => void pull(() => Promise.all([main.refetch(), late.refetch(), frequent.refetch(), guests.refetch()]))}
    >
      {header}
      {branchSelect}
      {tiles}
      <View style={styles.gap} />
      <Bento>
        {lateCard ? <Bento.Item>{lateCard}</Bento.Item> : null}
        <Bento.Item>{guestsCard}</Bento.Item>
        {frequentCard ? <Bento.Item>{frequentCard}</Bento.Item> : null}
      </Bento>
      {branchPicker}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { flexShrink: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 8, paddingBottom: 12 },
  branch: { marginBottom: 12 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gap: { height: 12 },
  right: { alignItems: 'flex-end', gap: 4 },
  time: { fontVariant: ['tabular-nums'] },
});
