// 2026-12-17 round, the parts: long texts, phrase chips, the prescribe / referral windows with «when» and «who», what is
// left unsent in them, the doctor's own list and the treatments of the doctor's day.
import React, { useState } from 'react';
import { Text } from 'react-native';
import dayjs from 'dayjs';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import i18n from '@/i18n';
import { dropUnsent, forgetUnsent, listUnsent } from '@/lib/unsent';
import { useAuthStore } from '@/store/authStore';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import { DoctorDayBlock } from '../components/DoctorDayBlock';
import { isLongText, MoreText } from '../components/MoreText';
import { PhraseChips } from '../components/PhraseChips';
import { ProcedureSheet } from '../components/ProcedureSheet';
import { ReferSheet } from '../components/ReferSheet';
import MyListsScreen from '../screens/MyListsScreen';
import type { Appointment } from '../types';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) }, useLocalSearchParams: () => ({}) }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@/lib/toast', () => ({ ...jest.requireActual('@/lib/toast'), toast: { success: (...a: unknown[]) => mockToast.success(...a), error: (...a: unknown[]) => mockToast.error(...a), info: (...a: unknown[]) => mockToast.info(...a) } }));
const mockConfirm = jest.fn((..._a: unknown[]) => Promise.resolve(true));
jest.mock('@/lib/confirm', () => ({ confirm: (...a: unknown[]) => mockConfirm(...a) }));

const BULK = 'sanatorium/procedures/bulk';
const DAY = 'sanatorium/procedures/doctor-day';
const today = dayjs().format('YYYY-MM-DD');
const appt = { id: 5, stay_id: 7, guest_id: 8, scheduled_at: `${today}T09:00:00`, duration_min: 20, status: 'scheduled', specialty: 'Terapevt', doctor: null, nurse_notified_at: null, finished_at: null, guest: { id: 8, full_name: 'Aliyev V' } } as unknown as Appointment;
const own = (over: object) => ({ id: 1, name: 'Parafin', sessions_total: 5, time_text: null, place: null, notes: null, used_count: 0, specialty_id: null, ...over });
const refused = (...f: string[]) => ({ detail: f.map((x) => ({ type: 'extra_forbidden', loc: ['body', 'items', 0, x] })) });
let mock: MockAdapter;
const posted = (url: string) => mock.history.post.filter((r) => r.url === url).map((r) => JSON.parse(r.data));

beforeEach(async () => {
  mock = new MockAdapter(apiClient);
  mock.onGet('sanatorium/me').reply(200, { features: {} });
  mock.onGet('sanatorium/specialties').reply(200, [{ id: 2, name: 'Massaj', kind: 'doctor', is_active: true }, { id: 3, name: 'Logoped', kind: 'doctor', is_active: true }]);
  mock.onGet('sanatorium/staff').reply(200, [{ id: 70, full_name: 'Karimova N', specialty_id: 2, specialty_ids: [2], is_active: true }]);
  [mockConfirm, ...Object.values(mockToast)].forEach((f) => f.mockClear());
  await i18n.changeLanguage('uz-Latn');
  useAuthStore.setState({ user: { id: 1, type: 'employee', sanatorium_roles: ['doctor'] } as never, isAuthenticated: true } as never);
});
afterEach(async () => {
  await dropUnsent('draft', '');
  forgetUnsent();
  mock.restore();
});

describe('long texts', () => {
  it('counts lines by the width and by the line breaks', () => {
    expect(isLongText('qisqa', 2, 390)).toBe(false);
    expect(isLongText('a'.repeat(200), 2, 390)).toBe(true);
    expect(isLongText('1\n2\n3', 2, 390)).toBe(true);
  });
  it('a long one is cut until asked for, a short one has no button', async () => {
    await renderWithProviders(<><MoreText text={'so‘z '.repeat(120)} testID="long" /><MoreText text="qisqa" testID="short" /></>);
    expect(screen.getByTestId('long-more')).toHaveTextContent('To‘liq ko‘rish');
    expect(screen.queryByTestId('short-more')).toBeNull();
    await fireEvent.press(screen.getByTestId('long-more'));
    expect(screen.getByTestId('long-more')).toHaveTextContent('Yig‘ish');
  });
});

