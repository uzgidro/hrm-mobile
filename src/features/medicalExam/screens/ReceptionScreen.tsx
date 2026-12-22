// Reception desk (web v2 «Registratura»): scan or find a person, check them in, follow today's list.
// The chairman only reads the list; checking in needs `medical_reception`.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Modal } from '@/components/LockAwareModal';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AccessDenied } from '@/components/AccessDenied';
import { getApiErrorMessage } from '@/api/errors';
import { toast } from '@/lib/toast';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useAuthStore } from '@/store/authStore';
import {
  Avatar, Badge, Button, Card, EmptyState, ErrorState, IconButton, ListRow, LoadingView, PageHeader, Screen,
  SearchField, Segmented, Text,
} from '@/ui';
import { canAccessPage } from '@/utils/roles';
import { PATIENT_SEARCH_MIN } from '../api/queries';
import { receptionSearchQuery, todayQuery, useCheckIn } from '../api/reception';
import { CodeScanner } from '../components/CodeScanner';
import { RouteSheet } from '../components/RouteSheet';
import { apiErrorCode, classifyMedicalCode, normalizeMedicalCode } from '../utils/codes';
import { routeProgress, VISIT_STATUSES, visitTone, type Visit, type VisitStatus } from '../utils/medicalExam';
import { isExpected, personLine, searchAction, typedEmployeeCode, type CheckInBody, type DeskPerson } from '../utils/reception';

