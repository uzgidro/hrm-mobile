import MockAdapter from 'axios-mock-adapter';
import { QueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { NAVBATCHILIK_GROUP_BLOCKED_DAYS, WORK_SCHEDULE_DAYS_DEPARTMENT_BLOCKED } from '@/api/urls';
import { blockedCellAction, blockedDayMap, blockedReason } from '../duty';
import { blockedDaysQuery } from '../api/queries';

const mock = new MockAdapter(apiClient);
const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
afterEach(() => { mock.reset(); qc.clear(); });
afterAll(() => mock.restore());

it('keys blocked days by employee and date', () => {
  expect(blockedDayMap([{ employee_id: 7, date: '2026-12-01', reason: 'away' }])['7_2026-12-01']?.reason).toBe('away');
});

it('only a working shift written earlier may be removed', () => {
  expect(blockedCellAction({ is_day_off: false } as never)).toBe('clear');
  expect(blockedCellAction({ is_day_off: true } as never)).toBe('locked');
  expect(blockedCellAction(undefined)).toBe('locked');
});

it('hides the kind of absence from those who do not manage the roster', () => {
  expect(blockedReason('away')).toEqual({ labelKey: 'timesheet.dutyAway', letter: '×' });
});

it('asks the group or the department endpoint for the month', async () => {
  mock.onGet(NAVBATCHILIK_GROUP_BLOCKED_DAYS(4)).reply(200, []);
  mock.onGet(WORK_SCHEDULE_DAYS_DEPARTMENT_BLOCKED(9)).reply(200, []);
  await qc.fetchQuery(blockedDaysQuery('2026-12', { groupId: 4 }));
  await qc.fetchQuery(blockedDaysQuery('2026-12', { deptId: 9, groupId: 4 }));
  expect(mock.history.get.map((r) => r.url)).toEqual([
    NAVBATCHILIK_GROUP_BLOCKED_DAYS(4),
    WORK_SCHEDULE_DAYS_DEPARTMENT_BLOCKED(9),
  ]);
});

it('surfaces a failed load', async () => {
  mock.onGet(NAVBATCHILIK_GROUP_BLOCKED_DAYS(4)).reply(500);
  await expect(qc.fetchQuery(blockedDaysQuery('2026-12', { groupId: 4 }))).rejects.toBeTruthy();
});
