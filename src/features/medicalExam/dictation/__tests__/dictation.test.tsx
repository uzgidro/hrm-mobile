// The microphone inside the real record form: what reaches the field, and what must never reach it.
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { MEDICAL_CHECKUPS, MEDICAL_DICTATION, MEDICAL_EMPLOYEE } from '@/api/urls';
import { useAuthStore } from '@/store/authStore';
import { act, fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import PatientCardScreen from '../../screens/PatientCardScreen';
import { askMicPermission, canRecord, deleteRecording, startRecording } from '../recorder';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: '9' }),
}));
jest.mock('@/lib/toast', () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock('../recorder', () => ({
  canRecord: jest.fn(),
  askMicPermission: jest.fn(),
  startRecording: jest.fn(),
  deleteRecording: jest.fn(async () => undefined),
}));

const FILE = { uri: 'file:///cache/r.m4a', name: 'speech.m4a', mimeType: 'audio/mp4' };
const stop = jest.fn();
let mock: MockAdapter;
let now = 0;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  now = 1_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.mocked(canRecord).mockReturnValue(true);
  jest.mocked(askMicPermission).mockResolvedValue('granted');
  jest.mocked(startRecording).mockResolvedValue({ stop });
  stop.mockResolvedValue(FILE);
  useAuthStore.setState({
    user: { id: 1, type: 'employee', employee: { id: 5 }, is_doctor: true, medical_specialties: [{ id: 2, name: 'Terapevt' }] } as never,
    isAuthenticated: true,
  } as never);
  mock.onGet(MEDICAL_DICTATION).reply(200, { enabled: true });
  mock.onGet(MEDICAL_EMPLOYEE(9)).reply(200, {
    employee: { id: 9, legal_name: 'Aliyev Vali' },
    checkups: [
      { id: 2, checkup_date: '2026-10-01', conclusion: 'Ikkinchi', can_edit: true },
      { id: 3, checkup_date: '2026-09-01', conclusion: 'Uchinchi', can_edit: true },
    ],
    can_add_checkup: true,
  });
});
afterEach(() => {
  mock.restore();
  jest.restoreAllMocks();
});

const openForm = async () => {
  await renderWithProviders(<PatientCardScreen />);
  await fireEvent.press(await screen.findByTestId('add-record'));
};
const hold = async (field: string, ms = 5000) => {
  await fireEvent(await screen.findByTestId(`${field}-mic`), 'responderGrant');
  now += ms;
};
const letGo = (field: string) => fireEvent(screen.getByTestId(`${field}-mic`), 'responderRelease');
const value = (field: string) => screen.getByTestId(field).props.value as string;

it('hold, speak, let go → the text is added, the numbers are listed and the recording is deleted', async () => {
  mock.onPost(MEDICAL_DICTATION).reply(200, { text: 'Bosim 150/90. Kuniga 500 mg.' });
  await openForm();
  await fireEvent.changeText(await screen.findByTestId('record-conclusion'), 'Shikoyati bor.');
  await hold('record-conclusion');
  await letGo('record-conclusion');
  await waitFor(() => expect(value('record-conclusion')).toBe('Shikoyati bor. Bosim 150/90. Kuniga 500 mg.'));
  expect(screen.getByTestId('dictation-numbers')).toHaveTextContent(/150\/90 · 500/);
  expect(value('record-recommendation')).toBe('');
  await waitFor(() => expect(deleteRecording).toHaveBeenCalledWith(FILE));
});

it('puts the text at the cursor', async () => {
  mock.onPost(MEDICAL_DICTATION).reply(200, { text: 'surunkali' });
  await openForm();
  const field = await screen.findByTestId('record-conclusion');
  await fireEvent.changeText(field, 'Gastrit, dori');
  await fireEvent(field, 'selectionChange', { nativeEvent: { selection: { start: 0, end: 0 } } });
  await hold('record-conclusion');
  await letGo('record-conclusion');
  await waitFor(() => expect(value('record-conclusion')).toBe('surunkali Gastrit, dori'));
});

it('a diagnosis name is put in without the final dot', async () => {
  mock.onPost(MEDICAL_DICTATION).reply(200, { text: 'Surunkali gastrit.' });
  await openForm();
  await fireEvent.press(await screen.findByTestId('diagnosis-add'));
  await hold('diagnosis-0-name');
  await letGo('diagnosis-0-name');
  await waitFor(() => expect(value('diagnosis-0-name')).toBe('Surunkali gastrit'));
});

