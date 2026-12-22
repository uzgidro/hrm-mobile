import MockAdapter from 'axios-mock-adapter';
import dayjs from 'dayjs';
import { apiClient } from '@/api/client';
import { farCheckinsQuery, lateTodayQuery, pendingRegistrationsQuery, signingQuery, tileStatsQuery } from '../roleQueries';

let mock: MockAdapter;
beforeEach(() => { mock = new MockAdapter(apiClient); });
afterEach(() => mock.restore());

const run = (q: { queryFn?: unknown }) => (q.queryFn as () => Promise<unknown>)();
const sent = () => [mock.history.get[0]!.url, mock.history.get[0]!.params];
const today = dayjs().format('YYYY-MM-DD');

it('attendance in numbers: one request, for the chosen branch', async () => {
  mock.onGet('dashboard/tile-stats').reply(200, { kelgan_tile_count: 3 });
  expect(await run(tileStatsQuery(4))).toEqual({ kelgan_tile_count: 3 });
  expect(sent()).toEqual(['dashboard/tile-stats', { organization_branch_id: 4 }]);
  expect(tileStatsQuery(4).queryKey[0]).toBe('dashboard'); // pull-to-refresh
});
it('no branch chosen: the server decides, nothing is sent', async () => {
  mock.onGet('dashboard/late-employees').reply(200, [{ employee_id: 1, late_minutes: 12 }]);
  expect(await run(lateTodayQuery(undefined))).toEqual([{ employee_id: 1, late_minutes: 12 }]);
  expect(sent()).toEqual(['dashboard/late-employees', {}]);
});
it('orders to act on: a few rows and the full number', async () => {
  mock.onGet().reply(200, { items: [{ id: 1 }], total: 14 });
  expect(await run(signingQuery())).toEqual({ items: [{ id: 1 }], total: 14 });
  expect(sent()[1]).toEqual({ action_required: true, page: 1, size: 3 });
});
it('phone marks far from the place: only the number is asked', async () => {
  mock.onGet().reply(200, { items: [{ id: 1 }], total: 5 });
  expect(await run(farCheckinsQuery(true))).toBe(5);
  expect(sent()[1]).toEqual({ date_from: today, date_to: today, status: 'active', far_only: true, page: 1, size: 1 });
  expect(farCheckinsQuery(false).enabled).toBe(false);
});
it('sign-up requests: a bare list is counted', async () => {
  mock.onGet().reply(200, [{ id: 1 }, { id: 2 }]);
  expect(await run(pendingRegistrationsQuery(true))).toBe(2);
  expect(sent()[1]).toMatchObject({ status: 'pending' });
});
it.each([tileStatsQuery(1), signingQuery(), lateTodayQuery(1)])('a refusal is the block’s own error: no toast, no retry', async (q) => {
  mock.onGet().reply(403);
  await expect(run(q)).rejects.toBeTruthy();
  expect(q).toMatchObject({ retry: false, meta: { skipErrorToast: true } });
});
