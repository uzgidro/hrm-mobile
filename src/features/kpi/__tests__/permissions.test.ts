import type { KpiEntry, KpiEntryAccess, KpiMyPermissions, KpiTask, KpiTaskStatus } from '@/types';
import { canAll, canEnterFact, entryActions, parseFact, statusChoices, taskActions } from '../permissions';
import { bandTone, canOpenCard, dashboardViews, latestResult, trendColumns } from '../dashboard/utils';

const access = (over: Partial<KpiEntryAccess> = {}): KpiEntryAccess => ({
  is_owner: false,
  edit_access: false,
  fact_insert_access: false,
  status_change_access: false,
  task_approve_access: false,
  manage_access: false,
  task_add_access: false,
  task_status_access: false,
  task_grade_access: false,
  ...over,
});
const entry = (a: Partial<KpiEntryAccess> = {}, over: Partial<KpiEntry> = {}): KpiEntry => ({
  id: 1,
  status: 'N',
  indicator: { id: 1, fact_source: 'manual', has_tasks: false },
  my_access: access(a),
  ...over,
});
const task = (status: string, over: Partial<KpiTask> = {}): KpiTask => ({ id: 5, status, ...over });
const perms = (grants: KpiMyPermissions['grants'], roles: string[] = []): KpiMyPermissions => ({ grants, roles });

describe('taskActions', () => {
  const owner = { is_owner: true, edit_access: true };

  it('lets the owner submit, rename and delete a draft only', () => {
    expect(taskActions(entry(owner), task('draft'), false)).toMatchObject({
      submit: true, review: false, rename: true, remove: true,
    });
    expect(taskActions(entry(owner), task('submitted'), false)).toMatchObject({
      submit: false, review: false, rename: false, remove: false,
    });
  });

  it('gives the reviewer confirm/reject for a submitted task only', () => {
    const sup = { task_approve_access: true, edit_access: true };
    expect(taskActions(entry(sup), task('submitted'), false).review).toBe(true);
    expect(taskActions(entry(sup), task('draft'), false).review).toBe(false);
    expect(taskActions(entry(sup), task('submitted'), false).submit).toBe(false);
  });

  it('never lets anyone but the master admin review their own task', () => {
    const own = entry({ is_owner: true, manage_access: true, task_approve_access: true });
    expect(taskActions(own, task('submitted'), false).review).toBe(false);
    expect(taskActions(own, task('submitted'), true).review).toBe(true);
  });

  it('closes everything on a done entry', () => {
    const done = entry({ is_owner: true, manage_access: true, task_status_access: true }, { status: 'D' });
    expect(Object.values(taskActions(done, task('draft'), false))).toEqual([false, false, false, false, false, false]);
  });

  it('keeps the grade of a counting task', () => {
    const e = entry({ task_grade_access: true });
    expect(taskActions(e, task('confirmed', { task_status: { counts_for_fact: true } }), false).grade).toBe(false);
    expect(taskActions(e, task('draft'), false).grade).toBe(true);
  });
});

describe('statusChoices', () => {
  const statuses: KpiTaskStatus[] = [
    { id: 1, name: 'planned', counts_for_fact: false },
    { id: 2, name: 'done', counts_for_fact: true },
    { id: 3, name: 'old', counts_for_fact: false, is_active: false },
  ];

  it('hides counting statuses from the owner', () => {
    expect(statusChoices(statuses, access({ is_owner: true }), false).map((s) => s.id)).toEqual([1]);
  });

  it('offers every active status to others and to the master admin', () => {
    expect(statusChoices(statuses, access(), false).map((s) => s.id)).toEqual([1, 2]);
    expect(statusChoices(statuses, access({ is_owner: true }), true).map((s) => s.id)).toEqual([1, 2]);
  });
});

