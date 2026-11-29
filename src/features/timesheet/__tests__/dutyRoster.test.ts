import MockAdapter from 'axios-mock-adapter';
import { AxiosError } from 'axios';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/api/errors';
import { NAVBATCHILIK_GROUPS, NAVBATCHILIK_GROUP_FILL_MONTH, WORK_SCHEDULE_DAYS_BULK } from '@/api/urls';
import type { DutyBlockedDay, NavbatchilikShift, WorkScheduleDay } from '@/types';
import {
  blockedCellAction, blockedCode, blockedDayMap, blockedLabelKey, buildAutoFillPlan, dutyCellPayload,
  nextDutyCellState, shiftStandsOn, toSeconds,
} from '../duty';
import {
  THREE_SHIFT_PRESET, buildGroupBody, emptyGroupForm, groupToForm, isValidClock, lunchOutside,
  maskClockInput, shiftHours, toggleShiftWeekday, validateGroupForm,
} from '../dutyGroupForm';
import { ALL_SHIFTS, buildFillMonthBody, fillDefaults, skippedByRules, type FillResult } from '../dutyFill';
import { bulkScheduleDays, fillGroupMonth, saveNavbatchilikGroup } from '../api/mutations';

let mock: MockAdapter;
beforeEach(() => { mock = new MockAdapter(apiClient); });
afterEach(() => mock.restore());

const day = (id: number, emp: number, date: string, extra: Partial<WorkScheduleDay> = {}): WorkScheduleDay => ({
  id, employee_id: emp, schedule_date: date, ...extra,
});

describe('blocked days', () => {
  it('maps calendar keys to tabel codes and × for away / unknown', () => {
    expect(blockedCode('annual_leave')).toBe('OT');
    expect(blockedCode('sick_leave')).toBe('B');
    expect(blockedCode('business_trip')).toBe('K');
    expect(blockedCode('dekret')).toBe('DT');
    expect(blockedCode('unpaid_leave')).toBe('BS');
    expect(blockedCode('dismissed')).toBe('O');
    expect(blockedCode('away')).toBe('×');
    expect(blockedCode('whatever')).toBe('×');
    expect(blockedLabelKey('away')).toBe('dutyRoster.awayOrder');
    expect(blockedLabelKey('annual_leave')).toBe('timesheet.codeAnnualLeave');
  });

  it('keys by employee and date', () => {
    const list: DutyBlockedDay[] = [{ employee_id: 5, date: '2026-12-03', reason: 'sick_leave' }];
    expect(blockedDayMap(list)['5_2026-12-03']?.reason).toBe('sick_leave');
  });

  it('a blocked cell may only be cleared when a working shift already sits on it', () => {
    expect(blockedCellAction(undefined)).toBe('locked');
    expect(blockedCellAction(day(1, 5, '2026-12-03', { is_day_off: true }))).toBe('locked');
    expect(blockedCellAction(day(1, 5, '2026-12-03', { schedule_type: 'I' }))).toBe('clear');
  });
});

