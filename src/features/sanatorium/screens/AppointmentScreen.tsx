// One appointment: what was referred, and — for the doctor — the finish form (complaint,
// diagnosis, recommendation), referral and procedure. The appointment comes from the guest's
// card (there is no single-appointment endpoint), which also gives the medical history.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/store/authStore';
import { Badge, Button, Card, EmptyState, PageHeader, Screen, SectionHeader, Text } from '@/ui';
import { confirm } from '@/lib/confirm';
import { useFinishAppointment, useNurseNotified, usePatchAppointment } from '../api/mutations';
import { guestQuery } from '../api/queries';
import { carePathQuery, stayAppointmentsQuery } from '../simple/api';
import { Denied, PhoneLink, QueryBlock, useSanAccess } from '../components/common';
import { ProcedureSheet } from '../components/ProcedureSheet';
import { RescheduleSheet } from '../components/RescheduleSheet';
import { ReferSheet } from '../components/ReferSheet';
import { PhraseChips } from '../components/PhraseChips';
import { HistorySheet } from '../components/DeskParts';
import { GuestHistoryBlock } from '../components/HistoryParts';
import type { Appointment, GuestProfile } from '../types';
import { apptTone, canSanWrite, fmtDateTime, hasSanRole, sanErrorMessage } from '../utils/sanatorium';
import { apptDateTime } from '../utils/apptWhen';
import { FINISH_MAX, finishBody, finishError } from '../utils/staffParity';
import { useSingleFlight } from '../simple/useSingleFlight';

export default function AppointmentScreen() {
  const { t } = useTranslation();
  const allowed = useSanAccess('doctor', 'nurse', 'registrar');
  const params = useLocalSearchParams<{ id?: string; guestId?: string }>();
  const id = Number(params.id ?? 0);
  const guestId = Number(params.guestId ?? 0);
  const q = useQuery({ ...guestQuery(guestId), enabled: allowed && guestId > 0 });
  if (!allowed) return <Denied />;
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()} testID="sanatorium-appointment-screen">
      <PageHeader title={t('sanatorium.appointment')} />
      <QueryBlock query={q}>
        {(p: GuestProfile) => {
          const appt = p.appointments?.find((a) => a.id === id);
          if (!appt) return <EmptyState title={t('sanatorium.notFound')} />;
          return <Detail key={appt.id} appt={{ ...appt, guest: p.guest }} history={(p.appointments ?? []).filter((a) => a.id !== id && a.status === 'done')} />;
        }}
      </QueryBlock>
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
            <Text variant="label">{p.name}</Text>
            <Text variant="caption" tone="muted">{`${p.sessions_done}/${p.sessions_total} ${t('sanatorium.sessions')}`}</Text>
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
  const [complaint, setComplaint] = useState(appt.complaint ?? '');
  const [diagnosis, setDiagnosis] = useState(appt.diagnosis ?? '');
  const [recommendation, setRecommendation] = useState(appt.recommendation ?? '');
  const [error, setError] = useState<string | null>(null);
  const [refer, setRefer] = useState<Appointment | null>(null);
  const [proc, setProc] = useState<Appointment | null>(null);
  const [hist, setHist] = useState(false);

  const save = async () => {
    const bad = finishError({ complaint, diagnosis, recommendation });
    if (bad) return setError(t(bad === 'empty' ? 'sanStaff.desk.finishEmpty' : 'sanStaff.desk.tooLong', { max: FINISH_MAX }));
    try {
      await finish.mutateAsync({ id: appt.id, ...finishBody({ complaint, diagnosis, recommendation }) });
      setError(null);
      toast.success(t('sanatorium.appointmentFinished'));
      // Back to the desk: the visit moves to «Ko'rilganlar».
      if (router.canGoBack()) router.back();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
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
        {!!appt.referral_note && <Text variant="body" tone="muted" testID="appt-note">{appt.referral_note}</Text>}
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
            <FormInput label={t('sanatorium.complaint')} value={complaint} onChangeText={setComplaint} multiline maxLength={FINISH_MAX} testID="appt-complaint" />
            <PhraseChips field="complaint" value={complaint} onChange={setComplaint} max={FINISH_MAX} testID="appt-complaint-phrases" />
            <FormInput label={t('sanatorium.diagnosis')} value={diagnosis} onChangeText={setDiagnosis} multiline maxLength={FINISH_MAX} testID="appt-diagnosis" />
            <PhraseChips field="diagnosis" value={diagnosis} onChange={setDiagnosis} max={FINISH_MAX} testID="appt-diagnosis-phrases" />
            <FormInput label={t('sanatorium.recommendation')} value={recommendation} onChangeText={setRecommendation} multiline maxLength={FINISH_MAX} testID="appt-recommendation" />
            <PhraseChips field="recommendation" value={recommendation} onChange={setRecommendation} max={FINISH_MAX} testID="appt-recommendation-phrases" />
            {!!error && <Text variant="label" tone="danger" testID="appt-error">{error}</Text>}
          </Card>
          <VisitBlocks appt={appt} onRefer={() => setRefer(appt)} onProcedure={() => setProc(appt)} />
          <Button testID="appt-history" label={t('sanCare.visit.history')} variant="ghost" onPress={() => setHist(true)} />
          <Button testID="appt-finish" label={appt.status === 'done' ? t('sanCare.visit.saveFinished') : t('sanCare.visit.finish')} size="lg" full loading={finish.isPending || flight.pending} onPress={() => void flight.run(save)} />
        </>
      )}
      {!isDoctor && appt.status === 'done' && (
        <Card title={t('sanatorium.conclusion')}>
          {!!appt.diagnosis && <Text variant="body">{appt.diagnosis}</Text>}
          {!!appt.recommendation && <Text variant="body" tone="muted">{appt.recommendation}</Text>}
        </Card>
      )}

      {isDoctor && history.length > 0 && (
        <>
          <SectionHeader title={t('sanatorium.history')} />
          <Card>
            {history.map((h) => (
              <View key={h.id} style={styles.hist}>
                <Text variant="label" tone="brand">{apptDateTime(h, t)}{h.specialty ? ` · ${h.specialty}` : ''}</Text>
                {!!h.complaint && <Text variant="body">{t('sanatorium.complaint')}: {h.complaint}</Text>}
                {!!h.diagnosis && <Text variant="body">{t('sanatorium.diagnosis')}: {h.diagnosis}</Text>}
                {!!h.recommendation && <Text variant="body" tone="muted">{t('sanatorium.recommendation')}: {h.recommendation}</Text>}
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
