// Dictation requests. The server answers `enabled` only to doctors and only when speech recognition is set up.
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { appendFile, type UploadFile } from '@/api/formFile';
import { MEDICAL_DICTATION } from '@/api/urls';
import { canRecord } from './recorder';

const dictationQuery = queryOptions({
  queryKey: ['medicalDictation'] as const,
  queryFn: () => apiClient.get<{ enabled?: boolean }>(MEDICAL_DICTATION).then((r) => !!r.data?.enabled),
  staleTime: 10 * 60_000,
  retry: false,
  // A server without the route must not greet the doctor with an error: there is just no button.
  meta: { skipErrorToast: true },
});

export function useDictationEnabled(): boolean {
  const able = canRecord();
  return !!useQuery({ ...dictationQuery, enabled: able }).data && able;
}

/** Speech → text. Neither is stored on the server. */
export async function sendSpeech(file: UploadFile, signal?: AbortSignal): Promise<string> {
  const fd = new FormData();
  await appendFile(fd, 'file', file);
  const r = await apiClient.post<{ text?: string }>(MEDICAL_DICTATION, fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60_000,
    signal,
  });
  return r.data?.text?.trim() ?? '';
}
