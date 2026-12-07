import {
  buildValueItem,
  corpDialogCount,
  corpFilterToParams,
  distinctPeople,
  EMPTY_CORP_FILTER,
  fmtDateTime,
  matchCorpFilter,
  parseCorpFilter,
  sortRows,
  canCopyRow,
  copyOwnerOptions,
  isOwnOnly,
  movableRows,
  statusMoves,
  canDeleteRow,
  copyTargets,
  creatableIndicators,
  creatableOwners,
  currentPeriod,
  deleteTargets,
  fieldLocks,
  filterMatrix,
  filterRows,
  flatten,
  fmt,
  fmtPercent,
  groupByBranch,
  nextQuarter,
  parseNumber,
  resultTone,
  rowId,
  samePeriod,
  selectableRows,
  statusTargets,
  yearOptions,
  type ListRow,
} from '../utils';
import type { CorporateGrid, CorporateIndicator, CorporateRow } from '../types';

const ind = (id: number, o: Partial<CorporateIndicator> = {}): CorporateIndicator => ({
  id,
  name: `Ind ${id}`,
  kind: 'main',
  applies_to: null,
  level: 'republic',
  measure: '%',
  target_note: null,
  calc_method: null,
  direction: 'M',
  source: 'manual',
  aggregate: 'sum',
  order_no: id,
  is_active: true,
  ...o,
});
const row = (branch_id: number, o: Partial<CorporateRow> = {}): CorporateRow => ({
  branch_id,
  branch_name: `Branch ${branch_id}`,
  plan: null,
  fact: null,
  percent: null,
  note: null,
  status: 'N',
  editable: true,
  can_plan: true,
  can_fact: true,
  can_status: true,
  auto: false,
  updated_at: null,
  ...o,
});
const grid = (): CorporateGrid => ({
  year: 2026,
  quarter: 4,
  period_start: '2026-10-01',
  period_end: '2026-12-31',
  can_edit: true,
  can_manage: false,
  indicators: [
    {
      indicator: ind(1),
      total: { plan: 30, fact: 20, percent: 66.67 },
      rows: [row(1, { plan: 10, fact: 5, percent: 50, value_id: 11, created_by: 'Ali', created_at: '2026-10-05T09:30:00', updated_by: 'Vali', updated_at: '2026-11-02T14:05:00' }), row(2), row(3, { editable: false, can_plan: false, can_fact: false, can_status: false, status: 'I', plan: 5 })],
    },
    { indicator: ind(2, { kind: 'extra', source: 'ijro' }), total: { plan: null, fact: null, percent: null }, rows: [row(1, { note: 'x' }), row(2, { auto: true })] },
  ],
});

describe('flatten', () => {
  it('makes one row per indicator x branch with packed ids and `exists`', () => {
    const rows = flatten(grid());
    expect(rows).toHaveLength(5);
    const r11 = rows.find((r) => r.id === rowId(1, 1))!;
    expect(r11.exists).toBe(true);
    expect(rows.find((r) => r.id === rowId(1, 2))!.exists).toBe(false);
    // status != N counts as stored; a note counts too.
    expect(rows.find((r) => r.id === rowId(1, 3))!.exists).toBe(true);
    expect(rows.find((r) => r.id === rowId(2, 1))!.exists).toBe(true);
  });

  it('puts writable rows first, then by branch and indicator order', () => {
    const rows = flatten(grid());
    expect(rows.map((r) => r.editable)).toEqual([true, true, true, true, false]);
    expect(rows[0]).toMatchObject({ branch_id: 1 });
    expect(rows[0].indicator.id).toBe(1);
  });

  it('is safe on undefined', () => {
    expect(flatten(undefined)).toEqual([]);
  });
});

describe('filterRows', () => {
  const all = flatten(grid());
  const base = { search: '', filter: EMPTY_CORP_FILTER, showEmpty: false };
  it('hides empty rows by default (no value and status N)', () => {
    expect(filterRows(all, base)).toHaveLength(3);
    expect(filterRows(all, { ...base, showEmpty: true })).toHaveLength(5);
  });
  it('filters by indicator, status and folded search', () => {
    expect(filterRows(all, { ...base, showEmpty: true, filter: { ...EMPTY_CORP_FILTER, ind: [2] } })).toHaveLength(2);
    expect(filterRows(all, { ...base, filter: { ...EMPTY_CORP_FILTER, st: ['I'] as ('I')[] } })).toHaveLength(1);
    expect(filterRows(all, { ...base, showEmpty: true, search: 'branch 2' })).toHaveLength(2);
  });
});