it('the record cannot be saved while a text is on its way', async () => {
  let answer: (v: [number, unknown]) => void = () => undefined;
  mock.onPost(MEDICAL_DICTATION).reply(() => new Promise((r) => { answer = r; }));
  mock.onPost(MEDICAL_CHECKUPS).reply(200, { id: 50 });
  await openForm();
  await fireEvent.changeText(await screen.findByTestId('record-conclusion'), 'ok');
  await hold('record-conclusion');
  await letGo('record-conclusion');
  await waitFor(() => expect(mock.history.post).toHaveLength(1));
  expect(screen.getByTestId('record-wait-speech')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('record-save'));
  expect(mock.history.post).toHaveLength(1);
  await act(async () => answer([200, { text: 'yaxshi' }]));
  await waitFor(() => expect(screen.queryByTestId('record-wait-speech')).toBeNull());
  await fireEvent.press(screen.getByTestId('record-save'));
  await waitFor(() => expect(mock.history.post).toHaveLength(2));
  expect(JSON.parse(mock.history.post[1]!.data).conclusion).toBe('ok yaxshi');
});

it('opening another record drops the speech AND the draft of the one before', async () => {
  let answer: (v: [number, unknown]) => void = () => undefined;
  mock.onPost(MEDICAL_DICTATION).reply(() => new Promise((r) => { answer = r; }));
  await renderWithProviders(<PatientCardScreen />);
  await fireEvent.press(await screen.findByTestId('checkup-2-edit'));
  await hold('record-conclusion');
  await letGo('record-conclusion');
  await waitFor(() => expect(mock.history.post).toHaveLength(1));
  await fireEvent.press(screen.getByTestId('checkup-3-edit'));
  await act(async () => answer([200, { text: 'boshqa bemorniki' }]));
  expect(value('record-conclusion')).toBe('Uchinchi');
  expect(deleteRecording).toHaveBeenCalledWith(FILE);
});

it('closing the form mid-recording lets go of the microphone and sends nothing', async () => {
  await openForm();
  await hold('record-conclusion');
  await fireEvent.press(await screen.findByText("Bekor"));
  await waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(deleteRecording).toHaveBeenCalledWith(FILE));
  expect(mock.history.post).toHaveLength(0);
});

it('a tap is explained, not sent', async () => {
  await openForm();
  await hold('record-conclusion', 100);
  await letGo('record-conclusion');
  expect(await screen.findByTestId('dictation-note')).toHaveTextContent(/bosib turing/);
  expect(mock.history.post).toHaveLength(0);
});

it('a permission just given asks to hold again; a refused one points to the settings', async () => {
  jest.mocked(askMicPermission).mockResolvedValueOnce('asked').mockResolvedValueOnce('denied');
  await openForm();
  await hold('record-conclusion');
  expect(await screen.findByTestId('dictation-note')).toHaveTextContent(/Mikrofon tayyor/);
  await hold('record-conclusion');
  expect(await screen.findByText('Sozlamalarni ochish')).toBeTruthy();
  expect(startRecording).not.toHaveBeenCalled();
  // The microphone is free again.
  mock.onPost(MEDICAL_DICTATION).reply(200, { text: 'endi' });
  await hold('record-recommendation');
  await letGo('record-recommendation');
  await waitFor(() => expect(value('record-recommendation')).toBe('endi'));
});

it.each([
  [200, { text: '' }, /Gap eshitilmadi/],
  [503, {}, /hozir ishlamayapti/],
  [413, {}, /juda uzun/],
  [429, {}, /Juda ko‘p urinish/],
  [400, {}, /o‘girib bo‘lmadi/],
])('answer %s %j is explained and the field stays as it was', async (status, body, text) => {
  mock.onPost(MEDICAL_DICTATION).reply(status, body);
  await openForm();
  await fireEvent.changeText(await screen.findByTestId('record-conclusion'), 'bor');
  await hold('record-conclusion');
  await letGo('record-conclusion');
  expect(await screen.findByTestId('dictation-note')).toHaveTextContent(text);
  expect(value('record-conclusion')).toBe('bor');
});

it('no button where dictation is off: server says no, or the build has no recorder', async () => {
  mock.onGet(MEDICAL_DICTATION).reply(200, { enabled: false });
  await openForm();
  await screen.findByTestId('record-conclusion');
  expect(screen.queryByTestId('record-conclusion-mic')).toBeNull();
});

it('an old build does not even ask the server', async () => {
  jest.mocked(canRecord).mockReturnValue(false);
  await openForm();
  await screen.findByTestId('record-conclusion');
  expect(screen.queryByTestId('record-conclusion-mic')).toBeNull();
  expect(mock.history.get.filter((r) => r.url === MEDICAL_DICTATION)).toHaveLength(0);
});
