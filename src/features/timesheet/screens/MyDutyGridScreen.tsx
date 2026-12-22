import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { Text } from '@/ui/scaled';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/authStore';
import { pill, glass } from '@/theme/tokens';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { MonthNavigator } from '@/components/MonthNavigator';
import { Icon } from '@/components/Icon';
import { LoadingView, ErrorState, EmptyState } from '@/components/StateViews';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import type { Employee } from '@/types';
import {
  myNavbatchilikGroupsQuery, groupMembersQuery, groupScheduleDaysQuery,
  departmentMembersQuery, departmentScheduleDaysQuery, blockedDaysQuery,
} from '../api/queries';
import { useScheduleDayMutations } from '../api/mutations';
import {
  dutyDayMeta, shiftColor, shiftIndexIn, scheduleDayMap, nextDutyCellState, backendWeekdayToDayjs,
  deptCellLabel, deptCellColorKey, nextDeptCellState,
  blockedDayMap, blockedCellAction, blockedReason,
} from '../duty';

// Variant 1 of "дежурства других": a member × day-of-month grid, mirroring the
// web NavbatchilikGrid. Rows = the roster, columns = month days, cell = shift
// chip / day-off / empty, tappable to cycle the duty state. Sticky name column
// with a horizontally scrolling day area (both halves share ROW_HEIGHT).
//
// Two navbatchilik modes, exactly as on the web NavbatchilikPage:
//   * DEPARTMENT (department.has_navbatchilik) — rows are the department's
//     employees, cells cycle K → T → D. Takes precedence when both apply, same
//     as the web (`groupMember = !deptNavbatchilik && is_navbatchi`).
//   * GROUP (navbatchilik group membership) — rows are the group roster, cells
//     cycle through the group's shifts.
// Dept mode used to be missing entirely: the screen keyed off `groups` alone, so
// a department duty roster rendered as an empty state and never appeared.
const NAME_COL_WIDTH = 128;
const CELL_WIDTH = 40;
const ROW_HEIGHT = 44;

