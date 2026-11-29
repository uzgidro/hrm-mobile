// «Oyni to‘ldirish» (manager): server month fill of a duty group. The first
// request is always a preview (apply:false, nothing is written); the second, with
// the same inputs, applies it. Mirrors the web v2 FillMonthModal.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs, { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { toast } from '@/lib/toast';
import { MonthNavigator } from '@/components/MonthNavigator';
import { Button, Chip, Segmented, Sheet, Text } from '@/ui';
import { useTheme } from '@/theme/ThemeProvider';
import type { NavbatchilikGroup } from '@/types';
import { useFillGroupMonth } from '../api/mutations';
import { ALL_SHIFTS, fillDefaults, skippedByRules, type FillMode, type FillResult } from '../dutyFill';
import { blockedLabelKey, trimTime } from '../duty';

export function FillMonthSheet({
  group,
  initialMonth,
  onClose,
  onDone,
}: {
  group: NavbatchilikGroup;
  /** 'YYYY-MM' — the roster's month. */
  initialMonth?: string;
  onClose: () => void;
  onDone: (count: number) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const defaults = fillDefaults(group);
  const [month, setMonth] = useState<Dayjs>(() => dayjs(`${initialMonth ?? dayjs().format('YYYY-MM')}-01`));
  const [mode, setMode] = useState<FillMode>(defaults.mode);
  const [shift, setShift] = useState<number>(defaults.shift);
  const [preview, setPreview] = useState<FillResult | null>(null);
  const run = useFillGroupMonth(group.id);
  const shifts = group.shifts ?? [];
  const monthKey = month.format('YYYY-MM');
  const reset = () => setPreview(null);

  const doPreview = async () => {
    try {
      setPreview(await run.mutateAsync({ month: monthKey, mode, shiftIndex: shift, apply: false }));
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('errors.generic')));
    }
  };
  const doApply = async () => {
    try {
      const res = await run.mutateAsync({ month: monthKey, mode, shiftIndex: shift, apply: true });
      onDone(res.written ?? 0);
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('errors.generic')));
    }
  };

  const ruleSkips = preview ? skippedByRules(preview) : 0;

  return (
    <Sheet scroll visible onClose={onClose} title={t('dutyRoster.fillTitle')}>
      <View style={styles.body}>
        <Text variant="caption" tone="subtle">{group.name}</Text>

        <MonthNavigator month={month} onChange={(m) => { setMonth(m); reset(); }} />

        <Segmented<FillMode>
          value={mode}
          onChange={(v) => { setMode(v); reset(); }}
          options={[
            { value: 'rotate', label: t('dutyRoster.modeRotate') },
            { value: 'copy_previous', label: t('dutyRoster.modeCopy') },
            { value: 'all_weekly', label: t('dutyRoster.modeAllWeekly') },
          ]}
        />
        <Text variant="caption" tone="muted">
          {mode === 'all_weekly' ? t('dutyRoster.modeAllWeeklyHint') : t('dutyRoster.fillHint')}
        </Text>

        {shifts.length > 1 && mode !== 'all_weekly' && (
          <View style={styles.block}>
            <Text variant="label" tone="muted">{t('dutyRoster.shift')}</Text>
            <View style={styles.chips}>
              <Chip label={t('dutyRoster.allShifts')} selected={shift === ALL_SHIFTS} onPress={() => { setShift(ALL_SHIFTS); reset(); }} />
              {shifts.map((s, i) => (
                <Chip
                  key={i}
                  label={`${s.name} ${trimTime(s.start)}–${trimTime(s.end)}`}
                  selected={shift === i}
                  onPress={() => { setShift(i); reset(); }}
                />
              ))}
            </View>
          </View>
        )}

        {preview && (
          <View style={styles.block}>
            <Text variant="label">
              {t('dutyRoster.summary', { count: preview.writable })}
              {preview.skipped.length > 0 ? ` · ${t('dutyRoster.skipped', { count: preview.skipped.length })}` : ''}
            </Text>
            {ruleSkips > 0 && (
              <Text variant="caption" style={{ color: colors.warning }}>
                {t('dutyRoster.skippedByRules', { count: ruleSkips })}
              </Text>
            )}
            {preview.items.length === 0 ? (
              <Text variant="body" tone="muted">{t('dutyRoster.nothing')}</Text>
            ) : (
              preview.items.map((it) => (
                <View key={`${it.date}_${it.employee_id}_${it.shift_name ?? ''}`} style={styles.row}>
                  <Text variant="caption" tone="muted">{dayjs(it.date).format('DD.MM')}</Text>
                  <Text variant="body" style={styles.grow} numberOfLines={1}>{it.employee_name}</Text>
                  <Text variant="caption" tone="muted">{it.shift_name} {trimTime(it.start)}–{trimTime(it.end)}</Text>
                </View>
              ))
            )}
          </View>
        )}

        {preview && (preview.members?.length ?? 0) > 0 && (
          <View style={styles.block}>
            <Text variant="label">{t('dutyRoster.loadTitle')}</Text>
            <View style={styles.row}>
              <Text variant="caption" tone="muted" style={styles.grow}>{t('dutyRoster.loadName')}</Text>
              <Text variant="caption" tone="muted" style={styles.num}>{t('dutyRoster.loadPrev')}</Text>
              <Text variant="caption" tone="muted" style={styles.num}>{t('dutyRoster.loadCurrent')}</Text>
              <Text variant="caption" tone="muted" style={styles.num}>{t('dutyRoster.loadNext')}</Text>
              <Text variant="caption" tone="muted" style={styles.num}>{t('dutyRoster.loadAway')}</Text>
            </View>
            {preview.members!.map((m) => (
              <View key={m.employee_id} style={styles.row}>
                <Text variant="body" style={styles.grow} numberOfLines={1}>{m.employee_name}</Text>
                <Text variant="caption" tone="muted" style={styles.num}>{m.prev}</Text>
                <Text variant="label" style={styles.num}>{m.current}</Text>
                <Text variant="caption" tone="muted" style={styles.num}>{m.next}</Text>
                <Text variant="caption" tone="subtle" style={styles.num}>{m.blocked_days || '—'}</Text>
              </View>
            ))}
          </View>
        )}

        {preview && (preview.blocked?.length ?? 0) > 0 && (
          <View style={styles.block}>
            <Text variant="label">{t('dutyRoster.blockedTitle', { count: preview.blocked!.length })}</Text>
            {preview.blocked!.map((b) => (
              <View key={`${b.date}_${b.employee_id}`} style={styles.row}>
                <Text variant="caption" tone="muted">{dayjs(b.date).format('DD.MM')}</Text>
                <Text variant="body" style={styles.grow} numberOfLines={1}>{b.employee_name}</Text>
                <Text variant="caption" tone="muted">{t(blockedLabelKey(b.reason))}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.footer}>
          <Button label={t('common.cancel')} variant="ghost" onPress={onClose} disabled={run.isPending} />
          {preview ? (
            <Button
              label={t('dutyRoster.apply', { count: preview.writable })}
              onPress={doApply}
              loading={run.isPending}
              disabled={preview.writable === 0}
            />
          ) : (
            <Button label={t('dutyRoster.preview')} onPress={doPreview} loading={run.isPending} />
          )}
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  block: { gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  grow: { flex: 1 },
  num: { width: 44, textAlign: 'right' },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
});
