import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import {
  KPI_TASKS, KPI_TASK_DETAIL, KPI_TASK_SET_STATUS, KPI_TASK_SET_GRADE, KPI_TASK_SUBMIT,
  KPI_TASK_REVIEW, KPI_ENTRY_DETAIL, KPI_ENTRY_STATUS, KPI_ENTRIES_BULK_STATUS,
} from '@/api/urls';
import type { KpiEntry, KpiTask } from '@/types';
import type { EntryAction } from '../permissions';
import { kpiKeys } from './queries';

// ── Request functions (pure data access; unit-testable without React) ────────
// Verifix task flow: a task is created with an optional score; set-grade edits
// the score; set-status moves it through the per-branch catalog. Who may do
// what comes from entry.my_access (see utils canEditTask/canGradeTask/canSetStatus).

// Parse a score input to a number or null. Comma decimals are normalized (RU/UZ
// keyboards emit them); empty or garbage input → null (score is optional — the
// backend treats a missing/null score as unset).
function toScore(input: number | string | null | undefined): number | null {
  if (input == null || input === '') return null;
  const n = Number(String(input).replace(',', '.'));
  return Number.isNaN(n) ? null : n;
}

// Create a task. score is optional — omitted from the body when absent so the
// backend applies its own default rather than receiving an explicit null.
export function addKpiTask(
  entryId: number,
  name: string,
  score?: number | string | null,
): Promise<KpiTask> {
  const s = toScore(score);
  const body = s == null ? { entry_id: entryId, name } : { entry_id: entryId, name, score: s };
  return apiClient.post<KpiTask>(KPI_TASKS, body).then((r) => r.data);
}

export function updateKpiTask(id: number, name: string): Promise<KpiTask> {
  return apiClient.patch<KpiTask>(KPI_TASK_DETAIL(id), { name }).then((r) => r.data);
}

export function deleteKpiTask(id: number): Promise<void> {
  return apiClient.delete(KPI_TASK_DETAIL(id)).then(() => undefined);
}

// Move a task to a catalog status (status_id is the FK, an int — not a string).
// The backend recomputes the entry fact from statuses that count_for_fact.
export function setTaskStatus(id: number, statusId: number): Promise<KpiTask> {
  return apiClient.post<KpiTask>(KPI_TASK_SET_STATUS(id), { status_id: statusId }).then((r) => r.data);
}

// Set/clear a task score. Empty input clears it (score: null). The backend
// rejects garbage/negative/over-100000 with 400 kpi_task_bad_score, which the
// global mutation toast surfaces (detail is a localized string).
export function setTaskGrade(id: number, score: number | string | null): Promise<KpiTask> {
  return apiClient.post<KpiTask>(KPI_TASK_SET_GRADE(id), { score: toScore(score) }).then((r) => r.data);
}

// Owner hands a draft task in (draft -> submitted).
export function submitKpiTask(id: number): Promise<KpiTask> {
  return apiClient.post<KpiTask>(KPI_TASK_SUBMIT(id), {}).then((r) => r.data);
}

export interface TaskReview {
  approve: boolean;
  score?: number | string | null;
  note?: string;
}

// Confirm with a grade or reject with a note (body of `KpiTaskReview`).
export function reviewKpiTask(id: number, { approve, score, note }: TaskReview): Promise<KpiTask> {
  return apiClient
    .post<KpiTask>(KPI_TASK_REVIEW(id), {
      action: approve ? 'confirm' : 'reject',
      score: approve ? toScore(score) : null,
      review_note: note?.trim() || null,
    })
    .then((r) => r.data);
}

// Manual fact and nothing else: a fact-insert stakeholder may not send the plan.
export function saveKpiFact(entryId: number, fact: number): Promise<KpiEntry> {
  return apiClient.patch<KpiEntry>(KPI_ENTRY_DETAIL(entryId), { fact_value: fact }).then((r) => r.data);
}

export function setEntryStatus(entryId: number, action: EntryAction): Promise<KpiEntry> {
  return apiClient.post<KpiEntry>(KPI_ENTRY_STATUS(entryId), { action }).then((r) => r.data);
}

export interface BulkStatusRow {
  id: number;
  ok: boolean;
  reason?: string | null;
  code?: string | null;
  message?: string | null;
}

export interface BulkStatusResult {
  changed: number;
  failed: number;
  total: number;
  results: BulkStatusRow[];
}

export function bulkEntryStatus(ids: number[], action: EntryAction): Promise<BulkStatusResult> {
  return apiClient
    .post<BulkStatusResult>(KPI_ENTRIES_BULK_STATUS, { ids, action })
    .then((r) => r.data);
}

// ── Mutation hooks ───────────────────────────────────────────────────────────
// Each invalidates the whole kpi subtree on success: the entry detail refreshes
// its task list AND the scorecard refreshes fact/result columns (task scores in
// counts_for_fact statuses roll into entry.fact_value on the backend).
function useInvalidateKpi() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: kpiKeys.all });
}

export function useAddKpiTask(entryId: number) {
  const invalidate = useInvalidateKpi();
  return useMutation({
    mutationFn: ({ name, score }: { name: string; score?: number | string | null }) =>
      addKpiTask(entryId, name, score),
    onSuccess: invalidate,
  });
}

export function useUpdateKpiTask() {
  const invalidate = useInvalidateKpi();
  return useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) => updateKpiTask(id, name),
    onSuccess: invalidate,
  });
}

export function useDeleteKpiTask() {
  const invalidate = useInvalidateKpi();
  return useMutation({
    mutationFn: deleteKpiTask,
    onSuccess: invalidate,
  });
}

export function useSetTaskStatus() {
  const invalidate = useInvalidateKpi();
  return useMutation({
    mutationFn: ({ id, statusId }: { id: number; statusId: number }) => setTaskStatus(id, statusId),
    onSuccess: invalidate,
  });
}

export function useSetTaskGrade() {
  const invalidate = useInvalidateKpi();
  return useMutation({
    mutationFn: ({ id, score }: { id: number; score: number | string | null }) => setTaskGrade(id, score),
    onSuccess: invalidate,
  });
}

export function useSubmitKpiTask() {
  const invalidate = useInvalidateKpi();
  return useMutation({ mutationFn: submitKpiTask, onSuccess: invalidate });
}

export function useReviewKpiTask() {
  const invalidate = useInvalidateKpi();
  return useMutation({
    mutationFn: ({ id, ...review }: TaskReview & { id: number }) => reviewKpiTask(id, review),
    onSuccess: invalidate,
  });
}

export function useSaveKpiFact(entryId: number) {
  const invalidate = useInvalidateKpi();
  return useMutation({ mutationFn: (fact: number) => saveKpiFact(entryId, fact), onSuccess: invalidate });
}

export function useSetEntryStatus(entryId: number) {
  const invalidate = useInvalidateKpi();
  return useMutation({ mutationFn: (action: EntryAction) => setEntryStatus(entryId, action), onSuccess: invalidate });
}

export function useBulkEntryStatus() {
  const invalidate = useInvalidateKpi();
  return useMutation({
    mutationFn: ({ ids, action }: { ids: number[]; action: EntryAction }) => bulkEntryStatus(ids, action),
    onSuccess: invalidate,
  });
}
