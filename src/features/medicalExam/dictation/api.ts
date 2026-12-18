// Dictation requests. The server answers `enabled` only to doctors and only when speech recognition is set up;
// `keeps` — the recordings are kept to retrain the speech model; `live` — the words can appear while speaking.
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { appendFile, type UploadFile } from '@/api/formFile';
import { MEDICAL_DICTATION, SANATORIUM_DICTATION } from '@/api/urls';
import { isTemporary, listUnsent, putUnsent } from '@/lib/unsent';
import { canRecord } from './recorder';
import { liveSupported } from './live';

export interface DictationStatus {
  enabled: boolean;
  keeps: boolean;
  live: boolean;
}
const OFF: DictationStatus = { enabled: false, keeps: false, live: false };

/** Whose form it is: each module checks its own doctors, so each has its own address. */
export type DictationSource = 'medical' | 'sanatorium';
const URLS: Record<DictationSource, string> = { medical: MEDICAL_DICTATION, sanatorium: SANATORIUM_DICTATION };

const dictationQuery = (source: DictationSource) => queryOptions({
  queryKey: ['dictation', source] as const,
  queryFn: async (): Promise<DictationStatus> => {
    const id = `dictation|${source}`;
    try {
      const d = (await apiClient.get<Partial<DictationStatus>>(URLS[source])).data;
      const status = { enabled: !!d?.enabled, keeps: !!d?.keeps, live: !!d?.live };
      await putUnsent({ id, kind: 'cache', key: id, value: status });
      return status;
    } catch (e) {
      // The app was opened without a connection: the last answer still holds, the recording waits on the device.
      const [known] = isTemporary(e) ? await listUnsent('cache', id) : [];
      if (!known) throw e;
      const v = known.value as Partial<DictationStatus> | boolean;
      // Without a connection there is no live text either.
      return typeof v === 'boolean' ? { ...OFF, enabled: v } : { enabled: !!v?.enabled, keeps: !!v?.keeps, live: false };
    }
  },
  staleTime: 10 * 60_000,
  retry: false,
  // A server without the route must not greet the doctor with an error: there is just no button.
  meta: { skipErrorToast: true },
});

/** What the server offers this user, as far as this phone can do it. */
export function useDictationStatus(source: DictationSource): DictationStatus {
  const able = canRecord();
  const data = useQuery({ ...dictationQuery(source), enabled: able }).data;
  if (!able || !data?.enabled) return OFF;
  return { enabled: true, keeps: data.keeps, live: data.live && liveSupported() };
}

export function useDictationEnabled(source: DictationSource): boolean {
  return useDictationStatus(source).enabled;
}

/**
 * Speech → text. The recording is kept on the server only when the master admin turned keeping on
 * (to retrain the speech model); `field` says which form field it was spoken into.
 */
export async function sendSpeech(source: DictationSource, file: UploadFile, signal?: AbortSignal, field?: string): Promise<string> {
  const fd = new FormData();
  await appendFile(fd, 'file', file);
  if (field) fd.append('field', field.slice(0, 120));
  const r = await apiClient.post<{ text?: string }>(URLS[source], fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60_000,
    signal,
  });
  return r.data?.text?.trim() ?? '';
}
