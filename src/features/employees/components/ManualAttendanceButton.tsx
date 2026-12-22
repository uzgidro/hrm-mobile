import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { pickerBranchesQuery } from '@/lib/useActiveBranch';
import { useAuthStore } from '@/store/authStore';
import { findExecutiveBranchId } from '@/utils/branch';
import { isHR } from '@/utils/roles';
import { Button } from '@/ui';
import type { EmployeeFull } from '@/types';
import { canCorrectAttendance } from '../utils/manualAttendance';
import { ManualAttendanceSheet } from './ManualAttendanceSheet';

/** «Correct attendance», shown only to those whose write the server would accept. */
export function ManualAttendanceButton({ employee, date }: { employee?: EmployeeFull | null; date?: string }) {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const [open, setOpen] = useState(false);
  const branches = useQuery(pickerBranchesQuery(isHR(user))).data;
  const execId = branches?.length
    ? findExecutiveBranchId(branches.map((b) => ({ id: b.id, name: b.name ?? '' })))
    : null;
  // The server resolves the correction's branch exactly like this (main branch, then department's).
  const branchId = employee?.primary_organization_branch_id ?? employee?.department?.organization_branch_id ?? null;

  if (!employee || !canCorrectAttendance(user, branchId, execId)) return null;
  return (
    <>
      <Button testID="manual-attendance-open" label={t('attendance.manual.open')} icon="edit" variant="soft" full onPress={() => setOpen(true)} />
      {open && (
        <ManualAttendanceSheet
          employeeId={employee.id}
          employeeName={employee.legal_name}
          branchId={branchId}
          initialDate={date}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
