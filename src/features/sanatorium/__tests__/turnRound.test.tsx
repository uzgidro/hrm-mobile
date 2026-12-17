// Second part of round 2026-12-17 on screen: the check-out with a debt, rooms by type and sex, late guests on the
// doctor's desk, the link of the corridor screen; nothing of it may break an older server or a view-only account.
import React from 'react';
import { Linking } from 'react-native';
import dayjs from 'dayjs';
import MockAdapter from 'axios-mock-adapter';
import { act } from '@testing-library/react-native';
import { apiClient } from '@/api/client';
import i18n from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { fireEvent, renderWithProviders, waitFor } from '@/test/renderWithProviders';
import { EarlyLeaveSheet } from '../components/EarlyLeaveSheet';
import { GuestSheet } from '../components/GuestSheet';
import { QueueBoardCard } from '../components/QueueBoardCard';
import { RoomPickerField } from '../components/RoomPickerField';
import DoctorScreen from '../screens/DoctorScreen';
import NurseScreen from '../screens/NurseScreen';
import StaysScreen from '../screens/StaysScreen';
import { StayActionSheet } from '../simple/components/StayActions';
import WizardScreen from '../simple/screens/WizardScreen';
import type { StayFull } from '../types';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => ({}),
}));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@/lib/toast', () => ({ ...jest.requireActual('@/lib/toast'), toast: { success: (...a: unknown[]) => mockToast.success(...a), error: (...a: unknown[]) => mockToast.error(...a), info: (...a: unknown[]) => mockToast.info(...a) } }));
let mockConfirm = true;
const mockAsk = jest.fn();
jest.mock('@/lib/confirm', () => ({ confirm: (o: unknown) => { mockAsk(o); return Promise.resolve(mockConfirm); } }));

const roles = (r: string[], extra: Record<string, unknown> = {}) =>
  useAuthStore.setState({ user: { type: 'employee', sanatorium_roles: r, ...extra } as never, isAuthenticated: true } as never);
const today = dayjs().format('YYYY-MM-DD');
const day = (n: number) => dayjs().add(n, 'day').format('YYYY-MM-DD');
const stay = (over: Partial<StayFull> = {}) =>
  ({ id: 5, guest: { id: 1, full_name: 'Aliyev Vali' }, status: 'checked_in', guest_type: 'rest', planned_from: day(-5), planned_to: today, nights: 5, room: null, debt: '150000.00', group_key: null, ...over }) as StayFull;
const refused = { detail: [{ type: 'extra_forbidden', loc: ['body', 'settle_debt'], msg: 'x' }] };

