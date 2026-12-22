// Reception and head doctor requests (method, URL, body, errors) and the action rules.
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import type { User } from '@/types';
import { canAccessPage } from '@/utils/roles';
import { routeForNotification } from '@/services/notifications';
import { fetchHeadQueue, fetchHeadVisit, finalizeVisit, reopenVisit, sendBackVisit, skipStation } from '../head';
import { checkIn, fetchToday, nextTodayPage, searchReception } from '../reception';
import { filterCount, finalizeBody, headActions, splitRecords, type HeadCheckup } from '../../utils/head';
import { isExpected, searchAction, typedEmployeeCode } from '../../utils/reception';
import type { Visit, VisitStatus } from '../../utils/medicalExam';

let mock: MockAdapter;
beforeEach(() => {
  mock = new MockAdapter(apiClient);
});
afterEach(() => mock.restore());

const body = (h: { data?: string }) => JSON.parse(h.data ?? 'null');
const visit = (status: VisitStatus, extra: Partial<Visit> = {}): Visit => ({
  id: 3,
  status,
  stations: [
    { id: 1, specialty_id: 10, status: 'done', checkup_id: 7 },
    { id: 2, specialty_id: 11, status: 'waiting' },
  ],
  ...extra,
});

describe('reception requests', () => {
  it('searches by a trimmed term', async () => {
    mock.onGet('medical/reception/search').reply(200, [{ employee: { id: 1 }, visit: null }]);
    expect(await searchReception('  Ali ')).toHaveLength(1);
    expect(mock.history.get[0]!.params).toEqual({ q: 'Ali' });
  });

  it('pages today and sends the status only when chosen', async () => {
    mock.onGet('medical/reception/today').reply(200, { items: [], total: 30, page: 1, size: 25, counts: {} });
    const page = await fetchToday('', 1);
    await fetchToday('arrived', 2);
    expect(mock.history.get[0]!.params).toEqual({ page: 1, size: 25 });
    expect(mock.history.get[1]!.params).toEqual({ page: 2, size: 25, status: 'arrived' });
    expect(nextTodayPage(page)).toBe(2);
    expect(nextTodayPage({ ...page, page: 2 })).toBeUndefined();
  });

  it('checks in by id or by code with exactly that body', async () => {
    mock.onPost('medical/reception/check-in').reply(200, { employee: { id: 1 }, visit: { id: 2 } });
    await checkIn({ employee_id: 1 });
    await checkIn({ qr: '901234567890123456789012' });
    expect(body(mock.history.post[0]!)).toEqual({ employee_id: 1 });
    expect(body(mock.history.post[1]!)).toEqual({ qr: '901234567890123456789012' });
  });

  it('passes a refused check-in through', async () => {
    mock.onPost('medical/reception/check-in').reply(400, { code: 'medical_no_open_campaign' });
    await expect(checkIn({ employee_id: 1 })).rejects.toMatchObject({ response: { data: { code: 'medical_no_open_campaign' } } });
  });

  it('chooses the row action and reads a typed code', () => {
    expect(searchAction(null)).toBe('checkIn');
    expect(searchAction(visit('planned'))).toBe('checkIn');
    expect(searchAction(visit('no_show'))).toBe('checkIn');
    expect(searchAction(visit('arrived'))).toBe('showSheet');
    expect(searchAction(visit('finalized'))).toBe('closed');
    expect(isExpected(visit('in_progress'))).toBe(false);
    expect(typedEmployeeCode('9012 3456 7890 1234 5678 9012')).toBe('901234567890123456789012');
    expect(typedEmployeeCode('911234567890123456789012')).toBeNull();
    expect(typedEmployeeCode('Ali')).toBeNull();
  });
});

