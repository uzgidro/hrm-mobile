// Prescribe a procedure (course of sessions) for the guest's stay.
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { DatePickerModal } from '@/components/DatePicker';
import { FormInput } from '@/components/FormInput';
import { toast } from '@/lib/toast';
import { Button, SearchField, SelectField, Sheet, Text } from '@/ui';
import { useCreateProcedure } from '../api/mutations';
import { myProceduresQuery, usePrescribeBulk } from '../api/care2';
import { SwitchRow } from './forms';
import type { MyProcedure } from '../types2';
import { buildBulk, filterByText, MAX_BULK, type Ticked, type TypedItem } from '../utils/ownLists';
import type { Appointment } from '../types';
import { fmtDate, sanErrorMessage, todayIso } from '../utils/sanatorium';
import { endBeforeStart } from '../utils/staffParity';
import { useSingleFlight } from '../simple/useSingleFlight';

export function ProcedureSheet({ appt, onClose }: { appt: Appointment | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible={!!appt} onClose={onClose} title={t('sanatorium.addProcedure')} scroll>
      {appt && <ProcedureChooser key={appt.id} appt={appt} onClose={onClose} />}
    </Sheet>
  );
}

/**
 * Own list first: tick the doctor's saved treatments (sessions editable per row), «Boshqa muolaja» for a typed one,
 * one button prescribes all. A server without the own list (or while it cannot be read) gets the old single form.
 */
function ProcedureChooser({ appt, onClose }: { appt: Appointment; onClose: () => void }) {
  const q = useQuery(myProceduresQuery());
  if (q.isPending) return <ActivityIndicator testID="proc-loading" />;
  if (q.isError || q.data == null) return <ProcedureForm appt={appt} onClose={onClose} />;
  return <BulkForm appt={appt} presets={q.data} onClose={onClose} />;
}

