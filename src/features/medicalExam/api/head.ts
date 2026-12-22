// Head doctor requests. Every decision answers with the fresh visit, which goes straight into the
// cache: refetching the employee card would journal one more «card opened».
import { infiniteQueryOptions, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { MEDICAL_HEAD_QUEUE, MEDICAL_STATION_SKIP, MEDICAL_VISIT, MEDICAL_VISIT_ACTION } from '@/api/urls';
import type { FinalizeBody, HeadFilter, HeadQueue, HeadRow, HeadVisit } from '../utils/head';
import { examKeys } from './queries';

export const HEAD_SIZE = 25;
export const HEAD_POLL_MS = 60_000;

export const headKeys = {
  queues: () => [...examKeys.all, 'head-queue'] as const,
  queue: (filter: HeadFilter, search: string) => [...headKeys.queues(), filter, search] as const,
  visit: (id: number) => [...examKeys.all, 'head-visit', id] as const,
};

/** An empty `status` means every status; a missing one means `awaiting_head`. */
export const fetchHeadQueue = (filter: HeadFilter, search: string, page: number) =>
  apiClient
    .get<HeadQueue>(MEDICAL_HEAD_QUEUE, {
      params: { status: filter === 'all' ? '' : filter, page, size: HEAD_SIZE, ...(search.trim() ? { search: search.trim() } : {}) },
    })
    .then((r) => r.data);

export const fetchHeadVisit = (id: number) => apiClient.get<HeadRow>(MEDICAL_VISIT(id)).then((r) => r.data);

export const finalizeVisit = ({ id, body }: { id: number; body: FinalizeBody }) =>
  apiClient.post<HeadVisit>(MEDICAL_VISIT_ACTION(id, 'finalize'), body).then((r) => r.data);

export const sendBackVisit = ({ id, specialtyIds, note }: { id: number; specialtyIds: number[]; note: string }) =>
  apiClient
    .post<HeadVisit>(MEDICAL_VISIT_ACTION(id, 'send-back'), { specialty_ids: specialtyIds, return_note: note.trim() })
    .then((r) => r.data);

export const reopenVisit = (id: number) => apiClient.post<HeadVisit>(MEDICAL_VISIT_ACTION(id, 'reopen')).then((r) => r.data);

export const skipStation = ({ stationId, reason }: { stationId: number; reason: string }) =>
  apiClient.post<HeadVisit>(MEDICAL_STATION_SKIP(stationId), { skip_reason: reason.trim() }).then((r) => r.data);

export const headQueueQuery = (filter: HeadFilter, search: string) =>
  infiniteQueryOptions({
    queryKey: headKeys.queue(filter, search.trim()),
    queryFn: ({ pageParam }) => fetchHeadQueue(filter, search, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.size < last.total ? last.page + 1 : undefined),
    refetchInterval: HEAD_POLL_MS,
  });

export const headVisitQuery = (id: number) =>
  queryOptions({ queryKey: headKeys.visit(id), queryFn: () => fetchHeadVisit(id), enabled: id > 0 });

function useHeadDecision<V>(mutationFn: (vars: V) => Promise<HeadVisit>) {
  const qc = useQueryClient();
  return useMutation({
    meta: { skipErrorToast: true },
    mutationFn,
    onSuccess: (visit) => {
      qc.setQueryData<HeadRow>(headKeys.visit(visit.id), (old) => (old ? { ...old, visit } : old));
      void qc.invalidateQueries({ queryKey: headKeys.queues() });
    },
  });
}

export const useFinalizeVisit = () => useHeadDecision(finalizeVisit);
export const useSendBack = () => useHeadDecision(sendBackVisit);
export const useReopenVisit = () => useHeadDecision(reopenVisit);
export const useSkipStation = () => useHeadDecision(skipStation);
