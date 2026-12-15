// Dictation requests. The server answers `enabled` only to doctors and only when speech recognition is set up.
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { appendFile, type UploadFile } from '@/api/formFile';
import { MEDICAL_DICTATION, SANATORIUM_DICTATION } from '@/api/urls';
import { isTemporary, listUnsent, putUnsent } from '@/lib/unsent';
import { canRecord } from './recorder';

/** Whose form it is: each module checks its own doctors, so each has its own address. */
export type DictationSource = 'medical' | 'sanatorium';
const URLS: Record<DictationSource, string> = { medical: MEDICAL_DICTATION, sanatorium: SANATORIUM_DICTATION };

const dictationQuery = (source: DictationSource) => queryOptions({
  queryKey: ['dictation', source] as const,
  queryFn: async () => {
    const id = `dictation|${source}`;
    try {
      const enabled = !!(await apiClient.get<{ enabled?: boolean }>(URLS[source])).data?.enabled;
      await putUnsent({ id, kind: 'cache', key: id, value: enabled });
      return enabled;
    } catch (e) {
      // The app was opened without a connection: the last answer still holds, the recording waits on the device.
      const [known] = isTemporary(e) ? await listUnsent('cache', id) : [];
      if (!known) throw e;
      return known.value === true;
    }
  },
  staleTime: 10 * 60_000,
  retry: false,
  // A server without the route must not greet the doctor with an error: there is just no button.
  meta: { skipErrorToast: true },
});

export function useDictationEnabled(source: DictationSource): boolean {
  const able = canRecord();
  return !!useQuery({ ...dictationQuery(source), enabled: able }).data && able;
}

/** Speech → text. Neither is stored on the server. */
export async function sendSpeech(source: DictationSource, file: UploadFile, signal?: AbortSignal): Promise<string> {
  const fd = new FormData();
  await appendFile(fd, 'file', file);
  const r = await apiClient.post<{ text?: string }>(URLS[source], fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60_000,
    signal,
  });
  return r.data?.text?.trim() ?? '';
}
