// Branch exam requests: every URL / method / body / query the data layer sends, plus the pure helpers.
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { MEDICAL_CAMPAIGNS, MEDICAL_REQUESTS, MEDICAL_REQUEST_ACTION } from '@/api/urls';
import { acceptRequest, cancelRequest, createRequest, rejectRequest } from '../mutations';
import { fetchCampaigns, fetchRequests } from '../queries';
import { dayCount, workDayCount, defaultAcceptDays, freeBranches, isValidHour, perDay, pickableCampaigns, spanText } from '../../utils/requests';
import dayjs from 'dayjs';

let mock: MockAdapter;
beforeEach(() => {
  mock = new MockAdapter(apiClient);
});
afterEach(() => mock.restore());

const body = (h: { data?: string }) => JSON.parse(h.data ?? 'null');

it('URL constants match the server paths', () => {
  expect(MEDICAL_REQUESTS).toBe('medical/requests');
  expect(MEDICAL_REQUEST_ACTION(7, 'accept')).toBe('medical/requests/7/accept');
  expect(MEDICAL_REQUEST_ACTION(7, 'reject')).toBe('medical/requests/7/reject');
  expect(MEDICAL_REQUEST_ACTION(7, 'cancel')).toBe('medical/requests/7/cancel');
  expect(MEDICAL_CAMPAIGNS).toBe('medical/campaigns');
});

describe('requests API', () => {
  it('lists with no status param when the filter is empty, and with it otherwise', async () => {
    mock.onGet(MEDICAL_REQUESTS).reply(200, { items: [{ id: 1 }], can_answer: true, branches: [] });
    const all = await fetchRequests('');
    expect(all.items).toHaveLength(1);
    expect(all.can_answer).toBe(true);
    expect(mock.history.get[0]!.params).toBeUndefined();
    await fetchRequests('new');
    expect(mock.history.get[1]!.params).toEqual({ status: 'new' });
  });

  it('tolerates a missing body', async () => {
    mock.onGet(MEDICAL_REQUESTS).reply(200, {});
    expect(await fetchRequests('')).toEqual({ items: [], can_answer: false, branches: [] });
  });

  it('creates a request with the strict body', async () => {
    mock.onPost(MEDICAL_REQUESTS).reply(200, { id: 3 });
    await createRequest({ organization_branch_id: 4, preferred_from: '2026-12-20', preferred_to: null, note: null });
    expect(body(mock.history.post[0]!)).toEqual({ organization_branch_id: 4, preferred_from: '2026-12-20', preferred_to: null, note: null });
  });

  it('accepts, rejects and cancels on the id routes', async () => {
    mock.onPost('medical/requests/5/accept').reply(200, { id: 5, skipped: 2 });
    mock.onPost('medical/requests/5/reject').reply(200, { id: 5 });
    mock.onPost('medical/requests/5/cancel').reply(200, { id: 5 });
    const res = await acceptRequest({ id: 5, body: { date_from: '2026-12-14', date_to: '2026-12-16', start_time: '09:00', campaign_id: null, note: null } });
    expect(res.skipped).toBe(2);
    expect(body(mock.history.post[0]!)).toEqual({ date_from: '2026-12-14', date_to: '2026-12-16', start_time: '09:00', campaign_id: null, note: null });
    await rejectRequest({ id: 5, reason: 'No room' });
    expect(body(mock.history.post[1]!)).toEqual({ reason: 'No room' });
    await cancelRequest(5);
    expect(mock.history.post[2]!.url).toBe('medical/requests/5/cancel');
  });

  it('loads campaigns from a bare list or a page', async () => {
    mock.onGet(MEDICAL_CAMPAIGNS).replyOnce(200, [{ id: 1, name: 'A', status: 'open' }]);
    expect(await fetchCampaigns()).toHaveLength(1);
    mock.onGet(MEDICAL_CAMPAIGNS).replyOnce(200, { items: [{ id: 2, name: 'B', status: 'closed' }] });
    expect(await fetchCampaigns()).toHaveLength(1);
  });
});

describe('request helpers', () => {
  it('counts days and the per-day split', () => {
    expect(dayCount('2026-12-14', '2026-12-14')).toBe(1);
    expect(dayCount('2026-12-14', '2026-12-16')).toBe(3);
    expect(dayCount('2026-12-16', '2026-12-14')).toBe(0);
    expect(perDay(10, 3)).toBe(4);
    // Fri 2026-12-18 .. Mon 2026-12-21: the weekend is skipped; a weekend-only range stays.
    expect(workDayCount('2026-12-18', '2026-12-21')).toBe(2);
    expect(workDayCount('2026-12-19', '2026-12-20')).toBe(2);
    expect(perDay(10, 0)).toBe(0);
  });

  it('prefills the wish when not past, else tomorrow', () => {
    const today = dayjs('2026-12-12');
    expect(defaultAcceptDays({ preferred_from: '2026-12-20', preferred_to: '2026-12-22' }, today)).toEqual({ from: '2026-12-20', to: '2026-12-22' });
    expect(defaultAcceptDays({ preferred_from: '2026-12-01', preferred_to: '2026-12-05' }, today)).toEqual({ from: '2026-12-13', to: '2026-12-13' });
    expect(defaultAcceptDays({ preferred_from: null, preferred_to: null }, today)).toEqual({ from: '2026-12-13', to: '2026-12-13' });
  });

  it('validates the hour, filters campaigns and branches, formats spans', () => {
    expect(isValidHour('09:00')).toBe(true);
    expect(isValidHour('24:00')).toBe(false);
    expect(isValidHour('9:00')).toBe(false);
    expect(pickableCampaigns([{ id: 1, name: 'a', status: 'open' }, { id: 2, name: 'b', status: 'closed' }, { id: 3, name: 'c', status: 'draft' }]).map((c) => c.id)).toEqual([1, 3]);
    expect(freeBranches([{ id: 1, name: 'a', has_open_request: true, employee_count: 1 }, { id: 2, name: 'b', has_open_request: false, employee_count: null }]).map((b) => b.id)).toEqual([2]);
    expect(spanText('2026-12-14', '2026-12-16')).toBe('14.12.2026 — 16.12.2026');
    expect(spanText('2026-12-14', '2026-12-14')).toBe('14.12.2026');
    expect(spanText(null, null)).toBeNull();
  });
});
