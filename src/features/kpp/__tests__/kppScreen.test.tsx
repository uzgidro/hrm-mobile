import React from 'react';
import dayjs from 'dayjs';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen, fireEvent, waitFor, within } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { PARKING_EVENTS, PARKING_VISITOR_REQUESTS, VISITORS_LIST, VISITOR_TURNSTILE_ATTENDANCE } from '@/api/urls';
import KppScreen from '../screens/KppScreen';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const today = dayjs().format('YYYY-MM-DD');

describe('KppScreen', () => {
  const mock = new MockAdapter(apiClient);
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    // REAL `/auth/me` (qa.kpp, 2026-10-05): `employee: null`, filial `multi_modal_user` da.
    useAuthStore.setState({
      user: {
        id: 931116,
        username: 'qa.kpp',
        type: 'kpp',
        employee: null,
        admin: null,
        multi_modal_user: { id: 551, role: 'kpp', username: 'qa.kpp', organization_branch_ids: [1], legal_name: 'QA KPP Post' },
      } as never,
      isAuthenticated: true,
    } as never);
    mock.onGet(VISITORS_LIST).reply(200, {
      items: [
        { id: 7, legal_name: 'Karimov Aziz', organization_name: 'Suv MChJ', host_employee_name: 'Ali Valiyev', last_visit_time: `${today}T09:10:00`, visit_count: 3 },
        { id: 8, legal_name: 'Salimova Dilnoza', last_visit_time: undefined },
      ],
      total: 2,
    });
    mock.onGet(VISITOR_TURNSTILE_ATTENDANCE).reply((cfg) => [
      200,
      {
        items: cfg.params?.visitor_id
          ? [{ id: 1, visitor_id: 7, happen_time: `${today}T09:10:00`, direction_type: 'entrance', visitor: { legal_name: 'Karimov Aziz' } }]
          : [
              { id: 1, visitor_id: 7, happen_time: `${today}T09:10:00`, direction_type: 'entrance', visitor: { legal_name: 'Karimov Aziz' } },
              { id: 2, visitor_id: 9, happen_time: `${today}T10:00:00`, direction_type: 'exit', visitor: { legal_name: 'Boshqa Mehmon' } },
            ],
      },
    ]);
  });
  afterEach(() => mock.reset());

  it("mehmonlar kun bo'yicha guruhlangan, hisoblagichlar bugungi o'tishlardan", async () => {
    await renderWithProviders(<KppScreen />);
    expect((await screen.findAllByText('Karimov Aziz')).length).toBeGreaterThan(0);
    expect(screen.getByText(i18n.t('kpp.noVisit'))).toBeTruthy();
    await waitFor(() => expect(within(screen.getByTestId('kpp-entered')).getByText('1')).toBeTruthy());
    expect(within(screen.getByTestId('kpp-exited')).getByText('1')).toBeTruthy();
    // Kioskning filiali `multi_modal_user.organization_branch_ids` dan olinadi.
    expect(mock.history.get.find((r) => r.url === VISITORS_LIST)?.params?.organization_branch_id).toBe(1);
  });

  it("mehmonni tanlash o'tishlarni filtrlaydi, qayta bosish bekor qiladi", async () => {
    await renderWithProviders(<KppScreen />);
    await fireEvent.press(await screen.findByTestId('kpp-guest-7'));
    await waitFor(() => expect(mock.history.get.some((r) => r.url === VISITOR_TURNSTILE_ATTENDANCE && r.params?.visitor_id === 7)).toBe(true));
    await waitFor(() => expect(screen.queryByText('Boshqa Mehmon')).toBeNull());
    await fireEvent.press(screen.getByTestId('kpp-guest-7'));
    expect(await screen.findByText('Boshqa Mehmon')).toBeTruthy();
  });

  it("mehmonlar yuklanmasa — «topilmadi» emas, qayta urinish", async () => {
    mock.onGet(VISITORS_LIST).reply(500);
    await renderWithProviders(<KppScreen />);
    expect((await screen.findAllByText(i18n.t('common.retry'))).length).toBeGreaterThan(0);
    expect(screen.queryByText(i18n.t('kpp.noGuests'))).toBeNull();
  });

  it('guests in one car are grouped under the plate with the «Tasdiqlanmagan» badge', async () => {
    mock.onGet(VISITORS_LIST).reply(200, {
      items: [
        { id: 7, legal_name: 'Karimov Aziz', last_visit_time: `${today}T09:10:00`, vehicle_request: { id: 3, plate_number: '01A123BC', vehicle_model: 'Nexia', status: 'pending' } },
        { id: 8, legal_name: 'Salimova Dilnoza', last_visit_time: `${today}T09:20:00`, car_ride: { request_id: 3, plate_number: '01A123BC', vehicle_model: 'Nexia', status: 'pending' } },
      ],
      total: 2,
    });
    await renderWithProviders(<KppScreen />);
    expect(await screen.findByTestId('kpp-car-group-3')).toBeTruthy();
    const group = within(screen.getByTestId('kpp-car-group-3'));
    expect(group.getByText(i18n.t('kpp.carPending'))).toBeTruthy();
    expect(group.getByText('Karimov Aziz')).toBeTruthy();
    expect(group.getByText('Salimova Dilnoza')).toBeTruthy();
  });

  it('«Mashinalar» mode shows guest cars and the barrier log (parking access only)', async () => {
    useAuthStore.setState({ user: { ...useAuthStore.getState().user, can_view_parking: true } as never } as never);
    mock.onGet(PARKING_VISITOR_REQUESTS).reply(200, {
      items: [
        { id: 3, plate_number: '01A123BC', vehicle_model: 'Nexia', status: 'pending', visitor_id: 7, visitor_name: 'Karimov Aziz', visitor_organization: null, visitor_photo_thumb_path: null, visitor_photo_path: null, host_employee_name: 'Ali Valiyev', host_employee_internal_phone: '123', valid_from: null, valid_until: null, passengers: [{ id: 8, legal_name: 'Salimova Dilnoza' }] },
        { id: 4, plate_number: '01B999CC', vehicle_model: null, status: 'rejected', visitor_id: 9, visitor_name: 'Rad Etilgan', visitor_organization: null, valid_from: null, valid_until: null },
      ],
      total: 2,
    });
    mock.onGet(PARKING_EVENTS).reply(200, {
      items: [{ id: 11, plate_number: '01A123BC', happen_time: `${today}T09:00:00`, direction: 'entrance', list_status: 'allow', camera_name: 'Gate 1', known: true, owner_name: null, model_name: null }],
      total: 1,
    });
    await renderWithProviders(<KppScreen />);
    fireEvent.press(await screen.findByText(i18n.t('kpp.modeCars')));
    const card = within(await screen.findByTestId('kpp-car-3'));
    expect(card.getByText(i18n.t('kpp.carPending'))).toBeTruthy();
    expect(card.getByText(i18n.t('kpp.carOwner'))).toBeTruthy();
    expect(card.getByText('Salimova Dilnoza')).toBeTruthy();
    expect(screen.queryByTestId('kpp-car-4')).toBeNull();
    expect(await screen.findByTestId('kpp-barrier-11')).toBeTruthy();
    expect(mock.history.get.find((r) => r.url === PARKING_VISITOR_REQUESTS)?.params).toMatchObject({ current: true });
  });

  it('no «Mashinalar» switch without parking access', async () => {
    await renderWithProviders(<KppScreen />);
    await screen.findAllByText('Karimov Aziz');
    expect(screen.queryByText(i18n.t('kpp.modeCars'))).toBeNull();
  });
});

