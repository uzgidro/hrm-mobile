// Create / edit a guest. A new guest comes back with a one-time password: it goes straight to
// `onCreated` (shown once by the caller) and is never kept here.
import React, { useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { MicInput, useSpeech } from '@/features/sanatorium/spoken/MicField';
import { toast } from '@/lib/toast';
import { Button, Sheet } from '@/ui';
import { useSaveGuest } from '../api/mutations';
import { familiesQuery } from '../api/queries';
import { RELATIONS, type Credentials, type GuestLite } from '../types';
import { DEFAULT_DOC_TYPE, LIMITS, clip, docPlaceholder, maskPassportInput, normalizeDocument, normalizePhoneInput, validateGuestFields, type DocType, type GuestFormErrors } from '../utils/guests';
import { parseDuplicate, resendBody } from '../utils/guestsAudit';
import { router } from 'expo-router';
import { DocTypeField } from './DocTypeField';
import { DuplicateSheet } from './GuestResolve';
import { EmployeeLinkField, type EmployeeLink } from './EmployeeLinkField';
import { sexOfName } from '../utils/sexOfName';
import { parseDmy, sanErrorInfo, sanErrorMessage } from '../utils/sanatorium';
import { ChoiceField, ErrorLine, optNull } from './forms';
import { OrgNameField } from './OrgFields';
import { useSingleFlight } from '../simple/useSingleFlight';

export type GuestSavedInfo = { id: number; guestName: string; credentials: Credentials | null };

export function GuestSheet({
  guest,
  onClose,
  onSaved,
}: {
  /** A guest to edit, `'new'` to create, null = closed. */
  guest: GuestLite | 'new' | null;
  onClose: () => void;
  onSaved: (info: GuestSavedInfo) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet visible={!!guest} onClose={onClose} title={guest === 'new' ? t('sanatorium.newGuest') : t('sanatorium.editGuest')} scroll>
      {guest && <GuestForm key={guest === 'new' ? 'new' : guest.id} guest={guest === 'new' ? null : guest} onSaved={onSaved} onClose={onClose} />}
    </Sheet>
  );
}

function GuestForm({ guest, onClose, onSaved }: { guest: GuestLite | null; onClose: () => void; onSaved: (i: GuestSavedInfo) => void }) {
  const { t } = useTranslation();
  const sp = useSpeech(guest?.id);
  const save = useSaveGuest();
  const flight = useSingleFlight();
  const families = useQuery(familiesQuery(''));
  const [name, setName] = useState(guest?.full_name ?? '');
  const [birth, setBirth] = useState(guest?.birth_date ? dayjs(guest.birth_date).format('DD.MM.YYYY') : '');
  const [gender, setGender] = useState<'m' | 'f' | null>((guest?.gender as 'm' | 'f' | null) ?? null);
  // The sex follows the typed name until somebody chooses it; what the card already says is never overwritten.
  const genderByHand = useRef(guest != null);
  // The full passport is only entered, never prefilled from the masked server value.
  const [passport, setPassport] = useState('');
  const [docType, setDocType] = useState<DocType>((guest?.document_type as DocType | null | undefined) ?? DEFAULT_DOC_TYPE);
  const [dup, setDup] = useState<{ info: ReturnType<typeof parseDuplicate>; body: Record<string, unknown> } | null>(null);
  const [phone, setPhone] = useState(guest?.phone ?? '');
  const [org, setOrg] = useState(guest?.organization_name ?? '');
  const [address, setAddress] = useState(guest?.address ?? '');
  const [note, setNote] = useState(guest?.note ?? '');
  const [employee, setEmployee] = useState<EmployeeLink>(guest?.employee_id ? { id: guest.employee_id, name: guest.employee_name ?? `#${guest.employee_id}` } : null);
  const [familyId, setFamilyId] = useState<number | null>(null);
  const [relation, setRelation] = useState<string | null>(guest?.relation ?? null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<GuestFormErrors>({});
  const msg = (k?: string) => (k ? t(k) : undefined);

  const submit = async () => {
    const errs = validateGuestFields({ name, passport, phone, docType }, 'guest');
    setFieldErr(errs);
    if (errs.name || errs.passport || errs.phone) return setError(null);
    const iso = birth.trim() ? parseDmy(birth) : null;
    if (birth.trim() && !iso) return setError(t('sanatorium.birthInvalid'));
    const body = {
      full_name: name.trim(),
      birth_date: iso,
      gender,
      // Blank passport on edit = leave as is: the server PUT keeps the stored value only if sent as-is.
      ...(passport.trim() || !guest ? { passport: optNull(normalizeDocument(passport, docType)) } : {}),
      ...(passport.trim() || !guest ? { document_type: docType } : {}),
      phone: optNull(normalizePhoneInput(phone)),
      organization_name: optNull(org),
      address: optNull(address),
      note: optNull(note),
      employee_id: employee?.id ?? null,
      ...(familyId ? { family_id: familyId, family_relation: relation ?? 'other' } : {}),
    };
    await send(body);
  };

  const send = async (body: Record<string, unknown>) => {
    try {
      const res = await save.mutateAsync({ id: guest?.id, body });
      toast.success(t('sanatorium.saved'));
      onSaved({ id: res.id, guestName: name.trim(), credentials: res.credentials ?? null });
      onClose();
    } catch (e) {
      const info = sanErrorInfo(e);
      // A card without a passport that may already exist: the registrar decides (create only, the edit never asks).
      if (info.code === 'possible_duplicate') return setDup({ info: parseDuplicate(info.params), body });
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <View style={styles.form} testID="guest-sheet">
      <FormInput label={t('sanatorium.fullName')} value={name} onChangeText={(v) => { setName(clip(v, LIMITS.name)); if (!genderByHand.current) setGender(sexOfName(v) || null); }} required error={msg(fieldErr.name)} testID="guest-name" />
      <FormInput label={t('sanatorium.birthDateInput')} value={birth} onChangeText={setBirth} placeholder="14.03.1985" keyboardType="numbers-and-punctuation" testID="guest-birth" />
      <ChoiceField
        label={t('sanatorium.genderLabel')}
        value={gender}
        noneLabel="—"
        options={[{ value: 'm' as const, label: t('sanatorium.gender.m') }, { value: 'f' as const, label: t('sanatorium.gender.f') }]}
        onChange={(v) => { genderByHand.current = true; setGender(v); }}
        testID="guest-gender"
      />
      <DocTypeField value={docType} onChange={(d) => { setDocType(d); setPassport(maskPassportInput(passport, d)); }} testID="guest-doctype" />
      <FormInput label={t('sanatorium.passport')} value={passport} onChangeText={(v) => setPassport(maskPassportInput(v, docType))} placeholder={guest ? t('sanatorium.passportKeep') : docPlaceholder(docType)} error={msg(fieldErr.passport)} testID="guest-passport" />
      <FormInput label={t('sanatorium.phone')} value={phone} onChangeText={(v) => setPhone(clip(v, 20))} placeholder="+998901234567" keyboardType="phone-pad" error={msg(fieldErr.phone)} testID="guest-phone" />
      <OrgNameField label={t('sanatorium.organization')} value={org} onChange={(v) => setOrg(clip(v, LIMITS.short))} testID="guest-org" />
      <FormInput label={t('sanatorium.address')} value={address} onChangeText={(v) => setAddress(clip(v, LIMITS.short))} testID="guest-address" />
      <MicInput speech={sp} field="note" label={t('sanatorium.notes')} value={note} onChangeText={(v) => setNote(clip(v, LIMITS.note))} multiline testID="guest-note" />
      <EmployeeLinkField value={employee} onChange={setEmployee} testID="guest-employee" />
      <ChoiceField
        label={t('sanatorium.family')}
        value={familyId}
        noneLabel={t('sanatorium.none')}
        options={(families.data ?? []).map((f) => ({ value: f.id, label: f.name }))}
        onChange={setFamilyId}
        loading={families.isPending}
        testID="guest-family"
      />
      {familyId != null && (
        <ChoiceField
          label={t('sanatorium.relationLabel')}
          value={relation}
          options={RELATIONS.map((r) => ({ value: r as string, label: t(`sanatorium.relation.${r}`) }))}
          onChange={setRelation}
          testID="guest-relation"
        />
      )}
      <ErrorLine message={error} testID="guest-error" />
      <DuplicateSheet
        info={dup?.info ?? null}
        onClose={() => setDup(null)}
        // «This card»: the person already has one, so open it instead of creating a second.
        onPick={(id) => { setDup(null); onClose(); router.push({ pathname: '/sanatorium-guest', params: { id: String(id) } }); }}
        onNew={() => { const b = dup?.body; setDup(null); if (b) void flight.run(() => send(resendBody(b, null, { type: 'new' }))); }}
      />
      <Button testID="guest-save" label={t('common.save')} full disabled={sp.speaking > 0} loading={save.isPending || flight.pending} onPress={() => void flight.run(submit)} />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: 2, paddingBottom: 8 } });
