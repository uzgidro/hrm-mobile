// Connects the chosen branch to the requests (`api/branchScope`) and refreshes the lists when it changes.
import type { QueryClient } from '@tanstack/react-query';
import { setBranchResolver } from '@/api/branchScope';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasGlobalBranchScope, needsBranchPicker, userBranchIds } from '@/utils/userBranch';
import { pickerBranchesQuery, resolveActiveBranch } from './useActiveBranch';

/** Key roots of the lists that get the branch from the client, so their keys do not carry it. */
const SCOPED_KEYS: ReadonlySet<unknown> = new Set([
  'order-acts', 'letters', 'documents', 'support-tickets', 'reports', 'projects', 'services', 'trainings', 'ijro',
  'mobile-checkins', 'turnstiles-admin', 'learning', 'kpi',
]);

const isScoped = (key: readonly unknown[]) => SCOPED_KEYS.has(key[0]) || (key[0] === 'dashboard' && key[1] === 'faces');

/** The branch for requests: only accounts that can switch, others are limited by the server. */
export async function branchForRequests(queryClient: QueryClient): Promise<number | undefined> {
  const user = useAuthStore.getState().user;
  if (!needsBranchPicker(user)) return undefined;
  const { userId, selected } = useBranchStore.getState();
  const needList = hasGlobalBranchScope(user) && !userBranchIds(user).length;
  const branches = needList ? await queryClient.ensureQueryData(pickerBranchesQuery(true)).catch(() => undefined) : undefined;
  return resolveActiveBranch(user, { userId, selected }, branches);
}

export function wireBranchScope(queryClient: QueryClient): () => void {
  setBranchResolver(() => branchForRequests(queryClient));
  const off = useBranchStore.subscribe((state, prev) => {
    if (!prev.hydrated || (state.selected === prev.selected && state.userId === prev.userId)) return;
    // Reset, not invalidate: rows of the previous branch must not stay under the new name.
    void queryClient.resetQueries({ predicate: (q) => isScoped(q.queryKey) });
  });
  return () => {
    off();
    setBranchResolver(null);
  };
}
