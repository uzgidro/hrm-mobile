// The management dashboard: hidden (and silent) without the server flag, rendered from a fixture with it.
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { SANATORIUM_MANAGEMENT } from '@/api/urls';
import i18n from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { renderWithProviders, screen } from '@/test/renderWithProviders';
import { Sections2Links } from '../components/sections2/Sections2Links';
import SanatoriumHomeScreen from '../screens/SanatoriumHomeScreen';
import ManagementScreen from '../screens/sections2/ManagementScreen';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => ({}) }));

const setUser = (o: Record<string, unknown>) =>
  useAuthStore.setState({ user: { id: 1, type: 'employee', employee: { id: 1 }, sanatorium_roles: ['registrar'], ...o } as never, isAuthenticated: true } as never);

const day = (i: number) => `2026-12-${String(i + 1).padStart(2, '0')}`;
const numbers = { occupancy_percent: 61.5, arrivals: 40, departures: 38, average_stay: 11.2, revenue: '120000000.00', collected: '95000000.00', visits_done: 210, rating: 4.6 };
const FIXTURE = {
  today: '2026-12-17', at: '2026-12-17T10:30',
  now: {
    beds_total: 200, beds_taken: 120, beds_free: 80, occupancy_percent: 60, in_house: 118, in_house_by_type: { treatment: 100, hotel: 18 },
    arrivals: { expected: 9, done: 4 }, departures: { expected: 7, done: 3 }, leaving_tomorrow: 5,
    visits: { total: 80, done: 50, missed: 2 }, treatments: { active: 90, done: 61 }, meals: 130, collected: '4500000.00', debt: '12000000.00', debt_booked: '2000000.00', new_requests: 6,
  },
  attention: [
    { kind: 'overstay', level: 'danger', count: 2 },
    { kind: 'left_in_debt', level: 'danger', count: 3, amount: '3500000.00' },
    { kind: 'old_requests', level: 'warning', count: 4 },
  ],
  forecast: Array.from({ length: 14 }, (_, i) => ({ date: day(16 + i > 30 ? 0 : 16 + i), occupied: 100 + i, percent: 50 + i, arrivals: 3, departures: 2 })),
  period: {
    occupancy: { beds: 200, daily: Array.from({ length: 30 }, (_, i) => ({ date: day(i), occupied: 100, beds: 200, percent: 50 })), average_percent: 61.5, peak_percent: 80 },
    arrivals: { total: 40, daily: Array.from({ length: 30 }, (_, i) => ({ date: day(i), count: 1 })) },
    departures: { total: 38, daily: Array.from({ length: 30 }, (_, i) => ({ date: day(i), count: 1 })) },
    stays_ended: 38, average_length_of_stay: 11.2,
    requests: { total: 50, accepted: 30, conversion_percent: 60, by_source: [{ source: 'web', total: 50, accepted: 30, conversion_percent: 60 }] },
    early_leave: { count: 2, rate_percent: 5, reasons: [{ reason: 'Family reasons', count: 2 }] },
    revenue: { accommodation: '100000000.00', accommodation_paid: '80000000.00', accommodation_debt: '20000000.00', services: '20000000.00', total: '120000000.00' },
    doctors: [], procedures: { prescribed: [{ name: 'Massage', count: 10, sessions_total: 50, sessions_done: 40 }], rooms: [], missed: 7 },
    feedback: { count: 3, average_overall: 4.6, distribution: { '5': 2, '3': 1 } }, waitlist: null,
  },
  numbers,
  previous: { from: '2026-10-18', to: '2026-11-16', ...numbers },
  change: { occupancy_percent: 2.5, arrivals: 10, departures: -5, average_stay: null, revenue: 8.2, collected: 3, visits_done: 0, rating: 0.2 },
  collected_daily: Array.from({ length: 30 }, (_, i) => ({ date: day(i), amount: '3000000.00' })),
  months: [{ month: '2026-11', arrivals: 80, collected: '90000000.00', occupancy_percent: 55 }, { month: '2026-12', arrivals: 40, collected: '50000000.00', occupancy_percent: 61 }],
  guests: {
    total: 40, people: 36, returning: 9, by_type: { treatment: 30, hotel: 10 }, by_sex: { m: 20, f: 18, unknown: 2 },
    by_age: [{ group: '0-17', count: 3 }, { group: '35-54', count: 20 }], organizations: [{ name: 'Uzgidro', guests: 12, amount: '30000000.00' }],
  },
  rooms: { by_building: [{ name: '6', rooms: 20, beds: 40, nights: 600, percent: 50 }], by_type: [{ name: 'Lux', rooms: 5, beds: 10, nights: 200, percent: 66.7 }] },
  debtors: [{ stay_id: 77, guest_id: 5, name: 'Ali Valiyev', room: '12 · 6-bino', from: '2026-12-01', to: '2026-12-10', status: 'checked_out', debt: '1500000.00' }],
  low_ratings: [{ stay_id: 78, name: 'Vali Aliyev', overall: 2, comment: 'Cold room', at: '2026-12-12T09:00:00' }],
};

