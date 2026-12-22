import { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import type { AxiosError } from 'axios';
import { EmptyState, ErrorState, LoadingView, PageHeader, Screen, Segmented } from '@/ui';
import { MonthNavigator } from '@/components/MonthNavigator';
import { getApiErrorMessage } from '@/api/errors';
import { useAuthStore } from '@/store/authStore';
import { managerDashboardQuery, myDashboardQuery } from '../api/queries';
import { dashboardViews } from '../dashboard/utils';
import { MeView } from '../dashboard/MeView';
import { ManagerView } from '../dashboard/ManagerView';

const status = (e: unknown) => (e as AxiosError | null)?.response?.status;

// «Umumiy ko‘rinish» (web KpiDashboardTab): a team view for people who oversee
// others and a personal one for everyone with an employee card.
export default function KpiDashboardScreen() {
  const { t } = useTranslation();
  const hasEmployee = useAuthStore((s) => !!s.user?.employee?.id);
  const [month, setMonth] = useState(() => dayjs().startOf('month'));
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const [requested, setRequested] = useState<'team' | 'me' | null>(null);

  const mgr = useQuery(managerDashboardQuery(month.format('YYYY-MM'), departmentId));
  const me = useQuery(myDashboardQuery(hasEmployee));
  const views = dashboardViews(mgr.data, me.data, requested);

  const loading = mgr.isLoading || (hasEmployee && me.isLoading);
  // 403 (no access) and 400 (no employee card) only hide their view.
  const failed = [mgr.error, me.error].find((e) => !!e && status(e) !== 403 && status(e) !== 400);
  const refetch = () => {
    mgr.refetch();
    if (hasEmployee) me.refetch();
  };

  return (
    <Screen refreshing={!loading && (mgr.isFetching || me.isFetching)} onRefresh={refetch}>
      <PageHeader title={t('kpi.dashTitle')} />
      {loading ? (
        <LoadingView />
      ) : failed ? (
        <ErrorState title={t('kpi.loadError')} message={getApiErrorMessage(failed)} onRetry={refetch} />
      ) : !views.view ? (
        <EmptyState title={t('kpi.dashNothing')} message={t('kpi.dashNothingHint')} />
      ) : (
        <View style={styles.stack}>
          {views.team && views.me && (
            <Segmented
              value={views.view}
              onChange={setRequested}
              options={[
                { value: 'team', label: t('kpi.dashViewTeam') },
                { value: 'me', label: t('kpi.dashViewMe') },
              ]}
            />
          )}
          {views.view === 'team' ? (
            <>
              <MonthNavigator month={month} onChange={setMonth} />
              <ManagerView data={mgr.data!} departmentId={departmentId} onDepartment={setDepartmentId} />
            </>
          ) : (
            <MeView data={me.data!} />
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
