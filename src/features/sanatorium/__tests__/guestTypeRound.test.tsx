// Round 2026-12-15: the request shows why the guest comes; the walk-in sheet may name it (optional).
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { fireEvent, renderWithProviders, waitFor } from '@/test/renderWithProviders';
import RequestsScreen from '../screens/RequestsScreen';
import { WalkInSheet } from '../components/WalkInSheet';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => ({}),
}));

const request = (id: number, guest_type: string | null) => ({
  id, source: 'telegram', status: 'new', full_name: `Mehmon ${id}`, birth_date: null, passport: null, phone: null,
  organization_name: null, referral_from: '2026-12-20', referral_to: '2026-12-25', guest_type, note: null, reject_reason: null,
  guest_id: null, created_at: '2026-12-15T10:00:00',
});

describe('guest type on requests', () => {
  const mock = new MockAdapter(apiClient);
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    useAuthStore.setState({ user: { type: 'employee', sanatorium_roles: ['registrar'] } as never, isAuthenticated: true } as never);
    mock.onGet('sanatorium/me').reply(200, { features: {} });
  });
  afterEach(() => mock.reset());

  it('the request list shows the type the guest chose, and nothing when none was said', async () => {
    mock.onGet('sanatorium/requests').reply(200, { items: [request(1, 'rest'), request(2, null)], total: 2, page: 1, size: 20 });
    const { findByTestId, queryByTestId } = await renderWithProviders(<RequestsScreen />);
    expect(await findByTestId('request-type-1')).toHaveTextContent('Dam oluvchi');
    expect(queryByTestId('request-type-2')).toBeNull();
  });

  it('the walk-in sheet sends the chosen type; without a choice the body has none', async () => {
    mock.onGet('sanatorium/public/rooms').reply(200, []);
    mock.onPost('sanatorium/requests').reply(200, request(9, null));
    const { findByTestId, findByText } = await renderWithProviders(<WalkInSheet open onClose={jest.fn()} />);
    fireEvent.changeText(await findByTestId('wi-name'), 'Ali Valiyev');
    fireEvent.press(await findByTestId('wi-save'));
    await waitFor(() => expect(mock.history.post.length).toBe(1));
    expect(JSON.parse(mock.history.post[0]!.data)).not.toHaveProperty('guest_type');

    fireEvent.press(await findByTestId('wi-guest-type'));
    fireEvent.press(await findByText('Davolanuvchi'));
    fireEvent.press(await findByTestId('wi-save'));
    await waitFor(() => expect(mock.history.post.length).toBe(2));
    expect(JSON.parse(mock.history.post[1]!.data).guest_type).toBe('treatment');
    expect(mock.history.get.some((g) => g.url?.includes('public/rooms') && g.params?.guest_type === 'treatment')).toBe(true);
  });
});
