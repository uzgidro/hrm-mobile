import { useState, useMemo } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Text } from '@/ui/scaled';
import { ChipScroll } from '@/components/ChipScroll';
import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useAuthStore } from '@/store/authStore';
import { pill, glass } from '@/theme/tokens';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { ScreenHeader, HeaderAction } from '@/components/ScreenHeader';
import { PagedList } from '@/components/PagedList';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { EmployeeAvatar } from '@/components/EmployeeAvatar';
import { monthName } from '@/i18n/dates';
import { leaveStatusGroup, leaveStatusKind } from '@/utils/leaveStatus';
import { statusColor } from '@/utils/orderStatus';
import { leavesListQuery } from '../api/queries';
import { leaveTypeLabel } from '../components/LeaveTypeSheet';
import { canManageLeave } from '@/utils/workLeaveScope';
import { useActiveBranchId } from '@/lib/useActiveBranch';
import { ListFilterBar } from '@/components/ListFilterBar';

function statusMeta(status: string, c: ThemeColors, t: TFunction) {
  const group = leaveStatusGroup(status);
  const { fg, bg } = statusColor(leaveStatusKind(status), c);
  if (group === 'approved') return { label: t('leaves.statusApproved'), fg, bg };
  if (group === 'rejected') return { label: t('leaves.statusRejected'), fg, bg };
  return { label: t('leaves.statusPending'), fg, bg };
}

type StatusGroup = 'all' | 'pending' | 'approved' | 'rejected';
const STATUS_CHIPS: { key: StatusGroup; labelKey: string }[] = [
  { key: 'all', labelKey: 'leaves.filterAll' },
  { key: 'pending', labelKey: 'leaves.statusPending' },
  { key: 'approved', labelKey: 'leaves.statusApproved' },
  { key: 'rejected', labelKey: 'leaves.statusRejected' },
];

