// Accepting a request = booking: the shared booking fields plus the family and the child
// discount. The server then creates (or matches) the guest and, for a new one, the credentials.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button, Sheet, Text } from '@/ui';
import { toast } from '@/lib/toast';
import { useAcceptRequest } from '../api/mutations';
import { applyDietToStays } from '../api/sections2';
import { familiesQuery } from '../api/queries';
import type { Credentials, SanRequest } from '../types';
import type { AcceptBody } from '../api/mutations';
import { sanErrorInfo, sanErrorMessage, todayIso, roomLabel } from '../utils/sanatorium';
import { parseDuplicate, parseIdentity, resendBody, type DupInfo } from '../utils/guestsAudit';
import { useSanFeatures } from '../utils/features';
import { DuplicateSheet, confirmIdentity } from './GuestResolve';
import { useSingleFlight } from '../simple/useSingleFlight';
import { BookingFields, newBookingDraft, type BookingDraft } from './BookingFields';
import { useSpeech } from '@/features/sanatorium/spoken/MicField';
import { treatmentOf } from '../utils/treatmentPrice';
import { ChoiceField, ErrorLine, opt, SwitchRow } from './forms';

export type Accepted = {
  guestName: string;
  /** null when the guest already existed and keeps the old login. */
  credentials: Credentials | null;
};

export function AcceptSheet({
  request,
  onClose,
  onAccepted,
}: {
  request: SanRequest | null;
  onClose: () => void;
  /** Called once with the credentials; the caller must not store them anywhere. */
  onAccepted: (a: Accepted) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet visible={!!request} onClose={onClose} title={t('sanatorium.accept')} scroll>
      {request && <AcceptForm key={request.id} request={request} onAccepted={onAccepted} />}
    </Sheet>
  );
}

// Mounted per opening: dates default to the request's referral period.
function AcceptForm({ request, onAccepted }: { request: SanRequest; onAccepted: (a: Accepted) => void }) {
  const { t } = useTranslation();
  const sp = useSpeech(request.id);
  const accept = useAcceptRequest();
  const flight = useSingleFlight();
  const families = useQuery(familiesQuery(''));
  const features = useSanFeatures();
  const from = request.referral_from ?? todayIso();
  const [draft, setDraft] = useState<BookingDraft>(() =>
    newBookingDraft({
      type: request.guest_type ?? 'treatment',
      from,
      to: request.referral_to ?? dayjs(from).add(10, 'day').format('YYYY-MM-DD'),
      // The room the guest picked is prefilled; the registrar may change it.
      roomId: request.preferred_room?.id ?? null,
      packageId: request.package_id ?? null,
      // The organization the server matched to the typed name; the registrar may change it (picker exists with the documents section).
      organizationId: features.on('documents') ? (request.organization_suggestion?.id ?? null) : null,
    }),
  );
  const [child, setChild] = useState(false);
  const [familyId, setFamilyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dup, setDup] = useState<{ info: DupInfo; body: AcceptBody } | null>(null);

  const submit = async () => {
    if (!dayjs(draft.to).isAfter(dayjs(draft.from))) return setError(t('sanatorium.errors.invalid_period'));
    await send({
      guest_type: draft.type,
      with_treatment: treatmentOf(draft.treatment, draft.type),
      room_id: draft.roomId,
      planned_from: draft.from,
      planned_to: draft.to,
      with_meals: draft.meals,
      child_discount: child,
      ...(draft.doctorId ? { doctor_staff_id: draft.doctorId } : {}),
      ...(draft.nurseId ? { nurse_staff_id: draft.nurseId } : {}),
      ...(familyId ? { family_id: familyId } : {}),
      ...(draft.type === 'contract' && opt(draft.contract) ? { contract_note: opt(draft.contract) } : {}),
      ...(opt(draft.note) ? { note: opt(draft.note) } : {}),
      ...(draft.packageId ? { package_id: draft.packageId } : {}),
      ...(draft.organizationId ? { organization_id: draft.organizationId } : {}),
    });
  };

  const send = async (body: AcceptBody) => {
    try {
      const r = await accept.mutateAsync({ id: request.id, body });
      if (await applyDietToStays([r.stay.id], draft.dietId)) toast.error(t('sanatorium.s2.dietNotSaved'));
      const out = { guestName: r.guest.full_name, credentials: r.credentials };
      accept.reset();
      onAccepted(out);
    } catch (e) {
      const info = sanErrorInfo(e);
      // A card without this passport may already exist: the registrar picks it or opens a new one.
      if (info.code === 'possible_duplicate') return setDup({ info: parseDuplicate(info.params), body });
      // Same passport, only the written name / birth date differs: «is it the same person?».
      if (info.code === 'identity_mismatch' && info.params.can_confirm === true && (await confirmIdentity(parseIdentity(info.params)))) {
        return send(resendBody(body, null, { type: 'confirm' }));
      }
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <View style={styles.body} testID="accept-sheet">
      <Text variant="body" weight="600">{request.full_name}</Text>
      {!!request.party_size && <Text variant="label" tone="muted" testID="accept-party">{t('sanatorium.partySize')}: {request.party_size}{request.party_size > 1 ? ` · ${t('sanatorium.partyHint')}` : ''}</Text>}
      <BookingFields
        speech={sp}
        draft={draft}
        onChange={(p) => setDraft((d) => ({ ...d, ...p }))}
        showDiet={false}
        need={Math.max(1, request.party_size ?? 1)}
        keepRoom={request.preferred_room ? { id: request.preferred_room.id, label: roomLabel(request.preferred_room) } : null}
      />
      <ChoiceField
        label={t('sanatorium.family')}
        value={familyId}
        noneLabel={t('sanatorium.none')}
        options={(families.data ?? []).map((f) => ({ value: f.id, label: f.name }))}
        onChange={setFamilyId}
        loading={families.isPending}
        testID="accept-family"
      />
      <SwitchRow label={t('sanatorium.childDiscount')} value={child} onChange={setChild} testID="accept-child" />
      <ErrorLine message={error} testID="accept-error" />
      <DuplicateSheet
        info={dup?.info ?? null}
        onClose={() => setDup(null)}
        onPick={(id) => { const b = dup?.body; setDup(null); if (b) void flight.run(() => send(resendBody(b, null, { type: 'pick', id }))); }}
        onNew={() => { const b = dup?.body; setDup(null); if (b) void flight.run(() => send(resendBody(b, null, { type: 'new' }))); }}
      />
      <Button testID="accept-save" label={t('sanatorium.accept')} full disabled={sp.speaking > 0} loading={accept.isPending || flight.pending} onPress={() => void flight.run(submit)} />
    </View>
  );
}

const styles = StyleSheet.create({ body: { gap: 4, paddingBottom: 8 } });
