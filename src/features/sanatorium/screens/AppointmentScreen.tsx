// One appointment: what was referred, and — for the doctor — the finish form (complaint,
// diagnosis, recommendation), referral and procedure. The appointment comes from the guest's
// card (there is no single-appointment endpoint), which also gives the medical history.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { DictatedInput } from '@/features/medicalExam/dictation/DictatedInput';
import { toast } from '@/lib/toast';
import { isTemporary } from '@/lib/unsent';
import { useAuthStore } from '@/store/authStore';
import { Badge, Button, Card, EmptyState, PageHeader, Screen, SectionHeader, Text } from '@/ui';
import { confirm } from '@/lib/confirm';
import { useFinishAppointment, useNurseNotified, usePatchAppointment } from '../api/mutations';
import { guestQuery, sanKeys } from '../api/queries';
import { carePathQuery, stayAppointmentsQuery } from '../simple/api';
import { Denied, PhoneLink, QueryBlock, useSanAccess } from '../components/common';
import { ProcedureSheet } from '../components/ProcedureSheet';
import { RescheduleSheet } from '../components/RescheduleSheet';
import { ReferSheet } from '../components/ReferSheet';
import { PhraseChips } from '../components/PhraseChips';
import type { VisitText } from '../components/VisitOutbox';
import { MoreText } from '../components/MoreText';
import { RestoredNote } from '../components/RestoredNote';
import { HistorySheet } from '../components/DeskParts';
import { GuestHistoryBlock } from '../components/HistoryParts';
import type { Appointment, GuestProfile } from '../types';
import { apptTone, canSanWrite, fmtDateTime, hasSanRole, sanErrorMessage } from '../utils/sanatorium';
import { apptDateTime } from '../utils/apptWhen';
import { procLine } from '../utils/procWhen';
import { useVisitDraft } from '../utils/visitDrafts';
import { FINISH_MAX, finishBody, finishError } from '../utils/staffParity';
import { useSingleFlight } from '../simple/useSingleFlight';

export default function AppointmentScreen() {
  const { t } = useTranslation();
  const allowed = useSanAccess('doctor', 'nurse', 'registrar');
  const params = useLocalSearchParams<{ id?: string; guestId?: string }>();
  const id = Number(params.id ?? 0);
  const guestId = Number(params.guestId ?? 0);
  const q = useQuery({ ...guestQuery(guestId), enabled: allowed && guestId > 0 });
  // The visit itself is in the desk's list, so it opens at once and without a connection; the guest's card only adds to it.
  const qc = useQueryClient();
  const [listed] = useState(() =>
    qc.getQueriesData<Appointment[]>({ queryKey: [...sanKeys.all, 'appointments'] }).flatMap(([, rows]) => (Array.isArray(rows) ? rows : [])).find((a) => a.id === id));
  if (!allowed) return <Denied />;
  const p: Pick<GuestProfile, 'appointments'> | null = q.data ?? (listed ? { appointments: [listed] } : null);
  const appt = p?.appointments?.find((a) => a.id === id);
  return (
    <Screen persistTaps refreshing={q.isRefetching} onRefresh={() => void q.refetch()} testID="sanatorium-appointment-screen">
      <PageHeader title={t('sanatorium.appointment')} />
      {/* One place in the tree for both sources: the form must survive the card arriving later. */}
      {p && appt ? (
        <Detail key={appt.id} appt={{ ...appt, guest: q.data?.guest ?? appt.guest }} history={(p.appointments ?? []).filter((a) => a.id !== id && a.status === 'done')} />
      ) : (
        <QueryBlock query={q}>{() => <EmptyState title={t('sanatorium.notFound')} />}</QueryBlock>
      )}
    </Screen>
  );
}