export default function TeamLeavesScreen() {
  const { user } = useAuthStore();
  const activeBranchId = useActiveBranchId();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { t } = useTranslation();
  const orgBranchId =
    activeBranchId;
  const now = dayjs();
  const thisMonth = now.format('YYYY-MM');
  const [month, setMonth] = useState(thisMonth);
  const [search, setSearch] = useState('');
  const [statusF, setStatusF] = useState<StatusGroup>('all');

  const debouncedSearch = useDebouncedValue(search);
  // Server-paged; month → date_from/date_to (leaves TOUCHING the month, the
  // backend overlap window), status group + search → server params.
  // Scope = web v2: «Mening jamoam» (`supervised=true`, a line manager's direct
  // reports) — or the whole branch for HR / admins. The old role scope sent
  // `assigned_signer=true`, which never matches a request routed to the
  // supervisor without a named signer (QA 2026-10-05: empty list).
  const scope = canManageLeave(user) ? 'branch' : 'team';
  const query = useInfiniteQuery({
    ...leavesListQuery({ scope, branchId: orgBranchId, status: statusF, search: debouncedSearch, month }),
    staleTime: 2 * 60 * 1000,
  });

  const monthOptions = useMemo(() => {
    // The present month first; the year is part of the choice (in January «December» is last year's).
    return [0, 1, 2, 3, 4, 5].map((back) => {
      const m = now.subtract(back, 'month');
      return { value: m.format('YYYY-MM'), label: m.year() === now.year() ? monthName(m.month()) : `${monthName(m.month())} ${m.year()}` };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t]);

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader
        title={t('leaves.teamTitle')}
        right={<HeaderAction icon="plus" accessibilityLabel={t('common.add')} onPress={() => router.push('/create-leave')} color={colors.primaryLight} />}
      />

      <ListFilterBar
        testID="team-leaves-filters"
        search={search}
        onSearch={setSearch}
        placeholder={t('leaves.searchPlaceholder')}
        groups={[{ key: 'month', title: t('leaves.month'), allValue: thisMonth, allLabel: monthOptions[0]?.label, options: monthOptions.slice(1), value: month, onChange: setMonth }]}
      />

      <View style={styles.statusFilterWrapper}>
        <ChipScroll contentContainerStyle={styles.statusRow}>
          {STATUS_CHIPS.map((s) => {
            const active = statusF === s.key;
            return (
              <TouchableOpacity key={s.key} style={[styles.statusChip, active && styles.statusChipActive]} onPress={() => setStatusF(s.key)} activeOpacity={0.7}>
                <Text style={[styles.statusChipText, active && styles.statusChipTextActive]}>{t(s.labelKey)}</Text>
              </TouchableOpacity>
            );
          })}
        </ChipScroll>
      </View>

      <View style={{ flex: 1 }}>
        <PagedList
          query={query}
          keyExtractor={(l) => String(l.id)}
          filtersActive={!!search.trim() || statusF !== 'all' || month !== thisMonth}
          onClearFilters={() => { setSearch(''); setStatusF('all'); setMonth(thisMonth); }}
          contentContainerStyle={styles.content}
          emptyIcon="checklist"
          emptyTitle={t('leaves.emptyLeaves')}
          renderItem={(leave) => {
            const st = statusMeta(leave.status, colors, t);
            const sameDay = dayjs(leave.start_date).format('DD.MM.YYYY') === dayjs(leave.end_date).format('DD.MM.YYYY');
            return (
              <TouchableOpacity style={styles.card}
                onPress={() => router.push({ pathname: '/leave-detail', params: { id: leave.id } })} activeOpacity={0.8}>
                {leave.employee && (
                  <View style={styles.empRow}>
                    <EmployeeAvatar emp={leave.employee} size={30} />
                    <Text style={styles.empName} numberOfLines={1} grow>{leave.employee.legal_name}</Text>
                  </View>
                )}
                <View style={styles.cardTop}>
                  <Text style={styles.categoryName} numberOfLines={2}>{leave.type ? leaveTypeLabel(t, leave.type) : t('leaves.typeFallback')}</Text>
                  <View style={[styles.badge, { backgroundColor: st.bg }]}>
                    <Text style={[styles.badgeText, { color: st.fg }]}>{st.label}</Text>
                  </View>
                </View>
                <View style={styles.dateRow}>
                  <Icon name="calendar" size={14} color={colors.textMuted} />
                  {sameDay ? (
                    <Text style={styles.dateText}>
                      {dayjs(leave.start_date).format('DD.MM.YYYY')} {dayjs(leave.start_date).format('HH:mm')} – {dayjs(leave.end_date).format('HH:mm')}
                    </Text>
                  ) : (
                    <Text style={styles.dateText}>
                      {dayjs(leave.start_date).format('DD.MM.YYYY HH:mm')} – {dayjs(leave.end_date).format('DD.MM.YYYY HH:mm')}
                    </Text>
                  )}
                </View>
                {leave.description ? <Text style={styles.comment} numberOfLines={2}>{leave.description}</Text> : null}
                {leave.created_at ? <Text style={styles.createdAt}>{t('leaves.createdAtPrefix', { date: dayjs(leave.created_at).format('DD.MM.YYYY HH:mm') })}</Text> : null}
              </TouchableOpacity>
            );
          }}
        />
      </View>
    </Screen>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    statusFilterWrapper: { flexShrink: 0 },
    statusRow: { paddingHorizontal: 16, paddingVertical: 10, gap: 8, flexDirection: 'row', alignItems: 'center' },
    statusChip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', ...pill(c) },
    statusChipActive: { backgroundColor: c.brand, borderColor: c.brand },
    statusChipText: { fontSize: 15, ...ff('800'), color: c.text },
    statusChipTextActive: { color: c.fgOnBrand },

    content: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 32 },

    card: { ...glass(c, { soft: true }), borderRadius: 30, padding: 14, marginBottom: 10, gap: 6 },
    empRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
    empName: { flex: 1, fontSize: 13, color: c.textSecondary, ...ff('700') },

    cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    categoryName: { fontSize: 15, ...ff('800'), color: c.text, flex: 1, marginRight: 8 },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 13 },
    badgeText: { fontSize: 12, ...ff('800') },
    dateRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    dateText: { fontSize: 13, color: c.textSecondary, flex: 1, ...ff('700') },
    comment: { fontSize: 13, color: c.textMuted, lineHeight: 18, ...ff('700') },
    createdAt: { fontSize: 11, color: c.textMuted, ...ff('700') },
  });
