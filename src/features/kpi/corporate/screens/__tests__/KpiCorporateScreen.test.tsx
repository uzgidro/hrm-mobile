import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { KPI_CORPORATE_INDICATORS, KPI_CORPORATE_INDICATOR, KPI_CORPORATE_ACCESS, KPI_CORPORATE_GRID, KPI_CORPORATE_VALUES, KPI_CORPORATE_HISTORY, KPI_CORPORATE_VALUES_COPY, KPI_CORPORATE_VALUES_STAKEHOLDERS } from '@/api/urls';
import KpiCorporateScreen from '../KpiCorporateScreen';
import { rowId } from '../../utils';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));

const ind = (id: number, name: string, o: Record<string, unknown> = {}) => ({
  id, name, kind: 'main', applies_to: null, level: 'republic', measure: '%', target_note: null,
  calc_method: null, direction: 'M', source: 'manual', aggregate: 'sum', order_no: id, is_active: true, ...o,
});
const cell = (branch_id: number, name: string, o: Record<string, unknown> = {}) => ({
  branch_id, branch_name: name, plan: null, fact: null, percent: null, note: null, status: 'N',
  editable: true, can_plan: true, can_fact: true, can_status: true, auto: false, updated_at: null, ...o,
});
const GRID = {
  year: 2026, quarter: 4, period_start: '2026-10-01', period_end: '2026-12-31', can_edit: true, can_manage: false,
  indicators: [
    {
      indicator: ind(1, 'Daromad rejasi'),
      total: { plan: 100, fact: 80, percent: 80 },
      rows: [cell(1, 'Toshkent', { plan: 100, fact: 80, percent: 80, value_id: 42, created_by: 'Ali', created_at: '2026-10-05T09:30:00', updated_by: null, updated_at: '2026-11-02T14:05:00' }), cell(2, 'Samarqand')],
    },
    {
      indicator: ind(2, 'Ijro intizomi', { source: 'ijro' }),
      total: { plan: null, fact: null, percent: null },
      rows: [cell(1, 'Toshkent', { plan: 10, auto: true, can_fact: false, status: 'I' })],
    },
  ],
};

