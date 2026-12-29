// Sheets of the stay detail: edit, payment, cancel.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { MicInput, useSpeech } from '@/features/sanatorium/spoken/MicField';
import { toast } from '@/lib/toast';
import { Button, Sheet, Text } from '@/ui';
import { useCancelStay, useUpdatePayment, useUpdateStay } from '../api/mutations';
import { applyDietToStays } from '../api/sections2';
import { PAYMENT_STATUSES, type PaymentStatus, type StayFull } from '../types';
import { Note } from '../simple/components/parts';
import { useSingleFlight } from '../simple/useSingleFlight';
import { refundOf } from '../simple/utils';
import { toastWarnings } from '../simple/warnings';
import { fmtMoney, sanErrorMessage, roomLabel } from '../utils/sanatorium';
import { parseDiscountInput, pctText, startMoveRange } from '../utils/stayDiscount';
import { BookingFields, newBookingDraft, type BookingDraft } from './BookingFields';
import { chosenTreatment, treatmentOf } from '../utils/treatmentPrice';
import { ChoiceField, ErrorLine, optNull, SwitchRow } from './forms';

export type StaySheetKind = 'edit' | 'payment' | 'cancel';

export function StaySheets({ stay, kind, onClose }: { stay: StayFull; kind: StaySheetKind | null; onClose: () => void }) {
  const { t } = useTranslation();
  const title = kind === 'edit' ? t('sanatorium.editStay') : kind === 'payment' ? t('sanatorium.payment') : t('sanatorium.cancelStay');
  return (
    <Sheet visible={!!kind} onClose={onClose} title={title} scroll>
      {kind === 'edit' && <EditForm key="e" stay={stay} onClose={onClose} />}
      {kind === 'payment' && <PaymentForm key="p" stay={stay} onClose={onClose} />}
      {kind === 'cancel' && <CancelForm key="c" stay={stay} onClose={onClose} />}
    </Sheet>
  );
}

