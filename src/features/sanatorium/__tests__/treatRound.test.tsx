// Round 2026-12-17, the wishes added later: the line of treatments, the note of a treatment everywhere it is shown,
// the TVs of the corridor queue; on an older server and for a view-only account nothing new is offered.
import React from 'react';
import dayjs from 'dayjs';
import MockAdapter from 'axios-mock-adapter';
import { act } from '@testing-library/react-native';
import { apiClient } from '@/api/client';
import i18n from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { fireEvent, renderWithProviders, waitFor } from '@/test/renderWithProviders';
import { DoctorDayBlock } from '../components/DoctorDayBlock';
import { MedicalHistory } from '../components/DeskParts';
import { ProcedureSheet } from '../components/ProcedureSheet';
import { QueueBoardCard } from '../components/QueueBoardCard';
import { ScheduleBoard } from '../components/sections2/Schedule';
import { VisitBlocks } from '../screens/AppointmentScreen';
import DoctorScreen from '../screens/DoctorScreen';
import NurseScreen from '../screens/NurseScreen';
import type { Appointment, Procedure } from '../types';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => ({}),
}));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@/lib/toast', () => ({ ...jest.requireActual('@/lib/toast'), toast: { success: (...a: unknown[]) => mockToast.success(...a), error: (...a: unknown[]) => mockToast.error(...a), info: (...a: unknown[]) => mockToast.info(...a) } }));
const mockAsk = jest.fn();
jest.mock('@/lib/confirm', () => ({ confirm: (o: unknown) => { mockAsk(o); return Promise.resolve(true); } }));
const mockShare = jest.fn((..._a: unknown[]) => Promise.resolve());
jest.mock('../simple/components/RouteSheetView', () => ({ ...jest.requireActual('../simple/components/RouteSheetView'), shareText: (...a: unknown[]) => mockShare(...a) }));

const roles = (r: string[], extra: Record<string, unknown> = {}) =>
  useAuthStore.setState({ user: { id: 1, type: 'employee', sanatorium_roles: r, ...extra } as never, isAuthenticated: true } as never);
const today = dayjs().format('YYYY-MM-DD');
const past = `${today}T00:00:01`;
const NOTE = 'Bel sohasiga qattiq bosilmasin';
const DAY = 'sanatorium/procedures/doctor-day';
const line = { called_at: null, late_from: null, expected_at: null, in_house: true };
const course = (id: number, name: string, over: object = {}) => ({
  id, stay_id: id, guest_id: id, guest: { id, full_name: name }, name: 'Umumiy massaj', sessions_total: 10, sessions_done: 2, time_text: null, place: null, notes: NOTE, status: 'active', appointment_id: 5,
  done_today: false, missed_today: false, queued: true, room_number: '204', ...line, ...over,
});
const session = (id: number, name: string, over: object = {}) => ({
  id, procedure_id: id, procedure_name: 'Umumiy massaj', procedure_notes: NOTE, sessions_total: 5, sessions_done: 1, stay_id: id, guest_id: id, room: null, starts_at: past, ends_at: past, duration_min: 20,
  status: 'planned', note: null, done_at: null, guest: { id, full_name: name }, staff_id: 1, doctor: null, ...line, ...over,
});

