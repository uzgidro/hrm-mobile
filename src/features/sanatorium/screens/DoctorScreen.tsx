// Doctor's desk, one screen: a search / card scan line, a switch «Navbat | Ko'rilganlar | Mehmonlarim» and ONE
// primary button per guest that opens the visit window. For a doctor with no other role it is the module's home.
import React, { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useDictationEnabled } from '@/features/medicalExam/dictation/api';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/store/authStore';
import { Button, Chip, EmptyState, IconButton, PageHeader, Screen, SearchField, Text } from '@/ui';
import { appointmentsQuery } from '../api/queries';
import { useResolveGuestQr } from '../api/mutations';
import { useCallGuest, usePostponeGuest } from '../api/care2';
import { DayBar, Denied, QueryBlock, useSanAccess, useSanReadOnly } from '../components/common';
import { GuideEntry } from '../guide/GuideEntry';
import { StaffBotCard } from '../components/StaffBotCard';
import { HistorySheet, ResolvedGuestSheet } from '../components/DeskParts';
import { DoctorDayBlock } from '../components/DoctorDayBlock';
import { GuestRow, VisitRow, type CallControls } from '../components/DeskRows';
import { DraftsBlock } from '../components/DraftsBlock';
import { VISIT_DRAFT } from '../components/VisitOutbox';
import { useUnsent } from '@/lib/unsent';
import { useVisitDrafts } from '../api/drafts';
import { mergeDrafts, useSendDrafts } from '../utils/visitDrafts';
import { myGuestsQuery, useStartExam } from '../simple/api';
import { useSingleFlight } from '../simple/useSingleFlight';
import type { MyGuest } from '../simple/types';
import type { Appointment, QrResolveResult } from '../types';
import { splitDesk } from '../utils/doctorDesk';
import { useDeskCache } from '../utils/useDeskCache';
import { callToast, nextToCall } from '../utils/queueCall';
import { isMissingEndpoint } from '../simple/utils';
import { sanErrorMessage, todayIso } from '../utils/sanatorium';
import { isExternalDoctorUser } from '../utils/staffParity';

type Seg = 'queue' | 'seen' | 'mine';

