// «Mutaxassisga yozish»: the reception writes a guest to a doctor of a specialty for a period (no procedure name).
// The server checks the days (debounced) and the busy ones are fixed here: another time for the day, or skip it.
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { MicInput, useSpeech } from '@/features/sanatorium/spoken/MicField';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { Badge, Button, Sheet, Text } from '@/ui';
import { assignCheckQuery, assignKeys, useAssignSpecialist } from '../api/assign';
import { specialtiesQuery, stayQuery, staffRoleQuery } from '../api/queries';
import { useSingleFlight } from '../simple/useSingleFlight';
import { useSanFeatures } from '../utils/features';
import type { AssignBody, AssignConflict, AssignDay } from '../types2';
import { clampDuration, dayMonth, defaultRange } from '../utils/assign';
import { sanErrorInfo, sanErrorMessage, todayIso } from '../utils/sanatorium';
import { ChoiceField, DateField, ErrorLine } from './forms';
import { TimeField } from './TimeField';

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function AssignSpecialistSheet({ stayId, visible, onClose, onDone }: { stayId: number | null; visible: boolean; onClose: () => void; onDone?: () => void }) {
  const { t } = useTranslation();
  const stay = useQuery(stayQuery(stayId ?? 0, visible && stayId != null));
  return (
    <Sheet visible={visible && stayId != null} onClose={onClose} title={t('sanatorium.assign.title')} scroll>
      {stayId != null && !stay.data && <ActivityIndicator testID="assign-loading" />}
      {stayId != null && !!stay.data && <AssignForm key={stayId} stayId={stayId} plannedFrom={stay.data.planned_from} plannedTo={stay.data.planned_to} onClose={onClose} onDone={onDone} />}
    </Sheet>
  );
}

