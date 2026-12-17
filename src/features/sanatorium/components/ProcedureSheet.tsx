// Prescribe a procedure (course of sessions) for the guest's stay.
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { DatePickerModal } from '@/components/DatePicker';
import { FormInput } from '@/components/FormInput';
import { MicInput, useSpeech } from '@/features/sanatorium/spoken/MicField';
import { toast } from '@/lib/toast';
import { useKeptDraft } from '@/lib/useKeptDraft';
import { Button, SearchField, SelectField, Sheet, Text } from '@/ui';
import { myProceduresQuery, procedureNamesQuery, usePrescribeAndSchedule, usePrescribeBulk } from '../api/care2';
import { procRoomsQuery, type ProcRoom } from '../api/sections2';
import { useSanFeatures } from '../utils/features';
import { ChoiceField, SwitchRow } from './forms';
import { useSanWrite } from './common';
import type { MyProcedure } from '../types2';
import { buildBulk, filterByText, MAX_BULK, planOf, type Ticked, type TypedItem, type Wish } from '../utils/ownLists';
import type { Appointment } from '../types';
import { fmtDate, sanErrorMessage, todayIso } from '../utils/sanatorium';
import { procTime } from '../utils/procWhen';
import { useSingleFlight } from '../simple/useSingleFlight';
import { AssignSpecialistSheet } from './AssignSpecialistSheet';
import { isLongText, MoreText } from './MoreText';
import { RestoredNote } from './RestoredNote';
import { SpecialistFields, useSpecialists, type Specialists } from './SpecialistFields';
import { WhenField } from './WhenField';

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

const BLANK: TypedItem = { name: '', sessions: '5', remember: true, timed: false, time_text: '', place: '', notes: '', specialtyId: null, doctorId: null };
type Draft = { ticked: Record<number, Ticked>; typed: TypedItem; start: string };

