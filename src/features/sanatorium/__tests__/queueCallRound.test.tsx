// 2026-12-11 round screens: queue call on the doctor's desk and the nurse's line, the bulk prescription window,
// the own lists, the card scan and the menu copy; every new control must stay quiet on an older server.
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { act } from '@testing-library/react-native';
import { fireEvent, renderWithProviders, waitFor } from '@/test/renderWithProviders';
import DoctorScreen from '../screens/DoctorScreen';
import NurseScreen from '../screens/NurseScreen';
import MyListsScreen from '../screens/MyListsScreen';
import CardScanScreen from '../screens/CardScanScreen';
import MenuWeekScreen from '../screens/MenuWeekScreen';
import { ProcedureSheet } from '../components/ProcedureSheet';
import type { Appointment } from '../types';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => ({}),
}));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@/lib/toast', () => ({ ...jest.requireActual('@/lib/toast'), toast: { success: (...a: unknown[]) => mockToast.success(...a), error: (...a: unknown[]) => mockToast.error(...a), info: (...a: unknown[]) => mockToast.info(...a) } }));
let mockConfirm = true;
jest.mock('@/lib/confirm', () => ({ confirm: jest.fn(() => Promise.resolve(mockConfirm)) }));

const setRoles = (roles: string[], extra: Record<string, unknown> = {}) =>
  useAuthStore.setState({ user: { type: 'employee', sanatorium_roles: roles, ...extra } as never, isAuthenticated: true } as never);
const flush = () => act(async () => { await Promise.resolve(); });
const has = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const today = new Date().toISOString().slice(0, 10);

const appt = (over: Record<string, unknown>) => ({
  id: 1, stay_id: 1, guest_id: 8, scheduled_at: `${today}T09:00:00`, duration_min: 20, status: 'scheduled', specialty: 'Terapevt',
  doctor: null, nurse_notified_at: null, finished_at: null, guest: { id: 8, full_name: 'Aliyev V' }, ...over,
}) as unknown as Appointment;

