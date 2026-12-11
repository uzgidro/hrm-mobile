// The introduction's offer state, shared with the web: the server counts the day in Tashkent time and remembers
// «Boshlash» for good. An older server (404/405) simply never offers; the menu entry keeps working.
import { queryOptions, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { SANATORIUM_GUIDE } from '@/api/urls';
import { isMissingEndpoint } from '../simple/utils';

export type GuideState = { offer: boolean; started: boolean };
export type GuideAction = 'start' | 'later';

export const guideKey = (userId: unknown, day: string) => ['sanatorium', 'guide', userId ?? 0, day] as const;

async function fetchGuide(): Promise<GuideState | null> {
  try {
    const d = (await apiClient.get<GuideState>(SANATORIUM_GUIDE)).data;
    return d && typeof d.offer === 'boolean' ? d : null;
  } catch (e) {
    if (isMissingEndpoint(e)) return null;
    throw e;
  }
}

/** The date is part of the key: a screen left open overnight asks again in the morning. */
export const guideQuery = (userId: unknown, day: string, enabled: boolean) =>
  queryOptions({ queryKey: guideKey(userId, day), queryFn: fetchGuide, enabled, staleTime: 10 * 60_000, retry: false, meta: { skipErrorToast: true } });

export const postGuide = (action: GuideAction) => apiClient.post<GuideState>(SANATORIUM_GUIDE, { action }).then((r) => r.data);

/** Answers at once on screen; if the request is lost the offer simply comes back next time. */
export function useGuideAnswer(userId: unknown, day: string) {
  const qc = useQueryClient();
  return (action: GuideAction) => {
    const next: GuideState = { offer: false, started: action === 'start' };
    qc.setQueryData(guideKey(userId, day), next);
    void postGuide(action).catch(() => undefined);
  };
}