describe('selection rights', () => {
  const all = flatten(grid());
  it('only editable rows can be ticked', () => {
    expect(selectableRows(all)).toHaveLength(4);
  });
  it('status targets need can_status and report the skipped', () => {
    const r = statusTargets(all);
    expect(r.ok).toHaveLength(4);
    expect(r.skipped).toBe(1);
  });
  it('delete targets: new, stored, can_plan', () => {
    const r = deleteTargets(all);
    // (1,1) plan stored; (2,1) note stored; (1,3) is status I and not writable.
    expect(r.ok.map((x) => x.id).sort()).toEqual([rowId(1, 1), rowId(2, 1)].sort());
    expect(r.skipped).toBe(3);
    expect(canDeleteRow(all.find((x) => x.id === rowId(1, 3))!)).toBe(false);
  });
  it('copy targets need can_plan and a stored plan', () => {
    const ok = copyTargets(all).ok;
    expect(ok.length).toBeGreaterThan(0);
    expect(ok.every((r) => r.can_plan && r.plan != null)).toBe(true);
    expect(copyTargets(all).skipped).toBe(all.length - ok.length);
  });
});

describe('create picker', () => {
  const all = flatten(grid());
  it('offers only writable, not closed pairs', () => {
    const closed: ListRow[] = all.map((r) => (r.id === rowId(1, 1) ? { ...r, status: 'D' as const } : r));
    expect(creatableIndicators(closed).map((i) => i.id)).toEqual([1, 2]);
    expect(creatableOwners(closed, 1).map((r) => r.branch_id)).toEqual([2]);
  });
});

describe('value form', () => {
  const [r11] = flatten(grid());
  it('parseNumber: empty clears, comma ok, garbage invalid', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber(' 12,5 ')).toBe(12.5);
    expect(parseNumber('abc')).toBeUndefined();
  });
  it('locks: closed, auto fact, no rights', () => {
    expect(fieldLocks(r11, true)).toEqual({ plan: false, fact: false, note: false, readOnly: false });
    expect(fieldLocks(r11, false).readOnly).toBe(true);
    expect(fieldLocks({ ...r11, status: 'D' }, true).readOnly).toBe(true);
    expect(fieldLocks({ ...r11, auto: true }, true)).toMatchObject({ fact: true, plan: false });
    expect(fieldLocks({ ...r11, can_plan: false, can_fact: false }, true).note).toBe(true);
    expect(fieldLocks({ ...r11, can_plan: false }, true)).toMatchObject({ plan: true, note: false });
  });
  it('buildValueItem sends only changed unlocked keys', () => {
    const locks = fieldLocks(r11, true);
    expect(buildValueItem(r11, { plan: '10', fact: '5', note: '' }, locks)).toBeNull();
    expect(buildValueItem(r11, { plan: '12', fact: '5', note: ' n ' }, locks)).toEqual({
      indicator_id: 1,
      branch_id: 1,
      plan: 12,
      note: 'n',
    });
    expect(buildValueItem(r11, { plan: '', fact: '5', note: '' }, locks)).toMatchObject({ plan: null });
    expect(buildValueItem(r11, { plan: 'x', fact: '5', note: '' }, locks)).toBe('bad');
    const noFact = fieldLocks({ ...r11, auto: true }, true);
    expect(buildValueItem({ ...r11, auto: true }, { plan: '10', fact: '99', note: '' }, noFact)).toBeNull();
  });
});

describe('period', () => {
  it('currentPeriod / nextQuarter / samePeriod', () => {
    expect(currentPeriod(new Date(2026, 11, 7))).toEqual({ year: 2026, quarter: 4 });
    expect(currentPeriod(new Date(2026, 0, 1))).toEqual({ year: 2026, quarter: 1 });
    expect(nextQuarter({ year: 2026, quarter: 4 })).toEqual({ year: 2027, quarter: 1 });
    expect(nextQuarter({ year: 2026, quarter: 2 })).toEqual({ year: 2026, quarter: 3 });
    expect(samePeriod({ year: 1, quarter: 1 }, { year: 1, quarter: 1 })).toBe(true);
  });
  it('yearOptions always includes the requested years', () => {
    const ys = yearOptions([2040], new Date(2026, 5, 1));
    expect(ys).toContain(2040);
    expect(ys).toContain(2026);
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
  });
});