describe('shift weekdays + lunch in the cell cycle', () => {
  const shifts: NavbatchilikShift[] = [
    { name: 'I', start: '09:00', end: '18:00', lunch_start: '13:00', lunch_end: '14:00' },
    { name: 'II', start: '18:00', end: '03:00', weekdays: [5, 6] }, // weekends only
  ];

  it('shiftStandsOn: empty = every day, otherwise the listed weekdays (0=Mon)', () => {
    expect(shiftStandsOn(shifts[0], '2026-12-02')).toBe(true);
    expect(shiftStandsOn(shifts[1], '2026-12-02')).toBe(false); // Wednesday
    expect(shiftStandsOn(shifts[1], '2026-12-05')).toBe(true); // Saturday
  });

  it('cycling skips a shift that does not stand that day', () => {
    // Wed: empty -> I -> (II skipped) -> Dam -> clear
    const a1 = nextDutyCellState(undefined, shifts, true, '2026-12-02');
    expect(a1).toMatchObject({ kind: 'assign', shiftName: 'I', lunchStart: '13:00', lunchEnd: '14:00' });
    const a2 = nextDutyCellState(day(1, 5, '2026-12-02', { schedule_type: 'I' }), shifts, true, '2026-12-02');
    expect(a2).toMatchObject({ kind: 'assign', isDayOff: true, lunchStart: null });
    // Saturday: I -> II
    const a3 = nextDutyCellState(day(1, 5, '2026-12-05', { schedule_type: 'I' }), shifts, true, '2026-12-05');
    expect(a3).toMatchObject({ shiftName: 'II' });
  });

  it('without a date the cycle is unchanged', () => {
    const a = nextDutyCellState(day(1, 5, '2026-12-02', { schedule_type: 'I' }), shifts, false);
    expect(a).toMatchObject({ kind: 'assign', shiftName: 'II' });
  });

  it('dutyCellPayload writes the lunch as HH:MM:SS and stamps the group', () => {
    const action = nextDutyCellState(undefined, shifts, true, '2026-12-02');
    expect(dutyCellPayload(5, '2026-12-02', action, 9)).toEqual({
      employee_id: 5, schedule_date: '2026-12-02', schedule_type: 'I',
      working_hours_start: '09:00:00', working_hours_end: '18:00:00',
      lunch_start_time: '13:00:00', lunch_end_time: '14:00:00',
      is_day_off: false, roster_group_id: 9,
    });
  });

  it('department cells send no lunch and no group', () => {
    const p = dutyCellPayload(5, '2026-12-02', { kind: 'assign', shiftName: 'day', start: '09:00', end: '21:00' }, null);
    expect(p.lunch_start_time).toBeNull();
    expect('roster_group_id' in p).toBe(false);
  });

  it('toSeconds', () => {
    expect(toSeconds('09:00')).toBe('09:00:00');
    expect(toSeconds('09:00:00')).toBe('09:00:00');
    expect(toSeconds(null)).toBeNull();
  });
});