function EditForm({ stay, onClose }: { stay: StayFull; onClose: () => void }) {
  const { t } = useTranslation();
  const sp = useSpeech(stay.id);
  const save = useUpdateStay();
  const [draft, setDraft] = useState<BookingDraft>(() =>
    newBookingDraft({
      type: stay.guest_type,
      from: stay.planned_from,
      to: stay.planned_to,
      roomId: stay.room?.id ?? null,
      meals: stay.with_meals,
      diet: stay.diet_note ?? '',
      doctorId: stay.doctor?.id ?? null,
      nurseId: stay.nurse?.id ?? null,
      contract: stay.contract_note ?? '',
      note: stay.note ?? '',
      packageId: stay.package_id ?? null,
      organizationId: stay.organization_id ?? null,
      dietId: stay.diet_id ?? null,
      // The type's own default follows a type change; a registrar's earlier choice stays.
      treatment: chosenTreatment(stay.with_treatment, stay.guest_type),
    }),
  );
  const [child, setChild] = useState(!!stay.child_discount);
  const [noBed, setNoBed] = useState(stay.needs_bed === false);
  // Manual discount: only a newer server sends the fields; percent 0 removes it.
  const hasDiscount = stay.manual_discount_percent !== undefined;
  const [manual, setManual] = useState(pctText(stay.manual_discount_percent));
  const [reason, setReason] = useState(stay.discount_reason ?? '');
  // A checked-in stay's start may only move forward, up to the check-in day; its room stays.
  const fromRange = stay.status === 'checked_in'
    ? startMoveRange(stay.planned_from, stay.checked_in_at) ?? { min: stay.planned_from, max: stay.planned_from }
    : null;
  const [error, setError] = useState<string | null>(null);
  const flight = useSingleFlight();
  const submit = () => flight.run(async () => {
    if (!dayjs(draft.to).isAfter(dayjs(draft.from))) return setError(t('sanatorium.errors.invalid_period'));
    const disc = hasDiscount ? parseDiscountInput(manual, reason) : null;
    if (disc?.error === 'percentRange') return setError(t('sanatorium.percentRange'));
    if (disc?.error === 'reasonRequired') return setError(t('sanatorium.errors.discount_reason_required'));
    try {
      // Only what differs is sent: an untouched field is never re-validated (or repriced) by the server.
      const body: Record<string, unknown> = {};
      const put = (key: string, now: unknown, was: unknown) => {
        if (now !== was) body[key] = now;
      };
      put('guest_type', draft.type, stay.guest_type);
      // With a new type the server takes that type's default unless the flag is sent: send it whenever it may differ.
      const treatment = treatmentOf(draft.treatment, draft.type);
      if (stay.with_treatment !== undefined && (treatment !== stay.with_treatment || draft.type !== stay.guest_type)) body.with_treatment = treatment;
      put('room_id', draft.roomId, stay.room?.id ?? null);
      put('planned_from', draft.from, stay.planned_from);
      put('planned_to', draft.to, stay.planned_to);
      put('with_meals', draft.meals, stay.with_meals);
      put('diet_note', draft.meals ? optNull(draft.diet) : null, stay.diet_note ?? null);
      put('child_discount', child, !!stay.child_discount);
      put('needs_bed', !noBed, stay.needs_bed !== false);
      if (disc && Number(disc.percent) !== Number(stay.manual_discount_percent ?? 0)) body.manual_discount_percent = disc.percent;
      if (disc && disc.reason !== (stay.discount_reason ?? '')) body.discount_reason = disc.reason;
      put('doctor_staff_id', draft.doctorId, stay.doctor?.id ?? null);
      put('nurse_staff_id', draft.nurseId, stay.nurse?.id ?? null);
      put('contract_note', draft.type === 'contract' ? optNull(draft.contract) : null, stay.contract_note ?? null);
      put('note', optNull(draft.note), stay.note ?? null);
      put('package_id', draft.packageId, stay.package_id ?? null);
      put('organization_id', draft.organizationId, stay.organization_id ?? null);
      if (Object.keys(body).length) await save.mutateAsync({ id: stay.id, body });
      if (draft.dietId !== (stay.diet_id ?? null) && (await applyDietToStays([stay.id], draft.dietId))) toast.error(t('sanatorium.s2.dietNotSaved'));
      toast.success(t('sanatorium.saved'));
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  });

  return (
    <View style={styles.form} testID="stay-edit-sheet">
      <BookingFields
        speech={sp}
        draft={draft}
        onChange={(p) => setDraft((d) => ({ ...d, ...p }))}
        fromRange={fromRange}
        saved={stay}
        keepRoom={stay.room ? { id: stay.room.id, label: roomLabel(stay.room) } : null}
      />
      <SwitchRow label={t('sanatorium.childDiscount')} value={child} onChange={setChild} testID="stay-child" />
      <SwitchRow label={t('sanatorium.noBed')} value={noBed} onChange={setNoBed} testID="stay-no-bed" />
      {hasDiscount && (
        <>
          <FormInput label={t('sanatorium.money.manualDiscount')} value={manual} onChangeText={(v) => { setManual(v); setError(null); }} keyboardType="decimal-pad" testID="stay-discount" />
          <MicInput speech={sp} field="discount" label={t('sanatorium.money.discountReason')} value={reason} onChangeText={(v) => { setReason(v.slice(0, 255)); setError(null); }} maxLength={255} testID="stay-discount-reason" />
        </>
      )}
      <ErrorLine message={error} testID="stay-edit-error" />
      <Button testID="stay-edit-save" label={t('common.save')} full disabled={sp.speaking > 0} loading={save.isPending} onPress={() => void submit()} />
    </View>
  );
}

function PaymentForm({ stay, onClose }: { stay: StayFull; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useUpdatePayment();
  const [paid, setPaid] = useState(stay.paid_amount ? String(Number(stay.paid_amount)) : '0');
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const flight = useSingleFlight();
  const submit = () => flight.run(async () => {
    const n = Number(paid.replace(',', '.'));
    if (!Number.isFinite(n) || n < 0) return setError(t('sanatorium.priceInvalid'));
    try {
      await save.mutateAsync({ id: stay.id, body: { paid_amount: n.toFixed(2), ...(status ? { payment_status: status } : {}) } });
      toast.success(t('sanatorium.saved'));
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  });

  return (
    <View style={styles.form} testID="payment-sheet">
      <Text variant="body">{t('sanatorium.total')}: {fmtMoney(stay.total_amount)} · {t('sanatorium.debt')}: {fmtMoney(stay.debt)}</Text>
      <FormInput label={t('sanatorium.paidAmount')} value={paid} onChangeText={setPaid} keyboardType="decimal-pad" testID="pay-amount" />
      <ChoiceField
        label={t('sanatorium.paymentStatus')}
        value={status}
        noneLabel={t('sanatorium.paymentAuto')}
        options={PAYMENT_STATUSES.map((p) => ({ value: p, label: t(`sanatorium.pay.${p}`) }))}
        onChange={setStatus}
      />
      <ErrorLine message={error} />
      <Button testID="pay-save" label={t('common.save')} full loading={save.isPending} onPress={() => void submit()} />
    </View>
  );
}

function CancelForm({ stay, onClose }: { stay: StayFull; onClose: () => void }) {
  const { t } = useTranslation();
  const sp = useSpeech(stay.id);
  const cancel = useCancelStay();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [refund, setRefund] = useState(0);
  const flight = useSingleFlight();
  if (refund > 0) {
    return (
      <View style={styles.form} testID="refund-sheet">
        <Text variant="body" weight="600">{stay.guest?.full_name}</Text>
        <Note tone="warning" testID="refund-text">{t('sanFlow.warn.prepaid', { sum: fmtMoney(refund) })}</Note>
        <Button testID="refund-ok" label={t('sanFlow.act.refundOk')} full onPress={onClose} />
      </View>
    );
  }
  const submit = () => flight.run(async () => {
    if (reason.trim().length < 3) return setError(t('sanatorium.reasonShort'));
    try {
      const res = await cancel.mutateAsync({ id: stay.id, reason: reason.trim() });
      toast.success(t('sanatorium.stayCancelled'));
      toastWarnings(res, ['prepaid', 'refund']);
      const back = refundOf(res);
      // Money was taken for this booking: the sheet stays until it is read.
      if (back > 0) setRefund(back);
      else onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  });

  return (
    <View style={styles.form} testID="cancel-sheet">
      <Text variant="body" weight="600">{stay.guest?.full_name}</Text>
      <MicInput speech={sp} field="reason" label={t('sanatorium.reason')} value={reason} onChangeText={(v) => { setReason(v); setError(null); }} multiline required maxLength={1000} testID="cancel-reason" />
      <ErrorLine message={error} />
      <Button testID="cancel-save" label={t('sanatorium.cancelStay')} variant="danger" full disabled={sp.speaking > 0} loading={cancel.isPending} onPress={() => void submit()} />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: 4, paddingBottom: 8 } });
