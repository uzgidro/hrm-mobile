import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen, fireEvent, waitFor } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import i18n from '@/i18n';
import { ACTION_LOGS, ACTION_LOGS_STATS, AUDIT_LOGS } from '@/api/urls';
import AuditLogScreen from '../screens/AuditLogScreen';
import { actionSentence, tashkentToday } from '../utils/actions';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

const t = i18n.t.bind(i18n);

describe('«Harakatlar»', () => {
  const mock = new MockAdapter(apiClient);
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    useAuthStore.setState({ user: { id: 2, type: 'master-admin' } as never, isAuthenticated: true } as never);
    useBranchStore.setState({ userId: 2, selected: null });
    mock.onGet(AUDIT_LOGS).reply(200, { items: [], total: 0, page: 1, pages: 1 });
    mock.onGet(ACTION_LOGS_STATS).reply(200, { total: 3, by_group: { clicks: 2 } });
    mock.onGet(ACTION_LOGS).reply(200, {
      items: [
        { id: 1, event: 'CLICK', user_name: 'Aliyev Vali', user_role: 'chairman', session_id: 9, page_title: 'Zoom', target: 'Saqlash', happened_at: '2026-12-24T05:00:00Z', details: { kind: 'button' } },
      ],
      total: 1,
      page: 1,
      pages: 1,
    });
  });
  afterEach(() => mock.reset());

  it('reads today, filters by group, shows a sentence and the details', async () => {
    await renderWithProviders(<AuditLogScreen />);
    await fireEvent.press(await screen.findByText('Harakatlar'));
    expect(await screen.findByText('«Saqlash» ni bosdi')).toBeTruthy();
    const list = () => mock.history.get.filter((r) => r.url === ACTION_LOGS);
    expect(list()[0]!.params).toEqual({ date_from: tashkentToday(), date_to: tashkentToday(), page: 1, size: 25 });
    await fireEvent.press(screen.getByTestId('action-group-clicks'));
    await waitFor(() => expect(list()[list().length - 1]!.params).toMatchObject({ group: 'clicks' }));
    await fireEvent.press(screen.getByTestId('action-row-1'));
    expect(await screen.findByTestId('action-sentence')).toHaveTextContent('«Saqlash» ni bosdi');
    expect(screen.getByText('Rais')).toBeTruthy();
    // The session number is for programmers: not on the surface.
    expect(screen.queryByText('9')).toBeNull();
  });

  it('tells every kind of row in words', () => {
    const say = (row: object) => actionSentence({ id: 1, ...row } as never, t);
    expect(say({ event: 'PAGE_LEAVE', page_title: 'Zoom', details: { seconds: 12 } })).toBe('«Zoom» sahifasida 12 soniya bo‘ldi');
    expect(say({ event: 'CLICK', details: { kind: 'other', x: 5, y: 6, vw: 390, vh: 800 } })).toBe('Bo‘sh joyga bosdi (ekranning yuqori chap qismi)');
    expect(say({ event: 'INPUT', target: 'Parol', details: {} })).toBe('«Parol» maydonini to‘ldirdi');
    expect(say({ event: 'CREATE', resource_type: 'zoom_meeting', resource_id: '4' })).toBe("Yaratdi: Zoom yig'ilishi");
    expect(say({ event: 'CREATE', kind: 'UPDATE', resource_type: 'employee', resource_label: 'Vali' })).toBe('Tahrirladi: Xodim «Vali»');
    expect(say({ event: 'SEARCH', details: { query: 'ali' } })).toBe('«ali» deb qidirdi');
    expect(say({ event: 'SOMETHING_NEW' })).toBe('Boshqa amal');
    expect(say({ event: 'CHOICE', target: 'Filial', details: { value: 'Chorvoq' } })).toBe('«Filial» uchun «Chorvoq» ni tanladi');
    expect(say({ event: 'AWAY', details: { seconds: 180 } })).toBe('Boshqa ilovaga o‘tib, 3 daqiqadan keyin qaytdi');
    expect(say({ event: 'FILE_PICK', details: { names: ['a.pdf'], count: 1 } })).toBe('Fayl tanladi: a.pdf');
    expect(say({ event: 'ERROR', status_code: 500, details: { method: 'POST', endpoint: '/x' }, target: 'Saqlash' })).toBe('Xato yuz berdi: Saqlash');
  });
});
