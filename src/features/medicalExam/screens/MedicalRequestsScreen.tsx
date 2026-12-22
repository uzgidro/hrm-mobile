// «Ko'rik so'rovlari» — a branch's HR asks the clinic to examine the whole branch; the clinic desk
// accepts it with the days and the hour (everyone is planned at once) or declines with a reason.
// The server decides who sees which requests and who may answer (`can_answer` / `can_cancel`).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/store/authStore';
import { Button, Card, EmptyState, ErrorState, LoadingView, PageHeader, Screen, Segmented } from '@/ui';
import { useCancelRequest } from '../api/mutations';
import { requestsQuery } from '../api/queries';
import { RequestCard } from '../components/requests/RequestCard';
import { AcceptSheet, RejectSheet, RequestFormSheet } from '../components/requests/RequestSheets';
import { freeBranches, type ExamRequest, type RequestFilter } from '../utils/requests';

export default function MedicalRequestsScreen() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const [filter, setFilter] = useState<RequestFilter>('');
  const allowedFlag = useAuthStore((s) => s.user?.medical_enabled === true && (s.user.medical_can_request === true || s.user.medical_can_answer === true));
  const q = useQuery({ ...requestsQuery(filter), enabled: allowedFlag });
  const cancel = useCancelRequest();
  const [asking, setAsking] = useState(false);
  const [accepting, setAccepting] = useState<ExamRequest | null>(null);
  const [rejecting, setRejecting] = useState<ExamRequest | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const allowed = user?.medical_enabled === true && (user.medical_can_request === true || user.medical_can_answer === true);
  if (!allowed) {
    return (
      <Screen scroll={false}>
        <PageHeader title={t('medicalRequest.title')} />
        <Card>
          <EmptyState title={t('medicalRequest.noAccess')} message={t('medicalRequest.noAccessHint')} />
        </Card>
      </Screen>
    );
  }

  const desk = q.data?.can_answer ?? false;
  const branches = q.data?.branches ?? [];
  const canAsk = user.medical_can_request === true && freeBranches(branches).length > 0;

  const doCancel = async (r: ExamRequest) => {
    const ok = await confirm({
      title: t('medicalRequest.cancelTitle'),
      message: t('medicalRequest.cancelHint', { branch: r.branch.name ?? '' }),
      confirmLabel: t('medicalRequest.cancel'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    setCancellingId(r.id);
    try {
      await cancel.mutateAsync(r.id);
      toast.success(t('medicalRequest.cancelledToast'));
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('errors.generic')));
    } finally {
      setCancellingId(null);
    }
  };

  const header = (
    <PageHeader
      title={t('medicalRequest.title')}
      subtitle={t(desk ? 'medicalRequest.subtitleDesk' : 'medicalRequest.subtitleHr')}
    />
  );

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()} testID="medreq-screen">
      {header}
      {user.medical_can_request === true && (
        <Button testID="medreq-new" label={t('medicalRequest.new')} icon="plus" full disabled={!canAsk} onPress={() => setAsking(true)} />
      )}
      <View style={[styles.tabs, user.medical_can_request === true && styles.tabsBelow]}>
        <Segmented<RequestFilter>
          testID="medreq-filter"
          value={filter}
          onChange={setFilter}
          options={[
            { value: '', label: t('medicalRequest.filterAll') },
            { value: 'new', label: t('medicalRequest.status_new') },
            { value: 'accepted', label: t('medicalRequest.status_accepted') },
            { value: 'rejected', label: t('medicalRequest.status_rejected') },
          ]}
        />
      </View>
      {q.isPending ? (
        <LoadingView />
      ) : q.isError ? (
        <ErrorState message={getApiErrorMessage(q.error, t('errors.generic'))} onRetry={() => void q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <Card>
          <EmptyState title={t('medicalRequest.emptyTitle')} message={t(desk ? 'medicalRequest.emptyDesk' : 'medicalRequest.emptyHr')} />
        </Card>
      ) : (
        <View style={styles.list} testID="medreq-list">
          {q.data.items.map((r) => (
            <RequestCard key={r.id} request={r} cancelling={cancellingId === r.id} onAccept={setAccepting} onReject={setRejecting} onCancel={(x) => void doCancel(x)} />
          ))}
        </View>
      )}
      <RequestFormSheet visible={asking} branches={branches} onClose={() => setAsking(false)} />
      <AcceptSheet request={accepting} onClose={() => setAccepting(null)} />
      <RejectSheet request={rejecting} onClose={() => setRejecting(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { marginBottom: 12 },
  tabsBelow: { marginTop: 12 },
  list: { gap: 12, paddingBottom: 24 },
});
