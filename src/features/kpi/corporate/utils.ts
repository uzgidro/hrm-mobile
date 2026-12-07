// Pure helpers of the corporate KPI module (web v2 KpiCorporateList.tsx / KpiCorporateTab.tsx).
import { foldText } from '@/utils/searchFold';
import type {
  CorporateCellRef,
  CorporateGrid,
  CorporateIndicator,
  CorporatePeriod,
  CorporateRow,
  CorporateStatus,
  CorporateValueItem,
} from './types';

/** One row of the flat list: an indicator for one branch in the quarter. */
export interface ListRow {
  id: number;
  indicator: CorporateIndicator;
  branch_id: number;
  branch_name: string;
  plan: number | null;
  fact: number | null;
  percent: number | null;
  note: string | null;
  status: CorporateStatus;
  auto: boolean;
  editable: boolean;
  can_plan: boolean;
  can_fact: boolean;
  can_status: boolean;
  /** Something is stored (or computed) for the cell — Verifix lists only created KPIs. */
  exists: boolean;
}

// Indicator ids stay far below this, so the pair packs into one row id.
export const rowId = (indicatorId: number, branchId: number): number => indicatorId * 1_000_000 + branchId;

export const cellRef = (r: Pick<ListRow, 'indicator' | 'branch_id'>): CorporateCellRef => ({
  indicator_id: r.indicator.id,
  branch_id: r.branch_id,
});

export function rowExists(r: Pick<CorporateRow, 'plan' | 'fact' | 'note' | 'status'>): boolean {
  return r.plan != null || r.fact != null || !!r.note || (r.status ?? 'N') !== 'N';
}

/** Grid -> flat rows. Rows the caller can write come first, then branch, then indicator order. */
export function flatten(data: CorporateGrid | undefined): ListRow[] {
  const out: ListRow[] = [];
  for (const g of data?.indicators ?? []) {
    for (const r of g.rows) {
      const status = r.status ?? 'N';
      out.push({
        id: rowId(g.indicator.id, r.branch_id),
        indicator: g.indicator,
        branch_id: r.branch_id,
        branch_name: r.branch_name,
        plan: r.plan,
        fact: r.fact,
        percent: r.percent,
        note: r.note,
        status,
        auto: !!r.auto,
        editable: !!r.editable,
        can_plan: !!r.can_plan,
        can_fact: !!r.can_fact,
        can_status: !!r.can_status,
        exists: rowExists({ ...r, status }),
      });
    }
  }
  return out.sort(
    (a, b) =>
      Number(b.editable) - Number(a.editable) ||
      a.branch_name.localeCompare(b.branch_name, 'uz') ||
      a.indicator.order_no - b.indicator.order_no,
  );
}

export interface ListFilter {
  search: string;
  indicatorId: number;
  status: CorporateStatus | '';
  showEmpty: boolean;
}

/** v2 list filter: by default only rows with a stored value (plan/fact/note or status != N). */
export function filterRows(all: ListRow[], f: ListFilter): ListRow[] {
  const needle = foldText(f.search.trim());
  return all.filter((r) => {
    if (!f.showEmpty && !r.exists) return false;
    if (f.indicatorId && r.indicator.id !== f.indicatorId) return false;
    if (f.status && r.status !== f.status) return false;
    if (needle && !foldText(`${r.branch_name} ${r.indicator.name}`).includes(needle)) return false;
    return true;
  });
}

/** Only rows this caller may write can be ticked (a branch HR: own branch). */
export const selectableRows = (rows: ListRow[]): ListRow[] => rows.filter((r) => r.editable);

export interface BulkSplit {
  /** Rows the action applies to. */
  ok: ListRow[];
  /** Picked rows left out for lack of a right. */
  skipped: number;
}

/** Bulk status change needs can_status on every item sent. */
export function statusTargets(picked: ListRow[]): BulkSplit {
  const ok = picked.filter((r) => r.can_status);
  return { ok, skipped: picked.length - ok.length };
}

export interface StatusMove {
  key: 'bulkToI' | 'bulkToD' | 'bulkReopen' | 'bulkToDraft';
  next: CorporateStatus;
  from: readonly CorporateStatus[];
}

