// Guest car requests at the barrier (web v2 ParkingTab «guests»): types and the decision rule.
import type { User } from '@/types';

export type GuestCarStatus = 'pending' | 'approved' | 'rejected';
export const GUEST_CAR_FILTERS = ['pending', 'approved', 'rejected', 'all'] as const;
export type GuestCarFilter = (typeof GUEST_CAR_FILTERS)[number];

export type GuestCarRequest = {
  id: number;
  plate_number: string;
  vehicle_model: string | null;
  reason?: string | null;
  status: GuestCarStatus;
  decision_note?: string | null;
  decided_by_name?: string | null;
  visitor_name: string;
  visitor_organization?: string | null;
  host_employee_name?: string | null;
  host_employee_internal_phone?: string | null;
  valid_from: string | null;
  valid_until: string | null;
  passengers?: { id: number; legal_name?: string | null }[];
};

/**
 * Only the barrier manager (or the master admin) decides: `/auth/me` `can_manage_parking` is the same
 * predicate as the server's `_assert_manage`. The KPP post sees the status only.
 */
export const canDecideGuestCars = (user?: User | null): boolean => user?.can_manage_parking === true;

/** Web: a pending car is approved or rejected; a rejected one may still be approved. */
export function guestCarActions(status: GuestCarStatus, canDecide: boolean): { approve: boolean; reject: boolean } {
  return {
    approve: canDecide && (status === 'pending' || status === 'rejected'),
    reject: canDecide && status === 'pending',
  };
}
