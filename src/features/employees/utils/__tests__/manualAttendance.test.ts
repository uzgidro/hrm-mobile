import {
  canCorrectAttendance, formForDate, lockForDay, manualBody, manualFormError, maskTime,
} from '../manualAttendance';
import { canUploadDocuments, canViewDocuments } from '../documents';

const hr = (branches: number[]) =>
  ({
    id: 2,
    type: 'employee',
    employee: { id: 20, is_multi_org_user: true, multi_org_employee_role: 'hr', organization_branches: branches.map((id) => ({ id })) },
  }) as never;
const master = { id: 1, type: 'master-admin' } as never;
const plain = { id: 3, type: 'employee', employee: { id: 7 } } as never;
const admin = { id: 4, type: 'admin' } as never;

describe('canCorrectAttendance (web AttendancePage: HR and master admin)', () => {
  it('lets the master admin and an HR of the branch or of the head office in', () => {
    expect(canCorrectAttendance(master, 5, null)).toBe(true);
    expect(canCorrectAttendance(hr([5]), 5, 1)).toBe(true);
    expect(canCorrectAttendance(hr([1]), 5, 1)).toBe(true);
  });
  it('refuses a foreign branch HR, a plain employee and a site admin', () => {
    expect(canCorrectAttendance(hr([6]), 5, 1)).toBe(false);
    expect(canCorrectAttendance(plain, 5, 1)).toBe(false);
    expect(canCorrectAttendance(admin, 5, 1)).toBe(false);
  });
});

describe('employee document rules', () => {
  it('view: own card, HR, master admin', () => {
    expect(canViewDocuments(plain, 7)).toBe(true);
    expect(canViewDocuments(plain, 8)).toBe(false);
    expect(canViewDocuments(hr([5]), 8)).toBe(true);
    expect(canViewDocuments(master, 8)).toBe(true);
  });
  it('upload: never one’s own as a plain employee; branch HR only in its branches', () => {
    expect(canUploadDocuments(plain, [5], 1)).toBe(false);
    expect(canUploadDocuments(hr([5]), [null, 5], 1)).toBe(true);
    expect(canUploadDocuments(hr([6]), [5], 1)).toBe(false);
    expect(canUploadDocuments(master, [], null)).toBe(true);
  });
});

describe('manual day form', () => {
  const base = { date: '2026-12-01', dayType: 'present', checkIn: '09:00', checkOut: '18:00', comment: ' x ' };

  it('masks typed digits', () => {
    expect(maskTime('0930')).toBe('09:30');
    expect(maskTime('9')).toBe('9');
  });
  it('validates like the server', () => {
    expect(manualFormError(base, '2026-12-22')).toBeNull();
    expect(manualFormError(base, '2026-11-30')).toBe('future');
    expect(manualFormError({ ...base, checkIn: '9' }, '2026-12-22')).toBe('time');
    expect(manualFormError({ ...base, checkOut: '09:00' }, '2026-12-22')).toBe('order');
    expect(manualFormError({ ...base, dayType: 'sick', checkIn: '' }, '2026-12-22')).toBeNull();
  });
  it('sends times only for a worked day', () => {
    expect(manualBody(7, base)).toEqual({
      employee_id: 7, work_date: '2026-12-01', day_type: 'present', check_in: '09:00', check_out: '18:00', comment: 'x',
    });
    expect(manualBody(7, { ...base, dayType: 'sick', comment: '  ' })).toMatchObject({ check_in: null, check_out: null, comment: null });
  });
  it('prefills a stored correction and finds the closed period', () => {
    const row = { id: 1, work_date: '2026-12-01', day_type: 'sick', comment: 'c' };
    expect(formForDate('2026-12-01', [row])).toMatchObject({ dayType: 'sick', comment: 'c' });
    expect(formForDate('2026-12-02', [row])).toMatchObject({ dayType: 'present', checkIn: '09:00', checkOut: '18:00' });
    const lock = { id: 1, period_start: '2026-11-01', period_end: '2026-11-30' };
    expect(lockForDay([lock], '2026-11-30')).toBe(lock);
    expect(lockForDay([lock], '2026-12-01')).toBeNull();
  });
});
