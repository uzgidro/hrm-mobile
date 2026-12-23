import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { VISITORS_LIST, VISITOR_DETAIL, EMPLOYEE_VALIDATE_PHOTO } from '@/api/urls';
import type { Visitor } from '@/types';
import { invalidateAfterDelete } from '@/lib/invalidateAfterAction';
import { visitorKeys } from './queries';

export interface VisitorPayload {
  legal_name: string;
  organization_name?: string;
  job_position?: string;
  telegram_username?: string;
  phone_number?: string;
  valid_from?: string;
  valid_until?: string;
  organization_branch_id?: number;
  photo_base64?: string;
  /** Tizimdagi xodim — server ism/rasmni xodim yozuvidan ko'chiradi. */
  source_employee_id?: number;
}

// ── Request functions (pure data access; unit-testable without React) ────────
export function createVisitor(payload: VisitorPayload): Promise<Visitor> {
  // The answer comes after the turnstile servers have been written to.
  return apiClient.post<Visitor>(VISITORS_LIST, payload, { timeout: 120_000 }).then((r) => r.data);
}

export function updateVisitor(id: number, payload: VisitorPayload): Promise<Visitor> {
  return apiClient.patch<Visitor>(VISITOR_DETAIL(id), payload).then((r) => r.data);
}

export function deleteVisitor(id: number): Promise<void> {
  return apiClient.delete(VISITOR_DETAIL(id)).then(() => undefined);
}

// Best-effort terminal face-check (mirrors the web guest form).
export async function validateVisitorPhoto(
  base64: string
): Promise<{ accepted: boolean; message?: string }> {
  const { data } = await apiClient.post(EMPLOYEE_VALIDATE_PHOTO, { photo_base64: base64 });
  return { accepted: data?.accepted !== false, message: data?.message };
}

// ── Mutation hooks ──────────────────────────────────────────────────────────
// Each invalidates the whole visitors subtree on success (one call refreshes
// the list and any open detail via the hierarchical key).
export function useCreateVisitor() {
  const qc = useQueryClient();
  return useMutation({
    // The screen shows this error itself (toast / inline) — no second global toast.
    meta: { skipErrorToast: true },
    mutationFn: createVisitor,
    onSuccess: () => qc.invalidateQueries({ queryKey: visitorKeys.all }),
  });
}

export function useUpdateVisitor(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // The screen shows this error itself (toast / inline) — no second global toast.
    meta: { skipErrorToast: true },
    mutationFn: (payload: VisitorPayload) => updateVisitor(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: visitorKeys.all }),
  });
}

export function useDeleteVisitor() {
  const qc = useQueryClient();
  return useMutation({
    // The screen shows this error itself (toast / inline) — no second global toast.
    meta: { skipErrorToast: true },
    mutationFn: deleteVisitor,
    onSuccess: (_data, id) => afterVisitorDeleted(qc, id),
  });
}

/**
 * After a delete: drop the visitor's own detail query (cancel + remove) BEFORE
 * refreshing the lists — invalidating `visitorKeys.all` refetched the still-open
 * detail → `GET visitors/{id}` 404 → an error toast after the delete (same fix
 * as leaves / letters, QA 2026-10-05).
 */
export function afterVisitorDeleted(qc: QueryClient, id: number): Promise<void> {
  return invalidateAfterDelete(qc, [visitorKeys.detail(id)], visitorKeys.all);
}
