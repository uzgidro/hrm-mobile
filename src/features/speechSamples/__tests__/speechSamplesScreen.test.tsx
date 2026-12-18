import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen, fireEvent, waitFor } from '@/test/renderWithProviders';
import i18n from '@/i18n';
import { SPEECH_SAMPLES } from '@/api/urls';
import SpeechSamplesScreen from '../screens/SpeechSamplesScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock('@/lib/confirm', () => ({ confirm: jest.fn(async () => true) }));
// The player needs a native module and file system: it has its own behaviour, not under test here.
jest.mock('../components/SamplePlayer', () => ({ SamplePlayer: () => null }));

const ROWS = [
  { id: 1, created_at: '2026-12-10T09:05:00+00:00', source: 'medical', field: 'Shikoyat', model: 'gigaam', duration: 4.2, text: 'bosh ogriyapti', corrected_text: null, status: 'new', user: { id: 5, name: 'Aliyev Vali' } },
  { id: 2, created_at: '2026-12-10T10:00:00+00:00', source: 'sanatorium', field: null, model: 'gigaam', duration: 2, text: 'ikki', corrected_text: 'ikkita', status: 'checked', user: { id: 6, name: 'Karimova D' } },
];
const PAGE = {
  total: 2, items: ROWS, page: 1, pages: 1,
  counts: { new: 1, checked: 1, rejected: 0 }, seconds: { new: 4.2, checked: 2, rejected: 0 },
  models: ['gigaam'], keeping: true, keep_days: 30,
};
const lists = (m: MockAdapter) => m.history.get.filter((r) => r.url === SPEECH_SAMPLES);
const lastList = (m: MockAdapter) => lists(m)[lists(m).length - 1]!.params;

describe('SpeechSamplesScreen (v2 SpeechSamplesPage)', () => {
  const mock = new MockAdapter(apiClient);
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    mock.onGet(SPEECH_SAMPLES).reply(200, PAGE);
  });
  afterEach(() => mock.reset());

  it('list renders counts, keeping notice and rows (corrected text wins)', async () => {
    await renderWithProviders(<SpeechSamplesScreen />);
    expect(await screen.findByText('bosh ogriyapti')).toBeTruthy();
    expect(screen.getByText('ikkita')).toBeTruthy();
    expect(screen.getByTestId('speech-tile-new')).toHaveTextContent(/Yangi/);
    expect(screen.getByTestId('speech-tile-new')).toHaveTextContent(/1/);
    expect(screen.getByTestId('speech-keeping')).toHaveTextContent(/30 kundan keyin/);
    expect(lastList(mock)).toEqual({ page: 1, size: 25 });
  });

  it('status tile filters the list on the server', async () => {
    await renderWithProviders(<SpeechSamplesScreen />);
    await screen.findByText('bosh ogriyapti');
    await fireEvent.press(screen.getByTestId('speech-tile-checked'));
    await waitFor(() => expect(lastList(mock)).toEqual({ status: 'checked', page: 1, size: 25 }));
  });

  it('confirm sends PATCH with corrected_text and status checked', async () => {
    mock.onPatch(`${SPEECH_SAMPLES}/1`).reply(200, {});
    await renderWithProviders(<SpeechSamplesScreen />);
    await fireEvent.press(await screen.findByTestId('speech-row-1'));
    const input = await screen.findByTestId('speech-right-text');
    expect(input.props.value).toBe('bosh ogriyapti');
    await fireEvent.changeText(input, 'boshim og‘riyapti');
    await fireEvent.press(screen.getByTestId('speech-check'));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0]!.data)).toEqual({ corrected_text: 'boshim og‘riyapti', status: 'checked' });
  });

  it('checking is blocked while the text is empty', async () => {
    await renderWithProviders(<SpeechSamplesScreen />);
    await fireEvent.press(await screen.findByTestId('speech-row-1'));
    await fireEvent.changeText(await screen.findByTestId('speech-right-text'), '   ');
    await fireEvent.press(screen.getByTestId('speech-check'));
    expect(mock.history.patch).toHaveLength(0);
  });

  it('bulk delete sends the selected ids', async () => {
    mock.onPost(`${SPEECH_SAMPLES}/bulk-delete`).reply(200, { deleted: 2 });
    await renderWithProviders(<SpeechSamplesScreen />);
    await screen.findByText('bosh ogriyapti');
    await fireEvent.press(screen.getByTestId('speech-select-toggle'));
    await fireEvent.press(screen.getByTestId('speech-select-all'));
    await fireEvent.press(await screen.findByTestId('speech-bulk-delete'));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(JSON.parse(mock.history.post[0]!.data)).toEqual({ ids: [1, 2] });
  });

  it('bulk confirm sends ids and status', async () => {
    mock.onPost(`${SPEECH_SAMPLES}/bulk-status`).reply(200, { updated: 1, skipped: 0 });
    await renderWithProviders(<SpeechSamplesScreen />);
    await screen.findByText('bosh ogriyapti');
    await fireEvent.press(screen.getByTestId('speech-select-toggle'));
    await fireEvent.press(screen.getByTestId('speech-row-1'));
    await fireEvent.press(await screen.findByTestId('speech-bulk-check'));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(JSON.parse(mock.history.post[0]!.data)).toEqual({ ids: [1], status: 'checked' });
  });
});
