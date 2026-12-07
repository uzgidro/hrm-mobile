// Corporate KPI wire types (backend app/schemas/kpi_corporate.py; web v2 useKpiCorporate.ts).
export type CorporateKind = 'main' | 'extra';
export type CorporateLevel = 'republic' | 'lower' | 'regional';
export type CorporateDirection = 'M' | 'L';
export type CorporateSource = 'manual' | 'ijro';
export type CorporateAggregate = 'sum' | 'avg';
/** Same letters and flow as Verifix КПЭ: N new -> I in progress -> D done (locked). */
export type CorporateStatus = 'N' | 'I' | 'D';

export interface CorporateIndicator {
  id: number;
  name: string;
  kind: CorporateKind;
  applies_to: string | null;
  level: CorporateLevel;
  measure: string | null;
  target_note: string | null;
  calc_method: string | null;
  direction: CorporateDirection;
  source: CorporateSource;
  aggregate: CorporateAggregate;
  order_no: number;
  is_active: boolean;
}

export type CorporateIndicatorInput = Omit<CorporateIndicator, 'id'>;

export interface CorporateTotal {
  plan: number | null;
  fact: number | null;
  percent: number | null;
}

export interface CorporateRow extends CorporateTotal {
  branch_id: number;
  branch_name: string;
  note: string | null;
  status: CorporateStatus;
  /** Any write right on this cell. */
  editable: boolean;
  /** Verifix «O'zgartirish» — plan, note, delete, copy. */
  can_plan: boolean;
  /** Verifix «Faktlarni kiritish» — fact (never for an ijro indicator). */
  can_fact: boolean;
  /** Verifix «Holatlarni o'zgartirish». */
  can_status: boolean;
  /** May edit this KPI's stakeholder list. */
  can_stake?: boolean;
  /** The fact is computed by the server (source `ijro`) — read-only. */
  auto: boolean;
  /** Stored value id (null when nothing is stored). */
  value_id?: number | null;
  created_at?: string | null;
  created_by?: string | null;
  updated_at: string | null;
  updated_by?: string | null;
}

export interface CorporateGridIndicator {
  indicator: CorporateIndicator;
  total: CorporateTotal;
  rows: CorporateRow[];
}

export interface CorporateGrid {
  year: number;
  quarter: number;
  period_start: string;
  period_end: string;
  can_edit: boolean;
  can_manage: boolean;
  /** False for a stakeholder-only user: no reports / export (the server answers 403). */
  can_report?: boolean;
  indicators: CorporateGridIndicator[];
}

/** A changed cell. A key present with `null` clears it; an absent key is left alone. */
export interface CorporateValueItem {
  indicator_id: number;
  branch_id: number;
  plan?: number | null;
  fact?: number | null;
  note?: string | null;
}

export interface CorporateCellRef {
  indicator_id: number;
  branch_id: number;
}

export type CorporateEvent = 'create' | 'update' | 'status' | 'delete' | 'copy';

export interface CorporateHistoryItem {
  id: number;
  event: CorporateEvent;
  status: CorporateStatus | null;
  plan: number | null;
  fact: number | null;
  percent: number | null;
  note: string | null;
  user_name: string | null;
  created_at: string;
}

export interface CorporateStakeholder {
  employee_id: number;
  employee_name?: string | null;
  can_edit: boolean;
  can_fact: boolean;
  can_status: boolean;
}

export interface CorporateAccess {
  view: boolean;
  edit: boolean;
  manage: boolean;
  stakeholder: boolean;
}

export interface CorporatePeriod {
  year: number;
  quarter: number;
}

/** One KPI = one stored value: indicator x branch x year x quarter. */
export interface CorporateKpiRef {
  indicator_id: number;
  branch_id: number;
  year: number;
  quarter: number;
}

export interface CorporateStakeholderList {
  can_manage: boolean;
  exists: boolean;
  items: CorporateStakeholder[];
}
