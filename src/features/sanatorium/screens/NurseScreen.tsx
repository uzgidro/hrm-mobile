// Nurse's desk: the day's appointments of her guests (call, «notified») and active procedures
// where she ticks off a session.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from '@/lib/toast';
import { Badge, Button, Card, EmptyState, IconButton, PageHeader, ProgressBar, Screen, Segmented, Text } from '@/ui';
import { useNurseNotified } from '../api/mutations';
import { useTickAsk } from '../components/useTickAsk';
import { appointmentsQuery, proceduresQuery, sanKeys } from '../api/queries';
import { DayBar, Denied, PhoneLink, QueryBlock, useSanAccess } from '../components/common';
import { CarePathButton } from '../components/CarePathButton';
import { MoreText } from '../components/MoreText';
import { VisitTimes } from '../components/VisitTimes';
import { procLine } from '../utils/procWhen';
import { ScheduleBoard, ScheduleProcedureSheet } from '../components/sections2/Schedule';
import { useSanFeatures } from '../utils/features';
import type { Appointment, Procedure } from '../types';
import { apptTone, fmtDate, fmtDateTime, sanErrorMessage, todayIso } from '../utils/sanatorium';
import { apptTime, sortVisits } from '../utils/apptWhen';
import { useSingleFlight } from '../simple/useSingleFlight';
import { aheadLine } from '../utils/queueCall';

export default function NurseScreen() {
  const { t } = useTranslation();
  const allowed = useSanAccess('nurse');
  const [seg, setSeg] = useState<'appointments' | 'procedures' | 'schedule'>('appointments');
  const features = useSanFeatures();
  const scheduleOn = features.on('procedure_schedule');
  const [day, setDay] = useState(todayIso());
  const appts = useQuery(appointmentsQuery(day, false, allowed && seg === 'appointments'));
  // `mine`: only the procedures of this nurse's own guests.
  const procs = useQuery(proceduresQuery(allowed && seg === 'procedures', true));
  if (!allowed) return <Denied />;
  const cur = seg === 'procedures' ? procs : appts;
  return (
    <Screen refreshing={cur.isRefetching} onRefresh={() => void cur.refetch()} testID="sanatorium-nurse-screen">
      <PageHeader title={t('sanatorium.nav.nurse')} right={<IconButton icon="qr" tone="soft" accessibilityLabel={t('sanDay.card.title')} onPress={() => router.push('/sanatorium-card-scan')} testID="nurse-card-scan-link" />} />
      <Segmented
        testID="nurse-seg"
        value={seg}
        onChange={setSeg}
        options={[
          { value: 'appointments', label: t('sanatorium.appointments') },
          { value: 'procedures', label: t('sanatorium.procedures') },
          ...(scheduleOn ? [{ value: 'schedule' as const, label: t('sanatorium.s2.board') }] : []),
        ]}
      />
      <View style={styles.body}>
        {seg === 'schedule' ? (
          <ScheduleBoard canAct />
        ) : seg === 'appointments' ? (
          <>
            <DayBar value={day} onChange={setDay} />
            <QueryBlock query={appts}>
              {(items) =>
                items.length === 0 ? (
                  <EmptyState title={t('sanatorium.noAppointments')} />
                ) : (
                  <View style={styles.stack}>{sortVisits(items).map((a) => <NurseAppt key={a.id} a={a} />)}</View>
                )
              }
            </QueryBlock>
          </>
        ) : (
          <QueryBlock query={procs}>
            {(items) =>
              items.length === 0 ? (
                <EmptyState title={t('sanatorium.noProcedures')} />
              ) : (
                <View style={styles.stack}>{items.map((p) => <ProcCard key={p.id} p={p} />)}</View>
              )
            }
          </QueryBlock>
        )}
      </View>
    </Screen>
  );
}