// See MyDutyScreen: `embedded` renders body-only under NavbatchilikScreen.
export default function MyDutyGridScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);

  const [currentMonth, setCurrentMonth] = useState(dayjs().startOf('month'));
  const [selectedGroupIdx, setSelectedGroupIdx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const monthKey = currentMonth.format('YYYY-MM');
  const user = useAuthStore((s) => s.user);
  const department = user?.employee?.department;
  // Dept mode wins when the employee is both in a duty department and a group.
  const deptId = department?.has_navbatchilik ? department.id : undefined;
  const deptMode = !!deptId;

  const groupsQ = useQuery({ ...myNavbatchilikGroupsQuery(), enabled: !deptMode });
  const groups = useMemo(() => groupsQ.data ?? [], [groupsQ.data]);
  const selectedGroup = groups[Math.min(selectedGroupIdx, Math.max(0, groups.length - 1))];

  const membersQ = useQuery({ ...groupMembersQuery(selectedGroup?.id ?? 0), enabled: !deptMode && !!selectedGroup });
  const groupDaysQ = useQuery({ ...groupScheduleDaysQuery(monthKey, selectedGroup?.id), enabled: !deptMode && !!selectedGroup });
  const deptMembersQ = useQuery(departmentMembersQuery(deptId));
  const deptDaysQ = useQuery(departmentScheduleDaysQuery(monthKey, deptId));

  const rosterQ = deptMode ? deptMembersQ : membersQ;
  const daysQ = deptMode ? deptDaysQ : groupDaysQ;
  const members: Employee[] = rosterQ.data ?? [];
  const dayMap = useMemo(() => scheduleDayMap(daysQ.data ?? []), [daysQ.data]);

  const blockedQ = useQuery(blockedDaysQuery(monthKey, deptMode ? { deptId } : { groupId: selectedGroup?.id }));
  const blocked = useMemo(() => blockedDayMap(blockedQ.data ?? []), [blockedQ.data]);

  const monthDays = useMemo(() => {
    const n = currentMonth.daysInMonth();
    return Array.from({ length: n }, (_, i) => currentMonth.date(i + 1).format('YYYY-MM-DD'));
  }, [currentMonth]);

  // Group mode restricts taps to the group's weekdays; a department is on duty
  // every day, so dept mode has no weekday restriction (web parity: isGroupDay
  // returns true whenever weekdays is null).
  const groupWeekdays = useMemo(
    () => new Set(deptMode ? [] : (selectedGroup?.weekdays ?? []).map(backendWeekdayToDayjs)),
    [deptMode, selectedGroup],
  );
  const groupHasDam = (selectedGroup?.shifts?.length ?? 0) >= 1;
  const { assign, clear, isPending } = useScheduleDayMutations(monthKey, selectedGroup?.id, deptId);
  // Web NavbatchilikPage parity (`readOnly={viewerOnly}`): a VIEWER of the
  // group (`is_viewer_only`) or a member of a group whose HR turned off
  // `members_can_edit` only reads the grid — the server rejects their writes,
  // so the cells must not react to taps.
  const readOnly = !deptMode && (
    !!selectedGroup?.is_viewer_only || selectedGroup?.members_can_edit === false
  );

  const onCellPress = useCallback(
    async (emp: Employee, dateStr: string) => {
      if (isPending) return;
      if (groupWeekdays.size > 0 && !groupWeekdays.has(dayjs(dateStr).day())) return; // non-group day
      const entry = dayMap[`${emp.id}_${dateStr}`];
      const away = blocked[`${emp.id}_${dateStr}`];
      if (away) {
        const reason = t(blockedReason(away.reason).labelKey);
        if (readOnly || blockedCellAction(entry) === 'locked' || entry?.id == null) {
          toast.info(t('timesheet.dutyBlockedCell', { reason }));
          return;
        }
        const ok = await confirm({
          title: t('timesheet.dutyRemoveTitle'),
          message: t('timesheet.dutyRemoveMessage', { name: emp.legal_name, date: dayjs(dateStr).format('DD.MM.YYYY'), reason }),
          confirmLabel: t('common.delete'),
          cancelLabel: t('common.cancel'),
          icon: 'trash',
          destructive: true,
        });
        if (ok) await clear(entry.id).catch(() => {});
        return;
      }
      if (readOnly) return;
      const action = deptMode
        ? nextDeptCellState(entry)
        : nextDutyCellState(entry, selectedGroup?.shifts, groupHasDam);
      try {
        if (action.kind === 'noop') return;
        if (action.kind === 'clear') { if (entry?.id != null) await clear(entry.id); return; }
        await assign(
          {
            employee_id: emp.id,
            schedule_date: dateStr,
            schedule_type: action.shiftName ?? null,
            working_hours_start: action.start ? `${action.start}:00` : null,
            working_hours_end: action.end ? `${action.end}:00` : null,
            is_day_off: action.isDayOff ?? false,
          },
          entry?.id,
        );
      } catch {
        // The global MutationCache toast already reports it (with the server's
        // reason) — a second local message would only duplicate it. (The OS
        // Alert that used to be here showed nothing on web anyway.)
        // The refusal may be a leave issued after the grid was loaded.
        void blockedQ.refetch();
      }
    },
    [assign, blocked, blockedQ, clear, dayMap, deptMode, groupHasDam, groupWeekdays, isPending, readOnly, selectedGroup, t],
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    if (deptMode || selectedGroup) void blockedQ.refetch();
    await Promise.all(
      deptMode
        ? [deptMembersQ.refetch(), deptDaysQ.refetch()]
        : [
            groupsQ.refetch(),
            selectedGroup ? membersQ.refetch() : Promise.resolve(),
            selectedGroup ? groupDaysQ.refetch() : Promise.resolve(),
          ],
    );
    setRefreshing(false);
  }, [deptMode, deptMembersQ, deptDaysQ, groupsQ, membersQ, groupDaysQ, blockedQ, selectedGroup]);

  // In dept mode the roster IS the screen — there are no groups to wait on.
  const isLoading = deptMode ? deptMembersQ.isLoading : groupsQ.isLoading;
  const isError = deptMode ? deptMembersQ.isError || deptDaysQ.isError : groupsQ.isError;
  const showEmpty = !isLoading && !isError && (deptMode ? members.length === 0 : groups.length === 0);

  const renderRoot = (children: ReactNode) =>
    embedded ? (
      <View style={{ flex: 1 }}>{children}</View>
    ) : (
      <Screen edges={['top', 'bottom']}>
        <ScreenHeader title={t('timesheet.dutyGridTitle')} subtitle={t('timesheet.dutyGridSubtitle')} />
        {children}
      </Screen>
    );

  return renderRoot(
    <>
      {isLoading ? (
        <LoadingView />
      ) : isError ? (
        <ErrorState title={t('timesheet.dutyLoadError')} onRetry={() => { void onRefresh(); }} />
      ) : showEmpty ? (
        <EmptyState gutter icon="calendar" title={t('timesheet.dutyEmpty')} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primaryLight} />}
        >
          <MonthNavigator month={currentMonth} onChange={setCurrentMonth} />

          {!deptMode && groups.length > 1 && (
            <View style={styles.tabsRow}>
              {groups.map((g, i) => (
                <TouchableOpacity key={g.id} style={[styles.tab, i === selectedGroupIdx && styles.tabActive]} onPress={() => setSelectedGroupIdx(i)}>
                  <Text style={[styles.tabText, i === selectedGroupIdx && styles.tabTextActive]} numberOfLines={1} grow>{g.name ?? `#${g.id}`}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {rosterQ.isLoading ? (
            <Text style={styles.hint}>…</Text>
          ) : members.length === 0 ? (
            <Text style={styles.hint}>{t('timesheet.dutyMonthEmpty')}</Text>
          ) : (
            <View style={[styles.gridScroll, { flexDirection: 'row' }]}>
              {/* Fixed name column: header name-cell + each member's name-cell. */}
              <View>
                <View style={[styles.nameCell, styles.headerCell]}>
                  <Text style={styles.gridHeaderText} numberOfLines={1}>{t('timesheet.membersTitle')}</Text>
                </View>
                {members.map((emp) => (
                  <View key={emp.id} style={styles.nameCell}>
                    <Text style={styles.nameText} numberOfLines={2}>{emp.legal_name}</Text>
                  </View>
                ))}
              </View>

              {/* Horizontally scrolling day area: header day-row + member day-rows. */}
              <ScrollView horizontal showsHorizontalScrollIndicator>
                <View>
                  <View style={styles.gridRow}>
                    {monthDays.map((d) => {
                      const dj = dayjs(d);
                      const isWeekend = ((dj.day() + 6) % 7) >= 5;
                      return (
                        <View key={d} style={[styles.dayCell, styles.headerCell]}>
                          <Text style={[styles.gridHeaderText, isWeekend && styles.weekendText]}>{dj.date()}</Text>
                        </View>
                      );
                    })}
                  </View>

                  {members.map((emp) => (
                    <View key={emp.id} style={styles.gridRow}>
                      {monthDays.map((d) => {
                        const entry = dayMap[`${emp.id}_${d}`];
                        // Dept mode has its own K/T/D letters + colors; group
                        // mode colors by the shift's index in the group.
                        let label: string | null = null;
                        let bg = colors.primaryLight;
                        if (entry && deptMode) {
                          label = deptCellLabel(entry);
                          bg = colors[deptCellColorKey(entry)];
                        } else if (entry) {
                          const meta = dutyDayMeta(entry);
                          const sIdx = shiftIndexIn(selectedGroup?.shifts, meta.label);
                          label = meta.isDayOff ? t('timesheet.dutyDayOff') : (meta.label ?? '•');
                          bg = meta.isDayOff
                            ? colors.textMuted
                            : sIdx >= 0 ? shiftColor(sIdx, colors) : colors.primaryLight;
                        }
                        const away = blocked[`${emp.id}_${d}`];
                        // An order/leave day shows its code; a shift written before it stays visible (and removable).
                        const awayOnly = !!away && blockedCellAction(entry) === 'locked';
                        const locked = away ? blockedReason(away.reason) : null;
                        return (
                          <TouchableOpacity
                            key={d}
                            testID={`duty-cell-${emp.id}-${d}`}
                            style={[styles.dayCell, !!away && styles.blockedCell]}
                            activeOpacity={readOnly || awayOnly ? 1 : 0.7}
                            disabled={readOnly && !away}
                            onPress={() => onCellPress(emp, d)}
                            accessibilityLabel={locked ? `${emp.legal_name}, ${d}, ${t(locked.labelKey)}` : undefined}
                          >
                            {awayOnly ? (
                              <View style={styles.lockedChip}>
                                <Icon name="lock" size={10} color={colors.textMuted} />
                                <Text style={styles.lockedText} numberOfLines={1}>{locked!.letter}</Text>
                              </View>
                            ) : label !== null ? (
                              <View style={[styles.cellChip, { backgroundColor: bg }]}>
                                <Text style={styles.cellChipText} numberOfLines={1}>{label}</Text>
                              </View>
                            ) : null}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          )}

          {blockedQ.isError && (
            <TouchableOpacity onPress={() => { void blockedQ.refetch(); }} style={styles.blockedRetry} accessibilityRole="button">
              <Text style={styles.hint}>{t('timesheet.dutyBlockedError')}</Text>
            </TouchableOpacity>
          )}
          {Object.keys(blocked).length > 0 && (
            <View style={styles.legend}>
              <Icon name="lock" size={14} color={colors.textMuted} />
              <Text style={styles.legendText}>{t('timesheet.dutyBlockedLegend')}</Text>
            </View>
          )}

          <View style={{ height: 32 }} />
        </ScrollView>
      )}
    </>,
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 32 },

    tabsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
    tab: { flex: 1, alignItems: 'center', minHeight: 44, paddingHorizontal: 10, borderRadius: 22, justifyContent: 'center', ...pill(c) },
    tabActive: { backgroundColor: c.brand, borderColor: c.brand },
    tabText: { fontSize: 15, ...ff('800'), color: c.text, paddingHorizontal: 8 },
    tabTextActive: { color: c.fgOnBrand },

    hint: { color: c.textMuted, fontSize: 14, paddingVertical: 12, textAlign: 'center', ...ff('700') },

    gridScroll: { ...glass(c, { soft: true }), borderRadius: 24, overflow: 'hidden' },
    gridRow: { flexDirection: 'row', alignItems: 'stretch' },
    headerCell: { backgroundColor: c.surface2, height: ROW_HEIGHT },
    nameCell: { width: NAME_COL_WIDTH, height: ROW_HEIGHT, paddingHorizontal: 8, paddingVertical: 8, justifyContent: 'center', borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: c.cardBorder, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.cardBorder },
    nameText: { fontSize: 12, ...ff('700'), color: c.text },
    gridHeaderText: { fontSize: 12, ...ff('800'), color: c.textSecondary, textAlign: 'center' },
    weekendText: { color: c.primaryLight },
    dayCell: { width: CELL_WIDTH, height: ROW_HEIGHT, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: c.cardBorder, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.cardBorder },
    cellChip: { minWidth: 28, borderRadius: 8, paddingHorizontal: 4, paddingVertical: 3, alignItems: 'center' },
    blockedCell: { backgroundColor: c.segTrack },
    lockedChip: { alignItems: 'center', gap: 1 },
    lockedText: { fontSize: 9, ...ff('900'), color: c.textMuted },
    blockedRetry: { minHeight: 44, justifyContent: 'center' },
    legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
    legendText: { flex: 1, fontSize: 12, color: c.textMuted, ...ff('700') },
    cellChipText: { fontSize: 9, ...ff('900'), color: '#fff' },
  });
