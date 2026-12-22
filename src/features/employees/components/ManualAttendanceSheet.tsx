// Correcting one employee's day by hand (web v2 ManualAttendanceModal): date, day type, in/out,
// reason, and the corrections already made. Bulk correction is web only.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { getApiErrorMessage } from '@/api/errors';
import { DatePickerModal } from '@/components/DatePicker';
import { FormInput } from '@/components/FormInput';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { Button, Chip, IconButton, SelectField, Sheet, Skeleton, Text } from '@/ui';
import {
  attendanceLocksQuery, deleteManualDay, invalidateAttendance, manualDayTypesQuery, manualRowsQuery, saveManualDay,
} from '../api/manualAttendance';
import {
  formForDate, lockForDay, manualBody, manualFormError, maskTime, type ManualForm, type ManualRow,
} from '../utils/manualAttendance';

const REASONS = ['turnstile', 'trip', 'event', 'power', 'sick'] as const;
const day = (iso: string) => dayjs(iso).format('DD.MM.YYYY');

export function ManualAttendanceSheet({
  employeeId, employeeName, branchId, initialDate, onClose,
}: {
  employeeId: number;
  employeeName?: string | null;
  branchId: number | null;
  initialDate?: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const qc = useQueryClient();
  const today = dayjs().format('YYYY-MM-DD');
  const start = initialDate && initialDate <= today ? initialDate : today;

  const typesQ = useQuery(manualDayTypesQuery());
  const rowsQ = useQuery(manualRowsQuery(employeeId));
  const locksQ = useQuery(attendanceLocksQuery(branchId));
  const rows = rowsQ.data ?? [];
  const locks = locksQ.data ?? [];

  // `null` = untouched: the form then follows the stored correction of the start date.
  const [draft, setDraft] = useState<ManualForm | null>(null);
  const form = draft ?? formForDate(start, rows);
  const patch = (p: Partial<ManualForm>) => setDraft({ ...form, ...p });
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');

  const lock = lockForDay(locks, form.date);
  const existing = rows.find((r) => r.work_date === form.date);
  const types = typesQ.data ?? [];
  const typeLabel = (v: string) => types.find((x) => x.value === v)?.label ?? v;

  const fail = (e: unknown) => setError(getApiErrorMessage(e, t('errors.actionFailed')));
  const save = useMutation({
    mutationFn: saveManualDay,
    meta: { skipErrorToast: true },
    onSuccess: () => {
      toast.success(t('attendance.manual.saved'));
      void invalidateAttendance(qc);
    },
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: deleteManualDay,
    meta: { skipErrorToast: true },
    onSuccess: () => {
      toast.success(t('attendance.manual.removed'));
      setDraft(null);
      void invalidateAttendance(qc);
    },
    onError: fail,
  });

  const submit = () => {
    const problem = manualFormError(form, today);
    if (problem) {
      setError(t(`attendance.manual.error.${problem}`));
      return;
    }
    setError('');
    setDraft(form);
    save.mutate(manualBody(employeeId, form));
  };

  const askRemove = async (row: ManualRow) => {
    const ok = await confirm({
      title: t('attendance.manual.removeTitle'),
      message: t('attendance.manual.removeConfirm', { date: day(row.work_date) }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      icon: 'trash',
      destructive: true,
    });
    if (ok) {
      setError('');
      remove.mutate(row.id);
    }
  };

  return (
    <Sheet visible onClose={onClose} title={t('attendance.manual.title')} scroll>
      <View style={styles.body}>
        {!!employeeName && <Text variant="label" tone="muted">{employeeName}</Text>}
        <View style={[styles.notice, { backgroundColor: c.warningSoft }]}>
          <Text variant="caption">{t('attendance.manual.warning')}</Text>
        </View>
        {lock && (
          <View testID="manual-locked" style={[styles.notice, { backgroundColor: c.dangerSoft }]}>
            <Text variant="label" tone="danger">
              {t('attendance.manual.locked', { from: day(lock.period_start), to: day(lock.period_end) })}
            </Text>
          </View>
        )}

        <SelectField
          testID="manual-date"
          label={t('attendance.manual.date')}
          value={day(form.date)}
          icon="calendar"
          onPress={() => setPicking(true)}
        />
        {!!existing && <Text variant="caption" tone="muted">{t('attendance.manual.replaces')}</Text>}

        <Text variant="label" tone="muted">{t('attendance.manual.dayType')}</Text>
        {typesQ.isError ? (
          <Button label={t('common.retry')} variant="soft" onPress={() => void typesQ.refetch()} />
        ) : (
          <View style={styles.chips}>
            {types.map((x) => (
              <Chip
                key={x.value}
                testID={`manual-type-${x.value}`}
                label={x.label}
                selected={form.dayType === x.value}
                onPress={() => patch({ dayType: x.value })}
              />
            ))}
          </View>
        )}

        {form.dayType === 'present' && (
          <View style={styles.times}>
            <View style={styles.time}>
              <FormInput
                testID="manual-in"
                label={t('attendance.manual.checkIn')}
                value={form.checkIn}
                placeholder="09:00"
                keyboardType="number-pad"
                maxLength={5}
                onChangeText={(v) => patch({ checkIn: maskTime(v) })}
              />
            </View>
            <View style={styles.time}>
              <FormInput
                testID="manual-out"
                label={t('attendance.manual.checkOut')}
                value={form.checkOut}
                placeholder="18:00"
                keyboardType="number-pad"
                maxLength={5}
                onChangeText={(v) => patch({ checkOut: maskTime(v) })}
              />
            </View>
          </View>
        )}

        <FormInput
          testID="manual-comment"
          label={t('attendance.manual.comment')}
          value={form.comment}
          placeholder={t('attendance.manual.commentPlaceholder')}
          onChangeText={(v) => patch({ comment: v })}
        />
        <View style={styles.chips}>
          {REASONS.map((r) => (
            <Chip key={r} label={t(`attendance.manual.reason.${r}`)} onPress={() => patch({ comment: t(`attendance.manual.reason.${r}`) })} />
          ))}
        </View>

        {!!error && <Text variant="label" tone="danger" accessibilityRole="alert">{error}</Text>}
        <Button
          testID="manual-save"
          label={t('common.save')}
          onPress={submit}
          loading={save.isPending}
          disabled={!!lock || remove.isPending}
          full
        />

        <Text variant="heading" accessibilityRole="header">{t('attendance.manual.existing')}</Text>
        {rowsQ.isError ? (
          <View style={styles.body}>
            <Text variant="label" tone="danger">{getApiErrorMessage(rowsQ.error, t('errors.refreshFailed'))}</Text>
            <Button label={t('common.retry')} variant="soft" onPress={() => void rowsQ.refetch()} />
          </View>
        ) : rowsQ.isLoading ? (
          <Skeleton height={14} />
        ) : rows.length === 0 ? (
          <Text variant="label" tone="muted">{t('attendance.manual.none')}</Text>
        ) : (
          rows.map((r) => (
            <View key={r.id} style={[styles.row, { borderColor: c.border }]}>
              <View style={styles.rowText}>
                <Text variant="label">{`${day(r.work_date)} · ${typeLabel(r.day_type)}`}</Text>
                <Text variant="caption" tone="muted">
                  {[[r.check_in, r.check_out].filter(Boolean).join(' – '), r.comment, r.created_by_name].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <IconButton
                testID={`manual-edit-${r.id}`}
                icon="edit"
                accessibilityLabel={`${t('common.edit')} ${day(r.work_date)}`}
                onPress={() => { setError(''); setDraft(formForDate(r.work_date, rows)); }}
              />
              <IconButton
                testID={`manual-delete-${r.id}`}
                icon="trash"
                accessibilityLabel={`${t('common.delete')} ${day(r.work_date)}`}
                disabled={!!lockForDay(locks, r.work_date) || remove.isPending}
                onPress={() => void askRemove(r)}
              />
            </View>
          ))
        )}
      </View>
      <DatePickerModal
        visible={picking}
        value={form.date}
        max={today}
        title={t('attendance.manual.date')}
        onConfirm={(iso) => { setError(''); setDraft(formForDate(iso, rows)); }}
        onClose={() => setPicking(false)}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 10, paddingBottom: 8 },
  notice: { borderRadius: radii.md, padding: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  times: { flexDirection: 'row', gap: 12 },
  time: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  rowText: { flex: 1, gap: 2 },
});