describe('phrase chips', () => {
  const Field = () => {
    const [v, setV] = useState('');
    return <><PhraseChips field="recommendation" value={v} onChange={setV} testID="ph" /><Text testID="val">{v}</Text></>;
  };
  const long = `Kuniga uch mahal ovqatdan keyin ${'iliq suv bilan '.repeat(12)}ichilsin.`;
  it('a long press shows the whole text and adds it; «To‘liq ko‘rish» opens the texts in full', async () => {
    mock.onGet('sanatorium/my-phrases').reply(200, [{ id: 1, field: 'recommendation', text: long, used_count: 3 }, { id: 2, field: 'recommendation', text: 'Parhez', used_count: 1 }]);
    mock.onPost().reply(200, {});
    await renderWithProviders(<Field />);
    await fireEvent(await screen.findByTestId('ph-1'), 'longPress');
    expect(await screen.findByTestId('ph-full')).toHaveTextContent(new RegExp('ichilsin'));
    await fireEvent.press(screen.getByTestId('ph-full-add'));
    await waitFor(() => expect(screen.getByTestId('val')).toHaveTextContent(long));
    await fireEvent.press(screen.getByTestId('ph-more'));
    expect(await screen.findByTestId('ph-all')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ph-less'));
    expect(screen.queryByTestId('ph-all')).toBeNull();
  });
});

describe('the prescribe window', () => {
  const open = (presets: object[], onClose = jest.fn()) => {
    mock.onGet('sanatorium/my-procedures').reply(200, presets);
    return renderWithProviders(<ProcedureSheet appt={appt} onClose={onClose} />);
  };
  it('a saved treatment without a time goes to the queue, or gets a time; its specialty comes along', async () => {
    mock.onPost(BULK).reply(200, []);
    const onClose = jest.fn();
    await open([own({ id: 1, specialty_id: 2 }), own({ id: 2, name: 'Vanna', time_text: 'ertalab' }), own({ id: 3, name: 'Dush' })], onClose);
    for (const id of [1, 2, 3]) await fireEvent.press(await screen.findByTestId(`bulk-pick-${id}`));
    expect(screen.getByTestId('bulk-who-1-specialty')).toHaveTextContent(/Massaj/);
    expect(screen.queryByTestId('bulk-when-1-words')).toBeNull();
    // Words stay words, and can be edited.
    await fireEvent.changeText(screen.getByTestId('bulk-when-2-words'), 'kechqurun');
    await fireEvent.press(screen.getByTestId('bulk-when-3-timed'));
    await fireEvent.press(screen.getByTestId('bulk-save'));
    expect(await screen.findByTestId('bulk-error')).toHaveTextContent(i18n.t('sanVisit.timeEmpty'));
    await fireEvent.press(screen.getByTestId('bulk-when-3-time'));
    await fireEvent.press(await screen.findByTestId('bulk-when-3-time-done'));
    await fireEvent.press(screen.getByTestId('bulk-save'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const { items } = posted(BULK)[0];
    expect(items[0]).toMatchObject({ name: 'Parafin', specialty_id: 2 });
    expect(items[0]).not.toHaveProperty('time_text');
    expect(items[0]).not.toHaveProperty('doctor_staff_id');
    expect(items[1]).toMatchObject({ name: 'Vanna', time_text: 'kechqurun' });
    expect(items[2].time_text).toMatch(/^\d\d:\d\d$/);
  });
  it('a specialty without a name is enough; one nobody works in cannot be chosen', async () => {
    mock.onPost(BULK).reply(200, []);
    const onClose = jest.fn();
    await open([], onClose);
    await fireEvent.press(await screen.findByTestId('bulk-typed-who-specialty'));
    expect(await screen.findByText('Bu mutaxassislikda xodim yo‘q')).toBeTruthy();
    await fireEvent.press(await screen.findByText('Massaj'));
    await fireEvent.press(await screen.findByTestId('bulk-typed-who-doctor'));
    await fireEvent.press(await screen.findByText('Karimova N'));
    await fireEvent.press(screen.getByTestId('bulk-save'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(posted(BULK)[0].items[0]).toMatchObject({ name: 'Massaj', specialty_id: 2, doctor_staff_id: 70, remember: true });
  });
  it('an older server: prescribed by its name, the specialty goes into the note', async () => {
    mock.onPost(BULK).reply((c) => (JSON.parse(c.data).items[0].specialty_id ? [422, refused('specialty_id')] : [200, []]));
    const onClose = jest.fn();
    await open([own({ specialty_id: 2, notes: 'Bel' })], onClose);
    await fireEvent.press(await screen.findByTestId('bulk-pick-1'));
    await fireEvent.press(screen.getByTestId('bulk-save'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const last = posted(BULK).at(-1).items[0];
    expect(last).toMatchObject({ name: 'Parafin', notes: 'Kim bajaradi: Massaj\nBel' });
    expect(last).not.toHaveProperty('specialty_id');
  });
  it('closed without sending: the choice comes back, and can be cleared', async () => {
    const first = await open([own({})]);
    await fireEvent.press(await screen.findByTestId('bulk-pick-1'));
    await fireEvent.changeText(screen.getByTestId('bulk-sessions-1'), '9');
    await waitFor(async () => expect((await listUnsent('draft', 'sanatorium|rx:v5'))[0]?.value).toMatchObject({ ticked: { 1: { sessions: '9' } } }));
    await first.unmount();
    await open([own({})]);
    expect(await screen.findByTestId('bulk-restored')).toBeTruthy();
    expect(screen.getByTestId('bulk-sessions-1').props.value).toBe('9');
    await fireEvent.press(screen.getByTestId('bulk-restored-clear'));
    await waitFor(() => expect(screen.queryByTestId('bulk-sessions-1')).toBeNull());
    expect(await listUnsent('draft', 'sanatorium|rx:')).toHaveLength(0);
  });
});

it('the referral window keeps who was ticked and the note until they are sent', async () => {
  const first = await renderWithProviders(<ReferSheet appt={appt} onClose={jest.fn()} />);
  await fireEvent.press(await screen.findByTestId('refer-pick-d70'));
  await fireEvent.changeText(screen.getByTestId('refer-note'), 'Tekshiring');
  await waitFor(async () => expect((await listUnsent('draft', 'sanatorium|refer:5'))[0]?.value).toMatchObject({ note: 'Tekshiring', picked: [{ key: 'd70' }] }));
  await first.unmount();
  mock.onPost('sanatorium/appointments/5/referrals').reply(200, [{ id: 10 }]);
  const onClose = jest.fn();
  await renderWithProviders(<ReferSheet appt={appt} onClose={onClose} />);
  expect(await screen.findByTestId('refer-restored')).toBeTruthy();
  expect(screen.getByTestId('refer-note').props.value).toBe('Tekshiring');
  await fireEvent.press(screen.getByTestId('refer-save'));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(await listUnsent('draft', 'sanatorium|refer:')).toHaveLength(0);
});

describe('the own list', () => {
  it('shows the queue and the specialty; an untouched specialty is not sent, a chosen one is', async () => {
    mock.onGet('sanatorium/my-procedures').reply(200, [own({ specialty_id: 2 }), own({ id: 2, name: 'Dush', time_text: '09:00' })]);
    mock.onGet('sanatorium/my-phrases').reply(200, []);
    mock.onPut().reply(200, own({}));
    await renderWithProviders(<MyListsScreen />);
    await waitFor(() => expect(screen.getByTestId('my-proc-1')).toHaveTextContent(/Navbat bo‘yicha · Massaj/));
    expect(screen.getByTestId('my-proc-2')).toHaveTextContent(/09:00/);
    await fireEvent.press(screen.getByTestId('my-proc-edit-1'));
    await fireEvent.press(await screen.findByTestId('my-proc-save'));
    await waitFor(() => expect(mock.history.put).toHaveLength(1));
    expect(JSON.parse(mock.history.put[0]!.data)).toEqual({ name: 'Parafin', sessions_total: 5, time_text: null, place: null, notes: null });
    await waitFor(() => expect(screen.queryByTestId('my-proc-form')).toBeNull());
    await fireEvent.press(screen.getByTestId('my-proc-edit-2'));
    await fireEvent.press(await screen.findByTestId('my-proc-when-queue'));
    await fireEvent.press(screen.getByTestId('my-proc-who-specialty'));
    await fireEvent.press((await screen.findAllByText('Massaj')).at(-1)!);
    await fireEvent.press(screen.getByTestId('my-proc-save'));
    await waitFor(() => expect(mock.history.put).toHaveLength(2));
    expect(JSON.parse(mock.history.put[1]!.data)).toMatchObject({ name: 'Dush', time_text: null, specialty_id: 2 });
  });
});

describe('treatments of the doctor’s day', () => {
  const course = (over: object) => ({ id: 31, stay_id: 7, guest_id: 9, name: 'Massaj', specialty: 'Massaj', sessions_total: 5, sessions_done: 1, time_text: null, place: null, notes: null, status: 'active', guest: { id: 9, full_name: 'Guest G' }, ...over });
  it('the queue, the room, who is served and who is not here yet', async () => {
    mock.onGet(DAY).reply(200, { date: today, sessions: [], waiting: 4, finished: 2, courses: [
      course({ done_today: false, in_house: true, room_number: '204' }), course({ id: 32, time_text: '10:30', done_today: true, in_house: true }), course({ id: 33, done_today: false, in_house: false })] });
    mock.onPost('sanatorium/procedures/32/tick').replyOnce(409, { detail: { code: 'already_done_today', params: {} } }).onPost('sanatorium/procedures/32/tick').reply(200, {});
    await renderWithProviders(<DoctorDayBlock day={today} />);
    expect(await screen.findByTestId('doctor-day-waiting')).toHaveTextContent('Navbatda: 4');
    expect(screen.getByTestId('doctor-day-finished')).toHaveTextContent(/2/);
    expect(screen.getByTestId('doctor-day-queue-31')).toHaveTextContent('Navbat');
    expect(screen.getByTestId('doctor-day-course-31')).toHaveTextContent(/204/);
    expect(screen.getByTestId('doctor-day-tick-31')).toBeTruthy();
    expect(screen.getByTestId('doctor-day-course-32')).toHaveTextContent(/10:30/);
    expect(screen.getByTestId('doctor-day-today-32')).toHaveTextContent('Bugun qilindi');
    expect(screen.queryByTestId('doctor-day-tick-32')).toBeNull();
    expect(screen.getByTestId('doctor-day-away-33')).toBeTruthy();
    expect(screen.queryByTestId('doctor-day-tick-33')).toBeNull();
    // One more the same day is asked about first.
    await fireEvent.press(screen.getByTestId('doctor-day-again-32'));
    await waitFor(() => expect(posted('sanatorium/procedures/32/tick')).toHaveLength(2));
    expect(mockConfirm).toHaveBeenCalledTimes(1);
  });
  it('an older server without the new fields: counted here, everybody can be marked', async () => {
    mock.onGet(DAY).reply(200, { date: today, sessions: [], courses: [course({}), course({ id: 32 })] });
    mock.onPost('sanatorium/procedures/31/tick').reply(200, {});
    await renderWithProviders(<DoctorDayBlock day={today} />);
    expect(await screen.findByTestId('doctor-day-waiting')).toHaveTextContent('Navbatda: 2');
    expect(screen.queryByTestId('doctor-day-finished')).toBeNull();
    const asked = mock.history.get.filter((r) => r.url === DAY).length;
    await fireEvent.press(screen.getByTestId('doctor-day-tick-31'));
    await waitFor(() => expect(mock.history.get.filter((r) => r.url === DAY).length).toBeGreaterThan(asked));
  });
  it('read only: no buttons', async () => {
    mock.onGet(DAY).reply(200, { date: today, sessions: [], courses: [course({})] });
    await renderWithProviders(<DoctorDayBlock day={today} readOnly />);
    expect(await screen.findByTestId('doctor-day-course-31')).toBeTruthy();
    expect(screen.queryByTestId('doctor-day-tick-31')).toBeNull();
  });
});
