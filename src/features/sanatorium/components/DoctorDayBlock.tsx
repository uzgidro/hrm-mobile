// «Muolajaga yozilganlar» on the doctor's desk: guests written to this doctor (timed sessions of the day, and the
// courses without a time) with «Bajarildi» / «Kelmadi» / «Qaytarish».
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from '@/lib/toast';
import { Badge, Button, Card, Text } from '@/ui';
import { doctorDayQuery } from '../api/assign';
import { tickProcedure } from '../api/care2';
import { useMarkSession } from '../api/sections2';
import { sanKeys } from '../api/queries';
import type { DoctorDaySession } from '../types2';
import { fmtTime, sanErrorMessage, todayIso } from '../utils/sanatorium';

export function DoctorDayBlock({ day, enabled = true, readOnly = false }: { day: string; enabled?: boolean; readOnly?: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const q = useQuery(doctorDayQuery(day, enabled));
  const mark = useMarkSession();
  const tick = useMutation({ meta: { skipErrorToast: true }, networkMode: 'always', mutationFn: tickProcedure, onSuccess: () => qc.invalidateQueries({ queryKey: sanKeys.all }) });
  // An older server (no route) or a failed read draws nothing.
  if (!q.data) return null;
  const { sessions, courses } = q.data;
  const onError = (e: unknown) => toast.error(sanErrorMessage(e, t('errors.generic')));
  const canMark = !readOnly && day <= todayIso();
  const set = (s: DoctorDaySession, status: 'done' | 'missed' | 'planned') => mark.mutate({ id: s.id, status }, { onError });
  return (
    <View style={styles.block} testID="doctor-day-block">
      <Text variant="heading">{t('sanatorium.assign.day.title')}</Text>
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
          {!!s.procedure_notes && <Text variant="caption" tone="subtle">{s.procedure_notes}</Text>}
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
      {courses.map((p) => (
        <Card key={`c${p.id}`} testID={`doctor-day-course-${p.id}`}>
          <View style={styles.head}>
            <View style={styles.flex}>
              <Text variant="body" weight="600" numberOfLines={2}>{p.guest?.full_name ?? `#${p.guest_id}`}</Text>
              <Text variant="caption" tone="muted">{[p.specialty ?? p.name, `${p.sessions_done}/${p.sessions_total}`, t('sanatorium.assign.noTime')].filter(Boolean).join(' · ')}</Text>
            </View>
          </View>
          {!!p.notes && <Text variant="caption" tone="subtle">{p.notes}</Text>}
          {!readOnly && (
            <View style={styles.actions}>
              <Button testID={`doctor-day-tick-${p.id}`} label={t('sanatorium.assign.day.done')} size="sm" icon="check" loading={tick.isPending} onPress={() => tick.mutate({ id: p.id }, { onError })} />
            </View>
          )}
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
