import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { DICTIONARY_OPTIONS, EMPLOYEE_DETAIL } from '@/api/urls';
import EmployeeDetailScreen from '../EmployeeDetailScreen';

const mockParams: { id?: string } = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

const setUser = (u: Record<string, unknown>) =>
  useAuthStore.setState({ user: u as never, isAuthenticated: true } as never);

describe('EmployeeDetailScreen', () => {
  const mock = new MockAdapter(apiClient);
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    delete mockParams.id;
  });
  afterEach(() => mock.reset());

  it("xodim kartasi yo'q hisob (master / admin) — cheksiz skelet emas, izoh; so'rov yo'q", async () => {
    setUser({ id: 1, username: 'master', type: 'master-admin', employee: null });
    await renderWithProviders(<EmployeeDetailScreen />);
    expect(await screen.findByText(i18n.t('employees.noEmployeeCard'))).toBeTruthy();
    expect(mock.history.get).toEqual([]);
  });

  it("o'z kartasi: millat ma'lumotnomadan nom bilan, ish soati soniyasiz", async () => {
    setUser({ id: 2, type: 'employee', employee: { id: 7, legal_name: 'Aliyev Vali' } });
    mock.onGet(EMPLOYEE_DETAIL(7)).reply(200, {
      id: 7,
      legal_name: 'Aliyev Vali',
      nationality: 'uzb',
      working_hours_start: '08:00:00',
      working_hours_end: '20:00:00',
      lunch_start_time: '13:00:00',
      lunch_end_time: '14:00:00',
    });
    mock.onGet(DICTIONARY_OPTIONS('nationalities')).reply(200, [
      { code: 'uzbek', name: "O'zbek" },
      { code: 'rus', name: 'Rus' },
    ]);
    await renderWithProviders(<EmployeeDetailScreen />);
    expect(await screen.findByText("O'zbek")).toBeTruthy();
    expect(screen.queryByText('uzb')).toBeNull();
    expect(screen.getByText('08:00 – 20:00')).toBeTruthy();
    expect(screen.getByText('13:00 – 14:00')).toBeTruthy();
  });

  it('the contact section shows the username; an older server or a hidden one shows no row', async () => {
    const label = i18n.t('loginName.label');
    const card = (extra: object) => mock.onGet(EMPLOYEE_DETAIL(9)).reply(200, { id: 9, legal_name: 'Karimov Aziz', phone_number: '998901234567', ...extra });
    mockParams.id = '9';
    setUser({ id: 1, type: 'master-admin', employee: null });
    card({ login_name: 'aziz2026' });
    const first = await renderWithProviders(<EmployeeDetailScreen />);
    expect(await screen.findByText('aziz2026')).toBeTruthy();
    expect(screen.getByText(label)).toBeTruthy();
    await first.unmount();

    card({ login_name: null });
    const second = await renderWithProviders(<EmployeeDetailScreen />);
    expect(await screen.findByText(i18n.t('loginName.notSet'))).toBeTruthy();
    await second.unmount();

    card({});
    const third = await renderWithProviders(<EmployeeDetailScreen />);
    await screen.findByText(i18n.t('employees.section.contact'));
    expect(screen.queryByText(label)).toBeNull();
    await third.unmount();

    setUser({ id: 3, type: 'employee', employee: { id: 5, legal_name: 'Hamkasb' } });
    card({ login_name: null });
    await renderWithProviders(<EmployeeDetailScreen />);
    await screen.findByText(i18n.t('employees.section.contact'));
    expect(screen.queryByText(label)).toBeNull();
  });

  it('the work section shows the effective grade and where it comes from; no grade — no row', async () => {
    const label = i18n.t('employees.field.razryad');
    mockParams.id = '9';
    setUser({ id: 1, type: 'master-admin', employee: null });
    const card = (extra: object) =>
      mock.onGet(EMPLOYEE_DETAIL(9)).reply(200, { id: 9, legal_name: 'Karimov Aziz', job_position: { id: 1, name: 'Muhandis' }, ...extra });

    card({ razryad: 14, effective_razryad: 14 });
    const own = await renderWithProviders(<EmployeeDetailScreen />);
    expect(await screen.findByText('14 (shaxsiy)')).toBeTruthy();
    expect(screen.getByText(label)).toBeTruthy();
    await own.unmount();

    card({ razryad: null, effective_razryad: 11 });
    const inherited = await renderWithProviders(<EmployeeDetailScreen />);
    expect(await screen.findByText('11 (lavozim bo‘yicha)')).toBeTruthy();
    await inherited.unmount();

    card({ razryad: null, effective_razryad: null });
    await renderWithProviders(<EmployeeDetailScreen />);
    await screen.findByText(i18n.t('employees.section.work'));
    expect(screen.queryByText(label)).toBeNull();
  });
});
