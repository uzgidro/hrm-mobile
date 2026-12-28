// Book an appointment for a stay (specialty or a particular doctor, date-time, duration, note).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { DateTimePickerModal } from '@/components/DateTimePicker';
import { FormInput } from '@/components/FormInput';
import { MicInput, useSpeech } from '@/features/sanatorium/spoken/MicField';
import { toast } from '@/lib/toast';
import { Button, SelectField, Sheet } from '@/ui';
import { useCreateAppointment } from '../api/mutations';
import { specialtiesQuery, staffRoleQuery } from '../api/queries';
import { fmtDate, fmtDateTime, sanErrorMessage, todayIso, toLocalIso } from '../utils/sanatorium';
import { slotsQuery } from '../simple/api';
import { SlotChips } from '../simple/components/SlotChips';
import { ChoiceField, ErrorLine, opt } from './forms';

/** `stayId` null = closed. */
export function AppointmentSheet({ stayId, from, to, onClose }: { stayId: number | null; from?: string; to?: string; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible={stayId != null} onClose={onClose} title={t('sanatorium.newAppointment')} scroll>
      {stayId != null && <AppointmentForm key={stayId} stayId={stayId} from={from} to={to} onClose={onClose} />}
    </Sheet>
  );
}

function AppointmentForm({ stayId, from, to, onClose }: { stayId: number; from?: string; to?: string; onClose: () => void }) {
  const { t } = useTranslation();
  const sp = useSpeech(stayId);
  const create = useCreateAppointment();
  const specialties = useQuery(specialtiesQuery());
  const doctors = useQuery(staffRoleQuery('doctor'));
  const [specialtyId, setSpecialtyId] = useState<number | null>(null);
  const [doctorId, setDoctorId] = useState<number | null>(null);
  // The first suggestion is tomorrow, but never outside the stay.
  const [when, setWhen] = useState(() => {
    const tomorrow = dayjs().add(1, 'day');
    const last = to ? dayjs(to).subtract(1, 'day') : null;
    const start = from && dayjs(from).isAfter(tomorrow, 'day') ? dayjs(from) : last && tomorrow.isAfter(last, 'day') ? (last.isBefore(dayjs(), 'day') ? dayjs() : last) : tomorrow;
    return toLocalIso(start.hour(10).minute(0).second(0));
  });
  const [pickWhen, setPickWhen] = useState(false);
  // null = not chosen: the queue is preselected only while the doctor has no free time on the day.
  const [mode, setMode] = useState<'time' | 'queue' | null>(null);
  const [duration, setDuration] = useState('20');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const dayIso = dayjs(when).format('YYYY-MM-DD');
  const slots = useQuery(slotsQuery(doctorId ?? 0, dayIso, Number.parseInt(duration, 10) || 20, !!doctorId));
  const noFree = !!doctorId && !slots.isPending && (slots.data ?? []).length === 0;
  const queue = mode === 'queue' || (mode === null && noFree);

  const doctorsOf = (sid: number | null) =>
    (doctors.data ?? []).filter((d) => !sid || (d.specialty_ids ?? (d.specialty_id ? [d.specialty_id] : [])).includes(sid));
  const pickSpecialty = (v: number | null) => {
    setSpecialtyId(v);
    if (doctorId != null && !doctorsOf(v).some((d) => d.id === doctorId)) setDoctorId(null);
  };

  const submit = async () => {
    const d = Number.parseInt(duration, 10);
    if (!specialtyId && !doctorId) return setError(t('sanatorium.errors.doctor_or_specialty_required'));
    if (!Number.isFinite(d) || d < 5 || d > 240) return setError(t('sanatorium.durationRange'));
    const day = dayIso;
    if (!queue && from && to && (day < from || day > to)) return setError(t('sanFlow.appt.dayOutside', { from: fmtDate(from), to: fmtDate(to) }));
    try {
      await create.mutateAsync({
        stay_id: stayId,
        ...(specialtyId ? { specialty_id: specialtyId } : {}),
        ...(doctorId ? { doctor_staff_id: doctorId } : {}),
        ...(queue ? (from && from > todayIso() ? { day: from } : {}) : { scheduled_at: when }),
        duration_min: d,
        ...(opt(note) ? { referral_note: opt(note) } : {}),
      });
      toast.success(t('sanatorium.appointmentCreated'));
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };
  return (
    <View style={styles.form} testID="appt-create-sheet">
      <ChoiceField
        label={t('sanatorium.specialty')}
        value={specialtyId}
        noneLabel={t('sanatorium.none')}
        options={(specialties.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
        onChange={pickSpecialty}
        loading={specialties.isPending}
        source={specialties}
        testID="ac-specialty"
      />
      <ChoiceField
        label={t('sanatorium.doctor')}
        value={doctorId}
        noneLabel={t('sanatorium.anyDoctor')}
        options={doctorsOf(specialtyId).map((d) => ({ value: d.id, label: d.full_name, sub: d.specialty ?? undefined }))}
        onChange={setDoctorId}
        loading={doctors.isPending}
        source={doctors}
        testID="ac-doctor"
      />
      <SelectField label={t('sanatorium.dateTime')} value={queue ? t('sanCare.queue') : fmtDateTime(when)} icon="calendar" onPress={() => setPickWhen(true)} testID="ac-when" />
      <SlotChips staffId={doctorId} day={dayIso} minutes={Number.parseInt(duration, 10) || 20} value={when} queue={queue} onQueue={() => setMode('queue')} onPick={(iso) => { setMode('time'); setWhen(toLocalIso(iso)); }} />
      <FormInput label={t('sanatorium.duration')} value={duration} onChangeText={setDuration} keyboardType="number-pad" testID="ac-duration" />
      <MicInput speech={sp} field="note" label={t('sanatorium.referralNote')} value={note} onChangeText={setNote} multiline testID="ac-note" />
      <ErrorLine message={error} testID="ac-error" />
      <Button testID="ac-save" label={t('sanatorium.newAppointment')} full disabled={sp.speaking > 0} loading={create.isPending} onPress={() => void submit()} />
      <DateTimePickerModal visible={pickWhen} value={when} title={t('sanatorium.dateTime')} onConfirm={(iso) => { setMode('time'); setWhen(toLocalIso(iso)); }} onClose={() => setPickWhen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: 4, paddingBottom: 8 } });
