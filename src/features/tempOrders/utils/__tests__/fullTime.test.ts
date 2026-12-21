import { FULL_TIME_TYPE, buildCreateBody, buildUpdateBody, tempOrderRange, validateTempOrder, type TempOrderForm } from '../tempOrder';
import { describeSchedule, formatDays, hoursOf, hoursProblem, type TypedHours } from '../fullTime';

const hours: TypedHours = { start: '09:00', end: '18:00', lunchStart: '13:00', lunchEnd: '14:00', days: [0, 1, 2, 3, 4] };
const form: TempOrderForm = {
  employeeId: 7, type: FULL_TIME_TYPE, start: '2027-01-05', end: '', startTime: '', endTime: '', note: '', fullTimeHours: null,
};
const labels = { short: ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'], everyDay: 'Har kuni', twoWeekCycle: 'ikki haftalik', lunch: (r: string) => `tushlik ${r}` };

describe('full-time order: request bodies', () => {
  it('needs one date only; automatic hours are sent as null', () => {
    expect(validateTempOrder(form, false)).toBeNull();
    expect(buildCreateBody(form)).toEqual({
      employee_id: 7, type: FULL_TIME_TYPE, start_date: '2027-01-05', end_date: null, start_time: null, end_time: null, note: null, full_time_schedule: null,
    });
  });
  it('typed hours go in the body; an empty lunch is null', () => {
    expect(buildCreateBody({ ...form, fullTimeHours: { ...hours, lunchStart: '', lunchEnd: '' } }).full_time_schedule).toEqual({
      working_hours_start: '09:00', working_hours_end: '18:00', lunch_start_time: null, lunch_end_time: null, working_days: [0, 1, 2, 3, 4],
    });
  });
  it('other types never carry the schedule', () => {
    expect(buildCreateBody({ ...form, type: 'kasal', end: '2027-01-06' })).not.toHaveProperty('full_time_schedule');
  });
  it('edit: date and hours until it applies, afterwards only the note', () => {
    expect(buildUpdateBody(form)).toEqual({ start_date: '2027-01-05T00:00:00', end_date: '2027-01-05T23:59:59', full_time_schedule: null, description: null });
    expect(buildUpdateBody({ ...form, locked: true, note: ' izoh ' })).toEqual({ description: 'izoh' });
  });
  it('a list row shows one date, no day count', () => {
    expect(tempOrderRange({ type: FULL_TIME_TYPE, start_date: '2027-01-05T00:00:00', end_date: '2027-01-05T23:59:59' })).toEqual({ text: '05.01.2027', days: null, open: false });
  });
});

describe('full-time order: typed hours', () => {
  it.each([
    [{}, null],
    [{ lunchStart: '', lunchEnd: '' }, null],
    [{ start: '' }, 'hoursRequired'],
    [{ start: '9:00' }, 'timeInvalid'],
    [{ end: '09:00' }, 'hoursOrder'],
    [{ lunchEnd: '' }, 'lunchBoth'],
    [{ lunchStart: '08:00' }, 'lunchInside'],
    [{ lunchEnd: '19:00' }, 'lunchInside'],
    [{ days: [] }, 'daysRequired'],
  ])('%j → %s', (patch, want) => expect(hoursProblem({ ...hours, ...patch })).toBe(want));
  it('reads a snapshot', () =>
    expect(hoursOf({ working_hours_start: '09:00', working_hours_end: '18:00', lunch_start_time: '13:00', lunch_end_time: '14:00', working_days: [0, 1, 2, 3, 4] })).toEqual(hours));
});

describe('schedule in words', () => {
  it('day runs', () => {
    expect(formatDays([4, 0, 1, 2, 3], labels.short, labels.everyDay)).toBe('Du–Ju');
    expect(formatDays([0, 2], labels.short, labels.everyDay)).toBe('Du, Ch');
    expect(formatDays([0, 1, 2, 3, 4, 5, 6], labels.short, labels.everyDay)).toBe('Har kuni');
  });
  it('plain hours, per-day map, two-week cycle', () => {
    expect(describeSchedule({ working_hours_start: '09:00', working_hours_end: '18:00', lunch_start_time: '13:00', lunch_end_time: '14:00', working_days: [0, 1, 2, 3, 4] }, labels)).toBe('09:00–18:00 · tushlik 13:00–14:00 · Du–Ju');
    const map = { '0': { start: '09:00', end: '13:00' }, '2': { start: '09:00', end: '13:00' } };
    expect(describeSchedule({ weekly_schedule: map, weekly_schedule_alt: map }, labels)).toBe('09:00–13:00 · Du, Ch · ikki haftalik');
    expect(describeSchedule({ weekly_schedule: { ...map, '3': { start: '14:00', end: '18:00' } } }, labels)).toBe('Du 09:00–13:00, Ch 09:00–13:00, Pa 14:00–18:00');
    expect(describeSchedule(null, labels)).toBe('');
  });
});
