import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { syncTurnstile, unsyncedKey } from '../api/accounts';

/** «Turniketga yuborish» for one person: ask by name, push, report. */
export function useTurnstileSync() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const mutation = useMutation({
    meta: { skipErrorToast: true },
    mutationFn: ({ id }: { id: number; name: string }) => syncTurnstile(id),
    onSuccess: (_d, { name }) => toast.success(t('employees.account.turnstileDone', { name })),
    onError: (e, { name }) =>
      toast.error(`${name}: ${getApiErrorMessage(e, t('employees.account.turnstileError'))}`),
    // A failed push may still have removed the old person code, so the list is stale either way.
    onSettled: () => void qc.invalidateQueries({ queryKey: unsyncedKey }),
  });
  const send = async (id: number, name: string) => {
    const ok = await confirm({
      title: t('employees.account.turnstileTitle'),
      message: t('employees.account.turnstileConfirm', { name }),
      confirmLabel: t('employees.account.turnstileSend'),
      cancelLabel: t('common.cancel'),
    });
    if (ok) mutation.mutate({ id, name });
  };
  return { send, pendingId: mutation.isPending ? mutation.variables.id : null };
}
