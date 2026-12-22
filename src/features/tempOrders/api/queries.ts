// Vaqtinchalik buyruqlar ro'yxati — v2 `useTempOrders` (work-leaves/hr-list).
import { queryOptions, keepPreviousData } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { WORK_LEAVES_HR_LIST, WORK_LEAVES_PART_TIME_EMPLOYEES, WORK_LEAVES_TRANSFERS_INCOMING } from '@/api/urls';
import type { PartTimeEmployee, ScheduleChange } from '../utils/fullTime';

export type TempOrder = {
  id: number;
  employee?: { id?: number; legal_name?: string | null; photo_thumb_path?: string | null; photo_path?: string | null } | null;
  employee_id?: number | null;
  start_date?: string | null;
  end_date?: string | null;
  type?: string | null;
  /** Xizmat safari manzili (backend 2026-10-06, WorkLeaveReadFull). */
  destination_branch?: { id: number; name?: string | null } | null;
  description?: string | null;
  status?: string | null;
  /** Orders that change the card: scheduled → applied / rejected. */
  transfer_status?: string | null;
  rejection_reason?: string | null;
  /** Full-time order only; `to` is null until an automatic one takes effect. */
  schedule_change?: ScheduleChange | null;
};

export type TempOrderPage = { items: TempOrder[]; total: number; pages: number };

export const PAGE_SIZE = 50;

export const tempOrderKeys = {
  all: ['temp-orders'] as const,
  list: (p: { search: string; type: string | null; page: number; branchId: number | undefined }) =>
    ['temp-orders', 'list', p.search, p.type, p.page, p.branchId ?? null] as const,
};

export function tempOrdersQuery(p: { search: string; type: string | null; page: number; branchId: number | undefined }) {
  return queryOptions({
    queryKey: tempOrderKeys.list(p),
    queryFn: async (): Promise<TempOrderPage> => {
      const r = await apiClient.get(WORK_LEAVES_HR_LIST, {
        params: {
          page: p.page,
          size: PAGE_SIZE,
          ...(p.branchId ? { organization_branch_id: p.branchId } : {}),
          ...(p.search ? { search: p.search } : {}),
          ...(p.type ? { type: p.type } : {}),
        },
      });
      const d = r.data;
      if (Array.isArray(d)) return { items: d, total: d.length, pages: 1 };
      return { items: d?.items ?? [], total: d?.total ?? 0, pages: d?.pages ?? 1 };
    },
    placeholderData: keepPreviousData,
  });
}


/** Employees below the full rate, with their schedule now and the full day they would get. */
export function partTimeEmployeesQuery(branchId: number | undefined) {
  return queryOptions({
    queryKey: [...tempOrderKeys.all, 'part-time', branchId ?? null] as const,
    queryFn: async (): Promise<PartTimeEmployee[]> => {
      const r = await apiClient.get(WORK_LEAVES_PART_TIME_EMPLOYEES, {
        params: branchId ? { organization_branch_id: branchId } : {},
      });
      return Array.isArray(r.data) ? r.data : [];
    },
  });
}

type Named = { id: number; name?: string | null } | null;

/** A permanent transfer to my branch that waits for my answer (backend `IncomingTransferRead`). */
export type IncomingTransfer = TempOrder & {
  transfer_to_branch?: Named;
  from_branch?: Named;
  from_department?: Named;
  from_job_position?: Named;
};

export function incomingTransfersQuery(branchId: number | undefined) {
  return queryOptions({
    queryKey: [...tempOrderKeys.all, 'incoming', branchId ?? null] as const,
    queryFn: async (): Promise<IncomingTransfer[]> => {
      const r = await apiClient.get(WORK_LEAVES_TRANSFERS_INCOMING, {
        params: branchId ? { organization_branch_id: branchId } : {},
      });
      return Array.isArray(r.data) ? r.data : [];
    },
  });
}
