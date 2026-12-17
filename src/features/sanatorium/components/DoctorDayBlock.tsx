// «Muolajaga yozilganlar» on the doctor's desk: guests written to this doctor (timed sessions of the day, and the
// courses without a time). Works like the doctor's queue: call the next one, send on who did not come, mark as done.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { toast } from '@/lib/toast';
import { Badge, Button, Card, Text } from '@/ui';
import { doctorDayQuery } from '../api/assign';
import { useMarkSession } from '../api/sections2';
import { sanKeys } from '../api/queries';
import type { DoctorDayCourse, DoctorDaySession } from '../types2';
import { fmtTime, sanErrorMessage, todayIso } from '../utils/sanatorium';
import { CALL_LEAD_MIN } from '../utils/queueCall';
import { canMoveOn, courseTurn, nextTreat, sessionTurn, treatsOf, type Treat } from '../utils/treatLine';
import { MoreText } from './MoreText';
import { useTickAsk } from './useTickAsk';
import { useTreatLine, type TreatLine } from './useTreatLine';
import { LineTimes } from './VisitTimes';

export function DoctorDayBlock({ day, enabled = true, readOnly = false }: { day: string; enabled?: boolean; readOnly?: boolean }) {
  const { t } = useTranslation();
  const q = useQuery(doctorDayQuery(day, enabled));
  const mark = useMarkSession();
  const treats = treatsOf(q.data);
  const line = useTreatLine(treats);
  // An older server (no route) or a failed read draws nothing.
  if (!q.data) return null;
  const { sessions, courses, finished = 0 } = q.data;
  const today = day === todayIso();
  // An older server does not count: those of the queue who are not marked as served or absent.
  const waiting = q.data.waiting ?? courses.filter((p) => !p.done_today && p.in_house !== false).length;
  const onError = (e: unknown) => toast.error(sanErrorMessage(e, t('errors.generic')));
  const canMark = !readOnly && day <= todayIso();
  const set = (s: DoctorDaySession, status: 'done' | 'missed' | 'planned') => mark.mutate({ id: s.id, status }, { onError });
  const next = today && !readOnly ? nextTreat(treats) : null;
  const ahead = next?.at && dayjs(next.at).diff(dayjs(), 'minute', true) > CALL_LEAD_MIN ? fmtTime(next.at) : null;
  return (
    <View style={styles.block} testID="doctor-day-block">
      <View style={styles.title}>
        <Text variant="heading">{t('sanatorium.assign.day.title')}</Text>
        {today && waiting > 0 && <Badge label={t('sanVisit.day.waiting', { n: waiting })} tone="warning" testID="doctor-day-waiting" />}
        {finished > 0 && <Badge label={t('sanVisit.day.finished', { n: finished })} tone="success" testID="doctor-day-finished" />}
      </View>
      {sessions.length === 0 && courses.length === 0 && <Text variant="caption" tone="muted" testID="doctor-day-empty">{t('sanatorium.assign.day.empty')}</Text>}
      {!!next && (
        <Button
          testID="doctor-day-next" icon="phone" size="lg" full loading={line.isBusy(next)} disabled={line.anyBusy && !line.isBusy(next)} onPress={() => void line.ring(next)}
          label={ahead ? t('sanTurn.treat.nextAhead', { name: next.guest, time: ahead }) : t('sanTurn.treat.next', { name: next.guest })}
        />
      )}
      {sessions.map((s) => {
        const x = sessionTurn(s);
        // The line of today on a server that has it; elsewhere the two marks as before.
        const inLine = today && x.known;
        return (
          <Card key={s.id} testID={`doctor-day-session-${s.id}`}>
            <View style={styles.head}>
              <Text variant="heading" tone="brand">{fmtTime(s.starts_at)}</Text>
              <View style={styles.flex}>
                <Text variant="body" weight="600" numberOfLines={2}>{x.guest}</Text>
                <Text variant="caption" tone="muted">{[x.name, s.sessions_total > 1 ? `${s.sessions_done}/${s.sessions_total}` : null].filter(Boolean).join(' · ')}</Text>
              </View>
              {s.status !== 'planned' && <Badge label={t(x.missed ? 'sanatorium.apptStatus.missed' : `sanatorium.s2.sessionStatus.${s.status}`)} tone={s.status === 'done' ? 'success' : 'warning'} />}
              {s.status === 'planned' && s.in_house === false && <Badge label={t('sanVisit.day.notArrived')} tone="neutral" testID={`doctor-day-gone-${s.id}`} />}
            </View>
            {s.status === 'planned' && <LineTimes x={s} prefix="doctor-day-session" id={s.id} called />}
            {!!s.procedure_notes && <MoreText text={s.procedure_notes} variant="caption" tone="subtle" testID={`doctor-day-notes-${s.id}`} />}
            {canMark && s.status === 'planned' && (
              <View style={styles.actions}>
                <Button testID={`doctor-day-done-${s.id}`} label={t('sanatorium.assign.day.done')} size="sm" icon="check" loading={mark.isPending} onPress={() => set(s, 'done')} />
                {inLine ? <LineButtons x={x} line={line} /> : <Button testID={`doctor-day-missed-${s.id}`} label={t('sanatorium.assign.day.missed')} size="sm" variant="soft" onPress={() => set(s, 'missed')} />}
              </View>
            )}
            {canMark && (s.status === 'done' || s.status === 'missed') && (
              <View style={styles.actions}>
                {inLine && s.status === 'missed' && s.in_house !== false
                  ? <BackButton x={x} line={line} />
                  : <Button testID={`doctor-day-undo-${s.id}`} label={t('sanatorium.assign.day.undo')} size="sm" variant="soft" loading={mark.isPending} onPress={() => set(s, 'planned')} />}
              </View>
            )}
          </Card>
        );
      })}
      {courses.map((p) => <CourseCard key={`c${p.id}`} p={p} day={day} line={line} canTick={!readOnly && today} />)}
    </View>
  );
}

