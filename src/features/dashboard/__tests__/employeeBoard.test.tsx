import React from 'react';
import dayjs from 'dayjs';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import {
  TURNSTILE_ATTENDANCE_EVENTS,
  TURNSTILE_ATTENDANCE_NORMALIZED,
  WORK_LEAVES,
  MENU_BADGES,
  EMPLOYEES_BIRTHDAYS,
  DASHBOARD_QUIZ_TOP,
} from '@/api/urls';
import { HomeBlocks } from '../components/HomeBlocks';
import { builtinHome, visibleHome } from '../board/homeBlocks';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const today = dayjs().format('YYYY-MM-DD');

const EmployeeBoard = () => <HomeBlocks board="employee" blocks={visibleHome(builtinHome('employee'), useAuthStore.getState().user, 'employee')} />;

describe('EmployeeBoard', () => {
  const mock = new MockAdapter(apiClient);

  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    useAuthStore.setState({
      user: {
        id: 1,
        type: 'employee',
        employee: {
          id: 7,
          legal_name: 'Nodirboyev Javoxir Nurmuhammad',
          working_hours_start: '09:00',
          working_hours_end: '18:00',
          job_position: { id: 1, name: '1-toifali mutaxassis' },
        },
      } as never,
      isAuthenticated: true,
    } as never);
    mock.onGet(TURNSTILE_ATTENDANCE_EVENTS).reply(200, {
      items: [{ id: 1, happen_time: `${today}T08:50:00`, direction_type: 'entrance', employee_id: 7 }],
      total: 1,
    });
    mock.onGet(WORK_LEAVES).reply(200, { items: [], total: 0 });
    mock.onGet(MENU_BADGES).reply(200, { letters: 1, orders: 2, support: 0, projects: 0, fleet: 0, documents: 0, unread_notifications: 4 });
  });

  afterEach(() => mock.reset());

  it("Mening kunim: ism, bugungi kelish vaqti, statistik tile'lar", async () => {
    mock.onGet(EMPLOYEES_BIRTHDAYS).reply(200, [{ id: 3, legal_name: 'Urunov Jasur', days_left: 4 }]);
    await renderWithProviders(<EmployeeBoard />);
    expect(await screen.findByText('Nodirboyev Javoxir Nurmuhammad')).toBeTruthy();
    expect(await screen.findByText('08:50')).toBeTruthy();
    expect(await screen.findByText('Urunov Jasur')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('stat-docs')).toHaveTextContent(/3/));
  });

  it("tug'ilgan kunlar xato bersa — faqat o'sha karta xato ko'rsatadi", async () => {
    mock.onGet(EMPLOYEES_BIRTHDAYS).reply(500);
    await renderWithProviders(<EmployeeBoard />);
    expect(await screen.findByText(i18n.t('common.retry'))).toBeTruthy();
    expect(screen.getByText('Nodirboyev Javoxir Nurmuhammad')).toBeTruthy();
  });

  // QA 2026-10-05: an approved-leave day read «Bugun — Kelmagan» on Home while the
  // Davomat tab said «Ruxsat» — the day status now comes from MY tabel (v2 useEmployeeBoard).
  it('«Oxirgi kunlar»: tasdiqlangan ruxsat kuni — «Ruxsat», «Kelmagan» emas', async () => {
    mock.onGet(EMPLOYEES_BIRTHDAYS).reply(200, []);
    mock.onGet(TURNSTILE_ATTENDANCE_EVENTS).reply(200, { items: [], total: 0 });
    mock.onGet(TURNSTILE_ATTENDANCE_NORMALIZED).reply(200, {
      items: [
        { id: 99, attendance: { calendar: { [today]: 'absent' } } }, // someone else — never used
        { id: 7, attendance: { calendar: { [today]: 'work_leave' } } },
      ],
      total: 2,
    });
    await renderWithProviders(<EmployeeBoard />);
    await waitFor(() => expect(screen.getByTestId(`week-${today}`)).toHaveTextContent(i18n.t('timesheet.codeWorkLeave')));
    const req = mock.history.get.find((g) => g.url === TURNSTILE_ATTENDANCE_NORMALIZED);
    expect(req?.params).toMatchObject({ employee_id: 7, date_to: today });
  });
  // «Eng zukko xodimlar»: drawn only where the server says the quiz runs (Gidro, BFD).
  const quizRow = (rank: number, extra: object = {}) => ({
    rank, full_name: `AD Name ${rank}`, department: 'Rahbariyat', score: 5, max_score: 5, percent: 100,
    duration_s: 92, employee_id: null, legal_name: null, job_position_name: null, hr_department: null,
    photo_path: null, photo_thumb_path: null, ...extra,
  });

  it('«Eng zukko xodimlar»: in a quiz branch — the day, then the ranked rows with the HR name', async () => {
    mock.onGet(EMPLOYEES_BIRTHDAYS).reply(200, []);
    mock.onGet(DASHBOARD_QUIZ_TOP).reply(200, {
      enabled: true, configured: true, available: true, date: today, participants: 137, avg_percent: 78.4,
      items: [quizRow(1, { legal_name: 'Ayitbayev Ruslonbek Axmadjanovich', job_position_name: "Bo'lim boshlig'i" }), quizRow(2)],
    });
    await renderWithProviders(<EmployeeBoard />);
    expect(await screen.findByTestId('card-quiz-top')).toBeTruthy();
    expect(screen.getByText(i18n.t('dashboard.home.quizTop'))).toBeTruthy();
    expect(screen.getByText('1. Ayitbayev Ruslonbek Axmadjanovich')).toBeTruthy();
    expect(screen.getByText("Bo'lim boshlig'i · 5/5 · 1:32")).toBeTruthy();
    expect(screen.getByText('2. AD Name 2')).toBeTruthy();
    expect(screen.getByTestId('quiz-summary').props.children).toContain('137');
  });

  it('«Eng zukko xodimlar»: everyone, the next twenty loading near the end of the list', async () => {
    mock.onGet(EMPLOYEES_BIRTHDAYS).reply(200, []);
    const total = 45;
    mock.onGet(DASHBOARD_QUIZ_TOP).reply((cfg) => {
      const offset = Number(cfg.params?.offset ?? 0);
      const limit = Number(cfg.params?.limit ?? 10);
      const items = Array.from({ length: Math.max(0, Math.min(limit, total - offset)) }, (_, i) => quizRow(offset + i + 1));
      return [200, { enabled: true, configured: true, available: true, date: today, participants: total, total, offset, items }];
    });
    await renderWithProviders(<EmployeeBoard />);
    expect(await screen.findByText('20. AD Name 20')).toBeTruthy();
    expect(screen.queryByText('21. AD Name 21')).toBeNull();
    const nearEnd = { nativeEvent: { contentOffset: { y: 1000 }, contentSize: { height: 1200 }, layoutMeasurement: { height: 440 } } };
    fireEvent.scroll(screen.getByTestId('quiz-list'), nearEnd);
    expect(await screen.findByText('40. AD Name 40')).toBeTruthy();
    fireEvent.scroll(screen.getByTestId('quiz-list'), nearEnd);
    expect(await screen.findByText('45. AD Name 45')).toBeTruthy();
    const asked = mock.history.get.filter((g) => g.url === DASHBOARD_QUIZ_TOP).map((g) => `${g.params.offset}/${g.params.limit}`);
    expect(asked).toEqual(['0/20', '20/20', '40/20']);
    // The last page is in: scrolling further asks for nothing more.
    fireEvent.scroll(screen.getByTestId('quiz-list'), nearEnd);
    expect(mock.history.get.filter((g) => g.url === DASHBOARD_QUIZ_TOP)).toHaveLength(3);
  });

    it('«Eng zukko xodimlar»: an empty answer (no items) draws no card and breaks nothing', async () => {
    mock.onGet(EMPLOYEES_BIRTHDAYS).reply(200, [{ id: 3, legal_name: 'Urunov Jasur', days_left: 4 }]);
    // The smoke run answers every GET with [] — a page with no fields at all.
    mock.onGet(DASHBOARD_QUIZ_TOP).reply(200, []);
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await renderWithProviders(<EmployeeBoard />);
      expect(await screen.findByText('Urunov Jasur')).toBeTruthy();
      await waitFor(() => expect(mock.history.get.some((r) => r.url === DASHBOARD_QUIZ_TOP)).toBe(true));
      await waitFor(() => expect(screen.getByText('Urunov Jasur')).toBeTruthy());
      expect(screen.queryByTestId('card-quiz-top')).toBeNull();
      expect(errorSpy.mock.calls.filter((c) => /reading 'length'/.test(String(c[0]) + String(c[1])))).toHaveLength(0);
    } finally {
      errorSpy.mockRestore();
    }
  });

    it('«Eng zukko xodimlar»: outside the quiz branches — no card at all', async () => {
    mock.onGet(EMPLOYEES_BIRTHDAYS).reply(200, [{ id: 3, legal_name: 'Urunov Jasur', days_left: 4 }]);
    mock.onGet(DASHBOARD_QUIZ_TOP).reply(200, { enabled: false, items: [] });
    await renderWithProviders(<EmployeeBoard />);
    expect(await screen.findByText('Urunov Jasur')).toBeTruthy();
    await waitFor(() => expect(mock.history.get.some((r) => r.url === DASHBOARD_QUIZ_TOP)).toBe(true));
    expect(screen.queryByTestId('card-quiz-top')).toBeNull();
  });
});
