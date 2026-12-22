import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { EMPLOYEE_PHONES } from '@/api/urls';
import type { PhoneDirectoryEntry } from '@/types';
import { directoryKeys } from './queries';

/** Strict body on the server: only these two fields, and only the changed ones. */
export type PhonePatch = { phone_number?: string | null; internal_phone_number?: string | null };

export const updatePhones = (id: number, body: PhonePatch) =>
  apiClient.patch<PhoneDirectoryEntry>(EMPLOYEE_PHONES(id), body).then((r) => r.data);

export function useUpdatePhones() {
  const qc = useQueryClient();
  return useMutation({
    meta: { skipErrorToast: true },
    mutationFn: ({ id, body }: { id: number; body: PhonePatch }) => updatePhones(id, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: directoryKeys.all });
      void qc.invalidateQueries({ queryKey: ['employees'] });
      void qc.invalidateQueries({ queryKey: ['team-employees-all'] });
    },
  });
}
