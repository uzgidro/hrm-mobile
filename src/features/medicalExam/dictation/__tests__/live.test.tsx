// Live dictation inside the real record form: the words appear while holding, the final text replaces
// them once, a failed socket falls back to the usual upload, and the shown words are never taken away.
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { MEDICAL_DICTATION, MEDICAL_EMPLOYEE } from '@/api/urls';
import { useAuthStore } from '@/store/authStore';
import { act, fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import PatientCardScreen from '../../screens/PatientCardScreen';
import { dropUnsent, forgetUnsent } from '@/lib/unsent';
import { askMicPermission, canRecord, startRecording } from '../recorder';
import { liveSupported, openLive, resampler, settled, socketUrl, wavOf } from '../live';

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
jest.mock('../live', () => ({ ...jest.requireActual('../live'), liveSupported: jest.fn(), openLive: jest.fn() }));

const WAV = { uri: 'file:///cache/speech.wav', name: 'speech.wav', mimeType: 'audio/wav' };
let mock: MockAdapter;
let now = 0;
let words: (t: string) => void = () => undefined;
let final: { resolve: (t: string) => void; reject: (e: Error) => void };
const run = { finish: jest.fn(), stopAudio: jest.fn(), file: jest.fn(async () => WAV), close: jest.fn() };

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  now = 1_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.mocked(canRecord).mockReturnValue(true);
  jest.mocked(askMicPermission).mockResolvedValue('granted');
  jest.mocked(liveSupported).mockReturnValue(true);
  jest.mocked(openLive).mockImplementation(async (_source, _field, onWords) => {
    words = onWords;
    return run;
  });
  run.finish.mockImplementation(() => new Promise<string>((resolve, reject) => { final = { resolve, reject }; }));
  useAuthStore.setState({
    user: { id: 1, type: 'employee', employee: { id: 5 }, is_doctor: true, medical_specialties: [{ id: 2, name: 'Terapevt' }] } as never,
    isAuthenticated: true,
  } as never);
  mock.onGet(MEDICAL_DICTATION).reply(200, { enabled: true, keeps: true, live: true });
  mock.onGet(MEDICAL_EMPLOYEE(9)).reply(200, {
    employee: { id: 9, legal_name: 'Aliyev Vali' },
    checkups: [],
    can_add_checkup: true,
  });
});
afterEach(async () => {
  await dropUnsent('clip', '');
  await dropUnsent('cache', '');
  forgetUnsent();
  mock.restore();
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

const F = 'record-conclusion';
const openForm = async () => {
  await renderWithProviders(<PatientCardScreen />);
  await fireEvent.press(await screen.findByTestId('add-record'));
  await fireEvent.changeText(await screen.findByTestId(F), 'Avval.');
};
const hold = async () => {
  await fireEvent(await screen.findByTestId(`${F}-mic`), 'responderGrant');
  await waitFor(() => expect(openLive).toHaveBeenCalled());
};
const letGo = async () => {
  now += 5000;
  fireEvent(screen.getByTestId(`${F}-mic`), 'responderRelease');
  await waitFor(() => expect(run.finish).toHaveBeenCalled());
};
const value = () => screen.getByTestId(F).props.value as string;

it('the words appear while holding, replace each other, and the final text is put in once', async () => {
  await openForm();
  await hold();
  expect(openLive).toHaveBeenCalledWith('medical', 'conclusion', expect.any(Function));
  expect(startRecording).not.toHaveBeenCalled();
  expect(screen.getByTestId('dictation-kept')).toBeTruthy();
  await act(async () => words('Bosh'));
  expect(value()).toBe('Avval. Bosh');
  await act(async () => words("Bosh og'rig'i"));
  expect(value()).toBe("Avval. Bosh og'rig'i");
  await letGo();
  await act(async () => final.resolve("Bosh og'rig'i bor."));
  await waitFor(() => expect(value()).toBe("Avval. Bosh og'rig'i bor."));
  expect(run.close).toHaveBeenCalled();
  expect(mock.history.post).toHaveLength(0);
});

it('a failed socket: the shown words go, the same audio is sent the usual way', async () => {
  mock.onPost(MEDICAL_DICTATION).reply(200, { text: 'Yakuniy matn.' });
  await openForm();
  await hold();
  await act(async () => words('Yarim'));
  await letGo();
  await act(async () => final.reject(new Error('socket')));
  await waitFor(() => expect(value()).toBe('Avval. Yakuniy matn.'));
  expect(run.file).toHaveBeenCalled();
  expect(mock.history.post).toHaveLength(1);
  const body = mock.history.post[0]!.data as FormData;
  expect(body.get('field')).toBe('conclusion');
});

it('a tap takes the words back out and sends nothing', async () => {
  await openForm();
  await fireEvent(await screen.findByTestId(`${F}-mic`), 'responderGrant');
  await waitFor(() => expect(openLive).toHaveBeenCalled());
  await act(async () => words('Shovqin'));
  now += 100;
  fireEvent(screen.getByTestId(`${F}-mic`), 'responderRelease');
  await waitFor(() => expect(value()).toBe('Avval.'));
  expect(run.finish).not.toHaveBeenCalled();
  expect(run.close).toHaveBeenCalled();
});

it('without live from the server the usual recording is made', async () => {
  mock.onGet(MEDICAL_DICTATION).reply(200, { enabled: true, keeps: false, live: false });
  const stop = jest.fn(async () => ({ uri: 'file:///cache/r.m4a', name: 'speech.m4a', mimeType: 'audio/mp4' }));
  jest.mocked(startRecording).mockResolvedValue({ stop });
  mock.onPost(MEDICAL_DICTATION).reply(200, { text: 'Oddiy.' });
  await openForm();
  await fireEvent(await screen.findByTestId(`${F}-mic`), 'responderGrant');
  await waitFor(() => expect(startRecording).toHaveBeenCalled());
  expect(openLive).not.toHaveBeenCalled();
  expect(screen.queryByTestId('dictation-kept')).toBeNull();
  now += 5000;
  fireEvent(screen.getByTestId(`${F}-mic`), 'responderRelease');
  await waitFor(() => expect(value()).toBe('Avval. Oddiy.'));
});

describe('pieces', () => {
  it('the shown words win over a final text that is only their beginning', () => {
    expect(settled('', "Bosh og'rig'i")).toBe("Bosh og'rig'i");
    expect(settled('Bosh', "Bosh og'rig'i")).toBe("Bosh og'rig'i");
    expect(settled("Bosh og'rig'i.", "Bosh og'rig'i")).toBe("Bosh og'rig'i.");
    expect(settled('Boshqa matn', 'Bosh ogrigi')).toBe('Boshqa matn');
  });

  it('48 kHz float and 16 kHz int16 both become 16 kHz int16', () => {
    const out: number[] = [];
    resampler()(new Float32Array(4800).fill(0.5), 48_000, (s) => out.push(s));
    expect(out).toHaveLength(1600);
    expect(Math.round(out[0]!)).toBe(Math.round(0.5 * 0x7fff));
    const same: number[] = [];
    resampler()(new Int16Array([1000, -1000, 0]), 16_000, (s) => same.push(Math.round(s)));
    expect(same).toEqual([1000, -1000, 0]);
  });

  it('the WAV header describes 16 kHz mono 16-bit', () => {
    const wav = new DataView(wavOf([new Int16Array([1, 2, 3])], 3));
    expect(wav.byteLength).toBe(50);
    expect(wav.getUint32(24, true)).toBe(16000);
    expect(wav.getUint16(22, true)).toBe(1);
    expect(wav.getUint16(34, true)).toBe(16);
    expect(wav.getInt16(48, true)).toBe(3);
  });

  it('the socket address follows the API address', () => {
    expect(socketUrl('sanatorium', 'Sabab qism')).toMatch(/^wss?:\/\/.+\/ws\/dictation\?source=sanatorium&field=Sabab%20qism$/);
  });
});
