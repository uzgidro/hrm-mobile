// Doctor-desk building blocks (web DeskDialogs + SanDeskPage): finish sheet, a guest's medical history,
// the resolved-guest card (scan / ID lookup) and the appointment card with its quick actions.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Card, EmptyState, ErrorState, LoadingView, ProgressBar, Sheet, Text } from '@/ui';
import { guestQuery } from '../api/queries';
import { medicalHistoryQuery } from '../api/care2';
import { FullHistory } from './HistoryParts';
import { MoreText } from './MoreText';
import type { Appointment, Procedure, QrResolveResult } from '../types';
import { apptDateTime } from '../utils/apptWhen';
import { procLine } from '../utils/procWhen';
import { apptTone, fmtDate, procTone, stayTone, roomLabel } from '../utils/sanatorium';

// ── History ──
function ProcLine({ p }: { p: Procedure }) {
  const { t } = useTranslation();
  return (
    <Card testID={`hist-proc-${p.id}`}>
      <View style={styles.row}>
        <View style={styles.flex}><MoreText text={p.name} variant="heading" /></View>
        <Badge label={t(`sanatorium.procStatus.${p.status}`)} tone={procTone(p.status)} />
      </View>
      <ProgressBar value={p.sessions_total ? p.sessions_done / p.sessions_total : 0} />
      <Text variant="caption" tone="muted">
        {[`${p.sessions_done}/${p.sessions_total} ${t('sanatorium.sessions')}`, procLine(p, t), p.start_date ? `${fmtDate(p.start_date)}${p.end_date ? ` – ${fmtDate(p.end_date)}` : ''}` : null].filter(Boolean).join(' · ')}
      </Text>
      {!!p.notes && <MoreText text={p.notes} variant="caption" tone="subtle" testID={`hist-proc-note-${p.id}`} />}
    </Card>
  );
}

/** All appointments (with findings) and procedures of a guest. */
export function MedicalHistory({ appointments, procedures }: { appointments: Appointment[]; procedures: Procedure[] }) {
  const { t } = useTranslation();
  const sorted = [...appointments].sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at));
  return (
    <View style={styles.stack} testID="medical-history">
      <Text variant="heading">{t('sanatorium.appointments')}</Text>
      {sorted.length === 0 && <EmptyState title={t('sanatorium.noAppointments')} />}
      {sorted.map((a) => (
        <Card key={a.id} testID={`hist-appt-${a.id}`}>
          <View style={styles.row}>
            <Text variant="label" tone="brand" style={styles.flex}>{`${apptDateTime(a, t)}${a.specialty ? ` · ${a.specialty}` : ''}${a.doctor?.full_name ? ` · ${a.doctor.full_name}` : ''}`}</Text>
            <Badge label={t(`sanatorium.apptStatus.${a.status}`)} tone={apptTone(a.status)} />
          </View>
          {!!a.referral_note && <MoreText label={t('sanatorium.referralNote')} text={a.referral_note} variant="body" tone="muted" />}
          {!!a.complaint && <MoreText label={t('sanatorium.complaint')} text={a.complaint} variant="body" />}
          {!!a.diagnosis && <MoreText label={t('sanatorium.diagnosis')} text={a.diagnosis} variant="body" />}
          {!!a.recommendation && <MoreText label={t('sanatorium.recommendation')} text={a.recommendation} variant="body" />}
        </Card>
      ))}
      <Text variant="heading" style={styles.gap}>{t('sanatorium.procedures')}</Text>
      {procedures.length === 0 && <EmptyState title={t('sanatorium.noProcedures')} />}
      {procedures.map((p) => <ProcLine key={p.id} p={p} />)}
    </View>
  );
}

export function HistorySheet({ guest, onClose }: { guest: { id: number; name: string } | null; onClose: () => void }) {
  const { t } = useTranslation();
  const full = useQuery({ ...medicalHistoryQuery(guest?.id ?? 0), enabled: !!guest });
  // A server without the whole-history route, or a person who may not read it: the guest card's plain list.
  const fallback = !full.isPending && !full.isError && !full.data;
  const q = useQuery({ ...guestQuery(guest?.id ?? 0), enabled: !!guest && fallback });
  return (
    <Sheet visible={!!guest} onClose={onClose} title={guest ? `${t('sanStaff.desk.history')} · ${guest.name}` : undefined} scroll>
      {full.isPending || (fallback && q.isPending) ? <LoadingView rows={3} /> : full.isError ? <ErrorState onRetry={() => void full.refetch()} /> : full.data ? <FullHistory h={full.data} /> : q.isError || !q.data ? <ErrorState onRetry={() => void q.refetch()} /> : (
        <MedicalHistory appointments={q.data.appointments ?? []} procedures={q.data.procedures ?? []} />
      )}
    </Sheet>
  );
}

// ── Resolved guest (QR scan / ID lookup) ──
function InfoRow({ label, value, testID }: { label: string; value?: string | null; testID?: string }) {
  return (
    <View style={styles.info}>
      <Text variant="caption" tone="muted">{label}</Text>
      <Text variant="body" testID={testID}>{value || '—'}</Text>
    </View>
  );
}

/** Guest card of a resolved QR / ID: contact, age, room, stay status and period; opens the profile or the history. */
export function ResolvedGuestSheet({ result, onClose, onHistory }: { result: QrResolveResult | null; onClose: () => void; onHistory: (g: { id: number; name: string }) => void }) {
  const { t } = useTranslation();
  const g = result?.guest;
  const s = result?.active_stay ?? null;
  return (
    <Sheet visible={!!result} onClose={onClose} title={g?.full_name} scroll>
      {g && (
        <View style={styles.body} testID="resolved-guest">
          <Text variant="caption" tone="muted">{t('sanStaff.desk.guestCard')}</Text>
          <InfoRow label={t('sanatorium.phone')} value={g.phone} testID="rg-phone" />
          <InfoRow label={t('sanStaff.desk.age')} value={g.age != null ? String(g.age) : null} testID="rg-age" />
          <InfoRow label={t('sanatorium.room')} value={s?.room ? roomLabel(s.room) : null} testID="rg-room" />
          <View style={styles.info}>
            <Text variant="caption" tone="muted">{t('sanatorium.statusLabel')}</Text>
            {s ? <Badge label={t(`sanatorium.stayStatus.${s.status}`)} tone={stayTone(s.status)} testID="rg-status" /> : <Text variant="body" testID="rg-status">{t('sanStaff.desk.noStay')}</Text>}
          </View>
          {s && <InfoRow label={t('sanatorium.period')} value={`${fmtDate(s.planned_from)} — ${fmtDate(s.planned_to)}`} testID="rg-period" />}
          <Button
            testID="rg-open"
            label={t('sanStaff.desk.openGuest')}
            full
            onPress={() => {
              onClose();
              router.push({ pathname: '/sanatorium-guest', params: { id: String(g.id) } });
            }}
          />
          <Button testID="rg-history" label={t('sanStaff.desk.history')} variant="soft" full onPress={() => { onClose(); onHistory({ id: g.id, name: g.full_name }); }} />
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 6, paddingBottom: 8 },
  stack: { gap: 8 },
  gap: { marginTop: 8 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 4 },
  info: { gap: 2, paddingVertical: 2 },
  findings: { gap: 2, marginTop: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
});
