// «Mutaxassisga yozish» sheet and the doctor's «Muolajaga yozilganlar» block (2026-12-14).
import React from 'react';
import dayjs from 'dayjs';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { fireEvent, renderWithProviders, waitFor } from '@/test/renderWithProviders';
import { AssignSpecialistSheet } from '../components/AssignSpecialistSheet';
import { DoctorDayBlock } from '../components/DoctorDayBlock';
import { ScheduleBoard } from '../components/sections2/Schedule';
import { ReceptionPrescribeSheet } from '../components/ProcedureSheet';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) }, useLocalSearchParams: () => ({}) }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@/lib/toast', () => ({ ...jest.requireActual('@/lib/toast'), toast: { success: (...a: unknown[]) => mockToast.success(...a), error: (...a: unknown[]) => mockToast.error(...a), info: (...a: unknown[]) => mockToast.info(...a) } }));
const mockConfirm = jest.fn(() => Promise.resolve(true));
jest.mock('@/lib/confirm', () => ({ confirm: (...a: unknown[]) => (mockConfirm as unknown as (...x: unknown[]) => unknown)(...a) }));

const mock = new MockAdapter(apiClient);
const today = dayjs().format('YYYY-MM-DD');
const d1 = dayjs().add(1, 'day').format('YYYY-MM-DD');
const stay = { id: 5, planned_from: today, planned_to: dayjs().add(3, 'day').format('YYYY-MM-DD'), status: 'checked_in', guest: { id: 9, full_name: 'Guest G' } };
const seed = () => {
  mock.onGet('sanatorium/me').reply(200, { features: {} });
  mock.onGet('sanatorium/stays/5').reply(200, stay);
  mock.onGet('sanatorium/specialties').reply(200, [{ id: 2, name: 'Nevrolog', kind: 'doctor', is_active: true }, { id: 3, name: 'Bo‘sh', kind: 'doctor', is_active: true }]);
  mock.onGet('sanatorium/staff').reply(200, [{ id: 7, full_name: 'Dr Sobir', specialty_id: 2, specialty_ids: [2], is_active: true }]);
};
const conflict = { kind: 'appointment', guest_name: 'Other O', starts_at: `${d1}T10:00:00`, ends_at: `${d1}T10:20:00`, what: 'Nevrolog' };
const busyCheck = { count: 3, busy: 1, first_day: today, last_day: d1, days: [{ date: today, time: '10:00', own_time: false, conflicts: [] }, { date: d1, time: '10:00', own_time: false, conflicts: [conflict] }, { date: dayjs().add(2, 'day').format('YYYY-MM-DD'), time: '10:00', own_time: false, conflicts: [] }], outside: [] };

