// The doctor's visit without a connection: speech and text stay on the device and leave by themselves later.
import React from 'react';
import { AppState } from 'react-native';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import i18n from '@/i18n';
import { countUnsent, dropUnsent, forgetUnsent, listUnsent, putUnsent } from '@/lib/unsent';
import { useAuthStore } from '@/store/authStore';
import { act, fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import { VisitOutbox } from '../components/VisitOutbox';
import AppointmentScreen from '../screens/AppointmentScreen';
import DoctorScreen from '../screens/DoctorScreen';
import { todayIso } from '../utils/sanatorium';

const mockBack = jest.fn();
const mockPush = jest.fn();
const mockConfirm = jest.fn((..._a: unknown[]) => Promise.resolve(true));
jest.mock('@/lib/confirm', () => ({ confirm: (...a: unknown[]) => mockConfirm(...a) }));
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: () => mockBack(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => ({ id: '3', guestId: '10' }),
}));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@/lib/toast', () => ({ ...jest.requireActual('@/lib/toast'), toast: { success: (...a: unknown[]) => mockToast.success(...a), error: (...a: unknown[]) => mockToast.error(...a), info: (...a: unknown[]) => mockToast.info(...a) } }));
const mockStop = jest.fn(async () => ({ uri: 'file:///cache/r.m4a', name: 'speech.m4a', mimeType: 'audio/mp4' }));
jest.mock('@/features/medicalExam/dictation/recorder', () => ({
  canRecord: () => true,
  askMicPermission: async () => 'granted',
  startRecording: async () => ({ stop: mockStop }),
  deleteRecording: jest.fn(async () => undefined),
}));

const FINISH = 'sanatorium/appointments/3/finish';
const SPEECH = 'sanatorium/dictation';
const row = { id: 3, stay_id: 1, guest_id: 10, scheduled_at: `${todayIso()}T09:00:00`, duration_min: 20, status: 'scheduled', specialty: 'Terapevt', doctor: null, nurse_notified_at: null, finished_at: null, guest: { id: 10, full_name: 'Karimova N' } };
let mock: MockAdapter;

const online = () => {
  mock.reset();
  mock.onGet('sanatorium/me').reply(200, { features: {} });
  mock.onGet(SPEECH).reply(200, { enabled: true });
  mock.onGet('sanatorium/appointments').reply(200, [row]);
  mock.onGet('sanatorium/my-guests').reply(200, []);
  mock.onGet('sanatorium/guests/10').reply(200, { guest: { id: 10, full_name: 'Karimova N' }, appointments: [row], stays: [], procedures: [] });
};
const offline = () => {
  mock.reset();
  mock.onAny().networkError();
};

beforeEach(async () => {
  mock = new MockAdapter(apiClient);
  [mockBack, mockPush, mockConfirm, ...Object.values(mockToast)].forEach((f) => f.mockClear());
  await i18n.changeLanguage('uz-Latn');
  useAuthStore.setState({ user: { id: 1, type: 'employee', sanatorium_roles: ['doctor'] } as never, isAuthenticated: true } as never);
  online();
});
afterEach(async () => {
  for (const kind of ['clip', 'draft', 'cache'] as const) await dropUnsent(kind, '');
  forgetUnsent();
  jest.restoreAllMocks();
  mock.restore();
});

it('a visit finished without a connection is kept, marked on the desk and sent when the connection returns', async () => {
  const visit = await renderWithProviders(<AppointmentScreen />);
  await fireEvent.changeText(await screen.findByTestId('appt-complaint'), 'Bosh og‘rig‘i');
  await fireEvent.changeText(screen.getByTestId('appt-diagnosis'), 'Migren');
  offline();
  await fireEvent.press(screen.getByTestId('appt-finish'));
  await waitFor(() => expect(mockToast.info).toHaveBeenCalledWith(expect.stringContaining('shu qurilmada saqlandi')));
  expect(mockBack).toHaveBeenCalledTimes(1);
  await visit.unmount();

  online();
  const desk = await renderWithProviders(<DoctorScreen />);
  expect(await screen.findByTestId('appt-unsent-3')).toHaveTextContent('Aloqa kutilmoqda');
  await desk.unmount();

  mock.onPost(FINISH).reply(200, { ...row, status: 'done' });
  await renderWithProviders(<VisitOutbox />);
  await waitFor(() => expect(mockToast.success).toHaveBeenCalledWith('Karimova N: qabul yozuvi yuborildi'));
  const sent = mock.history.post.filter((r) => r.url === FINISH);
  expect(sent).toHaveLength(1);
  expect(JSON.parse(sent[0]!.data)).toMatchObject({ complaint: 'Bosh og‘rig‘i', diagnosis: 'Migren' });
  expect(await countUnsent()).toBe(0);
});