function NurseAppt({ a }: { a: Appointment }) {
  const { t } = useTranslation();
  const notified = useNurseNotified();
  const flight = useSingleFlight();
  const done = !!a.nurse_notified_at;
  const line = aheadLine(a);
  return (
    <Card testID={`nurse-appt-${a.id}`}>
      <View style={styles.head}>
        <Text variant="heading" tone="brand">{apptTime(a, t)}</Text>
        <Text
          variant="heading"
          style={styles.flex}
          numberOfLines={2}
          onPress={() => router.push({ pathname: '/sanatorium-guest', params: { id: String(a.guest_id) } })}
        >
          {a.guest?.full_name ?? `#${a.guest_id}`}
        </Text>
        <Badge label={t(`sanatorium.apptStatus.${a.status}`)} tone={apptTone(a.status)} />
      </View>
      <Text variant="caption" tone="muted">
        {[a.specialty, a.doctor?.full_name, a.room_number ? `${t('sanatorium.room')} ${a.room_number}` : null].filter(Boolean).join(' · ')}
      </Text>
      {!!line && (
        <Badge
          testID={`nurse-ahead-${a.id}`}
          tone={line.kind === 'called' ? 'warning' : 'info'}
          label={line.kind === 'called' ? (line.time ? t('sanDay.call.calledAt', { time: line.time }) : t('sanDay.call.called')) : line.kind === 'first' ? t('sanDay.call.first') : t('sanDay.call.ahead', { count: line.n })}
        />
      )}
      <VisitTimes a={a} />
      {!!a.referred_by && <Text variant="label" tone="brand" testID={`nurse-sender-${a.id}`}>{t('sanCare.desk.sentBy', { name: [a.referred_by.doctor, a.referred_by.specialty].filter(Boolean).join(' · ') })}</Text>}
      {!!a.referral_note && <MoreText text={a.referral_note} lines={3} variant="body" tone="muted" testID={`nurse-note-${a.id}`} />}
      <PhoneLink phone={a.guest?.phone} />
      <CarePathButton stayId={a.stay_id} testID={`nurse-care-${a.id}`} />
      <View style={styles.actions}>
        {done ? (
          <Badge label={`${t('sanatorium.notifiedAt')} ${fmtDateTime(a.nurse_notified_at)}`} tone="success" />
        ) : (
          a.status === 'scheduled' && (
            <Button
              testID="nurse-notified"
              label={t('sanatorium.notified')}
              icon="check"
              size="sm"
              loading={notified.isPending || flight.pending}
              onPress={() => void flight.run(() => notified.mutateAsync(a.id).catch((e) => toast.error(sanErrorMessage(e, t('errors.generic')))))}
            />
          )
        )}
      </View>
    </Card>
  );
}

function ProcCard({ p }: { p: Procedure }) {
  const { t } = useTranslation();
  const ticker = useTickAsk();
  const qc = useQueryClient();
  const flight = useSingleFlight();
  const scheduleOn = useSanFeatures().on('procedure_schedule');
  const [scheduling, setScheduling] = useState(false);
  const left = p.sessions_total - p.sessions_done;
  // «+1 seans» sends no counts: the server counts, closes the planned session and asks when today's is already done.
  const tick = () =>
    flight.run(async () => {
      const r = await ticker.run(p);
      if (r.state === 'ok') {
        toast.success(t('sanStaff.nurse.sessionDone'));
        void qc.invalidateQueries({ queryKey: sanKeys.all });
      } else if (r.state === 'error') toast.error(sanErrorMessage(r.error, t('errors.generic')));
    });
  return (
    <Card testID={`proc-${p.id}`}>
      <MoreText text={p.name} variant="heading" />
      <Text variant="body" onPress={() => router.push({ pathname: '/sanatorium-guest', params: { id: String(p.guest_id) } })}>
        {p.guest?.full_name ?? `#${p.guest_id}`}
      </Text>
      <PhoneLink phone={p.guest?.phone} />
      <Text variant="caption" tone="muted">
        {[procLine(p, t), p.start_date ? fmtDate(p.start_date) : null].filter(Boolean).join(' · ')}
      </Text>
      {!!p.notes && <MoreText text={p.notes} variant="body" tone="muted" testID={`nurse-proc-note-${p.id}`} />}
      <View style={styles.progress}>
        <ProgressBar value={p.sessions_total ? p.sessions_done / p.sessions_total : 0} />
        <Text variant="caption" tone="muted">{p.sessions_done}/{p.sessions_total} {t('sanatorium.sessions')}</Text>
      </View>
      {scheduleOn && left > 0 && <Button testID="proc-schedule" label={t('sanatorium.s2.schedule')} icon="calendar" size="sm" variant="soft" onPress={() => setScheduling(true)} />}
      {left > 0 && <Button testID="proc-tick" label={t('sanatorium.plusSession')} icon="plus" size="sm" loading={flight.pending} onPress={() => void tick()} />}
      <ScheduleProcedureSheet procedure={scheduling ? p : null} onClose={() => setScheduling(false)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { marginTop: 12 },
  stack: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 },
  actions: { marginTop: 8, flexDirection: 'row' },
  progress: { marginVertical: 8, gap: 4 },
});
