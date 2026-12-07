// «Korporativ KPI» (web v2 KpiCorporateTab): company / branch indicators evaluated per quarter as
// plan / fact / percent. Laid out after Verifix: «KPI ro'yxati» = КПЭ list, «Ko'rsatkich turlari» =
// indicator types (managers only), «Filiallar kesimi» = the document's branches x indicators table.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { getApiErrorMessage } from '@/api/errors';
import { downloadAndSave } from '@/lib/saveFile';
import { useNavSettings } from '@/lib/navSettings';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/store/authStore';
import { canAccessPage } from '@/utils/roles';
import { AccessDenied } from '@/components/AccessDenied';
import { EmptyState, ErrorState, IconButton, LoadingView, PageHeader, Screen, Segmented, Text } from '@/ui';
import { KPI_CORPORATE_EXPORT } from '@/api/urls';
import { corporateAccessQuery, corporateGridQuery } from '../api/queries';
import { currentPeriod, xlsxName, type ListRow } from '../utils';
import type { CorporatePeriod } from '../types';
import { CorporateCatalog } from '../components/CorporateCatalog';
import { CorporateList } from '../components/CorporateList';
import { CorporateMatrix } from '../components/CorporateMatrix';
import { PeriodPicker } from '../components/shared';
import { ValueSheet } from '../components/ValueSheet';

type View_ = 'list' | 'matrix' | 'catalog';

export default function KpiCorporateScreen() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  useNavSettings();
  const kpiOn = canAccessPage(user, 'kpi');
  const access = useQuery(corporateAccessQuery(kpiOn));
  const allowed = kpiOn && !!access.data?.view;

  const [period, setPeriod] = useState<CorporatePeriod>(() => currentPeriod());
  const [view, setView] = useState<View_>('list');
  const [editing, setEditing] = useState<ListRow | null>(null);
  const [exporting, setExporting] = useState(false);
  // The grid carries the server's own edit / manage verdict (the access probe only opens the module).
  const grid = useQuery(corporateGridQuery(period.year, period.quarter, allowed));
  const canManage = !!grid.data?.can_manage;
  const shown: View_ = view === 'catalog' && !canManage ? 'list' : view;

  if (!kpiOn) return <AccessDenied title={t('kpiCorp.title')} />;
  if (access.isLoading) {
    return (
      <Screen scroll={false}>
        <PageHeader title={t('kpiCorp.title')} />
        <LoadingView />
      </Screen>
    );
  }
  if (access.isError && (access.error as { response?: { status?: number } })?.response?.status !== 403) {
    return (
      <Screen scroll={false}>
        <PageHeader title={t('kpiCorp.title')} />
        <ErrorState title={t('kpiCorp.loadError')} message={getApiErrorMessage(access.error)} onRetry={() => void access.refetch()} />
      </Screen>
    );
  }
  if (!allowed) {
    return (
      <Screen scroll={false}>
        <PageHeader title={t('kpiCorp.title')} />
        <EmptyState title={t('common.pageNoAccess')} message={t('common.pageNoAccessHint')} pose="sad" />
      </Screen>
    );
  }

  const doExport = async () => {
    setExporting(true);
    try {
      const res = await downloadAndSave(
        { url: KPI_CORPORATE_EXPORT, params: { year: period.year, quarter: period.quarter } },
        xlsxName(period),
      );
      if (res === 'saved') toast.success(t('kpiCorp.exported'));
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('kpiCorp.exportFailed')));
    } finally {
      setExporting(false);
    }
  };

  const openReport = () =>
    router.push({
      pathname: '/hisobot',
      params: { code: 'kpi_corporate', year: String(period.year), quarter: String(period.quarter) },
    });

  const data = grid.data;
  return (
    <Screen scroll={false} testID="kpi-corporate-screen">
      <PageHeader
        title={t('kpiCorp.title')}
        right={
          // A stakeholder-only user gets 403 on reports and export — hide both.
          data?.can_report === false ? undefined : (
          <View style={styles.right}>
            <IconButton icon="chart" accessibilityLabel={t('kpiCorp.report')} onPress={openReport} testID="corp-report" />
            <IconButton
              icon="arrowDown"
              accessibilityLabel={t('kpiCorp.export')}
              onPress={() => void doExport()}
              disabled={exporting}
              testID="corp-export"
            />
          </View>
          )
        }
      />
      <View style={styles.controls}>
        <Segmented
          testID="corp-view"
          value={shown}
          onChange={setView}
          options={[
            { value: 'list' as View_, label: t('kpiCorp.viewList') },
            { value: 'matrix' as View_, label: t('kpiCorp.viewMatrix') },
            ...(canManage ? [{ value: 'catalog' as View_, label: t('kpiCorp.viewCatalog') }] : []),
          ]}
        />
        {shown !== 'catalog' && (
          <>
            <PeriodPicker value={period} onChange={setPeriod} />
            {data && (
              <Text variant="caption" tone="muted" testID="corp-period-dates">
                {`${dayjs(data.period_start).format('DD.MM.YYYY')} — ${dayjs(data.period_end).format('DD.MM.YYYY')}`}
              </Text>
            )}
          </>
        )}
      </View>
      <View style={styles.body}>
        {shown === 'catalog' ? (
          <CorporateCatalog />
        ) : shown === 'matrix' ? (
          <CorporateMatrix grid={grid} onEdit={setEditing} />
        ) : (
          <CorporateList period={period} grid={grid} onEdit={setEditing} />
        )}
      </View>
      {editing && <ValueSheet key={editing.id} row={editing} grid={data} onClose={() => setEditing(null)} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  right: { flexDirection: 'row' },
  controls: { gap: 8, paddingBottom: 8 },
  body: { flex: 1 },
});
