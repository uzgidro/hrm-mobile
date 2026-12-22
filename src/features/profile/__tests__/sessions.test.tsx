import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen, fireEvent, waitFor } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import i18n from '@/i18n';
import { AUTH_SESSION, AUTH_SESSIONS } from '@/api/urls';
import SessionsScreen from '../screens/SessionsScreen';
import { canSeeSessions, deviceLabel, visibleSessions } from '../utils/sessions';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock('@/lib/confirm', () => ({ confirm: jest.fn(() => Promise.resolve(true)) }));
jest.mock('@/lib/toast', () => ({ ...jest.requireActual('@/lib/toast'), toast: { success: jest.fn(), error: jest.fn() } }));

const rows = [
  { id: 1, user_agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120', is_active: true, last_active: '2026-12-22T08:00:00' },
  { id: 2, user_agent: 'okhttp/4.9', is_active: true, is_current: true },
  { id: 3, revoked_at: '2026-12-01T00:00:00', is_active: false },
];

describe('session rules', () => {
  it('lists live sessions with this one first and names the device', () => {
    expect(visibleSessions(rows)).toMatchObject({ rows: [{ id: 2 }, { id: 1 }], hidden: 0 });
    expect(deviceLabel(rows[0]!)).toBe('Chrome · Windows');
    expect(deviceLabel(rows[1]!)).toBe('Android');
    expect(canSeeSessions({ id: 1, type: 'employee' } as never)).toBe(true);
    expect(canSeeSessions({ id: 1, type: 'guest' } as never)).toBe(false);
  });
});

describe('SessionsScreen', () => {
  const mock = new MockAdapter(apiClient);
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    useAuthStore.setState({ user: { id: 1, type: 'employee' } as never, isAuthenticated: true } as never);
    (toast.success as jest.Mock).mockClear();
    (toast.error as jest.Mock).mockClear();
    mock.onGet(AUTH_SESSIONS).reply(200, rows);
  });
  afterEach(() => mock.reset());

  it('closes another device after a confirmation, not this one', async () => {
    mock.onDelete(AUTH_SESSION(1)).reply(200, {});
    await renderWithProviders(<SessionsScreen />);
    await fireEvent.press(await screen.findByTestId('session-close-1'));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(confirm).toHaveBeenCalled();
    expect(mock.history.delete.map((r) => r.url)).toEqual([AUTH_SESSION(1)]);
    expect(screen.queryByTestId('session-close-2')).toBeNull();
  });

  it('shows the server refusal', async () => {
    mock.onDelete(AUTH_SESSION(1)).reply(403, { detail: 'Only the main session can revoke other sessions' });
    await renderWithProviders(<SessionsScreen />);
    await fireEvent.press(await screen.findByTestId('session-close-1'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('main session')));
  });
});
