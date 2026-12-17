// Management dashboard of the sanatorium: one read-only request. Money is a string; `change.*` is a percent
// (points for occupancy / rating / average stay); null = nothing to compare with.
import { queryOptions } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { SANATORIUM_MANAGEMENT } from '@/api/urls';
import { sanKeys } from './queries';
import type { Analytics } from './sections2';

export type AttentionKind = 'overstay' | 'left_in_debt' | 'late_arrival' | 'old_requests' | 'no_doctor' | 'rooms_out' | 'conclusions';
export type MgmtNow = {
  beds_total: number; beds_taken: number; beds_free: number; occupancy_percent: number;
  in_house: number; in_house_by_type: Record<string, number>;
  arrivals: { expected: number; done: number };
  departures: { expected: number; done: number };
  leaving_tomorrow: number; meals: number;
  visits: { total: number; done: number; missed: number };
  treatments: { active: number; done: number };
  collected: string; debt: string; debt_booked: string; new_requests: number;
};
export type MgmtAttention = { kind: AttentionKind | string; level: 'danger' | 'warning' | 'info' | string; count: number; amount?: string };
export type MgmtForecast = { date: string; occupied: number; percent: number; arrivals: number; departures: number };
export type MgmtNumbers = {
  occupancy_percent: number; arrivals: number; departures: number; average_stay: number | null; revenue: string | null;
  collected: string; visits_done: number; rating: number | null;
};
export type MgmtChange = { [K in keyof MgmtNumbers]: number | null };
export type MgmtGuests = {
  total: number; people: number; returning: number;
  by_type: Record<string, number>; by_sex: Record<string, number>;
  by_age: { group: string; count: number }[];
  organizations: { name: string; guests: number; amount: string }[];
};
export type MgmtRoomSplit = { name: string | null; rooms: number; beds: number; nights: number; percent: number };
export type MgmtDebtor = { stay_id: number; guest_id: number; name: string; room: string | null; from: string; to: string; status: string; debt: string };
export type MgmtLowRating = { stay_id: number; name: string | null; overall: number; comment: string | null; at: string };
export type Management = {
  today: string; at: string;
  now: MgmtNow;
  attention: MgmtAttention[];
  forecast: MgmtForecast[];
  period: Analytics;
  numbers: MgmtNumbers;
  previous: { from: string; to: string } & MgmtNumbers;
  change: MgmtChange;
  collected_daily: { date: string; amount: string }[];
  months: { month: string; arrivals: number; collected: string; occupancy_percent: number }[];
  guests: MgmtGuests;
  rooms: { by_building: MgmtRoomSplit[]; by_type: MgmtRoomSplit[] };
  debtors: MgmtDebtor[];
  low_ratings: MgmtLowRating[];
};

export const mgmtKey = (from: string, to: string) => [...sanKeys.all, 'management', from, to] as const;

/** `enabled` must be false unless the server said `sanatorium_management` (an older server has no such route). */
export const managementQuery = (from: string, to: string, enabled = true) =>
  queryOptions({
    queryKey: mgmtKey(from, to),
    queryFn: () => apiClient.get<Management>(SANATORIUM_MANAGEMENT, { params: { from, to } }).then((r) => r.data),
    enabled,
  });
