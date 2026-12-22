// One person for the head doctor: route sheet, this exam's records and the verdict.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AccessDenied } from '@/components/AccessDenied';
import { getApiErrorMessage } from '@/api/errors';
import { CheckupFiles } from '@/features/medical/components/CheckupFiles';
import { useAuthStore } from '@/store/authStore';
import { Avatar, Badge, Button, Card, ErrorState, ListRow, LoadingView, PageHeader, Screen, Text } from '@/ui';
import { canAccessPage } from '@/utils/roles';
import { headVisitQuery } from '../api/head';
import { patientCardQuery } from '../api/queries';
import { CheckupCard } from '../components/CheckupCard';
import { SendBackSheet, SkipSheet } from '../components/head/HeadSheets';
import { Verdict } from '../components/head/Verdict';
import { RouteSheet } from '../components/RouteSheet';
import { headActions, splitRecords, type HeadCheckup } from '../utils/head';
import { sortCheckups, visitTone, type Station } from '../utils/medicalExam';
import { personLine } from '../utils/reception';

export default function HeadVisitScreen() {
  const { t } = useTranslation();
  const id = Number(useLocalSearchParams<{ id?: string }>().id) || 0;
  const user = useAuthStore((s) => s.user);
  const allowed = canAccessPage(user, 'medicalHead');
  const canDecide = allowed && user?.is_med_head === true;
  const q = useQuery({ ...headVisitQuery(id), enabled: allowed && id > 0 });
  const employeeId = q.data?.employee.id ?? 0;
  // Opening the card is journalled by the server, so it is read once and kept.
  const card = useQuery({ ...patientCardQuery(employeeId), enabled: allowed && employeeId > 0, staleTime: Infinity });
  const [skipping, setSkipping] = useState<Station | null>(null);
  const [sendingBack, setSendingBack] = useState(false);
  const [showOlder, setShowOlder] = useState(false);

  if (!allowed) return <AccessDenied title={t('medicalExam.head.title')} />;

  if (!q.data) {
    return (
      <Screen scroll={false}>
        <PageHeader title={t('medicalExam.head.title')} />
        {q.isError || !id ? (
          <ErrorState message={q.error ? getApiErrorMessage(q.error, t('errors.generic')) : undefined} onRetry={() => void q.refetch()} />
        ) : (
          <LoadingView rows={4} />
        )}
      </Screen>
    );
  }

  const { employee: p, visit } = q.data;
  const actions = headActions(visit, canDecide);
  const { current, older } = splitRecords(visit, sortCheckups(card.data?.checkups) as HeadCheckup[]);
  const record = (c: HeadCheckup) => (
    <View key={c.id} style={styles.record}>
      <CheckupCard checkup={c} />
      <CheckupFiles checkup={{ ...c, files: c.files ?? [] } as never} isDoctor={false} />
    </View>
  );

  return (
    <Screen
      refreshing={q.isRefetching}
      onRefresh={() => {
        void q.refetch();
        void card.refetch();
      }}
      testID="head-visit-screen"
    >
      <PageHeader title={t('medicalExam.head.title')} />
      <View style={styles.stack}>
        <Card>
          <ListRow
            title={p.legal_name || `#${p.id}`}
            titleLines={2}
            subtitle={personLine(p)}
            left={<Avatar name={p.legal_name || '?'} thumb={p.photo_thumb_path} size={52} />}
            below={<Badge label={t(`medicalExam.visitStatus.${visit.status}`)} tone={visitTone(visit.status)} />}
          />
          {!!visit.return_note && (
            <Text variant="label" tone="muted">
              {t('medicalExam.head.returnNote')}: {visit.return_note}
            </Text>
          )}
        </Card>

        <Card title={t('medicalExam.head.routeSheet')} icon="checklist" tint="drop">
          <View style={styles.inner}>
            {visit.stations?.length ? (
              <RouteSheet
                stations={visit.stations}
                renderActions={(s) =>
                  actions.skip(s) ? (
                    <Button testID={`skip-${s.id}`} label={t('medicalExam.head.skip')} variant="soft" onPress={() => setSkipping(s)} />
                  ) : null
                }
              />
            ) : (
              <Text variant="body" tone="muted">
                {t('medicalExam.head.routeEmpty')}
              </Text>
            )}
            {actions.sendBack && (
              <Button testID="send-back" label={t('medicalExam.head.sendBack')} variant="soft" full onPress={() => setSendingBack(true)} />
            )}
          </View>
        </Card>

        <Card title={t('medicalExam.head.records')} icon="search" tint="drop">
          <View style={styles.inner}>
            {card.isPending && <LoadingView rows={2} />}
            {card.isError && (
              <ErrorState message={getApiErrorMessage(card.error, t('errors.generic'))} onRetry={() => void card.refetch()} />
            )}
            {card.data && current.length === 0 && (
              <Text variant="body" tone="muted">
                {t('medicalExam.head.recordsNone')}
              </Text>
            )}
            {current.map(record)}
            {older.length > 0 && (
              <Button
                testID="older-records"
                label={t('medicalExam.head.older', { n: older.length })}
                variant="ghost"
                onPress={() => setShowOlder((v) => !v)}
              />
            )}
            {showOlder && older.map(record)}
          </View>
        </Card>

        <Verdict key={`${visit.id}-${visit.status}`} visit={visit} canDecide={canDecide} />
      </View>

      <SkipSheet station={skipping} onClose={() => setSkipping(null)} />
      <SendBackSheet
        visit={visit}
        visible={sendingBack}
        onClose={() => setSendingBack(false)}
        onDone={() => {
          setSendingBack(false);
          router.back();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12, paddingBottom: 24 },
  inner: { gap: 10 },
  record: { gap: 6 },
});
