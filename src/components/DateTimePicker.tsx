// Date + time bottom-sheet picker (hour/minute), used by forms that need a
// precise moment (e.g. visitor valid_from / valid_until — matches the web's
// datetime-local input). Returns an ISO string via onConfirm.
import { useEffect, useState } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Modal } from '@/components/LockAwareModal';
import { Text } from '@/ui/scaled';
import dayjs, { Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { sheetSurface, pill } from '@/theme/tokens';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
import type { ThemeColors } from '../theme/palettes';
import { ff } from '@/theme/typography';
import { Icon } from './Icon';
import { monthName, weekdayNameShort } from '@/i18n/dates';
import { useTightLabel } from '@/store/textSizeStore';
import { useBreakpoint } from '../utils/responsive';
import { buildMonthCells, stepHour, stepMinute, WEEK_DAY_INDEXES } from '../utils/calendarGrid';
import { trackChoice } from '@/services/actionLog/events';

export function DateTimePickerModal({
  visible, value, title, onConfirm, onClose,
}: { visible: boolean; value?: string | null; title: string; onConfirm: (iso: string) => void; onClose: () => void }) {
  const dp = useThemedStyles(makeDp);
  const weekDay = useTightLabel();
  const { colors } = useTheme();
  const { t } = useTranslation();
  const bp = useBreakpoint();
  const init = value ? dayjs(value) : dayjs();
  const [tab, setTab] = useState<'date' | 'time'>('date');
  const [month, setMonth] = useState<Dayjs>(init.startOf('month'));
  const [selected, setSelected] = useState<Dayjs>(init);

  // Re-sync to the latest value each time the sheet opens.
  useEffect(() => {
    if (visible) {
      const v = value ? dayjs(value) : dayjs();
      setSelected(v);
      setMonth(v.startOf('month'));
      setTab('date');
    }
  }, [visible, value]);

  const cells = buildMonthCells(month);

  const changeHour = (d: number) => setSelected((s) => s.hour(stepHour(s.hour(), d)));
  const changeMinute = (d: number) => setSelected((s) => s.minute(stepMinute(s.minute(), d)));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[dp.overlay, bp.isTablet && dp.overlayCentered]}>
        <View style={[dp.sheet, bp.isTablet && dp.sheetTablet]}>
          <View style={dp.header}>
            <TouchableOpacity onPress={onClose} style={dp.headBtn}><Text style={dp.cancelText}>{t('common.cancel')}</Text></TouchableOpacity>
            <Text style={dp.title}>{title}</Text>
            <TouchableOpacity onPress={() => { trackChoice(title, selected.format('DD.MM.YYYY HH:mm')); onConfirm(selected.second(0).toISOString()); onClose(); }} style={dp.headBtn}>
              <Text style={dp.confirmText}>{t('common.done')}</Text>
            </TouchableOpacity>
          </View>

          <View style={dp.tabs}>
            <TouchableOpacity style={[dp.tab, dp.tabRow, tab === 'date' && dp.tabActive]} onPress={() => setTab('date')}>
              <Icon name="calendar" size={16} color={tab === 'date' ? colors.onPrimary : colors.textMuted} />
              <Text style={[dp.tabText, tab === 'date' && dp.tabTextActive]}>{selected.format('DD.MM.YYYY')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[dp.tab, dp.tabRow, tab === 'time' && dp.tabActive]} onPress={() => setTab('time')}>
              <Icon name="clock" size={16} color={tab === 'time' ? colors.onPrimary : colors.textMuted} />
              <Text style={[dp.tabText, tab === 'time' && dp.tabTextActive]}>{selected.format('HH:mm')}</Text>
            </TouchableOpacity>
          </View>

          {tab === 'date' ? (
            <View style={dp.calWrap}>
              <View style={dp.monthNav}>
                <TouchableOpacity onPress={() => setMonth(month.subtract(1, 'month'))} style={dp.navBtn}><Icon name="chevronLeft" size={20} color={colors.text} /></TouchableOpacity>
                <Text style={dp.monthLabel}>{monthName(month.month())} {month.year()}</Text>
                <TouchableOpacity onPress={() => setMonth(month.add(1, 'month'))} style={dp.navBtn}><Icon name="chevronRight" size={20} color={colors.text} /></TouchableOpacity>
              </View>
              <View style={dp.weekRow}>{WEEK_DAY_INDEXES.map((d) => <Text key={d} numberOfLines={1} style={[dp.weekDay, { fontSize: 11 * weekDay }]}>{weekdayNameShort(d)}</Text>)}</View>
              <View style={dp.grid}>
                {cells.map((day, i) => {
                  if (!day) return <View key={`e-${i}`} style={dp.cell} />;
                  const dt = month.date(day);
                  const isSel = selected.format('YYYY-MM-DD') === dt.format('YYYY-MM-DD');
                  const isToday = dt.format('YYYY-MM-DD') === dayjs().format('YYYY-MM-DD');
                  return (
                    <TouchableOpacity
                      key={day}
                      style={[dp.cell, isToday && dp.cellToday, isSel && dp.cellSel]}
                      onPress={() => { setSelected(dt.hour(selected.hour()).minute(selected.minute())); setTab('time'); }}
                      activeOpacity={0.7}
                    >
                      <Text style={[dp.cellText, isToday && dp.cellTextToday, isSel && dp.cellTextSel]}>{String(day).padStart(2, '0')}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ) : (
            <View style={dp.timePicker}>
              <View style={dp.timeRow}>
                <View style={dp.timeCol}>
                  <TouchableOpacity style={dp.timeBtn} onPress={() => changeHour(1)}><Icon name="arrowUp" size={20} color={colors.brandStrong} /></TouchableOpacity>
                  <Text style={dp.timeVal}>{String(selected.hour()).padStart(2, '0')}</Text>
                  <TouchableOpacity style={dp.timeBtn} onPress={() => changeHour(-1)}><Icon name="arrowDown" size={20} color={colors.brandStrong} /></TouchableOpacity>
                  <Text style={dp.timeUnit}>{t('components.hourUnit')}</Text>
                </View>
                <Text style={dp.timeSep}>:</Text>
                <View style={dp.timeCol}>
                  <TouchableOpacity style={dp.timeBtn} onPress={() => changeMinute(5)}><Icon name="arrowUp" size={20} color={colors.brandStrong} /></TouchableOpacity>
                  <Text style={dp.timeVal}>{String(selected.minute()).padStart(2, '0')}</Text>
                  <TouchableOpacity style={dp.timeBtn} onPress={() => changeMinute(-5)}><Icon name="arrowDown" size={20} color={colors.brandStrong} /></TouchableOpacity>
                  <Text style={dp.timeUnit}>{t('components.minuteUnit')}</Text>
                </View>
              </View>
              <View style={dp.quickMins}>
                {[0, 15, 30, 45].map((mm) => (
                  <TouchableOpacity key={mm} style={[dp.quickBtn, selected.minute() === mm && dp.quickBtnActive]} onPress={() => setSelected((s) => s.minute(mm))}>
                    <Text style={[dp.quickBtnText, selected.minute() === mm && dp.quickBtnTextActive]}>:{String(mm).padStart(2, '0')}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const makeDp = (c: ThemeColors) =>
  StyleSheet.create({
    overlay: { flex: 1, backgroundColor: c.overlay, justifyContent: 'flex-end' },
    overlayCentered: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
    sheet: { ...sheetSurface(c), borderRadius: 40, margin: 8, paddingBottom: 24 },
    sheetTablet: {
      width: '100%', maxWidth: 420, maxHeight: '80%',
    },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 20, paddingTop: 10 },
    headBtn: { minHeight: 44, justifyContent: 'center' },
    title: { flexShrink: 1, textAlign: 'center', fontSize: 17, ...ff('800'), color: c.text },
    cancelText: { fontSize: 17, color: c.textSecondary, ...ff('400') },
    confirmText: { fontSize: 17, color: c.brandStrong, ...ff('800') },

    tabs: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 14 },
    tab: { flex: 1, alignItems: 'center', minHeight: 44, paddingHorizontal: 10, borderRadius: 22, justifyContent: 'center', ...pill(c) },
    tabRow: { flexDirection: 'row', gap: 6 },
    tabActive: { backgroundColor: c.brand, borderColor: c.brand },
    tabText: { fontSize: 15, ...ff('800'), color: c.text },
    tabTextActive: { color: c.fgOnBrand },

    calWrap: { paddingTop: 6 },
    monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 14 },
    navBtn: { width: 44, height: 44, borderRadius: 22, ...pill(c), alignItems: 'center', justifyContent: 'center' },
    monthLabel: { fontSize: 17, ...ff('800'), color: c.text },
    weekRow: { flexDirection: 'row', paddingHorizontal: 12, paddingTop: 10 },
    weekDay: { flex: 1, textAlign: 'center', fontSize: 11, color: c.textMuted, ...ff('700') },
    grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingTop: 6 },
    cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
    cellToday: { borderWidth: 1, borderColor: c.primary, borderRadius: 999 },
    cellSel: { backgroundColor: c.primary, borderRadius: 999, borderColor: c.primary },
    cellText: { fontSize: 17, color: c.text, ...ff('400') },
    cellTextToday: { color: c.brandStrong, ...ff('800') },
    cellTextSel: { color: c.onPrimary },

    timePicker: { paddingTop: 24, paddingBottom: 8, alignItems: 'center', gap: 18 },
    timeRow: { flexDirection: 'row', alignItems: 'center', gap: 18 },
    timeCol: { alignItems: 'center', gap: 6 },
    timeBtn: { width: 56, height: 44, borderRadius: 22, ...pill(c), alignItems: 'center', justifyContent: 'center' },
    timeVal: { fontSize: 40, ...ff('900'), color: c.text, letterSpacing: 1, minWidth: 64, textAlign: 'center' },
    timeUnit: { fontSize: 11, color: c.textMuted, marginTop: 2, ...ff('700') },
    timeSep: { fontSize: 36, ...ff('900'), color: c.textMuted, marginBottom: 18 },
    quickMins: { flexDirection: 'row', gap: 8 },
    quickBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', ...pill(c) },
    quickBtnActive: { backgroundColor: c.brand, borderColor: c.brand },
    quickBtnText: { fontSize: 15, ...ff('800'), color: c.text },
    quickBtnTextActive: { color: c.fgOnBrand },
  });
