import type { Tone } from '@/ui';
import { monthName } from '@/i18n/dates';
import type { ManagerDashboard, MyDashboard } from './types';

/** Result bands of the web dashboard: red < 50, amber 50-75, green from 75. */
export function bandTone(v: number | null | undefined): Tone {
  if (v == null || !Number.isFinite(v)) return 'neutral';
  return v >= 75 ? 'success' : v >= 50 ? 'warning' : 'danger';
}

export const fmtNum = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v) ? '—' : String(Math.round(v * 100) / 100);

export const fmtPct = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v) ? '—' : `${fmtNum(v)}%`;

export const monthLong = (ym: string) => `${monthName(Number(ym.slice(5, 7)) - 1)} ${ym.slice(0, 4)}`;

/** Which of the two views exist, and the one to show (web KpiDashboardTab). */
export function dashboardViews(
  manager: ManagerDashboard | undefined,
  me: MyDashboard | undefined,
  requested: 'team' | 'me' | null,
): { team: boolean; me: boolean; view: 'team' | 'me' | null } {
  const team = !!manager && manager.scope.kind !== 'none';
  const own = !!me;
  const view = requested === 'me' && own ? 'me' : requested === 'team' && team ? 'team' : team ? 'team' : own ? 'me' : null;
  return { team, me: own, view };
}

/** The latest month with a result and its change against the month before. */
export function latestResult(trend: MyDashboard['trend']) {
  let i = trend.length - 1;
  while (i >= 0 && trend[i].percent == null) i -= 1;
  if (i < 0) return null;
  const last = trend[i];
  const before = i > 0 ? trend[i - 1].percent : null;
  const change = before == null ? null : Math.round((last.percent! - before) * 100) / 100;
  return { ...last, change };
}

/** Columns for the months that have a value: a month without a sheet is not a zero. */
export function trendColumns<T extends { month: string }>(trend: T[], value: (p: T) => number | null) {
  const rows = trend.filter((p) => value(p) != null);
  return {
    values: rows.map((p) => value(p) as number),
    labels: rows.map((p) => monthName(Number(p.month.slice(5, 7)) - 1)),
  };
}

/**
 * May the viewer open this person's card? `my-scorecard` answers a KPI manager
 * and the supervisor, not a mere stakeholder.
 */
export function canOpenCard(scope: ManagerDashboard['scope']): boolean {
  return scope.kind === 'manager' || (scope.includes_subordinates && !scope.includes_stakeholder);
}
