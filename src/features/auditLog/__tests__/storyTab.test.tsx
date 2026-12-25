import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { act, renderWithProviders, screen, fireEvent, waitFor } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import i18n from '@/i18n';
import { ACTION_LOGS, ACTION_LOGS_PEOPLE, ACTION_LOGS_STORY } from '@/api/urls';
import AuditLogScreen from '../screens/AuditLogScreen';
import { tashkentToday } from '../utils/actions';
import { SEARCH_PAUSE_MS } from '../components/JournalSearch';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

const person = {
  user_id: 5, user_name: 'Aliyev Vali', user_role: 'master-admin', branch_name: 'Bosh ofis',
  first_at: '2026-12-25T04:00:00Z', last_at: '2026-12-25T05:30:00Z', active_seconds: 3900,
  pages: 4, clicks: 12, updated: 1, top_pages: [{ title: 'Xodimlar', seconds: 300 }],
};
const row = {
  id: 31, event: 'CREATE', kind: 'UPDATE', happened_at: '2026-12-25T04:05:00Z', status_code: 200, session_id: 991,
  sentence: 'Xodim kartasini tahrirladi: Karimova Dilnoza', changes: [{ field: 'phone', label: 'Telefon', old: null, new: '+998901234567' }], note: 'Kadrlar bo‘limi orqali',
};
const story = {
  user_id: 5, user_name: 'Aliyev Vali', user_role: 'master-admin', day: '2026-12-25',
  summary: { first_at: person.first_at, last_at: person.last_at, active_seconds: 3900, updated: 1 },
  blocks: [{
    from: '2026-12-25T04:00:00Z', to: '2026-12-25T04:10:00Z', page_title: 'Xodimlar', source: 'mobile',
    seconds: 600, clicks: 6, inputs: 2, steps_total: 9, items: [row],
  }],
};

describe('«Kim nima qildi»', () => {
  const mock = new MockAdapter(apiClient);
  const calls = (url: string) => mock.history.get.filter((r) => r.url === url);
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    useAuthStore.setState({ user: { id: 2, type: 'master-admin' } as never, isAuthenticated: true } as never);
    useBranchStore.setState({ userId: 2, selected: null });
    mock.onGet(ACTION_LOGS_PEOPLE).reply(200, { items: [person], total: 1, page: 1, pages: 1 });
    mock.onGet(ACTION_LOGS_STORY).reply(200, story);
    mock.onGet(ACTION_LOGS).reply(200, { items: [row, { id: 32, event: 'CLICK', sentence: '«Saqlash» tugmasini bosdi' }], total: 2 });
    mock.onAny().reply(200, { items: [] });
  });
  afterEach(() => mock.reset());

  it('opens by default: people in words, then the day of one of them', async () => {
    await renderWithProviders(<AuditLogScreen />);
    expect(await screen.findByText('09:00 – 10:30 · faol 1 soat 5 daqiqa')).toBeTruthy();
    expect(screen.getByText('4 ta sahifa · 12 marta bosdi · 1 ta o‘zgartirdi')).toBeTruthy();
    expect(screen.getByText('Bosh admin · Bosh ofis')).toBeTruthy();
    expect(calls(ACTION_LOGS_PEOPLE)[0]!.params).toEqual({ date_from: tashkentToday(), date_to: tashkentToday(), page: 1, size: 25 });

    await fireEvent.press(screen.getByTestId('person-row-5'));
    expect(await screen.findByText('Xodim kartasini tahrirladi: Karimova Dilnoza')).toBeTruthy();
    expect(screen.getByText('10 daqiqa · 6 marta bosdi · 2 ta maydon to‘ldirdi')).toBeTruthy();
    expect(screen.getByTestId('row-change')).toHaveTextContent('Telefon: — → +998901234567');
    expect(screen.getByTestId('row-note')).toHaveTextContent('Kadrlar bo‘limi orqali');
    expect(screen.queryByText('991')).toBeNull();
    // A replaced photo is filed as CREATE: the status follows `kind`.
    expect(screen.getByTestId('story-kind-31')).toHaveTextContent('O‘zgartirdi');
    expect(calls(ACTION_LOGS_STORY)[0]!.params).toEqual({ user_id: 5, day: '2026-12-25' });

    await fireEvent.press(screen.getByTestId('story-steps-0'));
    expect(await screen.findByText('«Saqlash» tugmasini bosdi')).toBeTruthy();
    expect(calls(ACTION_LOGS)[0]!.params).toMatchObject({ user_id: 5, time_from: story.blocks[0]!.from, time_to: story.blocks[0]!.to, order: 'asc' });

    await fireEvent.press(screen.getByTestId('story-row-31'));
    expect(await screen.findByTestId('action-sentence')).toHaveTextContent('Xodim kartasini tahrirladi: Karimova Dilnoza');
    expect(screen.getByText('Bajarildi')).toBeTruthy();
    expect(screen.queryByText('200')).toBeNull();
    await fireEvent.press(screen.getByTestId('technical-toggle'));
    expect(screen.getByText('991')).toBeTruthy();
  });

  it('the same step several times in a row is one line with a count', async () => {
    const login = (id: number) => ({ id, event: 'LOGIN', kind: 'LOGIN', sentence: 'Tizimga kirdi', status_code: 200 });
    mock.onGet(ACTION_LOGS_STORY).reply(200, { ...story, blocks: [{ ...story.blocks[0], items: [login(1), login(2), login(3), row] }] });
    await renderWithProviders(<AuditLogScreen />);
    await fireEvent.press(await screen.findByTestId('person-row-5'));
    expect(await screen.findByText('Tizimga kirdi · 3 marta ketma-ket')).toBeTruthy();
    expect(screen.queryByTestId('story-row-2')).toBeNull();
    expect(screen.getByTestId('story-row-31')).toBeTruthy();
  });

  it('the search waits for a pause and two letters, and keeps the old rows meanwhile', async () => {
    await renderWithProviders(<AuditLogScreen />);
    await screen.findByTestId('person-row-5');
    const box = screen.getByPlaceholderText(i18n.t('auditLog.peopleSearch'));
    const wait = () => act(() => new Promise<void>((r) => setTimeout(r, SEARCH_PAUSE_MS + 50)));
    await fireEvent.changeText(box, 'A');
    await wait();
    expect(calls(ACTION_LOGS_PEOPLE)).toHaveLength(1);
    await fireEvent.changeText(box, 'Al');
    await fireEvent.changeText(box, 'Ali');
    // Said at once, before the request is even made.
    expect(screen.getByTestId('journal-searching')).toBeTruthy();
    expect(screen.getByTestId('person-row-5')).toBeTruthy();
    await wait();
    await waitFor(() => expect(calls(ACTION_LOGS_PEOPLE)).toHaveLength(2));
    expect(calls(ACTION_LOGS_PEOPLE)[1]!.params).toMatchObject({ search: 'Ali' });
    expect(calls(ACTION_LOGS_PEOPLE)[1]!.signal).toBeDefined();
    await waitFor(() => expect(screen.queryByTestId('journal-searching')).toBeNull());
  });
});
