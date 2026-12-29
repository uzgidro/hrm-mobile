// The booking field group shared by «new booking», «edit stay» and «accept request»:
// guest type, dates, a room that still has free beds for the WHOLE period, meals, doctor,
// nurse, contract note and note. Stateless: the owner keeps the draft.
import React, { useMemo } from 'react';
import { View } from 'react-native';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MicInput, type Speech } from '@/features/sanatorium/spoken/MicField';
import { Text } from '@/ui';
import { availabilityQuery, staffRoleQuery } from '../api/queries';
import { GUEST_TYPES, type GuestType, type StaffLite } from '../types';
import { SEX_LABEL, sexOfGridRoom, type RoomSex } from '../simple/rooms';
import { roomHasFree } from '../utils/guests';
import { minFreeBeds, todayIso, roomLabel } from '../utils/sanatorium';
import { ChoiceField, DateField, SwitchRow } from './forms';
import { RoomPickerField, type RoomOption } from './RoomPickerField';
import { BookingSectionFields } from './sections2/BookingSectionFields';
import { treatmentOf } from '../utils/treatmentPrice';

export type BookingDraft = {
  type: GuestType;
  from: string;
  to: string;
  roomId: number | null;
  meals: boolean;
  diet: string;
  doctorId: number | null;
  nurseId: number | null;
  contract: string;
  note: string;
  /** Sections: optional package / billed organization / diet (hidden when the section is off). */
  packageId: number | null;
  organizationId: number | null;
  dietId: number | null;
  /** Billed by the price with treatment; undefined = follow the guest type (the registrar has not touched it). */
  treatment?: boolean;
};

export const newBookingDraft = (over: Partial<BookingDraft> = {}): BookingDraft => ({
  type: 'treatment',
  from: todayIso(),
  to: dayjs().add(10, 'day').format('YYYY-MM-DD'),
  roomId: null,
  meals: true,
  diet: '',
  doctorId: null,
  nurseId: null,
  contract: '',
  note: '',
  packageId: null,
  organizationId: null,
  dietId: null,
  ...over,
});

const nameOf = (s: StaffLite | null | undefined, id: number | null) => (s && s.id === id ? s.full_name ?? undefined : undefined);

