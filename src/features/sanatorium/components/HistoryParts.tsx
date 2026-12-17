// The guest's whole medical history (`/guests/{id}/medical-history`), the «Mehmon tarixi» block of a visit and the
// editor of the complaint / earlier illnesses. A person who may not read the history (404 / 403) gets nothing drawn.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { DictatedInput } from '@/features/medicalExam/dictation/DictatedInput';
import { toast } from '@/lib/toast';
import { isTemporary, useRetry } from '@/lib/unsent';
import { Badge, Button, Card, ErrorState, Sheet, Text } from '@/ui';
import { medicalHistoryQuery, useSaveAnamnesis } from '../api/care2';
import type { HistStay, MedicalHistory } from '../types2';
import { fmtDate, fmtDateTime, procTone, sanErrorMessage } from '../utils/sanatorium';
import { useSingleFlight } from '../simple/useSingleFlight';
import { procLine } from '../utils/procWhen';
import { MoreText } from './MoreText';

const MAX = 2000;

/** One stay of the history: complaint, visits, treatments and the final conclusion. */
export function HistoryStay({ s, skipVisit }: { s: HistStay; skipVisit?: number }) {
  const { t } = useTranslation();
  const visits = s.visits.filter((v) => v.id !== skipVisit);
  return (
    <View style={styles.stay} testID={`hist-stay-${s.stay_id}`}>
      <View style={styles.head}>
        <Text variant="label" tone="brand" style={styles.flex}>{t('sanDay.hist.stay', { from: fmtDate(s.from), to: fmtDate(s.to) })}</Text>
        <Badge label={t(`sanatorium.stayStatus.${s.status}`, { defaultValue: s.status })} tone="neutral" />
      </View>
      {!!s.complaint && <MoreText label={t('sanDay.hist.complaint')} text={s.complaint} variant="body" />}
      {visits.length === 0 && s.procedures.length === 0 && <Text variant="caption" tone="muted">{t('sanDay.hist.nothing')}</Text>}
      {visits.map((v) => (
        <View key={v.id} style={styles.item} testID={`hist-visit-${v.id}`}>
          <Text variant="label">{[fmtDateTime(v.scheduled_at), v.specialty, v.doctor].filter(Boolean).join(' · ')}</Text>
          {!!v.complaint && <MoreText label={t('sanatorium.complaint')} text={v.complaint} variant="body" />}
          {!!v.diagnosis && <MoreText label={t('sanatorium.diagnosis')} text={v.diagnosis} variant="body" />}
          {!!v.recommendation && <MoreText label={t('sanatorium.recommendation')} text={v.recommendation} variant="body" tone="muted" />}
        </View>
      ))}
      {s.procedures.map((p) => (
        <View key={p.id} style={styles.item} testID={`hist-proc-${p.id}`}>
          <View style={styles.head}>
            <View style={styles.flex}><MoreText text={p.name} variant="label" /></View>
            {p.status !== 'active' && <Badge label={t(`sanatorium.procStatus.${p.status}`)} tone={procTone(p.status)} />}
          </View>
          <Text variant="caption" tone="muted">
            {[t('sanDay.hist.sessions', { done: p.sessions_done, total: p.sessions_total }), procLine(p, t), p.prescribed_by ? t('sanDay.hist.by', { name: p.prescribed_by }) : null].filter(Boolean).join(' · ')}
          </Text>
          {!!p.notes && <MoreText text={p.notes} variant="caption" tone="subtle" testID={`hist-proc-note-${p.id}`} />}
        </View>
      ))}
      {!!s.conclusion && (
        <View style={styles.item} testID={`hist-conclusion-${s.stay_id}`}>
          <Text variant="label" tone="brand">{t('sanDay.conc.one')}: {t(`sanDay.conc.${s.conclusion.result}`)}</Text>
          <MoreText text={s.conclusion.text} lines={3} variant="body" />
        </View>
      )}
    </View>
  );
}

export function FullHistory({ h }: { h: MedicalHistory }) {
  const { t } = useTranslation();
  return (
    <View style={styles.body} testID="full-history">
      <Text variant="label" tone="muted">{t('sanDay.hist.conditions')}</Text>
      <Text variant="body" testID="hist-conditions">{h.conditions?.trim() || t('sanDay.hist.noConditions')}</Text>
      {!!h.allergies && <Text variant="body" tone="muted">{t('sanatorium.s2.allergies')}: {h.allergies}</Text>}
      {h.stays.map((s) => <HistoryStay key={s.stay_id} s={s} />)}
    </View>
  );
}

