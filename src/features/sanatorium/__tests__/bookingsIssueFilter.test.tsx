// The «needs attention» filter of the stays list (web SanBookingsPage).
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen, fireEvent, waitFor } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { SANATORIUM_STAYS } from '@/api/urls';
import BookingsScreen from '../screens/BookingsScreen';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => mockParams }));

const setRoles = (roles: string[]) =>
  useAuthStore.setState({ user: { id: 1, type: 'employee', employee: { id: 1 }, sanatorium_roles: roles } as never, isAuthenticated: true } as never);

describe('BookingsScreen attention filter', () => {
  const mock = new MockAdapter(apiClient);
  const issuesAsked = () => mock.history.get.filter((r) => r.url === SANATORIUM_STAYS).map((r) => r.params.issue);
  beforeEach(async () => {
    mockParams = {};
    await i18n.changeLanguage('uz-Latn');
    mock.onGet(SANATORIUM_STAYS).reply(200, {
      items: [{ id: 3, status: 'booked', guest_type: 'employee', planned_from: '2026-12-01', planned_to: '2026-12-10', guest: { full_name: 'Ali Valiyev' } }],
      total: 1,
      page: 1,
      size: 20,
    });
    mock.onAny().reply(200, []);
  });
  afterEach(() => mock.reset());

  it('registrar picks «left in debt»; the left-early view drops the filter', async () => {
    setRoles(['registrar']);
    await renderWithProviders(<BookingsScreen />);
    expect(await screen.findByText('Ali Valiyev')).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('bf-open'));
    await fireEvent.press(await screen.findByTestId('bf-issue'));
    await fireEvent.press(await screen.findByText('Qarzini to‘lamay ketgan'));
    await waitFor(() => expect(issuesAsked()).toContain('left_in_debt'));
    await fireEvent.press(screen.getByTestId('bf-left_early'));
    expect(screen.queryByTestId('bf-active-issue')).toBeNull();
    await waitFor(() => expect(issuesAsked().at(-1)).toBeUndefined());
  });

  it('room keeper has the filter without debts and a debt link is ignored', async () => {
    setRoles(['room_keeper']);
    mockParams = { issue: 'left_in_debt' };
    await renderWithProviders(<BookingsScreen />);
    await fireEvent.press(await screen.findByTestId('bf-open'));
    await fireEvent.press(await screen.findByTestId('bf-issue'));
    expect(await screen.findByText('Bron qilgan, lekin kelmagan')).toBeTruthy();
    expect(screen.queryByText('Qarzini to‘lamay ketgan')).toBeNull();
    expect(issuesAsked()).toEqual([undefined]);
  });
});