describe('assign to a specialist', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    useAuthStore.setState({ user: { type: 'employee', sanatorium_roles: ['registrar'] } as never, isAuthenticated: true } as never);
    mockConfirm.mockClear();
    mockToast.success.mockClear();
  });
  afterEach(() => mock.reset());

  const open = async () => {
    seed();
    const r = await renderWithProviders(<AssignSpecialistSheet stayId={5} visible onClose={jest.fn()} />);
    await fireEvent.press(await r.findByTestId('assign-specialty'));
    await fireEvent.press(await r.findByText('Nevrolog'));
    return r;
  };

  it('renders, auto-picks the only doctor and checks with the right body', async () => {
    mock.onPost('sanatorium/procedures/assign/check').reply(200, { ...busyCheck, busy: 0, days: busyCheck.days.map((d) => ({ ...d, conflicts: [] })) });
    const r = await open();
    expect(r.queryByText('Bo‘sh')).toBeNull();
    await waitFor(() => expect(mock.history.post.some((x) => x.url === 'sanatorium/procedures/assign/check')).toBe(true));
    const body = JSON.parse(mock.history.post.find((x) => x.url === 'sanatorium/procedures/assign/check')!.data);
    expect(body).toMatchObject({ stay_id: 5, specialty_id: 2, doctor_staff_id: 7, start_date: today, end_date: dayjs().add(2, 'day').format('YYYY-MM-DD'), time: null, duration_min: 20, day_times: {}, skip_days: [], allow_busy: false });
    expect(await r.findByText('3 kunga yozish')).toBeTruthy();
  });

  it('shows a busy row, the per-day time goes into day_times and «Hal qilindi» turns on when it is clear', async () => {
    let n = 0;
    mock.onPost('sanatorium/procedures/assign/check').reply((cfg) => {
      n += 1;
      const b = JSON.parse(cfg.data);
      if (b.day_times?.[d1]) return [200, { ...busyCheck, busy: 0, days: busyCheck.days.map((d) => (d.date === d1 ? { ...d, time: b.day_times[d1], own_time: true, conflicts: [] } : d)) }];
      return [200, busyCheck];
    });
    const r = await open();
    expect(await r.findByTestId(`assign-conflict-${d1}-0`)).toHaveTextContent(/Other O/);
    await fireEvent.press(r.getByTestId(`assign-busy-time-${d1}`));
    await fireEvent.press(await r.findByTestId(`assign-busy-time-${d1}-up`.replace('-up', '-h-up')));
    await fireEvent.press(r.getByTestId(`assign-busy-time-${d1}-done`));
    await waitFor(() => {
      const posts = mock.history.post.filter((x) => x.url === 'sanatorium/procedures/assign/check');
      expect(JSON.parse(posts[posts.length - 1]!.data).day_times[d1]).toMatch(/^\d\d:\d\d$/);
    });
    expect(await r.findByTestId(`assign-solved-${d1}`)).toBeTruthy();
    expect(n).toBeGreaterThan(1);
  });

  it('save with busy days asks once and sends allow_busy', async () => {
    mock.onPost('sanatorium/procedures/assign/check').reply(200, busyCheck);
    mock.onPost('sanatorium/procedures/assign').reply(200, { procedure: { id: 1, name: 'Nevrolog', sessions_total: 3 }, sessions: [{}, {}, {}] });
    const r = await open();
    await r.findByTestId(`assign-conflict-${d1}-0`);
    await waitFor(() => expect(r.getByTestId('assign-save')).not.toBeDisabled());
    await fireEvent.press(r.getByTestId('assign-save'));
    await waitFor(() => expect(mock.history.post.some((x) => x.url === 'sanatorium/procedures/assign')).toBe(true));
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    expect(JSON.parse(mock.history.post.find((x) => x.url === 'sanatorium/procedures/assign')!.data).allow_busy).toBe(true);
    await waitFor(() => expect(mockToast.success).toHaveBeenCalledWith('Nevrolog: 3 kunga yozildi'));
  });

  it('a day that is already over is named, left out and does not block the rest', async () => {
    const days = busyCheck.days.slice(1).map((d) => ({ ...d, conflicts: [] }));
    mock.onPost('sanatorium/procedures/assign/check').reply(200, { ...busyCheck, busy: 0, count: 2, days, outside: [{ date: today, reason: 'in_the_past' }] });
    mock.onPost('sanatorium/procedures/assign').reply(200, { procedure: { id: 1, name: 'Nevrolog', sessions_total: 2 }, sessions: [{}, {}] });
    const r = await open();
    expect(await r.findByTestId('assign-outside')).toHaveTextContent(/yozilmaydi/);
    await waitFor(() => expect(r.getByTestId('assign-save')).not.toBeDisabled());
    await fireEvent.press(r.getByTestId('assign-save'));
    await waitFor(() => expect(mock.history.post.some((x) => x.url === 'sanatorium/procedures/assign')).toBe(true));
    expect(JSON.parse(mock.history.post.find((x) => x.url === 'sanatorium/procedures/assign')!.data).skip_days).toEqual([today]);
  });

  it('a 409 doctor_busy keeps the form and checks again', async () => {
    mock.onPost('sanatorium/procedures/assign/check').reply(200, { ...busyCheck, busy: 0, days: busyCheck.days.map((d) => ({ ...d, conflicts: [] })) });
    mock.onPost('sanatorium/procedures/assign').reply(409, { detail: { code: 'doctor_busy', params: { days: [] } } });
    const r = await open();
    await waitFor(() => expect(r.getByTestId('assign-save')).not.toBeDisabled());
    await fireEvent.press(r.getByTestId('assign-save'));
    expect(mockConfirm).not.toHaveBeenCalled();
    await waitFor(() => expect(mock.history.post.filter((x) => x.url === 'sanatorium/procedures/assign/check').length).toBeGreaterThan(1));
    expect(r.getByTestId('assign-save')).toBeTruthy();
    expect(r.queryByTestId('assign-error')).toBeTruthy();
  });
});

describe('doctor day block', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    useAuthStore.setState({ user: { type: 'employee', sanatorium_roles: ['doctor'] } as never, isAuthenticated: true } as never);
  });
  afterEach(() => mock.reset());
  const sess = { id: 21, procedure_id: 3, procedure_name: 'Nevrolog', sessions_total: 3, sessions_done: 0, stay_id: 5, guest_id: 9, room: null, starts_at: `${today}T10:00:00`, ends_at: `${today}T10:20:00`, duration_min: 20, status: 'planned', note: null, done_at: null, guest: { id: 9, full_name: 'Guest G' }, procedure_notes: 'Bosh og‘rig‘i', doctor: { id: 7, full_name: 'Dr Sobir', specialty: 'Nevrolog' } };
  it('marks a planned session done and reads the day again', async () => {
    mock.onGet('sanatorium/procedures/doctor-day').reply(200, { date: today, sessions: [sess], courses: [] });
    mock.onPost('sanatorium/procedure-sessions/21/mark').reply(200, { ...sess, status: 'done' });
    const { findByTestId, findByText } = await renderWithProviders(<DoctorDayBlock day={today} />);
    expect(await findByText('Muolajaga yozilganlar')).toBeTruthy();
    await fireEvent.press(await findByTestId('doctor-day-done-21'));
    await waitFor(() => expect(JSON.parse(mock.history.post[0]!.data)).toEqual({ status: 'done' }));
    await waitFor(() => expect(mock.history.get.filter((x) => x.url === 'sanatorium/procedures/doctor-day').length).toBeGreaterThan(1));
  });
  it('an older server draws nothing', async () => {
    mock.onGet('sanatorium/procedures/doctor-day').reply(404, { detail: 'Not Found' });
    const { queryByTestId } = await renderWithProviders(<DoctorDayBlock day={today} />);
    await waitFor(() => expect(mock.history.get.length).toBe(1));
    expect(queryByTestId('doctor-day-block')).toBeNull();
  });
});

