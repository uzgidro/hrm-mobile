import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { SPEECH_SAMPLES } from '@/api/urls';
import type { SampleStatus, SamplesPage } from '../utils/speechSamples';

export const SPEECH_PAGE_SIZE = 25;

export const speechKeys = {
  all: ['speech-samples'] as const,
  list: (p: object) => [...speechKeys.all, 'list', p] as const,
};

/** Master-admin only; 403 is not retried (same as the web page). */
export function speechSamplesQuery(params: Record<string, string>, page: number, enabled = true) {
  const p = { ...params, page, size: SPEECH_PAGE_SIZE };
  return queryOptions({
    queryKey: speechKeys.list(p),
    queryFn: () =>
      apiClient.get<Partial<SamplesPage>>(SPEECH_SAMPLES, { params: p }).then((r): SamplesPage => {
        const d = r.data ?? {};
        const total = d.total ?? 0;
        return {
          total,
          items: d.items ?? [],
          counts: { new: 0, checked: 0, rejected: 0, ...d.counts },
          seconds: { new: 0, checked: 0, rejected: 0, ...d.seconds },
          models: d.models ?? [],
          keeping: d.keeping ?? true,
          keep_days: d.keep_days ?? 0,
          page: d.page ?? page,
          pages: d.pages ?? Math.max(1, Math.ceil(total / SPEECH_PAGE_SIZE)),
        };
      }),
    enabled,
    retry: false,
    placeholderData: keepPreviousData,
  });
}

export const patchSample = (id: number, body: { corrected_text: string; status?: SampleStatus }) =>
  apiClient.patch(`${SPEECH_SAMPLES}/${id}`, body).then((r) => r.data);

export const deleteSample = (id: number) => apiClient.delete(`${SPEECH_SAMPLES}/${id}`).then((r) => r.data);

export const bulkStatus = (ids: number[], status: SampleStatus) =>
  apiClient
    .post<{ updated: number; skipped?: number }>(`${SPEECH_SAMPLES}/bulk-status`, { ids, status })
    .then((r) => r.data);

export const bulkDelete = (ids: number[]) =>
  apiClient.post<{ deleted: number }>(`${SPEECH_SAMPLES}/bulk-delete`, { ids }).then((r) => r.data);
