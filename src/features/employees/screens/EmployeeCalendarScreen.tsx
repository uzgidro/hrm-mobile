import { memo, useState, useCallback, useMemo } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { Text } from '@/ui/scaled';
import { timeRange } from '@/utils/timeText';
import Svg, { Circle } from 'react-native-svg';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams } from 'expo-router';
import { glass } from '@/theme/tokens';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { AttendanceEvent } from '@/types';
import { Icon } from '@/components/Icon';
import { AttendanceEventRow } from '@/components/AttendanceEventRow';
import { locationsCatalogQuery } from '@/utils/attendance';
import { resolveEmployeeBranchId } from '@/utils/branch';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { MonthNavigator } from '@/components/MonthNavigator';
import { monthName, weekdayNameShort } from '@/i18n/dates';
import { employeeDetailQuery, employeeAttendanceQuery } from '../api/queries';
import { ManualAttendanceButton } from '../components/ManualAttendanceButton';

// Weekday header, Monday-first. dayjs indexes weekdays Sunday=0, so map the
// Monday-first column order onto those indices and pull the localized short name.
const WEEKDAY_INDICES = [1, 2, 3, 4, 5, 6, 0];

interface DayStat { date: string; isWeekend: boolean; isToday: boolean; hasAttendance: boolean; isAbsent: boolean; }

const DonutChart = memo(function DonutChart({ attended, total, size = 160, c }: { attended: number; total: number; size?: number; c: ThemeColors }) {
  const radius = 58;
  const strokeWidth = 14;
  const circumference = 2 * Math.PI * radius;
  const cx = size / 2;
  const cy = size / 2;
  // Arcs start at 12 o'clock by turning the whole Svg (an SVG `transform`
  // becomes an invalid `transform-origin` DOM prop on web).
  const turn = { transform: [{ rotate: '-90deg' }] };
  const attendedDash = total > 0 ? circumference * (attended / total) : 0;
  const missedDash = total > 0 ? circumference * ((total - attended) / total) : 0;

  return (
    <View style={turn}>
    <Svg width={size} height={size}>
      <Circle cx={cx} cy={cy} r={radius} fill="none" stroke={c.cardBorder} strokeWidth={strokeWidth} />
      {attendedDash > 0 && (
        <Circle cx={cx} cy={cy} r={radius} fill="none" stroke={c.success} strokeWidth={strokeWidth}
          strokeDasharray={`${attendedDash} ${circumference - attendedDash}`} strokeDashoffset={0} strokeLinecap="round" />
      )}
      {missedDash > 0 && (
        <Circle cx={cx} cy={cy} r={radius} fill="none" stroke={c.absent} strokeWidth={strokeWidth}
          strokeDasharray={`${missedDash} ${circumference - missedDash}`} strokeDashoffset={-attendedDash} strokeLinecap="round" />
      )}
      <Circle cx={cx} cy={cy} r={radius - strokeWidth - 4} fill={c.card} />
    </Svg>
    </View>
  );
});

