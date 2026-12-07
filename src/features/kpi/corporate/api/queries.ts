import { queryOptions, keepPreviousData } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import {
  KPI_CORPORATE_ACCESS,
  KPI_CORPORATE_GRID,
  KPI_CORPORATE_HISTORY,
  KPI_CORPORATE_INDICATORS,
  KPI_CORPORATE_VALUES_STAKEHOLDERS,
} from '@/api/urls';
import type {
  CorporateAccess,
  CorporateCellRef,
  CorporateGrid,
  CorporateHistoryItem,
  CorporateIndicator,
  CorporateKpiRef,
  CorporateStakeholderList,
} from '../types';

// Hierarchical keys: invalidating `corpKeys.all` refreshes access, every grid, catalogue,
// stakeholders and open audit sheets (prefix match).
export const corpKeys = {
  all: ['kpi-corporate'] as const,
  access: () => [...corpKeys.all, 'access'] as const,
  grid: (year: number, quarter: number) => [...corpKeys.all, 'grid', year, quarter] as const,
  history: (cell: CorporateCellRef & { year: number; quarter: number }) =>
    [...corpKeys.all, 'history', cell.indicator_id, cell.branch_id, cell.year, cell.quarter] as const,
  indicators: () => [...corpKeys.all, 'indicators'] as const,
  stakeholders: (k: CorporateKpiRef) =>
    [...corpKeys.all, 'stakeholders', k.indicator_id, k.branch_id, k.year, k.quarter] as const,
};

// Request functions (pure; unit-tested with axios-mock-adapter).
const NO_ACCESS: CorporateAccess = { view: false, edit: false, manage: false, stakeholder: false };

/**
 * A backend without the corporate module (404 / 405 / 5xx) or one that refuses (403) simply means
 * «no access» — the entry stays hidden and nothing throws. A network failure still rejects so the
 * screen can offer a retry.
 */
export const fetchCorporateAccess = (): Promise<CorporateAccess> =>
  apiClient
    .get<CorporateAccess>(KPI_CORPORATE_ACCESS)
    .then((r) => ({ ...NO_ACCESS, ...(r.data && typeof r.data === 'object' ? r.data : {}) }))
    .catch((e: { response?: { status?: number } }) => {
      if (e?.response?.status != null) return NO_ACCESS;
      throw e;
    });

export const fetchCorporateGrid = (year: number, quarter: number): Promise<CorporateGrid> =>
  apiClient.get<CorporateGrid>(KPI_CORPORATE_GRID, { params: { year, quarter } }).then((r) => r.data);

export const fetchCorporateHistory = (
  cell: CorporateCellRef & { year: number; quarter: number },
): Promise<CorporateHistoryItem[]> =>
  apiClient
    .get<CorporateHistoryItem[]>(KPI_CORPORATE_HISTORY, {
      params: {
        indicator_id: cell.indicator_id,
        branch_id: cell.branch_id,
        year: cell.year,
        quarter: cell.quarter,
      },
    })
    .then((r) => r.data);

export const fetchCorporateIndicators = (): Promise<CorporateIndicator[]> =>
  apiClient
    .get<CorporateIndicator[]>(KPI_CORPORATE_INDICATORS, { params: { include_inactive: true } })
    .then((r) => r.data);

export const fetchCorporateStakeholders = (k: CorporateKpiRef): Promise<CorporateStakeholderList> =>
  apiClient.get<CorporateStakeholderList>(KPI_CORPORATE_VALUES_STAKEHOLDERS, { params: k }).then((r) => r.data);

/** Whether the module opens: a grant on the screen or a stakeholder row. 403 = not allowed. */
export const corporateAccessQuery = (enabled = true) =>
  queryOptions({
    queryKey: corpKeys.access(),
    queryFn: fetchCorporateAccess,
    enabled,
    staleTime: 60_000,
    retry: false,
    // An older backend answers 404: that is not an error worth a toast.
    meta: { skipErrorToast: true },
  });

export const corporateGridQuery = (year: number, quarter: number, enabled = true) =>
  queryOptions({
    queryKey: corpKeys.grid(year, quarter),
    queryFn: () => fetchCorporateGrid(year, quarter),
    enabled,
    placeholderData: keepPreviousData,
  });

export const corporateHistoryQuery = (cell: (CorporateCellRef & { year: number; quarter: number }) | null) =>
  queryOptions({
    queryKey: cell ? corpKeys.history(cell) : [...corpKeys.all, 'history', null],
    queryFn: () => fetchCorporateHistory(cell!),
    enabled: !!cell,
  });

export const corporateIndicatorsQuery = (enabled = true) =>
  queryOptions({ queryKey: corpKeys.indicators(), queryFn: fetchCorporateIndicators, enabled });

/** `null` = the KPI is not saved yet (no stakeholders to load). */
export const corporateStakeholdersQuery = (kpi: CorporateKpiRef | null) =>
  queryOptions({
    queryKey: kpi ? corpKeys.stakeholders(kpi) : [...corpKeys.all, 'stakeholders', null],
    queryFn: () => fetchCorporateStakeholders(kpi!),
    enabled: kpi != null,
  });
