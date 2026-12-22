import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import HeadVisitScreen from '../screens/HeadVisitScreen';
import ReceptionScreen from '../screens/ReceptionScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: '3' }),
}));
jest.mock('@/lib/toast', () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [{ granted: true }, jest.fn()] }));

const login = (extra: Record<string, unknown>) =>
  useAuthStore.setState({
    user: { id: 1, type: 'employee', employee: { id: 5 }, medical_enabled: true, ...extra } as never,
    isAuthenticated: true,
  } as never);

let mock: MockAdapter;
beforeEach(() => {
  mock = new MockAdapter(apiClient);
});
afterEach(() => mock.restore());

const today = {
  items: [{ employee: { id: 9, legal_name: 'Test Person' }, visit: null }],
  total: 1,
  page: 1,
  size: 25,
  counts: { planned: 1 },
};

it('checks a person in from today’s list', async () => {
  login({ medical_reception: true });
  mock.onGet('medical/reception/today').reply(200, today);
  mock.onPost('medical/reception/check-in').reply(200, {
    employee: { id: 9, legal_name: 'Test Person' },
    visit: { id: 3, status: 'arrived', stations: [] },
  });
  await renderWithProviders(<ReceptionScreen />);
  fireEvent.press(await screen.findByTestId('check-in-9'));
  await waitFor(() => expect(screen.getByTestId('check-in-result')).toBeTruthy());
});

it('lets the chairman read the list without checking in', async () => {
  login({ employee: { id: 5, type: 'employee', is_multi_org_user: true, multi_org_employee_role: 'ministr' } });
  mock.onGet('medical/reception/today').reply(200, today);
  await renderWithProviders(<ReceptionScreen />);
  expect(await screen.findByTestId('today-9')).toBeTruthy();
  expect(screen.queryByTestId('check-in-9')).toBeNull();
  expect(screen.queryByTestId('reception-scan')).toBeNull();
});

const row = (status: string) => ({
  employee: { id: 9, legal_name: 'Test Person' },
  visit: { id: 3, status, stations: [{ id: 21, specialty_id: 2, specialty_name: 'S', status: 'done' }] },
});

it('offers the head doctor the verdict form and send back', async () => {
  login({ is_med_head: true });
  mock.onGet('medical/visits/3').reply(200, row('awaiting_head'));
  mock.onGet('medical/employees/9').reply(200, { employee: { id: 9 }, checkups: [], annual_indexes: [] });
  await renderWithProviders(<HeadVisitScreen />);
  expect(await screen.findByTestId('sign-form')).toBeTruthy();
  expect(screen.getByTestId('send-back')).toBeTruthy();
});

it('shows the chairman no decisions', async () => {
  login({ employee: { id: 5, type: 'employee', is_multi_org_user: true, multi_org_employee_role: 'ministr' } });
  mock.onGet('medical/visits/3').reply(200, row('finalized'));
  mock.onGet('medical/employees/9').reply(200, { employee: { id: 9 }, checkups: [], annual_indexes: [] });
  await renderWithProviders(<HeadVisitScreen />);
  expect(await screen.findByTestId('signed-card')).toBeTruthy();
  expect(screen.queryByTestId('reopen')).toBeNull();
  expect(screen.queryByTestId('send-back')).toBeNull();
});