describe('management dashboard', () => {
  const mock = new MockAdapter(apiClient);
  beforeEach(async () => {
    mockPush.mockClear();
    await i18n.changeLanguage('uz-Latn');
    mock.onGet(SANATORIUM_MANAGEMENT).reply(200, FIXTURE);
  });
  afterEach(() => mock.reset());

  it('without the flag: nothing is drawn and no request is made', async () => {
    setUser({});
    await renderWithProviders(<ManagementScreen />);
    expect(screen.queryByTestId('san-management-screen')).toBeNull();
    expect(mock.history.get.filter((r) => r.url === SANATORIUM_MANAGEMENT)).toHaveLength(0);
  });

  it('without the flag: no entry row in the home shortcuts', async () => {
    setUser({});
    await renderWithProviders(<Sections2Links />);
    expect(screen.queryByTestId('link-sanatorium-management')).toBeNull();
  });

  it('with the flag: the home shortcuts have the entry row', async () => {
    setUser({ sanatorium_management: true });
    await renderWithProviders(<Sections2Links />);
    expect(await screen.findByTestId('link-sanatorium-management')).toBeTruthy();
  });

  it('renders every block of the fixture', async () => {
    setUser({ sanatorium_management: true });
    await renderWithProviders(<ManagementScreen />);
    expect(await screen.findByTestId('mgmt-now')).toBeTruthy();
    expect(screen.getByText('120 / 200')).toBeTruthy();
    expect(screen.getByTestId('attention-overstay')).toBeTruthy();
    expect(screen.getByTestId('attention-left_in_debt')).toBeTruthy();
    expect(screen.getByTestId('attention-old_requests')).toBeTruthy();
    expect(screen.queryByTestId('attention-rooms_out')).toBeNull();
    // Comparison tiles with the arrow and sign; no data to compare shows the plain note.
    expect(screen.getByText('▲ +10%')).toBeTruthy();
    expect(screen.getByText('▼ −5%')).toBeTruthy();
    expect(screen.getByText(i18n.t('sanMgmt.period.noCompare'))).toBeTruthy();
    for (const id of ['mgmt-collected-chart', 'mgmt-months', 'mgmt-forecast', 'mgmt-guests', 'mgmt-rooms', 'mgmt-debtors', 'mgmt-low', 'mgmt-export', 'an-occupancy-chart', 'an-procedures', 'an-proc-missed']) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
    expect(mock.history.get.filter((r) => r.url === SANATORIUM_MANAGEMENT)).toHaveLength(1);
  });

  it('says that everything is in order when nothing needs attention, ', async () => {
    mock.onGet(SANATORIUM_MANAGEMENT).reply(200, { ...FIXTURE, attention: [] });
    setUser({ sanatorium_management: true });
    await renderWithProviders(<ManagementScreen />);
    expect(await screen.findByTestId('mgmt-attention-ok')).toBeTruthy();
  });

  it('the view-only management starts its sanatorium home on the dashboard', async () => {
    setUser({ sanatorium_management: true, sanatorium_read_only: true });
    await renderWithProviders(<SanatoriumHomeScreen />);
    expect(await screen.findByTestId('san-management-screen')).toBeTruthy();
    expect(screen.getByTestId('mgmt-desk-link')).toBeTruthy();
  });
});
