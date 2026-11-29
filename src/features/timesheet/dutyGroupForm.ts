import type { DutyRules, NavbatchilikGroup, NavbatchilikShift } from '@/types';

// Pure logic of the duty-group form (managers): validation, presets and the
// request body. Mirrors the web v2 DutyPage GroupModal + the server rules.

export const clockMin = (v?: string | null): number | null => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(v ?? ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

type Clock = Pick<NavbatchilikShift, 'start' | 'end' | 'lunch_start' | 'lunch_end'>;

/** Lunch length in minutes (crossing midnight like the shift), 0 when unset. */
export function lunchSpan(sh: Pick<Clock, 'lunch_start' | 'lunch_end'>): number {
  const a = clockMin(sh.lunch_start);
  const b = clockMin(sh.lunch_end);
  if (a == null || b == null || a === b) return 0;
  return b > a ? b - a : 24 * 60 - a + b;
}

/** True when a set lunch does not sit inside its shift (server rule mirrored). */
export function lunchOutside(sh: Clock): boolean {
  const s = clockMin(sh.start);
  let e = clockMin(sh.end);
  let ls = clockMin(sh.lunch_start);
  if (s == null || e == null || ls == null || !sh.lunch_end) return false;
  if (e <= s) e += 24 * 60;
  if (ls < s) ls += 24 * 60;
  const le = ls + lunchSpan(sh);
  return !(s <= ls && ls < le && le <= e);
}

/** Net shift length in hours (night shifts cross midnight, lunch is taken off). 0 = invalid. */
export function shiftHours(sh: Clock): number {
  const a = clockMin(sh.start);
  const b = clockMin(sh.end);
  if (a == null || b == null) return 0;
  const diff = b > a ? b - a : b === a ? 0 : 24 * 60 - a + b;
  const lunch = lunchSpan(sh);
  return Math.round(((diff - (lunch && !lunchOutside(sh) ? lunch : 0)) / 60) * 10) / 10;
}

export interface GroupFormState {
  name: string;
  weekdays: number[];
  shifts: NavbatchilikShift[];
  memberIds: number[];
  deptIds: number[];
  /** Kept as-is on edit: the viewers picker is web-only. */
  viewerIds: number[];
  active: boolean;
  membersCanEdit: boolean;
  affectsAttendance: boolean;
  rules: DutyRules;
}

export const DEFAULT_SHIFT: NavbatchilikShift = { name: '1-smena', start: '09:00', end: '18:00' };

export function emptyGroupForm(): GroupFormState {
  return {
    name: '', weekdays: [], shifts: [{ ...DEFAULT_SHIFT }], memberIds: [], deptIds: [], viewerIds: [],
    active: true, membersCanEdit: true, affectsAttendance: true, rules: {},
  };
}

export function groupToForm(g: NavbatchilikGroup): GroupFormState {
  return {
    name: g.name ?? '',
    weekdays: [...(g.weekdays ?? [])],
    shifts: g.shifts?.length ? g.shifts.map((s) => ({ ...s })) : [{ ...DEFAULT_SHIFT }],
    memberIds: g.employees?.map((e) => e.id) ?? [],
    deptIds: g.departments?.map((d) => d.id) ?? [],
    viewerIds: g.viewers?.map((e) => e.id) ?? [],
    active: g.is_active ?? true,
    membersCanEdit: g.members_can_edit ?? true,
    affectsAttendance: g.affects_attendance ?? true,
    rules: { ...(g.rules ?? {}) },
  };
}

/** The workshop pattern (I 09-18, II 18-03, III 18-09 next day), each with a lunch. */
export const THREE_SHIFT_PRESET: NavbatchilikShift[] = [
  { name: 'I', start: '09:00', end: '18:00', lunch_start: '13:00', lunch_end: '14:00' },
  { name: 'II', start: '18:00', end: '03:00', lunch_start: '22:00', lunch_end: '23:00' },
  { name: 'III', start: '18:00', end: '09:00', lunch_start: '22:00', lunch_end: '23:00' },
];

/** Error key (under `dutyRoster.`) or null when the form may be saved. */
export function validateGroupForm(f: GroupFormState): string | null {
  if (!f.name.trim()) return 'nameRequired';
  if (f.shifts.some((s) => !isValidClock(s.start) || !isValidClock(s.end) || !isValidClock(s.lunch_start) || !isValidClock(s.lunch_end))) {
    return 'shiftTimeInvalid';
  }
  if (f.weekdays.length === 0) return 'weekdaysRequired';
  const named = f.shifts.filter((s) => s.name?.trim());
  if (named.length === 0) return 'shiftsRequired';
  // start === end is a 0-hour shift: it saves fine and then marks nobody on duty.
  if (named.some((s) => shiftHours(s) <= 0)) return 'shiftTimeInvalid';
  // Lunch: both ends or none, and inside the shift (the server checks too).
  if (named.some((s) => !!s.lunch_start !== !!s.lunch_end || lunchOutside(s))) return 'lunchInvalid';
  if (f.memberIds.length === 0 && f.deptIds.length === 0) return 'membersRequired';
  return null;
}

/** POST/PUT body. Empty lunch/weekdays are sent as null so a cleared value is cleared server-side. */
export function buildGroupBody(f: GroupFormState, organizationBranchId?: number | null) {
  return {
    name: f.name.trim(),
    weekdays: f.weekdays,
    shifts: f.shifts
      .filter((s) => s.name?.trim())
      .map((s) => ({
        name: s.name!.trim(),
        start: s.start,
        end: s.end,
        headcount: Math.min(50, Math.max(1, s.headcount ?? 1)),
        lunch_start: s.lunch_start || null,
        lunch_end: s.lunch_end || null,
        weekdays: s.weekdays?.length ? s.weekdays : null,
      })),
    is_active: f.active,
    employee_ids: f.memberIds,
    department_ids: f.deptIds,
    viewer_ids: f.viewerIds,
    members_can_edit: f.membersCanEdit,
    affects_attendance: f.affectsAttendance,
    rules: f.rules,
    organization_branch_id: organizationBranchId ?? null,
  };
}

/** Toggle a weekday on a shift. Every group day picked = no limit (stored as null). */
export function toggleShiftWeekday(shift: NavbatchilikShift, groupDays: number[], day: number): number[] | null {
  const cur = shift.weekdays?.length ? shift.weekdays : groupDays;
  const next = cur.includes(day) ? cur.filter((x) => x !== day) : [...cur, day].sort();
  return groupDays.every((d) => next.includes(d)) ? null : next;
}

/** Masks free typing into 'HH:MM' ('930' → '09:30' once complete; partial input stays partial). */
export function maskClockInput(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 4);
  if (d.length <= 2) return d;
  return `${d.slice(0, 2)}:${d.slice(2)}`;
}

/** A complete, valid clock value ('HH:MM', 00:00–24:00) or empty. */
export function isValidClock(v?: string | null): boolean {
  if (!v) return true;
  const m = /^(\d{2}):(\d{2})$/.exec(v);
  if (!m) return false;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return mi < 60 && (h < 24 || (h === 24 && mi === 0));
}
