// The first card of people whose work is on their feet: a nurse, a doctor, sanatorium staff.
// Each says where the day stands and opens the next step.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { router, type Href } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { Avatar, Card, GroupedList, HeroCard, IconCircle, ListRow, PeopleRow, Skeleton, type HeroAction } from '@/ui';
import { healthRosterQuery } from '@/features/health/api/queries';
import { useHealthBranch } from '@/features/health/hooks/useHealthBranch';
import { rosterCounts } from '@/features/health/utils/health';
import { queueQuery } from '@/features/medicalExam/api/queries';
import { dashboardQuery } from '@/features/sanatorium/api/queries';
import { canSanWrite, hasSanRole } from '@/features/sanatorium/utils/sanatorium';
import { percent } from '../../utils/homeFacts';
import { givenName } from '../../utils/shiftProgress';
import { BlockError } from '../blockState';

const PEOPLE_SHOWN = 3;
const go = (href: string | Href) => () => router.push(href as Href);
const shortName = (name?: string | null) => givenName(name) || '—';
const HeroSkeleton = () => <Skeleton height={210} radius={30} />;

export function HealthBlock() {
  const { t } = useTranslation();
  const { branchId } = useHealthBranch({ withPicker: false });
  const q = useQuery(healthRosterQuery(branchId, dayjs().format('YYYY-MM-DD')));
  const label = t('health.title');
  if (q.isError) return <BlockError title={label} onRetry={() => void q.refetch()} />;
  if (q.isPending) return <HeroSkeleton />;
  const n = rosterCounts(q.data);
  const waiting = q.data.filter((r) => !r.status);
  const pct = percent(n.checked, n.total);
  return (
    <View style={styles.stack}>
      <HeroCard
        testID="health-home-card"
        label={label}
        value={n.total > 0 ? `${n.checked} / ${n.total}` : undefined}
        title={n.total > 0 ? undefined : t('dashboard.facts.healthEmpty')}
        sub={n.total === 0 ? undefined : n.unchecked > 0 ? t('dashboard.facts.healthWaiting', { count: n.unchecked }) : t('dashboard.facts.healthDone')}
        ring={n.total > 0 ? { value: pct / 100, text: `${pct}%` } : undefined}
        actions={[
          {
            label: n.unchecked > 0 ? t('dashboard.facts.healthGo') : t('dashboard.facts.healthOpen'),
            onPress: go('/sogliq-korigi'),
            testID: 'health-open',
          },
        ]}
      />
      {waiting.length > 0 ? (
        <Card title={t('dashboard.facts.queue')} action={{ label: t('common.all'), onPress: go('/sogliq-korigi') }}>
          <PeopleRow
            people={waiting.slice(0, PEOPLE_SHOWN).map((r) => ({
              id: r.employee_id,
              name: r.legal_name ?? '—',
              short: shortName(r.legal_name),
              photo: r.photo_path,
              thumb: r.photo_thumb_path,
              sub: r.position ?? undefined,
              onPress: go('/sogliq-korigi'),
            }))}
          />
        </Card>
      ) : null}
    </View>
  );
}

export function DoctorBlock() {
  const { t } = useTranslation();
  const q = useQuery(queueQuery());
  const label = t('dashboard.blocks.doctor');
  if (q.isPending) return <HeroSkeleton />;
  if (q.isError) return <BlockError title={label} onRetry={() => void q.refetch()} />;
  const items = q.data.items ?? [];
  const now = items.find((i) => i.status === 'present');
  const waiting = items.filter((i) => i.status === 'waiting');
  const passed = (i: (typeof items)[number]) =>
    i.stations_total ? t('dashboard.facts.stations', { done: i.stations_done ?? 0, total: i.stations_total }) : undefined;
  const desk: HeroAction = { label: t('dashboard.facts.doctorDesk'), onPress: go('/doctor-desk'), testID: 'doctor-desk' };
  const scan: HeroAction = { label: t('dashboard.facts.doctorScan'), onPress: go('/doctor-scan'), icon: 'qr', testID: 'doctor-scan' };
  return (
    <View style={styles.stack}>
      {now ? (
        <HeroCard
          testID="card-doctor"
          label={t('dashboard.facts.doctorNow')}
          title={now.employee.legal_name ?? '—'}
          sub={passed(now)}
          aside={<Avatar name={now.employee.legal_name ?? ''} thumb={now.employee.photo_thumb_path} size={58} />}
          actions={[
            { label: t('dashboard.facts.doctorCard'), onPress: go({ pathname: '/doctor-patient', params: { id: String(now.employee.id) } } as Href), testID: 'doctor-patient' },
            scan,
            desk,
          ]}
        />
      ) : (
        <HeroCard
          testID="card-doctor"
          label={label}
          title={q.data.campaign ? t('dashboard.facts.doctorNobody') : t('dashboard.facts.doctorNoCampaign')}
          sub={waiting.length > 0 ? t('dashboard.facts.doctorWaiting', { count: waiting.length }) : undefined}
          icon="qr"
          actions={[scan, desk]}
        />
      )}
      {waiting.length > 0 ? (
        <Card title={t('dashboard.facts.queue')} action={{ label: t('common.all'), onPress: go('/doctor-desk') }}>
          <PeopleRow
            people={waiting.slice(0, PEOPLE_SHOWN).map((i) => ({
              id: i.station_id,
              name: i.employee.legal_name ?? '—',
              short: shortName(i.employee.legal_name),
              thumb: i.employee.photo_thumb_path,
              sub: passed(i),
              onPress: go('/doctor-desk'),
            }))}
          />
        </Card>
      ) : null}
    </View>
  );
}

