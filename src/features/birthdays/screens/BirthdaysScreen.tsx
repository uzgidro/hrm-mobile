import { useState } from 'react';
import { View, StyleSheet, TouchableOpacity, FlatList } from 'react-native';
import { Text } from '@/ui/scaled';
import { GroupRow } from '@/ui/GroupedList';
import { glass } from '@/theme/tokens';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BranchSwitcher } from '@/components/BranchSwitcher';
import { router } from 'expo-router';
import dayjs from 'dayjs';
import { useAuthStore, useCanOpenPerson } from '@/store/authStore';
import { usePrefsStore } from '@/store/prefsStore';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { monthName } from '@/i18n/dates';
import { useBreakpoint } from '@/utils/responsive';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { LoadingView, EmptyState, ErrorState } from '@/components/StateViews';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { getApiErrorMessage } from '@/api/errors';
import { EmployeeAvatar } from '@/components/EmployeeAvatar';
import { SearchBox } from '@/components/SearchBox';
import { birthdaysListQuery } from '../api/queries';
import { useActiveBranchId } from '@/lib/useActiveBranch';

export default function BirthdaysScreen() {
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const canOpen = useCanOpenPerson();
  const activeBranchId = useActiveBranchId();
  const { onlySubordinates } = usePrefsStore();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const bp = useBreakpoint();
  const cols = bp.isTablet ? 2 : 1;
  const myId = user?.employee?.id;
  const orgBranchId =
    activeBranchId;
  const [search, setSearch] = useState('');

  const debouncedSearch = useDebouncedValue(search);
  // Search and "only my team" are SERVER params now (the screen used to fetch
  // the whole branch roster to intersect by supervisor_id, then `.includes`).
  const { data: filtered = [], isLoading, isError, error, refetch } = useQuery(
    birthdaysListQuery(orgBranchId, {
      search: debouncedSearch,
      supervisorId: onlySubordinates && myId ? myId : undefined,
    }),
  );
  const base = filtered;

  const today = dayjs();

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader title={t('birthdays.title')} count={base.length} scope={<BranchSwitcher />} />

      <View style={styles.searchWrapper}>
        <SearchBox value={search} onChangeText={setSearch} placeholder={t('common.search')} />
      </View>

      {isLoading ? (
        <LoadingView />
      ) : isError ? (
        <ErrorState message={getApiErrorMessage(error, t('errors.refreshFailed'))} onRetry={() => refetch()} />
      ) : (
        <FlatList
          data={filtered}
          key={cols}
          numColumns={cols}
          columnWrapperStyle={cols > 1 ? styles.gridRow : undefined}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item: emp, index }) => {
            const isToday = emp.days_left === 0;
            const isSoon = emp.days_left !== undefined && emp.days_left > 0 && emp.days_left <= 7;
            const birthDay = emp.birth_date ? dayjs(emp.birth_date) : null;
            const row = (
              <TouchableOpacity style={[styles.empRow, cols > 1 && styles.empRowGrid]} onPress={() => router.push({ pathname: '/profile-detail', params: { id: emp.id } })} disabled={!canOpen(emp.id)} activeOpacity={0.7}>
                <EmployeeAvatar emp={emp} size={48} />
                <View style={styles.empInfo}>
                  <View style={styles.nameRow}>
                    <Text style={styles.empName} numberOfLines={1} grow>{emp.legal_name}</Text>
                    {isToday && (
                      <View style={styles.todayBadgeRow}>
                        <Icon name="gift" size={13} color={colors.warning} />
                        <Text style={styles.todayBadge}>{t('birthdays.today')}</Text>
                      </View>
                    )}
                    {isSoon && !isToday && <Text style={styles.soonBadge}>{t('birthdays.daysLeft', { count: emp.days_left })}</Text>}
                  </View>
                  <Text style={styles.empSub} numberOfLines={1} grow>{emp.job_position?.name ?? '—'}</Text>
                  {birthDay && (
                    <View style={styles.birthDateRow}>
                      <Icon name="cake" size={14} color={isToday ? colors.warning : colors.textSecondary} />
                      <Text style={[styles.birthDate, isToday && styles.birthDateToday]}>
                        {birthDay.date()} {monthName(birthDay.month(), { genitive: true })}
                        <Text style={styles.yearLabel}>{' · '}{t('birthdays.age', { count: today.year() - birthDay.year() })}</Text>
                      </Text>
                    </View>
                  )}
                </View>
                <Icon name="chevronRight" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            );
            return cols > 1 ? row : <GroupRow first={index === 0} last={index === filtered.length - 1}>{row}</GroupRow>;
          }}
          ListEmptyComponent={
            <EmptyState icon="cake" title={search ? t('common.notFound') : t('birthdays.empty')} />
          }
        />
      )}
    </Screen>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    searchWrapper: { paddingHorizontal: 16, paddingVertical: 10, flexShrink: 0 },

    list: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32 },
    gridRow: { gap: 12 },

    empRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
    empRowGrid: {
      flex: 1, marginBottom: 12, borderRadius: 24, ...glass(c, { soft: true }),
    },
    empInfo: { flex: 1, gap: 2 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    empName: { fontSize: 17, ...ff('800'), color: c.text, flexShrink: 1 },
    empSub: { fontSize: 15, color: c.textMuted, ...ff('400') },
    birthDateRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    birthDate: { fontSize: 13, color: c.textSecondary, ...ff('700') },
    birthDateToday: { color: c.warning },
    yearLabel: { color: c.textMuted },
    todayBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    todayBadge: { fontSize: 12, color: c.warning, ...ff('800') },
    soonBadge: { fontSize: 12, color: c.primaryLight, ...ff('800'), backgroundColor: c.primarySoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 13 },
    arrowIcon: { fontSize: 22, color: c.textMuted, ...ff('700') },
  });
