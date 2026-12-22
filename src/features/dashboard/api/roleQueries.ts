// The small reads behind the role blocks of the home screen. Keys sit under the root of the
// module that changes the data, so an action there refreshes the home card too.
import { queryOptions } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { apiClient } from '@/api/client';
import { unwrapList } from '@/api/response';
import {
  DASHBOARD_BOARD,
  DASHBOARD_LATE_EMPLOYEES,
  DASHBOARD_TILE_STATS,
  MOBILE_CHECKINS,
  ORDER_ACTS,
  REGISTRATIONS,
} from '@/api/urls';
import type { OrderAct } from '@/types';
import type { TileStats } from '../utils/homeFacts';

// A refusal or an older server is that block's own quiet error, never a toast.
const quiet = { retry: false, meta: { skipErrorToast: true } } as const;
const branchParams = (branchId: number | undefined) => (branchId ? { organization_branch_id: branchId } : {});

/** Today's attendance in twelve numbers: the server's own tile math. */
export function tileStatsQuery(branchId: number | undefined) {
  return queryOptions({
    queryKey: ['dashboard', 'tile-stats', branchId ?? null] as const,
    queryFn: () => apiClient.get<TileStats>(DASHBOARD_TILE_STATS, { params: branchParams(branchId) }).then((r) => r.data),
    staleTime: 60_000,
    refetchInterval: 300_000,
    ...quiet,
  });
}

export interface LateRow {
  employee_id: number;
  late_minutes: number;
  happen_time?: string | null;
  employee?: {
    legal_name?: string | null;
    photo_path?: string | null;
    photo_thumb_path?: string | null;
    job_position?: { name?: string | null } | null;
    department?: { name?: string | null } | null;
  } | null;
}
/** Today's late arrivals with the minutes the server computed. */
export function lateTodayQuery(branchId: number | undefined) {
  return queryOptions({
    queryKey: ['dashboard', 'late-today', branchId ?? null] as const,
    queryFn: () =>
      apiClient.get(DASHBOARD_LATE_EMPLOYEES, { params: branchParams(branchId) }).then((r) => unwrapList<LateRow>(r.data)),
    staleTime: 60_000,
    ...quiet,
  });
}

export const SIGNING_SHOWN = 3;
/** Orders that wait for this person's action, with their number. */
export function signingQuery() {
  return queryOptions({
    queryKey: ['order-acts', 'home', 'awaiting'] as const,
    queryFn: () =>
      apiClient
        .get<{ total?: number }>(ORDER_ACTS, { params: { action_required: true, page: 1, size: SIGNING_SHOWN } })
        .then((r) => {
          const items = unwrapList<OrderAct>(r.data);
          return { items, total: r.data?.total ?? items.length };
        }),
    staleTime: 60_000,
    ...quiet,
  });
}

const totalOf = (data: unknown): number => {
  const total = (data as { total?: number } | null)?.total;
  return typeof total === 'number' ? total : unwrapList(data).length;
};

/** How many of today's phone marks were made far from the trip's place. */
export function farCheckinsQuery(enabled: boolean) {
  const day = dayjs().format('YYYY-MM-DD');
  return queryOptions({
    queryKey: ['mobile-checkins', 'home', 'far', day] as const,
    queryFn: () =>
      apiClient
        .get(MOBILE_CHECKINS, { params: { date_from: day, date_to: day, status: 'active', far_only: true, page: 1, size: 1 } })
        .then((r) => totalOf(r.data)),
    enabled,
    staleTime: 60_000,
    ...quiet,
  });
}

/** How many sign-up requests are undecided. */
export function pendingRegistrationsQuery(enabled: boolean) {
  return queryOptions({
    queryKey: ['registrations', 'home', 'pending'] as const,
    queryFn: () => apiClient.get(REGISTRATIONS, { params: { status: 'pending', page: 1, size: 1 } }).then((r) => totalOf(r.data)),
    enabled,
    staleTime: 60_000,
    ...quiet,
  });
}

export interface StaffSections {
  employee_count?: { total_count?: number; gender_stats?: { male?: number; female?: number; unknown?: number } } | null;
  age_stats?: { stats?: Record<string, number> } | null;
  nationality_stats?: { nationality?: string | null; count: number }[] | null;
  job_position_stats?: { job_position_name?: string | null; count: number }[] | null;
}
/** The whole personnel board in one answer; a section that failed on the server is `null`. */
export const fetchStaffBoard = (branchId: number | undefined): Promise<StaffSections> =>
  apiClient.get<StaffSections>(DASHBOARD_BOARD, { params: branchParams(branchId) }).then((r) => r.data ?? {});
