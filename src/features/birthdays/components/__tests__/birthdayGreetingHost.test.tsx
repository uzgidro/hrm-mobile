import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { EMPLOYEE_BIRTHDAY_GREETING, EMPLOYEE_BIRTHDAY_GREETING_SEEN } from '@/api/urls';
import i18n from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { useOpenSheets } from '@/ui/sheetStore';
import { act, fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import { markBirthdayGreetingSeen } from '../../api/greeting';
import { BirthdayGreetingHost, GREETING_QUIET_MS } from '../BirthdayGreetingHost';

jest.mock('expo-router', () => ({ usePathname: () => '/' }));

const mock = new MockAdapter(apiClient);
const quiet = () => act(() => new Promise((r) => setTimeout(r, GREETING_QUIET_MS + 200)));
beforeEach(async () => {
  await i18n.changeLanguage('uz-Latn');
  useAuthStore.setState({ user: { id: 3, employee: { id: 7 } } as never, isAuthenticated: true } as never);
  mock.onGet(EMPLOYEE_BIRTHDAY_GREETING).reply(200, { show: true, full_name: 'Aliyev Vali' });
  mock.onPost(EMPLOYEE_BIRTHDAY_GREETING_SEEN).reply(200);
});
afterEach(() => mock.reset());

it('greets once and reports «seen» when closed', async () => {
  await renderWithProviders(<BirthdayGreetingHost locked={false} />);
  await quiet();
  expect(screen.getByText('Aliyev Vali')).toBeTruthy();
  expect(mock.history.post).toHaveLength(0);
  await fireEvent.press(screen.getByTestId('birthday-greeting-close'));
  await waitFor(() => expect(mock.history.post).toHaveLength(1));
  expect(screen.queryByText('Aliyev Vali')).toBeNull();
});

it('waits while another sheet is open and stays away under the update or lock screen', async () => {
  useOpenSheets.setState({ count: 1 } as never);
  await renderWithProviders(<BirthdayGreetingHost locked={false} />);
  await quiet();
  expect(screen.queryByTestId('birthday-greeting')).toBeNull();
  await act(async () => { useOpenSheets.setState({ count: 0 } as never); });
  await quiet();
  expect(screen.getByText('Aliyev Vali')).toBeTruthy();
});

it('shows nothing while locked', async () => {
  await renderWithProviders(<BirthdayGreetingHost locked />);
  await quiet();
  expect(screen.queryByTestId('birthday-greeting')).toBeNull();
});

it('a failed «seen» report is swallowed', async () => {
  mock.reset();
  mock.onPost(EMPLOYEE_BIRTHDAY_GREETING_SEEN).reply(500);
  await expect(markBirthdayGreetingSeen()).resolves.toBeUndefined();
});
