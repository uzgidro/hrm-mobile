import React from 'react';
import { renderWithProviders, fireEvent, act, waitFor } from '@/test/renderWithProviders';
import { apiClient } from '@/api/client';
import { cleanLoginName, isLoginNameValid } from '@/lib/loginName';
import { useAuthStore } from '@/store/authStore';
import { usePrefsStore } from '@/store/prefsStore';
import i18n from '@/i18n';
import type { User } from '@/types';
import { LoginNameHost, REMINDER_QUIET_MS } from '../LoginNameHost';

jest.mock('@/api/client', () => ({ apiClient: { put: jest.fn(), post: jest.fn() } }));
const put = apiClient.put as jest.Mock;
const post = apiClient.post as jest.Mock;

const person = { id: 1, username: 'ali@uz.uz', login_name_missing: true } as User;

async function openReminder(locked = false) {
  const view = await renderWithProviders(<LoginNameHost locked={locked} />);
  await act(async () => { jest.advanceTimersByTime(REMINDER_QUIET_MS + 100); });
  return view;
}

describe('username reminder', () => {
  beforeEach(async () => {
    jest.useFakeTimers();
    await i18n.changeLanguage('uz-Latn');
    put.mockReset();
    post.mockReset().mockResolvedValue({ data: '' });
    useAuthStore.setState({ user: person, isAuthenticated: true });
    usePrefsStore.setState({ hydrated: true, loginNameLater: false });
  });
  afterEach(() => jest.useRealTimers());

  it('keeps only Latin letters and digits', () => {
    expect(cleanLoginName('Ali.Vali_2026 Я')).toBe('alivali2026');
    expect([isLoginNameValid('ali1'), isLoginNameValid('ali'), isLoginNameValid('12345')]).toEqual([true, false, false]);
  });

  it('saves the name and stops reminding', async () => {
    put.mockResolvedValue({ data: { login_name: 'ali2026' } });
    const { getByTestId } = await openReminder();
    await fireEvent.changeText(getByTestId('login-name-input'), 'Ali 2026');
    await fireEvent.press(getByTestId('login-name-save'));
    await waitFor(() => expect(useAuthStore.getState().user?.login_name).toBe('ali2026'));
    expect(put).toHaveBeenCalledWith('auth/me/login-name', { login_name: 'ali2026' });
    expect(useAuthStore.getState().user?.login_name_missing).toBe(false);
    expect(usePrefsStore.getState().loginNameLater).toBe(false);
  });

  it('a taken name is said in the person’s language', async () => {
    put.mockRejectedValue({ response: { status: 409, data: { code: 'login_name_taken' } } });
    const { getByTestId, findByText } = await openReminder();
    await fireEvent.changeText(getByTestId('login-name-input'), 'ali2026');
    await fireEvent.press(getByTestId('login-name-save'));
    expect(await findByText(i18n.t('errors.login_name_taken'))).toBeTruthy();
  });

  it('«Keyinroq» hides it, and it never opens over the PIN screen', async () => {
    const view = await openReminder();
    await fireEvent.press(view.getByTestId('login-name-later'));
    expect(post).toHaveBeenCalledWith('auth/me/asked', { prompt: 'login_name' });
    await waitFor(() => expect(useAuthStore.getState().user?.login_name_missing).toBe(false));
    await act(async () => { jest.advanceTimersByTime(REMINDER_QUIET_MS * 2); });
    expect(view.queryByTestId('login-name-form')).toBeNull();

    useAuthStore.setState({ user: person });
    usePrefsStore.setState({ loginNameLater: false });
    expect((await openReminder(true)).queryByTestId('login-name-form')).toBeNull();
  });

  it('an answer the server has not heard is sent again, without asking the person', async () => {
    usePrefsStore.setState({ loginNameLater: true });
    post.mockRejectedValueOnce(new Error('offline'));
    const first = await openReminder();
    expect(first.queryByTestId('login-name-form')).toBeNull();
    expect(useAuthStore.getState().user?.login_name_missing).toBe(true);
    await first.unmount();
    await openReminder();
    expect(post).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(useAuthStore.getState().user?.login_name_missing).toBe(false));
  });
});