export default function DoctorScreen() {
  const { t } = useTranslation();
  const allowed = useSanAccess('doctor');
  const user = useAuthStore((s) => s.user);
  const readOnly = useSanReadOnly();
  const [day, setDay] = useState(todayIso());
  const [seg, setSeg] = useState<Seg>('queue');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<{ id: number; name: string } | null>(null);
  const [resolved, setResolved] = useState<QrResolveResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // Today's queue changes under the doctor's hands (guests arrive, others call): read again about every 20 s while on screen.
  // Without a connection the last list stays, with a line about it instead of a toast every 20 seconds.
  const q = useQuery({ ...appointmentsQuery(day, true, allowed), refetchInterval: day === todayIso() ? 20_000 : false, meta: { skipErrorToast: true } });
  useDeskCache(todayIso(), day === todayIso() ? q.data : undefined, q.dataUpdatedAt);
  // Asked here, with the list: a visit opened after the connection is lost still has its microphones.
  useDictationEnabled('sanatorium');
  const mineQ = useQuery(myGuestsQuery(allowed));
  // Unfinished visits of any day: those on the server and those still on this device.
  const draftsQ = useVisitDrafts(allowed && !readOnly);
  const localDrafts = useUnsent('draft', VISIT_DRAFT);
  useSendDrafts(allowed && !readOnly);
  const resolve = useResolveGuestQr();
  const start = useStartExam();
  const flight = useSingleFlight();
  const ringer = useCallGuest();
  const postponer = usePostponeGuest();
  // An older server has no call routes: the controls disappear after the first 404/405 (quietly, no error).
  const [callOff, setCallOff] = useState(false);
  if (!allowed) return <Denied />;

  const today = day === todayIso();
  const lists = splitDesk(q.data ?? [], mineQ.data, text, today);
  const drafts = readOnly ? [] : mergeDrafts(draftsQ.data, localDrafts, q.data);
  const hasDraft = (id: number) => drafts.some((x) => x.id === id);
  const external = isExternalDoctorUser(user);

  const openVisit = (a: Pick<Appointment, 'id' | 'guest_id'>) => router.push({ pathname: '/sanatorium-appointment', params: { id: String(a.id), guestId: String(a.guest_id) } });
  const openGuest = (g: MyGuest) => router.push({ pathname: '/sanatorium-guest', params: { id: String(g.guest.id) } });
  const begin = (g: MyGuest) =>
    flight.run(async () => {
      setBusy(`g${g.stay_id}`);
      try {
        const a = await start.mutateAsync(g.stay_id);
        // `existing`: the visit that was already open is shown, not a new one.
        if (a.existing) toast.info(t('sanStaff.my.existing'));
        router.push({ pathname: '/sanatorium-appointment', params: { id: String(a.id), guestId: String(g.guest.id) } });
      } catch (e) {
        toast.error(sanErrorMessage(e, t('errors.generic')));
      } finally {
        setBusy(null);
      }
    });
  const guarded = (id: number, fn: () => Promise<void>) =>
    flight.run(async () => {
      setBusy(`c${id}`);
      try {
        await fn();
      } catch (e) {
        if (isMissingEndpoint(e)) setCallOff(true);
        else {
          toast.error(sanErrorMessage(e, t('errors.generic')));
          // A refused call / postpone means the screen is stale: read the day again at once.
          const code = (e as { response?: { status?: number } } | undefined)?.response?.status;
          if (code === 409 || code === 404) void q.refetch();
        }
      } finally {
        setBusy(null);
      }
    });
  const ring = (a: Appointment) =>
    guarded(a.id, async () => {
      const r = await ringer.mutateAsync(a.id);
      toast.info(t(`sanDay.call.toast.${callToast(r)}`));
    });
  const sendBack = (a: Appointment) =>
    guarded(a.id, async () => {
      await postponer.mutateAsync(a.id);
      toast.info(t('sanDay.call.postponed'));
    });
  const callControls = (a: Appointment): CallControls | undefined =>
    callOff || readOnly ? undefined : { busy: busy === `c${a.id}`, onCall: () => void ring(a), onPostpone: () => void sendBack(a) };
  const next = today && !callOff && !readOnly ? nextToCall(lists.queue) : null;
  const find = async () => {
    try {
      const r = await resolve.mutateAsync(text);
      setText('');
      setError(null);
      setResolved(r);
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };
  const codeLike = text.trim().length >= 6;

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => { void q.refetch(); void mineQ.refetch(); void draftsQ.refetch(); }} testID="sanatorium-doctor-screen">
      <PageHeader title={t('sanCare.desk.title')} right={(
        <View style={styles.bar}>
          <IconButton icon="checklist" tone="soft" accessibilityLabel={t('sanDay.my.title')} onPress={() => router.push('/sanatorium-my-lists')} testID="doctor-my-lists-link" />
          {!external && <IconButton icon="users" tone="soft" accessibilityLabel={t('sanCare.desk.guests')} onPress={() => router.push('/sanatorium-guests')} testID="doctor-guests-link" />}
        </View>
      )} />
      <View style={styles.stack}>
        <View style={styles.searchRow}>
          <View style={styles.flex}>
            <SearchField value={text} onChangeText={(v) => { setText(v); setError(null); }} placeholder={t('sanCare.desk.search')} testID="doctor-search" />
          </View>
          {Platform.OS !== 'web' && <IconButton icon="camera" tone="soft" accessibilityLabel={t('sanatorium.scanQr')} onPress={() => router.push('/sanatorium-scan')} testID="doctor-scan" />}
        </View>
        {codeLike && <Button testID="doctor-find" label={t('sanCare.desk.scanLine')} variant="soft" full loading={resolve.isPending} onPress={() => void find()} />}
        {!!error && <Text variant="label" tone="danger" testID="doctor-code-error">{error}</Text>}
        {/* Wrapping chips instead of a scrolling switch: nothing is clipped at 320 px or with large text. */}
        <View style={styles.seg} accessibilityRole="tablist" testID="desk-seg">
          {([['queue', t('sanCare.desk.queue', { n: lists.queue.length + lists.first.length })], ['seen', t('sanCare.desk.seen', { n: lists.seen.length })], ['mine', t('sanCare.desk.mine', { n: lists.mine.length })]] as [Seg, string][]).map(([k, label]) => (
            <Chip key={k} label={label} selected={seg === k} onPress={() => setSeg(k)} testID={`desk-seg-${k}`} />
          ))}
        </View>
        {seg === 'queue' && <DraftsBlock rows={drafts} onOpen={openVisit} />}
        {seg !== 'mine' && <DayBar value={day} onChange={setDay} />}
        {seg !== 'mine' && q.isError && !!q.data && <Text variant="label" tone="muted" testID="desk-offline">{t('sanDay.offline.list', { time: dayjs(q.dataUpdatedAt).format('HH:mm') })}</Text>}
        {seg === 'mine' ? (
          <QueryBlock query={mineQ}>
            {() => (lists.mine.length === 0 ? <EmptyState title={t('sanCare.desk.emptyMine')} /> : <View style={styles.stack}>{lists.mine.map((g) => <GuestRow key={g.stay_id} g={g} first={false} readOnly={readOnly} busy={busy === `g${g.stay_id}`} onOpen={() => openGuest(g)} onStart={() => void begin(g)} />)}</View>)}
          </QueryBlock>
        ) : (
          <QueryBlock query={q}>
            {() => {
              if (seg === 'seen') {
                return lists.seen.length === 0 ? <EmptyState title={t('sanCare.desk.emptySeen')} /> : (
                  <View style={styles.stack}>{lists.seen.map((a) => <VisitRow key={a.id} appt={a} label={t('sanCare.desk.openVisit')} draft={hasDraft(a.id)} onOpen={() => openVisit(a)} onStart={() => openVisit(a)} />)}</View>
                );
              }
              return lists.queue.length + lists.first.length === 0 ? <EmptyState title={t('sanCare.desk.emptyQueue')} /> : (
                <View style={styles.stack}>
                  {!!next && <Button testID="doctor-call-next" label={t('sanDay.call.next')} icon="phone" size="lg" full loading={busy === `c${next.id}`} onPress={() => void ring(next)} />}
                  {lists.queue.map((a) => <VisitRow key={a.id} appt={a} label={t('sanCare.desk.start')} draft={hasDraft(a.id)} readOnly={readOnly} call={callControls(a)} onOpen={() => openVisit(a)} onStart={() => openVisit(a)} />)}
                  {lists.first.map((g) => <GuestRow key={`f${g.stay_id}`} g={g} first readOnly={readOnly} busy={busy === `g${g.stay_id}`} onOpen={() => openGuest(g)} onStart={() => void begin(g)} />)}
                </View>
              );
            }}
          </QueryBlock>
        )}
        {seg !== 'mine' && <DoctorDayBlock day={day} enabled={allowed} readOnly={readOnly} />}
      </View>
      <GuideEntry />
      <StaffBotCard />
      <HistorySheet guest={history} onClose={() => setHistory(null)} />
      <ResolvedGuestSheet result={resolved} onClose={() => setResolved(null)} onHistory={setHistory} />
    </Screen>
  );
}

const styles = StyleSheet.create({ bar: { flexDirection: 'row', gap: 8 }, seg: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, stack: { gap: 12 }, flex: { flex: 1 }, searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 } });