/** One saved treatment: a tap ticks it; a long name and the note are cut until asked for. */
function PresetRow({ p, people, value, rooms, onToggle, onChange }: {
  p: MyProcedure;
  /** Undefined in the reception's window: it has its own way to a specialist. */
  people?: Specialists;
  value: Ticked | undefined;
  rooms: ProcRoom[] | null;
  onToggle: () => void;
  onChange: (patch: Partial<Ticked>) => void;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const { width } = useWindowDimensions();
  const [full, setFull] = useState(false);
  const on = !!value;
  const long = isLongText(p.name, 2, width);
  const specialty = p.specialty_id ? people?.specialty(p.specialty_id) : null;
  return (
    <View style={[styles.pick, { backgroundColor: on ? c.brandSoft : c.surface, borderColor: on ? c.brand : c.border }]}>
      <Pressable
        testID={`bulk-pick-${p.id}`}
        onPress={onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        accessibilityLabel={`${p.name}, ${p.sessions_total} ${t('sanatorium.sessions')}`}
        style={styles.pickMain}
      >
        <View style={styles.flex}>
          <Text variant="body" weight="600" numberOfLines={long && !full ? 2 : undefined}>{p.name}</Text>
          <Text variant="caption" tone="muted">{[`${p.sessions_total} ${t('sanatorium.sessions')}`, procTime({ time_text: p.time_text }, t), p.place, specialty !== p.name ? specialty : null].filter(Boolean).join(' · ')}</Text>
        </View>
        {on && <Icon name="check" size={20} color={c.brandStrong} />}
      </Pressable>
      {long && <Button label={t(full ? 'sanVisit.less' : 'sanVisit.more')} variant="link" size="sm" style={styles.start} onPress={() => setFull((v) => !v)} testID={`bulk-full-${p.id}`} />}
      {on && !!p.notes && <MoreText text={p.notes} variant="caption" tone="muted" testID={`bulk-note-${p.id}`} />}
      {on && (
        <FormInput
          label={t('sanatorium.sessionsTotal')}
          value={value.sessions}
          onChangeText={(v) => onChange({ sessions: v.replace(/\D/g, '') })}
          keyboardType="number-pad"
          testID={`bulk-sessions-${p.id}`}
        />
      )}
      {on && !!people && (
        <>
          <WhenField value={value} onChange={onChange} testID={`bulk-when-${p.id}`} />
          <SpecialistFields value={value} onChange={onChange} people={people} testID={`bulk-who-${p.id}`} />
        </>
      )}
      {on && rooms && <WishFields wish={value} rooms={rooms} onChange={onChange} testID={`bulk-wish-${p.id}`} />}
    </View>
  );
}

function BulkForm({ target, presets, reception, listFailed, rooms, onClose }: {
  target: Target; presets: MyProcedure[]; reception: boolean; listFailed: boolean; rooms: ProcRoom[] | null; onClose: () => void;
}) {
  const { t } = useTranslation();
  const sp = useSpeech(target.appointmentId != null ? `${target.stayId}:${target.appointmentId}` : target.stayId);
  const bulk = usePrescribeBulk();
  const both = usePrescribeAndSchedule();
  const flight = useSingleFlight();
  // «Mutaxassisga yozish» is the registrar's (the server refuses anybody else).
  const canAssign = useSanWrite('registrar') && reception;
  const [search, setSearch] = useState('');
  const [ticked, setTicked] = useState<Record<number, Ticked>>({});
  const [typedOpen, setTypedOpen] = useState(presets.length === 0);
  const [typed, setTyped] = useState<TypedItem>(BLANK);
  const people = useSpecialists(!reception);
  const [start, setStart] = useState(todayIso());
  const [pickDate, setPickDate] = useState(false);
  const [more, setMore] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unplaced, setUnplaced] = useState<{ names: string[]; placed: number } | null>(null);
  const rows = filterByText(presets, search, (p) => `${p.name} ${p.place ?? ''}`);
  const typedSpecialty = reception ? null : people.keep(typed.specialtyId);
  const count = presets.filter((p) => ticked[p.id]).length + (typedOpen && (typed.name.trim().length >= 2 || (!typed.name.trim() && typedSpecialty)) ? 1 : 0);
  // A window closed by accident loses nothing: what was ticked and typed waits on the device for this visit.
  const [first] = useState<Draft>(() => ({ ticked: {}, typed: BLANK, start: todayIso() }));
  const fill = (d: Draft) => {
    setTicked(d.ticked);
    setTyped(d.typed);
    setStart(d.start < todayIso() ? todayIso() : d.start);
    const own = JSON.stringify(d.typed) !== JSON.stringify(BLANK);
    setTypedOpen(presets.length === 0 || own);
    setMore(!!(d.typed.place || d.typed.time_text));
  };
  const kept = useKeptDraft<Draft>({ key: `sanatorium|rx:${target.appointmentId ? `v${target.appointmentId}` : `s${target.stayId}`}`, value: { ticked, typed, start }, initial: first, restore: fill });
  const clear = async () => {
    await kept.reset();
    fill(first);
    setError(null);
  };

  const toggle = (p: MyProcedure) => {
    setError(null);
    setTicked((m) => {
      if (m[p.id]) {
        const { [p.id]: _gone, ...rest } = m;
        return rest;
      }
      return { ...m, [p.id]: { sessions: String(p.sessions_total), ...(reception ? {} : { ...planOf(p), specialtyId: people.keep(p.specialty_id) }) } };
    });
  };
  const submit = async () => {
    // A specialty that lost its last specialist meanwhile is not sent (the form says so).
    const live = <T extends Ticked | TypedItem>(x: T): T => (reception ? x : { ...x, specialtyId: people.keep(x.specialtyId) });
    const built = buildBulk(presets, Object.fromEntries(Object.entries(ticked).map(([id, x]) => [id, live(x)])), typedOpen ? live(typed) : null, start, reception, people);
    if (built.error === 'time') return setError(t('sanDay.rx.timeBad'));
    if (built.error === 'when') return setError(t('sanVisit.timeEmpty'));
    if (built.error) return setError(t(`sanDay.bulk.err.${built.error}`, { max: MAX_BULK }));
    try {
      if (reception) {
        const r = await both.mutateAsync({ body: { stay_id: target.stayId, items: built.items }, wishes: rooms ? built.wishes : built.wishes.map(() => null), start });
        await kept.drop();
        if (r.unplaced.length > 0) {
          // The treatments exist; only their place in the schedule is missing. Keep the sheet open and say which.
          toast.success(t('sanDay.bulk.added', { count: built.items.length }));
          setUnplaced({ names: r.unplaced, placed: r.placed });
          return;
        }
        if (r.placed > 0) toast.success(t('sanDay.rx.planned', { n: r.placed }));
        else toast.success(t('sanDay.bulk.added', { count: built.items.length }));
      } else {
        await bulk.mutateAsync({
          stay_id: target.stayId, ...(target.appointmentId ? { appointment_id: target.appointmentId } : {}), items: built.items,
          who: built.who.map((name) => (name ? t('sanVisit.byWhom', { name }) : null)),
        });
        await kept.drop();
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
        {kept.restored && <RestoredNote text={t('sanVisit.draft.formKept')} action={t('sanVisit.draft.clear')} onClear={() => void clear()} testID="bulk-restored" />}
        {canAssign && <Button testID="bulk-assign" label={t('sanatorium.assign.title')} variant="soft" icon="plus" full onPress={() => setAssignOpen(true)} />}
        {reception && rooms && <Text variant="caption" tone="muted">{t('sanDay.rx.hintReception')}</Text>}
        {listFailed && <Text variant="caption" tone="muted" testID="bulk-list-failed">{t('sanDay.rx.listFailed')}</Text>}
        {presets.length > 0 && (
          <>
            <Text variant="label" tone="muted">{t('sanDay.bulk.fromList')}</Text>
            <SearchField value={search} onChangeText={setSearch} placeholder={t('sanDay.my.search')} testID="bulk-search" />
            {rows.length === 0 && <Text variant="caption" tone="muted">{t('sanDay.my.nothingFound')}</Text>}
            {rows.map((p) => (
              <PresetRow
                key={p.id}
                p={p}
                people={reception ? undefined : people}
                value={ticked[p.id]}
                rooms={rooms}
                onToggle={() => toggle(p)}
                onChange={(x) => setTicked((m) => (m[p.id] ? { ...m, [p.id]: { ...m[p.id]!, ...x } } : m))}
              />
            ))}
          </>
        )}
        {presets.length === 0 && !listFailed && <Text variant="caption" tone="muted" testID="bulk-empty">{t('sanDay.bulk.emptyHint')}</Text>}
        {!typedOpen ? (
          <Button testID="bulk-other" label={t('sanDay.bulk.other')} variant="soft" icon="plus" onPress={() => setTypedOpen(true)} />
        ) : (
          <View style={styles.typed} testID="bulk-typed">
            <Text variant="label" tone="muted">{t('sanDay.bulk.other')}</Text>
            <FormInput label={t('sanatorium.procedureName')} value={typed.name} onChangeText={(v) => setTyped((x) => ({ ...x, name: v }))} placeholder={typedSpecialty ? people.specialty(typedSpecialty) : undefined} maxLength={255} testID="bulk-name" />
            <FormInput label={t('sanatorium.sessionsTotal')} value={typed.sessions} onChangeText={(v) => setTyped((x) => ({ ...x, sessions: v.replace(/\D/g, '') }))} keyboardType="number-pad" testID="bulk-typed-sessions" />
            {!reception && (
              <>
                <WhenField key={kept.restored ? 'kept' : 'new'} value={typed} onChange={(x) => setTyped((v) => ({ ...v, ...x }))} testID="bulk-typed-when" />
                <SpecialistFields value={typed} onChange={(x) => setTyped((v) => ({ ...v, ...x }))} people={people} testID="bulk-typed-who" />
              </>
            )}
            {rooms && <WishFields wish={typed} rooms={rooms} onChange={(w) => setTyped((x) => ({ ...x, ...w }))} testID="bulk-typed-wish" />}
            {/* Read by whoever carries the treatment out, so it is never hidden. */}
            <MicInput speech={sp} field="notes" label={t('sanatorium.notes')} value={typed.notes ?? ""} onChangeText={(v) => setTyped((x) => ({ ...x, notes: v }))} multiline maxLength={2000} testID="bulk-notes" />
            {reception && <Button testID="bulk-more" label={t('sanDay.bulk.details')} variant="link" size="sm" onPress={() => setMore((v) => !v)} />}
            {(more || !reception) && (
              <>
                {reception && !typed.room && <WhenField value={typed} onChange={(x) => setTyped((v) => ({ ...v, ...x }))} testID="bulk-typed-when" />}
                <FormInput label={t('sanatorium.place')} value={typed.place ?? ""} onChangeText={(v) => setTyped((x) => ({ ...x, place: v }))} maxLength={100} testID="bulk-place" />
              </>
            )}
            {!reception && <SwitchRow label={t('sanDay.bulk.remember')} value={typed.remember} onChange={(v) => setTyped((x) => ({ ...x, remember: v }))} testID="bulk-remember" />}
          </View>
        )}
        <SelectField label={t('sanatorium.startDate')} value={fmtDate(start)} icon="calendar" onPress={() => setPickDate(true)} testID="bulk-start" />
        {!!error && <Text variant="label" tone="danger" testID="bulk-error">{error}</Text>}
        <Button testID="bulk-save" label={t('sanDay.bulk.save', { count })} full disabled={count === 0 || sp.speaking > 0} loading={bulk.isPending || both.isPending || flight.pending} onPress={() => void flight.run(submit)} />
      </View>
      {canAssign && <AssignSpecialistSheet stayId={target.stayId} visible={assignOpen} onClose={() => setAssignOpen(false)} onDone={onClose} />}
      {pickDate && <DatePickerModal visible value={start} title={t('sanatorium.startDate')} onConfirm={setStart} onClose={() => setPickDate(false)} />}
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: 8, paddingBottom: 8 },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
  pick: { borderRadius: radii.lg, borderWidth: 1.5, paddingHorizontal: 12, paddingBottom: 4 },
  pickMain: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingVertical: 8 },
  typed: { gap: 4 },
  wish: { gap: 4 },
  wishRow: { flexDirection: 'row', gap: 8 },
});