function BulkForm({ appt, presets, onClose }: { appt: Appointment; presets: MyProcedure[]; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const bulk = usePrescribeBulk();
  const flight = useSingleFlight();
  const [search, setSearch] = useState('');
  const [ticked, setTicked] = useState<Record<number, Ticked>>({});
  const [typedOpen, setTypedOpen] = useState(presets.length === 0);
  const [typed, setTyped] = useState<TypedItem>({ name: '', sessions: '5', remember: true, time_text: '', place: '', notes: '' });
  const [start, setStart] = useState(todayIso());
  const [pickDate, setPickDate] = useState(false);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rows = filterByText(presets, search, (p) => `${p.name} ${p.place ?? ''}`);
  const count = Object.keys(ticked).length + (typedOpen && typed.name.trim().length >= 2 ? 1 : 0);

  const toggle = (p: MyProcedure) => {
    setError(null);
    setTicked((m) => {
      if (m[p.id]) {
        const { [p.id]: _gone, ...rest } = m;
        return rest;
      }
      return { ...m, [p.id]: { sessions: String(p.sessions_total) } };
    });
  };
  const submit = async () => {
    const built = buildBulk(presets, ticked, typedOpen ? typed : null, start);
    if (built.error) return setError(t(`sanDay.bulk.err.${built.error}`, { max: MAX_BULK }));
    try {
      await bulk.mutateAsync({ stay_id: appt.stay_id, appointment_id: appt.id, items: built.items });
      toast.success(t('sanDay.bulk.added', { count: built.items.length }));
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <>
      <View style={styles.body} testID="procedure-sheet">
        {presets.length > 0 && (
          <>
            <Text variant="label" tone="muted">{t('sanDay.bulk.fromList')}</Text>
            <SearchField value={search} onChangeText={setSearch} placeholder={t('sanDay.my.search')} testID="bulk-search" />
            {rows.length === 0 && <Text variant="caption" tone="muted">{t('sanDay.my.nothingFound')}</Text>}
            {rows.map((p) => {
              const on = !!ticked[p.id];
              return (
                <View key={p.id} style={[styles.pick, { backgroundColor: on ? c.brandSoft : c.surface, borderColor: on ? c.brand : c.border }]}>
                  <Pressable
                    testID={`bulk-pick-${p.id}`}
                    onPress={() => toggle(p)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${p.name}, ${p.sessions_total} ${t('sanatorium.sessions')}`}
                    style={styles.pickMain}
                  >
                    <View style={styles.flex}>
                      <Text variant="body" weight="600">{p.name}</Text>
                      <Text variant="caption" tone="muted">{[`${p.sessions_total} ${t('sanatorium.sessions')}`, p.time_text, p.place].filter(Boolean).join(' · ')}</Text>
                    </View>
                    {on && <Icon name="check" size={20} color={c.brandStrong} />}
                  </Pressable>
                  {on && (
                    <FormInput
                      label={t('sanatorium.sessionsTotal')}
                      value={ticked[p.id]!.sessions}
                      onChangeText={(v) => setTicked((m) => ({ ...m, [p.id]: { sessions: v.replace(/\D/g, '') } }))}
                      keyboardType="number-pad"
                      testID={`bulk-sessions-${p.id}`}
                    />
                  )}
                </View>
              );
            })}
          </>
        )}
        {presets.length === 0 && <Text variant="caption" tone="muted" testID="bulk-empty">{t('sanDay.bulk.emptyHint')}</Text>}
        {!typedOpen ? (
          <Button testID="bulk-other" label={t('sanDay.bulk.other')} variant="soft" icon="plus" onPress={() => setTypedOpen(true)} />
        ) : (
          <View style={styles.typed} testID="bulk-typed">
            <Text variant="label" tone="muted">{t('sanDay.bulk.other')}</Text>
            <FormInput label={t('sanatorium.procedureName')} value={typed.name} onChangeText={(v) => setTyped((x) => ({ ...x, name: v }))} maxLength={255} testID="bulk-name" />
            <FormInput label={t('sanatorium.sessionsTotal')} value={typed.sessions} onChangeText={(v) => setTyped((x) => ({ ...x, sessions: v.replace(/\D/g, '') }))} keyboardType="number-pad" testID="bulk-typed-sessions" />
            <Button testID="bulk-more" label={t('sanDay.bulk.details')} variant="link" size="sm" onPress={() => setMore((v) => !v)} />
            {more && (
              <>
                <FormInput label={t('sanatorium.timeText')} value={typed.time_text ?? ""} onChangeText={(v) => setTyped((x) => ({ ...x, time_text: v }))} placeholder="09:00" maxLength={50} testID="bulk-time" />
                <FormInput label={t('sanatorium.place')} value={typed.place ?? ""} onChangeText={(v) => setTyped((x) => ({ ...x, place: v }))} maxLength={100} testID="bulk-place" />
                <FormInput label={t('sanatorium.notes')} value={typed.notes ?? ""} onChangeText={(v) => setTyped((x) => ({ ...x, notes: v }))} multiline maxLength={2000} testID="bulk-notes" />
              </>
            )}
            <SwitchRow label={t('sanDay.bulk.remember')} value={typed.remember} onChange={(v) => setTyped((x) => ({ ...x, remember: v }))} testID="bulk-remember" />
          </View>
        )}
        <SelectField label={t('sanatorium.startDate')} value={fmtDate(start)} icon="calendar" onPress={() => setPickDate(true)} testID="bulk-start" />
        {!!error && <Text variant="label" tone="danger" testID="bulk-error">{error}</Text>}
        <Button testID="bulk-save" label={t('sanDay.bulk.save', { count })} full disabled={count === 0} loading={bulk.isPending || flight.pending} onPress={() => void flight.run(submit)} />
      </View>
      {pickDate && <DatePickerModal visible value={start} title={t('sanatorium.startDate')} onConfirm={setStart} onClose={() => setPickDate(false)} />}
    </>
  );
}

// The old single form (a server without the own list). Mounted per opening, so every field starts fresh.
function ProcedureForm({ appt, onClose }: { appt: Appointment; onClose: () => void }) {
  const { t } = useTranslation();
  const create = useCreateProcedure();
  const flight = useSingleFlight();
  const [name, setName] = useState('');
  const [sessions, setSessions] = useState('5');
  const [start, setStart] = useState(todayIso());
  const [timeText, setTimeText] = useState('');
  const [place, setPlace] = useState('');
  const [notes, setNotes] = useState('');
  const [end, setEnd] = useState<string | null>(null);
  const [pickDate, setPickDate] = useState(false);
  const [pickEnd, setPickEnd] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const n = Number.parseInt(sessions, 10);
    if (name.trim().length < 2) return setError(t('sanatorium.nameShort'));
    if (!Number.isFinite(n) || n < 1 || n > 100) return setError(t('sanatorium.sessionsRange'));
    if (endBeforeStart(start, end)) return setError(t('sanStaff.desk.endBeforeStart'));
    try {
      await create.mutateAsync({
        stay_id: appt.stay_id,
        appointment_id: appt.id,
        name: name.trim(),
        sessions_total: n,
        start_date: start,
        ...(end ? { end_date: end } : {}),
        ...(timeText.trim() ? { time_text: timeText.trim() } : {}),
        ...(place.trim() ? { place: place.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      toast.success(t('sanatorium.procedureAdded'));
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <>
      <View style={styles.body} testID="procedure-sheet">
        <FormInput label={t('sanatorium.procedureName')} value={name} onChangeText={setName} required maxLength={255} testID="proc-name" />
        <FormInput label={t('sanatorium.sessionsTotal')} value={sessions} onChangeText={setSessions} keyboardType="number-pad" required testID="proc-sessions" />
        <SelectField label={t('sanatorium.startDate')} value={fmtDate(start)} icon="calendar" onPress={() => setPickDate(true)} testID="proc-start" />
        <SelectField label={t('sanatorium.endDate')} value={end ? fmtDate(end) : undefined} placeholder="—" icon="calendar" onPress={() => setPickEnd(true)} testID="proc-end" />
        <FormInput label={t('sanatorium.timeText')} value={timeText} onChangeText={setTimeText} placeholder="09:00" maxLength={50} testID="proc-time" />
        <FormInput label={t('sanatorium.place')} value={place} onChangeText={setPlace} maxLength={100} testID="proc-place" />
        <FormInput label={t('sanatorium.notes')} value={notes} onChangeText={setNotes} multiline maxLength={2000} testID="proc-notes" />
        {!!error && <Text variant="label" tone="danger" testID="proc-error">{error}</Text>}
        <Button testID="proc-save" label={t('common.save')} full loading={create.isPending || flight.pending} onPress={() => void flight.run(submit)} />
      </View>
      {pickDate && <DatePickerModal visible value={start} title={t('sanatorium.startDate')} onConfirm={setStart} onClose={() => setPickDate(false)} />}
      {pickEnd && <DatePickerModal visible value={end ?? start} title={t('sanatorium.endDate')} onConfirm={setEnd} onClose={() => setPickEnd(false)} />}
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: 8, paddingBottom: 8 },
  flex: { flex: 1 },
  pick: { borderRadius: radii.lg, borderWidth: 1.5, paddingHorizontal: 12, paddingBottom: 4 },
  pickMain: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingVertical: 8 },
  typed: { gap: 4 },
});
