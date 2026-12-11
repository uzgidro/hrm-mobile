// The doctor's visit without a connection: speech and text stay on the device and leave by themselves later.
import React from 'react';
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
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: () => mockBack(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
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
  [mockBack, ...Object.values(mockToast)].forEach((f) => f.mockClear());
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

it('the visit left half-written is restored, and can be cleared', async () => {
  const first = await renderWithProviders(<AppointmentScreen />);
  await fireEvent.changeText(await screen.findByTestId('appt-complaint'), 'yarim');
  await waitFor(async () => expect(await countUnsent()).toBe(1));
  await first.unmount();
  await renderWithProviders(<AppointmentScreen />);
  await waitFor(() => expect(screen.getByTestId('appt-complaint').props.value).toBe('yarim'));
  await fireEvent.press(screen.getByTestId('appt-restored-clear'));
  await waitFor(() => expect(screen.getByTestId('appt-complaint').props.value).toBe(''));
  expect(await countUnsent()).toBe(0);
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