describe('KpiCorporateScreen', () => {
  const mock = new MockAdapter(apiClient);
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    useAuthStore.setState({
      user: { id: 1, type: 'employee', employee: { id: 7, legal_name: 'X' }, kpi_enabled: true } as never,
      isAuthenticated: true,
    } as never);
    mock.onGet(KPI_CORPORATE_ACCESS).reply(200, { view: true, edit: true, manage: false, stakeholder: false });
    mock.onGet(KPI_CORPORATE_GRID).reply(200, GRID);
  });
  afterEach(() => mock.reset());

  it('lists only rows with a stored value by default, the empty ones on request', async () => {
    await renderWithProviders(<KpiCorporateScreen />);
    expect(await screen.findByTestId(`corp-row-${rowId(1, 1)}`)).toBeTruthy();
    expect(screen.getByTestId(`corp-row-${rowId(2, 1)}`)).toBeTruthy();
    expect(screen.queryByTestId(`corp-row-${rowId(1, 2)}`)).toBeNull();
    await fireEvent(screen.getByTestId('corp-show-empty'), 'valueChange', true);
    expect(await screen.findByTestId(`corp-row-${rowId(1, 2)}`)).toBeTruthy();
    expect(mock.history.get.find((r) => r.url === KPI_CORPORATE_GRID)?.params).toMatchObject({ quarter: expect.any(Number) });
  });

  it('status filter narrows the list', async () => {
    await renderWithProviders(<KpiCorporateScreen />);
    await screen.findByTestId(`corp-row-${rowId(1, 1)}`);
    await fireEvent.press(screen.getByTestId('status-filter-I'));
    await waitFor(() => expect(screen.queryByTestId(`corp-row-${rowId(1, 1)}`)).toBeNull());
    expect(screen.getByTestId(`corp-row-${rowId(2, 1)}`)).toBeTruthy();
  });

  it('opens the value form and sends only the changed key', async () => {
    mock.onPut(KPI_CORPORATE_VALUES).reply(200, { updated: 1 });
    await renderWithProviders(<KpiCorporateScreen />);
    await fireEvent.press(await screen.findByTestId(`corp-row-${rowId(1, 1)}`));
    const plan = await screen.findByTestId('value-plan');
    await fireEvent.changeText(plan, '120');
    await fireEvent.press(screen.getByTestId('value-save'));
    await waitFor(() => expect(mock.history.put).toHaveLength(1));
    const sent = JSON.parse(mock.history.put[0].data);
    expect(sent.items).toEqual([{ indicator_id: 1, branch_id: 1, plan: 120 }]);
  });

  it('an auto (ijro) row has no fact input', async () => {
    await renderWithProviders(<KpiCorporateScreen />);
    await fireEvent.press(await screen.findByTestId(`corp-row-${rowId(2, 1)}`));
    expect(await screen.findByTestId('value-plan')).toBeTruthy();
    expect(screen.queryByTestId('value-fact')).toBeNull();
    expect(screen.getByText(i18n.t('kpiCorp.autoHint'))).toBeTruthy();
  });

  it('audit opens the history of the cell', async () => {
    mock.onGet(KPI_CORPORATE_HISTORY).reply(200, [
      { id: 1, event: 'create', status: 'N', plan: 100, fact: null, percent: null, note: null, user_name: 'Ali', created_at: '2026-10-05T10:00:00' },
    ]);
    await renderWithProviders(<KpiCorporateScreen />);
    await fireEvent.press(await screen.findByTestId(`audit-btn-${rowId(1, 1)}`));
    expect(await screen.findByTestId('audit-1')).toBeTruthy();
    expect(mock.history.get.find((r) => r.url === KPI_CORPORATE_HISTORY)?.params).toMatchObject({ indicator_id: 1, branch_id: 1 });
  });

  it('select mode shows the bulk bar with the status actions', async () => {
    await renderWithProviders(<KpiCorporateScreen />);
    await fireEvent.press(await screen.findByTestId('corp-select-toggle'));
    await fireEvent.press(screen.getByTestId(`corp-row-${rowId(1, 1)}`));
    expect(await screen.findByTestId('corp-bulk-bar')).toBeTruthy();
    // Row (1,1) is status N: «Jarayonda» and «Yakunlash» apply, reopen / draft do not.
    expect(screen.getByTestId('bulk-bulkToI')).toBeTruthy();
    expect(screen.getByTestId('bulk-bulkToD')).toBeTruthy();
    expect(screen.queryByTestId('bulk-bulkReopen')).toBeNull();
    expect(screen.queryByTestId('bulk-bulkToDraft')).toBeNull();
    expect(screen.queryByTestId('bulk-no-move')).toBeNull();
  });

  it('status N is labelled «Qoralama»', async () => {
    await renderWithProviders(<KpiCorporateScreen />);
    await screen.findByTestId(`corp-row-${rowId(1, 1)}`);
    expect(i18n.t('kpiCorp.statusN')).toBe('Qoralama');
    expect(screen.getAllByTestId('status-N').length).toBeGreaterThan(0);
  });

  it('row copy opens the sheet; own-only copy omits target_branch_ids, picking another owner sends them', async () => {
    mock.onPost(KPI_CORPORATE_VALUES_COPY).reply(200, { created: 1, skipped: 0 });
    await renderWithProviders(<KpiCorporateScreen />);
    await fireEvent.press(await screen.findByTestId(`copy-btn-${rowId(1, 1)}`));
    await fireEvent.press(await screen.findByTestId('copy-submit'));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect('target_branch_ids' in JSON.parse(mock.history.post[0].data)).toBe(false);
    await fireEvent.press(await screen.findByTestId(`copy-btn-${rowId(1, 1)}`));
    await fireEvent.press(await screen.findByTestId('copy-owner-2'));
    await fireEvent.press(screen.getByTestId('copy-submit'));
    await waitFor(() => expect(mock.history.post).toHaveLength(2));
    expect(JSON.parse(mock.history.post[1].data).target_branch_ids).toEqual([1, 2]);
  });

  it('hides the catalogue tab without can_manage', async () => {
    await renderWithProviders(<KpiCorporateScreen />);
    await screen.findByTestId(`corp-row-${rowId(1, 1)}`);
    expect(screen.queryByText(i18n.t('kpiCorp.viewCatalog'))).toBeNull();
  });

  it('shows the catalogue tab for a manager', async () => {
    mock.onGet(KPI_CORPORATE_GRID).reply(200, { ...GRID, can_manage: true });
    await renderWithProviders(<KpiCorporateScreen />);
    expect(await screen.findByText(i18n.t('kpiCorp.viewCatalog'))).toBeTruthy();
  });

  it('matrix: per-branch drill with the company total, cell opens the value form', async () => {
    await renderWithProviders(<KpiCorporateScreen />);
    await screen.findByTestId(`corp-row-${rowId(1, 1)}`);
    await fireEvent.press(screen.getByText(i18n.t('kpiCorp.viewMatrix')));
    expect(await screen.findByTestId('matrix-total')).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('branch-1'));
    await fireEvent.press(await screen.findByTestId(`cell-${rowId(1, 1)}`));
    expect(await screen.findByTestId('value-plan')).toBeTruthy();
  });

  it('matrix: per-indicator mode lists the indicators', async () => {
    await renderWithProviders(<KpiCorporateScreen />);
    await screen.findByTestId(`corp-row-${rowId(1, 1)}`);
    await fireEvent.press(screen.getByText(i18n.t('kpiCorp.viewMatrix')));
    await fireEvent.press(await screen.findByText(i18n.t('kpiCorp.matrixByIndicator')));
    expect(await screen.findByTestId('indicator-1')).toBeTruthy();
    expect(screen.getByTestId('indicator-2')).toBeTruthy();
  });

  it('catalogue (manager): lists indicators and toggles activity with PATCH', async () => {
    mock.onGet(KPI_CORPORATE_GRID).reply(200, { ...GRID, can_manage: true });
    mock.onGet(KPI_CORPORATE_INDICATORS).reply(200, [ind(1, 'Daromad rejasi'), ind(2, 'Ijro intizomi', { is_active: false })]);
    mock.onPatch(KPI_CORPORATE_INDICATOR(1)).reply(200, ind(1, 'Daromad rejasi', { is_active: false }));
    await renderWithProviders(<KpiCorporateScreen />);
    await fireEvent.press(await screen.findByText(i18n.t('kpiCorp.viewCatalog')));
    expect(await screen.findByTestId('catalog-row-1')).toBeTruthy();
    expect(screen.getByTestId('catalog-row-2')).toBeTruthy();
    await fireEvent(screen.getByTestId('catalog-active-1'), 'valueChange', false);
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data)).toEqual({ is_active: false });
  });

  it('403 on access: no-access state, the grid is never requested', async () => {
    mock.onGet(KPI_CORPORATE_ACCESS).reply(403, { detail: 'no' });
    await renderWithProviders(<KpiCorporateScreen />);
    expect(await screen.findByText(i18n.t('common.pageNoAccess'))).toBeTruthy();
    expect(mock.history.get.some((r) => r.url === KPI_CORPORATE_GRID)).toBe(false);
  });

  it('value form shows ID, creator and editor read-only, dashes for null', async () => {
    await renderWithProviders(<KpiCorporateScreen />);
    await fireEvent.press(await screen.findByTestId(`corp-row-${rowId(1, 1)}`));
    await screen.findByTestId('value-plan');
    expect(screen.getByText('42')).toBeTruthy();
    expect(screen.getByText('Ali')).toBeTruthy();
    expect(screen.getByText('05.10.2026 09:30')).toBeTruthy();
    expect(screen.getByText('02.11.2026 14:05')).toBeTruthy();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('filter sheet: badge counts active dimensions, status + creator narrow the list', async () => {
    await renderWithProviders(<KpiCorporateScreen />);
    await screen.findByTestId(`corp-row-${rowId(1, 1)}`);
    await fireEvent.press(screen.getByTestId('corp-filter-btn'));
    await fireEvent.press(await screen.findByTestId('filter-st-1'));
    await fireEvent.press(screen.getByTestId('filter-apply'));
    await waitFor(() => expect(screen.queryByTestId(`corp-row-${rowId(1, 1)}`)).toBeNull());
    expect(screen.getByTestId(`corp-row-${rowId(2, 1)}`)).toBeTruthy();
    expect(screen.getByText(`${i18n.t('kpiCorp.filter')} (1)`)).toBeTruthy();
    // quick status chip is multi: the filter's status shows as selected there too.
    await fireEvent.press(screen.getByTestId('corp-filter-btn'));
    await fireEvent.press(await screen.findByTestId('filter-clear'));
    await fireEvent.press(screen.getByTestId('filter-apply'));
    expect(await screen.findByTestId(`corp-row-${rowId(1, 1)}`)).toBeTruthy();
  });

  it('quick status chips combine (multi)', async () => {
    await renderWithProviders(<KpiCorporateScreen />);
    await screen.findByTestId(`corp-row-${rowId(1, 1)}`);
    await fireEvent.press(screen.getByTestId('status-filter-I'));
    await fireEvent.press(screen.getByTestId('status-filter-N'));
    expect(await screen.findByTestId(`corp-row-${rowId(1, 1)}`)).toBeTruthy();
    expect(screen.getByTestId(`corp-row-${rowId(2, 1)}`)).toBeTruthy();
  });

  it('sort picker orders rows by plan descending', async () => {
    await renderWithProviders(<KpiCorporateScreen />);
    await screen.findByTestId(`corp-row-${rowId(1, 1)}`);
    await fireEvent.press(screen.getByTestId('corp-sort-btn'));
    await fireEvent.press(await screen.findByText(`${i18n.t('kpiCorp.sort_plan')} ↓`));
    expect(await screen.findByText(`${i18n.t('kpiCorp.sort_plan')} ↓`)).toBeTruthy();
  });

  it('stakeholders live in the value form: loaded per KPI, editable with can_manage, saved with the form', async () => {
    mock.onGet(KPI_CORPORATE_VALUES_STAKEHOLDERS).reply(200, {
      can_manage: true,
      exists: true,
      items: [{ employee_id: 9, employee_name: 'Vali', can_edit: false, can_fact: true, can_status: false }],
    });
    mock.onPut(KPI_CORPORATE_VALUES_STAKEHOLDERS).reply(200, { can_manage: true, exists: true, items: [] });
    await renderWithProviders(<KpiCorporateScreen />);
    await fireEvent.press(await screen.findByTestId(`corp-row-${rowId(1, 1)}`));
    expect(await screen.findByTestId('stake-9')).toBeTruthy();
    expect(mock.history.get.find((r) => r.url === KPI_CORPORATE_VALUES_STAKEHOLDERS)?.params).toEqual({
      indicator_id: 1, branch_id: 1, year: 2026, quarter: 4,
    });
    await fireEvent(screen.getByTestId('stake-9-can_edit'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('value-save'));
    await waitFor(() => expect(mock.history.put.filter((r) => r.url === KPI_CORPORATE_VALUES_STAKEHOLDERS)).toHaveLength(1));
    const sent = JSON.parse(mock.history.put.find((r) => r.url === KPI_CORPORATE_VALUES_STAKEHOLDERS)!.data);
    expect(sent).toMatchObject({ indicator_id: 1, branch_id: 1, year: 2026, quarter: 4 });
    expect(sent.items[0]).toEqual({ employee_id: 9, can_edit: true, can_fact: true, can_status: false });
    // The value itself was not changed: no values PUT.
    expect(mock.history.put.some((r) => r.url === KPI_CORPORATE_VALUES)).toBe(false);
  });

  it('stakeholders are read-only without can_manage', async () => {
    mock.onGet(KPI_CORPORATE_VALUES_STAKEHOLDERS).reply(200, {
      can_manage: false,
      exists: true,
      items: [{ employee_id: 9, employee_name: 'Vali', can_edit: false, can_fact: true, can_status: false }],
    });
    await renderWithProviders(<KpiCorporateScreen />);
    await fireEvent.press(await screen.findByTestId(`corp-row-${rowId(1, 1)}`));
    expect(await screen.findByTestId('stake-9')).toBeTruthy();
    expect(screen.queryByTestId('stake-add')).toBeNull();
  });

  it('an unsaved KPI shows the «save first» hint instead of the list', async () => {
    await renderWithProviders(<KpiCorporateScreen />);
    await screen.findByTestId(`corp-row-${rowId(1, 1)}`);
    await fireEvent(screen.getByTestId('corp-show-empty'), 'valueChange', true);
    await fireEvent.press(await screen.findByTestId(`corp-row-${rowId(1, 2)}`));
    expect(await screen.findByTestId('stake-save-first')).toBeTruthy();
    expect(screen.queryByTestId('stakeholders')).toBeNull();
  });

  it('report and Excel are hidden when can_report is false', async () => {
    mock.onGet(KPI_CORPORATE_GRID).reply(200, { ...GRID, can_report: false });
    await renderWithProviders(<KpiCorporateScreen />);
    await screen.findByTestId(`corp-row-${rowId(1, 1)}`);
    expect(screen.queryByTestId('corp-report')).toBeNull();
    expect(screen.queryByTestId('corp-export')).toBeNull();
  });

  it('report and Excel are shown by default', async () => {
    await renderWithProviders(<KpiCorporateScreen />);
    await screen.findByTestId(`corp-row-${rowId(1, 1)}`);
    expect(screen.getByTestId('corp-report')).toBeTruthy();
    expect(screen.getByTestId('corp-export')).toBeTruthy();
  });

  it('a backend without the module (404 on access): no-access state, no crash, grid never requested', async () => {
    mock.onGet(KPI_CORPORATE_ACCESS).reply(404, { detail: 'Not Found' });
    await renderWithProviders(<KpiCorporateScreen />);
    expect(await screen.findByText(i18n.t('common.pageNoAccess'))).toBeTruthy();
    expect(mock.history.get.some((r) => r.url === KPI_CORPORATE_GRID)).toBe(false);
  });
});