describe('presentation', () => {
  it('fmt / fmtPercent / resultTone', () => {
    expect(fmt(null)).toBe('—');
    expect(fmtPercent(null)).toBe('—');
    expect(fmtPercent(66.666)).toContain('66,67');
    expect(resultTone(100)).toBe('good');
    expect(resultTone(80)).toBe('mid');
    expect(resultTone(79.9)).toBe('bad');
    expect(resultTone(null)).toBe('none');
  });
});

describe('matrix', () => {
  it('groups rows by branch with writable branches first', () => {
    const groups = groupByBranch(flatten(grid()));
    expect(groups.map((g) => g.branch_id)).toEqual([1, 2, 3]);
    expect(groups[0].rows.map((r) => r.indicator.id)).toEqual([1, 2]);
    expect(groups[2].editable).toBe(false);
  });
  it('filters by kind, branch search and only-filled', () => {
    const g = grid();
    expect(filterMatrix(g, { kind: 'extra', search: '', onlyFilled: false }).indicators).toHaveLength(1);
    expect(filterMatrix(g, { kind: '', search: 'branch 3', onlyFilled: false }).rows.every((r) => r.branch_id === 3)).toBe(true);
    // only branches with a stored plan or fact: branch 1 (plan 10) and 3 (plan 5).
    const filled = filterMatrix(g, { kind: '', search: '', onlyFilled: true });
    expect([...new Set(filled.rows.map((r) => r.branch_id))].sort()).toEqual([1, 3]);
  });
});

describe('status moves (web v2 MOVES)', () => {
  const all = flatten(grid());
  it('without manage: reopen is empty and draft only from I', () => {
    const m = statusMoves(false);
    expect(m.map((x) => x.key)).toEqual(['bulkToI', 'bulkToD', 'bulkReopen', 'bulkToDraft']);
    expect(m[2].from).toEqual([]);
    expect(m[3].from).toEqual(['I']);
  });
  it('with manage: reopen from D, draft from I and D', () => {
    const m = statusMoves(true);
    expect(m[2]).toMatchObject({ next: 'I', from: ['D'] });
    expect(m[3]).toMatchObject({ next: 'N', from: ['I', 'D'] });
  });
  it('movableRows needs can_status and a matching status', () => {
    const [toI, toD] = statusMoves(false);
    // (1,3) is status I but not writable (no can_status).
    expect(movableRows(all, toI.from)).toHaveLength(4);
    expect(movableRows(all, toD.from)).toHaveLength(4);
    expect(movableRows(all, statusMoves(false)[3].from)).toHaveLength(0);
    const closed = all.map((r) => (r.id === rowId(1, 1) ? { ...r, status: 'D' as const } : r));
    expect(movableRows(closed, statusMoves(true)[2].from).map((r) => r.id)).toEqual([rowId(1, 1)]);
  });
});

describe('copy', () => {
  const all = flatten(grid());
  it('row copy needs a stored plan and can_plan', () => {
    expect(canCopyRow(all.find((r) => r.id === rowId(1, 1))!)).toBe(true);
    expect(canCopyRow(all.find((r) => r.id === rowId(1, 2))!)).toBe(false);
    expect(canCopyRow(all.find((r) => r.id === rowId(1, 3))!)).toBe(false);
  });
  it('owner options: branches of the same indicators with can_plan', () => {
    const src = all.filter((r) => r.id === rowId(1, 1));
    expect(copyOwnerOptions(all, src).map((o) => o.id)).toEqual([1, 2]);
  });
  it('isOwnOnly compares targets with the source branches', () => {
    expect(isOwnOnly([1], [1])).toBe(true);
    expect(isOwnOnly([1, 2], [1])).toBe(false);
    expect(isOwnOnly([2], [1])).toBe(false);
  });
});

