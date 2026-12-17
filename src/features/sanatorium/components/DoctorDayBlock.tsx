// «Muolajaga yozilganlar» on the doctor's desk: guests written to this doctor (timed sessions of the day, and the
// courses without a time) with «Bajarildi» / «Kelmadi» / «Qaytarish».
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from '@/lib/toast';
import { Badge, Button, Card, Text } from '@/ui';
import { doctorDayQuery } from '../api/assign';
import { useMarkSession } from '../api/sections2';
import { sanKeys } from '../api/queries';
import type { DoctorDayCourse, DoctorDaySession } from '../types2';
import { fmtTime, sanErrorMessage, todayIso } from '../utils/sanatorium';
import { MoreText } from './MoreText';
import { useTickAsk } from './useTickAsk';

export function DoctorDayBlock({ day, enabled = true, readOnly = false }: { day: string; enabled?: boolean; readOnly?: boolean }) {
  const { t } = useTranslation();
  const q = useQuery(doctorDayQuery(day, enabled));
  const mark = useMarkSession();
  // An older server (no route) or a failed read draws nothing.
  if (!q.data) return null;
  const { sessions, courses, finished = 0 } = q.data;
  // An older server does not count: those of the queue who are not marked as served or absent.
  const waiting = q.data.waiting ?? courses.filter((p) => !p.done_today && p.in_house !== false).length;
  const onError = (e: unknown) => toast.error(sanErrorMessage(e, t('errors.generic')));
  const canMark = !readOnly && day <= todayIso();
  const set = (s: DoctorDaySession, status: 'done' | 'missed' | 'planned') => mark.mutate({ id: s.id, status }, { onError });
  return (
    <View style={styles.block} testID="doctor-day-block">
      <View style={styles.title}>
        <Text variant="heading">{t('sanatorium.assign.day.title')}</Text>
        {day === todayIso() && waiting > 0 && <Badge label={t('sanVisit.day.waiting', { n: waiting })} tone="warning" testID="doctor-day-waiting" />}
        {finished > 0 && <Badge label={t('sanVisit.day.finished', { n: finished })} tone="success" testID="doctor-day-finished" />}
      </View>
      {sessions.length === 0 && courses.length === 0 && <Text variant="caption" tone="muted" testID="doctor-day-empty">{t('sanatorium.assign.day.empty')}</Text>}
      {sessions.map((s) => (
        <Card key={s.id} testID={`doctor-day-session-${s.id}`}>
          <View style={styles.head}>
            <Text variant="heading" tone="brand">{fmtTime(s.starts_at)}</Text>
            <View style={styles.flex}>
              <Text variant="body" weight="600" numberOfLines={2}>{s.guest?.full_name ?? `#${s.guest_id}`}</Text>
              <Text variant="caption" tone="muted">{[s.doctor?.specialty ?? s.procedure_name, s.sessions_total > 1 ? `${s.sessions_done}/${s.sessions_total}` : null].filter(Boolean).join(' · ')}</Text>
            </View>
            {s.status !== 'planned' && <Badge label={t(`sanatorium.s2.sessionStatus.${s.status}`)} tone={s.status === 'done' ? 'success' : 'warning'} />}
          </View>
          {!!s.procedure_notes && <MoreText text={s.procedure_notes} variant="caption" tone="subtle" testID={`doctor-day-notes-${s.id}`} />}
          {canMark && s.status === 'planned' && (
            <View style={styles.actions}>
              <Button testID={`doctor-day-done-${s.id}`} label={t('sanatorium.assign.day.done')} size="sm" icon="check" loading={mark.isPending} onPress={() => set(s, 'done')} />
              <Button testID={`doctor-day-missed-${s.id}`} label={t('sanatorium.assign.day.missed')} size="sm" variant="soft" onPress={() => set(s, 'missed')} />
            </View>
          )}
          {canMark && (s.status === 'done' || s.status === 'missed') && (
            <View style={styles.actions}>
              <Button testID={`doctor-day-undo-${s.id}`} label={t('sanatorium.assign.day.undo')} size="sm" variant="soft" loading={mark.isPending} onPress={() => set(s, 'planned')} />
            </View>
          )}
        </Card>
      ))}
      {courses.map((p) => <CourseCard key={`c${p.id}`} p={p} canTick={!readOnly && day === todayIso()} />)}
    </View>
  );
}

/** A guest without a dated session: by the written time or by the queue, marked once a day. */
function CourseCard({ p, canTick }: { p: DoctorDayCourse; canTick: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const tick = useTickAsk();
  const done = !!p.done_today;
  // Missing on an older server: the button stays, the server has the last word.
  const away = p.in_house === false;
  const run = async () => {
    const r = await tick.run({ id: p.id, name: p.guest?.full_name ?? p.name });
    if (r.state === 'error') toast.error(sanErrorMessage(r.error, t('errors.generic')));
    // Also after a refusal: somebody else may have served the guest meanwhile.
    void qc.invalidateQueries({ queryKey: sanKeys.all });
  };
  return (
    <Card testID={`doctor-day-course-${p.id}`} style={done ? styles.dim : undefined}>
      <View style={styles.head}>
        {p.time_text?.trim()
          ? <Text variant="heading" tone="brand" style={styles.when}>{p.time_text.trim()}</Text>
          : <Badge label={t('sanCare.queueShort')} tone="info" testID={`doctor-day-queue-${p.id}`} />}
        <View style={styles.flex}>
          <Text variant="body" weight="600" numberOfLines={2}>{p.guest?.full_name ?? `#${p.guest_id}`}</Text>
          <Text variant="caption" tone="muted">{[p.room_number ? `${t('sanatorium.room')} ${p.room_number}` : null, `${p.sessions_done}/${p.sessions_total}`].filter(Boolean).join(' · ')}</Text>
        </View>
        {done && <Badge label={t('sanVisit.day.doneToday')} tone="success" testID={`doctor-day-today-${p.id}`} />}
        {away && <Badge label={t('sanVisit.day.notArrived')} tone="neutral" testID={`doctor-day-away-${p.id}`} />}
      </View>
      <MoreText text={p.name} variant="caption" tone="muted" testID={`doctor-day-name-${p.id}`} />
      {!!p.notes && <MoreText text={p.notes} variant="caption" tone="subtle" testID={`doctor-day-note-${p.id}`} />}
      {canTick && !away && (
        <View style={styles.actions}>
          {done
            ? <Button testID={`doctor-day-again-${p.id}`} label={t('sanVisit.day.again')} size="sm" variant="link" loading={tick.isPending} onPress={() => void run()} />
            : <Button testID={`doctor-day-tick-${p.id}`} label={t('sanatorium.assign.day.done')} size="sm" icon="check" loading={tick.isPending} onPress={() => void run()} />}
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
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