describe('head doctor requests', () => {
  it('lists the pile; «all» is an empty status', async () => {
    mock.onGet('medical/head/queue').reply(200, { items: [], total: 0, page: 1, size: 25, counts: {} });
    await fetchHeadQueue('awaiting_head', '', 1);
    await fetchHeadQueue('all', ' Ali ', 2);
    expect(mock.history.get[0]!.params).toEqual({ status: 'awaiting_head', page: 1, size: 25 });
    expect(mock.history.get[1]!.params).toEqual({ status: '', page: 2, size: 25, search: 'Ali' });
  });

  it('reads a visit and sends each decision', async () => {
    mock.onGet('medical/visits/3').reply(200, { employee: { id: 1 }, visit: { id: 3 } });
    mock.onPost(/medical\/.*/).reply(200, { id: 3 });
    await fetchHeadVisit(3);
    await finalizeVisit({ id: 3, body: { final_fitness: 'fit' } });
    await sendBackVisit({ id: 3, specialtyIds: [10], note: ' again ' });
    await reopenVisit(3);
    await skipStation({ stationId: 2, reason: ' away ' });
    expect(mock.history.post.map((h) => h.url)).toEqual([
      'medical/visits/3/finalize',
      'medical/visits/3/send-back',
      'medical/visits/3/reopen',
      'medical/visit-stations/2/skip',
    ]);
    expect(body(mock.history.post[0]!)).toEqual({ final_fitness: 'fit' });
    expect(body(mock.history.post[1]!)).toEqual({ specialty_ids: [10], return_note: 'again' });
    expect(mock.history.post[2]!.data).toBeUndefined();
    expect(body(mock.history.post[3]!)).toEqual({ skip_reason: 'away' });
  });

  it('passes a refused signature through', async () => {
    mock.onPost('medical/visits/3/finalize').reply(400, { code: 'medical_visit_not_complete' });
    await expect(finalizeVisit({ id: 3, body: { final_fitness: 'fit' } })).rejects.toMatchObject({ response: { status: 400 } });
  });

  it('builds the finalize body without empty fields', () => {
    expect(finalizeBody({ fitness: 'fit', conclusion: ' ', group: null, index: null, note: 'x' })).toEqual({ final_fitness: 'fit' });
    expect(finalizeBody({ fitness: 'unfit', conclusion: ' c ', group: 'D2', index: 'poor', note: ' n ' })).toEqual({
      final_fitness: 'unfit',
      final_conclusion: 'c',
      dispensary_group: 'D2',
      health_index: 'poor',
      index_note: 'n',
    });
  });

  it('allows actions only in the states the server accepts', () => {
    const open = { status: 'waiting' as const };
    expect(headActions(visit('awaiting_head'), true).finalize).toBe(true);
    expect(headActions(visit('in_progress'), true).finalize).toBe(false);
    expect(headActions(visit('in_progress'), true).sendBack).toBe(true);
    expect(headActions(visit('in_progress'), true).skip(open)).toBe(true);
    expect(headActions(visit('in_progress'), true).skip({ status: 'done' })).toBe(false);
    expect(headActions(visit('planned'), true).skip(open)).toBe(false);
    expect(headActions(visit('finalized'), true)).toMatchObject({ reopen: true, finalize: false, sendBack: false });
    for (const s of ['awaiting_head', 'finalized'] as const) {
      const viewer = headActions(visit(s), false);
      expect([viewer.finalize, viewer.reopen, viewer.sendBack, viewer.skip(open)]).toEqual([false, false, false, false]);
    }
  });

  it('splits records and counts the pile', () => {
    const records = [{ id: 7 }, { id: 8 }] as HeadCheckup[];
    expect(splitRecords(visit('arrived'), records)).toEqual({ current: [{ id: 7 }], older: [{ id: 8 }] });
    expect(filterCount({ arrived: 2, finalized: 3 }, 'all')).toBe(5);
    expect(filterCount({ arrived: 2 }, 'planned')).toBe(0);
  });
});

describe('screen gates and notifications', () => {
  const user = (extra: Record<string, unknown>) =>
    ({ id: 1, type: 'employee', employee: { id: 5 }, medical_enabled: true, ...extra }) as unknown as User;
  const chairman = { employee: { id: 5, type: 'employee', is_multi_org_user: true, multi_org_employee_role: 'ministr' } };

  it('opens reception for the desk and the chairman only', () => {
    expect(canAccessPage(user({ medical_reception: true }), 'medicalReception')).toBe(true);
    expect(canAccessPage(user(chairman), 'medicalReception')).toBe(true);
    expect(canAccessPage(user({ medical_reception: false }), 'medicalReception')).toBe(false);
    expect(canAccessPage(user({ medical_reception: true, medical_enabled: false }), 'medicalReception')).toBe(false);
    expect(canAccessPage(user({ medical_reception: true, type: 'external-doctor' }), 'medicalReception')).toBe(false);
  });

  it('opens the head pile for the head doctor and the chairman only', () => {
    expect(canAccessPage(user({ is_med_head: true }), 'medicalHead')).toBe(true);
    expect(canAccessPage(user(chairman), 'medicalHead')).toBe(true);
    expect(canAccessPage(user({ medical_reception: true }), 'medicalHead')).toBe(false);
  });

  it('routes request notifications to the requests screen', () => {
    for (const type of ['medical_exam_request_new', 'medical_exam_request_accepted', 'medical_exam_request_rejected']) {
      expect(routeForNotification({ type })).toBe('/tibbiy-sorovlar');
    }
  });
});
