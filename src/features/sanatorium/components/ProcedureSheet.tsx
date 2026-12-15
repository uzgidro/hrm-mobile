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
import { MicInput, useSpeech } from '@/features/sanatorium/spoken/MicField';
import { toast } from '@/lib/toast';
import { Button, SearchField, SelectField, Sheet, Text } from '@/ui';
import { useCreateProcedure } from '../api/mutations';
import { myProceduresQuery, procedureNamesQuery, usePrescribeAndSchedule, usePrescribeBulk } from '../api/care2';
import { procRoomsQuery, type ProcRoom } from '../api/sections2';
import { useSanFeatures } from '../utils/features';
import { isMissingEndpoint } from '../simple/utils';
import { ChoiceField, SwitchRow } from './forms';
import { useSanWrite } from './common';
import type { MyProcedure } from '../types2';
import { buildBulk, filterByText, MAX_BULK, type Ticked, type TypedItem, type Wish } from '../utils/ownLists';
import type { Appointment } from '../types';
import { fmtDate, sanErrorMessage, todayIso } from '../utils/sanatorium';
import { useSingleFlight } from '../simple/useSingleFlight';
import { AssignSpecialistSheet } from './AssignSpecialistSheet';

export function ProcedureSheet({ appt, onClose }: { appt: Appointment | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible={!!appt} onClose={onClose} title={t('sanatorium.addProcedure')} scroll>
      {appt && <ProcedureChooser key={appt.id} target={{ stayId: appt.stay_id, appointmentId: appt.id }} onClose={onClose} />}
    </Sheet>
  );
}

/** The reception prescribes for a stay: its own list is `/procedure-names`, no preset ids and no «remember». */
export function ReceptionPrescribeSheet({ stayId, guestName, visible, onClose }: { stayId: number | null; guestName?: string; visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible={visible && stayId != null} onClose={onClose} title={guestName ? `${t('sanDay.rx.reception')}: ${guestName}` : t('sanDay.rx.reception')} scroll>
      {stayId != null && <ProcedureChooser key={stayId} target={{ stayId }} reception onClose={onClose} />}
    </Sheet>
  );
}

type Target = { stayId: number; appointmentId?: number };

/**
 * Own list first: tick the saved treatments (sessions editable per row), «Boshqa muolaja» for a typed one, one button
 * prescribes all. When the list cannot be read (an older server, a failure) the typed part still works.
 */
function ProcedureChooser({ target, reception = false, onClose }: { target: Target; reception?: boolean; onClose: () => void }) {
  const own = useQuery(myProceduresQuery(!reception));
  const names = useQuery(procedureNamesQuery(reception));
  const scheduleOn = useSanFeatures().on('procedure_schedule');
  const rooms = useQuery(procRoomsQuery(false, reception && scheduleOn));
  const q = reception ? names : own;
  if (q.isPending) return <ActivityIndicator testID="proc-loading" />;
  const failed = q.isError || q.data == null;
  return (
    <BulkForm
      target={target}
      presets={failed ? [] : q.data ?? []}
      reception={reception}
      listFailed={failed}
      rooms={reception && scheduleOn && rooms.data && rooms.data.length > 0 ? rooms.data : null}
      onClose={onClose}
    />
  );
}

/** Cabinet, time and per-day count of one treatment (the reception, schedule switched on). */
function WishFields({ wish, rooms, onChange, testID }: { wish: Wish; rooms: ProcRoom[]; onChange: (w: Wish) => void; testID: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.wish} testID={testID}>
      <ChoiceField
        label={t('sanDay.rx.room')}
        value={wish.room ?? null}
        noneLabel={t('sanDay.rx.roomLater')}
        options={rooms.map((r) => ({ value: r.id, label: r.label ?? r.name }))}
        onChange={(v) => onChange({ ...wish, room: v })}
        testID={`${testID}-room`}
      />
      {!!wish.room && (
        <View style={styles.wishRow}>
          <View style={styles.flex}>
            <FormInput label={t('sanDay.rx.time')} value={wish.time ?? ''} onChangeText={(v) => onChange({ ...wish, time: v })} placeholder={t('sanDay.rx.timePh')} maxLength={5} testID={`${testID}-time`} />
          </View>
          <View style={styles.flex}>
            <FormInput label={t('sanDay.rx.perDay')} value={String(wish.perDay ?? 1)} onChangeText={(v) => onChange({ ...wish, perDay: Math.min(10, Math.max(1, Number(v.replace(/\D/g, '')) || 1)) })} keyboardType="number-pad" testID={`${testID}-perday`} />
          </View>
        </View>
      )}
    </View>
  );
}