export function BookingFields({
  draft,
  onChange,
  showDiet = true,
  keepRoom,
  need = 1,
  fromRange,
  speech,
  saved,
}: {
  draft: BookingDraft;
  onChange: (patch: Partial<BookingDraft>) => void;
  showDiet?: boolean;
  /** Editing a stay: its own room must stay selectable even though its own bed counts as taken. */
  keepRoom?: { id: number; label: string } | null;
  /** People to seat: only rooms with at least this many free beds on every night are offered. */
  need?: number;
  /** The form's speech scope: the notes get a microphone (the form must not be saved while speech is on its way). */
  speech?: Speech;
  /** Checked-in stay being edited: the start may only move inside this range and keeps the room. */
  fromRange?: { min: string; max: string } | null;
  /** The stay being edited: its doctor and nurse keep their names after they are switched off. */
  saved?: { doctor: StaffLite | null; nurse: StaffLite | null };
}) {
  const { t } = useTranslation();
  const valid = dayjs(draft.to).isAfter(dayjs(draft.from));
  const nights = Math.min(62, Math.max(1, dayjs(draft.to).diff(dayjs(draft.from), 'day')));
  const avail = useQuery(availabilityQuery(draft.from, nights, valid));
  const doctors = useQuery(staffRoleQuery('doctor'));
  const nurses = useQuery(staffRoleQuery('nurse'));
  const rooms = useMemo<RoomOption[]>(() => {
    const whoLives = (sex: RoomSex | null) => (sex ? t(SEX_LABEL[sex]) : null);
    const list: RoomOption[] = (avail.data?.rooms ?? [])
      .filter((r) => !r.out_of_service)
      .map((r) => ({ r, free: minFreeBeds(r.capacity, r.occupancy) }))
      .filter((x) => roomHasFree(x.r.capacity, x.r.occupancy, need, x.r.id === keepRoom?.id))
      .map(({ r, free }) => ({
        id: r.id,
        title: roomLabel(r),
        type: r.room_type,
        sub: [r.room_type, `${t('sanatorium.freeBeds')}: ${free}/${r.capacity}`, whoLives(sexOfGridRoom(r, draft.from, draft.to))].filter(Boolean).join(' · '),
        photos: r.photos,
      }));
    if (keepRoom && !list.some((x) => x.id === keepRoom.id)) list.unshift({ id: keepRoom.id, title: keepRoom.label });
    return list;
  }, [avail.data, keepRoom, need, t, draft.from, draft.to]);

  return (
    <View testID="booking-fields">
      <ChoiceField
        label={t('sanatorium.guestTypeLabel')}
        value={draft.type}
        options={GUEST_TYPES.map((g) => ({ value: g, label: t(`sanatorium.guestType.${g}`) }))}
        onChange={(v) => v && onChange({ type: v })}
        testID="bk-type"
      />
      <DateField label={t('sanatorium.dateFrom')} value={draft.from} min={fromRange?.min} max={fromRange?.max} onChange={(v) => onChange(fromRange ? { from: v } : { from: v, roomId: null })} testID="bk-from" />
      <DateField label={t('sanatorium.dateTo')} value={draft.to} onChange={(v) => onChange({ to: v, roomId: null })} testID="bk-to" />
      {!valid && <Text variant="label" tone="danger">{t('sanatorium.errors.invalid_period')}</Text>}
      <RoomPickerField
        label={t('sanatorium.room')}
        value={draft.roomId}
        noneLabel={t('sanatorium.noRoom')}
        options={rooms}
        onChange={(v) => onChange({ roomId: v })}
        loading={avail.isPending && valid}
        testID="bk-room"
      />
      <SwitchRow label={t('sanatorium.withMeals')} value={draft.meals} onChange={(v) => onChange({ meals: v })} testID="bk-meals" />
      <SwitchRow label={t('sanatorium.price.withTreatment')} value={treatmentOf(draft.treatment, draft.type)} onChange={(v) => onChange({ treatment: v })} testID="bk-treatment" />
      <Text variant="caption" tone="muted">{t('sanatorium.price.withTreatmentHint')}</Text>
      {showDiet && draft.meals && <MicInput speech={speech} field="diet" label={t('sanatorium.dietNote')} value={draft.diet} onChangeText={(v) => onChange({ diet: v.slice(0, 300) })} testID="bk-diet" />}
      <ChoiceField
        label={t('sanatorium.doctor')}
        value={draft.doctorId}
        valueLabel={nameOf(saved?.doctor, draft.doctorId)}
        noneLabel={t('sanatorium.none')}
        options={(doctors.data ?? []).map((d) => ({ value: d.id, label: d.full_name, sub: d.specialty ?? undefined }))}
        onChange={(v) => onChange({ doctorId: v })}
        loading={doctors.isPending} source={doctors}
        testID="bk-doctor"
      />
      <ChoiceField
        label={t('sanatorium.nurse')}
        value={draft.nurseId}
        valueLabel={nameOf(saved?.nurse, draft.nurseId)}
        noneLabel={t('sanatorium.none')}
        options={(nurses.data ?? []).map((d) => ({ value: d.id, label: d.full_name }))}
        onChange={(v) => onChange({ nurseId: v })}
        loading={nurses.isPending} source={nurses}
        testID="bk-nurse"
      />
      <BookingSectionFields draft={draft} onChange={onChange} />
      {draft.type === 'contract' && (
        <MicInput speech={speech} field="contract" label={t('sanatorium.contractNote')} value={draft.contract} onChangeText={(v) => onChange({ contract: v.slice(0, 300) })} testID="bk-contract" />
      )}
      <MicInput speech={speech} field="note" label={t('sanatorium.notes')} value={draft.note} onChangeText={(v) => onChange({ note: v.slice(0, 500) })} multiline testID="bk-note" />
    </View>
  );
}