describe('corporate list filter (web v2 CorporateFilter)', () => {
  const rows = flatten(grid());
  const f = (o: Partial<typeof EMPTY_CORP_FILTER>) => ({ ...EMPTY_CORP_FILTER, ...o });
  const ids = (x: typeof rows) => x.map((r) => r.id).sort();

  it('parse / toParams round-trip and ignore garbage', () => {
    const p = parseCorpFilter({ ind: '1,x,2', st: 'N,Z,D', br: '3', pmin: '10', pmax: 'abc', cfrom: '2026-10-01', cto: 'bad', vid: '5' });
    expect(p).toMatchObject({ ind: [1, 2], st: ['N', 'D'], br: [3], pmin: 10, pmax: null, cfrom: '2026-10-01', cto: '', vid: 5 });
    expect(corpFilterToParams(p)).toMatchObject({ ind: '1,2', st: 'N,D', pmax: null, vid: '5', cto: null });
    expect(parseCorpFilter({})).toEqual(EMPTY_CORP_FILTER);
  });

  it('corpDialogCount counts active dimensions (a range counts once)', () => {
    expect(corpDialogCount(EMPTY_CORP_FILTER)).toBe(0);
    expect(corpDialogCount(f({ ind: [1], st: ['N'], pmin: 1, pmax: 2, cfrom: '2026-01-01', cto: '2026-02-01', vid: 3 }))).toBe(5);
  });

  it('matches multi indicator, status, branch', () => {
    expect(ids(rows.filter((r) => matchCorpFilter(r, f({ ind: [1, 2] }))))).toHaveLength(5);
    expect(rows.filter((r) => matchCorpFilter(r, f({ br: [3] })))).toHaveLength(1);
    expect(rows.filter((r) => matchCorpFilter(r, f({ st: ['N', 'I'] })))).toHaveLength(5);
  });

  it('matches percent range, id, people and date ranges', () => {
    expect(rows.filter((r) => matchCorpFilter(r, f({ pmin: 40 }))).map((r) => r.id)).toEqual([rowId(1, 1)]);
    expect(rows.filter((r) => matchCorpFilter(r, f({ pmax: 40 })))).toHaveLength(0);
    expect(rows.filter((r) => matchCorpFilter(r, f({ vid: 11 })))).toHaveLength(1);
    expect(rows.filter((r) => matchCorpFilter(r, f({ cby: 'Ali' })))).toHaveLength(1);
    expect(rows.filter((r) => matchCorpFilter(r, f({ uby: 'Nobody' })))).toHaveLength(0);
    expect(rows.filter((r) => matchCorpFilter(r, f({ cfrom: '2026-10-05', cto: '2026-10-05' })))).toHaveLength(1);
    expect(rows.filter((r) => matchCorpFilter(r, f({ ufrom: '2026-11-03' })))).toHaveLength(0);
  });

  it('distinctPeople lists unique names sorted', () => {
    expect(distinctPeople(rows, 'created_by')).toEqual(['Ali']);
    expect(distinctPeople(rows, 'updated_by')).toEqual(['Vali']);
  });
});

describe('sortRows', () => {
  const rows = flatten(grid());
  it('keeps the order without a key', () => {
    expect(sortRows(rows, null, 'asc')).toBe(rows);
  });
  it('sorts by percent, nulls last in both directions', () => {
    const asc = sortRows(rows, 'result', 'asc');
    const desc = sortRows(rows, 'result', 'desc');
    expect(asc[0].percent).toBe(50);
    expect(desc[0].percent).toBe(50);
    expect(asc.slice(1).every((r) => r.percent == null)).toBe(true);
    expect(desc.slice(1).every((r) => r.percent == null)).toBe(true);
  });
  it('sorts by plan numerically and by owner alphabetically', () => {
    expect(sortRows(rows, 'plan', 'asc').map((r) => r.plan).slice(0, 3)).toEqual([5, 10, null]);
    expect(sortRows(rows, 'plan', 'desc').map((r) => r.plan).slice(0, 3)).toEqual([10, 5, null]);
    expect(sortRows(rows, 'owner', 'desc')[0].branch_name).toBe('Branch 3');
  });
  it('sorts by updated date with empty last', () => {
    const asc = sortRows(rows, 'updated', 'asc');
    expect(asc[0].updated_at).toBe('2026-11-02T14:05:00');
    expect(asc[1].updated_at).toBeNull();
  });
});

describe('fmtDateTime', () => {
  it('formats DD.MM.YYYY HH:mm and shows a dash for null', () => {
    expect(fmtDateTime('2026-10-05T09:30:00')).toBe('05.10.2026 09:30');
    expect(fmtDateTime(null)).toBe('—');
  });
});