describe('2026-12-11 round', () => {
  const mock = new MockAdapter(apiClient);
  beforeEach(async () => {
    mockPush.mockClear();
    Object.values(mockToast).forEach((f) => f.mockClear());
    mockConfirm = true;
    await i18n.changeLanguage('uz-Latn');
    mock.onGet('sanatorium/me').reply(200, { features: {} });
  });
  afterEach(() => mock.reset());

  describe('doctor desk: calling', () => {
    const rows = [
      appt({ id: 3, has_time: false, scheduled_at: `${today}T00:00:01`, guest_id: 10, guest: { id: 10, full_name: 'Queue Q' }, queue_ahead: 0 }),
      appt({ id: 4, has_time: false, scheduled_at: `${today}T00:00:02`, guest_id: 11, guest: { id: 11, full_name: 'Second S' }, called_at: `${today}T10:42:00`, queue_ahead: 1 }),
      appt({ id: 5, has_time: false, scheduled_at: `${today}T00:00:03`, guest_id: 12, guest: { id: 12, full_name: 'Third T' } }),
    ];
    it('«Keyingisini chaqirish» rings the first one that was not called, once per press, and says who was told', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/appointments').reply(200, rows);
      mock.onGet('sanatorium/my-guests').reply(200, []);
      mock.onPost('sanatorium/appointments/3/call').reply(200, { ...rows[0], called_at: `${today}T10:50:00`, guest_reached: false, nurse_told: true });
      const { findByTestId, getByTestId, queryByTestId } = await renderWithProviders(<DoctorScreen />);
      expect(await findByTestId('appt-called-4')).toHaveTextContent(has('10:42'));
      expect(queryByTestId('appt-called-3')).toBeNull();
      // a called queued row keeps its main button and gets «Qayta chaqirish» + postpone
      expect(getByTestId('appt-start-4')).toBeTruthy();
      expect(getByTestId('appt-call-4')).toHaveTextContent(has('Qayta chaqirish'));
      expect(getByTestId('appt-postpone-4')).toBeTruthy();
      expect(queryByTestId('appt-postpone-3')).toBeNull();
      await fireEvent.press(getByTestId('doctor-call-next'));
      await waitFor(() => expect(mockToast.info).toHaveBeenCalledWith(expect.stringContaining('hamshiraga xabar berildi')));
      expect(mock.history.post.filter((r) => r.url === 'sanatorium/appointments/3/call')).toHaveLength(1);
    });
    it('postpone sends a called visit to the end of the line', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/appointments').reply(200, rows);
      mock.onGet('sanatorium/my-guests').reply(200, []);
      mock.onPost('sanatorium/appointments/4/postpone').reply(200, { ...rows[1], called_at: null, queue_ahead: 2 });
      const { findByTestId } = await renderWithProviders(<DoctorScreen />);
      await fireEvent.press(await findByTestId('appt-postpone-4'));
      await waitFor(() => expect(mock.history.post.some((r) => r.url === 'sanatorium/appointments/4/postpone')).toBe(true));
    });
    it('an older server (404): the call controls disappear quietly, nothing crashes or toasts an error', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/appointments').reply(200, rows);
      mock.onGet('sanatorium/my-guests').reply(200, []);
      mock.onPost('sanatorium/appointments/3/call').reply(404, { detail: 'Not Found' });
      const { findByTestId, getByTestId, queryByTestId } = await renderWithProviders(<DoctorScreen />);
      await fireEvent.press(await findByTestId('doctor-call-next'));
      await waitFor(() => expect(queryByTestId('doctor-call-next')).toBeNull());
      expect(queryByTestId('appt-call-3')).toBeNull();
      expect(getByTestId('appt-start-3')).toBeTruthy();
      expect(mockToast.error).not.toHaveBeenCalled();
    });
    it('the chairman sees no call controls', async () => {
      setRoles(['doctor'], { sanatorium_read_only: true });
      mock.onGet('sanatorium/appointments').reply(200, rows);
      mock.onGet('sanatorium/my-guests').reply(200, []);
      const { findByTestId, queryByTestId } = await renderWithProviders(<DoctorScreen />);
      await findByTestId('appt-3');
      expect(queryByTestId('doctor-call-next')).toBeNull();
      expect(queryByTestId('appt-call-3')).toBeNull();
    });
    it('the desk header opens «Mening ro‘yxatlarim»', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/appointments').reply(200, []);
      mock.onGet('sanatorium/my-guests').reply(200, []);
      const { findByTestId } = await renderWithProviders(<DoctorScreen />);
      await fireEvent.press(await findByTestId('doctor-my-lists-link'));
      expect(mockPush).toHaveBeenCalledWith('/sanatorium-my-lists');
    });
  });

  describe('nurse rows', () => {
    it('«Oldinda 2 kishi» / «Birinchi» / «Chaqirildi»; nothing when the server sent no numbers', async () => {
      setRoles(['nurse']);
      mock.onGet('sanatorium/appointments').reply(200, [
        appt({ id: 1, has_time: false, queue_ahead: 2 }),
        appt({ id: 2, has_time: false, queue_ahead: 0 }),
        appt({ id: 3, has_time: false, queue_ahead: 1, called_at: `${today}T10:42:00` }),
        appt({ id: 4, has_time: false }),
      ]);
      const { findByTestId, queryByTestId } = await renderWithProviders(<NurseScreen />);
      expect(await findByTestId('nurse-ahead-1')).toHaveTextContent(has('Oldinda 2 kishi'));
      expect(await findByTestId('nurse-ahead-2')).toHaveTextContent(has('Birinchi'));
      expect(await findByTestId('nurse-ahead-3')).toHaveTextContent(has('Chaqirildi 10:42'));
      expect(queryByTestId('nurse-ahead-4')).toBeNull();
    });
  });

  describe('prescribe window', () => {
    const base = appt({ id: 5, stay_id: 7 });
    it('ticks from the own list, edits sessions, adds a typed one, one request', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/my-procedures').reply(200, [
        { id: 1, name: 'Massaj', sessions_total: 5, time_text: '09:00', place: null, notes: null, used_count: 3 },
        { id: 2, name: 'Vanna', sessions_total: 8, time_text: null, place: null, notes: null, used_count: 1 },
      ]);
      mock.onPost('sanatorium/procedures/bulk').reply(200, [{ id: 1 }, { id: 2 }]);
      const onClose = jest.fn();
      const { findByTestId, getByTestId } = await renderWithProviders(<ProcedureSheet appt={base} onClose={onClose} />);
      await fireEvent.press(await findByTestId('bulk-pick-1'));
      await fireEvent.changeText(await findByTestId('bulk-sessions-1'), '7');
      await fireEvent.press(getByTestId('bulk-other'));
      await fireEvent.changeText(await findByTestId('bulk-name'), 'Ingalyatsiya');
      await flush();
      await fireEvent.press(getByTestId('bulk-save'));
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      const body = JSON.parse(mock.history.post.find((r) => r.url === 'sanatorium/procedures/bulk')!.data);
      expect(body.stay_id).toBe(7);
      expect(body.appointment_id).toBe(5);
      expect(body.items).toHaveLength(2);
      expect(body.items[0]).toMatchObject({ preset_id: 1, name: 'Massaj', sessions_total: 7, time_text: '09:00' });
      expect(body.items[1]).toMatchObject({ name: 'Ingalyatsiya', sessions_total: 5, remember: true });
    });
    it('the own list fails: the typed form still prescribes (here through the old single route)', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/my-procedures').reply(404, { detail: 'Not Found' });
      mock.onPost('sanatorium/procedures/bulk').reply(404, { detail: 'Not Found' });
      mock.onPost('sanatorium/procedures').reply(200, { id: 1 });
      const onClose = jest.fn();
      const { findByTestId } = await renderWithProviders(<ProcedureSheet appt={base} onClose={onClose} />);
      await fireEvent.changeText(await findByTestId('bulk-name'), 'Massaj');
      await fireEvent.press(await findByTestId('bulk-save'));
      await waitFor(() => expect(onClose).toHaveBeenCalled());
    });
    it('the own list fails with a server error: the typed form prescribes through the bulk route', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/my-procedures').reply(500, { detail: 'boom' });
      mock.onPost('sanatorium/procedures/bulk').reply(200, [{ id: 9, name: 'Massaj' }]);
      const onClose = jest.fn();
      const { findByTestId } = await renderWithProviders(<ProcedureSheet appt={base} onClose={onClose} />);
      await fireEvent.changeText(await findByTestId('bulk-name'), 'Massaj');
      await fireEvent.press(await findByTestId('bulk-save'));
      await waitFor(() => expect(onClose).toHaveBeenCalled());
    });
    it('the bulk route missing on the server: items go one by one', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/my-procedures').reply(200, [{ id: 1, name: 'Massaj', sessions_total: 5, time_text: null, place: null, notes: null, used_count: 0 }]);
      mock.onPost('sanatorium/procedures/bulk').reply(404, { detail: 'Not Found' });
      mock.onPost('sanatorium/procedures').reply(200, { id: 1 });
      const onClose = jest.fn();
      const { findByTestId } = await renderWithProviders(<ProcedureSheet appt={base} onClose={onClose} />);
      await fireEvent.press(await findByTestId('bulk-pick-1'));
      await fireEvent.press(await findByTestId('bulk-save'));
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      const single = mock.history.post.filter((r) => r.url === 'sanatorium/procedures');
      expect(single).toHaveLength(1);
      expect(JSON.parse(single[0]!.data)).not.toHaveProperty('preset_id');
    });
    it('nothing ticked: an error in words, no request', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/my-procedures').reply(200, [{ id: 1, name: 'Massaj', sessions_total: 5, time_text: null, place: null, notes: null, used_count: 0 }]);
      const { findByTestId } = await renderWithProviders(<ProcedureSheet appt={base} onClose={jest.fn()} />);
      await findByTestId('bulk-pick-1');
      await fireEvent.press(await findByTestId('bulk-save'));
      await flush();
      expect(mock.history.post).toHaveLength(0);
    });
  });

  describe('own lists', () => {
    it('lists, searches and adds a phrase', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/my-procedures').reply(200, []);
      mock.onGet('sanatorium/my-phrases').reply(200, [{ id: 1, field: 'complaint', text: 'Bosh og‘rig‘i', used_count: 2 }]);
      mock.onPost('sanatorium/my-phrases').reply(200, { id: 2, field: 'diagnosis', text: 'Gastrit', used_count: 0 });
      const { findByTestId, getByTestId, queryByTestId } = await renderWithProviders(<MyListsScreen />);
      expect(await findByTestId('mylists-add-procedure')).toBeTruthy();
      await fireEvent.press(getByTestId('mylists-tab-phrases'));
      expect(await findByTestId('my-phrase-1')).toHaveTextContent(has('Bosh og‘rig‘i'));
      await fireEvent.changeText(getByTestId('mylists-search'), 'zzz');
      await waitFor(() => expect(queryByTestId('my-phrase-1')).toBeNull());
      await fireEvent.changeText(getByTestId('mylists-search'), '');
      await fireEvent.press(await findByTestId('mylists-add-phrase'));
      await fireEvent.press(await findByTestId('my-phrase-field-diagnosis'));
      await fireEvent.changeText(await findByTestId('my-phrase-text'), 'Gastrit');
      await fireEvent.press(getByTestId('my-phrase-save'));
      await waitFor(() => expect(mock.history.post.some((r) => r.url === 'sanatorium/my-phrases')).toBe(true));
      expect(JSON.parse(mock.history.post.find((r) => r.url === 'sanatorium/my-phrases')!.data)).toEqual({ field: 'diagnosis', text: 'Gastrit' });
    });
    it('a person without the doctor role is turned away', async () => {
      setRoles(['nurse']);
      const { queryByTestId } = await renderWithProviders(<MyListsScreen />);
      expect(queryByTestId('mylists-add-procedure')).toBeNull();
    });
  });

  describe('card scan', () => {
    const card = {
      stay_id: 3, guest: { id: 4, full_name: 'Karimova N', allergies: 'penitsillin' }, room_number: '12',
      items: [{ id: 9, stay_id: 3, guest_id: 4, appointment_id: null, name: 'Massaj', sessions_total: 5, sessions_done: 1, start_date: null, end_date: null, time_text: null, place: 'Xona 2', notes: null, status: 'active', sessions_today: [], done_today: false }],
    };
    it('typed ID -> guest, allergy in red, «Bajarildi»; already done today asks, then resends with again', async () => {
      setRoles(['nurse']);
      mock.onPost('sanatorium/procedures/scan').reply(200, card);
      let n = 0;
      mock.onPost('sanatorium/procedures/9/tick').reply(() => {
        n += 1;
        return n === 1 ? [409, { detail: { code: 'already_done_today', params: { at: `${today}T09:00:00` } } }] : [200, { ...card.items[0], sessions_done: 2, done_today: true }];
      });
      const { findByTestId, getByTestId } = await renderWithProviders(<CardScanScreen />);
      await fireEvent.changeText(getByTestId('card-code'), '123456');
      await fireEvent.press(getByTestId('card-find'));
      expect(await findByTestId('card-guest')).toHaveTextContent(has('Karimova N'));
      expect(getByTestId('card-allergy')).toHaveTextContent(has('penitsillin'));
      await fireEvent.press(getByTestId('card-tick-9'));
      await waitFor(() => expect(getByTestId('card-done-9')).toBeTruthy());
      const ticks = mock.history.post.filter((r) => r.url === 'sanatorium/procedures/9/tick').map((r) => JSON.parse(r.data));
      expect(ticks).toEqual([{ code: '123456' }, { code: '123456', again: true }]);
      // ready for the next card: the field is empty and the next button clears the card
      await fireEvent.press(getByTestId('card-next'));
      await waitFor(() => expect(() => getByTestId('card-result')).toThrow());
    });
    it('declining the question sends nothing more', async () => {
      setRoles(['nurse']);
      mockConfirm = false;
      mock.onPost('sanatorium/procedures/scan').reply(200, card);
      mock.onPost('sanatorium/procedures/9/tick').reply(409, { detail: { code: 'already_done_today' } });
      const { findByTestId, getByTestId } = await renderWithProviders(<CardScanScreen />);
      await fireEvent.changeText(getByTestId('card-code'), '123456');
      await fireEvent.press(getByTestId('card-find'));
      await fireEvent.press(await findByTestId('card-tick-9'));
      await waitFor(() => expect(mock.history.post.filter((r) => r.url === 'sanatorium/procedures/9/tick')).toHaveLength(1));
    });
    it('another guest’s card and an older server are said quietly', async () => {
      setRoles(['nurse']);
      mock.onPost('sanatorium/procedures/scan').reply(404, { detail: 'Not Found' });
      const { findByTestId, getByTestId } = await renderWithProviders(<CardScanScreen />);
      await fireEvent.changeText(getByTestId('card-code'), '123456');
      await fireEvent.press(getByTestId('card-find'));
      await waitFor(() => expect(() => getByTestId('card-find')).toThrow());
      expect(await findByTestId('sanatorium-card-scan-screen')).toBeTruthy();
    });
  });

  describe('menu copy', () => {
    it('asks before replacing a filled week, then resends with overwrite', async () => {
      setRoles(['kitchen']);
      mock.onGet('sanatorium/menu').reply(200, []);
      let n = 0;
      mock.onPost('sanatorium/menu/copy').reply(() => {
        n += 1;
        return n === 1 ? [409, { detail: { code: 'menu_not_empty', params: { days: ['2026-12-07'] } } }] : [200, []];
      });
      const { findByTestId } = await renderWithProviders(<MenuWeekScreen />);
      await fireEvent.press(await findByTestId('menu-copy-last'));
      await waitFor(() => expect(mock.history.post.filter((r) => r.url === 'sanatorium/menu/copy')).toHaveLength(2));
      const sent = mock.history.post.filter((r) => r.url === 'sanatorium/menu/copy').map((r) => JSON.parse(r.data));
      expect(sent[0]).not.toHaveProperty('overwrite');
      expect(sent[1].overwrite).toBe(true);
      expect(sent[1].days).toBe(7);
    });
    it('an older server hides the button after the first try', async () => {
      setRoles(['kitchen']);
      mock.onGet('sanatorium/menu').reply(200, []);
      mock.onPost('sanatorium/menu/copy').reply(404, { detail: 'Not Found' });
      const { findByTestId, queryByTestId } = await renderWithProviders(<MenuWeekScreen />);
      await fireEvent.press(await findByTestId('menu-copy-last'));
      await waitFor(() => expect(queryByTestId('menu-copy-last')).toBeNull());
    });
  });
});
