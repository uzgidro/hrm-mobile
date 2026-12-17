// Unfinished visits on the server. An older server has no such routes (404 / 405): null, nothing is drawn.
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { unwrapList } from '@/api/response';
import { SANATORIUM_APPOINTMENT_DRAFT, SANATORIUM_VISIT_DRAFTS } from '@/api/urls';
import { isMissingEndpoint } from '../simple/utils';
import type { VisitDraft, VisitDraftRow, VisitDraftText } from '../types2';
import { sanKeys } from './queries';

const quiet = { skipErrorToast: true };
export const draftKeys = {
  one: (id: number) => [...sanKeys.all, 'visit-draft', id] as const,
  // Beside the day lists: a visit opened from here is found in the cache like one of today's.
  list: () => [...sanKeys.all, 'appointments', 'drafts'] as const,
};

async function orNull<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (e) {
    if (isMissingEndpoint(e)) return null;
    throw e;
  }
}
export const fetchVisitDraft = (id: number) => orNull(() => apiClient.get<VisitDraft>(SANATORIUM_APPOINTMENT_DRAFT(id)).then((r) => r.data ?? null));
export const fetchVisitDrafts = () => orNull(() => apiClient.get(SANATORIUM_VISIT_DRAFTS).then((r) => unwrapList<VisitDraftRow>(r.data)));
/** All three empty = the draft is deleted. */
export const saveVisitDraft = (id: number, body: VisitDraftText) => apiClient.put<VisitDraft>(SANATORIUM_APPOINTMENT_DRAFT(id), body).then((r) => r.data);

/** Always asked anew: the draft may have been changed on another device. */
export const visitDraftQuery = (id: number, enabled: boolean) =>
  queryOptions({ queryKey: draftKeys.one(id), queryFn: () => fetchVisitDraft(id), enabled, retry: false, gcTime: 0, staleTime: Infinity, meta: quiet });
export const useVisitDrafts = (enabled: boolean) =>
  useQuery({ queryKey: draftKeys.list(), queryFn: fetchVisitDrafts, enabled, retry: false, meta: quiet, refetchInterval: (q) => (q.state.data !== null ? 60_000 : false) });
