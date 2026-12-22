import type { TFunction } from 'i18next';
import { confirm } from '@/lib/confirm';
import type { EntryAction } from '../permissions';

export const ENTRY_ACTION_KEY: Record<EntryAction, string> = {
  set_in_progress: 'kpi.actionInProgress',
  set_done: 'kpi.actionDone',
  clear_done: 'kpi.actionReopen',
  clear_in_progress: 'kpi.actionToDraft',
};

/** Moving a KPI back is confirmed as a destructive step. */
export const isReturnAction = (a: EntryAction) => a === 'clear_done' || a === 'clear_in_progress';

export function confirmEntryAction(t: TFunction, action: EntryAction, count: number): Promise<boolean> {
  return confirm({
    title: t(ENTRY_ACTION_KEY[action]),
    message: t('kpi.actionConfirm', { count }),
    confirmLabel: t(ENTRY_ACTION_KEY[action]),
    cancelLabel: t('common.cancel'),
    destructive: isReturnAction(action),
  });
}
