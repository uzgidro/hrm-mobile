import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen, fireEvent, waitFor } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import i18n from '@/i18n';
import { PARKING_VISITOR_REQUEST_DECISION, PARKING_VISITOR_REQUESTS } from '@/api/urls';
import { routeForNotification } from '@/services/notifications';
import { canAccessPage } from '@/utils/roles';
import { GuestCarsEntry } from '../components/GuestCarsEntry';
import GuestCarsScreen from '../screens/GuestCarsScreen';
import { canDecideGuestCars, guestCarActions } from '../utils/guestCars';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock('@/lib/confirm', () => ({ confirm: jest.fn(() => Promise.resolve(true)) }));
jest.mock('@/lib/toast', () => ({ ...jest.requireActual('@/lib/toast'), toast: { success: jest.fn(), error: jest.fn() } }));

const manager = { id: 1, type: 'employee', employee: { id: 1 }, can_view_parking: true, can_manage_parking: true };
const post = { id: 2, type: 'kpp', can_view_parking: true, can_manage_parking: false };
const row = {
  id: 7,
  plate_number: '01A123BC',
  vehicle_model: 'Cobalt',
  status: 'pending',
  visitor_name: 'Ali Valiyev',
  valid_from: '2026-12-22T09:00:00',
  valid_until: null,
};
const setUser = (u: unknown) => useAuthStore.setState({ user: u as never, isAuthenticated: true } as never);

describe('guest car rules', () => {
  it('only the manager decides; a rejected car can still be approved', () => {
    expect(canDecideGuestCars(manager as never)).toBe(true);
    expect(canDecideGuestCars(post as never)).toBe(false);
    expect(guestCarActions('pending', true)).toEqual({ approve: true, reject: true });
    expect(guestCarActions('rejected', true)).toEqual({ approve: true, reject: false });
    expect(guestCarActions('approved', true)).toEqual({ approve: false, reject: false });
    expect(guestCarActions('pending', false)).toEqual({ approve: false, reject: false });
  });

  it('a manager without fleet rights still finds the module and the notification', () => {
    expect(canAccessPage(manager as never, 'vehicles')).toBe(true);
    expect(routeForNotification({ type: 'parking_visitor_request', visitor_id: 3 })).toBe('/mashina-sorovlari');
  });
});

describe('guest car screens', () => {
  const mock = new MockAdapter(apiClient);
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    setUser(manager);
    (toast.error as jest.Mock).mockClear();
    mock.onGet(PARKING_VISITOR_REQUESTS).reply(200, { items: [row], total: 1, page: 1, size: 30, pages: 1, pending: 4 });
  });
  afterEach(() => mock.reset());

  it('entry shows the number waiting', async () => {
    await renderWithProviders(<GuestCarsEntry />);
    expect(await screen.findByText('4 ta so‘rov kutmoqda')).toBeTruthy();
  });

  it('approves after a confirmation', async () => {
    mock.onPost(PARKING_VISITOR_REQUEST_DECISION(7, 'approve')).reply(200, {});
    await renderWithProviders(<GuestCarsScreen />);
    await fireEvent.press(await screen.findByTestId('guest-car-approve-7'));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(confirm).toHaveBeenCalled();
    expect(mock.history.post[0]!.url).toBe(PARKING_VISITOR_REQUEST_DECISION(7, 'approve'));
    expect(JSON.parse(mock.history.post[0]!.data)).toEqual({ note: null });
  });

  it('rejects only with a reason and shows the server error', async () => {
    mock.onPost(PARKING_VISITOR_REQUEST_DECISION(7, 'reject')).reply(400, { detail: 'Server says no' });
    await renderWithProviders(<GuestCarsScreen />);
    await fireEvent.press(await screen.findByTestId('guest-car-reject-7'));
    await fireEvent.press(await screen.findByTestId('guest-car-reject-send'));
    expect(screen.getByText('Sababni yozing')).toBeTruthy();
    expect(mock.history.post).toHaveLength(0);
    await fireEvent.changeText(screen.getByTestId('guest-car-reason'), ' Ruxsat yo‘q ');
    await fireEvent.press(screen.getByTestId('guest-car-reject-send'));
    expect(await screen.findByText(/Server says no/)).toBeTruthy();
    expect(JSON.parse(mock.history.post[0]!.data)).toEqual({ note: 'Ruxsat yo‘q' });
  });

  it('the KPP post gets nothing here', async () => {
    setUser(post);
    await renderWithProviders(<GuestCarsScreen />);
    expect(screen.queryByTestId('guest-car-approve-7')).toBeNull();
    expect(mock.history.get).toHaveLength(0);
  });
});
