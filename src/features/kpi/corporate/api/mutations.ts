import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import {
  KPI_CORPORATE_INDICATOR,
  KPI_CORPORATE_INDICATORS,
  KPI_CORPORATE_VALUES_STAKEHOLDERS,
  KPI_CORPORATE_STATUS,
  KPI_CORPORATE_VALUES,
  KPI_CORPORATE_VALUES_COPY,
  KPI_CORPORATE_VALUES_DELETE,
} from '@/api/urls';
import type {
  CorporateCellRef,
  CorporateIndicator,
  CorporateIndicatorInput,
  CorporateKpiRef,
  CorporateStakeholder,
  CorporateStakeholderList,
  CorporateStatus,
  CorporateValueItem,
} from '../types';
import { corpKeys } from './queries';

// ── Request functions (pure data access; unit-testable without React) ──────────

/** Absent key = unchanged, null = clear. */
export const saveCorporateValues = (body: { year: number; quarter: number; items: CorporateValueItem[] }) =>
  apiClient.put<{ updated: number }>(KPI_CORPORATE_VALUES, body).then((r) => r.data);

/** Bulk status change; `skipped` counts cells that could not move. */
export const setCorporateStatus = (body: {
  year: number;
  quarter: number;
  status: CorporateStatus;
  items: CorporateCellRef[];
}) => apiClient.put<{ changed: number; skipped: number }>(KPI_CORPORATE_STATUS, body).then((r) => r.data);

/** Deletes new (N) values; others come back in `skipped`. */
export const deleteCorporateValues = (body: { year: number; quarter: number; items: CorporateCellRef[] }) =>
  apiClient.post<{ deleted: number; skipped: number }>(KPI_CORPORATE_VALUES_DELETE, body).then((r) => r.data);

/** Copies plans to another quarter; filled or started targets are skipped. */
export const copyCorporateValues = (body: {
  year: number;
  quarter: number;
  target_year: number;
  target_quarter: number;
  items: CorporateCellRef[];
  /** Omitted = the rows' own branches. */
  target_branch_ids?: number[];
}) => apiClient.post<{ created: number; skipped: number }>(KPI_CORPORATE_VALUES_COPY, body).then((r) => r.data);

export const createCorporateIndicator = (body: CorporateIndicatorInput) =>
  apiClient.post<CorporateIndicator>(KPI_CORPORATE_INDICATORS, body).then((r) => r.data);

export const updateCorporateIndicator = (id: number, body: Partial<CorporateIndicatorInput>) =>
  apiClient.patch<CorporateIndicator>(KPI_CORPORATE_INDICATOR(id), body).then((r) => r.data);

/** 409 when the indicator already has closed quarters. */
export const deleteCorporateIndicator = (id: number) =>
  apiClient.delete(KPI_CORPORATE_INDICATOR(id)).then(() => undefined);

/** 404 when the KPI is not saved yet. */
export const saveCorporateStakeholders = (kpi: CorporateKpiRef, items: CorporateStakeholder[]) =>
  apiClient
    .put<CorporateStakeholderList>(KPI_CORPORATE_VALUES_STAKEHOLDERS, {
      ...kpi,
      items: items.map(({ employee_id, can_edit, can_fact, can_status }) => ({
        employee_id,
        can_edit,
        can_fact,
        can_status,
      })),
    })
    .then((r) => r.data);

// ── Thin hooks: every mutation refreshes access, grids, catalogue and audit ────

function useInvalidating<TVars, TData>(fn: (v: TVars) => Promise<TData>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: corpKeys.all }),
  });
}

export const useSaveCorporateValues = () => useInvalidating(saveCorporateValues);
export const useSetCorporateStatus = () => useInvalidating(setCorporateStatus);
export const useDeleteCorporateValues = () => useInvalidating(deleteCorporateValues);
export const useCopyCorporateValues = () => useInvalidating(copyCorporateValues);
export const useCreateCorporateIndicator = () => useInvalidating(createCorporateIndicator);
export const useUpdateCorporateIndicator = () =>
  useInvalidating((v: { id: number; body: Partial<CorporateIndicatorInput> }) => updateCorporateIndicator(v.id, v.body));
export const useDeleteCorporateIndicator = () => useInvalidating(deleteCorporateIndicator);
export const useSaveCorporateStakeholders = () =>
  useInvalidating((v: { kpi: CorporateKpiRef; items: CorporateStakeholder[] }) => saveCorporateStakeholders(v.kpi, v.items));
