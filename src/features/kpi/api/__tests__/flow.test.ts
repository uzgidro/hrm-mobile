import MockAdapter from 'axios-mock-adapter';
import { QueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import {
  KPI_TASK_SUBMIT, KPI_TASK_REVIEW, KPI_ENTRY_DETAIL, KPI_ENTRY_STATUS, KPI_ENTRIES_BULK_STATUS,
  KPI_ENTRIES, KPI_MY_PERMISSIONS, KPI_DASHBOARD_ME, KPI_DASHBOARD_MANAGER,
} from '@/api/urls';
import { getApiErrorMessage } from '@/api/errors';
import i18n from '@/i18n';
import {
  submitKpiTask, reviewKpiTask, saveKpiFact, setEntryStatus, bulkEntryStatus,
} from '../mutations';
import { employeeEntriesQuery, myPermissionsQuery, myDashboardQuery, managerDashboardQuery } from '../queries';

let mock: MockAdapter;
beforeEach(() => {
  mock = new MockAdapter(apiClient);
});
afterEach(() => mock.restore());

const posted = () => JSON.parse(mock.history.post[0].data);

describe('task review flow', () => {
  it('submits a draft', async () => {
    mock.onPost(KPI_TASK_SUBMIT(7)).reply(200, { id: 7, status: 'submitted' });
    await expect(submitKpiTask(7)).resolves.toMatchObject({ status: 'submitted' });
  });

  it('confirms with a grade', async () => {
    mock.onPost(KPI_TASK_REVIEW(7)).reply(200, { id: 7 });
    await reviewKpiTask(7, { approve: true, score: '80,5', note: '  ' });
    expect(posted()).toEqual({ action: 'confirm', score: 80.5, review_note: null });
  });

  it('rejects with a note and no grade', async () => {
    mock.onPost(KPI_TASK_REVIEW(7)).reply(200, { id: 7 });
    await reviewKpiTask(7, { approve: false, score: '50', note: ' redo ' });
    expect(posted()).toEqual({ action: 'reject', score: null, review_note: 'redo' });
  });

  it('shows a translated message for the self-review refusal', async () => {
    await i18n.changeLanguage('en');
    mock.onPost(KPI_TASK_REVIEW(7)).reply(403, { code: 'kpi_task_self_review', message: 'server text' });
    const error = await reviewKpiTask(7, { approve: true }).catch((e) => e);
    expect(getApiErrorMessage(error)).toBe('You cannot confirm your own task');
  });
});

describe('fact and entry status', () => {
  it('PATCHes the fact and nothing else', async () => {
    mock.onPatch(KPI_ENTRY_DETAIL(3)).reply(200, { id: 3 });
    await saveKpiFact(3, 12.5);
    expect(JSON.parse(mock.history.patch[0].data)).toEqual({ fact_value: 12.5 });
  });

  it('posts the status action', async () => {
    mock.onPost(KPI_ENTRY_STATUS(3)).reply(200, { id: 3 });
    await setEntryStatus(3, 'set_done');
    expect(posted()).toEqual({ action: 'set_done' });
  });

  it('posts one bulk request and returns the refusals', async () => {
    const result = { changed: 1, failed: 1, total: 2, results: [{ id: 2, ok: false, reason: 'month_closed' }] };
    mock.onPost(KPI_ENTRIES_BULK_STATUS).reply(200, result);
    await expect(bulkEntryStatus([1, 2], 'clear_done')).resolves.toEqual(result);
    expect(posted()).toEqual({ ids: [1, 2], action: 'clear_done' });
  });

  it('rejects on a server error', async () => {
    mock.onPost(KPI_ENTRY_STATUS(3)).reply(409, { code: 'kpi_interval_closed' });
    await expect(setEntryStatus(3, 'set_done')).rejects.toMatchObject({ response: { status: 409 } });
  });
});

describe('queries', () => {
  const client = () => new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });

  it('reads one person rows of a month with their rights', async () => {
    mock.onGet(KPI_ENTRIES).reply(200, { items: [{ id: 1 }] });
    await expect(client().fetchQuery(employeeEntriesQuery(9, '2026-12-01', '2026-12-31'))).resolves.toEqual([{ id: 1 }]);
    expect(mock.history.get[0].params).toEqual({ employee_id: 9, from: '2026-12-01', to: '2026-12-31', page: 1, size: 100 });
  });

  it('reads the permission matrix and both dashboards', async () => {
    mock.onGet(KPI_MY_PERMISSIONS).reply(200, { roles: [], grants: {} });
    mock.onGet(KPI_DASHBOARD_ME).reply(200, { employee_id: 9 });
    mock.onGet(KPI_DASHBOARD_MANAGER).reply(200, { month: '2026-12' });
    const qc = client();
    await qc.fetchQuery(myPermissionsQuery());
    await qc.fetchQuery(myDashboardQuery(true));
    await qc.fetchQuery(managerDashboardQuery('2026-12', 4));
    expect(mock.history.get[1].params).toEqual({ months: 12, tasks_limit: 10 });
    expect(mock.history.get[2].params).toEqual({
      month: '2026-12', months: 12, department_id: 4, missing_limit: 8, pending_limit: 20,
    });
  });
});
