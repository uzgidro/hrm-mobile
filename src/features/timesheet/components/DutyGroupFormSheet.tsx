// Create / edit a duty group (structure managers). Mirrors the web v2 GroupModal:
// shifts with lunch, headcount and per-shift weekdays (+ presets incl. the
// "3 smena" workshop pattern), members/departments, the auto-fill rules section.
// Viewers are kept as they are on edit (their picker is web-only).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { toast } from '@/lib/toast';
import { useQuery } from '@tanstack/react-query';
import { useEmployeeListPicker } from '@/lib/useInfinitePicker';
import { useActiveBranchId } from '@/lib/useActiveBranch';
import { departmentOptionsQuery } from '@/utils/employees';
import { FormInput } from '@/components/FormInput';
import { PickerModal } from '@/components/PickerModal';
import { weekdayNameShort } from '@/i18n/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Chip, IconButton, SelectField, Segmented, Sheet, Text, Toggle } from '@/ui';
import type { DutyRules, NavbatchilikGroup, NavbatchilikShift } from '@/types';
import { useSaveNavbatchilikGroup } from '../api/mutations';
import { backendWeekdayToDayjs } from '../duty';
import {
  DEFAULT_SHIFT, THREE_SHIFT_PRESET, buildGroupBody, emptyGroupForm, groupToForm, maskClockInput,
  shiftHours, toggleShiftWeekday, validateGroupForm, type GroupFormState,
} from '../dutyGroupForm';

const WEEK = [0, 1, 2, 3, 4, 5, 6];

function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <View style={styles.flex}>
      <FormInput
        label={label}
        value={value}
        onChangeText={(v) => onChange(maskClockInput(v))}
        keyboardType="number-pad"
        placeholder="HH:MM"
        maxLength={5}
      />
    </View>
  );
}