export function SanatoriumBlock() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const q = useQuery(dashboardQuery());
  const label = t('sanatorium.title');
  if (q.isPending) return <HeroSkeleton />;
  if (q.isError) return <BlockError title={label} onRetry={() => void q.refetch()} />;
  const s = q.data.stats ?? {};
  // A doctor or a nurse of the sanatorium lives by appointments, everyone else by arrivals.
  const medical = hasSanRole(user, 'doctor', 'nurse') && !hasSanRole(user, 'registrar', 'room_keeper') && s.appointments_today != null;
  const known = (key: string, text: string) => (s[key] == null ? [] : [{ value: s[key], label: text }]);
  const actions: HeroAction[] = [];
  if (canSanWrite(user, 'registrar')) actions.push({ label: t('dashboard.facts.sanArrive'), onPress: go('/sanatorium-arrive'), testID: 'san-arrive' });
  if (hasSanRole(user, 'registrar', 'room_keeper')) actions.push({ label: t('sanatorium.rooms'), onPress: go('/sanatorium-rooms'), testID: 'san-rooms' });
  if (actions.length === 0) actions.push({ label: t('dashboard.facts.sanOpen'), onPress: go('/sanatorium'), testID: 'san-open' });
  const beds = s.total_beds ?? 0;
  const arrivals = medical ? [] : (q.data.arrivals ?? []).slice(0, PEOPLE_SHOWN);
  return (
    <View style={styles.stack}>
      <HeroCard
        testID="sanatorium-home-card"
        label={medical ? t('sanatorium.stats.appointments_today') : t('sanatorium.stats.arrivals_today')}
        value={(medical ? s.appointments_today : s.arrivals_today) ?? '—'}
        unit={medical ? undefined : t('dashboard.facts.guests', { count: s.arrivals_today ?? 0 })}
        icon="sun"
        bar={
          beds > 0 && s.occupied_beds != null
            ? {
                value: s.occupied_beds / beds,
                start: t('dashboard.facts.bedsTaken', { pct: percent(s.occupied_beds, beds) }),
                end: s.free_beds != null ? t('dashboard.facts.bedsFree', { n: s.free_beds }) : undefined,
              }
            : undefined
        }
        cols={[
          ...(medical ? known('appointments_done', t('sanatorium.stats.appointments_done')) : known('departures_today', t('sanatorium.stats.departures_today'))),
          ...known('new_requests', t('sanatorium.stats.new_requests')),
          ...known('in_house', t('sanatorium.stats.in_house')),
        ]}
        actions={actions}
      />
      {arrivals.length > 0 ? (
        <GroupedList title={t('sanatorium.arrivalsToday')} more={{ label: t('common.all'), onPress: go('/sanatorium') }}>
          {arrivals.map((x) => (
            <ListRow
              key={x.id}
              title={x.guest?.full_name ?? '—'}
              subtitle={x.room ? `${t('sanatorium.room')} ${x.room.number}` : t('sanatorium.noRoom')}
              left={<IconCircle icon="guest" />}
              chevron
              onPress={go({ pathname: '/sanatorium-stay', params: { id: String(x.id) } } as Href)}
            />
          ))}
        </GroupedList>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
