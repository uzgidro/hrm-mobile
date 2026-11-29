import type { DutyBlockedDay, NavbatchilikShift, WorkScheduleDay } from '@/types';
import dayjs from 'dayjs';
import { trimTime, timeRange } from '@/utils/timeText';
import type { ThemeColors } from '@/theme/palettes';

// ─────────────────────────────────────────────────────────────────────────────
// "Мои дежурства" (navbatchilik) — pure helpers for the duty screen.
//
// The shift NAME codes (dept mode 'K'/'T'/'D', group mode custom names) are
// backend contract values and are NOT translated. Duty days are editable: a
// group member may assign/clear their group's days by tapping a grid cell
// (see api/mutations.ts + nextDutyCellState below), mirroring the web
// NavbatchilikGrid — the backend authorizes writes per group membership.
// ─────────────────────────────────────────────────────────────────────────────

type DutyColorKey = 'primaryLight' | 'warning' | 'success' | 'error' | 'textMuted';

// Stable color per shift position (mirrors the web grid coloring shifts 1..N
// by index). Cycles when a group has more shifts than slots.
const SHIFT_COLOR_CYCLE: DutyColorKey[] = ['primaryLight', 'warning', 'success', 'error'];
export function shiftColorKey(index: number): DutyColorKey {
  if (index < 0) return 'textMuted';
  return SHIFT_COLOR_CYCLE[index % SHIFT_COLOR_CYCLE.length];
}
export function shiftColor(index: number, c: ThemeColors): string {
  return c[shiftColorKey(index)];
}

// Time helpers moved to `@/utils/timeText` (shared with dashboard/employees);
// re-exported so existing imports keep working.
export { trimTime, timeRange };

interface DutyDayMeta {
  /** shift name to display ('K'/'T'/custom); null for a day off */
  label: string | null;
  isDayOff: boolean;
  /** 'HH:MM – HH:MM' or '' */
  time: string;
}

export function dutyDayMeta(d: WorkScheduleDay): DutyDayMeta {
  if (d.is_day_off) return { label: null, isDayOff: true, time: '' };
  return {
    label: d.schedule_type || null,
    isDayOff: false,
    time: timeRange(d.working_hours_start, d.working_hours_end),
  };
}

// Sort by date ascending; when the backend holds duplicate rows for a date
// (edited assignments), the highest id (latest write) wins.
export function sortScheduleDays(days: WorkScheduleDay[]): WorkScheduleDay[] {
  const byDate = new Map<string, WorkScheduleDay>();
  for (const d of days) {
    const prev = byDate.get(d.schedule_date);
    if (!prev || d.id > prev.id) byDate.set(d.schedule_date, d);
  }
  return [...byDate.values()].sort((a, b) => a.schedule_date.localeCompare(b.schedule_date));
}

// Backend weekdays are Monday=0..Sunday=6; dayjs weekday names index Sunday=0.
// Convert for weekdayNameShort().
export function backendWeekdayToDayjs(w: number): number {
  return (w + 1) % 7;
}

// The shift's index within its group (for stable coloring of day rows whose
// schedule_type matches a group shift). -1 when not found.
export function shiftIndexIn(shifts: NavbatchilikShift[] | null | undefined, name?: string | null): number {
  if (!shifts || !name) return -1;
  return shifts.findIndex((s) => s.name === name);
}

// ── "Дежурства других" — whole-group schedule (member × day) ──────────────────

/** A group's duty days keyed `${employee_id}_${schedule_date}`, dedup by highest
 *  id per (employee, date) — mirrors the web NavbatchilikGrid's scheduleMap. */
export function scheduleDayMap(days: WorkScheduleDay[]): Record<string, WorkScheduleDay> {
  const map: Record<string, WorkScheduleDay> = {};
  for (const d of days) {
    const key = `${d.employee_id}_${d.schedule_date}`;
    const prev = map[key];
    if (!prev || d.id > prev.id) map[key] = d;
  }
  return map;
}

/** One employee's duty days out of a group's flat list, deduped + date-sorted. */
export function daysForEmployee(days: WorkScheduleDay[], employeeId: number): WorkScheduleDay[] {
  return sortScheduleDays(days.filter((d) => d.employee_id === employeeId));
}

// ── Shift-cycle cell interaction ────────────────────────────────────────────────

export interface DutyCellAction {
  kind: 'assign' | 'clear' | 'noop';
  shiftName?: string | null;
  isDayOff?: boolean;
  start?: string | null;
  end?: string | null;
  /** The shift's lunch break ('HH:MM'); written into the cell so attendance can subtract it. */
  lunchStart?: string | null;
  lunchEnd?: string | null;
}

/** 'HH:MM' -> 'HH:MM:SS' (what the schedule-day API stores); null stays null. */
export function toSeconds(v?: string | null): string | null {
  if (!v) return null;
  return v.length === 5 ? `${v}:00` : v;
}