/** Verifix «Изменить статус» menu; reopening a closed KPI needs manage (web v2 MOVES). */
export function statusMoves(canManage: boolean): StatusMove[] {
  return [
    { key: 'bulkToI', next: 'I', from: ['N'] },
    { key: 'bulkToD', next: 'D', from: ['N', 'I'] },
    { key: 'bulkReopen', next: 'I', from: canManage ? ['D'] : [] },
    { key: 'bulkToDraft', next: 'N', from: canManage ? ['I', 'D'] : ['I'] },
  ];
}

/** Rows a move applies to: can_status and a matching current status. */
export const movableRows = (picked: ListRow[], from: readonly CorporateStatus[]): ListRow[] =>
  picked.filter((r) => r.can_status && from.includes(r.status));

/** Copy-sheet owners: branches of the same indicators the caller may plan (name-sorted). */
export function copyOwnerOptions(all: ListRow[], rows: ListRow[]): { id: number; name: string }[] {
  const ids = new Set(rows.map((r) => r.indicator.id));
  const m = new Map<number, string>();
  for (const r of all) if (ids.has(r.indicator.id) && r.can_plan) m.set(r.branch_id, r.branch_name);
  return [...m.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'uz'));
}

/** True when the chosen targets are exactly the source branches (then target_branch_ids is omitted). */
export function isOwnOnly(targets: number[], sources: number[]): boolean {
  return targets.length === sources.length && targets.every((b) => sources.includes(b));
}

/** Per-row copy action: a stored plan and the right to plan. */
export const canCopyRow = (r: ListRow): boolean => r.can_plan && r.plan != null;

/** Verifix deletes only new KPIs; needs can_plan. */
export function deleteTargets(picked: ListRow[]): BulkSplit {
  const ok = picked.filter((r) => r.can_plan && r.status === 'N' && r.exists);
  return { ok, skipped: picked.length - ok.length };
}

export const canDeleteRow = (r: ListRow): boolean => r.can_plan && r.status === 'N' && r.exists;

/** Copy needs can_plan. */
export function copyTargets(picked: ListRow[]): BulkSplit {
  // Only rows with a plan can be copied (the plan is what gets copied).
  const ok = picked.filter((r) => r.can_plan && r.plan != null);
  return { ok, skipped: picked.length - ok.length };
}

/** «Yaratish»: pairs the caller may write and that are not closed. */
export const creatableRows = (all: ListRow[]): ListRow[] =>
  all.filter((r) => (r.can_plan || r.can_fact) && r.status !== 'D');

export function creatableIndicators(all: ListRow[]): CorporateIndicator[] {
  const seen = new Map<number, CorporateIndicator>();
  for (const r of creatableRows(all)) seen.set(r.indicator.id, r.indicator);
  return [...seen.values()].sort((a, b) => a.order_no - b.order_no);
}

export function creatableOwners(all: ListRow[], indicatorId: number): ListRow[] {
  return creatableRows(all)
    .filter((r) => r.indicator.id === indicatorId)
    .sort((a, b) => a.branch_name.localeCompare(b.branch_name, 'uz'));
}

// ── Value form ───────────────────────────────────────────────────────────────

