import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { PARKING_VISITOR_REQUEST_DECISION, PARKING_VISITOR_REQUESTS } from '@/api/urls';
import { pagedListOptions } from '@/lib/pagedList';
import type { GuestCarFilter, GuestCarRequest } from '../utils/guestCars';

export const guestCarKeys = {
  all: ['parking', 'guest-cars'] as const,
  list: (f: GuestCarFilter) => [...guestCarKeys.all, f] as const,
  pending: () => [...guestCarKeys.all, 'pending-count'] as const,
};

export const guestCarsInfinite = (f: GuestCarFilter, enabled = true) =>
  pagedListOptions<GuestCarRequest>({
    queryKey: guestCarKeys.list(f),
    url: PARKING_VISITOR_REQUESTS,
    params: { status: f === 'all' ? undefined : f },
    size: 30,
    refetchInterval: 60_000,
    enabled,
  });

/** The server adds `pending` (all waiting requests) to every page it sends a manager. */
export const guestCarsPendingQuery = (enabled = true) =>
  queryOptions({
    queryKey: guestCarKeys.pending(),
    queryFn: () =>
      apiClient
        .get<{ pending?: number }>(PARKING_VISITOR_REQUESTS, { params: { status: 'pending', page: 1, size: 1 } })
        .then((r) => r.data?.pending ?? 0),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
    enabled,
  });

export function useDecideGuestCar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, approve, note }: { id: number; approve: boolean; note?: string }) =>
      apiClient.post(PARKING_VISITOR_REQUEST_DECISION(id, approve ? 'approve' : 'reject'), { note: note?.trim() || null }),
    meta: { skipErrorToast: true },
    // A refusal also refreshes: somebody else may have decided meanwhile.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: guestCarKeys.all });
      void qc.invalidateQueries({ queryKey: ['kpp', 'cars'] });
    },
  });
}
