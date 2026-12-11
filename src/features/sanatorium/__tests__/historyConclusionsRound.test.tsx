// 2026-12-11 part 2: the reception prescribes (with a place in the schedule), the guest history block, the anamnesis
// editor and the conclusions screen where only the management role writes.
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { fireEvent, renderWithProviders, waitFor } from '@/test/renderWithProviders';
import ConclusionsScreen from '../screens/ConclusionsScreen';
import { ReceptionPrescribeSheet } from '../components/ProcedureSheet';
import { GuestHistoryBlock } from '../components/HistoryParts';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => ({}),
}));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@/lib/toast', () => ({ ...jest.requireActual('@/lib/toast'), toast: { success: (...a: unknown[]) => mockToast.success(...a), error: (...a: unknown[]) => mockToast.error(...a), info: (...a: unknown[]) => mockToast.info(...a) } }));

const setRoles = (roles: string[], extra: Record<string, unknown> = {}) =>
  useAuthStore.setState({ user: { type: 'employee', sanatorium_roles: roles, ...extra } as never, isAuthenticated: true } as never);

describe('2026-12-11 part 2', () => {
  const mock = new MockAdapter(apiClient);
  beforeEach(async () => {
    Object.values(mockToast).forEach((f) => f.mockClear());
    await i18n.changeLanguage('uz-Latn');
    mock.onGet('sanatorium/me').reply(200, { features: {} });
  });
  afterEach(() => mock.reset());

  describe('reception prescribes', () => {
    const names = [
      { id: 1, name: 'Massaj', sessions_total: 5, time_text: null, place: null, notes: null },
      { id: 2, name: 'Vanna', sessions_total: 8, time_text: null, place: null, notes: null },
    ];
    it('sends neither preset_id nor remember; with no cabinet chosen nothing is scheduled', async () => {
      setRoles(['registrar']);
      mock.onGet('sanatorium/procedure-names').reply(200, names);
      mock.onGet('sanatorium/procedure-rooms').reply(200, [{ id: 4, name: 'Massaj xonasi', label: '6-bino, Massaj' }]);
      mock.onPost('sanatorium/procedures/bulk').reply(200, [{ id: 71, name: 'Massaj' }, { id: 72, name: 'Vanna' }]);
      const onClose = jest.fn();
      const { findByTestId, getByTestId } = await renderWithProviders(<ReceptionPrescribeSheet stayId={9} guestName="Mobil A" visible onClose={onClose} />);
      await fireEvent.press(await findByTestId('bulk-pick-1'));
      await fireEvent.press(getByTestId('bulk-pick-2'));
      await findByTestId('bulk-wish-1-room');
      await fireEvent.press(getByTestId('bulk-save'));
      await waitFor(() => expect(mock.history.post.some((r) => r.url === 'sanatorium/procedures/bulk')).toBe(true));
      const body = JSON.parse(mock.history.post.find((r) => r.url === 'sanatorium/procedures/bulk')!.data);
      expect(body.stay_id).toBe(9);
      expect(body).not.toHaveProperty('appointment_id');
      for (const it of body.items) {
        expect(it).not.toHaveProperty('preset_id');
        expect(it).not.toHaveProperty('remember');
      }
      // nothing placed (no cabinet picked): the sheet closes with the plain success
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(mock.history.post.some((r) => /schedule$/.test(r.url ?? ''))).toBe(false);
    });
    it('a cabinet chosen for a row leaves its time_text and place out of the bulk item', async () => {
      setRoles(['registrar']);
      mock.onGet('sanatorium/procedure-names').reply(200, [{ id: 1, name: 'Massaj', sessions_total: 5, time_text: '10:00', place: '3-kabinet', notes: null }]);
      mock.onGet('sanatorium/procedure-rooms').reply(200, [{ id: 4, name: 'Massaj xonasi', label: '6-bino, Massaj' }]);
      mock.onPost('sanatorium/procedures/bulk').reply(200, [{ id: 71, name: 'Massaj' }]);
      mock.onPost('sanatorium/procedures/71/schedule').reply(200, { scheduled: [{}], unscheduled: 0 });
      const { findByTestId, getByTestId, findByText } = await renderWithProviders(<ReceptionPrescribeSheet stayId={9} visible onClose={jest.fn()} />);
      await fireEvent.press(await findByTestId('bulk-pick-1'));
      await fireEvent.press(await findByTestId('bulk-wish-1-room'));
      await fireEvent.press(await findByText('6-bino, Massaj'));
      await fireEvent.press(getByTestId('bulk-save'));
      await waitFor(() => expect(mock.history.post.some((r) => r.url === 'sanatorium/procedures/bulk')).toBe(true));
      const item = JSON.parse(mock.history.post.find((r) => r.url === 'sanatorium/procedures/bulk')!.data).items[0];
      expect(item).not.toHaveProperty('time_text');
      expect(item).not.toHaveProperty('place');
    });
    it('a failed schedule call keeps the treatment and says which one has no place', async () => {
      setRoles(['registrar']);
      mock.onGet('sanatorium/procedure-names').reply(200, names);
      mock.onGet('sanatorium/procedure-rooms').reply(200, [{ id: 4, name: 'Massaj xonasi', label: '6-bino, Massaj' }]);
      mock.onPost('sanatorium/procedures/bulk').reply(200, [{ id: 71, name: 'Massaj' }]);
      mock.onPost('sanatorium/procedures/71/schedule').reply(409, { detail: { code: 'no_free_slot' } });
      const onClose = jest.fn();
      const { findByTestId, getByTestId, findByText } = await renderWithProviders(<ReceptionPrescribeSheet stayId={9} visible onClose={onClose} />);
      await fireEvent.press(await findByTestId('bulk-pick-1'));
      await fireEvent.press(await findByTestId('bulk-wish-1-room'));
      await fireEvent.press(await findByText('6-bino, Massaj'));
      await fireEvent.changeText(await findByTestId('bulk-wish-1-time'), '9:30');
      await fireEvent.press(getByTestId('bulk-save'));
      expect(await findByTestId('bulk-unplaced')).toHaveTextContent(/Massaj/);
      const sched = JSON.parse(mock.history.post.find((r) => r.url === 'sanatorium/procedures/71/schedule')!.data);
      expect(sched).toMatchObject({ room_id: 4, preferred_time: '09:30', sessions: null, per_day: 1 });
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe('guest history block', () => {
    const hist = {
      guest_id: 8, full_name: 'Aliyev V', conditions: 'gipertoniya', allergies: null,
      stays: [
        { stay_id: 2, from: '2026-12-01', to: '2026-12-11', status: 'checked_in', guest_type: 'treatment', complaint: 'beli og‘riydi', doctor: 'Dr A',
          visits: [{ id: 1, specialty: 'Terapevt', doctor: 'Dr A', scheduled_at: '2026-12-02T09:00:00', status: 'scheduled' }, { id: 5, specialty: 'Nevrolog', doctor: 'Dr N', scheduled_at: '2026-12-03T09:00:00', status: 'done', diagnosis: 'osteoxondroz' }],
          procedures: [], conclusion: null },
        { stay_id: 1, from: '2025-05-01', to: '2025-05-10', status: 'checked_out', guest_type: 'rest', complaint: null, doctor: null, visits: [], procedures: [], conclusion: null },
      ],
    };
    it('shows the complaint, earlier illnesses, other doctors; the edit sends only what changed', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/guests/8/medical-history').reply(200, hist);
      mock.onPatch('sanatorium/stays/2/anamnesis').reply(200, {});
      const onAll = jest.fn();
      const { findByTestId, getByTestId } = await renderWithProviders(<GuestHistoryBlock guestId={8} stayId={2} visitId={1} canEdit onAll={onAll} />);
      expect(await findByTestId('hist-block-complaint')).toHaveTextContent(/beli og‘riydi/);
      expect(getByTestId('hist-block-conditions')).toHaveTextContent(/gipertoniya/);
      expect(getByTestId('hist-block-others')).toHaveTextContent(/osteoxondroz/);
      await fireEvent.press(getByTestId('hist-all'));
      expect(onAll).toHaveBeenCalled();
      await fireEvent.press(getByTestId('hist-edit'));
      await fireEvent.changeText(await findByTestId('anamnesis-conditions'), 'gipertoniya, diabet');
      await fireEvent.press(getByTestId('anamnesis-save'));
      await waitFor(() => expect(mock.history.patch).toHaveLength(1));
      expect(JSON.parse(mock.history.patch[0]!.data)).toEqual({ conditions: 'gipertoniya, diabet' });
    });
    it('a failed load (500) is shown with a retry, not hidden', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/guests/8/medical-history').reply(500, { detail: 'boom' });
      const { findByTestId, queryByTestId } = await renderWithProviders(<GuestHistoryBlock guestId={8} stayId={2} visitId={1} canEdit onAll={jest.fn()} />);
      expect(await findByTestId('hist-block-error')).toBeTruthy();
      expect(queryByTestId('hist-block')).toBeNull();
    });
    it('a person who may not read the history (404) sees no block', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/guests/8/medical-history').reply(404, { detail: 'Not Found' });
      const { queryByTestId } = await renderWithProviders(<GuestHistoryBlock guestId={8} stayId={2} visitId={1} canEdit onAll={jest.fn()} />);
      await waitFor(() => expect(mock.history.get.some((r) => r.url === 'sanatorium/guests/8/medical-history')).toBe(true));
      expect(queryByTestId('hist-block')).toBeNull();
    });
  });

  describe('conclusions', () => {
    const row = (over: Record<string, unknown> = {}) => ({
      stay_id: 3, guest_id: 8, full_name: 'Aliyev V', from: '2026-12-01', to: '2026-12-11', status: 'checked_in', guest_type: 'treatment', room_number: '101',
      doctor: 'Dr A', complaint: 'bel', conditions: null, visits: [], procedures: [], rating: null, early_leave_reason: null, conclusion: null, ...over,
    });
    const list = (items: unknown[]) => ({ items, total: items.length, page: 1, size: 20 });
    it('the management writes (result + text), the request is a PUT with both', async () => {
      setRoles(['manager', 'registrar'], { sanatorium_read_only: true });
      mock.onGet('sanatorium/conclusions').reply(200, list([row()]));
      mock.onPut('sanatorium/stays/3/conclusion').reply(200, {});
      const { findByTestId, getByTestId } = await renderWithProviders(<ConclusionsScreen />);
      await fireEvent.press(await findByTestId('conc-write-3'));
      await fireEvent.press(await findByTestId('conc-result-better'));
      await fireEvent.changeText(getByTestId('conc-text'), 'Yaxshi natija');
      await fireEvent.press(getByTestId('conc-save'));
      await waitFor(() => expect(mock.history.put).toHaveLength(1));
      expect(JSON.parse(mock.history.put[0]!.data)).toEqual({ result: 'better', text: 'Yaxshi natija', seen_at: null });
      expect(mockToast.success).toHaveBeenCalled();
    });
    it('too short a text or no result: said in words, nothing sent', async () => {
      setRoles(['manager', 'registrar'], { sanatorium_read_only: true });
      mock.onGet('sanatorium/conclusions').reply(200, list([row()]));
      const { findByTestId, getByTestId } = await renderWithProviders(<ConclusionsScreen />);
      await fireEvent.press(await findByTestId('conc-write-3'));
      await fireEvent.press(await findByTestId('conc-save'));
      expect(await findByTestId('conc-error')).toBeTruthy();
      await fireEvent.press(getByTestId('conc-result-same'));
      await fireEvent.changeText(getByTestId('conc-text'), 'ab');
      await fireEvent.press(getByTestId('conc-save'));
      expect(mock.history.put).toHaveLength(0);
    });
    it('the registrar and the chairman read it: no write button, the written conclusion is shown', async () => {
      setRoles(['registrar'], { sanatorium_read_only: true });
      mock.onGet('sanatorium/conclusions').reply(200, list([row({ conclusion: { result: 'same', text: 'O‘zgarishsiz qoldi', author: 'Rahbar' } })]));
      const { findByTestId, queryByTestId } = await renderWithProviders(<ConclusionsScreen />);
      expect(await findByTestId('conc-text-3')).toHaveTextContent(/O‘zgarishsiz qoldi/);
      expect(queryByTestId('conc-write-3')).toBeNull();
    });
    it('a registrar who is not management gets no write button either', async () => {
      setRoles(['registrar']);
      mock.onGet('sanatorium/conclusions').reply(200, list([row()]));
      const { findByTestId, queryByTestId } = await renderWithProviders(<ConclusionsScreen />);
      await findByTestId('conc-3');
      expect(queryByTestId('conc-write-3')).toBeNull();
    });
    it('an older server (404): a quiet note instead of an error', async () => {
      setRoles(['registrar']);
      mock.onGet('sanatorium/conclusions').reply(404, { detail: 'Not Found' });
      const { findByText } = await renderWithProviders(<ConclusionsScreen />);
      expect(await findByText(/hali bilmaydi/)).toBeTruthy();
    });
  });
});
