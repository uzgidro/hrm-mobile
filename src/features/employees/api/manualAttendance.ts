import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { unwrapList } from '@/api/response';
import { ATTENDANCE_LOCKS, MANUAL_ATTENDANCE, MANUAL_ATTENDANCE_DETAIL, MANUAL_ATTENDANCE_META } from '@/api/urls';
import type { AttendanceLock, ManualRow, manualBody } from '../utils/manualAttendance';

export const manualKeys = {
  all: ['manual-attendance'] as const,
  meta: () => [...manualKeys.all, 'meta'] as const,
  list: (employeeId: number) => [...manualKeys.all, 'list', employeeId] as const,
  locks: (branchId: number | null) => ['attendance-locks', branchId] as const,
};

export function manualDayTypesQuery() {
  return queryOptions({
    queryKey: manualKeys.meta(),
    queryFn: () =>
      apiClient
        .get<{ day_types?: { value: string; label: string }[] }>(MANUAL_ATTENDANCE_META)
        .then((r) => r.data?.day_types ?? []),
    staleTime: 30 * 60 * 1000,
  });
}

export function manualRowsQuery(employeeId: number) {
  return queryOptions({
    queryKey: manualKeys.list(employeeId),
    queryFn: () =>
      apiClient
        .get(MANUAL_ATTENDANCE, { params: { employee_id: employeeId } })
        .then((r) => unwrapList<ManualRow>(r.data)),
  });
}

export function attendanceLocksQuery(branchId: number | null) {
  return queryOptions({
    queryKey: manualKeys.locks(branchId),
    enabled: branchId != null,
    queryFn: () =>
      apiClient
        .get(ATTENDANCE_LOCKS, { params: { organization_branch_id: branchId } })
        .then((r) => unwrapList<AttendanceLock>(r.data)),
    staleTime: 60 * 1000,
  });
}

/** Upsert: one correction per employee and day, so editing a day is the same call. */
export function saveManualDay(body: ReturnType<typeof manualBody>) {
  return apiClient.post(MANUAL_ATTENDANCE, body).then((r) => r.data);
}

export function deleteManualDay(id: number) {
  return apiClient.delete(MANUAL_ATTENDANCE_DETAIL(id)).then(() => undefined);
}

/** A correction changes every attendance figure derived from that day. */
export function invalidateAttendance(qc: QueryClient) {
  return Promise.all(
    [manualKeys.all, ['employees', 'attendance'], ['team-attendance'], ['team-roster'], ['team-categories'], ['timesheet'], ['my-team']].map(
      (queryKey) => qc.invalidateQueries({ queryKey }),
    ),
  );
}
