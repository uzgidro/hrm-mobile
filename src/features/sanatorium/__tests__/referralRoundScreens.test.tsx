// Referral round screens: the doctor's one-screen desk, the visit window, the referral window and the care path.
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { act } from '@testing-library/react-native';
import { fireEvent, renderWithProviders, waitFor } from '@/test/renderWithProviders';
import DoctorScreen from '../screens/DoctorScreen';
import AppointmentScreen from '../screens/AppointmentScreen';
import CarePathScreen from '../screens/CarePathScreen';
import NurseScreen from '../screens/NurseScreen';
import { AppointmentSheet } from '../components/AppointmentSheet';
import { ReferSheet } from '../components/ReferSheet';
import type { Appointment } from '../types';

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => mockParams,
}));

const setRoles = (roles: string[], extra: Record<string, unknown> = {}) =>
  useAuthStore.setState({ user: { type: 'employee', sanatorium_roles: roles, ...extra } as never, isAuthenticated: true } as never);

const flush = () => act(async () => { await Promise.resolve(); });
const has = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

const appt = (over: Record<string, unknown>) => ({
  id: 1, stay_id: 1, guest_id: 8, scheduled_at: '2026-12-10T09:00:00', duration_min: 20, status: 'scheduled', specialty: 'Terapevt',
  doctor: null, nurse_notified_at: null, finished_at: null, guest: { id: 8, full_name: 'Aliyev V' }, ...over,
});

