import { employeeBranchIds, isHR, isSiteMasterAdmin } from '@/utils/roles';
import type { User } from '@/types';

export interface ManualRow {
  id: number;
  work_date: string;
  day_type: string;
  check_in?: string | null;
  check_out?: string | null;
  comment?: string | null;
  created_by_name?: string | null;
}

export interface AttendanceLock {
  id: number;
  period_start: string;
  period_end: string;
}

export interface ManualForm {
  date: string;
  dayType: string;
  checkIn: string;
  checkOut: string;
  comment: string;
}

export const DEFAULT_CHECK_IN = '09:00';
export const DEFAULT_CHECK_OUT = '18:00';

/**
 * Web v2 AttendancePage rule (HR and master admin; narrower than the route, which also lets `admin`
 * in), plus the server's write scope: a branch HR writes only for its own branches, the head-office
 * HR for every branch (`core/scoping.org_structure_write_scope`).
 */
export function canCorrectAttendance(
  user: User | null | undefined,
  targetBranchId: number | null | undefined,
  execBranchId: number | null,
): boolean {
  if (isSiteMasterAdmin(user)) return true;
  if (!isHR(user)) return false;
  const own = employeeBranchIds(user).map(Number);
  if (execBranchId != null && own.includes(Number(execBranchId))) return true;
  return targetBranchId != null && own.includes(Number(targetBranchId));
}

/** Digits typed on a number pad -> "HH:MM". */
export function maskTime(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export type ManualError = 'time' | 'order' | 'future';

/** The server's own checks, so the sheet can say what is wrong before asking it. */
export function manualFormError(f: ManualForm, today: string): ManualError | null {
  if (f.date > today) return 'future';
  if (f.dayType !== 'present') return null;
  if (!TIME.test(f.checkIn) || !TIME.test(f.checkOut)) return 'time';
  if (f.checkOut <= f.checkIn) return 'order';
  return null;
}

/** A day type other than "present" carries no clock times. */
export function manualBody(employeeId: number, f: ManualForm) {
  const work = f.dayType === 'present';
  return {
    employee_id: employeeId,
    work_date: f.date,
    day_type: f.dayType,
    check_in: work ? f.checkIn : null,
    check_out: work ? f.checkOut : null,
    comment: f.comment.trim() || null,
  };
}

/** The form for `date`: the stored correction of that day, or the defaults. */
export function formForDate(date: string, rows: ManualRow[]): ManualForm {
  const row = rows.find((r) => r.work_date === date);
  return {
    date,
    dayType: row?.day_type ?? 'present',
    checkIn: row?.check_in ?? DEFAULT_CHECK_IN,
    checkOut: row?.check_out ?? DEFAULT_CHECK_OUT,
    comment: row?.comment ?? '',
  };
}

export function lockForDay(locks: AttendanceLock[], day: string): AttendanceLock | null {
  return locks.find((l) => l.period_start <= day && l.period_end >= day) ?? null;
}