/** Referrals given from this visit and treatments prescribed in it, each with its own button. */
export function VisitBlocks({ appt, onRefer, onProcedure }: { appt: Appointment; onRefer: () => void; onProcedure: () => void }) {
  const { t } = useTranslation();
  // The care path shows every visit with its note; the plain list hides the note of other doctors' visits, so it is only
  // the fallback for a server without the route.
  const care = useQuery(carePathQuery(appt.stay_id));
  const path = care.data?.state === 'ok' ? care.data.path : null;
  const fallback = care.isSuccess && !path;
  const stayAppts = useQuery({ ...stayAppointmentsQuery(appt.stay_id), enabled: fallback });
  const profile = useQuery({ ...guestQuery(appt.guest_id), enabled: fallback });
  const referrals = (path ? path.appointments : stayAppts.data ?? []).filter((a) => a.referred_by?.appointment_id === appt.id);
  const procs = (path ? path.procedures : profile.data?.procedures ?? []).filter((p) => p.appointment_id === appt.id);
  return (
    <>
      <SectionHeader title={t('sanCare.visit.referrals')} />
      <Card testID="visit-referrals">
        {referrals.length === 0 && <Text variant="caption" tone="muted">{t('sanCare.visit.noReferrals')}</Text>}
        {referrals.map((r) => (
          <View key={r.id} style={styles.hist} testID={`visit-ref-${r.id}`}>
            <Text variant="label" tone="brand">{[r.doctor?.full_name ?? r.specialty, apptDateTime(r, t)].filter(Boolean).join(' · ')}</Text>
            <Badge label={t(`sanatorium.apptStatus.${r.status}`)} tone={apptTone(r.status)} />
          </View>
        ))}
        <Button testID="appt-refer" label={t('sanCare.visit.doReferral')} variant="soft" icon="arrowUp" onPress={onRefer} />
      </Card>
      <SectionHeader title={t('sanCare.visit.treatments')} />
      <Card testID="visit-procedures">
        {procs.length === 0 && <Text variant="caption" tone="muted">{t('sanCare.visit.noTreatments')}</Text>}
        {procs.map((p) => (
          <View key={p.id} style={styles.hist} testID={`visit-proc-${p.id}`}>
            <MoreText text={p.name} variant="label" />
            <Text variant="caption" tone="muted">{[`${p.sessions_done}/${p.sessions_total} ${t('sanatorium.sessions')}`, procLine(p, t)].filter(Boolean).join(' · ')}</Text>
            {!!p.notes && <MoreText text={p.notes} variant="caption" tone="subtle" testID={`visit-proc-note-${p.id}`} />}
          </View>
        ))}
        <Button testID="appt-procedure" label={t('sanCare.visit.addTreatment')} variant="soft" icon="plus" onPress={onProcedure} />
      </Card>
    </>
  );
}

