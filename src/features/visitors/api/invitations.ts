import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { unwrapList } from '@/api/response';
import { INVITATION, INVITATION_ACTION, INVITATIONS } from '@/api/urls';
import type { Invitation, InvitationBody } from '../utils/invitations';
import { visitorKeys } from './queries';

export const invitationKeys = {
  all: ['invitations'] as const,
  list: (visitorId: number) => [...invitationKeys.all, visitorId] as const,
};

export const invitationsQuery = (visitorId: number) =>
  queryOptions({
    queryKey: invitationKeys.list(visitorId),
    queryFn: () =>
      apiClient
        .get(INVITATIONS, { params: { visitor_id: visitorId, page: 1, size: 50 } })
        .then((r) => unwrapList<Invitation>(r.data)),
  });

export type InvitationAction = 'generate-qr' | 'accept' | 'finish';

/** Every change also moves the guest's card, the list and the tiles. */
function useInvitationMutation<V, R>(mutationFn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    meta: { skipErrorToast: true },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: invitationKeys.all });
      void qc.invalidateQueries({ queryKey: visitorKeys.all });
    },
  });
}

export const useCreateInvitation = () =>
  useInvitationMutation((body: InvitationBody) => apiClient.post<Invitation>(INVITATIONS, body).then((r) => r.data));

export const useInvitationAction = () =>
  useInvitationMutation(({ id, action }: { id: number; action: InvitationAction }) =>
    apiClient.post<Invitation>(INVITATION_ACTION(id, action)).then((r) => r.data),
  );

export const useDeleteInvitation = () => useInvitationMutation((id: number) => apiClient.delete(INVITATION(id)).then(() => id));
