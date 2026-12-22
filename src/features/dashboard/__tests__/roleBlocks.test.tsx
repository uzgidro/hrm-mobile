import React from 'react';
import dayjs from 'dayjs';
import MockAdapter from 'axios-mock-adapter';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import { CHAIRMAN_TASKS, MENU_BADGES, MOBILE_CHECKINS, ORDER_ACTS, REGISTRATIONS, WORK_LEAVES, ZOOM_MEETINGS } from '@/api/urls';
import i18n from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import type { User } from '@/types';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import type { HomeBlockKey } from '../board/homeBlocks';
import { HomeBlocks } from '../components/HomeBlocks';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const t = (k: string, o?: object) => String(i18n.t(k, o as never));
const today = dayjs().format('YYYY-MM-DD');
const role = (r: string, extra: object = {}) => ({ id: 2, type: 'employee', employee: { id: 8, is_multi_org_user: true, multi_org_employee_role: r }, ...extra });
const EMPLOYEE = { id: 1, type: 'employee', employee: { id: 7, legal_name: 'Karimova Nodira' } };
const MASTER = { id: 3, type: 'master-admin' };

const mock = new MockAdapter(apiClient);
beforeEach(async () => {
  await i18n.changeLanguage('uz-Latn');
  (router.push as jest.Mock).mockClear();
  mock.reset();
});
afterAll(() => mock.restore());

async function show(user: object, blocks: HomeBlockKey[], board: 'employee' | 'leader' = 'leader') {
  mock.onGet().reply(200, { items: [], total: 0 }); // whatever a test did not set
  useAuthStore.setState({ user: user as User, isAuthenticated: true } as never);
  return renderWithProviders(<HomeBlocks board={board} blocks={blocks} />);
}
const asked = (url: string) => mock.history.get.filter((r) => r.url === url).length;

describe('what waits for me', () => {
  it('one row per module, opening it; far marks are asked only of who may see them', async () => {
    mock.onGet(MENU_BADGES).reply(200, { orders: 4, letters: 0, leaves: 2 });
    mock.onGet(MOBILE_CHECKINS).reply(200, { items: [{}], total: 5 });
    await show(role('hr'), ['desk']);
    expect(await screen.findByTestId('desk-orders')).toHaveTextContent(/4/);
    expect(await screen.findByTestId('desk-farCheckins')).toHaveTextContent(/5/);
    expect(screen.queryByTestId('desk-letters')).toBeNull();
    await fireEvent.press(screen.getByTestId('desk-leaves'));
    expect(router.push).toHaveBeenCalledWith('/work-leaves');
  });
  it('an employee: nothing waits — the block leaves the screen and asks nothing foreign', async () => {
    mock.onGet(MENU_BADGES).reply(200, { orders: 0 });
    await show(EMPLOYEE, ['desk', 'quick'], 'employee');
    await waitFor(() => expect(screen.queryByTestId('home-block-desk')).toBeNull());
    expect(screen.getByTestId('card-quick')).toBeTruthy();
    expect(asked(MOBILE_CHECKINS)).toBe(0);
  });
});

describe('presence', () => {
  it('numbers of the server, each opening its list', async () => {
    mock.onGet('dashboard/tile-stats').reply(200, { counted_employees_count: 148, kelgan_tile_count: 134, late_employees_count: 9, absent_employees_count: 5 });
    await show(role('hr'), ['presence']);
    expect(await screen.findByTestId('presence-main')).toHaveTextContent(/134.*148/);
    await fireEvent.press(screen.getByTestId('presence-late'));
    expect(router.push).toHaveBeenCalledWith('/attendance-detail?filter=late');
  });
  it('a failure is its own: retry brings the numbers, the block next to it stands', async () => {
    mock.onGet('dashboard/tile-stats').replyOnce(500).onGet('dashboard/tile-stats').reply(200, { kelgan_tile_count: 7 });
    await show(role('hr'), ['presence', 'quick']);
    await fireEvent.press(await screen.findByText(t('common.retry')));
    expect(await screen.findByTestId('presence-main')).toHaveTextContent(/7/);
    expect(screen.getByTestId('card-quick')).toBeTruthy();
  });
});