it('a visit the server refuses is not thrown away: it comes back as a draft', async () => {
  await putUnsent({ id: 'draft|sanatorium|visit:3', kind: 'draft', key: 'sanatorium|visit:3', title: 'Karimova N', ready: true, value: { complaint: 'a', diagnosis: 'b', recommendation: '' } });
  mock.onPost(FINISH).reply(409, { detail: 'Bekor qilingan' });
  await renderWithProviders(<VisitOutbox />);
  await waitFor(() => expect(mockToast.error).toHaveBeenCalled());
  const [left] = await listUnsent('draft', '');
  expect(left).toMatchObject({ ready: false, value: { complaint: 'a', diagnosis: 'b' } });
});

const DRAFT = 'sanatorium/appointments/3/draft';
const DRAFTS = 'sanatorium/visit-drafts';
const puts = () => mock.history.put.filter((r) => r.url === DRAFT).map((r) => JSON.parse(r.data));

it('an older server without drafts: the visit left half-written is restored from the device, and can be cleared', async () => {
  const first = await renderWithProviders(<AppointmentScreen />);
  await fireEvent.changeText(await screen.findByTestId('appt-complaint'), 'yarim');
  await waitFor(async () => expect(await countUnsent()).toBe(1));
  await first.unmount();
  await waitFor(() => expect(mockToast.info).toHaveBeenCalledWith('Qoralama shu qurilmada saqlandi'));
  expect(await countUnsent()).toBe(1);
  await renderWithProviders(<AppointmentScreen />);
  await waitFor(() => expect(screen.getByTestId('appt-complaint').props.value).toBe('yarim'));
  mockConfirm.mockResolvedValueOnce(false);
  await fireEvent.press(screen.getByTestId('appt-restored-clear'));
  await waitFor(() => expect(mockConfirm).toHaveBeenCalledTimes(1));
  expect(screen.getByTestId('appt-complaint').props.value).toBe('yarim');
  await fireEvent.press(screen.getByTestId('appt-restored-clear'));
  await waitFor(() => expect(screen.getByTestId('appt-complaint').props.value).toBe(''));
  expect(await countUnsent()).toBe(0);
  expect(mockToast.error).not.toHaveBeenCalled();
});

it('leaving an unfinished visit makes it a draft on the server, and nothing stays on the device', async () => {
  mock.onGet(DRAFT).reply(200, { draft: null, at: null });
  mock.onPut(DRAFT).reply(200, { draft: {}, at: null });
  const visit = await renderWithProviders(<AppointmentScreen />);
  await fireEvent.changeText(await screen.findByTestId('appt-complaint'), 'Bosh og‘rig‘i');
  await waitFor(async () => expect(await countUnsent()).toBe(1));
  await visit.unmount();
  await waitFor(() => expect(mockToast.success).toHaveBeenCalledWith('Qoralama saqlandi'));
  expect(puts()).toEqual([expect.objectContaining({ complaint: 'Bosh og‘rig‘i' })]);
  expect(await countUnsent()).toBe(0);
});

it('a visit only looked at sends nothing', async () => {
  mock.onGet(DRAFT).reply(200, { draft: null, at: null });
  const visit = await renderWithProviders(<AppointmentScreen />);
  await screen.findByTestId('appt-complaint');
  await waitFor(() => expect(mock.history.get.some((r) => r.url === DRAFT)).toBe(true));
  await visit.unmount();
  await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  expect(puts()).toHaveLength(0);
  expect(mockToast.success).not.toHaveBeenCalled();
});

it('the draft of another device is restored, left as it is, and deleted on request', async () => {
  mock.onGet(DRAFT).reply(200, { draft: { complaint: 'Boshqa telefon', diagnosis: null, recommendation: null }, at: `${todayIso()}T10:00:00` });
  mock.onPut(DRAFT).reply(200, { draft: null, at: null });
  const first = await renderWithProviders(<AppointmentScreen />);
  await waitFor(() => expect(screen.getByTestId('appt-complaint').props.value).toBe('Boshqa telefon'));
  expect(screen.getByTestId('appt-restored')).toBeTruthy();
  await first.unmount();
  await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  expect(puts()).toHaveLength(0);
  expect(await countUnsent()).toBe(0);
  await renderWithProviders(<AppointmentScreen />);
  await fireEvent.press(await screen.findByTestId('appt-restored-clear'));
  await waitFor(() => expect(screen.getByTestId('appt-complaint').props.value).toBe(''));
  expect(puts()).toEqual([{ complaint: null, diagnosis: null, recommendation: null }]);
});