function BulkForm({ target, presets, reception, listFailed, rooms, onClose }: {
  target: Target; presets: MyProcedure[]; reception: boolean; listFailed: boolean; rooms: ProcRoom[] | null; onClose: () => void;
}) {
  const { t } = useTranslation();
  const sp = useSpeech(target.appointmentId != null ? `${target.stayId}:${target.appointmentId}` : target.stayId);
  const { colors: c } = useTheme();
  const bulk = usePrescribeBulk();
  const both = usePrescribeAndSchedule();
  const create = useCreateProcedure();
  const flight = useSingleFlight();
  // «Mutaxassisga yozish» is the registrar's (the server refuses anybody else).
  const canAssign = useSanWrite('registrar') && reception;
  const [search, setSearch] = useState('');
  const [ticked, setTicked] = useState<Record<number, Ticked>>({});
  const [typedOpen, setTypedOpen] = useState(presets.length === 0);
  const [typed, setTyped] = useState<TypedItem>({ name: '', sessions: '5', remember: true, time_text: '', place: '', notes: '' });
  const [start, setStart] = useState(todayIso());
  const [pickDate, setPickDate] = useState(false);
  const [more, setMore] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unplaced, setUnplaced] = useState<{ names: string[]; placed: number } | null>(null);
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
    const built = buildBulk(presets, ticked, typedOpen ? typed : null, start, reception);
    if (built.error === 'time') return setError(t('sanDay.rx.timeBad'));
    if (built.error) return setError(t(`sanDay.bulk.err.${built.error}`, { max: MAX_BULK }));
    try {
      if (reception) {
        const r = await both.mutateAsync({ body: { stay_id: target.stayId, items: built.items }, wishes: rooms ? built.wishes : built.wishes.map(() => null), start });
        if (r.unplaced.length > 0) {
          // The treatments exist; only their place in the schedule is missing. Keep the sheet open and say which.
          toast.success(t('sanDay.bulk.added', { count: built.items.length }));
          setUnplaced({ names: r.unplaced, placed: r.placed });
          return;
        }
        if (r.placed > 0) toast.success(t('sanDay.rx.planned', { n: r.placed }));
        else toast.success(t('sanDay.bulk.added', { count: built.items.length }));
      } else {
        try {
          await bulk.mutateAsync({ stay_id: target.stayId, ...(target.appointmentId ? { appointment_id: target.appointmentId } : {}), items: built.items });
        } catch (e) {
          if (!isMissingEndpoint(e)) throw e;
          // An older server without the bulk endpoint: the same items one by one through the single create.
          for (const it of built.items) {
            await create.mutateAsync({ stay_id: target.stayId, appointment_id: target.appointmentId, name: it.name, sessions_total: it.sessions_total, start_date: start, ...(it.time_text ? { time_text: it.time_text } : {}), ...(it.place ? { place: it.place } : {}), ...(it.notes ? { notes: it.notes } : {}) });
          }
        }
        toast.success(t('sanDay.bulk.added', { count: built.items.length }));
      }
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };

  if (unplaced) {
    return (
      <View style={styles.body} testID="bulk-unplaced">
        {unplaced.placed > 0 && <Text variant="body">{t('sanDay.rx.planned', { n: unplaced.placed })}</Text>}
        <Text variant="body" weight="600">{t('sanDay.rx.notPlanned', { names: unplaced.names.join(', ') })}</Text>
        <Button testID="bulk-unplaced-ok" label={t('common.close')} full onPress={onClose} />
      </View>
    );
  }
  return (
    <>
      <View style={styles.body} testID="procedure-sheet">
        {canAssign && <Button testID="bulk-assign" label={t('sanatorium.assign.title')} variant="soft" icon="plus" full onPress={() => setAssignOpen(true)} />}
        {reception && rooms && <Text variant="caption" tone="muted">{t('sanDay.rx.hintReception')}</Text>}
        {listFailed && <Text variant="caption" tone="muted" testID="bulk-list-failed">{t('sanDay.rx.listFailed')}</Text>}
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
                      onChangeText={(v) => setTicked((m) => ({ ...m, [p.id]: { ...m[p.id]!, sessions: v.replace(/\D/g, '') } }))}
                      keyboardType="number-pad"
                      testID={`bulk-sessions-${p.id}`}
                    />
                  )}
                  {on && rooms && (
                    <WishFields wish={ticked[p.id]!} rooms={rooms} onChange={(w) => setTicked((m) => ({ ...m, [p.id]: { ...m[p.id]!, ...w } }))} testID={`bulk-wish-${p.id}`} />
                  )}
                </View>
              );
            })}
          </>
        )}
        {presets.length === 0 && !listFailed && <Text variant="caption" tone="muted" testID="bulk-empty">{t('sanDay.bulk.emptyHint')}</Text>}
        {!typedOpen ? (
          <Button testID="bulk-other" label={t('sanDay.bulk.other')} variant="soft" icon="plus" onPress={() => setTypedOpen(true)} />
        ) : (
          <View style={styles.typed} testID="bulk-typed">
            <Text variant="label" tone="muted">{t('sanDay.bulk.other')}</Text>
            <FormInput label={t('sanatorium.procedureName')} value={typed.name} onChangeText={(v) => setTyped((x) => ({ ...x, name: v }))} maxLength={255} testID="bulk-name" />
            <FormInput label={t('sanatorium.sessionsTotal')} value={typed.sessions} onChangeText={(v) => setTyped((x) => ({ ...x, sessions: v.replace(/\D/g, '') }))} keyboardType="number-pad" testID="bulk-typed-sessions" />
            {rooms && <WishFields wish={typed} rooms={rooms} onChange={(w) => setTyped((x) => ({ ...x, ...w }))} testID="bulk-typed-wish" />}
            <Button testID="bulk-more" label={t('sanDay.bulk.details')} variant="link" size="sm" onPress={() => setMore((v) => !v)} />
            {more && (
              <>
                <FormInput label={t('sanatorium.timeText')} value={typed.time_text ?? ""} onChangeText={(v) => setTyped((x) => ({ ...x, time_text: v }))} placeholder="09:00" maxLength={50} testID="bulk-time" />
                <FormInput label={t('sanatorium.place')} value={typed.place ?? ""} onChangeText={(v) => setTyped((x) => ({ ...x, place: v }))} maxLength={100} testID="bulk-place" />
                <MicInput speech={sp} field="notes" label={t('sanatorium.notes')} value={typed.notes ?? ""} onChangeText={(v) => setTyped((x) => ({ ...x, notes: v }))} multiline maxLength={2000} testID="bulk-notes" />
              </>
            )}
            {!reception && <SwitchRow label={t('sanDay.bulk.remember')} value={typed.remember} onChange={(v) => setTyped((x) => ({ ...x, remember: v }))} testID="bulk-remember" />}
          </View>
        )}
        <SelectField label={t('sanatorium.startDate')} value={fmtDate(start)} icon="calendar" onPress={() => setPickDate(true)} testID="bulk-start" />
        {!!error && <Text variant="label" tone="danger" testID="bulk-error">{error}</Text>}
        <Button testID="bulk-save" label={t('sanDay.bulk.save', { count })} full disabled={count === 0 || sp.speaking > 0} loading={bulk.isPending || both.isPending || create.isPending || flight.pending} onPress={() => void flight.run(submit)} />
      </View>
      {canAssign && <AssignSpecialistSheet stayId={target.stayId} visible={assignOpen} onClose={() => setAssignOpen(false)} onDone={onClose} />}
      {pickDate && <DatePickerModal visible value={start} title={t('sanatorium.startDate')} onConfirm={setStart} onClose={() => setPickDate(false)} />}
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: 8, paddingBottom: 8 },
  flex: { flex: 1 },
  pick: { borderRadius: radii.lg, borderWidth: 1.5, paddingHorizontal: 12, paddingBottom: 4 },
  pickMain: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingVertical: 8 },
  typed: { gap: 4 },
  wish: { gap: 4 },
  wishRow: { flexDirection: 'row', gap: 8 },
});
