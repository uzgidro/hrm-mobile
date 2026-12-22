// Who sees what on the «Attendance» tab (user 2026-12-22): those who watch the branch get the
// live passes with filters in sight and find their own days in Modules; others keep their timesheet.
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import dayjs from 'dayjs';
import { apiClient } from '@/api/client';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { TURNSTILE_DAY_BOARD } from '@/api/urls';
import AttendanceTab from '../../../../app/(tabs)/attendance';
import ModulesScreen from '../screens/ModulesScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({}),
  useFocusEffect: jest.fn(),
}));

const today = dayjs().format('YYYY-MM-DD');
const pass = (id: number, x: object) => ({ id, turnstile_id: 5, happen_time: `${today}T0${id}:02:00`, direction_type: 'entrance', ...x });
const board = {
  day: today,
  entries: 3,
  exits: 1,
  latest: [4, 3, 2, 1],
  people: [],
  events: [
    pass(1, { employee_id: 10 }),
    pass(2, { employee_id: 11 }),
    pass(3, { employee_id: 10, direction_type: 'exit' }),
    pass(4, { visitor_id: 7, visitor: { id: 7, legal_name: 'Mehmon Birinchi' } }),
  ],
  employees: [
    { id: 10, legal_name: 'Xodim Birinchi', department: { id: 1, name: 'Hisob' } },
    { id: 11, legal_name: 'Xodim Ikkinchi', department: { id: 2, name: 'Kadrlar' } },
  ],
  turnstiles: [{ id: 5, acs_dev_name: 'Bosh kirish' }],
};
const signIn = (user: object) =>
  useAuthStore.setState({ user: { id: 1, type: 'employee', employee: { id: 99, primary_organization_branch_id: 1 }, ...user } as never, isAuthenticated: true } as never);
const HR = { employee: { id: 99, primary_organization_branch_id: 1, is_multi_org_user: true, multi_org_employee_role: 'hr' } };
const shown = () => [1, 2, 3, 4].filter((id) => screen.queryByTestId(`live-event-${id}`));

describe('Attendance tab', () => {
  const mock = new MockAdapter(apiClient);
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    mock.onGet(TURNSTILE_DAY_BOARD).reply(200, board);
    mock.onGet().reply(200, { items: [], total: 0 });
  });
  afterEach(() => mock.reset());

  it('HR: live passes first, and every filter narrows the list', async () => {
    signIn(HR);
    await renderWithProviders(<AttendanceTab />);
    await screen.findByTestId('live-event-4');
    expect(shown()).toEqual([1, 2, 3, 4]);
    expect(screen.queryByText(i18n.t('attendance.tabMine'))).toBeNull();

    await fireEvent.press(screen.getByText(i18n.t('dashboard.home.feedInside')));
    expect(shown()).not.toContain(1);
    expect(shown()).toContain(2);
    await fireEvent.press(screen.getByText(i18n.t('dashboard.home.feedAll')));

    await fireEvent.press(screen.getByTestId('feed-guests'));
    expect(shown()).toEqual([4]);
    await fireEvent.press(screen.getByTestId('feed-clear'));
    expect(shown()).toEqual([1, 2, 3, 4]);

    await fireEvent.press(screen.getByTestId('feed-department'));
    await fireEvent.press(await screen.findByText('Kadrlar'));
    await waitFor(() => expect(shown()).toEqual([2]));
  });

  it('HR finds the own timesheet in Modules', async () => {
    signIn(HR);
    await renderWithProviders(<ModulesScreen />);
    expect(screen.getByTestId('module-timesheet')).toBeTruthy();
  });

  it('an ordinary employee keeps the own timesheet and asks for no passes', async () => {
    signIn({});
    await renderWithProviders(<AttendanceTab />);
    expect(screen.getByText(i18n.t('attendance.tabMine'))).toBeTruthy();
    expect(screen.queryByTestId('feed-dir')).toBeNull();
    expect(mock.history.get.some((r) => r.url === TURNSTILE_DAY_BOARD)).toBe(false);
  });
});