describe('buildAutoFillPlan', () => {
  // 2026-12-01 is a Tuesday; take the week Mon 2026-11-30 .. Sun 2026-12-06.
  const days = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
  const noRandom = () => 0.99; // keeps the member order stable

  it('fills `headcount` slots per shift per day and never double-books a person', () => {
    const plan = buildAutoFillPlan({
      memberIds: [1, 2, 3, 4], days: days.slice(0, 2), dayMap: {}, blocked: {},
      shifts: [{ name: 'I', start: '09:00', end: '18:00', headcount: 2 }, { name: 'II', start: '18:00', end: '03:00' }],
      weekdays: [0, 1, 2, 3, 4], groupId: 7, random: noRandom,
    });
    // per day: I x2 + II x1 = 3 people
    expect(plan.filter((r) => r.schedule_date === '2026-11-30')).toHaveLength(3);
    expect(plan.filter((r) => r.schedule_date === '2026-11-30' && r.schedule_type === 'I')).toHaveLength(2);
    for (const d of days.slice(0, 2)) {
      const ids = plan.filter((r) => r.schedule_date === d).map((r) => r.employee_id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    expect(plan.every((r) => r.roster_group_id === 7)).toBe(true);
  });

  it('only on group weekdays and on the shift\'s own weekdays', () => {
    const plan = buildAutoFillPlan({
      memberIds: [1, 2], days, dayMap: {}, blocked: {},
      shifts: [{ name: 'I', start: '09:00', end: '18:00' }, { name: 'W', start: '09:00', end: '18:00', weekdays: [5] }],
      weekdays: [0, 5, 6], random: noRandom,
    });
    const dates = new Set(plan.map((r) => r.schedule_date));
    expect([...dates].sort()).toEqual(['2026-11-30', '2026-12-05', '2026-12-06']);
    // shift W stands on Saturday only
    expect(plan.filter((r) => r.schedule_type === 'W').map((r) => r.schedule_date)).toEqual(['2026-12-05']);
  });

  it('skips blocked members, writes the lunch, leaves existing marks alone', () => {
    const plan = buildAutoFillPlan({
      memberIds: [1, 2], days: ['2026-12-01'],
      dayMap: {},
      blocked: blockedDayMap([{ employee_id: 1, date: '2026-12-01', reason: 'annual_leave' }]),
      shifts: [{ name: 'I', start: '09:00', end: '18:00', lunch_start: '13:00', lunch_end: '14:00' }],
      weekdays: [1], random: noRandom,
    });
    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({ employee_id: 2, lunch_start_time: '13:00:00', lunch_end_time: '14:00:00' });

    // The slot is already taken by an existing mark -> nothing to add.
    const full = buildAutoFillPlan({
      memberIds: [1, 2], days: ['2026-12-01'],
      dayMap: { '1_2026-12-01': day(1, 1, '2026-12-01', { schedule_type: 'I' }) },
      blocked: {}, shifts: [{ name: 'I', start: '09:00', end: '18:00' }], weekdays: [1], random: noRandom,
    });
    expect(full).toHaveLength(0);
  });

  it('balances load: existing duties count', () => {
    const plan = buildAutoFillPlan({
      memberIds: [1, 2], days: ['2026-12-01', '2026-12-02'],
      dayMap: { '1_2026-12-01': day(1, 1, '2026-12-01', { schedule_type: 'I' }) },
      blocked: {}, shifts: [{ name: 'I', start: '09:00', end: '18:00' }], weekdays: [1, 2], random: noRandom,
    });
    // 12-01 is taken; on 12-02 member 2 (load 0) is chosen over member 1 (load 1).
    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({ employee_id: 2, schedule_date: '2026-12-02' });
  });

  it('department mode fills K and T slots without lunch or group', () => {
    const plan = buildAutoFillPlan({ memberIds: [1, 2], days: ['2026-12-01'], dayMap: {}, blocked: {}, random: noRandom });
    expect(plan.map((r) => r.schedule_type).sort()).toEqual(['day', 'night']);
    expect(plan.every((r) => r.lunch_start_time === null && !('roster_group_id' in r))).toBe(true);
  });
});

describe('group form', () => {
  it('validates names, weekdays, shift length, lunch and members', () => {
    const f = emptyGroupForm();
    expect(validateGroupForm(f)).toBe('nameRequired');
    f.name = 'A';
    expect(validateGroupForm(f)).toBe('weekdaysRequired');
    f.weekdays = [0];
    f.shifts = [{ name: 'I', start: '09:00', end: '09:00' }];
    expect(validateGroupForm(f)).toBe('shiftTimeInvalid');
    f.shifts = [{ name: 'I', start: '09:00', end: '18:00', lunch_start: '13:00' }];
    expect(validateGroupForm(f)).toBe('lunchInvalid');
    f.shifts = [{ name: 'I', start: '09:00', end: '18:00', lunch_start: '19:00', lunch_end: '20:00' }];
    expect(validateGroupForm(f)).toBe('lunchInvalid');
    f.shifts = [{ name: 'I', start: '09:00', end: '18:00', lunch_start: '13:00', lunch_end: '14:00' }];
    expect(validateGroupForm(f)).toBe('membersRequired');
    f.deptIds = [3];
    expect(validateGroupForm(f)).toBeNull();
  });

  it('night shift lunch may be after midnight; the 3-shift preset is valid', () => {
    expect(lunchOutside({ start: '18:00', end: '03:00', lunch_start: '22:00', lunch_end: '23:00' })).toBe(false);
    expect(lunchOutside({ start: '18:00', end: '03:00', lunch_start: '00:30', lunch_end: '01:30' })).toBe(false);
    expect(lunchOutside({ start: '18:00', end: '03:00', lunch_start: '04:00', lunch_end: '05:00' })).toBe(true);
    expect(THREE_SHIFT_PRESET.map((s) => shiftHours(s))).toEqual([8, 8, 14]);
    expect(THREE_SHIFT_PRESET[1]).toMatchObject({ name: 'II', start: '18:00', end: '03:00', lunch_start: '22:00', lunch_end: '23:00' });
  });

  it('builds the request body with headcount clamped and empty lunch/weekdays as null', () => {
    const f = emptyGroupForm();
    Object.assign(f, { name: ' Smena ', weekdays: [0, 1], deptIds: [3], rules: { fill_mode: 'rotate', min_rest_hours: 12 } });
    f.shifts = [
      { name: 'I', start: '09:00', end: '18:00', headcount: 99, lunch_start: '', lunch_end: '', weekdays: [] },
      { name: '  ', start: '00:00', end: '01:00' },
    ];
    expect(buildGroupBody(f, 4)).toEqual({
      name: 'Smena', weekdays: [0, 1],
      shifts: [{ name: 'I', start: '09:00', end: '18:00', headcount: 50, lunch_start: null, lunch_end: null, weekdays: null }],
      is_active: true, employee_ids: [], department_ids: [3], viewer_ids: [],
      members_can_edit: true, affects_attendance: true,
      rules: { fill_mode: 'rotate', min_rest_hours: 12 }, organization_branch_id: 4,
    });
  });

  it('groupToForm round-trips the server shape', () => {
    const f = groupToForm({
      id: 1, name: 'G', weekdays: [0], shifts: [{ name: 'I', start: '09:00', end: '18:00' }],
      employees: [{ id: 5 }] as never, departments: [{ id: 2 }], viewers: [{ id: 9 }],
      is_active: false, members_can_edit: false, affects_attendance: false, rules: { fill_mode: 'all_weekly' },
    });
    expect(f).toMatchObject({ memberIds: [5], deptIds: [2], viewerIds: [9], active: false, membersCanEdit: false, affectsAttendance: false });
  });

  it('toggleShiftWeekday: all group days picked = no limit', () => {
    const sh: NavbatchilikShift = { name: 'I', weekdays: null };
    expect(toggleShiftWeekday(sh, [0, 1, 2], 1)).toEqual([0, 2]);
    expect(toggleShiftWeekday({ ...sh, weekdays: [0, 2] }, [0, 1, 2], 1)).toBeNull();
  });

  it('masks clock input', () => {
    expect(maskClockInput('930')).toBe('93:0');
    expect(maskClockInput('0930')).toBe('09:30');
    expect(maskClockInput('9a')).toBe('9');
    expect(isValidClock('24:00')).toBe(true);
    expect(isValidClock('24:30')).toBe(false);
    expect(isValidClock('09:75')).toBe(false);
    expect(isValidClock('')).toBe(true);
  });
});

describe('fill-month', () => {
  it('body: all shifts = null shift_index', () => {
    expect(buildFillMonthBody('2026-12', 'rotate', ALL_SHIFTS, false)).toEqual({
      month: '2026-12', mode: 'rotate', shift_index: null, apply: false,
    });
    expect(buildFillMonthBody('2026-12', 'copy_previous', 1, true)).toMatchObject({ shift_index: 1, apply: true });
  });

  it('defaults follow the group rule and shift count', () => {
    expect(fillDefaults({ rules: { fill_mode: 'all_weekly' }, shifts: [{}] })).toEqual({ mode: 'all_weekly', shift: 0 });
    expect(fillDefaults({ rules: null, shifts: [{}, {}] })).toEqual({ mode: 'rotate', shift: ALL_SHIFTS });
  });

  it('counts the slots left empty by rules', () => {
    const r: FillResult = {
      items: [], writable: 0,
      skipped: [{ date: 'a', reason: 'has_duty' }, { date: 'b', reason: 'rules' }, { date: 'c', reason: 'no_candidate' }],
    };
    expect(skippedByRules(r)).toBe(2);
  });

  it('POSTs preview then apply to fill-month', async () => {
    const bodies: unknown[] = [];
    mock.onPost(NAVBATCHILIK_GROUP_FILL_MONTH(9)).reply((cfg) => {
      bodies.push(JSON.parse(cfg.data));
      return [200, { items: [], skipped: [], writable: 3, written: 3 }];
    });
    await fillGroupMonth(9, '2026-12', 'rotate', ALL_SHIFTS, false);
    const res = await fillGroupMonth(9, '2026-12', 'rotate', ALL_SHIFTS, true);
    expect(bodies).toEqual([
      { month: '2026-12', mode: 'rotate', shift_index: null, apply: false },
      { month: '2026-12', mode: 'rotate', shift_index: null, apply: true },
    ]);
    expect(res.written).toBe(3);
  });

  it('bulk posts the rows; group save POSTs new and PUTs existing', async () => {
    mock.onPost(WORK_SCHEDULE_DAYS_BULK).reply(200, { count: 2 });
    await expect(bulkScheduleDays([{ employee_id: 1, schedule_date: '2026-12-01' }])).resolves.toEqual({ count: 2 });
    mock.onPost(NAVBATCHILIK_GROUPS).reply(200, { id: 1 });
    mock.onPut(new RegExp('navbatchilik-groups/4$')).reply(200, { id: 4 });
    await expect(saveNavbatchilikGroup(null, { name: 'x' })).resolves.toEqual({ id: 1 });
    await expect(saveNavbatchilikGroup(4, { name: 'x' })).resolves.toEqual({ id: 4 });
  });
});

describe('roster_day_blocked error', () => {
  it('is translated with its params', () => {
    const err = new AxiosError('x', '422', undefined, undefined, {
      status: 422, statusText: '', headers: {}, config: {} as never,
      data: { code: 'roster_day_blocked', params: { name: 'Ali', date: '2026-12-03', reason: 'annual_leave' } },
    });
    expect(getApiErrorMessage(err)).toBe('Ali: 2026-12-03 kuni buyruq yoki ta’til bor — smena qo‘yib bo‘lmaydi');
  });
});
