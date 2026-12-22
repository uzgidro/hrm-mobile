import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen, fireEvent, waitFor } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { AUTH_LOGIN, AUTH_REGISTER, AUTH_REGISTER_OPTIONS, USER_INFO } from '@/api/urls';
import RegisterScreen from '../screens/RegisterScreen';
import { buildRegisterBody, EMPTY_FORM, isoDate, MASKS, ofBranch, validateStep } from '../utils/register';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock('@/auth/push', () => ({ setupPushNotifications: jest.fn(), teardownPushNotifications: jest.fn() }));

const filled = {
  ...EMPTY_FORM,
  last_name: 'Valiyev',
  first_name: 'Ali',
  username: 'ali2026',
  email: 'ali@example.com',
  password: 'Kuchli-Sozlar7',
  password2: 'Kuchli-Sozlar7',
};

describe('register rules', () => {
  it('masks and dates', () => {
    expect(MASKS.passport_number('aa 1234567')).toBe('AA1234567');
    expect(MASKS.date('05031990')).toBe('05.03.1990');
    expect(isoDate('05.03.1990')).toBe('1990-03-05');
    expect(isoDate('31.02.1990')).toBeUndefined();
    expect(isoDate('')).toBeNull();
  });

  it('checks each step like the web', () => {
    expect(validateStep(EMPTY_FORM, 0)).toBe('regStatus.form.errName');
    expect(validateStep({ ...filled, pinfl: '123' }, 1)).toBe('regStatus.form.errPinfl');
    expect(validateStep({ ...filled, password2: 'x' }, 2)).toBe('regStatus.form.errPasswordMismatch');
    expect(validateStep({ ...filled, password: 'short', password2: 'short' }, 2)).toBe('password.notStrongEnough');
    expect(validateStep({ ...filled, is_uge_employee: true }, 2)).toBe('regStatus.form.errBranch');
    expect(validateStep(filled, 2)).toBeNull();
  });

  it('builds the web body; the bare phone prefix is no phone', () => {
    const body = buildRegisterBody(filled);
    expect(Object.keys(body)).toHaveLength(25);
    expect(body).toMatchObject({ username: 'ali2026', phone_number: null, birth_date: null, gender: null, photo_base64: null });
    expect(ofBranch([{ id: 1, name: 'a', parent_id: 2 }], null)).toEqual([]);
  });
});

describe('RegisterScreen', () => {
  const mock = new MockAdapter(apiClient);
  const options = { countries: [], nationalities: [], citizenships: [], branches: [], departments: [], job_positions: [] };
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    useAuthStore.setState({ user: null, isAuthenticated: false } as never);
  });
  afterEach(() => mock.reset());

  const fillAll = async () => {
    await fireEvent.changeText(await screen.findByTestId('register-last_name'), 'Valiyev');
    await fireEvent.changeText(screen.getByTestId('register-first_name'), 'Ali');
    await fireEvent.press(screen.getByTestId('register-next'));
    await fireEvent.press(await screen.findByTestId('register-next'));
    await fireEvent.changeText(await screen.findByTestId('register-username'), 'Ali2026');
    await fireEvent.changeText(screen.getByTestId('register-email'), 'ali@example.com');
    await fireEvent.changeText(screen.getByTestId('register-password'), 'Kuchli-Sozlar7');
    await fireEvent.changeText(screen.getByTestId('register-password2'), 'Kuchli-Sozlar7');
    await fireEvent.press(screen.getByTestId('register-submit'));
  };

  it('sends the application and signs the guest in', async () => {
    mock.onGet(AUTH_REGISTER_OPTIONS).reply(200, { ...options, manual_enabled: true });
    mock.onPost(AUTH_REGISTER).reply(200, { id: 1, status: 'pending' });
    mock.onPost(AUTH_LOGIN).reply(200, { access_token: 'a', refresh_token: 'r' });
    mock.onGet(USER_INFO).reply(200, { id: 9, type: 'guest' });
    await renderWithProviders(<RegisterScreen />);
    await fillAll();
    await waitFor(() => expect(useAuthStore.getState().user?.type).toBe('guest'));
    expect(JSON.parse(mock.history.post[0]!.data)).toMatchObject({ username: 'ali2026', last_name: 'Valiyev' });
  });

  it('words the server refusal', async () => {
    mock.onGet(AUTH_REGISTER_OPTIONS).reply(200, { ...options, manual_enabled: true });
    mock.onPost(AUTH_REGISTER).reply(409, { code: 'email_already_taken', detail: 'x' });
    await renderWithProviders(<RegisterScreen />);
    await fillAll();
    expect(await screen.findByText('Bu elektron pochta allaqachon band')).toBeTruthy();
  });

  it('offers the website while the typed form is off', async () => {
    mock.onGet(AUTH_REGISTER_OPTIONS).reply(200, { ...options, manual_enabled: false, oneid_enabled: true });
    await renderWithProviders(<RegisterScreen />);
    expect(await screen.findByTestId('register-web')).toBeTruthy();
    expect(screen.queryByTestId('register-next')).toBeNull();
  });
});
