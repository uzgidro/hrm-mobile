// The requests screen: the desk sees accept/reject on a new request, the branch HR sees cancel.
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { MEDICAL_CAMPAIGNS, MEDICAL_REQUESTS } from '@/api/urls';
import { useAuthStore } from '@/store/authStore';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import type { User } from '@/types';
import MedicalRequestsScreen from '../screens/MedicalRequestsScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));
// Sheets render the real toast store (ModalToasts), so only the `toast` helper is replaced.
jest.mock('@/lib/toast', () => ({ ...jest.requireActual('@/lib/toast'), toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));

const request = (over: Record<string, unknown> = {}) => ({
  id: 11,
  branch: { id: 2, name: 'Chorvoq GES' },
  requested_by: 'Aliyev A.',
  employee_count: 40,
  preferred_from: '2099-01-12', // Monday–Wednesday: three working days
  preferred_to: '2099-01-14',
  note: 'Smenali ishlaymiz',
  status: 'new',
  campaign: null,
  scheduled_from: null,
  scheduled_to: null,
  scheduled_time: null,
  planned_count: null,
  answer_note: null,
  handled_by: null,
  handled_at: null,
  created_at: '2026-12-11T09:30:00',
  can_answer: false,
  can_cancel: false,
  ...over,
});

const user = (extra: Record<string, unknown>) => ({ id: 1, type: 'employee', employee: { id: 5 }, medical_enabled: true, ...extra }) as unknown as User;

let mock: MockAdapter;
beforeEach(() => {
  mock = new MockAdapter(apiClient);
  mock.onGet(MEDICAL_CAMPAIGNS).reply(200, []);
});
afterEach(() => mock.restore());

it('desk user: sees the card with accept and reject, and the accept sheet shows the split hint', async () => {
  useAuthStore.setState({ user: user({ medical_can_answer: true }), isAuthenticated: true } as never);
  mock.onGet(MEDICAL_REQUESTS).reply(200, { items: [request({ can_answer: true })], can_answer: true, branches: [] });
  await renderWithProviders(<MedicalRequestsScreen />);
  expect(await screen.findByTestId('medreq-11')).toBeTruthy();
  expect(screen.getByText('Chorvoq GES')).toBeTruthy();
  expect(screen.getByTestId('medreq-accept-11')).toBeTruthy();
  expect(screen.getByTestId('medreq-reject-11')).toBeTruthy();
  expect(screen.queryByTestId('medreq-cancel-11')).toBeNull();
  expect(screen.queryByTestId('medreq-new')).toBeNull();
  fireEvent.press(screen.getByTestId('medreq-accept-11'));
  // 40 people over the 3 preferred days.
  await screen.findByTestId('medreq-accept-form');
  await waitFor(() => expect(screen.getByTestId('medreq-split')).toHaveTextContent(/40 xodim 3 kunga: kuniga 14 tagacha/));
});

it('HR user: sees cancel, no accept/reject, and a send button while a branch is free', async () => {
  useAuthStore.setState({ user: user({ medical_can_request: true }), isAuthenticated: true } as never);
  mock.onGet(MEDICAL_REQUESTS).reply(200, {
    items: [request({ can_cancel: true })],
    can_answer: false,
    branches: [{ id: 3, name: 'Tupolang GES', has_open_request: false, employee_count: 12 }],
  });
  await renderWithProviders(<MedicalRequestsScreen />);
  expect(await screen.findByTestId('medreq-cancel-11')).toBeTruthy();
  expect(screen.queryByTestId('medreq-accept-11')).toBeNull();
  expect(screen.queryByTestId('medreq-reject-11')).toBeNull();
  expect(screen.getByTestId('medreq-new')).toBeTruthy();
});

it('a user without either flag sees the no-access state and sends no request', async () => {
  useAuthStore.setState({ user: user({}), isAuthenticated: true } as never);
  await renderWithProviders(<MedicalRequestsScreen />);
  expect(screen.getByText("Bu sahifaga ruxsat yo'q")).toBeTruthy();
  expect(mock.history.get.filter((r) => r.url === MEDICAL_REQUESTS)).toHaveLength(0);
});
