import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import {
  KPI_CORPORATE_ACCESS,
  KPI_CORPORATE_GRID,
  KPI_CORPORATE_HISTORY,
  KPI_CORPORATE_INDICATOR,
  KPI_CORPORATE_INDICATORS,
  KPI_CORPORATE_VALUES_STAKEHOLDERS,
  KPI_CORPORATE_STATUS,
  KPI_CORPORATE_VALUES,
  KPI_CORPORATE_VALUES_COPY,
  KPI_CORPORATE_VALUES_DELETE,
} from '@/api/urls';
import {
  fetchCorporateAccess,
  fetchCorporateGrid,
  fetchCorporateHistory,
  fetchCorporateIndicators,
  fetchCorporateStakeholders,
  corpKeys,
} from '../queries';
import {
  copyCorporateValues,
  createCorporateIndicator,
  deleteCorporateIndicator,
  deleteCorporateValues,
  saveCorporateStakeholders,
  saveCorporateValues,
  setCorporateStatus,
  updateCorporateIndicator,
} from '../mutations';
import { EMPTY_INDICATOR } from '../../utils';

let mock: MockAdapter;
beforeEach(() => {
  mock = new MockAdapter(apiClient);
});
afterEach(() => mock.restore());

const body = (i = 0, m: 'put' | 'post' | 'patch' = 'post') => JSON.parse(mock.history[m][i].data);

describe('corporate KPI reads', () => {
  it('GET access', async () => {
    mock.onGet(KPI_CORPORATE_ACCESS).reply(200, { view: true, edit: false, manage: false, stakeholder: true });
    expect((await fetchCorporateAccess()).stakeholder).toBe(true);
  });

  it('GET grid sends year + quarter', async () => {
    mock.onGet(KPI_CORPORATE_GRID).reply(200, { year: 2026, quarter: 4, indicators: [] });
    await fetchCorporateGrid(2026, 4);
    expect(mock.history.get[0].params).toEqual({ year: 2026, quarter: 4 });
  });

  it('GET history sends the cell + period', async () => {
    mock.onGet(KPI_CORPORATE_HISTORY).reply(200, []);
    await fetchCorporateHistory({ indicator_id: 3, branch_id: 9, year: 2026, quarter: 2 });
    expect(mock.history.get[0].params).toEqual({ indicator_id: 3, branch_id: 9, year: 2026, quarter: 2 });
  });

  it('GET indicators asks for inactive ones too', async () => {
    mock.onGet(KPI_CORPORATE_INDICATORS).reply(200, []);
    await fetchCorporateIndicators();
    expect(mock.history.get[0].params).toEqual({ include_inactive: true });
  });

  it('GET stakeholders of ONE KPI (indicator x branch x period)', async () => {
    mock.onGet(KPI_CORPORATE_VALUES_STAKEHOLDERS).reply(200, {
      can_manage: true,
      exists: true,
      items: [{ employee_id: 1, can_edit: true, can_fact: false, can_status: false }],
    });
    const r = await fetchCorporateStakeholders({ indicator_id: 5, branch_id: 2, year: 2026, quarter: 4 });
    expect(r.items).toHaveLength(1);
    expect(mock.history.get[0].params).toEqual({ indicator_id: 5, branch_id: 2, year: 2026, quarter: 4 });
  });

  it('access: 404 / 403 / 500 mean «no access» (old backend), a network error still rejects', async () => {
    for (const status of [404, 403, 500]) {
      mock.onGet(KPI_CORPORATE_ACCESS).replyOnce(status, { detail: 'x' });
      expect(await fetchCorporateAccess()).toEqual({ view: false, edit: false, manage: false, stakeholder: false });
    }
    mock.onGet(KPI_CORPORATE_ACCESS).networkErrorOnce();
    await expect(fetchCorporateAccess()).rejects.toBeTruthy();
  });

  it('access: a non-object answer degrades to no access', async () => {
    mock.onGet(KPI_CORPORATE_ACCESS).reply(200, '<html>');
    expect((await fetchCorporateAccess()).view).toBe(false);
  });

  it('query keys share the invalidation prefix', () => {
    expect(corpKeys.grid(2026, 1).slice(0, 1)).toEqual(corpKeys.all);
    expect(corpKeys.stakeholders({ indicator_id: 2, branch_id: 1, year: 2026, quarter: 4 }).slice(0, 1)).toEqual(corpKeys.all);
  });
});

