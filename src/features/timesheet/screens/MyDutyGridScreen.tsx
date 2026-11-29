import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { Text } from '@/ui/scaled';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/authStore';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { Screen } from '@/components/Screen';
import { Button } from '@/ui';
import { toast } from '@/lib/toast';
import { confirm } from '@/lib/confirm';
import { canManageStructure } from '@/utils/roles';
import { ScreenHeader } from '@/components/ScreenHeader';
import { MonthNavigator } from '@/components/MonthNavigator';
import { LoadingView, ErrorState, EmptyState } from '@/components/StateViews';
import type { Employee } from '@/types';
import { FillMonthSheet } from '../components/FillMonthSheet';
import {
  myNavbatchilikGroupsQuery, allNavbatchilikGroupsQuery, groupMembersQuery, groupScheduleDaysQuery,
  departmentMembersQuery, departmentScheduleDaysQuery, blockedDaysQuery,
} from '../api/queries';
import { useScheduleDayMutations, useBulkScheduleDays } from '../api/mutations';
import {
  dutyDayMeta, shiftColor, shiftIndexIn, scheduleDayMap, nextDutyCellState, backendWeekdayToDayjs,
  deptCellLabel, deptCellColorKey, nextDeptCellState, dutyCellPayload, blockedDayMap, blockedCellAction,
  blockedCode, blockedLabelKey, buildAutoFillPlan,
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

  // Structure managers (HR / admin / master) see EVERY group and may run the
  // server month fill; everyone else sees only their own groups.
  const canWrite = canManageStructure(user);
  const myGroupsQ = useQuery({ ...myNavbatchilikGroupsQuery(), enabled: !deptMode && !canWrite });
  const allGroupsQ = useQuery({ ...allNavbatchilikGroupsQuery(!deptMode && canWrite) });
  const groupsQ = canWrite ? allGroupsQ : myGroupsQ;
  const groups = useMemo(() => groupsQ.data ?? [], [groupsQ.data]);
  const selectedGroup = groups[Math.min(selectedGroupIdx, Math.max(0, groups.length - 1))];

  const membersQ = useQuery({ ...groupMembersQuery(selectedGroup?.id ?? 0), enabled: !deptMode && !!selectedGroup });
  const groupDaysQ = useQuery({ ...groupScheduleDaysQuery(monthKey, selectedGroup?.id), enabled: !deptMode && !!selectedGroup });
  const deptMembersQ = useQuery(departmentMembersQuery(deptId));
  const deptDaysQ = useQuery(departmentScheduleDaysQuery(monthKey, deptId));
  // Member days an order or a leave takes: the roster locks those cells.
  const blockedQ = useQuery(blockedDaysQuery(monthKey, deptMode ? undefined : selectedGroup?.id, deptId));
  const blockedMap = useMemo(() => blockedDayMap(blockedQ.data ?? []), [blockedQ.data]);

  const rosterQ = deptMode ? deptMembersQ : membersQ;
  const daysQ = deptMode ? deptDaysQ : groupDaysQ;
  const members: Employee[] = useMemo(() => rosterQ.data ?? [], [rosterQ.data]);
  const dayMap = useMemo(() => scheduleDayMap(daysQ.data ?? []), [daysQ.data]);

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
  const bulk = useBulkScheduleDays(monthKey, selectedGroup?.id, deptId);
  const [fillGroupOpen, setFillGroupOpen] = useState(false);
  // Web NavbatchilikPage parity (`readOnly={viewerOnly}`): a VIEWER of the
  // group (`is_viewer_only`) or a member of a group whose HR turned off
  // `members_can_edit` only reads the grid — the server rejects their writes,
  // so the cells must not react to taps.
  const readOnly = !deptMode && (
    !!selectedGroup?.is_viewer_only || selectedGroup?.members_can_edit === false
  );

  const onCellPress = useCallback(
    async (emp: Employee, dateStr: string) => {
      if (isPending || readOnly) return;
      if (groupWeekdays.size > 0 && !groupWeekdays.has(dayjs(dateStr).day())) return; // non-group day
      const entry = dayMap[`${emp.id}_${dateStr}`];
      const away = blockedMap[`${emp.id}_${dateStr}`];
      try {
        if (away) {
          // An order always wins: only a shift written BEFORE it may be cleared.
          if (blockedCellAction(entry) === 'clear' && entry?.id != null) await clear(entry.id);
          else toast.error(t('dutyRoster.blockedCell', { reason: t(blockedLabelKey(away.reason)) }));
          return;
        }
        const action = deptMode
          ? nextDeptCellState(entry)
          : nextDutyCellState(entry, selectedGroup?.shifts, groupHasDam, dateStr);
        if (action.kind === 'noop') return;
        if (action.kind === 'clear') { if (entry?.id != null) await clear(entry.id); return; }
        await assign(dutyCellPayload(emp.id, dateStr, action, deptMode ? null : selectedGroup?.id), entry?.id);
      } catch {
        // The global MutationCache toast already reports it (with the server's
        // reason) — a second local message would only duplicate it. (The OS
        // Alert that used to be here showed nothing on web anyway.)
      }
    },
    [assign, blockedMap, clear, dayMap, deptMode, groupHasDam, groupWeekdays, isPending, readOnly, selectedGroup, t],
  );

  // «Avto to'ldirish»: a manager on a group board gets the server fill (weighs the
  // neighbouring months); everyone else the local one, which sees this month only.
  const onAutoFill = useCallback(async () => {
    if (isPending || bulk.isPending || readOnly) return;
    if (!deptMode && canWrite && selectedGroup) return setFillGroupOpen(true);
    if (members.length === 0) return void toast.error(t('dutyRoster.noMembers'));
    if (!deptMode && !(selectedGroup?.weekdays?.length)) return void toast.error(t('dutyRoster.noWeekdays'));
    const rows = buildAutoFillPlan({
      memberIds: members.map((m) => m.id),
      days: monthDays,
      dayMap,
      blocked: blockedMap,
      shifts: deptMode ? null : selectedGroup?.shifts,
      weekdays: deptMode ? null : selectedGroup?.weekdays,
      groupId: deptMode ? null : selectedGroup?.id,
    });
    if (rows.length === 0) return void toast.error(t('dutyRoster.nothingToFill'));
    const per = new Map<number, number>();
    rows.forEach((r) => per.set(r.employee_id, (per.get(r.employee_id) ?? 0) + 1));
    const counts = members.map((m) => per.get(m.id) ?? 0);
    const ok = await confirm({
      title: t('dutyRoster.autoFill'),
      message: t('dutyRoster.autoFillConfirm', {
        month: `${currentMonth.format('MM.YYYY')}`,
        cells: rows.length,
        people: members.length,
        spread: `${Math.min(...counts)}–${Math.max(...counts)}`,
      }),
      confirmLabel: t('dutyRoster.fill'),
      cancelLabel: t('common.cancel'),
    });
    if (!ok) return;
    try {
      await bulk.mutateAsync(rows);
      toast.success(t('dutyRoster.filled', { count: rows.length }));
    } catch {
      // The global MutationCache toast already reports the server's reason.
    }
  }, [blockedMap, bulk, canWrite, currentMonth, dayMap, deptMode, isPending, members, monthDays, readOnly, selectedGroup, t]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all(
      deptMode
        ? [deptMembersQ.refetch(), deptDaysQ.refetch()]
        : [
            groupsQ.refetch(),
            selectedGroup ? membersQ.refetch() : Promise.resolve(),
            selectedGroup ? groupDaysQ.refetch() : Promise.resolve(),
            selectedGroup ? blockedQ.refetch() : Promise.resolve(),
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
        <EmptyState icon="calendar" title={t('timesheet.dutyEmpty')} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primaryLight} />}
        >
          <MonthNavigator month={currentMonth} onChange={setCurrentMonth} />

          {!readOnly && members.length > 0 && (
            <View style={styles.actions}>
              <Button label={t('dutyRoster.autoFill')} variant="soft" size="sm" icon="refresh" onPress={() => { void onAutoFill(); }} loading={bulk.isPending} />
            </View>
          )}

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
                        // An order / leave day: its tabel code on a neutral hatched
                        // cell. A working shift written before the order stays
                        // visible (ringed) and may still be cleared.
                        const away = blockedMap[`${emp.id}_${d}`];
                        const awayOnly = !!away && !(entry && !entry.is_day_off);
                        const offDay = !deptMode && groupWeekdays.size > 0 && !groupWeekdays.has(dayjs(d).day());
                        return (
                          <TouchableOpacity
                            key={d}
                            style={[styles.dayCell, offDay && styles.dimCell]}
                            activeOpacity={readOnly ? 1 : 0.7}
                            disabled={readOnly}
                            onPress={() => onCellPress(emp, d)}
                            accessibilityLabel={away ? `${emp.legal_name} ${d} — ${t(blockedLabelKey(away.reason))}` : undefined}
                          >
                            {awayOnly ? (
                              <View style={[styles.cellChip, styles.blockedChip]}>
                                <Text style={styles.blockedText} numberOfLines={1}>{blockedCode(away.reason)}</Text>
                              </View>
                            ) : label !== null ? (
                              <View style={[styles.cellChip, { backgroundColor: bg }, away && styles.ringedChip]}>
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

          {!deptMode && Object.keys(blockedMap).length > 0 && (
            <Text style={styles.legend}>{blockedCode('annual_leave')} / {blockedCode('sick_leave')} / × — {t('dutyRoster.legendBlocked')}</Text>
          )}

          <View style={{ height: 32 }} />
        </ScrollView>
      )}
      {fillGroupOpen && selectedGroup && (
        <FillMonthSheet
          group={selectedGroup}
          initialMonth={monthKey}
          onClose={() => setFillGroupOpen(false)}
          onDone={(count) => {
            setFillGroupOpen(false);
            void groupDaysQ.refetch();
            void blockedQ.refetch();
            toast.success(t('dutyRoster.fillDone', { count }));
          }}
        />
      )}
    </>,
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 32 },

    tabsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
    tab: { flex: 1, paddingVertical: 10, borderRadius: 10, backgroundColor: c.card, borderWidth: 2, borderColor: c.cardBorder, alignItems: 'center' },
    tabActive: { backgroundColor: c.primarySoft, borderColor: c.primaryLight },
    tabText: { fontSize: 13, ...ff('700'), color: c.textSecondary, paddingHorizontal: 8 },
    tabTextActive: { color: c.primaryLight },

    hint: { color: c.textMuted, fontSize: 14, paddingVertical: 12, textAlign: 'center', ...ff('700') },

    gridScroll: { backgroundColor: c.card, borderRadius: 12, borderWidth: 2, borderColor: c.cardBorder, overflow: 'hidden' },
    gridRow: { flexDirection: 'row', alignItems: 'stretch' },
    headerCell: { backgroundColor: c.bg, height: ROW_HEIGHT },
    nameCell: { width: NAME_COL_WIDTH, height: ROW_HEIGHT, paddingHorizontal: 8, paddingVertical: 8, justifyContent: 'center', borderRightWidth: 2, borderRightColor: c.cardBorder, borderBottomWidth: 2, borderBottomColor: c.cardBorder },
    nameText: { fontSize: 12, ...ff('700'), color: c.text },
    gridHeaderText: { fontSize: 12, ...ff('800'), color: c.textSecondary, textAlign: 'center' },
    weekendText: { color: c.primaryLight },
    dayCell: { width: CELL_WIDTH, height: ROW_HEIGHT, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, borderRightWidth: 2, borderRightColor: c.cardBorder, borderBottomWidth: 2, borderBottomColor: c.cardBorder },
    cellChip: { minWidth: 28, borderRadius: 6, paddingHorizontal: 4, paddingVertical: 3, alignItems: 'center' },
    cellChipText: { fontSize: 9, ...ff('900'), color: '#fff' },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 10 },
    dimCell: { opacity: 0.4 },
    blockedChip: { backgroundColor: c.bg, borderWidth: 1, borderStyle: 'dashed', borderColor: c.cardBorder },
    blockedText: { fontSize: 9, ...ff('900'), color: c.textMuted },
    ringedChip: { borderWidth: 2, borderColor: c.error },
    legend: { color: c.textMuted, fontSize: 11, paddingTop: 8, ...ff('700') },
  });
