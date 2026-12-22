import { employeeBranchIds, isHR, isSiteMasterAdmin } from '@/utils/roles';
import type { User } from '@/types';

export const DOCUMENT_KINDS = ['passport', 'diploma', 'certificate', 'military', 'other'] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

/** `services/employee_document.py` `_MAX_BYTES`. */
export const DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;

export interface EmployeeDocument {
  id: number;
  kind: string;
  title?: string | null;
  original_name?: string | null;
  size_bytes?: number | null;
  uploaded_at?: string | null;
  url?: string | null;
}

/** Scans are read by the person themself, HR and the master admin (`_assert_can_read`). */
export function canViewDocuments(user: User | null | undefined, employeeId: number): boolean {
  return user?.employee?.id === employeeId || isHR(user) || isSiteMasterAdmin(user);
}

/**
 * Upload is HR / master admin only, even on one's own card, and a branch HR only for cards of its
 * own branches (`_assert_can_manage_employee`); the head-office HR for every card.
 */
export function canUploadDocuments(
  user: User | null | undefined,
  targetBranchIds: (number | null | undefined)[],
  execBranchId: number | null,
): boolean {
  if (isSiteMasterAdmin(user)) return true;
  if (!isHR(user)) return false;
  const own = employeeBranchIds(user).map(Number);
  if (execBranchId != null && own.includes(Number(execBranchId))) return true;
  return targetBranchIds.some((id) => id != null && own.includes(Number(id)));
}

export function fileSize(bytes?: number | null): string {
  if (!bytes) return '';
  return bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