describe('round 2026-12-17, the later wishes', () => {
  const mock = new MockAdapter(apiClient);
  const posts = () => mock.history.post.map((r) => r.url);
  const day = (sessions: unknown[], courses: unknown[]) => mock.onGet(DAY).reply(200, { date: today, sessions, courses, waiting: courses.length, finished: 0 });
  beforeEach(async () => {
    [...Object.values(mockToast), mockAsk, mockShare].forEach((f) => f.mockClear());
    await i18n.changeLanguage('uz-Latn');
    mock.onGet('sanatorium/me').reply(200, { features: {} });
    roles(['doctor']);
  });
  afterEach(() => mock.reset());

  describe('the line of treatments', () => {
    it('the next one is called by name; those who should have been before are asked about', async () => {
      day([], [course(31, 'Birinchi B'), course(32, 'Ikkinchi I', { called_at: past })]);
      mock.onPost('sanatorium/treatments/course/31/call').reply(200, { guest_reached: true, nurse_told: true, absent: [{ kind: 'course', id: 32, name: 'Ikkinchi I', has_time: false, scheduled_at: null, late_from: null }] });
      mock.onPost('sanatorium/treatments/course/32/postpone').reply(200, { kind: 'course', id: 32, has_time: false, scheduled_at: past, late_from: past });
      const r = await renderWithProviders(<DoctorDayBlock day={today} />);
      expect(await r.findByTestId('doctor-day-next')).toHaveTextContent('Keyingisini chaqirish: Birinchi B');
      expect(r.getByTestId('doctor-day-course-called-32')).toHaveTextContent('Chaqirildi 00:00');
      expect(r.queryByTestId('doctor-day-postpone-course-31')).toBeNull();
      expect(r.getByTestId('doctor-day-postpone-course-32')).toBeTruthy();
      await fireEvent.press(r.getByTestId('doctor-day-next'));
      await waitFor(() => expect(mockToast.info).toHaveBeenCalledWith('Ikkinchi I vaqtida kelmadi: navbat oxiriga o‘tkazildi', 6000));
      expect(mockAsk).toHaveBeenCalledWith(expect.objectContaining({ title: 'Ikkinchi I keldimi?' }));
      expect(posts()).toEqual(['sanatorium/treatments/course/31/call', 'sanatorium/treatments/course/32/postpone']);
    });
    it('a session: late and about, called one by one; a missed one goes back to the line', async () => {
      day([session(41, 'Uchinchi U', { late_from: `${today}T08:00:00`, expected_at: `${today}T10:15:00` }), session(42, 'Tortinchi T', { status: 'missed' })], [course(33, 'Beshinchi B', { missed_today: true })]);
      mock.onPost(/restore$/).reply(200, {});
      const r = await renderWithProviders(<DoctorDayBlock day={today} />);
      expect(await r.findByTestId('doctor-day-session-late-41')).toHaveTextContent('08:00 da kelmagan');
      expect(r.getByTestId('doctor-day-session-about-41')).toHaveTextContent('taxminan 10:15');
      expect(r.getByTestId('doctor-day-call-session-41')).toBeTruthy();
      expect(r.queryByTestId('doctor-day-missed-41')).toBeNull();
      expect(r.getByTestId('doctor-day-absent-33')).toHaveTextContent('Kelmagan');
      expect(r.queryByTestId('doctor-day-tick-33')).toBeNull();
      await fireEvent.press(r.getByTestId('doctor-day-restore-session-42'));
      await waitFor(() => expect(mockToast.success).toHaveBeenCalledWith('Navbat oxiriga qo‘yildi'));
      await fireEvent.press(r.getByTestId('doctor-day-restore-course-33'));
      await waitFor(() => expect(posts()).toEqual(['sanatorium/treatments/session/42/restore', 'sanatorium/treatments/course/33/restore']));
    });
    it('a refusal is told and the list is read again', async () => {
      day([], [course(31, 'Birinchi B')]);
      mock.onPost('sanatorium/treatments/course/31/call').reply(409, { detail: { code: 'called_by_other', params: {} } });
      const r = await renderWithProviders(<DoctorDayBlock day={today} />);
      await r.findByTestId('doctor-day-next');
      const asked = mock.history.get.filter((x) => x.url === DAY).length;
      await fireEvent.press(r.getByTestId('doctor-day-next'));
      await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith('Mehmonni boshqa shifokor chaqirgan'));
      await waitFor(() => expect(mock.history.get.filter((x) => x.url === DAY).length).toBeGreaterThan(asked));
    });
    it('the end of the day takes the treatments too; somebody who just waits is not ticked', async () => {
      mock.onGet('sanatorium/appointments').reply(200, []);
      mock.onGet('sanatorium/my-guests').reply(200, []);
      day([session(41, 'Uchinchi U', { late_from: past })], [course(31, 'Birinchi B'), course(32, 'Ikkinchi I', { late_from: past })]);
      mock.onPost('sanatorium/treatments/missed').reply(200, { missed: 1 });
      const r = await renderWithProviders(<DoctorScreen />);
      await fireEvent.press(await r.findByTestId('doctor-mark-missed'));
      expect(r.queryByText(i18n.t('sanCare.desk.emptyQueue'))).toBeNull();
      // The session stands at its new hour: 00:00 of today, long past.
      const ok = await r.findByTestId('missed-ok');
      const late = dayjs().diff(dayjs(past), 'minute') >= 10;
      expect(ok).toHaveTextContent(late ? /\(2\)/ : /\(1\)/);
      if (late) await fireEvent.press(r.getByTestId('missed-check-session-41'));
      await fireEvent.press(r.getByTestId('missed-ok'));
      await waitFor(() => expect(mock.history.post.map((x) => JSON.parse(x.data as string))).toEqual([{ courses: [32], sessions: [] }]));
    });
    it('an older server keeps the two old marks, a view-only account has no buttons at all', async () => {
      const bare = ({ called_at: _c, late_from: _l, expected_at: _e, in_house: _i, ...x }: ReturnType<typeof session>) => x;
      day([bare(session(41, 'Uchinchi U'))], [{ ...course(31, 'Birinchi B'), late_from: undefined }]);
      const r = await renderWithProviders(<DoctorDayBlock day={today} />);
      expect(await r.findByTestId('doctor-day-missed-41')).toBeTruthy();
      expect(r.getByTestId('doctor-day-tick-31')).toBeTruthy();
      expect(r.queryByTestId('doctor-day-next')).toBeNull();
      expect(r.queryByTestId('doctor-day-call-course-31')).toBeNull();
      await r.unmount();
      day([session(41, 'Uchinchi U'), session(42, 'Tortinchi T', { status: 'missed' })], [course(31, 'Birinchi B', { called_at: past })]);
      const v = await renderWithProviders(<DoctorDayBlock day={today} readOnly />);
      await v.findByTestId('doctor-day-session-42');
      expect(v.queryAllByRole('button').filter((b) => !String(b.props.testID).endsWith('-more'))).toEqual([]);
    });
  });

  describe('the note of a treatment', () => {
    it('is read in the visit, the history, the nurse’s list and the board of sessions', async () => {
      const p = course(31, 'Birinchi B') as unknown as Procedure;
      mock.onGet('sanatorium/stays/7/care-path').reply(200, { stay_id: 7, steps: [], appointments: [], procedures: [p] });
      mock.onGet('sanatorium/procedures').reply(200, [p]);
      mock.onGet('sanatorium/procedure-rooms').reply(200, []);
      mock.onGet('sanatorium/procedure-sessions/board').reply(200, { date: today, rooms: [], unassigned: [session(41, 'Uchinchi U')] });
      const a = await renderWithProviders(<VisitBlocks appt={{ id: 5, stay_id: 7, guest_id: 8 } as Appointment} onRefer={jest.fn()} onProcedure={jest.fn()} />);
      expect(await a.findByTestId('visit-proc-note-31')).toHaveTextContent(NOTE);
      const h = await renderWithProviders(<MedicalHistory appointments={[]} procedures={[p]} />);
      expect(h.getByTestId('hist-proc-note-31')).toHaveTextContent(NOTE);
      roles(['nurse']);
      const n = await renderWithProviders(<NurseScreen />);
      await fireEvent.press(n.getByText('Muolajalar'));
      expect(await n.findByTestId('nurse-proc-note-31')).toHaveTextContent(NOTE);
      const b = await renderWithProviders(<ScheduleBoard />);
      expect(await b.findByTestId('session-41-proc-note')).toHaveTextContent(NOTE);
    });
    it('is typed without opening anything first', async () => {
      mock.onGet('sanatorium/my-procedures').reply(200, []);
      mock.onGet('sanatorium/specialties').reply(200, []);
      mock.onGet('sanatorium/staff').reply(200, []);
      const r = await renderWithProviders(<ProcedureSheet appt={{ id: 5, stay_id: 7, guest_id: 8 } as Appointment} onClose={jest.fn()} />);
      expect(await r.findByTestId('bulk-notes')).toBeTruthy();
      expect(r.queryByTestId('bulk-more')).toBeNull();
    });
  });

  describe('the screens in the corridor', () => {
    const URL = 'sanatorium/queue-board';
    const tv = (over: object = {}) => ({ id: 1, name: '1-qavat', lang: 'uz', names: 'short', eta: true, doctor_ids: [], paired: false, online: false, paired_at: null, last_seen_at: null, pair_code: 'abc_1', ...over });
    const board = (...screens: unknown[]) => ({ screens, doctors: [{ id: 3, full_name: 'Dr T', cabinet: '12', specialty: 'Terapevt' }] });
    beforeEach(() => roles(['registrar']));
    it('a new screen: its name and doctors, then the one-time link to send', async () => {
      mock.onGet(URL).reply(200, board());
      mock.onPost(`${URL}/screens`).reply(200, board(tv({ doctor_ids: [3] })));
      const r = await renderWithProviders(<QueueBoardCard />);
      await fireEvent.press(await r.findByTestId('board-add'));
      await fireEvent.changeText(await r.findByTestId('board-name'), ' 1-qavat ');
      await fireEvent.press(r.getByTestId('board-doctor-3'));
      await fireEvent.press(r.getByText('Русский'));
      await fireEvent.press(r.getByTestId('board-save'));
      expect(await r.findByTestId('board-url-1')).toHaveTextContent(/\/sihatgoh-navbat\?pair=abc_1$/);
      expect(JSON.parse(mock.history.post[0]!.data as string)).toEqual({ name: '1-qavat', lang: 'ru', names: 'short', eta: true, doctor_ids: [3] });
      expect(r.getByTestId('board-state-1')).toHaveTextContent('Hali ulanmagan');
      expect(r.queryByTestId('board-link-1')).toBeNull();
      await fireEvent.press(r.getByTestId('board-share-1'));
      expect(mockShare).toHaveBeenCalledWith(expect.stringContaining('?pair=abc_1'), 'Havola nusxalandi');
    });
    it('a connected one: its state instead of the link, a new link, changes and deleting after a question', async () => {
      const used = tv({ paired: true, online: true, pair_code: null });
      mock.onGet(URL).reply(200, board(used, tv({ id: 2, name: '2-qavat', paired: true, pair_code: null, last_seen_at: past })));
      mock.onPut(`${URL}/screens/1`).reply(200, board({ ...used, names: 'full' }));
      mock.onPost(`${URL}/screens/1/link`).reply(200, board({ ...used, pair_code: 'new_2' }));
      mock.onDelete(`${URL}/screens/1`).reply(200, board());
      const r = await renderWithProviders(<QueueBoardCard />);
      expect(await r.findByTestId('board-state-1')).toHaveTextContent('Ulangan');
      expect(r.getByTestId('board-state-2')).toHaveTextContent('Aloqa yo‘q');
      expect(r.queryByTestId('board-url-1')).toBeNull();
      await fireEvent.press(r.getByTestId('board-edit-1'));
      await fireEvent.press(await r.findByText('To‘liq ism'));
      await fireEvent.press(r.getByTestId('board-save'));
      await waitFor(() => expect(mock.history.put.map((x) => JSON.parse(x.data as string))).toEqual([expect.objectContaining({ names: 'full' })]));
      await waitFor(() => expect(r.queryByTestId('board-form')).toBeNull());
      await fireEvent.press(r.getByTestId('board-link-1'));
      expect(await r.findByTestId('board-url-1')).toHaveTextContent(/pair=new_2$/);
      expect(r.getByTestId('board-state-1')).toHaveTextContent('Ulangan');
      await fireEvent.press(r.getByTestId('board-del-1'));
      expect(await r.findByTestId('board-empty')).toBeTruthy();
      expect(mockAsk).toHaveBeenCalledWith(expect.objectContaining({ title: '«1-qavat» o‘chirilsinmi?', destructive: true }));
    });
    it('hidden on an older server, on one of another shape and when the section is off', async () => {
      const gone = async () => {
        const r = await renderWithProviders(<QueueBoardCard />);
        await waitFor(() => expect(mock.history.get.length).toBeGreaterThan(0));
        await act(async () => { await Promise.resolve(); });
        expect(r.queryByTestId('queue-board')).toBeNull();
        await r.unmount();
      };
      mock.onGet(URL).reply(404, { detail: 'Not Found' });
      await gone();
      mock.onGet(URL).reply(200, { key: 'k_1', names: 'short', eta: true, doctors: [] });
      await gone();
      mock.onGet(URL).reply(200, board(tv()));
      mock.onGet('sanatorium/me').reply(200, { features: { queue_board: false } });
      const off = await renderWithProviders(<QueueBoardCard />);
      await waitFor(() => expect(off.queryByTestId('queue-board')).toBeNull());
    });
    it('a view-only account sees the screens, but no link and no buttons', async () => {
      roles(['registrar'], { sanatorium_read_only: true });
      mock.onGet(URL).reply(200, board(tv()));
      const v = await renderWithProviders(<QueueBoardCard />);
      expect(await v.findByTestId('board-screen-1')).toBeTruthy();
      for (const id of ['board-url-1', 'board-share-1', 'board-edit-1', 'board-del-1', 'board-link-1', 'board-add']) expect(v.queryByTestId(id)).toBeNull();
    });
  });
});