it('a finished visit leaves no draft behind', async () => {
  mock.onGet(DRAFT).reply(200, { draft: null, at: null });
  mock.onPost(FINISH).reply(200, { ...row, status: 'done' });
  const visit = await renderWithProviders(<AppointmentScreen />);
  await fireEvent.changeText(await screen.findByTestId('appt-complaint'), 'a');
  await fireEvent.changeText(screen.getByTestId('appt-diagnosis'), 'b');
  await fireEvent.press(screen.getByTestId('appt-finish'));
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
  await visit.unmount();
  await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  expect(puts()).toHaveLength(0);
  expect(await countUnsent()).toBe(0);
});

it('the desk lists unfinished visits of the server and of this device once, marks them and sends the device\'s', async () => {
  const old = { ...row, id: 9, guest_id: 12, scheduled_at: '2026-12-01T09:00:00', room_number: '204', guest: { id: 12, full_name: 'Eski Mehmon' }, draft_at: '2026-12-01T09:30:00' };
  mock.onGet(DRAFTS).reply(200, [old, { ...row, draft_at: '2026-12-01T08:00:00' }]);
  await putUnsent({ id: 'draft|sanatorium|visit:3', kind: 'draft', key: 'sanatorium|visit:3', title: 'Karimova N', about: { guest_id: 10, scheduled_at: row.scheduled_at }, value: { complaint: 'yarim', diagnosis: '', recommendation: '' } });
  mock.onPut(DRAFT).reply(200, {});
  const front = jest.spyOn(AppState, 'addEventListener');
  await renderWithProviders(<DoctorScreen />);
  expect(await screen.findByTestId('desk-draft-9')).toHaveTextContent(/Eski Mehmon.*204/);
  expect(screen.getByTestId('desk-drafts')).toHaveTextContent(/Tugallanmagan qabullar: 2/);
  expect(await screen.findByTestId('appt-unsent-3')).toHaveTextContent('Qoralama');
  // The app comes back to the front: what could not be sent is tried at once.
  await act(async () => front.mock.calls.forEach(([, fn]) => fn('active')));
  await waitFor(() => expect(puts()).toEqual([expect.objectContaining({ complaint: 'yarim' })]));
  await waitFor(async () => expect(await countUnsent()).toBe(0));
  await fireEvent.press(screen.getByTestId('desk-draft-9'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/sanatorium-appointment', params: { id: '9', guestId: '12' } });
});

it('an older server without drafts: no block and no error on the desk', async () => {
  await renderWithProviders(<DoctorScreen />);
  await screen.findByTestId('appt-3');
  await waitFor(() => expect(mock.history.get.some((r) => r.url === DRAFTS)).toBe(true));
  expect(screen.queryByTestId('desk-drafts')).toBeNull();
  expect(screen.queryByTestId('appt-unsent-3')).toBeNull();
  expect(mockToast.error).not.toHaveBeenCalled();
});

it('speech without a connection waits on the device, blocks finishing and becomes text later', async () => {
  let now = Date.now();
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  await renderWithProviders(<AppointmentScreen />);
  const mic = await screen.findByTestId('appt-complaint-mic');
  offline();
  await fireEvent(mic, 'responderGrant');
  now += 5000;
  await fireEvent(mic, 'responderRelease');
  expect(await screen.findByTestId('dictation-waiting')).toBeTruthy();
  expect(screen.getByTestId('appt-wait-speech')).toBeTruthy();
  online();
  mock.onPost(SPEECH).reply(200, { text: 'Boshi og‘riydi.' });
  await fireEvent.press(screen.getByTestId('dictation-retry'));
  await waitFor(() => expect(screen.getByTestId('appt-complaint').props.value).toBe('Boshi og‘riydi.'));
  await waitFor(() => expect(screen.queryByTestId('appt-wait-speech')).toBeNull());
});

it('the app opened without a connection shows today\'s list, with its time and no error toast', async () => {
  const first = await renderWithProviders(<DoctorScreen />);
  await screen.findByTestId('appt-3');
  await waitFor(async () => expect((await listUnsent('cache', 'sanatorium|desk'))).toHaveLength(1));
  await first.unmount();
  offline();
  await renderWithProviders(<DoctorScreen />);
  expect(await screen.findByTestId('appt-3')).toBeTruthy();
  expect(await screen.findByTestId('desk-offline')).toHaveTextContent(/Aloqa yo‘q\. Ro‘yxat soat \d\d:\d\d/);
  expect(mockToast.error).not.toHaveBeenCalled();
});

it('yesterday\'s list is never shown as today\'s', async () => {
  await putUnsent({ id: 'sanatorium|desk', kind: 'cache', key: 'sanatorium|desk', value: { day: '2020-01-01', rows: [row] } });
  offline();
  await renderWithProviders(<DoctorScreen />);
  await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  expect(screen.queryByTestId('appt-3')).toBeNull();
});