describe('corporate KPI writes', () => {
  it('PUT values: absent key stays absent, null is sent as null', async () => {
    mock.onPut(KPI_CORPORATE_VALUES).reply(200, { updated: 1 });
    await saveCorporateValues({
      year: 2026,
      quarter: 4,
      items: [{ indicator_id: 1, branch_id: 2, plan: 10, note: null }],
    });
    const b = body(0, 'put');
    expect(b.items[0]).toEqual({ indicator_id: 1, branch_id: 2, plan: 10, note: null });
    expect('fact' in b.items[0]).toBe(false);
  });

  it('PUT status returns changed / skipped', async () => {
    mock.onPut(KPI_CORPORATE_STATUS).reply(200, { changed: 2, skipped: 1 });
    const r = await setCorporateStatus({ year: 2026, quarter: 4, status: 'D', items: [{ indicator_id: 1, branch_id: 2 }] });
    expect(r).toEqual({ changed: 2, skipped: 1 });
    expect(body(0, 'put').status).toBe('D');
  });

  it('POST values/delete', async () => {
    mock.onPost(KPI_CORPORATE_VALUES_DELETE).reply(200, { deleted: 1, skipped: 0 });
    const r = await deleteCorporateValues({ year: 2026, quarter: 4, items: [{ indicator_id: 1, branch_id: 2 }] });
    expect(r.deleted).toBe(1);
  });

  it('POST values/copy carries the target period', async () => {
    mock.onPost(KPI_CORPORATE_VALUES_COPY).reply(200, { created: 3, skipped: 0 });
    await copyCorporateValues({
      year: 2026,
      quarter: 4,
      target_year: 2027,
      target_quarter: 1,
      items: [{ indicator_id: 1, branch_id: 2 }],
    });
    expect(body()).toMatchObject({ target_year: 2027, target_quarter: 1 });
    expect('target_branch_ids' in body()).toBe(false);
  });

  it('POST values/copy sends target_branch_ids when given', async () => {
    mock.onPost(KPI_CORPORATE_VALUES_COPY).reply(200, { created: 2, skipped: 0 });
    await copyCorporateValues({
      year: 2026, quarter: 4, target_year: 2026, target_quarter: 4,
      items: [{ indicator_id: 1, branch_id: 2 }], target_branch_ids: [3, 4],
    });
    expect(body().target_branch_ids).toEqual([3, 4]);
  });

  it('indicator CRUD', async () => {
    mock.onPost(KPI_CORPORATE_INDICATORS).reply(200, { id: 7, ...EMPTY_INDICATOR, name: 'X' });
    mock.onPatch(KPI_CORPORATE_INDICATOR(7)).reply(200, { id: 7 });
    mock.onDelete(KPI_CORPORATE_INDICATOR(7)).reply(200, {});
    expect((await createCorporateIndicator({ ...EMPTY_INDICATOR, name: 'X' })).id).toBe(7);
    await updateCorporateIndicator(7, { is_active: false });
    expect(body(0, 'patch')).toEqual({ is_active: false });
    await deleteCorporateIndicator(7);
    expect(mock.history.delete[0].url).toBe(KPI_CORPORATE_INDICATOR(7));
  });

  it('delete of an indicator with closed quarters rejects with 409', async () => {
    mock.onDelete(KPI_CORPORATE_INDICATOR(7)).reply(409, { detail: 'has closed quarters' });
    await expect(deleteCorporateIndicator(7)).rejects.toMatchObject({ response: { status: 409 } });
  });

  it('PUT stakeholders: KPI ref + only the flag fields', async () => {
    mock.onPut(KPI_CORPORATE_VALUES_STAKEHOLDERS).reply(200, { can_manage: true, exists: true, items: [] });
    await saveCorporateStakeholders({ indicator_id: 7, branch_id: 3, year: 2026, quarter: 4 }, [
      { employee_id: 4, employee_name: 'Ali', can_edit: true, can_fact: false, can_status: true },
    ]);
    expect(body(0, 'put')).toEqual({
      indicator_id: 7, branch_id: 3, year: 2026, quarter: 4,
      items: [{ employee_id: 4, can_edit: true, can_fact: false, can_status: true }],
    });
  });
});
