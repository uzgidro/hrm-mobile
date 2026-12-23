// The chosen branch in one place: a list request that does not name a branch gets the one picked in
// the branch chip. The web does the same in `api/branchParam.ts`, but for every request; here only
// for the lists below, so a new endpoint is never narrowed by accident.
//
// Pages with a branch field of their own (users, audit log, phone directory) are not on the list: they
// start with the chosen branch and send it themselves.
//
// Not narrowed:
//   - `organization_branch_id: null` in the params: the caller wants every branch;
//   - what waits for me or belongs to one person (`action_required`, `employee_id`, `mine`): an order of
//     another branch that needs my signature must not disappear with the branch.
import type { InternalAxiosRequestConfig } from 'axios';
import {
  FILES_LIST, FOLDERS_LIST, KPI_ENTRIES, LEARNING_COURSES, LETTERS_LIST, MOBILE_CHECKINS,
  NAVBATCHILIK_GROUPS, ORDER_ACTS, SERVICE_REQUESTS, SERVICE_REQUEST_STATISTICS, SUPPORT_TICKETS,
  SUPPORT_TICKETS_SUMMARY, TASKS_OVERDUE, TRAININGS, TRAININGS_SUMMARY, TURNSTILES, WORKSPACES_LIST,
} from './urls';

const PARAM = 'organization_branch_id';

export const BRANCH_SCOPED_URLS: ReadonlySet<string> = new Set([
  FILES_LIST, FOLDERS_LIST, KPI_ENTRIES, LEARNING_COURSES, LETTERS_LIST,
  MOBILE_CHECKINS, NAVBATCHILIK_GROUPS, ORDER_ACTS, SERVICE_REQUESTS, SERVICE_REQUEST_STATISTICS,
  SUPPORT_TICKETS, SUPPORT_TICKETS_SUMMARY, TASKS_OVERDUE, `${TASKS_OVERDUE}/summary`, TRAININGS, TRAININGS_SUMMARY,
  TURNSTILES, WORKSPACES_LIST,
]);

const PERSONAL = ['action_required', 'employee_id', 'mine'] as const;

type Resolver = () => Promise<number | undefined> | number | undefined;
let resolve: Resolver | null = null;

/** Who knows the chosen branch. Set once at start: the client must not import the stores. */
export function setBranchResolver(fn: Resolver | null): void {
  resolve = fn;
}

export function takesBranch(config: Pick<InternalAxiosRequestConfig, 'method' | 'url' | 'params'>): boolean {
  if ((config.method ?? 'get').toLowerCase() !== 'get' || !BRANCH_SCOPED_URLS.has(config.url ?? '')) return false;
  const p = (config.params ?? {}) as Record<string, unknown>;
  if (p[PARAM] !== undefined) return false;
  return !PERSONAL.some((k) => p[k] !== undefined && p[k] !== null && p[k] !== false);
}

export async function addBranch<T extends InternalAxiosRequestConfig>(config: T): Promise<T> {
  if (!resolve || !takesBranch(config)) return config;
  const id = await resolve();
  if (id !== undefined) config.params = { ...config.params, [PARAM]: id };
  return config;
}
