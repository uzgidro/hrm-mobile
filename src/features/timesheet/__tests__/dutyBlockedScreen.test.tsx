import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import dayjs from 'dayjs';
import { apiClient } from '@/api/client';
import {
  NAVBATCHILIK_GROUP_BLOCKED_DAYS, NAVBATCHILIK_GROUP_MEMBERS, NAVBATCHILIK_GROUPS_MY, WORK_SCHEDULE_DAYS_BY_GROUP,
} from '@/api/urls';
import i18n from '@/i18n';
import { __resetToasts, getToasts } from '@/lib/toast';
import { useAuthStore } from '@/store/authStore';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import MyDutyGridScreen from '../screens/MyDutyGridScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

const mock = new MockAdapter(apiClient);
const date = dayjs().startOf('month').format('YYYY-MM-DD');

beforeEach(async () => {
  __resetToasts();
  await i18n.changeLanguage('uz-Latn');
  useAuthStore.setState({ user: { id: 3, employee: { id: 7 } } as never, isAuthenticated: true } as never);
  mock.onGet(NAVBATCHILIK_GROUPS_MY).reply(200, [{ id: 4, name: 'G', weekdays: null, shifts: [] }]);
  mock.onGet(NAVBATCHILIK_GROUP_MEMBERS(4)).reply(200, [{ id: 7, legal_name: 'Aliyev Vali' }]);
  mock.onGet(WORK_SCHEDULE_DAYS_BY_GROUP(4)).reply(200, []);
  mock.onGet(NAVBATCHILIK_GROUP_BLOCKED_DAYS(4)).reply(200, [{ employee_id: 7, date, reason: 'away' }]);
});
afterEach(() => mock.reset());

it('a blocked day says why and writes nothing', async () => {
  await renderWithProviders(<MyDutyGridScreen />);
  await screen.findByText(i18n.t('timesheet.dutyBlockedLegend'));
  await fireEvent.press(screen.getByTestId(`duty-cell-7-${date}`));
  const message = i18n.t('timesheet.dutyBlockedCell', { reason: i18n.t('timesheet.dutyAway') });
  await waitFor(() => expect(getToasts().map((x) => x.message)).toContain(message));
  expect(mock.history.post).toHaveLength(0);
});