describe('late today', () => {
  it('the longest delay first', async () => {
    mock.onGet('dashboard/late-employees').reply(200, [
      { employee_id: 1, late_minutes: 12, employee: { legal_name: 'Aliyev Bek' } },
      { employee_id: 2, late_minutes: 40, employee: { legal_name: 'Toshev Olim' } },
    ]);
    await show(role('hr'), ['late']);
    expect(await screen.findByTestId('card-late')).toHaveTextContent(/Toshev Olim.*40.*Aliyev Bek.*12/);
  });
  it('nobody is late — one quiet line', async () => {
    mock.onGet('dashboard/late-employees').reply(200, []);
    await show(role('hr'), ['late']);
    expect(await screen.findByText(t('dashboard.facts.lateNone'))).toBeTruthy();
  });
});

describe('chairman', () => {
  const chairman = role('ministr', { chairman_tasks_allowed: true });
  it('meetings left today; the rest of the plan is not repeated twice', async () => {
    mock.onGet(CHAIRMAN_TASKS).reply(200, [
      { id: 1, title: 'Haftalik yig‘ilish', start_time: null, task_date: today },
      { id: 2, title: 'Vazirlik', start_time: null, task_date: today },
    ]);
    await show(chairman, ['agenda', 'today']);
    expect(await screen.findByTestId('card-agenda')).toHaveTextContent(/Haftalik yig‘ilish/);
    expect(await screen.findByTestId('card-today')).toHaveTextContent(/Vazirlik/);
    expect(screen.getByTestId('card-today')).not.toHaveTextContent(/Haftalik/);
  });
  it('no meetings — said in words', async () => {
    mock.onGet(CHAIRMAN_TASKS).reply(200, []);
    await show(chairman, ['agenda']);
    expect(await screen.findByText(t('dashboard.facts.agendaEmpty'))).toBeTruthy();
  });
  it('no closed task: the share of tasks done in time is not invented', async () => {
    mock.onGet('dashboard/tile-stats').reply(200, { kelgan_tile_count: 7 });
    mock.onGet(MENU_BADGES).reply(200, { orders: 4, letters: 2 });
    await show(chairman, ['pulse']);
    await waitFor(() => expect(screen.getByTestId('pulse-orders')).toHaveTextContent(/4/));
    expect(screen.queryByTestId('pulse-ijro')).toBeNull();
  });
});

