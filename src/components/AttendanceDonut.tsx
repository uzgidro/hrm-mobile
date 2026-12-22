// Attendance donut chart with a tap-to-filter legend. Shared by the
// `attendance` feature (AttendanceDetailScreen) and the `dashboard` feature
// (HomeScreen's attendance content block) — lives here, not inside either
// feature, so neither has to cross-import the other (see
// `src/features/README.md`).
import React from 'react';
import { View, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Text } from '@/ui/scaled';
import { useTranslation } from 'react-i18next';
import Svg, { Circle, G } from 'react-native-svg';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { useTextScale } from '@/store/textSizeStore';
import type { AttendanceStatus } from '@/utils/attendanceRoster';

export function sectionColor(key: AttendanceStatus, c: ThemeColors) {
  if (key === 'present') return c.chart1;
  if (key === 'late') return c.chart2;
  if (key === 'onLeave') return c.chart5;
  return c.chart3;
}

interface AttendanceDonutProps {
  total: number;
  present: number;
  late: number;
  onLeave: number;
  activeFilter: AttendanceStatus | null;
  onFilter: (key: AttendanceStatus | null) => void;
  colors: ThemeColors;
  /** 180 on the full detail screen, smaller on the Home preview. Defaults to 180. */
  size?: number;
}

export const AttendanceDonut = React.memo(function AttendanceDonut({
  total, present, late, onLeave, activeFilter, onFilter, colors: c, size = 180,
}: AttendanceDonutProps) {
  const { t } = useTranslation();
  const scale = useTextScale();
  const absent = Math.max(0, total - present - late - onLeave);
  const cx = size / 2;
  const cy = size / 2;
  const R = size * (68 / 180);
  const stroke = size * (24 / 180);
  const circ = 2 * Math.PI * R;
  // Arcs start at 12 o'clock: the whole Svg is turned -90° by its wrapper View
  // (an SVG `transform` becomes an invalid `transform-origin` DOM prop on web).
  const turn = { transform: [{ rotate: '-90deg' }] };

  const allSegs: { value: number; color: string; key: AttendanceStatus }[] = [
    { value: present, color: c.chart1, key: 'present' },
    { value: late, color: c.chart2, key: 'late' },
    { value: onLeave, color: c.chart5, key: 'onLeave' },
    { value: absent, color: c.chart3, key: 'absent' },
  ];
  const segments = allSegs.filter((s) => s.value > 0 && total > 0);

  let offset = 0;
  const arcs = segments.map((seg) => {
    const dash = (seg.value / total) * circ;
    const arc = { ...seg, dash, offset };
    offset += dash;
    return arc;
  });

  const legendItems = [
    { key: 'present' as AttendanceStatus, count: present, color: c.chart1, label: t('attendance.legend.present') },
    { key: 'late' as AttendanceStatus, count: late, color: c.chart2, label: t('attendance.legend.late') },
    { key: 'absent' as AttendanceStatus, count: absent, color: c.chart3, label: t('attendance.legend.absent') },
    { key: 'onLeave' as AttendanceStatus, count: onLeave, color: c.chart5, label: t('attendance.legend.onLeave') },
  ].filter((it) => it.count > 0 || it.key === 'absent');

  const handleFilter = (key: AttendanceStatus) => onFilter(activeFilter === key ? null : key);
  // react-native-svg on web forwards touch-responder props to the DOM <circle>
  // (React warns «Unknown event handler property»). There the legend alone
  // filters; on device a tap on the arc does too.
  const arcPress = (key: AttendanceStatus) => (Platform.OS === 'web' ? undefined : () => handleFilter(key));

  return (
    <View style={styles.outer}>
      <View style={[styles.wrapper, { width: size, height: size }]}>
        <View style={turn}>
        <Svg width={size} height={size}>
          <G>
            <Circle cx={cx} cy={cy} r={R} fill="none" stroke={c.cardBorder} strokeWidth={stroke} />
            {arcs.map((arc, i) => (
              <Circle key={i} cx={cx} cy={cy} r={R} fill="none" stroke={arc.color}
                strokeWidth={activeFilter === null || activeFilter === arc.key ? stroke : stroke * 0.6}
                strokeDasharray={`${arc.dash} ${circ - arc.dash}`} strokeDashoffset={-arc.offset}
                opacity={activeFilter === null || activeFilter === arc.key ? 1 : 0.3} onPress={arcPress(arc.key)} />
            ))}
          </G>
        </Svg>
        </View>
        <View style={styles.center}>
          <Text style={[styles.total, ff('900'), { color: c.text }]}>{activeFilter ? (allSegs.find((s) => s.key === activeFilter)?.value ?? total) : total}</Text>
          {activeFilter && <Text style={[styles.filterLabel, ff('700'), { color: c.textMuted }]}>{t('attendance.clearFilter')}</Text>}
        </View>
      </View>
      <View style={[styles.legend, { flexBasis: 80 * scale }]}>
        {legendItems.map((it) => {
          const isActive = activeFilter === it.key;
          return (
            <TouchableOpacity key={it.key}
              style={[styles.legendItem, isActive && { backgroundColor: it.color + '18', borderRadius: 14, paddingHorizontal: 4 }]}
              onPress={() => handleFilter(it.key)} activeOpacity={0.7}>
              <View style={[styles.legendDot, { backgroundColor: it.color, opacity: !activeFilter || isActive ? 1 : 0.35 }]} />
              <View style={[styles.legendText, { opacity: !activeFilter || isActive ? 1 : 0.4 }]}>
                <Text style={[styles.legendCount, ff('900'), { color: c.text }]}>{it.count}</Text>
                <Text style={[styles.legendLabel, ff('700'), { color: c.textSecondary }]}>{it.label}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  // The legend goes under the ring when its words need more room than is left beside it.
  outer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 20, rowGap: 16, paddingHorizontal: 16 },
  wrapper: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  center: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  total: { fontSize: 30 },
  filterLabel: { fontSize: 9, marginTop: 2 },
  legend: { flexGrow: 1, flexShrink: 1, gap: 12 },
  legendText: { flexShrink: 1, minWidth: 0 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  legendDot: { width: 13, height: 13, borderRadius: 7 },
  legendCount: { fontSize: 20 },
  legendLabel: { fontSize: 12, marginTop: 1 },
});