export default function ReceptionScreen() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const allowed = canAccessPage(user, 'medicalReception');
  const works = allowed && user?.medical_reception === true;

  const [term, setTerm] = useState('');
  const debounced = useDebouncedValue(term);
  const [status, setStatus] = useState<VisitStatus | ''>('');
  const [result, setResult] = useState<{ employee: DeskPerson; visit: Visit } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);

  const searching = works && term.trim().length >= PATIENT_SEARCH_MIN;
  const search = useQuery({ ...receptionSearchQuery(debounced), enabled: works && debounced.trim().length >= PATIENT_SEARCH_MIN });
  const today = useInfiniteQuery({ ...todayQuery(status), enabled: allowed });
  const check = useCheckIn();

  if (!allowed) return <AccessDenied title={t('medicalExam.reception.title')} />;

  const failText = (e: unknown, byCode: boolean) => {
    const code = apiErrorCode(e);
    const http = (e as { response?: { status?: number } }).response?.status;
    if (code === 'medical_no_open_campaign') return t('medicalExam.reception.noCampaign');
    if (code === 'medical_qr_invalid') return t('medicalExam.reception.qrInvalid');
    if (byCode && http === 404) return t('medicalExam.reception.qrNotFound');
    return getApiErrorMessage(e, t('errors.generic'));
  };

  const run = async (body: CheckInBody) => {
    const byCode = 'qr' in body;
    try {
      const r = await check.mutateAsync(body);
      setResult(r);
      setScanning(false);
      setTerm('');
    } catch (e) {
      if (scanning) setScanMessage(failText(e, byCode));
      else toast.error(failText(e, byCode));
    }
  };

  const onCode = (raw: string) => {
    const kind = classifyMedicalCode(raw);
    if (kind !== 'employee') {
      setScanMessage(t(kind === 'door' ? 'medicalExam.reception.doorCode' : 'medicalExam.reception.qrInvalid'));
      return;
    }
    void run({ qr: normalizeMedicalCode(raw)! });
  };

  const openScanner = () => {
    setScanMessage(null);
    setScanning(true);
  };

  const submitTyped = () => {
    const qr = typedEmployeeCode(term);
    if (qr && !check.isPending) void run({ qr });
  };

  const busyId = check.isPending && check.variables && 'employee_id' in check.variables ? check.variables.employee_id : null;
  const checkInButton = (id: number, label: string, variant: 'primary' | 'soft') => (
    <Button
      testID={`check-in-${id}`}
      label={label}
      variant={variant}
      size="sm"
      loading={busyId === id}
      disabled={check.isPending}
      onPress={() => void run({ employee_id: id })}
    />
  );
  const statusBadge = (v: Visit) => <Badge label={t(`medicalExam.visitStatus.${v.status}`)} tone={visitTone(v.status)} />;

  const rows = today.data?.pages.flatMap((p) => p.items) ?? [];
  const counts = today.data?.pages[0]?.counts ?? {};
  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);

  return (
    <Screen
      refreshing={today.isRefetching && !today.isFetchingNextPage}
      onRefresh={() => void today.refetch()}
      testID="reception-screen"
    >
      <PageHeader title={t('medicalExam.reception.title')} subtitle={t('medicalExam.reception.subtitle')} />
      <View style={styles.stack}>
        {result && (
          <Card title={t('medicalExam.reception.checkedIn')} icon="check" tint="green" testID="check-in-result">
            <View style={styles.inner}>
              <ListRow
                title={result.employee.legal_name || `#${result.employee.id}`}
                subtitle={personLine(result.employee)}
                left={<Avatar name={result.employee.legal_name || '?'} thumb={result.employee.photo_thumb_path} size={48} />}
                titleLines={2}
              />
              <View style={styles.badges}>
                {statusBadge(result.visit)}
                {result.visit.walk_in && <Badge label={t('medicalExam.reception.walkIn')} tone="info" />}
              </View>
              <RouteSheet stations={result.visit.stations ?? []} />
              <Button testID="next-person" label={t('medicalExam.reception.nextPerson')} variant="soft" full onPress={() => setResult(null)} />
            </View>
          </Card>
        )}

        {works && (
          <>
            <Button testID="reception-scan" label={t('medicalExam.reception.scan')} icon="camera" size="lg" full onPress={openScanner} />
            <Card title={t('medicalExam.reception.searchTitle')} icon="search" tint="drop">
              <View style={styles.inner}>
                <SearchField
                  testID="reception-search"
                  value={term}
                  onChangeText={setTerm}
                  onSubmit={submitTyped}
                  placeholder={t('medicalExam.reception.searchPlaceholder')}
                />
                {searching && search.isPending && <LoadingView rows={2} />}
                {searching && search.isError && (
                  <ErrorState message={getApiErrorMessage(search.error, t('errors.generic'))} onRetry={() => void search.refetch()} />
                )}
                {searching && search.data?.length === 0 && (
                  <Text variant="body" tone="muted" testID="reception-search-empty">
                    {t('medicalExam.reception.searchEmpty')}
                  </Text>
                )}
                {searching &&
                  search.data?.map(({ employee: p, visit }) => {
                    const action = searchAction(visit);
                    return (
                      <View key={p.id} testID={`found-${p.id}`} style={styles.person}>
                        <ListRow
                          title={p.legal_name || `#${p.id}`}
                          subtitle={personLine(p)}
                          left={<Avatar name={p.legal_name || '?'} thumb={p.photo_thumb_path} size={40} />}
                          titleLines={2}
                        />
                        <View style={styles.actions}>
                          {visit ? statusBadge(visit) : <Text variant="caption" tone="muted">{t('medicalExam.reception.notOnList')}</Text>}
                          {action !== 'closed' &&
                            checkInButton(
                              p.id,
                              t(action === 'checkIn' ? 'medicalExam.reception.checkIn' : 'medicalExam.reception.showSheet'),
                              action === 'checkIn' ? 'primary' : 'soft',
                            )}
                        </View>
                      </View>
                    );
                  })}
              </View>
            </Card>
          </>
        )}

        <Card title={t('medicalExam.reception.todayTitle')} icon="users" tint="green">
          <View style={styles.inner}>
            <Segmented<VisitStatus | ''>
              testID="today-filter"
              value={status}
              onChange={setStatus}
              options={[
                { value: '', label: t('medicalExam.reception.all'), count: total },
                ...VISIT_STATUSES.map((s) => ({ value: s, label: t(`medicalExam.visitStatus.${s}`), count: counts[s] ?? 0 })),
              ]}
            />
            {today.isPending && <LoadingView rows={3} />}
            {today.isError && !today.data && (
              <ErrorState message={getApiErrorMessage(today.error, t('errors.generic'))} onRetry={() => void today.refetch()} />
            )}
            {today.data && rows.length === 0 && (
              <EmptyState title={t('medicalExam.reception.todayEmpty')} message={t('medicalExam.reception.todayEmptyHint')} />
            )}
            {rows.map(({ employee: p, visit }) => {
              const progress = visit ? routeProgress(visit) : null;
              return (
                <View key={p.id} testID={`today-${p.id}`} style={styles.person}>
                  <ListRow
                    title={p.legal_name || `#${p.id}`}
                    subtitle={personLine(p)}
                    left={<Avatar name={p.legal_name || '?'} thumb={p.photo_thumb_path} size={40} />}
                    titleLines={2}
                  />
                  <View style={styles.actions}>
                    {visit && statusBadge(visit)}
                    {visit?.walk_in && <Badge label={t('medicalExam.reception.walkIn')} tone="info" />}
                    {!!progress?.total && (
                      <Text variant="caption" tone="muted">
                        {t('medicalExam.reception.progress', progress)}
                      </Text>
                    )}
                    {works && isExpected(visit) && checkInButton(p.id, t('medicalExam.reception.checkIn'), 'primary')}
                  </View>
                </View>
              );
            })}
            {today.hasNextPage && (
              <Button
                testID="today-more"
                label={t('medicalExam.reception.more')}
                variant="soft"
                loading={today.isFetchingNextPage}
                onPress={() => void today.fetchNextPage()}
              />
            )}
          </View>
        </Card>
      </View>

      <Modal visible={scanning} animationType="slide" onRequestClose={() => setScanning(false)}>
        <Screen scroll={false} padded={false} edges={['top', 'bottom']}>
          <View style={styles.scanHead}>
            <Text variant="title" style={styles.flex}>
              {t('medicalExam.reception.scanTitle')}
            </Text>
            <IconButton icon="close" accessibilityLabel={t('medicalExam.reception.close')} onPress={() => setScanning(false)} />
          </View>
          {scanning && (
            <CodeScanner
              hint={t('medicalExam.reception.scanHint')}
              busy={check.isPending}
              message={scanMessage}
              onCode={onCode}
              onRetry={() => setScanMessage(null)}
            />
          )}
        </Screen>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12, paddingBottom: 24 },
  inner: { gap: 10 },
  person: { gap: 4, paddingBottom: 8 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  scanHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  flex: { flex: 1 },
});