/** '' -> null (clear), garbage -> undefined (invalid), comma decimals accepted. */
export function parseNumber(v: string): number | null | undefined {
  const s = v.trim().replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

export interface FieldLocks {
  plan: boolean;
  fact: boolean;
  note: boolean;
  /** Nothing to write: the sheet is view-only. */
  readOnly: boolean;
}

/** v2 ValueModal locks: closed (D) rows are locked, fact never for auto rows, note with either right. */
export function fieldLocks(row: ListRow, canEdit: boolean): FieldLocks {
  const locked = !canEdit || !row.editable || row.status === 'D';
  const plan = locked || !row.can_plan;
  const fact = locked || !row.can_fact || row.auto;
  const note = locked || !(row.can_plan || row.can_fact);
  return { plan, fact, note, readOnly: plan && fact };
}

/** Diff of the form against the stored row: only changed, unlocked keys are sent. null = nothing changed; 'bad' = not a number. */
export function buildValueItem(
  row: ListRow,
  input: { plan: string; fact: string; note: string },
  locks: FieldLocks,
): CorporateValueItem | null | 'bad' {
  const p = parseNumber(input.plan);
  const f = parseNumber(input.fact);
  if (p === undefined || f === undefined) return 'bad';
  const item: CorporateValueItem = { indicator_id: row.indicator.id, branch_id: row.branch_id };
  if (!locks.plan && p !== row.plan) item.plan = p;
  if (!locks.fact && f !== row.fact) item.fact = f;
  if (!locks.note && (input.note.trim() || null) !== (row.note ?? null)) item.note = input.note.trim() || null;
  return Object.keys(item).length === 2 ? null : item;
}

// ── Period ───────────────────────────────────────────────────────────────────

export function currentPeriod(today: Date = new Date()): CorporatePeriod {
  return { year: today.getFullYear(), quarter: Math.floor(today.getMonth() / 3) + 1 };
}

/** Default copy target: the next quarter. */
export function nextQuarter(p: CorporatePeriod): CorporatePeriod {
  return p.quarter === 4 ? { year: p.year + 1, quarter: 1 } : { year: p.year, quarter: p.quarter + 1 };
}

/** Years offered by pickers: a window around today, always including `include`. */
export function yearOptions(include: number[], today: Date = new Date()): number[] {
  const y = today.getFullYear();
  const set = new Set<number>([y - 4, y - 3, y - 2, y - 1, y, y + 1, y + 2, ...include]);
  return [...set].sort((a, b) => a - b);
}

export const samePeriod = (a: CorporatePeriod, b: CorporatePeriod): boolean =>
  a.year === b.year && a.quarter === b.quarter;

// ── Presentation ─────────────────────────────────────────────────────────────

const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
export const fmt = (v: number | null | undefined): string => (v == null ? '—' : nf.format(v));
export const fmtPercent = (v: number | null | undefined): string => (v == null ? '—' : `${nf.format(v)}%`);

export type ResultTone = 'good' | 'mid' | 'bad' | 'none';
/** >=100 success, >=80 warning, otherwise danger. */
export function resultTone(p: number | null | undefined): ResultTone {
  if (p == null) return 'none';
  if (p >= 100) return 'good';
  if (p >= 80) return 'mid';
  return 'bad';
}

// ── Matrix («Filiallar kesimi») ──────────────────────────────────────────────

export interface BranchGroup {
  branch_id: number;
  branch_name: string;
  editable: boolean;
  rows: ListRow[];
}

/** Rows grouped by branch (writable branches first), indicators kept in catalogue order. */
export function groupByBranch(rows: ListRow[]): BranchGroup[] {
  const map = new Map<number, BranchGroup>();
  for (const r of rows) {
    let g = map.get(r.branch_id);
    if (!g) {
      g = { branch_id: r.branch_id, branch_name: r.branch_name, editable: false, rows: [] };
      map.set(r.branch_id, g);
    }
    g.rows.push(r);
    if (r.editable) g.editable = true;
  }
  const groups = [...map.values()];
  for (const g of groups) g.rows.sort((a, b) => a.indicator.order_no - b.indicator.order_no);
  return groups.sort((a, b) => Number(b.editable) - Number(a.editable) || a.branch_name.localeCompare(b.branch_name, 'uz'));
}

/** Matrix filters: indicator kind, branch name search, «only filled» (plan or fact stored). */
export function filterMatrix(
  grid: CorporateGrid | undefined,
  f: { kind: '' | 'main' | 'extra'; search: string; onlyFilled: boolean },
): { indicators: CorporateGrid['indicators']; rows: ListRow[] } {
  const indicators = (grid?.indicators ?? []).filter((g) => !f.kind || g.indicator.kind === f.kind);
  const needle = foldText(f.search.trim());
  const rows = flatten({ ...(grid as CorporateGrid), indicators }).filter((r) => {
    if (needle && !foldText(r.branch_name).includes(needle)) return false;
    return true;
  });
  if (!f.onlyFilled) return { indicators, rows };
  const filledBranches = new Set(rows.filter((r) => r.plan != null || r.fact != null).map((r) => r.branch_id));
  return { indicators, rows: rows.filter((r) => filledBranches.has(r.branch_id)) };
}

// ── Stakeholders ─────────────────────────────────────────────────────────────

export const hasNoFlag = (p: { can_edit: boolean; can_fact: boolean; can_status: boolean }): boolean =>
  !p.can_edit && !p.can_fact && !p.can_status;

export const EMPTY_INDICATOR: Omit<CorporateIndicator, 'id'> = {
  name: '',
  kind: 'main',
  applies_to: null,
  level: 'republic',
  measure: null,
  target_note: null,
  calc_method: null,
  direction: 'M',
  source: 'manual',
  aggregate: 'sum',
  order_no: 0,
  is_active: true,
};

export const xlsxName = (p: CorporatePeriod): string => `KPI_korporativ_${p.year}_Q${p.quarter}.xlsx`;