describe('round 2026-12-17, part two', () => {
  const mock = new MockAdapter(apiClient);
  const bodies = (url: string) => mock.history.post.filter((r) => r.url === url).map((r) => (r.data ? JSON.parse(r.data as string) : null));
  beforeEach(async () => {
    Object.values(mockToast).forEach((f) => f.mockClear());
    mockPush.mockClear();
    mockAsk.mockClear();
    mockConfirm = true;
    await i18n.changeLanguage('uz-Latn');
    mock.onGet('sanatorium/me').reply(200, { features: {} });
    roles(['registrar']);
  });
  afterEach(() => mock.reset());

  describe('check-out with a debt', () => {
    const OUT = 'sanatorium/stays/group-check-out';
    const open = (onClose = jest.fn()) => renderWithProviders(<StayActionSheet action={{ kind: 'out', party: { stayId: 5, name: 'Aliyev Vali', size: 1, stayIds: [5] }, stay: stay(), debt: '150000.00' }} onClose={onClose} />);
    it('the main button clears the debt and lets the guest go, with no debt warning after it', async () => {
      mock.onPost(OUT).reply(200, { stays: [], warnings: [] });
      const onClose = jest.fn();
      const r = await open(onClose);
      expect(r.getByTestId('out-owes')).toHaveTextContent(/Qarzi bor: 150 ?000.*qarz 0 bo‘ladi/);
      await fireEvent.press(r.getByTestId('out-settle'));
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(bodies(OUT)).toEqual([{ stay_ids: [5], settle_debt: true }]);
      expect(mockToast.info).not.toHaveBeenCalled();
    });
    it('«Qarz bilan chiqarish» still works as before', async () => {
      mock.onPost(OUT).reply(200, { stays: [], warnings: [{ code: 'debt', amount: '150000.00' }] });
      const r = await open();
      await fireEvent.press(r.getByTestId('out-debt'));
      await waitFor(() => expect(bodies(OUT)).toEqual([{ stay_ids: [5], allow_debt: true }]));
    });
    it('an older server that cannot do it cleanly: the old buttons only', async () => {
      mock.onPost(OUT).replyOnce(422, refused).onPost(OUT).replyOnce(409, { detail: { code: 'debt_exists', params: { amount: '150000.00', stays: [{ stay_id: 5, name: 'A', amount: '150000.00' }] } } });
      mock.onPost('sanatorium/stays/5/payments').reply(409, { detail: { code: 'duplicate_payment' } });
      const onClose = jest.fn();
      const r = await open(onClose);
      await fireEvent.press(r.getByTestId('out-settle'));
      expect(await r.findByTestId('out-settle-failed')).toBeTruthy();
      expect(r.queryByTestId('out-settle')).toBeNull();
      expect(r.getByTestId('out-pay')).toBeTruthy();
      expect(r.getByTestId('out-debt')).toBeTruthy();
      expect(onClose).not.toHaveBeenCalled();
    });
    it('the plain list of departures asks about the debt first', async () => {
      mock.onGet('sanatorium/dashboard').reply(200, { roles: ['registrar'], today, arrivals: [], departures: [stay({ debt: undefined })], stats: {} });
      mock.onGet('sanatorium/stays/5').reply(200, stay());
      const r = await renderWithProviders(<StaysScreen />);
      await fireEvent.press(await r.findByText(new RegExp(i18n.t('sanatorium.departures'))));
      await fireEvent.press(await r.findByText(i18n.t('sanatorium.checkOut')));
      expect(await r.findByTestId('out-settle')).toBeTruthy();
      expect(mock.history.post).toHaveLength(0);
    });
    it('an early leave with a debt offers the same three ways', async () => {
      mock.onGet('sanatorium/stays/5/early-leave/preview').reply(200, { totals: { debt: '30000.00', refund: '0.00' }, members: [] });
      mock.onPost('sanatorium/stays/5/early-leave').reply(200, { id: 5 });
      const r = await renderWithProviders(<EarlyLeaveSheet stay={stay({ planned_to: day(4) })} onClose={jest.fn()} />);
      expect(await r.findByTestId('early-settle')).toBeTruthy();
      expect(r.getByTestId('early-pay')).toBeTruthy();
      expect(r.getByTestId('early-save')).toHaveTextContent('Qarz bilan chiqarish');
      await fireEvent.changeText(r.getByTestId('early-reason'), 'uyga ketdi');
      await fireEvent.press(r.getByTestId('early-settle'));
      await waitFor(() => expect(bodies('sanatorium/stays/5/early-leave')[0]).toMatchObject({ reason: 'uyga ketdi', settle_debt: true }));
    });
  });

  describe('choosing a room', () => {
    const rooms = [
      { id: 1, number: '101', room_type: 'Standart', capacity: 2, free_beds: 2, fits: true, ready: true, sex: null, sex_ok: true },
      { id: 2, number: '102', room_type: 'Standart', capacity: 2, free_beds: 1, fits: false, ready: true, sex: 'f', sex_ok: false },
      { id: 3, number: '201', room_type: 'Lyuks', capacity: 2, free_beds: 1, fits: true, ready: true, sex: 'm', sex_ok: true },
    ];
    const OPTIONS = { rooms, suggested_room_id: 1, doctors: [], suggested_doctor_id: null, suggested_exam_at: null, nurses: [], suggested_nurse_id: null, diets: [], default_diet_id: null, packages: [], exam_required: false, warnings: [] };
    it('the wizard: the sex comes from the name, the list and the offer follow the type, the refused room says why', async () => {
      mock.onGet('sanatorium/arrivals/options').reply(200, OPTIONS);
      mock.onGet('sanatorium/guests').reply(200, { items: [] });
      const r = await renderWithProviders(<WizardScreen />);
      await fireEvent.changeText(await r.findByTestId('person-name-0'), 'Karimov Ali Valiyevich');
      expect(r.getByTestId('person-gender-0')).toHaveTextContent(new RegExp(i18n.t('sanFlow.who.male')));
      await fireEvent.press(r.getByTestId('wizard-next'));
      await waitFor(() => expect(mock.history.get.some((x) => x.url === 'sanatorium/arrivals/options' && x.params?.sexes === 'm')).toBe(true));
      expect((await r.findByTestId('room-101')).props.accessibilityState).toMatchObject({ selected: true });
      await fireEvent.press(r.getByTestId('room-all'));
      expect(r.getByTestId('room-102')).toHaveTextContent(/Ayollar turadi.*boshqa jinsdagi mehmon turadi/);
      await fireEvent.press(r.getByTestId('room-type-Lyuks'));
      expect(r.queryByTestId('room-101')).toBeNull();
      expect(r.getByTestId('room-201').props.accessibilityState).toMatchObject({ selected: true });
      expect(r.getByTestId('room-201')).toHaveTextContent(/Erkaklar turadi/);
    });
    it('changing the room: the type is chosen, then its first room', async () => {
      mock.onGet('sanatorium/stays/5').reply(200, stay({ planned_to: day(5), room: { id: 9, number: '9' } as never }));
      mock.onGet('sanatorium/arrivals/options').reply(200, OPTIONS);
      mock.onPost('sanatorium/stays/5/move').reply(200, { stays: [], warnings: [] });
      const r = await renderWithProviders(<StayActionSheet action={{ kind: 'room', party: { stayId: 5, name: 'A', size: 1, stayIds: [5] } }} onClose={jest.fn()} />);
      expect((await r.findByTestId('room-102')).props.accessibilityState).toMatchObject({ disabled: true });
      await fireEvent.press(r.getByTestId('room-type-Lyuks'));
      await fireEvent.press(r.getByTestId('move-save'));
      await waitFor(() => expect(bodies('sanatorium/stays/5/move')).toEqual([{ room_id: 3 }]));
    });
    it('the picker of the classic forms has the filter too, but only with two types or more', async () => {
      const opts = [{ id: 1, title: 'A', type: 'Standart' }, { id: 2, title: 'B', type: 'Lyuks' }];
      const r = await renderWithProviders(<RoomPickerField label="Xona" value={null} options={opts} onChange={jest.fn()} testID="pick" />);
      await fireEvent.press(r.getByTestId('pick'));
      await fireEvent.press(await r.findByTestId('room-type-Lyuks'));
      expect(r.queryByTestId('room-opt-1')).toBeNull();
      expect(r.getByTestId('room-opt-2')).toBeTruthy();
      const one = await renderWithProviders(<RoomPickerField label="Xona" value={null} options={opts.slice(0, 1)} onChange={jest.fn()} testID="pick1" />);
      await fireEvent.press(one.getByTestId('pick1'));
      expect(await one.findByTestId('room-opt-1')).toBeTruthy();
      expect(one.queryByTestId('room-types')).toBeNull();
    });
    it('a new guest card: the sex follows the name', async () => {
      mock.onGet('sanatorium/families').reply(200, []);
      const r = await renderWithProviders(<GuestSheet guest="new" onClose={jest.fn()} onSaved={jest.fn()} />);
      await fireEvent.changeText(await r.findByTestId('guest-name'), 'Каримова Нилуфар');
      expect(r.getByTestId('guest-gender')).toHaveTextContent(new RegExp(i18n.t('sanatorium.gender.f')));
      await fireEvent.changeText(r.getByTestId('guest-name'), 'Каримов Али');
      expect(r.getByTestId('guest-gender')).toHaveTextContent(new RegExp(i18n.t('sanatorium.gender.m')));
    });
  });

  describe('the doctor and late guests', () => {
    const past = `${today}T00:00:01`;
    const appt = (id: number, name: string, over: Record<string, unknown> = {}) => ({
      id, stay_id: id, guest_id: id, guest: { id, full_name: name }, scheduled_at: past, has_time: false, queue_ahead: id, in_house: true, duration_min: 20, status: 'scheduled', specialty: 'Terapevt', doctor: null,
      nurse_notified_at: null, finished_at: null, called_at: null, late_from: null, started_at: null, expected_at: null, ...over,
    });
    const desk = (rows: unknown[]) => {
      mock.onGet('sanatorium/appointments').reply(200, rows);
      mock.onGet('sanatorium/my-guests').reply(200, []);
    };
    beforeEach(() => roles(['doctor']));

    it('opening a visit tells the server, and who was moved is told to the doctor', async () => {
      desk([appt(1, 'Birinchi B')]);
      mock.onPost('sanatorium/appointments/1/start').reply(200, { ...appt(1, 'Birinchi B'), moved: [{ id: 2, name: 'Aliyev V', has_time: true, scheduled_at: `${today}T10:00:00`, late_from: past }] });
      const r = await renderWithProviders(<DoctorScreen />);
      await fireEvent.press(await r.findByTestId('appt-start-1'));
      expect(mockPush).toHaveBeenCalledWith({ pathname: '/sanatorium-appointment', params: { id: '1', guestId: '1' } });
      await waitFor(() => expect(mockToast.info).toHaveBeenCalledWith('Aliyev V vaqtida kelmadi: 10:00 ga o‘tkazildi', 6000));
    });
    it('an older server has no such step: the visit opens just the same and nothing is said', async () => {
      desk([appt(1, 'Birinchi B')]);
      mock.onPost('sanatorium/appointments/1/start').reply(404, { detail: 'Not Found' });
      const r = await renderWithProviders(<DoctorScreen />);
      await fireEvent.press(await r.findByTestId('appt-start-1'));
      expect(mockPush).toHaveBeenCalled();
      await waitFor(() => expect(mock.history.post).toHaveLength(1));
      await act(async () => { await Promise.resolve(); });
      await fireEvent.press(r.getByTestId('appt-start-1'));
      expect(mock.history.post).toHaveLength(1);
      expect(mockToast.error).not.toHaveBeenCalled();
    });
    it('a call asks about those who were not seen; «Kelmadi» moves them back', async () => {
      desk([appt(1, 'Birinchi B'), appt(2, 'Aliyev V', { called_at: past })]);
      mock.onPost('sanatorium/appointments/1/call').reply(200, { ...appt(1, 'Birinchi B'), guest_reached: true, absent: [{ id: 2, name: 'Aliyev V', has_time: false, scheduled_at: past, late_from: null }] });
      mock.onPost('sanatorium/appointments/2/postpone').reply(200, appt(2, 'Aliyev V', { late_from: past }));
      const r = await renderWithProviders(<DoctorScreen />);
      await fireEvent.press(await r.findByTestId('doctor-call-next'));
      await waitFor(() => expect(mockToast.info).toHaveBeenCalledWith('Aliyev V vaqtida kelmadi: navbat oxiriga o‘tkazildi', 6000));
      expect(mockAsk).toHaveBeenCalledWith(expect.objectContaining({ title: 'Aliyev V keldimi?', cancelLabel: 'Keldi' }));
    });
    it('badges of the line, for the doctor and the nurse', async () => {
      desk([appt(1, 'Birinchi B', { expected_at: `${today}T09:25:00`, late_from: `${today}T09:00:00` })]);
      const r = await renderWithProviders(<DoctorScreen />);
      expect(await r.findByTestId('appt-about-1')).toHaveTextContent('taxminan 09:25');
      expect(r.getByTestId('appt-late-1')).toHaveTextContent('09:00 da kelmagan');
      roles(['nurse']);
      const n = await renderWithProviders(<NurseScreen />);
      expect(await n.findByTestId('appt-about-1')).toBeTruthy();
    });
    it('the end of the day: everybody is ticked, one is let off, the rest are marked', async () => {
      desk([appt(1, 'Birinchi B'), appt(2, 'Ikkinchi I')]);
      mock.onPost('sanatorium/appointments/missed').reply(200, { missed: [2] });
      const r = await renderWithProviders(<DoctorScreen />);
      expect(await r.findByTestId('doctor-mark-missed')).toHaveTextContent('Kelmaganlarni belgilash (2)');
      await fireEvent.press(r.getByTestId('doctor-mark-missed'));
      await fireEvent.press(await r.findByTestId('missed-check-1'));
      await fireEvent.press(r.getByTestId('missed-ok'));
      await waitFor(() => expect(bodies('sanatorium/appointments/missed')).toEqual([{ ids: [2] }]));
    });
    it('a missed guest who came after all goes back to the line', async () => {
      desk([appt(3, 'Kech K', { status: 'missed' })]);
      mock.onPost('sanatorium/appointments/3/restore').reply(200, appt(3, 'Kech K'));
      const r = await renderWithProviders(<DoctorScreen />);
      await fireEvent.press(await r.findByTestId('desk-seg-seen'));
      expect(await r.findByTestId('appt-missed-3')).toBeTruthy();
      await fireEvent.press(r.getByTestId('appt-start-3'));
      await waitFor(() => expect(bodies('sanatorium/appointments/3/restore')).toHaveLength(1));
    });
    it('an older server (no `late_from` in the rows) and a view-only account: none of the new buttons', async () => {
      const { late_from: _l, started_at: _s, expected_at: _e, ...old } = appt(1, 'Birinchi B');
      desk([old]);
      const r = await renderWithProviders(<DoctorScreen />);
      await r.findByTestId('appt-1');
      expect(r.queryByTestId('doctor-mark-missed')).toBeNull();
      await r.unmount();
      mock.resetHandlers();
      mock.onGet('sanatorium/me').reply(200, { features: {} });
      roles(['doctor'], { sanatorium_read_only: true });
      desk([appt(1, 'Birinchi B'), appt(3, 'Kech K', { status: 'missed' })]);
      const v = await renderWithProviders(<DoctorScreen />);
      await v.findByTestId('appt-1');
      expect(v.queryByTestId('doctor-mark-missed')).toBeNull();
      expect(v.queryByTestId('appt-postpone-1')).toBeNull();
      await fireEvent.press(v.getByTestId('desk-seg-seen'));
      expect(await v.findByTestId('appt-3')).toBeTruthy();
      expect(v.queryByText('Keldi, navbatga qaytarish')).toBeNull();
    });
  });

  describe('the screen in the corridor', () => {
    const URL = 'sanatorium/queue-board';
    const board = { key: 'k_1', names: 'short', eta: true, doctors: [{ id: 3, full_name: 'Dr T', cabinet: '12', specialty: 'Terapevt' }] };
    it('a link for the chosen doctors, the names, and switching off after a question', async () => {
      mock.onGet(URL).reply(200, board);
      mock.onPut(URL).reply(200, { ...board, names: 'full' });
      mock.onDelete(`${URL}/key`).reply(200, { ...board, key: null });
      const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
      const r = await renderWithProviders(<QueueBoardCard />);
      await fireEvent.press(await r.findByTestId('board-doctor-3'));
      expect(r.getByTestId('board-url')).toHaveTextContent(/\/sihatgoh-navbat\?key=k_1&doctors=3$/);
      await fireEvent.press(r.getByTestId('board-open'));
      expect(open).toHaveBeenCalledWith(expect.stringContaining('doctors=3'));
      await fireEvent.press(r.getByText('To‘liq ism'));
      await waitFor(() => expect(mock.history.put.map((x) => JSON.parse(x.data as string))).toEqual([{ names: 'full' }]));
      await fireEvent.press(r.getByTestId('board-off'));
      expect(await r.findByTestId('board-make')).toBeTruthy();
      expect(mockAsk).toHaveBeenCalledWith(expect.objectContaining({ title: 'Navbat ekrani o‘chirilsinmi?' }));
      open.mockRestore();
    });
    it('hidden on an older server and when the section is off; a view-only account changes nothing', async () => {
      mock.onGet(URL).reply(404, { detail: 'Not Found' });
      const r = await renderWithProviders(<QueueBoardCard />);
      await waitFor(() => expect(mock.history.get.some((x) => x.url === URL)).toBe(true));
      await act(async () => { await Promise.resolve(); });
      expect(r.queryByTestId('queue-board')).toBeNull();
      await r.unmount();
      mock.resetHandlers();
      mock.onGet(URL).reply(200, board);
      mock.onGet('sanatorium/me').reply(200, { features: { queue_board: false } });
      const off = await renderWithProviders(<QueueBoardCard />);
      await waitFor(() => expect(off.queryByTestId('queue-board')).toBeNull());
      await off.unmount();
      mock.onGet('sanatorium/me').reply(200, { features: {} });
      roles(['registrar'], { sanatorium_read_only: true });
      const v = await renderWithProviders(<QueueBoardCard />);
      expect(await v.findByTestId('board-url')).toBeTruthy();
      expect(v.queryByTestId('board-off')).toBeNull();
      expect(v.queryByTestId('board-replace')).toBeNull();
      expect(v.queryByTestId('board-names')).toBeNull();
    });
  });
});
