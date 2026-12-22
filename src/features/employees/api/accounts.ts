// Password issue and turnstile push of an employee — web v2 `useEmployees` / `EmployeesPage`.
import { queryOptions } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import {
  EMPLOYEE_PASSWORD_EMAIL_STATUS,
  EMPLOYEE_SET_PASSWORD,
  EMPLOYEE_SYNC_TURNSTILE,
  EMPLOYEES_TURNSTILE_UNSYNCED,
} from '@/api/urls';

export type IssuedPassword = {
  password: string;
  /** Where it was mailed; null when the card has no e-mail. */
  email: string | null;
  queued: boolean;
  /** null — nothing was queued. */
  task_id: string | null;
};

/**
 * The server makes the password, returns it once and mails it. Deliberately a plain request and
 * not a mutation: the answer must not sit in the query or mutation cache.
 */
export const issuePassword = (id: number, currentPassword?: string) =>
  apiClient
    .post<IssuedPassword>(EMPLOYEE_SET_PASSWORD(id), currentPassword ? { current_password: currentPassword } : {})
    .then((r) => r.data);

export type MailStatus = 'pending' | 'sent' | 'failed' | 'superseded';

export function passwordMailStatusQuery(id: number, taskId: string | null) {
  return queryOptions({
    queryKey: ['password-email-status', id, taskId] as const,
    queryFn: () =>
      apiClient
        .get<{ status?: MailStatus }>(EMPLOYEE_PASSWORD_EMAIL_STATUS(id), { params: { task_id: taskId } })
        .then((r) => r.data?.status ?? 'pending'),
    enabled: !!taskId,
  });
}

// HikCentral is called inside this request (delete, add, face, access levels).
const SYNC_TIMEOUT_MS = 120000;

export const syncTurnstile = (id: number) =>
  apiClient.post(EMPLOYEE_SYNC_TURNSTILE(id), {}, { timeout: SYNC_TIMEOUT_MS }).then((r) => r.data);

export type UnsyncedRow = { id: number; legal_name?: string | null; department?: string | null; has_pinfl: boolean };

export const unsyncedKey = ['employees', 'turnstile-unsynced'] as const;

export function turnstileUnsyncedQuery(branchId: number | undefined) {
  return queryOptions({
    queryKey: [...unsyncedKey, branchId ?? null] as const,
    queryFn: () =>
      apiClient
        .get<{ total: number; items: UnsyncedRow[] }>(EMPLOYEES_TURNSTILE_UNSYNCED, {
          params: branchId ? { organization_branch_id: branchId } : {},
        })
        .then((r) => ({ total: r.data?.total ?? 0, items: r.data?.items ?? [] })),
  });
}
