import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { unwrapList } from '@/api/response';
import { AUTH_SESSION, AUTH_SESSIONS } from '@/api/urls';
import type { SessionRow } from '../utils/sessions';

const sessionsKey = ['auth-sessions'] as const;

export const sessionsQuery = () =>
  queryOptions({
    queryKey: sessionsKey,
    queryFn: () => apiClient.get(AUTH_SESSIONS).then((r) => unwrapList<SessionRow>(r.data)),
    refetchOnMount: 'always',
  });

export function useRevokeSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => apiClient.delete(AUTH_SESSION(id)),
    meta: { skipErrorToast: true },
    onSettled: () => void qc.invalidateQueries({ queryKey: sessionsKey }),
  });
}
