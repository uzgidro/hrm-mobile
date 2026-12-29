// Who carries a treatment out: the specialty (massage) and, if it matters, one of its specialists. Without a name the
// guest waits in the queue of the whole specialty.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Text } from '@/ui';
import { specialtiesQuery, staffRoleQuery } from '../api/queries';
import type { People, Plan } from '../utils/ownLists';
import { ChoiceField } from './forms';

/** Active specialties and the people who work in them. A specialty nobody works in would be a queue that no one sees. */
export function useSpecialists(enabled = true) {
  const quiet = { meta: { skipErrorToast: true } };
  const specs = useQuery({ ...specialtiesQuery(enabled), ...quiet });
  const staff = useQuery({ ...staffRoleQuery('doctor', enabled), ...quiet });
  const loaded = !!specs.data && !!staff.data;
  const list = (specs.data ?? []).filter((s) => s.is_active !== false);
  const of = (id: number | null | undefined) =>
    id ? (staff.data ?? []).filter((d) => d.is_active !== false && (d.specialty_ids ?? (d.specialty_id ? [d.specialty_id] : [])).includes(id)) : [];
  const people: People = { specialty: (id) => list.find((s) => s.id === id)?.name, doctor: (id) => staff.data?.find((d) => d.id === id)?.full_name };
  return {
    ...people,
    list, of,
    loading: enabled && (specs.isPending || staff.isPending),
    /** A remembered specialty nobody works in any more is not sent: the server would refuse it. */
    keep: (id?: number | null): number | null => (id && (!loaded || (list.some((s) => s.id === id) && of(id).length > 0)) ? id : null),
  };
}
export type Specialists = ReturnType<typeof useSpecialists>;

export function SpecialistFields({ value, onChange, people, anyone = true, testID }: {
  value: Plan;
  onChange: (p: Pick<Plan, 'specialtyId' | 'doctorId'>) => void;
  people: Specialists;
  /** Offer one specialist by name too (not in the own list: it remembers the specialty only). */
  anyone?: boolean;
  testID: string;
}) {
  const { t } = useTranslation();
  const specialty = people.keep(value.specialtyId);
  const staff = people.of(specialty);
  return (
    <View style={styles.box} testID={testID}>
      <ChoiceField
        label={t('sanVisit.specialty')}
        value={specialty}
        noneLabel={t('sanVisit.noSpecialty')}
        loading={people.loading}
        options={people.list.map((s) => {
          const nobody = people.of(s.id).length === 0;
          return { value: s.id, label: s.name, disabled: nobody, sub: nobody ? t('sanVisit.noStaff') : undefined };
        })}
        onChange={(v) => onChange({ specialtyId: v, doctorId: null })}
        testID={`${testID}-specialty`}
      />
      {!!value.specialtyId && !specialty && <Text variant="caption" tone="danger" testID={`${testID}-gone`}>{t('sanVisit.noStaff')}</Text>}
      {anyone && !!specialty && (
        <>
          <ChoiceField
            label={t('sanVisit.specialist')}
            value={value.doctorId ?? null}
            noneLabel={t('sanVisit.anyone')}
            loading={people.loading}
            options={staff.map((d) => ({ value: d.id, label: d.full_name ?? `#${d.id}`, sub: d.cabinet ?? undefined }))}
            onChange={(v) => onChange({ specialtyId: specialty, doctorId: v })}
            testID={`${testID}-doctor`}
          />
          {!value.doctorId && <Text variant="caption" tone="muted">{t('sanVisit.specialtySeen')}</Text>}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ box: { gap: 6 } });
