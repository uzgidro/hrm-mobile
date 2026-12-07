// Pure helpers of the corporate KPI module (web v2 KpiCorporateList.tsx / KpiCorporateTab.tsx).
import dayjs from 'dayjs';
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
  value_id: number | null;
  created_at: string | null;
  created_by: string | null;
  updated_at: string | null;
  updated_by: string | null;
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
        value_id: r.value_id ?? null,
        created_at: r.created_at ?? null,
        created_by: r.created_by ?? null,
        updated_at: r.updated_at ?? null,
        updated_by: r.updated_by ?? null,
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

/** The list filter — Verifix КПЭ «Фильтр» (web v2 CorporateFilter.tsx). */
export interface CorpFilter {
  ind: number[];
  st: CorporateStatus[];
  br: number[];
  pmin: number | null;
  pmax: number | null;
  cby: string;
  uby: string;
  cfrom: string;
  cto: string;
  ufrom: string;
  uto: string;
  vid: number | null;
}

const STATUS_CODES: CorporateStatus[] = ['N', 'I', 'D'];
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const idList = (v: string | undefined) =>
  (v ?? '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0);
const numOrNull = (v: string | undefined) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const isoOrEmpty = (v: string | undefined) => (v && ISO_DAY.test(v) ? v : '');

export function parseCorpFilter(p: Record<string, string>): CorpFilter {
  return {
    ind: idList(p.ind),
    st: (p.st ?? '').split(',').filter((s): s is CorporateStatus => (STATUS_CODES as string[]).includes(s)),
    br: idList(p.br),
    pmin: numOrNull(p.pmin),
    pmax: numOrNull(p.pmax),
    cby: p.cby ?? '',
    uby: p.uby ?? '',
    cfrom: isoOrEmpty(p.cfrom),
    cto: isoOrEmpty(p.cto),
    ufrom: isoOrEmpty(p.ufrom),
    uto: isoOrEmpty(p.uto),
    vid: numOrNull(p.vid),
  };
}

export const EMPTY_CORP_FILTER: CorpFilter = parseCorpFilter({});

export function corpFilterToParams(f: CorpFilter): Record<string, string | null> {
  const s = (v: string | number | null) => (v == null || v === '' ? null : String(v));
  return {
    ind: f.ind.length ? f.ind.join(',') : null,
    st: f.st.length ? f.st.join(',') : null,
    br: f.br.length ? f.br.join(',') : null,
    pmin: s(f.pmin),
    pmax: s(f.pmax),
    cby: s(f.cby),
    uby: s(f.uby),
    cfrom: s(f.cfrom),
    cto: s(f.cto),
    ufrom: s(f.ufrom),
    uto: s(f.uto),
    vid: s(f.vid),
  };
}

/** Active filter dimensions, for the badge on the Filter button. */
export function corpDialogCount(f: CorpFilter): number {
  return [
    f.ind.length > 0,
    f.st.length > 0,
    f.br.length > 0,
    f.pmin != null || f.pmax != null,
    !!f.cby,
    !!f.uby,
    !!(f.cfrom || f.cto),
    !!(f.ufrom || f.uto),
    f.vid != null,
  ].filter(Boolean).length;
}

const dayOf = (v: string | null) => (v ? dayjs(v).format('YYYY-MM-DD') : '');
const inRange = (d: string, from: string, to: string) => (!from || (!!d && d >= from)) && (!to || (!!d && d <= to));

export function matchCorpFilter(r: ListRow, f: CorpFilter): boolean {
  if (f.ind.length && !f.ind.includes(r.indicator.id)) return false;
  if (f.st.length && !f.st.includes(r.status)) return false;
  if (f.br.length && !f.br.includes(r.branch_id)) return false;
  if (f.pmin != null && (r.percent == null || r.percent < f.pmin)) return false;
  if (f.pmax != null && (r.percent == null || r.percent > f.pmax)) return false;
  if (f.cby && r.created_by !== f.cby) return false;
  if (f.uby && r.updated_by !== f.uby) return false;
  if (!inRange(dayOf(r.created_at), f.cfrom, f.cto)) return false;
  if (!inRange(dayOf(r.updated_at), f.ufrom, f.uto)) return false;
  if (f.vid != null && r.value_id !== f.vid) return false;
  return true;
}

/** Distinct, sorted names for the «Kim yaratgan / Kim o'zgartirgan» pickers. */
export function distinctPeople(rows: ListRow[], key: 'created_by' | 'updated_by'): string[] {
  return [...new Set(rows.map((r) => r[key]).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, 'uz'));
}

export interface ListFilter {
  search: string;
  filter: CorpFilter;
  showEmpty: boolean;
}

/** v2 list filter: by default only rows with a stored value (plan/fact/note or status != N). */
export function filterRows(all: ListRow[], f: ListFilter): ListRow[] {
  const needle = foldText(f.search.trim());
  return all.filter((r) => {
    if (!f.showEmpty && !r.exists) return false;
    if (!matchCorpFilter(r, f.filter)) return false;
    if (needle && !foldText(`${r.branch_name} ${r.indicator.name}`).includes(needle)) return false;
    return true;
  });
}

export type SortKey = 'owner' | 'result' | 'plan' | 'fact' | 'status' | 'created' | 'updated';
export type SortDir = 'asc' | 'desc';
export const SORT_KEYS: SortKey[] = ['owner', 'result', 'plan', 'fact', 'status', 'created', 'updated'];

const sortValue = (r: ListRow, k: SortKey): number | string | null => {
  switch (k) {
    case 'owner': return r.branch_name;
    case 'result': return r.percent;
    case 'plan': return r.plan;
    case 'fact': return r.fact;
    case 'status': return r.status;
    case 'created': return r.created_at;
    case 'updated': return r.updated_at;
  }
};

/** Sorted copy; empty values always last, whatever the direction. `null` key = original order. */
export function sortRows(rows: ListRow[], key: SortKey | null, dir: SortDir): ListRow[] {
  if (!key) return rows;
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = sortValue(a, key);
    const y = sortValue(b, key);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'uz')) * sign;
  });
}

/** DD.MM.YYYY HH:mm, «—» for null. */
export const fmtDateTime = (v: string | null | undefined): string => (v ? dayjs(v).format('DD.MM.YYYY HH:mm') : '—');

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