/** «Chaqirish», and «Kelmadi, keyinga surish» once the guest was called or the hour is past. */
function LineButtons({ x, line }: { x: Treat; line: TreatLine }) {
  const { t } = useTranslation();
  if (!x.known || !x.open) return null;
  return (
    <>
      <Button testID={`doctor-day-call-${x.kind}-${x.id}`} label={t(x.called_at ? 'sanDay.call.again' : 'sanDay.call.one')} size="sm" variant="soft" icon="phone" loading={line.isBusy(x)} onPress={() => void line.ring(x)} />
      {canMoveOn(x) && <Button testID={`doctor-day-postpone-${x.kind}-${x.id}`} label={t('sanTurn.visit.postpone')} size="sm" variant="ghost" disabled={line.isBusy(x)} onPress={() => void line.sendOn(x, x.guest)} />}
    </>
  );
}
function BackButton({ x, line }: { x: Treat; line: TreatLine }) {
  const { t } = useTranslation();
  return <Button testID={`doctor-day-restore-${x.kind}-${x.id}`} label={t('sanTurn.visit.restore')} size="sm" variant="soft" loading={line.isBusy(x)} onPress={() => void line.bringBack(x)} />;
}

/** A guest without a dated session: by the written time or by the queue, marked once a day. */
function CourseCard({ p, day, line, canTick }: { p: DoctorDayCourse; day: string; line: TreatLine; canTick: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const tick = useTickAsk();
  const done = !!p.done_today;
  // Missing on an older server: the button stays, the server has the last word.
  const away = p.in_house === false;
  const x = courseTurn(p, day);
  const run = async () => {
    const r = await tick.run({ id: p.id, name: p.guest?.full_name ?? p.name });
    if (r.state === 'error') toast.error(sanErrorMessage(r.error, t('errors.generic')));
    // Also after a refusal: somebody else may have served the guest meanwhile.
    void qc.invalidateQueries({ queryKey: sanKeys.all });
  };
  const hour = p.queued ? null : p.time_text?.trim();
  return (
    <Card testID={`doctor-day-course-${p.id}`} style={done || x.missed ? styles.dim : undefined}>
      <View style={styles.head}>
        {hour
          ? <Text variant="heading" tone="brand" style={styles.when}>{hour}</Text>
          : <Badge label={t('sanCare.queueShort')} tone="info" testID={`doctor-day-queue-${p.id}`} />}
        <View style={styles.flex}>
          <Text variant="body" weight="600" numberOfLines={2}>{x.guest}</Text>
          <Text variant="caption" tone="muted">{[p.room_number ? `${t('sanatorium.room')} ${p.room_number}` : null, `${p.sessions_done}/${p.sessions_total}`].filter(Boolean).join(' · ')}</Text>
        </View>
        {done && <Badge label={t('sanVisit.day.doneToday')} tone="success" testID={`doctor-day-today-${p.id}`} />}
        {x.missed && !done && <Badge label={t('sanatorium.apptStatus.missed')} tone="warning" testID={`doctor-day-absent-${p.id}`} />}
        {away && <Badge label={t('sanVisit.day.notArrived')} tone="neutral" testID={`doctor-day-away-${p.id}`} />}
      </View>
      {!done && !x.missed && <LineTimes x={p} prefix="doctor-day-course" id={p.id} called />}
      <MoreText text={p.name} variant="caption" tone="muted" testID={`doctor-day-name-${p.id}`} />
      {!!p.notes && <MoreText text={p.notes} variant="caption" tone="subtle" testID={`doctor-day-note-${p.id}`} />}
      {canTick && !away && (
        <View style={styles.actions}>
          {done
            ? <Button testID={`doctor-day-again-${p.id}`} label={t('sanVisit.day.again')} size="sm" variant="link" loading={tick.isPending} onPress={() => void run()} />
            : x.missed ? <BackButton x={x} line={line} />
              : (
                <>
                  <Button testID={`doctor-day-tick-${p.id}`} label={t('sanatorium.assign.day.done')} size="sm" icon="check" loading={tick.isPending} onPress={() => void run()} />
                  <LineButtons x={x} line={line} />
                </>
              )}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  when: { maxWidth: 110 },
  dim: { opacity: 0.7 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
});
