// KPP posti so'rovlari — web v2 `features/kpp/useKpp.ts` bilan bir xil manbalar.
import { queryOptions, keepPreviousData } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { unwrapList } from '@/api/response';
import { PARKING_EVENTS, PARKING_VISITOR_REQUESTS, VISITORS_LIST, VISITOR_TURNSTILE_ATTENDANCE } from '@/api/urls';
import type { Visitor } from '@/types';
import { pagedListOptions } from '@/lib/pagedList';

export type VisitFilter = 'all' | 'today' | 'yesterday' | 'never';

export type VisitorPass = {
  id?: number;
  event_id?: number | string;
  visitor_id?: number;
  happen_time?: string;
  direction_type?: string;
  visitor?: { id?: number; legal_name?: string | null; photo_path?: string | null; photo_thumb_path?: string | null } | null;
  turnstile?: { display_name?: string | null; acs_dev_name?: string | null } | null;
};

export type VehicleRequestStatus = 'pending' | 'approved' | 'rejected';

export type CarPassenger = {
  id: number;
  legal_name: string | null;
  organization_name: string | null;
  photo_path: string | null;
  photo_thumb_path: string | null;
};

/** The car a guest owns (`vehicle_request` on a visitor row) — web v2 `VisitorVehicleRequest`. */
export type VisitorVehicleRequest = {
  id: number;
  plate_number: string;
  vehicle_model: string | null;
  status: VehicleRequestStatus;
  reason?: string;
  passengers?: CarPassenger[];
};

/** The car a guest rides in — another guest's request (web v2 `CarRide`). */
export type CarRide = {
  request_id: number;
  plate_number: string;
  vehicle_model: string | null;
  status: VehicleRequestStatus;
  owner_visitor_id?: number | null;
  owner_name?: string | null;
};

/** A row of `parking/visitor-requests` — one car with its owner (web v2 `VisitorCarRow`). */
export type VisitorCarRow = VisitorVehicleRequest & {
  visitor_id: number;
  visitor_name: string;
  visitor_organization: string | null;
  visitor_photo_thumb_path: string | null;
  visitor_photo_path: string | null;
  host_employee_name: string | null;
  host_employee_internal_phone?: string | null;
  valid_from: string | null;
  valid_until: string | null;
  created_at?: string;
};

/** A row of the barrier camera log (subset of web v2 `AnprEvent` the read-only post view needs). */
export type BarrierEvent = {
  id: number;
  plate_number: string;
  happen_time: string;
  direction: 'entrance' | 'exit';
  list_status: 'allow' | 'block' | 'other';
  camera_name: string | null;
  known: boolean;
  owner_name: string | null;
  model_name: string | null;
};

export const kppKeys = {
  all: ['kpp'] as const,
  visitors: (search: string, visit: VisitFilter, branchId: number | undefined) =>
    ['kpp', 'visitors', search, visit, branchId ?? null] as const,
  events: (day: string, visitorId: number | null) => ['kpp', 'events', day, visitorId] as const,
  cars: ['kpp', 'cars'] as const,
  barrier: (day: string) => ['kpp', 'barrier', day] as const,
};

export const KPP_VISITORS_PAGE = 50;

// Sahifalab (2026-10-06): ilgari bitta `size: 200` so'rov — 200 dan keyingi mehmonlar
// ro'yxatda umuman ko'rinmasdi («ro'yxat katta bo'lsa kesib tashlayapti»).
export function kppVisitorsQuery({ search, visit, branchId }: { search: string; visit: VisitFilter; branchId: number | undefined }) {
  return {
    ...pagedListOptions<Visitor>({
      queryKey: kppKeys.visitors(search, visit, branchId),
      url: VISITORS_LIST,
      params: { search, visit, organization_branch_id: branchId },
      size: KPP_VISITORS_PAGE,
      refetchInterval: 120_000,
    }),
    placeholderData: keepPreviousData,
  };
}

export function visitorEventsQuery(day: string, visitorId: number | null) {
  return queryOptions({
    queryKey: kppKeys.events(day, visitorId),
    queryFn: () =>
      apiClient
        .get(VISITOR_TURNSTILE_ATTENDANCE, {
          params: { date_from: day, date_to: day, ...(visitorId ? { visitor_id: visitorId } : {}) },
        })
        .then((r) => unwrapList<VisitorPass>(r.data)),
    placeholderData: keepPreviousData,
    refetchInterval: 120_000,
  });
}

/** Guest cars of the post, polled every 60 s (web v2 `useVisitorCars(1, 100, undefined, true, true)`). */
export function kppCarsQuery() {
  return queryOptions({
    queryKey: kppKeys.cars,
    queryFn: () =>
      apiClient
        .get(PARKING_VISITOR_REQUESTS, { params: { page: 1, size: 100, current: true } })
        .then((r) => unwrapList<VisitorCarRow>(r.data)),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
}

/** The day's barrier camera log (web v2 `usePlateEvents`, today only, first 100 rows). */
export function kppBarrierQuery(day: string) {
  return queryOptions({
    queryKey: kppKeys.barrier(day),
    queryFn: () =>
      apiClient
        .get(PARKING_EVENTS, { params: { page: 1, size: 100, date_from: day, date_to: day } })
        .then((r) => unwrapList<BarrierEvent>(r.data)),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });
}
