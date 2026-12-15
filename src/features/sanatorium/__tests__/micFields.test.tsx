// Microphone in the sanatorium's free-text fields (2026-12-15): the gate, the save guard and "never into another form".
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { View } from 'react-native';
import { apiClient } from '@/api/client';
import { SANATORIUM_DICTATION } from '@/api/urls';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { dropUnsent, forgetUnsent, listUnsent } from '@/lib/unsent';
import { act, fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import { askMicPermission, canRecord, startRecording } from '@/features/medicalExam/dictation/recorder';
import { MicInput, useSpeech } from '../spoken/MicField';
import { AssignSpecialistSheet } from '../components/AssignSpecialistSheet';
import { GuestSheet } from '../components/GuestSheet';
import { Button } from '@/ui';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => ({}) }));
jest.mock('@/lib/toast', () => ({ ...jest.requireActual('@/lib/toast'), toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock('@/features/medicalExam/dictation/recorder', () => ({
  canRecord: jest.fn(),
  askMicPermission: jest.fn(),
  startRecording: jest.fn(),
  deleteRecording: jest.fn(async () => undefined),
}));

const FILE = { uri: 'file:///cache/r.m4a', name: 'speech.m4a', mimeType: 'audio/mp4' };
const stop = jest.fn();
let mock: MockAdapter;
let now = 0;

beforeEach(async () => {
  await i18n.changeLanguage('uz-Latn');
  mock = new MockAdapter(apiClient);
  now = 1_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.mocked(canRecord).mockReturnValue(true);
  jest.mocked(askMicPermission).mockResolvedValue('granted');
  jest.mocked(startRecording).mockResolvedValue({ stop });
  stop.mockResolvedValue(FILE);
  // A registrar, NOT a doctor: the gate is the server's answer, not the role.
  useAuthStore.setState({ user: { id: 1, type: 'employee', employee: { id: 5 }, sanatorium_roles: ['registrar'] } as never, isAuthenticated: true } as never);
  mock.onGet(SANATORIUM_DICTATION).reply(200, { enabled: true });
});
afterEach(async () => {
  await dropUnsent('clip', '');
  await dropUnsent('cache', '');
  forgetUnsent();
  mock.restore();
  jest.restoreAllMocks();
});

const hold = async (id: string, ms = 5000) => {
  await fireEvent(await screen.findByTestId(`${id}-mic`, {}, { timeout: 5000 }), 'responderGrant');
  now += ms;
};
const letGo = (id: string) => fireEvent(screen.getByTestId(`${id}-mic`), 'responderRelease');
const val = (id: string) => screen.getByTestId(id).props.value as string;

// A bare form: one field, a save button guarded by the speech scope, and the record it belongs to.
function Form({ record }: { record?: number }) {
  const sp = useSpeech(record);
  const [note, setNote] = React.useState('');
  return (
    <View>
      <MicInput speech={sp} field="note" label="Izoh" value={note} onChangeText={setNote} multiline testID="note" />
      <Button testID="save" label="Saqlash" disabled={sp.speaking > 0} onPress={() => undefined} />
    </View>
  );
}

describe('MicInput', () => {
  it('a registrar (not a doctor) gets the microphone when the server says enabled', async () => {
    mock.onPost(SANATORIUM_DICTATION).reply(200, { text: 'Tushlik kechroq.' });
    await renderWithProviders(<Form record={1} />);
    await hold('note');
    await letGo('note');
    await waitFor(() => expect(val('note')).toBe('Tushlik kechroq.'));
    expect(mock.history.get.some((r) => r.url === SANATORIUM_DICTATION)).toBe(true);
  });

  it('plain field when the server has no speech recognition', async () => {
    mock.reset();
    mock.onGet(SANATORIUM_DICTATION).reply(200, { enabled: false });
    await renderWithProviders(<Form record={1} />);
    await waitFor(() => expect(mock.history.get.length).toBeGreaterThan(0));
    expect(screen.queryByTestId('note-mic')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('note'), 'qo‘lda');
    expect(val('note')).toBe('qo‘lda');
  });

  it('plain field without a microphone on the phone', async () => {
    jest.mocked(canRecord).mockReturnValue(false);
    await renderWithProviders(<Form record={1} />);
    expect(screen.queryByTestId('note-mic')).toBeNull();
    expect(screen.getByTestId('note')).toBeTruthy();
  });

  it('saving waits while the speech is on its way', async () => {
    let answer: (v: unknown) => void = () => undefined;
    mock.onPost(SANATORIUM_DICTATION).reply(() => new Promise((res) => { answer = () => res([200, { text: 'Tayyor.' }]); }));
    await renderWithProviders(<Form record={1} />);
    expect(screen.getByTestId('save').props.accessibilityState?.disabled).toBeFalsy();
    await hold('note');
    expect(screen.getByTestId('save').props.accessibilityState?.disabled).toBe(true);
    await letGo('note');
    await waitFor(() => expect(mock.history.post.length).toBe(1));
    expect(screen.getByTestId('save').props.accessibilityState?.disabled).toBe(true);
    await act(async () => answer(1));
    await waitFor(() => expect(val('note')).toBe('Tayyor.'));
    await waitFor(() => expect(screen.getByTestId('save').props.accessibilityState?.disabled).toBeFalsy());
  });

  it('words said for one record never reach the next record, and are not lost', async () => {
    mock.onPost(SANATORIUM_DICTATION).reply(503);
    const r = await renderWithProviders(<Form record={1} />);
    await hold('note');
    await letGo('note');
    await waitFor(async () => expect(await listUnsent('clip', 'sanatorium|1|note')).toHaveLength(1));
    // Another guest's form opens: the first guest's recording must not appear in it.
    await r.rerender(<Form record={2} />);
    expect(val('note')).toBe('');
    await act(async () => { await new Promise((x) => setTimeout(x, 20)); });
    expect(val('note')).toBe('');
    expect(await listUnsent('clip', 'sanatorium|1|note')).toHaveLength(1);
    // Back on the first guest, the server answers: the text is theirs.
    mock.reset();
    mock.onGet(SANATORIUM_DICTATION).reply(200, { enabled: true });
    mock.onPost(SANATORIUM_DICTATION).reply(200, { text: 'Birinchi mehmon.' });
    await r.rerender(<Form record={1} />);
    await waitFor(() => expect(val('note')).toBe('Birinchi mehmon.'));
  });

  it('create forms get their own key: a second opening is a different record', async () => {
    mock.onPost(SANATORIUM_DICTATION).reply(503);
    const first = await renderWithProviders(<Form />);
    await hold('note');
    await letGo('note');
    await waitFor(async () => expect(await listUnsent('clip', '')).toHaveLength(1));
    await first.rerender(<View />);
    mock.reset();
    mock.onGet(SANATORIUM_DICTATION).reply(200, { enabled: true });
    mock.onPost(SANATORIUM_DICTATION).reply(200, { text: 'Eski gap.' });
    await first.rerender(<Form />);
    await act(async () => { await new Promise((x) => setTimeout(x, 30)); });
    expect(val('note')).toBe('');
  });
});

describe('real sheets', () => {
  it('the guest card note has the microphone and Save waits for the speech', async () => {
    mock.onPost(SANATORIUM_DICTATION).reply(200, { text: 'Allergiya yo‘q.' });
    mock.onGet('sanatorium/me').reply(200, { features: {} });
    await renderWithProviders(<GuestSheet guest="new" onClose={jest.fn()} onSaved={jest.fn()} />);
    await hold('guest-note');
    expect(screen.getByTestId('guest-save').props.accessibilityState?.disabled).toBe(true);
    await letGo('guest-note');
    await waitFor(() => expect(val('guest-note')).toBe('Allergiya yo‘q.'));
    await waitFor(() => expect(screen.getByTestId('guest-save').props.accessibilityState?.disabled).toBeFalsy());
  });

  it('the assign-to-specialist note has the microphone', async () => {
    mock.onGet('sanatorium/me').reply(200, { features: {} });
    mock.onGet('sanatorium/stays/5').reply(200, { id: 5, planned_from: '2026-12-20', planned_to: '2026-12-25', status: 'checked_in', guest: { id: 9, full_name: 'G' } });
    mock.onGet('sanatorium/specialties').reply(200, []);
    mock.onGet('sanatorium/staff').reply(200, []);
    await renderWithProviders(<AssignSpecialistSheet stayId={5} visible onClose={jest.fn()} />);
    expect(await screen.findByTestId('assign-note-mic', {}, { timeout: 5000 })).toBeTruthy();
  });
});
