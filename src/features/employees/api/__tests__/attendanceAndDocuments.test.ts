import MockAdapter from 'axios-mock-adapter';
import { QueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { ATTENDANCE_LOCKS, EMPLOYEE_DOCUMENTS, MANUAL_ATTENDANCE, MANUAL_ATTENDANCE_DETAIL, MANUAL_ATTENDANCE_META } from '@/api/urls';
import { attendanceLocksQuery, deleteManualDay, manualDayTypesQuery, manualRowsQuery, saveManualDay } from '../manualAttendance';
import { employeeDocumentsQuery, uploadEmployeeDocument } from '../documents';

const mock = new MockAdapter(apiClient);
const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
afterEach(() => { mock.reset(); qc.clear(); });
afterAll(() => mock.restore());

describe('manual attendance requests', () => {
  it('reads day types, the employee’s corrections and the branch locks', async () => {
    mock.onGet(MANUAL_ATTENDANCE_META).reply(200, { day_types: [{ value: 'present', label: 'Keldi' }] });
    mock.onGet(MANUAL_ATTENDANCE).reply(200, [{ id: 1 }]);
    mock.onGet(ATTENDANCE_LOCKS).reply(200, []);
    expect(await qc.fetchQuery(manualDayTypesQuery())).toHaveLength(1);
    expect(await qc.fetchQuery(manualRowsQuery(7))).toEqual([{ id: 1 }]);
    await qc.fetchQuery(attendanceLocksQuery(5));
    expect(mock.history.get[1].params).toEqual({ employee_id: 7 });
    expect(mock.history.get[2].params).toEqual({ organization_branch_id: 5 });
    expect(attendanceLocksQuery(null).enabled).toBe(false);
  });

  it('posts the body and deletes by id; errors reject', async () => {
    const body = { employee_id: 7, work_date: '2026-12-01', day_type: 'sick', check_in: null, check_out: null, comment: null };
    mock.onPost(MANUAL_ATTENDANCE).replyOnce(200, { id: 3 });
    mock.onDelete(MANUAL_ATTENDANCE_DETAIL(3)).reply(204);
    await expect(saveManualDay(body)).resolves.toEqual({ id: 3 });
    expect(JSON.parse(mock.history.post[0].data)).toEqual(body);
    await expect(deleteManualDay(3)).resolves.toBeUndefined();
    mock.onPost(MANUAL_ATTENDANCE).reply(409, { detail: 'attendance_period_locked' });
    await expect(saveManualDay(body)).rejects.toMatchObject({ response: { status: 409 } });
  });
});

describe('employee document requests', () => {
  const file = { uri: 'file:///d.pdf', name: 'd.pdf', mimeType: 'application/pdf' };

  it('lists and uploads as multipart with kind and title', async () => {
    mock.onGet(EMPLOYEE_DOCUMENTS(7)).reply(200, [{ id: 1, kind: 'passport' }]);
    mock.onPost(EMPLOYEE_DOCUMENTS(7)).replyOnce(201, { id: 2 });
    expect(await qc.fetchQuery(employeeDocumentsQuery(7))).toHaveLength(1);
    await expect(uploadEmployeeDocument(7, 'diploma', file)).resolves.toEqual({ id: 2 });
    const sent = mock.history.post[0];
    expect(sent.url).toBe(EMPLOYEE_DOCUMENTS(7));
    expect(sent.data).toBeInstanceOf(FormData);
    expect(sent.timeout).toBe(120000);
  });

  it('rejects on a server refusal', async () => {
    mock.onPost(EMPLOYEE_DOCUMENTS(7)).reply(413, { detail: 'file_too_large' });
    await expect(uploadEmployeeDocument(7, 'other', file)).rejects.toMatchObject({ response: { status: 413 } });
  });
});