/** Backend weekday (0=Mon..6=Sun) of an ISO date. */
export function backendWeekdayOf(dateStr: string): number {
  return (dayjs(dateStr).day() + 6) % 7;
}

/** A shift limited to some weekdays has no slot on the others; empty/null = every group day. */
export function shiftStandsOn(shift: NavbatchilikShift | undefined, dateStr: string): boolean {
  if (!shift) return false;
  if (!shift.weekdays?.length) return true;
  return shift.weekdays.includes(backendWeekdayOf(dateStr));
}

// The tap cycle for a duty-grid cell, mirroring the web handleGroupCellClick:
// empty → shift[0] → … → shift[N-1] → (Dam, when groupHasDam) → clear. The web
// includes the Dam (day-off) step unconditionally for any group with shifts, so
// the caller passes groupHasDam = shifts.length >= 1. `current.is_day_off` is
// the Dam state (index === shifts.length). With `dateStr`, shifts that do not
// stand on that weekday are skipped (per-shift weekdays).
export function nextDutyCellState(
  current: WorkScheduleDay | undefined,
  shifts: NavbatchilikShift[] | null | undefined,
  groupHasDam: boolean,
  dateStr?: string,
): DutyCellAction {
  if (!shifts || shifts.length === 0) return { kind: 'noop' };
  const damState = shifts.length; // index reserved for Dam
  const curState = current
    ? current.is_day_off
      ? damState
      : shiftIndexIn(shifts, current.schedule_type)
    : -1;
  const lastState = groupHasDam ? damState : shifts.length - 1;
  let next = curState + 1;
  // Skip shifts that do not stand on this weekday.
  while (dateStr && next <= lastState && next < damState && !shiftStandsOn(shifts[next], dateStr)) next += 1;
  if (next > lastState) return { kind: 'clear' };
  if (groupHasDam && next === damState) {
    return { kind: 'assign', shiftName: null, isDayOff: true, start: null, end: null, lunchStart: null, lunchEnd: null };
  }
  const sh = shifts[next];
  return {
    kind: 'assign',
    shiftName: sh.name ?? 'navbat',
    isDayOff: false,
    start: sh.start ?? null,
    end: sh.end ?? null,
    lunchStart: sh.lunch_start ?? null,
    lunchEnd: sh.lunch_end ?? null,
  };
}

/** Body of a schedule-day write for one cell. Group boards stamp `roster_group_id`
 *  and carry the shift's lunch; department K/T/D cells send no lunch. */
export function dutyCellPayload(
  employeeId: number,
  dateStr: string,
  action: DutyCellAction,
  groupId?: number | null,
) {
  return {
    employee_id: employeeId,
    schedule_date: dateStr,
    schedule_type: action.shiftName ?? null,
    working_hours_start: toSeconds(action.start),
    working_hours_end: toSeconds(action.end),
    lunch_start_time: toSeconds(action.lunchStart),
    lunch_end_time: toSeconds(action.lunchEnd),
    is_day_off: action.isDayOff ?? false,
    ...(groupId ? { roster_group_id: groupId } : {}),
  };
}

// ── Blocked days (an order or a leave takes the member's day) ──────────────────

// Calendar key → short tabel code shown in the locked cell (web CAL_SHORT) and
// the label key of the reason. `away` (non-managers) and unknown keys read as ×.
const BLOCK_SHORT: Record<string, string> = {
  sick_leave: 'B',
  annual_leave: 'OT',
  business_trip: 'K',
  dekret: 'DT',
  unpaid_leave: 'BS',
  dismissed: 'O',
};
const BLOCK_LABEL: Record<string, string> = {
  sick_leave: 'timesheet.codeSickLeave',
  annual_leave: 'timesheet.codeAnnualLeave',
  business_trip: 'timesheet.codeBusinessTrip',
  dekret: 'timesheet.codeDekret',
  unpaid_leave: 'timesheet.codeUnpaidLeave',
  dismissed: 'timesheet.codeDismissed',
};

export function blockedCode(reason: string): string {
  return BLOCK_SHORT[reason] ?? '×';
}
/** i18n key of the human reason ('away' / unknown → the generic order-or-leave text). */
export function blockedLabelKey(reason: string): string {
  return BLOCK_LABEL[reason] ?? 'dutyRoster.awayOrder';
}

/** Blocked days keyed `${employee_id}_${date}` (same keys as scheduleDayMap). */
export function blockedDayMap(days: DutyBlockedDay[]): Record<string, DutyBlockedDay> {
  const map: Record<string, DutyBlockedDay> = {};
  for (const d of days) map[`${d.employee_id}_${d.date}`] = d;
  return map;
}

