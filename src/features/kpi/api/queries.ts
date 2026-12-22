import { queryOptions, keepPreviousData } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import {
  KPI_MY_SCORECARD, KPI_MY_TEAM, KPI_ENTRY_DETAIL, KPI_BONUSES, KPI_TASK_STATUSES,
  KPI_ENTRIES, KPI_MY_PERMISSIONS, KPI_DASHBOARD_ME, KPI_DASHBOARD_MANAGER,
} from '@/api/urls';
import type { KpiScorecard, KpiTeam, KpiEntry, KpiBonus, KpiTaskStatus, KpiMyPermissions } from '@/types';
import type { ManagerDashboard, MyDashboard } from '../dashboard/types';
import { isNotAnEmployeeError } from '../utils';

// Hierarchical query keys — invalidating `kpiKeys.all` refreshes the scorecard
// (any period/employee), the team roster, any open entry detail and its bonuses
// (prefix match). Same per-feature queryOptions pattern as `visitors`.
export const kpiKeys = {
  all: ['kpi'] as const,
  scorecard: (period: string, employeeId?: number) =>
    [...kpiKeys.all, 'scorecard', period, employeeId ?? null] as const,
  team: (period: string) => [...kpiKeys.all, 'team', period] as const,
  entry: (id: number) => [...kpiKeys.all, 'entry', id] as const,
  bonuses: (entryId: number) => [...kpiKeys.all, 'bonuses', entryId] as const,
  taskStatuses: (branchId?: number) => [...kpiKeys.all, 'task-statuses', branchId ?? null] as const,
  permissions: () => [...kpiKeys.all, 'my-permissions'] as const,
  entriesOf: (employeeId: number, from: string, to: string) =>
    [...kpiKeys.all, 'entries', employeeId, from, to] as const,
  dashboardMe: () => [...kpiKeys.all, 'dashboard', 'me'] as const,
  dashboardManager: (month: string, departmentId: number | null) =>
    [...kpiKeys.all, 'dashboard', 'manager', month, departmentId] as const,
};

// A scorecard. Without `employeeId` = the caller's own (the backend defaults to
// the current user); a supervisor passes a subordinate's id — the backend 404s
// anyone who is neither self, direct supervisor, nor HR/master-admin. Empty
// period = the current month; the envelope is flat (no pagination). The gauge
// percent inside is backend-computed — never recompute it client-side.
// `enabled: false` — xodim kartasi yo'q hisob (v2 KpiPage `hasEmployee`); `not_an_employee`
// qayta so'ralmaydi — javob o'zgarmaydi.
export function myScorecardQuery(period: string = '', employeeId?: number, enabled = true) {
  return queryOptions({
    enabled,
    retry: (failureCount, error) => !isNotAnEmployeeError(error) && failureCount < 2,
    queryKey: kpiKeys.scorecard(period, employeeId),
    queryFn: () =>
      apiClient
        .get<KpiScorecard>(KPI_MY_SCORECARD, {
          params: {
            ...(period ? { period } : {}),
            ...(employeeId ? { employee_id: employeeId } : {}),
          },
        })
        .then((r) => r.data),
    // Switching the period chip changes the key; keep showing the previous
    // month's card while the new one loads instead of collapsing the whole
    // screen (profile + chips) into a spinner.
    placeholderData: keepPreviousData,
  });
}

// The supervisor's direct reports with per-member aggregates (result %, entry
// count, tasks awaiting review). Returns empty employees[] for anyone without
// subordinates — safe to call for every role.
export function myTeamQuery(period: string = '') {
  return queryOptions({
    queryKey: kpiKeys.team(period),
    queryFn: () =>
      apiClient
        .get<KpiTeam>(KPI_MY_TEAM, { params: period ? { period } : {} })
        .then((r) => r.data),
    placeholderData: keepPreviousData,
  });
}

export function kpiEntryQuery(id: number) {
  return queryOptions({
    queryKey: kpiKeys.entry(id),
    queryFn: () => apiClient.get<KpiEntry>(KPI_ENTRY_DETAIL(id)).then((r) => r.data),
    enabled: !!id,
    // Task statuses change externally (supervisor confirms/rejects) — always
    // revalidate on open so stale action buttons aren't shown.
    refetchOnMount: 'always',
  });
}

// The per-branch task status catalog for the set-status dropdown. Without a
// branchId the backend returns the catalog for the caller's own branch(es),
// which is what the single-entry screen needs; a branchId is only for the
// cross-branch supervisor case. Statuses change rarely — keep them warm.
export function taskStatusesQuery(branchId?: number) {
  return queryOptions({
    queryKey: kpiKeys.taskStatuses(branchId),
    queryFn: () =>
      apiClient
        .get<KpiTaskStatus[]>(KPI_TASK_STATUSES, { params: branchId ? { branch_id: branchId } : {} })
        .then((r) => (Array.isArray(r.data) ? r.data : [])),
    staleTime: 5 * 60 * 1000,
  });
}

// Bonuses pinned to one entry (web BonusesPanel objectType="entry"). Read-only
// on mobile; `amount` stays null until the 1C payroll integration.
export function entryBonusesQuery(entryId: number) {
  return queryOptions({
    queryKey: kpiKeys.bonuses(entryId),
    queryFn: () =>
      apiClient
        .get<KpiBonus[]>(KPI_BONUSES, { params: { object_type: 'entry', object_id: entryId } })
        .then((r) => (Array.isArray(r.data) ? r.data : [])),
    enabled: !!entryId,
  });
}

export function myPermissionsQuery() {
  return queryOptions({
    queryKey: kpiKeys.permissions(),
    queryFn: () => apiClient.get<KpiMyPermissions>(KPI_MY_PERMISSIONS).then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });
}

// One person's entries of a period WITH `my_access` per row (the scorecard rows
// carry none). A person has a handful per month, so one page is enough.
export function employeeEntriesQuery(employeeId: number, from: string, to: string) {
  return queryOptions({
    queryKey: kpiKeys.entriesOf(employeeId, from, to),
    queryFn: () =>
      apiClient
        .get<{ items?: KpiEntry[] }>(KPI_ENTRIES, {
          params: { employee_id: employeeId, from, to, page: 1, size: 100 },
        })
        .then((r) => r.data.items ?? []),
  });
}

// 400 = a login without an employee card, 403 = no access: neither changes on retry.
export function myDashboardQuery(enabled: boolean) {
  return queryOptions({
    enabled,
    retry: false,
    queryKey: kpiKeys.dashboardMe(),
    queryFn: () =>
      apiClient
        .get<MyDashboard>(KPI_DASHBOARD_ME, { params: { months: 12, tasks_limit: 10 } })
        .then((r) => r.data),
  });
}

export function managerDashboardQuery(month: string, departmentId: number | null) {
  return queryOptions({
    retry: false,
    queryKey: kpiKeys.dashboardManager(month, departmentId),
    queryFn: () =>
      apiClient
        .get<ManagerDashboard>(KPI_DASHBOARD_MANAGER, {
          params: {
            month,
            months: 12,
            ...(departmentId ? { department_id: departmentId } : {}),
            missing_limit: 8,
            pending_limit: 20,
          },
        })
        .then((r) => r.data),
    placeholderData: keepPreviousData,
  });
}
