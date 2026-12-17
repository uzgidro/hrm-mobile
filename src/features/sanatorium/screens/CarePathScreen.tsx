// «To'liq yo'li»: the guest's whole care path as one timeline: route steps, visits with who sent the guest where,
// and treatments with their dated sessions. Opens for the assigned nurse, the guest's doctors and the registrar.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Badge, Card, EmptyState, PageHeader, ProgressBar, Screen, SectionHeader, Text } from '@/ui';
import { Denied, PhoneLink, QueryBlock, useSanAccess } from '../components/common';
import { carePathQuery } from '../simple/api';
import { RouteStepper } from '../simple/components/RouteSheetView';
import { MoreText } from '../components/MoreText';
import { procTime, procWho } from '../utils/procWhen';
import { stepText, stepTitle, textLang } from '../simple/utils';
import type { CarePath, CareProcedure, CareVisit } from '../types';
import { apptDateTime } from '../utils/apptWhen';
import { sessionPlace } from '../utils/assign';
import { apptTone, fmtDate, procTone } from '../utils/sanatorium';

/** Step sentences are written to the guest; staff need only the ones with facts. */
const STAFF_STEPS = ['room', 'kitchen', 'departure'];

export default function CarePathScreen() {
  const { t } = useTranslation();
  const allowed = useSanAccess('doctor', 'nurse', 'registrar');
  const params = useLocalSearchParams<{ stayId?: string }>();
  const stayId = Number(params.stayId ?? 0);
  const q = useQuery({ ...carePathQuery(stayId), enabled: allowed && stayId > 0 });
  if (!allowed) return <Denied />;
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()} testID="sanatorium-care-path-screen">
      <PageHeader title={t('sanCare.care.title')} />
      <QueryBlock query={q}>
        {(r) => (r.state === 'ok' ? <Path p={r.path} /> : <EmptyState title={t(r.state === 'old' ? 'sanCare.care.notUpdated' : 'sanCare.care.notAvailable')} />)}
      </QueryBlock>
    </Screen>
  );
}

function VisitRow({ a }: { a: CareVisit }) {
  const { t, i18n } = useTranslation();
  const place = a[`place_${textLang(i18n.language)}`] || a.place;
  const from = a.referred_by ? [a.referred_by.doctor, a.referred_by.specialty].filter(Boolean).join(' · ') : '';
  const to = [a.doctor?.full_name, a.specialty].filter(Boolean).join(' · ');
  return (
    <View style={styles.item} testID={`care-visit-${a.id}`}>
      <View style={styles.head}>
        <Text variant="label" tone="brand" style={styles.flex}>{apptDateTime(a, t)}</Text>
        <Badge label={t(`sanatorium.apptStatus.${a.status}`)} tone={apptTone(a.status)} />
      </View>
      {!!from && <Text variant="body">{t('sanCare.care.from', { name: from })}</Text>}
      {!!to && <Text variant="body" weight="600">{from ? t('sanCare.care.to', { name: to }) : to}</Text>}
      {!!place && <Text variant="caption" tone="muted">{t('sanCare.care.place', { place })}</Text>}
      {!!a.referral_note && <MoreText text={t('sanCare.care.note', { text: a.referral_note })} variant="caption" tone="muted" />}
      {!!a.diagnosis && <MoreText text={a.diagnosis} variant="caption" />}
    </View>
  );
}

function ProcRow({ p }: { p: CareProcedure }) {
  const { t } = useTranslation();
  return (
    <View style={styles.item} testID={`care-proc-${p.id}`}>
      <View style={styles.head}>
        <View style={styles.flex}><MoreText text={p.name} variant="heading" /></View>
        <Badge label={t(`sanatorium.procStatus.${p.status}`)} tone={procTone(p.status)} />
      </View>
      <ProgressBar value={p.sessions_total ? p.sessions_done / p.sessions_total : 0} />
      <Text variant="caption" tone="muted">{[t('sanCare.care.sessions', { done: p.sessions_done, total: p.sessions_total }), procTime(p, t), p.place ? t('sanCare.care.place', { place: p.place }) : null, procWho(p)].filter(Boolean).join(' · ')}</Text>
      {!!p.notes && <MoreText text={t('sanCare.care.note', { text: p.notes })} variant="caption" tone="muted" />}
      {(p.sessions ?? []).map((s, i) => (
        <Text key={`${s.starts_at}-${i}`} variant="caption" testID={`care-session-${p.id}-${i}`}>
          {[dayjs(s.starts_at).format('DD.MM HH:mm'), sessionPlace(s), s.status].filter(Boolean).join(' · ')}
        </Text>
      ))}
    </View>
  );
}

function Path({ p }: { p: CarePath }) {
  const { t, i18n } = useTranslation();
  const lang = textLang(i18n.language);
  const steps = p.steps ?? [];
  const visits = p.appointments ?? [];
  const procs = p.procedures ?? [];
  return (
    <View style={styles.stack} testID="care-path">
      <Card>
        <Text variant="title">{p.guest?.full_name}</Text>
        <PhoneLink phone={p.guest?.phone} />
        <Text variant="caption" tone="muted">
          {[p.room_number ? `${t('sanCare.care.room')} ${p.room_number}` : null, `${fmtDate(p.planned_from)} — ${fmtDate(p.planned_to)}`, p.doctor?.full_name ? `${t('sanCare.care.doctor')}: ${p.doctor.full_name}` : null, p.nurse?.full_name ? `${t('sanCare.care.nurse')}: ${p.nurse.full_name}` : null].filter(Boolean).join(' · ')}
        </Text>
        {!!p.totals && (
          <Text variant="label" testID="care-totals">
            {[t('sanCare.care.visits', { done: p.totals.visits_done, total: p.totals.visits }), t('sanCare.care.sessionsTotal', { done: p.totals.sessions_done, total: p.totals.sessions })].join(' · ')}
          </Text>
        )}
      </Card>
      {steps.length > 0 && (
        <>
          <SectionHeader title={t('sanCare.care.steps')} />
          <Card testID="care-steps">
            <RouteStepper steps={steps} />
            {steps.filter((s) => STAFF_STEPS.includes(s.key) && stepText(s, lang)).map((s) => <Text key={s.key} variant="caption" tone="muted">{`${stepTitle(s, lang)}: ${stepText(s, lang)}`}</Text>)}
          </Card>
        </>
      )}
      <SectionHeader title={t('sanCare.care.referrals')} />
      {visits.length === 0 && <EmptyState title={t('sanCare.care.empty')} />}
      {visits.length > 0 && <Card testID="care-visits">{visits.map((a) => <VisitRow key={a.id} a={a} />)}</Card>}
      {procs.length > 0 && (
        <>
          <SectionHeader title={t('sanCare.care.treatments')} />
          <Card testID="care-procs">{procs.map((x) => <ProcRow key={x.id} p={x} />)}</Card>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  item: { paddingVertical: 8, gap: 2 },
});
