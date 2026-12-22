import type { KpiEntry, KpiEntryAccess, KpiMyPermissions, KpiTask, KpiTaskStatus } from '@/types';
import { canEditTask, canGradeTask, canSetStatus, isEntryLocked } from './utils';

// Who may do what on a KPI entry: web v2 KpiPage `EntryDetail`, checked against
// backend services/kpi.py. `master` = master admin, the only account the server
// lets act on its own work.

export type GrantKey = readonly [screen: string, action: string];

/** Mirror of the server matrix check: exact match, master admin passes. */
export function canAll(perms: KpiMyPermissions | null | undefined, keys: readonly GrantKey[]): boolean {
  if (!perms) return false;
  if (perms.roles.includes('master-admin')) return true;
  return keys.every(([screen, action]) => !!perms.grants?.[screen]?.includes(action));
}

export interface TaskActions {
  submit: boolean;
  /** Confirm (with a grade) or reject (with a note). */
  review: boolean;
  grade: boolean;
  status: boolean;
  rename: boolean;
  remove: boolean;
}

export function taskActions(
  entry: KpiEntry,
  task: KpiTask,
  master: boolean,
): TaskActions {
  const a = entry.my_access;
  const open = !!a && !isEntryLocked(entry);
  const draft = task.status === 'draft';
  const own = !!a?.is_owner && !master;
  const edit = open && canEditTask(a);
  return {
    submit: open && !!a.is_owner && draft,
    // `review_task` refuses the owner's own task (kpi_task_self_review).
    review: open && !own && task.status === 'submitted' && (a.task_approve_access || a.manage_access),
    grade: open && canGradeTask(a) && !task.task_status?.counts_for_fact,
    status: open && canSetStatus(a),
    rename: edit && draft,
    remove: edit && (draft || !!a?.manage_access),
  };
}

/** Catalogue statuses offered for a task. The owner may not move it into a counting one. */
export function statusChoices(
  statuses: KpiTaskStatus[],
  access: KpiEntryAccess | null | undefined,
  master: boolean,
): KpiTaskStatus[] {
  const own = !!access?.is_owner && !master;
  return statuses.filter((s) => s.is_active !== false && !(own && s.counts_for_fact));
}

/** Manual fact (PATCH kpi/entries/{id}): flag, manual-fact indicator, open entry and matrix keys. */
export function canEnterFact(entry: KpiEntry, perms: KpiMyPermissions | null | undefined): boolean {
  const manual = (entry.indicator?.fact_source ?? 'manual') === 'manual' && !entry.indicator?.has_tasks;
  return (
    !isEntryLocked(entry) &&
    !!entry.my_access?.fact_insert_access &&
    manual &&
    canAll(perms, [['kpi', 'edit'], ['employee_performance', 'kpi_edit']])
  );
}

/** Non-negative number with a comma or dot; null = do not save. */
export function parseFact(input: string): number | null {
  const raw = input.trim().replace(',', '.');
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

// ── Entry status (N → I → D, one step at a time) ─────────────────────────────

export type EntryAction = 'set_in_progress' | 'set_done' | 'clear_done' | 'clear_in_progress';

export const ENTRY_ACTIONS: EntryAction[] = ['set_in_progress', 'set_done', 'clear_done', 'clear_in_progress'];

const FROM: Record<EntryAction, string> = {
  set_in_progress: 'N',
  set_done: 'I',
  clear_done: 'D',
  clear_in_progress: 'I',
};

const normStatus = (s?: string | null) => (!s || s === 'draft' ? 'N' : s === 'locked' ? 'D' : s);

/**
 * The server takes a stakeholder of the entry, or a KPI manager who also holds
 * the matrix grant (`_entry_status_step` refuses a grant holder who is neither).
 */
export function canEntryAction(
  entry: KpiEntry,
  perms: KpiMyPermissions | null | undefined,
  action: EntryAction,
): boolean {
  if (normStatus(entry.status) !== FROM[action]) return false;
  const a = entry.my_access;
  if (!a) return false;
  if (a.stakeholder_status_access) return true;
  return (
    a.manage_access &&
    canAll(perms, [
      ['employee_performance', `kpi_${action}`],
      ['kpi', 'set_status'],
      ['kpi_list', 'set_status'],
    ])
  );
}

export function entryActions(entry: KpiEntry, perms: KpiMyPermissions | null | undefined): EntryAction[] {
  return ENTRY_ACTIONS.filter((x) => canEntryAction(entry, perms, x));
}
