import { useState } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Modal } from '@/components/LockAwareModal';
import { Text } from '@/ui/scaled';
import dayjs, { Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { pill, sheetSurface } from '@/theme/tokens';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
import { Icon } from './Icon';
import type { ThemeColors } from '../theme/palettes';
import { ff } from '@/theme/typography';
import { monthName, weekdayNameShort } from '@/i18n/dates';
import { useTightLabel } from '@/store/textSizeStore';
import { useBreakpoint } from '../utils/responsive';
import { buildMonthCells, WEEK_DAY_INDEXES } from '../utils/calendarGrid';
import { trackChoice } from '@/services/actionLog/events';

export function DatePickerModal({
  visible, value, title, onConfirm, onClose, min, max,
}: { visible: boolean; value?: string | null; title: string; onConfirm: (iso: string) => void; onClose: () => void; min?: string | null; max?: string | null }) {
  const { colors } = useTheme();
  const dp = useThemedStyles(makeDp);
  const weekDay = useTightLabel();
  const { t } = useTranslation();
  const bp = useBreakpoint();
  const init = value ? dayjs(value) : dayjs();
  const [month, setMonth] = useState<Dayjs>(init.startOf('month'));
  const [selected, setSelected] = useState<Dayjs>(init);

  const cells = buildMonthCells(month);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[dp.overlay, bp.isTablet && dp.overlayCentered]}>
        <View style={[dp.sheet, bp.isTablet && dp.sheetTablet]}>
          <View style={dp.header}>
            <TouchableOpacity onPress={onClose} style={dp.headBtn}><Text style={dp.cancelText}>{t('common.cancel')}</Text></TouchableOpacity>
            <Text style={dp.title}>{title}</Text>
            <TouchableOpacity onPress={() => { trackChoice(title, selected.format('DD.MM.YYYY')); onConfirm(selected.format('YYYY-MM-DD')); onClose(); }} style={dp.headBtn}>
              <Text style={dp.confirmText}>{t('common.done')}</Text>
            </TouchableOpacity>
          </View>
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
              const iso = dt.format('YYYY-MM-DD');
              const outOfRange = (!!min && iso < min) || (!!max && iso > max);
              return (
                <TouchableOpacity key={day} style={[dp.cell, isToday && dp.cellToday, isSel && dp.cellSel, outOfRange && { opacity: 0.3 }]} onPress={() => setSelected(dt)} disabled={outOfRange} activeOpacity={0.7}>
                  <Text style={[dp.cellText, isToday && dp.cellTextToday, isSel && dp.cellTextSel]}>{String(day).padStart(2, '0')}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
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
    cellDis: { opacity: 0.3 },
  });