function Detail({ appt, history }: { appt: Appointment; history: Appointment[] }) {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const isDoctor = hasSanRole(user, 'doctor');
  const isNurse = hasSanRole(user, 'nurse');
  const finish = useFinishAppointment();
  const notified = useNurseNotified();
  const patch = usePatchAppointment();
  const flight = useSingleFlight();
  // Write only: the view-only chairman never reschedules / cancels.
  const registrar = canSanWrite(user, 'registrar');
  const [resched, setResched] = useState<Appointment | null>(null);
  const [first] = useState<VisitText>({ complaint: appt.complaint ?? '', diagnosis: appt.diagnosis ?? '', recommendation: appt.recommendation ?? '' });
  const [form, setForm] = useState(first);
  const set = (patch: Partial<VisitText>) => setForm((f) => ({ ...f, ...patch }));
  const key = `sanatorium|visit:${appt.id}` as const;
  // What is written stays on the device until the server has it: leaving the screen makes it a draft.
  const kept = useVisitDraft({ appt, enabled: isDoctor && appt.status !== 'cancelled', value: form, initial: first, setValue: setForm });
  /** Recordings whose text has not arrived yet: finishing now would lose it. */
  const [speaking, setSpeaking] = useState(0);
  const onBusy = (delta: 1 | -1) => setSpeaking((n) => n + delta);
  const [error, setError] = useState<string | null>(null);
  const [refer, setRefer] = useState<Appointment | null>(null);
  const [proc, setProc] = useState<Appointment | null>(null);
  const [hist, setHist] = useState(false);

  const save = async () => {
    const bad = finishError(form);
    if (bad) return setError(t(bad === 'empty' ? 'sanStaff.desk.finishEmpty' : 'sanStaff.desk.tooLong', { max: FINISH_MAX }));
    try {
      await finish.mutateAsync({ id: appt.id, ...finishBody(form) });
      await kept.finish();
      setError(null);
      toast.success(t('sanatorium.appointmentFinished'));
      // Back to the desk: the visit moves to «Ko'rilganlar».
      if (router.canGoBack()) router.back();
    } catch (e) {
      if (!isTemporary(e)) return setError(sanErrorMessage(e, t('errors.generic')));
      await kept.submit();
      toast.info(t('sanDay.offline.kept'));
      if (router.canGoBack()) router.back();
    }
  };
  const clear = async () => {
    const ok = await confirm({ title: t('sanVisit.draft.removeTitle'), message: t('sanVisit.draft.removeText'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true });
    if (ok) await kept.remove();
  };
  const open = appt.status !== 'cancelled';
  // Reschedule / cancel / missed are allowed only while the appointment is still scheduled.
  const manage = (isDoctor || registrar) && appt.status === 'scheduled';
  const setStatus = async (status: 'cancelled' | 'missed') => {
    const ok = await confirm({
      title: t(status === 'cancelled' ? 'sanatorium.cancelAppointment' : 'sanatorium.markMissed'),
      message: appt.guest?.full_name,
      confirmLabel: t('sanatorium.confirm'),
      cancelLabel: t('common.cancel'),
      destructive: status === 'cancelled',
    });
    if (!ok) return;
    patch.mutate({ id: appt.id, body: { status } }, { onError: (e) => toast.error(sanErrorMessage(e, t('errors.generic'))) });
  };

  return (
    <View style={styles.stack}>
      <Card>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text variant="title" onPress={() => router.push({ pathname: '/sanatorium-guest', params: { id: String(appt.guest_id) } })}>
              {appt.guest?.full_name}
            </Text>
            <PhoneLink phone={appt.guest?.phone} />
          </View>
          <Badge label={t(`sanatorium.apptStatus.${appt.status}`)} tone={apptTone(appt.status)} />
        </View>
        <Text variant="body">{apptDateTime(appt, t)} · {appt.duration_min} {t('sanatorium.min')}</Text>
        {!!appt.specialty && <Text variant="caption" tone="muted">{appt.specialty}</Text>}
        {!!appt.referred_by && <Text variant="label" tone="brand" testID="appt-sender">{t('sanCare.desk.sentBy', { name: [appt.referred_by.doctor, appt.referred_by.specialty].filter(Boolean).join(' · ') })}</Text>}
        {!!appt.referral_note && <MoreText text={appt.referral_note} lines={3} variant="body" tone="muted" testID="appt-note" />}
        {isNurse && !isDoctor && open && !appt.nurse_notified_at && (
          <Button
            testID="appt-notified"
            label={t('sanatorium.notified')}
            icon="check"
            size="sm"
            loading={notified.isPending || flight.pending}
            onPress={() => void flight.run(() => notified.mutateAsync(appt.id).catch((e) => toast.error(sanErrorMessage(e, t('errors.generic')))))}
          />
        )}
        {!!appt.nurse_notified_at && <Badge label={`${t('sanatorium.notifiedAt')} ${fmtDateTime(appt.nurse_notified_at)}`} tone="success" />}
      </Card>

      {manage && (
        <View style={styles.actions}>
          <Button testID="appt-resched" label={t('sanatorium.reschedule')} variant="soft" size="sm" onPress={() => setResched(appt)} />
          <Button testID="appt-missed" label={t('sanatorium.markMissed')} variant="soft" size="sm" loading={patch.isPending} onPress={() => void setStatus('missed')} />
          <Button testID="appt-cancel" label={t('sanatorium.cancelAppointment')} variant="dangerGhost" size="sm" onPress={() => void setStatus('cancelled')} />
        </View>
      )}
      {isDoctor && open && (
        <>
          <GuestHistoryBlock guestId={appt.guest_id} stayId={appt.stay_id} visitId={appt.id} canEdit onAll={() => setHist(true)} />
          <SectionHeader title={t('sanatorium.conclusion')} />
          <Card>
            {kept.restored && (
              <RestoredNote
                text={t(kept.ready ? 'sanDay.offline.kept' : 'sanVisit.draft.restored')}
                action={kept.ready ? undefined : t('sanVisit.draft.remove')}
                onClear={() => void clear()}
                testID="appt-restored"
              />
            )}
            <DictatedInput clip={`${key}|complaint`} limit={FINISH_MAX} onBusy={onBusy} label={t('sanatorium.complaint')} value={form.complaint} onChangeText={(v) => set({ complaint: v })} multiline maxLength={FINISH_MAX} testID="appt-complaint" />
            <PhraseChips field="complaint" value={form.complaint} onChange={(v) => set({ complaint: v })} max={FINISH_MAX} testID="appt-complaint-phrases" />
            <DictatedInput clip={`${key}|diagnosis`} limit={FINISH_MAX} onBusy={onBusy} label={t('sanatorium.diagnosis')} value={form.diagnosis} onChangeText={(v) => set({ diagnosis: v })} multiline maxLength={FINISH_MAX} testID="appt-diagnosis" />
            <PhraseChips field="diagnosis" value={form.diagnosis} onChange={(v) => set({ diagnosis: v })} max={FINISH_MAX} testID="appt-diagnosis-phrases" />
            <DictatedInput clip={`${key}|recommendation`} limit={FINISH_MAX} onBusy={onBusy} label={t('sanatorium.recommendation')} value={form.recommendation} onChangeText={(v) => set({ recommendation: v })} multiline maxLength={FINISH_MAX} testID="appt-recommendation" />
            <PhraseChips field="recommendation" value={form.recommendation} onChange={(v) => set({ recommendation: v })} max={FINISH_MAX} testID="appt-recommendation-phrases" />
            {!!error && <Text variant="label" tone="danger" testID="appt-error">{error}</Text>}
          </Card>
          {speaking > 0 && <Text variant="label" tone="muted" testID="appt-wait-speech">{t('medicalExam.dictation.waitText')}</Text>}
          <VisitBlocks appt={appt} onRefer={() => setRefer(appt)} onProcedure={() => setProc(appt)} />
          <Button testID="appt-history" label={t('sanCare.visit.history')} variant="ghost" onPress={() => setHist(true)} />
          <Button testID="appt-finish" label={appt.status === 'done' ? t('sanCare.visit.saveFinished') : t('sanCare.visit.finish')} size="lg" full disabled={speaking > 0} loading={finish.isPending || flight.pending} onPress={() => void flight.run(save)} />
        </>
      )}
      {!isDoctor && appt.status === 'done' && (
        <Card title={t('sanatorium.conclusion')}>
          {!!appt.diagnosis && <MoreText text={appt.diagnosis} lines={3} variant="body" />}
          {!!appt.recommendation && <MoreText text={appt.recommendation} lines={3} variant="body" tone="muted" />}
        </Card>
      )}

      {isDoctor && history.length > 0 && (
        <>
          <SectionHeader title={t('sanatorium.history')} />
          <Card>
            {history.map((h) => (
              <View key={h.id} style={styles.hist}>
                <Text variant="label" tone="brand">{apptDateTime(h, t)}{h.specialty ? ` · ${h.specialty}` : ''}</Text>
                {!!h.complaint && <MoreText label={t('sanatorium.complaint')} text={h.complaint} variant="body" />}
                {!!h.diagnosis && <MoreText label={t('sanatorium.diagnosis')} text={h.diagnosis} variant="body" />}
                {!!h.recommendation && <MoreText label={t('sanatorium.recommendation')} text={h.recommendation} variant="body" tone="muted" />}
              </View>
            ))}
          </Card>
        </>
      )}
      <RescheduleSheet appt={resched} onClose={() => setResched(null)} />
      <ReferSheet appt={refer} onClose={() => setRefer(null)} />
      <ProcedureSheet appt={proc} onClose={() => setProc(null)} />
      <HistorySheet guest={hist ? { id: appt.guest_id, name: appt.guest?.full_name ?? `#${appt.guest_id}` } : null} onClose={() => setHist(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 4 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  hist: { paddingVertical: 8, gap: 2 },
});
