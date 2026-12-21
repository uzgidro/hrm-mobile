// The full-time order's own part of the form: what the employee has now → what the order gives,
// and where the hours come from (automatic / typed here). Web v2 `FullTimeFields.tsx`.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { weekdayNameShort } from '@/i18n/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { Chip, Segmented, Text } from '@/ui';
import type { TempOrder } from '../api/queries';
import {
  describeSchedule,
  hoursBody,
  type AutomaticHours,
  type ScheduleSnapshot,
  type TypedHours,
} from '../utils/fullTime';

const WEEK = [0, 1, 2, 3, 4, 5, 6];
/** 0 = Monday (backend) → dayjs, where 0 = Sunday. */
const dayShort = (d: number) => weekdayNameShort((d + 1) % 7);
const fmt = (d?: string | null) => (d ? dayjs(d).format('DD.MM.YYYY') : '');

export function useDescribeSchedule() {
  const { t } = useTranslation();
  return (s?: Partial<ScheduleSnapshot> | null, withLunch = false) =>
    describeSchedule(s, {
      short: WEEK.map(dayShort),
      everyDay: t('tempOrders.everyDay'),
      twoWeekCycle: t('tempOrders.twoWeekCycle'),
      lunch: withLunch ? (range) => t('tempOrders.lunchRange', { range }) : undefined,
    });
}

/** «05.01.2027 · 0.5 → 1 stavka · 09:00–18:00 · Du–Ju · Kuchga kirdi» — the list row's second line. */
export function useFullTimeLine() {
  const { t } = useTranslation();
  const describe = useDescribeSchedule();
  return (r: TempOrder): string => {
    const change = r.schedule_change;
    const date = fmt(r.start_date);
    return [
      // «Effective <date>» already names the date.
      r.transfer_status === 'scheduled' ? '' : date,
      t('tempOrders.rateChange', { from: change?.from?.stavka ?? '—' }),
      change?.to ? describe(change.to) : t('tempOrders.hoursAuto'),
      r.transfer_status ? t(`tempOrders.fullTime_${r.transfer_status}`, { date, defaultValue: '' }) : '',
    ]
      .filter(Boolean)
      .join(' · ');
  };
}

export function FullTimeSection({
  current,
  automatic,
  start,
  typed,
  onManual,
  onHours,
  lockedTo,
}: {
  /** Schedule before the order; null until an employee is picked. */
  current?: Partial<ScheduleSnapshot> | null;
  automatic?: AutomaticHours | null;
  start: string;
  /** null — automatic hours. */
  typed: TypedHours | null;
  onManual: (manual: boolean) => void;
  onHours: (h: TypedHours) => void;
  /** Set once the order has taken effect: what it wrote. */
  lockedTo?: Partial<ScheduleSnapshot> | null;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const describe = useDescribeSchedule();
  const locked = !!lockedTo;
  const next = lockedTo ?? (typed ? hoursBody(typed) : automatic);
  const set = (patch: Partial<TypedHours>) => typed && onHours({ ...typed, ...patch });

  return (
    <>
      {!!current && (
        <View style={[styles.box, { backgroundColor: c.surface2 }]} testID="full-time-summary">
          <View>
            <Text variant="caption" tone="muted">{t(locked ? 'tempOrders.rateBefore' : 'tempOrders.rateNow')}</Text>
            <Text variant="label">{t('tempOrders.rate', { rate: current.stavka ?? 1 })}</Text>
            <Text variant="caption" tone="muted">{describe(current) || '—'}</Text>
          </View>
          <View style={[styles.line, { backgroundColor: c.border }]} />
          <View>
            <Text variant="caption" tone="muted">{t('tempOrders.rateFrom', { date: fmt(start) })}</Text>
            <Text variant="label">{t('tempOrders.rate', { rate: 1 })}</Text>
            <Text variant="caption" tone="muted">{describe(next, true) || '—'}</Text>
          </View>
        </View>
      )}
      {!locked && (
        <View style={styles.block}>
          <Text variant="label">{t('tempOrders.hours')}</Text>
          <Segmented
            testID="full-time-hours-mode"
            value={typed ? 'manual' : 'auto'}
            onChange={(m) => onManual(m === 'manual')}
            options={[
              { value: 'auto', label: t('tempOrders.hoursAuto') },
              { value: 'manual', label: t('tempOrders.hoursManual') },
            ]}
          />
          {!typed && !!automatic && (
            <Text variant="caption" tone="muted">
              {t(`tempOrders.hoursSource_${automatic.source}`, { name: automatic.template_name ?? '' })}
            </Text>
          )}
        </View>
      )}
      {!locked && !!typed && (
        <>
          <View style={styles.row}>
            <View style={styles.flex}>
              <FormInput testID="full-time-start" label={t('tempOrders.workStart')} value={typed.start} onChangeText={(v) => set({ start: v })} placeholder="09:00" required />
            </View>
            <View style={styles.flex}>
              <FormInput testID="full-time-end" label={t('tempOrders.workEnd')} value={typed.end} onChangeText={(v) => set({ end: v })} placeholder="18:00" required />
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.flex}>
              <FormInput testID="full-time-lunch-start" label={t('tempOrders.lunchStart')} value={typed.lunchStart} onChangeText={(v) => set({ lunchStart: v })} placeholder="13:00" />
            </View>
            <View style={styles.flex}>
              <FormInput testID="full-time-lunch-end" label={t('tempOrders.lunchEnd')} value={typed.lunchEnd} onChangeText={(v) => set({ lunchEnd: v })} placeholder="14:00" />
            </View>
          </View>
          <View style={styles.block}>
            <Text variant="label">{t('tempOrders.workDays')}</Text>
            <View style={styles.days}>
              {WEEK.map((d) => {
                const on = typed.days.includes(d);
                return (
                  <Chip
                    key={d}
                    testID={`full-time-day-${d}`}
                    label={dayShort(d)}
                    selected={on}
                    onPress={() => set({ days: on ? typed.days.filter((x) => x !== d) : [...typed.days, d].sort((a, b) => a - b) })}
                  />
                );
              })}
            </View>
          </View>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radii.md, padding: 12, gap: 10 },
  line: { height: StyleSheet.hairlineWidth },
  block: { gap: 6 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