export function DutyGroupFormSheet({ group, onClose, onSaved }: {
  /** null = create. */
  group: NavbatchilikGroup | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const branchId = useActiveBranchId();
  const [f, setF] = useState<GroupFormState>(() => (group ? groupToForm(group) : emptyGroupForm()));
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState<null | 'members' | 'depts'>(null);
  const [empSearch, setEmpSearch] = useState('');
  const save = useSaveNavbatchilikGroup();
  const employees = useEmployeeListPicker({ key: 'duty-group', search: empSearch, enabled: picker === 'members' });
  const depts = useQuery({ ...departmentOptionsQuery(branchId), enabled: picker === 'depts' });

  const set = (p: Partial<GroupFormState>) => { setF((s) => ({ ...s, ...p })); setError(null); };
  const setShift = (i: number, p: Partial<NavbatchilikShift>) =>
    set({ shifts: f.shifts.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  const setRules = (p: Partial<DutyRules>) => set({ rules: { ...f.rules, ...p } });
  const toggleDay = (d: number) =>
    set({ weekdays: f.weekdays.includes(d) ? f.weekdays.filter((x) => x !== d) : [...f.weekdays, d].sort() });
  const wdName = (d: number) => weekdayNameShort(backendWeekdayToDayjs(d));
  const numOrNull = (v: string, max: number) => {
    const n = Math.min(max, Math.max(0, Number(v.replace(/\D/g, '')) || 0));
    return n || null;
  };

  const submit = async () => {
    const err = validateGroupForm(f);
    if (err) return setError(t(`dutyRoster.${err}`));
    try {
      await save.mutateAsync({ id: group?.id ?? null, body: buildGroupBody(f, group?.organization_branch_id ?? branchId) });
      toast.success(t('dutyRoster.saved'));
      onSaved();
    } catch (e) {
      setError(getApiErrorMessage(e, t('errors.generic')));
    }
  };

  const mode = f.rules.fill_mode ?? 'rotate';
  const memberOptions = (employees.data ?? []).map((e) => ({
    value: e.id, label: e.legal_name, subLabel: e.job_position?.name, photo: e.photo_path, photoThumb: e.photo_thumb_path,
  }));
  const deptOptions = (depts.data ?? []).map((d) => ({ value: d.id, label: d.name || `#${d.id}` }));

  return (
    <Sheet scroll visible onClose={onClose} title={group ? t('dutyRoster.editTitle') : t('dutyRoster.createTitle')}>
      <View style={styles.form}>
        <FormInput label={t('dutyRoster.fieldName')} value={f.name} onChangeText={(v) => set({ name: v })} required />

        <Text variant="label" tone="muted">{t('dutyRoster.fieldWeekdays')}</Text>
        <View style={styles.chips}>
          <Chip label={t('dutyRoster.presetWorkdays')} onPress={() => set({ weekdays: [0, 1, 2, 3, 4] })} />
          <Chip label={t('dutyRoster.presetWeekend')} onPress={() => set({ weekdays: [5, 6] })} />
          <Chip label={t('dutyRoster.presetEveryDay')} onPress={() => set({ weekdays: WEEK })} />
        </View>
        <View style={styles.chips}>
          {WEEK.map((d) => (
            <Chip key={d} label={wdName(d)} selected={f.weekdays.includes(d)} onPress={() => toggleDay(d)} />
          ))}
        </View>

        <Text variant="label" tone="muted">{t('dutyRoster.fieldShifts')}</Text>
        <View style={styles.chips}>
          <Chip label={t('dutyRoster.presetOneShift')} onPress={() => set({ shifts: [{ name: t('dutyRoster.shiftDayName'), start: '09:00', end: '18:00' }] })} />
          <Chip
            label={t('dutyRoster.presetTwoShifts')}
            onPress={() => set({ shifts: [
              { name: t('dutyRoster.shiftDayName'), start: '08:00', end: '20:00' },
              { name: t('dutyRoster.shiftNightName'), start: '20:00', end: '08:00' },
            ] })}
          />
          <Chip label={t('dutyRoster.presetFullDay')} onPress={() => set({ shifts: [{ name: t('dutyRoster.shiftFullName'), start: '00:00', end: '24:00' }] })} />
          <Chip label={t('dutyRoster.presetThreeShifts')} onPress={() => set({ shifts: THREE_SHIFT_PRESET.map((s) => ({ ...s })) })} />
        </View>

        {f.shifts.map((s, i) => {
          const hours = shiftHours(s);
          return (
            <View key={i} style={[styles.shiftBox, { borderColor: colors.border }]}>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <FormInput label={t('dutyRoster.shiftName')} value={s.name ?? ''} onChangeText={(v) => setShift(i, { name: v })} />
                </View>
                {f.shifts.length > 1 && (
                  <IconButton icon="close" onPress={() => set({ shifts: f.shifts.filter((_, j) => j !== i) })} accessibilityLabel={t('dutyRoster.removeShift')} />
                )}
              </View>
              <View style={styles.row}>
                <TimeField label={t('dutyRoster.shiftStart')} value={s.start ?? ''} onChange={(v) => setShift(i, { start: v })} />
                <TimeField label={t('dutyRoster.shiftEnd')} value={s.end ?? ''} onChange={(v) => setShift(i, { end: v })} />
                <View style={styles.flex}>
                  <FormInput
                    label={t('dutyRoster.headcountUnit')}
                    value={String(s.headcount ?? 1)}
                    onChangeText={(v) => setShift(i, { headcount: Math.min(50, Math.max(1, Number(v.replace(/\D/g, '')) || 1)) })}
                    keyboardType="number-pad"
                    maxLength={2}
                  />
                </View>
              </View>
              <Text variant="caption" tone={hours > 0 ? 'subtle' : 'danger'}>
                {hours > 0 ? t('dutyRoster.shiftHours', { hours }) : t('dutyRoster.shiftBad')}
                {' · '}{t('dutyRoster.headcount')}
              </Text>
              <View style={styles.row}>
                <TimeField label={t('dutyRoster.lunchStart')} value={s.lunch_start ?? ''} onChange={(v) => setShift(i, { lunch_start: v || null })} />
                <TimeField label={t('dutyRoster.lunchEnd')} value={s.lunch_end ?? ''} onChange={(v) => setShift(i, { lunch_end: v || null })} />
                {(s.lunch_start || s.lunch_end) ? (
                  <IconButton icon="close" onPress={() => setShift(i, { lunch_start: null, lunch_end: null })} accessibilityLabel={t('dutyRoster.lunchClear')} />
                ) : null}
              </View>
              <Text variant="label" tone="muted">{t('dutyRoster.shiftDays')}</Text>
              <View style={styles.chips}>
                {WEEK.filter((d) => f.weekdays.includes(d)).map((d) => (
                  <Chip
                    key={d}
                    label={wdName(d)}
                    selected={!s.weekdays?.length || s.weekdays.includes(d)}
                    onPress={() => setShift(i, { weekdays: toggleShiftWeekday(s, f.weekdays, d) })}
                  />
                ))}
              </View>
            </View>
          );
        })}
        <Button label={t('dutyRoster.addShift')} variant="soft" icon="plus" onPress={() => set({ shifts: [...f.shifts, { ...DEFAULT_SHIFT, name: `${f.shifts.length + 1}-smena` }] })} />

        <SelectField
          label={t('dutyRoster.fieldDepartments')}
          value={f.deptIds.length ? String(f.deptIds.length) : ''}
          placeholder={t('dutyRoster.nothingPicked')}
          onPress={() => setPicker('depts')}
        />
        <Text variant="caption" tone="subtle">{t('dutyRoster.departmentsHint')}</Text>
        <SelectField
          label={t('dutyRoster.fieldMembers')}
          value={f.memberIds.length ? String(f.memberIds.length) : ''}
          placeholder={t('dutyRoster.nothingPicked')}
          icon="user"
          onPress={() => setPicker('members')}
        />

        <View style={styles.rules}>
          <Text variant="label">{t('dutyRoster.rulesTitle')}</Text>
          <Text variant="caption" tone="subtle">{t('dutyRoster.rulesHint')}</Text>
          <Segmented<'rotate' | 'all_weekly'>
            value={mode}
            onChange={(v) => setRules({ fill_mode: v })}
            options={[
              { value: 'rotate', label: t('dutyRoster.modeRotateRule') },
              { value: 'all_weekly', label: t('dutyRoster.modeAllWeekly') },
            ]}
          />
          <Text variant="caption" tone="subtle">{mode === 'rotate' ? t('dutyRoster.modeRotateHint') : t('dutyRoster.modeAllWeeklyHint')}</Text>
          {mode === 'rotate' && (
            <>
              <FormInput
                label={t('dutyRoster.ruleMinRest')}
                value={f.rules.min_rest_hours ? String(f.rules.min_rest_hours) : ''}
                onChangeText={(v) => setRules({ min_rest_hours: numOrNull(v, 72) ?? 0 })}
                keyboardType="number-pad"
                placeholder="0"
                maxLength={2}
              />
              <FormInput
                label={t('dutyRoster.ruleMaxPerMonth')}
                value={f.rules.max_per_month ? String(f.rules.max_per_month) : ''}
                onChangeText={(v) => setRules({ max_per_month: numOrNull(v, 31) })}
                keyboardType="number-pad"
                placeholder={t('dutyRoster.ruleNoLimit')}
                maxLength={2}
              />
              <FormInput
                label={t('dutyRoster.ruleMaxConsecutive')}
                value={f.rules.max_consecutive_days ? String(f.rules.max_consecutive_days) : ''}
                onChangeText={(v) => setRules({ max_consecutive_days: numOrNull(v, 31) })}
                keyboardType="number-pad"
                placeholder={t('dutyRoster.ruleNoLimit')}
                maxLength={2}
              />
              <SwitchRow label={t('dutyRoster.ruleAvoidConsecutive')} hint={t('dutyRoster.ruleAvoidConsecutiveHint')}
                value={f.rules.avoid_consecutive ?? true} onChange={(v) => setRules({ avoid_consecutive: v })} />
              <SwitchRow label={t('dutyRoster.ruleRestAfterNight')} hint={t('dutyRoster.ruleRestAfterNightHint')}
                value={!!f.rules.rest_after_night} onChange={(v) => setRules({ rest_after_night: v })} />
            </>
          )}
        </View>

        <SwitchRow label={t('dutyRoster.fieldMembersCanEdit')} hint={t('dutyRoster.membersCanEditHint')}
          value={f.membersCanEdit} onChange={(v) => set({ membersCanEdit: v })} />
        <SwitchRow label={t('dutyRoster.fieldNoAttendance')} hint={t('dutyRoster.noAttendanceHint')}
          value={!f.affectsAttendance} onChange={(v) => set({ affectsAttendance: !v })} />
        <SwitchRow label={t('dutyRoster.fieldActive')} value={f.active} onChange={(v) => set({ active: v })} />

        {error ? <Text variant="caption" tone="danger">{error}</Text> : null}
        <View style={styles.footer}>
          <Button label={t('common.cancel')} variant="ghost" onPress={onClose} disabled={save.isPending} />
          <Button label={t('common.save')} onPress={submit} loading={save.isPending} />
        </View>
      </View>

      {picker === 'members' && (
        <PickerModal
          visible
          multiple
          title={t('dutyRoster.pickMembers')}
          options={memberOptions}
          loading={employees.isFetching}
          selected={f.memberIds}
          onClose={() => setPicker(null)}
          onSelect={() => undefined}
          onToggle={(id) => set({ memberIds: f.memberIds.includes(id) ? f.memberIds.filter((x) => x !== id) : [...f.memberIds, id] })}
          onSearchChange={setEmpSearch}
          onEndReached={employees.onEndReached}
          loadingMore={employees.loadingMore}
        />
      )}
      {picker === 'depts' && (
        <PickerModal
          visible
          multiple
          avatars={false}
          title={t('dutyRoster.pickDepartments')}
          options={deptOptions}
          loading={depts.isFetching}
          selected={f.deptIds}
          onClose={() => setPicker(null)}
          onSelect={() => undefined}
          onToggle={(id) => set({ deptIds: f.deptIds.includes(id) ? f.deptIds.filter((x) => x !== id) : [...f.deptIds, id] })}
        />
      )}
    </Sheet>
  );
}

function SwitchRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.switchRow}>
      <View style={styles.flex}>
        <Text variant="body">{label}</Text>
        {hint ? <Text variant="caption" tone="subtle">{hint}</Text> : null}
      </View>
      <Toggle value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 10 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  shiftBox: { gap: 8, padding: 10, borderRadius: 14, borderWidth: 1 },
  rules: { gap: 10, paddingTop: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
});
