import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen, fireEvent, waitFor } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { WORK_LEAVES_HR_CREATE, WORK_LEAVES_HR_LIST, WORK_LEAVES_PART_TIME_EMPLOYEES, EMPLOYEES_LIST, WORK_LEAVE_DETAIL } from '@/api/urls';
import { confirm } from '@/lib/confirm';
import TempOrdersScreen from '../screens/TempOrdersScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('@/lib/confirm', () => ({ confirm: jest.fn(() => Promise.resolve(true)) }));

const hr = { id: 1, type: 'employee', employee: { id: 5, is_multi_org_user: true, multi_org_employee_role: 'hr' } };

describe('TempOrdersScreen', () => {
  const mock = new MockAdapter(apiClient);
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    mock.onGet(WORK_LEAVES_HR_LIST).reply(200, {
      items: [
        {
          id: 11,
          employee: { legal_name: 'Karimov Vali' },
          type: 'kasal',
          start_date: '2026-10-01T00:00:00',
          end_date: '2026-10-03T23:59:59',
        },
      ],
      total: 1,
      pages: 1,
    });
    mock.onGet(EMPLOYEES_LIST).reply(200, { items: [{ id: 7, legal_name: 'Aliyev Ali' }], total: 1 });
  });
  afterEach(() => {
    mock.reset();
    mock.resetHistory();
  });

  it("kadr: ro'yxat — xodim, tur nomi, kunlar soni", async () => {
    useAuthStore.setState({ user: hr as never, isAuthenticated: true } as never);
    await renderWithProviders(<TempOrdersScreen />);
    expect(await screen.findByText('Karimov Vali')).toBeTruthy();
    expect(screen.getByText('Kasal')).toBeTruthy();
    expect(screen.getByText(/3 kun/)).toBeTruthy();
  });

  it("arxivlash turi (server 2099-12-31) — faqat boshlanish sanasi, «26801 kun» yo'q", async () => {
    mock.onGet(WORK_LEAVES_HR_LIST).reply(200, {
      items: [
        {
          id: 12,
          employee: { legal_name: 'Toshev Bek' },
          type: 'ishdan_ozod',
          start_date: '2026-08-16T00:00:00',
          end_date: '2099-12-31T23:59:59',
        },
      ],
      total: 1,
      pages: 1,
    });
    useAuthStore.setState({ user: hr as never, isAuthenticated: true } as never);
    await renderWithProviders(<TempOrdersScreen />);
    expect(await screen.findByText('Toshev Bek')).toBeTruthy();
    expect(screen.queryByText(/2099/)).toBeNull();
    expect(screen.queryByText(/kun/)).toBeNull();
    expect(screen.getByText(/16\.08\.2026/)).toBeTruthy();
  });

  it("oddiy xodim — ruxsat yo'q, so'rov yo'q", async () => {
    useAuthStore.setState({
      user: { id: 2, type: 'employee', employee: { id: 6 } } as never,
      isAuthenticated: true,
    } as never);
    await renderWithProviders(<TempOrdersScreen />);
    expect(screen.getByText(i18n.t('tempOrders.noAccess'))).toBeTruthy();
    expect(mock.history.get.some((r) => r.url === WORK_LEAVES_HR_LIST)).toBe(false);
  });

  it("forma: xodimsiz saqlash — xato, so'rov yuborilmaydi", async () => {
    useAuthStore.setState({ user: hr as never, isAuthenticated: true } as never);
    await renderWithProviders(<TempOrdersScreen />);
    await fireEvent.press(await screen.findByTestId('temp-order-add'));
    await fireEvent.press(screen.getByTestId('temp-order-save'));
    // placeholder + xato matni (ikkalasi «Xodimni tanlang»)
    await waitFor(() => expect(screen.getAllByText(i18n.t('tempOrders.employeeRequired')).length).toBe(2));
    expect(mock.history.post).toHaveLength(0);
  });

  it("tahrir: mavjud buyruq ochiladi, o'chirish tugmasi bor", async () => {
    useAuthStore.setState({ user: hr as never, isAuthenticated: true } as never);
    await renderWithProviders(<TempOrdersScreen />);
    await fireEvent.press(await screen.findByText('Karimov Vali'));
    expect(screen.getByText(i18n.t('tempOrders.editTitle'))).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('temp-order-delete')).toBeTruthy());
  });

  it("tahrir: tur ro'yxatida arxivlovchi turlar yo'q (tahrir hech kimni arxivlamaydi)", async () => {
    useAuthStore.setState({ user: hr as never, isAuthenticated: true } as never);
    await renderWithProviders(<TempOrdersScreen />);
    await fireEvent.press(await screen.findByText('Karimov Vali'));
    await fireEvent.press(screen.getByLabelText(`${i18n.t('tempOrders.type')}: ${i18n.t('tempOrders.type_kasal')}`));
    // The neighbour right after it in the list: the row itself is really gone, not just out of the window.
    expect(await screen.findByText(i18n.t('tempOrders.type_tolanmaydigan_tatil'))).toBeTruthy();
    expect(screen.queryByText(i18n.t('tempOrders.type_ishdan_ozod'))).toBeNull();
    expect(screen.queryByText(i18n.t('tempOrders.type_boshqa_ishga_otkazish'))).toBeNull();
  });

  it("o'chirish: ilova ichidagi tasdiq (web'da ham ishlaydi) → DELETE", async () => {
    useAuthStore.setState({ user: hr as never, isAuthenticated: true } as never);
    mock.onDelete(WORK_LEAVE_DETAIL(11)).reply(200, {});
    await renderWithProviders(<TempOrdersScreen />);
    await fireEvent.press(await screen.findByText('Karimov Vali'));
    await fireEvent.press(await screen.findByTestId('temp-order-delete'));
    await waitFor(() => expect(mock.history.delete).toHaveLength(1));
    expect(confirm).toHaveBeenCalled();
  });

  // v2 6110410 pariteti: «Xizmat safari» turida xodim maydoni ko'p tanlovli, saqlash ommaviy yo'ldan;
  // yaratilmaganlar sababi bilan varaqda qoladi.
  it("xizmat safari: xodim maydoni ko'p tanlovli, tugmada soni; validatsiya ommaviy yo'lda ham", async () => {
    useAuthStore.setState({ user: hr as never, isAuthenticated: true } as never);
    mock.onGet(EMPLOYEES_LIST).reply(200, { items: [{ id: 7, legal_name: 'Aliyev Ali' }, { id: 8, legal_name: 'Valiyev Vali' }], total: 2 });
    await renderWithProviders(<TempOrdersScreen />);
    await fireEvent.press(await screen.findByTestId('temp-order-add'));
    await fireEvent.press(screen.getAllByText(i18n.t('tempOrders.type_kasal')).at(-1)!);
    await fireEvent.press((await screen.findAllByText(i18n.t('tempOrders.type_xizmat_safari'))).at(-1)!);
    await fireEvent.press(screen.getByTestId('temp-order-employee'));
    await fireEvent.press((await screen.findAllByText('Aliyev Ali')).at(-1)!);
    await fireEvent.press(screen.getAllByText('Valiyev Vali').at(-1)!);
    // Ikki xodim tanlangan — tugma soni bilan; tugash sanasi tanlanmagan — xato, so'rov yo'q.
    expect(screen.getByText(new RegExp(`${i18n.t('checkin.bulk.submit')} · 2`))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('temp-order-save'));
    expect(await screen.findByText(i18n.t('tempOrders.endRequired'))).toBeTruthy();
    expect(mock.history.post).toHaveLength(0);
  });

  const half = {
    stavka: 0.5, working_hours_start: '09:00', working_hours_end: '13:00', lunch_start_time: null, lunch_end_time: null,
    working_days: [0, 1, 2, 3, 4], weekly_schedule: null, weekly_schedule_alt: null,
  };
  const full = { working_hours_start: '09:00', working_hours_end: '18:00', lunch_start_time: '13:00', lunch_end_time: '14:00', working_days: [0, 1, 2, 3, 4] };

  it('full-time order: lists part-timers only, sends the hours typed over the automatic ones', async () => {
    useAuthStore.setState({ user: hr as never, isAuthenticated: true } as never);
    mock.onGet(WORK_LEAVES_PART_TIME_EMPLOYEES).reply(200, [
      { id: 70, legal_name: 'Yarimov Yusuf', current: half, automatic: { ...full, source: 'settings', template_name: null } },
    ]);
    mock.onPost(WORK_LEAVES_HR_CREATE).reply(200, { id: 1 });
    await renderWithProviders(<TempOrdersScreen />);
    await fireEvent.press(await screen.findByTestId('temp-order-add'));
    await fireEvent.press(screen.getAllByText(i18n.t('tempOrders.type_kasal')).at(-1)!);
    await fireEvent.press((await screen.findAllByText(i18n.t('tempOrders.type_toliq_ish_kuniga_otkazish'))).at(-1)!);
    expect(screen.queryByText(i18n.t('tempOrders.dateTo'))).toBeNull();
    await fireEvent.press(screen.getByTestId('temp-order-employee'));
    expect(screen.queryByText('Aliyev Ali')).toBeNull();
    await fireEvent.press((await screen.findAllByText('Yarimov Yusuf')).at(-1)!);
    expect(screen.getByText(/09:00–18:00 · tushlik 13:00–14:00/)).toBeTruthy();
    await fireEvent.press(screen.getByText(i18n.t('tempOrders.hoursManual')));
    await fireEvent.changeText(screen.getByTestId('full-time-start'), '08:00');
    await fireEvent.press(screen.getByTestId('temp-order-save'));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(JSON.parse(mock.history.post[0].data)).toMatchObject({
      employee_id: 70, type: 'toliq_ish_kuniga_otkazish', end_date: null,
      full_time_schedule: { working_hours_start: '08:00', working_hours_end: '18:00', lunch_start_time: '13:00', working_days: [0, 1, 2, 3, 4] },
    });
  });

  it('full-time order in effect: the row names the change, the form saves only the note', async () => {
    useAuthStore.setState({ user: hr as never, isAuthenticated: true } as never);
    mock.onGet(WORK_LEAVES_HR_LIST).reply(200, {
      items: [{
        id: 31, employee: { id: 70, legal_name: 'Yarimov Yusuf' }, type: 'toliq_ish_kuniga_otkazish', transfer_status: 'applied',
        start_date: '2026-12-01T00:00:00', end_date: '2026-12-01T23:59:59',
        schedule_change: { auto: true, from: half, to: { ...half, ...full, stavka: 1 } },
      }],
      total: 1, pages: 1,
    });
    mock.onPatch(WORK_LEAVE_DETAIL(31)).reply(200, {});
    await renderWithProviders(<TempOrdersScreen />);
    expect(await screen.findByText(/01\.12\.2026 · 0\.5 → 1 stavka · 09:00–18:00/)).toBeTruthy();
    expect(screen.getByText('Kuchga kirdi')).toBeTruthy();
    await fireEvent.press(screen.getByText('Yarimov Yusuf'));
    expect(screen.getByText(i18n.t('tempOrders.fullTimeLocked'))).toBeTruthy();
    expect(screen.queryByTestId('full-time-hours-mode')).toBeNull();
    await fireEvent.press(screen.getByTestId('temp-order-save'));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data)).toEqual({ description: null });
  });
});
