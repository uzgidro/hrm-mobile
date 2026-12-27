import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { unwrapList } from '@/api/response';
import {
  ACTION_LOGS,
  ACTION_LOGS_PEOPLE,
  ACTION_LOGS_STATS,
  ACTION_LOGS_STORY,
  AUDIT_LOGS,
  AUDIT_LOGS_ONLINE,
  AUDIT_LOGS_ONLINE_HISTORY,
  AUDIT_LOGS_STATS,
  ORGANIZATION_BRANCHES,
} from '@/api/urls';
import type { AuditPage, AuditStats, OnlineDay, OnlinePeak, OnlineUser } from '../utils/auditLog';
import { daysInRange } from '../utils/auditLog';
import type { ActionPage, ActionRow, ActionStats } from '../utils/actions';
import type { DayStory, PeoplePage } from '../utils/story';

export const AUDIT_PAGE_SIZE = 25;

export const auditKeys = {
  all: ['audit-logs'] as const,
  list: (p: object) => [...auditKeys.all, 'list', p] as const,
  stats: (p: object) => [...auditKeys.all, 'stats', p] as const,
  online: () => [...auditKeys.all, 'online'] as const,
  onlineHistory: (from: string, to: string) => [...auditKeys.all, 'online-history', from, to] as const,
  users: (q: string) => [...auditKeys.all, 'users', q] as const,
  branches: () => [...auditKeys.all, 'branches'] as const,
};

/** Bosh admin uchun; server sahifalaydi. 403 ni qayta so'rash befoyda (v2 `retry: false`). */
export function auditLogsQuery(params: Record<string, string | number>, page: number, enabled = true) {
  const p = { ...params, page, size: AUDIT_PAGE_SIZE };
  return queryOptions({
    queryKey: auditKeys.list(p),
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      apiClient.get<Partial<AuditPage>>(AUDIT_LOGS, { params: p, signal }).then((r): AuditPage => ({
        items: r.data?.items ?? [],
        total: r.data?.total ?? 0,
        page: r.data?.page ?? page,
        pages: r.data?.pages ?? 1,
      })),
    enabled,
    retry: false,
    placeholderData: keepPreviousData,
  });
}

/** Joriy tanlov toifalar bo'yicha (toifa filtrisiz — bosilgan toifa ro'yxatdagi son bilan mos). */
export function auditStatsQuery(params: Record<string, string | number>, enabled = true) {
  return queryOptions({
    queryKey: auditKeys.stats(params),
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      apiClient
        .get<{ total?: number; by_category?: Record<string, number> | null }>(AUDIT_LOGS_STATS, { params, signal })
        .then((r): AuditStats => ({ total: r.data?.total ?? 0, byCategory: r.data?.by_category ?? {} })),
    enabled,
    staleTime: 30_000,
    retry: false,
  });
}

/** HOZIR ONLAYN — faqat joriy bo'lsa qiziq: har 30 s. */
export function onlineNowQuery(enabled = true) {
  return queryOptions({
    queryKey: auditKeys.online(),
    queryFn: () =>
      apiClient
        .get<{ count?: number; users?: OnlineUser[]; today_peak?: OnlinePeak | null; record?: OnlinePeak | null }>(AUDIT_LOGS_ONLINE)
        .then((r) => ({
          count: r.data?.count ?? 0,
          users: r.data?.users ?? [],
          today: r.data?.today_peak ?? null,
          record: r.data?.record ?? null,
        })),
    enabled,
    refetchInterval: 30_000,
    retry: false,
  });
}

/** The daily peaks between two dates, newest first. */
export function onlineHistoryQuery(from: string, to: string, enabled = true) {
  return queryOptions({
    queryKey: auditKeys.onlineHistory(from, to),
    queryFn: () =>
      apiClient
        // `days` is for servers that do not know the dates yet (180 is their limit).
        .get(AUDIT_LOGS_ONLINE_HISTORY, { params: { date_from: from, date_to: to, days: 180 } })
        .then((r) => daysInRange(unwrapList<OnlineDay>(r.data), from, to)),
    enabled,
    retry: false,
  });
}

export function auditBranchesQuery(enabled: boolean) {
  return queryOptions({
    queryKey: auditKeys.branches(),
    queryFn: () =>
      apiClient.get(ORGANIZATION_BRANCHES).then((r) => unwrapList<{ id: number; name?: string | null }>(r.data)),
    enabled,
    staleTime: 10 * 60_000,
  });
}

export function actionLogsQuery(params: Record<string, string | number>, page: number) {
  const p = { ...params, page, size: AUDIT_PAGE_SIZE };
  return queryOptions({
    queryKey: [...auditKeys.all, 'actions', p] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      apiClient.get<Partial<ActionPage> & { items?: ActionRow[] }>(ACTION_LOGS, { params: p, signal }).then((r): ActionPage => ({
        items: r.data?.items ?? [],
        total: r.data?.total ?? 0,
        page: r.data?.page ?? page,
        pages: r.data?.pages ?? 1,
      })),
    retry: false,
    placeholderData: keepPreviousData,
  });
}

/** Counts per group for the same selection (the group itself is not part of it). */
export function actionStatsQuery(params: Record<string, string | number>) {
  return queryOptions({
    queryKey: [...auditKeys.all, 'action-stats', params] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      apiClient
        .get<{ total?: number; by_group?: Record<string, number> | null }>(ACTION_LOGS_STATS, { params, signal })
        .then((r): ActionStats => ({ total: r.data?.total ?? 0, byGroup: r.data?.by_group ?? {} })),
    staleTime: 30_000,
    retry: false,
  });
}

/** «Kim nima qildi»: the people of the days, the latest first. */
export function actionPeopleQuery(params: Record<string, string | number>, page: number) {
  const p = { ...params, page, size: AUDIT_PAGE_SIZE };
  return queryOptions({
    queryKey: [...auditKeys.all, 'people', p] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      apiClient.get<Partial<PeoplePage>>(ACTION_LOGS_PEOPLE, { params: p, signal }).then((r): PeoplePage => ({
        items: r.data?.items ?? [],
        total: r.data?.total ?? 0,
        page: r.data?.page ?? page,
        pages: r.data?.pages ?? 1,
      })),
    retry: false,
    placeholderData: keepPreviousData,
  });
}

/** One person's day; `userId` 0 is what the system did by itself. */
export function actionStoryQuery(userId: number, day: string, lang?: string) {
  const params = { user_id: userId, day, ...(lang ? { lang } : {}) };
  return queryOptions({
    queryKey: [...auditKeys.all, 'story', params] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) => apiClient.get<DayStory>(ACTION_LOGS_STORY, { params, signal }).then((r) => r.data),
    retry: false,
  });
}

/** Every step of one visit of a page, oldest first. */
export function actionStepsQuery(userId: number, from: string, to: string, lang?: string) {
  const params = { ...(userId ? { user_id: userId } : { source: 'system' }), time_from: from, time_to: to, order: 'asc', page: 1, size: 100, ...(lang ? { lang } : {}) };
  return queryOptions({
    queryKey: [...auditKeys.all, 'steps', params] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      apiClient.get<{ items?: ActionRow[] }>(ACTION_LOGS, { params, signal }).then((r) => r.data?.items ?? []),
    retry: false,
  });
}
