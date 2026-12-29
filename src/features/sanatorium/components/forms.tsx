// Form controls shared by the registrar's sheets: a choice field backed by the picker modal,
// a date field, a switch row and a small error line.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { DatePickerModal } from '@/components/DatePicker';
import { PickerModal } from '@/components/PickerModal';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/ThemeProvider';
import { SelectField, Text, Toggle } from '@/ui';
import { fmtDate } from '../utils/sanatorium';

export type Choice<T extends string | number> = { value: T; label: string; sub?: string; disabled?: boolean };

/** Picks one of `options` (or none when `noneLabel` is given). Values may be strings or ids. */
export function ChoiceField<T extends string | number>({
  label,
  value,
  options,
  onChange,
  noneLabel,
  placeholder,
  loading,
  title,
  testID,
  source,
  valueLabel,
  onSearchChange,
  onEndReached,
  loadingMore,
}: {
  label: string;
  value: T | null;
  options: Choice<T>[];
  onChange: (v: T | null) => void;
  /** When set, the list starts with a «none» row that clears the value. */
  noneLabel?: string;
  placeholder?: string;
  loading?: boolean;
  title?: string;
  testID?: string;
  /** The query behind `options`: a failed one says so and offers a retry instead of «not found». */
  source?: { isError: boolean; data: unknown; refetch: () => unknown };
  /** Name of the chosen value while it is not among `options` (server search). */
  valueLabel?: string;
  onSearchChange?: (query: string) => void;
  onEndReached?: () => void;
  loadingMore?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // The picker speaks numbers: 0 = none, i + 1 = options[i].
  const list = [...(noneLabel ? [{ value: 0, label: noneLabel }] : []), ...options.map((o, i) => ({ value: i + 1, label: o.label, subLabel: o.sub }))];
  const idx = options.findIndex((o) => o.value === value);
  // A saved value the list no longer offers (switched off since) must not look like «nothing chosen»: it is still sent.
  const unlisted = loading || onSearchChange || source?.isError ? undefined : t('sanatorium.chosenUnlisted');
  const shown = idx >= 0 ? options[idx]!.label : value != null ? valueLabel ?? unlisted : noneLabel;
  return (
    <>
      <SelectField style={styles.field} label={label} value={shown} placeholder={placeholder} onPress={() => setOpen(true)} testID={testID} />
      <PickerModal
        visible={open}
        title={title ?? label}
        options={list}
        loading={loading}
        error={!!source?.isError && source.data === undefined}
        onRetry={source ? () => void source.refetch() : undefined}
        onSearchChange={onSearchChange}
        onEndReached={onEndReached}
        loadingMore={loadingMore}
        selected={idx >= 0 ? idx + 1 : noneLabel && value == null ? 0 : null}
        avatars={false}
        disabledValues={options.flatMap((o, i) => (o.disabled ? [i + 1] : []))}
        onClose={() => setOpen(false)}
        onSelect={(n) => {
          onChange(n === 0 ? null : options[n - 1]!.value);
          setOpen(false);
        }}
      />
    </>
  );
}

export function DateField({
  label,
  value,
  onChange,
  testID,
  min,
  max,
}: {
  label: string;
  value: string | null;
  onChange: (iso: string) => void;
  testID?: string;
  /** Days outside min..max (ISO) cannot be picked. */
  min?: string | null;
  max?: string | null;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SelectField style={styles.field} label={label} value={value ? fmtDate(value) : undefined} placeholder="—" icon="calendar" onPress={() => setOpen(true)} testID={testID} />
      {/* Mounted per opening: the calendar always starts from the current value. */}
      {open && <DatePickerModal visible value={value} title={label} min={min} max={max} onConfirm={onChange} onClose={() => setOpen(false)} />}
    </>
  );
}

export function SwitchRow({
  label,
  value,
  onChange,
  testID,
  disabled,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  testID?: string;
  disabled?: boolean;
}) {
  return (
    <View style={styles.switchRow}>
      <Text variant="body" style={styles.flex}>
        {label}
      </Text>
      <Toggle value={value} onValueChange={onChange} accessibilityLabel={label} testID={testID} disabled={disabled} />
    </View>
  );
}

export function ErrorLine({ message, testID }: { message: string | null; testID?: string }) {
  const { colors: c } = useTheme();
  if (!message) return null;
  return (
    <View style={styles.err}>
      <Icon name="close" size={14} color={c.danger} />
      <Text variant="label" tone="danger" style={styles.flex} testID={testID}>
        {message}
      </Text>
    </View>
  );
}

/** Optional text → `undefined` when blank so strict bodies never carry empty strings. */
export const opt = (s: string): string | undefined => (s.trim() ? s.trim() : undefined);
/** Optional text for PUT/PATCH bodies: blank clears the field. */
export const optNull = (s: string): string | null => (s.trim() ? s.trim() : null);

const styles = StyleSheet.create({
  // The same gap below as FormInput.
  field: { marginBottom: 14 },
  flex: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  err: { flexDirection: 'row', alignItems: 'center', gap: 6, marginVertical: 4 },
});
