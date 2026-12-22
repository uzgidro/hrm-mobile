import type { ChairmanTask, User } from '@/types';
import type { ChronoRow, ZoomRow } from '../../faces/faceQueries';
import { TODAY_SHOWN, agendaOf, deskRows, ijroRate, percent, presenceOf, shiftMinutes, todayItems } from '../homeFacts';

const at = new Date(2026, 11, 22, 14, 20);
const employee = { id: 1, type: 'employee', employee: { id: 7 } } as unknown as User;
const hr = { id: 2, type: 'employee', employee: { id: 8, is_multi_org_user: true, multi_org_employee_role: 'hr' } } as unknown as User;

describe('presence', () => {
  it('counts against the people expected today', () =>
    expect(
      presenceOf({ total_employees_count: 200, counted_employees_count: 148, kelgan_tile_count: 134, late_employees_count: 9, absent_employees_count: 5 }),
    ).toEqual({ total: 148, arrived: 134, late: 9, absent: 5, pct: 91 }));
  it('an older server without that number: the whole staff', () =>
    expect(presenceOf({ total_employees_count: 10, kelgan_tile_count: 5 })).toMatchObject({ total: 10, pct: 50 }));
  it('no answer, a holiday — zeros, never NaN', () => {
    expect(presenceOf(undefined)).toEqual({ total: 0, arrived: 0, late: 0, absent: 0, pct: 0 });
    expect(percent(3, 0)).toBe(0);
    expect(percent(5, 3)).toBe(100);
  });
});

it('ijro: on time out of closed; nothing closed — no percentage', () => {
  expect(ijroRate({ done: 2, late_done: 1 })).toBe(67);
  expect(ijroRate({ done: 0, late_done: 4 })).toBe(0);
  expect(ijroRate({ done: 0, late_done: 0 })).toBeNull();
  expect(ijroRate(undefined)).toBeNull();
});

describe('what waits for me', () => {
  const badges = { orders: 4, letters: 2, leaves: 1, support: 0, projects: 0, fleet: 0, documents: 3 };
  const keys = (...a: Parameters<typeof deskRows>) => deskRows(...a).map((r) => `${r.key}:${r.count}`);
  it('one row per module with something in it', () => expect(keys(hr, badges, 5)).toEqual(['orders:4', 'letters:2', 'leaves:1', 'farCheckins:5']));
  it('what another block on the screen already says is not repeated', () =>
    expect(keys(hr, badges, 0, ['leaves', 'signing'])).toEqual(['letters:2']));
  it('a module the account may not open is not named', () => expect(keys(employee, badges, 5)).not.toContain('farCheckins:5'));
  it('nothing waits', () => {
    expect(deskRows(hr, undefined, undefined)).toEqual([]);
    expect(deskRows(hr, { orders: -1, letters: Number.NaN }, undefined)).toEqual([]);
  });
});

const meeting = (id: number, start_time?: string, end_time?: string) => ({ id, title: `M${id}`, start_time, end_time }) as unknown as ChairmanTask;

describe("the chairman's day", () => {
  it('the next meeting, what is left, what is over', () => {
    const a = agendaOf([meeting(3, '16:00', '17:00'), meeting(1, '09:00', '10:00'), meeting(4, '18:00'), meeting(2, '11:00', '14:20')], at);
    expect([a.next?.id, a.now, a.startsIn, a.rest.map((k) => k.id), a.done]).toEqual([3, false, 100, [4], 2]);
  });
  it('a meeting that is on now', () => {
    const a = agendaOf([meeting(1, '14:00', '15:00')], at);
    expect([a.next?.id, a.now, a.startsIn]).toEqual([1, true, null]);
  });
  it('one that starts this very minute has not passed', () => expect(agendaOf([meeting(1, '14:20')], at).now).toBe(true));
  it('no time given — stays ahead, after the timed ones', () =>
    expect(agendaOf([meeting(1), meeting(2, '15:00')], at)).toMatchObject({ next: { id: 2 }, done: 0 }));
  it('the day is over, or empty', () => {
    expect(agendaOf([meeting(1, '09:00', '10:00')], at)).toMatchObject({ next: null, done: 1 });
    expect(agendaOf([], at)).toEqual({ next: null, now: false, startsIn: null, rest: [], done: 0 });
  });
});

describe('my work today', () => {
  const zoom = [
    { id: 1, status: 'approved', topic: 'Haftalik', start_at: '2026-12-22T16:00:00' },
    { id: 2, status: 'approved', topic: 'Ertaga', start_at: '2026-12-23T09:00:00' },
    { id: 3, status: 'pending', topic: 'Sorov', start_at: '2026-12-22T10:00:00' },
    { id: 4, status: 'approved', topic: '', agenda: ' Uzoq \n yig‘ilish ', start_at: '2026-12-21T23:00:00', is_live: true },
  ] as ZoomRow[];
  const chrono = [
    { id: 1, title: 'Keyin', days_left: 9 },
    { id: 2, title: 'Ertaga', days_left: 1 },
    { id: 3, title: 'Kechikdi', delay_days: 2 },
    { id: 4, title: 'Juda kechikdi', delay_days: 12 },
  ] as ChronoRow[];
  it('meetings of today by the clock, then tasks by urgency', () => {
    const items = todayItems(zoom, chrono, [], at);
    expect(items.map((i) => i.title)).toEqual(['Haftalik', 'Uzoq yig‘ilish', 'Juda kechikdi', 'Kechikdi', 'Ertaga']);
    expect(items).toHaveLength(TODAY_SHOWN);
  });
  it('the agenda stands among the meetings', () =>
    expect(todayItems(zoom, [], [meeting(9, '15:00:00')], at).map((i) => i.key)).toEqual(['a9', 'z1', 'z4']));
  it('nothing planned', () => expect(todayItems()).toEqual([]));
});

it.each([['09:00', '18:00', 540], ['20:00:00', '08:00:00', 720], ['09:00', null, null], ['09:00', '09:00', null], ['x', '18:00', null]])(
  'shift %s–%s → %s',
  (a, b, want) => expect(shiftMinutes(a, b)).toBe(want),
);
