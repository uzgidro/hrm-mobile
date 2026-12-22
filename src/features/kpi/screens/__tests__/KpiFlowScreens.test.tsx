import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import {
  KPI_ENTRY_DETAIL, KPI_BONUSES, KPI_TASK_STATUSES, KPI_MY_PERMISSIONS, KPI_TASK_REVIEW,
  KPI_DASHBOARD_ME, KPI_DASHBOARD_MANAGER, KPI_ENTRIES_BULK_STATUS,
} from '@/api/urls';
import KpiEntryScreen from '../KpiEntryScreen';
import KpiDashboardScreen from '../KpiDashboardScreen';
import { EntryStatusSheet } from '../../components/EntryStatusSheet';
import { confirm } from '@/lib/confirm';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: '3' }),
}));
jest.mock('@/lib/confirm', () => ({ confirm: jest.fn(async () => true) }));

const access = (over: Record<string, boolean>) => ({
  is_owner: false, edit_access: false, fact_insert_access: false, status_change_access: false,
  task_approve_access: false, manage_access: false, task_add_access: false, task_status_access: false,
  task_grade_access: false, ...over,
});
const entry = (a: Record<string, boolean>, status: string) => ({
  id: 3,
  status: 'I',
  indicator: { id: 1, name: 'Plan', has_tasks: true },
  my_access: access(a),
  tasks: [{ id: 7, name: 'Report', status, score: 40 }],
});

describe('KPI flow screens', () => {
  let mock: MockAdapter;
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    mock = new MockAdapter(apiClient);
    mock.onGet(KPI_BONUSES).reply(200, []);
    mock.onGet(KPI_TASK_STATUSES).reply(200, []);
    mock.onGet(KPI_MY_PERMISSIONS).reply(200, { roles: [], grants: {} });
    useAuthStore.setState({ user: { id: 1, type: 'employee', employee: { id: 9 } } } as never);
  });
  afterEach(() => mock.restore());

  it('the owner can hand a draft in but not grade it', async () => {
    mock.onGet(KPI_ENTRY_DETAIL(3)).reply(200, entry({ is_owner: true, edit_access: true }, 'draft'));
    await renderWithProviders(<KpiEntryScreen />);
    expect(await screen.findByTestId('task-submit-7')).toBeTruthy();
    expect(screen.queryByTestId('task-confirm-7')).toBeNull();
    expect(screen.queryByTestId('fact-open')).toBeNull();
  });

  it('the supervisor rejects a submitted task only with a note', async () => {
    mock.onGet(KPI_ENTRY_DETAIL(3)).reply(200, entry({ task_approve_access: true }, 'submitted'));
    mock.onPost(KPI_TASK_REVIEW(7)).reply(200, { id: 7 });
    await renderWithProviders(<KpiEntryScreen />);
    await act(async () => {
      fireEvent.press(await screen.findByTestId('task-reject-7'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('review-save'));
    });
    expect(mock.history.post).toHaveLength(0);
    await act(async () => {
      fireEvent.changeText(screen.getByTestId('review-note'), 'redo');
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('review-save'));
    });
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ action: 'reject', score: null, review_note: 'redo' });
  });

  it('bulk status sends the picked rows after a confirmation and lists refusals', async () => {
    const rows = [1, 2].map((id) => ({
      id, status: 'I', indicator: { id, name: `KPI ${id}` }, my_access: access({ stakeholder_status_access: true }),
    }));
    mock.onPost(KPI_ENTRIES_BULK_STATUS).reply(200, {
      changed: 1, failed: 1, total: 2, results: [{ id: 1, ok: true }, { id: 2, ok: false, reason: 'month_closed' }],
    });
    await renderWithProviders(<EntryStatusSheet entries={rows as never} perms={undefined} onClose={jest.fn()} />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('bulk-row-1'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('bulk-row-2'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('bulk-set_done'));
    });
    expect(confirm).toHaveBeenCalled();
    expect(await screen.findByText(i18n.t('kpi.reason_month_closed'))).toBeTruthy();
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ ids: [1, 2], action: 'set_done' });
  });

  const manager = {
    month: '2026-12',
    scope: { kind: 'supervisor', branch_ids: null, includes_subordinates: true, includes_stakeholder: false },
    trend: [{ month: '2026-12', sheets: 2, avg_percent: 80, done_share: 50, kpis: 4, kpis_done: 2 }],
    departments: [{ department_id: 1, department_name: 'IT', employees: 2, sheets: 2, avg_percent: 80, kpis: 4, kpis_done: 2 }],
    distribution: { below_50: 0, from_50_to_75: 1, from_75: 1, no_result: 0, total: 2 },
    missing_facts: { total: 0, employees_total: 0, top_employees: [] },
    pending_tasks: {
      total: 1,
      items: [{ task_id: 7, title: 'Report', entry_id: 3, employee_name: 'A', indicator_name: 'P', submitted_at: '2026-12-01T10:00:00' }],
    },
    top_bottom: { top: [], bottom: [] },
    corporate: null,
  };

  it('dashboard shows the team view to a supervisor', async () => {
    mock.onGet(KPI_DASHBOARD_MANAGER).reply(200, manager);
    mock.onGet(KPI_DASHBOARD_ME).reply(403, {});
    await renderWithProviders(<KpiDashboardScreen />);
    expect(await screen.findByTestId('pending-7')).toBeTruthy();
    expect(screen.getByText('IT')).toBeTruthy();
  });

  it('dashboard offers a retry when loading fails', async () => {
    mock.onGet(KPI_DASHBOARD_MANAGER).reply(500, {});
    mock.onGet(KPI_DASHBOARD_ME).reply(500, {});
    await renderWithProviders(<KpiDashboardScreen />);
    expect(await screen.findByText(i18n.t('common.retry'))).toBeTruthy();
  });
});