describe('canEnterFact', () => {
  const full = perms({ kpi: ['edit'], employee_performance: ['kpi_edit'] });
  const a = { fact_insert_access: true };

  it('needs the flag and both matrix keys', () => {
    expect(canEnterFact(entry(a), full)).toBe(true);
    expect(canEnterFact(entry(), full)).toBe(false);
    expect(canEnterFact(entry(a), perms({ kpi: ['edit'] }))).toBe(false);
    expect(canEnterFact(entry(a), undefined)).toBe(false);
  });

  it('is closed for done entries and computed facts', () => {
    expect(canEnterFact(entry(a, { status: 'locked' }), full)).toBe(false);
    expect(canEnterFact(entry(a, { indicator: { id: 1, fact_source: 'formula' } }), full)).toBe(false);
    expect(canEnterFact(entry(a, { indicator: { id: 1, has_tasks: true } }), full)).toBe(false);
  });

  it('parses only non-negative numbers', () => {
    expect(parseFact('12,5')).toBe(12.5);
    expect(parseFact('')).toBeNull();
    expect(parseFact('-1')).toBeNull();
    expect(parseFact('abc')).toBeNull();
  });
});

describe('entryActions', () => {
  const grants = perms({
    employee_performance: ['kpi_set_in_progress', 'kpi_set_done', 'kpi_clear_done', 'kpi_clear_in_progress'],
    kpi: ['set_status'],
    kpi_list: ['set_status'],
  });

  it('moves one step at a time', () => {
    const e = (status: string) => entry({ manage_access: true }, { status });
    expect(entryActions(e('draft'), grants)).toEqual(['set_in_progress']);
    expect(entryActions(e('I'), grants)).toEqual(['set_done', 'clear_in_progress']);
    expect(entryActions(e('locked'), grants)).toEqual(['clear_done']);
  });

  it('takes a stakeholder without the matrix grant', () => {
    expect(entryActions(entry({ stakeholder_status_access: true }, { status: 'I' }), perms({}))).toEqual([
      'set_done', 'clear_in_progress',
    ]);
  });

  it('refuses a grant holder who neither manages nor takes part', () => {
    expect(entryActions(entry({}, { status: 'I' }), grants)).toEqual([]);
  });

  it('matches matrix actions exactly; the master admin passes', () => {
    expect(canAll(perms({ kpi: ['*'] }), [['kpi', 'edit']])).toBe(false);
    expect(canAll(perms({}, ['master-admin']), [['kpi', 'edit']])).toBe(true);
  });
});

describe('dashboard helpers', () => {
  const point = (month: string, percent: number | null) => ({
    month, percent, status: null, points_fact: 0, points_plan: 0, kpis: 0, kpis_done: 0,
  });

  it('bands results like the web', () => {
    expect([bandTone(75), bandTone(50), bandTone(49), bandTone(null)]).toEqual(['success', 'warning', 'danger', 'neutral']);
  });

  it('takes the latest month with a result and its change', () => {
    expect(latestResult([point('2026-09', 60), point('2026-10', 72.5), point('2026-11', null)])).toMatchObject({
      month: '2026-10', change: 12.5,
    });
    expect(latestResult([point('2026-11', null)])).toBeNull();
  });

  it('draws no column for a month without a value', () => {
    expect(trendColumns([point('2026-09', null), point('2026-10', 0)], (p) => p.percent).values).toEqual([0]);
  });

  it('picks the views the server opened', () => {
    const mgr = (kind: string) => ({ scope: { kind } }) as never;
    const me = {} as never;
    expect(dashboardViews(mgr('manager'), me, null).view).toBe('team');
    expect(dashboardViews(mgr('manager'), me, 'me').view).toBe('me');
    expect(dashboardViews(mgr('none'), me, 'team').view).toBe('me');
    expect(dashboardViews(undefined, undefined, null).view).toBeNull();
  });

  it('opens a person card only where my-scorecard answers', () => {
    const scope = { kind: 'supervisor' as const, branch_ids: null, includes_subordinates: true, includes_stakeholder: false };
    expect(canOpenCard(scope)).toBe(true);
    expect(canOpenCard({ ...scope, includes_stakeholder: true })).toBe(false);
  });
});
