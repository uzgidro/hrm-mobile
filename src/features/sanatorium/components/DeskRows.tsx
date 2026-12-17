// Rows of the doctor's desk: a queued / timed visit, a done visit and an in-house guest who needs the first exam.
// Every row has ONE primary button.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Card, Chip, Text } from '@/ui';
import { useUnsent } from '@/lib/unsent';
import type { MyGuest } from '../simple/types';
import type { Appointment } from '../types';
import { apptTime, hasTime } from '../utils/apptWhen';
import { roomLabel } from '../utils/sanatorium';
import { calledTime, callLabelKey, canCallRow, canPostpone, knowsLate } from '../utils/queueCall';
import { VisitTimes } from './VisitTimes';
import { PhoneLink } from './common';
import { MoreText } from './MoreText';
import { VISIT_DRAFT } from './VisitOutbox';

const allergy = (v?: string | null) => (v && v.trim() ? v.trim() : null);

/** The quiet call controls of a visit row; absent when the server has no call route (`call` undefined). */
export type CallControls = { busy?: boolean; onCall: () => void; onPostpone: () => void };

export function VisitRow({ appt, label, draft, readOnly, busy, call, onOpen, onStart }: { appt: Appointment; label: string; /** Its unfinished text waits on the server. */ draft?: boolean; readOnly?: boolean; busy?: boolean; call?: CallControls; onOpen: () => void; onStart: () => void }) {
  const { t } = useTranslation();
  const timed = hasTime(appt);
  const sender = appt.referred_by ? [appt.referred_by.doctor, appt.referred_by.specialty].filter(Boolean).join(' · ') : '';
  const al = allergy(appt.guest?.allergies);
  const calledAt = calledTime(appt);
  const draftKey = `${VISIT_DRAFT}${appt.id}`;
  const unsent = useUnsent('draft', draftKey).find((x) => x.key === draftKey);
  return (
    <Card testID={`appt-${appt.id}`}>
      <View style={styles.row}>
        {timed ? <Text variant="heading" tone="brand">{apptTime(appt, t)}</Text> : <Chip label={t('sanCare.queueShort')} selected testID={`appt-queue-${appt.id}`} />}
        <View style={styles.flex}>
          <Text variant="heading" numberOfLines={2} onPress={onOpen} testID={`appt-open-${appt.id}`}>{appt.guest?.full_name ?? `#${appt.guest_id}`}</Text>
          <Text variant="caption" tone="muted">{[appt.specialty, appt.room_number ? `${t('sanatorium.room')} ${appt.room_number}` : null].filter(Boolean).join(' · ')}</Text>
        </View>
      </View>
      {!!sender && <Text variant="label" tone="brand" testID={`appt-sender-${appt.id}`}>{t('sanCare.desk.sentBy', { name: sender })}</Text>}
      {!!appt.referral_note && <MoreText text={appt.referral_note} lines={3} variant="body" tone="muted" testID={`appt-note-${appt.id}`} />}
      {!!al && <Badge label={`${t('sanStaff.my.allergy')}: ${al}`} tone="danger" testID={`appt-allergy-${appt.id}`} />}
      {!!calledAt && appt.status === 'scheduled' && <Badge label={t('sanDay.call.calledAt', { time: calledAt })} tone="warning" testID={`appt-called-${appt.id}`} />}
      <VisitTimes a={appt} />
      {appt.status === 'missed' && <Badge label={t('sanatorium.apptStatus.missed')} tone="warning" testID={`appt-missed-${appt.id}`} />}
      {(!!unsent || draft) && <Badge label={t(unsent?.ready ? 'sanDay.offline.waiting' : 'sanVisit.draft.badge')} tone="warning" testID={`appt-unsent-${appt.id}`} />}
      {appt.status === 'done' && (!!appt.diagnosis || !!appt.recommendation) && (
        <View style={styles.findings} testID={`appt-findings-${appt.id}`}>
          {!!appt.diagnosis && <MoreText label={t('sanatorium.diagnosis')} text={appt.diagnosis} variant="caption" />}
          {!!appt.recommendation && <MoreText label={t('sanatorium.recommendation')} text={appt.recommendation} variant="caption" />}
        </View>
      )}
      {!readOnly && <View style={styles.cta}><Button testID={`appt-start-${appt.id}`} label={label} size="lg" full loading={busy} onPress={onStart} /></View>}
      {!readOnly && !!call && (canCallRow(appt) || canPostpone(appt)) && (
        <View style={styles.quiet}>
          {canCallRow(appt) && <Button testID={`appt-call-${appt.id}`} label={t(callLabelKey(appt))} variant="soft" size="sm" icon="phone" loading={call.busy} onPress={call.onCall} />}
          {canPostpone(appt) && <Button testID={`appt-postpone-${appt.id}`} label={t(knowsLate(appt) ? 'sanTurn.visit.postpone' : 'sanDay.call.postpone')} variant="ghost" size="sm" disabled={call.busy} onPress={call.onPostpone} />}
        </View>
      )}
    </Card>
  );
}

/** A guest of mine (first exam or just «my guest»): the one button starts the visit. */
export function GuestRow({ g, first, readOnly, busy, onOpen, onStart }: { g: MyGuest; first: boolean; readOnly?: boolean; busy?: boolean; onOpen: () => void; onStart: () => void }) {
  const { t } = useTranslation();
  const al = allergy(g.guest.allergies);
  const canStart = (g.can_start_exam ?? !g.has_exam) && !readOnly;
  return (
    <Card testID={`desk-guest-${g.stay_id}`}>
      <View style={styles.row}>
        {first && <Chip label={t('sanCare.desk.firstExam')} selected testID={`desk-first-${g.stay_id}`} />}
        <View style={styles.flex}>
          <Text variant="heading" numberOfLines={2} onPress={onOpen}>{g.guest.full_name}</Text>
          <Text variant="caption" tone="muted">{g.room ? `${t('sanatorium.room')} ${roomLabel(g.room)}` : ''}</Text>
        </View>
      </View>
      <PhoneLink phone={g.guest.phone} />
      {!!al && <Badge label={`${t('sanStaff.my.allergy')}: ${al}`} tone="danger" />}
      <View style={styles.cta}><Button testID={`desk-start-${g.stay_id}`} label={t(canStart ? 'sanCare.desk.start' : 'sanSimple.my.open')} size="lg" full loading={busy} onPress={canStart ? onStart : onOpen} /></View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 4 },
  findings: { gap: 2, marginTop: 4 },
  cta: { marginTop: 8 },
  quiet: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
});