describe('feature off, board, reschedule', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    useAuthStore.setState({ user: { type: 'employee', sanatorium_roles: ['registrar'] } as never, isAuthenticated: true } as never);
    mockConfirm.mockClear();
  });
  afterEach(() => mock.reset());
  it('hides the time fields and sends no time when procedure_schedule is off', async () => {
    seed();
    mock.onGet('sanatorium/me').reply(200, { features: { procedure_schedule: false } });
    mock.onPost('sanatorium/procedures/assign/check').reply(200, { ...busyCheck, busy: 0, days: busyCheck.days.map((d) => ({ ...d, conflicts: [] })) });
    const r = await renderWithProviders(<AssignSpecialistSheet stayId={5} visible onClose={jest.fn()} />);
    await fireEvent.press(await r.findByTestId('assign-specialty'));
    await fireEvent.press(await r.findByText('Nevrolog'));
    await waitFor(() => expect(mock.history.post.some((x) => x.url === 'sanatorium/procedures/assign/check')).toBe(true));
    expect(r.queryByTestId('assign-time')).toBeNull();
    expect(JSON.parse(mock.history.post[0]!.data)).toMatchObject({ time: null, day_times: {} });
  });
  const docSess = { id: 31, procedure_id: 3, procedure_name: 'Nevrolog', sessions_total: 3, sessions_done: 0, stay_id: 5, guest_id: 9, room: null, staff_id: 7, starts_at: `${today}T10:00:00`, ends_at: `${today}T10:20:00`, duration_min: 20, status: 'planned', note: null, done_at: null, guest: { id: 9, full_name: 'Guest G' }, doctor: { id: 7, full_name: 'Dr Sobir', specialty: 'Nevrolog' } };
  it('the board lists sessions at specialists; moving one asks once on doctor_busy and resends allow_busy', async () => {
    mock.onGet('sanatorium/procedure-sessions/board').reply(200, { date: today, rooms: [], unassigned: [], at_doctors: [docSess] });
    mock.onGet('sanatorium/procedure-rooms').reply(200, []);
    let n = 0;
    mock.onPatch('sanatorium/procedure-sessions/31').reply(() => (++n === 1 ? [409, { detail: { code: 'doctor_busy', params: { days: [] } } }] : [200, docSess]));
    const r = await renderWithProviders(<ScheduleBoard />);
    expect(await r.findByTestId('board-at-doctors')).toBeTruthy();
    await fireEvent.press(await r.findByTestId('session-31-move'));
    expect(r.queryByTestId('move-room')).toBeNull();
    await fireEvent.press(await r.findByTestId('move-save'));
    await waitFor(() => expect(mock.history.patch.length).toBe(2));
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    const [a, b] = mock.history.patch.map((x) => JSON.parse(x.data));
    expect(a.room_id).toBeUndefined();
    expect(a.allow_busy).toBeUndefined();
    expect(b.allow_busy).toBe(true);
  });
});

describe('who sees «Mutaxassisga yozish»', () => {
  afterEach(() => mock.reset());
  const render = async (roles: string[], extra: Record<string, unknown> = {}) => {
    await i18n.changeLanguage('uz-Latn');
    useAuthStore.setState({ user: { type: 'employee', sanatorium_roles: roles, ...extra } as never, isAuthenticated: true } as never);
    mock.onGet('sanatorium/procedure-names').reply(200, [{ id: 1, name: 'Massaj', sessions_total: 5, time_text: null, place: null, notes: null }]);
    return renderWithProviders(<ReceptionPrescribeSheet stayId={9} visible onClose={jest.fn()} />);
  };
  it('the registrar sees the button', async () => {
    const r = await render(['registrar']);
    expect(await r.findByTestId('bulk-assign')).toBeTruthy();
  });
  it('a nurse does not (the server refuses anybody but the registrar)', async () => {
    const r = await render(['nurse']);
    await r.findByTestId('bulk-pick-1');
    expect(r.queryByTestId('bulk-assign')).toBeNull();
  });
});