/**
 * What a tap does on a blocked cell: an order always wins over the roster, so
 * the cell cannot be given a shift. A WORKING shift written before the order
 * may still be cleared; everything else is locked (the caller shows the reason).
 */
export function blockedCellAction(entry: WorkScheduleDay | undefined): 'clear' | 'locked' {
  return entry && !entry.is_day_off && entry.id != null ? 'clear' : 'locked';
}

// ── Local month auto-fill (members of a self-run group, department boards) ────

type SlotKey = number | 'day' | 'night';
export interface AutoFillInput {
  memberIds: number[];
  /** Every date of the month, 'YYYY-MM-DD'. */
  days: string[];
  dayMap: Record<string, WorkScheduleDay>;
  blocked: Record<string, DutyBlockedDay>;
  /** Group mode when non-empty; department K/T mode otherwise. */
  shifts?: NavbatchilikShift[] | null;
  /** Group weekdays (0=Mon..6=Sun); empty/null = every day. */
  weekdays?: number[] | null;
  groupId?: number | null;
  /** Injectable for tests; defaults to Math.random. */
  random?: () => number;
}

function shuffled<T>(arr: T[], rnd: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Which group shift a stored row represents: by name, then by times; an
 *  unmatched working row still counts as shift 0 rather than vanishing. */
function entryShiftIndex(shifts: NavbatchilikShift[], e: WorkScheduleDay): number {
  const byName = shiftIndexIn(shifts, e.schedule_type);
  if (byName >= 0) return byName;
  const t = (v?: string | null) => (v ? v.slice(0, 5) : '');
  const byTime = shifts.findIndex((s) => t(s.start) === t(e.working_hours_start) && t(s.end) === t(e.working_hours_end));
  return byTime >= 0 ? byTime : 0;
}

/**
 * Fill the EMPTY cells only, spread evenly. Existing marks are never touched but
 * count as load; nobody gets two duties a day; blocked (order/leave) days are
 * skipped; each shift gets `headcount` slots a day (default 1) and only on the
 * weekdays it stands. Each slot goes to the least-loaded member, ties broken by
 * who has been off duty longest, then by the shuffled order.
 */
export function buildAutoFillPlan(input: AutoFillInput) {
  const { memberIds, days, dayMap, blocked, groupId } = input;
  const rnd = input.random ?? Math.random;
  const shifts = input.shifts ?? [];
  const groupMode = shifts.length > 0;
  const wd = input.weekdays?.length ? new Set(input.weekdays) : null;

  const load = new Map<number, number>();
  const lastDuty = new Map<number, string>();
  memberIds.forEach((id) => { load.set(id, 0); lastDuty.set(id, ''); });
  const busy = new Map<string, Set<number>>();
  const taken = new Map<string, number>(); // `${date}_${slot}` → people already on it
  days.forEach((d) => busy.set(d, new Set()));

  for (const id of memberIds) {
    for (const d of days) {
      if (blocked[`${id}_${d}`]) busy.get(d)!.add(id);
      const e = dayMap[`${id}_${d}`];
      if (!e) continue;
      busy.get(d)!.add(id);
      if (e.is_day_off) continue;
      const slot: SlotKey = groupMode ? entryShiftIndex(shifts, e) : e.schedule_type === 'night' ? 'night' : 'day';
      taken.set(`${d}_${slot}`, (taken.get(`${d}_${slot}`) ?? 0) + 1);
      load.set(id, (load.get(id) ?? 0) + 1);
      if (d > (lastDuty.get(id) ?? '')) lastDuty.set(id, d);
    }
  }

  const slots: { date: string; slot: SlotKey }[] = [];
  for (const d of days) {
    if (groupMode) {
      if (wd && !wd.has(backendWeekdayOf(d))) continue;
      shifts.forEach((sh, i) => {
        if (!shiftStandsOn(sh, d)) return;
        const missing = Math.max(1, sh.headcount ?? 1) - (taken.get(`${d}_${i}`) ?? 0);
        for (let k = 0; k < missing; k += 1) slots.push({ date: d, slot: i });
      });
    } else {
      (['day', 'night'] as const).forEach((c) => { if (!taken.get(`${d}_${c}`)) slots.push({ date: d, slot: c }); });
    }
  }

  const order = shuffled(memberIds, rnd);
  const plan: ReturnType<typeof dutyCellPayload>[] = [];
  for (const { date, slot } of slots) {
    const busySet = busy.get(date)!;
    let pick: { id: number; load: number; last: string } | null = null;
    for (const id of order) {
      if (busySet.has(id)) continue;
      const l = load.get(id) ?? 0;
      const last = lastDuty.get(id) ?? '';
      if (!pick || l < pick.load || (l === pick.load && last < pick.last)) pick = { id, load: l, last };
    }
    if (!pick) continue;
    busySet.add(pick.id);
    load.set(pick.id, pick.load + 1);
    lastDuty.set(pick.id, date);
    if (typeof slot === 'number') {
      const sh = shifts[slot];
      plan.push(dutyCellPayload(pick.id, date, {
        kind: 'assign', shiftName: sh.name || 'navbat', isDayOff: false, start: sh.start, end: sh.end,
        lunchStart: sh.lunch_start, lunchEnd: sh.lunch_end,
      }, groupId));
    } else {
      const t = DEPT_CELL_TYPES.find((c) => c.code === slot)!;
      plan.push(dutyCellPayload(pick.id, date, {
        kind: 'assign', shiftName: slot, isDayOff: false, start: t.start, end: t.end,
      }));
    }
  }
  return plan;
}

// ── Bo'lim rejimi (department.has_navbatchilik — guruhsiz K/T/D jadval) ───────
//
// The second navbatchilik mode. Mirrors the web NavbatchilikGrid's CELL_TYPES +
// handleDeptCellClick 1:1. `code` values are the backend contract stored in
// schedule_type; `label` is the web's display letter — a shared CONSTANT, never
// translated (same rule as shift names).
//
// The times matter beyond display: attendance is computed against
// working_hours_*, so a dept cell written from mobile MUST carry the same
// 09:00–21:00 / 21:00–09:00 the web writes, or the same duty would count as
// lateness differently depending on which client set it.
/** The codes dept mode itself writes (web `CELL_TYPES`). */
export type KnownDeptCode = 'day' | 'night' | 'dam';

/** What a STORED row's dept code actually is. A `work_schedule_days` row can
 *  hold any `schedule_type` — hand-written, or left over from group mode
 *  ("Navbatchi") — so this is deliberately wider than `KnownDeptCode` and
 *  callers must handle the unknown case (`deptCellLabel` falls back to the raw
 *  value, `nextDeptCellState` clears it in one tap, like the web). The
 *  `string & {}` keeps literal autocomplete while accepting any string. */
export type DeptCellCode = KnownDeptCode | (string & {}) | null;

/** Narrows a stored code to one dept mode understands. */
export function isKnownDeptCode(code: DeptCellCode): code is KnownDeptCode {
  return code === 'day' || code === 'night' || code === 'dam';
}

export interface DeptCellType {
  code: KnownDeptCode | null;
  label: string;
  isDayOff: boolean;
  /** 'HH:MM' — the caller appends seconds, as it does for group shifts. */
  start: string | null;
  end: string | null;
}

export const DEPT_CELL_TYPES: DeptCellType[] = [
  { code: null, label: '', isDayOff: false, start: null, end: null },
  { code: 'day', label: 'K', isDayOff: false, start: '09:00', end: '21:00' },
  { code: 'night', label: 'T', isDayOff: false, start: '21:00', end: '09:00' },
  { code: 'dam', label: 'D', isDayOff: true, start: null, end: null },
];

/** Which dept cell type a stored row represents (web `entryToCode`).
 *  Returns the RAW stored code — see `DeptCellCode`: it is not necessarily one
 *  dept mode knows, so don't assume the narrow union (use `isKnownDeptCode`). */
export function deptCellCode(d: WorkScheduleDay | undefined): DeptCellCode {
  if (!d) return null;
  if (d.is_day_off) return 'dam';
  return d.schedule_type || null;
}

/** The letter shown in a dept-mode cell. A row whose schedule_type is not a
 *  known dept code (hand-written / left over from group mode) keeps its own
 *  value rather than being blanked out. */
export function deptCellLabel(d: WorkScheduleDay): string {
  const code = deptCellCode(d);
  if (isKnownDeptCode(code)) {
    return DEPT_CELL_TYPES.find((t) => t.code === code)!.label;
  }
  return d.schedule_type || '•';
}

export function deptCellColorKey(d: WorkScheduleDay): DutyColorKey {
  switch (deptCellCode(d)) {
    case 'day': return 'warning';
    case 'night': return 'primaryLight';
    case 'dam': return 'textMuted';
    default: return 'success';
  }
}

// The dept tap cycle (web `nextType`): empty → K → T → D → empty. An unknown
// stored code has no index, so it falls to position 0 (clear) — same as the web,
// which lets one tap wipe a stale value instead of getting stuck on it.
export function nextDeptCellState(current: WorkScheduleDay | undefined): DutyCellAction {
  const idx = DEPT_CELL_TYPES.findIndex((t) => t.code === deptCellCode(current));
  const next = DEPT_CELL_TYPES[(idx + 1) % DEPT_CELL_TYPES.length];
  if (next.code === null) return { kind: 'clear' };
  return {
    kind: 'assign',
    shiftName: next.isDayOff ? null : next.code,
    isDayOff: next.isDayOff,
    start: next.start,
    end: next.end,
  };
}
