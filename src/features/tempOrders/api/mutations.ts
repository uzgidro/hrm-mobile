// Vaqtinchalik buyruq mutatsiyalari — sof request funksiyalari + yupqa hook'lar.
// Buyruq tabelni o'zgartiradi — davomat keshlari ham yangilanadi (v2 `done`).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import {
  WORK_LEAVES_HR_BULK_CREATE,
  WORK_LEAVES_HR_CREATE,
  WORK_LEAVE_APPROVE_TRANSFER,
  WORK_LEAVE_DETAIL,
  WORK_LEAVE_REJECT_TRANSFER,
} from '@/api/urls';
import { tempOrderKeys } from './queries';

export const createTempOrder = (body: Record<string, unknown>) =>
  apiClient.post(WORK_LEAVES_HR_CREATE, body).then((r) => r.data);
export const updateTempOrder = (id: number, body: Record<string, unknown>) =>
  apiClient.patch(WORK_LEAVE_DETAIL(id), body).then((r) => r.data);
export type BulkTripResult = {
  created: number[];
  created_employee_ids: number[];
  skipped: { employee_id: number; code: string; message?: string | null }[];
};
export const createBulkTrip = (body: Record<string, unknown>) =>
  apiClient.post<BulkTripResult>(WORK_LEAVES_HR_BULK_CREATE, body).then((r) => r.data);
export const deleteTempOrder = (id: number) => apiClient.delete(WORK_LEAVE_DETAIL(id)).then((r) => r.data);

function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: tempOrderKeys.all });
    void qc.invalidateQueries({ queryKey: ['attendance'] });
    void qc.invalidateQueries({ queryKey: ['timesheet'] });
    // A full-time order writes the employee's rate and hours (and deleting it puts them back).
    void qc.invalidateQueries({ queryKey: ['employees'] });
  };
}

export function useSaveTempOrder() {
  const onSuccess = useInvalidate();
  return useMutation({
    // Forma xatoni o'zi ko'rsatadi (inline / toast) — global toast takrorlamasin.
    meta: { skipErrorToast: true },
    mutationFn: ({ id, body }: { id: number | null; body: Record<string, unknown> }) =>
      id == null ? createTempOrder(body) : updateTempOrder(id, body),
    onSuccess,
  });
}

export function useDeleteTempOrder() {
  const onSuccess = useInvalidate();
  return useMutation({
    // Forma xatoni o'zi ko'rsatadi (inline / toast) — global toast takrorlamasin.
    meta: { skipErrorToast: true },
    mutationFn: (id: number) => deleteTempOrder(id),
    onSuccess,
  });
}

export function useBulkTrip() {
  const onSuccess = useInvalidate();
  return useMutation({
    meta: { skipErrorToast: true },
    mutationFn: (body: Record<string, unknown>) => createBulkTrip(body),
    onSuccess,
  });
}

export const approveTransfer = (id: number, body: { department_id: number; job_position_id: number }) =>
  apiClient.post(WORK_LEAVE_APPROVE_TRANSFER(id), body).then((r) => r.data);
export const rejectTransfer = (id: number, reason: string) =>
  apiClient.post(WORK_LEAVE_REJECT_TRANSFER(id), { reason: reason.trim() || null }).then((r) => r.data);

/** An accepted transfer also moves the person between branches. */
function useInvalidateTransfer() {
  const qc = useQueryClient();
  const base = useInvalidate();
  return () => {
    base();
    void qc.invalidateQueries({ queryKey: ['team-employees-all'] });
    void qc.invalidateQueries({ queryKey: ['phone-directory'] });
  };
}

export function useApproveTransfer() {
  const onSuccess = useInvalidateTransfer();
  return useMutation({
    meta: { skipErrorToast: true },
    mutationFn: ({ id, ...body }: { id: number; department_id: number; job_position_id: number }) =>
      approveTransfer(id, body),
    onSuccess,
  });
}

export function useRejectTransfer() {
  const onSuccess = useInvalidateTransfer();
  return useMutation({
    meta: { skipErrorToast: true },
    mutationFn: ({ id, reason }: { id: number; reason: string }) => rejectTransfer(id, reason),
    onSuccess,
  });
}