/** The doctor's «Mehmon tarixi» block above the visit fields. */
export function GuestHistoryBlock({ guestId, stayId, visitId, canEdit, onAll }: { guestId: number; stayId: number; visitId: number; canEdit: boolean; onAll: () => void }) {
  const { t } = useTranslation();
  const q = useQuery(medicalHistoryQuery(guestId));
  const offline = q.isError && isTemporary(q.error);
  useRetry(offline, () => void q.refetch());
  const [editing, setEditing] = useState(false);
  const h = q.data;
  // A refusal (404 / 403) draws nothing; any other failure is shown with a retry.
  // Without a connection the visit goes on: one line instead of an error filling the screen.
  if (offline) return <Text variant="label" tone="muted" testID="hist-block-offline">{t('sanDay.offline.history')}</Text>;
  if (q.isError) return <Card testID="hist-block-error"><ErrorState onRetry={() => void q.refetch()} /></Card>;
  if (!h) return null;
  const cur = h.stays.find((s) => s.stay_id === stayId);
  const earlier = h.stays.filter((s) => s.stay_id !== stayId).length;
  const others = { visits: cur ? cur.visits.filter((v) => v.id !== visitId) : [] };
  return (
    <Card testID="hist-block">
      <Text variant="heading">{t('sanDay.hist.title')}</Text>
      <Text variant="caption" tone="muted">{t('sanDay.hist.complaint')}</Text>
      <MoreText text={cur?.complaint?.trim() || t('sanDay.hist.notTold')} lines={3} variant="body" testID="hist-block-complaint" />
      <Text variant="caption" tone="muted">{t('sanDay.hist.conditions')}</Text>
      <MoreText text={h.conditions?.trim() || t('sanDay.hist.noConditions')} lines={3} variant="body" testID="hist-block-conditions" />
      {others.visits.length > 0 && (
        <View style={styles.others} testID="hist-block-others">
          <Text variant="caption" tone="muted">{t('sanDay.hist.others')}</Text>
          {others.visits.map((v) => (
            <MoreText key={v.id} text={[v.specialty, v.doctor, v.diagnosis].filter(Boolean).join(' · ')} variant="body" />
          ))}
        </View>
      )}
      <View style={styles.actions}>
        {canEdit && cur && <Button testID="hist-edit" label={t('sanDay.hist.edit')} variant="soft" size="sm" icon="edit" onPress={() => setEditing(true)} />}
        {earlier > 0 || h.stays.length > 0 ? <Button testID="hist-all" label={earlier > 0 ? t('sanDay.hist.allN', { n: earlier }) : t('sanDay.hist.all')} variant="ghost" size="sm" onPress={onAll} /> : null}
      </View>
      {canEdit && cur && <AnamnesisSheet visible={editing} stayId={cur.stay_id} complaint={cur.complaint ?? ''} conditions={h.conditions ?? ''} onClose={() => setEditing(false)} />}
    </Card>
  );
}

/** Complaint of this stay and the earlier illnesses of the guest; only what changed is sent. */
export function AnamnesisSheet({ visible, stayId, complaint, conditions, onClose }: { visible: boolean; stayId: number; complaint: string; conditions: string; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('sanDay.hist.editTitle')} scroll>
      {visible && <AnamnesisForm key={stayId} stayId={stayId} complaint={complaint} conditions={conditions} onClose={onClose} />}
    </Sheet>
  );
}

function AnamnesisForm({ stayId, complaint, conditions, onClose }: { stayId: number; complaint: string; conditions: string; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSaveAnamnesis();
  const flight = useSingleFlight();
  const [c, setC] = useState(complaint);
  const [d, setD] = useState(conditions);
  const [error, setError] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(0);
  const onBusy = (delta: 1 | -1) => setSpeaking((n) => n + delta);
  const submit = async () => {
    const body: { complaint?: string; conditions?: string } = {};
    if (c.trim() !== complaint.trim()) body.complaint = c.trim();
    if (d.trim() !== conditions.trim()) body.conditions = d.trim();
    if (Object.keys(body).length === 0) return onClose();
    try {
      await save.mutateAsync({ stayId, body });
      toast.success(t('sanDay.hist.saved'));
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };
  return (
    <View style={styles.body} testID="anamnesis-form">
      <DictatedInput clip={`sanatorium|stay:${stayId}|complaint`} limit={MAX} onBusy={onBusy} label={t('sanDay.hist.complaintNow')} value={c} onChangeText={setC} placeholder={t('sanDay.hist.complaintPh')} multiline maxLength={MAX} testID="anamnesis-complaint" />
      <DictatedInput clip={`sanatorium|stay:${stayId}|conditions`} limit={MAX} onBusy={onBusy} label={t('sanDay.hist.conditions')} value={d} onChangeText={setD} placeholder={t('sanDay.hist.conditionsPh')} multiline maxLength={MAX} testID="anamnesis-conditions" />
      <Text variant="caption" tone="muted">{t('sanDay.hist.conditionsHint')}</Text>
      {!!error && <Text variant="label" tone="danger" testID="anamnesis-error">{error}</Text>}
      <Button testID="anamnesis-save" label={t('common.save')} full disabled={speaking > 0} loading={save.isPending || flight.pending} onPress={() => void flight.run(submit)} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 8, paddingBottom: 8 },
  flex: { flex: 1 },
  stay: { gap: 4, paddingVertical: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  item: { gap: 2, paddingLeft: 8 },
  others: { gap: 2, marginTop: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
});