describe('referral round screens', () => {
  const mock = new MockAdapter(apiClient);
  beforeEach(async () => {
    mockPush.mockClear();
    mockParams = {};
    await i18n.changeLanguage('uz-Latn');
    mock.onGet('sanatorium/me').reply(200, { features: {} });
  });
  afterEach(() => mock.reset());

  describe('doctor desk', () => {
    const rows = [
      appt({ id: 2, scheduled_at: '2026-12-10T11:00:00', guest_id: 9, guest: { id: 9, full_name: 'Karimova N', allergies: 'penitsillin' }, referral_note: "Yo'llanma izohi", referred_by: { appointment_id: 1, doctor: 'Dr Ali', specialty: 'Terapevt' } }),
      appt({ id: 3, has_time: false, scheduled_at: '2026-12-10T00:00:01', guest_id: 10, guest: { id: 10, full_name: 'Queue Q' } }),
      appt({ id: 4, status: 'done', diagnosis: 'Gastrit', guest: { id: 11, full_name: 'Seen S' } }),
    ];
    it('queue: timed first, a queued visit shows «Navbat» and no clock, ONE primary button opens the visit', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/appointments').reply(200, rows);
      mock.onGet('sanatorium/my-guests').reply(200, []);
      const { findByTestId, getByTestId, queryByTestId } = await renderWithProviders(<DoctorScreen />);
      const timed = await findByTestId('appt-2');
      expect(timed).toHaveTextContent(/11:00/);
      expect(getByTestId('appt-sender-2')).toHaveTextContent(has('Dr Ali'));
      expect(getByTestId('appt-note-2')).toHaveTextContent(has("Yo'llanma izohi"));
      expect(getByTestId('appt-allergy-2')).toHaveTextContent(/penitsillin/);
      expect(getByTestId('appt-queue-3')).toHaveTextContent(has('Navbat'));
      expect(getByTestId('appt-3')).not.toHaveTextContent(/\d\d:\d\d/);
      expect(queryByTestId('appt-4')).toBeNull();
      expect(getByTestId('desk-seg')).toHaveTextContent(has('Navbat (2)'));
      await fireEvent.press(getByTestId('appt-start-3'));
      expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/sanatorium-appointment', params: { id: '3', guestId: '10' } });
    });
    it('the switch shows seen visits that open the same visit window', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/appointments').reply(200, rows);
      mock.onGet('sanatorium/my-guests').reply(200, []);
      const { findByTestId, getByTestId, getByText, queryByTestId } = await renderWithProviders(<DoctorScreen />);
      await findByTestId('appt-2');
      await fireEvent.press(getByText(/Ko‘rilganlar/));
      expect(await findByTestId('appt-4')).toHaveTextContent(/Gastrit/);
      expect(queryByTestId('appt-2')).toBeNull();
      await fireEvent.press(getByTestId('appt-start-4'));
      expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/sanatorium-appointment', params: { id: '4', guestId: '8' } });
    });
    it('a guest who needs the first exam ends the queue; the button starts the exam, then opens the visit', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/appointments').reply(200, [rows[0]]);
      mock.onGet('sanatorium/my-guests').reply(200, [
        { stay_id: 5, guest: { id: 20, full_name: 'First F' }, room: { id: 1, number: '12' }, can_start_exam: true, has_exam: false, next_appointment: null },
        { stay_id: 6, guest: { id: 21, full_name: 'Has V' }, can_start_exam: true, has_exam: false, next_appointment: { id: 9, scheduled_at: '2026-12-10T10:00:00' } },
      ]);
      mock.onPost('sanatorium/stays/5/start-exam').reply(200, { id: 77, stay_id: 5, guest_id: 20 });
      const { findByTestId, getByTestId, queryByTestId } = await renderWithProviders(<DoctorScreen />);
      expect(await findByTestId('desk-guest-5')).toBeTruthy();
      expect(queryByTestId('desk-guest-6')).toBeNull();
      expect(getByTestId('desk-first-5')).toBeTruthy();
      expect(getByTestId('desk-seg')).toHaveTextContent(has('Navbat (2)'));
      await fireEvent.press(getByTestId('desk-start-5'));
      await waitFor(() => expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/sanatorium-appointment', params: { id: '77', guestId: '20' } }));
      expect(mock.history.post.filter((r) => r.url === 'sanatorium/stays/5/start-exam')).toHaveLength(1);
    });
    it('the chairman gets no start button', async () => {
      setRoles(['doctor'], { sanatorium_read_only: true });
      mock.onGet('sanatorium/appointments').reply(200, rows);
      mock.onGet('sanatorium/my-guests').reply(200, []);
      const { findByTestId, queryByTestId } = await renderWithProviders(<DoctorScreen />);
      await findByTestId('appt-2');
      expect(queryByTestId('appt-start-2')).toBeNull();
    });
  });

  describe('visit window', () => {
    it('shows who sent the guest, referrals and treatments of this visit, and finishes from the footer', async () => {
      setRoles(['doctor']);
      mockParams = { id: '5', guestId: '8' };
      const a = appt({ id: 5, stay_id: 3, referred_by: { appointment_id: 1, doctor: 'Dr Ali', specialty: 'Terapevt' }, referral_note: 'Tekshiring' });
      mock.onGet('sanatorium/guests/8').reply(200, {
        guest: { id: 8, full_name: 'Aliyev V' }, stays: [], appointments: [a],
        procedures: [{ id: 40, stay_id: 3, guest_id: 8, appointment_id: 5, name: 'Massaj', sessions_total: 5, sessions_done: 1, status: 'active' }, { id: 41, stay_id: 3, guest_id: 8, appointment_id: 99, name: 'Boshqa', sessions_total: 1, sessions_done: 0, status: 'active' }],
      });
      mock.onGet('sanatorium/appointments').reply(200, [
        a,
        appt({ id: 6, stay_id: 3, has_time: false, scheduled_at: '2026-12-10T00:00:01', specialty: 'Nevrolog', referred_by: { appointment_id: 5, doctor: 'Me', specialty: 'Terapevt' } }),
      ]);
      mock.onPost('sanatorium/appointments/5/finish').reply(200, {});
      const { findByTestId, getByTestId, queryByTestId } = await renderWithProviders(<AppointmentScreen />);
      expect(await findByTestId('appt-sender')).toHaveTextContent(has('Dr Ali'));
      expect(await findByTestId('visit-ref-6')).toHaveTextContent(/Nevrolog/);
      expect(getByTestId('visit-ref-6')).not.toHaveTextContent(/\d\d:\d\d/);
      expect(getByTestId('visit-ref-6')).toHaveTextContent(has("navbat bo‘yicha"));
      expect(await findByTestId('visit-proc-40')).toHaveTextContent(has('Massaj'));
      expect(queryByTestId('visit-proc-41')).toBeNull();
      expect(getByTestId('appt-refer')).toBeTruthy();
      expect(getByTestId('appt-procedure')).toBeTruthy();
      await fireEvent.changeText(getByTestId('appt-diagnosis'), ' Gastrit ');
      await flush();
      await fireEvent.press(await findByTestId('appt-finish'));
      await waitFor(() => expect(mock.history.post.some((r) => r.url === 'sanatorium/appointments/5/finish')).toBe(true));
      expect(JSON.parse(mock.history.post.find((r) => r.url === 'sanatorium/appointments/5/finish')!.data)).toEqual({ complaint: null, diagnosis: 'Gastrit', recommendation: null });
    });
  });

  describe('visit window with the care path', () => {
    it('takes referrals (with notes of other doctors) and treatments from the care path', async () => {
      setRoles(['doctor']);
      mockParams = { id: '5', guestId: '8' };
      const a = appt({ id: 5, stay_id: 3 });
      mock.onGet('sanatorium/guests/8').reply(200, { guest: { id: 8, full_name: 'Aliyev V' }, stays: [], appointments: [a], procedures: [] });
      mock.onGet('sanatorium/stays/3/care-path').reply(200, {
        stay_id: 3, status: 'checked_in', guest: null, planned_from: '2026-12-08', planned_to: '2026-12-18', doctor: null, nurse: null,
        appointments: [a, appt({ id: 6, stay_id: 3, has_time: false, specialty: 'Nevrolog', referral_note: 'Maxfiy izoh', referred_by: { appointment_id: 5, doctor: 'Me', specialty: null } })],
        procedures: [{ id: 40, stay_id: 3, guest_id: 8, appointment_id: 5, name: 'Massaj', sessions_total: 5, sessions_done: 1, status: 'active' }],
        totals: { visits: 2, visits_done: 0, visits_open: 2, procedures: 1, procedures_done: 0, sessions: 5, sessions_done: 1 }, steps: [],
      });
      const { findByTestId } = await renderWithProviders(<AppointmentScreen />);
      expect(await findByTestId('visit-ref-6')).toHaveTextContent(/Nevrolog/);
      expect(await findByTestId('visit-proc-40')).toHaveTextContent(/Massaj/);
      expect(mock.history.get.some((r) => r.url === 'sanatorium/appointments')).toBe(false);
    });
  });

  describe('referral window', () => {
    const base = appt({ id: 5, stay_id: 3 }) as unknown as Appointment;
    const docs = [{ id: 3, full_name: 'Dr Sobir', specialty: 'Nevrolog', specialty_id: 2, is_active: true }, { id: 4, full_name: 'Dr Anvar', specialty: 'Kardiolog', specialty_id: 3, is_active: true }];
    beforeEach(() => {
      mock.onGet('sanatorium/staff').reply(200, docs);
      mock.onGet('sanatorium/specialties').reply(200, [{ id: 2, name: 'Nevrolog', kind: 'doctor' }, { id: 9, name: 'Massaj', kind: 'procedure' }]);
    });
    it('several doctors, one note, queue by default: no scheduled_at in the payload', async () => {
      setRoles(['doctor']);
      mock.onPost('sanatorium/appointments/5/referrals').reply(200, [{ id: 10 }, { id: 11 }]);
      const onClose = jest.fn();
      const { findByTestId, getByTestId, queryByTestId } = await renderWithProviders(<ReferSheet appt={base} onClose={onClose} />);
      expect(queryByTestId('refer-pick-s9')).toBeNull(); // a procedure is not a referral target
      await fireEvent.changeText(await findByTestId('refer-note'), 'Tekshiring');
      await flush();
      await fireEvent.press(await findByTestId('refer-pick-d3'));
      await fireEvent.press(getByTestId('refer-pick-d4'));
      await flush();
      expect(await findByTestId('refer-when-d3')).toHaveTextContent(has("Navbat bo‘yicha"));
      await fireEvent.press(await findByTestId('refer-save'));
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(JSON.parse(mock.history.post[0]!.data)).toEqual({ targets: [{ doctor_staff_id: 3 }, { doctor_staff_id: 4 }], referral_note: 'Tekshiring' });
    });
    it('a free time of a doctor can be chosen; a full day does not block sending', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/doctors/3/slots').reply(200, ['2026-12-10T15:00:00']);
      mock.onGet('sanatorium/doctors/4/slots').reply(200, []);
      mock.onPost('sanatorium/appointments/5/referrals').reply(200, [{ id: 10 }, { id: 11 }]);
      const onClose = jest.fn();
      const { findByTestId, getByTestId } = await renderWithProviders(<ReferSheet appt={base} onClose={onClose} />);
      await fireEvent.press(await findByTestId('refer-pick-d3'));
      await fireEvent.press(getByTestId('refer-pick-d4'));
      await fireEvent.press(await findByTestId('refer-time-d3'));
      await fireEvent.press(await findByTestId('refer-slot-d3-1500'));
      await fireEvent.press(await findByTestId('refer-time-d4'));
      expect(await findByTestId('refer-noslots-d4')).toBeTruthy();
      await fireEvent.press(await findByTestId('refer-save'));
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(JSON.parse(mock.history.post[0]!.data).targets).toEqual([{ doctor_staff_id: 3, scheduled_at: '2026-12-10T15:00:00' }, { doctor_staff_id: 4 }]);
    });
    it('an old server (404): only the timed referral goes, the user is told the rest was not sent', async () => {
      setRoles(['doctor']);
      mock.onGet('sanatorium/doctors/3/slots').reply(200, ['2026-12-10T15:00:00']);
      mock.onPost('sanatorium/appointments/5/referrals').reply(404, { detail: 'Not Found' });
      mock.onPost('sanatorium/appointments/5/refer').reply(200, {});
      const onClose = jest.fn();
      const { findByTestId, getByTestId } = await renderWithProviders(<ReferSheet appt={base} onClose={onClose} />);
      await fireEvent.press(await findByTestId('refer-pick-d3'));
      await fireEvent.press(getByTestId('refer-pick-d4'));
      await fireEvent.press(await findByTestId('refer-time-d3'));
      await fireEvent.press(await findByTestId('refer-slot-d3-1500'));
      await fireEvent.press(await findByTestId('refer-save'));
      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(mock.history.post.filter((r) => r.url === 'sanatorium/appointments/5/refer')).toHaveLength(1);
    });
    it('an old server and nobody with a time: nothing is sent and the window says why', async () => {
      setRoles(['doctor']);
      mock.onPost('sanatorium/appointments/5/referrals').reply(405, { detail: 'Method Not Allowed' });
      const onClose = jest.fn();
      const { findByTestId } = await renderWithProviders(<ReferSheet appt={base} onClose={onClose} />);
      await fireEvent.press(await findByTestId('refer-pick-d3'));
      await fireEvent.press(await findByTestId('refer-save'));
      expect(await findByTestId('refer-error')).toHaveTextContent(/Server hali yangilanmagan/);
      expect(onClose).not.toHaveBeenCalled();
      expect(mock.history.post).toHaveLength(1);
    });
    it('server codes duplicate_referral / already_referred have words', async () => {
      setRoles(['doctor']);
      mock.onPost('sanatorium/appointments/5/referrals').reply(409, { detail: { code: 'already_referred' } });
      const { findByTestId } = await renderWithProviders(<ReferSheet appt={base} onClose={jest.fn()} />);
      await fireEvent.press(await findByTestId('refer-pick-d3'));
      await fireEvent.press(await findByTestId('refer-save'));
      expect(await findByTestId('refer-error')).toHaveTextContent(/allaqachon/);
    });
  });

  describe('care path', () => {
    const path = {
      stay_id: 3, status: 'checked_in', guest: { id: 8, full_name: 'Aliyev V' }, room_number: '12', planned_from: '2026-12-08', planned_to: '2026-12-18',
      doctor: { id: 1, full_name: 'Dr A' }, nurse: { id: 2, full_name: 'Nurse N' },
      appointments: [
        appt({ id: 5, stay_id: 3, status: 'done' }),
        appt({ id: 6, stay_id: 3, has_time: false, scheduled_at: '2026-12-10T00:00:01', specialty: 'Nevrolog', referral_note: 'Bosh og\'rig\'i', place: '3-qavat', referred_by: { appointment_id: 5, doctor: 'Dr A', specialty: 'Terapevt' } }),
      ],
      procedures: [{ id: 40, stay_id: 3, guest_id: 8, appointment_id: 5, name: 'Massaj', sessions_total: 5, sessions_done: 2, status: 'active', place: '2-xona', notes: 'Yengil', sessions: [{ starts_at: '2026-12-11T10:00:00', status: 'planned', room: { name: 'M1', label: 'Massaj xonasi' } }] }],
      totals: { visits: 2, visits_done: 1, visits_open: 1, procedures: 1, procedures_done: 0, sessions: 5, sessions_done: 2 },
      steps: [{ key: 'reception', done: true, title_uz: 'Qabul' }, { key: 'doctor', done: false, title_uz: 'Shifokor' }],
    };
    it('shows steps, referral from → to with the note, and treatments with dated sessions', async () => {
      setRoles(['nurse']);
      mockParams = { stayId: '3' };
      mock.onGet('sanatorium/stays/3/care-path').reply(200, path);
      const { findByTestId, getByTestId } = await renderWithProviders(<CarePathScreen />);
      expect(await findByTestId('care-totals')).toHaveTextContent(has('Qabullar: 1 / 2'));
      const v = getByTestId('care-visit-6');
      expect(v).toHaveTextContent(has('Yubordi: Dr A · Terapevt'));
      expect(v).toHaveTextContent(has("navbat bo‘yicha"));
      expect(v).not.toHaveTextContent(/\d\d:\d\d/);
      expect(v).toHaveTextContent(has("Bosh og'rig'i"));
      expect(v).toHaveTextContent(has('3-qavat'));
      expect(getByTestId('care-proc-40')).toHaveTextContent(has('2 / 5 seans'));
      expect(getByTestId('care-session-40-0')).toHaveTextContent(has('11.12 10:00'));
      expect(getByTestId('route-step-reception')).toBeTruthy();
    });
    it('an old server (404 without a code) gets a short text, not a crash', async () => {
      setRoles(['registrar']);
      mockParams = { stayId: '3' };
      mock.onGet('sanatorium/stays/3/care-path').reply(404, { detail: 'Not Found' });
      const { findByText } = await renderWithProviders(<CarePathScreen />);
      expect(await findByText(/Server hali yangilanmagan/)).toBeTruthy();
    });
    it('a stay the user may not see is «not available»', async () => {
      setRoles(['doctor']);
      mockParams = { stayId: '3' };
      mock.onGet('sanatorium/stays/3/care-path').reply(404, { detail: { code: 'not_found' } });
      const { findByText } = await renderWithProviders(<CarePathScreen />);
      expect(await findByText(/ochiq emas/)).toBeTruthy();
    });
  });

  describe('nurse', () => {
    it('her appointment rows show the sender, the note and the care-path button; a queued visit has no clock', async () => {
      setRoles(['nurse']);
      mock.onGet('sanatorium/appointments').reply(200, [
        appt({ id: 6, stay_id: 3, has_time: false, scheduled_at: '2026-12-10T00:00:01', referral_note: 'Eslatma', referred_by: { appointment_id: 5, doctor: 'Dr A', specialty: 'Terapevt' } }),
      ]);
      const { findByTestId, getByTestId } = await renderWithProviders(<NurseScreen />);
      const row = await findByTestId('nurse-appt-6');
      expect(row).toHaveTextContent(has("Navbat bo‘yicha"));
      expect(row).not.toHaveTextContent(/\d\d:\d\d/);
      expect(getByTestId('nurse-sender-6')).toHaveTextContent(has('Dr A'));
      expect(getByTestId('nurse-note-6')).toHaveTextContent(has('Eslatma'));
      await fireEvent.press(getByTestId('nurse-care-6'));
      expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/sanatorium-care-path', params: { stayId: '3' } });
    });
  });

  describe('booking a visit', () => {
    const open = () => renderWithProviders(<AppointmentSheet stayId={3} onClose={jest.fn()} />);
    beforeEach(() => {
      mock.onGet('sanatorium/specialties').reply(200, []);
      mock.onGet('sanatorium/staff').reply(200, [{ id: 3, full_name: 'Dr Sobir', specialty: 'Nevrolog', specialty_id: 2, is_active: true }]);
    });
    it('no free time: the queue is preselected and no scheduled_at is sent', async () => {
      setRoles(['registrar']);
      mock.onGet('sanatorium/doctors/3/slots').reply(200, []);
      mock.onPost('sanatorium/appointments').reply(200, { id: 1 });
      const { findByTestId, findByText, getByTestId } = await open();
      await fireEvent.press(await findByTestId('ac-doctor'));
      await fireEvent.press(await findByText('Dr Sobir'));
      expect(await findByTestId('queue-hint')).toBeTruthy();
      expect(getByTestId('ac-when')).toHaveTextContent(has("Navbat bo‘yicha"));
      await fireEvent.press(getByTestId('ac-save'));
      await waitFor(() => expect(mock.history.post.some((r) => r.url === 'sanatorium/appointments')).toBe(true));
      const body = JSON.parse(mock.history.post.find((r) => r.url === 'sanatorium/appointments')!.data);
      expect(body).toMatchObject({ stay_id: 3, doctor_staff_id: 3 });
      expect(body).not.toHaveProperty('scheduled_at');
    });
    it('a free time stays the default and goes with scheduled_at', async () => {
      setRoles(['registrar']);
      mock.onGet('sanatorium/doctors/3/slots').reply(200, ['2026-12-11T09:00:00']);
      mock.onPost('sanatorium/appointments').reply(200, { id: 1 });
      const { findByTestId, findByText, getByTestId, queryByTestId } = await open();
      await fireEvent.press(await findByTestId('ac-doctor'));
      await fireEvent.press(await findByText('Dr Sobir'));
      expect(await findByTestId('slot-queue')).toBeTruthy();
      expect(queryByTestId('queue-hint')).toBeNull();
      await fireEvent.press(getByTestId('ac-save'));
      await waitFor(() => expect(mock.history.post.some((r) => r.url === 'sanatorium/appointments')).toBe(true));
      expect(JSON.parse(mock.history.post.find((r) => r.url === 'sanatorium/appointments')!.data)).toHaveProperty('scheduled_at');
    });
  });
});