describe('deputy', () => {
  it('orders to sign: the number, the first ones, a tap opens the order', async () => {
    mock.onGet(ORDER_ACTS).reply(200, { items: [{ id: 31, category_rel: { id: 1, name: 'Mukofot' }, employee: { legal_name: 'Aliyev Bek' } }], total: 4 });
    await show(role('deputy'), ['signing']);
    expect(await screen.findByTestId('card-signing')).toHaveTextContent(/4/);
    await fireEvent.press(screen.getByTestId('signing-31'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/order-detail', params: { id: '31' } });
  });
  it('none waits', async () => {
    mock.onGet(ORDER_ACTS).reply(200, { items: [], total: 0 });
    await show(role('deputy'), ['signing']);
    expect(await screen.findByText(t('dashboard.facts.signingNone'))).toBeTruthy();
  });
});

describe('requests', () => {
  it('my unanswered one is shown, answered ones are not', async () => {
    mock.onGet(WORK_LEAVES).reply(200, [
      { id: 1, status: 'pending', start_date: `${today}T15:00:00`, end_date: `${today}T16:00:00` },
      { id: 2, status: 'approved', start_date: `${today}T15:00:00` },
    ]);
    await show(EMPLOYEE, ['request'], 'employee');
    expect(await screen.findByTestId('request-1')).toBeTruthy();
    expect(screen.queryByTestId('request-2')).toBeNull();
  });
  it('a way to ask for leave when the screen has no shortcuts', async () => {
    const first = await show(role('deputy'), ['leaves']);
    expect(await screen.findByTestId('home-leave-create')).toBeTruthy();
    await first.unmount();
    await show(role('deputy'), ['leaves', 'quick']);
    await screen.findByTestId('home-leaves-count');
    expect(screen.queryByTestId('home-leave-create')).toBeNull();
  });
});

describe('duty', () => {
  const doctor = { ...EMPLOYEE, is_doctor: true, medical_reception: false };
  const item = (id: number, status: string, legal_name: string) => ({ station_id: id, status, stations_done: 2, stations_total: 5, employee: { id: id * 10, legal_name } });
  it('doctor: the patient in the room, then the queue', async () => {
    mock.onGet(/medical.*queue/).reply(200, { campaign: { id: 1, name: 'X' }, items: [item(1, 'waiting', 'Aliyev Bek'), item(2, 'present', 'Toshev Olim')] });
    await show(doctor, ['doctor'], 'employee');
    expect(await screen.findByTestId('card-doctor')).toHaveTextContent(/Toshev Olim/);
    expect(screen.getByText('Bek')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('doctor-patient'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/doctor-patient', params: { id: '20' } });
  });
  it('nurse: how many are checked, who waits', async () => {
    mock.onGet(/health-checks/).reply(200, [
      { employee_id: 1, legal_name: 'Aliyev Bek', status: 'good' },
      { employee_id: 2, legal_name: 'Toshev Olim', status: null },
    ]);
    await show({ ...EMPLOYEE, nurse_branch_ids: [1] }, ['health'], 'employee');
    expect(await screen.findByTestId('health-home-card')).toHaveTextContent(/1 \/ 2/);
    expect(screen.getByText('Olim')).toBeTruthy();
    expect(screen.queryByText('Bek')).toBeNull();
  });
  it('sanatorium: arrivals and beds; a number the server did not send is not drawn', async () => {
    mock.onGet(/sanatorium/).reply(200, { today, roles: ['registrar'], stats: { arrivals_today: 6, total_beds: 100, occupied_beds: 75, free_beds: 25, in_house: 84 }, arrivals: [], departures: [] });
    await show({ ...EMPLOYEE, sanatorium_home: true, sanatorium_roles: ['registrar'] }, ['sanatorium'], 'employee');
    const card = await screen.findByTestId('sanatorium-home-card');
    expect(card).toHaveTextContent(/75%/);
    expect(card).not.toHaveTextContent(new RegExp(t('sanatorium.stats.new_requests')));
    await fireEvent.press(screen.getByTestId('san-arrive'));
    expect(router.push).toHaveBeenCalledWith('/sanatorium-arrive');
  });
});

it('master admin: sign-ups to approve and devices without connection', async () => {
  mock.onGet(REGISTRATIONS).reply(200, { items: [{}], total: 5 });
  mock.onGet(/hik-monitoring/).reply(200, { devices_offline: 2 });
  await show(MASTER, ['system']);
  await waitFor(() => expect(screen.getByTestId('system-registrations')).toHaveTextContent(/5/));
  await waitFor(() => expect(screen.getByTestId('system-terminals')).toHaveTextContent(/2/));
});

it('today: one source down, the other is still shown', async () => {
  mock.onGet(ZOOM_MEETINGS).reply(500);
  mock.onGet(/chronology/).reply(200, { items: [{ id: 4, title: 'Hisobot', days_left: 1 }], total: 1 });
  await show(EMPLOYEE, ['today'], 'employee');
  expect(await screen.findByTestId('today-t4')).toHaveTextContent(/Hisobot/);
});

it('news: the last few; the site has none — no block', async () => {
  mock.onGet(/company-news/).reply(200, { items: [{ id: 1, title: 'Yangi agregat', url: 'https://x.uz/1' }], total: 1 });
  const first = await show(EMPLOYEE, ['news'], 'employee');
  expect(await screen.findByTestId('home-news-1')).toBeTruthy();
  await first.unmount();
  mock.reset();
  await show(EMPLOYEE, ['news', 'quick'], 'employee');
  await waitFor(() => expect(screen.queryByTestId('home-block-news')).toBeNull());
});