function AssignForm({ stayId, plannedFrom, plannedTo, onClose, onDone }: { stayId: number; plannedFrom: string; plannedTo: string; onClose: () => void; onDone?: () => void }) {
  const { t } = useTranslation();
  const sp = useSpeech(stayId);
  const range = useMemo(() => defaultRange(plannedFrom, plannedTo, todayIso()), [plannedFrom, plannedTo]);
  const specialties = useQuery(specialtiesQuery());
  const doctors = useQuery(staffRoleQuery('doctor'));
  const assign = useAssignSpecialist();
  // A time (and per-day times) exists only with the cabinet schedule section; the server refuses it otherwise.
  const timeOn = useSanFeatures().on('procedure_schedule');
  const flight = useSingleFlight();
  const [specialtyId, setSpecialtyId] = useState<number | null>(null);
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to);
  const [time, setTime] = useState('');
  const [duration, setDuration] = useState('20');
  const [note, setNote] = useState('');
  const [dayTimes, setDayTimes] = useState<Record<string, string>>({});
  const [skip, setSkip] = useState<string[]>([]);
  // Busy days the user has touched stay on screen after their conflict is gone (green «Hal qilindi»).
  const [shown, setShown] = useState<string[]>([]);
  const [daysOpen, setDaysOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const doctorsOf = (sid: number | null) => (sid == null ? [] : (doctors.data ?? []).filter((d) => d.is_active !== false && (d.specialty_ids ?? (d.specialty_id ? [d.specialty_id] : [])).includes(sid)));
  const specialtyOptions = (specialties.data ?? [])
    .filter((s) => s.is_active && (s.kind === 'doctor' || s.kind === 'lab') && doctorsOf(s.id).length > 0)
    .map((s) => ({ value: s.id, label: s.name }));
  const doctorOptions = doctorsOf(specialtyId).map((d) => ({ value: d.id, label: d.full_name ?? `#${d.id}` }));

  const pickSpecialty = (v: number | null) => {
    setSpecialtyId(v);
    const list = doctorsOf(v);
    setDoctorId(list.length === 1 ? list[0]!.id : null);
  };

  const validRange = !!from && !!to && from <= to;
  const body: AssignBody | null = specialtyId != null && doctorId != null && validRange
    ? {
        stay_id: stayId,
        specialty_id: specialtyId,
        doctor_staff_id: doctorId,
        start_date: from,
        end_date: to,
        time: timeOn && HM.test(time) ? time : null,
        duration_min: clampDuration(duration),
        notes: note.trim() ? note.trim() : null,
        day_times: timeOn ? Object.fromEntries(Object.entries(dayTimes).filter(([d]) => d >= from && d <= to)) : {},
        skip_days: skip.filter((d) => d >= from && d <= to),
        allow_busy: false,
      }
    : null;
  // The check trails the form by ~400 ms; the previous answer stays on screen meanwhile.
  const bodyKey = body ? JSON.stringify(body) : null;
  const settled = useDebouncedValue(bodyKey, 400);
  const checkBody = settled ? (JSON.parse(settled) as AssignBody) : null;
  const check = useQuery({ ...assignCheckQuery(checkBody ?? ({} as AssignBody), checkBody != null), placeholderData: keepPreviousData });
  const data = checkBody ? check.data : undefined;

  useEffect(() => {
    const busy = (data?.days ?? []).filter((d) => d.conflicts.length > 0).map((d) => d.date);
    if (busy.length > 0) setShown((s) => [...new Set([...s, ...busy])].sort());
  }, [data]);

  const dayName = (iso: string) => `${dayMonth(iso)}, ${t(`sanatorium.assign.wd.${dayjs(iso).day()}`)}`;
  const hm = (iso: string) => dayjs(iso).format('HH:mm');
  const conflictText = (d: AssignDay, c: AssignConflict) =>
    c.kind === 'guest'
      ? t('sanatorium.assign.conflictGuest', { day: dayName(d.date), time: d.time ?? '', what: c.what ?? c.guest_name ?? '—', from: hm(c.starts_at), to: hm(c.ends_at) })
      : t('sanatorium.assign.conflictDoc', { day: dayName(d.date), time: d.time ?? '', who: c.guest_name ?? c.what ?? '—', from: hm(c.starts_at), to: hm(c.ends_at) });

  const setDayTime = (date: string, v: string) => {
    setDayTimes((m) => {
      const { [date]: _gone, ...rest } = m;
      return v ? { ...rest, [date]: v } : rest;
    });
    setShown((s) => (s.includes(date) ? s : [...s, date].sort()));
  };
  const toggleSkip = (date: string) => {
    setSkip((s) => (s.includes(date) ? s.filter((x) => x !== date) : [...s, date]));
    setShown((s) => (s.includes(date) ? s : [...s, date].sort()));
  };
  const showErr = (e: unknown) => {
    const code = sanErrorInfo(e).code;
    const key = `sanatorium.assign.err.${code}`;
    return code && t(key) !== key ? t(key) : sanErrorMessage(e, t('errors.generic'));
  };

  const count = data?.count ?? 0;
  const busyCount = data?.busy ?? 0;
  const submit = async () => {
    if (!body || !data) return;
    setError(null);
    if (busyCount > 0) {
      const ok = await confirm({ title: t('sanatorium.assign.confirmTitle'), message: t('sanatorium.assign.confirmBody', { n: busyCount }), confirmLabel: t('sanatorium.assign.confirmYes'), cancelLabel: t('sanatorium.assign.confirmBack') });
      if (!ok) return;
    }
    try {
      const r = await assign.mutateAsync({ ...body, skip_days: [...new Set([...body.skip_days, ...data.outside.map((o) => o.date)])], allow_busy: busyCount > 0 });
      toast.success(t('sanatorium.assign.done', { name: r.procedure.name, n: r.sessions.length || r.procedure.sessions_total }));
      onDone?.();
      onClose();
    } catch (e) {
      // Somebody booked, or today's hour went by meanwhile: show the fresh days and keep the form as it is.
      if (['doctor_busy', 'in_the_past', 'outside_stay'].includes(sanErrorInfo(e).code ?? '')) void check.refetch();
      setError(showErr(e));
    }
  };

  const rows = shown.map((date) => ({ date, day: data?.days.find((d) => d.date === date) ?? null }));
  const warn = (data?.busy ?? 0) > 0 || shown.length > 0;
  return (
    <View style={styles.body} testID="assign-sheet">
      <Text variant="caption" tone="muted">{t('sanatorium.assign.hint')}</Text>
      <ChoiceField label={t('sanatorium.assign.specialty')} value={specialtyId} options={specialtyOptions} onChange={pickSpecialty} loading={specialties.isPending || doctors.isPending} source={doctors.isError ? doctors : specialties} testID="assign-specialty" />
      {specialties.isSuccess && doctors.isSuccess && specialtyOptions.length === 0 ? (
        <Text variant="caption" tone="muted" testID="assign-no-specialties">{t('sanatorium.assign.noSpecialties')}</Text>
      ) : specialtyId == null ? (
        <Text variant="caption" tone="muted" testID="assign-pick-specialty">{t('sanatorium.assign.pickSpecialty')}</Text>
      ) : doctorOptions.length === 0 ? (
        <Text variant="caption" tone="muted" testID="assign-no-doctors">{t('sanatorium.assign.noDoctors')}</Text>
      ) : (
        <ChoiceField label={t('sanatorium.assign.doctor')} value={doctorId} options={doctorOptions} onChange={setDoctorId} testID="assign-doctor" />
      )}
      <View style={styles.row}>
        <View style={styles.flex}><DateField label={t('sanatorium.assign.from')} value={from} min={todayIso()} onChange={(v) => { setFrom(v); if (to < v) setTo(v); }} testID="assign-from" /></View>
        <View style={styles.flex}><DateField label={t('sanatorium.assign.to')} value={to} min={from} onChange={setTo} testID="assign-to" /></View>
      </View>
      {timeOn && <TimeField label={t('sanatorium.assign.time')} value={time} onChange={setTime} optional testID="assign-time" />}
      {timeOn && !time && <Text variant="caption" tone="muted">{t('sanatorium.assign.timeHint')}</Text>}
      <FormInput label={t('sanatorium.assign.duration')} value={duration} onChangeText={(v) => setDuration(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={3} testID="assign-duration" />
      <MicInput speech={sp} field="note" label={t('sanatorium.assign.note')} value={note} onChangeText={setNote} multiline maxLength={2000} testID="assign-note" />

      {!!data && data.outside.length > 0 && (
        <Text variant="label" tone="danger" testID="assign-outside">{t('sanatorium.assign.outside', { days: data.outside.map((o) => dayMonth(o.date)).join(', ') })}</Text>
      )}
      {warn && rows.length > 0 && (
        <View style={styles.warn} testID="assign-busy">
          <Text variant="heading">{t('sanatorium.assign.busyTitle')}</Text>
          {rows.map(({ date, day }) => (
            <BusyRow
              key={date}
              date={date}
              day={day}
              skipped={skip.includes(date)}
              ownTime={dayTimes[date] ?? ''}
              fallbackTime={day?.time ?? time}
              text={(c) => (day ? conflictText(day, c) : '')}
              timeOn={timeOn}
              onTime={(v) => setDayTime(date, v)}
              onSkip={() => toggleSkip(date)}
            />
          ))}
        </View>
      )}
      {!!data && data.days.length > 0 && (
        <>
          <Button testID="assign-days-toggle" label={t('sanatorium.assign.days', { n: data.count })} variant="link" size="sm" onPress={() => setDaysOpen((v) => !v)} />
          {daysOpen && data.days.map((d) => (
            <View key={d.date} style={styles.dayRow} testID={`assign-day-${d.date}`}>
              <Text variant="body" weight="600" style={styles.flex}>{dayName(d.date)}</Text>
              {d.time == null && !dayTimes[d.date] ? <Text variant="caption" tone="muted">{t('sanCare.queue')}</Text> : null}
              {timeOn && <View style={styles.dayTime}><TimeField label={t('sanatorium.assign.otherTime')} value={dayTimes[d.date] ?? d.time ?? ''} onChange={(v) => setDayTime(d.date, v)} optional testID={`assign-day-time-${d.date}`} /></View>}
            </View>
          ))}
        </>
      )}
      <ErrorLine message={error} testID="assign-error" />
      <Button
        testID="assign-save"
        label={t('sanatorium.assign.save', { n: count })}
        full
        disabled={!data || count === 0 || settled !== bodyKey || check.isFetching || sp.speaking > 0}
        loading={assign.isPending || flight.pending}
        onPress={() => void flight.run(submit)}
      />
    </View>
  );
}

function BusyRow({ date, day, skipped, ownTime, fallbackTime, text, timeOn, onTime, onSkip }: {
  timeOn: boolean; date: string; day: AssignDay | null; skipped: boolean; ownTime: string; fallbackTime: string; text: (c: AssignConflict) => string; onTime: (v: string) => void; onSkip: () => void;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const conflicts = day?.conflicts ?? [];
  const solved = skipped || conflicts.length === 0;
  return (
    <View style={[styles.busy, { borderColor: solved ? c.success : c.warning, backgroundColor: c.surface }]} testID={`assign-busy-${date}`}>
      {solved ? (
        <View style={styles.row}>
          <Text variant="body" style={styles.flex}>{skipped ? t('sanatorium.assign.skipped') : dayMonth(date)}</Text>
          <Badge label={t('sanatorium.assign.solved')} tone="success" testID={`assign-solved-${date}`} />
        </View>
      ) : (
        conflicts.map((cf, i) => <Text key={i} variant="body" testID={`assign-conflict-${date}-${i}`}>{text(cf)}</Text>)
      )}
      {timeOn && !skipped && <TimeField label={t('sanatorium.assign.otherTime')} value={ownTime || fallbackTime} onChange={onTime} optional testID={`assign-busy-time-${date}`} />}
      <Button testID={`assign-skip-${date}`} label={skipped ? t('sanatorium.assign.unskip') : t('sanatorium.assign.skipDay')} variant="soft" size="sm" onPress={onSkip} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 8, paddingBottom: 8 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  flex: { flex: 1 },
  warn: { gap: 8 },
  busy: { gap: 6, padding: 12, borderRadius: radii.lg, borderWidth: 1.5 },
  dayRow: { gap: 4 },
  dayTime: { flexShrink: 1 },
});
