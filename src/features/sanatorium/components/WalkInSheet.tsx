// Registrar creates a request on behalf of a walk-in guest (the same six fields the bot asks).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { toast } from '@/lib/toast';
import { Button, Sheet } from '@/ui';
import { useCreateWalkIn } from '../api/mutations';
import { publicRoomsQuery } from '../api/queries';
import { DEFAULT_DOC_TYPE, LIMITS, clip, docPlaceholder, maskPassportInput, normalizeDocument, normalizePhoneInput, validateGuestFields, type DocType, type GuestFormErrors } from '../utils/guests';
import { DocTypeField } from './DocTypeField';
import { parseDmy, sanErrorInfo, sanErrorMessage, todayIso, roomLabel } from '../utils/sanatorium';
import { RoomPickerField } from './RoomPickerField';
import { ChoiceField, DateField, ErrorLine } from './forms';
import { OrgNameField } from './OrgFields';
import dayjs from 'dayjs';
import { useSingleFlight } from '../simple/useSingleFlight';
import { roomPrices } from '../utils/treatmentPrice';
import type { GuestType } from '../types';

export function WalkInSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible={open} onClose={onClose} title={t('sanatorium.walkIn')} scroll>
      {open && <WalkInForm onClose={onClose} />}
    </Sheet>
  );
}

function WalkInForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const create = useCreateWalkIn();
  const flight = useSingleFlight();
  const [name, setName] = useState('');
  const [birth, setBirth] = useState('');
  const [passport, setPassport] = useState('');
  const [docType, setDocType] = useState<DocType>(DEFAULT_DOC_TYPE);
  const [phone, setPhone] = useState('');
  const [org, setOrg] = useState('');
  const [from, setFrom] = useState(todayIso());
  const [to, setTo] = useState(dayjs().add(10, 'day').format('YYYY-MM-DD'));
  const [lang, setLang] = useState<string | null>('uz');
  const [party, setParty] = useState('');
  const [roomId, setRoomId] = useState<number | null>(null);
  // Optional: why the guest comes. The public room list has no contract price, so it is asked without it.
  const [guestType, setGuestType] = useState<GuestType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<GuestFormErrors>({});
  const msg = (k?: string) => (k ? t(k) : undefined);

  // Free rooms for the period and party (a room needs enough free beds on every night).
  const people = Math.min(20, Math.max(1, Number.parseInt(party, 10) || 1));
  const periodOk = dayjs(to).isAfter(dayjs(from));
  const rooms = useQuery(publicRoomsQuery(from, to, people, periodOk, guestType === 'contract' ? null : guestType));

  const submit = async () => {
    const iso = parseDmy(birth);
    const errs = validateGuestFields({ name, passport, phone, docType }, 'walkin');
    setFieldErr(errs);
    if (errs.name || errs.passport || errs.phone) return setError(null);
    // Only the name is required; a birth date that is typed must be a real date.
    if (birth.trim() && !iso) return setError(t('sanatorium.birthInvalid'));
    if (!dayjs(to).isAfter(dayjs(from))) return setError(t('sanatorium.errors.invalid_period'));
    if (party.trim() && !(Number.parseInt(party, 10) >= 1 && Number.parseInt(party, 10) <= 20)) return setError(t('sanatorium.partyRange'));
    try {
      await create.mutateAsync({
        full_name: name.trim(),
        birth_date: iso || null,
        passport: passport.trim() ? normalizeDocument(passport, docType) : null,
        document_type: docType,
        phone: phone.trim() ? normalizePhoneInput(phone) : null,
        organization_name: org.trim() || null,
        referral_from: from,
        referral_to: to,
        lang: lang ?? 'uz',
        ...(party.trim() ? { party_size: Number.parseInt(party, 10) } : {}),
        ...(roomId ? { preferred_room_id: roomId } : {}),
        ...(guestType ? { guest_type: guestType } : {}),
      });
      toast.success(t('sanatorium.requestCreated'));
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
      // Someone took the beds meanwhile: drop the choice and reload the free rooms.
      if (sanErrorInfo(e).code === 'room_taken') {
        setRoomId(null);
        void rooms.refetch();
      }
    }
  };
  return (
    <View style={styles.form} testID="walkin-sheet">
      <FormInput label={t('sanatorium.fullName')} value={name} onChangeText={(v) => setName(clip(v, LIMITS.name))} required error={msg(fieldErr.name)} testID="wi-name" />
      <FormInput label={t('sanatorium.birthDateInput')} value={birth} onChangeText={setBirth} placeholder="14.03.1985" keyboardType="numbers-and-punctuation" testID="wi-birth" />
      <DocTypeField value={docType} onChange={(d) => { setDocType(d); setPassport(maskPassportInput(passport, d)); }} testID="wi-doctype" />
      <FormInput label={t('sanatorium.passport')} value={passport} onChangeText={(v) => setPassport(maskPassportInput(v, docType))} placeholder={docPlaceholder(docType)} error={msg(fieldErr.passport)} testID="wi-passport" />
      <FormInput label={t('sanatorium.phone')} value={phone} onChangeText={(v) => setPhone(clip(v, 20))} placeholder="+998901234567" keyboardType="phone-pad" error={msg(fieldErr.phone)} testID="wi-phone" />
      <OrgNameField label={t('sanatorium.organization')} value={org} onChange={(v) => setOrg(clip(v, LIMITS.short))} testID="wi-org" />
      <DateField label={t('sanatorium.dateFrom')} value={from} onChange={(v) => { setFrom(v); setRoomId(null); }} />
      <DateField label={t('sanatorium.dateTo')} value={to} onChange={(v) => { setTo(v); setRoomId(null); }} />
      <ChoiceField
        label={t('sanatorium.guestTypeLabel')}
        value={guestType}
        noneLabel={t('sanatorium.guestTypeNone')}
        options={['treatment', 'rest', 'hotel', 'contract'].map((k) => ({ value: k as GuestType, label: t(`sanatorium.guestType.${k}`) }))}
        onChange={(v) => { setGuestType(v); setRoomId(null); }}
        testID="wi-guest-type"
      />
      <FormInput label={t('sanatorium.partySize')} value={party} onChangeText={(v) => { setParty(v.replace(/\D/g, '')); setRoomId(null); }} keyboardType="number-pad" placeholder="1" testID="wi-party" />
      <RoomPickerField
        label={t('sanatorium.preferredRoom')}
        value={roomId}
        noneLabel={t('sanatorium.noPreference')}
        loading={rooms.isPending && periodOk}
        options={(rooms.data ?? []).map((r) => ({
          id: r.id,
          title: roomLabel(r),
          type: r.room_type,
          sub: `${t('sanatorium.freeBeds')}: ${r.free_beds}/${r.capacity} · ${roomPrices(t, r)} / ${t(r.price_mode === 'per_room' ? 'sanatorium.perRoom' : 'sanatorium.perBed')}`,
          photos: r.photos,
        }))}
        onChange={setRoomId}
        testID="wi-room"
      />
      <ChoiceField label={t('sanatorium.language')} value={lang} options={[{ value: 'uz', label: "O'zbekcha" }, { value: 'ru', label: 'Русский' }, { value: 'en', label: 'English' }]} onChange={setLang} />
      <ErrorLine message={error} testID="wi-error" />
      <Button testID="wi-save" label={t('sanatorium.createRequest')} full loading={create.isPending || flight.pending} onPress={() => void flight.run(submit)} />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: 2, paddingBottom: 8 } });