export default function EmployeeCalendarScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ id: string; name?: string }>();
  const employeeId = Number(params.id);
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);

  const [currentMonth, setCurrentMonth] = useState(dayjs().startOf('month'));
  const [selectedDate, setSelectedDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [refreshing, setRefreshing] = useState(false);

  const monthKey = currentMonth.format('YYYY-MM');

  const { data: employee } = useQuery(employeeDetailQuery(employeeId));

  const { data: events = [], refetch } = useQuery(employeeAttendanceQuery(employeeId, monthKey));
  // Coordinates for the event map (fallback when the event ref lacks them).
  const { data: locations } = useQuery(locationsCatalogQuery(resolveEmployeeBranchId(employee) ?? undefined));

  const onRefresh = useCallback(async () => { setRefreshing(true); await refetch(); setRefreshing(false); }, [refetch]);

  const eventsByDate = useMemo(() => events.reduce<Record<string, AttendanceEvent[]>>((acc, ev) => {
    const d = dayjs(ev.happen_time).format('YYYY-MM-DD');
    if (!acc[d]) acc[d] = [];
    acc[d].push(ev);
    return acc;
  }, {}), [events]);

  const daysInMonth = currentMonth.daysInMonth();
  const firstDayOfWeek = (currentMonth.day() + 6) % 7;

  const calendarDays = useMemo<(DayStat | null)[]>(() => {
    const days: (DayStat | null)[] = [];
    for (let i = 0; i < firstDayOfWeek; i++) days.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = currentMonth.date(d).format('YYYY-MM-DD');
      const dayOfWeek = (currentMonth.date(d).day() + 6) % 7;
      const isWeekend = dayOfWeek >= 5;
      const isToday = dateStr === dayjs().format('YYYY-MM-DD');
      const dayEvents = eventsByDate[dateStr] || [];
      const isFuture = dayjs(dateStr).isAfter(dayjs(), 'day');
      days.push({ date: dateStr, isWeekend, isToday, hasAttendance: dayEvents.length > 0, isAbsent: !isWeekend && dayEvents.length === 0 && !isFuture });
    }
    return days;
  }, [currentMonth, firstDayOfWeek, daysInMonth, eventsByDate]);

  const selectedEvents = useMemo(() => eventsByDate[selectedDate] || [], [eventsByDate, selectedDate]);
  const entryEvents = useMemo(() => selectedEvents.filter((e) => e.direction_type === 'entrance' || e.check_in_out_type === 1).sort((a, b) => dayjs(a.happen_time).diff(dayjs(b.happen_time))), [selectedEvents]);
  const exitEvents = useMemo(() => selectedEvents.filter((e) => e.direction_type === 'exit' || e.check_in_out_type === 2).sort((a, b) => dayjs(a.happen_time).diff(dayjs(b.happen_time))), [selectedEvents]);
  const selEntry = entryEvents[0];
  const selExit = exitEvents[exitEvents.length - 1];

  const workDays = useMemo(() => Array.from({ length: daysInMonth }, (_, i) => i + 1).filter((d) => {
    const dw = (currentMonth.date(d).day() + 6) % 7;
    return dw < 5 && !currentMonth.date(d).isAfter(dayjs(), 'day');
  }).length, [currentMonth, daysInMonth]);
  const attendedDays = useMemo(() => Object.keys(eventsByDate).filter((dt) => ((dayjs(dt).day() + 6) % 7) < 5).length, [eventsByDate]);
  const missedDays = Math.max(0, workDays - attendedDays);
  const remainingWorkDays = useMemo(() => Array.from({ length: daysInMonth }, (_, i) => i + 1).filter((d) => {
    const dt = currentMonth.date(d);
    const dw = (dt.day() + 6) % 7;
    return dw < 5 && dt.isAfter(dayjs(), 'day');
  }).length, [currentMonth, daysInMonth]);

  const displayName = employee?.legal_name ?? params.name ?? '—';

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader title={displayName} subtitle={t('employees.attendance')} />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primaryLight} />}
      >
        <View style={styles.card}>
          <MonthNavigator month={currentMonth} onChange={setCurrentMonth} />

          <View style={styles.weekRow}>{WEEKDAY_INDICES.map((d) => <Text key={d} style={styles.weekDayLabel}>{weekdayNameShort(d)}</Text>)}</View>

          <View style={styles.calendarGrid}>
            {calendarDays.map((day, i) => {
              if (!day) return <View key={`empty-${i}`} style={styles.dayCell} />;
              const isSelected = day.date === selectedDate;
              return (
                <TouchableOpacity key={day.date}
                  style={[styles.dayCell, day.isWeekend && styles.dayCellWeekend, day.isAbsent && styles.dayCellAbsent, day.isToday && styles.dayCellToday, isSelected && styles.dayCellSelected]}
                  onPress={() => setSelectedDate(day.date)} activeOpacity={0.75}>
                  {/* "Today" fills the cell violet → white text reads. "Selected" (not
                      today) has only a border, no fill → white would be invisible, so
                      use the accent color instead (matches MyTimesheetScreen). */}
                  <Text style={[styles.dayText, day.isWeekend && styles.dayTextWeekend, day.isAbsent && styles.dayTextAbsent, isSelected && !day.isToday && styles.dayTextSelected, day.isToday && styles.dayTextToday]}>
                    {dayjs(day.date).date().toString().padStart(2, '0')}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.manual}>
          <ManualAttendanceButton employee={employee} date={selectedDate} />
        </View>

        <View style={styles.card}>
          <View style={styles.entryExitRow}>
            <View style={styles.entryExitItem}>
              <Text style={styles.entryExitTime}>{selEntry ? dayjs(selEntry.happen_time).format('HH:mm') : '--:--'}</Text>
              <Text style={styles.entryExitLabel}>{t('employees.entry')}</Text>
            </View>
            <View style={styles.entryExitDivider} />
            <View style={styles.entryExitItem}>
              <Text style={styles.entryExitTime}>{selExit ? dayjs(selExit.happen_time).format('HH:mm') : '--:--'}</Text>
              <Text style={styles.entryExitLabel}>{t('employees.exit')}</Text>
            </View>
          </View>
        </View>

        {employee?.working_hours_start && (
          <View style={styles.card}>
            <View style={styles.cardTitleRow}><Icon name="chart" size={16} color={colors.textSecondary} /><Text style={styles.cardTitle}>{t('employees.scheduleTitle')}</Text></View>
            <View style={styles.scheduleRow}>
              <View style={styles.scheduleItem}>
                <Text style={styles.scheduleValue}>{timeRange(employee.working_hours_start, employee.working_hours_end)}</Text>
                <Text style={styles.scheduleLabel}>{t('employees.workDay')}</Text>
              </View>
              {employee.lunch_start_time && (
                <View style={styles.scheduleItem}>
                  <Text style={styles.scheduleValue}>{timeRange(employee.lunch_start_time, employee.lunch_end_time)}</Text>
                  <Text style={styles.scheduleLabel}>{t('employees.break')}</Text>
                </View>
              )}
            </View>
          </View>
        )}

        <View style={styles.card}>
          <View style={styles.cardTitleRow}><Icon name="target" size={16} color={colors.textSecondary} /><Text style={styles.cardTitle}>{t('employees.logTitle')}</Text></View>
          {selectedEvents.length === 0 ? (
            <Text style={styles.emptyText}>{t('employees.logEmpty')}</Text>
          ) : (
            // Mening tabelim bilan bir xil qator: GES/obyekt nomi, Face ID
            // surati va bosilganda xarita (AttendanceEventRow).
            selectedEvents.map((ev, i) => (
              <AttendanceEventRow
                key={ev.id}
                event={ev}
                locations={locations}
                showBorder={i < selectedEvents.length - 1}
              />
            ))
          )}
        </View>

        <View style={styles.card}>
          <View style={styles.cardTitleRow}><Icon name="briefcase" size={16} color={colors.textSecondary} /><Text style={styles.cardTitle}>{t('employees.monthlyStats')} {monthName(currentMonth.month())} {currentMonth.year()}</Text></View>
          <View style={styles.statsRow}>
            <View style={styles.donutWrapper}>
              <DonutChart attended={attendedDays} total={workDays} c={colors} />
              <Text style={styles.donutCenter}>{workDays}</Text>
            </View>
            <View style={styles.statsLegend}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.error }]} />
                <Text style={styles.legendText}>{missedDays} ({workDays > 0 ? Math.round((missedDays / workDays) * 100) : 0}%)</Text>
                <Text style={styles.legendLabel}>{t('employees.missed')}</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.textMuted }]} />
                <Text style={styles.legendText}>{remainingWorkDays} ({workDays > 0 ? Math.round((remainingWorkDays / workDays) * 100) : 0}%)</Text>
                <Text style={styles.legendLabel}>{t('employees.remaining')}</Text>
              </View>
            </View>
          </View>
          <Text style={styles.hoursText}>{t('employees.hours', { count: workDays * 8 })}</Text>
          <Text style={styles.hoursLabel}>{t('employees.perPlan')}</Text>
        </View>

        <View style={{ height: 32 }} />
      </ScrollView>
    </Screen>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    manual: { marginTop: 12, marginBottom: 2 },
    content: { paddingHorizontal: 16, paddingBottom: 32 },

    card: { ...glass(c, { soft: true }), borderRadius: 30, padding: 16, marginTop: 12 },
    cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
    cardIcon: { fontSize: 16, ...ff('700') },
    cardTitle: { fontSize: 15, ...ff('800'), color: c.text, flex: 1 },

    weekRow: { flexDirection: 'row', marginBottom: 8 },
    weekDayLabel: { flex: 1, textAlign: 'center', fontSize: 12, color: c.textMuted, ...ff('700') },

    calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
    dayCell: { width: '14.28%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', padding: 2 },
    dayCellWeekend: { backgroundColor: c.weekend, borderRadius: 22 },
    dayCellAbsent: { backgroundColor: c.errorSoft, borderRadius: 22 },
    dayCellToday: { backgroundColor: c.primary, borderRadius: 22 },
    dayCellSelected: { outlineWidth: 2, outlineStyle: 'solid', outlineColor: c.brandStrong, borderRadius: 22 },

    dayText: { fontSize: 14, ...ff('700'), color: c.text },
    dayTextWeekend: { color: c.primaryLight },
    dayTextAbsent: { color: c.error },
    dayTextToday: { color: '#fff', ...ff('900') },
    dayTextSelected: { color: c.primaryLight, ...ff('900') },

    entryExitRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
    entryExitItem: { flex: 1, alignItems: 'center', gap: 6 },
    entryExitTime: { fontSize: 22, ...ff('800'), color: c.text, letterSpacing: 1 },
    entryExitLabel: { fontSize: 12, color: c.textMuted, ...ff('700') },
    entryExitDivider: { width: 1, height: 36, backgroundColor: c.cardBorder, marginHorizontal: 16 },

    scheduleRow: { flexDirection: 'row', gap: 20 },
    scheduleItem: { flex: 1 },
    scheduleValue: { fontSize: 16, ...ff('800'), color: c.text },
    scheduleLabel: { fontSize: 12, color: c.textMuted, marginTop: 4, ...ff('700') },

    emptyText: { color: c.textMuted, textAlign: 'center', paddingVertical: 20, fontSize: 14, ...ff('700') },
    eventRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.cardBorder },
    eventTime: { fontSize: 14, ...ff('800'), color: c.text, width: 44 },
    eventDir: { fontSize: 13, color: c.textSecondary, ...ff('700') },

    statsRow: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingVertical: 8 },
    donutWrapper: { width: 160, height: 160, alignItems: 'center', justifyContent: 'center' },
    donutCenter: { position: 'absolute', fontSize: 28, ...ff('900'), color: c.text },
    statsLegend: { flex: 1, gap: 16 },
    legendItem: { gap: 4 },
    legendDot: { width: 10, height: 10, borderRadius: 5 },
    legendText: { fontSize: 18, ...ff('800'), color: c.text },
    legendLabel: { fontSize: 12, color: c.textSecondary, ...ff('700') },
    hoursText: { fontSize: 22, ...ff('800'), color: c.text, marginTop: 12 },
    hoursLabel: { fontSize: 12, color: c.textMuted, marginTop: 2, ...ff('700') },
  });
