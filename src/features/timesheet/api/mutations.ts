import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import {
  NAVBATCHILIK_GROUPS,
  NAVBATCHILIK_GROUP_DETAIL,
  NAVBATCHILIK_GROUP_FILL_MONTH,
  WORK_SCHEDULE_DAYS,
  WORK_SCHEDULE_DAYS_BULK,
  WORK_SCHEDULE_DAY_DETAIL,
} from '@/api/urls';
import type { WorkScheduleDay } from '@/types';
import type { FillMode, FillResult } from '../dutyFill';
import { buildFillMonthBody } from '../dutyFill';
import { timesheetKeys } from './queries';

interface ScheduleDayPayload {
  employee_id: number;
  schedule_date: string;
  schedule_type?: string | null;
  working_hours_start?: string | null;
  working_hours_end?: string | null;
  lunch_start_time?: string | null;
  lunch_end_time?: string | null;
  is_day_off?: boolean;
  /** Group boards stamp the group whose grid wrote the cell. */
  roster_group_id?: number;
}

// Assigning a GROUP duty day notifies the employee (push + in-app); clearing
// does not. Department-mode cells are silent — web parity: handleDeptCellClick
// posts without notify_navbatchilik, only handleGroupCellClick sets it.
const notifyCfg = (notify: boolean) => (notify ? { params: { notify_navbatchilik: true } } : undefined);

export function createScheduleDay(p: ScheduleDayPayload, notify = true): Promise<WorkScheduleDay> {
  return apiClient.post(WORK_SCHEDULE_DAYS, p, notifyCfg(notify)).then((r) => r.data);
}
export function updateScheduleDay(id: number, p: ScheduleDayPayload, notify = true): Promise<WorkScheduleDay> {
  return apiClient.put(WORK_SCHEDULE_DAY_DETAIL(id), p, notifyCfg(notify)).then((r) => r.data);
}
export function deleteScheduleDay(id: number): Promise<void> {
  return apiClient.delete(WORK_SCHEDULE_DAY_DETAIL(id)).then(() => undefined);
}

// One hook the grid uses: assign (POST new / PUT existing) or clear (DELETE),
// invalidating whichever roster query backs the grid — group OR department, the
// two navbatchilik modes — plus the personal schedule-day query, so the grid
// refreshes. `deptId` is set only in dept mode, `groupId` only in group mode.
export function useScheduleDayMutations(month: string, groupId?: number, deptId?: number) {
  const qc = useQueryClient();
  // Dept mode is the one without a group; it is also the silent one (see notifyCfg).
  const notify = !deptId;
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: timesheetKeys.groupScheduleDays(month, groupId) });
    qc.invalidateQueries({ queryKey: timesheetKeys.departmentScheduleDays(month, deptId) });
    qc.invalidateQueries({ queryKey: timesheetKeys.myScheduleDays(month) });
    qc.invalidateQueries({ queryKey: timesheetKeys.blockedDays(month, groupId, deptId) });
  };
  const m = useMutation({
    mutationFn: async (args: { payload?: ScheduleDayPayload; existingId?: number; del?: number }): Promise<WorkScheduleDay | void> => {
      if (args.del != null) return deleteScheduleDay(args.del);
      if (args.existingId != null) return updateScheduleDay(args.existingId, args.payload!, notify);
      return createScheduleDay(args.payload!, notify);
    },
    onSuccess: invalidate,
  });
  return {
    assign: (payload: ScheduleDayPayload, existingId?: number) =>
      m.mutateAsync({ payload, existingId }) as Promise<WorkScheduleDay>,
    clear: (id: number) => m.mutateAsync({ del: id }) as Promise<void>,
    isPending: m.isPending,
  };
}

// Local auto-fill: many cells in one request.
export function bulkScheduleDays(rows: ScheduleDayPayload[]): Promise<{ count: number }> {
  return apiClient.post(WORK_SCHEDULE_DAYS_BULK, rows).then((r) => r.data);
}

export function useBulkScheduleDays(month: string, groupId?: number, deptId?: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: bulkScheduleDays,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: timesheetKeys.groupScheduleDays(month, groupId) });
      qc.invalidateQueries({ queryKey: timesheetKeys.departmentScheduleDays(month, deptId) });
      qc.invalidateQueries({ queryKey: timesheetKeys.myScheduleDays(month) });
    },
  });
}

// ── Duty groups (structure managers: HR / admin / master) ─────────────────────
// The resource has PUT only (no PATCH).
export function saveNavbatchilikGroup(id: number | null, body: Record<string, unknown>) {
  return (id == null
    ? apiClient.post(NAVBATCHILIK_GROUPS, body)
    : apiClient.put(NAVBATCHILIK_GROUP_DETAIL(id), body)
  ).then((r) => r.data);
}

export function useSaveNavbatchilikGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number | null; body: Record<string, unknown> }) => saveNavbatchilikGroup(id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: timesheetKeys.all }),
  });
}

// Server month fill. `apply:false` previews (nothing is written).
export function fillGroupMonth(
  groupId: number,
  month: string,
  mode: FillMode,
  shiftIndex: number,
  apply: boolean,
): Promise<FillResult> {
  return apiClient
    .post(NAVBATCHILIK_GROUP_FILL_MONTH(groupId), buildFillMonthBody(month, mode, shiftIndex, apply))
    .then((r) => r.data);
}

export function useFillGroupMonth(groupId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: { month: string; mode: FillMode; shiftIndex: number; apply: boolean }) =>
      fillGroupMonth(groupId, a.month, a.mode, a.shiftIndex, a.apply),
    onSuccess: (_d, a) => {
      if (a.apply) qc.invalidateQueries({ queryKey: timesheetKeys.all });
    },
  });
}
