// «Xodimni to'liq ish kuniga o'tkazish» — a part-timer (0.75 / 0.5 / 0.25) moves to stavka 1 from
// the order's date (web v2 `features/temporders/FullTimeFields.tsx`, server full_time_order.py).

export type DayWindow = { start: string; end: string };

/** An employee's schedule as the server snapshots it; weekday 0 = Monday. */
export type ScheduleSnapshot = {
  stavka: number;
  working_hours_start: string | null;
  working_hours_end: string | null;
  lunch_start_time: string | null;
  lunch_end_time: string | null;
  working_days: number[] | null;
  weekly_schedule: Record<string, DayWindow> | null;
  weekly_schedule_alt: Record<string, DayWindow> | null;
};

export type AutomaticHours = Pick<
  ScheduleSnapshot,
  'working_hours_start' | 'working_hours_end' | 'lunch_start_time' | 'lunch_end_time' | 'working_days'
> & { source: 'department' | 'branch' | 'settings'; template_name: string | null };

/** Somebody the full-time order can be written for. */
export type PartTimeEmployee = {
  id: number;
  legal_name?: string | null;
  department_name?: string | null;
  job_position_name?: string | null;
  current: ScheduleSnapshot;
  automatic: AutomaticHours;
  /** An order for this person already waits for this date. */
  scheduled_from?: string | null;
};

export type ScheduleChange = { auto: boolean; from: ScheduleSnapshot; to: Partial<ScheduleSnapshot> | null };

export type TypedHours = { start: string; end: string; lunchStart: string; lunchEnd: string; days: number[] };

const WORK_WEEK = [0, 1, 2, 3, 4];
export const EMPTY_HOURS: TypedHours = { start: '', end: '', lunchStart: '', lunchEnd: '', days: WORK_WEEK };

export function hoursOf(s?: Partial<ScheduleSnapshot> | null): TypedHours {
  return {
    start: s?.working_hours_start ?? '',
    end: s?.working_hours_end ?? '',
    lunchStart: s?.lunch_start_time ?? '',
    lunchEnd: s?.lunch_end_time ?? '',
    days: s?.working_days?.length ? s.working_days : WORK_WEEK,
  };
}

export type HoursProblem = 'hoursRequired' | 'hoursOrder' | 'lunchBoth' | 'lunchInside' | 'daysRequired' | 'timeInvalid';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The first thing wrong with typed hours, or null. The server checks the same. */
export function hoursProblem(h: TypedHours): HoursProblem | null {
  if (!h.start || !h.end) return 'hoursRequired';
  if ([h.start, h.end, h.lunchStart, h.lunchEnd].some((v) => v && !TIME_RE.test(v))) return 'timeInvalid';
  if (h.end <= h.start) return 'hoursOrder';
  if (!h.lunchStart !== !h.lunchEnd) return 'lunchBoth';
  if (h.lunchStart && (h.lunchEnd <= h.lunchStart || h.lunchStart < h.start || h.lunchEnd > h.end)) return 'lunchInside';
  if (!h.days.length) return 'daysRequired';
  return null;
}

export const hoursBody = (h: TypedHours) => ({
  working_hours_start: h.start,
  working_hours_end: h.end,
  lunch_start_time: h.lunchStart || null,
  lunch_end_time: h.lunchEnd || null,
  working_days: h.days,
});

/** Weekday numbers (0 = Monday) → «Du–Ju» / «Du, Ch». */
export function formatDays(days: number[] | null | undefined, short: string[], everyDay: string): string {
  const d = [...new Set(days ?? [])].sort((a, b) => a - b);
  if (!d.length) return '';
  if (d.length === 7) return everyDay;
  const run = d.length > 2 && d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  return run ? `${short[d[0]]}–${short[d[d.length - 1]]}` : d.map((x) => short[x]).join(', ');
}

type Labels = { short: string[]; everyDay: string; twoWeekCycle: string; lunch?: (range: string) => string };

/** «09:00–13:00 · Du, Se» — the per-weekday map of a part-timer when there is one. */
export function describeSchedule(s: Partial<ScheduleSnapshot> | null | undefined, l: Labels): string {
  if (!s) return '';
  const map = Object.entries(s.weekly_schedule ?? {})
    .filter(([, w]) => w?.start && w?.end)
    .sort(([a], [b]) => Number(a) - Number(b));
  if (map.length) {
    const [, first] = map[0];
    const same = map.every(([, w]) => w.start === first.start && w.end === first.end);
    const text = same
      ? `${first.start}–${first.end} · ${formatDays(map.map(([d]) => Number(d)), l.short, l.everyDay)}`
      : map.map(([d, w]) => `${l.short[Number(d)]} ${w.start}–${w.end}`).join(', ');
    return s.weekly_schedule_alt && Object.keys(s.weekly_schedule_alt).length ? `${text} · ${l.twoWeekCycle}` : text;
  }
  if (!s.working_hours_start || !s.working_hours_end) return '';
  return [
    `${s.working_hours_start}–${s.working_hours_end}`,
    l.lunch && s.lunch_start_time && s.lunch_end_time ? l.lunch(`${s.lunch_start_time}–${s.lunch_end_time}`) : '',
    formatDays(s.working_days, l.short, l.everyDay),
  ]
    .filter(Boolean)
    .join(' · ');
}
