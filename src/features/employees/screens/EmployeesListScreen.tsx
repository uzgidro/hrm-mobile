import { useState, useMemo } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Text } from '@/ui/scaled';
import { ChipScroll } from '@/components/ChipScroll';
import { useTranslation } from 'react-i18next';
import { BranchSwitcher } from '@/components/BranchSwitcher';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { usePrefsStore } from '@/store/prefsStore';
import { glass, pill } from '@/theme/tokens';
import { GroupRow } from '@/ui/GroupedList';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { useBreakpoint } from '@/utils/responsive';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { ScreenHeader, HeaderAction } from '@/components/ScreenHeader';
import { PagedList, usePagedRows } from '@/components/PagedList';
import { AccessDenied } from '@/components/AccessDenied';
import { EmployeeAvatar } from '@/components/EmployeeAvatar';
import { FilterChip } from '@/components/FilterChip';
import { SearchBox } from '@/components/SearchBox';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { canAccessPage, canCrudEmployees } from '@/utils/roles';
import { TurnstileUnsyncedSheet } from '../components/TurnstileUnsyncedSheet';
import { employeesPagedQuery, departmentsQuery, jobPositionsQuery } from '@/utils/employees';
import { useActiveBranchId } from '@/lib/useActiveBranch';

export default function EmployeesListScreen() {
  const { t } = useTranslation();
  const { user } = useAuthStore();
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
  const [deptFilter, setDeptFilter] = useState<number | 'all'>('all');
  const [posFilter, setPosFilter] = useState<number | 'all'>('all');
  const [unsyncedOpen, setUnsyncedOpen] = useState(false);

  // Server-paged: chips → department_id / job_position_id, "only my team" →
  // supervisor_id, search → server (name/position/department, folded).
  const query = useInfiniteQuery(employeesPagedQuery({
    branchId: orgBranchId,
    departmentId: deptFilter,
    jobPositionId: posFilter,
    supervisorId: onlySubordinates && myId ? myId : undefined,
    search: debouncedSearch,
  }));
  const { total } = usePagedRows(query);

  const { data: departments = [] } = useQuery(departmentsQuery(orgBranchId));
  const { data: positions = [] } = useQuery(jobPositionsQuery(orgBranchId));
  const deptOptions = useMemo(
    () => [...departments].sort((a, b) => a.name.localeCompare(b.name, 'uz')),
    [departments],
  );
  const posOptions = useMemo(
    () => [...positions].sort((a, b) => a.name.localeCompare(b.name, 'uz')),
    [positions],
  );

  if (!canAccessPage(user, 'employees')) {
    return <AccessDenied title={t('employees.accessTitle')} />;
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader
        title={onlySubordinates ? t('employees.subordinatesTitle') : t('employees.listTitle')}
        scope={<BranchSwitcher />}
        count={total ?? 0}
        right={
          canCrudEmployees(user) ? (
            <HeaderAction
              icon="refresh"
              accessibilityLabel={t('employees.account.unsyncedTitle')}
              onPress={() => setUnsyncedOpen(true)}
            />
          ) : undefined
        }
      />
      {unsyncedOpen && (
        <TurnstileUnsyncedSheet branchId={orgBranchId ?? undefined} onClose={() => setUnsyncedOpen(false)} />
      )}

      <View style={styles.searchWrapper}>
        <SearchBox value={search} onChangeText={setSearch} placeholder={t('employees.searchPlaceholder')} />
      </View>

      {(deptOptions.length > 1 || posOptions.length > 1) && (
        <View style={styles.filtersWrap}>
          {deptOptions.length > 1 && (
            <ChipScroll contentContainerStyle={styles.chipRow}>
              <FilterChip label={t('employees.filterAllDepartments')} active={deptFilter === 'all'} onPress={() => setDeptFilter('all')} styles={styles} />
              {deptOptions.map((d) => (
                <FilterChip key={d.id} label={d.name} active={deptFilter === d.id} onPress={() => setDeptFilter(d.id)} styles={styles} />
              ))}
            </ChipScroll>
          )}
          {posOptions.length > 1 && (
            <ChipScroll contentContainerStyle={styles.chipRow}>
              <FilterChip label={t('employees.filterAllPositions')} active={posFilter === 'all'} onPress={() => setPosFilter('all')} styles={styles} subtle />
              {posOptions.map((p) => (
                <FilterChip key={p.id} label={p.name} active={posFilter === p.id} onPress={() => setPosFilter(p.id)} styles={styles} subtle />
              ))}
            </ChipScroll>
          )}
        </View>
      )}

      <PagedList
        query={query}
        keyExtractor={(item) => String(item.id)}
        filtersActive={!!search.trim() || deptFilter !== 'all' || posFilter !== 'all'}
        onClearFilters={() => { setSearch(''); setDeptFilter('all'); setPosFilter('all'); }}
        numColumns={cols}
        columnWrapperStyle={cols > 1 ? styles.gridRow : undefined}
        contentContainerStyle={styles.list}
        emptyIcon="users"
        emptyTitle={search ? t('employees.notFound') : t('employees.empty')}
        hideCount
        renderItem={(emp, index, rows) => {
          const row = (
          <TouchableOpacity
            style={[styles.empRow, cols > 1 && styles.empRowGrid]}
            onPress={() => router.push({ pathname: '/profile-detail', params: { id: emp.id } })}
            activeOpacity={0.7}
          >
            <EmployeeAvatar emp={emp} size={48} />
            <View style={styles.empInfo}>
              <Text style={styles.empName} numberOfLines={1} grow>{emp.legal_name}</Text>
              <Text style={styles.empSub} numberOfLines={1} grow>{emp.job_position?.name ?? emp.department?.name ?? '—'}</Text>
            </View>
            <Icon name="chevronRight" size={20} color={colors.textMuted} />
          </TouchableOpacity>
          );
          return cols > 1 ? row : <GroupRow first={index === 0} last={index === rows.length - 1}>{row}</GroupRow>;
        }}
      />
    </Screen>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    searchWrapper: {
      paddingHorizontal: 16, paddingVertical: 10, flexShrink: 0,
    },

    filtersWrap: { paddingTop: 8, flexShrink: 0 },
    chipRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8, alignItems: 'center' },
    chip: { maxWidth: 240, minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', ...pill(c) },
    chipActive: { backgroundColor: c.brand, borderColor: c.brand },
    chipText: { fontSize: 15, ...ff('800'), color: c.text },
    chipTextActive: { color: c.fgOnBrand },
    chipSubtle: { maxWidth: 240, minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', ...pill(c) },
    chipSubtleActive: { backgroundColor: c.brand, borderColor: c.brand },
    chipSubtleText: { fontSize: 15, ...ff('800'), color: c.text },
    chipSubtleTextActive: { color: c.fgOnBrand },

    list: { paddingTop: 4, paddingBottom: 32 },

    empRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
    gridRow: { gap: 12 },
    empRowGrid: { flex: 1, marginBottom: 12, borderRadius: 24, ...glass(c, { soft: true }) },
    empInfo: { flex: 1 },
    empName: { fontSize: 17, ...ff('800'), color: c.text },
    empSub: { fontSize: 15, color: c.textMuted, marginTop: 2, ...ff('400') },
    arrowIcon: { fontSize: 22, color: c.textMuted, ...ff('700') },
  });
